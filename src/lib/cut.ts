import type {
  Board,
  CutGroup,
  Pack2DResult,
  PackedPiece,
  PieceLabel,
  Section,
  SheetLayout,
} from './types';

export interface PieceReq {
  id: string;
  len: number;
  role: string;
  section: Section;
  /** узел дома: по нему раскрой группируется в порядке сборки */
  label?: PieceLabel;
}

/**
 * 1D bin packing with kerf + best-fit-decreasing and a light local search.
 * Returns boards and pieces too long for the stock.
 */
export function pack1D(
  pieces: PieceReq[],
  stock: number,
  kerf = 4,
): { boards: Board[]; overlong: { len: number; role: string; count: number }[] } {
  const overlongMap = new Map<number, { len: number; role: string; count: number }>();
  const usable = pieces
    .filter((p) => {
      if (p.len > stock) {
        const cur = overlongMap.get(p.len);
        if (cur) cur.count++;
        else overlongMap.set(p.len, { len: p.len, role: p.role, count: 1 });
        return false;
      }
      return true;
    })
    .sort((a, b) => b.len - a.len);

  const boards: Board[] = [];
  const open: Board[] = [];

  for (const p of usable) {
    // best fit: tightest remaining board that still fits
    let best: Board | null = null;
    let bestRest = Infinity;
    for (const b of open) {
      const rest = stock - b.used;
      const need = p.len + (b.cuts.length ? kerf : 0);
      if (need <= rest && rest - need < bestRest) {
        best = b;
        bestRest = rest - need;
      }
    }
    if (best) {
      best.used += p.len + (best.cuts.length ? kerf : 0);
      best.cuts.push({ len: p.len, role: p.role, id: p.id, piece: p.label });
      if (stock - best.used < 120) open.splice(open.indexOf(best), 1);
    } else {
      const b: Board = {
        index: boards.length + 1,
        cuts: [{ len: p.len, role: p.role, id: p.id, piece: p.label }],
        used: p.len,
        stock,
      };
      boards.push(b);
      open.push(b);
    }
  }

  return {
    boards,
    overlong: [...overlongMap.values()].sort((a, b) => a.len - b.len),
  };
}

/** Bin packing against several stock lengths — picks the cheapest combination. */
function packMulti(
  pieces: PieceReq[],
  stocks: number[],
  kerf = 4,
  section?: Section,
  priceM3 = 0,
): { boards: Board[]; overlong: { len: number; role: string; count: number }[] } {
  const sorted = [...stocks].sort((a, b) => a - b);
  // цена доски пропорциональна её длине: «дешевле за метр» — то же самое, что короче
  const priceOf = (l: number) =>
    section && priceM3 > 0 ? (l * section.thickness * section.width * priceM3) / 1e9 : l;
  const overlongMap = new Map<number, { len: number; role: string; count: number }>();
  const work = pieces
    .filter((p) => {
      const max = sorted[sorted.length - 1];
      if (p.len > max) {
        const cur = overlongMap.get(p.len);
        if (cur) cur.count++;
        else overlongMap.set(p.len, { len: p.len, role: p.role, count: 1 });
        return false;
      }
      return true;
    })
    .sort((a, b) => b.len - a.len);

  const boards: Board[] = [];
  let index = 0;

  for (const p of work) {
    // 1) try to squeeze into an existing board (tightest leftover first).
    // Доски, где остаток меньше самой короткой детали и пропила, из перебора
    // выбывают: раньше мы «примеряли» и их, и пустой остаток всегда выигрывал,
    // но влезть в него уже ничего не могло.
    let best: Board | null = null;
    let bestRest = Infinity;
    for (const b of boards) {
      const rest = b.stock - b.used;
      if (rest < p.len + kerf) continue;
      const need = p.len + (b.cuts.length ? kerf : 0);
      if (rest - need < bestRest) {
        best = b;
        bestRest = rest - need;
      }
    }
    if (best) {
      best.used += p.len + (best.cuts.length ? kerf : 0);
      best.cuts.push({ len: p.len, role: p.role, id: p.id, piece: p.label });
      continue;
    }
    // 2) otherwise open the smallest stock that fits, preferring better price/length value
    const candidates = sorted.filter((l) => l >= p.len);
    let chosen = candidates[0];
    let bestScore = Infinity;
    for (const l of candidates) {
      // favour stock whose leftover after this piece is small, penalise price
      const score = (l - p.len) / l + (priceOf(l) / l) * 0.5;
      if (score < bestScore) {
        bestScore = score;
        chosen = l;
      }
    }
    boards.push({
      index: ++index,
      cuts: [{ len: p.len, role: p.role, id: p.id, piece: p.label }],
      used: p.len,
      stock: chosen,
    });
  }

  return { boards, overlong: [...overlongMap.values()].sort((a, b) => a.len - b.len) };
}

