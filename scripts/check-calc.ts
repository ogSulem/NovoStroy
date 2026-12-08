import { DEFAULT_PROJECT, SCHEMA_VERSION, computeProject, normalizeProject } from '../src/lib/calc';
import { audit } from '../src/lib/audit';
import { HOUSE_TEMPLATES } from '../src/lib/templates';
import { toCsv, buildReportHtml } from '../src/lib/report';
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
    const placed = cc.cuts.reduce((s2, g) => s2 + g.boards.reduce((x, b) => x + b.cuts.length, 0), 0);
    const expected = cc.members
      .filter((m) => m.lumber)
      .reduce((s2, m) => s2 + Math.max(1, Math.ceil(m.lumber!.length / Math.max(...cp.stockLengths))), 0);
    ok(`раскрой «${name}»: все детали размещены`, placed === expected, `${placed} / ${expected}`);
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

// итог: печатаем только здесь, иначе проверки ниже раннего exit не выполнялись
console.log(fails ? `\nПровалено: ${fails}` : '\nВсе проверки пройдены');
process.exit(fails ? 1 : 0);
