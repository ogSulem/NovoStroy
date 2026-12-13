import { computeProject, DEFAULT_PROJECT, normalizeProject } from './src/lib/calc';
import { wallFrames, openingRect } from './src/lib/geometry';

const p = normalizeProject(structuredClone(DEFAULT_PROJECT));
const c = computeProject(p);
const f = wallFrames(p.house).find((x) => x.id === 'A')!;
const ms = c.members.filter((m) => m.wall === 'A' && m.lumber);
const vert = ms
  .filter((m) => m.s[1] > 150 && m.s[0] <= 70)
  .map((m) => ({ u: Math.round(m.c[0] - f.origin[0]), y0: Math.round(m.c[1] - m.s[1] / 2), y1: Math.round(m.c[1] + m.s[1] / 2), kind: m.kind, th: Math.round(m.s[0]), dep: Math.round(m.s[2]) }))
  .sort((a, b) => a.u - b.u);
console.log('Стена A, вертикальные детали:');
for (const v of vert) console.log(`  u=${String(v.u).padStart(5)} ${v.kind.padEnd(7)} ${v.th}×${v.dep} y ${v.y0}…${v.y1}`);
console.log('\nпроёмы A:');
for (const o of p.openings.filter((o) => o.wall === 'A')) {
  const r = openingRect(o, f);
  console.log(`  ${o.kind} x ${Math.round(r.x)}…${Math.round(r.x + r.w)} z ${Math.round(r.z)}…${Math.round(r.z + r.h)} line=${o.line} bays=${o.bays} supports=${o.supports}`);
}
console.log('\nуглы (все стены, kind=corner):');
for (const m of c.members.filter((m) => m.kind === 'corner')) console.log(`  стена ${m.wall} c=[${m.c.map((v) => Math.round(v)).join(',')}] s=[${m.s.map((v) => Math.round(v)).join(',')}]`);
