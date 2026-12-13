import type {
  BoardConfig,
  HouseConfig,
  Member,
  Opening,
  Rect,
  RoofConfig,
  Section,
  WallId,
} from './types';

export interface WallFrame {
  id: WallId;
  origin: [number, number, number];
  dir: [number, number, number];
  normal: [number, number, number];
  length: number;
  sections: number;
  spacing: number;
  openRects: Rect[];
}

export const clamp = (v: number, a: number, b: number) => Math.min(b, Math.max(a, v));

/**
 * Шаг и сечение обрешётки под покрытие. Гибкая черепица требует сплошного
 * настила (лист, а не доска), поэтому для неё обрешётки нет.
 */
export function battenSpec(type: string): { spacing: number; thickness: number; width: number } | null {
  switch (type) {
    case 'metal':
      return { spacing: 350, thickness: 25, width: 100 };
    case 'ondulin':
      return { spacing: 450, thickness: 25, width: 100 };
    case 'seam':
      return { spacing: 500, thickness: 25, width: 100 };
    default:
      return null;
  }
}

/**
 * Стойка сетки стоит слишком близко к краю проёма: рядом с ней уже есть стойка
 * проёма и доборная стойка усиления. Доска в 150–200 мм от них — это «лишняя
 * доска» в раскрое и полоска-частокол в 3D, а несущей работы у неё нет.
 */
export function tooCloseToOpening(u: number, rects: { x: number; w: number }[], t: number): boolean {
  const zone = Math.max(t * 2, 240);
  return rects.some((r) => u - r.x < zone || r.x + r.w - u < zone);
}

export function wallFrames(h: HouseConfig): WallFrame[] {
  const L = h.lengthX;
  const W = h.widthY;
  const mk = (
    id: WallId,
    origin: [number, number, number],
    dir: [number, number, number],
    normal: [number, number, number],
    length: number,
    sections: number,
  ): WallFrame => ({
    id,
    origin,
    dir,
    normal,
    length,
    sections: Math.max(1, Math.round(sections)),
    spacing: length / Math.max(1, Math.round(sections)),
    openRects: [],
  });
  return [
    mk('A', [-L / 2, 0, -W / 2], [1, 0, 0], [0, 0, -1], L, h.sectionsX),
    mk('B', [-L / 2, 0, -W / 2], [0, 0, 1], [-1, 0, 0], W, h.sectionsY),
    mk('C', [-L / 2, 0, W / 2], [1, 0, 0], [0, 0, 1], L, h.sectionsX),
    mk('D', [L / 2, 0, -W / 2], [0, 0, 1], [1, 0, 0], W, h.sectionsY),
  ];
}

export function openingRect(op: Opening, frame: WallFrame): Rect {
  const bays = Number.isFinite(op.bays) && op.bays > 0 ? op.bays : 1;
  const line = Number.isFinite(op.line) ? Math.max(0, op.line) : 0;
  const maxW = frame.spacing * bays;
  const w = clamp(Number.isFinite(op.width) ? op.width : maxW, 200, frame.length);
  const bayW = frame.length / Math.max(1, frame.sections);
  // точная привязка (x) приоритетнее линии сетки
  const wanted = Number.isFinite(op.x) ? (op.x as number) : line * bayW;
  const x = clamp(wanted, 0, Math.max(0, frame.length - w));
  const bottom = Math.max(0, Number.isFinite(op.bottom) ? op.bottom : 0);
  const top = Number.isFinite(op.top) ? op.top : bottom + 1200;
  const h = Math.max(100, top - bottom);
  return { x, z: bottom, w, h };
}

/** Automatic lintel height by clear span (mm). */
export function autoHeader(width: number): number {
  if (width <= 800) return 95;
  if (width <= 1100) return 145;
  if (width <= 1400) return 170;
  if (width <= 1700) return 200;
  if (width <= 2100) return 240;
  if (width <= 2600) return 300;
  return 360;
}

const counter = { n: 0 };
const uid = (p: string) => `${p}${++counter.n}`;

export interface FrameResult {
  members: Member[];
}

/**
 * Wall framing in three-space millimetres (y up).
 * Board semantics: `t` = толщина (along the wall), `w` = ширина (wall depth).
 */
