import { useMemo } from 'react';
import { ArrowRight, Check, Layers, Sparkles, TrendingDown, TrendingUp } from 'lucide-react';
import { useStore } from '../../store';
import { Card } from '../ui';
import { computeProject, type Computed } from '../../lib/calc';
import type { Project, TierVariant } from '../../lib/types';
import { fmt, money } from '../../lib/cut';

/** Три готовых сценария: эконом, стандарт, премиум — в один клик. */
export function buildTiers(base: Project): TierVariant[] {
  const make = (mut: (p: Project) => void, id: string, name: string, note: string) => {
    const p = structuredClone(base);
    mut(p);
    const c = computeProject(p);
    return { id, name, note, total: c.cost.total, perM2: c.cost.perM2, volume: c.totals.volumeWithWaste, sheets: c.totals.sheets, delta: 0, config: p };
  };

  const econ = make((p) => {
    p.board = { ...p.board, thickness: 50, width: 150, spacing: 600, autoSpacing: false };
    p.roof = { ...p.roof, rafterThickness: 50, rafterHeight: 150, joistThickness: 50, joistHeight: 150, spacing: 600 };
    p.wallSheathing = { ...p.wallSheathing, thickness: 12, short: 1250, long: 2500 };
    p.innerSheathing = { ...p.innerSheathing, enabled: false };
    p.insulation = { ...p.insulation, thickness: 150, density: 30 };
    p.floor = { ...p.floor, joistThickness: 50, joistHeight: 200, insulationThickness: 150, deck: 'osb18' };
    p.foundation = { ...p.foundation, type: 'piles' };
    p.coating = { ...p.coating, type: 'metal', priceM2: 620 };
    p.prices = { ...p.prices, laborM2: 3400, marginPct: 10 };
  }, 'econ', 'Эконом', 'Тоньше каркас, без внутренней обшивки, простая кровля');

  const std = make(() => {}, 'std', 'Стандарт', 'Текущая конфигурация проекта');

  const prem = make((p) => {
    p.board = { ...p.board, thickness: 60, width: 200, spacing: 600, autoSpacing: false };
    p.roof = { ...p.roof, rafterThickness: 60, rafterHeight: 200, joistThickness: 60, joistHeight: 200, spacing: 600, slope: 30 };
    p.wallSheathing = { ...p.wallSheathing, thickness: 18, short: 1250, long: 2800 };
    p.innerSheathing = { ...p.innerSheathing, enabled: true, thickness: 12 };
    p.insulation = { ...p.insulation, thickness: 200, density: 45 };
    p.floor = { ...p.floor, joistThickness: 60, joistHeight: 240, insulationThickness: 200, deck: 'osb22' };
    p.foundation = { ...p.foundation, type: 'usp' };
    p.coating = { ...p.coating, type: 'seam', priceM2: 1150 };
    p.prices = { ...p.prices, laborM2: 5200, marginPct: 14 };
  }, 'prem', 'Премиум', 'Тёплый каркас 200 мм, УШП, фальцевая кровля');

  return [econ, std, prem].map((v) => ({ ...v, delta: v.total - std.total }));
}

export default function TiersPanel({ c }: { c: Computed }) {
  const { project, load, toast } = useStore();
  const tiers = useMemo(() => buildTiers(project), [project]);
  const activeId = tiers.reduce((best, t) => (Math.abs(t.total - c.cost.total) < Math.abs(best.total - c.cost.total) ? t : best), tiers[1]).id;

  return (
    <div className="space-y-3">
      <Card title="Три варианта в один клик" desc="Сравните стоимость и выберите сценарий для заказчика" icon={<Sparkles size={15} />}>
        <div className="space-y-2">
          {tiers.map((t) => {
            const active = t.id === activeId;
            const cheaper = t.delta < 0;
            return (
              <div
                key={t.id}
                className="rounded-xl border p-3 transition-all"
                style={{
                  borderColor: active ? 'color-mix(in oklab, var(--accent) 55%, transparent)' : 'var(--border)',
                  background: active ? 'var(--accent-soft)' : 'transparent',
                }}
              >
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <div className="flex items-center gap-1.5">
                      <span className="text-[13px] font-extrabold">{t.name}</span>
                      {active && <span className="chip">текущий</span>}
                    </div>
                    <div className="mt-0.5 text-[10.5px] leading-snug" style={{ color: 'var(--text-mute)' }}>{t.note}</div>
                  </div>
                  <div className="text-right">
                    <div className="tnum text-[14px] font-extrabold">{money(t.total)}</div>
                    <div className="text-[10px]" style={{ color: 'var(--text-mute)' }}>{money(t.perM2)} / м²</div>
                  </div>
                </div>
                <div className="mt-2 flex items-center justify-between">
                  <div className="flex items-center gap-2 text-[10px] font-semibold" style={{ color: 'var(--text-dim)' }}>
                    <span>{fmt(t.volume, 2)} м³</span>
                    <span>·</span>
                    <span>{t.sheets} листов</span>
                    {t.delta !== 0 && (
                      <span className="flex items-center gap-0.5" style={{ color: cheaper ? 'var(--good)' : 'var(--warn)' }}>
                        {cheaper ? <TrendingDown size={11} /> : <TrendingUp size={11} />}
                        {money(Math.abs(t.delta))}
                      </span>
                    )}
                  </div>
                  <button
                    className={active ? 'btn btn-sm' : 'btn btn-primary btn-sm'}
                    onClick={() => {
                      load(t.config);
                      toast(`Применён вариант «${t.name}»`, 'ok');
                    }}
                  >
                    {active ? <Check size={13} /> : <ArrowRight size={13} />}
                    {active ? 'Применён' : 'Применить'}
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      </Card>

      <Card title="Что меняется" icon={<Layers size={15} />}>
        <table className="w-full text-[11px]">
          <thead>
            <tr style={{ color: 'var(--text-mute)' }}>
              <th className="py-1 text-left font-bold">Параметр</th>
              {tiers.map((t) => (
                <th key={t.id} className="py-1 text-right font-bold">{t.name}</th>
              ))}
            </tr>
          </thead>
          <tbody>
            {[
              ['Стойка', (p: Project) => `${p.board.thickness}×${p.board.width}`],
              ['Шаг', (p: Project) => `${p.board.spacing} мм`],
              ['Утеплитель', (p: Project) => `${p.insulation.thickness} мм`],
              ['Обшивка', (p: Project) => `${p.wallSheathing.thickness} мм`],
              ['Стропило', (p: Project) => `${p.roof.rafterThickness}×${p.roof.rafterHeight}`],
              ['Пол', (p: Project) => `${p.floor.joistThickness}×${p.floor.joistHeight}`],
              ['Кровля', (p: Project) => (p.coating.type === 'seam' ? 'фальц' : p.coating.type === 'metal' ? 'металл' : 'прочее')],
            ].map(([label, fn]) => (
              <tr key={label as string} className="border-t" style={{ borderColor: 'var(--border)' }}>
                <td className="py-1 font-semibold" style={{ color: 'var(--text-dim)' }}>{label as string}</td>
                {tiers.map((t) => (
                  <td key={t.id} className="tnum py-1 text-right">{(fn as (p: Project) => string)(t.config)}</td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </Card>
    </div>
  );
}
