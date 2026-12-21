/* Red de Agua - service worker: notificaciones y numerito sobre el ícono. */
const API = 'https://script.google.com/macros/s/AKfycbwRZ7qQdlUu0hbCA3tj8vyEfb2A7EGrSlED3AtwpUytEIHjiohnzkqI9RcIts4YR36Y/exec';
const ESTADO = 'red-de-agua-estado';

self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', (e) => e.waitUntil(self.clients.claim()));

async function leer(clave, porDefecto) {
  const r = await (await caches.open(ESTADO)).match('/' + clave);
  return r ? r.json() : porDefecto;
}
async function guardar(clave, valor) {
  await (await caches.open(ESTADO)).put('/' + clave, new Response(JSON.stringify(valor)));
}

function textoEvento(ev) {
  if (ev.tipo === 'reparada') {
    return {
      titulo: '✅ Reparado: ' + ev.ubicacion,
      cuerpo: ev.descripcion + (ev.quien ? ' — marcado por ' + ev.quien : '')
    };
  }
  return {
    titulo: (ev.prioridad === 'Urgente' ? '🚨 Aviso urgente: ' : '💧 Nuevo aviso: ') + ev.ubicacion,
    cuerpo: ev.descripcion + (ev.quien ? ' — avisó ' + ev.quien : '')
  };
}

self.addEventListener('push', (e) => e.waitUntil((async () => {
  const desde = await leer('ultimo', 0);
  let eventos = [];
  try {
    const r = await fetch(API + '?accion=novedades&desde=' + desde, { cache: 'no-store' });
    eventos = (await r.json()).eventos || [];
  } catch (err) { /* sin conexión: mostramos un aviso genérico */ }

  const noLeidos = (await leer('noLeidos', 0)) + Math.max(eventos.length, 1);
  await guardar('noLeidos', noLeidos);
  if (eventos.length) await guardar('ultimo', eventos[0].ts);
  if (self.navigator.setAppBadge) await self.navigator.setAppBadge(noLeidos).catch(() => {});

  const lista = eventos.length ? eventos.slice(0, 3).reverse() : [null];
  for (const ev of lista) {
    const t = ev ? textoEvento(ev) : { titulo: 'Red de Agua', cuerpo: 'Hay novedades en los avisos de reparación.' };
    await self.registration.showNotification(t.titulo, {
      body: t.cuerpo,
      icon: 'icon-192.png',
      badge: 'icon-192.png',
      tag: ev ? 'ev-' + ev.ts : 'red-de-agua',
      data: { url: './' }
    });
  }
})()));

self.addEventListener('notificationclick', (e) => {
  e.notification.close();
  e.waitUntil((async () => {
    const abiertas = await self.clients.matchAll({ type: 'window', includeUncontrolled: true });
    for (const c of abiertas) {
      c.postMessage('recargar');
      if ('focus' in c) return c.focus();
    }
    return self.clients.openWindow('./');
  })());
});

/* La app avisa que se abrió: se borra el numerito. */
self.addEventListener('message', (e) => {
  if (e.data === 'leido') {
    e.waitUntil((async () => {
      await guardar('noLeidos', 0);
      if (self.navigator.clearAppBadge) await self.navigator.clearAppBadge().catch(() => {});
      const notis = await self.registration.getNotifications();
      notis.forEach((n) => n.close());
    })());
  }
});
