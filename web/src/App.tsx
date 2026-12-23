import { useCallback, useEffect, useMemo, useRef, useState, useSyncExternalStore } from 'react';
import { Install, installed } from './install';
import { CORE, FORMS, become, type Form } from './mind/mind';
import { findLyrics, formatTime, parseLrc } from './music/catalog';
import { cacheLyrics, getCachedLyrics } from './music/database';
import { hairOf, photo, placeOf, postcard } from './music/faces';
import { findFree } from './music/free';
import type { LyricLine, Track } from './music/types';
import { videoId, videoTrack } from './music/youtube';
import { Player } from './player';
import { BottomSheet, Icon, IconButton, PlayButton, WavySlider } from './ui/material';
import { dress } from './ui/theme';
import { Air } from './world/air';
import { chibi, chibiUrl, type Look } from './world/chibi';
import { Painter } from './world/painter';

const player = new Player();
type Tab = 'listen' | 'find' | 'library'; type Open = '' | 'costumes' | 'lyrics' | 'sleep' | 'get';
const lookOf = (track: Track, form: Form): Look => ({ body: form.body, hue: form.hue, seed: hairOf(track) });
player.art = (t, f) => photo(t, f.id === 'you' ? undefined : lookOf(t, f)); const beat = () => player.beat;
/** Browsers say "Failed to fetch" when a site can't be reached. People shouldn't have to read that. */
const why = (e: unknown, offline: string) => !navigator.onLine ? offline : e instanceof TypeError || /fetch|network/i.test(String((e as Error)?.message)) ? 'Couldn’t connect. Check your internet and try again.' : (e as Error).message;
const buzz = (ms: number) => { try { navigator.vibrate?.(ms); } catch { /* fine without */ } };
const store = { get<T>(k: string, other: T): T { try { return JSON.parse(localStorage.getItem(k) || '') as T; } catch { return other; } }, set(k: string, v: unknown) { try { localStorage.setItem(k, JSON.stringify(v)); } catch { /* private window */ } } };

/** The listener. Wakes up when music starts, nods along, and dozes off when it stops. */
function Buddy({ look, awake, hop, small }: { look: Look; awake: boolean; hop: number; small: boolean }) {
  const box = useRef<HTMLDivElement>(null), [poof, setPoof] = useState(0), first = useRef(true), key = `${look.hue}|${JSON.stringify(look.body)}`, art = useMemo(() => chibi(look, { asleep: !awake }), [key, look.seed, awake]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { if (first.current) first.current = false; else setPoof((n) => n + 1); }, [key]);
  useEffect(() => { let raf = 0, nod = 0, last = 0; const go = (ms: number) => { raf = requestAnimationFrame(go); const dt = Math.min(0.05, (ms - last) / 1000 || 0); last = ms; nod = Math.max(nod * Math.exp(-6 * dt), player.beat); box.current?.style.setProperty('--beat', nod.toFixed(3)); }; raf = requestAnimationFrame(go); return () => cancelAnimationFrame(raf); }, []);
  return <div ref={box} className={`buddy ${awake ? 'awake' : 'dozing'} ${small ? 'small' : ''}`}><div key={`hop${hop}`} className={hop ? 'hop' : ''}><div key={`in${poof}`} className={poof ? 'change' : ''} dangerouslySetInnerHTML={{ __html: art }} /></div>{poof > 0 && <svg key={`p${poof}`} className="poof" viewBox="-60 -60 120 120" aria-hidden="true">{[0, 1, 2, 3, 4, 5, 6].map((i) => <circle key={i} r="17" style={{ '--a': `${i * 51}deg` } as React.CSSProperties} />)}</svg>}{!awake && !small && <span className="zzz" aria-hidden="true"><i>z</i><i>z</i><i>z</i></span>}</div>;
}

