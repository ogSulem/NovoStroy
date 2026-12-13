/**
 * Геометрическая проверка каркаса: ни одна деталь не должна выходить за габарит
 * дома, за плоскость кровли или над стеной. Запускается для всех шаблонов.
 *
 *   node scripts/fitcheck.mjs      (после npm run build — используется dist? нет)
 *
 * Скрипт компилирует src/lib через esbuild и проверяет те же функции, что и
 * приложение, поэтому ловит ошибки геометрии до выкладки.
 */
import { build } from 'esbuild';
import { fileURLToPath } from 'node:url';
import path from 'node:path';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

const entry = `
import { buildFraming, buildRoof, roofGeometry, wallFrames, openingRect, battenSpec } from './src/lib/geometry';
import { HOUSE_TEMPLATES } from './src/lib/templates';
import { wallOutlines, outlineNetArea, polygonArea, gableWalls, roofRise } from './src/lib/shell';

function corners(m) {
  const hs = m.s.map((v) => v / 2);
  const out = [];
  const a = m.rot ? m.rot.angle : 0;
  const [ax, ay, az] = m.rot ? m.rot.axis : [0, 1, 0];
  const len = Math.hypot(ax, ay, az) || 1;
  const ux = ax / len, uy = ay / len, uz = az / len;
  const c = Math.cos(a), s = Math.sin(a);
  for (const sx of [-1, 1]) for (const sy of [-1, 1]) for (const sz of [-1, 1]) {
    const [px, py, pz] = [sx * hs[0], sy * hs[1], sz * hs[2]];
    const dot = ux * px + uy * py + uz * pz;
    const cx = uy * pz - uz * py, cy = uz * px - ux * pz, cz = ux * py - uy * px;
    out.push([
      m.c[0] + px * c + cx * s + ux * dot * (1 - c),
      m.c[1] + py * c + cy * s + uy * dot * (1 - c),
      m.c[2] + pz * c + cz * s + uz * dot * (1 - c),
    ]);
  }
  return out;
}

// 'post' — стойка под коньковый прогон: законно стоит выше обвязки стены
const ROOF_PARTS = ['ridge', 'rafter', 'barge', 'batten', 'roof', 'collar', 'joist', 'post'];
let failed = 0;

for (const t of HOUSE_TEMPLATES) {
  const p = t.make();
  const { members } = buildFraming(p.house, p.board, wallFrames(p.house), p.openings);
  // обрешётка строится так же, как в приложении: по покрытию проекта
  const roof = buildRoof(
    p.house,
    p.roof,
    { stock: Math.max(...p.stockLengths), snap: p.board.spacing },
    battenSpec(p.coating.type),
  );
  const rg = roofGeometry(p.house, p.roof);
  const H = p.house.wallHeight;
  const slope = (p.roof.slope * Math.PI) / 180;
  const top = H + rg.rise;
  // кровля поднята над стропилами на полвысоты доски ПО НОРМАЛИ к скату
  // лист кровли лежит на обрешётке 25 мм: (половина стропила + обрешётка) по
  // нормали к скату, плюс половина листа и зазор
  const lift = (p.roof.rafterHeight / 2 + 25) / Math.cos(slope) + 12 + 6;
  const plane = (x, z) => top + lift / Math.cos(slope) - Math.tan(slope) * (p.roof.ridge === 'X' ? Math.abs(z) : Math.abs(x));
  const wallL = p.house.lengthX / 2 + p.board.width / 2 + 5;
  const wallW = p.house.widthY / 2 + p.board.width / 2 + 5;
  const roofL = p.house.lengthX / 2 + p.roof.gableOverhang + 150;
  const roofW = p.house.widthY / 2 + p.roof.eaveOverhang + 150;
  const issues = [];

  for (const m of [...members, ...roof]) {
    const roofPart = ROOF_PARTS.includes(m.kind);
    const limX = roofPart ? roofL : wallL;
    const limZ = roofPart ? roofW : wallW;
    for (const [x, y, z] of corners(m)) {
      if (Math.abs(x) > limX + 1) issues.push(m.kind + ': X ' + Math.round(x) + ' > ' + Math.round(limX));
      if (Math.abs(z) > limZ + 1) issues.push(m.kind + ': Z ' + Math.round(z) + ' > ' + Math.round(limZ));
      if ((m.kind === 'rafter' || m.kind === 'barge' || m.kind === 'batten') && y > plane(x, z) + 1) issues.push(m.kind + ': Y ' + Math.round(y) + ' над плоскостью ' + Math.round(plane(x, z)));
      if (!m.wall && !roofPart && y > H + 1) issues.push(m.kind + ': Y ' + Math.round(y) + ' выше стены ' + H);
    }
  }

  // --- оболочка дома («Дом»): у каждой стены полный контур и проёмы внутри него.
  // Именно здесь ломалось: у продольных стен не было верхнего левого угла,
  // и вместо прямоугольника получался треугольник — из-под кровли зияла дыра.
  for (const o of wallOutlines(p.house, p.roof, p.openings, openingRect)) {
    const frame = wallFrames(p.house).find((f) => f.id === o.id);
    const gable = gableWalls(p.roof).includes(o.id);
    const rise = roofRise(p.house, p.roof);
    const outer = frame.length * p.house.wallHeight + (gable ? (frame.length * rise) / 2 : 0);
    const hasTopLeft = o.points.some(([x, y]) => x === 0 && y === p.house.wallHeight);
    if (!hasTopLeft) issues.push('оболочка ' + o.id + ': нет верхнего левого угла — стена не прямоугольная');
    if (gable && o.points.length !== 5) issues.push('оболочка ' + o.id + ': фронтон без коньковой точки');
    const area = polygonArea(o.points);
    if (Math.abs(area - outer) > outer * 0.001) {
      issues.push('оболочка ' + o.id + ': площадь ' + Math.round(area) + ' вместо ' + Math.round(outer));
    }
    if (outlineNetArea(o) <= 0) issues.push('оболочка ' + o.id + ': проёмы съели всю стену');
    for (const hole of o.holes) {
      if (hole.x <= 0 || hole.y <= 0 || hole.x + hole.w >= frame.length || hole.y + hole.h >= p.house.wallHeight) {
        issues.push('оболочка ' + o.id + ': проём выходит на контур стены');
      }
    }
  }

  // --- «Каркас»/«Обшивка»: оболочка не должна перекрывать каркас изнутри,
  // и не должно оставаться досок, торчащих выше конька.
  {
    const top = H + rg.rise + p.roof.rafterHeight + 50;
    for (const m of [...members, ...roof]) {
      // сам скат — это кровля: у конька два ската сходятся, их кромки чуть выше конька
      if (m.kind === 'roof') continue;
      for (const [, y] of corners(m)) {
        if (y > top) {
          issues.push('деталь ' + m.kind + ' выше конька на ' + Math.round(y - top) + ' мм');
          break;
        }
      }
    }
  }

  if (issues.length) {
    failed++;
    console.log('✗ ' + t.name + ': ' + issues.slice(0, 3).join(' | ') + (issues.length > 3 ? ' (+' + (issues.length - 3) + ')' : ''));
  } else {
    console.log('✓ ' + t.name + ': ' + members.length + ' деталей, геометрия в габарите');
  }
}

if (failed) {
  console.error('Геометрия: проблем у шаблонов — ' + failed);
  process.exit(1);
}
console.log('Геометрия всех шаблонов в порядке ✓');
`;

const out = await build({
  stdin: { contents: entry, resolveDir: root, loader: 'ts', sourcefile: 'fitcheck.ts' },
  bundle: true,
  format: 'esm',
  platform: 'node',
  write: false,
  logLevel: 'error',
});
const code = out.outputFiles[0].text;
const mod = await import(`data:text/javascript;base64,${Buffer.from(code).toString('base64')}`);
void mod;
