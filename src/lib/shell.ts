import type { HouseConfig, Project, WallId } from './types';
import { wallFrames, type WallFrame } from './geometry';

/** Минимальный «контур стены»: без THREE, чтобы проверялся в node-тестах. */
export interface WallOutline {
  id: WallId;
  /** точки контура в координатах стены: x — вдоль стены, y — вверх */
  points: [number, number][];
  /** вырезы проёмов (прямоугольники, уже поджатые от контура) */
  holes: { x: number; y: number; w: number; h: number }[];
}

/** Зазор, на который вырез поджимается внутрь: триангуляция не любит общих вершин. */
export const SHELL_HOLE_EPS = 0.6;

export function roofRise(house: HouseConfig, roof: { enabled: boolean; slope: number; ridge: 'X' | 'Y' }): number {
  if (!roof.enabled) return 0;
  const span = roof.ridge === 'X' ? house.widthY : house.lengthX;
  return (span / 2) * Math.tan((roof.slope * Math.PI) / 180);
}

/** Фронтонные стены — те, что стоят поперёк конька. */
export function gableWalls(roof: { enabled: boolean; ridge: 'X' | 'Y' }): WallId[] {
  if (!roof.enabled) return [];
  return roof.ridge === 'X' ? ['B', 'D'] : ['A', 'C'];
}

/**
 * Контур стены: прямоугольник плюс треугольник фронтона.
 * Верхний левый угол есть у любой стены — именно его отсутствие превращало
 * продольные стены в треугольники и «открывало» дом под кровлей.
 */
export function wallOutline(
  frame: WallFrame,
  house: HouseConfig,
  roof: { enabled: boolean; slope: number; ridge: 'X' | 'Y' },
  openings: Project['openings'],
  rectOf: (o: Project['openings'][number], f: WallFrame) => { x: number; z: number; w: number; h: number },
): WallOutline {
  const H = house.wallHeight;
  const rise = roofRise(house, roof);
  const isGable = gableWalls(roof).includes(frame.id);
  const points: [number, number][] = [[0, 0], [frame.length, 0], [frame.length, H]];
  if (isGable) points.push([frame.length / 2, H + rise]);
  points.push([0, H]);

  const eps = SHELL_HOLE_EPS;
  const holes: WallOutline['holes'] = [];
  for (const o of openings.filter((op) => op.wall === frame.id)) {
    const r = rectOf(o, frame);
    const x0 = Math.max(r.x + eps, eps);
    const x1 = Math.min(r.x + r.w - eps, frame.length - eps);
    const y0 = Math.max(r.z + eps, eps);
    const y1 = Math.min(r.z + r.h - eps, H - eps);
    if (x1 - x0 < 2 || y1 - y0 < 2) continue;
    holes.push({ x: x0, y: y0, w: x1 - x0, h: y1 - y0 });
  }
  return { id: frame.id, points, holes };
}

/** Контуры всех четырёх стен — вход для 3D-оболочки и для проверок. */
export function wallOutlines(
  house: HouseConfig,
  roof: { enabled: boolean; slope: number; ridge: 'X' | 'Y' },
  openings: Project['openings'],
  rectOf: (o: Project['openings'][number], f: WallFrame) => { x: number; z: number; w: number; h: number },
): WallOutline[] {
  return wallFrames(house).map((f) => wallOutline(f, house, roof, openings, rectOf));
}

/** Площадь многоугольника по формуле шнуровки (без знака). */
export function polygonArea(points: [number, number][]): number {
  let s = 0;
  for (let i = 0; i < points.length; i++) {
    const [x1, y1] = points[i];
    const [x2, y2] = points[(i + 1) % points.length];
    s += x1 * y2 - x2 * y1;
  }
  return Math.abs(s) / 2;
}

/** Площадь стены с проёмами — эталон, с которым сверяется 3D-оболочка. */
export function outlineNetArea(o: WallOutline): number {
  return polygonArea(o.points) - o.holes.reduce((sum, h) => sum + h.w * h.h, 0);
}

/**
 * Точки привязки размеров для 3D: где ставить размерную линию и подпись.
 * Считаем в метрах 3D-сцены (мм → м), чтобы подписи не улетали за модель.
 */
export function dimensionAnchors(
  house: HouseConfig,
  roof: { enabled: boolean; slope: number; eaveOverhang?: number; gableOverhang?: number },
): {
  length: { x: number; z: number };
  width: { x: number; z: number };
  height: { x: number; y: number; z: number };
} {
  const L = house.lengthX * 0.001;
  const W = house.widthY * 0.001;
  const H = house.wallHeight * 0.001;
  const eave = (roof.eaveOverhang ?? 0) * 0.001;
  const front = W / 2 + Math.max(0.9, eave + 0.5);
  const side = L / 2 + Math.max(0.9, eave * 0.6 + 0.55);
  return {
    // спереди и справа, строго за пределами свеса кровли
    length: { x: 0, z: front },
    width: { x: side, z: 0 },
    // высоту вешаем у ближнего к камере левого угла: линия стоит перед свесом,
    // поэтому подпись не наползает на карниз, но и не «висит в воздухе»
    height: {
      x: -L / 2 - Math.max(0.6, (roof.gableOverhang ?? 0) * 0.001 + 0.3),
      y: H / 2,
      z: W / 2 + Math.max(0.8, eave + 0.3),
    },
  };
}

/**
 * Подписи осей A…D: на земле у углов, за пределами свеса кровли.
 * Смещение считается от свеса: буква не должна попадать под скат, иначе
 * на экране она оказывается «на крыше». Координаты — метры.
 */
export function axisAnchors(
  house: HouseConfig,
  roof: { eaveOverhang?: number; gableOverhang?: number } = {},
): { text: string; pos: [number, number, number] }[] {
  const L = house.lengthX * 0.001;
  const W = house.widthY * 0.001;
  const eave = (roof.eaveOverhang ?? 0) * 0.001;
  const gable = (roof.gableOverhang ?? 0) * 0.001;
  const d = Math.max(0.75, eave + 0.35);
  const dz = Math.max(0.75, gable + 0.45);
  return [
    { text: 'A', pos: [-L / 2 - dz, 0.04, -W / 2 - d] },
    { text: 'D', pos: [L / 2 + dz, 0.04, -W / 2 - d] },
    { text: 'B', pos: [-L / 2 - dz, 0.04, W / 2 + d] },
    { text: 'C', pos: [L / 2 + dz, 0.04, W / 2 + d] },
  ];
}
