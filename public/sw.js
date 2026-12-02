// Guarda o site para abrir rápido e sem internet, e mostra as notificações da agenda.
const CACHE = 'mapv-v2';
const ARQUIVOS = ['/', '/estilo.css', '/app.js', '/icones.js', '/recorrencia.js', '/logo.png', '/manifest.webmanifest'];
self.addEventListener('install', (e) => { e.waitUntil(caches.open(CACHE).then((c) => c.addAll(ARQUIVOS))); self.skipWaiting(); });
self.addEventListener('activate', (e) => { e.waitUntil(caches.keys().then((ks) => Promise.all(ks.filter((k) => k !== CACHE).map((k) => caches.delete(k))))); self.clients.claim(); });
self.addEventListener('fetch', (e) => {
  const u = new URL(e.request.url);
  if (e.request.method !== 'GET' || u.pathname.startsWith('/api/') || u.origin !== location.origin) return;
  e.respondWith(fetch(e.request).then((r) => { const c = r.clone(); caches.open(CACHE).then((k) => k.put(e.request, c)); return r; }).catch(() => caches.match(e.request).then((r) => r || caches.match('/'))));
});

// Notificações
self.addEventListener('push', (e) => {
  let m = {};
  try { m = e.data ? e.data.json() : {}; } catch { m = { titulo: 'Agenda MAPV', corpo: e.data?.text() || '' }; }
  e.waitUntil((async () => {
    await self.registration.showNotification(m.titulo || 'Agenda MAPV', {
      body: m.corpo || '', icon: '/icons/icon-192.png', badge: '/icons/icon-192.png', tag: m.tag, data: { url: m.url || '/' },
    });
    // avisa as abas abertas para recarregar a agenda
    const abas = await self.clients.matchAll({ type: 'window' });
    abas.forEach((c) => c.postMessage({ tipo: 'atualizar' }));
  })());
});
self.addEventListener('notificationclick', (e) => {
  e.notification.close();
  const url = e.notification.data?.url || '/';
  e.waitUntil(self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then((abas) => {
    const aberta = abas.find((c) => new URL(c.url).origin === location.origin);
    if (aberta) { aberta.navigate(url).catch(() => {}); return aberta.focus(); }
    return self.clients.openWindow(url);
  }));
});
