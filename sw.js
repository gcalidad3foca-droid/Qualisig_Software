/* Qualisig · service worker: permite instalar la app y abrirla rápido.
   La app se abre al instante desde la copia guardada y se actualiza en segundo plano
   (la nueva versión se ve en la siguiente apertura). Firebase y la IA nunca se guardan. */
const VERSION = 'qualisig-2026-12-22a';
const SHELL = ['./', './index.html', './Lista_Habilitacion_3100.html', './Lista_Verificacion_FOCA.html', './Lista_Verificacion_VIU.html', './manifest.webmanifest', './icon-192.png', './icon-512.png'];
const STATIC = /(^|\.)(cdnjs\.cloudflare\.com|fonts\.googleapis\.com|fonts\.gstatic\.com|cdn\.jsdelivr\.net|unpkg\.com)$/;
const SKIP = /(firebaseio\.com|firebasedatabase\.app|identitytoolkit|securetoken|googleapis\.com\/(identitytoolkit|token)|workers\.dev|google-analytics)/;

self.addEventListener('install', e => {
  e.waitUntil(caches.open(VERSION).then(c => Promise.allSettled(SHELL.map(u => c.add(new Request(u, { cache: 'reload' }))))));
  self.skipWaiting();
});
self.addEventListener('activate', e => {
  e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k !== VERSION && !k.startsWith('qualisig-motor')).map(k => caches.delete(k)))).then(() => self.clients.claim()));
});
const keep = (req, res) => { if (res && res.ok && res.type !== 'opaque') caches.open(VERSION).then(c => c.put(req, res)).catch(() => {}); };
self.addEventListener('fetch', e => {
  const r = e.request; if (r.method !== 'GET') return;
  const u = new URL(r.url); if (SKIP.test(u.href)) return;
  // Motor de documentos (LibreOffice): necesita aislamiento del origen para poder funcionar
  if (u.origin === location.origin && /\/motor(\.html$|\/)/.test(u.pathname)) {
    if (/\.gz\.\d$/.test(u.pathname)) return;   // los trozos grandes los guarda motor.html
    e.respondWith(fetch(r).then(res => { if (res.ok) caches.open('qualisig-motor-v1').then(c => c.put(u.pathname, res.clone())).catch(() => {}); return res.clone(); })
      .catch(() => caches.match(u.pathname)).then(res => {
        const h = new Headers(res.headers);
        h.set('Cross-Origin-Opener-Policy', 'same-origin'); h.set('Cross-Origin-Embedder-Policy', 'require-corp'); h.set('Cross-Origin-Resource-Policy', 'same-origin');
        h.set('Document-Isolation-Policy', 'isolate-and-require-corp');   // permite el motor oculto dentro de Qualisig
        return new Response(res.body, { status: res.status, statusText: res.statusText, headers: h });
      }));
    return;
  }
  if (r.destination === 'iframe') return;
  const page = r.mode === 'navigate' || (u.origin === location.origin && /(\.html?|\/)$/.test(u.pathname));
  if (page) {
    e.respondWith(caches.match(r, { ignoreSearch: true }).then(m => {
      const net = fetch(r).then(res => { keep(r, res.clone()); return res; }).catch(() => m || (r.destination === 'document' ? caches.match('./index.html') : Response.error()));
      if (m) { e.waitUntil(net.catch(() => {})); return m; }
      return net;
    }));
    return;
  }
  if (/^\/firebasejs\//.test(u.pathname) && u.hostname === 'www.gstatic.com') {
    e.respondWith(caches.match(r).then(m => m || fetch(r).then(res => { keep(r, res.clone()); return res; })));
    return;
  }
  if (u.origin === location.origin || STATIC.test(u.hostname)) {
    e.respondWith(caches.match(r).then(m => { const net = fetch(r).then(res => { keep(r, res.clone()); return res; }).catch(() => m); return m || net; }));
  }
});
