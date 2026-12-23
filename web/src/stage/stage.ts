import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { creature, type Body } from '../dial/creature';
import * as glsl from './shaders';

export interface Face { hue: number; body: Body }
export interface Feed { playing: boolean; progress: number; bands: Uint8Array | null; frame: number; alarm: boolean }
const STEP = Math.PI * 2 / 14, BARS = 72, SEEN = 15, TAU = Math.PI * 2;
export const BANDS = 24;
const wrap = (i: number, n: number) => ((i % n) + n) % n;
const ease = (now: number, goal: number, rate: number, dt: number) => goal + (now - goal) * Math.exp(-rate * dt);
/** Moves round the colour wheel the short way. */
const easeHue = (now: number, goal: number, rate: number, dt: number) => { const d = ((goal - now + 1.5) % 1) - 0.5; return (now + d * (1 - Math.exp(-rate * dt)) + 1) % 1; };

export class Stage {
  onTurn: (index: number) => void = () => undefined;
  onSlam: (index: number) => void = () => undefined;
  onTick: () => void = () => undefined;
  feed: () => Feed = () => ({ playing: false, progress: 0, bands: null, frame: 0, alarm: false });

  private renderer: THREE.WebGLRenderer; private scene = new THREE.Scene(); private camera = new THREE.PerspectiveCamera(30, 1, 0.1, 60); private composer: EffectComposer; private bloom: UnrealBloomPass;
  private rig = new THREE.Group(); private bezel = new THREE.Group(); private core = new THREE.Group(); private gems: THREE.InstancedMesh; private bars: THREE.InstancedMesh; private holo: THREE.Mesh; private beam: THREE.Mesh; private wave: THREE.Mesh; private iris: THREE.Mesh;
  private glow = new THREE.PointLight(0xffffff, 6, 7, 1.6); private lit: THREE.MeshBasicMaterial[] = []; private uniforms: Record<string, THREE.IUniform>; private canvas2d = document.createElement('canvas'); private alien: THREE.CanvasTexture;
  private faces: Face[] = []; private pos = 0; private goal = 0; private speed = 0; private shown = -1; private current = -1; private tilt = 0; private rise = 0; private open = 0; private press = 0; private pop = 0; private beat = 0; private average = 40; private slamAt = -9; private touched = -9; private time = 0; private last = 0; private drawn = 0;
  private region = { x: 0, y: 0, h: 4, w: 2 }; private wide = 2; private lean = new THREE.Vector2(); private leanGoal = new THREE.Vector2(); private levels = new Float32Array(BANDS); private raf = 0; private calm = matchMedia('(prefers-reduced-motion: reduce)').matches; private slow = 0; private ratio: number;
  private hold: { id: number; x: number; y: number; angle: number; ring: boolean; moved: number; last: number; pos: number } | null = null; private off = new AbortController();

