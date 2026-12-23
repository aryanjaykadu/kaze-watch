import { SONGS, YOU, become, listenTo, ranked, type Form } from './mind/mind';
import { loadLocalTracks, removeLocalTrack, saveLocalTrack } from './music/database';
import type { Track } from './music/types';
import { plain, speed, type Sound } from './sound/shaper';

export type Loop = 'off' | 'all' | 'one';
export interface State { tracks: Track[]; track: Track; playing: boolean; time: number; duration: number; shuffle: boolean; loop: Loop; liked: Set<string>; form: Form; working: string; problem: string; powerDown: number; bands: Uint8Array | null }
type Made = { url?: string; bands: Uint8Array | null };
const MOST = 12 * 60, KEY = 'kaze-player';

const saved = (() => { try { return JSON.parse(localStorage.getItem(KEY) || '{}') as { track?: string; shuffle?: boolean; loop?: Loop; liked?: string[] }; } catch { return {}; } })();

export class Player {
  readonly audio = new Audio();
  state: State = { tracks: SONGS, track: SONGS.find((t) => t.id === saved.track) || SONGS[0], playing: false, time: 0, duration: 0, shuffle: !!saved.shuffle, loop: saved.loop || 'all', liked: new Set(saved.liked || []), form: YOU, working: '', problem: '', powerDown: 0, bands: null };
  private listeners = new Set<() => void>(); private worker = new Worker(new URL('./sound/worker.ts', import.meta.url), { type: 'module' }); private jobs = new Map<number, (v: Made & { wav?: ArrayBuffer }) => void>(); private job = 0;
  private made = new Map<string, Promise<Made>>(); private files = new Map<string, Promise<string>>(); private loaded = ''; private ask = 0; private queue: string[] = []; private stopAt = 0; private unlocked = false;

  constructor() {
    this.state.duration = this.state.track.duration; this.audio.preload = 'auto';
    this.worker.onmessage = ({ data }) => { this.jobs.get(data.id)?.(data); this.jobs.delete(data.id); };
    const a = this.audio; a.addEventListener('play', () => { if (this.loaded) this.set({ playing: true }); }); a.addEventListener('pause', () => { if (!a.ended && this.loaded) this.set({ playing: false }); }); a.addEventListener('ended', () => this.ended());
    a.addEventListener('timeupdate', () => { this.set({ time: this.now }); if (a.duration - a.currentTime < 25) this.ready(this.neighbour(1), this.state.form); if (this.stopAt && Date.now() > this.stopAt) this.sleep(0, true); });
    a.addEventListener('error', () => { if (a.src && this.loaded) this.set({ playing: false, working: '', problem: 'This song could not be played.' }); });
    void loadLocalTracks().then((mine) => { if (!mine.length) return; mine.sort((x, y) => (y.added || 0) - (x.added || 0)); this.set({ tracks: [...mine, ...SONGS] }); const last = mine.find((t) => t.id === saved.track); if (last && !this.loaded) this.set({ track: last, duration: last.duration }); });
    this.controls();
  }
  subscribe = (f: () => void) => { this.listeners.add(f); return () => { this.listeners.delete(f); }; };
  snapshot = () => this.state;
  /** Song time in seconds, as the original recording counts it. */
  get now() { return this.audio.currentTime * speed(this.state.form.sound); }
  get frame() { return Math.floor(this.audio.currentTime * 30); }
  private set(next: Partial<State>) { this.state = { ...this.state, ...next }; if ('shuffle' in next || 'loop' in next || 'liked' in next || 'track' in next) { try { localStorage.setItem(KEY, JSON.stringify({ track: this.state.track.id, shuffle: this.state.shuffle, loop: this.state.loop, liked: [...this.state.liked] })); } catch { /* private window */ } } this.listeners.forEach((f) => f()); }

  private file(track: Track) {
    if (track.audioBlob) return Promise.resolve(track.url);
    if (!this.files.has(track.id)) { const f = fetch(track.url).then(async (r) => { if (!r.ok) throw new Error(navigator.onLine ? 'This song could not be downloaded.' : 'You’re offline, and this song isn’t on this device.'); return URL.createObjectURL(await r.blob()); }); f.catch(() => this.files.delete(track.id)); this.files.set(track.id, f); if (this.files.size > 24) { const [k, old] = this.files.entries().next().value!; if (k !== this.state.track.id) { this.files.delete(k); void old.then(URL.revokeObjectURL); } } }
    return this.files.get(track.id)!;
  }
  async decode(track: Track) { const data = await (await fetch(await this.file(track))).arrayBuffer(); const b = await new OfflineAudioContext(2, 1, 48000).decodeAudioData(data); return { l: b.getChannelData(0).slice(), r: b.getChannelData(b.numberOfChannels > 1 ? 1 : 0).slice() }; }
  /** Prepares a song in a form ahead of time, so nothing stalls when it is needed. */
  private ready(track: Track, form: Form) {
    const sound = plain(form.sound) || track.duration > MOST ? null : form.sound, key = `${track.id}|${sound ? form.id : ''}`;
    // Hour-long mixes would not fit in a phone's memory, so they play untouched and without the light show.
    if (track.duration > MOST) return { key, sound, work: Promise.resolve<Made>({ bands: null }) };
    if (!this.made.has(key)) {
      const work = this.decode(track).then(({ l, r }) => new Promise<Made>((done) => { const id = this.job++; this.jobs.set(id, (v) => done({ bands: v.bands, url: v.wav && URL.createObjectURL(new Blob([v.wav], { type: 'audio/wav' })) })); this.worker.postMessage({ id, l, r, sr: 48000, sound: sound as Sound | null }, [l.buffer, r.buffer]); }));
      work.catch(() => this.made.delete(key)); this.made.set(key, work); if (this.made.size > 5) for (const [k, old] of this.made) { if (k !== key && k !== this.loaded) { this.made.delete(k); void old.then((m) => m.url && URL.revokeObjectURL(m.url)); break; } }
    }
    return { key, sound, work: this.made.get(key)! };
  }

