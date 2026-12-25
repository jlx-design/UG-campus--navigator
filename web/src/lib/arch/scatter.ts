// Trees, palms, lamps and parked cars drawn as many copies of a few shapes, with a lighter shape further away.
// Positions follow the mapped roads, parking aisles, woods and pitches; the individual trees and cars are decoration.
import { Mesh, P2, RGB, V3 } from './mesh';
import { COL, croton, hedge, royalPalm, shadeTree } from './environment';
import type { ArchRenderer, Scene } from './render';
import type { World } from './layer';
import { SPECS, ashoka, palmTree, pine, tree } from './flora';
import { TREES, TreeKind, campusTree, kindFor } from './trees';

type Kind = TreeKind | 'ashoka' | 'pine' | 'shade0' | 'shade1' | 'shade2' | 'palm' | 'croton' | 'hedge' | 'lamp' | 'car0' | 'car1' | 'car2' | 'car3' | 'car4' | 'grass0' | 'grass1';
interface Spot { k: Kind; x: number; y: number; s: number; a: number }
const CARS: RGB[] = [[0.84, 0.84, 0.83], [0.62, 0.64, 0.67], [0.1, 0.11, 0.13], [0.55, 0.09, 0.08], [0.14, 0.22, 0.42]];

/** Saloon car, nose towards +x: a smooth body drawn through cross-sections, with a glazed cabin, wheels and lights. */
function car(m: Mesh, col: RGB) {
  type S = [number, number, number, number]; // position along the car, half width, underside, top
  const skin = (st: S[], side: number, power: number, paint: (x: number, t: number, z: number) => [RGB, number]) => {
    const K = 14, pts = st.map(([x, w, z0, z1]) => { const row: V3[] = []; for (let k = 0; k <= K; k++) { const a = (k / K) * Math.PI, c = Math.cos(a), q = Math.sin(a), t = Math.pow(q, power); row.push([x, Math.sign(c) * Math.pow(Math.abs(c), 0.42) * w * (1 - side * t), z0 + (z1 - z0) * t]); } return row; });
    const nor = (i: number, k: number): V3 => { const a = pts[Math.max(0, i - 1)][k], b = pts[Math.min(st.length - 1, i + 1)][k], c = pts[i][Math.max(0, k - 1)], d = pts[i][Math.min(K, k + 1)], u = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], v = [d[0] - c[0], d[1] - c[1], d[2] - c[2]], n = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]], l = Math.hypot(n[0], n[1], n[2]) || 1; return [n[0] / l, n[1] / l, n[2] / l]; };
    for (let i = 0; i < st.length - 1; i++) for (let k = 0; k < K; k++) { const q: [number, number][] = [[i, k], [i + 1, k], [i + 1, k + 1], [i, k], [i + 1, k + 1], [i, k + 1]], c = pts[i][k], e = pts[i + 1][k + 1], [tone, mat] = paint((c[0] + e[0]) / 2, (k + 0.5) / K, (c[2] + e[2]) / 2); for (const [a, b] of q) m.v(pts[a][b], nor(a, b), tone, mat); }
    for (const i of [0, st.length - 1]) for (let k = 1; k < K; k++) m.tri(pts[i][0], pts[i][k], pts[i][k + 1], paint(st[i][0], 0.5, 0.6)[0], 17, [i ? 1 : -1, 0, 0]);
  };
  const black: RGB = [0.05, 0.05, 0.06], glass: RGB = [0.05, 0.065, 0.08];
  skin([[-2.2, 0.7, 0.42, 0.78], [-2.15, 0.8, 0.32, 0.93], [-1.95, 0.86, 0.25, 0.99], [-1.5, 0.88, 0.22, 1.0], [-0.6, 0.89, 0.2, 0.98], [0.5, 0.89, 0.2, 0.96], [1.1, 0.88, 0.2, 0.93], [1.6, 0.86, 0.22, 0.85], [2.0, 0.8, 0.26, 0.74], [2.2, 0.68, 0.36, 0.62]], 0.1, 0.55, (_, __, z) => (z < 0.3 ? [black, 0] : [col, 17]));
  skin([[-1.75, 0.7, 0.93, 0.97], [-1.35, 0.74, 0.92, 1.2], [-0.95, 0.75, 0.92, 1.4], [-0.4, 0.76, 0.92, 1.47], [0.1, 0.76, 0.92, 1.45], [0.45, 0.75, 0.92, 1.33], [0.85, 0.74, 0.9, 1.1], [1.15, 0.72, 0.88, 0.92]], 0.2, 0.5, (x, t, z) => { const roof = t > 0.24 && t < 0.76 && x > -1.0 && x < 0.22, post = Math.abs(x + 0.35) < 0.0; return roof || post || z < 0.98 ? [col, 17] : [glass, 1]; });
  for (const x of [-1.33, 1.35]) for (const s of [-1, 1]) {
    const disc = (r: number, y: number, c: RGB, mat = 0) => { for (let i = 0; i < 20; i++) { const a = (i / 20) * 6.2832, b = ((i + 1) / 20) * 6.2832; m.tri([x, y, 0.32], [x + Math.cos(a) * r, y, 0.32 + Math.sin(a) * r], [x + Math.cos(b) * r, y, 0.32 + Math.sin(b) * r], c, mat, [0, s, 0]); } };
    disc(0.385, s * 0.893, black); disc(0.32, s * 0.9, [0.07, 0.07, 0.075]); disc(0.21, s * 0.905, [0.66, 0.67, 0.69], 17); disc(0.06, s * 0.91, [0.2, 0.2, 0.22]);
    for (let i = 0; i < 5; i++) { const a = i * 1.2566 + 0.6; m.tri([x + Math.cos(a - 0.22) * 0.18, s * 0.908, 0.32 + Math.sin(a - 0.22) * 0.18], [x + Math.cos(a + 0.22) * 0.18, s * 0.908, 0.32 + Math.sin(a + 0.22) * 0.18], [x + Math.cos(a) * 0.08, s * 0.908, 0.32 + Math.sin(a) * 0.08], [0.09, 0.09, 0.1], 0, [0, s, 0]); }
    for (let i = 0; i < 20; i++) { const a = (i / 20) * 6.2832, b = ((i + 1) / 20) * 6.2832; m.quad([x + Math.cos(a) * 0.32, s * 0.7, 0.32 + Math.sin(a) * 0.32], [x + Math.cos(b) * 0.32, s * 0.7, 0.32 + Math.sin(b) * 0.32], [x + Math.cos(b) * 0.32, s * 0.9, 0.32 + Math.sin(b) * 0.32], [x + Math.cos(a) * 0.32, s * 0.9, 0.32 + Math.sin(a) * 0.32], [0.06, 0.06, 0.065], 0); }
  }
  const lamp = (x: number, y: number, z: number, w: number, h: number, c: RGB, d: number) => m.quad([x, y - w * d, z], [x, y + w * d, z], [x - 0.06 * d, y + w * d, z + h], [x - 0.06 * d, y - w * d, z + h], c, 17);
  for (const s of [-1, 1]) { lamp(2.17, s * 0.55, 0.52, 0.16, 0.13, [0.95, 0.96, 0.94], 1); lamp(-2.215, s * 0.58, 0.66, 0.13, 0.15, [0.5, 0.03, 0.03], -1); m.box([0.62, s > 0 ? 0.84 : -1.0, 0.92], [1, 0, 0], [0, 1, 0], 0.14, 0.16, 0.11, col, 17, true, true); }
  m.quad([2.225, -0.24, 0.42], [2.225, 0.24, 0.42], [2.225, 0.24, 0.52], [2.225, -0.24, 0.52], [0.9, 0.9, 0.86], 0); m.quad([-2.225, 0.24, 0.48], [-2.225, -0.24, 0.48], [-2.225, -0.24, 0.59], [-2.225, 0.24, 0.59], [0.9, 0.9, 0.86], 0);
}
/** A clump of grass blades, thin and bent, darker at the root. */
function tuft(m: Mesh, seed: number) {
  let q = seed * 977 + 13; const R = () => ((q = (q * 16807) % 2147483647) / 2147483647);
  for (let i = 0; i < 26; i++) { const a = R() * 6.283, d = Math.sqrt(R()) * 0.3, x = Math.cos(a) * d, y = Math.sin(a) * d, h = 0.05 + R() * 0.09, b = R() * 6.283, lean = 0.03 + R() * 0.07, w = 0.005 + R() * 0.004, sx = -Math.sin(b) * w, sy = Math.cos(b) * w, dry = R() < 0.22, c: RGB = dry ? [0.66, 0.6, 0.34] : [0.38 + R() * 0.12, 0.52 + R() * 0.12, 0.22];
    const n: V3 = [Math.cos(b) * 0.25, Math.sin(b) * 0.25, 0.93], P = (k: number, e: number): V3 => [x + Math.cos(b) * lean * k * k + sx * e * (1 - k), y + Math.sin(b) * lean * k * k + sy * e * (1 - k), h * k], g = (k: number): RGB => [c[0] * (0.45 + 0.65 * k), c[1] * (0.45 + 0.65 * k), c[2] * (0.45 + 0.65 * k)];
    const put = (k: number, e: number) => m.v(P(k, e), n, g(k), 26); put(0, -1); put(0, 1); put(0.55, 1); put(0, -1); put(0.55, 1); put(0.55, -1); put(0.55, -1); put(0.55, 1); put(1, 0); }
}
function shape(k: Kind, lod: number, form = 0): Mesh { const near = lod > 0;
  const m = new Mesh(), was = Mesh.leafy; Mesh.leafy = near;
  if (k in TREES) campusTree(m, k as TreeKind, near, form, lod < 0);
  else if (Mesh.sheet && k === 'ashoka') ashoka(m, 0, 0, 7.5, form * 5 + 1, near);
  else if (Mesh.sheet && k === 'pine') pine(m, 0, 0, 9, form * 5 + 2, near);
  else if (k === 'ashoka' || k === 'pine') m.blob([0, 0, 3.6], 1.5, [0.27, 0.42, 0.18], 7, 1, 0.8, 2.2, 1);
  else if (Mesh.sheet && k.startsWith('shade')) tree(m, 0, 0, SPECS[(['broad', 'mango', 'neem'] as const)[Number(k[5]) % 3]], Number(k[5]) * 5 + form * 3, near, 0, lod < 0);
  else if (Mesh.sheet && k === 'palm') palmTree(m, 0, 0, 11, form * 2 + 1, near, true, 0, lod < 0);
  else if (k.startsWith('shade')) shadeTree(m, 0, 0, 10, Number(k[5]) + 3);
  else if (k === 'palm') royalPalm(m, 0, 0, 11, 1);
  else if (k === 'croton') { croton(m, 0, 0, 0.8, 0); croton(m, 1.5, 0.3, 0.65, 2); }
  else if (k === 'hedge') hedge(m, [-1.4, 0], [1.4, 0]);
  else if (k === 'lamp') { m.cylinder([0, 0, 0], 0.09, 6.5, COL.lamp, 6, 11); m.box([-0.25, -0.2, 6.4], [1, 0, 0], [0, 1, 0], 0.9, 0.4, 0.18, COL.lamp, 11); }
  else if (k.startsWith('grass')) tuft(m, Number(k[5]) + 1);
  else car(m, CARS[Number(k[3])]);
  Mesh.leafy = was; return m;
}

