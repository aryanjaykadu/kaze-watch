/**
 * Bends a song into a character. Runs block by block so the Android app can
 * stream the same design. Every control is 0 to 1; rate and treble are -1 to 1.
 */
export type Sound = Record<'rate' | 'bass' | 'treble' | 'muffle' | 'drive' | 'crush' | 'space' | 'echo' | 'spin' | 'wobble' | 'ring' | 'hollow', number>;
export const speed = (sound: Sound) => 2 ** (sound.rate * 0.42);
export const plain = (sound: Sound) => Object.values(sound).every((v) => Math.abs(v) < 0.02);

const BLOCK = 512, TAU = Math.PI * 2;
const COMB = [1116, 1188, 1277, 1356, 1422, 1491, 1557, 1617], PASS = [556, 441, 341, 225];

class Biquad {
  private b0 = 1; private b1 = 0; private b2 = 0; private a1 = 0; private a2 = 0; private x1 = 0; private x2 = 0; private y1 = 0; private y2 = 0;
  constructor(kind: 'low' | 'high' | 'pass' | 'cut', freq: number, rate: number, gain = 0) {
    const w = TAU * Math.min(freq, rate * 0.45) / rate, c = Math.cos(w), al = Math.sin(w) / 2 * Math.SQRT2, A = 10 ** (gain / 40), q = 2 * Math.sqrt(A) * al;
    let b = [1, 0, 0], a = [1, 0, 0];
    if (kind === 'pass') { b = [(1 - c) / 2, 1 - c, (1 - c) / 2]; a = [1 + al, -2 * c, 1 - al]; }
    if (kind === 'cut') { b = [(1 + c) / 2, -1 - c, (1 + c) / 2]; a = [1 + al, -2 * c, 1 - al]; }
    if (kind === 'low') { b = [A * (A + 1 - (A - 1) * c + q), 2 * A * (A - 1 - (A + 1) * c), A * (A + 1 - (A - 1) * c - q)]; a = [A + 1 + (A - 1) * c + q, -2 * (A - 1 + (A + 1) * c), A + 1 + (A - 1) * c - q]; }
    if (kind === 'high') { b = [A * (A + 1 + (A - 1) * c + q), -2 * A * (A - 1 + (A + 1) * c), A * (A + 1 + (A - 1) * c - q)]; a = [A + 1 - (A - 1) * c + q, 2 * (A - 1 - (A + 1) * c), A + 1 - (A - 1) * c - q]; }
    [this.b0, this.b1, this.b2] = b.map((v) => v / a[0]); [, this.a1, this.a2] = a.map((v) => v / a[0]);
  }
  run(x: Float32Array, n: number) {
    const { b0, b1, b2, a1, a2 } = this; let { x1, x2, y1, y2 } = this;
    for (let i = 0; i < n; i++) { const v = x[i], y = b0 * v + b1 * x1 + b2 * x2 - a1 * y1 - a2 * y2 + 1e-20; x2 = x1; x1 = v; y2 = y1; y1 = y; x[i] = y; }
    this.x1 = x1; this.x2 = x2; this.y1 = y1; this.y2 = y2;
  }
}

export class Shaper {
  private t = 0; private eq: Biquad[][]; private lowKeep: Biquad[]; private loudIn = 1e-4; private loudOut = 1e-4;
  private hold = [0, 0, 0]; private line: Float32Array[]; private at = 0; private echo: Float32Array[]; private echoAt = 0; private damp = [0, 0];
  private comb: Float32Array[][]; private combAt: Int32Array[]; private combLow: Float32Array[]; private pass: Float32Array[][]; private passAt: Int32Array[];
  private side = 0; private mid = 1e-6; private low = new Float32Array(BLOCK); private behind = [0, 0];

