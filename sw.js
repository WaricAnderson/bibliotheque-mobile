// La page s'ouvre sans réseau. Les données (donnees.json) sont gérées par mobile.js.
const C = 'bibliotheque-page', F = ['./', 'mobile.css', 'mobile.js', 'manifest.webmanifest', 'icone-192.png'];
self.addEventListener('install', e => e.waitUntil(caches.open(C).then(c => c.addAll(F.map(f => new Request(f, { cache: 'reload' })))).then(() => self.skipWaiting())));
self.addEventListener('activate', e => e.waitUntil(self.clients.claim()));
self.addEventListener('fetch', e => {
  if (e.request.method !== 'GET' || !e.request.url.startsWith(self.registration.scope) || e.request.url.includes('donnees.json')) return;
  e.respondWith((async () => { // copie gardée d'abord, puis mise à jour en arrière-plan pour la prochaine ouverture
    const c = await caches.open(C), k = await c.match(e.request, { ignoreSearch: true }), n = fetch(e.request.url, { cache: 'no-cache' }).then(async r => { if (r.ok) await c.put(e.request, r.clone()); return r; });
    if (!k) return n; e.waitUntil(n.catch(() => { })); return k;
  })());
});
