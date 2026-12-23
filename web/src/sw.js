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
/** Safari asks for songs a piece at a time and refuses a whole one in reply. */
async function part(kept, range) {
  const want = /^bytes=(\d+)-(\d*)$/.exec(range || ''); if (!want) return kept;
  const all = await kept.blob(), from = Number(want[1]), to = want[2] ? Math.min(Number(want[2]), all.size - 1) : all.size - 1;
  if (from >= all.size) return new Response(null, { status: 416, headers: { 'Content-Range': `bytes */${all.size}` } });
  return new Response(all.slice(from, to + 1), { status: 206, headers: { 'Content-Type': kept.headers.get('Content-Type') || 'audio/mpeg', 'Content-Range': `bytes ${from}-${to}/${all.size}`, 'Content-Length': String(to - from + 1), 'Accept-Ranges': 'bytes' } });
}
self.addEventListener('fetch', (e) => {
  const url = new URL(e.request.url); if (e.request.method !== 'GET' || url.origin !== location.origin || !url.href.startsWith(self.registration.scope)) return;
  e.respondWith((async () => {
    const page = e.request.mode === 'navigate', kept = await caches.match(page ? './' : e.request, { ignoreSearch: true, ignoreVary: true }); if (kept) return part(kept, e.request.headers.get('range'));
    const reply = await fetch(e.request), rel = `./${url.href.slice(self.registration.scope.length)}`;
    if (reply.status === 200 && [...SONGS, ...MIND].includes(rel)) { const copy = reply.clone(); e.waitUntil(caches.open(MEDIA).then((c) => c.put(e.request, copy)).catch(() => undefined)); }
    return reply;
  })());
});