  constructor(private s: Sound, private sr: number) {
    const cutoff = 420 + 17500 * (1 - s.muffle) ** 2.6;
    this.eq = [0, 1].map(() => [new Biquad('cut', 24, sr), new Biquad('low', 115, sr, 10 * s.bass), new Biquad('high', 3600, sr, 8 * s.treble), ...(s.muffle > 0.02 ? [new Biquad('pass', cutoff, sr)] : [])]);
    this.lowKeep = [new Biquad('pass', 190, sr)];
    const scale = sr / 44100, make = (n: number) => new Float32Array(Math.max(1, Math.round(n * scale)));
    this.line = [make(2048), make(2048)]; this.echo = [make(44100 * 0.34), make(44100 * 0.34)];
    this.comb = [0, 23].map((o) => COMB.map((n) => make(n + o))); this.pass = [0, 23].map((o) => PASS.map((n) => make(n + o)));
    this.combAt = [new Int32Array(8), new Int32Array(8)]; this.combLow = [new Float32Array(8), new Float32Array(8)]; this.passAt = [new Int32Array(4), new Int32Array(4)];
  }

  /** Works in place on up to 512 samples. */
  process(l: Float32Array, r: Float32Array, n: number) {
    const s = this.s, sr = this.sr; let power = 0;
    for (let i = 0; i < n; i++) power += l[i] * l[i] + r[i] * r[i];
    this.loudIn += (power / n - this.loudIn) * 0.012;

    if (s.hollow > 0.02) {
      const low = this.low;
      for (let i = 0; i < n; i++) { const m = (l[i] + r[i]) / 2, d = (l[i] - r[i]) / 2; this.mid += (m * m - this.mid) * 2e-5; this.side += (d * d - this.side) * 2e-5; low[i] = m; }
      this.lowKeep[0].run(low, n);
      // A mono song has nothing outside the middle, so take less of it away.
      const width = Math.min(1, this.side / this.mid * 14), cut = s.hollow * (0.35 + 0.55 * width), wide = 1 + 0.5 * s.hollow;
      for (let i = 0; i < n; i++) { const m = (l[i] + r[i]) / 2, d = (l[i] - r[i]) / 2 * wide, k = low[i] + (m - low[i]) * (1 - cut); l[i] = k + d; r[i] = k - d; }
    }
    if (s.drive > 0.02) {
      const g = 1 + 16 * s.drive * s.drive + 2 * s.drive, wet = Math.min(1, s.drive * 1.5), trim = 1 / g ** 0.62;
      for (let i = 0; i < n; i++) { l[i] += (Math.tanh(l[i] * g + 0.06) * trim * 1.5 - l[i]) * wet; r[i] += (Math.tanh(r[i] * g + 0.06) * trim * 1.5 - r[i]) * wet; }
    }
    if (s.crush > 0.02) {
      const every = 1 + 9 * s.crush * sr / 48000, steps = 2 ** (9 - 5 * s.crush), wet = Math.min(1, s.crush * 1.6), h = this.hold;
      for (let i = 0; i < n; i++) { if (++h[2] >= every) { h[2] -= every; h[0] = Math.round(l[i] * steps) / steps; h[1] = Math.round(r[i] * steps) / steps; } l[i] += (h[0] - l[i]) * wet; r[i] += (h[1] - r[i]) * wet; }
    }
    if (s.ring > 0.02) {
      const w = TAU * 62 / sr, wet = 0.85 * s.ring;
      for (let i = 0; i < n; i++) { const c = Math.sin((this.t + i) * w) * 1.5; l[i] += (l[i] * c - l[i]) * wet; r[i] += (r[i] * c - r[i]) * wet; }
    }
    this.eq[0].forEach((f) => f.run(l, n)); this.eq[1].forEach((f) => f.run(r, n));

    if (s.wobble > 0.02) {
      const [a, b] = this.line, len = a.length, depth = 0.0042 * sr * s.wobble, w = TAU * 0.75 / sr, base = depth + 60, wet = 0.45 + 0.4 * s.wobble; let at = this.at;
      for (let i = 0; i < n; i++) {
        a[at] = l[i]; b[at] = r[i];
        const read = (d: number, buf: Float32Array) => { let p = at - d; if (p < 0) p += len; const k = p | 0, f = p - k; return buf[k] + (buf[(k + 1) % len] - buf[k]) * f; };
        const m = Math.sin((this.t + i) * w), q = Math.sin((this.t + i) * w + 1.3);
        l[i] += (read(base + depth * m, a) - l[i]) * wet; r[i] += (read(base + depth * q, b) - r[i]) * wet;
        if (++at === len) at = 0;
      }
      this.at = at;
    }
    if (s.echo > 0.02) {
      const [a, b] = this.echo, len = a.length, back = 0.28 + 0.34 * s.echo, wet = 0.5 * s.echo; let at = this.echoAt;
      for (let i = 0; i < n; i++) { const x = a[at], y = b[at]; this.damp[0] += (y - this.damp[0]) * 0.35; this.damp[1] += (x - this.damp[1]) * 0.35; a[at] = l[i] + this.damp[0] * back; b[at] = r[i] + this.damp[1] * back; l[i] += x * wet; r[i] += y * wet; if (++at === len) at = 0; }
      this.echoAt = at;
    }
    if (s.space > 0.02) {
      const back = 0.74 + 0.23 * s.space, dark = 0.28, wet = 0.5 * s.space, dry = 1 - 0.32 * s.space;
      for (let c = 0; c < 2; c++) {
        const x = c ? r : l, comb = this.comb[c], cat = this.combAt[c], low = this.combLow[c], pass = this.pass[c], pat = this.passAt[c];
        for (let i = 0; i < n; i++) {
          const input = x[i] * 0.09; let sum = 0;
          for (let k = 0; k < 8; k++) { const buf = comb[k]; let p = cat[k]; const v = buf[p]; sum += v; low[k] = v * (1 - dark) + low[k] * dark; buf[p] = input + low[k] * back + 1e-20; if (++p === buf.length) p = 0; cat[k] = p; }
          for (let k = 0; k < 4; k++) { const buf = pass[k]; let p = pat[k]; const v = buf[p]; buf[p] = sum + v * 0.5; sum = v - sum; if (++p === buf.length) p = 0; pat[k] = p; }
          x[i] = x[i] * dry + sum * wet;
        }
      }
    }
    if (s.spin > 0.02) {
      const w = TAU / (sr * 8.2);
      for (let i = 0; i < n; i++) {
        const a = (this.t + i) * w, m = (l[i] + r[i]) * 0.5, p = Math.sin(a), back = Math.max(0, -Math.cos(a)) * 0.6 * s.spin;
        const x = m * Math.sqrt(1 - 0.92 * p), y = m * Math.sqrt(1 + 0.92 * p), u = l[i] + (x - l[i]) * s.spin, v = r[i] + (y - r[i]) * s.spin;
        this.behind[0] += (u - this.behind[0]) * 0.16; this.behind[1] += (v - this.behind[1]) * 0.16;
        l[i] = u + (this.behind[0] - u) * back; r[i] = v + (this.behind[1] - v) * back;
      }
    }
    // Keep the new voice about as loud as the old one, then round off any peaks.
    power = 0;
    for (let i = 0; i < n; i++) power += l[i] * l[i] + r[i] * r[i];
    this.loudOut += (power / n - this.loudOut) * 0.012;
    const gain = Math.min(3, Math.max(0.12, Math.sqrt((this.loudIn + 1e-7) / (this.loudOut + 1e-7))));
    for (let i = 0; i < n; i++) { const a = l[i] * gain, b = r[i] * gain; l[i] = Math.abs(a) > 0.8 ? Math.sign(a) * (0.8 + 0.2 * Math.tanh((Math.abs(a) - 0.8) * 5)) : a; r[i] = Math.abs(b) > 0.8 ? Math.sign(b) * (0.8 + 0.2 * Math.tanh((Math.abs(b) - 0.8) * 5)) : b; }
    this.t += n;
  }
}

