// Trees, palms, shrubs and flowers built from the plant sheet (tools/textures/leaves.py): real trunks and branches with
// sprays of leaves, lit as one soft crown. No two seeds give the same plant.
import { Mesh, RGB, V3, add, cross, mul, norm, sub } from './mesh';

export const CELL = { mahogany: 0, broad: 1, feather: 2, light: 3, hibiscus: 4, bougain: 5, frangi: 6, croton: 7, frond: 8, cycad: 10, fan: 11, grass: 12, blue: 13, cover: 14, ixora: 15 } as const;
const LEAF = 18, BARK = 30;
const rnd = (seed: number) => { let q = (Math.abs(Math.round(seed * 7919.13)) % 2147483646) + 1; const f = () => ((q = (q * 16807) % 2147483647) / 2147483647); f(); f(); f(); return f; };

/** One card: foot at `p`, growing along `up`, `w` wide and `h` tall. */
export function card(m: Mesh, p: V3, up: V3, right: V3, w: number, h: number, cell: number, n: V3, c: RGB, flip = false, wide = 1) {
  const u0 = (cell % 4) / 4 + 0.002, u1 = u0 + wide / 4 - 0.004, v0 = Math.floor(cell / 4) / 4 + 0.002, v1 = v0 + 0.246, a = flip ? u1 : u0, b = flip ? u0 : u1, R = mul(right, w / 2), U = mul(up, h);
  const A = sub(p, R), B = add(p, R), C = add(B, U), D = add(A, U), put = (q: V3, u: number, v: number) => { m.uv = [u, v]; m.v(q, n, c, LEAF); };
  put(A, a, v1); put(B, b, v1); put(C, b, v0); put(A, a, v1); put(C, b, v0); put(D, a, v0); m.uv = [0, 0];
}
/** Bent, tapering limb with bark running along it. */
function limb(m: Mesh, a: V3, k: V3, b: V3, r0: number, r1: number, seg: number, sides: number, col: RGB, flare = 0) {
  const at = (t: number): V3 => [0, 1, 2].map(i => (1 - t) * (1 - t) * a[i] + 2 * t * (1 - t) * k[i] + t * t * b[i]) as V3; const L = Math.hypot(...sub(b, a)); let prev: { p: V3; n: V3; u: number }[] | null = null, len = 0, last = a;
  for (let i = 0; i <= seg; i++) { const t = i / seg, p = at(t), d = norm(sub(at(Math.min(1, t + 0.02)), at(Math.max(0, t - 0.02)))), x = norm(cross(Math.abs(d[2]) > 0.95 ? [1, 0, 0] : [0, 0, 1], d)), y = cross(d, x), r = r0 + (r1 - r0) * Math.pow(t, 0.8) + flare * r0 * Math.exp(-t * L * 1.7); len += Math.hypot(...sub(p, last)); last = p;
    const ring = Array.from({ length: sides + 1 }, (_, s) => { const q = (s / sides) * 6.28318, f = 1 + (flare ? 0.16 * Math.exp(-t * L * 1.2) * Math.sin(q * 5 + 1) : 0), n = add(mul(x, Math.cos(q)), mul(y, Math.sin(q))); return { p: add(p, mul(n, r * f)), n, u: (s / sides) * Math.max(1, Math.round((r0 * 6.28) / 1.1)) }; });
    if (prev) for (let s = 0; s < sides; s++) { const v0 = -(len - Math.hypot(...sub(p, at((i - 1) / seg)))) / 1.5, v1 = -len / 1.5, P = (q: any, v: number) => { m.uv = [q.u, v]; m.v(q.p, q.n, col, BARK); }; P(prev[s], v0); P(prev[s + 1], v0); P(ring[s + 1], v1); P(prev[s], v0); P(ring[s + 1], v1); P(ring[s], v1); } prev = ring; }
  m.uv = [0, 0];
}