export function buildFraming(
  h: HouseConfig,
  board: BoardConfig,
  frames: WallFrame[],
  openings: Opening[],
  roof?: RoofConfig,
): FrameResult {
  const members: Member[] = [];
  const t = board.thickness;
  const w = board.width;
  const H = h.wallHeight;
  const section: Section = { thickness: t, width: w };

  const forward = (f: WallFrame, u: number, v: number, z: number): [number, number, number] => [
    f.origin[0] + f.dir[0] * u + f.normal[0] * v,
    z,
    f.origin[2] + f.dir[2] * u + f.normal[2] * v,
  ];

  for (const f of frames) {
    const pairs = openings.filter((o) => o.wall === f.id).map((o) => ({ o, r: openingRect(o, f) }));
    const ops = pairs.map((x) => x.r);
    f.openRects = ops;
    const axis = f.id === 'A' || f.id === 'C' ? 'x' : 'z';

    /** along = size along wall, across = wall depth, vert = vertical size */
    const add = (
      kind: Member['kind'],
      u: number,
      z: number,
      along: number,
      across: number,
      vert: number,
      option: { glass?: boolean; opacity?: number; skipLumber?: boolean } = {},
    ) => {
      if (along < 15 || vert < 15) return;
      // Мировые размеры детали: X — вдоль стены, Y — вверх, Z — толщина стены.
      // Раньше для стен A/C (они идут вдоль X) толщина и высота были перепутаны:
      // стойки выходили «лежачими» и торчали из стены на пол-этажа.
      const s: [number, number, number] =
        axis === 'x' ? [along, vert, across] : [across, vert, along];
      members.push({
        id: uid('m'),
        kind,
        c: forward(f, u, 0, z),
        s,
        wall: f.id,
        ...(option.skipLumber ? {} : { lumber: { section, length: along } }),
        ...(option.opacity != null ? { opacity: option.opacity } : {}),
      });
    };

    // обвязка: продольные стены (A/C) дают доску во всю длину, поперечные
    // (B/D) встают между ними — иначе на каждом углу две доски лежали друг
    // в друге (двойной расход и «дрожащая» геометрия в 3D)
    const straps = Math.max(1, Math.round(board.topStrapping));
    // поперечная обвязка встаёт вплотную к внутренней грани продольной:
    // так доски не пересекаются, а замок угла остаётся жёстким
    const plateLen = f.id === 'A' || f.id === 'C' ? f.length : Math.max(200, f.length - w * 2);

    // bottom plate (laid flat: 160 across the wall, 60 up)
    add('plate', f.length / 2, t / 2, plateLen, w, t);
    // top strapping
    for (let i = 0; i < straps; i++) {
      add('plate', f.length / 2, H - t / 2 - i * t, plateLen, w, t);
    }

    // стойки усиления проёма занимают места на сетке: эти позиции резервируем,
    // иначе на линии проёма ставились и стойка каркаса, и «king» — доска
    // считалась дважды, а в 3D две доски стояли друг в друге
    const reserved: number[] = [];
    for (const { o, r } of pairs) {
      for (const edge of [-1, 1]) {
        const u = edge < 0 ? r.x - t / 2 : r.x + r.w + t / 2;
        if (u > t && u < f.length - t) reserved.push(u);
      }
      for (let k = 0; k < Math.min(3, o.supports); k++) {
        for (const edge of [-1, 1]) {
          const u = edge < 0 ? r.x - t * (1.5 + k) : r.x + r.w + t * (1.5 + k);
          if (u > t && u < f.length - t) reserved.push(u);
        }
      }
    }
    const taken = (u: number) => reserved.some((c) => Math.abs(c - u) < t - 1);

    // studs on every grid line, cut around openings.
    // Крайние линии сетки — это углы: там стоит угловая стойка (одна на угол),
    // поэтому стеновые стойки в самых концах не дублируем.
    for (let i = 0; i <= f.sections; i++) {
      if (i === 0 || i === f.sections) continue;
      const uRaw = i * f.spacing;
      const u = clamp(uRaw, t / 2 + 1, f.length - t / 2 - 1);
      if (taken(u)) continue;
      // стойку в 200 мм от края проёма не ставим: там уже стойка проёма
      const nearOpening = ops.some((r) => u > r.x - 1 && u < r.x + r.w + 1 && tooCloseToOpening(u, [r], t));
      if (nearOpening) continue;
      const cuts = ops
        .filter((r) => u > r.x - t / 2 - 1 && u < r.x + r.w + t / 2 + 1)
        .sort((a, b) => a.z - b.z);
      let z0 = t;
      for (const r of cuts) {
        const len = r.z - z0;
        if (len > 80) {
          add('cripple', u, z0 + len / 2, t, w, len);
        }
        // над проёмом стойка стоит НА перемычке: раньше она начиналась от верха
        // проёма и проходила сквозь перемычку — доска считалась дважды,
        // а в разрезе каркаса две детали были видны одна в другой
        const overHeader = (pairs.find((pp) => pp.r === r)?.o.header || 0) > 0
          ? (pairs.find((pp) => pp.r === r)!.o.header)
          : autoHeader(r.w);
        z0 = Math.max(z0, r.z + r.h + overHeader);
      }
      const rest = H - t * straps - z0;
      if (rest > 80) {
        add('stud', u, z0 + rest / 2, t, w, rest);
      }
    }

    // openings: king studs, trimmers, headers, sills
    for (const { o, r } of pairs) {
      // king studs on both edges (full height, from bottom plate to top plate)
      for (const edge of [-1, 1]) {
        const u = edge < 0 ? r.x - t / 2 : r.x + r.w + t / 2;
        if (u > t && u < f.length - t) {
          add('king', u, t + (H - t * (straps + 1)) / 2, t, w, H - t * (straps + 1));
        }
      }
      // доборные стойки усиления стоят вплотную к стойкам проёма
      for (let k = 0; k < Math.min(3, o.supports); k++) {
        const hgt = H - t * (straps + 1);
        for (const edge of [-1, 1]) {
          const u = edge < 0 ? r.x - t * (1.5 + k) : r.x + r.w + t * (1.5 + k);
          if (u > t && u < f.length - t) {
            add('king', u, t + hgt / 2, t, w, hgt);
          }
        }
      }

      const header = o.header > 0 ? o.header : autoHeader(r.w);
      // длина по чистому проёму: раньше перемычка была на 2t длиннее и заходила
      // внутрь стоек проёма — та же доска учитывалась дважды
      const along = r.w;
      add('header', r.x + r.w / 2, r.z + r.h + header / 2, along, w, header);
      if (o.kind === 'window') {
        add('sill', r.x + r.w / 2, r.z + t / 2, along, w, t);
        // Опоры под подоконником: каждая линия сетки внутри проёма уже нарезана
        // циклом стоек. Добор ставим только там, где пролёт между опорами
        // больше 700 мм — иначе под окном появлялся «частокол» с шагом ~200 мм
        // и пара досок в 75 мм друг от друга (2425 и 2500 на демо-доме).
        const posts: number[] = [];
        for (let i = 1; i < f.sections; i++) {
          const u = i * f.spacing;
          if (u > r.x + t && u < r.x + r.w - t) posts.push(u);
        }
        const xs = [r.x, ...posts, r.x + r.w];
        const used = new Set(posts.map((u) => Math.round(u)));
        for (let i = 1; i < xs.length; i++) {
          const gap = xs[i] - xs[i - 1];
          const need = Math.ceil(gap / 700) - 1;
          for (let k = 1; k <= need; k++) {
            const u = Math.round((xs[i - 1] + (gap * k) / (need + 1)) / 5) * 5;
            if (used.has(u) || u < r.x + t || u > r.x + r.w - t) continue;
            used.add(u);
            const len = Math.max(0, r.z - t);
            if (len > 80) add('cripple', u, t + len / 2, t, w, len);
          }
        }
      }
      // Заполнение проёма: рама из обвязки, стекло внутри неё и импост.
      // Раньше стекло было одним голубым прямоугольником от края до края —
      // окно читалось как «синяя заливка», а не как окно.
      const d = o.kind === 'gate' ? 45 : 32;
      const fw = o.kind === 'gate' ? 50 : 40; // толщина обвязки окна, мм
      const glassOpacity = o.kind === 'door' ? 0.34 : o.kind === 'gate' ? 0.3 : 0.2;
      // стекло чуть тоньше обвязки и внутри неё по всем сторонам
      const gw = Math.max(60, r.w - fw * 2);
      const gh = Math.max(60, r.h - fw * 2);
      members.push({
        id: uid('gl'),
        // дверь и ворота — не стекло: полотно непрозрачное, отдельным материалом,
        // иначе в 3D дверь читалась как ещё одно окно во всю высоту
        kind: o.kind === 'window' ? 'glass' : 'leaf',
        c: forward(f, r.x + r.w / 2, 0, r.z + r.h / 2),
        s: axis === 'x' ? [gw, gh, d] : [d, gh, gw],
        opacity: glassOpacity,
        wall: f.id,
      });
      // обвязка: два косяка, подоконник/порог и верхняя планка — они и дают
      // «окно» в каркасе вместо дыры; окно и дверь выглядят по-разному
      // обвязка окна заподлицо с каркасом: выступ за плоскость стены ломал проверку габарита
      const frameDepth = w;
      const frame = (u: number, z: number, along: number, vert: number) => {
        members.push({
          id: uid('wf'),
          kind: 'window',
          c: forward(f, u, 0, z),
          s: axis === 'x' ? [along, vert, frameDepth] : [frameDepth, vert, along],
          wall: f.id,
        });
      };
      // косяки
      frame(r.x + fw / 2, r.z + fw + (r.h - fw * 2) / 2, fw, Math.max(0, r.h - fw * 2));
      frame(r.x + r.w - fw / 2, r.z + fw + (r.h - fw * 2) / 2, fw, Math.max(0, r.h - fw * 2));
      // подоконник / порог и верхняя обвязка
      frame(r.x + r.w / 2, r.z + fw / 2, r.w, fw);
      frame(r.x + r.w / 2, r.z + r.h - fw / 2, r.w, fw);
      // импост: у окон шире 1100 мм створка делится — иначе витраж «на всю стену»
      if (o.kind !== 'gate' && r.w > 1100) {
        frame(r.x + r.w / 2, r.z + fw + (r.h - fw * 2) / 2, 34, Math.max(0, r.h - fw * 2));
      }
    }

    // Угол: на каждый из четырёх углов дома — ровно одна сборка. Стены берут
    // свой угол по очереди (A/D — начало, B/C — конец), иначе в одном и том же
    // месте стояли две доски и пиломатериал считался дважды.
    //   stack — три доски в накладку (прочно и привычно на стройке);
    //   flush — сдвоенный угол: две доски вместо трёх, экономия на каждой вершине.
    //
    // Узел угла (замок): стойка стены A лежит плашмя по X, стойка стены B — плашмя
    // по Z, и они перекрывают друг друга на толщину доски. Раньше три доски
    // ставились «в ряд» вдоль одной стены — в 3D это читалось как забор, а не угол.
    // Теперь: внутренняя стойка, наружная (на глубине стены) и третья — в другом
    // направлении, чтобы угол был связным по двум плоскостям.
    const cornerH = H - t * (straps + 1);
    const atStart = f.id === 'A' || f.id === 'D';
    // Угловой замок в три доски: продольные стены (A, C) дают ДВЕ доски по
    // своей длине, поперечные (B, D) — одну внутри своего корпуса. Доски
    // соседних стен стоят в разных плоскостях и только касаются торцами,
    // поэтому угол перекрыт в двух направлениях и ни одна доска не влезает
    // в другую. Раньше три доски шли в ряд вдоль одной стены: в 3D это
    // читалось как забор, а соседняя стена примыкала встык.
    // «flush» — по одной доске с каждой стены: экономия на каждой вершине.
    const boards = board.corner === 'flush' ? 1 : f.id === 'A' || f.id === 'C' ? 2 : 1;
    const cornerU = atStart ? t / 2 : f.length - t / 2;
    for (let k = 0; k < boards; k++) {
      const u = atStart ? cornerU + k * t : cornerU - k * t;
      add('corner', u, t + cornerH / 2, t, w, cornerH);
    }

    // Фронтон: треугольник над верхней обвязкой. Раньше его вообще не было
    // в каркасе — в разрезе «Каркас» торцевые стены заканчивались обвязкой,
    // и над домом зияла дыра под скатами, хотя на чертеже фронтон есть.
    const isGable = Boolean(roof?.enabled) && (roof!.ridge === 'X' ? f.id === 'B' || f.id === 'D' : f.id === 'A' || f.id === 'C');
    if (isGable) {
      const slope = (roof!.slope * Math.PI) / 180;
      const rise = (f.length / 2) * Math.tan(slope);
      const cos = Math.cos(slope);
      // линия нижней грани наклонной обвязки: от обвязки стены к коньку
      const rakeTop = (u: number) => H + rise * (1 - Math.abs((2 * u) / f.length - 1));
      // конёк лежит на стойках: у вершины стойка подрезается под него,
      // иначе доска проходит сквозь коньковый прогон
      const apexBottom = H + rise - 200;
      // Стойки фронтона: по линиям сетки, плюс под коньковым прогоном — если
      // сетка не дала стойку ровно в вершине, конёк висел бы в воздухе.
      const us = new Set<number>();
      for (let i = 1; i < f.sections; i++) us.add(Math.round(i * f.spacing));
      us.add(Math.round(f.length / 2));
      for (const u of [...us].sort((a, b) => a - b)) {
        if (u <= t || u >= f.length - t) continue;
        const top = Math.min(rakeTop(u) - t / cos, apexBottom);
        const len = top - H;
        if (len > 80) {
          add('stud', u, H + len / 2, t, w, len);
        }
      }
      // наклонные обвязки по обоим скатам: угол тот же, что у кровли
      for (const side of [-1, 1]) {
        const half = Math.hypot(f.length / 2, rise);
        const u = f.length / 2 - (side * f.length) / 4;
        const y = H + rise / 2 - (t / 2) / cos;
        const angle = Math.atan2(rise, f.length / 2) * -side;
        const s3: [number, number, number] = axis === 'x' ? [half, t, w] : [w, t, half];
        members.push({
          id: uid('m'),
          kind: 'plate',
          c: forward(f, u, 0, y),
          s: s3,
          rot: axis === 'x' ? { axis: [0, 0, 1], angle } : { axis: [1, 0, 0], angle },
          wall: f.id,
          lumber: { section, length: Math.round(half) },
        });
      }
    }
  }

  return { members };
}

