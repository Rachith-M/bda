import * as THREE from "three";
import { airportPosition, schematicPosition } from "../atlasGeometry";
import type { DashboardData, RouteRow } from "../types";
import { blend, CHAPTERS, frameOf, SLOTS, VIEWS, type Frame, type ShapeName } from "./poses";
import { airliner, archive, archiveScale, groundHeight, india, ridge, ridgeScale, vapour, windows, windowX, WINDOW_HEIGHT, type IndexPoint, type Shape } from "./shapes";
import { BLUR_FRAGMENT, BRIGHT_FRAGMENT, CLOUD_FRAGMENT, FINAL_FRAGMENT, FULLSCREEN, GRAIN_FRAGMENT, GRAIN_VERTEX, LINE_FRAGMENT, LINE_VERTEX, SKY_FRAGMENT, SKY_VERTEX } from "./shaders";
import { cloudNoise } from "./noise";

const DAY = 86400000;
const clamp = (v: number, a = 0, b = 1) => Math.min(b, Math.max(a, v));
const ease = (t: number) => t * t * t * (t * (t * 6 - 15) + 10);
export type Anchor = { x: number; y: number; visible: boolean };
type Uniforms = Record<string, THREE.IUniform>;
type Line = { mesh: THREE.Mesh<THREE.BufferGeometry, THREE.ShaderMaterial>; show: number; route?: string; base: number };
type Stored = { position: THREE.BufferAttribute; normal: THREE.BufferAttribute };

/** The single GPU scene behind every page. React owns the content; this owns the sky. */
export class World {
  private renderer: THREE.WebGLRenderer;
  private scene = new THREE.Scene();
  private camera = new THREE.PerspectiveCamera(36, 1, .1, 200);
  private quad = new THREE.Scene();
  private flat = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
  private quadMesh: THREE.Mesh;
  private main: THREE.WebGLRenderTarget;
  private clouds: THREE.WebGLRenderTarget;
  private bloom: THREE.WebGLRenderTarget[];
  private light: Uniforms;
  private grainUniforms: Uniforms;
  private cloudPass: THREE.ShaderMaterial;
  private bright: THREE.ShaderMaterial;
  private blur: THREE.ShaderMaterial;
  private final: THREE.ShaderMaterial;
  private geometry = new THREE.BufferGeometry();
  private grains: THREE.Points;
  private shapes = new Map<ShapeName, Stored>();
  private tweens = new Map<ShapeName, { from: Shape; to: Shape; t: number }>();
  private arcs: Line[] = [];
  private crest: Line[] = [];
  private arcGroup = new THREE.Group();
  private crestGroup = new THREE.Group();
  private pin: THREE.Mesh;
  private monthPin: THREE.Mesh;
  private count: number;
  private quality = 1; private slow = 0; private samples = 0;
  private target = 0; private current = 0;
  private view = "overview"; private from: { frame: Frame; shape: ShapeName } | null = null; private travel = 1;
  private pointer = new THREE.Vector2(); private eased = new THREE.Vector2(); private speed = 0; private touching = false;
  private time = 0; private last = 0; private raf = 0; private dirty = 8;
  private moving = true; private covered = false; private alive = true; private scatter = 1; private entered = false;
  private inverse = new THREE.Matrix4(); private spin = 0; private frame: Frame = frameOf(CHAPTERS[0].pose);
  private data: DashboardData | null = null; private history: IndexPoint[] = [];
  private hover: string | null = null; private day: string | null = null; private month: string | null = null;
  private observer: ResizeObserver; private width = 1; private height = 1;
  private tmp = new THREE.Vector3(); private look = new THREE.Vector3();
  onFrame: ((world: World) => void) | null = null;
  onLost: (() => void) | null = null;

