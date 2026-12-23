import type { AudiusTrack, LyricsResult, Track } from './types';

export function formatTime(seconds: number) {
  if (!Number.isFinite(seconds) || seconds < 0) return '0:00';
  const whole = Math.floor(seconds);
  return `${Math.floor(whole / 60)}:${String(whole % 60).padStart(2, '0')}`;
}

export function mapAudiusTrack(track: AudiusTrack): Track {
  return {
    id: `audius-${track.id}`,
    title: track.title || 'Untitled track',
    artist: track.user?.name || 'Audius artist',
    album: 'Audius',
    duration: track.duration || 0,
    url: `https://api.audius.co/v1/tracks/${encodeURIComponent(track.id)}/stream?app_name=Kaze`,
    source: 'audius',
  };
}

export function parseLrc(input: string): Array<{ time: number; text: string }> {
  const lines: Array<{ time: number; text: string }> = [];
  const timestampPattern = /\[(\d{1,2}):(\d{2})(?:[.:](\d{1,3}))?\]/g;

  for (const rawLine of input.split(/\r?\n/)) {
    const matches = [...rawLine.matchAll(timestampPattern)];
    if (matches.length === 0) continue;
    const text = rawLine.replace(timestampPattern, '').trim();
    if (!text) continue;
    for (const match of matches) {
      const fraction = match[3] ? Number(`0.${match[3]}`) : 0;
      lines.push({ time: Number(match[1]) * 60 + Number(match[2]) + fraction, text });
    }
  }
  return lines.sort((a, b) => a.time - b.time);
}

export function estimatePlainLyrics(input: string, duration: number): Array<{ time: number; text: string }> {
  const textLines = input
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter((line) => line && !/^\[(?:ar|ti|al|by|re|ve|offset):/i.test(line));
  if (textLines.length === 0) return [];
  const weights = textLines.map((line) => Math.max(1, line.split(/\s+/).length + line.length / 20));
  const total = weights.reduce((sum, weight) => sum + weight, 0);
  let elapsed = Math.min(1.2, duration * 0.03);
  return textLines.map((text, index) => {
    const result = { time: elapsed, text };
    elapsed += (duration * weights[index]) / total;
    return result;
  });
}

const AUDIUS_HOSTS = ['https://api.audius.co', 'https://discoveryprovider.audius.co'];
export async function searchAudius(query: string, signal: AbortSignal) {
  const params = new URLSearchParams({ query, limit: '20', app_name: 'Kaze' });
  let last: unknown;
  for (const host of AUDIUS_HOSTS) {
    try {
      const reply = await fetch(`${host}/v1/tracks/search?${params}`, { signal });
      if (reply.ok) return (((await reply.json()) as { data?: AudiusTrack[] }).data || []).filter((t) => t.is_streamable !== false).map(mapAudiusTrack);
      last = new Error(`Audius returned ${reply.status}.`);
    } catch (cause) { if (signal.aborted) throw cause; last = cause; }
  }
  throw last instanceof Error ? last : new Error('Audius could not be reached.');
}

const same = (v: string) => v.normalize('NFKD').replace(/[\u0300-\u036f]/g, '').trim().toLocaleLowerCase();
/** Synced lyrics from LRCLIB. This sends the song's title and artist, so the player only asks when told to. */
export async function findLyrics(track: Track, signal: AbortSignal): Promise<LyricsResult> {
  const reply = await fetch(`https://lrclib.net/api/search?${new URLSearchParams({ track_name: track.title, artist_name: track.artist })}`, { signal });
  if (!reply.ok) throw new Error(`LRCLIB returned ${reply.status}.`);
  const found = (await reply.json() as Array<LyricsResult & { trackName?: string; artistName?: string; duration?: number }>).find((i) => same(i.trackName || '') === same(track.title) && same(i.artistName || '') === same(track.artist) && (typeof i.duration !== 'number' || Math.abs(i.duration - track.duration) <= 4));
  return { syncedLyrics: found?.syncedLyrics || null, plainLyrics: found?.plainLyrics || null, instrumental: Boolean(found?.instrumental) };
}
