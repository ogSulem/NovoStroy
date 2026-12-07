import type {
  BoardConfig,
  HouseConfig,
  Member,
  Opening,
  Rect,
  RoofConfig,
  Section,
  WallId,
  WallInfo,
} from './types';

export const WALL_LABELS: Record<WallId, string> = { A: 'A', B: 'B', C: 'C', D: 'D' };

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
  const maxW = frame.spacing * Math.max(1, op.bays);
  const w = clamp(op.width, 200, Math.min(maxW, frame.length));
  const center = (op.line * frame.spacing + op.bays * frame.spacing) / 2;
  const x = clamp(center - w / 2, 0, Math.max(0, frame.length - w));
  const h = Math.max(100, op.top - op.bottom);
  return { x, z: op.bottom, w, h };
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
  walls: WallInfo[];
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
): FrameResult {
  const members: Member[] = [];
  const t = board.thickness;
  const w = board.width;
  const H = h.wallHeight;
  const section: Section = { thickness: t, width: w };
  const infos: WallInfo[] = [];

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
    let studCount = 0;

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
      const s: [number, number, number] =
        axis === 'x' ? [along, across, vert] : [across, vert, along];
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

    // bottom plate (laid flat: 160 across the wall, 60 up)
    add('plate', f.length / 2, t / 2, f.length, w, t);
    // top strapping
    const straps = Math.max(1, Math.round(board.topStrapping));
    for (let i = 0; i < straps; i++) {
      add('plate', f.length / 2, H - t / 2 - i * t, f.length, w, t);
    }

    // studs on every grid line, cut around openings
    for (let i = 0; i <= f.sections; i++) {
      const uRaw = i * f.spacing;
      const u = clamp(uRaw, t / 2 + 1, f.length - t / 2 - 1);
      const cuts = ops
        .filter((r) => u > r.x - t / 2 - 1 && u < r.x + r.w + t / 2 + 1)
        .sort((a, b) => a.z - b.z);
      let z0 = t;
      for (const r of cuts) {
        const len = r.z - z0;
        if (len > 80) {
          add('cripple', u, z0 + len / 2, t, w, len);
          studCount++;
        }
        z0 = Math.max(z0, r.z + r.h);
      }
      const rest = H - t * straps - z0;
      if (rest > 80) {
        add('stud', u, z0 + rest / 2, t, w, rest);
        studCount++;
      }
    }

    // openings: king studs, trimmers, headers, sills
    for (const { o, r } of pairs) {
      // king studs on both edges (full height, from bottom plate to top plate)
      for (const edge of [-1, 1]) {
        const u = edge < 0 ? r.x - t / 2 : r.x + r.w + t / 2;
        if (u > t && u < f.length - t) {
          add('king', u, t + (H - t * (straps + 1)) / 2, t, w, H - t * (straps + 1));
          studCount++;
        }
      }
      // trimmers under the header / beside the opening
      for (let k = 0; k < Math.min(3, o.supports); k++) {
        for (const edge of [-1, 1]) {
          const u = edge < 0 ? r.x - t * (1.5 + k) : r.x + r.w + t * (1.5 + k);
          if (u > t && u < f.length - t) {
            add('king', u, t + (H - t * (straps + 1)) / 2, t, w, H - t * (straps + 1));
            studCount++;
          }
        }
      }

      const header = o.header > 0 ? o.header : autoHeader(r.w);
      const along = r.w + t * 2;
      add('header', r.x + r.w / 2, r.z + r.h + header / 2, along, w, header);
      if (o.kind === 'window') {
        add('sill', r.x + r.w / 2, r.z + t / 2, along, w, t);
        // cripples under the sill
        const below = r.z - t;
        if (below > 120) {
          const n = Math.max(1, Math.round(along / (t * 4)));
          for (let k = 0; k <= n; k++) {
            const uu = r.x + (along * k) / n;
            add('cripple', uu, t + below / 2, t, w, below);
          }
        }
      }
      // glass / leaf
      const d = o.kind === 'gate' ? 45 : 32;
      members.push({
        id: uid('gl'),
        kind: 'glass',
        c: forward(f, r.x + r.w / 2, 0, r.z + r.h / 2),
        s: axis === 'x' ? [r.w, r.h, d] : [d, r.h, r.w],
        opacity: o.kind === 'door' ? 0.4 : 0.26,
        wall: f.id,
      });
    }

    // corner posts
    for (const u of [t / 2, f.length - t / 2]) {
      add('corner', u, (H - t) / 2, t, w, H - t);
    }

    infos.push({
      id: f.id,
      start: [0, 0],
      dir: [1, 0],
      normal: [0, 1],
      length: f.length,
      sections: f.sections,
      spacing: f.spacing,
      openRects: ops,
      studs: studCount,
      pieces: members.filter((m) => m.wall === f.id && m.lumber).length,
    });
  }

  return { members, walls: infos };
}

