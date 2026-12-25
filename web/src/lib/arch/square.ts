// The square in front of the Balme Library: long pool, raised lawns in stone walls, statues, palms and potted plants.
// Sizes are measured from the owner's photo and scaled so the library and the pool sit on their map positions.
// Where the map shows the roads or the pool, the square is fitted to them. Statues are simple stand-ins.
import { Mesh, P2, RGB, V3, cross, norm } from './mesh';
import { COL, polygon } from './environment';
import type { Pose } from './models';

/** Fitted sizes: centre lines of the two side roads and the cross road (`own` = not on the map, so drawn here), and the pool. */
export interface Fit { left: number; right: number; cross: number; own: { left: boolean; right: boolean; cross: boolean }; pool: [number, number, number, number] }
type Rect = [number, number, number, number, number]; // s0, s1, o0, o1, height
const local = (p: Pose, q: P2): P2 => { const x = q[0] - p.o[0], y = q[1] - p.o[1]; return [x * p.u[0] + y * p.u[1], x * p.n[0] + y * p.n[1]]; };
const put = (p: Pose, s: number, o: number): P2 => [p.o[0] + p.u[0] * s + p.n[0] * o, p.o[1] + p.u[1] * s + p.n[1] * o];

export function fitSquare(pose: Pose, roads: { cls: string; pts: P2[]; aisle?: boolean }[], waters: P2[][] = []): Fit {
  const f: Fit = { left: -25.4, right: 25.4, cross: 46, own: { left: true, right: true, cross: true }, pool: [-6.4, 6.4, 78, 109] }; let dl = 9, dr = 9, dc = 22;
  for (const w of waters) { const q = w.map(p => local(pose, p)), s0 = Math.min(...q.map(p => p[0])), s1 = Math.max(...q.map(p => p[0])), o0 = Math.min(...q.map(p => p[1])), o1 = Math.max(...q.map(p => p[1]));
    if (Math.abs(s0 + s1) < 12 && o0 > 60 && o1 < 130 && s1 - s0 > 6 && s1 - s0 < 20 && o1 - o0 > 14 && o1 - o0 < 50) f.pool = [s0, s1, o0, o1]; }
  for (const r of roads) if (r.cls !== 'path' && !r.aisle) for (let i = 1; i < r.pts.length; i++) {
    const a = local(pose, r.pts[i - 1]), b = local(pose, r.pts[i]), ds = b[0] - a[0], dn = b[1] - a[1];
    if (Math.abs(dn) > Math.abs(ds) * 3) { const t = (92 - a[1]) / dn; if (t < 0 || t > 1) continue; const s = a[0] + ds * t; for (const [k, side] of [['left', -1], ['right', 1]] as ['left' | 'right', number][]) { const d = Math.abs(s - side * 25.4), best = side < 0 ? dl : dr; if (d < best) { f[k] = s; f.own[k] = false; if (side < 0) dl = d; else dr = d; } } }
    else if (Math.abs(ds) > Math.abs(dn) * 3) { const t = -a[0] / ds; if (t < 0 || t > 1) continue; const o = a[1] + dn * t; if (Math.abs(o - 46) < dc) { dc = Math.abs(o - 46); f.cross = o; f.own.cross = false; } }
  }
  return f;
}

