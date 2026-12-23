import spec from '../../../core/forms.json';
import type { Body } from '../world/chibi';
import type { Sound } from '../sound/shaper';
import type { Track } from '../music/types';

export interface Form { id: string; name: string; line: string; hue: number; sound: Sound; body: Body; music: number[] | null; words?: string }
export const CORE = `${import.meta.env.BASE_URL}core/`;

const named = <T,>(keys: string[], values: number[]) => Object.fromEntries(keys.map((k, i) => [k, values[i]])) as T;
const unit = (v: number[]) => { const l = Math.hypot(...v) || 1; return v.map((x) => x / l); };
const from = (v: ArrayLike<number>, centre: number[]) => unit(centre.map((c, i) => v[i] - c));

export const YOU: Form = { id: 'you', name: 'Just me', line: 'The song as it was made', hue: 152, music: null, sound: named(spec.sound, spec.sound.map(() => 0)), body: named(spec.body, spec.body.map((k) => ({ bulk: 0.35, tall: 0.55, eyes: 0.3 })[k] ?? 0)) };
export const FORMS: Form[] = [YOU, ...spec.forms.map((f) => ({ ...f, sound: named<Sound>(spec.sound, f.sound), body: named<Body>(spec.body, f.body) }))];
export const SONGS: Track[] = spec.songs.map((s) => ({ id: `kaze-${s.id}`, title: s.title, artist: 'Kaze', album: s.album, duration: s.duration, url: `${CORE}songs/${s.id}.mp3`, source: 'demo', music: s.music }));

/** How well a song suits a character: about -0.6 to 0.7, higher is closer. */
export function suits(form: Form, track: Track) {
  if (!form.music || !track.music) return 0;
  const a = from(form.music, spec.centre), b = from(track.music, spec.songCentre);
  return a.reduce((sum, v, i) => sum + v * b[i], 0);
}
/** Best songs first. Songs Kaze has not heard yet go last. */
export function ranked(form: Form, tracks: Track[]) {
  if (!form.music) return tracks;
  return tracks.map((t) => [t.music ? suits(form, t) : -9, t] as const).sort((a, b) => b[0] - a[0]).map(([, t]) => t);
}
const heardWords = spec.heard.map((h) => ({ word: h.word, at: from(h.music, spec.centre) }));
export function heard(track: Track, count = 3) {
  if (!track.music) return [];
  const b = from(track.music, spec.songCentre);
  return heardWords.map((h) => ({ word: h.word, fit: h.at.reduce((sum, v, i) => sum + v * b[i], 0) })).sort((x, y) => y.fit - x.fit).slice(0, count).map((h) => h.word);
}

const SAYS: Array<[keyof Sound, number, string]> = [['rate', -0.12, 'slower'], ['rate', 0.12, 'faster'], ['bass', 0.35, 'heavy bass'], ['muffle', 0.3, 'muffled'], ['drive', 0.25, 'distorted'], ['crush', 0.25, 'pixelated'], ['space', 0.35, 'echoing halls'], ['echo', 0.25, 'repeating'], ['spin', 0.22, 'circling'], ['wobble', 0.25, 'wobbling'], ['ring', 0.22, 'robotic'], ['hollow', 0.25, 'voices stepping back'], ['treble', 0.3, 'bright']];
export function describe(sound: Sound) {
  const said = SAYS.map(([k, at, word]) => ({ word, by: at < 0 ? (sound[k] < at ? -sound[k] : 0) : sound[k] > at ? sound[k] : 0 })).filter((s) => s.by).sort((a, b) => b.by - a.by).slice(0, 3).map((s) => s.word);
  const line = said.join(', ') || 'close to the original';
  return line[0].toUpperCase() + line.slice(1);
}

let worker: Worker | undefined, next = 0;
const waiting = new Map<number, { done: (v: never) => void; fail: (e: Error) => void }>();
function ask<T>(job: Record<string, unknown>, move: Transferable[] = []) {
  if (!worker) {
    worker = new Worker(new URL('./worker.ts', import.meta.url), { type: 'module' });
    worker.onmessage = ({ data }) => { const w = waiting.get(data.id); waiting.delete(data.id); if (data.error) w?.fail(new Error(data.error)); else w?.done(data.ok as never); };
    worker.onerror = () => { waiting.forEach((w) => w.fail(new Error('Kaze’s AI could not start in this browser.'))); waiting.clear(); worker = undefined; };
  }
  return new Promise<T>((done, fail) => { const id = next++; waiting.set(id, { done, fail }); worker!.postMessage({ ...job, id, base: new URL(CORE, location.href).href }, move); });
}

/** Listens to three ten-second windows of a song. `mono` is 48 kHz. */
export async function listenTo(mono: Float32Array) {
  const size = 480000, windows = [0.15, 0.5, 0.85].map((p) => {
    const w = new Float32Array(size);
    if (mono.length >= size) w.set(mono.subarray(Math.floor((mono.length - size) * p)).subarray(0, size));
    else for (let i = 0; i < size; i += mono.length) w.set(mono.subarray(0, Math.min(mono.length, size - i)), i);
    return w;
  }).slice(0, mono.length >= size * 1.5 ? 3 : 1);
  return Array.from((await ask<{ music: Float32Array }>({ kind: 'listen', windows }, windows.map((w) => w.buffer))).music, (v) => Math.round(v * 1e4) / 1e4);
}

const within = (v: number, low: number) => Math.max(low, Math.min(1, Math.abs(v) < 0.06 ? 0 : v));
/** Turns "a tired wizard walking home in the rain" into a form for the dial. */
export async function become(words: string): Promise<Form> {
  const text = words.trim().replace(/\s+/g, ' ').slice(0, 90);
  const out = await ask<{ music: Float32Array; sound: number[]; body: number[]; hue: number }>({ kind: 'read', text });
  const sound = named<Sound>(spec.sound, out.sound.map((v, i) => within(v, ['rate', 'treble'].includes(spec.sound[i]) ? -1 : 0)));
  const short = text.replace(/^(i am|i'm|i’m|im|play as|become|be|like)\s+/i, '').replace(/^(a|an|the)\s+/i, '');
  return { id: `be-${text.toLowerCase()}`, name: short[0].toUpperCase() + short.slice(1), line: describe(sound), hue: Math.round(out.hue), sound, body: named<Body>(spec.body, out.body.map((v) => within(v, 0))), music: Array.from(out.music), words: text };
}
