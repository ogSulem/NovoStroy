import { computeProject } from './calc';
import type { Project, TierVariant } from './types';

/** Поля, которые как раз и меняют варианты комплектации. */
const TIER_FIELDS = ['board', 'roof', 'wallSheathing', 'innerSheathing', 'insulation', 'floor', 'foundation', 'coating'] as const;

/** Совпадает ли текущий проект с одним из вариантов — по конструкции, а не по цене. */
export function sameTierConfig(a: Project, b: Project): boolean {
  return (
    TIER_FIELDS.every((key) => JSON.stringify(a[key]) === JSON.stringify(b[key])) &&
    a.prices.laborM2 === b.prices.laborM2 &&
    a.prices.marginPct === b.prices.marginPct
  );
}

/**
 * База для сравнения вариантов: конструкция («Эконом», «Стандарт», «Премиум»
 * считаются от неё) берётся из сохранённой опорной конфигурации, а габариты,
 * проёмы и цены — из текущего проекта. Так правки планировки сразу видны в
 * ценах, но применённый «Премиум» не превращается в новый «Стандарт».
 */
export function withTierBase(current: Project, base: Project): Project {
  const out = structuredClone(current);
  for (const key of TIER_FIELDS) {
    (out as unknown as Record<string, unknown>)[key] = structuredClone(base[key]);
  }
  out.prices = { ...out.prices, laborM2: base.prices.laborM2, marginPct: base.prices.marginPct };
  return out;
}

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
    // каркас 250 мм: глубже стандарта, поэтому премиум теплее по всем трём
    // ограждениям. Раньше стойка была 200 мм, и на «Скандинавском 10×7»
    // (там стандарт уже 48×198) премиум выходил холоднее стандарта
    p.board = { ...p.board, thickness: 60, width: 250, spacing: 600, autoSpacing: false };
    // утеплитель заполняет полость целиком: воздушный зазор в кровле не нужен,
    // между утеплителем и обшивкой остаётся вентзазор на толщину стропила
    p.roof = { ...p.roof, rafterThickness: 60, rafterHeight: 300, joistThickness: 60, joistHeight: 200, spacing: 600, slope: 30 };
    p.wallSheathing = { ...p.wallSheathing, thickness: 18, short: 1250, long: 2800 };
    p.innerSheathing = { ...p.innerSheathing, enabled: true, thickness: 12 };
    p.insulation = { ...p.insulation, thickness: 250, roofThickness: 280, density: 45 };
    p.floor = { ...p.floor, joistThickness: 60, joistHeight: 260, insulationThickness: 260, deck: 'osb22' };
    p.foundation = { ...p.foundation, type: 'usp' };
    p.coating = { ...p.coating, type: 'seam', priceM2: 1150 };
    p.prices = { ...p.prices, laborM2: 5200, marginPct: 14 };
  }, 'prem', 'Премиум', 'Тёплый каркас 250 мм, УШП, фальцевая кровля');

  return [econ, std, prem].map((v) => ({ ...v, delta: v.total - std.total }));
}

