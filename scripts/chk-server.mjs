#!/usr/bin/env node
/**
 * Проверка бэкенда без внешних сервисов: поднимаем собранный сервер на свободном
 * порту с временной SQLite и проходим путь «вход → проект → сохранение →
 * конфликт версий → ссылка для заказчика».
 *
 *   node scripts/chk-server.mjs      (после npm run build:server)
 */
import { spawn } from 'node:child_process';
import { rmSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const PORT = 4400 + Math.floor(Math.random() * 200);
const DB_FILE = join(ROOT, `.tmp-server-${process.pid}.db`);
const BASE = `http://127.0.0.1:${PORT}`;

let fails = 0;
const ok = (name, cond, extra = '') => {
  console.log(`${cond ? '✓' : '✗'} ${name}${extra ? ` · ${extra}` : ''}`);
  if (!cond) fails++;
};

const srv = spawn(process.execPath, [join(ROOT, 'server-dist/index.mjs')], {
  cwd: ROOT,
  env: { ...process.env, PORT: String(PORT), SQLITE_FILE: DB_FILE, AUTH_SECRET: 'selftest-secret', LOG_REQUESTS: '0' },
  stdio: ['ignore', 'pipe', 'pipe'],
});
let log = '';
srv.stdout.on('data', (d) => (log += d));
srv.stderr.on('data', (d) => (log += d));

const waitUp = async () => {
  for (let i = 0; i < 80; i++) {
    try {
      const r = await fetch(`${BASE}/api/health`);
      if (r.ok) return await r.json();
    } catch {
      /* сервер ещё стартует */
    }
    await new Promise((r) => setTimeout(r, 100));
  }
  throw new Error(`сервер не поднялся:\n${log}`);
};

let cookie = '';
const call = async (path, init = {}) => {
  const r = await fetch(`${BASE}${path}`, {
    ...init,
    headers: { 'content-type': 'application/json', ...(cookie ? { cookie } : {}), ...(init.headers) },
  });
  const set = r.headers.get('set-cookie');
  if (set) cookie = set.split(';')[0];
  const text = await r.text();
  let json = null;
  try {
    json = JSON.parse(text);
  } catch {
    /* html для SPA */
  }
  return { status: r.status, json, text };
};

try {
  const health = await waitUp();
  ok('сервер отвечает /api/health', health.ok === true, `БД ${health.db}`);

  const login = await call('/api/auth/login', {
    method: 'POST',
    body: JSON.stringify({ email: 'demo@novostroy.local', password: 'demo12345' }),
  });
  ok('вход демо-аккаунтом', login.status === 200 && Boolean(login.json?.user), login.json?.user?.email);

  const list = await call('/api/projects');
  const demo = list.json?.projects?.[0];
  ok('демо-проект в списке', Boolean(demo), demo?.name);

  const full = await call(`/api/projects/${demo.id}`);
  // сервер отдаёт строку целиком, данные проекта лежат в поле data
  const project = full.json?.project;
  const data = typeof project?.data === 'string' ? JSON.parse(project.data) : project?.data;
  ok('демо-проект полноценный (есть house и board)', Boolean(data?.house && data?.board), `${data?.house?.lengthX}×${data?.house?.widthY}`);

  const save = await call(`/api/projects/${demo.id}`, {
    method: 'PUT',
    body: JSON.stringify({
      name: data.name,
      client: data.client,
      total: 1360397,
      area: 75,
      data,
    }),
  });
  ok(
    'сохранение проекта поднимает версию',
    save.status === 200 && save.json?.rev === Number(project?.rev) + 1,
    `rev ${project?.rev} → ${save.json?.rev}`,
  );

  // итог и площадь сервер считает сам, если клиент их не прислал:
  // старый проект с нулём в списке выглядел сломанным
  const noTotals = await call(`/api/projects/${demo.id}`, {
    method: 'PUT',
    body: JSON.stringify({ name: data.name, data }),
  });
  ok('сохранение без total считает итог на сервере', noTotals.status === 200);
  const afterSave = await call('/api/projects');
  const demoRow = afterSave.json?.projects?.find((x) => x.id === demo.id);
  ok(
    'в списке проектов есть цена и площадь',
    Number(demoRow?.total) > 100000 && Number(demoRow?.area) > 10,
    `${Math.round(Number(demoRow?.total))} ₽ · ${Number(demoRow?.area)} м²`,
  );

  const conflict = await call(`/api/projects/${demo.id}`, {
    method: 'PUT',
    headers: { 'if-match': String(project?.rev) },
    body: JSON.stringify({ data }),
  });
  ok('устаревшая версия отклоняется с 409', conflict.status === 409, conflict.json?.error);

  const share = await call(`/api/projects/${demo.id}/share`, { method: 'POST', body: JSON.stringify({ ttlDays: 2 }) });
  ok('ссылка для заказчика создаётся', share.status === 201 && Boolean(share.json?.token));

  const pub = await fetch(`${BASE}/share/${share.json.token}`);
  ok('ссылка открывается без входа', pub.status === 200);

  const badShare = await call('/api/share/does-not-exist');
  ok('несуществующая ссылка — 404', badShare.status === 404);

  // корзина: удаление мягкое, проект пропадает из списка, но возвращается
  const del = await call(`/api/projects/${demo.id}`, { method: 'DELETE' });
  ok('удаление проекта — 200', del.status === 200);
  const afterDel = await call('/api/projects');
  ok('удалённый проект исчез из списка', !afterDel.json?.projects?.some((x) => x.id === demo.id));
  const hidden = await call(`/api/projects/${demo.id}`);
  ok('удалённый проект не открывается напрямую', hidden.status === 410);
  const bin = await call('/api/trash');
  ok('корзина показывает удалённый проект', bin.json?.projects?.some((x) => x.id === demo.id));
  const back = await call(`/api/projects/${demo.id}/restore`, { method: 'POST' });
  ok('восстановление из корзины — 200', back.status === 200);
  const afterRestore = await call('/api/projects');
  ok('проект вернулся в список', afterRestore.json?.projects?.some((x) => x.id === demo.id));
  // окончательное удаление стирает запись без следа
  await call(`/api/projects/${demo.id}`, { method: 'DELETE' });
  const purge = await call(`/api/projects/${demo.id}?purge=1`, { method: 'DELETE' });
  ok('окончательное удаление стирает проект', purge.status === 200 && purge.json?.purged === true);
  const gone = await call(`/api/projects/${demo.id}`);
  ok('стёртого проекта больше нет (404)', gone.status === 404);

  const noAuth = await fetch(`${BASE}/api/projects`);
  ok('без сессии проекты не отдаются', noAuth.status === 401);

  const badLogin = await call('/api/auth/login', { method: 'POST', body: JSON.stringify({ email: 'demo@novostroy.local', password: 'wrong' }) });
  ok('неверный пароль отклоняется', badLogin.status === 401 || badLogin.status === 400, String(badLogin.status));
} catch (e) {
  ok('сервер прошёл проверку', false, e.message);
} finally {
  srv.kill('SIGTERM');
  for (const f of [DB_FILE, `${DB_FILE}-shm`, `${DB_FILE}-wal`]) rmSync(f, { force: true });
}

console.log(fails ? `\nПровалено: ${fails}` : '\nСерверные проверки пройдены');
process.exit(fails ? 1 : 0);