/** Gable roof: rafters, ridge, ceiling joists with optional collars. */
export function buildRoof(
  h: HouseConfig,
  roof: RoofConfig,
  /** длина доски и шаг стоек: по ним режется коньковый прогон, стык — на стойку */
  ridge: { stock?: number; snap?: number } = {},
  /** обрешётка: шаг и сечение берутся из покрытия (металл 350, ондулин 450…) */
  battens: { spacing: number; thickness: number; width: number } | null = null,
): Member[] {
  const out: Member[] = [];
  if (!roof.enabled) return out;
  const alongX = roof.ridge === 'X';
  const span = alongX ? h.widthY : h.lengthX;
  const run = span / 2;
  const slope = (roof.slope * Math.PI) / 180;
  const rise = run * Math.tan(slope);
  const eave = roof.eaveOverhang;
  const rafterLen = (run + eave) / Math.cos(slope);
  const ridgeLen = (alongX ? h.lengthX : h.widthY) + roof.gableOverhang * 2;
  // Шаг стропил — ровно тот, что задан: раньше он молча урезался до шага стоек,
  // и на модели с шагом 625 ползунок до 1200 ничего не менял. Кратность пролёту
  // выдерживаем счётом пролётов, а не подменой шага.
  const along = alongX ? h.lengthX : h.widthY;
  const positions = Math.max(1, Math.round(along / Math.max(150, roof.spacing)));
  const topOfWall = h.wallHeight;

  const rafterSec: Section = { thickness: roof.rafterThickness, width: roof.rafterHeight };
  const joistSec: Section = { thickness: roof.joistThickness, width: roof.joistHeight };

  // Коньковый прогон. 10,6 м бруса не существует: прогон режется по складу,
  // а стык садится на стойку, стоящую ровно под стыком. Раньше конёк был одной
  // деталью на всю длину, и раскрой молча делил его пополам — стык висел
  // между стойками, а стойки-подкосы стояли «в трети пролёта», к стыку
  // никак не привязанные.
  const ridgeStock = Math.max(1000, ridge.stock ?? 6000);
  const ridgeParts = Math.max(1, Math.ceil(ridgeLen / ridgeStock));
  // линии стропил: стык прогона и стойка под ним встают на линию пары
  const lineAt = (i: number) => (i / positions - 0.5) * along;
  // Точки стыка выбираем из линий стропил: сначала ровно по третям/половинам,
  // затем — ближайшая линия, при которой ни один сегмент не вылезет за доску.
  const gridLines: number[] = [];
  for (let i = 0; i <= positions; i++) {
    const v = lineAt(i);
    if (Math.abs(v) < ridgeLen / 2) gridLines.push(v);
  }
  const ridgeBounds: number[] = [-ridgeLen / 2];
  for (let k = 1; k < ridgeParts; k++) {
    const target = -ridgeLen / 2 + (ridgeLen * k) / ridgeParts;
    const tail = -ridgeLen / 2 + (ridgeLen * (k + 1)) / ridgeParts;
    const prev = ridgeBounds[ridgeBounds.length - 1];
    const candidates = gridLines
      .filter((v) => v > prev + 200 && v < ridgeLen / 2 - 200)
      .sort((a, b) => Math.abs(a - target) - Math.abs(b - target));
    // берём ближайшую линию, которая оставляет следующий сегмент в доске
    const pick =
      candidates.find((v) => v - prev <= ridgeStock && (k < ridgeParts - 1 || ridgeLen / 2 - v <= ridgeStock)) ??
      candidates.find((v) => v - prev <= ridgeStock) ??
      target;
    void tail;
    ridgeBounds.push(pick);
  }
  ridgeBounds.push(ridgeLen / 2);
  const ridgeSplices = ridgeBounds.slice(1, -1);
  const ridgeSec: Section = { thickness: 60, width: 200 };
  for (let i = 0; i < ridgeBounds.length - 1; i++) {
    const a = ridgeBounds[i];
    const b = ridgeBounds[i + 1];
    const len = Math.round(b - a);
    out.push({
      id: uid('r'),
      kind: 'ridge',
      c: alongX ? [(a + b) / 2, topOfWall + rise - 100, 0] : [0, topOfWall + rise - 100, (a + b) / 2],
      s: alongX ? [len, 200, 60] : [60, 200, len],
      lumber: { section: ridgeSec, length: len },
    });
  }

  const takenAlong = (pos: number) =>
    Math.abs(pos + (alongX ? h.lengthX : h.widthY) / 2) < 90 ||
    Math.abs(pos - (alongX ? h.lengthX : h.widthY) / 2) < 90;
  for (let i = 0; i <= positions; i++) {
    const p = (i / positions - 0.5) * (alongX ? h.lengthX : h.widthY);
    for (const side of [-1, 1]) {
      // середина стропила — по середине ската: от конька (topOfWall + rise)
      // вниз до карниза, поэтому по высоте это rise минус половина подъёма ската
      const midY = topOfWall + rise - (rafterLen / 2) * Math.sin(slope);
      const midSpan = (side * (run + eave)) / 2;
      out.push({
        id: uid('r'),
        kind: 'rafter',
        c: alongX ? [p, midY, midSpan] : [midSpan, midY, p],
        // стропило стоит «на ребро»: 50 мм по фронтону и 200 мм по высоте ската.
        // Раньше толщина и высота были перепутаны — доска лежала плашмя и торчала
        // из кровли широкой лопатой.
        s: alongX
          ? [rafterSec.thickness, rafterSec.width, rafterLen]
          : [rafterLen, rafterSec.width, rafterSec.thickness],
        rot: alongX
          ? { axis: [1, 0, 0], angle: side * slope }
          : { axis: [0, 0, 1], angle: -side * slope },
        lumber: { section: rafterSec, length: rafterLen },
      });
    }
    // Потолочная балка (затяжка): верх заподлицо с обвязкой стены. Раньше она
    // лежала ПОВЕРХ стены, и у карниза, где высота чердака нулевая, концы балок
    // торчали сквозь кровлю ровным пунктиром. Длина — по внутреннему обмеру:
    // концы балок не должны врезаться в корпус продольных стен и в стойки.
    const wallDepth = 160; // корпус наружной стены, мм (60×160)
    const ceilingSpan = Math.max(200, span - 2 * wallDepth);
    // балки не должны стоять там, где уже прошла доска обвязки/угол
    if (takenAlong(p)) continue;
    out.push({
      id: uid('j'),
      kind: 'joist',
      c: alongX ? [p, topOfWall - joistSec.width / 2, 0] : [0, topOfWall - joistSec.width / 2, p],
      s: alongX
        ? [joistSec.thickness, joistSec.width, ceilingSpan]
        : [ceilingSpan, joistSec.width, joistSec.thickness],
      lumber: { section: joistSec, length: ceilingSpan },
    });
    // ригель не ставим в створе стойки конька: там доска, и две детали
    // оказались бы одна в другой — в раскрое это двойной расход и «дрожащая»
    // геометрия. Стойка сама держит прогон в этом сечении.
    const onPostLine = ridgeSplices.some((u) => Math.abs(u - p) <= 1);
    const addCollar = !onPostLine && (roof.collars === 'always' || (roof.collars === 'auto' && rafterLen > 4500));
    if (addCollar) {
      // Ригель ставим так, чтобы его концы упирались в стропила и НЕ протыкали
      // скат: высота конца считается по той же геометрии, что и плоскость кровли.
      const halfSpan = span * 0.225; // половина ригеля по горизонтали
      const endY = topOfWall + rise - Math.tan(slope) * halfSpan;
      const collarH = 160;
      const zc = endY - collarH / 2 - roof.rafterHeight / Math.cos(slope) / 2 - 10;
      const collarLen = halfSpan * 2;
      if (zc > topOfWall + collarH) {
        out.push({
          id: uid('c'),
          kind: 'collar',
          c: alongX ? [p, zc, 0] : [0, zc, p],
          s: alongX ? [60, collarH, collarLen] : [collarLen, collarH, 60],
          lumber: { section: { thickness: 60, width: collarH }, length: collarLen },
        });
      }
    }
  }

  // Ветровые (лобовые) стропила по фронтонным свесам: без них лист кровли на
  // 300–400 мм выступает за крайние стропила «в воздух», и на раскрое нечего
  // ставить под торцевую доску. Одно стропило на каждый скат с каждого торца.
  if (roof.gableOverhang > 0) {
    const halfAlong = (alongX ? h.lengthX : h.widthY) / 2;
    for (const edge of [-1, 1]) {
      const u = edge * (halfAlong + roof.gableOverhang - rafterSec.thickness / 2);
      for (const side of [-1, 1]) {
        const midY = topOfWall + rise - (rafterLen / 2) * Math.sin(slope);
        const midSpan = (side * (run + eave)) / 2;
        out.push({
          id: uid('bg'),
          kind: 'barge',
          c: alongX ? [u, midY, midSpan] : [midSpan, midY, u],
          s: alongX
            ? [rafterSec.thickness, rafterSec.width, rafterLen]
            : [rafterLen, rafterSec.width, rafterSec.thickness],
          rot: alongX
            ? { axis: [1, 0, 0], angle: side * slope }
            : { axis: [0, 0, 1], angle: -side * slope },
          lumber: { section: rafterSec, length: rafterLen },
        });
      }
    }
  }

  // Обрешётка: доска поперёк стропил. Без неё металлочерепицу не к чему крепить,
  // а в смете и раскрое доски не было вовсе — покупали «на глаз» на объекте.
  // Шаг задаёт покрытие: у металла 350 мм по модулю волны, у ондулина 450 мм,
  // под фальц — 500 мм под кляммеры. Гибкая черепица требует сплошного настила:
  // это лист, а не доска, и он учитывается весом кровельного пирога.
  if (battens) {
    const b = battens;
    const slopeRun = run + eave;
    const rows = Math.floor(slopeRun / b.spacing);
    const rafterTop = (d: number) =>
      topOfWall + rise - Math.tan(slope) * d + rafterSec.width / 2 / Math.cos(slope);
    // доска 10,6 м не продаётся: обрешётку режем по складу, а стык ставим
    // на стропило — линии стропил и есть сетка стыка
    const btStock = Math.max(1000, ridge.stock ?? 6000);
    const btParts = Math.max(1, Math.ceil(ridgeLen / btStock));
    const btBounds: number[] = [-ridgeLen / 2];
    for (let k = 1; k < btParts; k++) {
      const ideal = -ridgeLen / 2 + (ridgeLen * k) / btParts;
      let best = ideal;
      let bestD = Infinity;
      for (let i = 0; i <= positions; i++) {
        const cand = lineAt(i);
        if (cand <= btBounds[btBounds.length - 1] + 200 || cand >= ridgeLen / 2 - 200) continue;
        const d = Math.abs(cand - ideal);
        if (d < bestD) {
          bestD = d;
          best = cand;
        }
      }
      btBounds.push(best);
    }
    btBounds.push(ridgeLen / 2);
    // ряд у самого конька не ставим: он поднимался бы выше конькового бруса
    // и протыкал коньковую планку. Этот участок закрывает сам конёк.
    const ridgeTop = topOfWall + rise;
    for (const side of [-1, 1]) {
      for (let k = 1; k <= rows; k++) {
        const d = k * b.spacing;
        if (rafterTop(d) + b.thickness > ridgeTop - 5) continue;
        for (let i = 0; i < btBounds.length - 1; i++) {
          const a = Math.round(btBounds[i]);
          const c = Math.round(btBounds[i + 1]);
          const len = c - a;
          out.push({
            id: uid('bt'),
            kind: 'batten',
            // обрешётка лежит на стропилах: низ доски = верх стропила
            c: alongX
              ? [(a + c) / 2, rafterTop(d) + b.thickness / 2, side * d]
              : [side * d, rafterTop(d) + b.thickness / 2, (a + c) / 2],
            s: alongX ? [len, b.thickness, b.width] : [b.width, b.thickness, len],
            lumber: { section: { thickness: b.thickness, width: b.width }, length: len },
          });
        }
      }
    }
  }

  // Стойки под коньковый прогон: от обвязки стены до низа прогона. Без них
  // прогон 8–12 м работает на изгиб один, а стык бруса остаётся «в воздухе».
  {
    const H = topOfWall;
    // низ конькового бруса: конёк лежит на 100 мм ниже верха, высота 200 мм
    const purlinBottom = H + rise - 300;
    const postH = purlinBottom - H;
    if (postH > 80) {
      for (const u of [...new Set(ridgeSplices.map((v) => Math.round(v)))].sort((a, b) => a - b)) {
        out.push({
          id: uid('pp'),
          kind: 'post',
          c: alongX ? [u, H + postH / 2, 0] : [0, H + postH / 2, u],
          s: alongX ? [60, postH, 100] : [100, postH, 60],
          lumber: { section: { thickness: 60, width: 100 }, length: Math.round(postH) },
        });
      }
    }
  }

  // roof planes (visual only)
  for (const side of [-1, 1]) {
    out.push({
      id: uid('roofp'),
      kind: 'roof',
      c: alongX ? [0, topOfWall + rise / 2 + 20, (side * (run + eave)) / 2] : [(side * (run + eave)) / 2, topOfWall + rise / 2 + 20, 0],
      s: alongX
        ? [ridgeLen + 200, 24, rafterLen + 120]
        : [rafterLen + 120, 24, ridgeLen + 200],
      rot: alongX ? { axis: [1, 0, 0], angle: side * slope } : { axis: [0, 0, 1], angle: -side * slope },
      opacity: 0.9,
    });
  }

  return out.map((m) => ({ ...m, layer: 'roof' as const }));
}

