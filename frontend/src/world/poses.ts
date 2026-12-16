import * as THREE from "three";

/** One authored moment of the flight: where the camera is, the light, and the cloud deck. */
export type Pose = {
  eye: [number, number, number]; eyeEnd?: [number, number, number]; look: [number, number, number]; fov: number;
  /** Fraction of the frame the subject is moved by, so copy has room. */
  shift: [number, number];
  /** Upright screens: distance multiplier, and vertical shift as a fraction of the height (negative is up). */
  tall: [number, number]; spin: number; size: number;
  zenith: string; horizon: string; sun: string; shade: string; sunDir: [number, number, number]; night: number;
  body: string; accent: string; glow: number; cloud: [number, number, number]; fog: number; bloom: number;
};
export type ShapeName = "airliner" | "india" | "ridge" | "windows" | "archive";
export type Station = { shape: ShapeName; pose: Pose };

type Light = Pick<Pose, "zenith" | "horizon" | "sun" | "shade" | "sunDir" | "night" | "body" | "accent" | "glow" | "fog" | "bloom">;
const dawn: Light = { zenith: "#3f82c4", horizon: "#f8e2cf", sun: "#ffd3a0", shade: "#5d83b6", sunDir: [-.62, .3, -.5], night: 0, body: "#e9edf1", accent: "#ff4413", glow: .12, fog: .012, bloom: .8 };
const day: Light = { zenith: "#4f8fc6", horizon: "#dcebf3", sun: "#fff0d8", shade: "#7491b1", sunDir: [-.55, .62, -.35], night: 0, body: "#f0eee8", accent: "#ff4413", glow: .16, fog: .012, bloom: .75 };
const gold: Light = { zenith: "#8f9cc0", horizon: "#ffcb94", sun: "#ff9c55", shade: "#77709a", sunDir: [-.72, .24, -.56], night: 0, body: "#f1e2d3", accent: "#ff3d0a", glow: .25, fog: .012, bloom: .8 };
const dusk: Light = { zenith: "#152140", horizon: "#8d6672", sun: "#ff8a5c", shade: "#3d4570", sunDir: [.8, .09, -.6], night: .35, body: "#d3cbd8", accent: "#ff5a26", glow: .5, fog: .012, bloom: 1 };
const night: Light = { zenith: "#050814", horizon: "#1d3157", sun: "#9db9f0", shade: "#0c1428", sunDir: [-.45, .5, -.5], night: 1, body: "#7f92b8", accent: "#ff6a35", glow: .95, fog: .01, bloom: 1.15 };

