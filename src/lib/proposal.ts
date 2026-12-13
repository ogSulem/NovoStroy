import type { Computed } from './calc';
import type { Project } from './types';
import { fmt, money } from './cut';
import { costScope } from './scope';
import { buildTiers } from './tiers';

const esc = (s: string) =>
  s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

/**
 * Коммерческое предложение — одна страница А4 для заказчика.
 *
 * PDF-отчёт для себя: 20 страниц, аудит, раскрой, физика. Заказчику это не
 * отправляют. КП отвечает на пять вопросов: сколько стоит, что входит, что
 * докупается, сколько есть вариантов и кто звонит. Всё остальное — лишнее.
 */
export function buildProposalHtml(p: Project, c: Computed): string {
  const B = p.branding;
  const scope = costScope(p, c);
  const tiers = buildTiers(p).slice(0, 3);
  const accent = B.accent || '#7c2ef5';

  return `<!doctype html>
<html lang="ru"><head><meta charset="utf-8">
<title>КП · ${esc(p.name)}</title>
<style>
  @page { size: A4; margin: 12mm; }
  * { box-sizing: border-box; }
  body { font-family: -apple-system, 'Segoe UI', Roboto, sans-serif; color: #1b1430; margin: 0; font-size: 11.5px; line-height: 1.45; }
  .hero { background: linear-gradient(135deg, ${accent}, #2b0a5e); color: #fff; border-radius: 14px; padding: 18px 20px; }
  .brand { font-size: 9.5px; letter-spacing: .16em; text-transform: uppercase; opacity: .85; display: flex; justify-content: space-between; }
  h1 { font-size: 21px; margin: 10px 0 3px; letter-spacing: -.02em; }
  .sub { opacity: .88; font-size: 11px; }
  .big { font-size: 30px; font-weight: 800; margin-top: 10px; letter-spacing: -.02em; }
  .perM2 { font-size: 11px; opacity: .9; }
  h2 { font-size: 11px; text-transform: uppercase; letter-spacing: .08em; color: ${accent}; margin: 18px 0 6px; border-bottom: 1px solid #e6dffa; padding-bottom: 4px; }
  table { width: 100%; border-collapse: collapse; }
  td, th { padding: 4px 4px; vertical-align: top; border-bottom: 1px solid #f1ecfc; text-align: left; }
  th { font-size: 9.5px; text-transform: uppercase; letter-spacing: .06em; color: #746a95; }
  .r { text-align: right; font-variant-numeric: tabular-nums; white-space: nowrap; }
  .dim { display: block; color: #8b82a3; font-size: 9.5px; }
  .in b { color: #127c52; }
  .out b { color: #a06412; }
  .tiers td { padding: 6px 4px; }
  .tiers .best { background: #f6f3ff; }
  .note { margin-top: 12px; padding: 9px 11px; background: #f8f6ff; border-radius: 9px; font-size: 10.5px; color: #4b4166; }
  .foot { margin-top: 16px; padding-top: 10px; border-top: 1px solid #e6dffa; display: flex; justify-content: space-between; font-size: 10.5px; color: #746a95; }
  .foot b { color: #1b1430; }
</style></head><body>

<div class="hero">
  <div class="brand"><span>${esc(B.company || 'NovoStroy')}</span><span>${esc(B.site || '')}</span></div>
  <h1>${esc(p.name)}</h1>
  <div class="sub">${p.house.lengthX} × ${p.house.widthY} мм · ${fmt(c.totals.floorArea, 1)} м² · каркас ${p.board.thickness}×${p.board.width} мм</div>
  <div class="big">${money(c.cost.total)}</div>
  <div class="perM2">${money(c.cost.perM2)} за м²${
    c.thermal.heatYear > 0 ? ` · отопление ${fmt(c.thermal.heatPerM2, 0)} кВт·ч/м² в год, котёл ${fmt(c.thermal.heatPower, 1)} кВт` : ''
  }</div>
</div>

<h2>Что входит в стоимость</h2>
<table class="in"><tbody>${scope.included.map((x) => `<tr><td><b>${esc(x.label)}</b><span class="dim">${esc(x.note)}</span></td><td class="r">включено</td></tr>`).join('')}</tbody></table>

<h2>Что заказчик покупает отдельно</h2>
<table class="out"><tbody>${scope.excluded.map((x) => `<tr><td><b>${esc(x.label)}</b><span class="dim">${esc(x.note)}</span></td><td class="r">не входит</td></tr>`).join('')}</tbody></table>

<h2>Варианты комплектации</h2>
<table class="tiers"><thead><tr><th>Вариант</th><th class="r">Итого</th><th class="r">За м²</th><th class="r">R стены</th></tr></thead><tbody>
${tiers
  .map(
    (t, i) =>
      `<tr class="${i === 1 ? 'best' : ''}"><td><b>${esc(t.name)}</b><span class="dim">${esc(t.note)}</span></td><td class="r">${money(t.total)}</td><td class="r">${money(t.perM2)}</td><td class="r">${fmt(t.rWall, 2)}${t.rWall < c.thermal.req.wall ? ' ⚠' : ''}</td></tr>`,
  )
  .join('')}
</tbody></table>
<div class="note">
  В цену включены материалы, работы и доставка на объект. Окна, двери, инженерные сети и отделка считаются отдельными сметами — их стоимость зависит от выбора заказчика.
  Расчёт по СП 31-105-2002, СП 20.13330.2016 и СП 50.13330.2012; точная смета фиксируется договором.
</div>

<div class="foot">
  <span>Менеджер: <b>${esc(B.manager || '—')}</b> · ${esc(B.phone || '')}</span>
  <span>${new Date().toLocaleDateString('ru-RU')}</span>
</div>
</body></html>`;
}

/** Печать/сохранение КП в PDF через системный диалог. */
export function printProposal(p: Project, c: Computed): boolean {
  const html = buildProposalHtml(p, c);
  const w = window.open('', '_blank', 'width=920,height=1200');
  if (!w) return false;
  w.document.open();
  w.document.write(html);
  w.document.close();
  w.focus();
  setTimeout(() => w.print(), 350);
  return true;
}
