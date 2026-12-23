import type { Track } from './types';

interface Yt { playVideo(): void; pauseVideo(): void; seekTo(s: number, ahead: boolean): void; loadVideoById(id: string, start?: number): void; getCurrentTime(): number; getDuration(): number; getVideoData(): { title?: string; author?: string }; destroy(): void }
interface Api { Player: new (el: HTMLElement, o: unknown) => Yt }
declare global { interface Window { YT?: Api; onYouTubeIframeAPIReady?: () => void } }

/** Finds the video in anything you might paste or share from YouTube or YouTube Music. */
export function videoId(text: string) { const m = /(?:youtu\.be\/|[?&]v=|\/(?:shorts|embed|live)\/)([\w-]{11})(?![\w-])/.exec(text); return m && /(?:^|[/.\s])youtu(?:be\.com|\.be)\//i.test(text) ? m[1] : null; }
export const videoTrack = (id: string): Track => ({ id: `yt-${id}`, title: 'YouTube video', artist: 'YouTube', album: 'YouTube', duration: 0, url: `https://www.youtube.com/watch?v=${id}`, source: 'youtube' });

let api: Promise<Api> | undefined;
function load() { return api ??= new Promise<Api>((done, fail) => { if (window.YT?.Player) return done(window.YT); window.onYouTubeIframeAPIReady = () => done(window.YT!); const s = document.createElement('script'); s.src = 'https://www.youtube.com/iframe_api'; const lost = () => { api = undefined; s.remove(); fail(new Error('YouTube could not be reached. Check your internet.')); }; s.onerror = lost; setTimeout(() => { if (!window.YT?.Player) lost(); }, 15000); document.head.append(s); }); }

/** YouTube's own player, shown on the page as its rules ask. It streams; nothing is saved. */
export class Tube {
  player: Yt | null = null; private id = '';
  constructor(private tell: { state: (playing: boolean, ended: boolean) => void; about: (id: string, title: string, artist: string, duration: number) => void; fail: (why: string) => void }) {}
  async play(id: string, host: HTMLElement, from = 0) {
    const YT = await load(); this.id = id; if (this.player && host.querySelector('iframe')) { this.player.loadVideoById(id, from); return; }
    host.replaceChildren(document.createElement('div')); this.player = new YT.Player(host.firstElementChild as HTMLElement, { width: '100%', height: '100%', videoId: id, host: 'https://www.youtube-nocookie.com', playerVars: { autoplay: 1, playsinline: 1, rel: 0, start: Math.floor(from), origin: location.origin }, events: { onReady: () => this.player?.playVideo(), onStateChange: (e: { data: number }) => { if (e.data === 1) { const d = this.player!.getVideoData(); this.tell.about(this.id, d.title || 'YouTube video', (d.author || 'YouTube').replace(/ - Topic$/, ''), this.player!.getDuration()); } if ([0, 1, 2].includes(e.data)) this.tell.state(e.data === 1, e.data === 0); }, onError: (e: { data: number }) => this.tell.fail(e.data === 101 || e.data === 150 ? 'The owner only allows this one on YouTube itself.' : 'YouTube could not play that video.') } });
  }
  stop() { try { this.player?.destroy(); } catch { /* already gone */ } this.player = null; }
  get now() { try { return this.player?.getCurrentTime() || 0; } catch { return 0; } }
}
