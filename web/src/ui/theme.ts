import { Hct, SchemeTonalSpot, argbFromHex, hexFromArgb, type DynamicScheme } from '@material/material-color-utilities';
import type { Scene } from '../world/scenes';

const ROLES = ['primary', 'onPrimary', 'primaryContainer', 'onPrimaryContainer', 'secondary', 'onSecondary', 'secondaryContainer', 'onSecondaryContainer', 'tertiary', 'tertiaryContainer', 'onTertiaryContainer', 'surface', 'onSurface', 'onSurfaceVariant', 'surfaceContainerLowest', 'surfaceContainerLow', 'surfaceContainer', 'surfaceContainerHigh', 'surfaceContainerHighest', 'outline', 'outlineVariant', 'inverseSurface', 'inverseOnSurface', 'inversePrimary'] as const;
/** Material You: the whole interface takes its colours from the place the song is in. */
export function dress(scene: Scene) {
  const scheme = new SchemeTonalSpot(Hct.fromInt(argbFromHex(scene.seed)), scene.dark, 0), root = document.documentElement.style;
  for (const role of ROLES) root.setProperty(`--md-sys-color-${role.replace(/[A-Z]/g, (c) => `-${c.toLowerCase()}`)}`, hexFromArgb((scheme as DynamicScheme)[role]));
  ['top', 'middle', 'low'].forEach((n, i) => root.setProperty(`--sky-${n}`, scene.colours[i])); root.setProperty('--grass', scene.colours[9]); root.setProperty('--grass-deep', scene.colours[10]);
  root.colorScheme = scene.dark ? 'dark' : 'light'; document.querySelector('meta[name=theme-color]')?.setAttribute('content', scene.colours[0]);
}