export interface TreeSpec { h: number; trunk: number; bole: number; R: number; cells: number[]; lobes: number; size: number; bark: RGB; tint: RGB; flat?: number; bloom?: number; lean?: number }
export function tree(m: Mesh, X: number, Y: number, s: TreeSpec, seed: number, near = true, z0 = 0, dim = false) {
  if (dim) s = { ...s, lobes: Math.round(s.lobes * 0.45), size: s.size * 1.35 };
  const R = rnd(seed + s.h), bole = s.h * s.bole, ch = s.h - bole * 0.82, C: V3 = [X + (s.lean || 0) * s.h * (R() - 0.5), Y + (s.lean || 0) * s.h * (R() - 0.5), z0 + bole * 0.82 + ch * 0.5], sides = near ? 9 : 5;
  const fork: V3 = [X + (C[0] - X) * 0.5, Y + (C[1] - Y) * 0.5, z0 + bole]; limb(m, [X, Y, z0 - 0.15], [X + (R() - 0.5) * s.trunk * 2, Y + (R() - 0.5) * s.trunk * 2, z0 + bole * 0.55], fork, s.trunk, s.trunk * 0.7, near ? 7 : dim ? 1 : 2, dim ? 3 : sides, s.bark, 0.38);
  const lobes: { p: V3; q: number; d: V3 }[] = [], n = s.lobes, turn = R() * 6.28;
  for (let i = 0; i < n; i++) { const z = 1 - (1.42 * (i + 0.5)) / n, k = Math.sqrt(Math.max(0, 1 - z * z)), a = turn + i * 2.39996 + (R() - 0.5) * 0.5, f = 0.58 + 0.30 * R(), d: V3 = [Math.cos(a) * k, Math.sin(a) * k, z]; lobes.push({ d, p: [C[0] + d[0] * s.R * f, C[1] + d[1] * s.R * f, C[2] + d[2] * ch * 0.5 * f * (s.flat || 1)], q: s.R * (0.31 + 0.15 * R()) }); }
  // A few main limbs leave the trunk at different heights; the smaller branches grow from those.
  const inner = s.trunk * 0.62, nm = lobes.length > 15 ? 5 : lobes.length > 11 ? 4 : 3, mains = Array.from({ length: nm }, (_, j) => { const a = turn + (j / nm) * 6.28318 + (R() - 0.5) * 0.7, k = 0.40 + 0.22 * R(), z = z0 + bole * (0.74 + (0.26 * j) / nm), A: V3 = [X + (fork[0] - X) * 0.8, Y + (fork[1] - Y) * 0.8, z], B: V3 = [C[0] + Math.cos(a) * s.R * k, C[1] + Math.sin(a) * s.R * k, C[2] + ch * (0.02 + 0.16 * R())], K: V3 = [A[0] + (B[0] - A[0]) * 0.62, A[1] + (B[1] - A[1]) * 0.62, A[2] + (B[2] - A[2]) * 0.36]; return { a, A, B, K, r: inner * (0.75 + 0.35 * R()) }; });
  if (!dim) { mains.push({ a: 99, A: fork, B: [C[0], C[1], C[2] + ch * 0.22], K: [(fork[0] + C[0]) / 2 + 0.3 * (R() - 0.5), (fork[1] + C[1]) / 2, C[2] - ch * 0.12], r: inner * 0.8 });
    for (const q of mains) limb(m, q.A, q.K, q.B, q.r, q.r * 0.42, near ? 6 : 2, near ? 7 : 3, s.bark, near ? 0.15 : 0);
    for (const { p, q, d } of lobes) { const la = Math.atan2(d[1], d[0]); let best = mains[mains.length - 1]; if (d[2] < 0.82) for (const o of mains) if (o.a < 90 && Math.abs(Math.sin((o.a - la) / 2)) < Math.abs(Math.sin((best.a > 90 ? la + 3.14 : best.a) / 2 - la / 2))) best = o; const t = 0.42 + 0.5 * R(), at = [0, 1, 2].map(i => (1 - t) * (1 - t) * best.A[i] + 2 * t * (1 - t) * best.K[i] + t * t * best.B[i]) as V3, mid: V3 = [at[0] + (p[0] - at[0]) * 0.5 + (R() - 0.5) * 0.4, at[1] + (p[1] - at[1]) * 0.5 + (R() - 0.5) * 0.4, at[2] + (p[2] - at[2]) * 0.62];
      limb(m, at, mid, p, best.r * (0.52 - 0.18 * t), 0.03, near ? 4 : 1, near ? 5 : 3, s.bark); if (near) for (let i = 0; i < 3; i++) { const a = R() * 6.28, e: V3 = [p[0] + Math.cos(a) * q * 0.8, p[1] + Math.sin(a) * q * 0.8, p[2] + q * (0.05 + 0.5 * R())]; limb(m, mid, [(mid[0] + e[0]) / 2, (mid[1] + e[1]) / 2, (mid[2] + e[2]) / 2 + 0.25], e, inner * 0.13, 0.018, 3, 4, s.bark); } } }
  const per = near ? 50 : dim ? 8 : 12, big = near ? 0.86 : 1.55;
  for (const { p, q, d } of lobes) for (let i = 0; i < per; i++) {
    const z = 1 - (1.72 * (i + R() * 0.9)) / per, k = Math.sqrt(Math.max(0, 1 - z * z)), a = i * 2.39996 + R() * 0.8, o: V3 = [Math.cos(a) * k, Math.sin(a) * k, z], f = 0.35 + 0.62 * Math.sqrt(R()), b: V3 = [p[0] + o[0] * q * f, p[1] + o[1] * q * f, p[2] + o[2] * q * f * 0.8];
    const up = norm([o[0] + d[0] * 0.35 + (R() - 0.5) * 0.9, o[1] + d[1] * 0.35 + (R() - 0.5) * 0.9, o[2] * 0.8 + 0.22 + (R() - 0.5) * 0.6]), rt = norm(cross(up, [R() - 0.5, R() - 0.5, R() - 0.5 + 0.01])), w = s.size * big * (0.8 + 0.45 * R());
    const g = norm([(b[0] - C[0]) / s.R + o[0] * 0.45, (b[1] - C[1]) / s.R + o[1] * 0.45, (b[2] - C[2]) / (ch * 0.5) + o[2] * 0.45 + 0.15]), out = Math.min(1, Math.hypot((b[0] - C[0]) / s.R, (b[1] - C[1]) / s.R, (b[2] - C[2]) / (ch * 0.5))), t = (0.58 + 0.56 * out * out) * (0.86 + 0.16 * z) * (0.88 + 0.24 * R());
    const cell = s.bloom !== undefined && z > 0.25 && R() < 0.3 ? s.bloom : s.cells[Math.floor(R() * s.cells.length)]; card(m, sub(b, mul(up, w * 0.35)), up, rt, w, w, cell, g, [s.tint[0] * t, s.tint[1] * t, s.tint[2] * t], R() < 0.5); }
}