/** Gable roof: rafters, ridge, ceiling joists with optional collars. */
export function buildRoof(h: HouseConfig, roof: RoofConfig): Member[] {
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
  const spacing = Math.min(
    roof.spacing,
    (alongX ? h.lengthX : h.widthY) / Math.max(1, alongX ? h.sectionsX : h.sectionsY),
  );
  const positions = Math.max(1, Math.round((alongX ? h.lengthX : h.widthY) / spacing));
  const topOfWall = h.wallHeight;

  const rafterSec: Section = { thickness: roof.rafterThickness, width: roof.rafterHeight };
  const joistSec: Section = { thickness: roof.joistThickness, width: roof.joistHeight };

  // ridge beam (spliced in practice)
  out.push({
    id: uid('r'),
    kind: 'ridge',
    c: alongX ? [0, topOfWall + rise - 100, 0] : [0, topOfWall + rise - 100, 0],
    s: alongX ? [ridgeLen, 200, 60] : [60, 200, ridgeLen],
    lumber: { section: { thickness: 60, width: 200 }, length: ridgeLen },
  });

  for (let i = 0; i <= positions; i++) {
    const p = (i / positions - 0.5) * (alongX ? h.lengthX : h.widthY);
    for (const side of [-1, 1]) {
      out.push({
        id: uid('r'),
        kind: 'rafter',
        c: alongX ? [p, topOfWall + rise / 2, (side * (run + eave)) / 2] : [(side * (run + eave)) / 2, topOfWall + rise / 2, p],
        s: alongX
          ? [rafterSec.width, rafterLen, rafterSec.thickness]
          : [rafterLen, rafterSec.width, rafterSec.thickness],
        rot: alongX
          ? { axis: [1, 0, 0], angle: side * slope }
          : { axis: [0, 0, 1], angle: -side * slope },
        lumber: { section: rafterSec, length: rafterLen },
      });
    }
    // ceiling joist / tie
    out.push({
      id: uid('j'),
      kind: 'joist',
      c: alongX ? [p, topOfWall + joistSec.width / 2, 0] : [0, topOfWall + joistSec.width / 2, p],
      s: alongX
        ? [joistSec.thickness, joistSec.width, span]
        : [span, joistSec.width, joistSec.thickness],
      lumber: { section: joistSec, length: span },
    });
    const addCollar = roof.collars === 'always' || (roof.collars === 'auto' && rafterLen > 4500);
    if (addCollar) {
      const zc = topOfWall + rise * 0.55;
      const collarLen = span * 0.45;
      out.push({
        id: uid('c'),
        kind: 'collar',
        c: alongX ? [p, zc, 0] : [0, zc, p],
        s: alongX ? [60, 160, collarLen] : [collarLen, 160, 60],
        lumber: { section: { thickness: 60, width: 160 }, length: collarLen },
      });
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

  return out;
}

export function roofGeometry(h: HouseConfig, board: BoardConfig, roof: RoofConfig) {
  const span = roof.ridge === 'X' ? h.widthY : h.lengthX;
  const run = span / 2;
  const slope = (roof.slope * Math.PI) / 180;
  const rise = run * Math.tan(slope);
  const ridgeLen = (roof.ridge === 'X' ? h.lengthX : h.widthY) + roof.gableOverhang * 2;
  const rafterLen = (run + roof.eaveOverhang) / Math.cos(slope);
  const area = 2 * rafterLen * ridgeLen;
  void board;
  return { rise, run, ridgeLen, rafterLen, area, topOfWall: h.wallHeight };
}

export function wallArea(h: HouseConfig, frames: WallFrame[]) {
  let gross = 0;
  let openings = 0;
  for (const f of frames) {
    gross += f.length * h.wallHeight;
    for (const o of f.openRects) openings += o.w * o.h;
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

/** Sheathing pieces per wall in wall coordinates, already split to sheet size. */
export function sheathingPieces(
  frame: WallFrame,
  H: number,
  cfg: { short: number; long: number; minPiece: number; orientation: 'vertical' | 'horizontal' },
): RectPiece[] {
  const vertical = cfg.orientation === 'vertical';
  const colW = Math.min(vertical ? cfg.short : cfg.long, frame.length);
  const rowH = Math.min(vertical ? cfg.long : cfg.short, H);
  const cols = Math.ceil(frame.length / colW - 1e-6);
  const rows = Math.ceil(H / rowH - 1e-6);
  const pieces: RectPiece[] = [];

  for (let c = 0; c < cols; c++) {
    const x0 = c * colW;
    const w = Math.min(colW, frame.length - x0);
    for (let r = 0; r < rows; r++) {
      const z0 = r * rowH;
      const h = Math.min(rowH, H - z0);
      let cells: Rect[] = [{ x: x0, z: z0, w, h }];
      for (const op of frame.openRects) {
        cells = cells.flatMap((cell) => subtract(cell, op));
      }
      const split = r > 0;
      for (const cell of cells) {
        if (cell.w < 70 || cell.h < 70) continue;
        pieces.push({ w: cell.w, h: cell.h, x: cell.x, z: cell.z, wall: frame.id, split });
      }
    }
  }
  return pieces.filter((p) => Math.min(p.w, p.h) >= Math.min(cfg.minPiece, 120) || Math.min(p.w, p.h) > 200);
}
