import { SCHEMA_VERSION, type Computed } from './calc';
import type { Project } from './types';
import { fmt, money } from './cut';
import { roofGeometry, autoHeader, openingRect } from './geometry';
import { audit } from './audit';
import { buildTiers } from './tiers';
import { buildPassport } from './passport';
import { costScope } from './scope';

const esc = (s: string) => s.replace(/[<>&]/g, (c) => ({ '<': '&lt;', '>': '&gt;', '&': '&amp;' }[c] as string));

export function buildReportHtml(p: Project, c: Computed): string {
  const rg = roofGeometry(p.house, p.roof);
  const rows = c.materials
    .map(
      (m) => `<tr><td>${esc(m.label)}<span class="dim">${esc(m.size)}</span></td>
      <td class="r">${m.qty} ${m.unit}</td><td class="r">${m.pieces || '—'}</td><td class="r">${money(m.sum)}</td></tr>`,
    )
    .join('');

  const cuts = c.cuts
    .map(
      (g) => `<div class="cut-group">
        <h4>${g.section.thickness} × ${g.section.width} мм — ${g.boards.length} досок</h4>
        ${g.boards
          .map(
            (b) => `<div class="board"><span class="bnum">${b.index}</span>
            <div class="bar">${b.cuts
              .map((cu) => {
                const w = (cu.len / b.stock) * 100;
                return `<span class="seg" style="width:${w}%" title="${cu.role} ${cu.len}">${w > 5 ? cu.len : ''}</span>`;
              })
              .join('')}</div><span class="rest">${b.stock} мм</span></div>`,
          )
          .join('')}
      </div>
      ${
        (g.spliced ?? []).length
          ? `<div class="dim">Стыки: ${(g.spliced ?? [])
              .map((x) => `${x.role} ${x.len} мм × ${x.count} → ${x.parts} × ~${x.seg} мм`)
              .join(', ')} — стык над стойкой</div>`
          : ''
      }`,
    )
    .join('');

  const openings = p.openings
    .map((o) => {
      const f = c.frames.find((x) => x.id === o.wall)!;
      const r = openingRect(o, f);
      const header = o.header > 0 ? o.header : autoHeader(r.w);
      return `<tr><td><b>${o.wall}</b></td><td>${
        o.kind === 'window' ? 'Окно' : o.kind === 'door' ? 'Дверь' : 'Ворота'
      }</td><td class="r">${o.line}–${o.line + o.bays}</td><td class="r">${Math.round(r.w)} × ${Math.round(
        r.h,
      )}</td><td class="r">${Math.round(r.z)}</td><td class="r">${header}</td></tr>`;
    })
    .join('');

  // смета в отчёте: сначала деньги, потом физика — заказчик читает сверху вниз
  const costRows: [string, number][] = (
    [
      ['Фундамент', c.cost.foundation],
      ['Пиломатериал', c.cost.lumber],
      ['Обшивка листами', c.cost.sheets],
      ['Утепление и мембрана', c.cost.insulation],
      ['Кровля', c.cost.roof],
      ['Крепёж и расходники', c.cost.consumables],
      ['Сборка (работы)', c.cost.labor],
      ['Доставка', c.cost.delivery],
    ] as [string, number][]
  ).filter(([, v]) => v > 0);
  const costBlock = `<table><tbody>${costRows
    .map(([name, v]) => `<tr><td>${name}</td><td class="r">${money(v)}</td></tr>`)
    .join('')}<tr><td><b>Себестоимость</b></td><td class="r"><b>${money(c.cost.subtotal)}</b></td></tr>
<tr><td>Наценка ${p.prices.marginPct}%</td><td class="r">${money(c.cost.margin)}</td></tr></tbody></table>`;

  // паспорт дома — первая страница для заказчика: что строим и из чего
  const passport = buildPassport(p, c);
  const passportBlock = `<table><tbody>${passport.groups
    .map(
      (g) =>
        `<tr><td colspan="2" style="padding-top:10px"><b style="color:#6a1dda;text-transform:uppercase;letter-spacing:.06em;font-size:10px">${esc(g.title)}</b></td></tr>` +
        g.rows
          .map(
            (r) =>
              `<tr><td>${esc(r.label)}${r.note ? `<span class="dim">${esc(r.note)}</span>` : ''}</td><td class="r"><b>${esc(r.value)}</b></td></tr>`,
          )
          .join(''),
    )
    .join('')}</tbody></table>
<p class="dim" style="color:#6a1dda"><b>${esc(passport.checks.headline)}</b></p>`;

  // граница сметы — в договор: спор «окна входят?» закрывается до подписания
  const scope = costScope(p, c);
  const scopeBlock = `<table><tbody>
<tr><td colspan="2" style="padding-top:2px"><b style="color:#12a06b;text-transform:uppercase;letter-spacing:.06em;font-size:10px">Входит в смету</b></td></tr>
${scope.included.map((x) => `<tr><td><b>${esc(x.label)}</b><span class="dim">${esc(x.note)}</span></td><td class="r" style="color:#12a06b">✓</td></tr>`).join('')}
<tr><td colspan="2" style="padding-top:10px"><b style="color:#c47a10;text-transform:uppercase;letter-spacing:.06em;font-size:10px">Не входит — заказчик покупает отдельно</b></td></tr>
${scope.excluded.map((x) => `<tr><td><b>${esc(x.label)}</b><span class="dim">${esc(x.note)}</span></td><td class="r dim">—</td></tr>`).join('')}
</tbody></table>`;

  const B = p.branding;
  const issues = audit(p, c);
  const warnCount = issues.filter((i) => i.level === 'error' || i.level === 'warn').length;
  const checks = issues
    .map(
      (i) =>
        `<tr><td style="white-space:nowrap"><b style="color:${
          i.level === 'error' ? '#d63a58' : i.level === 'warn' ? '#c47a10' : i.level === 'info' ? '#5f5580' : '#12a06b'
        }">${
          i.level === 'error' ? 'ОШИБКА' : i.level === 'warn' ? 'ВНИМАНИЕ' : i.level === 'info' ? 'СОВЕТ' : 'ОК'
        }</b></td><td><b>${esc(i.title)}</b><span class="dim">${esc(i.detail)}</span>${
          i.fix ? `<span class="dim" style="color:#6a1dda">Что делать: ${esc(i.fix)}</span>` : ''
        }</td></tr>`,
    )
    .join('');
  const budgetLine =
    p.prices.budget > 0
      ? `<div class="kpi"><span>Бюджет заказчика</span><b>${money(p.prices.budget)}</b><span class="dim">${
          c.cost.total > p.prices.budget
            ? `перерасход ${Math.round(((c.cost.total - p.prices.budget) / p.prices.budget) * 100)}%`
            : `запас ${Math.round(((p.prices.budget - c.cost.total) / p.prices.budget) * 100)}%`
        }</span></div>`
      : '';
  const physRows = `
    <div class="kpis">
      <div class="kpi"><span>Стена R</span><b>${fmt(c.thermal.rWall, 2)} м²·К/Вт</b></div>
      <div class="kpi"><span>Кровля R</span><b>${fmt(c.thermal.rRoof, 2)}</b></div>
      <div class="kpi"><span>Пол R</span><b>${fmt(c.thermal.rFloor, 2)}</b></div>
      <div class="kpi"><span>Фасад с окнами</span><b>${fmt(c.thermal.rWallAvg, 2)}</b></div>
      <div class="kpi"><span>Норма (${esc(p.thermal.region)})</span><b>${fmt(c.thermal.req.wall, 2)}</b></div>
      <div class="kpi"><span>Точка росы / поверхность</span><b>${fmt(c.thermal.dewPoint, 1)} / ${fmt(c.thermal.surfaceTemp, 1)} °С</b></div>
      <div class="kpi"><span>Паропроницание</span><b>${c.thermal.condensPlane ? `${Math.round(c.thermal.condensateYear)} г/м² за сезон` : 'нет плоскости'}</b></div>
      <div class="kpi"><span>Вес</span><b>${fmt(c.totals.weight / 1000, 2)} т</b></div>
      ${c.thermal.heatYear > 0 ? `<div class="kpi"><span>Отопление, кВт·ч/год</span><b>${fmt(c.thermal.heatYear, 0)}</b></div>` : ''}
    </div>
    <p class="dim" style="margin-top:6px">
      Снег на кровле ${fmt(c.loads.snow, 0)} кг/м² (на земле ${fmt(c.loads.snowGround, 0)}) ·
      ветер ${fmt(c.loads.wind, 0)} кг/м² (давление ${fmt(c.loads.windPressure, 0)}) ·
      стропило: ${fmt(c.loads.rafterStress, 1)} МПа при допускаемых ${c.loads.rafterAllow} МПа,
      прогиб ${fmt(c.loads.deflection, 1)} / ${fmt(c.loads.deflectionLimit, 1)} мм ·
      лага: ${fmt(c.loads.joistStress, 1)} МПа, прогиб ${fmt(c.loads.joistDeflection, 1)} / ${fmt(c.loads.joistLimit, 1)} мм ·
      стойка: ${fmt(c.loads.stud.axial, 1)} / ${fmt(c.loads.stud.capacity, 1)} кН (φ = ${fmt(c.loads.stud.phi, 2)},
      гибкость ${Math.round(c.loads.stud.slenderness)})${c.loads.pile.applicable ? ` ·
      свая: ${fmt(c.loads.pile.load, 1)} / ${fmt(c.loads.pile.allow, 1)} кН` : ''}.
      Расчёт по СП 50.13330, СП 20.13330, СП 64.13330, СП 24.13330; не заменяет проект конструктора.
    </p>`;
  const tiers = buildTiers(p).map((t) => [t.name, t.total, t.rWall] as const);

  return `<!doctype html>
<html lang="ru"><head><meta charset="utf-8">
<title>${esc(p.name)} — спецификация NovoStroy</title>
<style>
  @page { size: A4; margin: 14mm; }
  * { box-sizing: border-box; }
  body { font-family: -apple-system, 'Segoe UI', Roboto, sans-serif; color: #1b1430; margin: 0; font-size: 11px; }
  h1 { font-size: 22px; margin: 0 0 4px; letter-spacing: -0.02em; }
  h2 { font-size: 13px; text-transform: uppercase; letter-spacing: .08em; color: #6a1dda; margin: 22px 0 8px; border-bottom: 1px solid #e6dffa; padding-bottom: 5px; }
  h4 { font-size: 11px; margin: 10px 0 5px; }
  .hero { background: linear-gradient(135deg,#7c2ef5,#48168f); color: #fff; padding: 16px 18px; border-radius: 12px; }
  .hero .sub { opacity: .85; font-size: 11px; }
  .hero .big { font-size: 28px; font-weight: 800; margin-top: 8px; }
  .kpis { display: flex; gap: 8px; margin-top: 10px; }
  .kpi { flex: 1; background: #f6f3ff; border: 1px solid #e6dffa; border-radius: 8px; padding: 8px; }
  .kpi b { display: block; font-size: 15px; }
  .kpi span { color: #746a95; font-size: 9.5px; text-transform: uppercase; letter-spacing: .06em; }
  table { width: 100%; border-collapse: collapse; margin-top: 6px; }
  th { text-align: left; font-size: 11px; text-transform: uppercase; letter-spacing: .06em; color: #746a95; padding: 5px 4px; border-bottom: 1px solid #e6dffa; }
  td { padding: 5px 4px; border-bottom: 1px solid #f1ecfc; vertical-align: top; }
  .r { text-align: right; font-variant-numeric: tabular-nums; }
  .dim { display: block; color: #8b82a3; font-size: 9.5px; }
  .cut-group { margin-bottom: 10px; page-break-inside: avoid; }
  .board { display: flex; align-items: center; gap: 6px; margin-bottom: 3px; }
  .bnum { width: 16px; color: #8b82a3; font-size: 11px; text-align: right; }
  .bar { flex: 1; height: 13px; background: #f1ecfc; border-radius: 3px; overflow: hidden; display: flex; }
  .seg { background: #8f52ff; color: #fff; font-size: 7.5px; display: flex; align-items: center; justify-content: center; border-right: 1px solid #fff; }
  .rest { width: 54px; color: #8b82a3; font-size: 11px; }
  .total { display: flex; justify-content: space-between; font-size: 15px; font-weight: 800; margin-top: 10px; padding-top: 8px; border-top: 2px solid #6a1dda; }
  .foot { margin-top: 18px; color: #8b82a3; font-size: 11px; text-align: center; }
</style></head><body>
<div class="hero" style="background:linear-gradient(135deg,${B.accent ?? '#7c2ef5'},#2b0a5e)">
  <div style="display:flex;justify-content:space-between;align-items:flex-start">
    <div style="font-size:9.5px;letter-spacing:.16em;text-transform:uppercase;opacity:.8">${esc(B.company || 'NovoStroy')}</div>
    <div style="text-align:right;font-size:9.5px;opacity:.85;line-height:1.5">
      ${esc(B.phone || '')}<br>${esc(B.site || '')}
    </div>
  </div>
  <h1>${esc(p.name)}</h1>
  <div class="sub">${esc(p.client || '—')} · ${esc(p.address || '—')}${B.manager ? ` · менеджер: ${esc(B.manager)}` : ''}</div>
  <div class="big">${money(c.cost.total)}</div>
  <div class="sub">${money(c.cost.perM2)} за м² · ${fmt(c.totals.floorArea, 1)} м²</div>
</div>

<h2>Паспорт дома</h2>
${passportBlock}

<h2>Конструкция</h2>
<div class="kpis">
  <div class="kpi"><span>Габариты</span><b>${p.house.lengthX} × ${p.house.widthY}</b></div>
  <div class="kpi"><span>Стойки</span><b>${p.board.thickness} × ${p.board.width}</b></div>
  <div class="kpi"><span>Шаг</span><b>${Math.round(c.frames[0]?.spacing ?? p.board.spacing)} мм</b></div>
  <div class="kpi"><span>Высота стен</span><b>${p.house.wallHeight} мм</b></div>
</div>
<div class="kpis">
  <div class="kpi"><span>Пиломатериал</span><b>${fmt(c.totals.volumeWithWaste, 2)} м³</b></div>
  <div class="kpi"><span>Досок</span><b>${c.totals.lumber} шт</b></div>
  <div class="kpi"><span>Листов</span><b>${c.totals.sheets} шт</b></div>
  <div class="kpi"><span>Кровля</span><b>${fmt(c.totals.roofArea, 1)} м²</b></div>
</div>
${budgetLine ? `<div class="kpis">${budgetLine}</div>` : ''}

<h2>Проёмы</h2>
<table><thead><tr><th>Стена</th><th>Тип</th><th class="r">Линии</th><th class="r">Размер</th><th class="r">Низ</th><th class="r">Перемычка</th></tr></thead>
<tbody>${openings}</tbody></table>

<h2>Проверки инженера ${warnCount ? `— ${warnCount} замечаний` : '— всё сходится'}</h2>
<table><tbody>${checks}</tbody></table>

<h2>Спецификация материалов</h2>
<table><thead><tr><th>Материал</th><th class="r">Купить</th><th class="r">Деталей</th><th class="r">Сумма</th></tr></thead>
<tbody>${rows}</tbody></table>
<div class="total"><span>Итого с наценкой ${p.prices.marginPct}%</span><span>${money(c.cost.total)}</span></div>

<h2>Смета по разделам</h2>
${costBlock}
<p class="dim">Себестоимость включает материалы, работы и доставку; итог — с наценкой. Позиции материалов указаны без наценки.</p>

<h2>Граница сметы</h2>
${scopeBlock}

<h2>Карта раскроя (склад: ${p.stockLengths.join(' / ')} мм)</h2>
${cuts}

<h2>Три варианта бюджета</h2>
<table><thead><tr><th>Вариант</th><th class="r">Итого</th><th class="r">За м²</th><th class="r">R стены</th><th class="r">Норма</th></tr></thead><tbody>
${tiers
  .map(
    ([name, val, rw]) =>
      `<tr><td>${esc(name)}</td><td class="r">${money(val)}</td><td class="r">${money(val / Math.max(1, c.totals.floorArea))}</td><td class="r">${fmt(rw, 2)}</td><td class="r" style="color:${rw < c.thermal.req.wall ? '#d63a58' : '#12a06b'}">${fmt(c.thermal.req.wall, 2)}</td></tr>`,
  )
  .join('')}
</tbody></table>

<h2>Физика конструкции</h2>
${physRows}

<h2>Геометрия кровли</h2>
<p class="dim">Уклон ${p.roof.slope}°, высота конька ${Math.round(rg.rise)} мм, длина стропила ${Math.round(rg.rafterLen)} мм, площадь ${fmt(
    rg.area / 1e6,
    1,
  )} м².</p>

<div class="foot">Сформировано в NovoStroy · ${new Date().toLocaleDateString('ru-RU')}</div>
<script>window.onload = () => setTimeout(() => window.print(), 400);</script>
</body></html>`;
}