/** Palm with a ringed trunk and arching, folded fronds. */
export function palmTree(m: Mesh, x: number, y: number, h: number, seed: number, near = true, royal = true, z0 = 0, dim = false) {
  const R = rnd(seed + 3.7), bend = royal ? 0.12 : 0.9, a0 = R() * 6.28, top: V3 = [x + Math.cos(a0) * bend, y + Math.sin(a0) * bend, z0 + h], g: RGB = royal ? [0.62, 0.59, 0.54] : [0.5, 0.44, 0.37], r = royal ? 0.24 : 0.17; const rings = near ? Math.round(h / 0.42) : dim ? 1 : 3, at = (t: number): V3 => [x + (top[0] - x) * t * t, y + (top[1] - y) * t * t, z0 + h * t];
  for (let i = 0; i < rings; i++) { const t = i / rings, p = at(t), q = at((i + 1) / rings), rr = (royal ? r * (0.88 + 0.32 * Math.sin(Math.PI * (0.18 + t * 0.62))) : r * (1.15 - 0.4 * t)) * (1 + (i === 0 ? 0.25 : 0)), sides = near ? 10 : 5, tone = 0.86 + 0.24 * R();
    for (let s = 0; s < sides; s++) { const b0 = (s / sides) * 6.28318, b1 = ((s + 1) / sides) * 6.28318, n0: V3 = [Math.cos(b0), Math.sin(b0), 0], n1: V3 = [Math.cos(b1), Math.sin(b1), 0], e = 1.045, P = (c: V3, n: V3, k: number, v: number) => { m.uv = [Math.atan2(n[1], n[0]) * 0.32, v]; m.v([c[0] + n[0] * rr * k, c[1] + n[1] * rr * k, c[2]], n, [g[0] * tone * (k > 1 ? 1.06 : 0.86), g[1] * tone * (k > 1 ? 1.06 : 0.86), g[2] * tone * (k > 1 ? 1.06 : 0.86)], 31); }; P(p, n0, 1, 0); P(p, n1, 1, 0); P(q, n1, e, 1); P(p, n0, 1, 0); P(q, n1, e, 1); P(q, n0, e, 1); } } m.uv = [0, 0];
  const shaft = royal ? 1.25 : 0.25; if (royal) limb(m, top, [top[0], top[1], top[2] + shaft * 0.5], [top[0], top[1], top[2] + shaft], r * 0.92, r * 0.5, 3, near ? 9 : 5, [0.42, 0.56, 0.25]);
  const c: V3 = [top[0], top[1], top[2] + shaft], n = near ? (royal ? 19 : 23) : dim ? 8 : 12, seg = near ? 8 : dim ? 2 : 4;
  for (let i = 0; i < n; i++) { const a = i * 2.39996 + R() * 0.3, tier = i / (n - 1), L = (royal ? 3.5 : 3.7) * (0.9 + 0.2 * R()), lift = 1.35 - (royal ? 1.65 : 2.1) * tier, d: V3 = [Math.cos(a), Math.sin(a), 0], s: V3 = [-d[1], d[0], 0], W = L * 0.235, dry = tier > 0.93 ? 1 : 0, tilt = (R() - 0.5) * 0.7;
    const pt = (t: number): V3 => { const q = L * t; return [c[0] + d[0] * q * (1 - 0.16 * t - 0.08 * Math.max(0, lift)), c[1] + d[1] * q * (1 - 0.16 * t - 0.08 * Math.max(0, lift)), c[2] + L * (lift * 0.72 * t - 0.88 * t * t)]; };
    for (let k = 0; k < seg; k++) { const t0 = k / seg, t1 = (k + 1) / seg, p = pt(t0), q = pt(t1), al = norm(sub(q, p)), nn = norm(cross(al, s)), up: V3 = nn[2] < 0 ? mul(nn, -1) : nn, sh = (0.72 + 0.42 * t0) * (1 - 0.22 * tier) * (dry ? 0.8 : 1), col: RGB = dry ? [2.1 * sh, 1.25 * sh, 0.9 * sh] : [sh, sh * 1.02, sh * 0.95];
      for (const e of [-1, 1]) { const o = (b: V3): V3 => [b[0] + s[0] * e * W * 0.88 - up[0] * W * (0.42 + tilt * e * 0.4), b[1] + s[1] * e * W * 0.88 - up[1] * W * (0.42 + tilt * e * 0.4), b[2] - up[2] * W * (0.42 + tilt * e * 0.4)], N = norm([up[0] * 0.8 + s[0] * e * 0.45, up[1] * 0.8 + s[1] * e * 0.45, up[2] * 0.8 + 0.25]), U = (t: number) => 0.004 + t * 0.494, vm = 0.625, ve = e > 0 ? 0.503 : 0.747, put = (b: V3, u: number, v: number) => { m.uv = [u, v]; m.v(b, N, col, LEAF); };
        put(p, U(t0), vm); put(q, U(t1), vm); put(o(q), U(t1), ve); put(p, U(t0), vm); put(o(q), U(t1), ve); put(o(p), U(t0), ve); } } } m.uv = [0, 0];
}

