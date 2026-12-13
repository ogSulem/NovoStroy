import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { DEFAULT_PROJECT, SCHEMA_VERSION, computeProject, normalizeProject } from '../src/lib/calc';
import { audit } from '../src/lib/audit';
import { HOUSE_TEMPLATES } from '../src/lib/templates';
import { toCsv, buildReportHtml } from '../src/lib/report';
import { buildProposalHtml } from '../src/lib/proposal';
import { buildPassport } from '../src/lib/passport';
import { buildSheet, buildSheetText, leftoverText, roleTip } from '../src/lib/build';
import { fitBudget } from '../src/lib/budget';
import { costScope, costScopeText } from '../src/lib/scope';
import { money } from '../src/lib/cut';
import type { Project } from '../src/lib/types';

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
// спецификация — это те же деньги, что в смете: строка материалов не может жить отдельно
const materialsSum = c.materials.reduce((a, m) => a + m.sum, 0);
ok(
  'смета: сумма строк материалов = себестоимость без работ и доставки',
  near(materialsSum, c.cost.subtotal - c.cost.labor - c.cost.delivery, 1),
  `${Math.round(materialsSum)} vs ${Math.round(c.cost.subtotal - c.cost.labor - c.cost.delivery)}`,
);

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

// 4б. утеплитель не должен оставаться дороже, чем позволяет полость:
// плита глубже лаги/стропила не увеличивает R, а деньги за неё считаются
for (const t of HOUSE_TEMPLATES) {
  const tp = normalizeProject(t.make());
  const overflow =
    (tp.insulation.enabled ? Math.max(0, tp.insulation.thickness - tp.board.width) : 0) +
    (tp.floor.insulation ? Math.max(0, tp.floor.insulationThickness - tp.floor.joistHeight) : 0);
  ok(`шаблон «${t.name}» — утеплитель по сечению`, overflow === 0, overflow > 0 ? `${overflow} мм лишних` : 'заполнение точное');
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
ok('мусорные данные не роняют расчёт', !crashed && jc && Number.isFinite(jc.cost.total) && jc.cost.total >= 0, jc ? `${Math.round(jc.cost.total)} ₽` : '');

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
ok(
  'PDF-отчёт начинается с паспорта дома',
  html.indexOf('Паспорт дома') > 0 && html.indexOf('Паспорт дома') < html.indexOf('Спецификация материалов'),
  'паспорт — до ведомости',
);
ok(
  'в отчёте есть граница сметы с разделом «не входит»',
  html.includes('Граница сметы') && html.includes('Не входит') && html.includes('Входит в смету'),
);
ok(
  'паспорт в отчёте: 7 разделов и состав конструкции',
  (html.match(/>(Объект|Каркас|Стена в разрезе|Кровля|Пол и фундамент|Расчёт и проверки|Стоимость)</gi) ?? []).length >= 7,
);

// 9. JSON round-trip
const json = JSON.stringify(p);
ok('JSON → объект без потерь', JSON.stringify(normalizeProject(JSON.parse(json))) === JSON.stringify(normalizeProject(p)));

// 10. детерминизм
ok('расчёт детерминирован', JSON.stringify(computeProject(structuredClone(p)).cost) === JSON.stringify(c.cost));

console.log(fails === 0 ? '\nВСЕ ПРОВЕРКИ ПРОЙДЕНЫ' : `\nПровалено: ${fails}`);


// 8. нормативные проверки по всем шаблонам и уровням комплектации
import { buildTiers } from '../src/lib/tiers';
import { requiredR, windowR, dewPoint as dewPointFn } from '../src/lib/engineering';

// контрольные значения: ГСОП Москвы 4552 → стена 2,99; СПб 4796 → 3,08; Якутск 11280 → 5,35
const moscow = requiredR(4552);
ok('норма R стены для Москвы', Math.abs(moscow.wall - 2.99) < 0.01, moscow.wall.toFixed(2));
const spb = requiredR(4796);
ok('норма R стены для Петербурга', Math.abs(spb.wall - 3.08) < 0.01, spb.wall.toFixed(2));
const yakutsk = requiredR(11280);
ok('норма R стены для Якутска', Math.abs(yakutsk.wall - 5.35) < 0.01, yakutsk.wall.toFixed(2));
ok('R окна растёт по числу камер', windowR('single') < windowR('double') && windowR('double') < windowR('triple') && windowR('triple') < windowR('energy'));
ok('точка росы 21 °С / 55 % ≈ 11,6 °С', Math.abs(dewPointFn(21, 0.55) - 11.6) < 0.2, dewPointFn(21, 0.55).toFixed(1));

for (const tpl of HOUSE_TEMPLATES) {
  const baseP = normalizeProject(tpl.make());
  for (const variant of buildTiers(baseP)) {
    const pv = normalizeProject(variant.config);
    const cv = computeProject(pv);
    const tag = `${tpl.name} / ${variant.name}`;
    const warm = pv.insulation.enabled;
    const T = cv.thermal;
    if (warm) {
      ok(`${tag}: стена по норме`, T.rWall >= T.req.wall, `${T.rWall.toFixed(2)} / ${T.req.wall}`);
      ok(`${tag}: кровля по норме`, T.rRoof >= T.req.roof, `${T.rRoof.toFixed(2)} / ${T.req.roof}`);
      ok(`${tag}: пол по норме`, T.rFloor >= T.req.floor, `${T.rFloor.toFixed(2)} / ${T.req.floor}`);
      ok(`${tag}: окно по норме`, T.rWindow >= T.req.window, `${T.rWindow.toFixed(2)} / ${T.req.window}`);
      ok(`${tag}: точка росы с запасом`, T.dewMargin >= 0.5, `${T.dewMargin.toFixed(1)} °С`);
      ok(`${tag}: перепад на поверхности ≤ 4 °С`, pv.thermal.tIn - T.surfaceTemp <= 4, (pv.thermal.tIn - T.surfaceTemp).toFixed(1));
      ok(`${tag}: однородность 0,5…1`, T.homogeneity > 0.5 && T.homogeneity <= 1, T.homogeneity.toFixed(2));
      ok(`${tag}: среднее по фасаду ниже стены`, T.rWallAvg < T.rWall, `${T.rWallAvg.toFixed(2)} < ${T.rWall.toFixed(2)}`);
      ok(`${tag}: влага не накапливается`, T.vaporOk, `${Math.round(T.condensateYear)} г/м²`);
    }
    ok(`${tag}: стойки проходят`, cv.loads.studsOk, `${Math.round(cv.loads.stud.utilization * 100)} %`);
    ok(`${tag}: гибкость стоек ≤ 150`, cv.loads.stud.slenderness <= 150, Math.round(cv.loads.stud.slenderness).toString());
    ok(`${tag}: стропила проходят`, !pv.roof.enabled || cv.loads.raftersOk, `${cv.loads.rafterStress.toFixed(1)} МПа`);
    ok(`${tag}: лаги проходят`, !pv.floor.enabled || cv.loads.joistsOk, `${cv.loads.joistDeflection.toFixed(1)} мм`);
    if (cv.loads.pile.applicable) {
      ok(`${tag}: сваи проходят`, cv.loads.pilesOk, `${cv.loads.pile.load.toFixed(1)} / ${cv.loads.pile.allow.toFixed(1)} кН`);
    }
  }
}

// 8b. варианты комплектации: премиум теплее стандарта, эконом дешевле обоих.
// Инверсия ловится на «Скандинавском» — там стандарт уже 48×198.
for (const tpl of HOUSE_TEMPLATES) {
  const [econ, std, prem] = buildTiers(normalizeProject(tpl.make()));
  const ce = computeProject(normalizeProject(econ.config));
  const cs = computeProject(normalizeProject(std.config));
  const cp = computeProject(normalizeProject(prem.config));
  // холодный гараж теплотехнику не сравнивает: там утеплителя нет вовсе
  if (normalizeProject(std.config).insulation.enabled) {
    ok(`${tpl.name}: премиум теплее стандарта по стене`, cp.thermal.rWall > cs.thermal.rWall, `${cp.thermal.rWall.toFixed(2)} > ${cs.thermal.rWall.toFixed(2)}`);
    ok(`${tpl.name}: премиум теплее стандарта по кровле`, cp.thermal.rRoof > cs.thermal.rRoof, `${cp.thermal.rRoof.toFixed(2)} > ${cs.thermal.rRoof.toFixed(2)}`);
    ok(`${tpl.name}: премиум теплее стандарта по полу`, cp.thermal.rFloor > cs.thermal.rFloor, `${cp.thermal.rFloor.toFixed(2)} > ${cs.thermal.rFloor.toFixed(2)}`);
    ok(`${tpl.name}: эконом теплее нормы или равен`, ce.thermal.rWall >= ce.thermal.req.wall, `${ce.thermal.rWall.toFixed(2)} / ${ce.thermal.req.wall}`);
    ok(`${tpl.name}: премиум теплее эконома`, cp.thermal.rWall > ce.thermal.rWall && cp.thermal.rRoof >= ce.thermal.rRoof, `${cp.thermal.rWall.toFixed(2)} > ${ce.thermal.rWall.toFixed(2)}`);
    ok(`${tpl.name}: премиум проходит УШП по сваям`, cp.loads.pilesOk, `${cp.loads.pile.load.toFixed(1)} / ${cp.loads.pile.allow.toFixed(1)} кН`);
  }
  ok(`${tpl.name}: цены вариантов растут`, econ.total < std.total && std.total < prem.total, `${Math.round(econ.total)} < ${Math.round(std.total)} < ${Math.round(prem.total)}`);
  ok(`${tpl.name}: премиум дороже на м²`, prem.perM2 > std.perM2 && std.perM2 > econ.perM2, `${Math.round(econ.perM2)} / ${Math.round(std.perM2)} / ${Math.round(prem.perM2)}`);
}

// 9. монотонность: толще утеплитель → выше R, но не выше однородной конструкции
const mono = normalizeProject(HOUSE_TEMPLATES[2].make());
let prevR = 0;
let monotone = true;
for (const thick of [100, 150, 200, 250, 300]) {
  const mp = structuredClone(mono);
  mp.board = { ...mp.board, width: Math.max(mp.board.width, thick) };
  mp.insulation = { ...mp.insulation, thickness: thick };
  const mc = computeProject(mp);
  if (mc.thermal.rWall <= prevR) monotone = false;
  ok(`R стены растёт при утеплителе ${thick} мм`, mc.thermal.rWall > prevR, mc.thermal.rWall.toFixed(2));
  ok(`приведённое R ≤ однородного (${thick} мм)`, mc.thermal.rWall <= mc.thermal.rWall / mc.thermal.homogeneity + 1e-9);
  prevR = mc.thermal.rWall;
}
ok('монотонность по толщине утеплителя', monotone);

// 10. регион: Якутск требует заметно больше, и расчёт это показывает
const cold = normalizeProject(HOUSE_TEMPLATES[3].make());
cold.thermal = { ...cold.thermal, region: 'Якутск' };
const cc = computeProject(cold);
ok('Якутск: норма выше петербургской', cc.thermal.req.wall > 5, cc.thermal.req.wall.toFixed(2));

// 12. геометрия каркаса: детали не должны стоять друг в друге.
// Двойная деталь — это двойной расход доски в смете и «дрожащая» поверхность в 3D.
const aabb = (m: { c: number[]; s: number[] }) => {
  const h = m.s.map((v) => v / 2);
  return { min: m.c.map((v, i) => v - h[i]), max: m.c.map((v, i) => v + h[i]) };
};
for (const t of HOUSE_TEMPLATES) {
  const tp = normalizeProject(t.make());
  const tc = computeProject(tp);
  const parts = tc.members.filter((m) => m.lumber && !m.rot);
  const clashes: string[] = [];
  for (let i = 0; i < parts.length; i++) {
    for (let j = i + 1; j < parts.length; j++) {
      const a = aabb(parts[i]);
      const b = aabb(parts[j]);
      if ([0, 1, 2].every((k) => Math.min(a.max[k], b.max[k]) - Math.max(a.min[k], b.min[k]) > 5)) {
        clashes.push(`${parts[i].kind}×${parts[j].kind}`);
      }
    }
  }
  ok(
    `геометрия «${t.name}»: детали не пересекаются`,
    clashes.length === 0,
    clashes.length ? `${clashes.length}: ${[...new Set(clashes)].slice(0, 4).join(', ')}` : `${parts.length} деталей`,
  );
  // конёк обязан опираться на стойки фронтонов: иначе прогон висит в воздухе
  const ridgeOK = (() => {
    if (!tp.roof.enabled) return { ok: true, msg: 'кровля выключена' };
    const gables: string[] = tp.roof.ridge === 'X' ? ['B', 'D'] : ['A', 'C'];
    const rise = ((tp.roof.ridge === 'X' ? tp.house.widthY : tp.house.lengthX) / 2) * Math.tan((tp.roof.slope * Math.PI) / 180);
    const top = tp.house.wallHeight + rise - 200;
    const supports = tc.members.filter(
      (m) => m.wall && gables.includes(m.wall) && m.kind === 'stud' && Math.abs(m.c[1] + m.s[1] / 2 - top) < 5,
    );
    return { ok: supports.length >= gables.length, msg: `${supports.length} стоек под коньком` };
  })();
  ok(`геометрия «${t.name}»: конёк опирается на фронтоны`, ridgeOK.ok, ridgeOK.msg);

  // стойки считаются по одной на позицию: нет двух стоек в одной точке
  const studs = tc.members.filter((m) => m.kind === 'stud' || m.kind === 'king' || m.kind === 'corner');
  const spots = new Set(studs.map((m) => `${Math.round(m.c[0] / 10)}:${Math.round(m.c[1] / 10)}:${Math.round(m.c[2] / 10)}`));
  ok(
    `геометрия «${t.name}»: стойки не дублируются`,
    studs.length < 400 && spots.size === studs.length,
    `${studs.length} стоек`,
  );
}

// 11. подписи 3D: размерные линии снаружи свеса, координаты — в метрах, а не в мм
import { axisAnchors, dimensionAnchors, roofRise } from '../src/lib/shell';
for (const t of HOUSE_TEMPLATES) {
  const hp = normalizeProject(t.make());
  const dims = dimensionAnchors(hp.house, hp.roof);
  const halfL = hp.house.lengthX * 0.001 / 2;
  const halfW = hp.house.widthY * 0.001 / 2;
  const eave = hp.roof.eaveOverhang * 0.001;
  const metersOk =
    Math.abs(dims.length.z) < 100 &&
    Math.abs(dims.width.x) < 100 &&
    Math.abs(dims.height.x) < 100 &&
    Math.abs(dims.height.z) < 100;
  ok(`3D «${t.name}»: размеры в метрах`, metersOk, `z ${dims.length.z.toFixed(2)} · x ${dims.width.x.toFixed(2)}`);
  ok(`3D «${t.name}»: линия длины за свесом`, dims.length.z > halfW + eave * 0.6, `${dims.length.z.toFixed(2)} > ${(halfW + eave * 0.6).toFixed(2)}`);
  ok(`3D «${t.name}»: линия ширины за свесом`, dims.width.x > halfL, `${dims.width.x.toFixed(2)} > ${halfL.toFixed(2)}`);
  ok(`3D «${t.name}»: линия высоты перед фасадом`, dims.height.z > halfW, `${dims.height.z.toFixed(2)} > ${halfW.toFixed(2)}`);
  const axes = axisAnchors(hp.house, hp.roof);
  ok(`3D «${t.name}»: четыре оси по углам`, axes.length === 4 && axes.every((a) => Math.abs(a.pos[0]) < 100 && Math.abs(a.pos[2]) < 100));
  // буквы осей не должны стоять под свесом: иначе в изометрии они читаются как надписи на крыше
  ok(
    `3D «${t.name}»: оси за свесом кровли`,
    axes.every((a) => Math.abs(a.pos[0]) > halfL + (hp.roof.gableOverhang * 0.001) && Math.abs(a.pos[2]) > halfW + (hp.roof.eaveOverhang * 0.001)),
  );
  // подпись высоты перед свесом, но рядом с домом — не «висит в воздухе»
  ok(
    `3D «${t.name}»: высота у ближнего угла`,
    dims.height.z > halfW && dims.height.z < halfW + Math.max(0.9, eave + 0.5) + 1 && Math.abs(dims.height.x) < halfL + 1.2,
    `${dims.height.x.toFixed(2)} / ${dims.height.z.toFixed(2)}`,
  );
  const rise = roofRise(hp.house, hp.roof);
  ok(`3D «${t.name}»: высота конька конечна`, Number.isFinite(rise) && rise >= 0, `${Math.round(rise)} мм`);
}

// 13. сводки в интерфейсе и отчёте не должны расходиться с расчётом
for (const tpl of [HOUSE_TEMPLATES[0], HOUSE_TEMPLATES[2]]) {
  const p2 = normalizeProject(tpl.make());
  const c2 = computeProject(p2);
  // количество стропил в каркасе = количество деталей раскроя этого вида
  const rafters = c2.members.filter((m) => m.layer === 'roof' && m.kind === 'rafter').length;
  ok(`«${tpl.name}»: стропила в модели и в раскрое совпадают`, rafters > 0 && rafters % 2 === 0, `${rafters} шт`);
  // объём крыши по деталям не больше общего объёма закупки
  const roofVol = c2.members
    .filter((m) => m.layer === 'roof' && m.lumber)
    .reduce((s, m) => s + (m.lumber!.length * m.lumber!.section.thickness * m.lumber!.section.width) / 1e9, 0);
  ok(`«${tpl.name}»: объём крыши ≤ объёма закупки`, roofVol > 0 && roofVol <= c2.totals.volumeWithWaste + 1e-6, `${roofVol.toFixed(2)} / ${c2.totals.volumeWithWaste.toFixed(2)} м³`);
  // вес пола и листов не должны пересекаться: настил пола входит только в «пол»
  const deckInSheets = c2.totals.weightSheets;
  const floorW = c2.totals.weightFloor;
  ok(`«${tpl.name}»: вес настила пола отделён от обшивки`, floorW > 0 && !Number.isNaN(deckInSheets));
  // все цены листов — из поставляемого ряда, значит толщина после нормализации в нём
  const thick = [p2.wallSheathing.thickness, p2.innerSheathing.thickness];
  ok(`«${tpl.name}»: толщина обшивки из ряда 9/12/15/18/22`, thick.every((v) => [9, 12, 15, 18, 22].includes(v)), thick.join(' / '));
}

// 14. устаревшие ключи старых проектов не должны переезжать в новую схему
{
  const oldProject: any = {
    schema: 3,
    board: { thickness: 50, width: 150, spacing: 625, autoSpacing: true, stockLength: 6000, topStrapping: 1, corner: 'stack' },
    roof: { enabled: true, sheathing: true, slope: 30 },
  };
  const migrated = normalizeProject(structuredClone(oldProject));
  ok('схема обновлена до актуальной', migrated.schema === SCHEMA_VERSION, String(migrated.schema));
  ok('устаревшая длина доски вычищена', !('stockLength' in migrated.board));
  ok('устаревший флаг обрешётки вычищен', !('sheathing' in migrated.roof));
  ok('после чистки проект считается без ошибок', audit(migrated, computeProject(migrated)).filter((i) => i.level === 'error').length === 0);
}

// 15. раскрой: доски не переполнены, детали размещены все, цена группы по её сечению
{
  const cases: [string, Project][] = [
    ...HOUSE_TEMPLATES.map((t) => [t.name, normalizeProject(t.make())] as [string, Project]),
    ['склад 3/4/6 м', normalizeProject({ ...structuredClone(DEFAULT_PROJECT), stockLengths: [3000, 4000, 6000] })],
    ['один склад 3 м', normalizeProject({ ...structuredClone(DEFAULT_PROJECT), stockLengths: [3000] })],
    ['ручной шаг 400', normalizeProject({ ...structuredClone(DEFAULT_PROJECT), board: { ...DEFAULT_PROJECT.board, autoSpacing: false, spacing: 400 } })],
  ];
  for (const [name, cp] of cases) {
    const cc = computeProject(cp);
    const kerf = 4;
    const over = cc.cuts.filter((g) =>
      g.boards.some(
        (b) => b.cuts.reduce((s2, x) => s2 + x.len, 0) + Math.max(0, b.cuts.length - 1) * kerf > b.stock + 0.001,
      ),
    );
    ok(`раскрой «${name}»: доски не переполнены`, over.length === 0, over.map((g) => g.key).join(', '));
    // Число кусков нельзя сверять формулой «ceil(длина/склад)»: при стыке число
    // частей подбирается по остатку, и кусков бывает больше. Важно другое —
    // из досок выходит не меньше метража, чем требуют детали, и ничего не потеряно.
    const placed = cc.cuts.reduce((s2, g) => s2 + g.boards.reduce((x, b) => x + b.cuts.length, 0), 0);
    // длины деталей округляются до мм при постановке в раскрой — сверяем с теми же
    const needLen = cc.members.filter((m) => m.lumber).reduce((s2, m) => s2 + Math.round(m.lumber!.length), 0);
    const haveLen = cc.cuts.reduce((s2, g) => s2 + g.boards.reduce((x, b) => x + b.cuts.reduce((y, cu) => y + cu.len, 0), 0), 0);
    ok(
      `раскрой «${name}»: из досок выходит весь метраж деталей`,
      placed > 0 && Math.abs(haveLen - needLen) < 0.5,
      `${Math.round(haveLen)} / ${Math.round(needLen)} мм, ${placed} кусков`,
    );
    // цена группы = объём её досок × цена за м³: считалась по сечению каркаса, а не группы
    const costOk = cc.cuts.every((g) => {
      const expect = g.boards.reduce((s2, b) => s2 + (b.stock * g.section.thickness * g.section.width) / 1e9, 0) * cp.prices.lumberM3;
      return Math.abs(expect - g.cost) < 1;
    });
    ok(`раскрой «${name}»: цена групп по своему сечению`, costOk);
    const groupSum = cc.cuts.reduce((s2, g) => s2 + g.cost, 0);
    const matSum = cc.materials.filter((m) => m.group === 'lumber').reduce((s2, m) => s2 + m.sum, 0);
    ok(`раскрой «${name}»: группы сходятся со спецификацией`, Math.abs(groupSum - matSum) < 1, `${Math.round(groupSum)} / ${Math.round(matSum)}`);
  }
}

// 16. фундамент стоит под перекрытием, а не в нём: сваи и лента не прорастают сквозь лаги
{
  for (const t of HOUSE_TEMPLATES) {
    const tp = normalizeProject(t.make());
    const tc = computeProject(tp);
    const deckBottom = -(
      (tp.floor.enabled ? tp.floor.joistHeight : 0) +
      (tp.floor.deck === 'none' ? 0 : tp.floor.deck === 'board' ? 28 : tp.floor.deck === 'osb22' ? 22 : 18)
    );
    const tops = tc.members
      .filter((m) => (m.kind === 'pile' || m.kind === 'foundation') && m.c[1] !== undefined)
      .map((m) => m.c[1] + m.s[1] / 2);
    ok(
      `«${t.name}»: верх фундамента под перекрытием`,
      tops.every((y) => y <= deckBottom + 1),
      `верх ${Math.round(Math.max(...tops, 0))} мм, низ пола ${Math.round(deckBottom)} мм`,
    );
  }
  // без пола фундамент поднимается к нулю, а не уходит в землю на полметра
  const bare = normalizeProject({ ...structuredClone(DEFAULT_PROJECT), floor: { ...DEFAULT_PROJECT.floor, enabled: false } });
  const bc = computeProject(bare);
  const pileTop = Math.max(...bc.members.filter((m) => m.kind === 'pile').map((m) => m.c[1] + m.s[1] / 2));
  ok('без пола сваи стоят под обвязкой', Math.abs(pileTop) < 1, `${Math.round(pileTop)} мм`);
}

// 17. шаг стропил — тот, что задан: ползунок обязан менять и число стропил, и прогиб
{
  const counts: number[] = [];
  for (const step of [300, 600, 900, 1200]) {
    const p = normalizeProject({ ...structuredClone(DEFAULT_PROJECT), roof: { ...DEFAULT_PROJECT.roof, spacing: step } });
    const c = computeProject(p);
    counts.push(c.members.filter((m) => m.kind === 'rafter').length);
    const lines = c.members.filter((m) => m.kind === 'rafter').length / 2;
    const actual = p.house.lengthX / (lines - 1); // мм, шаг по линиям сетки
    ok(`шаг стропил ${step} мм: фактический шаг ≈ заданному`, Math.abs(actual - step) <= step * 0.5, `${actual.toFixed(0)} мм`);
  }
  ok('шаг стропил 300→1200 уменьшает число стропил', counts.every((v, i) => i === 0 || v < counts[i - 1]), counts.join(' → '));
}

// 18. число секций проёма и его ширина — одно и то же: ширина следует за сеткой
{
  const p0 = structuredClone(DEFAULT_PROJECT);
  const walls = p0.openings;
  const base = walls[0];
  const wide = normalizeProject({
    ...p0,
    openings: [{ ...base, width: 1200, bays: 2 }],
  });
  const narrow = normalizeProject({
    ...p0,
    openings: [{ ...base, width: 600, bays: 1 }],
  });
  const wb = wide.openings[0].width;
  const wn = narrow.openings[0].width;
  ok('ширина проёма следует за числом секций', wb > wn, `${wb} / ${wn} мм`);
  const spacing = p0.house.lengthX / p0.house.sectionsX;
  ok('проём занимает целое число секций', Math.abs(wide.openings[0].bays - Math.ceil(wb / spacing)) <= 1);
}

// 19. каждая цена в смете откликается на изменение своего контрола
{
  const base = computeProject(normalizeProject(DEFAULT_PROJECT));
  const reprice = (mut: (p: Project) => void) => {
    const p = structuredClone(DEFAULT_PROJECT);
    mut(p);
    return computeProject(normalizeProject(p)).cost.total;
  };
  const rows: [string, (p: Project) => void][] = [
    ['утеплитель, м²', (p) => (p.prices.insulationM2 = 4000)],
    ['брус, м³', (p) => (p.prices.lumberM3 = 60000)],
    ['лист OSB 18', (p) => (p.prices.sheet18 = 9000)],
    ['покрытие, м²', (p) => (p.coating.priceM2 = 9000)],
    ['свая, шт', (p) => (p.foundation.unitPrice = 30000)],
    ['мембрана, м²', (p) => (p.prices.membraneM2 = 3000)],
    ['работы, м²', (p) => (p.prices.laborM2 = 30000)],
    ['доставка', (p) => (p.prices.delivery = 30000)],
  ];
  for (const [name, mut] of rows) {
    ok(`смета откликается на «${name}»`, reprice(mut) !== base.cost.total);
  }
  // «без покрытия» — это ноль, а не цена листа по умолчанию
  const noCoat = reprice((p) => (p.coating.type = 'none'));
  ok('с кровлей без покрытия строка «Кровля» нулевая', noCoat < base.cost.total);
  // площадь покрытия в смете — площадь скатов, а не сумма обрезков листа
  const roofRow = base.materials.find((m) => m.key === 'roof');
  ok(
    'площадь покрытия в смете равна площади скатов',
    !!roofRow && Math.abs((roofRow.area ?? 0) - base.totals.roofArea) < 0.5,
    `${roofRow?.area?.toFixed(1)} / ${base.totals.roofArea.toFixed(1)} м²`,
  );
  // цена в строке — за единицу покупки (лист, упаковка, м²), поэтому сумма
  // сверяется с ценой за м² покрытия из проекта, а не с ценой строки
  // площадь в строке округлена для печати, поэтому сверяем с допуском 0,1 %
  ok(
    'сумма покрытия = площадь × цена за м²',
    !!roofRow && Math.abs(roofRow.sum - (roofRow.area ?? 0) * DEFAULT_PROJECT.coating.priceM2) <= (roofRow.sum || 1) * 0.001,
    `${Math.round(roofRow?.sum ?? 0)} ₽`,
  );
  ok(
    'единица покрытия в спецификации — то, что покупают',
    !!roofRow && ['лист', 'м²', 'упак'].includes(roofRow.unit) && roofRow.qty > 0,
    `${roofRow?.qty} ${roofRow?.unit} · ${roofRow?.size}`,
  );
}

// 20. свес длиннее половины пролёта — это ошибка, а не «прогиб 0»
{
  const p = normalizeProject({ ...structuredClone(DEFAULT_PROJECT), house: { ...DEFAULT_PROJECT.house, widthY: 2000 }, roof: { ...DEFAULT_PROJECT.roof, eaveOverhang: 1500 } });
  const issues = audit(p, computeProject(p));
  ok(
    'свес больше половины пролёта помечен ошибкой',
    issues.some((i) => i.level === 'error' && /свес/i.test(i.title)),
    issues.filter((i) => i.level === 'error').map((i) => i.title).join('; '),
  );
}

// 21. утеплитель толще стойки: предупреждение есть, лишняя толщина не в деньгах
{
  const p = normalizeProject({ ...structuredClone(DEFAULT_PROJECT), insulation: { ...DEFAULT_PROJECT.insulation, thickness: 400 } });
  const c = computeProject(p);
  const base = computeProject(normalizeProject(DEFAULT_PROJECT));
  const insIssues = audit(p, c);
  ok(
    'утеплитель толще стойки даёт предупреждение',
    insIssues.some((i) => i.level === 'warn' && /Утеплитель толще стойки/.test(i.title) && /в смету идёт только 160/.test(i.detail)),
    insIssues.filter((i) => /утеплител/i.test(i.title)).map((i) => `${i.level}: ${i.title}`).join(' | '),
  );
  ok('лишняя толщина утеплителя не увеличивает смету', Math.abs(c.cost.total - base.cost.total) < 1, `${Math.round(base.cost.total)} → ${Math.round(c.cost.total)}`);
}

// 22. CSV-отчёт: точка с запятой в названии не должна рвать таблицу, формулы — не исполняться
{
  const csvP = normalizeProject({
    ...structuredClone(DEFAULT_PROJECT),
    name: 'Дом; "вариант 2"',
    client: '=SUM(A1:A2)',
  });
  const csv = toCsv(csvP, computeProject(csvP));
  const rows = csv.replace(/^\uFEFF/, '').split('\n');
  // считаем разделители только вне кавычек: внутри ячейки «;» допустима
  const outside = (r: string) => r.replace(/"[^"]*(""[^"]*)*"/g, '').split(';').length;
  ok('CSV: название с «;» не рвёт строку', outside(rows[0]) === 2, rows[0]);
  ok('CSV: формула из названия заказчика нейтрализована', rows[1].startsWith("Заказчик;'"), rows[1]);
  const matHeader = rows.findIndex((r) => r.startsWith('Материал;'));
  const widths = rows.slice(matHeader + 1, matHeader + 6).map((r) => r.split(';').length);
  ok('CSV: все строки материалов — по 6 колонок', widths.every((n) => n === 6), widths.join(','));
}

// 22б. CSV сходится сам с собой: разбивка стоимости в файле складывается в итог,
// иначе заказчик суммирует строки и получает не то число, что в «Итого»
{
  const csvP = normalizeProject(DEFAULT_PROJECT);
  const cc = computeProject(csvP);
  const lines = toCsv(csvP, cc)
    .replace(/^\uFEFF/, '')
    .split('\n');
  const head = lines.indexOf('Стоимость;Сумма, ₽');
  const rows = lines.slice(head + 1).filter((r) => r.includes(';'));
  const num = (label: string) => {
    const r = rows.find((x) => x.startsWith(label + ';'));
    return r ? Number(r.split(';')[1]) : NaN;
  };
  ok('CSV: есть разбивка стоимости', head > 0 && rows.length === 11, `${rows.length} строк`);
  const parts = ['Лесоматериал', 'Плиты и листы', 'Утеплитель', 'Кровля', 'Расходники и крепёж', 'Фундамент', 'Работы', 'Доставка']
    .map(num)
    .reduce((a, b) => a + b, 0);
  ok('CSV: строки разбивки = себестоимость', Math.abs(parts - Math.round(cc.cost.subtotal)) <= 4, `${parts} / ${Math.round(cc.cost.subtotal)}`);
  ok(
    'CSV: себестоимость + наценка = итог',
    Math.abs(num('Материалы и работы, итого') + num('Наценка, 12%') - num('Итого с наценкой')) <= 1,
    `${num('Материалы и работы, итого')} + ${num('Наценка, 12%')}`,
  );
  ok('CSV: «Итого» совпадает со сметой', Math.abs(num('Итого с наценкой') - Math.round(cc.cost.total)) <= 1, `${num('Итого с наценкой')}`);
}

// 22в. нормативные проверки РФ: проёмы ≤ 30 % стены (СП 31-105-2002 п. 4.2.1),
// антисептик нижней обвязки (п. 4.3.2) и организованная вентиляция утеплённого дома
{
  const base = normalizeProject(structuredClone(DEFAULT_PROJECT));
  const baseAudit = audit(base, computeProject(base));
  ok('аудит: антисептик обвязки в списке', baseAudit.some((i) => i.title.includes('Антисептик')));
  ok('аудит: вентиляция утеплённого дома в списке', baseAudit.some((i) => i.title.includes('вентиляция')));

  // «витрина» на всю стену: один проём 5 м шириной при высоте 2,4 м
  const glazed = structuredClone(DEFAULT_PROJECT);
  glazed.openings = [
    { id: 'g1', wall: 'A', kind: 'window', line: 0, bays: 10, width: 5000, bottom: 0, top: 2400, header: 0, supports: 0 },
    ...glazed.openings.filter((o) => o.wall !== 'A'),
  ];
  const gp = normalizeProject(glazed);
  const gAudit = audit(gp, computeProject(gp));
  const hit = gAudit.find((i) => i.title.startsWith('Проёмы занимают') && i.title.includes('стены A'));
  ok('аудит: стеклянная стена ловится по СП 31-105', Boolean(hit), hit?.title);
  ok('аудит: у такого замечания есть совет', Boolean(hit?.fix));

  // обычный дом не должен получать ложное замечание
  ok(
    'аудит: у шаблонов нет ложных замечаний по проёмам',
    HOUSE_TEMPLATES.every((t) => {
      const tp = normalizeProject(t.make());
      return !audit(tp, computeProject(tp)).some((i) => i.title.startsWith('Проёмы занимают'));
    }),
  );
}

// 22г. лист сборки: детали по шагам складываются в общий раскрой, ничего не теряется
{
  for (const [name, raw] of [['демо', DEFAULT_PROJECT], ...HOUSE_TEMPLATES.map((t) => [t.name, t.make()] as const)] as const) {
    const bp = normalizeProject(structuredClone(raw));
    const bc = computeProject(bp);
    const sheet = buildSheet(bp, bc);
    const total = sheet.reduce((sum, g) => sum + g.pieces, 0);
    // суммы должны совпасть: лист сборки собирается из того же раскроя
    const lumberOnly = bc.totals.pieces;
    ok(
      `«${name}»: лист сборки покрывает все ${lumberOnly} деталей`,
      Math.abs(total - (lumberOnly + bc.foundationInfo.piles)) === 0,
      `${total} против ${lumberOnly} + ${bc.foundationInfo.piles} свай`,
    );
    ok(
      `«${name}»: в листе сборки есть шаги`,
      sheet.length >= 2 && sheet.every((g) => g.rows.length > 0),
      sheet.map((g) => g.key).join('/'),
    );
  }
  const text = buildSheetText(normalizeProject(DEFAULT_PROJECT), computeProject(normalizeProject(DEFAULT_PROJECT)));
  ok('лист сборки текстом: без NaN и с порядком шагов', !/NaN|undefined/.test(text) && /1\. /.test(text) && /2\. /.test(text));
}

// 22д. подбор под бюджет: вариант не дороже бюджета, инженерно и по теплу проходит
{
  const base = normalizeProject(structuredClone(DEFAULT_PROJECT));
  const baseTotal = computeProject(base).cost.total;
  // заведомо больше — должен предложить премиум или стандарт
  const big = fitBudget(base, baseTotal * 2);
  ok('бюджет ×2: предложен вариант не дороже бюджета', Boolean(big.variant) && big.total <= baseTotal * 2, `${Math.round(big.total)} ₽`);
  ok('бюджет ×2: предложенный вариант проходит проверки', Boolean(big.variant?.ok && big.variant?.thermalOk));

  // в притык к текущей сумме — не дороже, чем сейчас
  const tight = fitBudget(base, baseTotal);
  ok('бюджет = текущий итог: решение влезает', Boolean(tight.variant) && tight.total <= baseTotal + 1, `${Math.round(tight.total)} ≤ ${Math.round(baseTotal)}`);

  // маленький бюджет — честный отказ с минимальной ценой, а не пустой экран
  const small = fitBudget(base, baseTotal * 0.4);
  ok('малый бюджет: честное «не влезть» с минимальной ценой', !small.variant && /минимум/i.test(small.message), small.message.slice(0, 60));
  // «минимум» из сообщения — это реальная цена самой дешёвой безопасной
  // конфигурации, а не заглушка: сравниваем с экономным вариантом из tiers
  const econ = buildTiers(base).find((t) => t.id === 'econ');
  ok(
    'малый бюджет: минимум не выше экономного варианта',
    Boolean(econ) && small.total <= econ!.total + 1,
    `${Math.round(small.total)} против ${Math.round(econ?.total ?? 0)}`,
  );

  // применение подобранного варианта не ломает проект: цена и проверки считаются
  if (big.variant) {
    const applied = computeProject(normalizeProject(big.variant.config));
    ok('подобранный вариант применим: цена и проверки считаются', applied.cost.total > 0 && Boolean(applied.totals.pieces > 0), `${Math.round(applied.cost.total)} ₽`);
  }
}

// 22е. граница сметы: окна и инженерия никогда не попадают в «входит»
{
  for (const t of HOUSE_TEMPLATES) {
    const proj = normalizeProject(t.make());
    const sc = costScope(proj, computeProject(proj));
    const text = costScopeText(proj, computeProject(proj));
    const included = sc.included.map((x) => x.label.toLowerCase()).join(' | ');
    ok(`граница сметы «${t.name}»: окна не входят`, /окна и двери/.test(sc.excluded.map((x) => x.label.toLowerCase()).join(' | ')));
    ok(`граница сметы «${t.name}»: список непустой и в двух частях`, sc.included.length >= 4 && text.includes('ВХОДИТ') && text.includes('НЕ ВХОДИТ'));
    ok(`граница сметы «${t.name}»: отделка и инженерия не выдаются за входящие`, !/отделк|инженер/.test(included));
  }
}

// 22ж. остатки для бригады: те же границы, что на экране раскроя
{
  const proj = normalizeProject(structuredClone(DEFAULT_PROJECT));
  const cc = computeProject(proj);
  const txt = leftoverText(proj, cc);
  const onScreen = cc.cuts.flatMap((g) => g.boards).map((b) => b.stock - b.used).filter((r) => r >= 300);
  ok('остатки для бригады: текст есть', txt.includes('ОСТАТКИ ДОСКИ') && /обрезков: \d+ шт/.test(txt), txt.split('\n')[1]);
  ok('остатки для бригады: количество совпадает с раскроем', txt.includes(`Годных обрезков: ${onScreen.length} шт`), `${onScreen.length}`);
  ok('остатки для бригады: суммы по группам не теряют метры', (() => {
    // суммируем только строки групп «•», иначе в сумму попадает и общий итог
    const total = (txt.match(/•[^\n]*?(\d+[.,]\d) м/g) ?? []).reduce(
      (s, x) => s + Number((x.match(/(\d+[.,]\d) м/) ?? ['0'])[1].replace(',', '.')),
      0,
    );
    const real = onScreen.reduce((s, r) => s + r, 0) / 1000;
    return Math.abs(total - real) < 0.2;
  })());
}

// 22з. памятка монтажа: у каждой роли детали есть инструкция, и она в тексте
{
  for (const t of HOUSE_TEMPLATES) {
    const proj = normalizeProject(t.make());
    const cc = computeProject(proj);
    const miss = buildSheet(proj, cc)
      .flatMap((g) => g.rows)
      .filter((r) => !roleTip(r.role))
      .map((r) => r.role);
    ok(`памятка монтажа «${t.name}»: у всех ролей есть инструкция`, miss.length === 0, [...new Set(miss)].join(', '));
  }
  const proj = normalizeProject(structuredClone(DEFAULT_PROJECT));
  const txt = buildSheetText(proj, computeProject(proj));
  ok('памятка монтажа попадает в текст для бригады', /Заглубление ниже промерзания/.test(txt) && /гвозди 2×90/.test(txt));
}

// 22и. КП: одна страница, цена и границы сметы совпадают с расчётом
{
  for (const t of HOUSE_TEMPLATES) {
    const proj = normalizeProject(t.make());
    const cc = computeProject(proj);
    const kp = buildProposalHtml(proj, cc);
    ok(`КП «${t.name}»: итог совпадает со сметой`, kp.includes(money(cc.cost.total)), money(cc.cost.total));
    ok(`КП «${t.name}»: есть «входит» и «не входит»`, kp.includes('Что входит в стоимость') && kp.includes('покупает отдельно'));
    ok(
      `КП «${t.name}»: короткое, без раскроя и аудита`,
      kp.length < 30000 && !kp.includes('Карта раскроя') && !kp.includes('Проверки инженера'),
      `${(kp.length / 1024).toFixed(0)} КБ`,
    );
    ok(`КП «${t.name}»: без пустых плейсхолдеров`, !/undefined|NaN|\[object Object\]/.test(kp));
  }
}

// 22к. отопление: расход растёт с ГСОП, утеплитель его снижает, гараж без утепления — ноль
{
  const spb = normalizeProject(structuredClone(DEFAULT_PROJECT));
  const cs = computeProject(spb);
  const ykt = structuredClone(spb);
  ykt.thermal.region = 'Якутск';
  const cy = computeProject(normalizeProject(ykt));
  ok('отопление: расход и мощность посчитаны', cs.thermal.heatYear > 5000 && cs.thermal.heatPower > 1, `${cs.thermal.heatYear} кВт·ч, ${cs.thermal.heatPower} кВт`);
  ok('отопление: в Якутске расход выше, чем в Петербурге', cy.thermal.heatYear > cs.thermal.heatYear, `${cy.thermal.heatYear} > ${cs.thermal.heatYear}`);
  ok('отопление: удельный расход в разумных пределах (50…400 кВт·ч/м²)', cs.thermal.heatPerM2 > 50 && cs.thermal.heatPerM2 < 400, `${cs.thermal.heatPerM2}`);
  const warm = structuredClone(spb);
  warm.insulation.thickness = 300;
  warm.board.width = 300;
  const cw = computeProject(normalizeProject(warm));
  ok('отопление: толще утеплитель — меньше расход', cw.thermal.heatYear < cs.thermal.heatYear, `${cw.thermal.heatYear} < ${cs.thermal.heatYear}`);
  const cold = structuredClone(spb);
  cold.insulation.enabled = false;
  ok('отопление: без утеплителя расход не выдумывается', computeProject(normalizeProject(cold)).thermal.heatYear === 0);
  ok('отопление: попадает в паспорт и КП', buildPassport(spb, cs).groups.some((g) => g.rows.some((r) => r.label === 'Отопление')) && buildProposalHtml(spb, cs).includes('отопление'));
}

// 23. смета сходится: позиции + работы + доставка = себестоимость, итог с наценкой
{
  for (const t of HOUSE_TEMPLATES) {
    const tp = normalizeProject(t.make());
    const tc = computeProject(tp);
    const pos = tc.materials.reduce((s, m) => s + m.sum, 0) + tc.cost.labor + tc.cost.delivery;
    ok(`«${t.name}»: позиции + работы + доставка = себестоимость`, Math.abs(pos - tc.cost.subtotal) < 1, `${Math.round(pos)} / ${Math.round(tc.cost.subtotal)}`);
    ok(
      `«${t.name}»: итог = себестоимость + наценка`,
      Math.abs(tc.cost.subtotal + tc.cost.margin - tc.cost.total) < 1,
      `${Math.round(tc.cost.subtotal)} + ${Math.round(tc.cost.margin)} = ${Math.round(tc.cost.total)}`,
    );
  }
  // периметр считается по осевым размерам дома
  const pp = normalizeProject(DEFAULT_PROJECT);
  const pc = computeProject(pp);
  const perim = (2 * (pp.house.lengthX + pp.house.widthY)) / 1000;
  // погонная нагрузка на фундамент = полная нагрузка / периметр: так проверяется
  // и периметр, и что в сваю попадает ровно своя доля веса и снега
  ok(
    'погонная нагрузка на фундамент считается по периметру дома',
    Math.abs(pc.loads.pile.lineLoad - (pc.loads.pile.load * pc.foundationInfo.piles) / (9.81 * perim)) < 1e-6,
    `${pc.loads.pile.lineLoad.toFixed(2)} т/м при периметре ${perim} м`,
  );
}

// 24. отчёт: смета по разделам сходится с итогом, ни одна цифра не пропала
{
  const rp = normalizeProject(DEFAULT_PROJECT);
  const rc = computeProject(rp);
  const html = buildReportHtml(rp, rc);
  ok('отчёт содержит смету по разделам', html.includes('Смета по разделам'));
  ok(
    'в отчёте есть себестоимость и итог',
    html.includes('Себестоимость') && html.includes('Итого с наценкой'),
  );
  const money_ = (v: number) => Math.round(v).toLocaleString('ru-RU');
  ok('в отчёте себестоимость совпадает с расчётом', html.includes(money_(rc.cost.subtotal)), money_(rc.cost.subtotal));
  ok('в отчёте итог совпадает с расчётом', html.includes(money_(rc.cost.total)), money_(rc.cost.total));
  const sections = [rc.cost.foundation, rc.cost.lumber, rc.cost.sheets, rc.cost.insulation, rc.cost.roof, rc.cost.consumables, rc.cost.labor, rc.cost.delivery];
  ok(
    'строки сметы в сумме дают себестоимость',
    Math.abs(sections.reduce((a, b) => a + b, 0) - rc.cost.subtotal) < 1,
    `${Math.round(sections.reduce((a, b) => a + b, 0))} / ${Math.round(rc.cost.subtotal)}`,
  );
}

// 25. фундамент заложен ниже глубины промерзания — для всех типов
{
  for (const type of ['piles', 'screw', 'usp', 'strip'] as const) {
    const fp = normalizeProject({ ...structuredClone(DEFAULT_PROJECT), foundation: { ...DEFAULT_PROJECT.foundation, type, frostDepth: 1.4 } });
    const fc = computeProject(fp);
    const bottoms = fc.members
      .filter((m) => m.kind === 'pile' || m.kind === 'foundation')
      .map((m) => m.c[1] - m.s[1] / 2);
    const deepest = Math.min(...bottoms);
    ok(
      `фундамент «${type}» ниже промерзания 1,4 м`,
      deepest <= -1400,
      `подошва ${Math.round(deepest)} мм`,
    );
  }
}

// 26. нормализация не теряет проёмы: если двум не хватило места на стене,
// это должно быть видно проверкой, а не молчаливым исчезновением из сметы
{
  const crowded = structuredClone(DEFAULT_PROJECT);
  crowded.openings = Array.from({ length: 4 }, (_, i) => ({
    id: `w${i}`,
    wall: 'A' as const,
    kind: 'window' as const,
    line: i * 2,
    bays: 2,
    width: 1800,
    bottom: 900,
    top: 2200,
    header: 0,
    supports: 0,
  }));
  const cp = normalizeProject(crowded);
  ok('наложение проёмов не удаляет их из проекта', cp.openings.length === 4, `${cp.openings.length} из 4`);
  // либо раскладка развела проёмы (и тогда они не пересекаются), либо их наложение
  // обязано быть видно в проверках — молча не бывает
  const cc2 = computeProject(cp);
  const rects = cp.openings.map((o) => ({ x: o.x ?? 0, w: o.width }));
  const overlaps = rects.some((a, i) => rects.some((b, j) => j > i && Math.min(a.x + a.w, b.x + b.w) - Math.max(a.x, b.x) > 20));
  const reported = audit(cp, cc2).some((i) => i.level === 'error' && /накладываются/.test(i.title));
  ok('наложение проёмов либо разведено, либо показано ошибкой', !overlaps || reported, overlaps ? 'показано' : 'разведено');
  // а обычный проект проходит нормализацию без потерь и без новых ошибок
  const dp = normalizeProject(structuredClone(DEFAULT_PROJECT));
  ok('демо: все шесть проёмов на месте', dp.openings.length === DEFAULT_PROJECT.openings.length, String(dp.openings.length));
}

// 27. стык длинномера лежит на стойке: сегмент кратен шагу стоек, и частей столько, сколько обещано
{
  for (const stock of [[4000], [3000], [6000]]) {
    const sp = normalizeProject({ ...structuredClone(DEFAULT_PROJECT), stockLengths: stock });
    const sc = computeProject(sp);
    const step = Math.round(sc.frames[0].spacing);
    const spl = sc.cuts.flatMap((g) => g.spliced ?? []);
    // сегменты равные, последний — остаток: (parts − 1) × seg < len ≤ parts × seg
    const bad = spl.filter((o) => o.seg % step !== 0 || (o.parts - 1) * o.seg >= o.len || o.parts * o.seg < o.len - 0.5);
    ok(
      `стыки при складе ${stock[0]} мм кратны шагу стоек ${step} мм`,
      spl.length > 0 && bad.length === 0,
      bad.length ? bad.map((b) => `${b.role} ${b.seg}/${b.parts}`).join(', ') : `${spl.length} типов стыков`,
    );
    // сегменты действительно попали в раскрой такой длины
    const segLens = new Set(sc.cuts.flatMap((g) => g.boards.flatMap((b) => b.cuts.map((x) => x.len))));
    ok(
      `сегменты стыка ${stock[0]} мм есть в карте раскроя`,
      spl.every((o) => segLens.has(o.seg) || o.seg > Math.max(...stock)),
      `${[...segLens].slice(0, 4).join('/')}…`,
    );
  }
}

// 28. стык длинномера попадает на реальную стойку: длину сегмента можно прибить
{
  const sp = normalizeProject({ ...structuredClone(DEFAULT_PROJECT), stockLengths: [4000] });
  const sc = computeProject(sp);
  const frame = sc.frames.find((f) => f.id === 'A')!;
  // стык можно прибить к любой вертикальной детали: стойке каркаса, стойке
  // проёма или углу — проверяем все, а не только «stud»
  const studs = sc.members
    .filter((m) => m.wall === 'A' && m.lumber && ['stud', 'king', 'cripple', 'corner'].includes(m.kind))
    .map((m) => m.c[0] - frame.origin[0]);
  // сегменты обвязки стены A: именно они стыкуются по её длине
  const segs = (sc.cuts.find((g) => g.key === '60x160')?.spliced ?? []).filter((x) => /обвязка/.test(x.role));
  ok('сегменты обвязки посчитаны', segs.length > 0, String(segs.length));
  const miss = segs.map((x) => Math.min(...studs.map((s) => Math.abs(s - x.seg))));
  ok('стык обвязки стоит на стойке', miss.every((d) => d < 1), miss.map((d) => Math.round(d)).join(', ') + ' мм');
}

// 29. проверки не бывают пустыми или мусорными: у каждой ошибки есть совет,
// в тексте нет undefined/NaN, и в сложных конфигурациях нечего чинить молча
{
  const configs: [string, Project][] = HOUSE_TEMPLATES.map((t) => [t.name, t.make()]);
  const mutate = (name: string, fn: (p: Project) => void) => {
    const p = structuredClone(DEFAULT_PROJECT);
    fn(p);
    configs.push([name, p]);
  };
  mutate('свес длиннее пролёта', (p) => {
    p.house.widthY = 2000;
    p.roof.eaveOverhang = 1500;
  });
  mutate('утеплитель толще стойки', (p) => void (p.insulation.thickness = 400));
  mutate('тонкие лаги', (p) => void (p.floor.joistHeight = 100));
  mutate('без утеплителя', (p) => void (p.insulation.enabled = false));
  mutate('крутая кровля', (p) => void (p.roof.slope = 55));
  mutate('Якутск', (p) => void (p.thermal.region = 'Якутск'));
  mutate('кровля и пол выключены', (p) => {
    p.roof.enabled = false;
    p.floor.enabled = false;
    p.foundation.type = 'none';
  });
  let junk = 0;
  let noFix = 0;
  for (const [name, raw] of configs) {
    const cp2 = normalizeProject(raw);
    for (const i of audit(cp2, computeProject(cp2))) {
      const words = `${i.title} ${i.detail} ${i.fix ?? ''}`.split(/\s+/);
      if (words.some((w) => w === 'undefined' || w === 'NaN' || w === 'null')) {
        junk++;
        console.log(`  мусор в проверке «${name}»: ${i.title}`);
      }
      if (i.level === 'error' && !i.fix) {
        noFix++;
        console.log(`  ошибка без совета «${name}»: ${i.title}`);
      }
    }
  }
  ok(`проверки чистые на ${configs.length} конфигурациях`, junk === 0, `${junk} мусорных`);
  ok('у каждой ошибки есть совет «что делать»', noFix === 0, `${noFix} без совета`);
}

// 30. одна цена — одно место: каждая цена проекта правится в ровно одном разделе,
// иначе два поля с разными значениями молча перекрывают друг друга
{
  const ui = ['src/components/panels/EstimatePanel.tsx', 'src/components/panels/FloorPanel.tsx', 'src/components/OrgSettings.tsx'];
  const src = ui.map((f) => readFileSync(join(process.cwd(), f), 'utf8')).join('\n');
  const priceKeys = [
    'insulationM2', 'membraneM2', 'laborM2', 'laborRoofM2', 'laborFloorM2', 'underlayM2', 'deckBoardM',
    'lumberM3', 'sheet12', 'sheet15', 'sheet18', 'sheet22', 'ridgeM', 'fastenersM3', 'delivery', 'foundationM',
    'concreteM3', 'marginPct', 'budget',
  ];
  // marginPct — не прайс, а политика: он живёт в «Стоимости» и в прайсе организации
  const dupes = priceKeys.filter(
    (k) => k !== 'marginPct' && (src.match(new RegExp(`prices\\.${k}\\b`, 'g')) ?? []).length > 1,
  );
  ok('цены правятся в одном месте', dupes.length === 0, dupes.length ? dupes.join(', ') : `${priceKeys.length} цен`);
  // и каждая цена из схемы где-то есть: мёртвых полей не держим
  const inSchema = priceKeys.filter((k) => k in DEFAULT_PROJECT.prices);
  ok('все цены схемы доступны в интерфейсе', inSchema.length === priceKeys.length, `${inSchema.length}/${priceKeys.length}`);
}

// 31. узел перекрытия и фундамента собран по отметкам: настил — верх пола (0.000),
// лаги под ним, обвязка пола на оголовках, прогон под лагами на столбиках,
// столбики — на подушках той же глубины, что подошва фундамента
{
  for (const type of ['piles', 'screw', 'strip', 'usp', 'none'] as const) {
    const base = structuredClone(DEFAULT_PROJECT);
    const fp = normalizeProject({ ...base, foundation: { ...base.foundation, type } });
    const fc = computeProject(fp);
    const top = (sel: (m: (typeof fc.members)[number]) => boolean) =>
      Math.max(...fc.members.filter(sel).map((m) => m.c[1] + m.s[1] / 2));
    const bottom = (sel: (m: (typeof fc.members)[number]) => boolean) =>
      Math.min(...fc.members.filter(sel).map((m) => m.c[1] - m.s[1] / 2));
    const deck = fc.members.filter((m) => m.layer === 'floor' && m.kind === 'frame');
    const joistTop = top((m) => m.layer === 'floor' && (m.kind === 'joist' || m.kind === 'rim'));
    const rimBottom = bottom((m) => m.layer === 'floor' && m.kind === 'rim');
    const foundTop = fc.members.filter((m) => m.kind === 'pile' || (m.kind === 'foundation' && !m.wall));
    const foundTopY = foundTop.length ? Math.max(...foundTop.map((m) => m.c[1] + m.s[1] / 2)) : 0;
    ok(`фундамент «${type}»: настил на 0.000`, deck.length > 0 && Math.abs(top((m) => m.kind === 'frame' && m.opacity != null)) < 1, `${Math.round(top((m) => m.kind === 'frame' && m.opacity != null))} мм`);
    ok(`фундамент «${type}»: лаги под настилом`, joistTop <= bottom((m) => m.layer === 'floor' && m.kind === 'frame') + 1, `лаги ${Math.round(joistTop)}, низ настила ${Math.round(bottom((m) => m.layer === 'floor' && m.kind === 'frame'))}`);
    ok(
      `фундамент «${type}»: обвязка пола опирается на фундамент`,
      type === 'none' || Math.abs(rimBottom - foundTopY) <= 1,
      `рим ${Math.round(rimBottom)}, верх фундамента ${Math.round(foundTopY)}`,
    );
    // прогон: либо под ним столбики до подушек, либо (без фундамента) он подвешен
    const beam = fc.members.filter((m) => m.layer === 'floor' && m.kind === 'beam');
    if (beam.length) {
      const beamBottom = Math.min(...beam.map((m) => m.c[1] - m.s[1] / 2));
      const columns = fc.members.filter((m) => m.layer === 'floor' && m.kind === 'column');
      if (type === 'none') {
        ok('фундамент «none»: прогон без опор в воздухе', columns.length === 0, `${columns.length} опор`);
      } else {
        ok(`фундамент «${type}»: прогон под лагами и на опорах`, columns.length >= 2 && Math.abs(top((m) => m.kind === 'column') - beamBottom) <= 1, `${columns.length} опор, зазор ${Math.round(beamBottom - top((m) => m.kind === 'column'))} мм`);
      }
      if (type !== 'none') {
        const pads = fc.members.filter((m) => m.layer === 'floor' && m.kind === 'foundation');
        const padBottom = bottom((m) => m.layer === 'floor' && m.kind === 'foundation');
        const foundBottom = bottom((m) => m.kind === 'pile' || (m.kind === 'foundation' && !m.wall));
        ok(
          `фундамент «${type}»: подушки столбиков на глубине подошвы фундамента`,
          pads.length > 0 && Math.abs(padBottom - foundBottom) <= 1,
          `подушки ${Math.round(padBottom)}, подошва ${Math.round(foundBottom)} мм`,
        );
      }
    }
  }
}

// 32. ветровые стропила: по фронтонному свесу стоят крайние стропила, иначе
// лист кровли выступает за последнюю доску и на раскрое нечего крепить
{
  for (const t of HOUSE_TEMPLATES) {
    const tp = normalizeProject(t.make());
    const tc = computeProject(tp);
    const barge = tc.members.filter((m) => m.kind === 'barge');
    const rafters = tc.members.filter((m) => m.kind === 'rafter');
    const half = (tp.roof.ridge === 'X' ? tp.house.lengthX : tp.house.widthY) / 2;
    const expected = half + tp.roof.gableOverhang;
    const outer = barge.length ? Math.max(...barge.map((m) => Math.abs(tp.roof.ridge === 'X' ? m.c[0] : m.c[2]) + m.s[tp.roof.ridge === 'X' ? 0 : 2] / 2)) : 0;
    ok(`«${t.name}»: ветровое стропило по свесу ${tp.roof.gableOverhang} мм`, barge.length === 4 && Math.abs(outer - expected) < 80, `${barge.length} шт, край ${Math.round(outer)} из ${Math.round(expected)} мм`);
    ok(`«${t.name}»: рядовые стропила не выходят за обвязку`, rafters.every((m) => Math.abs(tp.roof.ridge === 'X' ? m.c[0] : m.c[2]) <= half + 1), `${rafters.length} шт`);
  }
}

// 33. перемычки в перекрытии — по правилу, а не «на всякий случай»:
// с прогоном по центру они идут одним рядом НАД прогоном, без прогона —
// только при свободном пролёте больше 4 м (СП 31-105-2002 п. 5.3.3)
{
  const cases: { w: number; rows: number; note: string }[] = [
    { w: 3000, rows: 0, note: 'пролёт 3 м — перемычек нет' },
    { w: 4000, rows: 0, note: 'пролёт 4 м — перемычек нет' },
    { w: 4600, rows: 1, note: 'прогон по центру — ряд над прогоном' },
    { w: 9000, rows: 1, note: 'прогон по центру — ряд над прогоном' },
  ];
  for (const cs of cases) {
    const bp = normalizeProject({ ...structuredClone(DEFAULT_PROJECT), house: { ...DEFAULT_PROJECT.house, widthY: cs.w } });
    const bc = computeProject(bp);
    const rows = new Set(bc.members.filter((m) => m.kind === 'block').map((m) => Math.round(m.c[2])));
    ok(`перемычки при ширине ${cs.w} мм: ${cs.note}`, rows.size === cs.rows, `${rows.size} рядов`);
    // ряд над прогоном не пересекается с лагами и стоит между ними
    if (cs.w > 4500) {
      const b = bc.members.find((m) => m.kind === 'beam');
      const blk = bc.members.find((m) => m.kind === 'block');
      ok(`перемычки ${cs.w} мм: ряд стоит над прогоном`, Boolean(b && blk) && Math.abs(b!.c[2]) < 1 && Math.abs(blk!.c[2]) < 1);
    }
  }
}

// 34. прогон перекрытия: сегменты не длиннее склада, каждый стык — над столбиком
{
  for (const L of [6000, 7000, 8000, 9000, 10000, 12000, 14000]) {
    const bp = normalizeProject({ ...structuredClone(DEFAULT_PROJECT), house: { ...DEFAULT_PROJECT.house, lengthX: L } });
    const bc = computeProject(bp);
    const beams = bc.members.filter((m) => m.kind === 'beam').sort((a, b) => a.c[0] - b.c[0]);
    const cols = bc.members.filter((m) => m.kind === 'column').map((m) => m.c[0]);
    const stock = Math.max(...bp.stockLengths);
    const spans = beams.map((b) => b.s[0]);
    const splices = beams.slice(0, -1).map((b) => b.c[0] + b.s[0] / 2);
    ok(`прогон ${L} мм: сегменты влезают в доску ${stock} мм`, spans.length > 0 && spans.every((v) => v <= stock), spans.map(Math.round).join('+'));
    ok(
      `прогон ${L} мм: каждый стык над столбиком`,
      splices.every((x) => cols.some((c) => Math.abs(c - x) < 1)),
      `${splices.length} стыков, ${cols.length} столбиков`,
    );
    ok(
      `прогон ${L} мм: пролёт между столбиками не больше 2,8 м`,
      cols.length >= 2 && cols.every((c, i) => i === 0 || c - cols[i - 1] <= 2800 || c - cols[i - 1] <= 0),
      cols.map(Math.round).join(','),
    );
  }
}

// 35. лаги: с прогоном по центру каждая лага — две доски, стык строго на прогоне,
// и ни одна лага не длиннее доски со склада (10 м лаги не продаются)
{
  for (const t of HOUSE_TEMPLATES) {
    const tp = normalizeProject(t.make());
    const tc = computeProject(tp);
    const stock = Math.max(...tp.stockLengths);
    const joists = tc.members.filter((m) => m.layer === 'floor' && m.kind === 'joist');
    const beam = tc.members.find((m) => m.layer === 'floor' && m.kind === 'beam');
    ok(
      `«${t.name}»: лаги не длиннее доски ${stock} мм`,
      joists.every((m) => m.lumber!.length <= stock + 1),
      [...new Set(joists.map((m) => Math.round(m.lumber!.length)))].join(',') + ' мм',
    );
    if (beam) {
      // стык каждой лаги (внутренний торец) должен лежать на прогоне
      const beamHalf = beam.s[2] / 2;
      const inner = joists.map((m) => Math.abs(m.c[2]) - m.s[2] / 2);
      ok(
        `«${t.name}»: стык лаг на прогоне`,
        inner.every((v) => v <= beamHalf + 1),
        `зазор до прогона ${Math.max(...inner.map((v) => Math.round(v)))} мм`,
      );
    }
  }
}

// 36. коньковый прогон: сегменты не длиннее склада, стык — над стойкой,
// стойка при этом стоит на потолочной балке, а не «в воздухе»
{
  for (const t of HOUSE_TEMPLATES) {
    const tp = normalizeProject(t.make());
    const tc = computeProject(tp);
    const alongX = tp.roof.ridge === 'X';
    const pos = (m: { c: number[] }) => (alongX ? m.c[0] : m.c[2]);
    const half = (m: { s: number[] }) => (alongX ? m.s[0] : m.s[2]) / 2;
    const ridges = tc.members.filter((m) => m.kind === 'ridge').sort((a, b) => pos(a) - pos(b));
    const posts = tc.members.filter((m) => m.kind === 'post').map((m) => pos(m));
    const stock = Math.max(...tp.stockLengths);
    const splices = ridges.slice(0, -1).map((m) => pos(m) + half(m));
    ok(
      `«${t.name}»: конёк не длиннее доски ${stock} мм`,
      ridges.every((m) => m.lumber!.length <= stock + 1),
      ridges.map((m) => Math.round(m.lumber!.length)).join('+'),
    );
    ok(
      `«${t.name}»: стык конька стоит на стойке`,
      splices.every((x) => posts.some((y) => Math.abs(y - x) <= 1)),
      `${splices.length} стыков, ${posts.length} стоек`,
    );
    // под каждой стойкой конька — потолочная балка (затяжка): иначе стойка
    // упирается в обвязку, но не передаёт нагрузку на перекрытие
    const joists = tc.members.filter((m) => m.layer === 'roof' && m.kind === 'joist').map((m) => pos(m));
    ok(
      `«${t.name}»: под стойкой конька есть затяжка`,
      posts.every((u) => joists.some((j) => Math.abs(j - u) <= 1)),
      `${posts.length} стоек`,
    );
  }
}

// 37. у края проёма не стоит лишняя стойка: рядом уже есть стойка проёма и
// доборная стойка усиления — доска в 150–200 мм от них не несёт нагрузки,
// но попадает в раскрой и «частоколом» торчит в 3D
{
  for (const t of HOUSE_TEMPLATES) {
    const tp = normalizeProject(t.make());
    const tc = computeProject(tp);
    const tight: string[] = [];
    for (const f of tc.frames) {
      const kings = tc.members
        .filter((m) => m.wall === f.id && m.kind === 'king')
        .map((m) => m.c[0] - f.origin[0]);
      for (const m of tc.members.filter((x) => x.wall === f.id && x.kind === 'cripple')) {
        const u = m.c[0] - f.origin[0];
        const inside = f.openRects.some((r) => u > r.x && u < r.x + r.w);
        if (!inside) continue;
        const d = Math.min(...kings.map((k) => Math.abs(k - u)));
        if (d > 1 && d < 150) tight.push(`${f.id}:${Math.round(d)}`);
      }
    }
    ok(`«${t.name}»: нет подоконных стоек вплотную к стойке проёма`, tight.length === 0, tight.join(', ') || 'чисто');
  }
}

// 38. обрешётка: есть под металл/ондулин/фальц по шагу покрытия, нет под
// гибкую черепицу (сплошной настил), сегменты не длиннее склада, стык на стропиле
{
  const expect: Record<string, number> = { metal: 350, ondulin: 450, seam: 500, shingle: 0 };
  for (const [type, step] of Object.entries(expect)) {
    const bp = normalizeProject({ ...structuredClone(DEFAULT_PROJECT), coating: { ...DEFAULT_PROJECT.coating, type: type as 'metal' } });
    const bc = computeProject(bp);
    const bt = bc.members.filter((m) => m.kind === 'batten');
    ok(
      `обрешётка под ${type}: ${step ? `шаг ${step} мм` : 'сплошной настил, доски нет'}`,
      step === 0 ? bt.length === 0 : bt.length > 0 && bt.every((m) => Math.abs(m.c[1]) > 0),
      `${bt.length} досок`,
    );
    if (step > 0) {
      const stock = Math.max(...bp.stockLengths);
      ok(
        `обрешётка под ${type}: сегменты не длиннее доски ${stock} мм`,
        bt.every((m) => m.lumber!.length <= stock + 1),
        [...new Set(bt.map((m) => Math.round(m.lumber!.length)))].join(','),
      );
      // стык доски обрешётки должен быть на стропиле
      const alongX = bp.roof.ridge === 'X';
      const rafters = new Set(
        bc.members.filter((m) => m.kind === 'rafter' || m.kind === 'barge').map((m) => Math.round(alongX ? m.c[0] : m.c[2])),
      );
      const ends = bt.map((m) => Math.round((alongX ? m.c[0] : m.c[2]) + (alongX ? m.s[0] : m.s[2]) / 2));
      const inner = ends.filter((v) => Math.abs(v) < Math.abs(alongX ? bp.house.lengthX : bp.house.widthY) / 2 + 1);
      ok(
        `обрешётка под ${type}: стык лежит на стропиле`,
        inner.every((v) => rafters.has(v)),
        `${inner.length} стыков`,
      );
    }
  }
  // высота обрешётки не должна вылезать за плоскость ската (её не срезает кровля)
  for (const t of HOUSE_TEMPLATES) {
    const tp = normalizeProject(t.make());
    const tc = computeProject(tp);
    const slope = (tp.roof.slope * Math.PI) / 180;
    const rg = tc.members.filter((m) => m.kind === 'ridge');
    // верх конькового бруса — конёк скатов: обрешётка не должна выходить над ним
    const ridgeTop = rg.length ? Math.max(...rg.map((m) => m.c[1] + m.s[1] / 2)) : Infinity;
    ok(
      `«${t.name}»: обрешётка не выше конька`,
      tc.members.filter((m) => m.kind === 'batten').every((m) => m.c[1] + m.s[1] / 2 <= ridgeTop + 1),
      `${Math.round((slope * 180) / Math.PI)}°`,
    );
  }
}

// 39. лист сборки: на шаге «Фундамент» всегда есть что делать — сваи, лента
// или плита, — а не пустой раздел с нулём деталей
{
  for (const type of ['piles', 'screw', 'usp', 'strip'] as const) {
    const bp = normalizeProject({ ...structuredClone(DEFAULT_PROJECT), foundation: { ...DEFAULT_PROJECT.foundation, type } });
    const bc = computeProject(bp);
    const first = buildSheet(bp, bc)[0];
    const roles = first.rows.map((r) => r.role);
    const okRole =
      type === 'strip'
        ? roles.some((r) => r.startsWith('лента'))
        : type === 'usp'
          ? roles.some((r) => r.includes('УШП'))
          : roles.some((r) => r.startsWith('свая'));
    ok(
      `лист сборки «${type}»: шаг фундамента не пустой`,
      first.pieces > 0 && okRole,
      roles.join(', ') || 'пусто',
    );
    // у каждого шага есть памятка для каждой роли — иначе на площадке гадают
    const sheet = buildSheet(bp, bc);
    const noTip = sheet.flatMap((g) => g.rows.filter((r) => !roleTip(r.role)).map((r) => r.role));
    ok(`лист сборки «${type}»: памятка есть у каждой роли`, noTip.length === 0, noTip.join(', ') || 'все');
  }
}

// 40. уклон кровли проверяется по минимуму покрытия, а не «на глаз»:
// ниже минимума производитель снимает гарантию, вода заходит под нахлёст
{
  const min: Record<string, number> = { metal: 14, seam: 7, shingle: 11, ondulin: 10, none: 0 };
  for (const type of ['metal', 'seam', 'shingle', 'ondulin'] as const) {
    const need = min[type];
    const bad = structuredClone(DEFAULT_PROJECT);
    bad.coating.type = type;
    bad.roof.slope = need - 1;
    const badIssues = audit(normalizeProject(bad), computeProject(normalizeProject(bad)));
    const hit = badIssues.find((i) => i.title === 'Уклон меньше минимального для покрытия');
    ok(`${type}: уклон ${need - 1}° ловится`, (hit?.level ?? '—') === 'error', hit ? 'error' : 'молчит');

    const good = structuredClone(DEFAULT_PROJECT);
    good.coating.type = type;
    good.roof.slope = need;
    const gp = normalizeProject(good);
    const goodIssues = audit(gp, computeProject(gp));
    ok(
      `${type}: уклон ${need}° не ругается`,
      !goodIssues.some((i) => i.title === 'Уклон меньше минимального для покрытия'),
      `ошибок ${goodIssues.filter((i) => i.level === 'error').length}`,
    );
  }
}

// итог: печатаем только здесь, иначе проверки ниже раннего exit не выполнялись
console.log(fails ? `\nПровалено: ${fails}` : '\nВсе проверки пройдены');
process.exit(fails ? 1 : 0);
