/* TIME LOCK service worker: works offline, opens the app from a reminder, receives push alerts. */
try { importScripts('config.js'); } catch (e) {}
if (self.TIMELOCK_CONFIG && /^[0-9a-f-]{36}$/i.test(self.TIMELOCK_CONFIG.oneSignalAppId || '')) {
  try { importScripts('https://cdn.onesignal.com/sdks/web/v16/OneSignalSDK.sw.js'); } catch (e) {}
}
const CACHE = 'timelock-v6';
const SHELL = ['./', 'index.html', 'styles.css', 'app.js', 'config.js', 'manifest.webmanifest',
  'icons/icon-192.png', 'icons/icon-512.png', 'icons/maskable-512.png', 'icons/apple-touch-icon.png', 'icons/badge-96.png',
  'fonts/Inter-Regular.woff2', 'fonts/Inter-SemiBold.woff2', 'fonts/Inter-Bold.woff2',
  'fonts/InterDisplay-Bold.woff2', 'fonts/InterDisplay-Black.woff2', 'fonts/Caladea-Italic.woff2'];

self.addEventListener('install', e => {
  // cache: 'reload' skips the browser's own HTTP cache, so an update always gets the new files
  e.waitUntil(caches.open(CACHE).then(c => c.addAll(SHELL.map(u => new Request(u, { cache: 'reload' })))).then(() => self.skipWaiting()));
});
self.addEventListener('activate', e => {
  e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k !== CACHE).map(k => caches.delete(k)))).then(() => self.clients.claim()));
});
self.addEventListener('fetch', e => {
  const req = e.request;
  if (req.method !== 'GET' || new URL(req.url).origin !== location.origin) return;
  const url = new URL(req.url);
  // config.js and the page itself: try the network first, so new videos and updates show up
  if (url.pathname.endsWith('config.js') || req.mode === 'navigate') {
    e.respondWith(fetch(req).then(r => { const copy = r.clone(); caches.open(CACHE).then(c => c.put(req.mode === 'navigate' ? 'index.html' : req, copy)); return r; })
      .catch(() => caches.match(req.mode === 'navigate' ? 'index.html' : req)));
    return;
  }
  e.respondWith(caches.match(req).then(hit => hit || fetch(req).then(r => { const copy = r.clone(); caches.open(CACHE).then(c => c.put(req, copy)); return r; })));
});
self.addEventListener('notificationclick', e => {
  if (!(e.notification.data && e.notification.data.tl)) return; // push alerts are opened by OneSignal
  e.notification.close();
  const target = (e.notification.data && e.notification.data.url) || './';
  e.waitUntil(self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then(list => {
    for (const c of list) if ('focus' in c) return c.focus();
    return self.clients.openWindow(target);
  }));
});