/** Shrub or clump: sprays fanning out from one foot. */
export function bush(m: Mesh, x: number, y: number, z: number, r: number, cells: number[], seed: number, o: { n?: number; h?: number; spread?: number; tint?: RGB } = {}) {
  const R = rnd(seed + x * 1.7 + y * 2.9), n = o.n ?? 15, H = o.h ?? 1, sp = o.spread ?? 1.15, T = o.tint || [1, 1, 1];
  for (let i = 0; i < n; i++) { const a = i * 2.39996 + R() * 0.7, t = sp * Math.sqrt((i + 0.6) / n), up: V3 = [Math.cos(a) * Math.sin(t), Math.sin(a) * Math.sin(t), Math.cos(t)], rt = norm(cross(up, [R() - 0.5, R() - 0.5, 0.6 * (R() - 0.5)])), s = r * (1.0 + 0.35 * R()), k = 0.78 + 0.34 * R(), f = 0.12 * r;
    card(m, [x + up[0] * f, y + up[1] * f, z - 0.05], up, rt, s * 1.12, s * H * (0.92 + 0.2 * R()), cells[Math.floor(R() * cells.length)], norm([up[0] * 0.8, up[1] * 0.8, up[2] * 0.5 + 0.5]), [T[0] * k, T[1] * k, T[2] * k], R() < 0.5); }
}
/** Upright clumps: tall grass, blue spikes, ground cover. */
export function clump(m: Mesh, x: number, y: number, z: number, w: number, h: number, cell: number, seed: number, n = 3, tint: RGB = [1, 1, 1]) {
  const R = rnd(seed + x * 3.1 + y * 1.3), a = R() * 3.14; for (let i = 0; i < n; i++) { const b = a + (i * 3.14159) / n, k = 0.82 + 0.3 * R(), up = norm([(R() - 0.5) * 0.3, (R() - 0.5) * 0.3, 1]); card(m, [x + (R() - 0.5) * w * 0.2, y + (R() - 0.5) * w * 0.2, z - 0.04], up, [Math.cos(b), Math.sin(b), 0], w * (0.9 + 0.2 * R()), h * (0.88 + 0.24 * R()), cell, norm([Math.sin(b) * 0.2, -Math.cos(b) * 0.2, 1]), [tint[0] * k, tint[1] * k, tint[2] * k], R() < 0.5); }
}
/** Foliage round a ball or box shape: hedges and clipped bushes. */
export function ball(m: Mesh, c: V3, r: number, col: RGB, seed: number, sx: number, sz: number, fine = 1) {
  const R = rnd(seed * 3.3 + c[0] + c[1] * 1.9), [a, g, b] = col, pink = b > g * 1.05 && a > g, warm = a > g * 1.12 && !pink, gold = !warm && !pink && a > g * 0.95 && b < g * 0.6; const cell = pink ? CELL.bougain : warm ? (seed % 2 ? CELL.croton : CELL.ixora) : gold ? CELL.croton : [CELL.broad, CELL.light, CELL.broad][Math.abs(Math.floor(seed)) % 3];
  const k = pink || warm || gold ? 1 : Math.max(0.62, Math.min(1.6, (a + g * 2) / 0.86)), n = Math.round(Math.min(56, 14 + 30 * r)), s = (r * 0.70 + 0.20) * fine;
  for (let i = 0; i < n; i++) { const z = 1 - (1.7 * (i + 0.5)) / n, q = Math.sqrt(Math.max(0, 1 - z * z)), t = i * 2.39996 + seed, d: V3 = [Math.cos(t) * q, Math.sin(t) * q, z], up = norm([d[0] + (R() - 0.5) * 0.7, d[1] + (R() - 0.5) * 0.7, d[2] + (R() - 0.5) * 0.7 + 0.15]), rt = norm(cross(up, [R() - 0.5, R() - 0.5, R() - 0.5 + 0.01])), f = r * (0.50 + 0.14 * R()), sh = k * (0.66 + 0.30 * (0.5 + 0.5 * z)) * (0.86 + 0.28 * R());
    card(m, [c[0] + d[0] * f * sx, c[1] + d[1] * f * sx, c[2] + d[2] * f * sz], up, rt, s, s * 0.95, cell, norm([d[0], d[1], d[2] + 0.35]), pink ? [sh * 0.55, sh * 0.85, sh * 0.5] : [sh, sh, sh], R() < 0.5); }
}

