import type {
  CutGroup,
  MaterialRow,
  Opening,
  PackedPiece,
  Project,
  RoofCoating,
  SheetMaterial,
  WallId,
} from './types';
import {
  autoHeader,
  buildFloor,
  buildFoundation,
  buildFraming,
  buildRoof,
  coatingLayout,
  battenSpec,
  roofGeometry,
  sheathingPieces,
  wallFrames,
  wallArea,
  type WallFrame,
} from './geometry';
import { cutGroups, pack2D, type PieceReq } from './cut';
import { plural } from './plural';
import {
  ALPHA_EXT_FLOOR,
  ALPHA_EXT_VENT,
  bending,
  pileCheck,
  requiredR,
  snowLoad,
  studCheck,
  thermalEnvelope,
  type LayerSpec,
} from './engineering';

export const COATING_LABEL: Record<string, string> = {
  metal: 'Металлочерепица',
  seam: 'Фальцевая кровля',
  shingle: 'Гибкая черепица',
  ondulin: 'Ондулин',
  none: 'Без покрытия',
};

export const REGIONS: { name: string; gsop: number; tOutside: number; snow: number }[] = [
  { name: 'Москва', gsop: 4552, tOutside: -25, snow: 3 },
  { name: 'Санкт-Петербург', gsop: 4796, tOutside: -24, snow: 3 },
  { name: 'Казань', gsop: 5140, tOutside: -30, snow: 4 },
  { name: 'Екатеринбург', gsop: 5760, tOutside: -32, snow: 3 },
  { name: 'Новосибирск', gsop: 6476, tOutside: -37, snow: 4 },
  { name: 'Краснодар', gsop: 2680, tOutside: -18, snow: 2 },
  { name: 'Сочи', gsop: 1560, tOutside: -10, snow: 1 },
  { name: 'Якутск', gsop: 11280, tOutside: -51, snow: 2 },
  { name: 'Мурманск', gsop: 5900, tOutside: -29, snow: 4 },
  { name: 'Владивосток', gsop: 4280, tOutside: -21, snow: 2 },
];

export const PRESETS = [
  { id: 'de-kvh', name: 'Германия KVH', t: 60, w: 160, spacing: 625, note: 'Тёплый каркас, шаг 625' },
  { id: 'fi-48', name: 'Финляндия 48×198', t: 48, w: 198, spacing: 600, note: 'Тёплый каркас, шаг 600' },
  { id: 'ru-50', name: 'Россия 50×150', t: 50, w: 150, spacing: 600, note: 'Классика, шаг 600' },
  { id: 'ca-38', name: 'Канада 38×140', t: 38, w: 140, spacing: 400, note: 'Прочный, шаг 400' },
  { id: 'eco-50', name: 'Эконом 50×100', t: 50, w: 100, spacing: 600, note: 'Бытовка / гараж' },
];

/**
 * Проёмы демо-дома. Специально разные: панорамное окно гостиной, входная дверь,
 * окно спальни, узкое окно санузла, дверь на террасу. Одинаковые окна во всех
 * стенах не показывали, что приложение умеет — и выглядели как заглушка.
 * Сетка 10 × 7,5 м: 16 секций по 625 мм по длине, 12 по ширине.
 */
export const DEFAULT_OPENINGS: Opening[] = [
  // стена A (фасад, 10000 мм, линия = 625 мм)
  { id: 'o1', wall: 'A', kind: 'window', line: 1, bays: 4, width: 2400, bottom: 600, top: 2300, header: 0, supports: 2 },
  { id: 'o2', wall: 'A', kind: 'door', line: 8, bays: 2, width: 1000, bottom: 0, top: 2100, header: 0, supports: 1 },
  { id: 'o3', wall: 'A', kind: 'window', line: 12, bays: 2, width: 1400, bottom: 800, top: 2200, header: 0, supports: 1 },
  // стена B (левый фронтон, 7500 мм)
  { id: 'o4', wall: 'B', kind: 'window', line: 7, bays: 2, width: 1200, bottom: 900, top: 2200, header: 0, supports: 1 },
  { id: 'o5', wall: 'B', kind: 'window', line: 2, bays: 1, width: 700, bottom: 1500, top: 2100, header: 0, supports: 0 },
  // стена C (задняя, 10000 мм)
  { id: 'o6', wall: 'C', kind: 'window', line: 3, bays: 3, width: 1800, bottom: 700, top: 2200, header: 0, supports: 1 },
  { id: 'o7', wall: 'C', kind: 'window', line: 12, bays: 2, width: 1200, bottom: 900, top: 2200, header: 0, supports: 1 },
  // стена D (правый фронтон): дверь на террасу и окно кухни
  { id: 'o8', wall: 'D', kind: 'door', line: 3, bays: 2, width: 900, bottom: 0, top: 2100, header: 0, supports: 1 },
  { id: 'o9', wall: 'D', kind: 'window', line: 8, bays: 2, width: 1200, bottom: 900, top: 2200, header: 0, supports: 1 },
];

export const DEFAULT_PROJECT: Project = {
  name: 'Каркасный дом «Аврора»',
  client: 'Иванов И. И.',
  address: 'Ленинградская обл., п. Сосново',
  house: { lengthX: 10000, widthY: 7500, sectionsX: 16, sectionsY: 12, wallHeight: 2700 },
  board: {
    thickness: 60,
    width: 160,
    spacing: 625,
    autoSpacing: true,
    topStrapping: 1,
    corner: 'stack',
  },
  openings: DEFAULT_OPENINGS,
  wallSheathing: {
    enabled: true,
    short: 1250,
    long: 2500,
    thickness: 15,
    minPiece: 300,
    stagger: true,
    orientation: 'vertical',
  },
  innerSheathing: {
    enabled: true,
    short: 1250,
    long: 2800,
    thickness: 12,
    minPiece: 300,
    stagger: false,
    orientation: 'vertical',
  },
  insulation: { enabled: true, thickness: 150, roofThickness: 200, density: 38 },
  roof: {
    enabled: true,
    slope: 35,
    rafterThickness: 60,
    // 220 мм — чтобы в стропило влез утеплитель 200 мм и кровля проходила по теплу
    rafterHeight: 220,
    joistThickness: 60,
    joistHeight: 160,
    eaveOverhang: 500,
    gableOverhang: 300,
    ridge: 'X',
    collars: 'auto',
    spacing: 625,
  },
  prices: {
    lumberM3: 24000,
    sheet15: 1180,
    sheet12: 890,
    insulationM2: 640,
    membraneM2: 95,
    fastenersM3: 3200,
    laborM2: 4200,
    delivery: 18000,
    marginPct: 12,
    budget: 1500000,
    sheet18: 1450,
    sheet22: 1780,
    deckBoardM: 1100,
    concreteM3: 9500,
    laborRoofM2: 900,
    laborFloorM2: 650,
    foundationM: 0,
    ridgeM: 420,
    underlayM2: 120,
    // тариф на электроэнергию (или приведённая цена газа/дров в ₽/кВт·ч)
    energyKwh: 6.5,
  },
  floor: {
    enabled: true,
    joistThickness: 60,
    joistHeight: 200,
    spacing: 625,
    deck: 'osb18',
    insulation: true,
    insulationThickness: 200,
  },
  // 25 кН — Ж/б свая 108 мм по табличным данным в слабых грунтах,
  // 1,4 м — глубина промерзания для Санкт-Петербурга
  foundation: { type: 'piles', pileSpacing: 2000, unitPrice: 0, pileCapacity: 40, frostDepth: 1.4 },
  frames: 'double',
  thermal: { region: 'Санкт-Петербург', lambda: 0.038, tIn: 21, humidity: 'normal', vaporBarrier: true },
  loads: { snowRegion: 3, windRegion: 2, floorLive: 150, roofDeck: 12 },
  coating: { type: 'metal', priceM2: 720, sheetW: 1180, sheetL: 2000, underlayment: true },
  branding: { company: 'СтройДом СПб', phone: '+7 (812) 000-00-00', site: 'stroy-dom.ru', manager: 'Рустам С.', accent: '#7c2ef5' },
  stockLengths: [6000, 4000],
};

