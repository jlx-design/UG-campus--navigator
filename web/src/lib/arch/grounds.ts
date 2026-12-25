// Grounds around every campus building in walking mode: planted beds, paths with stone edges, garden walls with copings
// and gate piers, benches, lamps and planters, plus the plain concrete apron round the walls. Positions follow the mapped
// outline and keep clear of roads and other buildings; the planting itself is representative, not surveyed.
import { Mesh, P2, RGB, V3 } from './mesh';
import { CELL, SPECS, ball, bush, clump, palmTree, tree } from './flora';
import { bin, lantern, lathe } from './terraces';

export type On = (s: number, d: number) => P2;
export const WALL: RGB = [0.62, 0.49, 0.35], CAP: RGB = [0.8, 0.76, 0.68], SOIL: RGB = [0.3, 0.2, 0.13], WALK: RGB = [0.76, 0.69, 0.59], BAND: RGB = [0.56, 0.47, 0.4];
const PLANTS = [[CELL.ixora, CELL.light, CELL.croton], [CELL.hibiscus, CELL.broad, CELL.ixora], [CELL.croton, CELL.broad, CELL.bougain], [CELL.light, CELL.hibiscus, CELL.ixora]];

export function kitOn(m: Mesh, at: On, seed: number) {
  let q = (Math.abs(Math.round(seed * 7919 + 31)) % 2147483000) + 7; const R = () => ((q = (q * 16807) % 2147483647) / 2147483647); R(); R();
  const o = at(0, 0), e = at(1, 0), f = at(0, 1), flip = (e[0] - o[0]) * (f[1] - o[1]) - (e[1] - o[1]) * (f[0] - o[0]) < 0, pal = PLANTS[Math.abs(Math.round(seed)) % PLANTS.length];
  const tone = (c: RGB, k = 0.14): RGB => { const t = 1 - k / 2 + k * R(); return [c[0] * t, c[1] * t, c[2] * t]; }, P = (s: number, d: number, z: number): V3 => { const p = at(s, d); return [p[0], p[1], z]; };
  const quad = (a: V3, b: V3, c: V3, d: V3, col: RGB, mat: number) => (flip ? m.quad(d, c, b, a, col, mat) : m.quad(a, b, c, d, col, mat));
  const flat = (s0: number, s1: number, d0: number, d1: number, z: number, c: RGB, mat: number) => { if (s0 > s1) [s0, s1] = [s1, s0]; quad(P(s0, d0, z), P(s1, d0, z), P(s1, d1, z), P(s0, d1, z), c, mat); };
  const box = (s0: number, s1: number, d0: number, d1: number, z0: number, z1: number, c: RGB, mat = 31) => { if (s0 > s1) [s0, s1] = [s1, s0]; flat(s0, s1, d0, d1, z1, c, mat); quad(P(s0, d0, z0), P(s1, d0, z0), P(s1, d0, z1), P(s0, d0, z1), c, mat); quad(P(s1, d1, z0), P(s0, d1, z0), P(s0, d1, z1), P(s1, d1, z1), c, mat); quad(P(s0, d1, z0), P(s0, d0, z0), P(s0, d0, z1), P(s0, d1, z1), c, mat); quad(P(s1, d0, z0), P(s1, d1, z0), P(s1, d1, z1), P(s1, d0, z1), c, mat); };
  const cope = (s0: number, s1: number, d0: number, d1: number, z: number, th = 0.08) => { if (s0 > s1) [s0, s1] = [s1, s0]; const long = s1 - s0 > d1 - d0, L = long ? s1 - s0 : d1 - d0, n = Math.max(1, Math.round(L / 1.2)); for (let i = 0; i < n; i++) { const a = (L * i) / n + 0.005, b = (L * (i + 1)) / n - 0.005; if (long) box(s0 + a, s0 + b, d0, d1, z, z + th, tone(CAP)); else box(s0, s1, d0 + a, d0 + b, z, z + th, tone(CAP)); } };
  const pier = (s: number, d: number, h: number, r = 0.3) => { box(s - r, s + r, d - r, d + r, 0, h, WALL, 28); box(s - r - 0.05, s + r + 0.05, d - r - 0.05, d + r + 0.05, h, h + 0.05, tone(CAP)); box(s - r - 0.1, s + r + 0.1, d - r - 0.1, d + r + 0.1, h + 0.05, h + 0.13, tone(CAP)); };
  const lamp = (s: number, d: number, z = 0, h = 3.2) => { const p = at(s, d); lantern(m, p[0], p[1], z, h); };
  const low = (s: number, d: number, z: number) => { const p = at(s, d); clump(m, p[0], p[1], z, 0.8, 0.36, CELL.cover, R() * 90, 2); };
  const mid = (s: number, d: number, z: number, k: number, r = 0.58) => { const p = at(s, d), c = pal[Math.abs(k) % 3]; bush(m, p[0], p[1], z, r * (0.85 + 0.35 * R()), [c], R() * 90, { n: 10, h: 0.95, spread: 1.05, tint: c === CELL.bougain ? [0.54, 0.85, 0.5] : undefined }); };
  const tall = (s: number, d: number, z: number, k: number) => { const p = at(s, d), j = Math.abs(k) % 4; if (j === 0) clump(m, p[0], p[1], z, 0.95, 1.1, CELL.grass, R() * 90, 3); else if (j === 1) clump(m, p[0], p[1], z, 0.72, 0.92, CELL.blue, R() * 90, 3); else clump(m, p[0], p[1], z, 1.3, 1.02, j === 2 ? CELL.cycad : CELL.fan, R() * 90, 3); };
  /** Bed from d0 (back) to d1 (front): tall plants behind, flowering shrubs in drifts, ground cover at the edge. */
  const bed = (s0: number, s1: number, d0: number, d1: number, z = 0.03, thick = 1) => { if (s0 > s1) [s0, s1] = [s1, s0]; if (s1 - s0 < 0.8) return; const w = d1 - d0, g = Math.abs(w), n = Math.max(1, Math.round((s1 - s0) / 1.1)), ph = R() * 6, edge = (s: number) => d1 - Math.sign(w) * 0.16 * (1 + Math.sin(s * 1.3 + ph)) * Math.min(1, g);
    for (let i = 0; i < n; i++) { const a = s0 + ((s1 - s0) * i) / n, b = s0 + ((s1 - s0) * (i + 1)) / n; if (w > 0) quad(P(a, d0, z), P(b, d0, z), P(b, edge(b), z), P(a, edge(a), z), SOIL, 8); else quad(P(a, edge(a), z), P(b, edge(b), z), P(b, d0, z), P(a, d0, z), SOIL, 8); }
    const D = (s: number, k: number) => Math.floor(s / (2.8 + 0.7 * Math.sin(ph + k)) + ph * 2.1 + k * 1.7 + 50); for (let s = s0 + 0.3; s < s1 - 0.1; s += (0.55 + 0.35 * R()) / thick) low(s, edge(s) - Math.sign(w) * (0.12 + 0.14 * R()), z); for (let s = s0 + 0.45; s < s1 - 0.25; s += (0.8 + 0.45 * R()) / thick) mid(s, d0 + w * (0.46 + 0.14 * R()), z, D(s, 0)); if (g > 1.1) for (let s = s0 + 0.6; s < s1 - 0.4; s += (1.0 + 1.3 * R()) / thick) tall(s, d0 + w * (0.17 + 0.08 * R()), z, D(s, 1)); };
  const clipped = (s0: number, d0: number, s1: number, d1: number, r = 0.34, z = 0) => { const L = Math.hypot(s1 - s0, d1 - d0), n = Math.max(1, Math.round(L / 0.6)); for (let i = 0; i <= n; i++) { const p = at(s0 + ((s1 - s0) * i) / n, d0 + ((d1 - d0) * i) / n); ball(m, [p[0], p[1], z + r * 0.8], r, [0.26, 0.4, 0.16], i % 2, 1, 0.95); } box(Math.min(s0, s1) - r * 0.5, Math.max(s0, s1) + r * 0.5, Math.min(d0, d1) - r * 0.5, Math.max(d0, d1) + r * 0.5, z, z + r * 1.2, [0.06, 0.09, 0.035], 7); };
  const bench = (s: number, d: number, z = 0) => { box(s - 0.24, s + 0.24, d - 0.95, d + 0.95, z + 0.36, z + 0.44, tone(CAP)); for (const o of [-0.68, 0.68]) box(s - 0.18, s + 0.18, d + o - 0.1, d + o + 0.1, z, z + 0.36, WALL, 28); };
  const planter = (s: number, d: number, z = 0.05, k = 1) => { const p = at(s, d); lathe(m, p, [[0.3 * k, z], [0.33 * k, z + 0.05], [0.28 * k, z + 0.1], [0.44 * k, z + 0.46 * k], [0.47 * k, z + 0.56 * k], [0.53 * k, z + 0.58 * k], [0.53 * k, z + 0.66 * k], [0.45 * k, z + 0.66 * k], [0.43 * k, z + 0.58 * k], [0, z + 0.58 * k]], CAP, 31, 18); ball(m, [p[0], p[1], z + 0.95 * k], 0.42 * k, [0.27, 0.42, 0.16], 1, 1, 1); };
  const grow = (s: number, d: number, k: 'frangi' | 'broad' | 'palm', h: number) => { const p = at(s, d); if (k === 'palm') return palmTree(m, p[0], p[1], h, R() * 900, true, true); const S = SPECS[k], t = h / S.h; tree(m, p[0], p[1], { ...S, h, trunk: S.trunk * t, R: S.R * t, size: S.size * (0.45 + 0.55 * t) }, R() * 900, true); };
  return { R, tone, flat, box, cope, pier, lamp, low, mid, tall, bed, clipped, bench, planter, grow };
}
type Kit = ReturnType<typeof kitOn>;
/** Longest clear stretches of a line of the plot, tested every metre. */
function runs(s0: number, s1: number, ok: (s: number) => boolean): [number, number][] { const out: [number, number][] = [], a = Math.min(s0, s1), b = Math.max(s0, s1); let from: number | null = null; for (let s = a; ; s += 1) { const S = Math.min(s, b), good = ok(S); if (good && from === null) from = S; if ((!good || S === b) && from !== null) { const e = good ? S : S - 1; if (e - from > 1.2) out.push([from, e]); from = null; } if (S === b) break; } return out; }