/** Raised lawns and the pool: nobody walks through these. */
export function solids(f: Fit): Rect[] {
  const [p0, p1, o0, o1] = f.pool, L = f.left + 5.2, R = f.right - 5.2, il = p0 - 3.6, ir = p1 + 3.6, c = f.cross + 5;
  const top = Math.max(c + 3, Math.min(o0 - 15.5, c + 11));
  const out: Rect[] = [[L, il, o0 - 7.5, o1, 0.62], [ir, R, o0 - 7.5, o1, 0.62], [L, il + 0.4, top + 1.6, o0 - 9.2, 0.8], [ir - 0.4, R, top + 1.6, o0 - 9.2, 0.8], [L, -4.6, c, top, 0.95], [4.6, R, c, top, 0.95], [p0 - 0.4, p1 + 0.4, o0 - 0.4, o1 + 0.4, 0]];
  return out.filter(r => r[1] - r[0] > 1.5 && r[3] - r[2] > 1.2);
}
/** Keeps the walker out of them (local coordinates in and out of the map frame). */
export function pushOut(pose: Pose, f: Fit, x: number, y: number, rad = 0.5): P2 {
  let [s, o] = local(pose, [x, y]); if (Math.abs(s) > 45 || o < 0 || o > 135) return [x, y];
  for (const r of solids(f)) { const a = s - r[0] + rad, b = r[1] + rad - s, c = o - r[2] + rad, d = r[3] + rad - o, k = Math.min(a, b, c, d); if (k <= 0) continue; if (k === a) s = r[0] - rad; else if (k === b) s = r[1] + rad; else if (k === c) o = r[2] - rad; else o = r[3] + rad; }
  return put(pose, s, o);
}
export const inSquare = (pose: Pose, f: Fit, x: number, y: number, pad = 0) => { const [s, o] = local(pose, [x, y]); return (Math.abs(s) < 23 && o > -42 && o < -12) || s > f.left - 4 - pad && s < f.right + 4 + pad && o > 3 && o < f.pool[3] + 14 + pad; };
/** The rows of palms, and the old trees on the outer side of the roads. */
export function squareTrees(pose: Pose, f: Fit) {
  const out: { k: any; x: number; y: number; s: number; a: number }[] = [], add = (k: string, s: number, o: number, z: number) => { const [x, y] = put(pose, s, o); out.push({ k, x, y, s: z, a: s * 3 + o }); };
  for (const side of [-1, 1]) { const e = side < 0 ? f.left : f.right, line = e - side * 7.4; let i = 0;
    for (let o = f.pool[2] - 4.5; o < f.pool[3] - 2; o += 6.1, i++) add('palm', line, o, 0.52 + 0.05 * (i % 3));
    for (const o of [f.cross + 7.5, f.cross - 7]) add('palm', line - side * (o < f.cross ? 0 : 1.5), o, 0.56);
    add('palm', side * 8.6, f.cross - 7, 0.54);
    [[13, 58, 1.15], [15, 72, 1.3], [12, 86, 1.05], [16, 99, 1.25], [12.5, 113, 1.1], [27, 65, 1.2], [28, 90, 1.25], [24, 106, 1.1]].forEach(([s, o, z], n) => add(`shade${(n + (side > 0 ? 1 : 0)) % 3}`, e + side * s, o, z)); }
  return out;
}

/** Clipped hedge from fewer, simpler clumps than the campus hedges. */
function hedge(m: Mesh, a: P2, b: P2, r: number) { const L = Math.hypot(b[0] - a[0], b[1] - a[1]), n = Math.max(1, Math.round(L / (r * 1.75))); for (let i = 0; i <= n; i++) m.blob([a[0] + ((b[0] - a[0]) * i) / n, a[1] + ((b[1] - a[1]) * i) / n, r * 0.85], r * 1.1, COL.leafC, 7, i + a[0], 1, 0.9, 1); }

/** Smooth turned shape: rings of radius r at height z, along any axis. */
function turned(m: Mesh, base: V3, prof: [number, number][], col: RGB, seg = 14, dir: V3 = [0, 0, 1], squash = 1, mat = 0) {
  const d = norm(dir), t = norm(cross(Math.abs(d[2]) > 0.9 ? [0, 1, 0] : [0, 0, 1], d)), b = cross(d, t);
  const P = (i: number, k: number): V3 => { const a = (k / seg) * 6.28318, [r, z] = prof[i], c = Math.cos(a) * r, s = Math.sin(a) * r * squash; return [base[0] + d[0] * z + t[0] * c + b[0] * s, base[1] + d[1] * z + t[1] * c + b[1] * s, base[2] + d[2] * z + t[2] * c + b[2] * s]; };
  const N = (i: number, k: number): V3 => { const a = (k / seg) * 6.28318, p = prof[Math.max(0, i - 1)], q = prof[Math.min(prof.length - 1, i + 1)], dr = q[0] - p[0], dz = q[1] - p[1], c = Math.cos(a) * dz, s = Math.sin(a) * dz; return norm([t[0] * c + b[0] * s - d[0] * dr, t[1] * c + b[1] * s - d[1] * dr, t[2] * c + b[2] * s - d[2] * dr]); };
  for (let i = 0; i < prof.length - 1; i++) for (let k = 0; k < seg; k++) for (const [e, g] of [[i, k], [i, k + 1], [i + 1, k + 1], [i, k], [i + 1, k + 1], [i + 1, k]]) m.v(P(e, g), N(e, g), col, mat);
}
const ball = (r: number): [number, number][] => Array.from({ length: 9 }, (_, i) => [Math.max(0.001, r * Math.sin((i / 8) * Math.PI)), r - r * Math.cos((i / 8) * Math.PI)]);

