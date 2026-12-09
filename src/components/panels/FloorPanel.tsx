import { ArrowDownToLine, Grid2x2, Layers, Ruler } from 'lucide-react';
import { useStore } from '../../store';
import { Card, NumField, Select, Stat, Toggle, Divider } from '../ui';
import type { Computed } from '../../lib/calc';
import type { FoundationType } from '../../lib/types';
import { fmt, money } from '../../lib/cut';

const FOUNDATION: { id: FoundationType; label: string; note: string }[] = [
  { id: 'piles', label: 'Ж/б сваи 108 мм', note: 'Быстро, всесезонно, шаг 2 м' },
  { id: 'screw', label: 'Винтовые сваи', note: 'Для пучинистых грунтов' },
  { id: 'usp', label: 'УШП — утеплённая плита', note: 'Тёплый пол, нет мостиков холода' },
  { id: 'strip', label: 'Ленточный фундамент', note: 'Классика под кирпич/тяжёлый дом' },
  { id: 'none', label: 'Без фундамента', note: 'Только каркас и смета' },
];

export default function FloorPanel({ c }: { c: Computed }) {
  const { project, setProject } = useStore();
  const f = project.floor;
  const fo = project.foundation;

  return (
    <div className="space-y-3">
      <Card title="Фундамент" desc="Сваи или лента — точки и шаг считаются по габаритам" icon={<ArrowDownToLine size={15} />}>
        <div className="grid gap-1.5">
          {FOUNDATION.map((o) => {
            const on = fo.type === o.id;
            return (
              <button
                key={o.id}
                onClick={() => setProject((p) => void (p.foundation.type = o.id))}
                aria-pressed={on}
                className="flex min-h-[52px] items-center gap-2.5 rounded-xl border px-3 py-2 text-left transition-colors hover:bg-[var(--panel-2)]"
                style={{
                  borderColor: on ? 'color-mix(in oklab, var(--accent) 50%, transparent)' : 'var(--border)',
                  background: on ? 'var(--accent-soft)' : 'transparent',
                }}
              >
                <span className="h-2 w-2 shrink-0 rounded-full" style={{ background: on ? 'var(--accent)' : 'var(--text-mute)' }} />
                <span className="min-w-0 flex-1">
                  <span className="block text-[12.5px] font-bold">{o.label}</span>
                  <span className="block text-[11px]" style={{ color: 'var(--text-mute)' }}>{o.note}</span>
                </span>
              </button>
            );
          })}
        </div>
        {fo.type !== 'none' && fo.type !== 'strip' && (
          <div className="mt-2.5">
            <NumField label="Шаг свай, мм" value={fo.pileSpacing} min={1000} max={3000} step={100} onNum={(v) => setProject((p) => void (p.foundation.pileSpacing = v))} />
          </div>
        )}
        <div className="mt-2 grid grid-cols-2 gap-2">
          <Stat
            label={fo.type === 'strip' ? 'Длина ленты' : 'Свай'}
            value={fo.type === 'strip' ? fmt(c.foundationInfo.length / 1000, 1) : String(c.foundationInfo.piles)}
            unit={fo.type === 'strip' ? 'м' : 'шт'}
            tone="accent"
          />
          {/* «шаг» уже есть полем выше — здесь вторая цифра должна давать новое */}
          <Stat
            label={fo.type === 'strip' ? 'Бетон' : 'Свая держит'}
            value={fo.type === 'strip' ? fmt(c.foundationInfo.volumeConcrete, 2) : fmt(c.loads.pile.allow, 0)}
            unit={fo.type === 'strip' ? 'м³' : 'кН'}
            tone="muted"
          />
        </div>
      </Card>

      <Card
        title="Пол первого этажа"
        desc="Лаги, прогон, обшивка и утепление"
        icon={<Grid2x2 size={15} />}
        right={<button className="switch" data-on={f.enabled} onClick={() => setProject((p) => void (p.floor.enabled = !f.enabled))} aria-label="Пол" />}
      >
        <div className={f.enabled ? 'space-y-2.5' : 'pointer-events-none space-y-2.5 opacity-40'}>
          <div className="grid grid-cols-2 gap-2.5">
            <NumField label="Лаги: толщина" value={f.joistThickness} min={38} max={100} onNum={(v) => setProject((p) => void (p.floor.joistThickness = v))} />
            <NumField label="Лаги: высота" value={f.joistHeight} min={100} max={300} step={10} onNum={(v) => setProject((p) => void (p.floor.joistHeight = v))} />
            <NumField label="Шаг лаг, мм" value={f.spacing} min={300} max={1200} step={25} onNum={(v) => setProject((p) => void (p.floor.spacing = v))} />
            <Select
              label="Настил"
              value={f.deck}
              onChange={(v) => setProject((p) => void (p.floor.deck = v as typeof f.deck))}
              options={[
                { value: 'osb18', label: 'OSB 18 мм' },
                { value: 'osb22', label: 'OSB 22 мм' },
                { value: 'board', label: 'Доска пола' },
                { value: 'none', label: 'Без настила' },
              ]}
            />
          </div>
          <Divider />
          <Toggle
            label="Утепление пола"
            checked={f.insulation}
            onChange={(v) => setProject((p) => void (p.floor.insulation = v))}
            hint="Плитный утеплитель между лагами + пароизоляция"
          />
          {f.insulation && (
            <>
              <NumField label="Толщина утепления, мм" value={f.insulationThickness} min={50} max={300} step={10} onNum={(v) => setProject((p) => void (p.floor.insulationThickness = v))} />
              {f.insulationThickness > f.joistHeight && (
                <p className="text-[11px] leading-snug" style={{ color: 'var(--warn)' }}>
                  Плита толще лаги {f.joistHeight} мм: запас сверх сечения не работает — R пола не вырастет.
                </p>
              )}
            </>
          )}
          <div className="grid grid-cols-2 gap-2">
            <Stat label="Площадь пола" value={fmt(c.totals.floorArea, 1)} unit="м²" tone="muted" />
            <Stat label="Прогиб лаг" value={fmt(c.loads.joistDeflection, 1)} unit={`/ ${fmt(c.loads.joistLimit, 0)} мм`} tone={c.loads.joistsOk ? 'good' : 'warn'} />
          </div>
          <div className="rounded-xl border p-2.5 text-[11px] leading-snug" style={{ borderColor: 'var(--border)', background: 'var(--accent-soft)', color: 'var(--text-dim)' }}>
            <span className="flex items-center gap-1.5 font-bold" style={{ color: 'var(--accent)' }}>
              <Layers size={12} /> Подсказка
            </span>
            При ширине дома больше 4,5 м автоматически добавляется прогон по центру с опорами — иначе лаги 200 мм не
            пройдут по прогибу. Уменьшить пролёт можно шагом лаг или высотой сечения.
          </div>
        </div>
      </Card>

      <Card title="Основание" icon={<Ruler size={15} />}>
        <div className="grid grid-cols-2 gap-2.5">
          {/* у свай своя цена в проекте, у бетона — общий прайс в «Стоимости»:
              одно и то же число не может жить в двух панелях */}
          {fo.type !== 'none' && fo.type !== 'strip' && (
            <NumField
              label="Свая, ₽"
              value={fo.unitPrice || (fo.type === 'usp' ? 7200 : fo.type === 'screw' ? 4800 : 4200)}
              min={0}
              max={50000}
              step={100}
              onNum={(v) => setProject((p) => void (p.foundation.unitPrice = v))}
              hint="0 — цена по типу фундамента"
            />
          )}
          <Stat
            label="Стоимость основания"
            value={money(c.cost.foundation)}
            tone="muted"
            icon={<Ruler size={11} />}
          />
        </div>
        <p className="mt-1.5 text-[10.5px] leading-snug" style={{ color: 'var(--text-mute)' }}>
          {fo.type === 'none'
            ? 'Фундамент не выбран — основание не считается.'
            : fo.type === 'strip'
              ? 'Бетон ленты и работы по фундаменту — в разделе «Стоимость».'
              : 'Сваи считаются по шагу и цене за сваю; монтаж входит в цену.'}
        </p>
      </Card>
    </div>
  );
}
