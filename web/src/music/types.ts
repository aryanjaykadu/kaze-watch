export type TrackSource = 'demo' | 'local' | 'audius';

export interface Track {
  id: string;
  title: string;
  artist: string;
  album: string;
  duration: number;
  url: string;
  source: TrackSource;
  cover?: string;
  mimeType?: string;
  audioBlob?: Blob;
  /** Where the song sits in meaning, once Kaze has listened to it. */
  music?: number[];
  added?: number;
}

export interface LyricLine {
  time: number;
  text: string;
}

export interface LyricsResult {
  syncedLyrics: string | null;
  plainLyrics: string | null;
  instrumental: boolean;
}

export interface AudiusTrack {
  id: string;
  title: string;
  duration: number;
  is_streamable?: boolean;
  artwork?: Record<string, string> | null;
  user?: { name?: string };
}
