// Courtyard gardens of the old halls, in the manner of the owner's courtyard photo: a round pond in a paved ring,
// clipped bushes around it, straight walks to the four sides, lawn, an old tree. The outline is the mapped courtyard;
// what stands in it is representative, not surveyed.
import { statue } from './square';
import { CELL, round, bush as bush2, clump } from './flora';
import { Mesh, P2, RGB, V3 } from './mesh';
import { polygon, shadeTree, spiky } from './environment';

const dist = (p: P2, a: P2, b: P2) => { const dx = b[0] - a[0], dy = b[1] - a[1], t = Math.max(0, Math.min(1, ((p[0] - a[0]) * dx + (p[1] - a[1]) * dy) / (dx * dx + dy * dy || 1))); return Math.hypot(p[0] - a[0] - dx * t, p[1] - a[1] - dy * t); };
const within = (p: P2, r: P2[]) => { let c = false; for (let i = 0, j = r.length - 1; i < r.length; j = i++) { const a = r[i], b = r[j]; if ((a[1] > p[1]) !== (b[1] > p[1]) && p[0] < ((b[0] - a[0]) * (p[1] - a[1])) / (b[1] - a[1]) + a[0]) c = !c; } return c; };
/** The roomiest point of a courtyard and its distance to the nearest wall. */
export function heart(ring: P2[]): { p: P2; r: number } {
  const xs = ring.map(p => p[0]), ys = ring.map(p => p[1]), x0 = Math.min(...xs), x1 = Math.max(...xs), y0 = Math.min(...ys), y1 = Math.max(...ys); let best = { p: ring[0], r: 0 };
  for (let i = 1; i < 16; i++) for (let j = 1; j < 16; j++) { const p: P2 = [x0 + ((x1 - x0) * i) / 16, y0 + ((y1 - y0) * j) / 16]; if (!within(p, ring)) continue; let r = 1e9; ring.forEach((a, k) => { r = Math.min(r, dist(p, a, ring[(k + 1) % ring.length])); }); if (r > best.r + 0.05) best = { p, r }; }
  return best;
}
const PAVE: RGB = [0.72, 0.62, 0.52], KERB: RGB = [0.8, 0.68, 0.6], LAWN: RGB = [0.44, 0.56, 0.26];