export class Scatter {
  spots: Spot[] = []; private protos = new Map<string, Scene>(); private bufs = new Map<string, WebGLBuffer>(); scenes: Scene[] = []; private ax = 1e9; private ay = 1e9; private reach = 0;
  constructor(private R: ArchRenderer) {}
  /** Where grass blades may stand (set by the walking mode). */
  open: ((x: number, y: number) => boolean) | null = null; private gx = 1e9; private gy = 1e9; private lawn: Scene[] = []; private rest: Scene[] = [];
  private fill(key: string, l: number[], set = ''): Scene {
    const gl = this.R.gl; let p = this.protos.get(key); if (!p) this.protos.set(key, (p = this.R.upload(shape(key.replace(/[-+#].*/, '') as Kind, key.endsWith('+') ? 1 : key.endsWith('-') ? -1 : 0, Number(key.split('#')[1]?.[0] || 0)).data)));
    let b = this.bufs.get(set + key); if (!b) this.bufs.set(set + key, (b = gl.createBuffer()!)); gl.bindBuffer(gl.ARRAY_BUFFER, b); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(l), gl.DYNAMIC_DRAW);
    return { ...p, inst: b, copies: l.length / 4, flat: key.startsWith('grass') };
  }
  /** Refills the draw lists around a point: leafy shapes close by, light ones beyond. True when the shadows need redrawing. */
  private lists: [string, number[]][] = [];
  update(x: number, y: number, near = 55, far = 380) {
    if (this.open && near && Math.hypot(x - this.gx, y - this.gy) > 2.5) { // blades of grass around the walker
      this.gx = x; this.gy = y; const g: number[][] = [[], []], c = 0.36, n = 34;
      for (let i = -n; i <= n; i++) for (let j = -n; j <= n; j++) { const I = Math.round(x / c) + i, J = Math.round(y / c) + j, h = Math.abs(Math.sin(I * 12.9898 + J * 78.233) * 43758.5453) % 1, X = (I + h * 0.9) * c, Y = (J + ((h * 7.3) % 1) * 0.9) * c, d = Math.hypot(X - x, Y - y); if (d > n * c || h > 1.15 - (d / (n * c)) * 0.75 || !this.open(X, Y)) continue; g[(I + J) & 1].push(X, Y, (0.75 + h * 0.6) * (1 - 0.5 * Math.max(0, d / (n * c) - 0.6)), h * 6.28); }
      this.lawn = g.filter(l => l.length).map((l, i) => this.fill(`grass${i}`, l)); this.scenes = [...this.rest, ...this.lawn];
    }
    if (far === this.reach && Math.hypot(x - this.ax, y - this.ay) < 12) return false;
    this.reach = far; this.ax = x; this.ay = y; const lists = new Map<string, number[]>();
    for (const s of this.spots) { const d = Math.hypot(s.x - x, s.y - y); if (d > far) continue; const key = (Mesh.sheet && (s.k in TREES || /shade|palm|ashoka|pine/.test(s.k)) ? `${s.k}#${Math.abs(Math.round(s.x * 3.1 + s.y * 1.7)) % 3}` : s.k) + (d < (near && s.k in TREES ? near + 12 : near) && !/car|lamp/.test(s.k) ? '+' : Mesh.sheet && near && d > 140 && (s.k in TREES || /shade|palm|ashoka|pine/.test(s.k)) ? '-' : ''); let l = lists.get(key); if (!l) lists.set(key, (l = [])); l.push(s.x, s.y, s.s, s.a); }
    this.lists = [...lists]; this.rest = this.lists.map(([k, l]) => this.fill(k, l)); this.scenes = [...this.rest, ...this.lawn]; return true;
  }
  private eyeAt = [1e9, 0, 0, 0]; private seenRest: Scene[] = []; private seenOf: Scene[] | null = null;
  /** Only what stands in front of the walker, with a margin so nothing pops in while turning. */
  ahead(x: number, y: number, yaw: number, half: number): Scene[] {
    const e = this.eyeAt, turn = Math.abs(Math.atan2(Math.sin(yaw - e[2]), Math.cos(yaw - e[2])));
    if (this.seenOf !== this.rest || Math.hypot(x - e[0], y - e[1]) > 4 || turn > 0.12 || Math.abs(half - e[3]) > 0.02) { this.eyeAt = [x, y, yaw, half]; this.seenOf = this.rest; const a = Math.min(3.1, half + 0.2), fx = Math.sin(yaw), fy = Math.cos(yaw), c = Math.cos(a), sn = Math.sin(a);
      this.seenRest = []; for (const [k, l] of this.lists) { const o: number[] = []; for (let i = 0; i < l.length; i += 4) { const dx = l[i] - x, dy = l[i + 1] - y, f = dx * fx + dy * fy, s = Math.abs(dx * fy - dy * fx); if (a > 1.5 || s * c - f * sn < 13) o.push(l[i], l[i + 1], l[i + 2], l[i + 3]); } if (o.length) this.seenRest.push(this.fill(k, o, 'v')); } }
    return [...this.seenRest, ...this.lawn];
  }
  /** For the tests: what is drawn, in thousands of points. */
  sizes() { return [...this.lists.map(([k, l]) => [k, l.length / 4, Math.round((l.length / 4) * (this.protos.get(k)?.count || 0) / 1000)])].sort((a: any, b: any) => b[2] - a[2]).slice(0, 14); }
  clear() { this.spots = []; this.scenes = this.rest = this.lawn = []; this.ax = this.gx = 1e9; this.open = null; }
  destroy() { this.clear(); for (const p of this.protos.values()) this.R.free(p); for (const b of this.bufs.values()) this.R.gl.deleteBuffer(b); this.protos.clear(); this.bufs.clear(); }
}

/** Which ground is taken: a 3 m grid marked by roads, buildings, pitches and water. */
export function groundMap(w: Pick<World, 'roads' | 'areas' | 'buildings'>, inside: (x: number, y: number, ring: P2[]) => boolean, half = 640, cell = 3) {
  const n = Math.ceil((half * 2) / cell), g = new Uint8Array(n * n), at = (x: number, y: number) => { const i = Math.floor((x + half) / cell), j = Math.floor((y + half) / cell); return i < 0 || j < 0 || i >= n || j >= n ? -1 : j * n + i; };
  const disc = (x: number, y: number, r: number, v: number) => { const k = Math.ceil(r / cell); for (let i = -k; i <= k; i++) for (let j = -k; j <= k; j++) if (Math.hypot(i, j) * cell <= r + 1) { const c = at(x + i * cell, y + j * cell); if (c >= 0 && g[c] < v) g[c] = v; } };
  const fill = (ring: P2[], v: number, only = false) => { let x0 = 1e9, x1 = -1e9, y0 = 1e9, y1 = -1e9; for (const p of ring) { x0 = Math.min(x0, p[0]); x1 = Math.max(x1, p[0]); y0 = Math.min(y0, p[1]); y1 = Math.max(y1, p[1]); } x0 = Math.max(x0, -half); y0 = Math.max(y0, -half); x1 = Math.min(x1, half); y1 = Math.min(y1, half);
    for (let x = x0; x <= x1; x += cell) for (let y = y0; y <= y1; y += cell) if (inside(x, y, ring)) { const c = at(x, y); if (c >= 0 && (only ? g[c] === 0 : g[c] < v)) g[c] = v; } };
  for (const a of w.areas) if (a.kind === 'wood') fill(a.ring, 1, true);
  for (const a of w.areas) if (a.kind !== 'wood' && a.kind !== 'stadium') fill(a.ring, 3);
  for (const r of w.roads) for (let i = 1; i < r.pts.length; i++) { const a = r.pts[i - 1], b = r.pts[i], L = Math.hypot(b[0] - a[0], b[1] - a[1]); if (Math.min(Math.hypot(a[0], a[1]), Math.hypot(b[0], b[1])) > half + 200) continue; for (let s = 0; s <= L; s += 3) disc(a[0] + ((b[0] - a[0]) * s) / (L || 1), a[1] + ((b[1] - a[1]) * s) / (L || 1), r.cls === 'path' ? 2.4 : r.aisle ? 8 : 6.2, 3); }
  for (const b of w.buildings) { fill(b.outer, 4); for (let i = 0; i < b.outer.length; i++) { const p = b.outer[i], q = b.outer[(i + 1) % b.outer.length], L = Math.hypot(q[0] - p[0], q[1] - p[1]); for (let s = 0; s <= L; s += 3) disc(p[0] + ((q[0] - p[0]) * s) / (L || 1), p[1] + ((q[1] - p[1]) * s) / (L || 1), 5, 4); } }
  return (x: number, y: number) => { const c = at(x, y); return c < 0 ? 4 : g[c]; }; // 0 open, 1 wood, 3 taken, 4 building
}
const noise = (x: number, y: number) => { const h = (i: number, j: number) => { const s = Math.sin(i * 127.1 + j * 311.7) * 43758.5453; return s - Math.floor(s); }, i = Math.floor(x), j = Math.floor(y), f = x - i, g = y - j, u = f * f * (3 - 2 * f), v = g * g * (3 - 2 * g); return (h(i, j) * (1 - u) + h(i + 1, j) * u) * (1 - v) + (h(i, j + 1) * (1 - u) + h(i + 1, j + 1) * u) * v; };

/** `ox`, `oy`: this area's position on a fixed grid, so the same tree stands in the same place wherever the area is centred. */
export function plant(w: Pick<World, 'roads'>, ground: (x: number, y: number) => number, wide: (c: string) => number, ox = 0, oy = 0, most = 1500): Spot[] {
  const out: Spot[] = []; let q = 4711; const seed = (a: number, b: number) => { q = (Math.abs(Math.round(a) * 73856093 + Math.round(b) * 19349663) % 2147483646) + 1; R(); R(); }; const R = () => ((q = (q * 16807) % 2147483647) / 2147483647), taken = new Set<string>();
  const near = (x: number, y: number) => Math.hypot(x, y) < 620;
  for (const r of w.roads) if (r.cls !== 'path') for (let i = 1; i < r.pts.length; i++) {
    const a = r.pts[i - 1], b = r.pts[i], L = Math.hypot(b[0] - a[0], b[1] - a[1]); if (L < 1) continue; const u: P2 = [(b[0] - a[0]) / L, (b[1] - a[1]) / L], dir = Math.atan2(u[1], u[0]), hw = wide(r.cls), tree = r.avenue ? 'khaya' : kindFor(Math.round((r.pts[0][0] + ox + r.pts[r.pts.length - 1][0] + ox) / 60) + Math.round((r.pts[0][1] + oy + r.pts[r.pts.length - 1][1] + oy) / 60)); seed(a[0] + b[0] + 2 * ox, a[1] + b[1] + 2 * oy);
    if (r.aisle) { for (let s = 3; s < L - 3; s += 2.7) for (const e of [-1, 1]) { if (R() > 0.62) continue; const x = a[0] + u[0] * s - u[1] * e * 5, y = a[1] + u[1] * s + u[0] * e * 5; if (near(x, y) && ground(x, y) < 4) out.push({ k: `car${Math.floor(R() * 5)}` as Kind, x, y, s: 1, a: dir + (e * Math.PI) / 2 + (R() < 0.5 ? Math.PI : 0) }); } continue; }
    if (r.cls === 'service') { for (let s = 6; s < L - 6; s += 6.5) { if (R() > 0.16) continue; const e = R() < 0.5 ? -1 : 1, x = a[0] + u[0] * s - u[1] * e * (hw + 1), y = a[1] + u[1] * s + u[0] * e * (hw + 1); if (near(x, y) && ground(x, y) < 4) out.push({ k: `car${Math.floor(R() * 5)}` as Kind, x, y, s: 1, a: dir + (e > 0 ? Math.PI : 0) }); } }
    else for (let s = 20; s < L - 10; s += 45) { if (R() > 0.3) continue; const e = R() < 0.5 ? -1 : 1, x = a[0] + u[0] * s + u[1] * e * hw * 0.5, y = a[1] + u[1] * s - u[0] * e * hw * 0.5; if (near(x, y)) out.push({ k: `car${Math.floor(R() * 5)}` as Kind, x, y, s: 1, a: dir + (e > 0 ? 0 : Math.PI) }); }
    // Royal palms line the main roads; side roads mix them with old shade trees and crotons.
    const avenue = r.cls !== 'service' && r.cls !== 'minor', step = avenue ? TREES[tree].gap : 13; let n = 0;
    if (r.avenue) { // a regular line of old trees with lamps between; the second carriageway keeps only its outer side
      for (let s = 6; s < L; s += TREES.khaya.gap, n++) for (const e of [-1, 1]) { if (w.roads.some(o => o.avenue && o !== r && o.pts.some((p, j) => { if (!j) return false; const c = o.pts[j - 1], X = a[0] + u[0] * s, Y = a[1] + u[1] * s, dx = p[0] - c[0], dy = p[1] - c[1], t = Math.max(0, Math.min(1, ((X - c[0]) * dx + (Y - c[1]) * dy) / (dx * dx + dy * dy || 1))), qx = c[0] + dx * t - X, qy = c[1] + dy * t - Y, side = (-u[1] * qx + u[0] * qy) * e; return side > 4 && side < 26; }))) continue; const x = a[0] + u[0] * s - u[1] * e * (hw + 5.6), y = a[1] + u[1] * s + u[0] * e * (hw + 5.6), key = `${Math.round(x / 7)},${Math.round(y / 7)}`; if (!near(x, y) || taken.has(key)) continue; taken.add(key); if (ground(x, y) === 4 || ground(x - u[1] * e * 2, y + u[0] * e * 2) > 2 && ground(x, y) > 2) continue; const h = R(); out.push({ k: tree, x, y, s: 0.88 + h * 0.2, a: h * 30 });
        if (n % 3 === 1) { const X = a[0] + u[0] * (s + 6) - u[1] * e * (hw + 2.6), Y = a[1] + u[1] * (s + 6) + u[0] * e * (hw + 2.6); if (ground(X, Y) < 4) out.push({ k: 'lamp', x: X, y: Y, s: 1.1, a: dir + (e > 0 ? -Math.PI / 2 : Math.PI / 2) }); } }
      continue; }
    for (let s = 5; s < L; s += step, n++) for (const e of [-1, 1]) {
      const off = hw + 3.8, x = a[0] + u[0] * s - u[1] * e * off, y = a[1] + u[1] * s + u[0] * e * off, key = `${Math.round(x / 8)},${Math.round(y / 8)}`; if (!near(x, y) || taken.has(key)) continue; taken.add(key);
      const c = [x + u[1] * -e * 2.6, y + u[0] * e * 2.6] as P2; if (ground(x, y) === 4 || ground(c[0], c[1]) > 1) continue; const h = R();
      if (h < 0.09) out.push({ k: 'lamp', x, y, s: 1, a: dir + (e > 0 ? -Math.PI / 2 : Math.PI / 2) });
      else if (avenue) out.push({ k: tree, x: c[0], y: c[1], s: 0.86 + h * 0.24, a: h * 40 });
      else if (n % 4 === 1) out.push({ k: 'palm', x, y, s: 0.85 + h * 0.35, a: h * 40 });
      else if (n % 4 === 3) { out.push({ k: 'croton', x, y, s: 0.9 + h * 0.3, a: dir }, { k: 'hedge', x: x - u[0] * 3.4, y: y - u[1] * 3.4, s: 1, a: dir }); }
      else out.push({ k: tree, x: c[0], y: c[1], s: 0.7 + h * 0.3, a: h * 30 });
    }
  }
  // Open land: thick where the map shows woods, loose clumps elsewhere, open lawns left clear.
  const spare: Spot[] = [];
  const G = 8.5; for (let I = Math.ceil((ox - 600) / G); I * G < ox + 600; I++) for (let J = Math.ceil((oy - 600) / G); J * G < oy + 600; J++) {
    const x = I * G - ox, y = J * G - oy; seed(I * 31, J * 57);
    const X = x + R() * 7, Y = y + R() * 7, g = ground(X, Y), h = R(); if (g > 1 || Math.hypot(X, Y) > 600) continue; if (g === 0 && (ground(X + 3, Y) > 1 || ground(X - 3, Y) > 1)) continue;
    const clump = noise((X + ox) * 0.021 + 5, (Y + oy) * 0.021), dens = g === 1 ? 0.72 : clump > 0.6 ? 0.55 : clump > 0.45 ? 0.1 : 0.02; if (h > dens) continue;
    { const p = R(); if (p > 0.95) { spare.push({ k: p > 0.985 ? 'pine' : 'ashoka', x: X, y: Y, s: 0.75 + R() * 0.45, a: R() * 6.28 }); continue; } }
    spare.push({ k: R() < 0.05 ? 'palm' : (`shade${Math.floor(R() * 2.99)}` as Kind), x: X, y: Y, s: 0.55 + Math.pow(R(), 1.4) * 0.85, a: R() * 6.28 });
  }
  spare.sort((a, b) => Math.hypot(a.x, a.y) - Math.hypot(b.x, b.y)); return out.concat(spare.slice(0, most));
}
