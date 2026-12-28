// Работи само за известията. Страници и писма не се пазят на устройството.
self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', (e) => e.waitUntil(self.clients.claim()));
self.addEventListener('push', (e) => {
  let x = {};
  try { x = e.data.json(); } catch { /* показва се общото съобщение */ }
  e.waitUntil(self.registration.showNotification(x.zaglavie ?? 'Support', { body: x.tekst ?? 'Има новини по тикетите.', tag: x.etiket, renotify: Boolean(x.etiket), icon: '/brand/icon-192.png', lang: 'bg', data: { adres: x.adres ?? '/ekip/' } }));
});
self.addEventListener('notificationclick', (e) => {
  e.notification.close();
  const adres = new URL(e.notification.data?.adres ?? '/ekip/', self.location.origin);
  if (adres.origin !== self.location.origin) return;
  e.waitUntil((async () => {
    // Отвореният прозорец може да пази недописано писмо, затова се сменя само екранът в него; черновата се записва сама.
    const [otvoren] = (await self.clients.matchAll({ type: 'window' })).filter((k) => new URL(k.url).pathname === '/ekip/');
    if (!otvoren) return self.clients.openWindow(adres.href);
    await otvoren.focus();
    otvoren.postMessage({ kam: adres.hash });
  })());
});