export function statue(m: Mesh, x: number, y: number, z: number, pose: Pose, seed: number, g: RGB = [0.74, 0.75, 0.76]) {
  const { u, n } = pose, P = (s: number, o: number, h: number): V3 => [x + u[0] * s + n[0] * o, y + u[1] * s + n[1] * o, z + h], sway = ((seed % 3) - 1) * 0.05;
  m.box(P(-0.42, -0.42, 0), [u[0], u[1], 0], [n[0], n[1], 0], 0.84, 0.84, 0.22, [0.82, 0.82, 0.8]);
  const robe: [number, number][] = [[0.33, 0], [0.31, 0.12], [0.27, 0.45], [0.25, 0.75], [0.23, 0.98], [0.21, 1.08], [0.24, 1.25], [0.26, 1.4], [0.2, 1.52], [0.075, 1.57], [0.065, 1.66]];
  turned(m, P(0, 0, 0.22), robe, g, 16, [u[0] * sway, u[1] * sway, 1], 0.78);
  for (let i = 0; i < 9; i++) { const a = i * 0.7 + seed; turned(m, P(Math.cos(a) * 0.27, Math.sin(a) * 0.21, 0.22), [[0.05, 0], [0.045, 0.5], [0.02, 1.02]], [g[0] * 0.92, g[1] * 0.92, g[2] * 0.92], 6, [-Math.cos(a) * 0.05 * u[0] - Math.sin(a) * 0.04 * n[0], -Math.cos(a) * 0.05 * u[1] - Math.sin(a) * 0.04 * n[1], 1]); }
  turned(m, P(sway * 1.6, 0.01, 1.85), ball(0.125).map(([r, h]) => [r, h * 1.2]), g, 12);
  const limb = (a: V3, b: V3, r: number) => { const d: V3 = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], L = Math.hypot(...d); turned(m, a, [[r, 0], [r * 0.95, L * 0.5], [r * 0.7, L]], g, 8, d); turned(m, [b[0], b[1], b[2] - r], ball(r), g, 8); };
  for (const k of [-1, 1]) { const up = (seed + (k > 0 ? 1 : 0)) % 3 === 0, el = P(k * 0.34, 0.08, up ? 1.42 : 1.3); limb(P(k * 0.2, 0, 1.66), el, 0.07); limb(el, up ? P(k * 0.36, 0.3, 1.72) : P(k * 0.1, 0.27, 1.32), 0.055); }
  if (seed % 2) limb(P(-0.3, 0.32, 1.1), P(0.42, 0.3, 1.62), 0.03); // a staff or instrument held across the body
}

