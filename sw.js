// 画面の部品だけを保存する。部員の情報やApps Scriptとの通信は、絶対に保存しない。
const CACHE = 'skate-shell-v6';
const SHELL = ['index.html', 'app.html', 'live.js', 'app.webmanifest', 'style.css', 'app.js', 'store.js', 'data.js', 'config.js', 'manifest.webmanifest', 'icons/icon-192.png']
  .map(f => new URL(f, self.registration.scope).href);

self.addEventListener('install', e => e.waitUntil(caches.open(CACHE).then(c => c.addAll(SHELL)).then(() => self.skipWaiting())));
self.addEventListener('activate', e => e.waitUntil(
  caches.keys().then(ks => Promise.all(ks.filter(k => k.startsWith('skate-shell-') && k !== CACHE).map(k => caches.delete(k)))).then(() => self.clients.claim())));

// 通信できるときは常に最新を使い、できないときだけ保存した部品を使う。
self.addEventListener('fetch', e => {
  const { request: r } = e, u = new URL(r.url);
  const path = u.origin + u.pathname, key = path === self.registration.scope ? SHELL[0] : path;
  if (r.method !== 'GET' || u.origin !== location.origin || !SHELL.includes(key)) return;
  e.respondWith(fetch(r).then(res => {
    if (res.ok) { const copy = res.clone(); e.waitUntil(caches.open(CACHE).then(c => c.put(key, copy))); }
    return res;
  }).catch(async () => (await caches.match(key)) || Response.error()));
});
