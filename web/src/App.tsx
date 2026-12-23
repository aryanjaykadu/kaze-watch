import { AlignLeft, ChevronDown, Download, Heart, ListMusic, LoaderCircle, Moon, Pause, Play, Plus, Repeat, Repeat1, Search, Shuffle, SkipBack, SkipForward, Sparkles, Trash2, X } from 'lucide-react';
import { useCallback, useEffect, useMemo, useRef, useState, useSyncExternalStore, type CSSProperties } from 'react';
import { paintCreature } from './dial/draw';
import { CORE, FORMS, YOU, become, type Form } from './mind/mind';
import { findLyrics, formatTime, parseLrc, searchAudius } from './music/catalog';
import { cacheLyrics, getCachedLyrics } from './music/database';
import { faceOf } from './music/faces';
import type { LyricLine, Track } from './music/types';
import { Player } from './player';
import { Stage, BANDS, type Face } from './stage/stage';
import { fx } from './stage/fx';
import { Install, installed } from './install';

const player = new Player();
type Sheet = '' | 'get' | 'songs' | 'forms' | 'lyrics' | 'sleep';

function portrait(face: Face, size: number) {
  const c = document.createElement('canvas'); c.width = c.height = size; const x = c.getContext('2d')!, r = size / 2, g = x.createRadialGradient(r, r * 1.05, r * 0.05, r, r, r * 1.25);
  g.addColorStop(0, `hsl(${face.hue} 100% 82%)`); g.addColorStop(0.45, `hsl(${face.hue} 96% 50%)`); g.addColorStop(1, `hsl(${face.hue} 90% 9%)`); x.fillStyle = g; x.fillRect(0, 0, size, size); x.translate(r, r * 1.04);
  paintCreature(x, { ...YOU, hue: face.hue, body: face.body }, r * 0.86, 0.6, 0); return c.toDataURL('image/jpeg', 0.86);
}
const faces = new Map<string, string>();
const art = (key: string, face: Face, size = 112) => { const k = `${key}|${size}`; if (!faces.has(k)) faces.set(k, portrait(face, size)); return faces.get(k)!; };
player.art = (t) => art(t.id, faceOf(t), 512);

/** Words that lock into place like a code being cracked. */
function Decode({ text, className }: { text: string; className?: string }) {
  const [shown, setShown] = useState(text);
  useEffect(() => {
    if (matchMedia('(prefers-reduced-motion: reduce)').matches) { setShown(text); return; } let raf = 0; const start = performance.now(), marks = '/\\<>|=+*#01^~';
    const step = (now: number) => { const k = (now - start) / 420; if (k >= 1) { setShown(text); return; } setShown([...text].map((c, i) => c === ' ' || i / text.length < k * 1.15 - 0.15 ? c : marks[(i * 7 + (now / 45 | 0)) % marks.length]).join('')); raf = requestAnimationFrame(step); };
    raf = requestAnimationFrame(step); return () => cancelAnimationFrame(raf);
  }, [text]);
  return <span className={className} aria-label={text}>{shown}</span>;
}

