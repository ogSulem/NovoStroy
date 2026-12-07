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
  buildFraming,
  buildRoof,
  roofGeometry,
  sheathingPieces,
  wallFrames,
  wallArea,
  type WallFrame,
} from './geometry';
import { cutGroups, pack2D, type PieceReq } from './cut';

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
  },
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
  };
  cost: {
    lumber: number;
    sheets: number;
    insulation: number;
    roof: number;
    consumables: number;
    labor: number;
    delivery: number;
    subtotal: number;
    margin: number;
    total: number;
    perM2: number;
  };
}

export function computeProject(input: Project): Computed {
  const p: Project = structuredClone(input);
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
  const allMembers = [...members, ...roofMembers];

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
  const cuts = cutGroups(reqs, p.board.stockLength);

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
  const lumberVolumePurchased = cuts.reduce(
    (s, g) => s + (g.boards.length * g.stock * g.section.thickness * g.section.width) / 1e9,
    0,
  );
  const insulationQty = p.insulation.enabled ? wa.net / 1e6 : 0;

  const materials: MaterialRow[] = [];
  for (const g of cuts) {
    const vol = (g.boards.length * g.stock * g.section.thickness * g.section.width) / 1e9;
    const price = vol * p.prices.lumberM3;
    materials.push({
      key: `l-${g.key}`,
      label: 'Доска / брус',
      size: `${g.section.thickness}×${g.section.width}, L=${g.stock}`,
      unit: 'шт',
      qty: g.boards.length,
      pieces: g.totalPieces,
      totalLength: g.totalLength,
      volume: vol,
      price: p.prices.lumberM3,
      sum: price,
      group: 'lumber',
    });
  }
  for (const s of sheetMaterials) {
    const price = s.count * (s.thickness >= 15 ? p.prices.sheet15 : p.prices.sheet12);
    materials.push({
      key: s.key,
      label: s.label,
      size: `лист ${s.short}×${s.long}×${s.thickness}`,
      unit: 'лист',
      qty: s.count,
      pieces: s.layout.pieces,
      area: s.usedArea,
      price: s.thickness >= 15 ? p.prices.sheet15 : p.prices.sheet12,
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
  if (p.roof.enabled) {
    materials.push({
      key: 'roof',
      label: 'Кровельное покрытие',
      size: ':  с учётом свесов',
      unit: 'м²',
      qty: Math.ceil(rg.area / 1e6),
      pieces: 0,
      area: rg.area / 1e6,
      price: p.prices.roofM2,
      sum: Math.ceil(rg.area / 1e6) * p.prices.roofM2,
      group: 'roof',
    });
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
  const labor = floorArea * p.prices.laborM2;
  const subtotal = lumberCost + sheetCost + insCost + roofCost + consCost + labor + p.prices.delivery;
  const margin = (subtotal * p.prices.marginPct) / 100;
  const total = subtotal + margin;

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
    },
    cost: {
      lumber: lumberCost,
      sheets: sheetCost,
      insulation: insCost,
      roof: roofCost,
      consumables: consCost,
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