  constructor(private host: HTMLElement) {
    const small = Math.min(innerWidth, innerHeight) < 620;
    this.count = small ? 42000 : 92000;
    this.renderer = new THREE.WebGLRenderer({ antialias: false, alpha: false, powerPreference: "high-performance", stencil: false, depth: false });
    this.renderer.toneMapping = THREE.NoToneMapping;
    this.renderer.autoClear = false;
    host.appendChild(this.renderer.domElement);
    const half = { type: THREE.HalfFloatType, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter, generateMipmaps: false } as const;
    this.main = new THREE.WebGLRenderTarget(4, 4, { ...half, samples: small ? 0 : 2 });
    this.main.depthTexture = new THREE.DepthTexture(4, 4, THREE.UnsignedIntType);
    this.clouds = new THREE.WebGLRenderTarget(4, 4, { ...half, depthBuffer: false });
    this.bloom = Array.from({ length: 4 }, () => new THREE.WebGLRenderTarget(4, 4, { ...half, depthBuffer: false }));

    const v3 = () => ({ value: new THREE.Vector3() });
    this.light = { uZenith: v3(), uHorizon: v3(), uSun: v3(), uShade: v3(), uSunDir: v3(), uNight: { value: 0 }, uTime: { value: 0 } };
    const glsl = (vertexShader: string, fragmentShader: string, uniforms: Uniforms, extra: THREE.ShaderMaterialParameters = {}) =>
      new THREE.ShaderMaterial({ glslVersion: THREE.GLSL3, vertexShader, fragmentShader, uniforms, ...extra });

    const sky = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), glsl(SKY_VERTEX, SKY_FRAGMENT, { ...this.light, uInverse: { value: this.inverse } }, { depthWrite: false }));
    sky.frustumCulled = false; sky.renderOrder = 10; this.scene.add(sky);

    const seed = new Float32Array(this.count); let s = 7;
    for (let i = 0; i < seed.length; i++) { s = (s * 16807) % 2147483647; seed[i] = s / 2147483647; }
    this.geometry.setAttribute("aSeed", new THREE.BufferAttribute(seed, 1));
    this.geometry.setDrawRange(0, this.count);
    this.grainUniforms = {
      ...this.light, uMorph: { value: 0 }, uSize: { value: .06 }, uScale: { value: 1 }, uAccentA: { value: 1 }, uAccentB: { value: 1 }, uScatter: { value: 1 },
      uRayO: v3(), uRayD: v3(), uPush: { value: 0 }, uBody: v3(), uAccent: v3(), uGlow: { value: .2 }, uFog: { value: .012 },
    };
    this.grains = new THREE.Points(this.geometry, glsl(GRAIN_VERTEX, GRAIN_FRAGMENT, this.grainUniforms));
    this.grains.frustumCulled = false; this.scene.add(this.grains);
    this.setShape("airliner", airliner(this.count)); this.setShape("india", india(this.count, []));
    const empty = vapour(this.count);
    this.setShape("ridge", empty); this.setShape("windows", empty); this.setShape("archive", empty);
    this.scene.add(this.arcGroup, this.crestGroup);
    const bead = (radius: number) => {
      const material = this.lineMaterial("#ff4413", 2.4); material.uniforms.uShow.value = 2;
      const mesh = new THREE.Mesh(new THREE.SphereGeometry(radius, 20, 14), material); mesh.visible = false; this.scene.add(mesh); return mesh;
    };
    this.pin = bead(.1); this.monthPin = bead(.14);

    this.quadMesh = new THREE.Mesh(new THREE.PlaneGeometry(2, 2)); this.quadMesh.frustumCulled = false; this.quad.add(this.quadMesh);
    const pass = (fragment: string, uniforms: Uniforms) => glsl(FULLSCREEN, fragment, uniforms, { depthTest: false, depthWrite: false });
    this.cloudPass = pass(CLOUD_FRAGMENT, {
      ...this.light, uNoise: { value: cloudNoise() }, uDepth: { value: this.main.depthTexture }, uInverse: { value: this.inverse }, uEye: v3(),
      uBase: { value: -4 }, uTop: { value: -1 }, uCover: { value: .5 }, uDrift: { value: 0 }, uSteps: { value: small ? 18 : 26 },
    });
    this.bright = pass(BRIGHT_FRAGMENT, { uMap: { value: null }, uTexel: { value: new THREE.Vector2() }, uKnee: { value: .95 } });
    this.blur = pass(BLUR_FRAGMENT, { uMap: { value: null }, uStep: { value: new THREE.Vector2() } });
    this.final = pass(FINAL_FRAGMENT, {
      uScene: { value: this.main.texture }, uClouds: { value: this.clouds.texture }, uBloom: { value: this.bloom[0].texture }, uWide: { value: this.bloom[2].texture },
      uCloudTexel: { value: new THREE.Vector2() }, uRush: { value: 0 }, uTime: this.light.uTime, uGlowMix: { value: 1 }, uLens: { value: new THREE.Vector2(.5, .5) }, uLensPower: { value: 0 }, uAspect: { value: 1 },
    });

    this.renderer.domElement.addEventListener("webglcontextlost", this.lost);
    addEventListener("pointermove", this.move, { passive: true });
    document.documentElement.addEventListener("pointerleave", this.leave);
    document.addEventListener("visibilitychange", this.wake);
    this.observer = new ResizeObserver(() => this.resize()); this.observer.observe(host);
    this.resize();
    this.raf = requestAnimationFrame(this.tick);
  }

  private lost = (event: Event) => { event.preventDefault(); this.onLost?.(); };
  private move = (event: PointerEvent) => {
    const x = event.clientX / innerWidth * 2 - 1, y = 1 - event.clientY / innerHeight * 2;
    this.speed = Math.min(1, this.speed + Math.hypot(x - this.pointer.x, y - this.pointer.y) * 2.2);
    this.pointer.set(x, y); this.touching = event.pointerType !== "touch";
  };
  private leave = () => { this.touching = false; };
  private wake = () => { this.last = 0; this.dirty = Math.max(this.dirty, 2); if (document.visibilityState === "visible" && !this.raf && this.alive) this.raf = requestAnimationFrame(this.tick); };
  private lineMaterial(color: string, gain: number) {
    const c = new THREE.Color(color);
    return new THREE.ShaderMaterial({
      glslVersion: THREE.GLSL3, vertexShader: LINE_VERTEX, fragmentShader: LINE_FRAGMENT,
      uniforms: { uColor: { value: new THREE.Vector3(c.r, c.g, c.b) }, uShow: { value: 0 }, uTime: this.light.uTime, uDash: { value: 0 }, uFlow: { value: 0 }, uGain: { value: gain } },
    });
  }
  private setShape(name: ShapeName, shape: Shape) {
    const old = this.shapes.get(name);
    if (old) { old.position.array.set(shape.position); old.normal.array.set(shape.normal); old.position.needsUpdate = old.normal.needsUpdate = true; return; }
    this.shapes.set(name, { position: new THREE.BufferAttribute(shape.position.slice(), 4), normal: new THREE.BufferAttribute(shape.normal.slice(), 4) });
  }
  /** New data re-sorts the grains in place, so a filter change is visible as movement. */
  private reshape(name: ShapeName, next: Shape) {
    const now = this.shapes.get(name)!, { a, b } = this.pair();
    if (!this.entered || !this.moving || (a !== name && b !== name)) { this.tweens.delete(name); this.setShape(name, next); }
    else this.tweens.set(name, { from: { position: (now.position.array as Float32Array).slice(), normal: (now.normal.array as Float32Array).slice() }, to: next, t: 0 });
    this.dirty = 4;
  }

  /* Inputs */
  setScroll(value: number) { if (value !== this.target) { this.target = value; this.dirty = Math.max(this.dirty, 2); } }
  setView(view: string, jump = false) {
    if (view === this.view) return;
    this.from = { frame: this.frame, shape: this.pair().nearest };
    this.travel = this.moving && !jump && this.entered ? 0 : 1; this.view = view; this.dirty = 4;
  }
  setMoving(value: boolean) { this.moving = value; this.dirty = 4; this.wake(); }
  /** True while an opaque page covers the whole canvas. */
  setCovered(value: boolean) { if (value !== this.covered) { this.covered = value; this.dirty = 2; } }
  enter() { this.entered = true; if (!this.moving) this.scatter = 0; this.dirty = 4; }
  setHover(route: string | null) { this.hover = route; this.dirty = 4; }
  setDay(date: string | null) { this.day = date; this.dirty = 4; }
  setMonth(date: string | null) { this.month = date; this.dirty = 4; }
  setHistory(points: IndexPoint[]) { this.history = points; this.reshape("archive", points.length ? archive(this.count, points) : vapour(this.count)); }
  setData(data: DashboardData) {
    const previous = this.data; this.data = data;
    if (!previous || previous.routes.map(r => r.route).join() !== data.routes.map(r => r.route).join()) {
      const cities = new Map<string, [number, number]>();
      for (const r of data.routes) { cities.set(r.origin, this.city(r.origin, r.origin_xy)); cities.set(r.destination, this.city(r.destination, r.destination_xy)); }
      this.reshape("india", india(this.count, [...cities.values()]));
    }
    this.reshape("ridge", data.trend.length ? ridge(this.count, data.trend) : vapour(this.count));
    this.reshape("windows", windows(this.count, data.horizons, data.horizon));
    this.drawArcs(data.routes); this.drawCrest(data.trend);
  }

  /* Geometry read by both the scene and its labels */
  private city(code: string, xy: [number, number]): [number, number] { return schematicPosition(airportPosition(code, xy)); }
  /** Arc height encodes the median fare. A route without a fare stays low and dashed. */
  private arcHeight(route: RouteRow) {
    const max = Math.max(1, ...(this.data?.routes || []).map(r => r.fare ?? 0));
    return route.fare === null ? .4 : .35 + route.fare / max * 1.7;
  }
  cityAnchor(code: string, xy: [number, number]) { const [x, z] = this.city(code, xy); return this.project(x, groundHeight(x, z) + .1, z); }
  routeAnchor(route: RouteRow) {
    const a = this.city(route.origin, route.origin_xy), b = this.city(route.destination, route.destination_xy);
    return this.project((a[0] + b[0]) / 2, this.arcHeight(route) * .75 + .25, (a[1] + b[1]) / 2);
  }
  dayAnchor(date: string) {
    const trend = this.data?.trend, p = trend?.find(d => d.date === date); if (!trend || !p) return null;
    const s = ridgeScale(trend); return this.project(s.x(p.date), s.y(p.index), 0);
  }
  /** The measured day nearest the pointer, or null when the ridge is not under it. */
  nearestDay(clientX: number): string | null {
    let best: string | null = null, gap = 90;
    for (const p of this.data?.trend || []) { const a = this.dayAnchor(p.date)!, d = Math.abs(a.x - clientX); if (a.visible && d < gap) { gap = d; best = p.date; } }
    return best;
  }
  baseAnchor() { if (!this.data?.trend.length) return null; return this.project(this.width < 700 ? -2.6 : -6.6, ridgeScale(this.data.trend).y(100), 1.4); }
  windowAnchor(index: number, top: boolean) {
    const list = this.data?.horizons || [], max = Math.max(1, ...list.map(h => h.fare ?? 0)), h = (list[index]?.fare ?? 0) / max * WINDOW_HEIGHT;
    return this.project(windowX(index, list.length), top ? h + .35 : -.3, top ? 0 : .9);
  }
  project(x: number, y: number, z: number): Anchor {
    const v = this.tmp.set(x, y, z).project(this.camera);
    return { x: (v.x + 1) / 2 * this.width, y: (1 - v.y) / 2 * this.height, visible: v.z < 1 && Math.abs(v.x) < 1.05 && Math.abs(v.y) < 1.05 };
  }
  presence(chapter: number) { return this.view === "overview" ? clamp(1 - Math.abs(this.current - chapter) * 3.2) * ease(this.travel) : 0; }

  private clear(group: THREE.Group, lines: Line[]) { for (const l of lines) { l.mesh.geometry.dispose(); l.mesh.material.dispose(); } group.clear(); lines.length = 0; }
  private drawArcs(routes: RouteRow[]) {
    this.clear(this.arcGroup, this.arcs);
    for (const r of routes) {
      const a = this.city(r.origin, r.origin_xy), b = this.city(r.destination, r.destination_xy), gain = r.available ? 1.25 : .9;
      const curve = new THREE.QuadraticBezierCurve3(
        new THREE.Vector3(a[0], groundHeight(...a) + .04, a[1]),
        new THREE.Vector3((a[0] + b[0]) / 2, this.arcHeight(r) * 1.5, (a[1] + b[1]) / 2),
        new THREE.Vector3(b[0], groundHeight(...b) + .04, b[1]));
      const mesh = new THREE.Mesh(new THREE.TubeGeometry(curve, 90, r.available ? .032 : .016, 7), this.lineMaterial(r.available ? "#ff4413" : "#22344a", gain));
      mesh.material.uniforms.uDash.value = r.available ? 0 : 22; mesh.material.uniforms.uFlow.value = r.available ? .22 : 0;
      this.arcGroup.add(mesh); this.arcs.push({ mesh, show: 0, route: r.route, base: gain });
    }
  }
  private drawCrest(points: IndexPoint[]) {
    this.clear(this.crestGroup, this.crest); if (points.length < 2) return;
    const s = ridgeScale(points), runs: THREE.Vector3[][] = [[]];
    points.forEach((p, i) => {
      if (i && s.times[i] - s.times[i - 1] > DAY * 1.5) runs.push([]);
      runs[runs.length - 1].push(new THREE.Vector3(s.x(p.date), s.y(p.index) + .05, 0));
    });
    const add = (geometry: THREE.BufferGeometry, color: string, gain: number, dash = 0) => {
      const mesh = new THREE.Mesh(geometry, this.lineMaterial(color, gain)); mesh.material.uniforms.uDash.value = dash;
      this.crestGroup.add(mesh); this.crest.push({ mesh, show: 0, base: gain });
    };
    for (const run of runs) if (run.length > 1) {
      const path = new THREE.CurvePath<THREE.Vector3>();
      for (let i = 1; i < run.length; i++) path.add(new THREE.LineCurve3(run[i - 1], run[i]));
      add(new THREE.TubeGeometry(path as unknown as THREE.Curve<THREE.Vector3>, run.length * 10, .032, 6), "#ff3d0a", 1.5);
    }
    const y = s.y(100);
    add(new THREE.TubeGeometry(new THREE.LineCurve3(new THREE.Vector3(-7.6, y, 1.4), new THREE.Vector3(7.6, y, 1.4)), 2, .011, 5), "#2a2036", .9, 90);
  }

  /* Frame */
  private pair(): { a: ShapeName; b: ShapeName; t: number; nearest: ShapeName } {
    let a: ShapeName, b: ShapeName, t = 0;
    if (this.view === "overview") { const i = Math.min(CHAPTERS.length - 2, Math.floor(this.current)); a = CHAPTERS[i].shape; b = CHAPTERS[i + 1].shape; t = clamp((this.current - i - .16) / .68); } // A chapter holds its whole shape while its copy is up.
    else a = b = (VIEWS[this.view] || VIEWS.quality).shape;
    const nearest = t < .5 ? a : b;
    if (this.travel < 1 && this.from) return { a: this.from.shape, b: nearest, t: this.travel, nearest: this.travel < .5 ? this.from.shape : nearest };
    return { a, b, t, nearest };
  }
  private resize() {
    this.width = this.host.clientWidth || 1; this.height = this.host.clientHeight || 1;
    const dpr = Math.min(devicePixelRatio || 1, 1.5) * this.quality, w = Math.max(2, Math.round(this.width * dpr)), h = Math.max(2, Math.round(this.height * dpr));
    this.renderer.setPixelRatio(dpr); this.renderer.setSize(this.width, this.height); this.main.setSize(w, h);
    const fit = (t: THREE.WebGLRenderTarget, width: number) => t.setSize(Math.max(2, Math.round(width)), Math.max(2, Math.round(width * h / w)));
    fit(this.clouds, Math.min(560, w * .42) * (this.quality < .8 ? .75 : 1));
    fit(this.bloom[0], w / 4); fit(this.bloom[1], w / 4); fit(this.bloom[2], w / 14); fit(this.bloom[3], w / 14);
    this.final.uniforms.uCloudTexel.value.set(1 / this.clouds.width, 1 / this.clouds.height); this.final.uniforms.uAspect.value = w / h; this.dirty = 4;
  }
  private draw(material: THREE.ShaderMaterial, target: THREE.WebGLRenderTarget | null) { this.quadMesh.material = material; this.renderer.setRenderTarget(target); this.renderer.render(this.quad, this.flat); }
  private tick = (now: number) => {
    this.raf = 0; if (!this.alive || document.visibilityState !== "visible") return;
    this.raf = requestAnimationFrame(this.tick);
    const raw = this.last ? now - this.last : 16; this.last = now;
    if (this.covered && this.dirty <= 0) { this.slow = this.samples = 0; return; }
    const settling = Math.abs(this.target - this.current) > .0004 || this.travel < 1 || this.tweens.size > 0;
    if (!this.moving && !settling && this.dirty <= 0) return;
    this.dirty--;
    this.update(Math.min(.05, raw / 1000)); this.render();
    if (this.moving && this.entered && raw < 200) { // Hold the frame rate by trading resolution, never content.
      this.slow += raw;
      if (++this.samples === 50) { const mean = this.slow / 50; this.slow = this.samples = 0; if (mean > 23 && this.quality > .56) { this.quality = Math.max(.55, this.quality - .15); this.resize(); } }
    }
  };
  private update(dt: number) {
    const still = !this.moving, v3 = (u: THREE.IUniform) => u.value as THREE.Vector3;
    if (!still) this.time += dt;
    this.light.uTime.value = this.time;
    const before = this.current, gap = this.target - before;
    this.current = still ? Math.round(this.target) : Math.abs(gap) < .0004 ? this.target : before + gap * (1 - Math.exp(-dt * 5.5));
    if (still) this.target = this.current;
    this.travel = still ? 1 : Math.min(1, this.travel + dt / 1.7);
    if (this.entered) this.scatter = still ? 0 : Math.max(0, this.scatter - dt / 2.1);
    for (const [name, tween] of this.tweens) {
      tween.t = still ? 1 : Math.min(1, tween.t + dt / 1.1);
      const s = this.shapes.get(name)!, p = s.position.array as Float32Array, n = s.normal.array as Float32Array, k = ease(tween.t), { from, to } = tween;
      for (let i = 0; i < p.length; i++) { p[i] = from.position[i] + (to.position[i] - from.position[i]) * k; n[i] = from.normal[i] + (to.normal[i] - from.normal[i]) * k; }
      s.position.needsUpdate = s.normal.needsUpdate = true;
      if (tween.t >= 1) this.tweens.delete(name);
    }

    // Chapters follow the scroll. Moving to another page flies through the deck.
    let aim: Frame, passing = 0;
    if (this.view === "overview") {
      const i = Math.min(CHAPTERS.length - 2, Math.floor(this.current)), t = clamp(this.current - i);
      aim = blend(frameOf(CHAPTERS[i].pose, clamp(.5 + t)), frameOf(CHAPTERS[i + 1].pose, clamp(t - .5)), ease(t)); passing = Math.sin(Math.PI * ease(t));
    } else aim = frameOf((VIEWS[this.view] || VIEWS.quality).pose);
    if (this.travel < 1 && this.from) { aim = blend(this.from.frame, aim, ease(this.travel)); passing = Math.sin(Math.PI * ease(this.travel)); }
    this.frame = aim;
    const v = aim.v, S = SLOTS, near = (value: number, to: number, rate: number) => still ? to : value + (to - value) * (1 - Math.exp(-dt * rate));
    const rush = clamp(Math.abs(this.current - before) / Math.max(dt, .001) * .5) * .6 + (this.travel < 1 ? passing * .6 : passing * .12);

    this.eased.lerp(this.pointer, 1 - Math.exp(-dt * 3)); this.speed *= Math.exp(-dt * 2.6);
    const aspect = this.width / this.height, portrait = aspect < 1.15, back = portrait ? clamp(1.28 / aspect, 1.3, 2.8) * v[S.tall] : clamp(1.74 / aspect, 1, 1.5);
    const look = this.look.set(v[S.look], v[S.look + 1], v[S.look + 2]), eye = this.camera.position.set(v[S.eye], v[S.eye + 1], v[S.eye + 2]).sub(look).multiplyScalar(back);
    if (!still) { eye.applyAxisAngle(THREE.Object3D.DEFAULT_UP, this.eased.x * .09 + Math.sin(this.time * .16) * .03); eye.y += this.eased.y * .5 + Math.sin(this.time * .23) * .12; }
    eye.add(look); this.camera.lookAt(look); this.camera.fov = v[S.fov]; this.camera.aspect = aspect;
    const shiftX = portrait ? 0 : v[S.shift], shiftY = portrait ? v[S.tall + 1] : v[S.shift + 1];
    this.camera.setViewOffset(this.width, this.height, -shiftX * this.width, -shiftY * this.height, this.width, this.height);
    this.camera.updateMatrixWorld();
    this.inverse.multiplyMatrices(this.camera.projectionMatrix, this.camera.matrixWorldInverse).invert();

    const L = this.light, set = (u: THREE.IUniform, at: number) => v3(u).set(v[at], v[at + 1], v[at + 2]);
    set(L.uZenith, S.zenith); set(L.uHorizon, S.horizon); set(L.uSun, S.sun); set(L.uShade, S.shade); set(L.uSunDir, S.sunDir).normalize(); L.uNight.value = v[S.night];
    const G = this.grainUniforms, { a, b, t } = this.pair(), A = this.shapes.get(a)!, B = this.shapes.get(b)!;
    const bind = (name: string, value: THREE.BufferAttribute) => { if (this.geometry.getAttribute(name) !== value) this.geometry.setAttribute(name, value); };
    bind("aPosA", A.position); bind("aNormA", A.normal); bind("aPosB", B.position); bind("aNormB", B.normal);
    G.uMorph.value = t; G.uSize.value = v[S.size] * (this.count < 60000 ? 1.35 : 1); G.uScatter.value = Math.pow(this.scatter, 2.4);
    set(G.uBody, S.body); set(G.uAccent, S.accent); G.uGlow.value = v[S.glow]; G.uFog.value = v[S.fog] / back;
    G.uScale.value = this.main.height / (2 * Math.tan(this.camera.fov * Math.PI / 360));
    G.uPush.value = this.touching && !still ? this.speed * .75 : 0;
    v3(G.uRayD).set(this.eased.x, this.eased.y, .5).unproject(this.camera).sub(this.camera.position).normalize(); v3(G.uRayO).copy(this.camera.position);
    this.spin = (this.spin + (still ? 0 : dt * .07)) % (Math.PI * 2);
    const flying = (a === "airliner" ? 1 - t : 0) + (b === "airliner" ? t : 0), turn = Math.atan2(Math.sin(this.spin), Math.cos(this.spin));
    this.grains.rotation.set(Math.sin(this.time * .31) * .025 * flying, v[S.spin] * turn, (Math.sin(this.time * .4) * .07 + .1) * flying);

    const network = this.view === "routes" ? ease(this.travel) : this.presence(1), trace = this.presence(2);
    const reveal = (l: Line, on: boolean, rate: number) => { l.show = near(l.show, on ? 1 : 0, on ? rate : 9); if (l.show > .995 && on) l.show = 1; l.mesh.material.uniforms.uShow.value = l.show; l.mesh.visible = l.show > .01; };
    for (const l of this.arcs) { reveal(l, network > .25, 3); const gain = l.mesh.material.uniforms.uGain; gain.value = near(gain.value, this.hover ? l.route === this.hover ? 3 : .45 : l.base, 8); }
    for (const l of this.crest) reveal(l, trace > .25, 2.6);
    const picked = this.day && this.data?.trend.find(p => p.date === this.day);
    this.pin.visible = !!picked && trace > .4;
    if (picked) { const s = ridgeScale(this.data!.trend); this.pin.position.set(s.x(picked.date), s.y(picked.index) + .05, 0); }
    const published = this.month && this.history.find(p => p.date === this.month); this.monthPin.visible = !!published && a === "archive" && b === "archive";
    if (published) this.monthPin.position.set(...archiveScale(this.history).point(published)).applyEuler(this.grains.rotation);

    const C = this.cloudPass.uniforms, surge = Math.pow(clamp(passing), 1.6);
    v3(C.uEye).copy(this.camera.position); C.uBase.value = v[S.cloud];
    C.uTop.value = v[S.cloud + 1] + surge * (this.camera.position.y + 3.2 - v[S.cloud + 1]); C.uCover.value = v[S.cloud + 2] - surge * .07;
    C.uDrift.value = this.time * .55 + this.current * 26 + this.travel * 14;
    const F = this.final.uniforms; F.uRush.value = still ? 0 : near(F.uRush.value, rush, 6); F.uGlowMix.value = v[S.bloom];
    F.uLens.value.set(this.eased.x * .5 + .5, this.eased.y * .5 + .5); F.uLensPower.value = this.touching && !still ? this.speed : 0;
  }
  private render() {
    const r = this.renderer, U = this.blur.uniforms, [b0, b1, b2, b3] = this.bloom;
    r.setRenderTarget(this.main); r.clear(); r.render(this.scene, this.camera);
    this.draw(this.cloudPass, this.clouds);
    this.bright.uniforms.uMap.value = this.main.texture; this.bright.uniforms.uTexel.value.set(1 / this.main.width, 1 / this.main.height); this.draw(this.bright, b0);
    const blur = (from: THREE.WebGLRenderTarget, to: THREE.WebGLRenderTarget, x: number, y: number) => { U.uMap.value = from.texture; U.uStep.value.set(x / from.width, y / from.height); this.draw(this.blur, to); };
    blur(b0, b1, 1, 0); blur(b1, b0, 0, 1); blur(b0, b2, 1, 0); blur(b2, b3, 1, 0); blur(b3, b2, 0, 1); blur(b2, b3, 2, 0); blur(b3, b2, 0, 2);
    this.draw(this.final, null); this.onFrame?.(this);
  }
  stats() { return { chapter: this.current, quality: this.quality, grains: this.count, moving: this.moving, time: this.time, memory: { ...this.renderer.info.memory } }; }
  dispose() {
    this.alive = false; cancelAnimationFrame(this.raf); this.observer.disconnect();
    removeEventListener("pointermove", this.move); document.documentElement.removeEventListener("pointerleave", this.leave); document.removeEventListener("visibilitychange", this.wake);
    this.renderer.domElement.removeEventListener("webglcontextlost", this.lost);
    this.scene.traverse(o => { if (o instanceof THREE.Mesh || o instanceof THREE.Points) { o.geometry.dispose(); (o.material as THREE.Material).dispose(); } });
    this.cloudPass.uniforms.uNoise.value.dispose(); for (const m of [this.cloudPass, this.bright, this.blur, this.final]) m.dispose(); this.quadMesh.geometry.dispose();
    this.main.depthTexture?.dispose(); for (const t of [this.main, this.clouds, ...this.bloom]) t.dispose();
    this.renderer.dispose(); this.renderer.domElement.remove();
  }
}
