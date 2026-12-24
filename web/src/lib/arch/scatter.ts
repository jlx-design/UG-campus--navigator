// Trees, palms, lamps and parked cars drawn as many copies of a few shapes, with a lighter shape further away.
// Positions follow the mapped roads, parking aisles, woods and pitches; the individual trees and cars are decoration.
import { Mesh, P2, RGB, V3 } from './mesh';
import { COL, croton, hedge, royalPalm, shadeTree } from './environment';
import type { ArchRenderer, Scene } from './render';
import type { World } from './layer';

type Kind = 'shade0' | 'shade1' | 'shade2' | 'palm' | 'croton' | 'hedge' | 'lamp' | 'car0' | 'car1' | 'car2' | 'car3' | 'car4';
interface Spot { k: Kind; x: number; y: number; s: number; a: number }
const CARS: RGB[] = [[0.93, 0.93, 0.92], [0.62, 0.64, 0.67], [0.1, 0.11, 0.13], [0.55, 0.09, 0.08], [0.14, 0.22, 0.42]];

function car(m: Mesh, col: RGB) { // nose towards +x, on the ground
  const g: RGB = [0.05, 0.06, 0.08], ring = (x0: number, x1: number, w: number, z: number): V3[] => [[x0, -w, z], [x1, -w, z], [x1, w, z], [x0, w, z]];
  const wrap = (a: V3[], b: V3[], c: RGB, mat: number) => { for (let i = 0; i < 4; i++) { const j = (i + 1) % 4; m.quad(a[i], a[j], b[j], b[i], c, mat); } };
  const r0 = ring(-2.08, 2.08, 0.84, 0.28), r1 = ring(-2.14, 2.16, 0.89, 0.6), r2 = ring(-2.02, 1.98, 0.82, 0.9), r3 = ring(-1.62, 1.12, 0.78, 0.96), r4 = ring(-1.12, 0.46, 0.62, 1.42), r5 = ring(-1.02, 0.34, 0.56, 1.46);
  wrap(r0, r1, col, 11); wrap(r1, r2, col, 11); wrap(r2, r3, col, 11); wrap(r3, r4, g, 1); wrap(r4, r5, col, 11); m.quad(r5[0], r5[1], r5[2], r5[3], col, 11);
  for (const x of [-1.3, 1.32]) for (const s of [-1, 1]) { const y = s * 0.9, P: V3[] = []; for (let i = 0; i < 10; i++) { const a = (i / 10) * Math.PI * 2; P.push([x + Math.cos(a) * 0.33, y, 0.33 + Math.sin(a) * 0.33]); } for (let i = 1; i < 9; i++) m.tri(P[0], P[i], P[i + 1], [0.06, 0.06, 0.07], 0, [0, s, 0]); for (let i = 0; i < 8; i++) { const a = (i / 8) * 6.283, b = ((i + 1) / 8) * 6.283; m.tri([x, y + s * 0.01, 0.33], [x + Math.cos(a) * 0.2, y + s * 0.01, 0.33 + Math.sin(a) * 0.2], [x + Math.cos(b) * 0.2, y + s * 0.01, 0.33 + Math.sin(b) * 0.2], [0.6, 0.61, 0.63], 0, [0, s, 0]); } }
  for (const s of [-1, 1]) { m.quad([2.17, s * 0.6 - 0.18, 0.62], [2.17, s * 0.6 + 0.18, 0.62], [2.12, s * 0.6 + 0.18, 0.76], [2.12, s * 0.6 - 0.18, 0.76], [1, 1, 0.94], 0); m.quad([-2.15, s * 0.62 + 0.16, 0.62], [-2.15, s * 0.62 - 0.16, 0.62], [-2.1, s * 0.62 - 0.16, 0.8], [-2.1, s * 0.62 + 0.16, 0.8], [0.6, 0.05, 0.04], 0); }
}
function shape(k: Kind, near: boolean): Mesh {
  const m = new Mesh(), was = Mesh.leafy; Mesh.leafy = near;
  if (k.startsWith('shade')) shadeTree(m, 0, 0, 10, Number(k[5]) + 3);
  else if (k === 'palm') royalPalm(m, 0, 0, 11, 1);
  else if (k === 'croton') { croton(m, 0, 0, 0.8, 0); croton(m, 1.5, 0.3, 0.65, 2); }
  else if (k === 'hedge') hedge(m, [-1.4, 0], [1.4, 0]);
  else if (k === 'lamp') { m.cylinder([0, 0, 0], 0.09, 6.5, COL.lamp, 6, 11); m.box([-0.25, -0.2, 6.4], [1, 0, 0], [0, 1, 0], 0.9, 0.4, 0.18, COL.lamp, 11); }
  else car(m, CARS[Number(k[3])]);
  Mesh.leafy = was; return m;
}

