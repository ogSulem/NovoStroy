import { computeProject, DEFAULT_PROJECT } from './calc';
import type { Project } from './types';

export interface HouseTemplate {
  id: string;
  name: string;
  note: string;
  /** размеры дома, м */
  size: string;
  make: () => Project;
}

const base = () => structuredClone(DEFAULT_PROJECT);

/**
 * Утеплитель заполняет полость каркаса целиком: и стена, и стропило, и лага.
 * Плиту подрезают по фактической ширине стойки, поэтому толщина = сечению, а не
 * «сечение минус зазор» — незаполненная полость это мостик холода и конденсат.
 */
const fitInsulation = (p: Project, thick?: number, density?: number) => {
  p.insulation = {
    ...p.insulation,
    thickness: Math.min(thick ?? p.insulation.thickness, p.board.width),
    // кровля: между утеплителем и обшивкой нужен вентзазор 20 мм, иначе настил
    // намокает изнутри. Пол заполняем на всю глубину лаги — там зазора не нужно.
    roofThickness: Math.max(50, p.roof.rafterHeight - 20),
    density: density ?? p.insulation.density,
  };
  p.floor = { ...p.floor, insulationThickness: p.floor.joistHeight };
  return p;
};

/** Быстрый старт: типовые дома, из которых удобно дорабатывать свой. */
export const HOUSE_TEMPLATES: HouseTemplate[] = [
  {
    id: 'bath',
    name: 'Баня 4×3',
    note: 'Мини-каркас, печь и парная',
    size: '4 × 3 м',
    make: () => {
      const p = base();
      p.name = 'Баня 4×3';
      p.client = '';
      p.house = { ...p.house, lengthX: 4000, widthY: 3000, sectionsX: 8, sectionsY: 6, wallHeight: 2400 };
      p.board = { ...p.board, thickness: 50, width: 150, spacing: 600 };
      p.openings = [
        { id: 'b1', wall: 'A', kind: 'door', line: 2, bays: 2, width: 800, bottom: 0, top: 2000, header: 0, supports: 1 },
        { id: 'b2', wall: 'A', kind: 'window', line: 5, bays: 1, width: 600, bottom: 1200, top: 1800, header: 0, supports: 0 },
        { id: 'b3', wall: 'C', kind: 'window', line: 3, bays: 1, width: 600, bottom: 1300, top: 1900, header: 0, supports: 0 },
      ];
      p.roof = { ...p.roof, slope: 25, eaveOverhang: 400, gableOverhang: 250, rafterHeight: 220 };
      p.floor = { ...p.floor, joistHeight: 220 };
      // утеплитель подбирается ПОСЛЕ сечений: иначе в 220-й лаге остаётся 200 мм плиты
      fitInsulation(p, 150, 35);
      p.prices = { ...p.prices, laborM2: 3800, marginPct: 10, delivery: 8000 };
      p.foundation = { ...p.foundation, type: 'piles' };
      return p;
    },
  },
  {
    id: 'garage',
    name: 'Гараж 6×4',
    note: 'Без отделки, ворота 2,5 м',
    size: '6 × 4 м',
    make: () => {
      const p = base();
      p.name = 'Гараж 6×4';
      p.client = '';
      p.house = { ...p.house, lengthX: 6000, widthY: 4000, sectionsX: 10, sectionsY: 7, wallHeight: 2500 };
      p.board = { ...p.board, thickness: 50, width: 200, spacing: 600 };
      p.floor = { ...p.floor, joistHeight: 240, joistThickness: 60 };
      p.roof = { ...p.roof, rafterHeight: 220 };
      p.openings = [
        // это ворота, а не дверь: тип меняет текст проверок и высоту порога
        { id: 'g1', wall: 'A', kind: 'gate', line: 3, bays: 4, width: 2500, bottom: 0, top: 2200, header: 0, supports: 1 },
        { id: 'g2', wall: 'B', kind: 'door', line: 3, bays: 1, width: 900, bottom: 0, top: 2100, header: 0, supports: 0 },
      ];
      p.innerSheathing = { ...p.innerSheathing, enabled: false };
      p.roof = { ...p.roof, slope: 18 };
      fitInsulation(p, 150);
      p.insulation.enabled = false;
      p.prices = { ...p.prices, laborM2: 2600, marginPct: 8 };
      return p;
    },
  },
  {
    id: 'compact',
    name: 'Дом 8×8 с мансардой',
    note: 'Компактный двухскатный, 3 спальни',
    size: '8 × 8 м',
    make: () => {
      const p = base();
      p.name = 'Дом 8×8 «Компакт»';
      p.house = { ...p.house, lengthX: 8000, widthY: 8000, sectionsX: 13, sectionsY: 13, wallHeight: 2800 };
      p.board = { ...p.board, thickness: 60, width: 160, spacing: 600 };
      p.floor = { ...p.floor, joistHeight: 240, joistThickness: 60 };
      p.roof = { ...p.roof, rafterHeight: 220 };
      fitInsulation(p, 150);
      p.openings = [
        { id: 'c1', wall: 'A', kind: 'door', line: 5, bays: 3, width: 1000, bottom: 0, top: 2100, header: 0, supports: 1 },
        { id: 'c2', wall: 'A', kind: 'window', line: 1, bays: 2, width: 1200, bottom: 900, top: 2200, header: 0, supports: 0 },
        { id: 'c3', wall: 'A', kind: 'window', line: 10, bays: 2, width: 1400, bottom: 900, top: 2200, header: 0, supports: 0 },
        { id: 'c4', wall: 'B', kind: 'window', line: 4, bays: 2, width: 1200, bottom: 900, top: 2200, header: 0, supports: 0 },
        { id: 'c5', wall: 'B', kind: 'window', line: 9, bays: 2, width: 1200, bottom: 900, top: 2200, header: 0, supports: 0 },
        { id: 'c6', wall: 'C', kind: 'door', line: 6, bays: 2, width: 900, bottom: 0, top: 2100, header: 0, supports: 0 },
        { id: 'c7', wall: 'D', kind: 'window', line: 6, bays: 2, width: 1800, bottom: 700, top: 2200, header: 0, supports: 0 },
      ];
      p.roof = { ...p.roof, slope: 38, eaveOverhang: 600, gableOverhang: 400 };
      return p;
    },
  },
  {
    id: 'long',
    name: 'Дом 12×8, одноэтажный',
    note: 'Просторная гостиная-студия, терраса',
    size: '12 × 8 м',
    make: () => {
      const p = base();
      p.name = 'Дом 12×8 «Простор»';
      p.house = { ...p.house, lengthX: 12000, widthY: 8000, sectionsX: 20, sectionsY: 13, wallHeight: 2900 };
      p.floor = { ...p.floor, joistHeight: 260, joistThickness: 60 };
      p.roof = { ...p.roof, rafterHeight: 240 };
      fitInsulation(p, 160);
      p.openings = [
        { id: 'l1', wall: 'A', kind: 'door', line: 9, bays: 3, width: 1000, bottom: 0, top: 2200, header: 0, supports: 1 },
        { id: 'l2', wall: 'A', kind: 'window', line: 3, bays: 3, width: 1800, bottom: 800, top: 2300, header: 0, supports: 0 },
        { id: 'l3', wall: 'A', kind: 'window', line: 15, bays: 3, width: 1800, bottom: 800, top: 2300, header: 0, supports: 0 },
        { id: 'l4', wall: 'B', kind: 'window', line: 4, bays: 2, width: 1400, bottom: 900, top: 2200, header: 0, supports: 0 },
        { id: 'l5', wall: 'B', kind: 'window', line: 9, bays: 2, width: 1400, bottom: 900, top: 2200, header: 0, supports: 0 },
        { id: 'l6', wall: 'D', kind: 'window', line: 5, bays: 2, width: 1200, bottom: 900, top: 2200, header: 0, supports: 0 },
        { id: 'l7', wall: 'D', kind: 'window', line: 8, bays: 2, width: 1200, bottom: 900, top: 2200, header: 0, supports: 0 },
      ];
      p.roof = { ...p.roof, slope: 30, eaveOverhang: 700, gableOverhang: 400 };
      p.prices = { ...p.prices, laborM2: 4600, marginPct: 14, budget: 2200000 };
      return p;
    },
  },
  {
    id: 'dacha',
    name: 'Дача 6×5',
    note: 'Сезонная, лёгкий каркас 50×150',
    size: '6 × 5 м',
    make: () => {
      const p = base();
      p.name = 'Дача 6×5';
      p.house = { ...p.house, lengthX: 6000, widthY: 5000, sectionsX: 10, sectionsY: 8, wallHeight: 2500 };
      p.board = { ...p.board, thickness: 50, width: 150, spacing: 600 };
      p.openings = [
        { id: 'd1', wall: 'A', kind: 'door', line: 4, bays: 2, width: 900, bottom: 0, top: 2050, header: 0, supports: 1 },
        { id: 'd2', wall: 'A', kind: 'window', line: 7, bays: 2, width: 1200, bottom: 900, top: 2100, header: 0, supports: 0 },
        { id: 'd3', wall: 'C', kind: 'window', line: 4, bays: 2, width: 1200, bottom: 900, top: 2100, header: 0, supports: 0 },
      ];
      p.innerSheathing = { ...p.innerSheathing, enabled: false };
      // 220 мм: 200 мм утеплителя + 20 мм вентзазор проходят по норме теплозащиты
      p.roof = { ...p.roof, slope: 30, rafterThickness: 50, rafterHeight: 220 };
      fitInsulation(p, 150, 30);
      p.prices = { ...p.prices, laborM2: 3200, marginPct: 10, delivery: 12000 };
      return p;
    },
  },
  {
    id: 'nordic',
    name: 'Скандинавский 10×7',
    note: 'Тёплый каркас 48×198, шаг 600',
    size: '10 × 7 м',
    make: () => {
      const p = base();
      p.name = 'Скандинавский дом 10×7';
      p.house = { ...p.house, lengthX: 10000, widthY: 7000, sectionsX: 16, sectionsY: 12, wallHeight: 2750 };
      p.board = { ...p.board, thickness: 48, width: 198, spacing: 600 };
      // дом без проёмов — это не шаблон дома: входная группа, окна гостиной и спальни
      p.openings = [
        { id: 'n1', wall: 'A', kind: 'door', line: 7, bays: 2, width: 1000, bottom: 0, top: 2100, header: 0, supports: 1 },
        { id: 'n2', wall: 'A', kind: 'window', line: 2, bays: 2, width: 1500, bottom: 800, top: 2200, header: 0, supports: 0 },
        { id: 'n3', wall: 'A', kind: 'window', line: 12, bays: 2, width: 1500, bottom: 800, top: 2200, header: 0, supports: 0 },
        { id: 'n4', wall: 'B', kind: 'window', line: 3, bays: 2, width: 1200, bottom: 900, top: 2200, header: 0, supports: 0 },
        { id: 'n5', wall: 'B', kind: 'window', line: 8, bays: 2, width: 1200, bottom: 900, top: 2200, header: 0, supports: 0 },
        { id: 'n6', wall: 'C', kind: 'door', line: 6, bays: 2, width: 900, bottom: 0, top: 2100, header: 0, supports: 0 },
      ];
      p.roof = { ...p.roof, slope: 40, rafterThickness: 48, rafterHeight: 248, eaveOverhang: 600, gableOverhang: 400 };
      fitInsulation(p, 200, 40);
      p.prices = { ...p.prices, laborM2: 4800, marginPct: 15 };
      return p;
    },
  },
];

/** Короткая сводка шаблона для карточки на стартовом экране. */
export function templateSummary(t: HouseTemplate) {
  const c = computeProject(t.make());
  return {
    total: c.cost.total,
    area: c.totals.floorArea,
    perM2: c.cost.perM2,
    volume: c.totals.volumeWithWaste,
  };
}