/** The whole song as a skyline. Drag anywhere on it to move. */
function Skyline({ bands, time, duration, seed }: { bands: Uint8Array | null; time: number; duration: number; seed: string }) {
  const box = useRef<HTMLDivElement>(null), [drag, setDrag] = useState<number | null>(null), count = 56;
  const bars = useMemo(() => {
    if (!bands) return Array.from({ length: count }, (_, i) => 0.22 + 0.12 * Math.sin(i * 1.7 + seed.length) ** 2); const frames = bands.length / BANDS, out: number[] = [];
    for (let i = 0; i < count; i++) { let sum = 0, n = 0; for (let f = Math.floor(i / count * frames); f < (i + 1) / count * frames; f += 2) { for (let b = 0; b < BANDS; b += 3) sum += bands[f * BANDS + b]; n += BANDS / 3; } out.push(sum / Math.max(1, n) / 255); }
    const top = Math.max(0.05, ...out), low = Math.min(...out); return out.map((v) => 0.14 + 0.86 * ((v - low * 0.8) / (top - low * 0.8)) ** 1.5);
  }, [bands, seed]);
  const at = drag ?? (duration ? time / duration : 0), pick = (e: React.PointerEvent) => { const b = box.current!.getBoundingClientRect(); return Math.max(0, Math.min(1, (e.clientX - b.left) / b.width)); };
  return (
    <div className="skyline"><time>{formatTime(at * duration)}</time>
      <div ref={box} className="bars" role="slider" tabIndex={0} aria-label="Position in song" aria-valuemin={0} aria-valuemax={Math.round(duration)} aria-valuenow={Math.round(at * duration)} aria-valuetext={formatTime(at * duration)}
        onPointerDown={(e) => { e.currentTarget.setPointerCapture(e.pointerId); setDrag(pick(e)); }} onPointerMove={(e) => { if (drag !== null) setDrag(pick(e)); }} onPointerUp={() => { if (drag !== null) player.seek(drag * duration); setDrag(null); }} onPointerCancel={() => setDrag(null)}
        onKeyDown={(e) => { if (e.key === 'ArrowRight' || e.key === 'ArrowLeft') { e.stopPropagation(); player.seek(time + (e.key === 'ArrowRight' ? 5 : -5)); } }}>
        {bars.map((v, i) => <i key={i} className={i / count <= at ? 'on' : ''} style={{ '--v': v } as CSSProperties} />)}
      </div><time>{formatTime(duration)}</time></div>
  );
}

function Panel({ title, onClose, children, tall, action }: { title: string; onClose: () => void; children: React.ReactNode; tall?: boolean; action?: React.ReactNode }) {
  const box = useRef<HTMLElement>(null), pull = useRef(0); useEffect(() => { box.current?.focus({ preventScroll: true }); }, []);
  return <><button className="veil" aria-label="Close" onClick={onClose} /><section ref={box} className={`panel ${tall ? 'tall' : ''}`} role="dialog" aria-label={title} tabIndex={-1}><header onPointerDown={(e) => { pull.current = e.clientY; }} onPointerUp={(e) => { if (e.clientY - pull.current > 50) onClose(); }}><h2>{title}</h2><span>{action}<button className="round" aria-label="Close" onClick={onClose}><ChevronDown /></button></span></header>{children}</section></>;
}

