export type WallId = 'A' | 'B' | 'C' | 'D';
export type OpeningKind = 'window' | 'door' | 'gate';

export interface Opening {
  id: string;
  wall: WallId;
  kind: OpeningKind;
  /** starting grid line index (0 based) */
  line: number;
  /** width in sections (bays) */
  bays: number;
  /** clear opening width, mm */
  width: number;
  /** sill height from floor, mm */
  bottom: number;
  /** head height from floor, mm */
  top: number;
  /** lintel (перемычка) height in mm, auto table if 0 */
  header: number;
  /** additional trimmers each side */
  supports: number;
}

export type SheetOrientation = 'vertical' | 'horizontal';

export interface SheathingConfig {
  enabled: boolean;
  short: number;
  long: number;
  thickness: number;
  minPiece: number;
  stagger: boolean;
  orientation: SheetOrientation;
}

export interface RoofConfig {
  enabled: boolean;
  slope: number;
  rafterThickness: number;
  rafterHeight: number;
  joistThickness: number;
  joistHeight: number;
  eaveOverhang: number;
  gableOverhang: number;
  ridge: 'X' | 'Y';
  collars: 'none' | 'auto' | 'always';
  spacing: number;
  sheathing: boolean;
}

export interface BoardConfig {
  thickness: number;
  width: number;
  spacing: number;
  /** spacing is derived from sections when true */
  autoSpacing: boolean;
  stockLength: number;
  topStrapping: number;
  corner: 'stack' | 'flush';
}

export interface HouseConfig {
  lengthX: number;
  widthY: number;
  sectionsX: number;
  sectionsY: number;
  wallHeight: number;
}

export interface PriceConfig {
  /** ₽ за м³ пиломатериала */
  lumberM3: number;
  /** ₽ за лист OSB 15 мм */
  sheet15: number;
  /** ₽ за лист OSB 12 мм */
  sheet12: number;
  /** ₽ за м² утеплителя */
  insulationM2: number;
  /** ₽ за м² кровельного покрытия */
  roofM2: number;
  /** ₽ за м² мембраны */
  membraneM2: number;
  /** ₽ за м³ на крепёж */
  fastenersM3: number;
  /** ₽ за м² сборки */
  laborM2: number;
  delivery: number;
  marginPct: number;
  budget: number;
}

export interface Project {
  name: string;
  client: string;
  address: string;
  house: HouseConfig;
  board: BoardConfig;
  openings: Opening[];
  wallSheathing: SheathingConfig;
  innerSheathing: SheathingConfig;
  insulation: { enabled: boolean; thickness: number; density: number };
  roof: RoofConfig;
  prices: PriceConfig;
}

export interface Section {
  thickness: number;
  width: number;
}

export type MemberKind =
  | 'stud'
  | 'king'
  | 'plate'
  | 'header'
  | 'sill'
  | 'cripple'
  | 'rafter'
  | 'joist'
  | 'ridge'
  | 'collar'
  | 'corner'
  | 'sheathing'
  | 'roof'
  | 'glass'
  | 'frame';

export interface Member {
  id: string;
  kind: MemberKind;
  /** center in model mm: x along length, y along width, z vertical */
  c: [number, number, number];
  /** box size in model mm */
  s: [number, number, number];
  /** rotation axis in model coords */
  rot?: { axis: [number, number, number]; angle: number };
  wall?: WallId;
  /** lumber: section + length along grain */
  lumber?: { section: Section; length: number };
  /** sheet piece */
  sheet?: { w: number; h: number; thickness: number; wall?: WallId };
  opacity?: number;
}

export interface Rect {
  /** offset along wall */
  x: number;
  /** height from floor */
  z: number;
  w: number;
  h: number;
}

export interface WallInfo {
  id: WallId;
  start: [number, number];
  dir: [number, number];
  normal: [number, number];
  length: number;
  sections: number;
  spacing: number;
  openRects: Rect[];
  studs: number;
  pieces: number;
}

export interface CutPiece {
  id: string;
  len: number;
  role: string;
}

export interface Board {
  index: number;
  cuts: { len: number; role: string; id: string }[];
  used: number;
  stock: number;
}

export interface CutGroup {
  key: string;
  section: Section;
  stock: number;
  boards: Board[];
  totalPieces: number;
  totalLength: number;
  volume: number;
  wastePct: number;
  overlong: { len: number; role: string; count: number }[];
}

export interface PackedPiece {
  id: string;
  w: number;
  h: number;
  x: number;
  y: number;
  rotated: boolean;
  label: string;
}

export interface SheetLayout {
  index: number;
  pieces: PackedPiece[];
  usedArea: number;
}

export interface Pack2DResult {
  sheets: SheetLayout[];
  pieces: number;
  sheetArea: number;
  usedArea: number;
  wastePct: number;
  large: PackedPiece[];
}

export interface SheetMaterial {
  key: string;
  label: string;
  thickness: number;
  short: number;
  long: number;
  count: number;
  area: number;
  usedArea: number;
  wastePct: number;
  layout: Pack2DResult;
}

export interface MaterialRow {
  key: string;
  label: string;
  size: string;
  unit: string;
  qty: number;
  pieces: number;
  totalLength?: number;
  volume?: number;
  area?: number;
  price: number;
  sum: number;
  group: 'lumber' | 'sheet' | 'insulation' | 'roof' | 'consumables';
}