/** The front of a building. s = 0 is the middle of its entrance, d runs outwards from the wall. */
export function forecourt(m: Mesh, at: On, o: { left: number; right: number; half: number; depth: number; seed: number; block?: boolean; /** How far the entrance block stands forward. */ out?: number; free: (p: P2, r: number) => boolean; bare?: boolean; /** A garden wall with piers, lamps and planting: only where one has been seen. */ wall?: boolean }) {
  const k: Kit = kitOn(m, at, o.seed), ok = (s: number, d: number, r = 0) => o.free(at(s, d), r), pw = Math.min(o.half, 3.6), { depth } = o, po = o.out || 0;
  if (depth >= 2) { // paved apron before the arches, then a path with darker stone edges
    const ap = Math.min(3 + po, depth), hw = Math.min(o.half, po ? 7.6 : 9); if (!o.bare) { k.flat(-hw, hw, po + 0.36, ap, 0.05, WALK, 23); k.box(-hw, hw, po + 0.35, po + 0.8, 0, 0.09, k.tone(CAP)); if (depth > ap) k.flat(-pw, pw, ap, depth, 0.05, WALK, 23); }
    for (const e of [-1, 1]) { if (depth > ap) k.box(e * pw, e * (pw + 0.28), ap, depth, 0, 0.075, BAND); k.box(e * hw, e * (hw + 0.24), po + 0.36, ap, 0, 0.075, BAND); if (hw > pw + 0.5) k.box(e * (pw + 0.28), e * hw, ap, ap + 0.24, 0, 0.075, BAND); if (o.wall && depth > po + 3.4) k.planter(e * (pw + 0.75), ap + 0.85, 0.02, 1.05); }
  }
  for (const [e, end] of [[-1, o.left], [1, o.right]]) {
    // Bed under the windows, held by a low kerb.
    const d0 = o.block ? 1.25 : 0.15, d1 = d0 + (o.block ? 1.5 : 1.85), from = o.block ? 4.4 : o.half + 0.5; if (end - from > 1.5) for (const [a, b] of runs(e * from, e * (end - 0.4), s => ok(s, d1 + 0.3))) { k.box(a, b, d1, d1 + 0.16, 0, 0.2, k.tone(CAP)); k.box(a, a + 0.14, d0, d1, 0, 0.2, k.tone(CAP)); k.box(b - 0.14, b, d0, d1, 0, 0.2, k.tone(CAP)); k.bed(a + 0.14, b - 0.14, d0, d1, 0.13); }
    if (depth < 8) continue;
    // Garden wall at the front with gate piers and lamps, planted on its inner side.
    const w = depth - 0.8, far = Math.max(end, 12), wall = !o.wall ? [] : runs(e * (pw + 0.75), e * far, s => ok(s, w, 0.4)); for (const [a, b] of wall) { k.box(a, b, w - 0.2, w + 0.2, 0, 0.62, WALL, 28); k.cope(a - 0.04, b + 0.04, w - 0.27, w + 0.27, 0.62); k.bed(a + 0.3, b - 0.2, w - 0.25, w - 1.75, 0.03, 0.9); const n = Math.round((b - a) / 7); for (let i = 1; i < n; i++) k.pier(a + ((b - a) * i) / n, w, 0.78, 0.27); k.pier(e > 0 ? b : a, w, 0.78, 0.27); }
    if (o.wall && ok(e * (pw + 0.7), w, 0.4)) { k.pier(e * (pw + 0.7), w, 1.25, 0.34); k.lamp(e * (pw + 0.7), w, 1.38, 1.7); }
    if (o.wall && depth >= 9) { const c0 = 4.9 + po, c1 = w - 2.2; if (c1 - c0 > 1.5) k.clipped(e * (pw + 0.72), c0, e * (pw + 0.72), c1, 0.3); }
    const mids = e * (pw + Math.min(6.2, (far - pw) * 0.42)), md = 2 + (w - 2) * 0.48; if (ok(mids, md, 2)) k.grow(mids, md, (['frangi', 'broad', 'palm', 'frangi'] as const)[(o.seed + (e > 0 ? 1 : 0)) & 3], [5, 7.5, 7, 4.6][(o.seed + (e > 0 ? 1 : 0)) & 3]);
    if (far > 17 && ok(e * (far - 2.5), md, 2.4)) k.grow(e * (far - 2.5), md - 0.6, o.seed % 2 ? 'broad' : 'palm', o.seed % 2 ? 8.4 : 8);
    if (e > 0 && depth >= 6 && ok(pw + 0.75, 3.4 + po, 0)) { const p = at(-(pw + 0.8), Math.min(depth - 1.8, 5.6 + po)); bin(m, p[0], p[1]); }
    if (o.wall && depth >= 11 && ok(e * (pw + 2), md, 0)) k.bench(e * (pw + 1.75), md + 2.2 > w - 2.4 ? md : md + 1.6);
  }
  return k;
}

