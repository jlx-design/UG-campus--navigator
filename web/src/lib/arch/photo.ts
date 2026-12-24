// Buildings dressed with the owner's reference picture: the front is perspective-corrected from the picture
// (public/photos/jna-hall.jpg, 2048×1024 atlas: left wing, entrance tower, right wing); sides and back are plain.
// Walking mode only. The outline comes from the map; if it has no usable front edge, a plain rectangle is placed
// at the building's listed position, facing the nearest road (illustrative, not surveyed).
import { Mesh, P2, V3, RGB, earcut, cleanRing } from './mesh';
import { polygon } from './environment';

export const PHOTO_HALL = /^jean nelson aka hall$/i;
export const PHOTO_URL = 'photos/jna-hall.jpg';
const WALL: RGB = [0.82, 0.79, 0.72], ROOF: RGB = [0.73, 0.43, 0.33], TRIM: RGB = [0.2, 0.14, 0.12], H = 13.3, PJ = 2.2;
const uv = (x0: number, x1: number, y0: number, y1: number): [number, number, number, number] => [x0 / 2048, y0 / 1024, x1 / 2048, y1 / 1024];

/** The long edge of an outline that faces a road, as [start, end] seen left→right from outside; null if too short. */
export function frontEdge(ring: P2[], nearRoad: (p: P2) => number): [P2, P2] | null {
  const r = cleanRing(ring); let area = 0;
  for (let i = 0; i < r.length; i++) { const a = r[i], b = r[(i + 1) % r.length]; area += a[0] * b[1] - b[0] * a[1]; }
  const edges = r.map((a, i) => { const b = r[(i + 1) % r.length]; return { a, b, L: Math.hypot(b[0] - a[0], b[1] - a[1]) }; });
  const long = Math.max(...edges.map(e => e.L)); if (long < 30) return null;
  const best = edges.filter(e => e.L >= long * 0.7).sort((x, y) => nearRoad([(x.a[0] + x.b[0]) / 2, (x.a[1] + x.b[1]) / 2]) - nearRoad([(y.a[0] + y.b[0]) / 2, (y.a[1] + y.b[1]) / 2]))[0];
  return area > 0 ? [best.a, best.b] : [best.b, best.a]; // counter-clockwise rings run left→right from outside
}

/** A 66 × 14 m rectangle centred on a point, its front facing `towards`. */
export function rectangleAt(c: P2, towards: P2): { ring: P2[]; front: [P2, P2] } {
  const d = Math.hypot(towards[0] - c[0], towards[1] - c[1]), n: P2 = d > 0.5 ? [(towards[0] - c[0]) / d, (towards[1] - c[1]) / d] : [0, -1], u: P2 = [-n[1], n[0]];
  const at = (s: number, o: number): P2 => [c[0] + u[0] * s + n[0] * o, c[1] + u[1] * s + n[1] * o];
  const ring = [at(-33, 7), at(33, 7), at(33, -7), at(-33, -7)];
  return { ring, front: [ring[0], ring[1]] };
}

export function buildPhotoHall(m: Mesh, ring: P2[], front: [P2, P2]) {
  const r = cleanRing(ring), [a, b] = front, L = Math.hypot(b[0] - a[0], b[1] - a[1]);
  const u: P2 = [(b[0] - a[0]) / L, (b[1] - a[1]) / L], n: P2 = [u[1], -u[0]];
  const P = (s: number, z: number, o = 0): V3 => [a[0] + u[0] * s + n[0] * o, a[1] + u[1] * s + n[1] * o, z];
  const tw = Math.min(8.6, L * 0.15), t0 = ((L - tw) * 28) / 58, t1 = t0 + tw;
  const face = (s0: number, s1: number, o: number, t: [number, number, number, number]) => m.quadUV(P(s0, 0, o), P(s1, 0, o), P(s1, H, o), P(s0, H, o), [1, 1, 1], 15, t);
  face(0, t0, 0.02, uv(1, 1118, 2, 530)); face(t0, t1, PJ, uv(1122, 1462, 1, 531)); face(t1, L, 0.02, uv(2, 1197, 535, 1022));
  // every other edge of the outline: plain wall
  const same = (p: P2, q: P2) => Math.abs(p[0] - q[0]) < 0.01 && Math.abs(p[1] - q[1]) < 0.01;
  for (let i = 0; i < r.length; i++) { const p = r[i], q = r[(i + 1) % r.length]; if ((same(p, a) && same(q, b)) || (same(p, b) && same(q, a))) continue;
    m.quad([p[0], p[1], 0], [q[0], q[1], 0], [q[0], q[1], H], [p[0], p[1], H], WALL, 2); }
  // roof: eaves at the outline, ridge line through the middle of a flat cap
  for (const [i, j, k] of earcut(r)) m.tri([r[i][0], r[i][1], H + 0.02], [r[j][0], r[j][1], H + 0.02], [r[k][0], r[k][1], H + 0.02], ROOF, 3);
  m.quad(P(-0.6, H, 0.8), P(L + 0.6, H, 0.8), P(L, H + 3.2, -7), P(0, H + 3.2, -7), ROOF, 3); m.quad(P(L, H, -13.5), P(0, H, -13.5), P(0, H + 3.2, -7), P(L, H + 3.2, -7), ROOF, 3);
  m.tri(P(0, H, 0), P(0, H, -13.5), P(0, H + 3.1, -7), WALL, 2); m.tri(P(L, H, -13.5), P(L, H, 0), P(L, H + 3.1, -7), WALL, 2);
  m.quad(P(-0.6, H - 0.35, 0.82), P(L + 0.6, H - 0.35, 0.82), P(L + 0.6, H + 0.02, 0.82), P(-0.6, H + 0.02, 0.82), TRIM, 0);
  // entrance tower: sides above the portico, soffit, gable and its roof
  for (const s of [t0, t1]) m.quad(P(s, 6.4, 0), P(s, 6.4, PJ), P(s, H, PJ), P(s, H, 0), WALL, 2);
  m.quad(P(t0, 6.4, 0), P(t1, 6.4, 0), P(t1, 6.4, PJ), P(t0, 6.4, PJ), WALL, 0);
  const c = (t0 + t1) / 2, hw = tw / 2 + 0.6, ridge = H + 3;
  m.tri(P(t0, H, PJ), P(t1, H, PJ), P(c, H + 2.7, PJ), WALL, 2);
  for (const k of [-1, 1]) { m.quad(P(c + k * hw, H - 0.1, PJ + 0.6), P(c, ridge, PJ + 0.6), P(c, ridge, -4.5), P(c + k * hw, H - 0.1, -4.5), ROOF, 3);
    m.quad(P(c + k * hw, H - 0.45, PJ + 0.62), P(c, ridge - 0.35, PJ + 0.62), P(c, ridge, PJ + 0.62), P(c + k * hw, H - 0.1, PJ + 0.62), TRIM, 0); }
  polygon(m, [[c - 6, 0.1], [c + 6, 0.1], [c + 6, 14], [c - 6, 14]].map(([s, o]) => { const p = P(s, 0, o); return [p[0], p[1]] as P2; }), 0.035, [0.85, 0.72, 0.54], 14);
}