/** Loudness of 24 bands, low to high, thirty times a second. This is what the light dances to. */
export const BANDS = 24;
export function bands(mono: Float32Array, sr: number, count = BANDS) {
  const N = 1024, half = N / 2, hop = sr / 30, frames = Math.max(1, Math.floor(mono.length / hop)), out = new Uint8Array(frames * count);
  const win = Float32Array.from({ length: N }, (_, i) => 0.5 - 0.5 * Math.cos(TAU * i / N)), cos = Float32Array.from({ length: half }, (_, i) => Math.cos(TAU * i / N)), sin = Float32Array.from({ length: half }, (_, i) => Math.sin(TAU * i / N));
  const flip = Uint16Array.from({ length: N }, (_, i) => { let r = 0; for (let b = 0; b < 10; b++) if (i & (1 << b)) r |= 512 >> b; return r; });
  const edge = Array.from({ length: count + 1 }, (_, i) => Math.max(1 + i * 0.5, 45 * (11000 / 45) ** (i / count) / sr * N)), re = new Float32Array(N), im = new Float32Array(N);
  for (let f = 0; f < frames; f++) {
    const start = Math.floor(f * hop) - half; for (let i = 0; i < N; i++) { re[flip[i]] = (mono[start + i] || 0) * win[i]; im[i] = 0; }
    for (let size = 2; size <= N; size *= 2) { const h = size / 2, step = N / size; for (let i = 0; i < N; i += size) for (let k = 0; k < h; k++) { const c = cos[k * step], s = sin[k * step], p = i + k, q = p + h, x = re[q] * c + im[q] * s, y = im[q] * c - re[q] * s; re[q] = re[p] - x; im[q] = im[p] - y; re[p] += x; im[p] += y; } }
    for (let b = 0; b < count; b++) { const lo = Math.floor(edge[b]), hi = Math.max(lo + 1, Math.ceil(edge[b + 1])); let top = 0; for (let k = lo; k < hi && k < half; k++) top = Math.max(top, re[k] * re[k] + im[k] * im[k]); const db = 10 * Math.log10(top / 65536 + 1e-9) + b * 0.75; out[f * count + b] = Math.max(0, Math.min(255, (db + 46) / 42 * 255)); }
  }
  return out;
}