function Row({ track, on, playing, onPlay, children }: { track: Track; on: boolean; playing: boolean; onPlay: () => void; children?: React.ReactNode }) {
  return <li className={on ? 'on' : ''}><button className="song" onClick={onPlay}><md-ripple /><md-focus-ring class="inner" /><img src={postcard(track)} alt="" loading="lazy" />{on && playing && <span className="bars" aria-hidden="true"><i /><i /><i /></span>}<span className="words"><b>{track.title}</b><small>{track.artist}{track.duration ? ` · ${formatTime(track.duration)}` : ''}</small>{track.keep && track.source !== 'local' && <small className="keep">{track.keep}</small>}</span></button>{children}</li>;
}

function Library({ tracks, current, playing, liked, onPlay, onAdd }: { tracks: Track[]; current: Track; playing: boolean; liked: Set<string>; onPlay: (t: Track) => void; onAdd: () => void }) {
  const [text, setText] = useState(''), [only, setOnly] = useState<'all' | 'liked' | 'saved'>('all'), [felt, setFelt] = useState<{ words: string; songs: Track[] } | null>(null), [step, setStep] = useState(''), [note, setNote] = useState('');
  const q = text.trim().toLowerCase(), feeling = felt && felt.words === q, list = feeling ? felt.songs : tracks.filter((t) => t.source !== 'youtube' && (only === 'all' || (only === 'liked' ? liked.has(t.id) : t.source === 'local')) && `${t.title} ${t.artist} ${t.album}`.toLowerCase().includes(q));
  const feel = async () => { if (!q || step) return; setNote(''); try { setFelt({ words: q, songs: await player.feel(text, setStep) }); } catch (e) { setNote(why(e, 'The first time needs internet, to fetch Kaze’s ears.')); } setStep(''); };
  return <div className="page"><header><h1>Library</h1><md-filled-button onClick={onAdd}><Icon slot="icon" name="add" />Add music</md-filled-button></header>
    <form className="search" onSubmit={(e) => { e.preventDefault(); void feel(); }}><Icon name="search" /><input value={text} onChange={(e) => setText(e.target.value)} placeholder="A song, or a feeling" aria-label="Search your library" enterKeyHint="search" />{text && <IconButton icon="close" label="Clear" onClick={() => setText('')} />}</form>
    <md-chip-set aria-label="Show">{(['all', 'liked', 'saved'] as const).map((k) => <md-filter-chip key={k} label={{ all: 'Everything', liked: 'Liked', saved: 'On this device' }[k]} selected={only === k || undefined} onClick={(e) => { e.preventDefault(); setOnly(k); }} />)}</md-chip-set>
    {q && !feeling && <button className="feel" disabled={!!step} onClick={() => void feel()}><md-ripple />{step ? <md-circular-progress indeterminate /> : <Icon name="wand_stars" />}<span>{step || <>Songs that feel like <b>{text.trim()}</b></>}</span></button>}{note && <p className="note">{note}</p>}
    <ul className="songs">{list.map((t) => <Row key={t.id} track={t} on={t.id === current.id} playing={playing} onPlay={() => onPlay(t)}><IconButton icon={liked.has(t.id) ? 'favorite-fill' : 'favorite'} on={liked.has(t.id)} label={`${liked.has(t.id) ? 'Unlike' : 'Like'} ${t.title}`} onClick={() => { buzz(8); player.like(t.id); }} />{t.source === 'local' && <IconButton icon="delete" label={`Remove ${t.title}`} onClick={() => { if (confirm(`Remove “${t.title}” from Kaze?`)) void player.remove(t); }} />}</Row>)}</ul>
    {!list.length && !q && <div className="empty"><img src={chibiUrl({ body: FORMS[10].body, hue: 215, seed: 3 }, { asleep: true })} alt="" /><p>{only === 'liked' ? 'Tap a heart and the song will wait for you here.' : 'Add your music files, or save free songs from Find.'}</p></div>}
  </div>;
}

