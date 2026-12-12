/* UniTask service worker
 *   - makes the app work offline: every file the page uses is cached on install
 *     (the list is read from index.html, so it never goes stale). Requests go
 *     "network first": online you always get the latest version (and the cache
 *     is refreshed); offline the cached copy is served
 *   - shows deadline reminders on phones and opens the app when one is tapped
 * The API of the UniTask server (/api/) is never cached.
 */
const CACHE = 'unitask-v2';

async function precache() {
  const cache = await caches.open(CACHE);
  const html = await (await fetch('index.html', { cache: 'no-cache' })).text();
  const files = [...html.matchAll(/(?:src|href)="((?:assets\/|manifest)[^"#]+)"/g)].map((m) => m[1]);
  const urls = ['./', 'index.html', ...new Set(files), 'assets/icons/icon-192.png', 'assets/icons/icon-512.png'];
  await cache.addAll(urls.map((u) => new Request(u, { cache: 'reload' })));
}

self.addEventListener('install', (e) => {
  self.skipWaiting();
  e.waitUntil(precache());
});
self.addEventListener('activate', (e) => e.waitUntil(Promise.all([
  caches.delete('unitask-v1'), self.clients.claim()
])));

self.addEventListener('fetch', (e) => {
  const url = new URL(e.request.url);
  if (e.request.method !== 'GET' || url.origin !== location.origin || url.pathname.includes('/api/')) return;
  // the app shell is stored under one key; other pages opened directly (an icon, the manifest) keep their own
  const shell = e.request.mode === 'navigate' && new URL('./', location.href).pathname === url.pathname.replace(/index\.html$/, '');
  const key = shell ? 'index.html' : e.request;
  e.respondWith(caches.open(CACHE).then(async (cache) => {
    try {
      // "no-cache" = ask the server whether the file changed (a cheap 304 when it did not)
      // (a navigation request cannot be copied with options, so it is fetched by URL)
      const res = await fetch(e.request.mode === 'navigate' ? e.request.url : e.request, { cache: 'no-cache' });
      if (res.ok) e.waitUntil(cache.put(key, res.clone()));
      return res;
    } catch (err) {
      const cached = await cache.match(key, { ignoreSearch: true });
      if (cached) return cached;
      throw err;
    }
  }));
});

self.addEventListener('notificationclick', (e) => {
  e.notification.close();
  const url = (e.notification.data && e.notification.data.url) || './';
  e.waitUntil(self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then(async (tabs) => {
    const tab = tabs.find((t) => t.url.split('#')[0] === url.split('#')[0]);
    if (!tab) return self.clients.openWindow(url);
    await tab.focus();
    // navigate() only works for tabs this worker controls; focusing is enough otherwise
    return tab.navigate(url).catch(() => {});
  }));
});
