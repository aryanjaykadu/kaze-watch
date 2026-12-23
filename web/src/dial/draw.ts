import type { Form } from '../mind/mind';
import { creature } from './creature';

export interface Look { size: number; turn: number; open: number; press: number; progress: number; beat: number; time: number; hue: number; alarm: number; forms: Form[]; shown: Form; live: boolean }
const TAU = Math.PI * 2, ink = (h: number, s: number, l: number, a = 1) => `hsl(${h} ${s}% ${l}% / ${a})`;
export const STEP = TAU / 14;
let metal: { size: number; body: HTMLCanvasElement; ring: HTMLCanvasElement } | undefined;

function sheet(size: number, paint: (x: CanvasRenderingContext2D, r: number) => void) {
  const c = document.createElement('canvas'); c.width = c.height = size;
  const x = c.getContext('2d')!; x.translate(size / 2, size / 2); paint(x, size / 2); return c;
}
function circle(x: CanvasRenderingContext2D, r: number, fill: string | CanvasGradient) { x.beginPath(); x.arc(0, 0, r, 0, TAU); x.fillStyle = fill; x.fill(); }
function brushed(x: CanvasRenderingContext2D, stops: string[], turn = 0) {
  const g = x.createConicGradient ? x.createConicGradient(turn, 0, 0) : x.createLinearGradient(-200, -200, 200, 200);
  stops.forEach((c, i) => g.addColorStop(i / (stops.length - 1), c)); return g;
}

function makeMetal(size: number) {
  const body = sheet(size, (x, r) => {
    // The case: a twelve-sided shell with four buttons set into it.
    const edge = () => { x.beginPath(); for (let i = 0; i < 12; i++) { const a = (i + 0.5) / 12 * TAU, q = r * (i % 3 === 1 ? 0.985 : 0.955); x.lineTo(Math.cos(a) * q, Math.sin(a) * q); } x.closePath(); };
    x.save(); x.shadowColor = '#000'; x.shadowBlur = r * 0.09; x.shadowOffsetY = r * 0.03; edge(); x.fillStyle = '#0c0f0d'; x.fill(); x.restore();
    edge(); x.fillStyle = brushed(x, ['#2b312e', '#111513', '#3b433f', '#171c19', '#29302c', '#0f1311', '#3f4843', '#161b18', '#2b312e'], -0.6); x.fill();
    x.lineWidth = r * 0.012; x.strokeStyle = '#59645d70'; x.stroke();
    circle(x, r * 0.9, '#050706');
    for (let i = 0; i < 4; i++) {
      x.save(); x.rotate((i + 0.5) / 4 * TAU); x.translate(r * 0.925, 0);
      x.beginPath(); x.roundRect(-r * 0.028, -r * 0.1, r * 0.075, r * 0.2, r * 0.03); x.fillStyle = '#060807'; x.fill(); x.lineWidth = r * 0.008; x.strokeStyle = '#4a554e'; x.stroke(); x.restore();
    }
  });
  const ring = sheet(size, (x, r) => {
    // The bezel you turn.
    circle(x, r * 0.885, brushed(x, ['#59625d', '#1b201d', '#737d77', '#232926', '#4d5651', '#171c19', '#79847d', '#262c29', '#59625d'], 0.3));
    circle(x, r * 0.86, brushed(x, ['#1d2320', '#343c38', '#161a18', '#3a423d', '#1a1f1c', '#313834', '#1d2320'], 1));
    for (let i = 0; i < 84; i++) { x.save(); x.rotate(i / 84 * TAU); x.fillStyle = i % 2 ? '#090c0a' : '#4b554f'; x.fillRect(r * 0.862, -r * 0.008, r * 0.022, r * 0.016); x.restore(); }
    circle(x, r * 0.735, '#040605'); x.beginPath(); x.arc(0, 0, r * 0.735, 0, TAU); x.lineWidth = r * 0.01; x.strokeStyle = '#6b766f55'; x.stroke();
  });
  return { size, body, ring };
}

/** One of the three wind-shaped shutters that close over the core. */
function shutter(x: CanvasRenderingContext2D, r: number, open: number) {
  for (let i = 0; i < 3; i++) {
    x.save(); x.rotate(i / 3 * TAU + open * 1.15 - 0.5);
    const p = (a: number, q: number): [number, number] => [Math.cos(a) * q * r, Math.sin(a) * q * r], slip = open * 1.05;
    x.translate(...p(0.95, slip)); x.beginPath(); x.moveTo(...p(0.09, 1.04)); x.arc(0, 0, r * 1.04, 0.09, TAU / 3 - 0.05);
    x.quadraticCurveTo(...p(TAU / 3 + 0.62, 0.6), ...p(1.35, 0.1)); x.quadraticCurveTo(...p(0.72, 0.52), ...p(0.09, 1.04)); x.closePath();
    const g = x.createLinearGradient(...p(0.2, 1), ...p(1.9, 0.5)); g.addColorStop(0, '#1d2420'); g.addColorStop(0.55, '#0a0d0b'); g.addColorStop(1, '#141a16');
    x.fillStyle = g; x.fill(); x.lineWidth = r * 0.012; x.strokeStyle = '#3e4a43'; x.stroke(); x.restore();
  }
}

