import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { creature } from '../src/dial/creature';
import { FORMS, SONGS, YOU, ranked } from '../src/mind/mind';
import { wordPieces } from '../src/mind/words';
import { parseLrc } from '../src/music/catalog';
import { bands, plain, render, speed } from '../src/sound/shaper';

const sr = 48000, tone = (hz: number, seconds = 2) => Float32Array.from({ length: sr * seconds }, (_, i) => 0.4 * Math.sin(2 * Math.PI * hz * i / sr) + 0.1 * Math.sin(2 * Math.PI * 90 * i / sr));
const loud = (wav: ArrayBuffer) => { const p = new Int16Array(wav, 44); let sum = 0, top = 0; for (const v of p) { sum += v * v; top = Math.max(top, Math.abs(v)); } return { rms: Math.sqrt(sum / p.length) / 32768, top }; };

describe('forms', () => {
  it('keep every song audible, unclipped and the right length', () => {
    const l = tone(440), r = tone(446);
    for (const form of FORMS) { const out = render(l, r, sr, form.sound), { rms, top } = loud(out.wav); expect(rms, form.name).toBeGreaterThan(0.03); expect(rms, form.name).toBeLessThan(0.6); expect(top, form.name).toBeLessThanOrEqual(32767); expect(out.seconds, form.name).toBeGreaterThanOrEqual(2 / speed(form.sound) - 0.01); }
  }, 30000);
  it('leave the original alone', () => { expect(plain(YOU.sound)).toBe(true); expect(speed(YOU.sound)).toBe(1); });
  it('choose fitting songs', () => { const best = (id: string) => ranked(FORMS.find((f) => f.id === id)!, SONGS)[0].title; expect([best('volt'), best('bitwise'), best('ember'), best('riot')]).toEqual(['Overclock', 'Coin Door', 'Dust Jacket', 'Kerosene']); });
  it('draw a body with eyes and no broken points', () => { for (const f of FORMS) { const s = creature(f.body, 1.2, 0.5); expect(s.some((p) => p.kind === 'light')).toBe(true); expect(s.every((p) => p.points.every(Number.isFinite))).toBe(true); } });
});
it('hears bass as bass', () => { const b = bands(tone(60), sr), f = 30 * 24; expect(Math.max(...b.slice(f, f + 5))).toBeGreaterThan(Math.max(...b.slice(f + 14, f + 24)) + 60); });
it('splits words the way the model was taught', () => { const split = wordPieces(JSON.parse(readFileSync('../core/words.json', 'utf8'))); expect(split('A tired Wizard, café!')).toEqual([101, 1037, 5458, 10276, 1010, 7668, 999, 102]); });
it('reads timed lyrics', () => { expect(parseLrc('[00:12.50]Hello\n[ar:x]\n[01:02.00]Again')).toEqual([{ time: 12.5, text: 'Hello' }, { time: 62, text: 'Again' }]); });