/** The other sides: a concrete apron along the wall and loose groups of shrubs with gaps between them. */
export function skirt(m: Mesh, ring: P2[], front: number, seed: number, free: (p: P2, r: number) => boolean) {
  ring.forEach((a, i) => { const b = ring[(i + 1) % ring.length], L = Math.hypot(b[0] - a[0], b[1] - a[1]); if (L < 1.5) return; const u: P2 = [(b[0] - a[0]) / L, (b[1] - a[1]) / L], n: P2 = [u[1], -u[0]], at: On = (s, d) => [a[0] + u[0] * s + n[0] * d, a[1] + u[1] * s + n[1] * d];
    const k = kitOn(m, at, seed + i * 3.3); if (i === front) return; k.box(0, L, 0, 0.75, -0.02, 0.045, k.tone([0.66, 0.64, 0.6]), 31); if (L < 6) return;
    for (let s = 1.6 + 2 * k.R(); s < L - 1.6; s += 4.2 + 4.5 * k.R()) { const w = Math.min(1 + 1.6 * k.R(), L - 1.2 - s, s - 0.4); if (w < 0.7 || !free(at(s, 2.6), 0) || !free(at(s - w, 2.2), 0) || !free(at(s + w, 2.2), 0)) continue; k.bed(s - w, s + w, 0.8, 2.1 + 0.5 * k.R(), 0.03, 0.9); } });
}
