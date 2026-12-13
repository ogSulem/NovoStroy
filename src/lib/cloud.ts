/**
 * Клиент облака. Работает только если приложение открыто с того же хоста, что и /api
 * (Docker/VPS-развёртывание). На статике (GitHub Pages, просто dev-сервер) облако просто
 * выключено — приложение остаётся локальным и офлайновым.
 */
import type { Project } from './types';

export interface CloudUser {
  id: string;
  name: string;
  email: string;
  role: string;
  orgId: string;
  org: { id: string; name: string } | null;
}

export interface CloudProject {
  id: string;
  name: string;
  client: string | null;
  total: number;
  area: number;
  rev: number;
  updated_at: number;
  updated_by: string | null;
  updated_by_name?: string | null;
  data?: Project;
}

export interface Snapshot {
  id: string;
  rev: number;
  label: string | null;
  author: string | null;
  created_at: number;
}

export class ApiError extends Error {
  status: number;
  payload: Record<string, unknown>;
  constructor(status: number, message: string, payload: Record<string, unknown> = {}) {
    super(message);
    this.status = status;
    this.payload = payload;
  }
}

const base = '/api';

async function call<T>(path: string, init: RequestInit = {}): Promise<T> {
  const res = await fetch(base + path, {
    credentials: 'same-origin',
    headers: init.body ? { 'content-type': 'application/json', ...init.headers } : init.headers,
    ...init,
  });
  const text = await res.text();
  const data = text ? (JSON.parse(text) as Record<string, unknown>) : {};
  if (!res.ok) throw new ApiError(res.status, String(data.error ?? `Ошибка ${res.status}`), data);
  return data as T;
}

let probe: Promise<boolean> | null = null;
let probeFailedAt = 0;
/** Отрицательный ответ живёт недолго: бэкенд могли поднять уже после открытия вкладки. */
const PROBE_RETRY_MS = 15_000;

/**
 * Есть ли на этом хосте бэкенд. Успех кэшируем на сессию, отказ — на 15 секунд,
 * иначе «облако недоступно» залипнет, если сервер подняли с задержкой.
 */
export function cloudAvailable(): Promise<boolean> {
  if (!probe || (probeFailedAt && Date.now() - probeFailedAt > PROBE_RETRY_MS)) {
    probeFailedAt = 0;
    probe = fetch(`${base}/health`, { credentials: 'same-origin' })
      .then((r) => {
        if (!r.ok) probeFailedAt = Date.now();
        return r.ok;
      })
      .catch(() => {
        probeFailedAt = Date.now();
        return false;
      });
  }
  return probe;
}

export const cloud = {
  me: () => call<{ user: CloudUser | null }>('/auth/me'),
  login: (email: string, password: string) =>
    call<{ user: CloudUser }>('/auth/login', { method: 'POST', body: JSON.stringify({ email, password }) }),
  register: (payload: { email: string; password: string; name: string; org: string }) =>
    call<{ user: CloudUser }>('/auth/register', { method: 'POST', body: JSON.stringify(payload) }),
  logout: () => call<{ ok: true }>('/auth/logout', { method: 'POST' }),
  password: (password: string) => call<{ ok: true }>('/auth/password', { method: 'POST', body: JSON.stringify({ password }) }),

  list: () => call<{ projects: CloudProject[] }>('/projects'),
  get: (id: string) => call<{ project: CloudProject }>(`/projects/${id}`),
  create: (payload: { name: string; client?: string; data: Project; total?: number; area?: number }) =>
    call<{ id: string }>('/projects', { method: 'POST', body: JSON.stringify(payload) }),
  save: (id: string, payload: { data: Project; name?: string; client?: string; total: number; area: number }, rev: number) =>
    call<{ rev: number; updated_at: number }>(`/projects/${id}`, {
      method: 'PUT',
      headers: { 'if-match': String(rev) },
      body: JSON.stringify(payload),
    }),
  remove: (id: string, purge = false) => call<{ ok: true }>(`/projects/${id}${purge ? '?purge=1' : ''}`, { method: 'DELETE' }),
  restore: (id: string) => call<{ ok: true }>(`/projects/${id}/restore`, { method: 'POST' }),
  trash: () => call<{ projects: CloudProject[] }>('/trash'),
  duplicate: (id: string) => call<{ id: string }>(`/projects/${id}/duplicate`, { method: 'POST' }),
  snapshots: (id: string) => call<{ snapshots: Snapshot[] }>(`/projects/${id}/snapshots`),
  createSnapshot: (id: string, label: string, data: Project) =>
    call<{ id: string }>(`/projects/${id}/snapshots`, { method: 'POST', body: JSON.stringify({ label, data }) }),
  snapshot: (id: string, snapId: string) =>
    call<{ snapshot: Snapshot & { data: Project } }>(`/projects/${id}/snapshots/${snapId}`),
  share: (id: string, ttlDays = 0) =>
    call<{ token: string; url: string }>(`/projects/${id}/share`, { method: 'POST', body: JSON.stringify({ ttlDays }) }),

  team: () => call<{ team: (CloudUser & { last_seen: number | null; initials: string })[] }>('/team'),
  invite: (payload: { email: string; password: string; name: string }) =>
    call<{ id: string }>('/team/invite', { method: 'POST', body: JSON.stringify(payload) }),
  settings: () => call<{ settings: Record<string, unknown> | null }>('/settings'),
  saveSettings: (settings: Record<string, unknown>) =>
    call<{ ok: true }>('/settings', { method: 'PUT', body: JSON.stringify({ settings }) }),
  audit: () => call<{ log: { id: string; action: string; target: string | null; created_at: number; user_id: string | null }[] }>('/audit'),
  shared: (token: string) =>
    call<{ share: true; name: string; client: string | null; data: Project; rev: number; updated_at: number }>(`/share/${token}`),
};
