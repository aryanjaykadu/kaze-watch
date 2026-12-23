import { SCENES, type SceneName } from '../world/scenes';
import { chibi, type Look } from '../world/chibi';
import { YOU } from '../mind/mind';
import type { Track } from './types';

const HOME: Array<[string, SceneName, number]> = [['waterline', 'seaside', 0], ['brick', 'sunset', 1], ['overclock', 'meadow', 2], ['nave', 'misty', 3], ['coin', 'spring', 4], ['benthic', 'deep', 5], ['perigee', 'night', 1], ['dust', 'autumn', 0], ['kerosene', 'sunset', 2], ['podium', 'golden', 3], ['windowsill', 'winter', 5]];
const names = Object.keys(SCENES) as SceneName[];
function dice(text: string) { let h = 2166136261; for (const c of text) h = Math.imul(h ^ c.codePointAt(0)!, 16777619); return (h ^ (h >>> 13)) >>> 0; }

/** Every song has a place it belongs to, and it is always the same one. */
export function placeOf(track: Track) { const home = track.source === 'demo' && HOME.find(([k]) => track.id.includes(k)); return SCENES[home ? home[1] : names[dice(`${track.artist}\u0000${track.title}`) % names.length]]; }
export function hairOf(track: Track) { const home = track.source === 'demo' && HOME.find(([k]) => track.id.includes(k)); return home ? home[2] : dice(track.title) % 6; }

const kept = new Map<string, string>();
/** A little postcard of the song's place, used wherever it has no cover of its own. */
export function postcard(track: Track, look: Look = { body: YOU.body, hue: YOU.hue }) {
  if (track.cover) return track.cover; const key = `${track.id}|${look.hue}`; let url = kept.get(key); if (url) return url;
  const s = placeOf(track), c = s.colours, d = dice(track.title), hue = [152, 12, 205, 262, 40, 330][d % 6], who = chibi({ ...look, hue: look.hue === YOU.hue ? hue : look.hue, seed: hairOf(track) }, { still: true, sticker: true }).replace('<svg class="chibi still"', '<svg x="26" y="17" width="68" height="88.500"');
  const x = 24 + d % 60, cloud = (cx: number, cy: number, k: number, f: string) => `<g fill="${f}" transform="translate(${cx} ${cy}) scale(${k})"><circle cx="0" cy="0" r="12"/><circle cx="13" cy="-7" r="14"/><circle cx="29" cy="-1" r="12"/><circle cx="41" cy="4" r="8"/><rect x="-11" y="1" width="58" height="11" rx="5.500"/></g>`;
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 120 120"><defs><linearGradient id="s" x2="0" y2="1"><stop stop-color="${c[0]}"/><stop offset=".45" stop-color="${c[1]}"/><stop offset=".8" stop-color="${c[2]}"/></linearGradient></defs><rect width="120" height="120" fill="url(#s)"/><circle cx="${120 - x}" cy="24" r="9" fill="${c[11]}"/>${cloud(x - 30, 58, 0.9, c[4])}${cloud(x + 26, 66, 0.75, c[3])}<path d="M0 78C24 68 44 74 66 72S104 66 120 72V120H0Z" fill="${c[7]}"/><path d="M0 92C30 80 76 82 120 90V120H0Z" fill="${c[9]}"/><path d="M0 92C30 80 76 82 120 90V94C78 86 32 85 0 97Z" fill="${c[8]}"/>${who}</svg>`;
  url = `data:image/svg+xml;utf8,${encodeURIComponent(svg)}`; kept.set(key, url); return url;
}
/** Lock screens want a real picture, so the postcard is turned into one. */
export async function photo(track: Track, look?: Look) { const src = postcard(track, look); if (!src.startsWith('data:image/svg')) return src; const i = new Image(); i.src = src; await i.decode(); const c = document.createElement('canvas'); c.width = c.height = 512; c.getContext('2d')!.drawImage(i, 0, 0, 512, 512); return c.toDataURL('image/jpeg', 0.9); }
