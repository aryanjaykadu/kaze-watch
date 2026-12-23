/**
 * Draws a character from twelve numbers the AI gives it. Everything is a flat
 * list of polygons, so the Android and Apple Watch apps can share the design.
 */
export type Body = Record<'bulk' | 'tall' | 'horns' | 'ears' | 'wings' | 'spikes' | 'plates' | 'flame' | 'tentacles' | 'eyes' | 'hood' | 'wisp', number>;
export interface Shape { points: number[]; kind: 'back' | 'body' | 'light' }

const mix = (a: number, b: number, t: number) => a + (b - a) * t;

/** A tapered stroke through a few points, returned as an outline. */
function limb(path: number[], widths: number[]) {
  const steps = 7, spine: number[][] = [], n = path.length / 2;
  const at = (i: number) => { const k = Math.max(0, Math.min(n - 1, i)); return [path[k * 2], path[k * 2 + 1]]; };
  for (let i = 0; i < n - 1; i++) {
    const [a, b, c, d] = [at(i - 1), at(i), at(i + 1), at(i + 2)];
    for (let s = i ? 1 : 0; s <= steps; s++) {
      const t = s / steps, q = (k: number) => 0.5 * (2 * b[k] + (c[k] - a[k]) * t + (2 * a[k] - 5 * b[k] + 4 * c[k] - d[k]) * t * t + (3 * b[k] - a[k] - 3 * c[k] + d[k]) * t * t * t);
      spine.push([q(0), q(1), mix(widths[i], widths[i + 1], t)]);
    }
  }
  const left: number[] = [], right: number[] = [];
  spine.forEach(([x, y, w], i) => {
    const p = spine[Math.max(0, i - 1)], q = spine[Math.min(spine.length - 1, i + 1)];
    const dx = q[0] - p[0], dy = q[1] - p[1], l = Math.hypot(dx, dy) || 1;
    left.push(x - dy / l * w, y + dx / l * w);
    right.unshift(x + dy / l * w, y - dx / l * w);
  });
  return [...left, ...right];
}

/** An ellipse that turns into a rounded box as `square` grows. */
function blob(x: number, y: number, rx: number, ry: number, square = 0, n = 28) {
  const out: number[] = [], e = mix(1, 0.32, square);
  for (let i = 0; i < n; i++) {
    const a = i / n * Math.PI * 2, c = Math.cos(a), s = Math.sin(a);
    out.push(x + rx * Math.sign(c) * Math.abs(c) ** e, y + ry * Math.sign(s) * Math.abs(s) ** e);
  }
  return out;
}

