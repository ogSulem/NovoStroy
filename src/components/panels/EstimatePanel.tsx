import { Calculator, TrendingUp, Wallet, Hammer, Truck, Percent, Sparkles, FileText } from 'lucide-react';
import { useState } from 'react';
import { useStore } from '../../store';
import { Card, Checkbox, NumField, Slider, Stat, Divider, Select } from '../ui';
import type { Computed } from '../../lib/calc';
import { fmt, money } from '../../lib/cut';
import { fitBudget } from '../../lib/budget';
import { costScope, costScopeText } from '../../lib/scope';
import { printProposal } from '../../lib/proposal';

/**
 * Подбор конфигурации под бюджет. Показываем честно: либо ближайший вариант
 * с запасом, либо «в бюджет не влезть» с минимальной ценой. Применение —
 * одна кнопка, дальше проект живёт обычной жизнью.
 */
function BudgetFit({ onApply }: { onApply: (p: Parameters<typeof fitBudget>[0]) => void }) {
  const { project, toast } = useStore();
  const fit = fitBudget(project, project.prices.budget);
  return (
    <div className="mt-2.5 rounded-xl border p-2.5" style={{ borderColor: 'var(--border)', background: 'var(--panel-2)' }}>
      <div className="flex items-start gap-2">
        <Sparkles size={14} className="mt-0.5 shrink-0" style={{ color: 'var(--accent)' }} />
        <div className="min-w-0">
          <div className="text-[11.5px] font-extrabold">Подбор под бюджет</div>
          <p className="mt-0.5 text-[11px] leading-snug" style={{ color: 'var(--text-dim)' }}>
            {fit.message}
          </p>
        </div>
      </div>
      {fit.variant && (
        <button
          className="btn btn-sm mt-2 min-h-9 w-full"
          onClick={() => {
            onApply(fit.variant!.config);
            toast(`Применён вариант «${fit.variant!.name}» — ${money(fit.total)}`, 'ok');
          }}
        >
          Применить «{fit.variant.name}» · {money(fit.total)}
        </button>
      )}
    </div>
  );
}

/**
 * Граница сметы: что входит в цену, а что заказчик покупает отдельно.
 * Спор «а окна входят?» возникает на каждом объекте — пусть ответ будет
 * в интерфейсе, а не только в голове менеджера.
 */
function ScopeCard({ c }: { c: Computed }) {
  const { project, toast } = useStore();
  const [open, setOpen] = useState(false);
  const scope = costScope(project, c);
  const line = (x: { label: string; note: string }, ok: boolean) => (
    <div className="flex gap-2 py-1 text-[11.5px] leading-snug">
      <span className="mt-[6px] h-1 w-1 shrink-0 rounded-full" style={{ background: ok ? 'var(--good)' : 'var(--text-mute)' }} />
      <span className="min-w-0">
        <b>{x.label}</b>
        <span style={{ color: 'var(--text-dim)' }}> — {x.note}</span>
      </span>
    </div>
  );
  return (
    <Card
      title="Что входит в смету"
      desc={open ? 'Полный список — можно отправить заказчику' : `${scope.included.length} позиций входит, ${scope.excluded.length} — нет`}
      icon={<Hammer size={15} />}
      right={
        <button className="btn btn-sm" onClick={() => setOpen((v) => !v)} aria-expanded={open}>
          {open ? 'Свернуть' : 'Показать'}
        </button>
      }
    >
      {open && (
        <div className="space-y-2">
          <div>
            <div className="mb-1 text-[11px] font-extrabold uppercase tracking-wide" style={{ color: 'var(--good)' }}>
              Входит
            </div>
            {scope.included.map((x) => line(x, true))}
          </div>
          <div className="border-t pt-2" style={{ borderColor: 'var(--border)' }}>
            <div className="mb-1 text-[11px] font-extrabold uppercase tracking-wide" style={{ color: 'var(--text-mute)' }}>
              Не входит
            </div>
            {scope.excluded.map((x) => line(x, false))}
          </div>
          <button
            className="btn btn-sm mt-1 w-full"
            onClick={async () => {
              try {
                await navigator.clipboard.writeText(costScopeText(project, c));
                toast('Граница сметы скопирована — вставьте в КП', 'ok');
              } catch {
                toast('Браузер не дал доступ к буферу — текст есть на экране', 'warn');
              }
            }}
          >
            Скопировать для КП
          </button>
        </div>
      )}
    </Card>
  );
}