  async play(track = this.state.track, form = this.state.form, from = track.id === this.state.track.id ? this.now : 0) {
    // iPhones only let a tap start sound, and a song takes a moment to prepare. A silent clip played right now keeps the door open.
    if (!this.unlocked) { this.unlocked = true; if (!this.loaded) { this.audio.src = 'data:audio/wav;base64,UklGRiUAAABXQVZFZm10IBAAAAABAAEARKwAAIhYAQACABAAZGF0YQEAAAAA'; void this.audio.play().catch(() => undefined); } }
    const turn = ++this.ask, { key, sound, work } = this.ready(track, form); this.set({ track, form, problem: '', duration: track.duration, time: from });
    try {
      if (this.loaded !== key) {
        if (sound) this.set({ working: `Becoming ${form.name}` }); const url = sound ? (await work).url! : track.source === 'audius' ? track.url : await this.file(track); if (turn !== this.ask) return;
        this.loaded = key; this.audio.src = url; this.set({ bands: null }); if (from > 0.3) this.audio.currentTime = from / speed(form.sound);
      }
      void work.then((m) => { if (this.loaded === key) this.set({ bands: m.bands }); }, () => undefined);
      await this.audio.play(); if (turn === this.ask) this.set({ working: '' }); this.describe();
    } catch (cause) { if (turn !== this.ask || (cause as Error).name === 'AbortError') return; this.set({ working: '', playing: false, problem: (cause as Error).name === 'NotAllowedError' ? 'Tap the watch to play.' : (cause as Error).message || 'This song could not be played.' }); }
  }
  pause() { this.ask++; this.audio.pause(); this.set({ playing: false, working: '' }); }
  toggle() { if (this.state.playing) this.pause(); else void this.play(); }
  seek(time: number) { const t = Math.max(0, Math.min(this.state.duration - 0.2, time)); if (this.loaded) this.audio.currentTime = t / speed(this.state.form.sound); this.set({ time: t }); }
  become(form: Form) { if (this.loaded || this.state.playing) void this.play(this.state.track, form); else this.set({ form }); }
  private neighbour(way: number) {
    const { tracks, track, shuffle } = this.state; if (!shuffle) return tracks[(tracks.findIndex((t) => t.id === track.id) + way + tracks.length) % tracks.length];
    const all = tracks.map((t) => t.id); if (this.queue.length !== all.length || this.queue.some((q) => !all.includes(q))) { this.queue = all.filter((i) => i !== track.id).sort(() => Math.random() - 0.5); this.queue.unshift(track.id); }
    return tracks.find((t) => t.id === this.queue[(this.queue.indexOf(track.id) + way + all.length) % all.length])!;
  }
  skip(way: 1 | -1) { if (way < 0 && this.now > 4) { this.seek(0); return; } void this.play(this.neighbour(way), this.state.form, 0); }
  private ended() { if (!this.loaded) return; const { loop, tracks, track } = this.state; if (loop === 'one') { this.audio.currentTime = 0; void this.audio.play(); return; } if (loop === 'off' && !this.state.shuffle && tracks[tracks.length - 1].id === track.id) { this.set({ playing: false, time: 0 }); this.audio.currentTime = 0; return; } this.skip(1); }
  shuffle() { this.queue = []; this.set({ shuffle: !this.state.shuffle }); }
  loop() { this.set({ loop: ({ all: 'one', one: 'off', off: 'all' } as const)[this.state.loop] }); }
  like(id = this.state.track.id) { const liked = new Set(this.state.liked); if (!liked.delete(id)) liked.add(id); this.set({ liked }); }
  /** Like the watch it is modelled on, Kaze can run out of power: the music stops after a while. */
  sleep(minutes: number, done = false) { this.stopAt = minutes ? Date.now() + minutes * 60000 : 0; this.set({ powerDown: this.stopAt }); if (done) this.pause(); }