export function roofGeometry(h: HouseConfig, roof: RoofConfig) {
  const span = roof.ridge === 'X' ? h.widthY : h.lengthX;
  const run = span / 2;
  const slope = (roof.slope * Math.PI) / 180;
  const rise = run * Math.tan(slope);
  const ridgeLen = (roof.ridge === 'X' ? h.lengthX : h.widthY) + roof.gableOverhang * 2;
  const rafterLen = (run + roof.eaveOverhang) / Math.cos(slope);
  const area = 2 * rafterLen * ridgeLen;
  return { rise, run, ridgeLen, rafterLen, area, topOfWall: h.wallHeight };
}

/**
 * Площадь стен: прямоугольники плюс треугольники фронтонов.
 * Без фронтонов площадь наружных стен занижалась на 10–15 %, а вместе с ней
 * утеплитель, обшивка и работы.
 */
export function wallArea(h: HouseConfig, frames: WallFrame[], roof?: RoofConfig) {
  let gross = 0;
  let openings = 0;
  for (const f of frames) {
    gross += f.length * h.wallHeight;
    for (const o of f.openRects) openings += o.w * o.h;
  }
  if (roof?.enabled) {
    const gables = roof.ridge === 'X' ? ['B', 'D'] : ['A', 'C'];
    const rise = (roof.ridge === 'X' ? h.widthY : h.lengthX) / 2 * Math.tan((roof.slope * Math.PI) / 180);
    const span = roof.ridge === 'X' ? h.widthY : h.lengthX;
    gross += gables.length * 0.5 * span * rise;
  }
  return { gross, openings, net: gross - openings };
}