export class Scatter {
  spots: Spot[] = []; private protos = new Map<string, Scene>(); private bufs = new Map<string, WebGLBuffer>(); scenes: Scene[] = []; private ax = 1e9; private ay = 1e9; private wide = false;
  constructor(private R: ArchRenderer) {}
  /** Refills the draw lists around a point: leafy shapes close by, light ones beyond. */
  update(x: number, y: number, high: boolean) {
    if (high === this.wide && Math.hypot(x - this.ax, y - this.ay) < 12) return false;
    this.ax = x; this.ay = y; this.wide = high; const lists = new Map<string, number[]>(), far = high ? 480 : 380;
    for (const s of this.spots) { const d = Math.hypot(s.x - x, s.y - y); if (d > far) continue; const near = !high && d < 55, key = s.k + (near && !/car|lamp/.test(s.k) ? '+' : ''); let l = lists.get(key); if (!l) lists.set(key, (l = [])); l.push(s.x, s.y, s.s, s.a); }
    const gl = this.R.gl; this.scenes = [];
    for (const [key, l] of lists) {
      let p = this.protos.get(key); if (!p) this.protos.set(key, (p = this.R.upload(shape(key.replace('+', '') as Kind, key.endsWith('+')).data)));
      let b = this.bufs.get(key); if (!b) this.bufs.set(key, (b = gl.createBuffer()!)); gl.bindBuffer(gl.ARRAY_BUFFER, b); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(l), gl.DYNAMIC_DRAW);
      this.scenes.push({ ...p, inst: b, copies: l.length / 4 });
    }
    return true;
  }
  clear() { this.spots = []; this.scenes = []; this.ax = 1e9; }
  destroy() { this.clear(); for (const p of this.protos.values()) this.R.free(p); for (const b of this.bufs.values()) this.R.gl.deleteBuffer(b); this.protos.clear(); this.bufs.clear(); }
}

/** Which ground is taken: a 3 m grid marked by roads, buildings, pitches and water. */
export function groundMap(w: World, inside: (x: number, y: number, ring: P2[]) => boolean, half = 640, cell = 3) {
  const n = Math.ceil((half * 2) / cell), g = new Uint8Array(n * n), at = (x: number, y: number) => { const i = Math.floor((x + half) / cell), j = Math.floor((y + half) / cell); return i < 0 || j < 0 || i >= n || j >= n ? -1 : j * n + i; };
  const disc = (x: number, y: number, r: number, v: number) => { const k = Math.ceil(r / cell); for (let i = -k; i <= k; i++) for (let j = -k; j <= k; j++) if (Math.hypot(i, j) * cell <= r + 1) { const c = at(x + i * cell, y + j * cell); if (c >= 0 && g[c] < v) g[c] = v; } };
  const fill = (ring: P2[], v: number, only = false) => { let x0 = 1e9, x1 = -1e9, y0 = 1e9, y1 = -1e9; for (const p of ring) { x0 = Math.min(x0, p[0]); x1 = Math.max(x1, p[0]); y0 = Math.min(y0, p[1]); y1 = Math.max(y1, p[1]); } x0 = Math.max(x0, -half); y0 = Math.max(y0, -half); x1 = Math.min(x1, half); y1 = Math.min(y1, half);
    for (let x = x0; x <= x1; x += cell) for (let y = y0; y <= y1; y += cell) if (inside(x, y, ring)) { const c = at(x, y); if (c >= 0 && (only ? g[c] === 0 : g[c] < v)) g[c] = v; } };
  for (const a of w.areas) if (a.kind === 'wood') fill(a.ring, 1, true);
  for (const a of w.areas) if (a.kind !== 'wood') fill(a.ring, 3);
  for (const r of w.roads) for (let i = 1; i < r.pts.length; i++) { const a = r.pts[i - 1], b = r.pts[i], L = Math.hypot(b[0] - a[0], b[1] - a[1]); if (Math.min(Math.hypot(a[0], a[1]), Math.hypot(b[0], b[1])) > half + 200) continue; for (let s = 0; s <= L; s += 3) disc(a[0] + ((b[0] - a[0]) * s) / (L || 1), a[1] + ((b[1] - a[1]) * s) / (L || 1), r.cls === 'path' ? 2.4 : r.aisle ? 8 : 6.2, 3); }
  for (const b of w.buildings) { fill(b.outer, 4); for (let i = 0; i < b.outer.length; i++) { const p = b.outer[i], q = b.outer[(i + 1) % b.outer.length], L = Math.hypot(q[0] - p[0], q[1] - p[1]); for (let s = 0; s <= L; s += 3) disc(p[0] + ((q[0] - p[0]) * s) / (L || 1), p[1] + ((q[1] - p[1]) * s) / (L || 1), 5, 4); } }
  return (x: number, y: number) => { const c = at(x, y); return c < 0 ? 4 : g[c]; }; // 0 open, 1 wood, 3 taken, 4 building
}
const noise = (x: number, y: number) => { const h = (i: number, j: number) => { const s = Math.sin(i * 127.1 + j * 311.7) * 43758.5453; return s - Math.floor(s); }, i = Math.floor(x), j = Math.floor(y), f = x - i, g = y - j, u = f * f * (3 - 2 * f), v = g * g * (3 - 2 * g); return (h(i, j) * (1 - u) + h(i + 1, j) * u) * (1 - v) + (h(i, j + 1) * (1 - u) + h(i + 1, j + 1) * u) * v; };