type Fit = 'mango' | 'neem' | 'khaya' | 'pelto' | 'sass' | 'rain' | 'mille' | 'cork' | 'broad' | 'frangi';
export const SPECS: Record<Fit, TreeSpec> = {
  khaya: { h: 26.7, trunk: 0.5, bole: 0.34, R: 8.0, cells: [0, 0, 1], lobes: 19, size: 2.5, bark: [0.58, 0.52, 0.45], tint: [0.98, 1.0, 0.92], lean: 0.03 },
  pelto: { h: 17, trunk: 0.39, bole: 0.3, R: 6.6, cells: [2, 2, 1], lobes: 16, size: 2.0, bark: [0.6, 0.55, 0.47], tint: [1.12, 1.08, 0.9], flat: 0.9, bloom: 7, lean: 0.05 },
  sass: { h: 18, trunk: 0.39, bole: 0.28, R: 6.2, cells: [0, 1, 0], lobes: 17, size: 2.0, bark: [0.45, 0.38, 0.31], tint: [0.92, 0.98, 0.9], lean: 0.05 },
  rain: { h: 15.7, trunk: 0.47, bole: 0.27, R: 10.2, cells: [2, 2, 3], lobes: 22, size: 2.3, bark: [0.5, 0.43, 0.36], tint: [1.1, 1.08, 0.95], flat: 0.62, lean: 0.03 },
  mille: { h: 15.3, trunk: 0.26, bole: 0.27, R: 4.3, cells: [3, 1, 3], lobes: 13, size: 1.7, bark: [0.62, 0.57, 0.49], tint: [1.05, 1.05, 0.95], lean: 0.06 },
  cork: { h: 18.3, trunk: 0.25, bole: 0.24, R: 2.9, cells: [2, 1, 1], lobes: 14, size: 1.6, bark: [0.66, 0.6, 0.5], tint: [0.95, 1.0, 0.92], lean: 0.02 },
  mango: { h: 9.5, trunk: 0.36, bole: 0.17, R: 5.0, cells: [0, 1, 0], lobes: 20, size: 1.55, bark: [0.45, 0.4, 0.35], tint: [0.7, 0.78, 0.68], lean: 0.02 }, // dense, dark, low dome
  neem: { h: 12, trunk: 0.25, bole: 0.3, R: 5.0, cells: [2, 3, 2], lobes: 12, size: 1.7, bark: [0.55, 0.5, 0.44], tint: [1.12, 1.12, 0.95], lean: 0.16 }, // open and leggy
  broad: { h: 10, trunk: 0.27, bole: 0.27, R: 5.4, cells: [1, 0, 3], lobes: 13, size: 1.7, bark: [0.55, 0.48, 0.41], tint: [1.0, 1.02, 0.92], lean: 0.08 },
  frangi: { h: 4.6, trunk: 0.13, bole: 0.26, R: 2.3, cells: [6], lobes: 10, size: 1.35, bark: [0.72, 0.68, 0.6], tint: [1.05, 1.05, 1], flat: 0.8, lean: 0.12 },
};

