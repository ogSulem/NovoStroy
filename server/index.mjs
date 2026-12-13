/**
 * NovoStroy API + статика.
 *
 * Один Node-процесс без внешних зависимостей (кроме http): раздаёт собранный SPA,
 * хранит проекты в SQLite (или Postgres), ведёт версии, историю и настройки организации.
 *
 * Запуск: node server/index.mjs   (после node scripts/build-server.mjs или npm run start)
 */
import { createServer } from 'node:http';
import { readFile, stat } from 'node:fs/promises';
import { createReadStream } from 'node:fs';
import { extname, join, normalize, resolve } from 'node:path';
import { createHash, randomUUID } from 'node:crypto';
import { gzipSync, brotliCompressSync } from 'node:zlib';
import { openDb } from './db.mjs';
import { clearCookie, cookieHeader, hashPassword, rateLimit, readSession, signSession, verifyPassword } from './auth.mjs';

const PORT = Number(process.env.PORT ?? 8080);
const HOST = process.env.HOST ?? '0.0.0.0';
const DIST = resolve(process.env.DIST_DIR ?? 'dist');
const PUBLIC_URL = (process.env.PUBLIC_URL ?? '').replace(/\/$/, '');
const DEMO_EMAIL = process.env.DEMO_EMAIL ?? 'demo@novostroy.local';
/** Демо-проект: данные описываем по схеме проекта, чтобы он открывался как обычный.
 *  Раньше в базу клали заглушку { demo, project } — её нельзя было ни открыть,
 *  ни изменить, и демо-аккаунт выглядел сломанным. */
const DEMO_PROJECT = {
  schema: 4,
  name: 'Каркасный дом «Аврора»',
  client: 'Иванов И. И.',
  address: 'Ленинградская обл., п. Сосново',
  house: { lengthX: 9600, widthY: 7200, wallHeight: 2700, sectionsX: 16, sectionsY: 12 },
  board: { thickness: 60, width: 160, spacing: 600, autoSpacing: true, corner: 'stack', topStrapping: 2 },
  openings: [
    { id: 'o1', wall: 'A', kind: 'window', line: 3, bays: 2, width: 1200, bottom: 900, top: 2200, header: 0, supports: 1 },
    { id: 'o2', wall: 'A', kind: 'door', line: 8, bays: 2, width: 1000, bottom: 0, top: 2100, header: 0, supports: 1 },
    { id: 'o3', wall: 'B', kind: 'window', line: 4, bays: 2, width: 1200, bottom: 900, top: 2200, header: 0, supports: 0 },
    { id: 'o4', wall: 'C', kind: 'window', line: 5, bays: 2, width: 1200, bottom: 900, top: 2200, header: 0, supports: 0 },
  ],
  stockLengths: [4000, 6000],
};
const DEMO_PASSWORD = process.env.DEMO_PASSWORD ?? 'demo12345';
const MAX_BODY = 6 * 1024 * 1024;
const AUTO_SNAPSHOT_MS = 1000 * 60 * 30;

const db = await openDb();
const started = Date.now();

// ---------------------------------------------------------------- helpers
const json = (res, code, data) => {
  const body = JSON.stringify(data);
  res.writeHead(code, {
    'content-type': 'application/json; charset=utf-8',
    'cache-control': 'no-store',
    'content-length': Buffer.byteLength(body),
  });
  res.end(body);
};

const fail = (res, code, message, extra = {}) => json(res, code, { error: message, ...extra });

async function body(req) {
  const chunks = [];
  let size = 0;
  for await (const chunk of req) {
    size += chunk.length;
    if (size > MAX_BODY) throw Object.assign(new Error('Слишком большой запрос'), { status: 413 });
    chunks.push(chunk);
  }
  if (!chunks.length) return {};
  try {
    return JSON.parse(Buffer.concat(chunks).toString('utf8'));
  } catch {
    throw Object.assign(new Error('Некорректный JSON'), { status: 400 });
  }
}

function parseCookies(header = '') {
  const out = {};
  for (const part of header.split(';')) {
    const i = part.indexOf('=');
    if (i < 0) continue;
    out[part.slice(0, i).trim()] = decodeURIComponent(part.slice(i + 1).trim());
  }
  return out;
}