export function plant(w: World, ground: (x: number, y: number) => number, wide: (c: string) => number): Spot[] {
  const out: Spot[] = []; let q = 4711; const R = () => ((q = (q * 16807) % 2147483647) / 2147483647), taken = new Set<string>();
  const near = (x: number, y: number) => Math.hypot(x, y) < 620;
  for (const r of w.roads) if (r.cls !== 'path') for (let i = 1; i < r.pts.length; i++) {
    const a = r.pts[i - 1], b = r.pts[i], L = Math.hypot(b[0] - a[0], b[1] - a[1]); if (L < 1) continue; const u: P2 = [(b[0] - a[0]) / L, (b[1] - a[1]) / L], dir = Math.atan2(u[1], u[0]), hw = wide(r.cls);
    if (r.aisle) { for (let s = 3; s < L - 3; s += 2.7) for (const e of [-1, 1]) { if (R() > 0.62) continue; const x = a[0] + u[0] * s - u[1] * e * 5, y = a[1] + u[1] * s + u[0] * e * 5; if (near(x, y) && ground(x, y) < 4) out.push({ k: `car${Math.floor(R() * 5)}` as Kind, x, y, s: 1, a: dir + (e * Math.PI) / 2 + (R() < 0.5 ? Math.PI : 0) }); } continue; }
    if (r.cls === 'service') { for (let s = 6; s < L - 6; s += 6.5) { if (R() > 0.16) continue; const e = R() < 0.5 ? -1 : 1, x = a[0] + u[0] * s - u[1] * e * (hw + 1), y = a[1] + u[1] * s + u[0] * e * (hw + 1); if (near(x, y) && ground(x, y) < 4) out.push({ k: `car${Math.floor(R() * 5)}` as Kind, x, y, s: 1, a: dir + (e > 0 ? Math.PI : 0) }); } }
    else for (let s = 20; s < L - 10; s += 45) { if (R() > 0.3) continue; const e = R() < 0.5 ? -1 : 1, x = a[0] + u[0] * s + u[1] * e * hw * 0.5, y = a[1] + u[1] * s - u[0] * e * hw * 0.5; if (near(x, y)) out.push({ k: `car${Math.floor(R() * 5)}` as Kind, x, y, s: 1, a: dir + (e > 0 ? 0 : Math.PI) }); }
    // Royal palms line the main roads; side roads mix them with old shade trees and crotons.
    const avenue = r.cls !== 'service' && r.cls !== 'minor', step = avenue ? 11 : 13; let n = 0;
    for (let s = 5; s < L; s += step, n++) for (const e of [-1, 1]) {
      const off = hw + 3.8, x = a[0] + u[0] * s - u[1] * e * off, y = a[1] + u[1] * s + u[0] * e * off, key = `${Math.round(x / 8)},${Math.round(y / 8)}`; if (!near(x, y) || taken.has(key)) continue; taken.add(key);
      const c = [x + u[1] * -e * 2.6, y + u[0] * e * 2.6] as P2; if (ground(x, y) === 4 || ground(c[0], c[1]) > 1) continue; const h = R();
      if (h < 0.09) out.push({ k: 'lamp', x, y, s: 1, a: dir + (e > 0 ? -Math.PI / 2 : Math.PI / 2) });
      else if (avenue ? n % 3 !== 2 : n % 4 === 1) out.push({ k: 'palm', x, y, s: 0.85 + h * 0.35, a: h * 40 });
      else if (n % 4 === 3) { out.push({ k: 'croton', x, y, s: 0.9 + h * 0.3, a: dir }, { k: 'hedge', x: x - u[0] * 3.4, y: y - u[1] * 3.4, s: 1, a: dir }); }
      else out.push({ k: `shade${Math.floor(h * 2.99)}` as Kind, x: c[0], y: c[1], s: 0.72 + h * 0.5, a: h * 30 });
    }
  }
  // Open land: thick where the map shows woods, loose clumps elsewhere, open lawns left clear.
  const spare: Spot[] = [];
  for (let x = -600; x < 600; x += 8.5) for (let y = -600; y < 600; y += 8.5) {
    const X = x + R() * 7, Y = y + R() * 7, g = ground(X, Y), h = R(); if (g > 1 || Math.hypot(X, Y) > 600) continue; if (g === 0 && (ground(X + 3, Y) > 1 || ground(X - 3, Y) > 1)) continue;
    const clump = noise(X * 0.021 + 5, Y * 0.021), dens = g === 1 ? 0.72 : clump > 0.6 ? 0.55 : clump > 0.45 ? 0.1 : 0.02; if (h > dens) continue;
    spare.push({ k: R() < 0.05 ? 'palm' : (`shade${Math.floor(R() * 2.99)}` as Kind), x: X, y: Y, s: 0.6 + R() * 0.6, a: R() * 6.28 });
  }
  spare.sort((a, b) => Math.hypot(a.x, a.y) - Math.hypot(b.x, b.y)); return out.concat(spare.slice(0, 1500));
}