function Find({ tracks, current, playing, onPlay }: { tracks: Track[]; current: Track; playing: boolean; onPlay: (t: Track) => void }) {
  const [where, setWhere] = useState<'free' | 'youtube'>('free'), [text, setText] = useState(''), [found, setFound] = useState<Track[]>([]), [busy, setBusy] = useState(false), [note, setNote] = useState(''), [parts, setParts] = useState<Record<string, number>>({}), stop = useRef<AbortController | null>(null), link = videoId(text);
  const search = async (words: string) => { if (!words.trim()) return; stop.current?.abort(); const c = stop.current = new AbortController(); setBusy(true); setNote(''); try { const r = await findFree(words, c.signal); setFound(r); if (!r.length) setNote('Nothing found. Try a mood or a kind of music.'); } catch (e) { if (c.signal.aborted) return; setNote(why(e, 'You’re offline. Your library still works.')); } setBusy(false); };
  const save = async (t: Track) => { setParts((p) => ({ ...p, [t.id]: 0.01 })); try { await player.save(t, (part) => setParts((p) => ({ ...p, [t.id]: Math.max(0.01, part) }))); buzz(14); } catch (e) { setNote(why(e, 'You’re offline. Try again when you have internet.')); } setParts((p) => { const n = { ...p }; delete n[t.id]; return n; }); };
  const has = (t: Track) => tracks.some((x) => x.id === t.id && x.source === 'local'), seen = tracks.filter((t) => t.source === 'youtube');
  const go = () => { if (where === 'free') void search(text); else if (link) { onPlay(videoTrack(link)); setText(''); } else if (text.trim()) window.open(`https://music.youtube.com/search?q=${encodeURIComponent(text.trim())}`, '_blank', 'noopener'); };
  return <div className="page"><header><h1>Find</h1></header>
    <div className="segments" role="tablist">{([['free', 'Free to keep', 'download'], ['youtube', 'YouTube', 'smart_display-fill']] as const).map(([k, name, icon]) => <button key={k} role="tab" aria-selected={where === k} onClick={() => { setWhere(k); setNote(''); }}><md-ripple /><Icon name={icon} />{name}</button>)}</div>
    <form className="search" onSubmit={(e) => { e.preventDefault(); go(); }}><Icon name={where === 'free' ? 'search' : 'link'} /><input value={text} onChange={(e) => setText(e.target.value)} placeholder={where === 'free' ? 'Piano, lo-fi, rainy day' : 'Paste a link, or search words'} aria-label={where === 'free' ? 'Search free music' : 'YouTube link or search'} enterKeyHint="search" />{text && <IconButton icon="arrow_forward" tonal label={where === 'free' ? 'Search' : link ? 'Play' : 'Search on YouTube Music'} onClick={go} />}</form>
    {where === 'free' ? <>
      {!found.length && !busy && <md-chip-set aria-label="Ideas">{['lo-fi', 'piano', 'ambient', 'acoustic', 'jazz', 'dreamy'].map((w) => <md-suggestion-chip key={w} label={w} onClick={() => { setText(w); void search(w); }} />)}</md-chip-set>}
      {busy && <md-linear-progress indeterminate aria-label="Searching" />}{note && <p className="note">{note}</p>}
      <ul className="songs">{found.map((t) => <Row key={t.id} track={t} on={t.id === current.id} playing={playing} onPlay={() => onPlay(has(t) ? tracks.find((x) => x.id === t.id)! : t)}>{has(t) ? <span className="done" role="img" aria-label="Saved"><Icon name="check_circle-fill" /></span> : parts[t.id] ? <md-circular-progress value={parts[t.id]} aria-label="Saving" /> : t.keep && <IconButton icon="download" label={`Save ${t.title}`} onClick={() => void save(t)} />}</Row>)}</ul>
      {!found.length && !busy && !note && <p className="note">Albums from small labels and artists who give their music away. Saved songs play with no internet.</p>}
    </> : <>
      {note && <p className="note">{note}</p>}<ul className="songs">{seen.map((t) => <Row key={t.id} track={t} on={t.id === current.id} playing={playing} onPlay={() => onPlay(t)}><IconButton icon="close" label={`Remove ${t.title}`} onClick={() => void player.remove(t)} /></Row>)}</ul>
      <p className="note">{text && !link ? 'This opens YouTube Music. Share or copy the song’s link and bring it back here.' : 'Links from YouTube and YouTube Music play here in YouTube’s own player. They need internet, and YouTube doesn’t allow saving them.'}</p>
    </>}
  </div>;
}