const isSecure = (req) => PUBLIC_URL.startsWith('https') || req.headers['x-forwarded-proto'] === 'https';

async function currentUser(req) {
  const token = parseCookies(req.headers.cookie).ns_session;
  const session = readSession(token);
  if (!session) return null;
  const user = await db.get('SELECT * FROM users WHERE id = ?', [session.userId]);
  if (!user) return null;
  const org = await db.get('SELECT * FROM orgs WHERE id = ?', [user.org_id]);
  return { ...user, org };
}

async function requireUser(req, res) {
  const user = await currentUser(req);
  if (!user) {
    fail(res, 401, 'Нужно войти в аккаунт');
    return null;
  }
  return user;
}

const publicUser = (u) => ({
  id: u.id,
  name: u.name,
  email: u.email,
  role: u.role,
  orgId: u.org_id,
  org: u.org ? { id: u.org.id, name: u.org.name } : null,
});

async function log(orgId, userId, action, target, meta) {
  await db.run('INSERT INTO audit_log (id, org_id, user_id, action, target, meta, created_at) VALUES (?,?,?,?,?,?,?)', [
    randomUUID(),
    orgId,
    userId ?? null,
    action,
    target ?? null,
    meta ? JSON.stringify(meta) : null,
    Date.now(),
  ]);
}

const initials = (name) => (name || '?').trim().slice(0, 2).toUpperCase();

/**
 * Цена и площадь для списка проектов.
 *
 * Раньше в колонки писали только то, что прислал клиент: старый проект без
 * пересчёта оставался с нулём в «Мои проекты», и список выглядел сломанным.
 * Теперь пустые значения добираем из самих данных проекта — это ровно тот же
 * расчёт, что видит пользователь.
 */
async function projectSummary(data) {
  try {
    const { computeProject, normalizeProject } = await import('./lib/calc.mjs');
    const c = computeProject(normalizeProject(data));
    return { total: c.cost.total, area: c.totals.floorArea };
  } catch {
    // модуль расчёта не собран — не роняем сохранение, отдаём нули
    return { total: 0, area: 0 };
  }
}

/** Обновляет снапшот-«итог» у проектов, сохранённых до появления пересчёта. */
async function backfillSummaries() {
  const rows = await db.all('SELECT id, data FROM projects WHERE deleted = 0 AND (total IS NULL OR total = 0 OR area IS NULL OR area = 0) LIMIT 500');
  for (const row of rows) {
    let data;
    try {
      data = JSON.parse(row.data);
    } catch {
      continue;
    }
    const sum = await projectSummary(data);
    if (sum.total > 0) {
      await db.run('UPDATE projects SET total = ?, area = ? WHERE id = ?', [sum.total, sum.area, row.id]);
    }
  }
  return rows.length;
}

async function ensureDemo() {
  const existing = await db.get('SELECT id FROM users WHERE lower(email) = lower(?)', [DEMO_EMAIL]);
  if (existing) return;
  const orgId = randomUUID();
  const userId = randomUUID();
  const now = Date.now();
  await db.run('INSERT INTO orgs (id, name, created_at) VALUES (?,?,?)', [orgId, 'Демо-бюро', now]);
  await db.run('INSERT INTO users (id, org_id, email, name, role, pass_hash, created_at) VALUES (?,?,?,?,?,?,?)', [
    userId,
    orgId,
    DEMO_EMAIL,
    'Демо-инженер',
    'owner',
    hashPassword(DEMO_PASSWORD),
    now,
  ]);
  await db.run('INSERT INTO projects (id, org_id, name, client, total, area, data, rev, updated_at, updated_by) VALUES (?,?,?,?,?,?,?,?,?,?)', [
    randomUUID(),
    orgId,
    DEMO_PROJECT.name,
    DEMO_PROJECT.client,
    0,
    0,
    JSON.stringify(DEMO_PROJECT),
    1,
    now,
    userId,
  ]);
  console.log(`[api] демо-аккаунт: ${DEMO_EMAIL} / ${DEMO_PASSWORD}`);
}

