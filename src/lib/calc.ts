import type {
  CutGroup,
  MaterialRow,
  Opening,
  PackedPiece,
  Project,
  SheetMaterial,
  WallId,
} from './types';
import {
  buildFloor,
  buildFoundation,
  buildFraming,
  buildRoof,
  coatingLayout,
  roofGeometry,
  sheathingPieces,
  wallFrames,
  wallArea,
  type WallFrame,
} from './geometry';
import { cutGroups, pack2D, type PieceReq } from './cut';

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

export const DEFAULT_OPENINGS: Opening[] = [
  { id: 'o1', wall: 'A', kind: 'window', line: 3, bays: 2, width: 1200, bottom: 900, top: 2200, header: 0, supports: 1 },
  { id: 'o2', wall: 'A', kind: 'door', line: 9, bays: 3, width: 900, bottom: 0, top: 2100, header: 0, supports: 1 },
  { id: 'o3', wall: 'A', kind: 'window', line: 13, bays: 2, width: 1200, bottom: 900, top: 2200, header: 0, supports: 1 },
  { id: 'o4', wall: 'B', kind: 'window', line: 4, bays: 2, width: 1200, bottom: 900, top: 2200, header: 0, supports: 1 },
  { id: 'o5', wall: 'C', kind: 'gate', line: 6, bays: 4, width: 2400, bottom: 0, top: 2200, header: 0, supports: 2 },
  { id: 'o6', wall: 'D', kind: 'window', line: 4, bays: 2, width: 1200, bottom: 900, top: 2200, header: 0, supports: 1 },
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
    stockLength: 6000,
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
  insulation: { enabled: true, thickness: 150, density: 38 },
  roof: {
    enabled: true,
    slope: 35,
    rafterThickness: 60,
    rafterHeight: 160,
    joistThickness: 60,
    joistHeight: 160,
    eaveOverhang: 500,
    gableOverhang: 300,
    ridge: 'X',
    collars: 'auto',
    spacing: 625,
    sheathing: true,
  },
  prices: {
    lumberM3: 24000,
    sheet15: 1180,
    sheet12: 890,
    insulationM2: 640,
    roofM2: 720,
    membraneM2: 95,
    fastenersM3: 3200,
    laborM2: 4200,
    delivery: 18000,
    marginPct: 12,
    budget: 1500000,
    sheet18: 1450,
    plywood12: 980,
    laborRoofM2: 900,
    laborFloorM2: 650,
    foundationM: 0,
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
  foundation: { type: 'piles', pileSpacing: 2000, unitPrice: 0 },
  thermal: { region: 'Санкт-Петербург', lambda: 0.038, tIn: 21, vaporBarrier: true },
  loads: { snowRegion: 3, windRegion: 2, floorLive: 150 },
  coating: { type: 'metal', priceM2: 720, sheetW: 1180, sheetL: 2000, underlayment: true },
  branding: { company: 'СтройДом СПб', phone: '+7 (812) 000-00-00', site: 'stroy-dom.ru', manager: 'Рустам С.', accent: '#7c2ef5' },
  stockLengths: [6000],
};

export interface Computed {
  frames: WallFrame[];
  members: ReturnType<typeof buildFraming>['members'];
  walls: ReturnType<typeof buildFraming>['walls'];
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
    innerArea: number;
    rafterLen: number;
    rise: number;
    volumeWithWaste: number;
    wastePct: number;
    studs: number;
    pieces: number;
    cutLength: number;
    foundationPiles: number;
    foundationLength: number;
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
    uWall: number;
    gsop: number;
    dewpointMargin: number;
    floorHeating: number;
    req: { wall: number; roof: number; floor: number };
  };
  loads: {
    roofWeight: number;
    snow: number;
    snowGround: number;
    wind: number;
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
export function normalizeProject(p: Project) {
  const base = DEFAULT_PROJECT;
  if (!p.floor) p.floor = structuredClone(base.floor);
  if (!p.foundation) p.foundation = structuredClone(base.foundation);
  if (!p.thermal) p.thermal = structuredClone(base.thermal);
  if (!p.loads) p.loads = structuredClone(base.loads);
  if (!p.coating) p.coating = structuredClone(base.coating);
  if (!p.branding) p.branding = structuredClone(base.branding);
  if (!Array.isArray(p.stockLengths) || !p.stockLengths.length) p.stockLengths = structuredClone(base.stockLengths);
  p.prices = { ...base.prices, ...p.prices };
  p.floor = { ...base.floor, ...p.floor };
  p.foundation = { ...base.foundation, ...p.foundation };
  p.thermal = { ...base.thermal, ...p.thermal };
  p.loads = { ...base.loads, ...p.loads };
  p.coating = { ...base.coating, ...p.coating };
  p.branding = { ...base.branding, ...p.branding };
  return p;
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
  const { members, walls } = buildFraming(p.house, p.board, frames, p.openings);
  const roofMembers = buildRoof(p.house, p.roof);
  const floorMembers = p.floor.enabled ? buildFloor(p.house, p.floor) : [];
  const foundation = buildFoundation(p.house, p.foundation.type, p.foundation.pileSpacing);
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
    });
  }
  const stocks = p.stockLengths.length ? p.stockLengths : [p.board.stockLength];
  const pricePerLength: Record<number, number> = {};
  for (const l of stocks) pricePerLength[l] = (l * p.board.thickness * p.board.width * p.prices.lumberM3) / 1e9;
  const cuts = cutGroups(reqs, stocks, pricePerLength);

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
    for (const f of frames) {
      const raw = sheathingPieces(f, p.house.wallHeight, cfg);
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

  const wa = wallArea(p.house, frames);
  const floorArea = (p.house.lengthX * p.house.widthY) / 1e6;
  const rg = roofGeometry(p.house, p.board, p.roof);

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
        size: `${g.section.thickness}×${g.section.width} × ${len}`,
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
    const sheetPrice =
      s.thickness >= 18 ? p.prices.sheet18 : s.thickness >= 15 ? p.prices.sheet15 : s.thickness <= 12 ? p.prices.sheet12 : p.prices.sheet15;
    const price = s.count * sheetPrice;
    materials.push({
      key: s.key,
      label: s.label,
      size: `лист ${s.short}×${s.long}×${s.thickness}`,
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
    materials.push({
      key: 'ins',
      label: 'Утеплитель (плита)',
      size: `${p.insulation.thickness} мм, ${p.insulation.density} кг/м³`,
      unit: 'м²',
      qty: Math.ceil(insulationQty * 1.05),
      pieces: 0,
      area: insulationQty,
      price: p.prices.insulationM2,
      sum: Math.ceil(insulationQty * 1.05) * p.prices.insulationM2,
      group: 'insulation',
    });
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
    const cl = coatingLayout(rg, p.coating.sheetW, p.coating.sheetL);
    const total = cl.sheets * p.coating.priceM2 * ((p.coating.sheetW * p.coating.sheetL) / 1e6);
    materials.push({
      key: 'roof',
      label: COATING_LABEL[p.coating.type],
      size: `лист ${p.coating.sheetW}×${p.coating.sheetL} · ${cl.rows} ряда × ${cl.perRow}`,
      unit: 'лист',
      qty: cl.sheets,
      pieces: cl.sheets,
      area: cl.area,
      price: p.coating.priceM2,
      sum: total,
      group: 'roof',
    });
    materials.push({
      key: 'ridge',
      label: 'Конёк и планки',
      size: 'конёк + торцевые + карнизные',
      unit: 'м.п.',
      qty: Math.ceil(rg.ridgeLen / 1000 + (rg.rafterLen / 1000) * 4),
      pieces: 0,
      price: 420,
      sum: Math.ceil(rg.ridgeLen / 1000 + (rg.rafterLen / 1000) * 4) * 420,
      group: 'roof',
    });
    if (p.coating.underlayment) {
      materials.push({
        key: 'underlay',
        label: 'Подкладочный ковёр / гидроизоляция',
        size: 'рулон 15 м²',
        unit: 'м²',
        qty: Math.ceil((rg.area / 1e6) * 1.12),
        pieces: 0,
        area: (rg.area / 1e6) * 1.12,
        price: 120,
        sum: Math.ceil((rg.area / 1e6) * 1.12) * 120,
        group: 'roof',
      });
    }
  }
  if (p.foundation.type !== 'none') {
    const price =
      p.foundation.type === 'strip'
        ? foundation.volumeConcrete * 9500
        : foundation.piles * (p.foundation.type === 'usp' ? 7200 : p.foundation.type === 'screw' ? 4800 : 4200);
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
          ? `${foundation.volumeConcrete.toFixed(2)} м³ бетона`
          : `${foundation.piles} свай, шаг ${p.foundation.pileSpacing} мм`,
      unit: p.foundation.type === 'strip' ? 'компл.' : 'свая',
      qty: p.foundation.type === 'strip' ? 1 : foundation.piles,
      pieces: 0,
      price: p.foundation.type === 'strip' ? price : price / Math.max(1, foundation.piles),
      sum: price,
      group: 'foundation',
    });
  }
  if (p.floor.enabled) {
    const deckArea = floorArea;
    if (p.floor.deck !== 'none') {
      const deckQty = Math.ceil((deckArea * 1.1) / ((1250 * 2500) / 1e6));
      materials.push({
        key: 'deck',
        label: p.floor.deck === 'board' ? 'Шпунтованная доска пола' : `OSB ${p.floor.deck === 'osb22' ? 22 : 18} мм на пол`,
        size: p.floor.deck === 'board' ? 'половая доска' : 'лист 1250×2500',
        unit: 'лист',
        qty: deckQty,
        pieces: deckQty,
        area: deckQty * ((1250 * 2500) / 1e6),
        price: p.floor.deck === 'board' ? 1100 : p.prices.sheet18,
        sum: deckQty * (p.floor.deck === 'board' ? 1100 : p.prices.sheet18),
        group: 'sheet',
      });
    }
    if (p.floor.insulation) {
      materials.push({
        key: 'floor-ins',
        label: 'Утеплитель пола',
        size: `${p.floor.insulationThickness} мм`,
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
    size: `на ${lumberVolumePurchased.toFixed(2)} м³`,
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
  const labor =
    floorArea * p.prices.laborM2 +
    (p.roof.enabled ? (rg.area / 1e6) * p.prices.laborRoofM2 : 0) +
    (p.floor.enabled ? floorArea * p.prices.laborFloorM2 : 0);
  const subtotal =
    lumberCost + sheetCost + insCost + roofCost + consCost + foundCost + labor + p.prices.delivery;
  const margin = (subtotal * p.prices.marginPct) / 100;
  const total = subtotal + margin;

  // ---------------- веса конструкции
  const DENSITY = { lumber: 500, osb: 650, osb18: 680, insulation: 45, roof: 12, concrete: 2400 } as const;
  let wLumber = 0;
  for (const m of allMembers) {
    if (!m.lumber) continue;
    wLumber += (m.lumber.length * m.lumber.section.thickness * m.lumber.section.width * DENSITY.lumber) / 1e9;
  }
  // кг: площадь (м²) × толщина (м) × плотность (кг/м³)
  const sheetThk = sheetMaterials.reduce((s, m) => s + m.area * (m.thickness / 1000), 0);
  const wSheets =
    sheetThk * DENSITY.osb +
    (p.floor.enabled && p.floor.deck !== 'none' ? floorArea * 0.018 * DENSITY.osb18 : 0);
  const wIns =
    (insulationQty + (p.floor.insulation ? floorArea : 0)) *
    (p.insulation.thickness / 1000) *
    DENSITY.insulation;
  const roofKgM2 = p.coating.type === 'shingle' ? 42 : p.coating.type === 'none' ? 0 : 12;
  const wRoof = p.roof.enabled ? (rg.area / 1e6) * (roofKgM2 + 8) : 0;
  const wFloor = p.floor.enabled ? floorArea * 0.018 * DENSITY.osb18 : 0;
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
  const rWall =
    p.wallSheathing.enabled ? p.wallSheathing.thickness / 1000 / 0.13 : 0.02 +
    p.board.width / 1000 / 0.038 * 0.85 +
    (p.innerSheathing.enabled ? p.innerSheathing.thickness / 1000 / 0.13 : 0) +
    0.04 +
    0.13;
  const rw =
    0.04 + // внутренняя поверхность
    (p.innerSheathing.enabled ? p.innerSheathing.thickness / 1000 / 0.13 : 0) +
    (p.insulation.thickness / 1000 / p.thermal.lambda) * 0.85 + // мостики холода
    (p.board.width / 1000 / 0.15) * 0.1 + // доля стоек
    (p.wallSheathing.enabled ? p.wallSheathing.thickness / 1000 / 0.13 : 0) +
    0.13; // наружная поверхность
  const rRoof =
    0.04 +
    (p.insulation.thickness / 1000 / p.thermal.lambda) * 0.85 +
    (p.roof.rafterHeight / 1000 / 0.15) * 0.12 +
    0.1;
  const rFloor =
    0.05 +
    (p.floor.insulationThickness / 1000 / p.thermal.lambda) +
    (p.floor.joistHeight / 1000 / 0.15) * 0.12 +
    0.1;
  const reqWall = 3.08; // норматив для ГСОП 4800 (Москва/СПб)
  const reqRoof = 4.95;
  const reqFloor = 4.15;
  const thermal = {
    wall: rw,
    roof: rRoof,
    floor: rFloor,
    gsop: region.gsop,
    dewpointMargin: rw - reqWall,
    req: { wall: reqWall, roof: reqRoof, floor: reqFloor },
  };
  void rWall;

  // ---------------- снег / ветер / прогибы
  const snowPerRegion = [0.5, 0.8, 1.2, 1.5, 1.8, 2.1, 2.4, 2.7];
  const windPerRegion = [0.17, 0.23, 0.3, 0.38, 0.48, 0.6, 0.73];
  const snowGround = snowPerRegion[Math.min(7, Math.max(0, p.loads.snowRegion - 1))] * 100; // кг/м²
  const roofAngleRad = (p.roof.slope * Math.PI) / 180;
  const mu = p.roof.slope <= 25 ? 1 : p.roof.slope <= 60 ? (60 - p.roof.slope) / 35 : 0;
  // снеговой мешок у перепада высот / у парапета: +30% для двускатной с ригелями
  const driftCoeff = p.roof.slope < 25 ? 1.25 : 1;
  const snowRoof = snowGround * mu * driftCoeff;
  const roofOwn = weights.roof / Math.max(1, rg.area / 1e6);
  const roofWeight = roofOwn + snowRoof;
  const wind = windPerRegion[Math.min(6, Math.max(0, p.loads.windRegion - 1))] * 100;

  // стропило: равномерная нагрузка на погонный метр
  // Проектировочный пролёт стропила — от обвязки до конька без свеса
  const rafterSpan = (rg.rafterLen / 1000) * Math.cos(roofAngleRad) - p.roof.eaveOverhang / 1000;
  const rafterStep = p.roof.spacing / 1000;
  const rafterLoad = roofWeight * rafterStep; // кг/м
  const bR = p.roof.rafterThickness / 1000;
  const hR = p.roof.rafterHeight / 1000;
  const rafterW = (bR * hR * hR) / 6; // м³
  const rafterI = (bR * Math.pow(hR, 3)) / 12; // м⁴
  const E = 10e9; // Па
  const rafterM = (rafterLoad * 9.81 * Math.pow(rafterSpan, 2)) / 8; // Н·м
  const rafterStress = rafterM / rafterW / 1e6; // МПа
  const rafterAllow = 13;
  const deflection = (5 * rafterLoad * 9.81 * Math.pow(rafterSpan, 4)) / (384 * E * rafterI) * 1000; // мм
  const deflectionLimit = (rafterSpan * 1000) / 200;

  const joistSpan = (p.house.widthY / 1000) * (p.house.widthY > 4500 ? 0.5 : 1);
  const joistStep = p.floor.spacing / 1000;
  const floorLoad = p.loads.floorLive + 120;
  const joistLoad = floorLoad * joistStep;
  const bJ = p.floor.joistThickness / 1000;
  const hJ = p.floor.joistHeight / 1000;
  const joistW = (bJ * hJ * hJ) / 6;
  const joistI = (bJ * Math.pow(hJ, 3)) / 12;
  const joistM = (joistLoad * 9.81 * Math.pow(joistSpan, 2)) / 8;
  const joistStress = joistM / joistW / 1e6;
  const joistAllow = 13;
  const joistDeflection = (5 * joistLoad * 9.81 * Math.pow(joistSpan, 4)) / (384 * E * joistI) * 1000;
  const joistLimit = (joistSpan * 1000) / 300;

  const loads = {
    snowGround,
    snowRoof,
    roofWeight,
    wind,
    rafterLoad,
    rafterStress,
    rafterAllow,
    deflection,
    deflectionLimit,
    floorLoad,
    joistStress,
    joistAllow,
    joistDeflection,
    joistLimit,
  };

  const coatingInfo = coatingLayout(rg, p.coating.sheetW, p.coating.sheetL);

  return {
    frames,
    members: allMembers,
    walls,
    cuts,
    sheetMaterials,
    materials,
    totals: {
      volume: lumberVol,
      volumeWithWaste: lumberVolumePurchased,
      wastePct: (() => {
        const cap = cuts.reduce(
          (s, g) => s + (g.boards.length * g.stock * g.section.thickness * g.section.width) / 1e9,
          0,
        );
        const used = cuts.reduce((s, g) => s + g.volume, 0);
        return cap ? ((cap - used) / cap) * 100 : 0;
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
      innerArea: wa.net / 1e6,
      rafterLen: rg.rafterLen,
      rise: rg.rise,
      studs,
      pieces: reqs.length,
      cutLength: cuts.reduce((s, g) => s + g.totalLength, 0) / 1000,
      foundationPiles: foundation.piles,
      foundationLength: foundation.length,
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
      uWall: 1 / thermal.wall,
      gsop: thermal.gsop,
      dewpointMargin: thermal.dewpointMargin,
      floorHeating: thermal.floor,
      req: thermal.req,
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
      raftersOk: loads.rafterStress <= loads.rafterAllow && loads.deflection <= loads.deflectionLimit,
      joistsOk: loads.joistStress <= loads.joistAllow && loads.joistDeflection <= loads.joistLimit,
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
    case 'joist':
      return 'балка';
    case 'ridge':
      return 'конёк';
    case 'collar':
      return 'ригель';
    default:
      return `${s.thickness}×${s.width}`;
  }
}

export function openingSummary(p: Project, c: Computed) {
  return p.openings.map((o) => {
    const f = c.frames.find((x) => x.id === o.wall)!;
    return {
      ...o,
      wallLabel: o.wall,
      startMm: Math.round((o.line * f.spacing) / 1 * 1),
      widthMm: Math.round(o.width),
      headerMm: o.header,
    };
  });
}

export const wallName: Record<WallId, string> = {
  A: 'Стена A — фасад',
  B: 'Стена B — левый торец',
  C: 'Стена C — задняя',
  D: 'Стена D — правый торец',
};
