/* Keeps Kaze working with no internet. The build fills in the lists below. */
const VERSION = '__VERSION__', SHELL = __SHELL__, SONGS = __SONGS__, MIND = __MIND__;
const APP = `kaze-app-${VERSION}`, MEDIA = 'kaze-media-2';

self.addEventListener('install', (e) => e.waitUntil(caches.open(APP).then((c) => c.addAll(SHELL.map((u) => new Request(u, { cache: 'reload' }))))));
self.addEventListener('activate', (e) => e.waitUntil((async () => {
  for (const name of await caches.keys()) if (name.startsWith('kaze-') && name !== APP && name !== MEDIA) await caches.delete(name);
  const media = await caches.open(MEDIA), wanted = new Set([...SONGS, ...MIND].map((u) => new URL(u, self.registration.scope).href));
  for (const old of await media.keys()) if (!wanted.has(old.url)) await media.delete(old);
  await self.clients.claim();
})()));
self.addEventListener('message', (e) => {
  if (e.data?.kind !== 'keep') return;
  e.waitUntil((async () => {
    const media = await caches.open(MEDIA), all = e.data.all ? [...SONGS, ...MIND] : SONGS; let done = 0;
    for (const u of all) { try { if (!(await media.match(u))) { const r = await fetch(u); if (!r.ok) throw new Error(String(r.status)); await media.put(u, r); } done++; } catch { /* try again next time */ } e.source?.postMessage({ kind: 'kept', done, of: all.length }); }
  })());
});
self.addEventListener('fetch', (e) => {
  const url = new URL(e.request.url); if (e.request.method !== 'GET' || url.origin !== location.origin || !url.href.startsWith(self.registration.scope)) return;
  e.respondWith((async () => {
    const page = e.request.mode === 'navigate', kept = await caches.match(page ? './' : e.request, { ignoreSearch: true, ignoreVary: true }); if (kept) return kept;
    const reply = await fetch(e.request), rel = `./${url.href.slice(self.registration.scope.length)}`;
    if (reply.status === 200 && [...SONGS, ...MIND].includes(rel)) { const copy = reply.clone(); e.waitUntil(caches.open(MEDIA).then((c) => c.put(e.request, copy)).catch(() => undefined)); }
    return reply;
  })());
});