type RectPiece = { w: number; h: number; wall: WallId; x: number; z: number; split: boolean };

/** subtract an opening rect from a sheet rect (guillotine, up to 4 pieces) */
function subtract(rect: Rect, op: Rect): Rect[] {
  if (op.x >= rect.x + rect.w || op.x + op.w <= rect.x || op.z >= rect.z + rect.h || op.z + op.h <= rect.z) {
    return [rect];
  }
  const out: Rect[] = [];
  const leftW = op.x - rect.x;
  const rightX = op.x + op.w;
  const rightW = rect.x + rect.w - rightX;
  if (leftW > 0) out.push({ x: rect.x, z: rect.z, w: leftW, h: rect.h });
  if (rightW > 0) out.push({ x: rightX, z: rect.z, w: rightW, h: rect.h });
  const midX = Math.max(rect.x, op.x);
  const midW = Math.min(rect.x + rect.w, rightX) - midX;
  if (midW > 0) {
    const bottomH = op.z - rect.z;
    const topZ = op.z + op.h;
    const topH = rect.z + rect.h - topZ;
    if (bottomH > 0) out.push({ x: midX, z: rect.z, w: midW, h: bottomH });
    if (topH > 0) out.push({ x: midX, z: topZ, w: midW, h: topH });
  }
  return out;
}