  constructor(private canvas: HTMLCanvasElement) {
    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: false, powerPreference: 'high-performance' });
    this.ratio = Math.min(devicePixelRatio, 2); this.renderer.toneMapping = THREE.NeutralToneMapping; this.renderer.toneMappingExposure = 1.1;
    this.canvas2d.width = this.canvas2d.height = 512; this.alien = new THREE.CanvasTexture(this.canvas2d); this.alien.minFilter = THREE.LinearFilter; this.alien.generateMipmaps = false;
    const u = this.uniforms = Object.fromEntries(Object.entries({ time: 0, hue: 0.3, beat: 0, live: 0, shock: 0, open: 0, holo: 0, rise: 0, progress: 0, aspect: 1, scale: 40 }).map(([k, value]) => [k, { value }])) as Record<string, THREE.IUniform>;
    u.lean = { value: this.lean }; u.lift = { value: new THREE.Vector2() }; u.alien = { value: this.alien };
    const shader = (vertexShader: string, fragmentShader: string, more: THREE.ShaderMaterialParameters = {}) => new THREE.ShaderMaterial({ uniforms: u, vertexShader, fragmentShader, toneMapped: false, ...more });
    const add = { transparent: true, blending: THREE.AdditiveBlending, depthWrite: false };

    const room = new THREE.PMREMGenerator(this.renderer); this.scene.environment = room.fromScene(new RoomEnvironment(), 0.03).texture; this.scene.environmentIntensity = 0.62; room.dispose();
    const key = new THREE.DirectionalLight(0xdfffee, 1.5); key.position.set(-2.5, 4, 5); const back = new THREE.DirectionalLight(0x9fffd0, 0.8); back.position.set(3, -2, 3); this.scene.add(key, back);
    this.camera.position.z = 10;
    const sky = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), shader(glsl.FULL, glsl.SKY, { depthTest: false, depthWrite: false })); sky.renderOrder = -10; sky.frustumCulled = false; this.scene.add(sky, this.rig);

    const metal = new THREE.MeshStandardMaterial({ color: 0x4b5751, metalness: 1, roughness: 0.3 }), dark = new THREE.MeshStandardMaterial({ color: 0x161c19, metalness: 0.95, roughness: 0.42 }), coal = new THREE.MeshStandardMaterial({ color: 0x090c0a, metalness: 0.5, roughness: 0.6 }), rubber = new THREE.MeshStandardMaterial({ color: 0x0c0f0d, metalness: 0.05, roughness: 0.72 });
    const light = (power: number) => { const m = new THREE.MeshBasicMaterial({ toneMapped: false }); m.userData.power = power; this.lit.push(m); return m; };
    const lathe = (points: number[][], sides: number, material: THREE.Material, flat = false) => { const g = new THREE.LatheGeometry(points.map(([r, z]) => new THREE.Vector2(r, z)).reverse(), sides); g.rotateX(Math.PI / 2); const shape = flat ? g.toNonIndexed() : g; if (flat) shape.computeVertexNormals(); return new THREE.Mesh(shape, material); };

    // Strap: segments that curve away over a wrist, with a tube of light down each side.
    for (const way of [-1, 1]) for (let i = 0; i < 9; i++) {
      const a = 0.16 + i * 0.13, link = new THREE.Group(), w = 1.02 - i * 0.022, y = way * (0.9 + 2.1 * Math.sin(a) - 0.3), z = -0.16 - 2.1 * (1 - Math.cos(a));
      const pad = new THREE.Mesh(new THREE.BoxGeometry(w, 0.245, 0.17), i % 2 ? coal : rubber), plate = new THREE.Mesh(new THREE.BoxGeometry(w * 0.42, 0.15, 0.06), dark); plate.position.z = 0.09; link.add(pad, plate);
      for (const s of [-1, 1]) { const tube = new THREE.Mesh(new THREE.CapsuleGeometry(0.022, 0.2, 4, 10), i % 3 === 1 ? light(1.9) : dark); tube.position.set(s * (w / 2 - 0.09), 0, 0.09); link.add(tube); }
      link.position.set(0, y, z); link.rotation.x = -way * a; this.rig.add(link);
    }
    // Case, with four lit buttons sunk into it.
    const shell = lathe([[0, -0.2], [0.86, -0.2], [1, -0.12], [1.05, 0], [1.02, 0.07], [0.93, 0.115], [0.88, 0.115], [0.88, 0.02]], 12, metal, true); shell.rotation.z = STEP / 4; this.rig.add(shell);
    this.rig.add(lathe([[1.052, -0.045], [1.075, -0.02], [1.075, 0.012], [1.05, 0.035]], 96, dark));
    for (let i = 0; i < 4; i++) {
      const g = new THREE.Group(), cup = new THREE.Mesh(new THREE.CapsuleGeometry(0.07, 0.17, 6, 16), dark), bulb = new THREE.Mesh(new THREE.CapsuleGeometry(0.034, 0.15, 6, 14), light(2.6)); cup.scale.z = 0.62; bulb.position.z = 0.03; bulb.position.x = 0.022;
      g.add(cup, bulb); g.position.set(Math.cos((i + 0.5) * Math.PI / 2) * 1.0, Math.sin((i + 0.5) * Math.PI / 2) * 1.0, 0.055); g.rotation.z = (i + 0.5) * Math.PI / 2; this.rig.add(g);
    }
    // The bezel you turn: knurled edge, grips, and a gem for every song.
    this.bezel.add(lathe([[0.665, 0.06], [0.665, 0.185], [0.685, 0.205], [0.84, 0.185], [0.872, 0.15], [0.872, 0.04]], 112, metal), lathe([[0.712, 0.204], [0.725, 0.188], [0.812, 0.176], [0.826, 0.19]], 112, coal));
    const knurl = new THREE.InstancedMesh(new THREE.BoxGeometry(0.026, 0.02, 0.1), metal, 84), at = new THREE.Object3D(); for (let i = 0; i < 84; i++) { const a = i / 84 * TAU; at.position.set(Math.cos(a) * 0.872, Math.sin(a) * 0.872, 0.105); at.rotation.z = a; at.updateMatrix(); knurl.setMatrixAt(i, at.matrix); } this.bezel.add(knurl);
    for (let i = 0; i < 7; i++) { const grip = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.13, 0.05), dark); const a = (i + 0.5) / 7 * TAU; grip.position.set(Math.cos(a) * 0.852, Math.sin(a) * 0.852, 0.168); grip.rotation.z = a; this.bezel.add(grip); }
    this.rig.add(this.bezel);
    this.gems = new THREE.InstancedMesh(new THREE.OctahedronGeometry(0.036), new THREE.MeshBasicMaterial({ toneMapped: false }), SEEN); this.gems.frustumCulled = false; this.rig.add(this.gems);
    // Core: the glowing disc, its shutters and a ring of progress.
    const disc = new THREE.CircleGeometry(0.6, 72), side = new THREE.Mesh(new THREE.CylinderGeometry(0.622, 0.64, 0.24, 72, 1, true).rotateX(Math.PI / 2), metal); side.position.z = -0.03;
    const floor = new THREE.Mesh(disc, shader(glsl.FLAT, glsl.CORE)); floor.position.z = 0.06; this.iris = new THREE.Mesh(disc, shader(glsl.FLAT, glsl.IRIS)); this.iris.position.z = 0.082;
    const lip = lathe([[0.596, 0.05], [0.6, 0.1], [0.622, 0.108], [0.636, 0.088]], 96, metal); this.core.add(side, floor, this.iris, lip);
    this.rig.add(this.core);
    const ring = new THREE.Mesh(new THREE.CircleGeometry(0.7, 96), shader(glsl.FLAT, glsl.RING, add)); ring.position.z = 0.215; this.rig.add(ring);
    const pin = new THREE.Mesh(new THREE.ConeGeometry(0.036, 0.075, 3), light(3)); pin.position.set(0, 0.905, 0.2); pin.rotation.z = Math.PI; this.rig.add(pin);
    // Sound, light and wind.
    this.bars = new THREE.InstancedMesh(new THREE.BoxGeometry(0.03, 0.02, 1).translate(0, 0, 0.5), new THREE.MeshBasicMaterial({ toneMapped: false, transparent: true, opacity: 0.9, blending: THREE.AdditiveBlending, depthWrite: false }), BARS); this.bars.frustumCulled = false; this.rig.add(this.bars);
    this.wave = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), shader(glsl.FLAT, glsl.WAVE, add)); this.wave.position.z = 0.22; this.rig.add(this.wave); this.glow.position.z = 0.8; this.rig.add(this.glow);
    const n = this.calm ? 90 : 420, seed = new Float32Array(n * 4).map(() => Math.random()), dust = new THREE.BufferGeometry(); dust.setAttribute('position', new THREE.BufferAttribute(new Float32Array(n * 3), 3)); dust.setAttribute('seed', new THREE.BufferAttribute(seed, 4)); const wind = new THREE.Points(dust, shader(glsl.DUST_V, glsl.DUST_F, add)); wind.frustumCulled = false; this.rig.add(wind);
    this.beam = new THREE.Mesh(new THREE.PlaneGeometry(1, 1).translate(0, 0.5, 0), shader(glsl.FLAT, glsl.BEAM, { ...add, side: THREE.DoubleSide })); this.holo = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), shader(glsl.FLAT, glsl.HOLO, add)); this.beam.renderOrder = 4; this.holo.renderOrder = 5; this.scene.add(this.beam, this.holo);

    this.composer = new EffectComposer(this.renderer, new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType, samples: 4 })); this.bloom = new UnrealBloomPass(new THREE.Vector2(4, 4), 0.55, 0.62, 0.86); this.composer.addPass(new RenderPass(this.scene, this.camera)); this.composer.addPass(this.bloom); this.composer.addPass(new OutputPass());
    this.listen(); this.raf = requestAnimationFrame(this.frame);
  }

  /** `top`, `bottom` and `right` are the pixels the words and buttons need. */
  resize(width: number, height: number, top: number, bottom: number, right = 0) {
    this.renderer.setPixelRatio(this.ratio); this.renderer.setSize(width, height, false); this.composer.setPixelRatio(this.ratio); this.composer.setSize(width, height); this.bloom.setSize(width * this.ratio / 2, height * this.ratio / 2);
    this.camera.aspect = width / height; this.camera.updateProjectionMatrix();
    const half = 10 * Math.tan(Math.PI / 12), unit = 2 * half / height; this.region = { x: -right / 2 * unit, y: half - (top + (height - top - bottom) / 2) * unit, h: (height - top - bottom) * unit, w: (width - right) * unit }; this.wide = width * unit; this.uniforms.aspect.value = width / height; this.uniforms.scale.value = height * this.ratio * 0.045;
  }
  setFaces(faces: Face[]) { this.faces = faces; this.shown = -1; }
  /** Rolls the dial to a song by the shortest way round. */
  turnTo(index: number, jump = false) { const n = this.faces.length || 1, now = Math.round(this.goal), d = wrap(index - now + Math.floor(n / 2), n) - Math.floor(n / 2); this.goal = now + d; if (jump) this.pos = this.goal; }
  get index() { return wrap(Math.round(this.goal), this.faces.length || 1); }
  playingIndex(index: number) { this.current = index; }
  slam() { this.slamAt = this.time; this.touched = -9; }
  dispose() { cancelAnimationFrame(this.raf); this.off.abort(); this.composer.dispose(); this.renderer.dispose(); }

  private listen() {
    const { canvas } = this, on = (type: string, f: (e: never) => void, o: AddEventListenerOptions = {}) => canvas.addEventListener(type, f as EventListener, { signal: this.off.signal, ...o });
    const centre = () => { const v = this.rig.position.clone().project(this.camera), b = canvas.getBoundingClientRect(); return { x: b.left + (v.x + 1) / 2 * b.width, y: b.top + (1 - v.y) / 2 * b.height, r: this.rig.scale.x / this.wide * b.width }; };
    on('pointerdown', (e: PointerEvent) => { const c = centre(), r = Math.hypot(e.clientX - c.x, e.clientY - c.y); canvas.setPointerCapture(e.pointerId); this.hold = { id: e.pointerId, x: e.clientX, y: e.clientY, angle: Math.atan2(e.clientY - c.y, e.clientX - c.x), ring: r > c.r * 0.55 && this.tilt < 0.3, moved: 0, last: e.timeStamp, pos: this.pos }; this.speed = 0; if (r < c.r * 0.7) this.press = 1; });
    on('pointermove', (e: PointerEvent) => {
      const b = canvas.getBoundingClientRect(); if (e.pointerType === 'mouse') this.leanGoal.set((e.clientX - b.left) / b.width * 2 - 1, 1 - (e.clientY - b.top) / b.height * 2);
      const h = this.hold; if (!h || h.id !== e.pointerId) return; const c = centre(), a = Math.atan2(e.clientY - c.y, e.clientX - c.x); let d = h.ring ? a - h.angle : (e.clientX - h.x) / Math.max(c.r, 90) * 1.5; if (d > Math.PI) d -= TAU; if (d < -Math.PI) d += TAU;
      h.moved += Math.hypot(e.clientX - h.x, e.clientY - h.y); h.angle = a; h.x = e.clientX; h.y = e.clientY; if (h.moved < 9) return; const dt = Math.max(1, e.timeStamp - h.last) / 1000; h.last = e.timeStamp; this.speed = this.speed * 0.6 + (-d / STEP / dt) * 0.4; h.pos -= d / STEP; this.goal = this.pos = h.pos; this.touched = this.time;
    });
    const up = (e: PointerEvent) => { const h = this.hold; if (!h || h.id !== e.pointerId) return; this.hold = null; if (h.moved < 9) { if (this.press) { if (e.type === 'pointerup') this.onSlam(this.index); } return; } this.goal = Math.round(this.pos + Math.max(-4, Math.min(4, (e.timeStamp - h.last < 90 ? this.speed : 0) * 0.16))); this.touched = this.time; this.onTurn(this.index); };
    on('pointerup', up); on('pointercancel', up); let wheel = 0; on('wheel', (e: WheelEvent) => { e.preventDefault(); wheel += e.deltaY + e.deltaX; if (Math.abs(wheel) > 60) { this.goal = Math.round(this.goal) + Math.sign(wheel); wheel = 0; this.touched = this.time; this.onTurn(this.index); } }, { passive: false });
    window.addEventListener('deviceorientation', (e) => { if (e.gamma !== null && e.beta !== null) this.leanGoal.set(Math.max(-1, Math.min(1, e.gamma / 28)), Math.max(-1, Math.min(1, (e.beta - 42) / 28))); }, { signal: this.off.signal });
  }

  private paint(face: Face, dt: number) {
    if ((this.drawn += dt) < 1 / 32) return; this.drawn = 0; const x = this.canvas2d.getContext('2d')!; x.setTransform(1, 0, 0, 1, 0, 0); x.globalCompositeOperation = 'source-over'; x.fillStyle = '#000'; x.fillRect(0, 0, 512, 512); x.translate(256, 256); x.scale(212, 212);
    const live = this.rise > 0.5 ? this.beat : 0, dance = this.rise * Math.sin(this.time * 3.1); x.transform(1 + live * 0.02, 0, dance * 0.035, 1 - live * 0.03, -dance * 0.03, live * 0.028);
    for (const s of creature(face.body, this.time, live)) { x.beginPath(); for (let i = 0; i < s.points.length; i += 2) x.lineTo(s.points[i], s.points[i + 1]); x.closePath(); x.globalCompositeOperation = s.kind === 'light' ? 'lighter' : 'source-over'; x.fillStyle = s.kind === 'light' ? '#0f0' : s.kind === 'back' ? '#b00000' : '#f00'; x.fill(); }
    this.alien.needsUpdate = true;
  }

  private frame = (now: number) => {
    this.raf = requestAnimationFrame(this.frame); const raw = Math.min(0.25, (now - this.last) / 1000 || 0.016), dt = Math.min(0.05, raw); this.last = now; if (!this.faces.length || document.hidden) return; this.time += dt; const t = this.time, u = this.uniforms, n = this.faces.length, feed = this.feed();
    // Drop the resolution a little if this phone cannot keep up.
    this.slow = this.slow * 0.97 + (raw > 0.024 ? 0.03 : 0); if (this.slow > 0.7 && this.ratio > 1 && t > 3) { this.ratio = Math.max(1, this.ratio - 0.35); this.slow = 0; const c = this.canvas; dispatchEvent(new CustomEvent('kaze-resize', { detail: c })); }
    if (!this.hold) this.pos = ease(this.pos, this.goal, 11, dt);
    const index = wrap(Math.round(this.pos), n); if (index !== this.shown) { if (this.shown >= 0) this.onTick(); this.shown = index; this.drawn = 1; } const face = this.faces[index];

    const slam = t - this.slamAt, browsing = !!this.hold && this.hold.moved > 9 || t - this.touched < 1.6 || index !== this.current, live = feed.playing && !browsing && slam > 0.3 ? 1 : 0;
    const b = feed.bands, f = feed.frame * BANDS; for (let i = 0; i < BANDS; i++) { const goal = feed.playing && b && f + i < b.length ? b[f + i] / 255 : 0; this.levels[i] = goal > this.levels[i] ? ease(this.levels[i], goal, 34, dt) : ease(this.levels[i], goal, 8, dt); }
    const low = (this.levels[0] + this.levels[1] + this.levels[2] + this.levels[3]) * 64; this.average = ease(this.average, low, 0.9, dt); this.beat = Math.max(this.beat * Math.exp(-6.5 * dt), feed.playing ? Math.min(1, Math.max(0, (low - this.average * 0.92) / 62)) : 0); if (this.calm) this.beat *= 0.4;
    this.tilt = ease(this.tilt, live, live ? 3.4 : 6, dt); this.rise = ease(this.rise, live, live ? 2.5 : 9, dt); const shut = slam < 0.2 || t < 0.55; this.open = ease(this.open, shut ? 0 : 1, shut ? 24 : 5.5, dt); if (!this.hold) this.press = ease(this.press, slam < 0.16 ? 1.6 : 0, slam < 0.16 ? 40 : 9, dt); this.pop = ease(this.pop, browsing && t > 1 ? 1 : 0.35, 9, dt);
    const shock = slam < 0.95 && slam > 0.12 ? (slam - 0.12) / 0.83 : 0; this.lean.lerp(this.leanGoal, 1 - Math.exp(-4 * dt)); const hue = feed.alarm ? 0 : face.hue / 360;
    u.time.value = t; u.hue.value = easeHue(u.hue.value, hue, 7, dt); u.beat.value = this.beat; u.live.value = this.rise; u.shock.value = shock; u.open.value = this.open; u.holo.value = this.rise; u.rise.value = this.rise; u.progress.value = feed.progress; this.iris.visible = this.open < 0.985;
    this.paint(face, dt);

    const { region } = this, size = Math.min(region.w / 2.5, region.h / 2.75), play = this.tilt * this.tilt * (3 - 2 * this.tilt), jolt = this.calm ? 0 : Math.max(0, 1 - Math.max(0, slam - 0.12) / 0.4) * (slam > 0.12 && slam < 0.52 ? 1 : 0);
    const small = size * (1 - 0.1 * play), base = region.y - region.h / 2 + 0.72 * small; this.rig.scale.setScalar(small * (1 + 0.012 * this.beat - 0.03 * Math.min(1, this.press))); this.rig.position.set(region.x + jolt * Math.sin(t * 91) * 0.05, region.y + (base - region.y) * play + jolt * Math.cos(t * 77) * 0.05, 0);
    this.rig.rotation.set(-1.13 * play - this.lean.y * 0.16 + Math.sin(t * 0.7) * 0.018, this.lean.x * 0.2 + Math.sin(t * 0.5) * 0.03, play * Math.sin(t * 0.35) * 0.09); (u.lift.value as THREE.Vector2).set(region.x / 3.4, this.rig.position.y / 3.4);
    this.bezel.rotation.z = this.pos * STEP; this.core.position.z = 0.02 + 0.13 * this.pop - 0.1 * Math.min(1.5, this.press) + 0.012 * this.beat; this.glow.color.setHSL(u.hue.value, 1, 0.55); this.glow.intensity = 3 + 7 * this.beat * this.rise + 26 * (shock ? 1 - shock : 0) + 2 * this.open;
    for (const m of this.lit) m.color.setHSL(u.hue.value, 1, 0.5).multiplyScalar(m.userData.power * (0.7 + 0.25 * Math.sin(t * 2.1) * (1 - this.rise) + this.beat * 0.9));

    const o = new THREE.Object3D(), colour = new THREE.Color(), nearest = Math.round(this.pos);
    for (let i = 0; i < SEEN; i++) { const k = nearest + i - 7, off = k - this.pos, a = Math.PI / 2 - off * STEP, on = Math.max(0, 1 - Math.abs(off)); o.position.set(Math.cos(a) * 0.769, Math.sin(a) * 0.769, 0.2 + 0.02 * on); o.rotation.set(0, 0, a); o.scale.set(1.15 + 0.35 * on, 0.72 + 0.4 * on, 0.6).multiplyScalar(Math.min(1, (7.4 - Math.abs(off)) * 2)); o.updateMatrix(); this.gems.setMatrixAt(i, o.matrix); colour.setHSL(this.faces[wrap(k, n)].hue / 360, 1, 0.5).multiplyScalar(0.55 + 2.6 * on + (wrap(k, n) === this.current ? 0.9 : 0)); this.gems.setColorAt(i, colour); }
    this.gems.instanceMatrix.needsUpdate = true; if (this.gems.instanceColor) this.gems.instanceColor.needsUpdate = true;
    for (let i = 0; i < BARS; i++) { const a = i / BARS * TAU + Math.PI / 2, m = Math.abs(((i / BARS) * 2 + 1) % 2 - 1), p = (1 - m) * (BANDS - 1), j = p | 0, v = this.levels[j] + ((this.levels[j + 1] ?? 0) - this.levels[j]) * (p - j), h = (0.012 + v * v * 0.62 * (0.2 + 0.8 * this.rise)); o.position.set(Math.cos(a) * 1.13, Math.sin(a) * 1.13, -0.02); o.rotation.set(0, 0, a); o.scale.set(0.7, 1, h); o.updateMatrix(); this.bars.setMatrixAt(i, o.matrix); colour.setHSL((u.hue.value + 0.06 * v + 1) % 1, 1, 0.5).multiplyScalar(0.14 + 1.15 * v); this.bars.setColorAt(i, colour); }
    this.bars.instanceMatrix.needsUpdate = true; if (this.bars.instanceColor) this.bars.instanceColor.needsUpdate = true;
    this.wave.visible = shock > 0; this.wave.scale.setScalar(0.6 + shock * 3.4);
    const tall = Math.min(region.h - 0.62 * small, 2.75 * small, region.w * 1.02), foot = this.rig.position.y + 0.12 * small; this.holo.visible = this.beam.visible = this.rise > 0.01; const bob = Math.sin(t * 1.5) * 0.025 * small; this.holo.scale.set(tall, tall, 1); this.holo.position.set(region.x + this.lean.x * 0.05, foot + tall * 0.405 + bob, 0.55); this.beam.scale.set(1.75 * small, tall * 0.92, 1); this.beam.position.set(region.x, foot - 0.12 * small, 0.45);
    this.bloom.strength = (this.region.w < this.region.h ? 0.3 : 0.4) + 0.2 * this.beat * this.rise + 1 * (shock ? (1 - shock) ** 2 : 0); this.camera.position.z = 10 - (shock && !this.calm ? (1 - shock) ** 3 * 0.9 : 0); this.composer.render();
  };
}