export function paintCreature(x: CanvasRenderingContext2D, form: Form, scale: number, time: number, beat: number, hue = form.hue) {
  x.save(); x.scale(scale, scale); x.lineJoin = 'round';
  const shapes = creature(form.body, time, beat), trace = (p: number[]) => { x.beginPath(); for (let i = 0; i < p.length; i += 2) x.lineTo(p[i], p[i + 1]); x.closePath(); };
  x.strokeStyle = ink(hue, 100, 86, 0.5); x.lineWidth = 0.035;
  for (const s of shapes) if (s.kind !== 'light') { trace(s.points); x.stroke(); }
  for (const s of shapes) { trace(s.points); x.fillStyle = s.kind === 'light' ? ink(hue, 100, 84) : s.kind === 'back' ? ink(hue, 55, 8) : '#030503'; x.fill(); }
  x.restore();
}

export function drawDial(x: CanvasRenderingContext2D, look: Look) {
  const { size, turn, open, press, progress, beat, time, forms, shown, alarm } = look, r = size / 2;
  const hue = alarm ? 2 : look.hue, glow = 0.55 + 0.45 * Math.max(beat, 0.35 + 0.2 * Math.sin(time * 2));
  if (metal?.size !== size) metal = makeMetal(size);
  x.clearRect(0, 0, size, size); x.save(); x.translate(r, r);
  x.drawImage(metal.body, -r, -r);
  for (let i = 0; i < 4; i++) {
    x.save(); x.rotate((i + 0.5) / 4 * TAU); x.translate(r * 0.925, 0); x.beginPath(); x.roundRect(-r * 0.012, -r * 0.07, r * 0.036, r * 0.14, r * 0.018);
    x.shadowColor = ink(hue, 100, 55); x.shadowBlur = r * 0.09 * glow; x.fillStyle = ink(hue, 95, 42 + 22 * glow); x.fill(); x.restore();
  }
  x.save(); x.rotate(turn); x.drawImage(metal.ring, -r, -r);
  forms.forEach((form, i) => {
    x.save(); x.rotate(i * STEP - Math.PI / 2); x.translate(r * 0.797, 0); const on = form === shown;
    x.beginPath(); x.moveTo(r * 0.032, 0); x.lineTo(0, r * (on ? 0.036 : 0.024)); x.lineTo(-r * 0.032, 0); x.lineTo(0, -r * (on ? 0.036 : 0.024)); x.closePath();
    if (on) { x.shadowColor = ink(alarm ? 2 : form.hue, 100, 60); x.shadowBlur = r * 0.08; }
    x.fillStyle = ink(alarm ? 2 : form.hue, on ? 100 : 65, on ? 66 : 38); x.fill(); x.restore();
  });
  x.restore();
  // Progress runs around the inside edge.
  x.lineWidth = r * 0.026; x.lineCap = 'round'; x.beginPath(); x.arc(0, 0, r * 0.705, 0, TAU); x.strokeStyle = ink(hue, 60, 13); x.stroke();
  if (progress > 0) { x.save(); x.beginPath(); x.arc(0, 0, r * 0.705, -Math.PI / 2, -Math.PI / 2 + TAU * Math.min(1, progress)); x.shadowColor = ink(hue, 100, 55); x.shadowBlur = r * 0.07; x.strokeStyle = ink(hue, 100, 62); x.stroke(); x.restore(); }

  const core = r * 0.668 * (1 - 0.075 * press + 0.012 * beat);
  x.save(); x.shadowColor = ink(hue, 100, 50, 0.9); x.shadowBlur = r * (0.05 + 0.13 * glow); circle(x, core, ink(hue, 90, 25)); x.restore();
  x.save(); x.beginPath(); x.arc(0, 0, core, 0, TAU); x.clip();
  const g = x.createRadialGradient(0, core * 0.05, core * 0.06, 0, 0, core); g.addColorStop(0, ink(hue, 100, 80 + 8 * beat)); g.addColorStop(0.42, ink(hue, 98, 55 + 6 * beat)); g.addColorStop(0.8, ink(hue, 92, 32)); g.addColorStop(1, ink(hue, 85, 13)); circle(x, core, g);
  x.save(); x.rotate(time * 0.12); x.lineWidth = core * 0.012; x.strokeStyle = ink(hue, 100, 88, 0.17);
  for (let k = 1; k < 5; k++) { x.beginPath(); x.arc(0, 0, core * (0.24 * k + ((time * 0.09) % 0.24)), k, k + 4.4); x.stroke(); } x.restore();
  if (open > 0.02) { x.globalAlpha = Math.min(1, open * 1.6); x.save(); x.translate(0, core * 0.03); paintCreature(x, shown, core * (0.62 + 0.3 * open) * (1 + 0.02 * beat), time, look.live ? beat : 0, hue); x.restore(); x.globalAlpha = 1; }
  if (open < 0.995) shutter(x, core, open);
  const shade = x.createRadialGradient(0, 0, core * 0.72, 0, 0, core); shade.addColorStop(0, '#0000'); shade.addColorStop(1, '#000a'); circle(x, core, shade);
  const shine = x.createLinearGradient(-core * 0.6, -core, core * 0.25, core * 0.35); shine.addColorStop(0, '#ffffff38'); shine.addColorStop(0.34, '#ffffff0d'); shine.addColorStop(0.36, '#fff0');
  circle(x, core, shine); x.restore();
  x.beginPath(); x.arc(0, 0, core, 0, TAU); x.lineWidth = r * 0.014; x.strokeStyle = ink(hue, 70, 62, 0.55); x.stroke();
  // The marker everything lines up with.
  x.beginPath(); x.moveTo(0, -r * 0.752); x.lineTo(-r * 0.034, -r * 0.7); x.lineTo(r * 0.034, -r * 0.7); x.closePath(); x.fillStyle = ink(hue, 100, 80); x.shadowColor = ink(hue, 100, 55); x.shadowBlur = r * 0.06; x.fill();
  x.restore();
}