function Costumes({ track, form, onPick }: { track: Track; form: Form; onPick: (f: Form) => void }) {
  const [text, setText] = useState(''), [busy, setBusy] = useState(false), [note, setNote] = useState(''), [mine, setMine] = useState<Form[]>(() => store.get('kaze-forms', []));
  const make = async () => { if (!text.trim() || busy) return; setBusy(true); setNote(''); try { const f = await become(text), next = [f, ...mine.filter((m) => m.id !== f.id)].slice(0, 12); setMine(next); store.set('kaze-forms', next); setText(''); onPick(f); } catch (e) { setNote(why(e, 'The first time needs internet, to fetch Kaze’s imagination.')); } setBusy(false); };
  return <><form className="search" onSubmit={(e) => { e.preventDefault(); void make(); }}><Icon name="wand_stars" /><input value={text} maxLength={90} onChange={(e) => setText(e.target.value)} placeholder="A tired wizard in the rain" aria-label="Describe anyone" enterKeyHint="go" />{busy ? <md-circular-progress indeterminate /> : text && <IconButton icon="arrow_forward" tonal label="Dress up" onClick={() => void make()} />}</form>
    {(busy || note) && <p className="note">{note || 'Sewing the costume. The first one takes a little longer.'}</p>}
    <div className="wardrobe">{[FORMS[0], ...mine, ...FORMS.slice(1)].map((f) => <button key={f.id} className={f.id === form.id ? 'on' : ''} onClick={() => onPick(f)}><span className="tile"><md-ripple /><md-focus-ring /><img src={chibiUrl(lookOf(track, f))} alt="" /></span><b>{f.name}</b><small>{f.line}</small></button>)}</div></>;
}

