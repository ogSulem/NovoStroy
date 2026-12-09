/**
 * Актуальность сборки.
 *
 * Демо живёт на GitHub Pages, где CDN и service worker умеют держать старые
 * файлы. Вместо ручного «?v=N» приложение само сверяет version.json:
 *  - при запуске и при возврате на вкладку;
 *  - если на сервере другой билд — обновляем service worker, чистим кэши
 *    и перезагружаемся один раз.
 */

const BUILD: string = typeof __BUILD_ID__ === 'string' ? __BUILD_ID__ : 'dev';
const base = import.meta.env.BASE_URL || '/';
const VERSION_URL = `${base}version.json`;
const KEY = 'novostroy-build';
const RELOAD_FLAG = 'novostroy-reloaded-for';

export const buildId = BUILD;

const fetchBuild = async (): Promise<string | null> => {
  try {
    // метка времени обходит не только кэш браузера, но и edge-кэш GitHub Pages:
    // он держит файлы до 10 минут, а версия должна быть свежей сразу
    const res = await fetch(`${VERSION_URL}?t=${Date.now()}`, { cache: 'no-store' });
    if (!res.ok) return null;
    const data = (await res.json()) as { build?: string };
    return typeof data.build === 'string' ? data.build : null;
  } catch {
    return null;
  }
};

const clearCaches = async () => {
  try {
    if ('caches' in window) {
      const keys = await caches.keys();
      await Promise.all(keys.filter((k) => k.startsWith('novostroy-')).map((k) => caches.delete(k)));
    }
  } catch {
    /* кэши недоступны — не мешает работе */
  }
};

/** убирает служебный ?_v= после обновления: адрес всегда остаётся обычным */
function tidyUrl() {
  try {
    const url = new URL(window.location.href);
    if (!url.searchParams.has('_v')) return;
    url.searchParams.delete('_v');
    window.history.replaceState(window.history.state, '', url.pathname + url.search + url.hash);
  } catch {
    /* старый браузер — не критично */
  }
}

/** localStorage в приватном режиме и при запрете cookies бросает — версия не должна из-за этого ронять приложение */
const lsGet = (k: string) => {
  try {
    return localStorage.getItem(k);
  } catch {
    return null;
  }
};
const lsSet = (k: string, v: string) => {
  try {
    localStorage.setItem(k, v);
  } catch {
    /* не сохранилось — обновление проверим в следующий раз */
  }
};

export function startVersionWatch() {
  if (typeof window === 'undefined') return () => undefined;

  tidyUrl();
  let cancelled = false;

  const check = async () => {
    const fresh = await fetchBuild();
    if (cancelled || !fresh) return;
    // первый запуск на новом устройстве: просто запоминаем
    const known = lsGet(KEY);
    if (!known) {
      lsSet(KEY, fresh);
      return;
    }
    if (fresh === BUILD || fresh === known) {
      if (fresh !== known) lsSet(KEY, fresh);
      return;
    }
    if (lsGet(RELOAD_FLAG) === fresh) return;

    lsSet(RELOAD_FLAG, fresh);
    lsSet(KEY, fresh);
    const reg = await navigator.serviceWorker?.getRegistration?.().catch(() => undefined);
    await reg?.update?.().catch(() => undefined);
    await clearCaches();
    // уникальный адрес обходит кэш CDN; параметр сразу убираем из строки, чтобы
    // ссылка оставалась чистой
    const url = new URL(window.location.href);
    url.searchParams.set('_v', fresh);
    window.location.replace(url.toString());
  };

  const timer = window.setTimeout(() => void check(), 4000);
  const onVisible = () => {
    if (!document.hidden) void check();
  };
  document.addEventListener('visibilitychange', onVisible);
  window.addEventListener('online', onVisible);

  return () => {
    cancelled = true;
    window.clearTimeout(timer);
    document.removeEventListener('visibilitychange', onVisible);
    window.removeEventListener('online', onVisible);
  };
}
