import { useEffect, useState } from 'react';
import { Icon } from './ui/material';

type Prompt = Event & { prompt: () => Promise<void> };
let prompt: Prompt | null = null; const heard = new Set<() => void>(); const tell = () => heard.forEach((f) => f());
let kept = { done: 0, of: 0 };
export const installed = matchMedia('(display-mode: standalone)').matches || (navigator as { standalone?: boolean }).standalone === true || 'KazeNative' in window;
const apple = /iPhone|iPad|iPod/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1), droid = /Android/.test(navigator.userAgent);
addEventListener('beforeinstallprompt', (e) => { e.preventDefault(); prompt = e as Prompt; tell(); });

const FILES = 'https://github.com/aryanjaykadu/kaze-watch/releases/latest/download';
async function keep(all: boolean) { const w = (await navigator.serviceWorker?.ready)?.active; w?.postMessage({ kind: 'keep', all }); }
export function startOffline() {
  if (!('serviceWorker' in navigator) || import.meta.env.DEV || 'KazeNative' in window) return;
  navigator.serviceWorker.addEventListener('message', (e) => { if (e.data?.kind === 'kept') { kept = { done: e.data.done, of: e.data.of }; tell(); } });
  void navigator.serviceWorker.register('./sw.js').then(() => keep(installed)).catch(() => undefined);
}
export function Install() {
  const [, redraw] = useState(0), [busy, setBusy] = useState(false); useEffect(() => { const f = () => redraw((n) => n + 1); heard.add(f); return () => { heard.delete(f); }; }, []);
  const full = kept.of > 12 && kept.done === kept.of;
  return <div className="get">
    {installed ? <p className="lead"><Icon name="check_circle-fill" />Kaze is on this device.</p> : apple ? <><h3>iPhone and iPad</h3><ol><li>Open this page in Safari.</li><li>Tap <Icon name="ios_share" /> Share, then <Icon name="add_box" /> <b>Add to Home Screen</b>.</li><li>Open Kaze from your home screen and add your music.</li></ol></> : prompt ? <><h3>{droid ? 'Android phone' : 'This computer'}</h3><md-filled-button onClick={() => { void prompt?.prompt(); }}><Icon slot="icon" name="mobile_arrow_down" />Install Kaze</md-filled-button></> : <><h3>{droid ? 'Android phone' : 'This computer'}</h3><p>Open your browser’s menu and choose <b>{droid ? 'Add to Home screen' : 'Install Kaze'}</b>. For an iPhone, open this page there in Safari.</p></>}
    {!installed && droid && <p>You can also <a href={`${FILES}/kaze-android.apk`}>download the Android app</a> (80 MB). It has everything built in, including the parts that work with no internet.</p>}
    <h3>No internet</h3><p>{full ? 'Everything is saved on this device.' : 'The player and its songs save themselves. Search by feeling and made-up costumes need 75 MB more.'}</p>
    {!full && <md-filled-tonal-button disabled={busy || undefined} onClick={() => { setBusy(true); void keep(true); }}><Icon slot="icon" name="download" />{busy ? `Saving ${kept.of > 12 ? `${kept.done} of ${kept.of}` : ''}` : 'Save everything'}</md-filled-tonal-button>}
    <h3>Android watch</h3><p>Kaze for Wear OS keeps songs on the watch and plays them without your phone. <a href={`${FILES}/kaze-android-watch.apk`}>Download it</a> (8 MB), then <a href="https://github.com/aryanjaykadu/kaze-watch#android-watch" target="_blank" rel="noopener">follow these steps</a> to put it on.</p>
    <h3>Apple Watch</h3><p>Start a song on your iPhone, then open Now Playing on the watch to play, pause and skip.</p>
  </div>;
}