function Songs({ current, playing, tracks, liked, onPlay }: { current: Track; playing: boolean; tracks: Track[]; liked: Set<string>; onPlay: (t: Track) => void }) {
  const [tab, setTab] = useState<'all' | 'liked' | 'online'>('all'), [text, setText] = useState(''), [found, setFound] = useState<Track[]>([]), [note, setNote] = useState(''), stop = useRef<AbortController | null>(null), [felt, setFelt] = useState<{ words: string; songs: Track[] } | null>(null), [step, setStep] = useState('');
  const q = text.trim().toLowerCase(), feeling = tab === 'all' && felt && felt.words === q, list = tab === 'online' ? found : feeling ? felt.songs : tracks.filter((t) => (tab === 'all' || liked.has(t.id)) && `${t.title} ${t.artist} ${t.album}`.toLowerCase().includes(q));
  const search = async () => { if (!text.trim()) return; stop.current?.abort(); const c = stop.current = new AbortController(); setNote('Searching…'); try { const r = await searchAudius(text.trim(), c.signal); setFound(r); setNote(r.length ? '' : 'Nothing found. Try another name.'); } catch (e) { if (!c.signal.aborted) setNote(navigator.onLine ? (e as Error).message : 'You’re offline.'); } };
  const feel = async () => { if (!q || step) return; try { setFelt({ words: q, songs: await player.feel(text, setStep) }); } catch (e) { setNote(navigator.onLine ? (e as Error).message : 'The first time needs internet, to fetch Kaze’s ears.'); } setStep(''); };
  return <>
    <div className="tabs" role="tablist">{([['all', 'My songs'], ['liked', 'Liked'], ['online', 'Find online']] as const).map(([k, name]) => <button key={k} role="tab" aria-selected={tab === k} onClick={() => setTab(k)}>{name}</button>)}</div>
    <form className="find" onSubmit={(e) => { e.preventDefault(); if (tab === 'online') void search(); else if (tab === 'all') void feel(); }}><Search /><input value={text} onChange={(e) => { setText(e.target.value); setNote(''); }} placeholder={tab === 'online' ? 'Search free music on Audius' : 'A song, or a feeling'} aria-label="Search" enterKeyHint="search" /></form>
    {tab === 'all' && q && !feeling && <button className="feel" onClick={() => void feel()} disabled={!!step}>{step ? <LoaderCircle className="spin" /> : <Sparkles />}<span>{step || <>Songs that feel like <b>{text.trim()}</b></>}</span></button>}
    <ul className="list">
      {list.map((t, i) => <li key={t.id} className={t.id === current.id ? 'on' : ''} style={{ '--h': faceOf(t).hue, '--i': Math.min(i, 12) } as CSSProperties}>
        <button className="song" onClick={() => onPlay(t)}><img src={t.cover || art(t.id, faceOf(t))} alt="" /><span><b>{t.title}</b><small>{t.artist}</small></span>{t.id === current.id && playing ? <span className="eq"><i /><i /><i /></span> : <time>{formatTime(t.duration)}</time>}</button>
        {tab !== 'online' && <button className={`mini ${liked.has(t.id) ? 'lit' : ''}`} aria-label={liked.has(t.id) ? `Unlike ${t.title}` : `Like ${t.title}`} onClick={() => player.like(t.id)}><Heart /></button>}{tab !== 'online' && t.source !== 'demo' && <button className="mini" aria-label={`Remove ${t.title}`} onClick={() => { if (confirm(t.source === 'local' ? `Remove “${t.title}” from Kaze? Your original file stays where it is.` : `Take “${t.title}” off the dial?`)) void player.remove(t); }}><Trash2 /></button>}
      </li>)}
    </ul>
    {(note || (!list.length && !(tab === 'all' && q))) && <p className="note">{note || (tab === 'online' ? 'Songs you find here stream over the internet.' : tab === 'liked' ? 'Tap a heart and the song shows up here.' : 'No songs match.')}</p>}
  </>;
}

function Forms({ form, onPick }: { form: Form; onPick: (f: Form) => void }) {
  const [text, setText] = useState(''), [busy, setBusy] = useState(false), [note, setNote] = useState(''), [mine, setMine] = useState<Form[]>(() => { try { return JSON.parse(localStorage.getItem('kaze-forms') || '[]') as Form[]; } catch { return []; } });
  const make = async () => { if (!text.trim() || busy) return; setBusy(true); setNote(''); try { const f = await become(text); const next = [f, ...mine.filter((m) => m.id !== f.id)].slice(0, 12); setMine(next); try { localStorage.setItem('kaze-forms', JSON.stringify(next)); } catch { /* private window */ } setText(''); onPick(f); } catch (e) { setNote(navigator.onLine ? (e as Error).message : 'The first time needs internet, to fetch Kaze’s imagination.'); } setBusy(false); };
  return <>
    <form className="find" onSubmit={(e) => { e.preventDefault(); void make(); }}>{busy ? <LoaderCircle className="spin" /> : <Sparkles />}<input value={text} maxLength={90} onChange={(e) => setText(e.target.value)} placeholder="A tired wizard in the rain" aria-label="Describe anyone" enterKeyHint="go" /><button disabled={!text.trim() || busy}>Become</button></form>
    {(busy || note) && <p className="note">{note || 'Imagining them. The first one takes a little longer.'}</p>}
    <div className="forms">{[...FORMS.slice(0, 1), ...mine, ...FORMS.slice(1)].map((f, i) => <button key={f.id} className={f.id === form.id ? 'on' : ''} style={{ '--h': f.hue, '--i': Math.min(i, 14) } as CSSProperties} onClick={() => onPick(f)}><img src={art(f.id, f, 160)} alt="" /><b>{f.id === 'you' ? 'Original' : f.name}</b><small>{f.line}</small></button>)}</div>
  </>;
}