/**
 * Печать отчёта: новое окно, а если браузер его заблокировал (PWA, iOS) —
 * скрытый iframe. Возвращает false, если печать вообще не удалось запустить.
 */
export function printReport(p: Project, c: Computed): boolean {
  const html = buildReportHtml(p, c);
  const w = window.open('', '_blank');
  if (w) {
    w.document.write(html);
    w.document.close();
    return true;
  }
  const frame = document.createElement('iframe');
  frame.style.cssText = 'position:fixed;right:0;bottom:0;width:0;height:0;border:0;';
  frame.srcdoc = html;
  frame.onload = () => {
    frame.contentWindow?.focus();
    frame.contentWindow?.print();
    setTimeout(() => frame.remove(), 60000);
  };
  document.body.append(frame);
  return true;
}

export function downloadBlob(name: string, content: string, type = 'text/plain') {
  const blob = new Blob([content], { type });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 4000);
}

/**
 * Ячейка CSV: точка с запятой разделяет колонки, поэтому название проекта
 * «Дом; вариант 2» раньше разваливало таблицу. Кавычим и заодно нейтрализуем
 * формулы — Excel исполняет = + - @ из импортированного файла.
 */
function csvCell(v: string | number): string {
  const s = String(v ?? '').replace(/\r?\n/g, ' ').trim();
  // «-123» — это число, а не формула: под кавычку попадают только опасные строки
  const safe = /^[=+@\t]/.test(s) || /^-\D/.test(s) ? `'${s}` : s;
  // кавычки нужны только там, где ячейка иначе «развалится»: разделитель,
  // кавычка, перевод строки или пробел по краям
  return /[";\n]/.test(safe) || safe === '' || /^\s|\s$/.test(safe) ? `"${safe.replace(/"/g, '""')}"` : safe;
}

export function toCsv(p: Project, c: Computed) {
  const lines: string[] = [];
  lines.push(`Проект;${csvCell(p.name)}`);
  lines.push(`Заказчик;${csvCell(p.client)}`);
  lines.push(`Адрес;${csvCell(p.address)}`);
  lines.push(`Габариты;${csvCell(`${p.house.lengthX}x${p.house.widthY} мм`)}`);
  lines.push(`Высота стен;${csvCell(`${p.house.wallHeight} мм`)}`);
  lines.push(`Шаг стоек;${csvCell(`${Math.round(c.frames[0]?.spacing ?? p.board.spacing)} мм`)}`);
  lines.push('');
  lines.push('Материал;Размер;Купить;Ед.;Деталей;Сумма, ₽');
  for (const m of c.materials) {
    lines.push(
      [m.label, m.size, m.qty, m.unit, m.pieces, Math.round(m.sum)].map(csvCell).join(';'),
    );
  }
  lines.push('');
  lines.push('Стена;Тип;Линии;Ширина;Высота;Низ;Перемычка');
  for (const o of p.openings) {
    const f = c.frames.find((x) => x.id === o.wall);
    if (!f) continue;
    const r = openingRect(o, f);
    const header = o.header > 0 ? o.header : autoHeader(r.w);
    const kind = o.kind === 'window' ? 'Окно' : o.kind === 'door' ? 'Дверь' : 'Ворота';
    lines.push(
      [o.wall, kind, `${o.line}-${o.line + o.bays}`, Math.round(r.w), Math.round(r.h), Math.round(r.z), header]
        .map(csvCell)
        .join(';'),
    );
  }
  lines.push('');
  lines.push('Проверка;Уровень;Описание');
  for (const i of audit(p, c)) lines.push([i.title, i.level, i.detail].map(csvCell).join(';'));
  lines.push('');
  lines.push(`Пиломатериал, м³;${c.totals.volumeWithWaste.toFixed(2)}`);
  lines.push(`Вес, т;${(c.totals.weight / 1000).toFixed(2)}`);
  lines.push('');
  // «Итого» выше — сумма прайса основания и отделки, а не сумма строк таблицы
  // материалов: работы и доставка в неё не входят. Печатаем разбивку целиком,
  // чтобы бухгалтерия заказчика сходилась без вопросов.
  lines.push('Стоимость;Сумма, ₽');
  const costRows: [string, number][] = [
    ['Лесоматериал', c.cost.lumber],
    ['Плиты и листы', c.cost.sheets],
    ['Утеплитель', c.cost.insulation],
    ['Кровля', c.cost.roof],
    ['Расходники и крепёж', c.cost.consumables],
    ['Фундамент', c.cost.foundation],
    ['Работы', c.cost.labor],
    ['Доставка', c.cost.delivery],
    ['Материалы и работы, итого', c.cost.subtotal],
    [`Наценка, ${p.prices.marginPct}%`, c.cost.margin],
    ['Итого с наценкой', c.cost.total],
  ];
  for (const [label, sum] of costRows) lines.push([label, Math.round(sum)].map(csvCell).join(';'));
  return '\uFEFF' + lines.join('\n');
}

export function toJson(p: Project) {
  return JSON.stringify({ app: 'NovoStroy', version: SCHEMA_VERSION, project: p }, null, 2);
}