export const CHAPTERS: Station[] = [
  { shape: "airliner", pose: { ...dawn, eye: [-15.4, 2.6, 6], eyeEnd: [-13.4, .5, 10], look: [0, .1, 0], fov: 37, shift: [.205, .02], tall: [.86, -.17], spin: 0, size: .058, cloud: [-5.4, -1.9, .64] } },
  { shape: "india", pose: { ...day, eye: [-2.6, 15, 9.8], eyeEnd: [2.4, 14, 11.2], look: [0, 0, .2], fov: 37, shift: [.19, .01], tall: [1.04, -.25], spin: 0, size: .062, cloud: [-4.4, -.9, .62] } },
  { shape: "ridge", pose: { ...gold, eye: [-6.4, 3.5, 12.8], eyeEnd: [5.6, 4.6, 12.6], look: [0, 1.95, 0], fov: 38, shift: [0, .055], tall: [1, -.03], spin: 0, size: .062, cloud: [-3.2, -.1, .62] } },
  { shape: "windows", pose: { ...dusk, eye: [-4.6, 2.7, 14.6], eyeEnd: [4.4, 4.2, 14], look: [0, 1.9, 0], fov: 37, shift: [0, .13], tall: [1.16, .1], spin: 0, size: .06, cloud: [-3.4, -.35, .62] } },
  { shape: "archive", pose: { ...night, eye: [-1, 3.2, 15], eyeEnd: [1.4, 8.6, 13], look: [0, 0, 0], fov: 37, shift: [.2, 0], tall: [1.08, -.24], spin: 1, size: .056, cloud: [-8.5, -3.9, .62] } },
];
export const VIEWS: Record<string, Station> = {
  routes: { shape: "india", pose: { ...dawn, eye: [-5, 12, 18.5], look: [0, 0, 0], fov: 37, shift: [.24, -.26], tall: [.95, -.25], spin: 0, size: .062, cloud: [-3.6, -1.1, .58] } },
  history: { shape: "archive", pose: { ...night, eye: [0, 5.4, 19], look: [0, 0, 0], fov: 37, shift: [.24, -.16], tall: [1, -.26], spin: 1, size: .056, cloud: [-8, -4.6, .56] } },
  quality: { shape: "ridge", pose: { ...day, eye: [-11, 5.4, 20], look: [0, 1.3, 0], fov: 37, shift: [.25, -.08], tall: [1.05, -.2], spin: 0, size: .064, cloud: [-3.2, -.7, .58] } },
  insights: { shape: "windows", pose: { ...dusk, eye: [-5.6, 3, 18], look: [0, 1.9, 0], fov: 37, shift: [.24, -.12], tall: [1.1, -.2], spin: 0, size: .06, cloud: [-3.4, -.6, .58] } },
  query: { shape: "ridge", pose: { ...gold, eye: [8, 4.4, 19], look: [0, 1.6, 0], fov: 37, shift: [.24, -.1], tall: [1.02, -.2], spin: 0, size: .062, cloud: [-3, -.5, .58] } },
  method: { shape: "airliner", pose: { ...gold, eye: [-15, 3.4, 9], look: [0, 0, 0], fov: 37, shift: [.23, -.17], tall: [.86, -.26], spin: 0, size: .064, cloud: [-5, -2, .6] } },
};

/** Flattened numeric form, so any two moments can be blended. */
export type Frame = { v: Float32Array };
export const SLOTS = { eye: 0, look: 3, fov: 6, shift: 7, spin: 9, size: 10, zenith: 11, horizon: 14, sun: 17, shade: 20, sunDir: 23, night: 26, body: 27, accent: 30, glow: 33, cloud: 34, fog: 37, bloom: 38, tall: 39, count: 41 } as const;
const color = new THREE.Color();
export function frameOf(pose: Pose, drift = 0): Frame {
  const v = new Float32Array(SLOTS.count), end = pose.eyeEnd || pose.eye;
  const put = (at: number, values: readonly number[]) => v.set(values, at);
  const hex = (at: number, value: string) => { color.set(value); v[at] = color.r; v[at + 1] = color.g; v[at + 2] = color.b; };
  put(SLOTS.eye, pose.eye.map((a, i) => a + (end[i] - a) * drift)); put(SLOTS.look, pose.look); v[SLOTS.fov] = pose.fov; put(SLOTS.shift, pose.shift);
  v[SLOTS.spin] = pose.spin; v[SLOTS.size] = pose.size;
  hex(SLOTS.zenith, pose.zenith); hex(SLOTS.horizon, pose.horizon); hex(SLOTS.sun, pose.sun); hex(SLOTS.shade, pose.shade);
  const length = Math.hypot(...pose.sunDir); put(SLOTS.sunDir, pose.sunDir.map(a => a / length)); v[SLOTS.night] = pose.night;
  hex(SLOTS.body, pose.body); hex(SLOTS.accent, pose.accent);
  v[SLOTS.glow] = pose.glow; put(SLOTS.cloud, pose.cloud); v[SLOTS.fog] = pose.fog; v[SLOTS.bloom] = pose.bloom; put(SLOTS.tall, pose.tall);
  return { v };
}
export function blend(a: Frame, b: Frame, t: number): Frame {
  const v = new Float32Array(SLOTS.count);
  for (let i = 0; i < v.length; i++) v[i] = a.v[i] + (b.v[i] - a.v[i]) * t;
  return { v };
}