/**
 * Раскладка обшивки по стене: листы режутся под высоту, стыки вразбежку.
 * Возвращает куски в координатах стены (x — вдоль стены, z — от пола).
 */
export function sheathingPieces(
  frame: WallFrame,
  H: number,
  cfg: { short: number; long: number; minPiece: number; orientation: 'vertical' | 'horizontal' },
  opts: { stagger?: boolean; xOffset?: number; rise?: number } = {},
): RectPiece[] {
  const vertical = cfg.orientation === 'vertical';
  // лист «поперёк» стены и «вверх»
  const across = vertical ? cfg.short : cfg.long;
  const up = vertical ? cfg.long : cfg.short;
  if (across <= 0 || up <= 0) return [];
  const stagger = Boolean(opts.stagger);
  const xOff = across > 0 ? (((opts.xOffset ?? 0) % across) + across) % across : 0;

  const L = frame.length;
  // для фронтона ряды продолжаются выше стены — до вершины треугольника
  const Htot = H + (opts.rise ?? 0);
  const rows = Math.max(1, Math.ceil(Htot / up - 1e-6));
  const pieces: RectPiece[] = [];

  for (let r = 0; r < rows; r++) {
    const z0 = r * up;
    const h = Math.min(up, Htot - z0);
    if (h < 80) continue;
    // вразбежку: каждый второй ряд (гориз.) / столбец (верт.) сдвинут на пол-листа
    const rowShift = stagger && !vertical && r % 2 === 1 ? across / 2 : 0;
    // начало раскладки с учётом смещения относительно угла дома
    const firstX = -xOff + rowShift - (rowShift > 0 ? across : 0);
    const cols = Math.max(1, Math.ceil((L - firstX) / across - 1e-6));

    for (let c = 0; c < cols; c++) {
      const cellX = firstX + c * across;
      const x0 = Math.max(0, cellX);
      const x1 = Math.min(L, cellX + across);
      const w = x1 - x0;
      if (w < 80) continue;

      let cells: Rect[] = [{ x: x0, z: z0, w, h }];
      for (const op of frame.openRects) cells = cells.flatMap((cell) => subtract(cell, op));

      // фронтон: лист обрезается по наклону ската, выше линии — пустота.
      // Раньше фронтоны в раскладке обшивки не участвовали вовсе.
      if (opts.rise && opts.rise > 0) {
        const rise = opts.rise;
        // линия нижней плоскости ската над стеной (0 — у карниза, макс. — в коньке)
        const rake = (x: number) => H + rise * (1 - Math.abs((2 * x) / L - 1));
        const trimmed: Rect[] = [];
        for (const cell of cells) {
          const mid = L / 2;
          const parts =
            cell.x < mid && cell.x + cell.w > mid
              ? [
                  { ...cell, w: mid - cell.x },
                  { ...cell, x: mid, w: cell.x + cell.w - mid },
                ]
              : [cell];
          for (const part of parts) {
            // наклон линеен, поэтому минимум по краям — точная граница
            const top = Math.min(rake(part.x), rake(part.x + part.w));
            const h = Math.min(part.h, top - part.z);
            if (h >= 80) trimmed.push({ ...part, h });
          }
        }
        cells = trimmed;
      }

      for (const cell of cells) {
        if (cell.w < 80 || cell.h < 80) continue;
        // кусок «резаный», если он не целый лист или начинается/кончается не на стыке модуля
        const split =
          cell.w < across - 1 || cell.h < up - 1 || Math.abs(cell.x - x0) > 1 || Math.abs(cell.z - z0) > 1;
        pieces.push({ w: cell.w, h: cell.h, x: cell.x, z: cell.z, wall: frame.id, split });
      }
    }
  }
  return pieces;
}

