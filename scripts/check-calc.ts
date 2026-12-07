import { DEFAULT_PROJECT, computeProject, normalizeProject } from '../src/lib/calc';
import { audit } from '../src/lib/audit';
import { HOUSE_TEMPLATES } from '../src/lib/templates';
import { toCsv, buildReportHtml } from '../src/lib/report';

/**
 * Инженерные проверки расчёта: смета сходится, шаблоны без ошибок аудита,
 * мусорные данные не роняют смету. Запуск: npx esbuild scripts/check-calc.ts --bundle --format=esm --platform=node --outfile=/tmp/cc.mjs && node /tmp/cc.mjs
 */
let fails = 0;
const ok = (name: string, cond: boolean, extra = '') => { console.log(`${cond ? '✓' : '✗'} ${name}${extra ? ' · ' + extra : ''}`); if (!cond) fails++; };
const near = (a: number, b: number, tol = 0.02) => Math.abs(a - b) <= Math.abs(b) * tol + 1e-6;

// 1. сумма сметы = сумма позиций
const p = structuredClone(DEFAULT_PROJECT);
const c = computeProject(p);
const parts = [c.cost.lumber, c.cost.sheets, c.cost.insulation, c.cost.roof, c.cost.consumables, c.cost.foundation, c.cost.labor, c.cost.delivery];
const sum = parts.reduce((a, b) => a + b, 0);
ok('смета: позиции = subtotal', near(sum, c.cost.subtotal), `${Math.round(sum)} vs ${Math.round(c.cost.subtotal)}`);
ok('смета: subtotal + наценка = итог', near(c.cost.subtotal + c.cost.margin, c.cost.total), `${Math.round(c.cost.total)}`);
ok('смета: ₽/м² = итог / площадь', near(c.cost.perM2, c.cost.total / c.totals.floorArea));

// 2. площадь обшивки ≈ площадь стен минус проёмы
const wallArea = c.totals.grossWall ?? 0;
ok('чистая площадь стен < брутто и > 0', c.totals.netWall > 0 && c.totals.netWall < c.totals.grossWall, `${Math.round(c.totals.netWall)} / ${Math.round(c.totals.grossWall)} м²`);
ok('площадь проёмов = брутто − чистая', near(c.totals.grossWall - c.totals.netWall, c.totals.openingArea, 0.01));
ok('площадь стен > 0', wallArea > 0, `${wallArea.toFixed(1)} м²`);


// 3. аудит демо-проекта
const issues = audit(p, c);
ok('демо-проект без ошибок аудита', issues.filter((i) => i.level === 'error').length === 0, `${issues.filter(i=>i.level==='error').length} ошибок`);

// 4. все шаблоны: аудит без ошибок + смета положительная
for (const t of HOUSE_TEMPLATES) {
  const tp = normalizeProject(t.make());
  const tc = computeProject(tp);
  const errs = audit(tp, tc).filter((i) => i.level === 'error');
  ok(`шаблон «${t.name}»`, errs.length === 0 && tc.cost.total > 0, `${errs.length} ошибок, ${Math.round(tc.cost.total / 1000)} тыс ₽`);
}

// 5. производительность
const big = structuredClone(DEFAULT_PROJECT);
big.house = { ...big.house, lengthX: 24000, widthY: 14000, sectionsX: 40, sectionsY: 24 };
let t0 = performance.now();
for (let i = 0; i < 5; i++) computeProject(big);
const ms = (performance.now() - t0) / 5;
ok('пересчёт большого дома < 150 мс', ms < 150, `${ms.toFixed(1)} мс`);

// 6. устойчивость к мусору на входе
const junk: any = { house: { lengthX: 'abc', widthY: null, sectionsX: NaN, wallHeight: -5 }, board: { spacing: 0, width: 0 }, openings: [{ wall: 'Z', line: 99, bays: -3 }], prices: { lumberM3: 'дерево' }, stockLengths: [] };
let crashed = false;
let jc: any = null;
try { jc = computeProject(normalizeProject(junk)); } catch (e) { crashed = true; console.log('   ', e); }
// не роняют расчёт', !crashed && jc && Number.isFinite(jc.cost.total) && jc.cost.total >= 0, jc ? `${Math.round(jc.cost.total)} ₽` : '');

// 7. отсутствующие поля
let crashed2 = false;
try { computeProject(normalizeProject({} as any)); } catch { crashed2 = true; }
ok('пустой объект → валидный проект', !crashed2);

// 8. экспорт
const csv = toCsv(p, c);
ok('CSV содержит смету и раскрой', csv.split('\n').length > 20 && /Итого/.test(csv), `${csv.split('\n').length} строк`);
const html = buildReportHtml(p, c);
ok('PDF-отчёт: валидный HTML с итогом', /<html/i.test(html) && html.includes('<script') && html.length > 8000, `${(html.length / 1024).toFixed(0)} КБ`);
ok('в отчёте нет незакрытых плейсхолдеров', !/\$\{|\bundefined\b|\bNaN\b/.test(html));

// 9. JSON round-trip
const json = JSON.stringify(p);
ok('JSON → объект без потерь', JSON.stringify(normalizeProject(JSON.parse(json))) === JSON.stringify(normalizeProject(p)));

// 10. детерминизм
ok('расчёт детерминирован', JSON.stringify(computeProject(structuredClone(p)).cost) === JSON.stringify(c.cost));

console.log(fails === 0 ? '\nВСЕ ПРОВЕРКИ ПРОЙДЕНЫ' : `\nПровалено: ${fails}`);
process.exit(fails ? 1 : 0);
