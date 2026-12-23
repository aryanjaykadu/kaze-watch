import { createHash } from 'node:crypto';
import { readdirSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import { join, relative, resolve } from 'node:path';
import react from '@vitejs/plugin-react';
import { defineConfig, type Plugin } from 'vite';

/** Writes the offline worker once every file has its final name. */
function offline(): Plugin {
  let out = 'dist';
  const walk = (dir: string): string[] => readdirSync(dir).flatMap((n) => { const p = join(dir, n); return statSync(p).isDirectory() ? walk(p) : [p]; });
  return { name: 'kaze-offline', apply: 'build', configResolved(c) { out = resolve(c.root, c.build.outDir); }, closeBundle() {
    const files = walk(out).map((f) => `./${relative(out, f).replaceAll('\\', '/')}`).filter((f) => !/sw\.js$|\.map$|share\.jpg$|core\/forms\.json$/.test(f)).sort();
    const songs = files.filter((f) => f.startsWith('./core/songs/')), mind = files.filter((f) => /\.(onnx|wasm)$|words\.json$/.test(f)), shell = ['./', ...files.filter((f) => !songs.includes(f) && !mind.includes(f) && f !== './index.html')];
    const mark = createHash('sha256'); for (const f of ['./index.html', ...shell.slice(1)]) mark.update(f).update(readFileSync(join(out, f)));
    writeFileSync(join(out, 'sw.js'), readFileSync('src/sw.js', 'utf8').replace('__VERSION__', mark.digest('hex').slice(0, 12)).replace('__SHELL__', JSON.stringify(shell)).replace('__SONGS__', JSON.stringify(songs)).replace('__MIND__', JSON.stringify(mind)));
  } };
}
export default defineConfig({ base: './', plugins: [react(), offline()], worker: { format: 'es' }, server: { host: '127.0.0.1', port: 4191, fs: { allow: ['..'] } }, build: { target: 'es2022', chunkSizeWarningLimit: 1500 } });