export function App() {
  const s = useSyncExternalStore(player.subscribe, player.snapshot), canvas = useRef<HTMLCanvasElement>(null), stage = useRef<Stage | null>(null), foot = useRef<HTMLDivElement>(null), file = useRef<HTMLInputElement>(null);
  const [picked, setPicked] = useState(s.track.id), [sheet, setSheet] = useState<Sheet>(''), [lines, setLines] = useState<LyricLine[]>([]), [lyricNote, setLyricNote] = useState(''), [flash, setFlash] = useState(0), [flat, setFlat] = useState(false), [over, setOver] = useState(false), tracks = useRef(s.tracks); tracks.current = s.tracks;
  const chosen = s.tracks.find((t) => t.id === picked) || s.track, isNow = chosen.id === s.track.id, face = faceOf(chosen), alarm = !!s.powerDown && s.powerDown - Date.now() < 12000;
  // A borrowed form lends its body and colour to whichever song is playing.
  const dress = useCallback((t: Track): Face => player.state.form.id !== 'you' && t.id === player.state.track.id ? { hue: player.state.form.hue, body: player.state.form.body } : faceOf(t), []);

  const slam = useCallback((t: Track, form?: Form) => { fx.slam(); stage.current?.slam(); setFlash((f) => f + 1); setPicked(t.id); void player.play(t, form); }, []);
  useEffect(() => {
    const el = canvas.current!; let made: Stage; try { made = new Stage(el); } catch { setFlat(true); return; } stage.current = made;
    made.onTurn = (i) => setPicked(tracks.current[i].id); made.onTick = () => fx.tick(); made.onSlam = (i) => { const t = tracks.current[i]; if (t.id === player.state.track.id && player.state.playing) { fx.tick(); player.pause(); } else slam(t); };
    made.feed = () => { const p = player.state, d = p.duration || 1; return { playing: p.playing && !player.audio.paused, progress: Math.min(1, player.now / d), bands: p.bands, frame: player.frame, alarm: !!p.powerDown && p.powerDown - Date.now() < 12000 && Math.floor(Date.now() / 400) % 2 === 0 }; };
    const size = () => { const side = innerHeight <= 480 && innerWidth > innerHeight, tiny = innerWidth < 300; if (side) made.resize(innerWidth, innerHeight, 30, 14, innerWidth * 0.48); else made.resize(innerWidth, innerHeight, tiny ? 8 : 64, foot.current?.offsetHeight || 280); }; size(); addEventListener('resize', size); addEventListener('kaze-resize', size); const watch = new ResizeObserver(size); if (foot.current) watch.observe(foot.current);
    if (import.meta.env.DEV) Object.assign(window, { kaze: { stage: made, player } });
    return () => { watch.disconnect(); removeEventListener('resize', size); removeEventListener('kaze-resize', size); made.dispose(); };
  }, [slam]);
  useEffect(() => { const st = stage.current; if (!st) return; st.setFaces(s.tracks.map(dress)); const i = s.tracks.findIndex((t) => t.id === s.track.id); st.playingIndex(i); }, [s.tracks, s.track, s.form, dress]);
  useEffect(() => { setPicked(s.track.id); }, [s.track.id]);
  useEffect(() => { const i = s.tracks.findIndex((t) => t.id === picked); if (i >= 0 && stage.current && stage.current.index !== i) stage.current.turnTo(i); }, [picked, s.tracks]);

  // Lyrics: the built-in song has its own. Anything else is looked up only when the panel is open.
  useEffect(() => {
    const c = new AbortController(), t = s.track; setLines([]); setLyricNote('');
    if (t.id.includes('waterline')) void fetch(`${CORE}songs/at-the-waterline.lrc`, { signal: c.signal }).then((r) => r.text()).then((v) => setLines(parseLrc(v))).catch(() => undefined);
    else if (t.source === 'demo') setLyricNote('This one has no words.');
    else void getCachedLyrics(t).then(async (kept) => { let r = kept; if (!r && sheet === 'lyrics') { setLyricNote('Looking for lyrics…'); try { r = await findLyrics(t, c.signal); if (r.syncedLyrics || r.plainLyrics || r.instrumental) void cacheLyrics(t, r); } catch { if (!c.signal.aborted) setLyricNote(navigator.onLine ? 'Lyrics could not be loaded.' : 'You’re offline.'); return; } } if (!r || c.signal.aborted) return; if (r.syncedLyrics) { setLines(parseLrc(r.syncedLyrics)); setLyricNote(''); } else setLyricNote(r.plainLyrics || (r.instrumental ? 'This one has no words.' : 'No lyrics found for this song.')); });
    return () => c.abort();
  }, [s.track, sheet === 'lyrics']); // eslint-disable-line react-hooks/exhaustive-deps
  const line = useMemo(() => { let k = -1; lines.forEach((l, i) => { if (l.time <= s.time + 0.15) k = i; }); return k; }, [lines, s.time]);
  useEffect(() => { const el = document.getElementById(`line-${line}`), box = el?.parentElement; if (el && box) box.scrollTo({ top: el.offsetTop - box.clientHeight / 2 + el.offsetHeight / 2, behavior: 'smooth' }); }, [line, sheet]);

  useEffect(() => {
    const key = (e: KeyboardEvent) => { if ((e.target as HTMLElement).matches('input')) return; if (e.key === 'Escape') setSheet(''); else if (sheet) return; else if (e.code === 'Space') { if ((e.target as HTMLElement).matches('button')) return; e.preventDefault(); if (isNow && s.playing) player.pause(); else slam(chosen); } else if (e.key === 'ArrowRight' || e.key === 'ArrowLeft') { const n = tracks.current, i = n.findIndex((t) => t.id === chosen.id); setPicked(n[(i + (e.key === 'ArrowRight' ? 1 : -1) + n.length) % n.length].id); } };
    addEventListener('keydown', key); return () => removeEventListener('keydown', key);
  });
  useEffect(() => { if (!s.problem) return; const t = setTimeout(() => player.clear(), 6000); return () => clearTimeout(t); }, [s.problem]);
  const add = async (files: FileList | null) => { const got = await player.add([...(files || [])]); if (got.length) { setSheet(''); setPicked(got[0].id); } };
  const hue = isNow && s.form.id !== 'you' ? s.form.hue : face.hue, on = isNow && s.playing;

  return (
    <main className={`${sheet ? 'busy' : ''} ${on ? 'live' : ''} ${over ? 'over' : ''}`} style={{ '--h': alarm ? 0 : hue } as CSSProperties} onDragOver={(e) => { e.preventDefault(); setOver(true); }} onDragLeave={() => setOver(false)} onDrop={(e) => { e.preventDefault(); setOver(false); void add(e.dataTransfer.files); }}>
      <canvas ref={canvas} className="stage" role="img" aria-label={`Watch dial showing ${chosen.title}. Drag to change song, tap to play.`} />
      {flat && <button className="flat" onClick={() => slam(chosen)} aria-label="Play"><img src={art(chosen.id, face, 512)} alt="" /></button>}
      {flash > 0 && <div key={`flash-${flash}`} className="flash" />}
      <header className="top"><h1><svg viewBox="0 0 32 32" aria-hidden="true"><path d="M3 12h15a4.5 4.5 0 1 0-4.4-5.6M3 17h22a4 4 0 1 1-3.9 5M3 22h10a3.4 3.4 0 1 1-3.3 4.2" /></svg>KAZE</h1><nav>{!installed && <button className="round" aria-label="Get the app" onClick={() => setSheet('get')}><Download /></button>}<button className="round" aria-label="Lyrics" onClick={() => setSheet('lyrics')}><AlignLeft /></button><button className={`round ${s.powerDown ? 'lit' : ''}`} aria-label="Sleep timer" onClick={() => setSheet('sleep')}><Moon /></button><button className="round" aria-label="Songs" onClick={() => setSheet('songs')}><ListMusic /></button></nav></header>
      {lines[line] && on && !sheet && <p key={`lyric-${line}`} className="lyric">{lines[line].text}</p>}
      <div ref={foot} className="foot">
        <div className="name"><h2><Decode text={chosen.title} /></h2><p>{s.working && isNow ? <><LoaderCircle className="spin" />{s.working}</> : <>{chosen.artist}{isNow && s.form.id !== 'you' ? <em>as {s.form.name}</em> : !on && <em>{isNow && s.time > 1 ? 'Tap to resume' : 'Tap the watch to play'}</em>}</>}</p></div>
        <Skyline bands={isNow ? s.bands : null} time={isNow ? s.time : 0} duration={chosen.duration} seed={chosen.id} />
        <div className="keys"><button className={`round ${s.shuffle ? 'lit' : ''}`} aria-label="Shuffle" aria-pressed={s.shuffle} onClick={() => player.shuffle()}><Shuffle /></button><button className="skip" aria-label="Previous" onClick={() => { fx.tick(); player.skip(-1); }}><SkipBack /></button><button className="play" aria-label={on ? 'Pause' : 'Play'} onClick={() => { if (on) player.pause(); else slam(chosen); }}>{on ? <Pause /> : <Play />}</button><button className="skip" aria-label="Next" onClick={() => { fx.tick(); player.skip(1); }}><SkipForward /></button><button className={`round ${s.loop !== 'off' ? 'lit' : ''}`} aria-label={`Repeat ${s.loop}`} onClick={() => player.loop()}>{s.loop === 'one' ? <Repeat1 /> : <Repeat />}</button></div>
        <div className="extra"><button className={s.liked.has(chosen.id) ? 'lit' : ''} onClick={() => player.like(chosen.id)}><Heart />{s.liked.has(chosen.id) ? 'Liked' : 'Like'}</button><button className={s.form.id !== 'you' ? 'lit' : ''} onClick={() => setSheet('forms')}><Sparkles /><span>{s.form.id === 'you' ? 'Transform the sound' : s.form.name}</span></button></div>
      </div>
      {s.problem && <div className="toast" role="status">{s.problem}<button aria-label="Dismiss" onClick={() => player.clear()}><X /></button></div>}{over && <div className="drop">Drop your songs</div>}
      {sheet === 'songs' && <Panel title="Your music" tall onClose={() => setSheet('')} action={<button className="add" onClick={() => file.current?.click()}><Plus />Add music</button>}><Songs current={s.track} playing={s.playing} tracks={s.tracks} liked={s.liked} onPlay={(t) => { player.borrow(t); setSheet(''); slam(t); }} /></Panel>}
      {sheet === 'forms' && <Panel title="Play it as" tall onClose={() => setSheet('')}><Forms form={s.form} onPick={(f) => { setSheet(''); slam(player.state.track, f); }} /></Panel>}
      {sheet === 'lyrics' && <Panel title={s.track.title} tall onClose={() => setSheet('')}><div className="lyrics">{lines.length ? lines.map((l, i) => <button id={`line-${i}`} key={i} className={i === line ? 'on' : i < line ? 'past' : ''} onClick={() => player.seek(l.time)}>{l.text}</button>) : <p className="note">{lyricNote}</p>}</div></Panel>}
      {sheet === 'get' && <Panel title="Get Kaze" onClose={() => setSheet('')}><Install /></Panel>}
      {sheet === 'sleep' && <Panel title="Power down" onClose={() => setSheet('')}><p className="note">The dial turns red, then the music stops.</p><div className="times">{[0, 10, 20, 30, 60].map((m) => <button key={m} className={!m && !s.powerDown ? 'on' : ''} onClick={() => { player.sleep(m); setSheet(''); }}>{m ? `${m} min` : 'Off'}</button>)}</div></Panel>}
      <input ref={file} type="file" accept="audio/*,.mp3,.flac,.m4a,.aac,.ogg,.opus,.wav" multiple hidden onChange={(e) => { void add(e.target.files); e.target.value = ''; }} aria-label="Add music files" />
    </main>
  );
}
