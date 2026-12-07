import { Calculator, TrendingUp, Wallet, Hammer, Truck, Percent } from 'lucide-react';
import { useStore } from '../../store';
import { Card, NumField, Slider, Stat, Divider, Select } from '../ui';
import type { Computed } from '../../lib/calc';
import { fmt, money } from '../../lib/cut';

export default function EstimatePanel({ c }: { c: Computed }) {
  const { project, setProject } = useStore();
  const p = project.prices;
  const set = (v: Partial<typeof p>) => setProject((proj) => void Object.assign(proj.prices, v));
  const budgetPct = p.budget > 0 ? Math.min(100, (c.cost.total / p.budget) * 100) : 0;

  const rows: { label: string; value: number; icon: React.ReactNode; color: string }[] = [
    { label: 'Фундамент', value: c.cost.foundation, icon: <Hammer size={13} />, color: '#5b21b6' },
    { label: 'Пиломатериал', value: c.cost.lumber, icon: <Hammer size={13} />, color: 'var(--accent)' },
    { label: 'Обшивка листами', value: c.cost.sheets, icon: <Calculator size={13} />, color: '#8f52ff' },
    { label: 'Утепление и мембрана', value: c.cost.insulation, icon: <TrendingUp size={13} />, color: '#a880ff' },
    { label: 'Кровля', value: c.cost.roof, icon: <TrendingUp size={13} />, color: '#c4a3ff' },
    { label: 'Крепёж и расходники', value: c.cost.consumables, icon: <Percent size={13} />, color: '#6a1dda' },
    { label: 'Сборка (работы)', value: c.cost.labor, icon: <Hammer size={13} />, color: '#9d7ff0' },
    { label: 'Доставка', value: c.cost.delivery, icon: <Truck size={13} />, color: '#746a95' },
  ];
  const max = Math.max(...rows.map((r) => r.value), 1);

  return (
    <div className="space-y-3">
      <Card title="Смета проекта" desc="Материалы + работы + наценка" icon={<Wallet size={15} />}>
        <div className="rounded-2xl p-4 text-white" style={{ background: 'linear-gradient(140deg,#a880ff,#7c2ef5 48%,#48168f)', boxShadow: '0 20px 40px -24px #7c2ef5' }}>
          <div className="text-[10.5px] font-bold uppercase tracking-[0.14em] opacity-80">Итого по проекту</div>
          <div className="tnum mt-1 text-[30px] font-extrabold leading-none tracking-tight">{money(c.cost.total)}</div>
          <div className="mt-2 flex items-center gap-3 text-[11.5px] font-semibold opacity-90">
            <span>{money(c.cost.perM2)} / м²</span>
            <span className="opacity-50">|</span>
            <span>{fmt(c.totals.floorArea, 1)} м² площадь</span>
          </div>
        </div>

        <div className="mt-3 space-y-2">
          {rows.map((r) => (
            <div key={r.label}>
              <div className="mb-1 flex items-center justify-between text-[11.5px]">
                <span className="flex items-center gap-1.5 font-semibold" style={{ color: 'var(--text-dim)' }}>
                  <span style={{ color: r.color }}>{r.icon}</span>
                  {r.label}
                </span>
                <span className="tnum font-bold">{money(r.value)}</span>
              </div>
              <div className="h-1.5 w-full overflow-hidden rounded-full" style={{ background: 'color-mix(in oklab, var(--text-mute) 16%, transparent)' }}>
                <div className="h-full rounded-full transition-all" style={{ width: `${(r.value / max) * 100}%`, background: r.color }} />
              </div>
            </div>
          ))}
        </div>

        <Divider />
        <div className="space-y-1.5 text-[12.5px]">
          <div className="flex justify-between">
            <span style={{ color: 'var(--text-dim)' }}>Себестоимость</span>
            <span className="tnum font-bold">{money(c.cost.subtotal)}</span>
          </div>
          <div className="flex justify-between">
            <span style={{ color: 'var(--text-dim)' }}>Наценка {p.marginPct}%</span>
            <span className="tnum font-bold" style={{ color: 'var(--good)' }}>+{money(c.cost.margin)}</span>
          </div>
          <div className="flex justify-between border-t pt-1.5" style={{ borderColor: 'var(--border)' }}>
            <span className="font-extrabold">К оплате</span>
            <span className="tnum text-[16px] font-extrabold" style={{ color: 'var(--accent)' }}>{money(c.cost.total)}</span>
          </div>
        </div>
      </Card>

      <Card title="Бюджет заказчика" icon={<Wallet size={15} />}>
        <NumField label="Бюджет, ₽" value={p.budget} min={0} max={50000000} step={50000} onNum={(v) => set({ budget: v })} />
        <div className="mt-2.5">
          <div className="mb-1 flex justify-between text-[11px] font-semibold">
            <span style={{ color: 'var(--text-dim)' }}>Освоено</span>
            <span className="tnum font-bold" style={{ color: budgetPct > 100 ? 'var(--bad)' : 'var(--good)' }}>
              {p.budget > 0 ? `${fmt(budgetPct, 1)}%` : '—'}
            </span>
          </div>
          <div className="h-2 w-full overflow-hidden rounded-full" style={{ background: 'color-mix(in oklab, var(--text-mute) 16%, transparent)' }}>
            <div
              className="h-full rounded-full"
              style={{
                width: `${Math.min(100, budgetPct)}%`,
                background: budgetPct > 100 ? 'var(--bad)' : 'linear-gradient(90deg, var(--accent), var(--good))',
              }}
            />
          </div>
          <div className="mt-1.5 text-[11px]" style={{ color: 'var(--text-mute)' }}>
            {p.budget <= 0
              ? 'Введите бюджет — покажем запас или перерасход'
              : c.cost.total > p.budget
                ? `Перерасход ${money(c.cost.total - p.budget)}`
                : `Остаток ${money(p.budget - c.cost.total)}`}
          </div>
        </div>
      </Card>

      <Card title="Цены и нормы" desc="Меняются — смета пересчитывается сразу" icon={<Calculator size={15} />}>
        <div className="grid grid-cols-2 gap-2.5">
          <NumField label="Пиломатериал, ₽/м³" value={p.lumberM3} min={0} max={200000} step={500} onNum={(v) => set({ lumberM3: v })} />
          <NumField label="OSB 15 мм, ₽/лист" value={p.sheet15} min={0} max={20000} step={10} onNum={(v) => set({ sheet15: v })} />
          <NumField label="OSB 12 мм, ₽/лист" value={p.sheet12} min={0} max={20000} step={10} onNum={(v) => set({ sheet12: v })} />
          <NumField label="Утеплитель, ₽/м²" value={p.insulationM2} min={0} max={20000} step={10} onNum={(v) => set({ insulationM2: v })} />
          <NumField label="Кровля, ₽/м²" value={p.roofM2} min={0} max={20000} step={10} onNum={(v) => set({ roofM2: v })} />
          <NumField label="Мембрана, ₽/м²" value={p.membraneM2} min={0} max={20000} step={5} onNum={(v) => set({ membraneM2: v })} />
          <NumField label="Крепёж, ₽/м³" value={p.fastenersM3} min={0} max={50000} step={100} onNum={(v) => set({ fastenersM3: v })} />
          <NumField label="Сборка, ₽/м²" value={p.laborM2} min={0} max={50000} step={100} onNum={(v) => set({ laborM2: v })} />
          <NumField label="Доставка, ₽" value={p.delivery} min={0} max={2000000} step={1000} onNum={(v) => set({ delivery: v })} />
        </div>
        <div className="mt-3">
          <Slider label="Наценка" value={p.marginPct} min={0} max={50} onChange={(v) => set({ marginPct: v })} format={(v) => `${v}%`} />
        </div>
      </Card>

      <Card title="Реквизиты в отчёте" desc="Попадут в PDF/печать и коммерческое предложение" icon={<Percent size={15} />}>
        <div className="grid grid-cols-2 gap-2.5">
          <label className="col-span-2 block">
            <div className="lbl mb-1.5">Компания</div>
            <input
              className="field"
              value={project.branding.company}
              onChange={(e) => setProject((p) => void (p.branding.company = e.target.value))}
            />
          </label>
          <label className="block">
            <div className="lbl mb-1.5">Телефон</div>
            <input className="field" value={project.branding.phone} onChange={(e) => setProject((p) => void (p.branding.phone = e.target.value))} />
          </label>
          <label className="block">
            <div className="lbl mb-1.5">Сайт</div>
            <input className="field" value={project.branding.site} onChange={(e) => setProject((p) => void (p.branding.site = e.target.value))} />
          </label>
          <label className="block">
            <div className="lbl mb-1.5">Менеджер</div>
            <input className="field" value={project.branding.manager} onChange={(e) => setProject((p) => void (p.branding.manager = e.target.value))} />
          </label>
          <label className="block">
            <div className="lbl mb-1.5">Заказчик</div>
            <input className="field" value={project.client} onChange={(e) => setProject((p) => void (p.client = e.target.value))} />
          </label>
          <label className="col-span-2 block">
            <div className="lbl mb-1.5">Адрес объекта</div>
            <input className="field" value={project.address} onChange={(e) => setProject((p) => void (p.address = e.target.value))} />
          </label>
        </div>
      </Card>

      <Card title="Покрытие кровли" icon={<TrendingUp size={15} />}>
        <div className="grid grid-cols-2 gap-2.5">
          <Select
            label="Тип"
            value={project.coating.type}
            onChange={(v) => setProject((p) => void (p.coating.type = v as typeof p.coating.type))}
            options={[
              { value: 'metal', label: 'Металлочерепица' },
              { value: 'seam', label: 'Фальцевая' },
              { value: 'shingle', label: 'Гибкая черепица' },
              { value: 'ondulin', label: 'Ондулин' },
              { value: 'none', label: 'Без покрытия' },
            ]}
          />
          <NumField label="Цена, ₽/м²" value={project.coating.priceM2} min={0} max={5000} step={10} onNum={(v) => setProject((p) => void (p.coating.priceM2 = v))} />
        </div>
        <div className="mt-2 grid grid-cols-2 gap-2">
          <Stat label="Листов" value={String(c.coating.sheets)} unit="шт" tone="accent" />
          <Stat label="Подрезка" value={fmt(c.coating.cutPct, 1)} unit="%" tone="muted" />
        </div>
      </Card>

      <Card title="Сводка объёмов" icon={<TrendingUp size={15} />}>
        <div className="grid grid-cols-2 gap-2">
          <Stat label="Досок" value={String(c.totals.lumber)} unit="шт" tone="muted" />
          <Stat label="Объём" value={fmt(c.totals.volumeWithWaste, 2)} unit="м³" tone="accent" />
          <Stat label="Деталей" value={String(c.totals.pieces)} unit="шт" tone="muted" />
          <Stat label="Стоек" value={String(c.totals.studs)} unit="шт" tone="muted" />
        </div>
      </Card>
    </div>
  );
}