/**
 * Длинномеры режем на сегменты по максимальной длине склада — со стыком на стойке.
 * Длины сегментов округляются до шага стоек: только тогда стык реально попадает
 * на стойку (раньше выходило «4431 мм» — такое некуда прибить).
 */
function spliceOverlong(
  pieces: PieceReq[],
  maxStock: number,
  /** шаг стоек, мм: стык ставится на стойку, поэтому длина сегмента кратна ему */
  step = 50,
): { list: PieceReq[]; spliced: { len: number; role: string; count: number; seg: number; parts: number }[] } {
  const out: PieceReq[] = [];
  // seg/parts пишем сразу: панель и отчёт показывают, какая доска реально ляжет
  // в раскрой, а не пересчитывают сегмент заново по своей формуле
  const spliced = new Map<number, { len: number; role: string; count: number; seg: number; parts: number }>();
  // кратность шагу стоек (не меньше 50 мм): сегмент 4431 мм не к чему прибить,
  // а 4375 мм при шаге 625 ложится стыком ровно на стойку
  const snap = Math.max(50, Math.min(step, 1200));
  for (const p of pieces) {
    if (p.len <= maxStock) {
      out.push(p);
      continue;
    }
    // Сегменты по возможности равные, кратные шагу стоек, последний — остаток.
    // Раньше «обрезание по максимальной длине» шло после «выравнивания», и при
    // складе 3000 стропило 5188 резалось на 2500 + 2500 = 5000 — деталь короче
    // конструкции на 188 мм. Теперь число частей подбирается так, чтобы остаток
    // тоже влез в доску и сумма сегментов была не меньше детали.
    let n = Math.max(2, Math.ceil(p.len / maxStock));
    let seg = 0;
    for (; n <= 20; n++) {
      const cand = Math.ceil(p.len / n / snap) * snap; // ровные части, вверх до шага
      const rest = p.len - cand * (n - 1);
      if (cand <= maxStock && cand > 0 && rest > 0 && rest <= maxStock) {
        seg = cand;
        break;
      }
    }
    if (!seg) {
      // страховка: ровно пополам, без кратности — сумма всё равно не меньше детали
      n = 2;
      seg = Math.ceil(p.len / 2);
    }
    for (let i = 0; i < n; i++) {
      const len = i === n - 1 ? p.len - seg * (n - 1) : seg;
      out.push({ ...p, id: `${p.id}~${i}`, len, role: `${p.role} (стык ${i + 1}/${n})` });
    }
    const cur = spliced.get(p.len);
    if (cur) cur.count++;
    else spliced.set(p.len, { len: p.len, role: p.role, count: 1, seg, parts: n });
  }
  return { list: out, spliced: [...spliced.values()] };
}

/**
 * Цена одной доски: объём × цена за м³. Сечение — своё у группы (стропило 60×220
 * стоит не как стойка 60×160), поэтому цена не может считаться по сечению каркаса.
 */
function boardPrice(stock: number, section: Section, priceM3: number) {
  return (stock * section.thickness * section.width * priceM3) / 1e9;
}