// ---------------------------------------------------------------- API
async function handleApi(req, res, url) {
  const path = url.pathname.replace(/^\/api/, '');
  const shareHit = path.match(/^\/share\/([\w-]+)$/);
  if (shareHit && req.method === 'GET') return handleShare(req, res, shareHit[1]);
  const method = req.method ?? 'GET';
  const ip = (req.headers['x-forwarded-for'] ?? '').toString().split(',')[0] || req.socket.remoteAddress || 'unknown';

  if (path === '/health') {
    const projects = await db.get('SELECT COUNT(*) AS n FROM projects WHERE deleted = 0');
    return json(res, 200, {
      ok: true,
      db: db.kind,
      uptime: Math.round((Date.now() - started) / 1000),
      projects: Number(projects?.n ?? 0),
      version: process.env.APP_VERSION ?? 'dev',
    });
  }

  // ---------- auth
  if (path === '/auth/register' && method === 'POST') {
    if (!rateLimit(`reg:${ip}`)) return fail(res, 429, 'Слишком много попыток, подождите минуту');
    const { email, password, name, org } = await body(req);
    if (!email || !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(String(email))) return fail(res, 400, 'Нужен корректный e-mail');
    if (!password || String(password).length < 8) return fail(res, 400, 'Пароль от 8 символов');
    const exists = await db.get('SELECT id FROM users WHERE lower(email) = lower(?)', [email]);
    if (exists) return fail(res, 409, 'Такой e-mail уже зарегистрирован');
    const orgId = randomUUID();
    const userId = randomUUID();
    const now = Date.now();
    await db.run('INSERT INTO orgs (id, name, created_at) VALUES (?,?,?)', [orgId, String(org || `${String(name || email).split('@')[0]}`).slice(0, 80), now]);
    await db.run('INSERT INTO users (id, org_id, email, name, role, pass_hash, created_at) VALUES (?,?,?,?,?,?,?)', [
      userId,
      orgId,
      String(email).toLowerCase(),
      String(name || email).slice(0, 80),
      'owner',
      hashPassword(String(password)),
      now,
    ]);
    await log(orgId, userId, 'register', null, { email });
    const token = signSession(userId);
    res.setHeader('set-cookie', cookieHeader(token, isSecure(req)));
    const user = await db.get('SELECT * FROM users WHERE id = ?', [userId]);
    const orgRow = await db.get('SELECT * FROM orgs WHERE id = ?', [orgId]);
    return json(res, 201, { user: publicUser({ ...user, org: orgRow }) });
  }

  if (path === '/auth/login' && method === 'POST') {
    if (!rateLimit(`login:${ip}`)) return fail(res, 429, 'Слишком много попыток, подождите минуту');
    const { email, password } = await body(req);
    const user = await db.get('SELECT * FROM users WHERE lower(email) = lower(?)', [String(email ?? '')]);
    if (!user || !verifyPassword(String(password ?? ''), user.pass_hash)) return fail(res, 401, 'Неверный e-mail или пароль');
    await db.run('UPDATE users SET last_seen = ? WHERE id = ?', [Date.now(), user.id]);
    const org = await db.get('SELECT * FROM orgs WHERE id = ?', [user.org_id]);
    const token = signSession(user.id);
    res.setHeader('set-cookie', cookieHeader(token, isSecure(req)));
    await log(user.org_id, user.id, 'login', null, { ip });
    return json(res, 200, { user: publicUser({ ...user, org }) });
  }

  if (path === '/auth/logout' && method === 'POST') {
    res.setHeader('set-cookie', clearCookie);
    return json(res, 200, { ok: true });
  }

  if (path === '/auth/me' && method === 'GET') {
    const user = await currentUser(req);
    if (!user) return json(res, 200, { user: null });
    return json(res, 200, { user: publicUser(user) });
  }

  const user = await requireUser(req, res);
  if (!user) return;

  if (path === '/auth/password' && method === 'POST') {
    const { password } = await body(req);
    if (!password || String(password).length < 8) return fail(res, 400, 'Пароль от 8 символов');
    await db.run('UPDATE users SET pass_hash = ? WHERE id = ?', [hashPassword(String(password)), user.id]);
    await log(user.org_id, user.id, 'password-change', null);
    return json(res, 200, { ok: true });
  }

  // ---------- projects
  if (path === '/projects' && method === 'GET') {
    const rows = await db.all(
      'SELECT id, name, client, total, area, rev, updated_at, updated_by FROM projects WHERE org_id = ? AND deleted = 0 ORDER BY updated_at DESC LIMIT 200',
      [user.org_id],
    );
    return json(res, 200, { projects: rows.map((r) => ({ ...r, total: Number(r.total), area: Number(r.area) })) });
  }

  if (path === '/projects' && method === 'POST') {
    const payload = await body(req);
    const data = payload.data ?? payload.project ?? {};
    const sum = await projectSummary(data);
    const id = randomUUID();
    const now = Date.now();
    await db.run('INSERT INTO projects (id, org_id, name, client, total, area, data, rev, updated_at, updated_by) VALUES (?,?,?,?,?,?,?,?,?,?)', [
      id,
      user.org_id,
      String(payload.name ?? data.name ?? 'Новый проект').slice(0, 120),
      String(payload.client ?? data.client ?? ''),
      Number(payload.total) || sum.total,
      Number(payload.area) || sum.area,
      JSON.stringify(data),
      1,
      now,
      user.id,
    ]);
    await log(user.org_id, user.id, 'project-create', id, { name: payload.name });
    return json(res, 201, { id });
  }

  const projMatch = path.match(/^\/projects\/([\w-]+)(\/.*)?$/);
  if (projMatch) {
    const id = projMatch[1];
    const sub = projMatch[2] ?? '';
    const row = await db.get('SELECT * FROM projects WHERE id = ? AND org_id = ?', [id, user.org_id]);
    if (!row) return fail(res, 404, 'Проект не найден');
    // удалённый проект доступен только для возврата и стирания — всё остальное 404
    const deleted = Number(row.deleted) === 1;
    const revival = sub === '/restore' || (sub === '' && method === 'DELETE' && req.url?.includes('purge=1'));
    if (deleted && !revival) return fail(res, 410, 'Проект в корзине: восстановите его или удалите окончательно');
    const author = row.updated_by ? await db.get('SELECT name FROM users WHERE id = ?', [row.updated_by]) : null;

    if (sub === '' && method === 'GET') {
      return json(res, 200, {
        project: { ...row, data: JSON.parse(row.data), total: Number(row.total), area: Number(row.area), updated_by_name: author?.name ?? null },
      });
    }

    if (sub === '' && method === 'PUT') {
      const payload = await body(req);
      const data = payload.data ?? payload.project;
      if (!data || typeof data !== 'object') return fail(res, 400, 'Нужны данные проекта');
      const ifMatch = Number(req.headers['if-match'] ?? payload.rev ?? 0);
      if (ifMatch && Number(row.rev) !== ifMatch) {
        return fail(res, 409, 'Проект изменён другим пользователем', {
          serverRev: Number(row.rev),
          updated_by_name: author?.name ?? null,
          updated_at: Number(row.updated_at),
        });
      }
      const sum = await projectSummary(data);
      const rev = Number(row.rev) + 1;
      const now = Date.now();
      await db.run('UPDATE projects SET name = ?, client = ?, total = ?, area = ?, data = ?, rev = ?, updated_at = ?, updated_by = ? WHERE id = ?', [
        String(payload.name ?? data.name ?? row.name).slice(0, 120),
        String(payload.client ?? data.client ?? row.client ?? ''),
        Number(payload.total) || sum.total,
        Number(payload.area) || sum.area,
        JSON.stringify(data),
        rev,
        now,
        user.id,
        id,
      ]);
      const last = await db.get('SELECT created_at FROM snapshots WHERE project_id = ? ORDER BY created_at DESC LIMIT 1', [id]);
      if (!last || now - Number(last.created_at) > AUTO_SNAPSHOT_MS) {
        await db.run('INSERT INTO snapshots (id, project_id, rev, label, data, author, created_at) VALUES (?,?,?,?,?,?,?)', [
          randomUUID(),
          id,
          rev,
          'автосохранение',
          JSON.stringify(data),
          user.name,
          now,
        ]);
      }
      await log(user.org_id, user.id, 'project-save', id, { rev });
      return json(res, 200, { rev, updated_at: now });
    }

    if (sub === '' && method === 'DELETE') {
      // ?purge=1 — стереть навсегда (из корзины), иначе мягкое удаление
      const purge = url.searchParams.get('purge') === '1';
      if (purge) {
        // в проекте могут быть сотни версий: удаляем их первыми, чтобы тело
        // запроса не обрывалось посреди операции
        await db.run('DELETE FROM snapshots WHERE project_id = ?', [id]);
        await db.run('DELETE FROM projects WHERE id = ?', [id]);
        await log(user.org_id, user.id, 'project-purge', id, { name: row.name });
        return json(res, 200, { ok: true, purged: true });
      }
      await db.run('UPDATE projects SET deleted = 1, updated_at = ? WHERE id = ?', [Date.now(), id]);
      await log(user.org_id, user.id, 'project-delete', id, { name: row.name });
      return json(res, 200, { ok: true });
    }

    // корзина: мягко удалённый проект можно вернуть или стереть окончательно
    if (sub === '/restore' && method === 'POST') {
      await db.run('UPDATE projects SET deleted = 0, updated_at = ? WHERE id = ?', [Date.now(), id]);
      await log(user.org_id, user.id, 'project-restore', id, { name: row.name });
      return json(res, 200, { ok: true });
    }

    if (sub === '/duplicate' && method === 'POST') {
      const newId = randomUUID();
      const now = Date.now();
      await db.run('INSERT INTO projects (id, org_id, name, client, total, area, data, rev, updated_at, updated_by) VALUES (?,?,?,?,?,?,?,?,?,?)', [
        newId,
        user.org_id,
        `${row.name} — копия`.slice(0, 120),
        row.client,
        row.total,
        row.area,
        row.data,
        1,
        now,
        user.id,
      ]);
      await log(user.org_id, user.id, 'project-duplicate', newId, { from: id });
      return json(res, 201, { id: newId });
    }

    if (sub === '/snapshots' && method === 'GET') {
      const rows = await db.all('SELECT id, rev, label, author, created_at FROM snapshots WHERE project_id = ? ORDER BY created_at DESC LIMIT 30', [id]);
      return json(res, 200, { snapshots: rows });
    }

    if (sub === '/snapshots' && method === 'POST') {
      const payload = await body(req);
      const snapId = randomUUID();
      const now = Date.now();
      await db.run('INSERT INTO snapshots (id, project_id, rev, label, data, author, created_at) VALUES (?,?,?,?,?,?,?)', [
        snapId,
        id,
        Number(row.rev),
        String(payload.label ?? 'версия').slice(0, 80),
        JSON.stringify(payload.data ?? JSON.parse(row.data)),
        user.name,
        now,
      ]);
      return json(res, 201, { id: snapId });
    }

    if (sub.startsWith('/snapshots/') && method === 'GET') {
      const snapId = sub.split('/')[2];
      const snap = await db.get('SELECT * FROM snapshots WHERE id = ? AND project_id = ?', [snapId, id]);
      if (!snap) return fail(res, 404, 'Версия не найдена');
      return json(res, 200, { snapshot: { ...snap, data: JSON.parse(snap.data) } });
    }

    if (sub === '/share' && method === 'POST') {
      const token = createHash('sha256').update(`${id}:${Date.now()}:${randomUUID()}`).digest('base64url').slice(0, 22);
      const ttlDays = Number((await body(req)).ttlDays ?? 0);
      await db.run('INSERT INTO share_links (token, project_id, created_by, created_at, expires_at) VALUES (?,?,?,?,?)', [
        token,
        id,
        user.id,
        Date.now(),
        ttlDays > 0 ? Date.now() + ttlDays * 86400000 : null,
      ]);
      const link = `${PUBLIC_URL}/share/${token}`;
      await log(user.org_id, user.id, 'project-share', id, { link });
      return json(res, 201, { token, url: link });
    }
  }

  // ---------- корзина
  if (path === '/trash' && method === 'GET') {
    const rows = await db.all(
      'SELECT id, name, client, total, area, rev, updated_at FROM projects WHERE org_id = ? AND deleted = 1 ORDER BY updated_at DESC LIMIT 100',
      [user.org_id],
    );
    return json(res, 200, { projects: rows.map((r) => ({ ...r, total: Number(r.total), area: Number(r.area) })) });
  }

  // ---------- team
  if (path === '/team' && method === 'GET') {
    const rows = await db.all('SELECT id, name, email, role, last_seen FROM users WHERE org_id = ? ORDER BY created_at', [user.org_id]);
    return json(res, 200, { team: rows.map((r) => ({ ...r, initials: initials(r.name) })) });
  }

  if (path === '/team/invite' && method === 'POST') {
    if (user.role !== 'owner') return fail(res, 403, 'Приглашать может только владелец');
    const { email, password, name } = await body(req);
    if (!email || !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(String(email))) return fail(res, 400, 'Нужен корректный e-mail');
    if (!password || String(password).length < 8) return fail(res, 400, 'Пароль от 8 символов');
    if (await db.get('SELECT id FROM users WHERE lower(email) = lower(?)', [email])) return fail(res, 409, 'Пользователь уже есть');
    const id = randomUUID();
    await db.run('INSERT INTO users (id, org_id, email, name, role, pass_hash, created_at) VALUES (?,?,?,?,?,?,?)', [
      id,
      user.org_id,
      String(email).toLowerCase(),
      String(name || email).slice(0, 80),
      'member',
      hashPassword(String(password)),
      Date.now(),
    ]);
    await log(user.org_id, user.id, 'team-invite', id, { email });
    return json(res, 201, { id });
  }

  // ---------- org settings (шаблоны цен, брендинг)
  if (path === '/settings' && method === 'GET') {
    const row = await db.get('SELECT data FROM settings WHERE org_id = ?', [user.org_id]);
    return json(res, 200, { settings: row ? JSON.parse(row.data) : null });
  }
  if (path === '/settings' && method === 'PUT') {
    const payload = await body(req);
    await db.run(
      db.kind === 'postgres'
        ? 'INSERT INTO settings (org_id, data, updated_at) VALUES (?,?,?) ON CONFLICT (org_id) DO UPDATE SET data = EXCLUDED.data, updated_at = EXCLUDED.updated_at'
        : 'INSERT INTO settings (org_id, data, updated_at) VALUES (?,?,?) ON CONFLICT (org_id) DO UPDATE SET data = excluded.data, updated_at = excluded.updated_at',
      [user.org_id, JSON.stringify(payload.settings ?? {}), Date.now()],
    );
    return json(res, 200, { ok: true });
  }

  if (path === '/audit' && method === 'GET') {
    const rows = await db.all('SELECT * FROM audit_log WHERE org_id = ? ORDER BY created_at DESC LIMIT 100', [user.org_id]);
    return json(res, 200, { log: rows });
  }

  return fail(res, 404, 'Нет такого метода API');
}

