/* NovoStroy service worker.
 * Задача — не «офлайн ради офлайна», а предсказуемая загрузка:
 * старая версия не должна залипать в браузере. Поэтому кэш именуется по билду
 * (id подставляет сборка), а на каждой навигации сверяем version.json.
 */
const BUILD = '__BUILD_ID__';
const CACHE = `novostroy-${BUILD}`;
const SHELL = ['./', './index.html', './favicon.svg', './manifest.webmanifest', './version.json'];

self.addEventListener('install', (e) => {
  e.waitUntil(
    caches
      .open(CACHE)
      .then((c) => c.addAll(SHELL).catch(() => undefined))
      .then(() => self.skipWaiting()),
  );
});

self.addEventListener('activate', (e) => {
  e.waitUntil(
    caches
      .keys()
      .then((keys) => Promise.all(keys.filter((k) => k !== CACHE).map((k) => caches.delete(k))))
      .then(() => self.clients.claim()),
  );
});

self.addEventListener('message', (e) => {
  if (e.data === 'skip-waiting') self.skipWaiting();
});

self.addEventListener('fetch', (e) => {
  const req = e.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (url.origin !== self.location.origin) return;
  // данные пользователя и сессии никогда не кэшируем: чужой ответ после выхода — это утечка
  if (url.pathname.startsWith('/api/') || url.pathname === '/api') return;
  // версия и html всегда из сети: иначе демо показывает прошлую сборку
  if (url.pathname.endsWith('/version.json')) return;

  if (req.mode === 'navigate') {
    e.respondWith(
      fetch(req)
        .then((res) => {
          if (res.ok) {
            const copy = res.clone();
            caches.open(CACHE).then((c) => c.put('./index.html', copy)).catch(() => undefined);
          }
          return res;
        })
        .catch(() => caches.match('./index.html').then((r) => r || Response.error())),
    );
    return;
  }

  // статика: из кэша сразу, обновляем в фоне
  e.respondWith(
    caches.match(req).then((hit) => {
      const net = fetch(req)
        .then((res) => {
          if (res.ok) {
            const copy = res.clone();
            caches.open(CACHE).then((c) => c.put(req, copy)).catch(() => undefined);
          }
          return res;
        })
        .catch(() => hit || Response.error());
      return hit || net;
    }),
  );
});
