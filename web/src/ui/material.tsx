import '@material/web/button/filled-button.js';
import '@material/web/button/filled-tonal-button.js';
import '@material/web/chips/chip-set.js';
import '@material/web/chips/filter-chip.js';
import '@material/web/chips/suggestion-chip.js';
import '@material/web/focus/md-focus-ring.js';
import '@material/web/iconbutton/filled-tonal-icon-button.js';
import '@material/web/iconbutton/icon-button.js';
import '@material/web/progress/circular-progress.js';
import '@material/web/progress/linear-progress.js';
import '@material/web/ripple/ripple.js';
import { useEffect, useRef, useState, type HTMLAttributes, type ReactNode, type Ref } from 'react';
import { ICONS } from './icons';

type Md = HTMLAttributes<HTMLElement> & { key?: string | number; ref?: Ref<HTMLElement>; class?: string; disabled?: boolean; slot?: string; label?: string; selected?: boolean; indeterminate?: boolean; value?: number; elevated?: boolean; for?: string; type?: string };
declare global { namespace JSX { interface IntrinsicElements { 'md-filled-button': Md; 'md-filled-tonal-button': Md; 'md-chip-set': Md; 'md-filter-chip': Md; 'md-suggestion-chip': Md; 'md-focus-ring': Md; 'md-filled-tonal-icon-button': Md; 'md-icon-button': Md; 'md-circular-progress': Md; 'md-linear-progress': Md; 'md-ripple': Md } } }

export const Icon = ({ name, slot }: { name: string; slot?: string }) => <svg className="icon" viewBox="0 -960 960 960" aria-hidden="true" {...(slot ? { slot } : {})}><path d={ICONS[name]} /></svg>;
export function IconButton({ icon, label, on, tonal, onClick, disabled }: { icon: string; label: string; on?: boolean; tonal?: boolean; onClick: () => void; disabled?: boolean }) {
  const Tag = tonal ? 'md-filled-tonal-icon-button' : 'md-icon-button';
  return <Tag class={on ? 'on' : ''} aria-label={label} disabled={disabled || undefined} onClick={onClick}><Icon key={icon} name={icon} /></Tag>;
}

const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
const time = (s: number) => { const v = Math.max(0, Math.floor(s || 0)), h = Math.floor(v / 3600); return `${h ? `${h}:${String(Math.floor(v / 60) % 60).padStart(2, '0')}` : Math.floor(v / 60)}:${String(v % 60).padStart(2, '0')}`; };

/** Material's wavy progress. It ripples while music plays and lies flat when it stops. */
export function WavySlider({ now, duration, playing, onSeek }: { now: () => number; duration: number; playing: boolean; onSeek: (s: number) => void }) {
  const box = useRef<HTMLDivElement>(null), wave = useRef<SVGPathElement>(null), rest = useRef<SVGPathElement>(null), knob = useRef<HTMLElement>(null), left = useRef<HTMLSpanElement>(null), drag = useRef<number | null>(null), live = useRef({ now, duration, playing }); live.current = { now, duration, playing };
  useEffect(() => {
    let raf = 0, amp = 0, phase = 0, last = 0, width = box.current!.clientWidth, shown = -1; const size = new ResizeObserver(() => { width = box.current?.clientWidth || width; }); size.observe(box.current!);
    const frame = (ms: number) => {
      raf = requestAnimationFrame(frame); const dt = Math.min(0.05, (ms - last) / 1000 || 0); last = ms; const s = live.current, at = drag.current ?? (s.duration ? Math.min(1, s.now() / s.duration) : 0), x = 3 + at * (width - 6);
      amp += ((s.playing && drag.current === null && !calm ? 3.6 : 0) - amp) * (1 - Math.exp(-7 * dt)); phase += dt * 5.2 * (s.playing ? 1 : 0); let d = ''; const end = Math.max(3, x - 9);
      for (let i = 3; i <= end; i += 3) { const ease = Math.min(1, (i - 3) / 14, (end - i) / 14 + 0.05); d += `${d ? 'L' : 'M'}${i} ${(14 + Math.sin(i / 6.4 - phase) * amp * ease).toFixed(2)}`; }
      wave.current?.setAttribute('d', d || 'M3 14h.01'); rest.current?.setAttribute('d', x + 9 < width - 3 ? `M${x + 9} 14H${width - 3}` : ''); if (knob.current) knob.current.style.transform = `translateX(${x}px)`;
      const sec = Math.floor(at * s.duration); if (sec !== shown && left.current) { shown = sec; left.current.textContent = time(sec); box.current?.setAttribute('aria-valuenow', String(sec)); box.current?.setAttribute('aria-valuetext', time(sec)); }
    };
    raf = requestAnimationFrame(frame); return () => { cancelAnimationFrame(raf); size.disconnect(); };
  }, []);
  const pick = (e: React.PointerEvent) => { const b = box.current!.getBoundingClientRect(); return Math.max(0, Math.min(1, (e.clientX - b.left) / b.width)); };
  return <div className="seek"><div ref={box} className="wavy" role="slider" tabIndex={0} aria-label="Position in song" aria-valuemin={0} aria-valuemax={Math.round(duration)}
    onPointerDown={(e) => { e.currentTarget.setPointerCapture(e.pointerId); drag.current = pick(e); e.currentTarget.classList.add('held'); }} onPointerMove={(e) => { if (drag.current !== null) drag.current = pick(e); }} onPointerUp={(e) => { if (drag.current !== null) onSeek(drag.current * duration); drag.current = null; e.currentTarget.classList.remove('held'); }} onPointerCancel={(e) => { drag.current = null; e.currentTarget.classList.remove('held'); }}
    onKeyDown={(e) => { if (e.key === 'ArrowRight' || e.key === 'ArrowLeft') { e.preventDefault(); e.stopPropagation(); onSeek(now() + (e.key === 'ArrowRight' ? 5 : -5)); } }}>
    <svg height="28" width="100%" aria-hidden="true"><path ref={rest} className="rest" /><path ref={wave} className="wave" /></svg><i ref={knob} /></div><p><span ref={left}>0:00</span><span>{time(duration)}</span></p></div>;
}

