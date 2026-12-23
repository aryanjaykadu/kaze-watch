import { mapAudiusTrack } from './catalog';
import type { AudiusTrack, Track } from './types';

const plain = (v: unknown) => (Array.isArray(v) ? v[0] : v) as string | undefined;
function licence(url = '') { if (/publicdomain|zero/.test(url)) return 'Public domain'; const m = /licenses\/([a-z-]+)/.exec(url); return m ? `CC ${m[1].toUpperCase()}` : 'Free licence'; }
const tidy = (v: string) => v.replace(/^.*\//, '').replace(/\.mp3$/i, '').replace(/_/g, ' ').replace(/^\s*\d{1,3}\s*[.)-]+\s*/, '').replace(/\s+/g, ' ').trim() || 'Untitled';
function seconds(v?: string) { if (!v) return 0; if (v.includes(':')) return v.split(':').reduce((s, p) => s * 60 + Number(p), 0); return Number(v) || 0; }

/** Creative Commons albums that small record labels gave to the Internet Archive. All of these may be saved. */
async function archive(query: string, signal: AbortSignal): Promise<Track[]> {
  const words = query.replace(/[^\p{L}\p{N} ]/gu, ' ').trim(), p = new URLSearchParams({ q: `mediatype:audio AND collection:netlabels AND licenseurl:* AND (${words || 'ambient'})`, rows: '7', output: 'json', 'sort[]': 'downloads desc' }); for (const f of ['identifier', 'title', 'creator', 'licenseurl']) p.append('fl[]', f);
  const reply = await fetch(`https://archive.org/advancedsearch.php?${p}`, { signal }); if (!reply.ok) throw new Error('The Internet Archive is busy. Try again in a moment.');
  const albums = ((await reply.json()) as { response: { docs: Array<Record<string, unknown>> } }).response.docs;
  const found = await Promise.all(albums.map(async (a) => {
    try {
      const id = String(a.identifier), files = ((await (await fetch(`https://archive.org/metadata/${id}/files`, { signal })).json()) as { result?: Array<Record<string, string>> }).result || [];
      return files.filter((f) => /\.mp3$/i.test(f.name) && seconds(f.length) > 45 && seconds(f.length) < 720 && !/_(64kb|vbr)\.mp3$/i.test(f.name)).slice(0, 3).map((f): Track => ({ id: `ia-${id}-${f.name}`, title: tidy(f.title || f.name), artist: f.artist || f.creator || plain(a.creator) || 'Unknown artist', album: plain(a.title) || id, duration: seconds(f.length), url: `https://archive.org/download/${id}/${f.name.split('/').map(encodeURIComponent).join('/')}`, source: 'archive', keep: `${licence(plain(a.licenseurl))} · Internet Archive` }));
    } catch { return []; }
  }));
  const out: Track[] = []; for (let i = 0; i < 3; i++) for (const list of found) if (list[i]) out.push(list[i]); return out;
}
/** Audius streams everything, but only some artists allow downloads. */
async function audius(query: string, signal: AbortSignal): Promise<Track[]> {
  const reply = await fetch(`https://api.audius.co/v1/tracks/search?${new URLSearchParams({ query, limit: '30', app_name: 'Kaze' })}`, { signal }); if (!reply.ok) return [];
  const list = ((await reply.json()) as { data?: Array<AudiusTrack & { is_downloadable?: boolean; is_download_gated?: boolean; is_stream_gated?: boolean; license?: string }> }).data || [];
  return list.filter((t) => t.is_streamable !== false && !t.is_stream_gated && t.duration > 45 && t.duration < 720).map((t) => ({ ...mapAudiusTrack(t), keep: t.is_downloadable && !t.is_download_gated ? 'Artist allows saving · Audius' : undefined })).sort((a, b) => Number(!!b.keep) - Number(!!a.keep)).slice(0, 14);
}
export async function findFree(query: string, signal: AbortSignal) { const [a, b] = await Promise.allSettled([archive(query, signal), audius(query, signal)]); if (signal.aborted) throw new DOMException('', 'AbortError'); const songs = [...(a.status === 'fulfilled' ? a.value : []), ...(b.status === 'fulfilled' ? b.value : [])]; if (!songs.length && a.status === 'rejected') throw a.reason; return songs.sort((x, y) => Number(!!y.keep) - Number(!!x.keep)); }