export function App() {
  const s = useSyncExternalStore(player.subscribe, player.snapshot), [tab, setTab] = useState<Tab>('listen'), [open, setOpen] = useState<Open>(''), [lines, setLines] = useState<LyricLine[]>([]), [lyricNote, setLyricNote] = useState(''), [hop, setHop] = useState(0), [over, setOver] = useState(false);
  const app = useRef<HTMLElement>(null), sky = useRef<HTMLCanvasElement>(null), breeze = useRef<HTMLCanvasElement>(null), desk = useRef<HTMLElement>(null), file = useRef<HTMLInputElement>(null), painter = useRef<Painter | null>(null), air = useRef<Air | null>(null), screen = useRef<HTMLDivElement>(null), was = useRef(s.track.id), grip = useRef<{ x: number; id: number; by: number } | null>(null);
  const place = placeOf(s.track), tube = s.track.source === 'youtube', look = useMemo(() => lookOf(s.track, s.form), [s.track, s.form]);

  // The world behind everything. The desk covers its lower part, so the horizon moves with the desk.
  useEffect(() => { try { painter.current = new Painter(sky.current!, placeOf(player.state.track)); painter.current.feed = beat; } catch { /* the plain sky behind it stays */ } air.current = new Air(breeze.current!, placeOf(player.state.track)); if (import.meta.env.DEV) Object.assign(window, { kaze: { player, painter: painter.current } }); return () => { painter.current?.dispose(); air.current?.dispose(); }; }, []);
  useEffect(() => { let first = true; const fit = () => { const all = app.current!.clientHeight, top = desk.current!.offsetTop; app.current!.style.setProperty('--sky', `${top}px`); painter.current?.settle(desk.current!.offsetWidth < app.current!.clientWidth * 0.8 ? 0 : Math.max(0, 1 - (top + 26) / all), first); first = false; }; const size = new ResizeObserver(fit); size.observe(app.current!); size.observe(desk.current!); fit(); return () => size.disconnect(); }, [tab]);
  useEffect(() => { dress(place); const from = s.tracks.findIndex((t) => t.id === was.current), to = s.tracks.findIndex((t) => t.id === s.track.id); if (was.current !== s.track.id) { const step = from < 0 || to < 0 ? 1 : Math.abs(to - from) > s.tracks.length / 2 ? Math.sign(from - to) : Math.sign(to - from) || 1; was.current = s.track.id; painter.current?.visit(place, step); if (air.current) air.current.gust = step; setHop((h) => h + 1); } else painter.current?.visit(place); air.current?.change(place); }, [s.track.id]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { player.screen = screen.current; }, [tube, tab]);

  const play = useCallback((t: Track) => { buzz(10); player.borrow(t); setTab('listen'); void player.play(t); }, []);
  // Songs shared from YouTube Music, or a link opened with Kaze.
  useEffect(() => { const q = new URLSearchParams(location.search), id = videoId(['url', 'text', 'title'].map((k) => q.get(k) || '').join(' ')); if (location.search) history.replaceState(null, '', location.pathname); if (id) play(videoTrack(id)); window.kazeShared = (text) => { const v = videoId(text); if (v) play(videoTrack(v)); }; }, [play]);
  useEffect(() => { window.kazeBack = () => { if (tab === 'listen') return false; setTab('listen'); return true; }; }, [tab]);

  useEffect(() => {
    const c = new AbortController(), t = s.track; setLines([]); setLyricNote('');
    if (t.id.includes('waterline')) void fetch(`${CORE}songs/at-the-waterline.lrc`, { signal: c.signal }).then((r) => r.text()).then((v) => setLines(parseLrc(v))).catch(() => undefined);
    else if (t.source === 'demo') setLyricNote('This one has no words. Just listen.');
    else void getCachedLyrics(t).then(async (kept) => { let r = kept; if (!r && open === 'lyrics') { setLyricNote('Looking for the words…'); try { r = await findLyrics(t, c.signal); if (r.syncedLyrics || r.plainLyrics || r.instrumental) void cacheLyrics(t, r); } catch { if (!c.signal.aborted) setLyricNote(navigator.onLine ? 'Lyrics could not be loaded.' : 'You’re offline.'); return; } } if (!r || c.signal.aborted) return; if (r.syncedLyrics) { setLines(parseLrc(r.syncedLyrics)); setLyricNote(''); } else setLyricNote(r.plainLyrics || (r.instrumental ? 'This one has no words. Just listen.' : 'No lyrics found for this song.')); });
    return () => c.abort();
  }, [s.track.id, open === 'lyrics']); // eslint-disable-line react-hooks/exhaustive-deps
  const line = useMemo(() => { let k = -1; lines.forEach((l, i) => { if (l.time <= s.time + 0.15) k = i; }); return k; }, [lines, s.time]);
  useEffect(() => { const el = document.getElementById(`line-${line}`), box = el?.parentElement; if (el && box) box.scrollTo({ top: el.offsetTop - box.clientHeight / 2 + el.offsetHeight / 2, behavior: 'smooth' }); }, [line, open]);
  useEffect(() => { const key = (e: KeyboardEvent) => { if (open || (e.target as HTMLElement).matches('input,[role=slider],button,md-icon-button')) return; if (e.code === 'Space') { e.preventDefault(); player.toggle(); } else if (e.key === 'ArrowRight') player.skip(1); else if (e.key === 'ArrowLeft') player.skip(-1); }; addEventListener('keydown', key); return () => removeEventListener('keydown', key); }, [open]);
  useEffect(() => { if (!s.problem) return; const t = setTimeout(() => player.clear(), 6000); return () => clearTimeout(t); }, [s.problem]);
  const add = async (files: FileList | null) => { const got = await player.add([...(files || [])]); if (got.length) setTab('library'); };
  // Pushing the landscape sideways walks to the next song.
  const slide = { onPointerDown: (e: React.PointerEvent) => { grip.current = { x: e.clientX, id: e.pointerId, by: 0 }; e.currentTarget.setPointerCapture(e.pointerId); }, onPointerMove: (e: React.PointerEvent) => { const g = grip.current; if (!g) return; const d = e.clientX - g.x; painter.current?.drag((g.by - d) / 320); g.by = d; }, onPointerUp: () => { const g = grip.current; grip.current = null; if (!g) return; if (Math.abs(g.by) > 56) { buzz(10); if (g.by < 0) player.skip(1); else { player.seek(0); player.skip(-1); } } else if (Math.abs(g.by) < 6) { if (tab !== 'listen') setTab('listen'); else player.toggle(); } }, onPointerCancel: () => { grip.current = null; } };

  return (
    <main ref={app} className={`app ${tab} ${s.playing ? 'playing' : ''} ${tube ? 'tube' : ''}`} onDragOver={(e) => { e.preventDefault(); setOver(true); }} onDragLeave={() => setOver(false)} onDrop={(e) => { e.preventDefault(); setOver(false); void add(e.dataTransfer.files); }}>
      <canvas ref={sky} className="sky" role="img" aria-label={`A painting of ${place.name.toLowerCase()}`} /><canvas ref={breeze} className="air" aria-hidden="true" /><div className="slide" {...slide} />
      <div className="top"><span className="logo">Kaze</span><span>{!installed && <IconButton icon="mobile_arrow_down" label="Get the app" onClick={() => setOpen('get')} />}<IconButton icon={s.sleepAt ? 'bedtime-fill' : 'bedtime'} label="Sleep timer" onClick={() => setOpen('sleep')} /></span></div>
      {lines[line] && s.playing && tab === 'listen' && !open && <p key={line} className="lyric">{lines[line].text}</p>}
      <Buddy look={look} awake={s.playing} hop={hop} small={tab !== 'listen'} />
      <section ref={desk} className="desk">
        <div key={tab} className="view">
          {tab === 'listen' ? <div className="now">
            {tube && <div className="screen" ref={screen} />}
            <div className="title"><div key={s.track.id}><h1>{s.track.title}</h1><p>{s.working || s.track.artist}</p></div><IconButton icon={s.liked.has(s.track.id) ? 'favorite-fill' : 'favorite'} on={s.liked.has(s.track.id)} label={s.liked.has(s.track.id) ? 'Unlike' : 'Like'} onClick={() => { buzz(12); player.like(); }} /></div>
            <WavySlider now={() => s.playing || player.audio.currentTime ? player.now : s.time} duration={s.duration} playing={s.playing} onSeek={(t) => player.seek(t)} />
            <div className="controls"><IconButton icon="shuffle" on={s.shuffle} label={s.shuffle ? 'Shuffle is on' : 'Shuffle'} onClick={() => player.shuffle()} /><button className="skip" aria-label="Previous song" onClick={() => { buzz(8); player.skip(-1); }}><md-ripple /><md-focus-ring /><Icon name="skip_previous-fill" /></button><PlayButton playing={s.playing} busy={!!s.working} beat={beat} onClick={() => { buzz(12); player.toggle(); }} /><button className="skip" aria-label="Next song" onClick={() => { buzz(8); player.skip(1); }}><md-ripple /><md-focus-ring /><Icon name="skip_next-fill" /></button><IconButton icon={s.loop === 'one' ? 'repeat_one' : 'repeat'} on={s.loop !== 'off'} label={{ off: 'Repeat is off', all: 'Repeating everything', one: 'Repeating this song' }[s.loop]} onClick={() => player.loop()} /></div>
            <div className="actions"><button className={s.form.id === 'you' ? '' : 'on'} disabled={tube} onClick={() => setOpen('costumes')}><md-ripple /><md-focus-ring /><Icon name="checkroom" /><span>{s.form.id === 'you' ? 'Costumes' : s.form.name}</span></button><button onClick={() => setOpen('lyrics')}><md-ripple /><md-focus-ring /><Icon name="lyrics" /><span>Lyrics</span></button></div>
          </div> : tab === 'find' ? <Find tracks={s.tracks} current={s.track} playing={s.playing} onPlay={play} /> : <Library tracks={s.tracks} current={s.track} playing={s.playing} liked={s.liked} onPlay={play} onAdd={() => file.current?.click()} />}
        </div>
        {tab !== 'listen' && <div className="mini"><button className="song" onClick={() => setTab('listen')} aria-label={`Open ${s.track.title}`}><md-ripple /><img src={postcard(s.track)} alt="" /><span className="words"><b>{s.track.title}</b><small>{s.working || s.track.artist}</small></span></button><IconButton icon={s.playing ? 'pause-fill' : 'play_arrow-fill'} tonal label={s.playing ? 'Pause' : 'Play'} onClick={() => player.toggle()} /><IconButton icon="skip_next-fill" label="Next song" onClick={() => player.skip(1)} /><i style={{ transform: `scaleX(${s.duration ? Math.min(1, s.time / s.duration) : 0})` }} /></div>}
        <nav>{([['listen', 'Listen', 'headphones'], ['find', 'Find', 'explore'], ['library', 'Library', 'library_music']] as const).map(([k, name, icon]) => <button key={k} className={tab === k ? 'on' : ''} aria-current={tab === k ? 'page' : undefined} onClick={() => { buzz(6); setTab(k); }}><span><md-ripple /><Icon name={tab === k ? `${icon}-fill` : icon} /></span>{name}</button>)}</nav>
      </section>
      {open === 'costumes' && <BottomSheet title="Dress up the sound" tall onClose={() => setOpen('')}><Costumes track={s.track} form={s.form} onPick={(f) => { setOpen(''); buzz(16); void player.play(player.state.track, f); }} /></BottomSheet>}
      {open === 'lyrics' && <BottomSheet title={s.track.title} tall onClose={() => setOpen('')}><div className="lyrics">{lines.length ? lines.map((l, i) => <button id={`line-${i}`} key={i} className={i === line ? 'on' : i < line ? 'past' : ''} onClick={() => player.seek(l.time)}>{l.text}</button>) : <p className="note">{lyricNote}</p>}</div></BottomSheet>}
      {open === 'sleep' && <BottomSheet title="Sleep timer" onClose={() => setOpen('')}><div className="times">{[0, 10, 20, 30, 45, 60].map((m) => <button key={m} className={!m && !s.sleepAt ? 'on' : ''} onClick={() => { player.sleep(m); setOpen(''); }}><md-ripple />{m ? `${m} min` : 'Off'}</button>)}</div>{s.sleepAt > 0 && <p className="note">Music stops at {new Date(s.sleepAt).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' })}.</p>}</BottomSheet>}
      {open === 'get' && <BottomSheet title="Get Kaze" onClose={() => setOpen('')}><Install /></BottomSheet>}
      {s.problem && <div className="snackbar" role="status"><span>{s.problem}</span><IconButton icon="close" label="Dismiss" onClick={() => player.clear()} /></div>}{over && <div className="drop">Drop your songs here</div>}
      <input ref={file} type="file" accept="audio/*,.mp3,.flac,.m4a,.aac,.ogg,.opus,.wav" multiple hidden onChange={(e) => { void add(e.target.files); e.target.value = ''; }} aria-label="Add music files" />
    </main>
  );
}
