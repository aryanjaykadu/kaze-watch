export type Body = Record<'bulk' | 'tall' | 'horns' | 'ears' | 'wings' | 'spikes' | 'plates' | 'flame' | 'tentacles' | 'eyes' | 'hood' | 'wisp', number>;

/** Who the little listener is today. The traits come from the forms, or from whatever you described. */
export interface Look { body: Body; hue: number; seed?: number }
export interface Pose { asleep?: boolean; still?: boolean; sticker?: boolean }

const INK = '#5b4453', hsl = (h: number, s: number, l: number) => `hsl(${Math.round(((h % 360) + 360) % 360)} ${s}% ${l}%)`;
const HAIR = [['#6b4a46', '#86605a', '#533836'], ['#3f4660', '#59627f', '#2f354b'], ['#a8694c', '#c58563', '#87513a'], ['#d9a96c', '#edc68f', '#ba8a50'], ['#4d5a55', '#687770', '#3a4541'], ['#8c5f78', '#aa7c94', '#6f485d']];

/** Draws the chibi as SVG. Groups carry class names so the page can make them breathe, nod and blink. */
export function chibi({ body: b, hue, seed = 0 }: Look, pose: Pose = {}) {
  const suit = hsl(hue, 52, 74), light = hsl(hue, 62, 84), shade = hsl(hue, 42, 62), deep = hsl(hue, 38, 47), belly = hsl(hue + 14, 60, 92), [hair, hairLight, hairDark] = HAIR[seed % HAIR.length], skin = '#ffe3cf', blush = '#ff9f9a';
  const line = `stroke="${INK}" stroke-width="3" stroke-linejoin="round" stroke-linecap="round"`, out: string[] = [], put = (s: string) => out.push(s);
  const path = (d: string, fill: string, more = line) => `<path d="${d}" fill="${fill}" ${more}/>`, soft = (d: string, fill: string, o = 1) => `<path d="${d}" fill="${fill}" opacity="${o}"/>`, both = (s: string) => `${s}<g transform="translate(240 0) scale(-1 1)">${s}</g>`;
  const ghost = b.wisp > 0.55, robot = b.plates > 0.75, wizard = b.hood > 0.7 && !ghost, octo = b.tentacles > 0.6, flame = b.flame > 0.6, dino = b.spikes > 0.5, horned = b.horns > 0.45, winged = b.wings > 0.45, eared = b.ears > 0.5, big = b.bulk > 0.78 && !robot && !dino && !octo, wide = 1 + (b.bulk - 0.4) * 0.22;
  const hooded = !robot && !wizard && !octo;

  put(`<ellipse class="c-shadow" cx="120" cy="257" rx="${62 * wide}" ry="8" fill="#3b2b46" opacity=".2"/>`);
  put('<g class="c-body">');
  if (winged) put(`<g class="c-wing">${both(`${path('M88 184C62 150 28 146 14 162C22 168 24 172 23 177C15 179 13 184 15 191C24 190 29 193 31 198C27 203 28 208 33 212C50 214 74 208 90 200Z', '#fffaf0')}${soft('M88 190C66 182 46 184 32 198C28 203 28 208 33 212C50 214 74 208 90 200Z', '#dfe3f2')}`)}</g>`);
  if (dino) put(`<g class="c-tail">${path('M160 236C186 240 206 230 212 208C200 214 188 210 176 206Z', suit)}${path('M190 211L196 200L202 211Z', deep)}</g>`);
  if (eared && b.ears > 0.6 && !winged) put(`<g class="c-tail">${path(b.bulk < 0.36 && b.tall > 0.35 ? 'M158 236C190 244 214 224 208 192C198 204 188 200 176 208Z' : 'M160 232C172 218 188 224 186 236C184 248 166 248 160 240Z', suit)}${b.bulk < 0.36 && b.tall > 0.35 ? soft('M208 192C198 204 192 202 186 206C194 214 200 212 206 214C209 206 209 199 208 192Z', '#fff6ea') : ''}</g>`);
  if (wizard) put(path('M76 178C62 206 54 232 50 250C76 258 164 258 190 250C186 232 178 206 164 178Z', shade));

  // Tummy, feet and arms.
  if (ghost) {
    put(path('M72 176C58 206 54 232 52 250C60 260 68 246 78 251C88 258 96 246 106 251C114 257 126 257 134 251C144 246 152 258 162 251C172 246 180 260 188 250C186 232 182 206 168 176Z', '#fbfbff'));
    put(soft('M168 176C182 206 186 232 188 250C180 260 172 246 162 251C157 254 153 253 150 251C160 226 158 198 150 176Z', hsl(hue, 45, 86), 0.8));
  } else {
    put(`<g transform="translate(120 0) scale(${wide.toFixed(3)} 1) translate(-120 0)">${path('M82 178C70 204 68 232 76 246C92 256 148 256 164 246C172 232 170 204 158 178Z', suit)}${soft('M158 178C170 204 172 232 164 246C156 251 146 253 136 253C152 236 154 204 146 178Z', shade, 0.75)}${path('M94 206C90 226 94 244 102 250C114 253 126 253 138 250C146 244 150 226 146 206C132 196 108 196 94 206Z', belly, '')}</g>`);
    if (robot) put(`${path('M80 184H160V246H80Z', suit)}${soft('M146 184H160V246H138Z', shade, 0.8)}${path('M96 198H144V226H96Z', '#fdf6e6')}<circle class="c-lamp" cx="107" cy="212" r="5" fill="#ff8d7e"/><circle cx="121" cy="212" r="5" fill="#ffd073"/><circle cx="135" cy="212" r="5" fill="#8bd3a8"/>`);
    if (octo) { for (const [x, d] of [[0, 0], [1, 6], [2, 0]]) put(both(`<g class="c-arm${x}">${path(`M${98 - x * 9} ${238 - d}C${84 - x * 15} ${262 - x * 3} ${58 - x * 14} ${262 - x * 8} ${54 - x * 14} ${240 - x * 6}C${52 - x * 13} ${230 - x * 5} ${66 - x * 13} ${230 - x * 5} ${65 - x * 13} ${240 - x * 6}C${72 - x * 12} ${246 - x * 5} ${82 - x * 8} ${240 - x * 3} ${86 - x * 7} ${226 - d}Z`, x % 2 ? light : suit)}</g>`)); }
    else put(both(`${path('M98 236C84 230 66 236 66 249C66 260 84 262 98 258C106 254 106 241 98 236Z', robot ? '#fdf6e6' : suit)}${path('M86 243C78 241 72 245 73 250C74 255 83 256 88 253C92 250 91 244 86 243Z', robot ? shade : belly, '')}`));
  }
  put(both(`<g class="c-hand">${path('M84 190C70 196 62 210 66 222C70 232 84 230 90 220C95 211 96 200 94 194Z', ghost ? '#fbfbff' : suit)}${soft('M66 222C70 232 84 230 90 220C84 222 74 222 66 214Z', shade, 0.6)}</g>`));
  if (!ghost && !robot) put(`<g class="c-scarf">${path('M146 178C168 180 190 172 206 182C196 186 198 192 206 198C188 200 164 196 146 190Z', '#ff9d86')}${soft('M172 189C184 191 196 192 206 198C188 200 164 196 146 190Z', '#e67e70')}</g>${path('M80 172C98 186 142 186 160 172C166 180 164 190 158 194C138 204 102 204 82 194C76 190 74 180 80 172Z', '#ffae93')}${soft('M82 188C102 198 138 198 158 188C163 191 162 192 158 194C138 204 102 204 82 194C78 192 78 190 82 188Z', '#e67e70')}`);
  put('</g><g class="c-head">');

  // What goes behind the face.
  if (flame) put(`<g class="c-flame" transform="translate(0 -20)">${path('M52 92C36 62 58 44 56 16C76 26 82 40 86 50C92 28 108 14 122 -6C130 18 148 28 152 48C160 38 168 32 176 14C188 44 202 60 188 92Z', '#ff9b54')}${soft('M72 88C62 68 78 58 80 42C92 54 94 62 98 66C104 46 112 40 122 24C128 44 142 50 146 66C152 60 156 54 160 46C170 64 178 74 168 90Z', '#ffd36e')}</g>`);
  if (horned) put(both(path(`M72 58C54 50 48 32 ${dino ? 58 : 54} ${dino ? 12 : 10}C62 26 78 32 90 42Z`, dino ? '#fff3dc' : hsl(hue + 25, 58, 88))));
  if (eared) put(both(`<g class="c-ear">${b.bulk < 0.45 && b.tall < 0.36 ? `${path('M76 52C58 22 60 -26 78 -30C98 -30 104 18 102 44Z', suit)}${soft('M81 38C71 14 72 -14 80 -17C90 -16 93 16 93 36Z', '#ffc9c6')}` : big ? `${path('M58 56C38 46 40 16 62 16C80 16 88 30 88 42Z', suit)}${soft('M62 47C50 41 52 26 64 26C74 27 78 35 78 41Z', '#ffc9c6')}` : `${path('M52 72C44 44 46 18 52 8C70 14 90 28 98 44Z', suit)}${soft('M60 58C55 42 55 28 58 21C70 27 80 35 86 44Z', '#ffc9c6')}`}</g>`));
  if (big && !eared) put(both(`<g class="c-ear">${path('M58 56C38 46 40 16 62 16C80 16 88 30 88 42Z', suit)}${soft('M62 47C50 41 52 26 64 26C74 27 78 35 78 41Z', '#ffc9c6')}</g>`));

  // Hood, hat, helmet or sheet.
  if (robot) put(`<g>${path('M120 26V6', 'none', `stroke="${INK}" stroke-width="4" stroke-linecap="round"`)}<circle class="c-lamp" cx="120" cy="2" r="8" fill="#ff8d7e" ${line}/>${path('M46 40C46 30 52 26 60 26H180C188 26 194 30 194 40V162C194 172 188 176 180 176H60C52 176 46 172 46 162Z', suit)}${soft('M180 26C188 26 194 30 194 40V162C194 172 188 176 180 176H164C174 130 176 70 168 26Z', shade, 0.7)}${both(path('M46 84H34V120H46Z', deep))}</g>`);
  else if (octo) put(`${path('M42 116C32 46 72 10 120 10C168 10 208 46 198 116C194 156 164 176 120 176C76 176 46 156 42 116Z', suit)}${soft('M198 116C206 58 184 26 150 14C178 48 180 122 146 173C174 166 195 148 198 116Z', shade, 0.65)}${soft('M66 58C72 42 84 32 96 28C100 34 92 42 84 50C78 57 72 64 66 58Z', '#fff', 0.55)}<circle cx="172" cy="52" r="7" fill="${light}"/><circle cx="186" cy="74" r="5" fill="${light}"/><circle cx="160" cy="34" r="4.5" fill="${light}"/>`);
  else {
    const cloth = ghost ? '#fbfbff' : suit;
    put(`${path('M40 112C36 56 72 28 120 28C168 28 204 56 200 112C197 152 166 176 120 176C74 176 43 152 40 112Z', cloth)}${soft('M200 112C203 66 180 40 148 31C176 60 180 128 146 173C176 166 197 146 200 112Z', ghost ? hsl(hue, 45, 86) : shade, 0.7)}${soft('M62 66C70 50 84 42 98 39C101 45 92 50 84 57C77 63 68 72 62 66Z', '#fff', 0.5)}`);
    if (dino) for (const [x, y, r] of [[92, 32, -16], [120, 24, 0], [148, 32, 16]]) put(`<g transform="rotate(${r} ${x} ${y})">${path(`M${x - 13} ${y + 8}L${x} ${y - 18}L${x + 13} ${y + 8}Z`, deep)}</g>`);
  }

  // Face and hair.
  put(path('M58 116C56 78 82 58 120 58C158 58 184 78 182 116C180 146 156 164 120 164C84 164 60 146 58 116Z', skin));
  put(soft('M58 116C60 146 84 164 120 164C156 164 180 146 182 116C176 138 154 151 120 151C86 151 64 138 58 116Z', '#f8c6ae', 0.7));
  put(`<g class="c-hair">${path('M57 116C50 78 78 54 120 54C162 54 190 78 183 116C178 108 175 100 173 92C169 98 162 101 155 101C157 95 156 88 153 83C146 95 128 102 109 102C113 97 114 91 113 86C104 98 90 104 77 104C78 100 78 97 77 94C70 98 62 106 57 116Z', hair)}${soft('M70 84C80 68 100 60 122 60C112 66 104 72 99 81C90 88 80 88 70 84Z', hairLight, 0.85)}${soft('M153 83C146 95 128 102 109 102C122 98 138 90 146 76C150 78 152 80 153 83Z', hairDark, 0.45)}</g>`);
  const eyes = b.eyes < 0.06 ? 'visor' : pose.asleep ? 'shut' : 'open';
  if (eyes === 'visor') put(`<g>${both(path('M78 108H112V130C112 136 78 136 78 130Z', '#50475f'))}${path('M112 116H128', 'none', `stroke="${INK}" stroke-width="4"`)}${both(soft('M84 112H94L86 128H84Z', '#fff', 0.35))}</g>`);
  else {
    if (eyes === 'open') put(`<g class="c-eyes">${both(`<ellipse cx="94" cy="121" rx="8.5" ry="11.5" fill="#4b3646"/><ellipse cx="94" cy="126" rx="5.5" ry="5" fill="${hsl(hue, 45, 48)}"/><circle cx="91" cy="116" r="3.6" fill="#fff"/><circle cx="97" cy="126" r="1.7" fill="#fff"/>`)}</g>`);
    put(`<g class="c-shut"${eyes === 'open' ? ' style="opacity:0"' : ''}>${both(path('M84 121C88 128 100 128 104 121', 'none', `stroke="${INK}" stroke-width="3.8" stroke-linecap="round"`))}</g>`);
  }
  put(both(`<ellipse cx="78" cy="137" rx="9.5" ry="5.5" fill="${blush}" opacity=".62"/>`));
  put(pose.asleep ? path('M116 139C118 143 122 143 124 139', 'none', `stroke="${INK}" stroke-width="3" stroke-linecap="round"`) : `<path class="c-mouth" d="M112 137C114 146 126 146 128 137Z" fill="#c9605f" ${line.replace('"3"', '"2.6"')}/>`);

  if (wizard) put(`<g class="c-hat">${path('M30 82C60 66 180 66 210 82C214 92 190 97 120 97C50 97 26 92 30 82Z', shade)}${path('M64 80C80 50 96 14 150 -22C158 -26 166 -18 160 -11C150 0 150 12 156 26C162 44 170 62 176 80C146 90 94 90 64 80Z', suit)}${soft('M150 12C156 40 168 62 176 80C160 86 146 87 136 87C146 66 148 36 150 12Z', shade, 0.7)}${path('M66 76C96 86 146 86 174 76L177 84C146 95 94 95 62 84Z', '#ffd98a')}<path d="M112 40l3.2 7.4 8 .7-6 5.300 1.800 7.900-7-4.200-7 4.200 1.800-7.900-6-5.300 8-.7z" fill="#fff0b8"/></g>`);
  // Headphones, always.
  const top = wizard ? 97 : octo ? 9 : robot ? 25 : 26;
  if (!wizard) put(path(`M45 112C38 ${top + 28} 74 ${top} 120 ${top}C166 ${top} 202 ${top + 28} 195 112`, 'none', `stroke="${INK}" stroke-width="13" stroke-linecap="round"`) + path(`M45 112C38 ${top + 28} 74 ${top} 120 ${top}C166 ${top} 202 ${top + 28} 195 112`, 'none', 'stroke="#fff4e4" stroke-width="7.500" stroke-linecap="round"'));
  put(both(`<g class="c-phone">${path('M54 96C36 96 28 108 28 122C28 136 36 148 54 148C60 148 62 142 62 122C62 102 60 96 54 96Z', '#fff4e4')}${path('M44 105C36 105 33 112 33 122C33 132 36 139 44 139C49 139 50 134 50 122C50 110 49 105 44 105Z', '#ff9d86')}${soft('M38 113C37 116 37 119 37 122', 'none')}</g>`));
  if (hooded && b.horns > 0.25 && !horned) put(path('M112 34C110 24 116 16 124 18C122 24 126 30 130 34Z', '#a6d59a'));
  put('</g>');
  return `<svg class="chibi${pose.still ? ' still' : ''}" viewBox="${pose.sticker ? '4 -34 232 302' : '-6 -38 252 306'}" xmlns="http://www.w3.org/2000/svg" aria-hidden="true">${out.join('')}</svg>`;
}
export const chibiUrl = (look: Look, pose: Pose = {}) => `data:image/svg+xml;utf8,${encodeURIComponent(chibi(look, { still: true, ...pose }))}`;
