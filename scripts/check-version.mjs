// Проверка автообновления версии в изоляции: подменяем window/fetch и смотрим,
// что клиент обновляется только при реальной смене сборки и не входит в цикл.
import { spawnSync } from 'node:child_process';

const build = spawnSync(
  'npx',
  [
    'esbuild',
    'src/lib/version.ts',
    '--bundle',
    '--format=esm',
    '--platform=browser',
    '--outfile=/tmp/novostroy-version.mjs',
    '--log-level=error',
    '--define:__BUILD_ID__="build-a"',
    '--define:import.meta.env.BASE_URL="https://demo.test/NovoStroy/"',
  ],
  { encoding: 'utf8' },
);
if (build.status !== 0) {
  console.log(`✗ сборка проверки версии: ${(build.stderr || '').slice(0, 200)}`);
  process.exit(1);
}

let fails = 0;
const check = (name, ok, extra = '') => {
  console.log(`${ok ? '✓' : '✗'} ${name}${extra ? ` · ${extra}` : ''}`);
  if (!ok) fails++;
};

async function scenario({ server, stored, reloaded, buildId = 'build-a' }) {
  const storage = new Map(Object.entries(stored));
  let replaced = null;
  let reloads = 0;
  const listeners = {};
  globalThis.window = {
    location: { href: 'https://demo.test/NovoStroy/', replace: (u) => { replaced = u; reloads++; } },
    history: { state: null, replaceState: () => {} },
    setTimeout: (fn) => { fn(); return 1; },
    clearTimeout: () => {},
    addEventListener: (k, fn) => { listeners[k] = fn; },
    removeEventListener: () => {},
    localStorage: {
      getItem: (k) => storage.get(k) ?? null,
      setItem: (k, v) => storage.set(k, v),
    },
  };
  globalThis.document = { hidden: false, addEventListener: () => {}, removeEventListener: () => {} };
  globalThis.fetch = async () => ({ ok: true, json: async () => ({ build: server }) });
  Object.defineProperty(globalThis, 'navigator', {
    value: { serviceWorker: { getRegistration: async () => ({ update: async () => {} }) } },
    configurable: true,
    writable: true,
  });
  Object.defineProperty(globalThis, 'localStorage', { value: window.localStorage, configurable: true, writable: true });

  const { startVersionWatch } = await import(`/tmp/novostroy-version.mjs?${Math.random()}`);
  startVersionWatch();
  await new Promise((r) => setTimeout(r, 30));
  return { replaced, reloads, storage, buildId };
}

// 1. первый запуск: просто запоминаем версию, без перезагрузки
{
  const r = await scenario({ server: 'build-a', stored: {} });
  check('первый запуск без перезагрузки', r.reloads === 0 && r.storage.get('novostroy-build') === 'build-a');
}

// 2. версия совпадает: тишина
{
  const r = await scenario({ server: 'build-a', stored: { 'novostroy-build': 'build-a' } });
  check('та же версия — без перезагрузки', r.reloads === 0);
}

// 3. на сервере новая сборка: одна перезагрузка с обходом кэша
{
  const r = await scenario({ server: 'build-b', stored: { 'novostroy-build': 'build-a' } });
  check('новая версия — перезагрузка', r.reloads === 1, String(r.replaced));
  check('адрес обходит кэш CDN', String(r.replaced).includes('_v=build-b'));
}

// 4. уже перезагружались на эту версию — второго круга нет
{
  const r = await scenario({
    server: 'build-b',
    stored: { 'novostroy-build': 'build-b', 'novostroy-reloaded-for': 'build-b' },
  });
  check('нет цикла перезагрузок', r.reloads === 0);
}

process.exit(fails === 0 ? 0 : 1);
