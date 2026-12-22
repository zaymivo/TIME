/* The old TIME LOCK lived here. This worker removes itself and its saved files,
   and sends open pages to the new app at ./time-lock/. */
self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', e => {
  e.waitUntil((async () => {
    await caches.delete('timelock-v1');
    await self.registration.unregister();
    const list = await self.clients.matchAll({ type: 'window' });
    for (const c of list) { try { if (!new URL(c.url).pathname.includes('/time-lock/')) c.navigate('./time-lock/'); } catch (e) {} }
  })());
});
