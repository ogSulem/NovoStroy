/**
 * Слой базы данных.
 *
 * По умолчанию — SQLite (node:sqlite, файл на диске): ноль зависимостей, один человек или
 * небольшая команда на одном VPS. Если задан DATABASE_URL = postgres://... — работает Postgres
 * (нужен пакет pg, включён в docker-образ), SQL остаётся тем же: ? превращается в $n.
 */
import { DatabaseSync } from 'node:sqlite';
import { mkdirSync } from 'node:fs';
import { dirname } from 'node:path';

export type Row = Record<string, unknown>;

export interface Db {
  kind: 'sqlite' | 'postgres';
  run(sql: string, params?: unknown[]): Promise<void>;
  all<T = Row>(sql: string, params?: unknown[]): Promise<T[]>;
  get<T = Row>(sql: string, params?: unknown[]): Promise<T | null>;
  exec(sql: string): Promise<void>;
  close(): Promise<void>;
}

const SCHEMA = `
CREATE TABLE IF NOT EXISTS orgs (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  created_at BIGINT NOT NULL
);
CREATE TABLE IF NOT EXISTS users (
  id TEXT PRIMARY KEY,
  org_id TEXT NOT NULL,
  email TEXT NOT NULL,
  name TEXT NOT NULL,
  role TEXT NOT NULL DEFAULT 'member',
  pass_hash TEXT NOT NULL,
  created_at BIGINT NOT NULL,
  last_seen BIGINT
);
CREATE UNIQUE INDEX IF NOT EXISTS users_email ON users (lower(email));
CREATE TABLE IF NOT EXISTS projects (
  id TEXT PRIMARY KEY,
  org_id TEXT NOT NULL,
  name TEXT NOT NULL,
  client TEXT,
  total DOUBLE PRECISION DEFAULT 0,
  area DOUBLE PRECISION DEFAULT 0,
  data TEXT NOT NULL,
  rev INTEGER NOT NULL DEFAULT 1,
  updated_at BIGINT NOT NULL,
  updated_by TEXT,
  deleted INTEGER NOT NULL DEFAULT 0
);
CREATE INDEX IF NOT EXISTS projects_org ON projects (org_id, deleted);
CREATE TABLE IF NOT EXISTS snapshots (
  id TEXT PRIMARY KEY,
  project_id TEXT NOT NULL,
  rev INTEGER NOT NULL,
  label TEXT,
  data TEXT NOT NULL,
  author TEXT,
  created_at BIGINT NOT NULL
);
CREATE INDEX IF NOT EXISTS snapshots_project ON snapshots (project_id, created_at);
CREATE TABLE IF NOT EXISTS audit_log (
  id TEXT PRIMARY KEY,
  org_id TEXT NOT NULL,
  user_id TEXT,
  action TEXT NOT NULL,
  target TEXT,
  meta TEXT,
  created_at BIGINT NOT NULL
);
CREATE INDEX IF NOT EXISTS audit_org ON audit_log (org_id, created_at);
CREATE TABLE IF NOT EXISTS settings (
  org_id TEXT PRIMARY KEY,
  data TEXT NOT NULL,
  updated_at BIGINT NOT NULL
);
CREATE TABLE IF NOT EXISTS share_links (
  token TEXT PRIMARY KEY,
  project_id TEXT NOT NULL,
  created_by TEXT,
  created_at BIGINT NOT NULL,
  expires_at BIGINT
);
`;

async function sqliteDb(file: string): Promise<Db> {
  if (file !== ':memory:') mkdirSync(dirname(file), { recursive: true });
  const db = new DatabaseSync(file);
  db.exec('PRAGMA journal_mode = WAL;');
  db.exec('PRAGMA foreign_keys = ON;');
  db.exec('PRAGMA busy_timeout = 5000;');
  db.exec('PRAGMA synchronous = NORMAL;');
  // подготовленные запросы переиспользуем: в API их десятки на запрос
  const cache = new Map<string, ReturnType<typeof db.prepare>>();
  const stmt = (sql: string) => {
    let s = cache.get(sql);
    if (!s) {
      s = db.prepare(sql);
      if (cache.size < 200) cache.set(sql, s);
    }
    return s;
  };
  const api: Db = {
    kind: 'sqlite',
    async exec(sql) {
      db.exec(sql);
    },
    async run(sql, params = []) {
      stmt(sql).run(...(params as never[]));
    },
    async all<T>(sql: string, params: unknown[] = []) {
      return stmt(sql).all(...(params as never[])) as T[];
    },
    async get<T>(sql: string, params: unknown[] = []) {
      const row = stmt(sql).get(...(params as never[]));
      return (row as T) ?? null;
    },
    async close() {
      db.close();
    },
  };
  await api.exec(SCHEMA);
  return api;
}

function toPgSql(sql: string) {
  let i = 0;
  return sql.replace(/\?/g, () => `$${++i}`);
}

async function postgresDb(url: string): Promise<Db> {
  // pg — необязательная зависимость: нужна только при подключении Postgres.
  // @ts-expect-error pg — необязательная зависимость, ставится в docker-образе
  const pg = await import('pg').catch(() => null);
  if (!pg) throw new Error('Postgres задан в DATABASE_URL, но пакет pg не установлен. Запустите docker-образ или npm i pg');
  const mod = (pg as unknown as { default: Record<string, unknown> }).default;
  const Pool = mod.Pool as new (o: object) => { query(s: string, p?: unknown[]): Promise<{ rows: Row[] }>; end(): Promise<void> };
  // pg отдаёт BIGINT (oid 20) строкой — приводим к числу, иначе даты превращаются в NaN
  (mod.types as { setTypeParser(oid: number, fn: (v: string) => unknown): void })?.setTypeParser(20, (v) => Number(v));
  const needsSsl = /sslmode=(require|verify-ca|verify-full)/.test(url);
  const pool = new Pool({ connectionString: url, max: 10, idleTimeoutMillis: 30000, ...(needsSsl ? { ssl: { rejectUnauthorized: false } } : {}) });
  const api: Db = {
    kind: 'postgres',
    async exec(sql) {
      await pool.query(sql);
    },
    async run(sql, params = []) {
      await pool.query(toPgSql(sql), params);
    },
    async all<T>(sql: string, params: unknown[] = []) {
      const res = await pool.query(toPgSql(sql), params);
      return res.rows as T[];
    },
    async get<T>(sql: string, params: unknown[] = []) {
      const res = await pool.query(toPgSql(sql), params);
      return (res.rows[0] as T) ?? null;
    },
    async close() {
      await pool.end();
    },
  };
  await api.exec(SCHEMA);
  return api;
}

export async function openDb(): Promise<Db> {
  const url = process.env.DATABASE_URL ?? '';
  if (url.startsWith('postgres://') || url.startsWith('postgresql://')) return postgresDb(url);
  const file = process.env.SQLITE_FILE ?? (url.replace(/^sqlite:\/\//, '') || 'data/novostroy.db');
  return sqliteDb(file || ':memory:');
}
