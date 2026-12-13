import { Fragment } from 'react';
import { Boxes, Layers, Ruler, Wind, Triangle, Wrench, AlertCircle, ShoppingCart, Printer, Download } from 'lucide-react';
import { useStore } from '../../store';
import { Card, Stat } from '../ui';
import type { Computed } from '../../lib/calc';
import { downloadBlob, printReport } from '../../lib/report';
import { fmt, money } from '../../lib/cut';
import type { MaterialRow } from '../../lib/types';

const GROUP_META: Record<MaterialRow['group'], { label: string; icon: React.ReactNode }> = {
  lumber: { label: 'Пиломатериал', icon: <Boxes size={13} /> },
  sheet: { label: 'Листовые материалы', icon: <Layers size={13} /> },
  insulation: { label: 'Утепление', icon: <Wind size={13} /> },
  roof: { label: 'Кровля', icon: <Triangle size={13} /> },
  foundation: { label: 'Фундамент', icon: <Layers size={13} /> },
  consumables: { label: 'Крепёж и расходники', icon: <Wrench size={13} /> },
};

export default function MaterialsPanel({ c }: { c: Computed }) {
  const { project } = useStore();
  const groups = Object.keys(GROUP_META) as MaterialRow['group'][];
  const overM = project.prices.budget > 0 && c.cost.total > project.prices.budget;

  /**
   * Заявка поставщику. Раньше в ней были только позиции без сумм, и кладовщик
   * не мог сверить деньги. Теперь это полноценная заявка: объём, цена за
   * единицу, сумма по строке, группы и итог — то, что просят в переписке.
   */
  const orderText = () => {
    const groups: { key: MaterialRow['group']; label: string }[] = [
      { key: 'lumber', label: 'Пиломатериал' },
      { key: 'sheet', label: 'Листовые материалы' },
      { key: 'insulation', label: 'Утепление и мембрана' },
      { key: 'roof', label: 'Кровля' },
      { key: 'foundation', label: 'Фундамент' },
      { key: 'consumables', label: 'Крепёж и расходники' },
    ];
    const lines: string[] = [
      `Заявка на материалы · ${project.name}`,
      project.client ? `Заказчик: ${project.client}` : '',
      project.address ? `Адрес: ${project.address}` : '',
      `Дата: ${new Date().toLocaleDateString('ru-RU')}`,
      '',
    ].filter((l, i) => l !== '' || i === 4);
    for (const g of groups) {
      const rows = c.materials.filter((m) => m.group === g.key);
      if (!rows.length) continue;
      lines.push(`— ${g.label} —`);
      for (const m of rows) {
        lines.push(
          `${m.label} ${m.size} — ${m.qty} ${m.unit} × ${money(m.price)} = ${money(m.sum)}`,
        );
      }
      lines.push('');
    }
    lines.push(`Позиций: ${c.materials.length}`);
    lines.push(`Материалы: ${money(c.cost.lumber + c.cost.sheets + c.cost.insulation + c.cost.roof + c.cost.consumables + c.cost.foundation)}`);
    lines.push(`Итого по заявке (без работ и доставки): ${money(c.materials.reduce((sum, m) => sum + m.sum, 0))}`);
    lines.push('Цены без наценки, уточняйте наличие и сроки.');
    return lines.join('\n');
  };

  const copyForSupplier = async () => {
    try {
      await navigator.clipboard.writeText(orderText());
      useStore.getState().toast('Заявка поставщику скопирована — с объёмами и суммами', 'ok');
    } catch {
      useStore.getState().toast('Браузер не дал доступ к буферу', 'warn');
    }
  };

  const saveOrder = () => {
    // файл для поставщика: тот же текст, но открывается в Excel и почте
    downloadBlob(`Заявка — ${project.name || 'проект'}.txt`, orderText(), 'text/plain;charset=utf-8');
    useStore.getState().toast('Заявка сохранена файлом', 'ok');
  };

  return (
    <div className="space-y-3">
      <Card title="Что купить" desc="Спецификация с учётом раскроя и запаса на брак" icon={<Boxes size={15} />}>
        <div className="stat-grid grid grid-cols-2 gap-2 sm:grid-cols-3">
          <Stat label="Объём" value={fmt(c.totals.volumeWithWaste, 2)} unit="м³" tone="accent" />
          <Stat label="Досок" value={String(c.totals.lumber)} unit="шт" />
          <Stat label="Листов" value={String(c.totals.sheets)} unit="лист" />
        </div>

        <div className="mt-2.5 flex gap-1.5">
          <button className="btn btn-sm min-h-10 flex-1" onClick={copyForSupplier}>
            <ShoppingCart size={14} /> Заявка поставщику
          </button>
          <button
            className="btn btn-sm min-h-10 min-w-10 !px-0"
            onClick={saveOrder}
            title="Сохранить заявку файлом"
            aria-label="Сохранить заявку файлом"
          >
            <Download size={15} />
          </button>
          <button
            className="btn btn-sm min-h-10 min-w-10 !px-0"
            onClick={() => {
              // печатаем ту же смету, что и кнопка «Печать / PDF» в шапке:
              // window.print() печатал интерфейс приложения, а не документ
              if (!printReport(project, c)) useStore.getState().toast('Браузер заблокировал печать', 'warn');
            }}
            title="Печать спецификации"
            aria-label="Печать спецификации"
          >
            <Printer size={15} />
          </button>
        </div>

        {overM && (
          <div className="mt-2.5 flex items-start gap-2 rounded-xl border p-2.5 text-[11.5px]" style={{ borderColor: 'color-mix(in oklab, var(--bad) 45%, transparent)', background: 'color-mix(in oklab, var(--bad) 10%, transparent)', color: 'var(--bad)' }}>
            <AlertCircle size={14} className="mt-px shrink-0" />
            <span>
              Смета превышает бюджет на {money(c.cost.total - project.prices.budget)}. Проверьте шаг стоек и толщину
              обшивки.
            </span>
          </div>
        )}
      </Card>

      <div className="card table-scroll overflow-hidden">
        <table className="w-full text-[12px]">
          <thead>
            <tr style={{ color: 'var(--text-mute)', background: 'var(--panel-solid)' }}>
              <th className="px-3 py-2.5 text-left text-[11px] font-semibold uppercase tracking-[0.07em]">Материал</th>
              <th className="px-2 py-2.5 text-right text-[11px] font-semibold uppercase tracking-[0.07em]">Купить</th>
              <th className="col-details px-2 py-2.5 text-right text-[11px] font-semibold uppercase tracking-[0.07em]">Деталей</th>
              <th className="px-3 py-2.5 text-right text-[11px] font-semibold uppercase tracking-[0.07em]">Сумма</th>
            </tr>
          </thead>
          <tbody>
            {groups.map((g) => {
              const rows = c.materials.filter((m) => m.group === g);
              if (!rows.length) return null;
              return (
                <Fragment key={g}>
                  <tr style={{ background: 'var(--accent-soft)' }}>
                    <td colSpan={4} className="px-3 py-2">
                      <span className="flex items-center justify-between text-[11px] font-extrabold uppercase tracking-wider" style={{ color: 'var(--accent)' }}>
                        <span className="flex items-center gap-1.5">
                          {GROUP_META[g].icon}
                          {GROUP_META[g].label}
                        </span>
                        <span className="tnum">{money(rows.reduce((s, m) => s + m.sum, 0))}</span>
                      </span>
                    </td>
                  </tr>
                  {rows.map((m) => (
                    <tr key={m.key} className="border-t transition-colors hover:bg-[var(--panel-2)]" style={{ borderColor: 'var(--border)' }}>
                      <td className="px-3 py-2.5">
                        <div className="font-bold">{m.label}</div>
                        <div className="text-[11px]" style={{ color: 'var(--text-mute)' }}>
                          {m.size}
                          {m.totalLength ? ` · ${fmt(m.totalLength / 1000, 1)} м` : ''}
                          {m.area ? ` · ${fmt(m.area, 1)} м²` : ''}
                        </div>
                      </td>
                      <td className="px-2 py-2.5 text-right">
                        <span className="tnum whitespace-nowrap font-bold">{m.qty}</span>
                        <span className="ml-1 whitespace-nowrap text-[10.5px] font-semibold uppercase tracking-wide" style={{ color: 'var(--text-mute)' }}>
                          {m.unit}
                        </span>
                      </td>
                      <td className="col-details tnum px-2 py-2 text-right" style={{ color: 'var(--text-dim)' }}>
                        {m.pieces || '—'}
                      </td>
                      <td className="tnum px-3 py-2.5 text-right font-bold">{money(m.sum)}</td>
                    </tr>
                  ))}
                </Fragment>
              );
            })}
          </tbody>
          <tfoot>
            <tr className="border-t" style={{ borderColor: 'var(--border-strong)' }}>
              <td className="px-3 py-2.5 text-[12.5px] font-bold">Материалы</td>
              <td />
              <td className="col-details" />
              <td className="tnum px-3 py-2.5 text-right text-[14px] font-bold" style={{ color: 'var(--accent)' }}>
                {money(c.materials.reduce((s, m) => s + m.sum, 0))}
              </td>
            </tr>
          </tfoot>
        </table>
      </div>

      <Card title="Итоговые площади" icon={<Ruler size={15} />}>
        <div className="grid grid-cols-2 gap-2">
          <Stat label="Стены снаружи" value={fmt(c.totals.grossWall, 1)} unit="м²" tone="muted" />
          <Stat label="Площадь листов" value={fmt(c.totals.sheetArea, 1)} unit="м²" tone="muted" />
          <Stat label="Проёмы" value={fmt(c.totals.openingArea, 1)} unit="м²" tone="muted" />
          <Stat label="Кровля" value={fmt(c.totals.roofArea, 1)} unit="м²" tone="muted" />
          <Stat label="Пол" value={fmt(c.totals.floorArea, 1)} unit="м²" tone="muted" />
        </div>
        <div className="mt-2 rounded-xl border p-2.5 text-[11px] leading-snug" style={{ borderColor: 'var(--border)', color: 'var(--text-dim)' }}>
          Доски — раскрой по складу {project.stockLengths.join(' / ')} мм с пропилом 4 мм. Листы — раскладка по кускам, вырезы
          под окна и двери в расчёт не идут. Отход на раскрое учтён; брак и ошибки добавьте сверху 5–10%.
        </div>
      </Card>
    </div>
  );
}