/** Weeping ashoka: a tall narrow column of hanging leaves. */
export function ashoka(m: Mesh, x: number, y: number, h: number, seed: number, near = true) {
  const R = rnd(seed + 9.1), n = near ? 150 : 34, k = near ? 1 : 1.9; limb(m, [x, y, -0.1], [x, y, h * 0.5], [x, y, h * 0.96], 0.11, 0.03, near ? 4 : 1, near ? 7 : 3, [0.55, 0.5, 0.43]);
  for (let i = 0; i < n; i++) { const t = (i + R()) / n, z = 0.7 + (h - 0.7) * t, r = (0.75 * Math.pow(1 - t, 0.55) + 0.08) * (0.55 + 0.5 * R()), a = i * 2.39996, d: V3 = [Math.cos(a), Math.sin(a), 0], up = norm([d[0] * 0.5, d[1] * 0.5, -1]), s = 0.72 * k * (0.8 + 0.4 * R()) * (1 - 0.35 * t), c = (0.72 + 0.4 * R()) * (0.75 + 0.35 * t); card(m, [x + d[0] * r * 0.7, y + d[1] * r * 0.7, z + s * 0.5], up, norm([-d[1], d[0], (R() - 0.5) * 0.5]), s * 0.8, s, R() < 0.7 ? CELL.light : CELL.mahogany, norm([d[0], d[1], 0.45]), [c, c * 1.03, c * 0.8], R() < 0.5); }
}
/** Norfolk pine: flat tiers of feathery branches round a straight stem. */
export function pine(m: Mesh, x: number, y: number, h: number, seed: number, near = true) {
  const R = rnd(seed + 4.3), tiers = near ? Math.round(h / 0.62) : Math.round(h / 1.2); limb(m, [x, y, -0.1], [x, y, h * 0.5], [x, y, h], 0.13, 0.02, near ? 4 : 1, near ? 7 : 3, [0.42, 0.35, 0.29]);
  for (let i = 0; i < tiers; i++) { const t = i / tiers, z = h * (0.12 + 0.87 * t), L = h * 0.27 * Math.pow(1 - t, 0.75) + 0.15, n = near ? 7 : 5, a0 = R() * 6; for (let j = 0; j < n; j++) { const a = a0 + (j / n) * 6.28318, d: V3 = [Math.cos(a), Math.sin(a), 0], up = norm([d[0], d[1], 0.18 - 0.16 * (1 - t)]), c = 0.5 + 0.22 * R() + 0.15 * t; card(m, [x, y, z], up, [-d[1], d[0], 0], L * 0.52, L, CELL.feather, [d[0] * 0.35, d[1] * 0.35, 0.87], [c * 0.8, c, c * 0.85], R() < 0.5); } }
}

