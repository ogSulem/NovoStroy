import type { Project, TierVariant } from './types';
import { computeProject } from './calc';
import { buildTiers } from './tiers';
import { money } from './cut';

/**
 * Подбор под бюджет заказчика.
 *
 * Менеджер слышит «есть 1,5 млн» и вручную щёлкает вариантами, чтобы попасть в
 * сумму. Модуль перебирает безопасные шаги (комплектация, изоляция, кровля,
 * фундамент, наценка) в порядке «сначала то, что меньше всего влияет на
 * надёжность», и возвращает ближайшую конфигурацию не дороже бюджета — либо
 * честный вывод, что в бюджет не влезть без изменения габаритов.
 */

export interface BudgetFit {
  /** лучшая найденная конфигурация */
  variant: TierVariant | null;
  /** что пришлось изменить относительно текущего проекта */
  changes: string[];
  /** итог и разница с бюджетом */
  total: number;
  delta: number;
  /** честный вывод, если не влезает */
  message: string;
}

const STEPS: { label: string; apply: (p: Project) => void }[] = [
  { label: 'Убрать внутреннюю обшивку', apply: (p) => void (p.innerSheathing.enabled = false) },
  { label: 'Обшивка 12 мм вместо 15', apply: (p) => void ((p.wallSheathing.thickness = 12), (p.wallSheathing.short = 1250), (p.wallSheathing.long = 2500)) },
  { label: 'Металлочерепица вместо фальца', apply: (p) => void ((p.coating.type = 'metal'), (p.coating.priceM2 = 620)) },
  { label: 'Сваи вместо УШП', apply: (p) => void (p.foundation.type = 'piles') },
  { label: 'Каркас 50×150', apply: (p) => void ((p.board.thickness = 50), (p.board.width = 150)) },
  { label: 'Утеплитель 150 мм', apply: (p) => void ((p.insulation.thickness = 150), (p.insulation.roofThickness = 200)) },
  { label: 'Наценка 10 %', apply: (p) => void (p.prices.marginPct = 10) },
];

export function fitBudget(base: Project, budget: number): BudgetFit {
  if (!(budget > 0)) {
    return { variant: null, changes: [], total: 0, delta: 0, message: 'Бюджет не задан — укажите сумму в «Стоимости».' };
  }

  // 1) сначала пробуем готовые варианты комплектации: это цельные наборы,
  // а не набор случайных правок
  const tiers = buildTiers(base);
  const fitting = tiers.filter((t) => t.total <= budget && t.ok && t.thermalOk).sort((a, b) => b.total - a.total);
  if (fitting.length) {
    const best = fitting[0];
    return {
      variant: best,
      changes: [`Комплектация «${best.name}»`],
      total: best.total,
      delta: budget - best.total,
      message: `Влезает в бюджет с запасом ${money(budget - best.total)} — вариант «${best.name}».`,
    };
  }

  // 2) если готовые не влезают, пробуем отдельные безопасные шаги; каждый
  // шаг проверяем инженерно и по теплу, чтобы не отдать заказчику слабый дом
  const work = structuredClone(base);
  const changes: string[] = [];
  let total = computeProject(work).cost.total;
  for (const step of STEPS) {
    if (total <= budget) break;
    const before = structuredClone(work);
    step.apply(work);
    const c = computeProject(work);
    const safe = c.loads.raftersOk && c.loads.joistsOk && c.loads.studsOk && c.loads.pilesOk;
    const warm = !work.insulation.enabled || (c.thermal.rWall >= c.thermal.req.wall && c.thermal.rRoof >= c.thermal.req.roof);
    if (safe && warm && c.cost.total < total) {
      total = c.cost.total;
      changes.push(step.label);
    } else {
      Object.assign(work, before);
    }
  }

  if (total <= budget && changes.length) {
    const keep = computeProject(work);
    return {
      variant: {
        id: 'budget',
        name: 'Под бюджет',
        note: changes.join(' · '),
        total: keep.cost.total,
        perM2: keep.cost.perM2,
        volume: keep.totals.volumeWithWaste,
        sheets: keep.totals.sheets,
        delta: keep.cost.total - computeProject(base).cost.total,
        config: work,
        rWall: keep.thermal.rWall,
        rRoof: keep.thermal.rRoof,
        joistDeflection: keep.loads.joistDeflection,
        studs: keep.totals.studs,
        lumber: keep.totals.lumber,
        ok: true,
        thermalOk: true,
      },
      changes,
      total,
      delta: budget - total,
      message: `Подобрано за ${changes.length === 1 ? 'один шаг' : `${changes.length} шага`}: ${changes.join(', ')}. Запас ${money(budget - total)}.`,
    };
  }

  // «минимум» должно быть настоящим минимумом: экономный набор из tiers
  // дешевле пошаговых правок, и обещать «минимум 1,26 млн», когда есть
  // вариант за 1,17 млн, — прямая дезинформация менеджера
  const econ = tiers.find((t) => t.id === 'econ');
  const floor = econ && econ.total < total ? econ : null;
  if (floor && floor.total <= budget) {
    return {
      variant: floor,
      changes: [`Комплектация «${floor.name}»`],
      total: floor.total,
      delta: budget - floor.total,
      message: `В бюджет влезает только «${floor.name}» — ${money(floor.total)}, запас ${money(budget - floor.total)}.`,
    };
  }
  // честная формулировка: «Эконом» ближе всего, но всё равно дороже бюджета —
  // значит без уменьшения дома не обойтись
  if (floor && floor.total - budget < budget * 0.35) {
    return {
      variant: null,
      changes: [],
      total: floor.total,
      delta: budget - floor.total,
      message: `Ближе всего «${floor.name}» — ${money(floor.total)}. До бюджета не хватает ${money(floor.total - budget)}: без уменьшения габаритов или площади остекления не обойтись.`,
    };
  }
  // самая дешёвая безопасная конфигурация — для честного «минимума»
  const cheapest = [total, ...tiers.filter((t) => t.ok && t.thermalOk).map((t) => t.total)].reduce((a, b) => Math.min(a, b), Infinity);
  return {
    variant: null,
    changes,
    total: cheapest,
    delta: budget - cheapest,
    message: `Без уменьшения дома в бюджет не влезть: минимум ${money(cheapest)}. Уменьшите габариты или площадь остекления.`,
  };
}
