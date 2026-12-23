import { bands, render, type Sound } from './shaper';

type Job = { id: number; l: Float32Array; r: Float32Array; sr: number; sound: Sound | null };
self.onmessage = ({ data: { id, l, r, sr, sound } }: MessageEvent<Job>) => {
  if (sound) { const out = render(l, r, sr, sound); self.postMessage({ id, ...out }, { transfer: [out.wav, out.bands.buffer] }); return; }
  const mono = new Float32Array(l.length); for (let i = 0; i < l.length; i++) mono[i] = (l[i] + r[i]) / 2;
  const out = bands(mono, sr); self.postMessage({ id, bands: out }, { transfer: [out.buffer] });
};