/** Половое перекрытие: лаги с шагом, обвязка по периметру, обшивка, утепление. */
type FloorCfg = {
  joistThickness: number;
  joistHeight: number;
  spacing: number;
  /**
   * Отметка, на которую можно опереть столбики прогона (низ фундамента), мм.
   * `null` — опереть не на что: прогон подвешивают к лагам короткими брусками.
   */
  supportY?: number | null;
  /** толщина настила пола, мм: от неё зависит отметка «чистого пола» (0.000) */
  deckThickness?: number;
  /** длина доски на складе, мм: по ней режется прогон и ставится стык */
  stock?: number;
  /** шаг стоек, мм: стык прогона ложится на столбик по этой же сетке */
  snap?: number;
};

export function buildFloor(h: HouseConfig, floor: FloorCfg): Member[] {
  const out: Member[] = [];
  const L = h.lengthX;
  const W = h.widthY;
  const n = Math.max(1, Math.round(L / floor.spacing));
  // Чистый пол — это 0.000, из него считаются стены. Значит лаги висят НИЖЕ
  // настила, а настил занимает верхние 20 мм: иначе настил вставал в толщу
  // нижней обвязки стены, а обвязка перекрытия не доставала до фундамента.
  const dt = Math.max(0, floor.deckThickness ?? 20);
  const joistTop = -dt;
  const joistMid = joistTop - floor.joistHeight / 2;
  const sec: Section = { thickness: floor.joistThickness, width: floor.joistHeight };
  // лага укладывается между продольными обвязками — концы не врезаем в доску обвязки
  const joistSpan = Math.max(200, W - 2 * floor.joistThickness);
  const beamHalf = 50; // половина толщины центрального прогона, мм
  for (let i = 0; i <= n; i++) {
    const x = -L / 2 + (i * L) / n;
    // крайние лаги — это и есть торцевая обвязка, отдельной доской их не дублируем
    if (Math.abs(Math.abs(x) - L / 2) < 1) continue;
    if (W > 4500) {
      // С прогоном по центру лага — две доски, стык строго НА прогоне: каждая
      // половина опирается на прогон и на обвязку. Раньше лага шла цельной на
      // 7–10 м (такой доски не продают), а её стык из раскроя попадал куда
      // угодно, лишь бы кратно шагу стоек.
      const len = Math.round(W / 2 - floor.joistThickness - beamHalf);
      for (const side of [-1, 1]) {
        const zc = (side * (W / 2 - floor.joistThickness - beamHalf)) / 2;
        out.push({
          id: uid('fj'),
          kind: 'joist',
          c: [x, joistMid, zc],
          s: [floor.joistThickness, floor.joistHeight, len],
          lumber: { section: sec, length: len },
        });
      }
    } else {
      out.push({
        id: uid('fj'),
        kind: 'joist',
        c: [x, joistMid, 0],
        s: [floor.joistThickness, floor.joistHeight, joistSpan],
        lumber: { section: sec, length: joistSpan },
      });
    }
  }
  // rim joists (обвязка по периметру): продольные идут во всю длину, торцевые
  // встают МЕЖДУ ними — иначе на углах перекрытия две доски лежали друг в друге
  for (const z of [-W / 2, W / 2]) {
    out.push({
      id: uid('rim'),
      kind: 'rim',
      c: [0, joistMid, z],
      s: [L, floor.joistHeight, floor.joistThickness],
      lumber: { section: sec, length: L },
    });
  }
  const rimSpan = Math.max(200, W - 2 * floor.joistThickness);
  for (const x of [-L / 2, L / 2]) {
    out.push({
      id: uid('rim'),
      kind: 'rim',
      c: [x, joistMid, 0],
      s: [floor.joistThickness, floor.joistHeight, rimSpan],
      lumber: { section: sec, length: rimSpan },
    });
  }
  // Прогон по центру нужен, когда пролёт лаг больше 4,5 м. Он лежит ПОД лагами
  // и опирается на столбики с подушками на глубине подошвы фундамента — тогда
  // нагрузка уходит в грунт, а не «висит» под полом. Без фундамента опереть
  // не на что: прогон работает как балка по обвязке, опор не рисуем.
  if (W > 4500) {
    const beamTop = joistTop - floor.joistHeight;
    const beamH = 180;
    const beamBottom = beamTop - beamH;
    const beamSec: Section = { thickness: 100, width: beamH };
    const support = floor.supportY;
    // Стык прогона — только над столбиком. Длину сегмента считаем тем же
    // правилом, что и раскрой (кратно шагу стоек), иначе на объекте брус
    // 6000 приходит на дом длиной 10 м, а прибить стык не к чему.
    const stock = Math.max(1000, floor.stock ?? 6000);
    const snap = Math.max(50, floor.snap ?? 625);
    const parts = Math.max(1, Math.ceil(L / stock));
    let seg = Math.round(L / parts / snap) * snap;
    if (seg < 300) seg = Math.ceil(L / parts);
    if (seg * (parts - 1) >= L) seg = Math.ceil(L / parts);
    const bounds: number[] = [];
    for (let i = 0; i < parts; i++) bounds.push(-L / 2 + i * seg);
    bounds.push(L / 2);
    // промежуточные столбики: сегмент прогона не должен работать пролётом
    // больше 2,8 м — иначе 100×180 прогибается под полом
    const supports: number[] = [...bounds];
    for (let i = 1; i < bounds.length; i++) {
      const gap = bounds[i] - bounds[i - 1];
      const extra = Math.floor(gap / 2800);
      for (let k = 1; k <= extra; k++) supports.push(bounds[i - 1] + (gap * k) / (extra + 1));
    }
    supports.sort((a, b) => a - b);
    for (let i = 0; i < parts; i++) {
      const x0 = bounds[i];
      const x1 = bounds[i + 1];
      const len = Math.round(x1 - x0);
      out.push({
        id: uid('beam'),
        kind: 'beam',
        c: [(x0 + x1) / 2, beamTop - beamH / 2, 0],
        s: [len, beamH, 100],
        lumber: { section: beamSec, length: len },
      });
    }
    if (support != null && support < beamBottom - 40) {
      const postH = Math.round(beamBottom - support);
      for (const x of supports) {
        out.push({
          id: uid('col'),
          kind: 'column',
          // верх столбика — низ прогона: брус лежит на столбике, не наоборот
          c: [x, beamBottom - postH / 2, 0],
          s: [100, postH, 100],
          lumber: { section: { thickness: 100, width: 100 }, length: postH },
        });
        out.push({
          id: uid('pad'),
          kind: 'foundation',
          c: [x, support - 100, 0],
          s: [400, 200, 400],
        });
      }
    }
  }

  // Перемычки (blocking) ставятся по правилам, а не «на всякий случай»:
  //   • обязательно НАД опорой — вдоль центрального прогона, иначе лаги на
  //     опоре играют и выворачиваются (СП 31-105-2002 п. 5.3.3);
  //   • в пролёте — только если свободный пролёт больше 4 м.
  // Раньше это были доски на всю ширину дома с шагом 2 м: в 3D «настил из
  // дощечек», в смете — лишний пиломатериал без пользы.
  const blockRows: number[] = [];
  if (W > 4500) {
    blockRows.push(0); // над прогоном
  } else if (W > 4000) {
    blockRows.push(0);
    if (W > 7500) blockRows.push(-W / 4, W / 4);
  }
  for (const z of blockRows) {
    for (let j = 0; j < n; j++) {
      const x0 = -L / 2 + (j * L) / n;
      const x1 = -L / 2 + ((j + 1) * L) / n;
      const cx = (x0 + x1) / 2;
      const len = Math.max(60, x1 - x0 - floor.joistThickness);
      out.push({
        id: uid('blk'),
        kind: 'block',
        c: [cx, joistMid, z],
        s: [len, floor.joistHeight - 10, floor.joistThickness],
        lumber: { section: sec, length: Math.round(len) },
      });
    }
  }

  // deck (обшивка пола) — визуально
  out.push({
    id: uid('deck'),
    kind: 'frame',
    c: [0, -dt / 2, 0],
    s: [L, dt, W],
    opacity: 0.55,
  });
  return out.map((m) => ({ ...m, layer: 'floor' as const }));
}

