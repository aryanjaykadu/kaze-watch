import { FORMS } from '../mind/mind';
import type { Body } from '../dial/creature';
import type { Face } from '../stage/stage';
import type { Track } from './types';

const SIREN: Face = { hue: 322, body: { bulk: 0.22, tall: 0.72, horns: 0.55, ears: 0, wings: 0.75, spikes: 0, plates: 0, flame: 0, tentacles: 0, eyes: 0.3, hood: 0, wisp: 1 } };
const known = new Map<string, Face>();
function dice(text: string) { let h = 2166136261; for (const c of text) h = Math.imul(h ^ c.codePointAt(0)!, 16777619); return () => { h = Math.imul(h ^ (h >>> 15), 2246822507); h = Math.imul(h ^ (h >>> 13), 3266489909); h ^= h >>> 16; return (h >>> 0) / 4294967296; }; }

/** Every song has its own alien, and it is always the same one. */
export function faceOf(track: Track): Face {
  let face = known.get(track.id); if (face) return face;
  const built = track.source === 'demo' ? ['waterline', 'brick', 'overclock', 'nave', 'coin', 'benthic', 'perigee', 'dust', 'kerosene', 'podium', 'windowsill'].findIndex((k) => track.id.includes(k)) : -1;
  if (built === 0) face = SIREN;
  else if (built > 0) face = FORMS[built];
  else {
    const roll = dice(`${track.artist}\u0000${track.title}`), base = FORMS[1 + Math.floor(roll() * 10)].body, other = FORMS[1 + Math.floor(roll() * 10)].body, blend = 0.12 + roll() * 0.3;
    const body = Object.fromEntries(Object.keys(base).map((k) => { const key = k as keyof Body; return [k, Math.max(0, Math.min(1, base[key] * (1 - blend) + other[key] * blend + (base[key] > 0.1 ? (roll() - 0.5) * 0.3 : 0)))]; })) as Body; body.eyes = [0.3, 0.3, 0.3, 0, 0.1, 0.6, 1][Math.floor(roll() * 7)];
    face = { hue: Math.floor(roll() * 360), body };
  }
  known.set(track.id, face); return face;
}
