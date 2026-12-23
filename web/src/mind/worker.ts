import * as ort from 'onnxruntime-web/wasm';
import wasm from 'onnxruntime-web/ort-wasm-simd-threaded.wasm?url';
import { wordPieces } from './words';

ort.env.wasm.wasmPaths = { wasm };
ort.env.wasm.numThreads = self.crossOriginIsolated ? Math.min(4, navigator.hardwareConcurrency || 1) : 1;

type Job = { id: number; base: string } & ({ kind: 'listen'; windows: Float32Array[] } | { kind: 'read'; text: string });
const open = new Map<string, Promise<ort.InferenceSession>>();
let split: ((text: string) => number[]) | undefined;

function model(base: string, name: string) {
  if (!open.has(name)) {
    const loading = fetch(`${base}${name}.onnx`).then(async (reply) => {
      if (!reply.ok) throw new Error(`Kaze's hearing could not be downloaded (${reply.status}).`);
      return ort.InferenceSession.create(new Uint8Array(await reply.arrayBuffer()), { executionProviders: ['wasm'] });
    });
    loading.catch(() => open.delete(name));
    open.set(name, loading);
  }
  return open.get(name)!;
}
const unit = (v: Float32Array) => { let sum = 0; for (const x of v) sum += x * x; const l = Math.sqrt(sum) || 1; return v.map((x) => x / l); };

async function listen(base: string, windows: Float32Array[]) {
  const ears = await model(base, 'ears'), mind = await model(base, 'listen'), total = new Float32Array(512);
  for (const pcm of windows) {
    const { picture } = await ears.run({ pcm: new ort.Tensor('float32', pcm, [1, 480000]) });
    const heard = await mind.run({ input_features: picture });
    unit(heard.audio_embeds.data as Float32Array).forEach((v, i) => { total[i] += v; });
  }
  return { music: unit(total) };
}
async function read(base: string, text: string) {
  split ??= wordPieces(await (await fetch(`${base}words.json`)).json());
  const ids = split(text), size = [1, ids.length], wide = (v: number[]) => new ort.Tensor('int64', BigInt64Array.from(v.map(BigInt)), size);
  const out = await (await model(base, 'read')).run({ input_ids: wide(ids), attention_mask: wide(ids.map(() => 1)), token_type_ids: wide(ids.map(() => 0)) });
  const pick = (k: string) => Array.from(out[k].data as Float32Array), [c, s] = pick('hue');
  return { music: unit(Float32Array.from(pick('music'))), sound: pick('sound'), body: pick('body'), hue: (Math.atan2(s, c) * 180 / Math.PI + 360) % 360 };
}

let queue: Promise<unknown> = Promise.resolve();
self.onmessage = ({ data }: MessageEvent<Job>) => {
  queue = queue.then(async () => {
    try { self.postMessage({ id: data.id, ok: data.kind === 'listen' ? await listen(data.base, data.windows) : await read(data.base, data.text) }); }
    catch (cause) { self.postMessage({ id: data.id, error: cause instanceof Error ? cause.message : String(cause) }); }
  });
};