export interface Computed {
  frames: WallFrame[];
  members: ReturnType<typeof buildFraming>['members'];
  cuts: CutGroup[];
  sheetMaterials: SheetMaterial[];
  materials: MaterialRow[];
  totals: {
    volume: number;
    lumber: number;
    sheets: number;
    sheetArea: number;
    area: number;
    netWall: number;
    grossWall: number;
    openingArea: number;
      roofArea: number;
    floorArea: number;
    rafterLen: number;
    volumeWithWaste: number;
    wastePct: number;
    studs: number;
    pieces: number;
    cutLength: number;
    weight: number;
    weightLumber: number;
    weightSheets: number;
    weightRoof: number;
    weightFloor: number;
    perM2Weight: number;
  };
  thermal: {
    rWall: number;
    rRoof: number;
    rFloor: number;
    /** средневзвешенное по фасаду, с окнами */
    rWallAvg: number;
    rWindow: number;
    uWall: number;
    gsop: number;
    /** запас по точке росы на внутренней поверхности стены, °С */
    dewMargin: number;
    dewPoint: number;
    surfaceTemp: number;
    tOut: number;
    /** коэффициент теплотехнической однородности каркасной стены */
    homogeneity: number;
    /** где может выпасть конденсат */
    condensPlane: string | null;
    vaporRIn: number;
    vaporFlux: number;
    condensateYear: number;
    vaporOk: boolean;
    /** доля остекления фасада */
    glazingShare: number;
    /**
     * Годовой расход тепла, кВт·ч, по ГСОП: (Q_стен + Q_кровли + Q_пола + Q_окон + Q_инфильтрации) × ГСОП,
     * то есть полные теплопотери при полной разнице температур за весь отопительный период.
     */
    heatYear: number;
    /** мощность на отопление при расчётной уличной температуре, кВт — на неё подбирают котёл */
    heatPower: number;
    /** удельный расход на м², кВт·ч/(м²·год) — по нему сравнивают дома */
    heatPerM2: number;
    req: { wall: number; roof: number; floor: number; window: number };
    layers: { name: string; r: number; mu: number }[];
  };
  loads: {
    roofWeight: number;
    snow: number;
    snowGround: number;
    wind: number;
    windPressure: number;
    rafterLoad: number;
    rafterStress: number;
    rafterAllow: number;
    deflection: number;
    deflectionLimit: number;
    floorLoad: number;
    joistStress: number;
    joistAllow: number;
    joistDeflection: number;
    joistLimit: number;
    raftersOk: boolean;
    joistsOk: boolean;
    rafterUtilization: number;
    joistUtilization: number;
    /** стойка каркаса: сжатие с гибкостью */
    stud: ReturnType<typeof studCheck>;
    studsOk: boolean;
    /** свая против несущей способности */
    pile: { load: number; allow: number; utilization: number; ok: boolean; lineLoad: number; applicable: boolean };
    pilesOk: boolean;
    /** снег с учётом уклона */
    mu: number;
  };
  coating: { sheets: number; area: number; rows: number; perRow: number; cutPct: number };
  foundationInfo: {
    members: unknown[];
    piles: number;
    points: { x: number; z: number }[];
    length: number;
    volumeConcrete: number;
  };
  cost: {
    lumber: number;
    sheets: number;
    insulation: number;
    roof: number;
    consumables: number;
    foundation: number;
    labor: number;
    delivery: number;
    subtotal: number;
    margin: number;
    total: number;
    perM2: number;
  };
}

/**
 * Fills in fields missing from older saved projects / shared links,
 * so the app never breaks on a partial config.
 */
/** Актуальная версия формата проекта. Старые файлы доводит normalizeProject(). */
export const SCHEMA_VERSION = 4;

