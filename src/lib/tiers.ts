import { computeProject } from './calc';
import type { Project, TierVariant } from './types';

export function buildTiers(base: Project): TierVariant[] {
  const make = (mut: (p: Project) => void, id: string, name: string, note: string) => {
    const p = structuredClone(base);
    mut(p);
    const c = computeProject(p);
    return {
      id,
      name,
      note,
      total: c.cost.total,
      perM2: c.cost.perM2,
      volume: c.totals.volumeWithWaste,
      sheets: c.totals.sheets,
      delta: 0,
      config: p,
      rWall: c.thermal.rWall,
      rRoof: c.thermal.rRoof,
      joistDeflection: c.loads.joistDeflection,
      studs: c.totals.studs,
      lumber: c.totals.lumber,
      ok: c.loads.raftersOk && c.loads.joistsOk && c.loads.studsOk && c.loads.pilesOk,
      thermalOk:
        !p.insulation.enabled ||
        (c.thermal.rWall >= c.thermal.req.wall && c.thermal.rRoof >= c.thermal.req.roof && c.thermal.rFloor >= c.thermal.req.floor),
    };
  };

  const econ = make((p) => {
    p.board = { ...p.board, thickness: 50, width: 150, spacing: 600, autoSpacing: false };
    // стропило 50×150 не держит пролёт 8 м — поднимаем до 50×200, шаг 600
    p.roof = { ...p.roof, rafterThickness: 50, rafterHeight: 200, joistThickness: 50, joistHeight: 150, spacing: 600 };
    p.wallSheathing = { ...p.wallSheathing, thickness: 12, short: 1250, long: 2500 };
    p.innerSheathing = { ...p.innerSheathing, enabled: false };
    // плита подрезается по стойке 150 мм; кровлю и пол заполняем на всю глубину,
    // потому что норму по теплу экономный вариант обязан держать так же
    p.insulation = { ...p.insulation, thickness: 150, roofThickness: 200, density: 30 };
    // 50×200 при пролёте 4–6 м даёт прогиб больше нормы: в «Эконом» лага 50×240
    p.floor = { ...p.floor, joistThickness: 50, joistHeight: 240, insulationThickness: 200, deck: 'osb18' };
    p.foundation = { ...p.foundation, type: 'piles' };
    p.coating = { ...p.coating, type: 'metal', priceM2: 620 };
    p.prices = { ...p.prices, laborM2: 3400, marginPct: 10 };
  }, 'econ', 'Эконом', 'Тоньше каркас, без внутренней обшивки, простая кровля');

  const std = make(() => {}, 'std', 'Стандарт', 'Текущая конфигурация проекта');

  const prem = make((p) => {
    p.board = { ...p.board, thickness: 60, width: 200, spacing: 600, autoSpacing: false };
    // 200 мм в кровле не добирает норму для ГСОП Петербурга при стропиле 60 мм —
    // в премиуме стропило 250 мм и утеплитель на всю глубину
    p.roof = { ...p.roof, rafterThickness: 60, rafterHeight: 250, joistThickness: 60, joistHeight: 200, spacing: 600, slope: 30 };
    p.wallSheathing = { ...p.wallSheathing, thickness: 18, short: 1250, long: 2800 };
    p.innerSheathing = { ...p.innerSheathing, enabled: true, thickness: 12 };
    p.insulation = { ...p.insulation, thickness: 200, roofThickness: 250, density: 45 };
    p.floor = { ...p.floor, joistThickness: 60, joistHeight: 240, insulationThickness: 200, deck: 'osb22' };
    p.foundation = { ...p.foundation, type: 'usp' };
    p.coating = { ...p.coating, type: 'seam', priceM2: 1150 };
    p.prices = { ...p.prices, laborM2: 5200, marginPct: 14 };
  }, 'prem', 'Премиум', 'Тёплый каркас 200 мм, УШП, фальцевая кровля');

  return [econ, std, prem].map((v) => ({ ...v, delta: v.total - std.total }));
}