/** Bush clipped to a round: small sprays lying flat against the shape. */
export function round(m: Mesh, c: V3, r: number, seed: number, sx = 1.15, sz = 0.92) {
  const R = rnd(seed * 5.1 + c[0] * 1.3 + c[1] * 2.7), n = Math.round(150 * r); for (let i = 0; i < n; i++) { const z = 1 - (1.86 * (i + 0.5)) / n, q = Math.sqrt(Math.max(0, 1 - z * z)), t = i * 2.39996, d: V3 = [Math.cos(t) * q, Math.sin(t) * q, z], rt = norm(cross(d, [R() - 0.5, R() - 0.5, R() - 0.4])), up = norm(add(cross(rt, d), mul(d, 0.22 + 0.3 * R()))), s = 0.40 * (0.85 + 0.35 * R()), k = (0.72 + 0.4 * (0.5 + 0.5 * z)) * (0.88 + 0.24 * R()), p: V3 = [c[0] + d[0] * r * 0.9 * sx, c[1] + d[1] * r * 0.9 * sx, c[2] + d[2] * r * 0.9 * sz];
    card(m, sub(p, mul(up, s * 0.45)), up, rt, s, s, R() < 0.6 ? CELL.light : CELL.broad, norm([d[0], d[1], d[2] + 0.3]), [k, k * 1.02, k * 0.9], R() < 0.5); }
}