export function balmeSquare(m: Mesh, pose: Pose, f: Fit) {
  const P = (s: number, o: number) => put(pose, s, o), U: V3 = [pose.u[0], pose.u[1], 0], N: V3 = [pose.n[0], pose.n[1], 0];
  const slab = (s0: number, s1: number, o0: number, o1: number, z: number, col: RGB, mat: number) => polygon(m, [P(s0, o0), P(s1, o0), P(s1, o1), P(s0, o1)], z, col, mat);
  const box = (s0: number, s1: number, o0: number, o1: number, h: number, col: RGB, mat = 0, z = 0) => { const p = P(s0, o0); m.box([p[0], p[1], z], U, N, s1 - s0, o1 - o0, h, col, mat); };
  const paving: RGB = [0.8, 0.69, 0.57], stone: RGB = [0.72, 0.5, 0.33], cope: RGB = [0.72, 0.6, 0.48], lawn: RGB = [0.46, 0.55, 0.27];
  const [p0, p1, o0, o1] = f.pool, L = f.left + 5.2, R = f.right - 5.2, il = p0 - 3.6, ir = p1 + 3.6, all = solids(f), front = f.cross - 4.4, end = o1 + 13;

  // Paths first, then the roads the map does not have.
  slab(L - 1.6, R + 1.6, f.cross + 4, end, 0.1, paving, 23);
  const road = (a: number, b: number, c: number, d: number) => { slab(a, b, c, d, 0.105, [0.42, 0.42, 0.43], 6); };
  if (f.own.left) road(f.left - 3.6, f.left + 3.6, f.cross + 3.4, end + 4); if (f.own.right) road(f.right - 3.6, f.right + 3.6, f.cross + 3.4, end + 4);
  if (f.own.cross) road(f.left - 14, f.right + 14, f.cross - 3.6, f.cross + 3.6);
  for (const [e, k] of [[f.left, 1], [f.right, -1]]) { const a = e + k * 3.6, b = e + k * 3.8; box(Math.min(a, b), Math.max(a, b), f.cross + 4, end, 0.2, [0.86, 0.84, 0.79]); }

  // Forecourt up to the library doors: shallow steps between grass strips held by stone walls.
  slab(-9, 9, 5, front, 0.11, paving, 23); slab(-37, 37, 4.7, 9, 0.105, [0.74, 0.68, 0.6], 23);
  for (let i = 0; i < 4; i++) for (const o of [front - 7 - i * 6.5]) { box(-9, 9, o, o + 0.34, 0.1, [0.88, 0.8, 0.7], 0, 0.1); }
  const wall = (s0: number, s1: number, a0: number, a1: number, h: number, top: RGB, mat: number) => { const t = 0.42;
    for (const [a, b, c, d] of [[s0, s1, a0, a0 + t], [s0, s1, a1 - t, a1], [s0, s0 + t, a0 + t, a1 - t], [s1 - t, s1, a0 + t, a1 - t]]) { box(a, b, c, d, h, stone, 28); box(a - 0.04, b + 0.04, c - 0.04, d + 0.04, 0.07, cope, 28, h); }
    slab(s0 + t, s1 - t, a0 + t, a1 - t, h - 0.02, top, mat); };
  for (const k of [-1, 1]) for (const [a, b, h] of [[10, 18, 0.34], [20.5, 30, 0.5]]) if (front - 2 > a + 5) wall(k < 0 ? f.left + 4 : 10, k < 0 ? -10 : f.right - 4, Math.min(a + 1, front - 8), Math.min(b, front - 2), h, lawn, 5);
  for (const k of [-1, 1]) { hedge(m, P(k * 5, 6.6), P(k * 8.5, 6.6), 0.42); hedge(m, P(k * 10.5, 1.4), P(k * 19.5, 1.4), 0.45);
    // The two round grey-green trees either side of the doors.
    const c = P(k * 17.5, 15), base = 0.3; for (const j of [0, 2.1, 4.2]) turned(m, [c[0], c[1], base], [[0.13, 0], [0.09, 2.6]], [0.55, 0.52, 0.46], 7, [Math.cos(j) * 0.45, Math.sin(j) * 0.45, 1]);
    for (let i = 0; i < 9; i++) { const a = i * 2.4, r = i ? 2 : 0; m.blob([c[0] + Math.cos(a) * r, c[1] + Math.sin(a) * r, 3.7 + (i ? 0.35 * Math.sin(i * 1.7) : 1)], 1.55, [0.47, 0.53, 0.38], 7, i + k, 1.05, 0.85, 1); } }

  // Raised lawns.
  for (const [s0, s1, a0, a1, h] of all) if (h) wall(s0, s1, a0, a1, h, lawn, 5);
  // Steps between the two top lawns.
  const top = all.find(r => r[4] === 0.95); if (top) for (let i = 0; i < 5; i++) box(-4.6, 4.6, top[2] + 1 + i * 1.3, top[2] + 1.34 + i * 1.3, 0.07, [0.86, 0.77, 0.66], 0, 0.1);

  // The pool: pale stone edge, a band of white pebbles, green water and two fountain heads.
  slab(p0 - 0.75, p1 + 0.75, o0 - 0.6, o1 + 0.75, 0.115, [0.93, 0.92, 0.88], 9);
  for (const [a, b, c, d] of [[p0 - 0.28, p1 + 0.28, o0 - 0.28, o0], [p0 - 0.28, p1 + 0.28, o1, o1 + 0.28], [p0 - 0.28, p0, o0, o1], [p1, p1 + 0.28, o0, o1]]) box(a, b, c, d, 0.24, [0.86, 0.85, 0.8]);
  slab(p0, p1, o0, o1, 0.17, [0.47, 0.6, 0.38], 27);
  for (const t of [0.36, 0.7]) { const c = P((p0 + p1) / 2, o0 + (o1 - o0) * t); m.cylinder([c[0], c[1], 0.1], 0.16, 0.42, [0.16, 0.17, 0.17], 10); }
  box(p0 - 0.4, p1 + 0.4, o0 - 1.5, o0 - 0.9, 0.85, stone, 28); box(p0 - 0.45, p1 + 0.45, o0 - 1.55, o0 - 0.85, 0.08, cope, 28, 0.85);

  // White pots with young palms along the pool.
  const pot = (s: number, o: number, i: number) => { const [x, y] = P(s, o); turned(m, [x, y, 0.1], [[0.2, 0], [0.3, 0.5], [0.33, 0.58], [0.33, 0.64], [0.27, 0.64], [0.26, 0.58], [0.001, 0.58]], [0.95, 0.95, 0.93], 14);
    for (let k = 0; k < 13; k++) { const a = i + k * 2.4, q = k / 10, Ln = 1.05 + 0.3 * ((k * 3) % 4) / 3, up = 1.5 - 0.95 * q, d: P2 = [Math.cos(a), Math.sin(a)], sd: P2 = [-d[1], d[0]], at = (t: number): V3 => [x + d[0] * Ln * t * 0.8, y + d[1] * Ln * t * 0.8, 0.7 + Ln * (up * t - 0.62 * t * t)];
      for (let j = 1; j <= 8; j++) { const t = j / 8, c = at(t), b = at(t - 0.09), w = 0.2 * Math.sin(Math.PI * Math.min(0.94, 0.2 + 0.72 * t)), g = 0.8 + 0.4 * t; for (const e of [-1, 1]) m.tri(b, c, [c[0] + sd[0] * e * w + d[0] * 0.09, c[1] + sd[1] * e * w + d[1] * 0.09, c[2] - w * 0.4], [0.36 * g, 0.46 * g, 0.17 * g], 7, [0, 0, 1]); } } };
  const rows = Math.round((o1 - o0) / 3.9); for (let i = 0; i <= rows; i++) for (const k of [-1, 1]) pot(k < 0 ? p0 - 1.25 : p1 + 1.25, o0 + 0.5 + ((o1 - o0 - 1) * i) / rows, i * 3 + k);
  for (const s of [-8, -3.4, 3.4, 8]) pot(s, o0 - 3.4, s);

  // Statues down the middle of each lawn, slim black lamps by the road edge.
  let q = 0; for (const [s0, s1] of [[L, il], [ir, R]]) for (const t of [0.0, 0.42, 0.82]) { const o = o0 - 1 + (o1 - o0) * t, [x, y] = P(s0 < 0 ? s1 - 3.4 : s0 + 3.4, o + 0.5); statue(m, x, y, 0.6, pose, q++); }
  for (const [s, o] of [[L + 4.6, o0 + 17], [R - 4.6, o0 + 17], [L + 4.6, o0 - 5], [R - 4.6, o0 - 5]]) { const [x, y] = P(s, o); m.cylinder([x, y, 0.6], 0.05, 3.6, [0.09, 0.1, 0.1], 8, 11); m.cylinder([x, y, 4.2], 0.13, 0.3, [0.12, 0.13, 0.13], 10, 11); }

  // Near end: cobbled panel with a plaque, and two hedged beds with a stone-topped white drum each.
  slab(-3.1, 3.1, o1 + 3.4, o1 + 8, 0.125, [0.6, 0.46, 0.36], 28);
  { const p = P(-0.32, o1 + 2.5); m.box([p[0], p[1], 0.1], U, N, 0.64, 0.5, 0.75, [0.42, 0.2, 0.15], 0); m.box([p[0] - U[0] * 0.06, p[1] - U[1] * 0.06, 0.85], U, N, 0.76, 0.62, 0.14, [0.12, 0.13, 0.14], 17); }
  for (const k of [-1, 1]) { const a = k * 8.4, b = k * (Math.abs(k < 0 ? L : R) - 0.6), c0 = o1 + 2.6, c1 = o1 + 11.4, mid = (a + b) / 2, ctr = (c0 + c1) / 2;
    slab(Math.min(a, b), Math.max(a, b), c0, c1, 0.14, lawn, 5); hedge(m, P(a, c0), P(b, c0), 0.42); hedge(m, P(a, c1), P(b, c1), 0.42); hedge(m, P(a, c0), P(a, c1), 0.42); hedge(m, P(b, c0), P(b, c1), 0.42);
    const [x, y] = P(mid, ctr); m.cylinder([x, y, 0.1], 1.15, 0.09, [0.6, 0.45, 0.34], 20, 28); m.cylinder([x, y, 0.1], 0.72, 2.1, [0.95, 0.95, 0.93], 24); turned(m, [x, y, 2.2], [[0.7, 0], [1.38, 0.02], [1.4, 0.14], [0.001, 0.2]], [0.46, 0.38, 0.32], 24);
    for (const s of [-3.1, 3.1]) { const p = P(mid + s, ctr - 0.6); for (let i = 0; i < 6; i++) m.blob([p[0], p[1], 0.55 + i * 0.42], 0.82 - i * 0.12, [0.2, 0.31, 0.15], 7, i + s, 1, 1, 1); } }
}
