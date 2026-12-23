import type { Scene } from './scenes';

interface Mote { x: number; y: number; z: number; s: number; a: number; w: number }
/** Petals, seeds, snow, rain and fireflies, carried by the same wind as the clouds. */
export class Air {
  private raf = 0; private last = 0; private time = 0; private motes: Mote[] = []; private kind: Scene['air']; private next: Scene['air']; private fade = 1; private colour: string[]; gust = 0;
  constructor(private canvas: HTMLCanvasElement, scene: Scene) { this.kind = this.next = scene.air; this.colour = scene.colours; this.motes = Array.from({ length: 34 }, () => ({ x: Math.random(), y: Math.random(), z: 0.4 + Math.random() * 0.6, s: Math.random() * 6.28, a: Math.random() * 6.28, w: 0.5 + Math.random() })); if (!matchMedia('(prefers-reduced-motion: reduce)').matches) this.raf = requestAnimationFrame(this.frame); }
  change(scene: Scene) { this.next = scene.air; this.colour = scene.colours; }
  dispose() { cancelAnimationFrame(this.raf); }
  private frame = (ms: number) => {
    this.raf = requestAnimationFrame(this.frame); const raw = (ms - this.last) / 1000; if (document.hidden || (raw < 0.02 && this.last)) return; this.last = ms; const dt = Math.min(0.05, raw || 0.02); this.time += dt; this.gust *= Math.exp(-1.6 * dt);
    const c = this.canvas, k = Math.min(devicePixelRatio, 2), w = c.clientWidth, h = c.clientHeight; if (c.width !== Math.round(w * k) || c.height !== Math.round(h * k)) { c.width = Math.round(w * k); c.height = Math.round(h * k); }
    if (this.kind !== this.next) { this.fade -= dt * 2.4; if (this.fade <= 0) { this.kind = this.next; this.fade = 0; } } else this.fade = Math.min(1, this.fade + dt * 1.6);
    const x = c.getContext('2d')!, t = this.time, kind = this.kind, n = kind === 'rain' || kind === 'snow' ? 34 : kind === 'fireflies' ? 18 : 13; x.setTransform(k, 0, 0, k, 0, 0); x.clearRect(0, 0, w, h);
    for (let i = 0; i < n; i++) {
      const m = this.motes[i], fall = { seeds: 0.012, petals: 0.055, leaves: 0.06, snow: 0.06, rain: 0.95, fireflies: 0.004 }[kind], drift = { seeds: 0.05, petals: 0.07, leaves: 0.075, snow: 0.018, rain: 0.05, fireflies: 0.01 }[kind];
      m.x -= (drift + this.gust * 0.5) * m.z * dt * m.w; m.y += fall * m.z * dt * (kind === 'fireflies' ? Math.sin(t * 0.5 + m.s) * 4 : 1) + Math.sin(t * 0.8 + m.s) * 0.0004; m.a += dt * m.w * 1.4; if (m.x < -0.06) m.x = 1.06; if (m.x > 1.06) m.x = -0.06; if (m.y > 1.05) { m.y = -0.05; m.x = Math.random() * 1.2; } if (m.y < -0.06) m.y = 1.04;
      const px = m.x * w, py = m.y * h; x.save(); x.translate(px, py); x.globalAlpha = this.fade * (0.5 + 0.5 * m.z);
      if (kind === 'petals') { x.rotate(m.a); x.scale(1, 0.55 + 0.4 * Math.sin(m.a * 1.7)); x.fillStyle = i % 3 ? '#ffd3de' : '#fff0f3'; x.beginPath(); x.moveTo(0, -6 * m.z); x.bezierCurveTo(6 * m.z, -4, 5 * m.z, 5, 0, 7 * m.z); x.bezierCurveTo(-5 * m.z, 5, -6 * m.z, -4, 0, -6 * m.z); x.fill(); }
      else if (kind === 'leaves') { x.rotate(m.a); x.scale(1, 0.5 + 0.5 * Math.sin(m.a * 1.3)); x.fillStyle = this.colour[i % 2 ? 12 : 13]; x.beginPath(); x.moveTo(-8 * m.z, 0); x.quadraticCurveTo(0, -7 * m.z, 9 * m.z, 0); x.quadraticCurveTo(0, 7 * m.z, -8 * m.z, 0); x.fill(); }
      else if (kind === 'snow') { x.fillStyle = '#fff'; x.beginPath(); x.arc(Math.sin(t + m.s) * 8, 0, 1.4 + 2.4 * m.z, 0, 7); x.fill(); }
      else if (kind === 'rain') { x.globalAlpha *= 0.42; x.strokeStyle = '#f4fbfb'; x.lineWidth = 1.3 * m.z; x.lineCap = 'round'; x.beginPath(); x.moveTo(0, 0); x.lineTo(-3, 19 * m.z); x.stroke(); }
      else if (kind === 'fireflies') { const glow = Math.max(0, Math.sin(t * 1.3 * m.w + m.s)); x.globalAlpha = this.fade * glow; const g = x.createRadialGradient(0, 0, 0, 0, 0, 13); g.addColorStop(0, '#fffbd0'); g.addColorStop(0.2, '#ffe98ad0'); g.addColorStop(1, '#ffe98a00'); x.fillStyle = g; x.beginPath(); x.arc(Math.sin(t * 0.6 + m.s) * 16, Math.cos(t * 0.5 + m.s) * 10, 13, 0, 7); x.fill(); }
      else { x.rotate(Math.sin(t + m.s) * 0.3); x.strokeStyle = '#ffffffc0'; x.lineWidth = 0.9; x.beginPath(); x.moveTo(0, 0); x.lineTo(0, 7); for (let j = -2; j <= 2; j++) { x.moveTo(0, 0); x.lineTo(j * 2.6, -5 + Math.abs(j)); } x.stroke(); }
      x.restore();
    }
  };
}