// ---------------------------------------------------------------- public share
async function handleShare(req, res, token) {
  const link = await db.get('SELECT * FROM share_links WHERE token = ?', [token]);
  if (!link) return fail(res, 404, 'Ссылка не найдена или удалена');
  if (link.expires_at && Number(link.expires_at) < Date.now()) return fail(res, 410, 'Срок действия ссылки истёк');
  const row = await db.get('SELECT name, client, data, rev, updated_at FROM projects WHERE id = ? AND deleted = 0', [link.project_id]);
  if (!row) return fail(res, 404, 'Проект удалён');
  return json(res, 200, { share: true, name: row.name, client: row.client, data: JSON.parse(row.data), rev: Number(row.rev), updated_at: Number(row.updated_at) });
}

// ---------------------------------------------------------------- static
const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.webmanifest': 'application/manifest+json',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.webp': 'image/webp',
  '.ico': 'image/x-icon',
  '.woff': 'font/woff',
  '.woff2': 'font/woff2',
  '.txt': 'text/plain; charset=utf-8',
  '.map': 'application/json',
};

const compressCache = new Map();

async function sendFile(req, res, file, immutable) {
  const info = await stat(file);
  const ext = extname(file);
  const etag = `W/"${info.size.toString(16)}-${Math.floor(info.mtimeMs).toString(16)}"`;
  const headers = {
    'content-type': MIME[ext] ?? 'application/octet-stream',
    // version.json и html всегда проверяются заново: иначе демо показывает прошлую сборку.
    // ассеты содержат хэш в имени, поэтому их можно кэшировать надолго.
    'cache-control': immutable ? 'public, max-age=31536000, immutable' : 'no-cache, must-revalidate',
    etag,
    'last-modified': info.mtime.toUTCString(),
  };
  const accepts = req.headers['accept-encoding'] ?? '';
  const compressible = /\.(js|css|html|json|svg|webmanifest|txt)$/.test(file) && info.size > 1400;
  if (res.req.headers['if-none-match'] === etag) {
    res.writeHead(304, headers);
    return res.end();
  }
  if (compressible && /\b(br|gzip)\b/.test(accepts)) {
    const key = `${file}:${info.mtimeMs}`;
    let cached = compressCache.get(key);
    if (!cached) {
      const raw = await readFile(file);
      cached = /br/.test(accepts) ? { enc: 'br', buf: brotliCompressSync(raw) } : { enc: 'gzip', buf: gzipSync(raw) };
      if (compressCache.size > 60) compressCache.clear();
      compressCache.set(key, cached);
    }
    headers['content-encoding'] = cached.enc;
    headers.vary = 'accept-encoding';
    headers['content-length'] = cached.buf.length;
    res.writeHead(200, headers);
    return res.end(cached.buf);
  }
  headers['content-length'] = info.size;
  res.writeHead(200, headers);
  createReadStream(file).pipe(res);
}