export interface FoundationPlan {
  members: Member[];
  piles: number;
  points: { x: number; z: number }[];
  length: number;
  volumeConcrete: number;
}

/** Свайный / ленточный фундамент: точки, сваи, ростверк. */
export function buildFoundation(
  h: HouseConfig,
  type: string,
  spacing: number,
  /** глубина промерзания, м: пятно сваи должно быть ниже неё (СП 24.13330) */
  frostDepth = 1.4,
  /**
   * низ перекрытия, мм (0 — пола нет). Верх фундамента встаёт ровно под обвязку
   * перекрытия: раньше сваи и лента начинались от нуля и прорастали сквозь лаги.
   */
  topY = 0,
): FoundationPlan {
  const out: Member[] = [];
  const L = h.lengthX;
  const W = h.widthY;
  const points: { x: number; z: number }[] = [];
  if (type === 'none') return { members: out, piles: 0, points, length: 0, volumeConcrete: 0 };

  if (type === 'strip') {
    const t = 300;
    // подошва ленты должна лежать на глубине промерзания (СП 24.13330 п. 5.5),
    // а не «500 мм на глаз»: при промерзании 1,4 м блок просто вспучило бы
    const hgt = Math.max(500, Math.round(frostDepth * 1000 - topY) + 100);
    for (const z of [-W / 2, W / 2]) {
      out.push({ id: uid('fs'), kind: 'foundation', c: [0, topY - hgt / 2, z], s: [L + t * 2, hgt, t] });
    }
    for (const x of [-L / 2, L / 2]) {
      out.push({ id: uid('fs'), kind: 'foundation', c: [x, topY - hgt / 2, 0], s: [t, hgt, W + t * 2] });
    }
    const length = 2 * (L + W) + 4 * t;
    return { members: out.map((m) => ({ ...m, layer: 'foundation' as const })), piles: 0, points, length, volumeConcrete: (length * t * hgt) / 1e9 };
  }

  const nx = Math.max(2, Math.round(L / spacing) + 1);
  const nz = Math.max(2, Math.round(W / spacing) + 1);
  for (let i = 0; i < nx; i++) {
    for (let j = 0; j < nz; j++) {
      const edge = i === 0 || i === nx - 1 || j === 0 || j === nz - 1;
      if (!edge) {
        // внутренние сваи только если пролёт большой
        if (L > 8000 && W > 8000 && i % 2 === 0 && j % 2 === 0) {
          /* keep */
        } else continue;
      }
      const x = -L / 2 + (i * L) / (nx - 1);
      const z = -W / 2 + (j * W) / (nz - 1);
      points.push({ x, z });
      // ствол сваи уходит ниже глубины промерзания (+300 мм на несущий слой);
      // при глубоком промерзании 1,8 м перестало быть «заглушкой»
      // УШП — плита на грунте: её подушка тоже закладывается ниже промерзания
      const pileH =
        type === 'usp'
          ? Math.max(400, Math.round(frostDepth * 1000 - topY) + 100)
          : Math.max(1800, Math.round(frostDepth * 1000) + 300);
      out.push({
        id: uid('pile'),
        kind: 'pile',
        c: [x, topY - pileH / 2, z],
        s: [type === 'usp' ? 300 : 108, pileH, type === 'usp' ? 300 : 108],
      });
    }
  }
  // ростверк (обвязочный брус по сваям) — под обвязкой перекрытия, а не в её толще
  const rim = 100;
  for (const z of [-W / 2, W / 2]) {
    out.push({ id: uid('gr'), kind: 'foundation', c: [0, topY - rim / 2, z], s: [L + 200, rim, 150] });
  }
  for (const x of [-L / 2, L / 2]) {
    out.push({ id: uid('gr'), kind: 'foundation', c: [x, topY - rim / 2, 0], s: [150, rim, W + 200] });
  }
  return { members: out.map((m) => ({ ...m, layer: 'foundation' as const })), piles: points.length, points, length: 0, volumeConcrete: 0 };
}

/** Покрытие кровли листами: считаем листы и раскладку по скатам. */
export function coatingLayout(
  rg: { rafterLen: number; ridgeLen: number },
  sheetW: number,
  sheetL: number,
  /** полезная ширина листа, мм: у металлочерепицы лист 1180 ложится 1100 */
  effectiveW = sheetW,
): { sheets: number; area: number; rows: number; perRow: number; cutPct: number } {
  const slopeLen = rg.rafterLen;
  const rows = Math.ceil(slopeLen / sheetL);
  const perRow = Math.ceil(rg.ridgeLen / Math.max(100, effectiveW));
  const perSlope = rows * perRow;
  const sheets = perSlope * 2;
  const area = (sheets * effectiveW * sheetL) / 1e6;
  const needed = (2 * slopeLen * rg.ridgeLen) / 1e6;
  return { sheets, area, rows, perRow, cutPct: area > 0 ? ((area - needed) / area) * 100 : 0 };
}
