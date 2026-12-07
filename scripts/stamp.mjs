// Штамп сборки: после vite build проставляет единый идентификатор версии
// в index.html, sw.js и version.json. Приложение само проверяет version.json
// и перезагружается на новой версии — поэтому «?v=N» больше не нужен.
import { createHash } from 'node:crypto';
import { readFileSync, writeFileSync, readdirSync, statSync } from 'node:fs';
import { join } from 'node:path';

const DIST = 'dist';
const PLACEHOLDER = '__BUILD_ID__';

// хэш по содержимому, а не по размерам: правка текста той же длины тоже даёт новый id
function fingerprint(dir, out = []) {
  for (const name of readdirSync(dir).sort()) {
    if (name === 'version.json') continue;
    const p = join(dir, name);
    const st = statSync(p);
    if (st.isDirectory()) fingerprint(p, out);
    else out.push(`${p.replace(`${DIST}/`, '')}:${createHash('sha1').update(readFileSync(p)).digest('hex')}`);
  }
  return out;
}

const hash = createHash('sha1').update(fingerprint(DIST).join('|')).digest('hex').slice(0, 12);

const files = [join(DIST, 'index.html'), join(DIST, 'sw.js')];
for (const f of files) {
  const src = readFileSync(f, 'utf8');
  if (!src.includes(PLACEHOLDER)) continue;
  writeFileSync(f, src.split(PLACEHOLDER).join(hash));
}

writeFileSync(join(DIST, 'version.json'), `${JSON.stringify({ build: hash })}\n`);
console.log(`[build] версия ${hash}`);