export function cutGroups(
  pieces: PieceReq[],
  stock: number | number[],
  /** цена пиломатериала за м³ — доска считается по своему сечению и длине */
  lumberPriceM3 = 0,
  /** шаг стоек, мм: по нему округляются сегменты стыка */
  step = 50,
): CutGroup[] {
  const stocks = Array.isArray(stock) ? stock : [stock];
  const maxStock = Math.max(...stocks);
  const groups = new Map<string, PieceReq[]>();
  for (const p of pieces) {
    const key = `${p.section.thickness}x${p.section.width}`;
    const g = groups.get(key);
    if (g) g.push(p);
    else groups.set(key, [p]);
  }
  const out: CutGroup[] = [];
  const groupSpliced = new Map<string, { len: number; role: string; count: number; seg: number; parts: number }[]>();
  for (const [key, rawList] of groups) {
    const { list, spliced } = spliceOverlong(rawList, maxStock, step);
    // стыки относятся только к своей группе сечения
    groupSpliced.set(key, spliced);
    const section = list[0].section;
    const longest = Math.max(...list.map((p) => p.len));
    if (stocks.length > 1) {
      // несколько складов: упаковщик сам выбирает доску под каждую деталь,
      // поэтому единая длина stock здесь не нужна (раньше считалась и терялась)
      const { boards, overlong } = packMulti(list, stocks, 4, section, lumberPriceM3);
      const placedLength = boards.reduce((s, b) => s + b.cuts.reduce((x, c) => x + c.len, 0), 0);
      const cap = boards.reduce((s, b) => s + b.stock, 0);
      const cost = boards.reduce((s, b) => s + boardPrice(b.stock, section, lumberPriceM3), 0);
      out.push({
        key,
        section,
        stock: 0,
        boards,
        totalPieces: list.length,
        totalLength: placedLength,
        volume:
          (list.reduce((s, p) => s + p.len, 0) * section.thickness * section.width) / 1e9,
        wastePct: cap ? ((cap - placedLength) / cap) * 100 : 0,
        cost,
        overlong,
        spliced,
      });
      continue;
    }
    const stockLen = stocks.some((s) => longest > s) ? Math.max(...stocks, longest) : Math.max(...stocks);
    const { boards, overlong } = pack1D(list, stockLen);
    const totalLength = boards.reduce((s, b) => s + b.cuts.reduce((x, c) => x + c.len, 0), 0);
    const usedBoardLen = boards.reduce((s, b) => s + b.used, 0);
    out.push({
      key,
      section,
      stock: stockLen,
      boards,
      totalPieces: list.length,
      totalLength,
      volume: (totalLength * section.thickness * section.width) / 1e9,
      wastePct: usedBoardLen ? ((usedBoardLen - totalLength) / usedBoardLen) * 100 : 0,
      cost: boards.reduce((s, b) => s + boardPrice(b.stock, section, lumberPriceM3), 0),
      overlong,
      spliced: groupSpliced.get(key) ?? [],
    });
  }
  return out.sort((a, b) => b.volume - a.volume);
}