export default function EstimatePanel({ c }: { c: Computed }) {
  const { project, setProject, applyTier, toast } = useStore();
  const p = project.prices;
  const set = (v: Partial<typeof p>) => setProject((proj) => void Object.assign(proj.prices, v));
  const budgetPct = p.budget > 0 ? Math.min(100, (c.cost.total / p.budget) * 100) : 0;

  // одна гамма вместо радуги: читается как палитра продукта, а не как диаграмма из демо
  const ramp = [
    'var(--accent)',
    'color-mix(in oklab, var(--accent) 84%, var(--text))',
    'color-mix(in oklab, var(--accent) 68%, var(--text))',
    'color-mix(in oklab, var(--accent) 54%, var(--text-dim))',
    'color-mix(in oklab, var(--accent) 42%, var(--text-dim))',
    'color-mix(in oklab, var(--accent) 32%, var(--text-dim))',
    'color-mix(in oklab, var(--accent) 22%, var(--text-mute))',
    'color-mix(in oklab, var(--text-mute) 55%, transparent)',
  ];

  const rows: { label: string; value: number; icon: React.ReactNode; color: string }[] = [
    { label: 'Фундамент', value: c.cost.foundation, icon: <Hammer size={13} />, color: ramp[0] },
    { label: 'Пиломатериал', value: c.cost.lumber, icon: <Hammer size={13} />, color: ramp[1] },
    { label: 'Обшивка листами', value: c.cost.sheets, icon: <Calculator size={13} />, color: ramp[2] },
    { label: 'Утепление и мембрана', value: c.cost.insulation, icon: <TrendingUp size={13} />, color: ramp[3] },
    { label: 'Кровля', value: c.cost.roof, icon: <TrendingUp size={13} />, color: ramp[4] },
    { label: 'Крепёж и расходники', value: c.cost.consumables, icon: <Percent size={13} />, color: ramp[5] },
    { label: 'Сборка (работы)', value: c.cost.labor, icon: <Hammer size={13} />, color: ramp[6] },
    { label: 'Доставка', value: c.cost.delivery, icon: <Truck size={13} />, color: ramp[7] },
  ];
  const max = Math.max(...rows.map((r) => r.value), 1);
  const stack = rows.filter((r) => r.value > 0);
  const stackTotal = stack.reduce((a, r) => a + r.value, 0) || 1;

  return (
    <div className="space-y-3">
      <Card title="Итого" icon={<Wallet size={15} />}>
        <div
          className="rounded-2xl border p-4"
          style={{
            borderColor: 'color-mix(in oklab, var(--accent) 24%, var(--border))',
            background: 'radial-gradient(130% 160% at 0% 0%, color-mix(in oklab, var(--accent) 14%, var(--panel-2)), var(--panel-2) 64%)',
          }}
        >
          <div className="flex items-baseline justify-between gap-3">
            <div className="lbl">Итого по проекту</div>
            <div className="tnum text-[11px] font-semibold" style={{ color: 'var(--text-mute)' }}>
              {money(c.cost.perM2)} / м²
            </div>
          </div>
          <div className="tnum mt-1.5 text-[31px] font-extrabold leading-none tracking-tight">{money(c.cost.total)}</div>
          <div className="mt-2 text-[11.5px] font-medium" style={{ color: 'var(--text-dim)' }}>
            {fmt(c.totals.floorArea, 1)} м² площадь · себестоимость {money(c.cost.subtotal)}
          </div>
          {/* маржа — первая цифра, которую спрашивает владелец бизнеса:
              сумма наценки и доля от итога, а не только абсолютное число */}
          <div className="mt-2.5 flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] font-semibold">
            <span style={{ color: 'var(--text-dim)' }}>
              Наценка {p.marginPct}% · <b className="tnum" style={{ color: 'var(--text)' }}>{money(c.cost.margin)}</b>
            </span>
            <span style={{ color: 'var(--text-mute)' }}>
              {c.cost.total > 0 ? fmt((c.cost.margin / c.cost.total) * 100, 1) : '0'}% от итога
            </span>
          </div>
          <div className="mt-3 flex h-1.5 w-full gap-[3px] overflow-hidden rounded-full">
            {stack.map((r) => (
              <div
                key={r.label}
                className="h-full rounded-full"
                style={{ width: `${(r.value / stackTotal) * 100}%`, background: r.color }}
                title={`${r.label}: ${money(r.value)}`}
              />
            ))}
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
              <div className="h-1 w-full overflow-hidden rounded-full" style={{ background: 'color-mix(in oklab, var(--text-mute) 16%, transparent)' }}>
                <div className="h-full rounded-full transition-[width]" style={{ width: `${(r.value / max) * 100}%`, background: r.color }} />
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
                background: budgetPct > 100 ? 'var(--bad)' : 'var(--accent)',
              }}
            />
          </div>
          <div className="mt-1.5 flex items-baseline justify-between gap-3 text-[11.5px]">
            <span style={{ color: 'var(--text-mute)' }}>
              {p.budget <= 0
                ? 'Введите бюджет — покажем запас или перерасход'
                : c.cost.total > p.budget
                  ? 'Перерасход'
                  : 'Остаток бюджета'}
            </span>
            {p.budget > 0 && (
              <span
                className="tnum font-bold"
                style={{ color: c.cost.total > p.budget ? 'var(--bad)' : 'var(--good)' }}
              >
                {money(Math.abs(p.budget - c.cost.total))}
              </span>
            )}
          </div>
        </div>
        {/* КП для заказчика: одна страница вместо 20-страничного отчёта */}
        <div className="mt-2.5 flex gap-1.5">
          <button
            className="btn btn-sm min-h-10 flex-1"
            onClick={() => {
              if (!printProposal(project, c)) toast('Браузер заблокировал новое окно — разрешите всплывающие для печати КП', 'warn');
            }}
          >
            <FileText size={14} /> КП заказчику
          </button>
        </div>
        {/* подбор под бюджет: менеджер не щёлкает вариантами вручную */}
        {p.budget > 0 && <BudgetFit onApply={applyTier} />}
      </Card>

      <ScopeCard c={c} />

      <Card title="Цены и нормы" desc="Смета пересчитывается сразу" icon={<Calculator size={15} />}>
        <div className="grid grid-cols-2 gap-2.5">
          <NumField label="Пиломатериал, ₽/м³" value={p.lumberM3} min={0} max={200000} step={500} onNum={(v) => set({ lumberM3: v })} />
          <NumField label="OSB 15 мм, ₽/лист" value={p.sheet15} min={0} max={20000} step={10} onNum={(v) => set({ sheet15: v })} />
          <NumField label="OSB 18 мм, ₽/лист" value={p.sheet18} min={0} max={20000} step={10} onNum={(v) => set({ sheet18: v })} />
          <NumField label="OSB 22 мм, ₽/лист" value={p.sheet22} min={0} max={20000} step={10} onNum={(v) => set({ sheet22: v })} />
          <NumField label="OSB 12 мм, ₽/лист" value={p.sheet12} min={0} max={20000} step={10} onNum={(v) => set({ sheet12: v })} />
          <NumField label="Утеплитель, ₽/м²" value={p.insulationM2} min={0} max={20000} step={10} onNum={(v) => set({ insulationM2: v })} />
          <NumField label="Мембрана, ₽/м²" value={p.membraneM2} min={0} max={20000} step={5} onNum={(v) => set({ membraneM2: v })} />
          <NumField label="Крепёж, ₽/м³" value={p.fastenersM3} min={0} max={50000} step={100} onNum={(v) => set({ fastenersM3: v })} />
          <NumField label="Сборка, ₽/м²" value={p.laborM2} min={0} max={50000} step={100} onNum={(v) => set({ laborM2: v })} />
          <NumField label="Работы по кровле, ₽/м²" value={p.laborRoofM2} min={0} max={20000} step={50} onNum={(v) => set({ laborRoofM2: v })} />
          <NumField label="Работы по полу, ₽/м²" value={p.laborFloorM2} min={0} max={20000} step={50} onNum={(v) => set({ laborFloorM2: v })} />
          <NumField label="Конёк и планки, ₽/м" value={p.ridgeM} min={0} max={20000} step={10} onNum={(v) => set({ ridgeM: v })} />
          <NumField label="Гидроизоляция, ₽/м²" value={p.underlayM2} min={0} max={20000} step={5} onNum={(v) => set({ underlayM2: v })} />
          <NumField label="Доска пола, ₽/м²" value={p.deckBoardM} min={0} max={20000} step={50} onNum={(v) => set({ deckBoardM: v })} />
          <NumField label="Бетон ленты, ₽/м³" value={p.concreteM3} min={0} max={200000} step={250} onNum={(v) => set({ concreteM3: v })} />
          <NumField label="Доставка, ₽" value={p.delivery} min={0} max={2000000} step={1000} onNum={(v) => set({ delivery: v })} />
          <NumField label="Энергия, ₽/кВт·ч" value={p.energyKwh} min={0} max={100} step={0.5} onNum={(v) => set({ energyKwh: v })} />
        </div>
        <div className="mt-3">
          <Slider label="Наценка" value={p.marginPct} min={0} max={50} onChange={(v) => set({ marginPct: v })} format={(v) => `${v}%`} />
        </div>
      </Card>

      <Card title="Реквизиты в документах" icon={<Percent size={15} />}>
        <div className="grid grid-cols-2 gap-2.5">
          <label className="col-span-2 block">
            <div className="lbl mb-1.5">Компания</div>
            <input
              className="field"
              value={project.branding.company}
              onChange={(e) => setProject((p) => void (p.branding.company = e.target.value))}
            />
          </label>
          {/* номер длиннее половины строки на телефоне — даём ему всю ширину */}
          <label className="col-span-2 block sm:col-span-1">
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
        {/* на телефоне «Металлочерепица» не влезала в половину строки */}
        <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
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
          {/* размер листа задаёт раскладку: от него зависят листы и подрезка */}
          <NumField label="Лист: ширина, мм" value={project.coating.sheetW} min={300} max={2000} step={10} onNum={(v) => setProject((p) => void (p.coating.sheetW = v))} />
          <NumField label="Лист: длина, мм" value={project.coating.sheetL} min={300} max={6000} step={50} onNum={(v) => setProject((p) => void (p.coating.sheetL = v))} />
          {/* полезная ширина: по ней считается число листов в ряду, нахлёст
              съедает 60–90 мм — без этого поля листов «не хватало» */}
          <NumField
            label="Полезная ширина, мм"
            value={project.coating.effectiveW ?? project.coating.sheetW - 80}
            min={100}
            max={project.coating.sheetW}
            step={10}
            onNum={(v) => setProject((p) => void (p.coating.effectiveW = Math.min(v, p.coating.sheetW)))}
          />
        </div>
        <div className="mt-2">
          <Checkbox
            label="Подкладочный ковёр / гидроизоляция"
            checked={project.coating.underlayment}
            onChange={(v) => setProject((p) => void (p.coating.underlayment = v))}
            hint="Обязателен для гибкой черепицы и малых уклонов"
          />
        </div>
        <div className="mt-2 grid grid-cols-2 gap-2">
          <Stat
            label={project.coating.type === 'shingle' ? 'Упаковок' : project.coating.type === 'seam' ? 'Площадь' : 'Листов'}
            value={String(c.coating.sheets)}
            unit={project.coating.type === 'shingle' ? 'упак' : project.coating.type === 'seam' ? 'м²' : 'шт'}
            tone="accent"
          />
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
