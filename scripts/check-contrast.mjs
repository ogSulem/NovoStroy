#!/usr/bin/env node
/**
 * Контраст текста: читаем токены из src/index.css (тёмная тема — :root,
 * светлая — html.light), считаем отношение контраста по WCAG и проверяем,
 * что каждый текстовый цвет читается на всех трёх фонах приложения.
 *
 * Зачем без браузера: скриншоты в CI недоступны, а «серый на тёмном» —
 * самая частая регрессия темы. Порог: 4,5:1 для основного текста (AA).
 */
import { readFileSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const css = readFileSync(join(ROOT, 'src/index.css'), 'utf8');

const block = (selector) => {
  const start = css.indexOf(selector);
  if (start < 0) return '';
  const open = css.indexOf('{', start);
  const close = css.indexOf('}', open);
  return css.slice(open + 1, close);
};
const tokens = (text) => {
  const out = {};
  for (const m of text.matchAll(/--([\w-]+):\s*(#[0-9a-fA-F]{3,8})/g)) out[m[1]] = m[2];
  return out;
};

const dark = tokens(block(':root {'));
const light = tokens(block('html.light {'));

const lum = (hex) => {
  let h = hex.replace('#', '');
  if (h.length === 3) h = [...h].map((c) => c + c).join('');
  const [r, g, b] = [0, 2, 4].map((i) => parseInt(h.slice(i, i + 2), 16) / 255);
  const f = (v) => (v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4);
  return 0.2126 * f(r) + 0.7152 * f(g) + 0.0722 * f(b);
};
const ratio = (a, b) => {
  const [hi, lo] = [lum(a), lum(b)].sort((x, y) => y - x);
  return (hi + 0.05) / (lo + 0.05);
};

let fails = 0;
const ok = (name, cond, extra = '') => {
  console.log(`${cond ? '✓' : '✗'} ${name}${extra ? ` · ${extra}` : ''}`);
  if (!cond) fails++;
};

// --text-mute мелкий вспомогательный текст — тоже требует 4,5:1 (он 11–12px)
const FG = ['text', 'text-dim', 'text-mute', 'accent', 'good', 'warn', 'bad'];
const BG = ['bg', 'panel-solid', 'panel-2'];

for (const [theme, t] of [
  ['тёмная', dark],
  ['светлая', light],
]) {
  ok(`${theme}: токены прочитаны`, Object.keys(t).length >= 14, `${Object.keys(t).length} шт`);
  let worst = { v: 99, name: '' };
  for (const fg of FG) {
    for (const bg of BG) {
      if (!t[fg] || !t[bg]) continue;
      const r = ratio(t[fg], t[bg]);
      if (r < worst.v) worst = { v: r, name: `${fg} на ${bg}` };
    }
  }
  ok(
    `${theme}: весь текст читается (≥ 4,5:1)`,
    worst.v >= 4.5,
    `минимум ${worst.v.toFixed(2)} — ${worst.name}`,
  );
}

console.log(fails ? `\nПровалено: ${fails}` : '\nКонтраст в порядке');
process.exit(fails ? 1 : 0);
