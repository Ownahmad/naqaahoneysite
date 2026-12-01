/* Naqaa Honey dashboard service worker: shows the new-order notification even when the dashboard is closed,
   and tapping it opens the dashboard (or focuses it and refreshes the list). It caches nothing. */
self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', e => e.waitUntil(self.clients.claim()));

self.addEventListener('push', e => {
  let d = {};
  try { d = e.data ? e.data.json() : {}; } catch { d = { body: e.data ? e.data.text() : '' }; }
  e.waitUntil(self.registration.showNotification(d.title || 'طلب جديد بعسل النقاء', {
    body: d.body || 'افتح اللوحة لتشوفه.',
    icon: '/admin-icon-192.png',
    badge: '/admin-icon-192.png',
    tag: d.tag || 'naqaa-order',
    renotify: true,
    requireInteraction: true,
    dir: 'rtl',
    lang: 'ar',
    data: { url: d.url || '/admin' },
  }));
});

self.addEventListener('notificationclick', e => {
  e.notification.close();
  const url = new URL(e.notification.data?.url || '/admin', self.location.origin).href;
  e.waitUntil((async () => {
    const wins = await self.clients.matchAll({ type: 'window', includeUncontrolled: true });
    for (const w of wins) {
      if (new URL(w.url).pathname.startsWith('/admin')) { await w.focus(); w.postMessage({ type: 'refresh' }); return; }
    }
    await self.clients.openWindow(url);
  })());
});
