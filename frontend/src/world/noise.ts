import * as THREE from "three";

/** A tiling Perlin-Worley volume, generated once so no texture has to be downloaded. */
export function cloudNoise(size = 64): THREE.Data3DTexture {
  const data = new Uint8Array(size ** 3);
  const rand = (x: number, y: number, z: number, n: number, k: number) => { const s = Math.sin((x % n) * 127.1 + (y % n) * 311.7 + (z % n) * 74.7 + k * 19.19) * 43758.5453; return s - Math.floor(s); };
  const lattice = (n: number, k: number) => { const a = new Float32Array(n ** 3); for (let z = 0, i = 0; z < n; z++) for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) a[i++] = rand(x, y, z, n, k); return a; };
  const octaves = [4, 8, 16].map((n, k) => ({ n, a: lattice(n, k) }));
  const cells = [5, 10].map((n, k) => ({ n, x: lattice(n, 10 + k), y: lattice(n, 20 + k), z: lattice(n, 30 + k) }));
  const value = (a: Float32Array, n: number, x: number, y: number, z: number) => {
    const ix = Math.floor(x), iy = Math.floor(y), iz = Math.floor(z); let fx = x - ix, fy = y - iy, fz = z - iz;
    fx = fx * fx * (3 - 2 * fx); fy = fy * fy * (3 - 2 * fy); fz = fz * fz * (3 - 2 * fz); let v = 0;
    for (let c = 0; c < 8; c++) { const ox = c & 1, oy = (c >> 1) & 1, oz = c >> 2; v += a[((iz + oz) % n * n + (iy + oy) % n) * n + (ix + ox) % n] * (ox ? fx : 1 - fx) * (oy ? fy : 1 - fy) * (oz ? fz : 1 - fz); }
    return v;
  };
  const worley = (c: typeof cells[number], x: number, y: number, z: number) => {
    const n = c.n, ix = Math.floor(x), iy = Math.floor(y), iz = Math.floor(z); let best = 9;
    for (let k = -1; k < 2; k++) for (let j = -1; j < 2; j++) for (let i = -1; i < 2; i++) {
      const id = ((iz + k + n) % n * n + (iy + j + n) % n) * n + (ix + i + n) % n, dx = ix + i + c.x[id] - x, dy = iy + j + c.y[id] - y, dz = iz + k + c.z[id] - z;
      best = Math.min(best, dx * dx + dy * dy + dz * dz);
    }
    return 1 - Math.min(1, Math.sqrt(best));
  };
  for (let z = 0, i = 0; z < size; z++) for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
    const u = x / size, v = y / size, w = z / size;
    const p = octaves.reduce((s, { n, a }, k) => s + value(a, n, u * n, v * n, w * n) * [.5, .3, .2][k], 0);
    const c = worley(cells[0], u * 5, v * 5, w * 5) * .65 + worley(cells[1], u * 10, v * 10, w * 10) * .35;
    data[i++] = Math.max(0, Math.min(255, (p * .55 + c * .62 - .1) * 255));
  }
  const texture = new THREE.Data3DTexture(data, size, size, size);
  texture.format = THREE.RedFormat; texture.minFilter = texture.magFilter = THREE.LinearFilter;
  texture.wrapS = texture.wrapT = texture.wrapR = THREE.RepeatWrapping; texture.unpackAlignment = 1; texture.needsUpdate = true;
  return texture;
}