/** Reshapes a whole song into a 16-bit WAV. */
export function render(l: Float32Array, r: Float32Array, sr: number, sound: Sound) {
  const rate = speed(sound), tail = Math.round(sr * 2.2 * Math.max(sound.space, sound.echo)), n = Math.floor(l.length / rate) + tail;
  const wav = new ArrayBuffer(44 + n * 4), head = new DataView(wav), pcm = new Int16Array(wav, 44), mono = new Float32Array(n), text = (o: number, v: string) => [...v].forEach((c, i) => head.setUint8(o + i, c.charCodeAt(0)));
  text(0, 'RIFF'); head.setUint32(4, 36 + n * 4, true); text(8, 'WAVEfmt '); head.setUint32(16, 16, true); head.setUint16(20, 1, true); head.setUint16(22, 2, true);
  head.setUint32(24, sr, true); head.setUint32(28, sr * 4, true); head.setUint16(32, 4, true); head.setUint16(34, 16, true); text(36, 'data'); head.setUint32(40, n * 4, true);
  const shaper = new Shaper(sound, sr), a = new Float32Array(BLOCK), b = new Float32Array(BLOCK);
  for (let i = 0; i < n; i += BLOCK) {
    const m = Math.min(BLOCK, n - i);
    for (let k = 0; k < m; k++) { const p = (i + k) * rate, j = p | 0, f = p - j; if (j + 1 < l.length) { a[k] = l[j] + (l[j + 1] - l[j]) * f; b[k] = r[j] + (r[j + 1] - r[j]) * f; } else a[k] = b[k] = 0; }
    shaper.process(a, b, m);
    for (let k = 0; k < m; k++) { pcm[(i + k) * 2] = a[k] * 32700; pcm[(i + k) * 2 + 1] = b[k] * 32700; mono[i + k] = (a[k] + b[k]) / 2; }
  }
  return { wav, bands: bands(mono, sr), seconds: n / sr };
}