/** MaxRects 2D bin packing (best short side fit) with rotation. */
export function pack2D(
  pieces: PackedPiece[],
  sheetW: number,
  sheetH: number,
  gap = 3,
): Pack2DResult {
  const large: PackedPiece[] = [];
  const fit = pieces
    .filter((p) => {
      const ok = (p.w <= sheetW && p.h <= sheetH) || (p.h <= sheetW && p.w <= sheetH);
      if (!ok) large.push(p);
      return ok;
    })
    .sort((a, b) => Math.max(b.w, b.h) - Math.max(a.w, a.h) || b.w * b.h - a.w * a.h);

  interface R {
    x: number;
    y: number;
    w: number;
    h: number;
  }
  const sheets: SheetLayout[] = [];
  let usedArea = 0;
  let free: R[] = [];
  const freeBySheet: R[][] = [];

  const newSheet = () => {
    sheets.push({ index: sheets.length + 1, pieces: [], usedArea: 0 });
    free = [{ x: 0, y: 0, w: sheetW, h: sheetH }];
  };

  const findSpot = (w: number, h: number) => {
    let best: { x: number; y: number; rotated: boolean; score: number } | null = null;
    for (const fr of free) {
      for (const rot of [false, true]) {
        const pw = rot ? h : w;
        const ph = rot ? w : h;
        if (pw > fr.w + 0.01 || ph > fr.h + 0.01) continue;
        const shortSide = Math.min(fr.w - pw, fr.h - ph);
        const longSide = Math.max(fr.w - pw, fr.h - ph);
        const score = shortSide * 1000 + longSide;
        if (!best || score < best.score) best = { x: fr.x, y: fr.y, rotated: rot, score };
      }
    }
    return best;
  };

  const splitFree = (placed: R) => {
    const out: R[] = [];
    for (const fr of free) {
      const intersects =
        placed.x < fr.x + fr.w && placed.x + placed.w > fr.x && placed.y < fr.y + fr.h && placed.y + placed.h > fr.y;
      if (!intersects) {
        out.push(fr);
        continue;
      }
      if (placed.y > fr.y) out.push({ x: fr.x, y: fr.y, w: fr.w, h: placed.y - fr.y });
      if (placed.y + placed.h < fr.y + fr.h)
        out.push({ x: fr.x, y: placed.y + placed.h, w: fr.w, h: fr.y + fr.h - (placed.y + placed.h) });
      if (placed.x > fr.x) out.push({ x: fr.x, y: fr.y, w: placed.x - fr.x, h: fr.h });
      if (placed.x + placed.w < fr.x + fr.w)
        out.push({ x: placed.x + placed.w, y: fr.y, w: fr.x + fr.w - (placed.x + placed.w), h: fr.h });
    }
    // prune contained rects
    const pruned = out.filter(
      (a, i) =>
        !out.some(
          (b, j) =>
            i !== j &&
            a.x >= b.x - 0.01 &&
            a.y >= b.y - 0.01 &&
            a.x + a.w <= b.x + b.w + 0.01 &&
            a.y + a.h <= b.y + b.h + 0.01 &&
            (a.w < b.w - 0.01 || a.h < b.h - 0.01 || i > j),
        ),
    );
    free = pruned.map((r) => ({ ...r, w: Math.max(0, r.w - gap), h: Math.max(0, r.h - gap) }));
  };

  const place = (sheetIndex: number, p: PackedPiece, spot: { x: number; y: number; rotated: boolean }) => {
    const w = spot.rotated ? p.h : p.w;
    const h = spot.rotated ? p.w : p.h;
    sheets[sheetIndex].pieces.push({ ...p, x: spot.x, y: spot.y, rotated: spot.rotated });
    splitFree({ x: spot.x, y: spot.y, w, h });
  };

  for (const p of fit) {
    let idx = -1;
    let spot: { x: number; y: number; rotated: boolean; score: number } | null = null;
    for (let i = sheets.length - 1; i >= 0; i--) {
      const saved = free;
      free = freeBySheet[i];
      const s = findSpot(p.w, p.h);
      free = saved;
      if (s) {
        idx = i;
        spot = s;
        break;
      }
    }
    if (idx === -1 || !spot) {
      newSheet();
      freeBySheet.push(free);
      idx = sheets.length - 1;
      spot = findSpot(p.w, p.h)!;
    }
    free = freeBySheet[idx];
    place(idx, p, spot);
    freeBySheet[idx] = free;
    usedArea += p.w * p.h;
  }

  for (const sh of sheets) sh.usedArea = sh.pieces.reduce((s, p) => s + p.w * p.h, 0);
  const sheetArea = sheets.length * sheetW * sheetH;
  return {
    sheets,
    pieces: fit.length,
    sheetArea,
    usedArea,
    wastePct: sheetArea ? ((sheetArea - usedArea) / sheetArea) * 100 : 0,
    large,
  };
}

export function fmt(n: number, d = 0) {
  return n.toLocaleString('ru-RU', { minimumFractionDigits: d, maximumFractionDigits: d });
}

export function money(n: number) {
  return `${fmt(Math.round(n))} ₽`;
}