/** A play button that softens from a circle into a slowly turning cookie while music plays. */
export function PlayButton({ playing, busy, beat, onClick }: { playing: boolean; busy: boolean; beat: () => number; onClick: () => void }) {
  const shape = useRef<SVGPathElement>(null), live = useRef(playing); live.current = playing;
  useEffect(() => {
    let raf = 0, bump = 0, speed = 0, turn = 0, last = 0, kick = 0;
    const frame = (ms: number) => {
      raf = requestAnimationFrame(frame); const dt = Math.min(0.04, (ms - last) / 1000 || 0); last = ms; const goal = live.current ? 0.072 : 0; speed += ((goal - bump) * 190 - speed * 15) * dt; bump += speed * dt; turn += dt * (live.current && !calm ? 0.34 : 0); kick = Math.max(kick * Math.exp(-7 * dt), calm ? 0 : beat() * 0.045);
      let d = ''; for (let i = 0; i < 90; i++) { const a = i / 90 * Math.PI * 2, r = 43 * (1 + kick) * (1 - Math.abs(bump) * 0.5 + bump * Math.cos(9 * a)); d += `${i ? 'L' : 'M'}${(50 + r * Math.cos(a + turn)).toFixed(2)} ${(50 + r * Math.sin(a + turn)).toFixed(2)}`; } shape.current?.setAttribute('d', `${d}Z`);
    };
    raf = requestAnimationFrame(frame); return () => cancelAnimationFrame(raf);
  }, [beat]);
  return <button className="play" aria-label={playing ? 'Pause' : 'Play'} onClick={onClick}><svg className="cookie" viewBox="0 0 100 100" aria-hidden="true"><path ref={shape} /></svg><md-ripple /><md-focus-ring />{busy ? <md-circular-progress indeterminate aria-label="Loading" /> : <Icon key={String(playing)} name={playing ? 'pause-fill' : 'play_arrow-fill'} />}</button>;
}

/** A modal bottom sheet you can drag away. */
export function BottomSheet({ title, onClose, children, tall }: { title: string; onClose: () => void; children: ReactNode; tall?: boolean }) {
  const box = useRef<HTMLElement>(null), from = useRef<number | null>(null), [leaving, setLeaving] = useState(false); const close = () => { setLeaving(true); setTimeout(onClose, calm ? 0 : 220); };
  useEffect(() => { box.current?.focus({ preventScroll: true }); const back = () => { close(); return true; }; const was = window.kazeBack; window.kazeBack = back; const key = (e: KeyboardEvent) => { if (e.key === 'Escape') close(); }; addEventListener('keydown', key); return () => { window.kazeBack = was; removeEventListener('keydown', key); }; }, []); // eslint-disable-line react-hooks/exhaustive-deps
  const move = (e: React.PointerEvent, end = false) => { if (from.current === null) return; const by = Math.max(0, e.clientY - from.current); if (end) { from.current = null; box.current!.style.transform = ''; box.current!.style.transition = ''; if (by > 90) close(); } else { box.current!.style.transition = 'none'; box.current!.style.transform = `translateY(${by}px)`; } };
  return <div className={`modal ${leaving ? 'leaving' : ''}`}><button className="scrim" aria-label="Close" onClick={close} /><section ref={box} className={`sheet ${tall ? 'tall' : ''}`} role="dialog" aria-modal="true" aria-label={title} tabIndex={-1}><header onPointerDown={(e) => { from.current = e.clientY; e.currentTarget.setPointerCapture(e.pointerId); }} onPointerMove={(e) => move(e)} onPointerUp={(e) => move(e, true)} onPointerCancel={(e) => move(e, true)}><i /><h2>{title}</h2></header>{children}</section></div>;
}
