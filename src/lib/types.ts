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
  /** точная привязка левого края к стене, мм (если задана — приоритетнее линии сетки) */
  x?: number;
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
}

export interface BoardConfig {
  thickness: number;
  width: number;
  spacing: number;
  /** spacing is derived from sections when true */
  autoSpacing: boolean;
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

export interface FloorConfig {
  enabled: boolean;
  joistThickness: number;
  joistHeight: number;
  spacing: number;
  /** обшивка пола */
  deck: 'osb18' | 'osb22' | 'board' | 'none';
  insulation: boolean;
  insulationThickness: number;
}

export type FoundationType = 'piles' | 'screw' | 'strip' | 'usp' | 'none';

export interface FoundationConfig {
  type: FoundationType;
  pileSpacing: number;
  /** цена за сваю/метр, ₽ */
  unitPrice: number;
  /** несущая способность сваи, кН (СП 24.13330, табличные значения) */
  pileCapacity: number;
  /** глубина промерзания, м (СП 131.13330) — заложение свай и подошвы ленты */
  frostDepth: number;
}

export interface ThermalConfig {
  /** город/регион для ГСОП */
  region: string;
  /** λ утеплителя, Вт/(м·К) */
  lambda: number;
  /** внутренняя температура, °C */
  tIn: number;
  /** влажностный режим помещений: СП 50.13330 табл. 1 (сухой/нормальный/влажный) */
  humidity: 'dry' | 'normal' | 'wet';
  vaporBarrier: boolean;
}

export interface LoadsConfig {
  /** снеговой район I…VIII */
  snowRegion: number;
  /** ветровой район I…VII */
  windRegion: number;
  /** полезная нагрузка на перекрытие, кг/м² (СП 20.13330 табл. 8.3) */
  floorLive: number;
  /** вес кровельного пирога сверх листа, кг/м² */
  roofDeck: number;
}

export type CoatingType = 'metal' | 'seam' | 'shingle' | 'ondulin' | 'none';

export interface RoofCoating {
  type: CoatingType;
  priceM2: number;
  /** размер листа, мм — у мелкоштучных покрытий это модуль раскладки */
  sheetW: number;
  sheetL: number;
  underlayment: boolean;
  /** полезная (рабочая) ширина листа, мм: по ней считается число листов в ряду */
  effectiveW?: number;
  /**
   * Материал бригаде: «лист», «м²», «упаковка». Раньше в спецификации любая
   * кровля числилась листами 1180×2000, и пачка гибкой черепицы считалась
   * «54 листа 1180×2000» — кладовщику такое не заказать.
   */
  unit?: 'лист' | 'м²' | 'упак';
}

export interface Branding {
  company: string;
  phone: string;
  site: string;
  manager: string;
  accent: string;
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
  /** ₽ за м² мембраны */
  membraneM2: number;
  /** ₽ за м³ на крепёж */
  fastenersM3: number;
  /** ₽ за м² сборки */
  laborM2: number;
  delivery: number;
  marginPct: number;
  budget: number;
  /** цена за лист OSB 18 мм */
  sheet18: number;
  /** цена за лист OSB 22 мм */
  sheet22: number;
  /** ₽ за м² кровельных работ */
  laborRoofM2: number;
  laborFloorM2: number;
  foundationM: number;
  /** ₽ за м погонный коньковых и торцевых планок */
  ridgeM: number;
  /** ₽ за м² подкладочного ковра / гидроизоляции под кровлей */
  underlayM2: number;
  /** ₽ за кВт·ч — для оценки годового отопления; 0 = не считать */
  energyKwh: number;
  /** ₽ за м² шпунтованной доски пола */
  deckBoardM: number;
  /** ₽ за м³ бетона ленточного фундамента (с арматурой и опалубкой) */
  concreteM3: number;
}

export interface Project {
  name: string;
  /** версия схемы проекта — для миграций при загрузке */
  schema?: number;
  client: string;
  address: string;
  house: HouseConfig;
  board: BoardConfig;
  openings: Opening[];
  wallSheathing: SheathingConfig;
  innerSheathing: SheathingConfig;
  insulation: {
    enabled: boolean;
    /** толщина утеплителя стен, мм */
    thickness: number;
    /** толщина утеплителя кровли, мм */
    roofThickness: number;
    density: number;
  };
  roof: RoofConfig;
  prices: PriceConfig;
  floor: FloorConfig;
  foundation: FoundationConfig;
  thermal: ThermalConfig;
  /** заполнение окон: камеры стеклопакета и энергосбережение */
  frames?: 'single' | 'double' | 'triple' | 'energy';
  loads: LoadsConfig;
  coating: RoofCoating;
  branding: Branding;
  /** доступные длины доски на складе, мм */
  stockLengths: number[];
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
  /** ветровое (лобовое) стропило по фронтонному свесу */
  | 'barge'
  /** обрешётка: доска поперёк стропил под покрытие, шаг задаёт покрытие */
  | 'batten'
  | 'corner'
  | 'sheathing'
  | 'roof'
  | 'glass'
  /** обвязка окна: стойки, подоконник и импост — читаемая коробка проёма */
  | 'window'
  /** полотно двери или ворот: непрозрачная панель, а не стекло */
  | 'leaf'
  | 'frame'
  | 'rim'
  | 'block'
  | 'beam'
  | 'post'
  /** столбик под прогон перекрытия: работает на сжатие, стоит на подушке */
  | 'column'
  | 'pile'
  | 'foundation'
  | 'skirt'
  | 'ridgecap';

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
  /**
   * К какому узлу относится деталь. Нужен сцене: в режиме «Крыша» видно
   * только кровлю, а не лаги пола (у них тот же kind — балка).
   */
  layer?: 'roof' | 'floor' | 'foundation';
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

export interface Board {
  index: number;
  /** pieces — подробные метки деталей: см. Board.cuts для раскроя */
  cuts: { len: number; role: string; id: string; piece?: PieceLabel }[];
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
  /** длинномеры, уже разрезанные на сегменты: длина детали, сегмент и число частей */
  spliced?: { len: number; role: string; count: number; seg: number; parts: number }[];
  /** стоимость пиломатериала группы, ₽ */
  cost: number;
}

/** Деталь в раскрое: что это за доска и в какой узел дома она идёт. */
export interface PieceLabel {
  role: string;
  stage: 'walls' | 'floor' | 'roof' | 'foundation';
  /** обозначение стены A–D для деталей каркаса */
  wall?: WallId;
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

export interface TierVariant {
  id: string;
  name: string;
  note: string;
  /** R стены, м²·К/Вт — видно, чем платите за экономию */
  rWall: number;
  /** R кровли, м²·°С/Вт */
  rRoof: number;
  /** прогиб лаг, мм */
  joistDeflection: number;
  studs: number;
  lumber: number;
  ok: boolean;
  /** стены, кровля и пол держат норматив по теплу */
  thermalOk: boolean;
  total: number;
  perM2: number;
  volume: number;
  sheets: number;
  delta: number;
  config: Project;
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
  group: 'lumber' | 'sheet' | 'insulation' | 'roof' | 'foundation' | 'consumables';
}
