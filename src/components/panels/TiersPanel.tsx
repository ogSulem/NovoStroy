import { useMemo } from 'react';
import { ArrowRight, Check, Layers, Sparkles, TrendingDown, TrendingUp } from 'lucide-react';
import { useStore } from '../../store';
import { Card } from '../ui';
import type { Computed } from '../../lib/calc';
import type { Project } from '../../lib/types';
import { buildTiers, sameTierConfig, withTierBase } from '../../lib/tiers';
import { fmt, money } from '../../lib/cut';
import { plural } from '../../lib/plural';

export { buildTiers };

/** Сравнение трёх сценариев: цена, тепло и прочность рядом. */
export default function TiersPanel({ c }: { c: Computed }) {
  const { project, tierBase, applyTier, toast } = useStore();
  const tiers = useMemo(() => buildTiers(withTierBase(project, tierBase ?? project)), [project, tierBase]);
  // активный вариант — тот, чья конструкция совпадает с текущей; если ни один
  // не совпал (правили вручную), подсвечиваем ближайший по цене
  const matched = tiers.find((t) => sameTierConfig(t.config, project));
  const activeId = matched?.id ?? tiers.reduce((best, t) => (Math.abs(t.total - c.cost.total) < Math.abs(best.total - c.cost.total) ? t : best), tiers[1]).id;

  return (
    <div className="space-y-3">
      <Card title="Три варианта в один клик" desc="Сравните стоимость и выберите сценарий для заказчика" icon={<Sparkles size={15} />}>
        {!matched && (
          <p className="mb-2 rounded-lg px-2.5 py-2 text-[11px] leading-snug" style={{ background: 'var(--accent-soft)', color: 'var(--text-dim)' }}>
            В проекте своя конструкция — она не совпадает ни с одним вариантом. Сравнение считается от исходной
            конфигурации, менять её не обязательно.
          </p>
        )}
        <div className="space-y-2">
          {tiers.map((t) => {
            const active = t.id === activeId;
            const cheaper = t.delta < 0;
            return (
              <div
                key={t.id}
                className="rounded-xl border p-3.5 transition-colors"
                style={{
                  borderColor: active ? 'color-mix(in oklab, var(--accent) 55%, transparent)' : 'var(--border)',
                  background: active ? 'var(--accent-soft)' : 'var(--panel-2)',
                }}
              >
                <div className="flex flex-wrap items-start justify-between gap-x-3 gap-y-1.5">
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-1.5">
                      <span className="text-[13px] font-extrabold">{t.name}</span>
                      {active && <span className="chip">текущий</span>}
                    </div>
                    <div className="mt-0.5 text-[11px] leading-snug" style={{ color: 'var(--text-mute)' }}>{t.note}</div>
                  </div>
                  {/* цена не сжимается: уходит на свою строку, а не рвётся по «₽» */}
                  <div className="shrink-0 text-right">
                    <div className="tnum text-[15.5px] font-bold tracking-[-0.02em]">{money(t.total)}</div>
                    <div className="tnum text-[11px]" style={{ color: 'var(--text-mute)' }}>{money(t.perM2)} / м²</div>
                  </div>
                </div>
                <div className="mt-2 grid grid-cols-2 gap-1.5 sm:grid-cols-4">
                  {[
                    {
                      k: 'R стены',
                      v: fmt(t.rWall, 2),
                      bad: project.insulation.enabled && t.rWall < c.thermal.req.wall,
                      hint: project.insulation.enabled ? 'норма ' + fmt(c.thermal.req.wall, 2) : 'без нормы',
                    },
                    {
                      k: 'R кровли',
                      v: fmt(t.rRoof, 2),
                      bad: project.insulation.enabled && t.rRoof < c.thermal.req.roof,
                      hint: project.insulation.enabled ? 'норма ' + fmt(c.thermal.req.roof, 2) : 'без нормы',
                    },
                    { k: 'Прогиб лаг', v: `${fmt(t.joistDeflection, 1)} / ${fmt(c.loads.joistLimit, 1)}`, bad: !t.ok },
                    { k: 'Стоек', v: String(t.studs), bad: false },
                  ].map((x) => (
                    <div key={x.k} className="rounded-lg px-2 py-1.5" style={{ background: 'color-mix(in oklab, var(--panel-solid) 70%, transparent)' }}>
                      <div className="lbl" style={{ fontSize: 11 }}>{x.k}</div>
                      <div className="tnum text-[11px] font-extrabold" style={{ color: x.bad ? 'var(--warn)' : 'var(--text)' }}>{x.v}</div>
                      {x.hint && <div className="text-[11px]" style={{ color: 'var(--text-mute)' }}>{x.hint}</div>}
                    </div>
                  ))}
                </div>
                <div className="mt-2 flex items-center justify-between">
                  <div className="flex items-center gap-2 text-[11px] font-semibold" style={{ color: 'var(--text-dim)' }}>
                    <span>{fmt(t.volume, 2)} м³</span>
                    <span>·</span>
                    <span>
                      {t.sheets} {plural(t.sheets, 'лист', 'листа', 'листов')}
                    </span>
                    {t.delta !== 0 && (
                      <span className="flex items-center gap-0.5" style={{ color: cheaper ? 'var(--good)' : 'var(--warn)' }}>
                        {cheaper ? <TrendingDown size={11} /> : <TrendingUp size={11} />}
                        {money(Math.abs(t.delta))}
                      </span>
                    )}
                  </div>
                  <button
                    className={active ? 'btn btn-sm min-h-9' : 'btn btn-primary btn-sm min-h-9'}
                    onClick={() => {
                      applyTier(t.config);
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
        <div className="table-scroll">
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
              ['Утеплитель стен', (p: Project) => `${p.insulation.thickness} мм`],
              ['Утеплитель кровли', (p: Project) => `${p.insulation.roofThickness} мм`],
              ['Обшивка', (p: Project) => `${p.wallSheathing.thickness} мм`],
              ['Стропило', (p: Project) => `${p.roof.rafterThickness}×${p.roof.rafterHeight}`],
              ['Пол', (p: Project) => `${p.floor.joistThickness}×${p.floor.joistHeight}`],
              ['Кровля', (p: Project) => ({ metal: 'металл', seam: 'фальц', shingle: 'черепица', ondulin: 'ондулин', none: 'нет' }[p.coating.type as string] ?? p.coating.type)],
              ['Шаг стропил', (p: Project) => `${p.roof.spacing} мм`],
              ['Уклон', (p: Project) => `${p.roof.slope}°`],
              ['Фундамент', (p: Project) => ({ usp: 'УШП', strip: 'лента', piles: 'сваи', screw: 'винтовые', none: 'нет' }[p.foundation.type as string] ?? p.foundation.type)],
              ['Наценка', (p: Project) => `${p.prices.marginPct}%`],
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
        </div>
      </Card>
    </div>
  );
}