export function normalizeProject(input: Project): Project {
  const base = DEFAULT_PROJECT;
  const p: any = input && typeof input === 'object' ? input : {};
  const num = (v: unknown, fallback: number, min: number, max: number) => {
    // null / '' / bool / объект — это «нет значения», а не ноль: иначе дом 10×7 становится 10×2
    if (v === null || v === undefined || typeof v === 'boolean' || typeof v === 'object') return fallback;
    if (typeof v === 'string' && !v.trim()) return fallback;
    const n = typeof v === 'number' ? v : Number(v);
    if (!Number.isFinite(n)) return fallback;
    return Math.min(max, Math.max(min, n));
  };
  for (const key of ['prices', 'floor', 'foundation', 'thermal', 'loads', 'coating', 'branding', 'house', 'board', 'roof', 'insulation', 'wallSheathing', 'innerSheathing'] as const) {
    p[key] = { ...(base as any)[key], ...(p[key] && typeof p[key] === 'object' ? p[key] : {}) };
  }
  // устаревшие ключи старых проектов и ссылки выкидываем: в схеме 4 их нет,
  // иначе они тянулись бы через все сохранения и сбивали сравнение проектов
  delete p.board.stockLength;
  delete p.roof.sheathing;
  if (!Array.isArray(p.openings)) p.openings = structuredClone(base.openings);
  if (!Array.isArray(p.stockLengths) || !p.stockLengths.length) p.stockLengths = structuredClone(base.stockLengths);
  p.schema = SCHEMA_VERSION;
  p.stockLengths = p.stockLengths
    .map((v: unknown) => Math.round(num(v, 6000, 1200, 12000)))
    .filter((v: number, i: number, a: number[]) => a.indexOf(v) === i)
    .sort((a: number, b: number) => a - b);
  if (!p.stockLengths.length) p.stockLengths = [6000];

  const h = p.house;
  h.lengthX = Math.round(num(h.lengthX, base.house.lengthX, 2000, 40000));
  h.widthY = Math.round(num(h.widthY, base.house.widthY, 2000, 40000));
  h.wallHeight = Math.round(num(h.wallHeight, base.house.wallHeight, 2000, 6000));
  h.sectionsX = Math.round(num(h.sectionsX, base.house.sectionsX, 1, 200));
  h.sectionsY = Math.round(num(h.sectionsY, base.house.sectionsY, 1, 200));

  const b = p.board;
  b.thickness = Math.round(num(b.thickness, base.board.thickness, 20, 100));
  b.width = Math.round(num(b.width, base.board.width, 60, 400));
  b.spacing = Math.round(num(b.spacing, base.board.spacing, 200, 1200));
  if (!['stack', 'flush'].includes(b.corner)) b.corner = base.board.corner;
  b.autoSpacing = Boolean(b.autoSpacing);

  p.roof.slope = num(p.roof.slope, base.roof.slope, 0, 55);
  p.roof.eaveOverhang = Math.round(num(p.roof.eaveOverhang, base.roof.eaveOverhang, 0, 1500));
  p.roof.gableOverhang = Math.round(num(p.roof.gableOverhang, base.roof.gableOverhang, 0, 1500));
  p.roof.rafterThickness = Math.round(num(p.roof.rafterThickness, base.roof.rafterThickness, 25, 100));
  p.roof.joistThickness = Math.round(num(p.roof.joistThickness, base.roof.joistThickness, 25, 100));
  p.roof.joistHeight = Math.round(num(p.roof.joistHeight, base.roof.joistHeight, 100, 400));
  if (!['X', 'Y'].includes(p.roof.ridge)) p.roof.ridge = base.roof.ridge;
  if (!['none', 'auto', 'always'].includes(p.roof.collars)) p.roof.collars = base.roof.collars;
  p.roof.rafterHeight = Math.round(num(p.roof.rafterHeight, base.roof.rafterHeight, 100, 400));
  p.roof.spacing = Math.round(num(p.roof.spacing, base.roof.spacing, 300, 1200));
  // полезная ширина листа: по умолчанию — ширина минус нахлёст (80–90 мм)
  p.coating.effectiveW = Math.round(
    num(p.coating.effectiveW, Math.max(200, p.coating.sheetW - 80), 100, 2000),
  );
  if (p.coating.effectiveW > p.coating.sheetW) p.coating.effectiveW = p.coating.sheetW;
  p.insulation.thickness = Math.round(num(p.insulation.thickness, base.insulation.thickness, 50, 400));
  p.insulation.roofThickness = Math.round(num(p.insulation.roofThickness, p.insulation.thickness, 50, 400));
  p.thermal.lambda = num(p.thermal.lambda, base.thermal.lambda, 0.025, 0.06);
  if (!REGIONS.some((r) => r.name === p.thermal.region)) p.thermal.region = base.thermal.region;
  p.foundation.pileCapacity = Math.round(num(p.foundation.pileCapacity, base.foundation.pileCapacity, 8, 200));
  p.foundation.frostDepth = num(p.foundation.frostDepth, base.foundation.frostDepth, 0.4, 3.5);
  if (!['dry', 'normal', 'wet'].includes(p.thermal.humidity)) p.thermal.humidity = base.thermal.humidity;
  if (!['single', 'double', 'triple', 'energy'].includes(p.frames ?? '')) p.frames = base.frames;
  p.loads.roofDeck = Math.round(num(p.loads.roofDeck, base.loads.roofDeck, 0, 120));
  p.loads.floorLive = Math.round(num(p.loads.floorLive, base.loads.floorLive, 50, 500));
  p.loads.snowRegion = Math.round(num(p.loads.snowRegion, base.loads.snowRegion, 1, 8));
  p.loads.windRegion = Math.round(num(p.loads.windRegion, base.loads.windRegion, 1, 7));
  for (const k of ['wallSheathing', 'innerSheathing'] as const) {
    p[k].short = Math.round(num(p[k].short, base[k].short, 600, 3000));
    p[k].long = Math.round(num(p[k].long, base[k].long, 600, 3000));
    // толщина листа — из поставляемого ряда (9/12/15/18/22 мм): по ней считается
    // цена, и произвольные 13–14 мм давали «чужой» прайс
    const shelf = [9, 12, 15, 18, 22];
    const t0 = num(p[k].thickness, base[k].thickness, 6, 40);
    p[k].thickness = shelf.reduce((best, t) => (Math.abs(t - t0) < Math.abs(best - t0) ? t : best), 15);
    p[k].minPiece = Math.round(num(p[k].minPiece, base[k].minPiece, 100, 1500));
    p[k].enabled = Boolean(p[k].enabled);
    if (p[k].orientation !== 'horizontal') p[k].orientation = 'vertical';
  }
  // проёмы: валидная сетка (линия/секции) + размеры в пределах стены и высоты
  const WALLS = ['A', 'B', 'C', 'D'];
  p.openings = p.openings
    .filter((o: any) => o && typeof o === 'object')
    .map((o: any, i: number) => {
      const wall = WALLS.includes(o.wall) ? o.wall : 'A';
      const wallLen = wall === 'A' || wall === 'C' ? h.lengthX : h.widthY;
      const sections = wall === 'A' || wall === 'C' ? h.sectionsX : h.sectionsY;
      const spacing = wallLen / Math.max(1, sections);
      const kind = ['window', 'door', 'gate'].includes(o.kind) ? o.kind : 'window';
      // Секции и ширина — две проекции одного размера: проём занимает целое число
      // шагов сетки. Раньше bays пересчитывался из ширины и правка «Секций»
      // в панели молча откатывалась; теперь поле «Секций» реально задаёт проём,
      // а ширина, введённая вручную, растягивает его до целого числа секций.
      // Ширина — источник истины, число секций выводится из неё: проём занимает
      // целое число шагов сетки. Раньше bays пересчитывался из ширины, а панель
      // правила только bays — правка «Секций» молча откатывалась. Теперь панель
      // при смене числа секций проставляет и ширину, поэтому оба поля живые.
      const sectionCount = Math.max(1, Math.round(sections));
      let width = Math.round(num(o.width, Math.min(1200, wallLen), 300, wallLen));
      let bays = Math.max(1, Math.min(sectionCount, Math.ceil(width / spacing - 0.001)));
      // шире, чем вся стена, проём быть не может
      if (width > bays * spacing) width = Math.round(bays * spacing);
      let line = Math.round(num(o.line, 0, 0, Math.max(0, sectionCount - bays)));
      const bottomRaw = kind === 'window' ? num(o.bottom, 900, 0, h.wallHeight - 400) : num(o.bottom, 0, 0, h.wallHeight - 600);
      // верх проёма ограничен не только обвязкой, но и перемычкой: она должна
      // целиком встать между проёмом и верхней обвязкой, иначе доска перемычки
      // врезается в обвязку (в шаблоне «Гараж» это давало пересечение деталей)
      const needHeader = o.header > 0 ? Math.round(num(o.header, 0, 0, 400)) : autoHeader(width);
      const topMax = Math.max(bottomRaw + 300, h.wallHeight - 100 - needHeader);
      const topRaw = num(o.top, kind === 'window' ? 2200 : 2100, bottomRaw + 300, topMax);
      const bottom = Math.round(bottomRaw);
      const top = Math.round(Math.max(bottom + 300, Math.min(topRaw, topMax)));
      return {
        id: typeof o.id === 'string' && o.id ? o.id : `o${i + 1}-${Math.random().toString(36).slice(2, 7)}`,
        wall,
        kind,
        line,
        bays,
        width,
        bottom,
        top,
        header: Math.round(num(o.header, 0, 0, 400)),
        supports: Math.round(num(o.supports, 1, 0, 3)),
      };
    });
  // Проёмы не должны наезжать друг на друга: раскладываем по стене слева направо.
  // Если места не осталось — проём не выбрасываем (раньше он молча исчезал, и
  // смета «худела» без единого объяснения), а сужаем до свободного места:
  // проём уже покажет проверка «Проём впритык к углу».
  const byWall = new Map<string, Opening[]>();
  for (const o of p.openings) {
    const arr = byWall.get(o.wall) ?? [];
    arr.push(o);
    byWall.set(o.wall, arr);
  }
  const kept: Opening[] = [];
  for (const [wall, list] of byWall) {
    const h2 = p.house;
    const frameLen = wall === 'A' || wall === 'C' ? h2.lengthX : h2.widthY;
    const sections = wall === 'A' || wall === 'C' ? h2.sectionsX : h2.sectionsY;
    const bay = frameLen / Math.max(1, sections);
    list.sort((a, b) => a.line - b.line || (a.x ?? 0) - (b.x ?? 0));
    let cursor = 0;
    for (const o of list) {
      const want = o.line * bay;
      const x = Math.max(want, cursor);
      const room = Math.floor(frameLen - x);
      // 300 мм — самый узкий осмысленный проём; если и его нет, место занято
      if (room < 300) {
        o.x = Math.round(Math.min(Math.max(0, frameLen - 300), Math.max(0, frameLen - o.width)));
        o.width = Math.min(o.width, Math.max(300, frameLen - o.x));
      } else {
        o.x = Math.round(x);
        o.width = Math.min(o.width, room);
      }
      kept.push(o);
      cursor = o.x + o.width + Math.max(100, bay * 0.15);
    }
  }
  p.openings = kept;

  // ---- деньги и всё, что умножается: битые числа из чужого JSON не должны давать NaN
  const price = (v: unknown, fallback: number, max = 5_000_000) => num(v, fallback, 0, max);
  const pr = p.prices;
  pr.lumberM3 = price(pr.lumberM3, base.prices.lumberM3, 1_000_000);
  pr.sheet15 = price(pr.sheet15, base.prices.sheet15, 100_000);
  pr.sheet12 = price(pr.sheet12, base.prices.sheet12, 100_000);
  pr.sheet18 = price(pr.sheet18, base.prices.sheet18, 100_000);
  pr.sheet22 = price(pr.sheet22, base.prices.sheet22, 100_000);
  pr.insulationM2 = price(pr.insulationM2, base.prices.insulationM2, 100_000);
  pr.membraneM2 = price(pr.membraneM2, base.prices.membraneM2, 100_000);
  pr.fastenersM3 = price(pr.fastenersM3, base.prices.fastenersM3, 1_000_000);
  pr.laborM2 = price(pr.laborM2, base.prices.laborM2, 1_000_000);
  pr.laborRoofM2 = price(pr.laborRoofM2, base.prices.laborRoofM2, 1_000_000);
  pr.laborFloorM2 = price(pr.laborFloorM2, base.prices.laborFloorM2, 1_000_000);
  pr.foundationM = price(pr.foundationM, base.prices.foundationM, 1_000_000);
  pr.ridgeM = price(pr.ridgeM, base.prices.ridgeM, 100_000);
  pr.underlayM2 = price(pr.underlayM2, base.prices.underlayM2, 100_000);
  pr.deckBoardM = price(pr.deckBoardM, base.prices.deckBoardM, 100_000);
  pr.concreteM3 = price(pr.concreteM3, base.prices.concreteM3, 1_000_000);
  pr.delivery = price(pr.delivery, base.prices.delivery, 10_000_000);
  pr.budget = price(pr.budget, base.prices.budget, 1_000_000_000);
  pr.marginPct = num(pr.marginPct, base.prices.marginPct, -50, 200);
  pr.energyKwh = num(pr.energyKwh, base.prices.energyKwh, 0, 5000);

  p.coating.priceM2 = price(p.coating.priceM2, base.coating.priceM2, 100_000);
  // лист должен накрывать скат хотя бы одним пролётом: при листе 300×300
  // раскладка давала сотни «листов» с отходом 90 %, и смета крыши раздувалась
  p.coating.sheetW = Math.round(num(p.coating.sheetW, base.coating.sheetW, 300, 2000));
  p.coating.sheetL = Math.round(
    num(p.coating.sheetL, base.coating.sheetL, Math.max(300, Math.min(p.coating.sheetW, 300)), 6000),
  );
  p.coating.underlayment = Boolean(p.coating.underlayment);
  if (!['metal', 'seam', 'shingle', 'ondulin', 'none'].includes(p.coating.type)) p.coating.type = 'metal';

  p.floor.joistThickness = Math.round(num(p.floor.joistThickness, base.floor.joistThickness, 25, 100));
  p.floor.joistHeight = Math.round(num(p.floor.joistHeight, base.floor.joistHeight, 100, 400));
  p.floor.spacing = Math.round(num(p.floor.spacing, base.floor.spacing, 300, 1200));
  p.floor.insulationThickness = Math.round(num(p.floor.insulationThickness, base.floor.insulationThickness, 50, 400));
  if (!['osb18', 'osb22', 'board', 'none'].includes(p.floor.deck)) p.floor.deck = base.floor.deck;
  p.floor.enabled = Boolean(p.floor.enabled);
  p.floor.insulation = Boolean(p.floor.insulation);

  if (!['piles', 'screw', 'strip', 'usp', 'none'].includes(p.foundation.type)) p.foundation.type = base.foundation.type;
  p.foundation.pileSpacing = Math.round(num(p.foundation.pileSpacing, base.foundation.pileSpacing, 600, 6000));
  p.foundation.unitPrice = price(p.foundation.unitPrice, base.foundation.unitPrice, 1_000_000);

  p.insulation.density = Math.round(num(p.insulation.density, base.insulation.density, 10, 120));
  p.insulation.enabled = Boolean(p.insulation.enabled);
  p.thermal.tIn = num(p.thermal.tIn, base.thermal.tIn, 5, 30);
  p.thermal.vaporBarrier = Boolean(p.thermal.vaporBarrier);
  p.loads.floorLive = num(p.loads.floorLive, base.loads.floorLive, 50, 600);
  p.roof.enabled = Boolean(p.roof.enabled);

  // брендинг: всё строки, иначе в PDF попадёт «undefined»
  const br = p.branding;
  br.company = typeof br.company === 'string' ? br.company.slice(0, 80) : String(base.branding.company);
  br.phone = typeof br.phone === 'string' ? br.phone.slice(0, 40) : String(base.branding.phone);
  br.site = typeof br.site === 'string' ? br.site.slice(0, 80) : String(base.branding.site);
  br.manager = typeof br.manager === 'string' ? br.manager.slice(0, 80) : String(base.branding.manager);
  if (!/^#[0-9a-f]{3,8}$/i.test(String(br.accent))) br.accent = base.branding.accent;
  p.name = typeof p.name === 'string' && p.name.trim() ? p.name.slice(0, 120) : base.name;
  p.client = typeof p.client === 'string' ? p.client.slice(0, 120) : '';
  p.address = typeof p.address === 'string' ? p.address.slice(0, 200) : '';

  return p as Project;
}

/**
 * Как покрытие реально покупают. Металл и ондулин — листами (по полезной
 * ширине), фальц — картами по площади, гибкая черепица — упаковками на 3 м².
 * Спецификация обязана называть то, что человек заказывает у поставщика.
 */
function coatingPurchase(
  coating: RoofCoating,
  rg: { area: number; rafterLen: number; ridgeLen: number },
): { size: string; unit: 'лист' | 'м²' | 'упак'; qty: number } {
  const needed = rg.area / 1e6;
  if (coating.type === 'shingle') {
    // упаковка гибкой черепицы закрывает ~3 м² с учётом подрезки
    const packs = Math.ceil(needed / 3);
    return { size: `упаковка 3 м² · ${packs} ${plural(packs, 'упаковка', 'упаковки', 'упаковок')}`, unit: 'упак', qty: packs };
  }
  if (coating.type === 'seam') {
    // фальц режут картами под скат: считаем по площади с запасом на фальцы
    const m2 = Math.ceil(needed * 1.1);
    return { size: `карты по длине ската · ${Math.round(rg.rafterLen)} мм`, unit: 'м²', qty: m2 };
  }
  const cl = coatingLayout(rg, coating.sheetW, coating.sheetL, coating.effectiveW ?? coating.sheetW);
  return {
    size: `лист ${coating.sheetW}×${coating.sheetL} мм · ${cl.rows} ${plural(cl.rows, 'ряд', 'ряда', 'рядов')} по ${cl.perRow} шт`,
    unit: 'лист',
    qty: cl.sheets,
  };
}

export function computeProject(input: Project): Computed {
  const p: Project = structuredClone(input);
  normalizeProject(p);
  const frames = wallFrames(p.house);
  // snap spacing to grid
  if (p.board.autoSpacing) {
    for (const f of frames) f.spacing = f.length / Math.max(1, f.sections);
    p.board.spacing = Math.round(p.house.lengthX / Math.max(1, p.house.sectionsX));
  } else {
    for (const f of frames) {
      f.sections = Math.max(1, Math.round(f.length / p.board.spacing));
      f.spacing = f.length / f.sections;
    }
  }
  const { members } = buildFraming(p.house, p.board, frames, p.openings, p.roof);
  // шаг обрешётки диктует покрытие (см. battenSpec): под металл — 350 мм
  // по модулю волны, под ондулин — 450 мм, под фальц — 500 мм под кляммеры
  const roofMembers = buildRoof(
    p.house,
    p.roof,
    { stock: Math.max(...p.stockLengths), snap: p.board.spacing },
    p.roof.enabled ? battenSpec(p.coating.type) : null,
  );
  // верх фундамента — низ перекрытия (обвязка + лаги + настил), а не «нулевая отметка»:
  // иначе сваи и лента прорастали сквозь лаги и торчали внутри дома
  const deckThkMm = p.floor.deck === 'none' ? 0 : p.floor.deck === 'board' ? 28 : p.floor.deck === 'osb22' ? 22 : 18;
  const floorThk = p.floor.enabled ? p.floor.joistHeight + deckThkMm : 0;
  const foundation = buildFoundation(
    p.house,
    p.foundation.type,
    p.foundation.pileSpacing,
    p.foundation.frostDepth,
    -floorThk,
  );
  // Прогон перекрытия лежит ПОД лагами (классический узел свайного пола: лаги
  // на прогон, прогон на столбики). Столбики идут до подушек, заложенных ниже
  // глубины промерзания, — тогда нагрузка доходит до грунта, а не висит под
  // полом. Без фундамента опереть не на что: прогон подшивают к лагам.
  const foundBottom = foundation.members.length
    ? Math.min(...foundation.members.map((m) => m.c[1] - m.s[1] / 2))
    : 0;
  // подушка столбика встаёт на ту же глубину, что подошва свай и ленты, —
  // иначе в разрезе опоры прогона висели выше фундамента
  // Прогон идёт по центру дома, где нет ни сваи, ни ленты: под ним нужны свои
  // столбики на подушках, заложенных на ту же глубину, что подошва фундамента.
  // По-другому прогон «висит» — это и было видно в разрезе.
  const supportY = p.foundation.type === 'none' ? null : Math.round(foundBottom) + 200;
  const floorMembers = p.floor.enabled
    ? buildFloor(p.house, {
        ...p.floor,
        supportY,
        deckThickness: deckThkMm,
        stock: Math.max(...p.stockLengths),
        snap: p.board.spacing,
      })
    : [];
  const allMembers = [...members, ...roofMembers, ...floorMembers, ...foundation.members];

  // ---- lumber cut requests
  const reqs: PieceReq[] = [];
  let studs = 0;
  for (const m of allMembers) {
    if (!m.lumber) continue;
    if (m.kind === 'stud' || m.kind === 'king' || m.kind === 'cripple') studs++;
    reqs.push({
      id: m.id,
      len: Math.round(m.lumber.length),
      role: roleLabel(m.kind, m.lumber.section),
      section: m.lumber.section,
      // узел дома и стена: без них на площадке не понять, куда идёт доска
      label: {
        role: roleLabel(m.kind, m.lumber.section),
        stage:
          m.layer === 'foundation' || m.kind === 'pile' || m.kind === 'foundation'
            ? 'foundation'
            : m.layer === 'roof'
              ? 'roof'
              : m.layer === 'floor'
                ? 'floor'
                : 'walls',
        wall: m.wall,
      },
    });
  }
  const stocks = p.stockLengths;
  // цена за м³: стоимость доски считается по сечению её группы (стойка, стропило, конёк…)
  const cuts = cutGroups(reqs, stocks, p.prices.lumberM3, p.board.spacing);

  // ---- sheathing panels
  const sheetMaterials: SheetMaterial[] = [];

  const addSheathing = (
    key: string,
    label: string,
    cfg: Project['wallSheathing'],
    inner: boolean,
  ) => {
    if (!cfg.enabled) return;
    const big = Math.max(cfg.short, cfg.long);
    const pieces: PackedPiece[] = [];
    let runOffset = 0; // накопленный сдвиг стыков по периметру — перевязка на углах
    // фронтоны обшиваются тем же листом: раньше треугольники над стеной
    // оставались без обшивки, и дом «светился» под скатами
    const gableRise = p.roof.enabled
      ? ((p.roof.ridge === 'X' ? p.house.widthY : p.house.lengthX) / 2) * Math.tan((p.roof.slope * Math.PI) / 180)
      : 0;
    const gables: WallId[] = p.roof.enabled ? (p.roof.ridge === 'X' ? ['B', 'D'] : ['A', 'C']) : [];
    for (const f of frames) {
      const raw = sheathingPieces(f, p.house.wallHeight, cfg, {
        stagger: cfg.stagger,
        xOffset: runOffset,
        rise: gables.includes(f.id) ? gableRise : 0,
      });
      raw.forEach((r, i) => {
        const w = Math.min(Math.round(r.w), big);
        const h = Math.min(Math.round(r.h), big);
        if (w < 60 || h < 60) return;
        pieces.push({
          w,
          h,
          id: `${f.id}-${i}`,
          x: 0,
          y: 0,
          rotated: false,
          label: `${inner ? 'вн.' : 'нар.'} ${f.id}`,
        });
      });
      runOffset += f.length;
    }
    const layout = pack2D(pieces, cfg.short, cfg.long);
    const area = (layout.sheets.length * cfg.short * cfg.long) / 1e6;
    const mats: SheetMaterial = {
      key,
      label,
      thickness: cfg.thickness,
      short: cfg.short,
      long: cfg.long,
      count: layout.sheets.length + layout.large.length,
      area,
      usedArea: layout.usedArea / 1e6,
      wastePct: layout.wastePct,
      layout,
    };
    sheetMaterials.push(mats);
  };

  addSheathing('sheet-out', 'Обшивка снаружи', p.wallSheathing, false);
  addSheathing('sheet-in', 'Обшивка внутри', p.innerSheathing, true);

  const wa = wallArea(p.house, frames, p.roof);
  const floorArea = (p.house.lengthX * p.house.widthY) / 1e6;
  const rg = roofGeometry(p.house, p.roof);

  // ---- materials
  const lumberVol = cuts.reduce((s, g) => s + g.volume, 0);
  const totalBoards = cuts.reduce((s, g) => s + g.boards.length, 0);
  const boardVolume = (g: CutGroup, b: { stock: number }) =>
    (b.stock * g.section.thickness * g.section.width) / 1e9;
  const lumberVolumePurchased = cuts.reduce((s, g) => s + g.boards.reduce((x, b) => x + boardVolume(g, b), 0), 0);
  const insulationQty = p.insulation.enabled ? wa.net / 1e6 : 0;

  const materials: MaterialRow[] = [];
  // lumber split by purchased length, so the foreman orders exactly what the plan used
  const byLength = new Map<number, { qty: number; vol: number; pieces: number; totalLength: number }>();
  for (const g of cuts) {
    for (const b of g.boards) {
      const cur = byLength.get(b.stock) ?? { qty: 0, vol: 0, pieces: 0, totalLength: 0 };
      cur.qty += 1;
      cur.vol += (b.stock * g.section.thickness * g.section.width) / 1e9;
      cur.pieces += b.cuts.length;
      cur.totalLength += b.cuts.reduce((x, c) => x + c.len, 0);
      byLength.set(b.stock, cur);
    }
  }
  // lumber rows split per section + purchased length
  for (const g of cuts) {
    const lengths = [...new Set(g.boards.map((b) => b.stock))].sort((a, b) => a - b);
    for (const len of lengths) {
      const boards = g.boards.filter((b) => b.stock === len);
      const vol = boards.reduce((s, b) => s + (b.stock * g.section.thickness * g.section.width) / 1e9, 0);
      const pieceCount = boards.reduce((s, b) => s + b.cuts.length, 0);
      materials.push({
        key: `l-${g.key}-${len}`,
        label: 'Доска',
        // полное обозначение: толщина × ширина × длина, в мм
      size: `${g.section.thickness}×${g.section.width}×${len} мм`,
        unit: 'шт',
        qty: boards.length,
        pieces: pieceCount,
        totalLength: boards.reduce((s, b) => s + b.used, 0),
        volume: vol,
        price: p.prices.lumberM3,
        sum: vol * p.prices.lumberM3,
        group: 'lumber',
      });
    }
  }
  for (const s of sheetMaterials) {
    // цена по ближайшей поставляемой толщине: 12 / 15 / 18 / 22 мм.
    // Раньше 13–14 и 16–17 мм молча считались по цене 15 мм, а 19–21 — по 18 мм,
    // и человек видел не ту наценку, что заложил.
    const sheetPrice =
      s.thickness <= 12 ? p.prices.sheet12 : s.thickness <= 15 ? p.prices.sheet15 : s.thickness <= 18 ? p.prices.sheet18 : p.prices.sheet22;
    const price = s.count * sheetPrice;
    materials.push({
      key: s.key,
      label: s.label,
      size: `лист ${s.short}×${s.long}×${s.thickness} мм`,
      unit: 'лист',
      qty: s.count,
      pieces: s.layout.pieces,
      area: s.usedArea,
      price: sheetPrice,
      sum: price,
      group: 'sheet',
    });
  }
  if (p.insulation.enabled) {
    // берём ровно то, что влезает в полость стойки: плита толще каркаса не
    // работает (R не растёт) и не должна попадать в смету и вес дома
    const wallInsInFrame = Math.min(p.insulation.thickness, p.board.width);
    materials.push({
      key: 'ins',
      label: 'Утеплитель стен',
      size:
        wallInsInFrame < p.insulation.thickness
          ? `${wallInsInFrame} мм (задано ${p.insulation.thickness}) · ${p.insulation.density} кг/м³ · плита 1200×600`
          : `${p.insulation.thickness} мм · ${p.insulation.density} кг/м³ · плита 1200×600`,
      unit: 'м²',
      qty: Math.ceil(insulationQty * 1.05),
      pieces: 0,
      area: insulationQty,
      price: p.prices.insulationM2,
      sum: Math.ceil(insulationQty * 1.05) * p.prices.insulationM2,
      group: 'insulation',
    });
    if (p.roof.enabled) {
      const roofArea = rg.area / 1e6;
      materials.push({
        key: 'ins-roof',
        label: 'Утеплитель кровли',
        size: `${p.insulation.roofThickness} мм · ${p.insulation.density} кг/м³ · плита 1200×600`,
        unit: 'м²',
        qty: Math.ceil(roofArea * 1.05),
        pieces: 0,
        area: roofArea,
        price: p.prices.insulationM2,
        sum: Math.ceil(roofArea * 1.05) * p.prices.insulationM2,
        group: 'insulation',
      });
    }
    materials.push({
      key: 'mem',
      label: 'Мембрана / парозащита',
      size: 'рулон 70 м²',
      unit: 'м²',
      qty: Math.ceil(insulationQty * 1.1),
      pieces: 0,
      area: insulationQty * 1.1,
      price: p.prices.membraneM2,
      sum: Math.ceil(insulationQty * 1.1) * p.prices.membraneM2,
      group: 'insulation',
    });
  }
  if (p.roof.enabled && p.coating.type !== 'none') {
    // Покрытие покупают по-разному: металл и ондулин — листами, гибкую черепицу —
    // упаковками, фальц — картами по м². Раньше любая кровля числилась
    // «54 листа 1180×2000», и по такой спецификации кладовщик ничего не закажет.
    const needed = rg.area / 1e6;
    const rate = p.coating.priceM2;
    const total = needed * rate;
    const cp = coatingPurchase(p.coating, rg);
    materials.push({
      key: 'roof',
      label: COATING_LABEL[p.coating.type],
      size: cp.size,
      unit: cp.unit,
      qty: cp.qty,
      pieces: p.coating.type === 'shingle' || p.coating.type === 'seam' ? 0 : cp.qty,
      area: needed,
      price: cp.qty > 0 ? total / cp.qty : rate,
      sum: total,
      group: 'roof',
    });
    // У гибкой черепицы коньковые элементы входят в упаковки: отдельные планки
    // ей не нужны, и строка «конёк и планки» была бы деньгами на ветер.
    if (p.coating.type !== 'shingle') {
      materials.push({
        key: 'ridge',
        label: 'Конёк и планки',
        // Доборные элементы считаются по фактической длине, а не «плюс-минус»:
        // конёк — длина конька, торцевые (ветровые) — по 4 ската фронтонов,
        // карнизные — по 2 карниза во всю длину конька. Раньше карнизных планок
        // не было вовсе, и на объекте докупали их «по факту».
        size: `конёк ${Math.ceil(rg.ridgeLen / 1000)} + торцевые ${Math.ceil((rg.rafterLen * 4) / 1000)} + карнизные ${Math.ceil(rg.ridgeLen / 1000) * 2} м`,
        unit: 'м.п.',
        qty: Math.ceil(rg.ridgeLen / 1000) * 3 + Math.ceil((rg.rafterLen * 4) / 1000),
        pieces: 0,
        price: p.prices.ridgeM,
        sum: (Math.ceil(rg.ridgeLen / 1000) * 3 + Math.ceil((rg.rafterLen * 4) / 1000)) * p.prices.ridgeM,
        group: 'roof',
      });
    }
    if (p.coating.underlayment) {
      materials.push({
        key: 'underlay',
        label: 'Подкладочный ковёр / гидроизоляция',
        size: 'рулон 15 м²',
        unit: 'м²',
        qty: Math.ceil((rg.area / 1e6) * 1.12),
        pieces: 0,
        area: (rg.area / 1e6) * 1.12,
        price: p.prices.underlayM2,
        sum: Math.ceil((rg.area / 1e6) * 1.12) * p.prices.underlayM2,
        group: 'roof',
      });
    }
  }
  if (p.foundation.type !== 'none') {
    const price =
      p.foundation.type === 'strip'
        ? foundation.volumeConcrete * p.prices.concreteM3
        : foundation.piles *
          (p.foundation.unitPrice || (p.foundation.type === 'usp' ? 7200 : p.foundation.type === 'screw' ? 4800 : 4200));
    materials.push({
      key: 'foundation',
      label:
        p.foundation.type === 'strip'
          ? 'Ленточный фундамент (бетон + арматура)'
          : p.foundation.type === 'usp'
            ? 'УШП — плита на сваях'
            : p.foundation.type === 'screw'
              ? 'Винтовые сваи с монтажом'
              : 'Ж/б сваи 108 мм с монтажом',
      size:
        p.foundation.type === 'strip'
          ? `${foundation.volumeConcrete.toFixed(2).replace('.', ',')} м³ бетона`
          : `${foundation.piles} ${plural(foundation.piles, 'свая', 'сваи', 'свай')}, шаг ${p.foundation.pileSpacing} мм`,
      unit: p.foundation.type === 'strip' ? 'компл.' : 'свая',
      qty: p.foundation.type === 'strip' ? 1 : foundation.piles,
      pieces: 0,
      price: p.foundation.type === 'strip' ? price : price / Math.max(1, foundation.piles),
      sum: price,
      group: 'foundation',
    });
  }
  // Подушки под столбики прогона — бетон, а не дерево: раньше они были видны
  // в 3D и в разрезе, но в смету не попадали.
  const pads = floorMembers.filter((m) => m.kind === 'foundation');
  if (pads.length) {
    const vol = pads.reduce((s, m) => s + (m.s[0] * m.s[1] * m.s[2]) / 1e9, 0);
    materials.push({
      key: 'pads',
      label: 'Бетонные подушки под прогон перекрытия',
      size: `${pads.length} шт 400×400×200 мм`,
      unit: 'компл.',
      qty: 1,
      pieces: pads.length,
      volume: vol,
      price: p.prices.concreteM3,
      sum: vol * p.prices.concreteM3,
      group: 'foundation',
    });
  }
  if (p.floor.enabled) {
    const deckArea = floorArea;
    if (p.floor.deck === 'board') {
      // доску пола считаем в м²: шпунт продают площадью, а не «листами 1250×2500»
      const qty = Math.ceil(deckArea * 1.1);
      materials.push({
        key: 'deck',
        label: 'Шпунтованная доска пола',
        size: 'доска 28 мм, запас 10%',
        unit: 'м²',
        qty,
        pieces: 0,
        area: deckArea * 1.1,
        price: p.prices.deckBoardM,
        sum: qty * p.prices.deckBoardM,
        group: 'sheet',
      });
    } else if (p.floor.deck !== 'none') {
      const deckQty = Math.ceil((deckArea * 1.1) / ((1250 * 2500) / 1e6));
      const price = p.floor.deck === 'osb22' ? p.prices.sheet22 : p.prices.sheet18;
      materials.push({
        key: 'deck',
        label: `OSB ${p.floor.deck === 'osb22' ? 22 : 18} мм на пол`,
        size: 'лист 1250×2500',
        unit: 'лист',
        qty: deckQty,
        pieces: deckQty,
        area: deckQty * ((1250 * 2500) / 1e6),
        price,
        sum: deckQty * price,
        group: 'sheet',
      });
    }
    if (p.floor.insulation) {
      materials.push({
        key: 'floor-ins',
        label: 'Утеплитель пола',
        size: `${p.floor.insulationThickness} мм · плита 1200×600`,
        unit: 'м²',
        qty: Math.ceil(deckArea * 1.05),
        pieces: 0,
        area: deckArea,
        price: p.prices.insulationM2,
        sum: Math.ceil(deckArea * 1.05) * p.prices.insulationM2,
        group: 'insulation',
      });
    }
  }
  materials.push({
    key: 'fast',
    label: 'Крепёж, гвозди, уголки',
    size: `на ${lumberVolumePurchased.toFixed(2).replace('.', ',')} м³ объёма`,
    unit: 'компл.',
    qty: 1,
    pieces: 0,
    volume: lumberVolumePurchased,
    price: lumberVolumePurchased * p.prices.fastenersM3,
    sum: lumberVolumePurchased * p.prices.fastenersM3,
    group: 'consumables',
  });

  const lumberCost = materials.filter((m) => m.group === 'lumber').reduce((s, m) => s + m.sum, 0);
  const sheetCost = materials.filter((m) => m.group === 'sheet').reduce((s, m) => s + m.sum, 0);
  const insCost = materials.filter((m) => m.group === 'insulation').reduce((s, m) => s + m.sum, 0);
  const roofCost = materials.filter((m) => m.group === 'roof').reduce((s, m) => s + m.sum, 0);
  const consCost = materials.filter((m) => m.group === 'consumables').reduce((s, m) => s + m.sum, 0);
  const foundCost = materials.filter((m) => m.group === 'foundation').reduce((s, m) => s + m.sum, 0);
  const foundationLabor =
    p.prices.foundationM > 0 && p.foundation.type !== 'none'
      ? (p.foundation.type === 'strip' ? foundation.length / 1000 : (p.house.lengthX + p.house.widthY) * 2 / 1000) *
        p.prices.foundationM
      : 0;
  const labor =
    floorArea * p.prices.laborM2 +
    foundationLabor +
    (p.roof.enabled ? (rg.area / 1e6) * p.prices.laborRoofM2 : 0) +
    (p.floor.enabled ? floorArea * p.prices.laborFloorM2 : 0);
  const subtotal =
    lumberCost + sheetCost + insCost + roofCost + consCost + foundCost + labor + p.prices.delivery;
  const margin = (subtotal * p.prices.marginPct) / 100;
  const total = subtotal + margin;

  // ---------------- веса конструкции
  // Плотность утеплителя — из проекта (плита 30…45 кг/м³), а не константа:
  // иначе вес дома не менялся вместе с выбранным материалом.
  const DENSITY = { lumber: 500, osb: 650, osb18: 680, insulation: p.insulation.density } as const;
  /** толщина настила пола, м — нужна и для массы, и для состава пирога */
  const deckThk = deckThkMm / 1000;
  let wLumber = 0;
  for (const m of allMembers) {
    if (!m.lumber) continue;
    // обрешётка входит в вес кровельного пирога (loads.roofDeck) — иначе
    // доска считалась бы дважды: и в весе пиломатериала, и в весе кровли
    if (m.kind === 'batten') continue;
    wLumber += (m.lumber.length * m.lumber.section.thickness * m.lumber.section.width * DENSITY.lumber) / 1e9;
  }
  // кг: площадь (м²) × толщина (м) × плотность (кг/м³).
  // Настил пола относится к перекрытию, а не к листам обшивки: раньше он
  // попадал в обе строки, и «пол» в весе дома считался дважды.
  const sheetThk = sheetMaterials.reduce((s, m) => s + m.area * (m.thickness / 1000), 0);
  const wSheets = sheetThk * DENSITY.osb;
  const roofInsArea = p.insulation.enabled && p.roof.enabled ? rg.area / 1e6 : 0;
  const floorInsArea = p.floor.enabled && p.floor.insulation ? floorArea : 0;
  // утеплитель стены считается по толщине, которая реально в полости каркаса
  const wIns =
    insulationQty * (Math.min(p.insulation.thickness, p.board.width) / 1000) * DENSITY.insulation +
    floorInsArea * (p.floor.insulationThickness / 1000) * DENSITY.insulation +
    roofInsArea * (p.insulation.roofThickness / 1000) * DENSITY.insulation;
  const roofKgM2 = p.coating.type === 'shingle' ? 42 : p.coating.type === 'none' ? 0 : 12;
  // собственный вес кровли: покрытие + обрешётка/настил (СП 20.13330 табл. 8.1)
  const wRoof = p.roof.enabled ? (rg.area / 1e6) * (roofKgM2 + p.loads.roofDeck) : 0;
  // настил пола: доска 28 мм — 500 кг/м³, плита OSB — своя плотность
  const wFloor = p.floor.enabled && deckThk > 0 ? floorArea * deckThk * (p.floor.deck === 'board' ? 500 : DENSITY.osb18) : 0;
  const weightTotal = wLumber + wSheets + wIns + wRoof + wFloor;
  const weights = {
    lumber: wLumber,
    sheets: wSheets,
    roof: wRoof,
    floor: wFloor,
    insulation: wIns,
    total: weightTotal,
  };

  // ---------------- теплотехника (СП 50.13330)
  const region = REGIONS.find((r) => r.name === p.thermal.region) ?? REGIONS[1];
  const gsop = region.gsop;
  const req = requiredR(gsop);
  // относительная влажность внутри по влажностному режиму (СП 50.13330 табл. 1)
  const rhIn = p.thermal.humidity === 'dry' ? 0.45 : p.thermal.humidity === 'wet' ? 0.7 : 0.55;

  // Слои стены изнутри наружу. Каркас — слой с чередованием дерева и утеплителя:
  // приведённое сопротивление считается параллельными путями тепла, как требует
  // СП 50.13330 п. Е.3, а не «процентом на мостики холода».
  const studShare = p.board.thickness / Math.max(100, p.board.spacing);
  // упругий воздушный зазор между утеплителем и обшивкой (СП 50.13330 табл. 7)
  const AIR_GAP_R = 0.18;
  /** слой каркаса: утеплитель на всю глубину или утеплитель + воздушный зазор */
  const cavity = (name: string, depth: number, insThk: number, frameShare: number, lambdaWood: number): LayerSpec[] => {
    const fill = p.insulation.enabled ? Math.max(0, Math.min(depth, insThk)) : 0;
    const gap = depth - fill;
    const out: LayerSpec[] = [];
    if (fill > 0) {
      out.push({
        name,
        thickness: fill,
        lambda: p.thermal.lambda,
        mu: 0.6,
        frame: { share: frameShare, lambdaWood, lambdaFill: p.thermal.lambda },
      });
    }
    if (gap > 0) {
      out.push({ name: 'Воздушный зазор', thickness: gap, lambda: gap / 1000 / AIR_GAP_R, mu: 1 });
    }
    if (out.length === 0) {
      out.push({ name, thickness: depth, lambda: 1, mu: 1, frame: { share: frameShare, lambdaWood, lambdaFill: 1 } });
    }
    return out;
  };

  const wallLayers: LayerSpec[] = [];
  if (p.thermal.vaporBarrier) {
    wallLayers.push({ name: 'Пароизоляция', thickness: 0, lambda: 0, mu: 0.5, rp: 40 });
  }
  if (p.innerSheathing.enabled) {
    wallLayers.push({ name: 'Внутренняя обшивка', thickness: p.innerSheathing.thickness, lambda: 0.21, mu: 0.09 });
  }
  wallLayers.push(...cavity('Стойка + утеплитель', p.board.width, p.insulation.thickness, studShare, 0.15));
  if (p.wallSheathing.enabled) {
    wallLayers.push({ name: 'Наружная обшивка', thickness: p.wallSheathing.thickness, lambda: 0.13, mu: 0.12 });
  }
  const wallT = thermalEnvelope({
    layers: wallLayers,
    alphaExt: ALPHA_EXT_VENT, // вентфасад поверх обшивки
    tIn: p.thermal.tIn,
    tOut: region.tOutside,
    rhIn,
    frames: p.frames ?? 'double',
    wallArea: wa.net / 1e6,
    windowArea: wa.openings / 1e6,
  });

  const roofLayers: LayerSpec[] = [
    { name: 'Подшивка', thickness: 20, lambda: 0.13, mu: 0.12 },
    ...cavity(
      'Стропило + утеплитель',
      p.roof.rafterHeight,
      p.insulation.roofThickness,
      p.roof.rafterThickness / Math.max(200, p.roof.spacing),
      0.15,
    ),
  ];
  const roofT = thermalEnvelope({
    layers: roofLayers,
    alphaExt: 23,
    tIn: p.thermal.tIn,
    tOut: region.tOutside,
    rhIn,
  });

  const floorLayers: LayerSpec[] = [
    // толщина настила — та же, что в смете и в весе (OSB 18/22 мм или доска 28 мм)
    { name: 'Настил', thickness: Math.round(deckThk * 1000), lambda: 0.13, mu: 0.12 },
    ...cavity(
      'Лага + утеплитель',
      p.floor.joistHeight,
      p.floor.insulation ? p.floor.insulationThickness : 0,
      p.floor.joistThickness / Math.max(200, p.floor.spacing),
      0.15,
    ),
  ];
  // пол первого этажа — над вентилируемым подпольем: α_ext = 12 (табл. 6, п. 3)
  const floorT = thermalEnvelope({
    layers: floorLayers,
    alphaExt: ALPHA_EXT_FLOOR,
    tIn: p.thermal.tIn,
    tOut: region.tOutside,
    rhIn,
  });

  const thermal = {
    wall: wallT.r,
    roof: roofT.r,
    floor: floorT.r,
    rWallAvg: wallT.rWallAvg,
    rWindow: wallT.rWindow,
    gsop,
    req,
    // запас по конденсату на внутренней поверхности стены
    dewMargin: wallT.dewMargin,
    dewPoint: wallT.dewPoint,
    surfaceTemp: wallT.surfaceTemp,
    tOut: region.tOutside,
    homogeneity: wallT.homogeneity,
    condensPlane: wallT.condensPlane,
    vaporRIn: wallT.vaporRIn,
    vaporFlux: wallT.vaporFlux,
    condensateYear: wallT.condensateYear,
    vaporOk: wallT.vaporOk,
    glazingShare: wallT.glazingShare,
    layers: wallT.layers,
  };
  // ---------------- снег / ветер / прогибы
  // Sg по снеговым районам I…VIII, кПа (СП 20.13330.2016, табл. 10.1)
  const snowPerRegion = [0.5, 1.0, 1.5, 2.0, 2.5, 3.0, 3.5, 4.0];
  // w0 по ветровым районам I…VII, кПа (табл. 11.1)
  const windPerRegion = [0.23, 0.3, 0.38, 0.48, 0.6, 0.73, 0.85];
  const snowGround = snowPerRegion[Math.min(7, Math.max(0, p.loads.snowRegion - 1))] * 100; // кг/м²
  const roofAngleRad = (p.roof.slope * Math.PI) / 180;
  // μ по СП 20.13330 п. 10.4 (переход 30°…60°) и снеговой мешок у перепада
  const { mu, value: snowBase } = snowLoad(snowGround, p.roof.slope);
  const driftCoeff = p.roof.slope < 25 ? 1.25 : 1;
  const snowRoof = snowBase * driftCoeff;
  const roofOwn = weights.roof / Math.max(1, rg.area / 1e6);
  const roofWeight = roofOwn + snowRoof;
  const windPressure = windPerRegion[Math.min(6, Math.max(0, p.loads.windRegion - 1))] * 100; // кг/м²
  // ветровое давление на фасад с аэродинамическим коэффициентом ~0.8
  const wind = windPressure * 0.8;

  // стропило (СП 64.13330): равномерная нагрузка на погонный метр, пролёт от
  // обвязки до конька без свеса; прогиб по нормали скатa ограничен 1/200
  // пролёт стропила: от обвязки до конька без свеса; при свесе длиннее половины
  // пролёта выражение уходит в минус — это ловит аудит, а считать нечего
  const rafterSpan = Math.max(
    0.3,
    (rg.rafterLen / 1000) * Math.cos(roofAngleRad) - p.roof.eaveOverhang / 1000,
  );
  // фактический шаг, а не поле настроек: стропила встают по линиям сетки, и при
  // шаге 300…1200 число пролётов округляется — прочность должна считать то же
  const rafterLines = roofMembers.filter((m) => m.kind === 'rafter').length / 2;
  const rafterAlong = (p.roof.ridge === 'X' ? p.house.lengthX : p.house.widthY) / 1000;
  const rafterStep = rafterLines > 1 ? rafterAlong / (rafterLines - 1) : p.roof.spacing / 1000;
  const rafterLoad = roofWeight * rafterStep; // кг/м
  const rafterChk = bending(p.roof.rafterThickness, p.roof.rafterHeight, Math.max(1, rafterSpan), (rafterLoad * 9.81) / 1000, 200);

  // лаги: пролёт вдоль короткой стороны (при прогоне по центру — вполовину),
  // фактический шаг — сколько лаг встало целыми пролётами по длине дома
  const joistSpan = (p.house.widthY / 1000) * (p.house.widthY > 4500 ? 0.5 : 1);
  const joistN = Math.max(1, Math.round(p.house.lengthX / p.floor.spacing));
  const joistStep = p.house.lengthX / joistN / 1000;
  const floorLoad = p.loads.floorLive + 120; // полезная + собственный вес пола
  const joistLoad = floorLoad * joistStep;
  const joistChk = bending(p.floor.joistThickness, p.floor.joistHeight, joistSpan, (joistLoad * 9.81) / 1000, 300);

  // стойка: грузовая площадь = шаг стоек × половина пролёта перекрытия (и кровли)
  const studSpan = (p.house.widthY / 1000) * (p.house.widthY > 4500 ? 0.5 : 1);
  const studAxial = ((floorLoad + roofWeight) * studSpan * (p.board.spacing / 1000) * 9.81) / 1000; // кН
  const studChk = studCheck({
    thickness: p.board.thickness,
    width: p.board.width,
    height: p.house.wallHeight,
    axial: studAxial,
    // любая жёсткая обшивка стены раскрепляет стойку в слабой плоскости
    braced: p.wallSheathing.enabled || p.innerSheathing.enabled,
  });

  // сваи (СП 24.13330): нагрузка на сваю против несущей способности
  const piles = pileCheck({
    weightKG: weightTotal + floorArea * p.loads.floorLive + (p.roof.enabled ? (rg.area / 1e6) * snowRoof : 0),
    piles: foundation.piles,
    capacityKN: p.foundation.pileCapacity,
    perimeterM: (p.house.lengthX + p.house.widthY) * 2 / 1000,
    applicable: p.foundation.type === 'piles' || p.foundation.type === 'screw',
  });

  /**
   * Годовой расход тепла и мощность отопления.
   *
   * Q = Σ(A·U) + вентиляция. Q_год = Q_уд × ГСОП × 24 / 1000. Инфильтрация берётся
   * по санитарной норме 3 м³/ч на м² пола (СП 54.13330) с теплоёмкостью воздуха
   * 0,334 Вт·ч/(м³·К) — это как раз тот воздух, который никто не считает, а он
   * даёт до трети теплопотерь каркасника.
   */
  const heat = (() => {
    const wallArea = wa.net / 1e6;
    const roofArea = p.roof.enabled ? rg.area / 1e6 : 0;
    const floorA = p.floor.enabled ? floorArea : 0;
    const windowArea = (wa.openings / 1e6) * (p.insulation.enabled ? 1 : 0);
    const uWall = 1 / Math.max(0.01, wallT.rWallAvg);
    const uRoof = 1 / Math.max(0.01, roofT.r);
    const uFloor = 1 / Math.max(0.01, floorT.r);
    const uWindow = 1 / Math.max(0.01, wallT.rWindow);
    const transmission = wallArea * uWall + roofArea * uRoof + floorA * uFloor + windowArea * uWindow;
    // 3 м³/ч·м² при теплоёмкости 0,334 Вт·ч/(м³·К) ≈ 1,0 Вт/(м²·К)
    const ventilation = p.insulation.enabled ? floorA * 1.0 : 0;
    const specific = transmission + ventilation; // Вт/К
    // неотапливаемое строение (гараж без утепления) не расходует тепло на отопление,
    // и «997 кВт·ч/м²» было бы выдумкой, а не расчётом
    if (!p.insulation.enabled) return { heatYear: 0, heatPower: 0, heatPerM2: 0 };
    const heatYear = Math.round((specific * thermal.gsop * 24) / 1000);
    const heatPower = Math.round((specific * Math.max(1, p.thermal.tIn - thermal.tOut)) / 100) / 10;
    return {
      heatYear,
      heatPower,
      heatPerM2: floorA > 0 ? Math.round(heatYear / floorA) : 0,
    };
  })();

  const loads = {
    snowGround,
    snowRoof,
    roofWeight,
    wind,
    windPressure,
    rafterLoad,
    rafterStress: rafterChk.stress,
    rafterAllow: rafterChk.allow,
    deflection: rafterChk.deflection,
    deflectionLimit: rafterChk.limit,
    floorLoad,
    joistStress: joistChk.stress,
    joistAllow: joistChk.allow,
    joistDeflection: joistChk.deflection,
    joistLimit: joistChk.limit,
    raftersOk: rafterChk.ok,
    joistsOk: joistChk.ok,
    joistUtilization: joistChk.utilization,
    rafterUtilization: rafterChk.utilization,
    stud: studChk,
    studsOk: studChk.ok,
    pile: piles,
    pilesOk: piles.ok,
    mu,
  };

  const coatingInfo = coatingLayout(rg, p.coating.sheetW, p.coating.sheetL);

  return {
    frames,
    members: allMembers,
    cuts,
    sheetMaterials,
    materials,
    totals: {
      volume: lumberVol,
      volumeWithWaste: lumberVolumePurchased,
      wastePct: (() => {
        const capLen = cuts.reduce((s, g) => s + g.boards.reduce((x, b) => x + b.stock, 0), 0);
        const usedLen = cuts.reduce((s, g) => s + g.totalLength, 0);
        return capLen ? ((capLen - usedLen) / capLen) * 100 : 0;
      })(),
      lumber: totalBoards,
      sheets: sheetMaterials.reduce((s, m) => s + m.count, 0),
      sheetArea: sheetMaterials.reduce((s, m) => s + m.area, 0),
      area: floorArea,
      grossWall: wa.gross / 1e6,
      netWall: wa.net / 1e6,
      openingArea: wa.openings / 1e6,
      roofArea: rg.area / 1e6,
      floorArea,
      rafterLen: rg.rafterLen,
      studs,
      // деталей в раскрое, а не заявок: длинномер режется на сегменты, и «281»
      // рядом с «325 деталей на досках» читалось как ошибка счёта
      pieces: cuts.reduce((s, g) => s + g.totalPieces, 0),
      cutLength: cuts.reduce((s, g) => s + g.totalLength, 0) / 1000,
      weight: weights.total,
      weightLumber: weights.lumber,
      weightSheets: weights.sheets,
      weightRoof: weights.roof,
      weightFloor: weights.floor,
      perM2Weight: weights.total / Math.max(1, floorArea),
    },
    thermal: {
      rWall: thermal.wall,
      rRoof: thermal.roof,
      rFloor: thermal.floor,
      rWallAvg: thermal.rWallAvg,
      rWindow: thermal.rWindow,
      uWall: 1 / thermal.rWallAvg,
      gsop: thermal.gsop,
      dewMargin: thermal.dewMargin,
      dewPoint: thermal.dewPoint,
      surfaceTemp: thermal.surfaceTemp,
      tOut: thermal.tOut,
      homogeneity: thermal.homogeneity,
      condensPlane: thermal.condensPlane,
      vaporRIn: thermal.vaporRIn,
      vaporFlux: thermal.vaporFlux,
      condensateYear: thermal.condensateYear,
      vaporOk: thermal.vaporOk,
      glazingShare: thermal.glazingShare,
      req: thermal.req,
      layers: thermal.layers,
      ...heat,
    },
    loads: {
      roofWeight: loads.roofWeight,
      snow: loads.snowRoof,
      snowGround: loads.snowGround,
      wind: loads.wind,
      rafterLoad: loads.rafterLoad,
      rafterStress: loads.rafterStress,
      rafterAllow: loads.rafterAllow,
      deflection: loads.deflection,
      deflectionLimit: loads.deflectionLimit,
      floorLoad: loads.floorLoad,
      joistStress: loads.joistStress,
      joistAllow: loads.joistAllow,
      joistDeflection: loads.joistDeflection,
      joistLimit: loads.joistLimit,
      windPressure: loads.windPressure,
      raftersOk: loads.raftersOk,
      joistsOk: loads.joistsOk,
      rafterUtilization: loads.rafterUtilization,
      joistUtilization: loads.joistUtilization,
      stud: loads.stud,
      studsOk: loads.studsOk,
      pile: loads.pile,
      pilesOk: loads.pilesOk,
      mu: loads.mu,
    },
    coating: coatingInfo,
    foundationInfo: foundation,
    cost: {
      lumber: lumberCost,
      sheets: sheetCost,
      insulation: insCost,
      roof: roofCost,
      consumables: consCost,
      foundation: foundCost,
      labor,
      delivery: p.prices.delivery,
      subtotal,
      margin,
      total,
      perM2: total / Math.max(1, floorArea),
    },
  };
}

function roleLabel(kind: string, s: { thickness: number; width: number }) {
  switch (kind) {
    case 'stud':
      return 'стойка';
    case 'king':
      return 'стойка проёма';
    case 'cripple':
      return 'подоконная';
    case 'plate':
      return 'обвязка';
    case 'header':
      return 'перемычка';
    case 'sill':
      return 'подоконник';
    case 'corner':
      return 'угол';
    case 'rafter':
      return 'стропило';
    case 'barge':
      return 'ветровое стропило';
    case 'batten':
      return 'обрешётка';
    case 'joist':
      return 'балка / лага';
    case 'ridge':
      return 'конёк';
    case 'rim':
      return 'обвязка пола';
    case 'beam':
      return 'прогон';
    case 'block':
      return 'блок';
    case 'collar':
      return 'ригель';
    case 'post':
      // это вертикальная стойка под коньковый прогон, а не раскос:
      // «подкос» путал бригаду — ждали наклонную деталь
      return 'стойка под конёк';
    case 'column':
      return 'стойка прогона';
    case 'window':
      return 'обвязка окна';
    case 'leaf':
      return 'полотно двери';
    default:
      return `${s.thickness}×${s.width}`;
  }
}