  async add(files: File[]) {
    const songs = files.filter((f) => f.type.startsWith('audio/') || /\.(mp3|flac|m4a|aac|ogg|opus|wav|aiff?)$/i.test(f.name)), added: Track[] = [], failed: string[] = []; if (!songs.length) { if (files.length) this.set({ problem: 'Choose music files, such as MP3 or M4A.' }); return []; }
    const { parseBlob } = await import('music-metadata'); void navigator.storage?.persist?.();
    for (const [i, file] of songs.entries()) {
      this.set({ working: `Adding ${i + 1} of ${songs.length}` });
      try {
        const id = `local-${file.name}-${file.size}`; if (this.state.tracks.some((t) => t.id === id)) continue; const meta = await parseBlob(file).catch(() => null), picture = meta?.common.picture?.[0], dash = file.name.replace(/\.[^.]+$/, '').split(' - ');
        const track: Track = { id, title: meta?.common.title || dash[dash.length - 1], artist: meta?.common.artist || (dash.length > 1 ? dash[0] : 'Unknown artist'), album: meta?.common.album || 'Your music', duration: meta?.format.duration || await this.measure(file), url: URL.createObjectURL(file), source: 'local', mimeType: file.type, audioBlob: file, added: Date.now() + i, cover: picture && picture.data.length < 1.5e6 ? await new Promise<string>((done) => { const r = new FileReader(); r.onload = () => done(r.result as string); r.readAsDataURL(new Blob([picture.data as BlobPart], { type: picture.format })); }) : undefined };
        if (!track.duration) throw new Error('empty'); await saveLocalTrack(track); added.push(track);
      } catch (cause) { failed.push((cause as Error).name === 'QuotaExceededError' ? `${file.name} (no space left)` : file.name); }
    }
    this.set({ working: '', tracks: [...added.reverse(), ...this.state.tracks], problem: failed.length ? `Couldn’t add ${failed.slice(0, 2).join(', ')}${failed.length > 2 ? ` and ${failed.length - 2} more` : ''}.` : '' }); return added;
  }
  private measure(file: File) { return new Promise<number>((done) => { const a = new Audio(URL.createObjectURL(file)); a.onloadedmetadata = () => done(Number.isFinite(a.duration) ? a.duration : 0); a.onerror = () => done(0); }); }
  /** Brings a song from a search onto the dial without storing it. */
  borrow(track: Track) { if (!this.state.tracks.some((t) => t.id === track.id)) this.set({ tracks: [track, ...this.state.tracks] }); }
  async remove(track: Track) { if (track.source === 'local') await removeLocalTrack(track.id); if (track.id === this.state.track.id) { this.pause(); this.loaded = ''; const next = this.state.tracks.find((t) => t.id !== track.id)!; this.set({ track: next, time: 0, duration: next.duration, bands: null }); } this.set({ tracks: this.state.tracks.filter((t) => t.id !== track.id) }); }
  update(track: Track) { this.set({ tracks: this.state.tracks.map((t) => t.id === track.id ? track : t), track: this.state.track.id === track.id ? track : this.state.track }); if (track.source === 'local') void saveLocalTrack(track); }
  clear() { this.set({ problem: '' }); }
  /** Orders songs by how close they feel to some words. Songs Kaze has never listened to are heard first, on this device. */
  async feel(words: string, onStep: (note: string) => void) {
    onStep('Thinking about it…'); const idea = await become(words), unheard = this.state.tracks.filter((t) => !t.music && t.duration <= MOST);
    for (const [i, t] of unheard.entries()) { onStep(`Listening to your music, ${i + 1} of ${unheard.length}`); try { const { l, r } = await this.decode(t); for (let k = 0; k < l.length; k++) l[k] = (l[k] + r[k]) / 2; this.update({ ...t, music: await listenTo(l) }); } catch (cause) { if (!navigator.onLine) throw cause; } }
    onStep(''); return ranked(idea, this.state.tracks).slice(0, 12);
  }

  /** Lock screens, headphones and Apple Watch's Now Playing screen. */
  art: (track: Track) => string = () => '';
  private describe() {
    if (!('mediaSession' in navigator)) return; const { track, form } = this.state, art = track.cover || this.art(track);
    try { navigator.mediaSession.metadata = new MediaMetadata({ title: track.title, artist: form.id === 'you' ? track.artist : `${track.artist} · as ${form.name}`, album: track.album, artwork: art ? [{ src: art, sizes: '512x512' }] : [] }); navigator.mediaSession.setPositionState?.({ duration: this.audio.duration || track.duration, position: Math.min(this.audio.currentTime, this.audio.duration || 0) }); } catch { /* not every browser has it all */ }
  }
  private controls() {
    const m = navigator.mediaSession; if (!m) return; const on = (name: MediaSessionAction, f: MediaSessionActionHandler) => { try { m.setActionHandler(name, f); } catch { /* unsupported button */ } };
    on('play', () => void this.play()); on('pause', () => this.pause()); on('nexttrack', () => this.skip(1)); on('previoustrack', () => this.skip(-1)); on('seekto', (d) => { if (d.seekTime !== undefined) { this.audio.currentTime = d.seekTime; this.describe(); } });
  }
}
