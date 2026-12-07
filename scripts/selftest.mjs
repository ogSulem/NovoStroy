#!/usr/bin/env node
/**
 * Самопроверка сборки и API без внешних инструментов: запускает сервер на свободном порту,
 * проходит регистрацию → проекты → версии → доступ, и печатает отчёт.
 * npm test
 */
import { spawn, spawnSync } from 'node:child_process';
import { mkdtempSync, existsSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const dir = mkdtempSync(join(tmpdir(), 'novostroy-self-'));
const port = 8123 + Math.floor(Math.random() * 200);
const base = `http://127.0.0.1:${port}/api`;

if (!existsSync('server-dist/index.mjs') || !existsSync('dist/index.html')) {
  console.error('✗ Сначала соберите: npm run build && npm run build:server');
  process.exit(1);
}

const child = spawn(process.execPath, ['server-dist/index.mjs'], {
  env: { ...process.env, PORT: String(port), SQLITE_FILE: join(dir, 'test.db'), AUTH_SECRET: 'selftest-secret', DIST_DIR: 'dist' },
  stdio: ['ignore', 'pipe', 'pipe'],
});
child.stdout.on('data', () => {});
child.stderr.on('data', (d) => {
  const s = String(d);
  if (!/ExperimentalWarning|trace-warnings/.test(s)) process.stderr.write(s);
});

let fails = 0;
const section = (name) => console.log(`\n— ${name} —`);
const check = (name, ok, extra = '') => {
  console.log(`${ok ? '✓' : '✗'} ${name}${extra ? ` · ${extra}` : ''}`);
  if (!ok) fails++;
};

async function call(path, opts = {}, cookie = '') {
  const res = await fetch(base + path, {
    ...opts,
    headers: { 'content-type': 'application/json', ...(cookie ? { cookie } : {}), ...(opts.headers ?? {}) },
  });
  const text = await res.text();
  return { status: res.status, data: text ? JSON.parse(text) : {}, cookie: (res.headers.get('set-cookie') ?? '').split(';')[0] };
}

const wait = (ms) => new Promise((r) => setTimeout(r, ms));

section('расчёт и шаблоны');
// инженерные проверки считаются из исходников: смета сходится, шаблоны без ошибок аудита
const calc = spawnSync('npx', ['esbuild', 'scripts/check-calc.ts', '--bundle', '--format=esm', '--platform=node', '--outfile=/tmp/novostroy-calc.mjs', '--log-level=error'], { encoding: 'utf8' });
if (calc.status !== 0) {
  check('сборка проверок расчёта', false, (calc.stderr || '').slice(0, 200));
} else {
  const res = spawnSync(process.execPath, ['/tmp/novostroy-calc.mjs'], { encoding: 'utf8' });
  const lines = (res.stdout || '').trim().split('\n');
  lines.forEach((l) => console.log(l));
  check('инженерные проверки расчёта', res.status === 0, `${lines.filter((l) => l.startsWith('✓')).length} пройдено`);
}

section('сервер и API');
try {
  let health = null;
  for (let i = 0; i < 40; i++) {
    try {
      health = await call('/health');
      if (health.status === 200) break;
    } catch {
      /* ждём старт */
    }
    await wait(150);
  }
  check('сервер поднялся', health?.status === 200, health?.data?.db);
  check('демо-аккаунт создан', (health?.data?.projects ?? 0) >= 1);

  const email = `self${Date.now()}@test.ru`;
  const reg = await call('/auth/register', { method: 'POST', body: JSON.stringify({ email, password: 'password1', name: 'Тест', org: 'Тест-бюро' }) });
  check('регистрация', reg.status === 201, `HTTP ${reg.status}`);
  const cookie = reg.cookie;

  const me = await call('/auth/me', {}, cookie);
  check('сессия читается', me.data?.user?.email === email);
  check('пароль не утекает', !JSON.stringify(me.data).includes('scrypt$'));

  const badLogin = await call('/auth/login', { method: 'POST', body: JSON.stringify({ email, password: 'wrong-pass' }) });
  check('неверный пароль отклонён', badLogin.status === 401);

  const created = await call('/projects', { method: 'POST', body: JSON.stringify({ name: 'Самопроверка', data: { name: 'Дом', house: { lengthX: 9000 } }, total: 100, area: 50 }) }, cookie);
  check('создание проекта', created.status === 201 && !!created.data.id);

  const list = await call('/projects', {}, cookie);
  check('проект в списке', list.data.projects?.some((p) => p.id === created.data.id));

  const saved = await call(`/projects/${created.data.id}`, { method: 'PUT', body: JSON.stringify({ name: 'v2', data: { house: { lengthX: 9500 } }, total: 200, area: 52 }), headers: { 'if-match': '1' } }, cookie);
  check('сохранение с версией', saved.status === 200 && saved.data.rev === 2);

  const conflict = await call(`/projects/${created.data.id}`, { method: 'PUT', body: JSON.stringify({ name: 'stale', data: {} }), headers: { 'if-match': '1' } }, cookie);
  check('конфликт версий = 409', conflict.status === 409);

  const snap = await call(`/projects/${created.data.id}/snapshots`, { method: 'POST', body: JSON.stringify({ label: 'контроль' }) }, cookie);
  const snaps = await call(`/projects/${created.data.id}/snapshots`, {}, cookie);
  check('история версий', snap.status === 201 && snaps.data.snapshots?.length >= 1);

  const share = await call(`/projects/${created.data.id}/share`, { method: 'POST', body: JSON.stringify({ ttlDays: 1 }) }, cookie);
  const shared = await call(`/share/${share.data.token}`);
  check('публичная ссылка без входа', shared.status === 200 && shared.data.name === 'v2');

  const otherUser = await call('/projects');
  check('без сессии доступа нет', otherUser.status === 401);

  const invite = await call('/team/invite', { method: 'POST', body: JSON.stringify({ email: `mate${Date.now()}@test.ru`, password: 'password1', name: 'Напарник' }) }, cookie);
  check('приглашение в команду', invite.status === 201);
  const team = await call('/team', {}, cookie);
  check('команда из 2 человек', team.data.team?.length === 2);

  const settings = await call('/settings', { method: 'PUT', body: JSON.stringify({ settings: { marginPct: 15 } }) }, cookie);
  const readSettings = await call('/settings', {}, cookie);
  check('настройки организации', settings.status === 200 && readSettings.data.settings?.marginPct === 15);

  const health2 = await call('/health');
  check('healthcheck после нагрузки', health2.status === 200);

  const traversal = await fetch(`http://127.0.0.1:${port}/assets/../../../etc/passwd`);
  const traversalBody = await traversal.text();
  check('path traversal не читает файлы системы', !traversalBody.includes('root:'));

  const missing = await fetch(`http://127.0.0.1:${port}/assets/nope.js`);
  check('несуществующий ассет = 404, а не HTML', missing.status === 404);

  // версия сборки: клиент сверяет version.json и обновляется сам, поэтому
  // «залипшая» старая сборка считается ошибкой выкладки
  const version = await fetch(`http://127.0.0.1:${port}/version.json`, { headers: { 'cache-control': 'no-cache' } });
  const vJson = version.ok ? await version.json() : {};
  check('version.json отдаётся', version.ok && typeof vJson.build === 'string', vJson.build ?? '');
  check('version.json не кэшируется', /no-store|no-cache/.test(version.headers.get('cache-control') ?? ''));
  const page = await (await fetch(`http://127.0.0.1:${port}/`)).text();
  check('в index.html проставлен id сборки', page.includes(`content="${vJson.build}"`), vJson.build ?? '');
  check('в html нет незаполненного штампа', !page.includes('__BUILD_ID__'));
  const sw = await (await fetch(`http://127.0.0.1:${port}/sw.js`)).text();
  check('service worker знает id сборки', sw.includes(`'${vJson.build}'`) && sw.includes('novostroy-${BUILD}'));
  check('service worker не кэширует version.json', /version\.json/.test(sw) && !sw.includes('__BUILD_ID__'));
} catch (err) {
  console.error('✗ исключение:', err);
  fails++;
} finally {
  child.kill('SIGTERM');
  await wait(200);
  child.kill('SIGKILL');
}

console.log(fails === 0 ? '\nВсе проверки пройдены ✓' : `\nПровалено проверок: ${fails}`);
process.exit(fails === 0 ? 0 : 1);
