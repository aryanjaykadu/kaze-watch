import { Check, Download, LoaderCircle, Share, SquarePlus } from 'lucide-react';
import { useEffect, useState } from 'react';

type Prompt = Event & { prompt: () => Promise<void> };
let prompt: Prompt | null = null; const heard = new Set<() => void>(); const tell = () => heard.forEach((f) => f());
let kept = { done: 0, of: 0 };
export const installed = matchMedia('(display-mode: standalone)').matches || (navigator as { standalone?: boolean }).standalone === true;
const apple = /iPhone|iPad|iPod/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1), droid = /Android/.test(navigator.userAgent);
addEventListener('beforeinstallprompt', (e) => { e.preventDefault(); prompt = e as Prompt; tell(); });

async function keep(all: boolean) { const w = (await navigator.serviceWorker?.ready)?.active; w?.postMessage({ kind: 'keep', all }); }
export function startOffline() {
  if (!('serviceWorker' in navigator) || import.meta.env.DEV) return;
  navigator.serviceWorker.addEventListener('message', (e) => { if (e.data?.kind === 'kept') { kept = { done: e.data.done, of: e.data.of }; tell(); } });
  void navigator.serviceWorker.register('./sw.js').then(() => keep(installed)).catch(() => undefined);
}
export function Install() {
  const [, redraw] = useState(0), [busy, setBusy] = useState(false); useEffect(() => { const f = () => redraw((n) => n + 1); heard.add(f); return () => { heard.delete(f); }; }, []);
  const full = kept.of > 12 && kept.done === kept.of;
  return <div className="get">
    {installed ? <p className="lead"><Check />Kaze is on this device.</p> : apple ? <><h3>iPhone and iPad</h3><ol><li>Open this page in Safari.</li><li>Tap <Share aria-label="Share" /> Share, then <SquarePlus aria-hidden="true" /> <b>Add to Home Screen</b>.</li><li>Open Kaze from your home screen and add your music.</li></ol></> : prompt ? <><h3>{droid ? 'Android phone' : 'This computer'}</h3><button className="wide" onClick={() => { void prompt?.prompt(); }}><Download />Install Kaze</button></> : <><h3>{droid ? 'Android phone' : 'This computer'}</h3><p>Open your browser’s menu and choose <b>{droid ? 'Add to Home screen' : 'Install Kaze'}</b>. For an iPhone, open this page there in Safari.</p></>}
    <h3>No internet</h3><p>{full ? 'Everything is saved on this device.' : 'The player and its songs save themselves. Search by feeling and describing a character need 75 MB more.'}</p>
    {!full && <button className="wide soft" disabled={busy} onClick={() => { setBusy(true); void keep(true); }}>{busy ? <><LoaderCircle className="spin" />Saving {kept.of > 12 ? `${kept.done} of ${kept.of}` : ''}</> : <><Download />Save everything</>}</button>}
    <h3>Apple Watch</h3><p>Start a song on your iPhone, then open Now Playing on the watch to play, pause and skip.</p>
  </div>;
}
