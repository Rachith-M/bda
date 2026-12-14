import { INDIA_LANDS, insideOutline, schematicPosition, INDIA_BOUNDS } from "../atlasGeometry";

/**
 * Every subject in the flight is the same set of grains in a new arrangement.
 * position.w: 0..1 accent amount, or a negative value for a grain that streams aft.
 * normal.w:   grain radius multiplier.
 */
export type Shape = { position: Float32Array; normal: Float32Array };
export type IndexPoint = { date: string; index: number };
export type WindowPoint = { horizon: number; fare: number | null };

const TAU = Math.PI * 2;
const clamp = (v: number, a = 0, b = 1) => Math.min(b, Math.max(a, v));

function random(seed: number) {
  let s = seed >>> 0;
  return () => { s = (s + 0x6d2b79f5) | 0; let t = Math.imul(s ^ (s >>> 15), 1 | s); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}

/** An even, non-random spread. Random points leave holes in a surface; this does not. */
function spread() { let k = 0; return (): [number, number] => { k++; return [(.5 + k * .7548776662466927) % 1, (.5 + k * .5698402909980532) % 1]; }; }

type Write = (x: number, y: number, z: number, nx: number, ny: number, nz: number, accent?: number, size?: number) => void;
function build(count: number, seed: number, place: (i: number, rnd: () => number, write: Write) => void): Shape {
  const position = new Float32Array(count * 4), normal = new Float32Array(count * 4), rnd = random(seed);
  for (let i = 0; i < count; i++) {
    const o = i * 4;
    place(i, rnd, (x, y, z, nx, ny, nz, accent = 0, size = 1) => {
      const l = Math.hypot(nx, ny, nz) || 1;
      position[o] = x; position[o + 1] = y; position[o + 2] = z; position[o + 3] = accent;
      normal[o] = nx / l; normal[o + 1] = ny / l; normal[o + 2] = nz / l; normal[o + 3] = size;
    });
  }
  return { position, normal };
}

function hash(x: number, y: number) { const s = Math.sin(x * 127.1 + y * 311.7) * 43758.5453; return s - Math.floor(s); }
function noise(x: number, y: number) {
  const ix = Math.floor(x), iy = Math.floor(y), fx = x - ix, fy = y - iy, u = fx * fx * (3 - 2 * fx), v = fy * fy * (3 - 2 * fy);
  const a = hash(ix, iy), b = hash(ix + 1, iy), c = hash(ix, iy + 1), d = hash(ix + 1, iy + 1);
  return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v;
}
const fbm = (x: number, y: number) => noise(x, y) * .55 + noise(x * 2.1, y * 2.1) * .28 + noise(x * 4.3, y * 4.3) * .17;

/** A generic twin-engine airliner. Nose points to +z. Symbolic: it is no specific flight or carrier. */
export function airliner(count: number): Shape {
  const R = .56;
  const body = (z: number): [number, number] => {
    if (z > 3.3) { const s = (5 - z) / 1.7; return [R * Math.pow(Math.max(0, 1 - (1 - s) ** 2), .58), -.1 * (1 - s) ** 2]; }
    if (z < -1.6) { const s = (-1.6 - z) / 3.5; return [R * (1 - .94 * Math.pow(s, 1.55)), .42 * Math.pow(s, 1.5)]; }
    return [R, 0];
  };
  const foil = (c: number) => 1.9 * (Math.sqrt(c) * .62 - .3 * c - .32 * c * c); // c: 0 leading, 1 trailing
  // Cumulative surface area along the fuselage, so grains are evenly spaced nose to tail.
  const steps = 400, area = [0]; for (let i = 1; i <= steps; i++) area.push(area[i - 1] + body(-5.1 + 10.1 * i / steps)[0] + .03);
  const along = (u: number) => { const at = u * area[steps]; let lo = 0, hi = steps; while (hi - lo > 1) { const m = (lo + hi) >> 1; if (area[m] < at) lo = m; else hi = m; } return -5.1 + 10.1 * (lo + (at - area[lo]) / (area[hi] - area[lo])) / steps; };
  const onBody = spread(), onWing = spread(), onTail = spread(), onFin = spread(), onEngine = spread(), onTip = spread();
  const surface = (even: () => [number, number], rnd: () => number, write: Write, side: number, span: number, inner: number, lead: [number, number], trail: [number, number], y: [number, number], thick: number, accent: (s: number) => number) => {
    // Sample proportionally to chord so root and tip have equal density.
    const [u, c] = even(), cr = lead[0] - trail[0], ct = lead[1] - trail[1], k = ct / cr - 1;
    const s = (Math.sqrt(1 + k * (2 + k) * u) - 1) / k, top = rnd() > .42 ? 1 : -1, zl = lead[0] + (lead[1] - lead[0]) * s, zt = trail[0] + (trail[1] - trail[0]) * s;
    const t = thick * (1 - s * .7) * foil(c);
    write(side * (inner + (span - inner) * s), y[0] + (y[1] - y[0]) * (s * .7 + s * s * .3) + top * t * .5, zl + (zt - zl) * c, -side * .1, top, (.45 - c) * .9, accent(s), .92);
  };
  return build(count, 11, (_, rnd, write) => {
    const pick = rnd();
    if (pick < .40) {
      const [u, w] = onBody(), z = along(u), [r, cy] = body(z), a = w * TAU, e = .03, slope = (body(z + e)[0] - body(z - e)[0]) / (2 * e);
      const x = Math.cos(a) * r, y = Math.sin(a) * r + cy;
      const cabin = Math.abs(y - cy - .13) < .035 && z < 3.5 && z > -3.4 && Math.sin(z * 26) > .1;
      write(x, y, z, Math.cos(a), Math.sin(a), -slope, 0, cabin ? .35 : 1);
    } else if (pick < .70) surface(onWing, rnd, write, rnd() > .5 ? 1 : -1, 5.15, .35, [1.75, -1.75], [-1.15, -2.4], [-.22, .42], .34, () => 0);
    else if (pick < .735) { // winglets
      const side = rnd() > .5 ? 1 : -1, [s, c] = onTip(), w = .64 * (1 - s * .55);
      write(side * (5.15 + s * .16 + (rnd() - .5) * .04), .42 + s * .85, -1.78 - s * .62 - c * w, side * (rnd() > .5 ? 1 : -1), .1, 0, 1, .9);
    } else if (pick < .80) surface(onTail, rnd, write, rnd() > .5 ? 1 : -1, 2.05, .12, [-3.55, -4.65], [-4.75, -5.15], [.36, .5], .14, () => 0);
    else if (pick < .855) { // fin
      const [u, c] = onFin(), s = (1 - Math.sqrt(1 - .8 * u)) / .5528, side = rnd() > .5 ? 1 : -1;
      const zl = -2.9 - s * 1.65, zt = -4.75 - s * .5;
      write(side * .075 * (1 - s * .5) * foil(c), .62 + s * 1.75, zl + (zt - zl) * c, side, 0, (.4 - c) * .5, 1, .95);
    } else if (pick < .90) { // engines
      const side = rnd() > .5 ? 1 : -1, [u, s] = onEngine(), a = u * TAU, r = .34 * (s < .25 ? .9 + s * .4 : 1 - Math.pow((s - .25) / .75, 2) * .34);
      write(side * 1.85 + Math.cos(a) * r, -.56 + Math.sin(a) * r, 1.95 - s * 1.6, Math.cos(a), Math.sin(a), s < .2 ? .6 : -.2, s < .05 ? .9 : 0, .9);
    } else { // grains lifting off the trailing edges
      const tip = rnd() < .62, side = rnd() > .5 ? 1 : -1, spread = Math.pow(rnd(), 2) * .5, a = rnd() * TAU;
      const s = tip ? 1 - Math.pow(rnd(), 3) * .8 : 0;
      const x = tip ? side * (.35 + 4.8 * s) : side * 1.85, y = tip ? -.22 + .62 * s : -.56, z = tip ? -1.15 - 1.3 * s : .2;
      write(x + Math.cos(a) * spread * .3, y + Math.sin(a) * spread * .3, z, Math.cos(a), Math.sin(a), 0, -(.35 + rnd() * .65), .35 + rnd() * .55);
    }
  });
}

export const groundHeight = (x: number, z: number) => .1 + Math.pow(fbm(x * .8 + 9, z * .8 + 3), 2) * .8;
/** Outline traced from the project's reference. Relief is texture, not elevation. */
export function india(count: number, airports: Array<[number, number]>): Shape {
  const edges: Array<[number, number, number, number]> = []; let total = 0;
  const cumulative: number[] = [];
  for (const land of INDIA_LANDS) for (let i = 0; i < land.length; i++) {
    const a = land[i], b = land[(i + 1) % land.length]; edges.push([a[0], a[1], b[0], b[1]]); total += Math.hypot(b[0] - a[0], b[1] - a[1]); cumulative.push(total);
  }
  const { minX, maxX, minY, maxY } = INDIA_BOUNDS, inland = spread(), coast = spread();
  return build(count, 23, (_, rnd, write) => {
    const pick = rnd();
    if (pick < .16) {
      const [u, depth] = coast(), at = u * total; let lo = 0, hi = cumulative.length - 1; while (lo < hi) { const m = (lo + hi) >> 1; if (cumulative[m] < at) lo = m + 1; else hi = m; }
      const e = edges[lo], t = rnd(), [x, z] = schematicPosition([e[0] + (e[2] - e[0]) * t, e[1] + (e[3] - e[1]) * t]);
      const top = groundHeight(x, z), drop = Math.pow(depth, 1.5);
      write(x, top - drop * (top + .22), z, e[3] - e[1], .2, e[0] - e[2], 0, 1 - drop * .35);
    } else if (pick < .185 && airports.length) {
      const [x, z] = airports[Math.floor(rnd() * airports.length)], a = rnd() * TAU, r = .1 + Math.pow(rnd(), 2) * .16;
      write(x + Math.cos(a) * r, groundHeight(x, z) + .02 + rnd() * .05, z + Math.sin(a) * r, 0, 1, 0, 1, .7);
    } else {
      let x = 0, y = 0; do { const [u, w] = inland(); x = minX + u * (maxX - minX); y = minY + w * (maxY - minY); } while (!insideOutline(x, y));
      const [px, pz] = schematicPosition([x, y]), h = groundHeight(px, pz), e = .05;
      write(px, h, pz, (h - groundHeight(px + e, pz)) / e, .9, (h - groundHeight(px, pz + e)) / e, 0, 1);
    }
  });
}

const DAY = 86400000;
export const RIDGE_HALF = 6.4;
/** Maps real dates and index values into the ridge. The vertical axis starts below the lowest reading. */
export function ridgeScale(points: IndexPoint[]) {
  const times = points.map(p => Date.parse(`${p.date}T00:00:00Z`)), first = times[0] ?? 0, last = times[times.length - 1] ?? 1;
  const low = Math.min(100, ...points.map(p => p.index)), high = Math.max(100, ...points.map(p => p.index)), span = Math.max(10, high - low);
  const floor = low - span * .22;
  const y = (index: number) => (index - floor) / (high - floor) * 4.3;
  const x = (date: string) => last > first ? ((Date.parse(`${date}T00:00:00Z`) - first) / (last - first) * 2 - 1) * RIDGE_HALF : 0;
  return { x, y, times };
}
export function ridge(count: number, points: IndexPoint[]): Shape {
  const scale = ridgeScale(points), xs = points.map(p => scale.x(p.date)), ys = points.map(p => scale.y(p.index));
  // A missing calendar day is a gap in the ridge, never an interpolated value.
  const joined = (i: number) => scale.times[i + 1] - scale.times[i] <= DAY * 1.5;
  const crest = (x: number): number | null => {
    if (xs.length < 2) return xs.length && Math.abs(x) < .5 ? ys[0] * (1 - Math.abs(x) * 2) : null;
    if (x <= xs[0]) return ys[0] * clamp(1 - (xs[0] - x) * .9); if (x >= xs[xs.length - 1]) return ys[ys.length - 1] * clamp(1 - (x - xs[xs.length - 1]) * .9);
    let i = 0; while (i < xs.length - 2 && xs[i + 1] < x) i++;
    return joined(i) ? ys[i] + (ys[i + 1] - ys[i]) * (x - xs[i]) / (xs[i + 1] - xs[i]) : null;
  };
  const height = (x: number, z: number) => {
    const c = crest(x); if (c === null) return 0; const d = Math.abs(z), w = .42 + c * .34;
    const fall = Math.exp(-Math.pow(d / w, 1.25)), rough = (fbm(x * 2.1, z * 2.1 + 4) - .5) * clamp(d * 1.8) * (.35 + c * .24);
    return Math.max(0, c * fall + rough * (.25 + fall));
  };
  const even = spread();
  return build(count, 37, (_, _rnd, write) => {
    let x = 0, z = 0;
    for (let tries = 0; tries < 12; tries++) {
      const [u, w] = even(), v = w * 2 - 1; x = (u * 2 - 1) * (RIDGE_HALF + .9); z = Math.sign(v) * Math.pow(Math.abs(v), 1.45) * 4.8;
      if (crest(x) !== null) break;
    }
    const h = height(x, z), e = .05, dx = (height(x - e, z) - height(x + e, z)) / (2 * e), dz = (height(x, z - e) - height(x, z + e)) / (2 * e);
    // Steep faces stretch the spacing, so their grains are larger.
    write(x, h, z, dx, 1, dz, 0, Math.min(1.9, Math.pow(1 + dx * dx + dz * dz, .24)) * (.35 + .65 * clamp((4.8 - Math.abs(z)) / 1.8)));
  });
}

export const WINDOW_HEIGHT = 4.4;
export const windowX = (i: number, n: number) => (i - (n - 1) / 2) * 2.35;
/** Column height is the average fare on a zero-based scale. A window without a fare stays a bare plinth. */
export function windows(count: number, data: WindowPoint[], selected: number): Shape {
  const max = Math.max(1, ...data.map(d => d.fare ?? 0)), n = data.length || 1, w = .66;
  const tall = data.map(d => d.fare === null ? 0 : d.fare / max * WINDOW_HEIGHT), area = tall.map(h => 4 * w * w + 8 * w * h * .8), sum = area.reduce((a, b) => a + b, 0) || 1;
  const faces = data.map(() => [spread(), spread(), spread(), spread(), spread()]);
  return build(count, 41, (_, rnd, write) => {
    const rest = rnd();
    if (rest < .09 || !data.length) { const a = rnd() * TAU, r = 1.5 + Math.pow(rnd(), .6) * 6.4; write(Math.cos(a) * r, -.02 - rnd() * .04, Math.sin(a) * r * .62, 0, 1, 0, 0, .55); return; }
    let at = rnd() * sum, i = 0; while (i < n - 1 && at > area[i]) at -= area[i++];
    const x = windowX(i, n), h = tall[i], on = data[i].horizon === selected;
    if (h === 0) { const a = rnd() * TAU; write(x + Math.cos(a) * w, .02, Math.sin(a) * w, 0, 1, 0, 0, .5); return; }
    const roof = rnd() < 4 * w * w / area[i], face = Math.floor(rnd() * 4), [p, q] = faces[i][roof ? 4 : face](), u = (p * 2 - 1) * w;
    if (roof) { write(x + u, h, (q * 2 - 1) * w, 0, 1, 0, on ? 1 : 0, 1); return; }
    const y = q * h, seam = Math.abs((y / h * 11) % 1 - .5) > .46 ? .05 : 0;
    const s = w - seam, [px, pz, nx, nz] = face === 0 ? [u, s, 0, 1] : face === 1 ? [u, -s, 0, -1] : face === 2 ? [s, u, 1, 0] : [-s, u, -1, 0];
    write(x + px, y, pz, nx, 0, nz, on ? clamp((y / h - .25) * 1.2) : 0, 1);
  });
}

/** One turn is one calendar year; radius follows the published CPI. */
export function archiveScale(points: IndexPoint[]) {
  const month = (date: string) => Number(date.slice(0, 4)) * 12 + Number(date.slice(5, 7)) - 1;
  const start = points.length ? Math.floor(month(points[0].date) / 12) * 12 : 0, end = points.length ? month(points[points.length - 1].date) : 1;
  const low = Math.min(...points.map(p => p.index)), high = Math.max(...points.map(p => p.index));
  const at = (m: number, index: number): [number, number, number] => {
    const a = (m % 12) / 12 * TAU - Math.PI / 2, r = 1.15 + (index - low) / Math.max(1, high - low) * 3;
    return [Math.cos(a) * r, ((m - start) / Math.max(1, end - start) - .5) * 6.2, Math.sin(a) * r];
  };
  return { month, at, level: (v: number) => (v - low) / Math.max(1, high - low), point: (p: IndexPoint) => at(month(p.date), p.index) };
}
export function archive(count: number, points: IndexPoint[]): Shape {
  const scale = archiveScale(points), months = points.map(p => scale.month(p.date));
  const segments = points.flatMap((_, i) => i < points.length - 1 && months[i + 1] - months[i] === 1 ? [i] : []);
  return build(count, 53, (_, rnd, write) => {
    const g = () => rnd() + rnd() + rnd() - 1.5;
    if (!segments.length || rnd() < .07) { const a = rnd() * TAU, r = 1 + Math.pow(rnd(), .7) * 7; write(Math.cos(a) * r, (rnd() - .5) * 8, Math.sin(a) * r, g(), g(), g(), 0, .4); return; }
    const i = segments[Math.floor(rnd() * segments.length)], t = rnd(), v = points[i].index + (points[i + 1].index - points[i].index) * t;
    const [x, y, z] = scale.at(months[i] + t, v), l = Math.hypot(x, z) || 1, radial = g() * .1, up = g() * .12;
    write(x + x / l * radial, y + up, z + z / l * radial, x / l * (radial * 12 + .4), up * 12 + .2, z / l * (radial * 12 + .4), Math.pow(scale.level(v), 2.1), .72);
  });
}
/** Where a shape has no data yet, its grains drift as loose vapour. */
export function vapour(count: number): Shape {
  return build(count, 61, (_, rnd, write) => { const a = rnd() * TAU, r = Math.pow(rnd(), .5) * 8, y = (rnd() - .5) * 3; write(Math.cos(a) * r, y, Math.sin(a) * r, Math.cos(a), .5, Math.sin(a), 0, .35); });
}