export function creature(b: Body, time = 0, beat = 0): Shape[] {
  const shapes: Shape[] = [], sway = Math.sin(time * 1.7), breathe = Math.sin(time * 2.1) * 0.008 + beat * 0.022;
  const put = (points: number[], kind: Shape['kind'] = 'body') => shapes.push({ points, kind });
  const both = (points: number[], kind: Shape['kind'] = 'body') => { put(points, kind); put(points.map((v, i) => i % 2 ? v : -v), kind); };
  const wisp = b.wisp > 0.55, octo = b.tentacles > 0.6, foot = wisp ? 0.98 : 0.92;
  const head = 0.2 - 0.07 * b.tall + 0.025 * b.bulk, top = 0.92 - 1.12 - 0.64 * b.tall - breathe;
  const sw = 0.15 + 0.33 * b.bulk + breathe, hw = 0.1 + 0.15 * b.bulk;
  const headY = top + head * 1.1, chest = headY + head * mix(1.25, 0.62, b.bulk), hip = mix(chest, foot, mix(0.46, 0.6, b.bulk));
  const arm = 0.045 + 0.085 * b.bulk, reach = hip - chest;

  if (b.wings > 0.45) {
    const s = 0.45 + 0.5 * b.wings, f = sway * 0.05 - beat * 0.05, y = chest + 0.04;
    both([sw * 0.4, y, sw + 0.22 * s, y - 0.34 * s + f, sw + 0.62 * s, y - 0.6 * s + f * 2, sw + 0.74 * s, y - 0.18 * s + f, sw + 0.56 * s, y - 0.1 * s + f, sw + 0.6 * s, y + 0.2 * s, sw + 0.38 * s, y + 0.18 * s, sw + 0.32 * s, y + 0.46 * s, sw * 0.5, y + 0.4 * s], 'back');
  }
  if (b.hood > 0.55) {
    const w = sw + 0.12 + 0.1 * b.hood, end = mix(hip, foot, wisp ? 0.35 : 0.8);
    put([-sw * 0.7, chest - 0.02, -w * 0.95, mix(chest, end, 0.55), -w - 0.03 + sway * 0.012, end, -w * 0.55, end - 0.05, -w * 0.25, end + 0.02, 0, end - 0.05, w * 0.25, end + 0.02, w * 0.55, end - 0.05, w + 0.03 + sway * 0.012, end, w * 0.95, mix(chest, end, 0.55), sw * 0.7, chest - 0.02], 'back');
  }
  if (b.flame > 0.35) {
    for (let i = -3; i <= 3; i++) {
      const x = i * (head * 0.42), h = (0.16 + 0.24 * b.flame) * (1 - Math.abs(i) * 0.17) * (1 + 0.22 * Math.sin(time * 9 + i * 2.1) + beat * 0.5);
      put([x - head * 0.4, headY - head * 0.25, x - head * 0.3, headY - head * 0.8 - h * 0.4, x + 0.03 * Math.sin(time * 7 + i), headY - head * 0.7 - h, x + head * 0.34, headY - head * 0.7 - h * 0.3, x + head * 0.4, headY - head * 0.25]);
    }
    if (b.flame > 0.7) both([sw * 0.5, chest + 0.03, sw * 0.72, chest - 0.12 - 0.06 * Math.sin(time * 8), sw * 0.86, chest - 0.03, sw + 0.07, chest - 0.17 - 0.05 * Math.sin(time * 10 + 1), sw + 0.04, chest + 0.09]);
  }

  // Legs, or whatever this one has instead.
  if (wisp) {
    const w = Math.sin(time * 2.4) * 0.07, tail: number[] = [];
    for (let i = 0; i <= 10; i++) { const t = i / 10; tail.push(-(hw + 0.03) * (1 - t) ** 0.8 + w * t * t + 0.1 * Math.sin(t * 5 + time * 2) * t, mix(hip - 0.06, foot, t)); }
    for (let i = 10; i >= 0; i--) { const t = i / 10; tail.push((hw + 0.03) * (1 - t) ** 0.8 + w * t * t + 0.1 * Math.sin(t * 5 + time * 2) * t, mix(hip - 0.06, foot, t)); }
    put(tail);
  } else if (octo) {
    for (let i = 0; i < 3; i++) {
      const s = 0.16 + i * 0.17, w = Math.sin(time * 2 + i * 1.3) * 0.05;
      both(limb([hw * 0.35, hip - 0.06, hw + s * 0.55, mix(hip, foot, 0.4) - i * 0.05, hw * 0.7 + s + w, foot - 0.03 - i * 0.09, hw * 0.7 + s + 0.13 + w, foot - 0.11 - i * 0.12], [arm + 0.03, arm + 0.005, 0.034, 0.008]));
    }
  } else {
    both(limb([hw * 0.52, hip - 0.05, hw * 0.86 + 0.02, mix(hip, foot, 0.5), hw * 0.88 + 0.03, foot - 0.02], [arm + 0.03, arm + 0.012, arm * 0.8]));
    both([hw * 0.88 - arm * 0.75, foot, hw * 0.88 - arm * 0.6, foot - 0.07, hw * 0.88 + arm, foot - 0.07, hw * 0.88 + arm * 1.5 + 0.07, foot - 0.015, hw * 0.88 + arm * 1.5 + 0.06, foot]);
  }

  // Trunk and arms.
  put([-sw, chest + 0.05, -sw * 0.72, chest - 0.03, 0, chest - 0.05, sw * 0.72, chest - 0.03, sw, chest + 0.05, sw * 0.88, chest + reach * 0.42, hw * 0.92, hip - reach * 0.16, hw + 0.01, hip, 0, hip + 0.05, -hw - 0.01, hip, -hw * 0.92, hip - reach * 0.16, -sw * 0.88, chest + reach * 0.42]);
  put(limb([0, headY + head * 0.4, 0, chest + 0.05], [head * mix(0.42, 0.95, b.bulk), sw * 0.62]));
  if (octo && b.bulk < 0.95) {
    for (let i = 0; i < 2; i++) {
      const w = Math.sin(time * 1.8 + i * 2) * 0.06;
      both(limb([sw * 0.8, chest + 0.06 + i * 0.09, sw + 0.17, chest + 0.12 + i * 0.16 + w, sw + 0.3, chest - 0.05 + i * 0.26 - w, sw + 0.4, chest - 0.14 + i * 0.3 + w], [arm + 0.01, arm, 0.034, 0.008]));
    }
  } else {
    const out = 0.07 + 0.08 * b.bulk, hand = chest + reach * 1.03 + 0.05;
    both(limb([sw * 0.88, chest + 0.07, sw + out, mix(chest, hand, 0.5), sw + out * 0.75, hand], [arm + 0.02, arm, arm * 0.85]));
    both(blob(sw + out * 0.75, hand + arm * 0.35, arm * 1.08, arm * 1.12, b.plates > 0.6 ? 0.7 : 0.15, 16));
    if (b.spikes > 0.45) for (let i = -1; i <= 1; i++) both([sw + out * 0.75 + i * arm * 0.7 - 0.02, hand + arm, sw + out * 0.75 + i * arm * 0.95, hand + arm * 1.3 + 0.09, sw + out * 0.75 + i * arm * 0.7 + 0.02, hand + arm]);
  }
  if (b.plates > 0.4) both([sw * 0.5, chest + 0.02, sw * 0.62, chest - 0.1 - 0.04 * b.plates, sw + 0.09, chest - 0.08, sw + 0.13, chest + 0.09, sw * 0.95, chest + 0.12]);
  if (b.spikes > 0.25) {
    both([sw * 0.55, chest, sw * 0.82, chest - 0.1 - 0.16 * b.spikes, sw * 0.95, chest + 0.04]);
    both([sw * 0.85, chest + 0.04, sw + 0.06 + 0.14 * b.spikes, chest - 0.03 - 0.12 * b.spikes, sw + 0.02, chest + 0.12]);
    if (b.spikes > 0.5 && b.hood < 0.5) for (let i = -2; i <= 2; i++) put([i * head * 0.32 - head * 0.2, headY - head * 0.6, i * head * 0.52, headY - head * (1.15 + 0.7 * b.spikes * (1 - Math.abs(i) * 0.2)), i * head * 0.32 + head * 0.2, headY - head * 0.6]);
  }

  // Head.
  const boxy = b.plates > 0.75 ? 0.75 : 0;
  put(blob(0, headY, head * (boxy ? 1 : 0.86), head, boxy));
  if (boxy) put([-0.012, headY - head * 0.9, -0.012, headY - head * 1.5, 0.012, headY - head * 1.5, 0.012, headY - head * 0.9]);
  if (b.hood > 0.4) put([-head * 1.12, headY + head * 0.75, -head * 1.12, headY - head * 0.2, -head * 0.62, headY - head * 0.95, head * 0.12 + sway * 0.01, headY - head * (1.15 + 0.95 * b.hood), head * 0.62, headY - head * 0.95, head * 1.12, headY - head * 0.2, head * 1.12, headY + head * 0.75, sw * 0.6, chest + 0.05, -sw * 0.6, chest + 0.05]);
  if (b.ears > 0.35) { const e = 0.5 + b.ears; both([head * 0.22, headY - head * 0.75, head * 0.72, headY - head * (0.95 + 0.62 * e), head * 0.86, headY - head * 0.3]); }
  if (b.horns > 0.28) { const h = b.horns; both(limb([head * 0.5, headY - head * 0.55, head * (0.95 + 0.4 * h), headY - head * (0.9 + 0.3 * h), head * (1 + 0.35 * h), headY - head * (1.2 + 1.1 * h)], [head * 0.24, head * 0.17, 0.004])); }

  // Eyes are the only light.
  const angry = Math.max(b.horns, b.spikes, b.bulk * 0.6), ey = headY + head * 0.06, blink = Math.sin(time * 0.9) > 0.988 ? 0.15 : 1;
  const slit = (x: number, y: number, s: number) => [x - s, y - s * mix(0.1, -0.35, angry) * blink, x + s * 0.2, y - s * 0.55 * blink, x + s, y - s * mix(0.3, 0.75, angry) * blink, x + s * 0.7, y + s * 0.35 * blink, x - s * 0.3, y + s * 0.45 * blink];
  if (b.eyes < 0.06) put([-head * 0.62, ey - head * 0.17, head * 0.62, ey - head * 0.17, head * 0.5, ey + head * 0.17, -head * 0.5, ey + head * 0.17], 'light');
  else if (b.eyes < 0.2) put(blob(0, ey, head * 0.36, head * 0.3 * blink), 'light');
  else {
    both(slit(head * 0.37, ey, head * 0.27), 'light');
    if (b.eyes > 0.45) both(blob(head * 0.3, ey - head * 0.42, head * 0.1, head * 0.12 * blink, 0, 12), 'light');
    if (b.eyes > 0.75) { put(blob(0, ey - head * 0.62, head * 0.11, head * 0.13 * blink, 0, 12), 'light'); both(blob(head * 0.52, ey + head * 0.36, head * 0.08, head * 0.09 * blink, 0, 12), 'light'); }
  }
  return shapes;
}