const KINDS = [CELL.light, CELL.ixora, CELL.broad, CELL.hibiscus, CELL.light, CELL.croton];
export function hallGarden(m: Mesh, ring: P2[], old: boolean | 'statue', seed: number) {
  const r = ring.slice().reverse(), { p: c, r: room } = heart(ring); if (room < 2.5) return;
  let e = 0, best = 0; r.forEach((a, i) => { const b = r[(i + 1) % r.length], L = Math.hypot(b[0] - a[0], b[1] - a[1]); if (L > best) { best = L; e = i; } });
  const a = r[e], b = r[(e + 1) % r.length], u: P2 = [(b[0] - a[0]) / best, (b[1] - a[1]) / best], n: P2 = [-u[1], u[0]];
  const at = (s: number, d: number): P2 => [c[0] + u[0] * s + n[0] * d, c[1] + u[1] * s + n[1] * d];
  // One small group: a flowering or leafy shrub with ground cover and a taller accent, never two alike.
  const planted = (x: number, y: number, k: number) => { if (Math.abs(Math.round(k * 3 + x + y)) % 7 !== 0) { const r = 0.5 + 0.07 * Math.abs(Math.sin(k * 5 + x)), was = Mesh.leafy; Mesh.leafy = false; m.blob([x, y, r * 0.78], r * 0.74, [0.05, 0.085, 0.03], 0, k, 1.15, 0.92, 2); Mesh.leafy = was; round(m, [x, y, r * 0.8], r, k); return; } // round clipped bushes, as in the photograph of the hall garden
    const j = Math.abs(Math.sin(k * 12.9 + x * 3.1 + y * 1.7) * 43758.5) % 1, i = Math.floor(j * 97); polygon(m, Array.from({ length: 14 }, (_, q) => { const t = (q / 14) * 6.28318, w = 0.95 + 0.14 * Math.sin(t * 3 + k); return [x + Math.cos(t) * w, y + Math.sin(t) * w] as P2; }), 0.1, [0.3, 0.2, 0.13], 8); bush2(m, x, y, 0.08, 0.6 + 0.16 * j, [KINDS[i % 6]], k + seed, { n: 13, h: 0.95 }); for (let q = 0; q < 6; q++) { const t = q * 1.047 + j * 6; clump(m, x + Math.cos(t) * 0.72, y + Math.sin(t) * 0.72, 0.08, 0.7, 0.34, CELL.cover, k + q, 2); } if (i % 3 === 0) clump(m, x + 0.35, y + 0.3, 0.08, 0.8, 1.05, i % 2 ? CELL.grass : CELL.blue, k, 3); };
  polygon(m, r, 0.08, LAWN, 5);
  // A paved walk along the walls.
  r.forEach((p, i) => { const q = r[(i + 1) % r.length], L = Math.hypot(q[0] - p[0], q[1] - p[1]); if (L < 2) return; const v: P2 = [(q[0] - p[0]) / L, (q[1] - p[1]) / L], w: P2 = [-v[1], v[0]], d = Math.min(1.8, room * 0.3); polygon(m, [p, q, [q[0] + w[0] * d, q[1] + w[1] * d], [p[0] + w[0] * d, p[1] + w[1] * d]], 0.1 + 0.002 * (i % 4), PAVE, 23); });
  const bush = (x: number, y: number, k: number) => Mesh.sheet ? planted(x, y, k) : m.blob([x, y, 0.5], 0.62 + 0.1 * (k % 3), k % 4 ? [0.36, 0.47, 0.16] : [0.44, 0.52, 0.17], 7, k + seed, 1.05, 0.82, 1);
  if (!old || room < 8) { for (let i = 0; i < 6; i++) { const t = i * 1.047 + seed, d = room * 0.5; bush(c[0] + Math.cos(t) * d, c[1] + Math.sin(t) * d, i); } if (room > 7) shadeTree(m, c[0], c[1], Math.min(8, room * 0.8), seed); return; }
  const R = Math.min(4.6, room * 0.32), N = 36, circle = (q: number): P2[] => Array.from({ length: N }, (_, i) => [c[0] + Math.cos((i / N) * 6.28318) * q, c[1] + Math.sin((i / N) * 6.28318) * q]);
  // Walks from the pond to the four sides, stopping at the wall.
  for (const [ds, dn] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { let L = R; while (L < 70 && within(at(ds * (L + 0.5), dn * (L + 0.5)), r)) L += 0.5; const h = 1.1, A = at(ds * R - dn * h, dn * R + ds * h), B = at(ds * R + dn * h, dn * R - ds * h), C = at(ds * L + dn * h, dn * L - ds * h), D = at(ds * L - dn * h, dn * L + ds * h); polygon(m, [B, C, D, A], 0.112, PAVE, 23);
    for (const side of [-1, 1]) for (let s = R + 4.6; s < L - 3; s += 3.4) { const q = at(ds * s - dn * side * 2, dn * s + ds * side * 2); bush(q[0], q[1], Math.round(s * 3) + side); }
    if (L > R + 9) { const q = at(ds * (L - 4) - dn * 2.1, dn * (L - 4) + ds * 2.1); m.cylinder([q[0], q[1], 0], 0.075, 3.3, [0.68, 0.66, 0.62], 8); m.cylinder([q[0], q[1], 3.3], 0.16, 0.22, [0.9, 0.89, 0.84], 10); m.cylinder([q[0], q[1], 3.5], 0.46, 0.07, [0.6, 0.57, 0.53], 14); } }
  // Pond: stone paving ring, pink kerb, water, planted middle.
  polygon(m, circle(R + 1.7), 0.12, [0.62, 0.5, 0.42], 28);
  const wall = (q: number, h: number, t: number, col: RGB) => { const o = circle(q), i = circle(q - t); for (let k = 0; k < N; k++) { const j = (k + 1) % N, z = (p: P2, h: number): V3 => [p[0], p[1], h]; m.quad(z(o[k], 0.1), z(o[j], 0.1), z(o[j], h), z(o[k], h), col, 0); m.quad(z(i[j], 0.1), z(i[k], 0.1), z(i[k], h), z(i[j], h), col, 0); m.quad(z(o[k], h), z(o[j], h), z(i[j], h), z(i[k], h), col, 0); } };
  wall(R, 0.46, 0.4, KERB); polygon(m, circle(R - 0.4), 0.26, [0.36, 0.46, 0.34], 27);
  const hub = Math.min(1.3, R * 0.32); wall(hub, 0.72, 0.25, [0.8, 0.79, 0.74]); polygon(m, circle(hub - 0.25), 0.66, [0.24, 0.19, 0.16], 8);
  if (old === 'statue') { wall(hub, 1.05, hub, [0.46, 0.44, 0.4]); polygon(m, circle(hub), 1.05, [0.5, 0.48, 0.43], 0); statue(m, c[0] - 0.45, c[1] - 0.2, 1.05, { o: c, u, n }, 0, [0.13, 0.105, 0.085]); statue(m, c[0] + 0.45, c[1] + 0.15, 1.05, { o: c, u, n }, 1, [0.13, 0.105, 0.085]); } // the pair of bronze figures in the photo
  const z0 = m.data.length; spiky(m, c[0], c[1], 1.6, seed, [0.32, 0.46, 0.2]); spiky(m, c[0] + 0.4, c[1] - 0.3, 1.1, seed + 3, [0.4, 0.5, 0.22]); for (let k = z0 + 2; k < m.data.length; k += 12) m.data[k] += 0.6;
  for (let i = 0; i < 12; i++) { const t = (i + 0.5) * 0.5236, q = R + 3; bush(c[0] + u[0] * Math.cos(t) * q + n[0] * Math.sin(t) * q, c[1] + u[1] * Math.cos(t) * q + n[1] * Math.sin(t) * q, i); }
  // One old tree towards a corner, where there is room.
  let far = { p: c, d: 0 }; for (const s of [-1, 1]) for (const d of [-1, 1]) for (let k = R + 4; k < 40; k += 1) { const p = at(s * k * 0.75, d * k * 0.66); if (!within(p, r)) break; let w = 1e9; r.forEach((x, i) => { w = Math.min(w, dist(p, x, r[(i + 1) % r.length])); }); if (w > 5.2 && k > far.d) far = { p, d: k }; }
  if (far.d) shadeTree(m, far.p[0], far.p[1], 9.5, seed + 1);
}