async function handleStatic(req, res, url) {
  let rel = decodeURIComponent(url.pathname);
  if (rel.includes('..')) return fail(res, 400, 'Некорректный путь');
  const target = normalize(join(DIST, rel));
  const tryFiles = [target, join(target, 'index.html'), join(DIST, 'index.html')];
  // файл с расширением ищется только как файл: SPA-фолбэк для него — это маскировка 404
  const looksLikeFile = Boolean(extname(rel)) || rel.includes('/assets/');
  for (const file of looksLikeFile ? [target] : tryFiles) {
    try {
      const info = await stat(file);
      if (info.isFile()) {
        const immutable = file.includes(`${DIST}/assets/`);
        return await sendFile(req, res, file, immutable);
      }
    } catch {
      /* пробуем следующий вариант */
    }
  }
  if (looksLikeFile) return fail(res, 404, 'Файл не найден');
  return await sendFile(req, res, join(DIST, 'index.html'), false).catch(() => fail(res, 404, 'Сборка не найдена. Запустите npm run build'));
}

// ---------------------------------------------------------------- server
const server = createServer(async (req, res) => {
  const startedAt = Date.now();
  res.setHeader('x-content-type-options', 'nosniff');
  res.setHeader('referrer-policy', 'strict-origin-when-cross-origin');
  res.setHeader('x-frame-options', 'SAMEORIGIN');
  const url = new URL(req.url ?? '/', `http://${req.headers.host ?? 'localhost'}`);
  try {
    if (req.method === 'OPTIONS') {
      res.writeHead(204, { allow: 'GET,POST,PUT,DELETE,OPTIONS' });
      return res.end();
    }
    if (url.pathname === '/api' || url.pathname.startsWith('/api/')) {
      return await handleApi(req, res, url);
    }
    if (url.pathname.startsWith('/share/')) {
      // отдаём SPA: клиент сам подтянет проект по токену
      return await sendFile(req, res, join(DIST, 'index.html'), false);
    }
    return await handleStatic(req, res, url);
  } catch (err) {
    const status = err?.status ?? 500;
    if (status >= 500) console.error('[api]', err);
    if (!res.headersSent) fail(res, status, err?.message ?? 'Внутренняя ошибка');
  } finally {
    if (process.env.LOG_REQUESTS === '1') {
      console.log(`${req.method} ${url.pathname} ${res.statusCode} ${Date.now() - startedAt}ms`);
    }
  }
});

await ensureDemo();
// разово чиним старые записи, где итог остался нулевым
const repaired = await backfillSummaries().catch(() => 0);
if (repaired) console.log(`[api] пересчитаны итоги у ${repaired} проектов`);

server.listen(PORT, HOST, () => {
  console.log(`[api] NovoStroy на http://${HOST}:${PORT} · БД: ${db.kind} · сборка: ${DIST}`);
});

const shutdown = async (sig) => {
  console.log(`[api] ${sig}: останавливаемся`);
  server.close();
  await db.close().catch(() => undefined);
  process.exit(0);
};
process.on('SIGTERM', () => shutdown('SIGTERM'));
process.on('SIGINT', () => shutdown('SIGINT'));
