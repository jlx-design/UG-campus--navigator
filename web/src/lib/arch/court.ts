// The garden court behind the clock tower of the Balme Library, from the owner's photo: tall stair window on the tower's
// back wall, two-storey verandah on the wing, low arched range, paved walks, lawns and crotons. Only this side has been
// photographed; the low range's length and the far half of the garden are a guess.
import { Mesh, P2, RGB, V3 } from './mesh';
import { croton, polygon, spiky } from './environment';
import { entrance, frame, kit } from './legon';
import { hipRoof, STYLES } from './building';
import type { Pose } from './models';

const WHITE: RGB = [0.96, 0.95, 0.92], SHADE: RGB = [0.87, 0.85, 0.8], WOOD: RGB = [0.36, 0.2, 0.13], LOUVRE: RGB = [0.33, 0.2, 0.14], TILE: RGB = [0.72, 0.36, 0.22], PLINTH: RGB = [0.33, 0.13, 0.11], PANE: RGB = [0.3, 0.34, 0.36], DARK: RGB = [0.1, 0.08, 0.07];
const TALL = -17, WING = 21, LOW = -34; // back wall of the tower block, inner wall of the wings, front of the low range
/** Extra solid parts for the walker: the low range and the verandah. */
export const COURT_SOLID: [number, number, number, number][] = [[-21, 10.5, -39, LOW], [19.7, 21, -28, -13.4], [-21, -19.7, -28, -13.4]];

/** Timber lattice with a square key pattern, as over the stair window. */
function lattice(k: ReturnType<typeof kit>, a: number, b: number, z0: number, z1: number, d: number) {
  k.face(a, b, z0, z1, d, DARK, 0); const t = 0.05, n = Math.max(1, Math.round((b - a) / 0.55)), w = (b - a) / n, h = z1 - z0, bar = (p: number, q: number, r: number, s: number) => k.bar(p, q, r, s, d, d + 0.05, WOOD);
  bar(a, b, z0, z0 + t); bar(a, b, z1 - t, z1); bar(a, b, z0 + h / 2 - t / 2, z0 + h / 2 + t / 2);
  for (let i = 0; i <= n; i++) bar(Math.min(b - t, a + i * w), Math.min(b, a + i * w + t), z0, z1);
  for (let i = 0; i < n; i++) { const x = a + (i + 0.5) * w; bar(x - t / 2, x + t / 2, i % 2 ? z0 : z0 + h / 2, i % 2 ? z0 + h / 2 : z1); }
}
/** Glass louvre window in a brown frame. */
function louvres(k: ReturnType<typeof kit>, a: number, b: number, z0: number, z1: number, d: number, cols = 1) {
  k.face(a, b, z0, z1, d, PANE, 1); const n = 10, h = (z1 - z0) / n; for (let i = 0; i <= n; i++) k.bar(a, b, Math.max(z0, z0 + i * h - 0.035), Math.min(z1, z0 + i * h + 0.035), d, d + 0.05, WOOD);
  for (let i = 0; i <= cols; i++) { const x = a + ((b - a) * i) / cols; k.bar(Math.max(a, x - 0.05), Math.min(b, x + 0.05), z0, z1, d, d + 0.08, WOOD); }
}

export function balmeCourt(m: Mesh, pose: Pose) {
  const W = (s: number, o: number): P2 => [pose.o[0] + pose.u[0] * s + pose.n[0] * o, pose.o[1] + pose.u[1] * s + pose.n[1] * o];
  const slab = (s0: number, s1: number, o0: number, o1: number, z: number, col: RGB, mat: number) => polygon(m, [W(s0, o0), W(s1, o0), W(s1, o1), W(s0, o1)], z, col, mat);
  const wallAt = (a: P2, b: P2) => { const f = frame(W(...a), W(...b)); return { ...f, k: kit(m, f.P) }; };

  // ── Back of the tower block: x runs from s = 9.6 towards s = -9.6 ──
  { const { P, k } = wallAt([9.6, TALL], [-9.6, TALL]); k.bar(0, 19.2, 0, 0.45, 0, 0.05, PLINTH); k.bar(0, 19.2, 12.75, 12.93, 0, 0.1, WHITE, 2);
    const a = 2.6, b = 8.5, D = 1.25, c = 7.2, z0 = 3.5, z1 = 10.4; // bay: square at one end, slanted at the other
    const front = k;
    const lites: [number, number, number][] = [[a + 0.2, a + 0.95, 1], [a + 1.2, a + 3.1, 2], [a + 3.35, c - 0.2, 1]]; let at = a;
    front.face(a, c, z0, 4.0, D, WHITE); front.face(a, c, 9.95, z1, D, WHITE);
    for (const [p, q, n] of lites) { front.face(at, p, 4.0, 9.95, D, WHITE); louvres(front, p, q, 4.0, 8.75, D - 0.1, n); front.face(p, q, 8.75, 9.0, D, WHITE); lattice(front, p, q, 9.0, 9.95, D - 0.08); at = q; } front.face(at, c, 4.0, 9.95, D, WHITE);
    for (const x of [a, a + 1.07, a + 3.22]) front.bar(Math.max(a, x - 0.1), x + 0.1, z0, z1, D, D + 0.09, WHITE, 2);
    front.side(a, z0, z1, 0, D, WHITE, false);
    // slanted end
    const p0 = P(c, 0, D), p1 = P(b, 0, 0), g = frame([p0[0], p0[1]], [p1[0], p1[1]]), s = kit(m, g.P), L = g.L; s.face(0, 0.2, z0, z1, 0, WHITE); s.face(L - 0.3, L, z0, z1, 0, WHITE); s.face(0.2, L - 0.3, z0, 4.0, 0, WHITE); s.face(0.2, L - 0.3, 9.95, z1, 0, WHITE); s.face(0.2, L - 0.3, 8.75, 9.0, 0, WHITE); louvres(s, 0.2, L - 0.3, 4.0, 8.75, -0.08); lattice(s, 0.2, L - 0.3, 9.0, 9.95, -0.07);
    // underside, brackets and tiled roof
    m.quad(P(a, z0, 0), P(b, z0, 0), P(c, z0, D), P(a, z0, D), SHADE, 2); for (const x of [a + 0.15, c - 0.5]) { k.side(x, 2.9, z0, 0, D * 0.8, WHITE, false); k.side(x + 0.35, 2.9, z0, 0, D * 0.8, WHITE, true); k.face(x, x + 0.35, 2.9, z0, D * 0.8, WHITE); }
    const R0 = 10.3, R1 = 11.25, E = D + 0.55, x0 = a - 0.5, x1 = b + 0.35; m.quad(P(x0, R0, E), P(x1, R0, E), P(x1, R1, 0), P(x0, R1, 0), TILE, 3); m.quad(P(x0, R0 - 0.2, E), P(x1, R0 - 0.2, E), P(x1, R0, E), P(x0, R0, E), WOOD, 0); m.quad(P(x0, R0 - 0.2, E), P(x0, R1 - 0.2, 0), P(x1, R1 - 0.2, 0), P(x1, R0 - 0.2, E), WOOD, 0);
    for (const [x, r] of [[x0, false], [x1, true]] as [number, boolean][]) { const q: V3[] = [P(x, R0 - 0.2, E), P(x, R0, E), P(x, R1, 0), P(x, R1 - 0.2, 0)]; r ? m.quad(q[0], q[3], q[2], q[1], WOOD, 0) : m.quad(q[0], q[1], q[2], q[3], WOOD, 0); }
    k.bar(a + 0.7, a + 2.6, 2.55, 3.35, D * 0.8, D * 0.8 + 0.05, [0.16, 0.36, 0.72]); // the blue notice
    k.face(a + 1.2, a + 3.6, 0.45, 2.7, 0.03, [0.66, 0.54, 0.4], 28); k.face(a + 0.1, a + 0.9, 1.2, 2.3, 0.03, LOUVRE, 24); // stone panel and small shutter below
    // door to the garden
    const d0 = 10.4, d1 = 12.6; k.bar(d0 - 0.28, d0, 0, 3.4, 0, 0.16, WHITE, 2); k.bar(d1, d1 + 0.28, 0, 3.4, 0, 0.16, WHITE, 2); k.bar(d0 - 0.28, d1 + 0.28, 3.4, 3.7, 0, 0.16, WHITE, 2);
    k.face(d0, d1, 0.1, 2.6, 0.03, DARK, 1); lattice(k, d0, d1, 2.65, 3.4, 0.04); for (const x of [d0, (d0 + d1) / 2 - 0.05, d1 - 0.1]) k.bar(x, x + 0.1, 0.1, 2.6, 0.03, 0.1, WOOD); k.bar(d0, d1, 0.1, 0.6, 0.03, 0.08, WOOD); k.bar(d0 - 0.3, d1 + 0.3, 0, 0.12, 0, 0.5, [0.7, 0.62, 0.53], 23);
    k.face(14.6, 15.5, 1.0, 2.7, 0.03, LOUVRE, 24); k.face(17, 17.9, 1.0, 2.7, 0.03, LOUVRE, 24); }

  // ── Two-storey verandah on the inner wall of each wing ──
  for (const e of [1, -1]) { const S = e * (WING - 1.27), { P, L, k } = e > 0 ? wallAt([S, -28], [S, -13.4]) : wallAt([S, -13.4], [S, -28]), top = 10.15, D = 1.24;
    const x0 = e > 0 ? 3.9 : 0, x1 = e > 0 ? L : L - 3.9; // plain wall with shutters at one end, the open bays along the rest
    const p0 = e > 0 ? 0 : x1, p1 = e > 0 ? x0 : L; k.face(p0, p1, 0, top, 0, WHITE); for (const z of [6.9]) { const c = (p0 + p1) / 2; k.bar(c - 0.75, c + 0.75, z, z + 2.2, 0, 0.05, LOUVRE, 24); }
    const n = 4, w = (x1 - x0) / n; k.face(x0, x1, 0, 0.25, 0, PLINTH, 0); k.flat(x0, x1, 0.25, -D, 0, [0.62, 0.55, 0.48], 12); k.face(x0, x1, 3.3, 3.55, 0, WHITE); k.face(x0, x1, 3.55, 4.25, -0.04, WOOD, 24); k.bar(x0, x1, 4.25, 4.45, 0, 0.12, WHITE, 2); k.face(x0, x1, 4.45, 6.5, 0, WHITE); k.flat(x0, x1, 6.5, -0.2, 0, WHITE, 2); k.face(x0, x1, 9.2, top, 0, WHITE);
    for (const [z, h] of [[0.25, 3.3], [6.5, 9.2]]) { k.face(x0, x1, z, h, -D + 0.02, SHADE); k.flat(x0, x1, h, -D, 0, SHADE, 2, false);
      for (let i = 0; i <= n; i++) { const c = Math.max(x0 + 0.2, Math.min(x1 - 0.2, x0 + i * w)); k.face(c - 0.2, c + 0.2, z, h, 0, WHITE); k.side(c - 0.2, z, h, -0.4, 0, SHADE, false); k.side(c + 0.2, z, h, -0.4, 0, SHADE, true); }
      for (let i = 0; i < n; i++) { const c = x0 + (i + 0.5) * w; k.face(c - 0.62, c + 0.62, z < 1 ? z : z - 0.4, h - 0.35, -D + 0.04, DARK, 1); for (const q of [c - 0.62, c - 0.04, c + 0.54]) k.face(q, q + 0.08, z < 1 ? z : z - 0.4, h - 0.35, -D + 0.07, WOOD, 0); if (z < 1) k.face(c - 0.62, c + 0.62, z, z + 0.9, -D + 0.06, WOOD, 0); else for (let g = 0; g < 5; g++) k.face(c - 0.62, c + 0.62, z + g * 0.5, z + g * 0.5 + 0.05, -D + 0.07, WOOD, 0); } }
    k.bar(0, L, 0, 0.45, 0, 0.05, PLINTH); k.side(0, 0, top, -D, 0, WHITE, false); k.side(L, 0, top, -D, 0, WHITE, true); k.flat(0, L, top, -D, 0, WHITE, 2); }

  // ── Low range with round arches across the end ──
  { const s0 = -21, s1 = 10.5, B = -39, top = 3.9, F = wallAt([s0, LOW], [s1, LOW]); entrance(m, F.P, 0, F.L, 1, top, 8); F.k.bar(0, F.L, 0, 0.4, 0, 0.05, PLINTH);
    for (const [a, b] of [[[s1, LOW], [s1, B]], [[s1, B], [s0, B]], [[s0, B], [s0, LOW]]] as [P2, P2][]) { const q = wallAt(a, b); q.k.face(0, q.L, 0, top, 0, WHITE); q.k.bar(0, q.L, 0, 0.4, 0, 0.05, PLINTH); for (let x = 1.6; x < q.L - 1.5; x += 3.1) q.k.bar(x, x + 1.1, 1.0, 2.7, 0, 0.05, LOUVRE, 24); }
    hipRoof(m, [W(s0, LOW), W(s1, LOW), W(s1, B), W(s0, B)], top, { ...STYLES.generic, trim: WOOD }); }

  // ── Garden ──
  const paving: RGB = [0.6, 0.55, 0.49], edge: RGB = [0.74, 0.66, 0.57], lawn: RGB = [0.42, 0.56, 0.24];
  slab(-19.7, 19.7, LOW, TALL, 0.1, paving, 23); slab(10.5, 19.7, -41, LOW, 0.1, paving, 23);
  const bed = (s0: number, s1: number, o0: number, o1: number) => { slab(s0 - 0.22, s1 + 0.22, o0 - 0.22, o1 + 0.22, 0.13, edge, 0); slab(s0, s1, o0, o1, 0.16, lawn, 5); };
  bed(-2.6, 6.4, -27.4, -21.8); bed(-3.4, 7.4, -19.9, -18.4); bed(9.6, 18.8, -23.4, -18.2); bed(11.8, 18.8, -32.6, -26.4); bed(-18.8, -5.6, -27.4, -18.4); bed(-18.8, 8.8, -32.6, -30.2);
  const P = (s: number, o: number) => W(s, o), ball = (s: number, o: number, r: number, c: RGB, sz = 0.85) => { const [x, y] = P(s, o); m.blob([x, y, 0.12 + r * 0.72], r, c, 7, s * 3 + o, 1, sz, 1); if (c === red) m.blob([x, y, 0.14 + r * 0.72], r * 1.01, [0.56, 0.27, 0.19], 7, s * 5 + o + 2, 1, sz, 1); };
  const red: RGB = [0.27, 0.42, 0.17], gold: RGB = [0.56, 0.55, 0.17], green: RGB = [0.26, 0.42, 0.17], olive: RGB = [0.36, 0.42, 0.17];
  ball(3.4, -19.1, 1.05, gold); ball(-1.6, -19.1, 1.15, red); ball(6.6, -19.2, 0.4, green); ball(10.6, -22.4, 1.0, [0.5, 0.36, 0.16]); ball(8.0, -26.2, 0.85, olive, 0.95); ball(3.2, -28.7, 1.0, olive); ball(-1.6, -29, 0.85, red);
  ball(-6.8, -20, 1, red); for (let i = 0; i < 9; i++) ball(-17.5 + i * 3, -31.4, 0.7 + 0.2 * (i % 3), [green, red, green, olive][i % 4]);
  { const [x, y] = P(-9.5, -23); croton(m, x, y, 1, 0); }
  for (let i = 0; i < 22; i++) { const [x, y] = P(12 + (i % 11) * 0.6, -21.2 + (i > 10 ? 0.7 : 0) + 0.2 * (i % 3)); spiky(m, x, y, 0.75 + 0.12 * (i % 4), i, i % 5 ? [0.27, 0.47, 0.18] : [0.62, 0.66, 0.3]); }
  // Small spreading trees: several leaning stems under an open crown.
  for (const [s, o, h, r] of [[16.4, -19.8, 7.4, 2.7], [15.8, -29.2, 4.6, 1.9], [-13, -22.6, 6.6, 2.5]]) { const [x, y] = P(s, o), bark: RGB = [0.5, 0.44, 0.36];
    for (let i = 0; i < 4; i++) { const a = i * 1.7 + s, dx = Math.cos(a), dy = Math.sin(a), T: V3 = [x + dx * r * 0.55, y + dy * r * 0.55, h * 0.62], w = 0.09; m.quad([x - dy * w, y + dx * w, 0.1], [x + dy * w, y - dx * w, 0.1], [T[0] + dy * w * 0.6, T[1] - dx * w * 0.6, T[2]], [T[0] - dy * w * 0.6, T[1] + dx * w * 0.6, T[2]], bark, 0); m.quad([x - dx * w, y - dy * w, 0.1], [x + dx * w, y + dy * w, 0.1], [T[0] + dx * w * 0.6, T[1] + dy * w * 0.6, T[2]], [T[0] - dx * w * 0.6, T[1] - dy * w * 0.6, T[2]], bark, 0); }
    for (let i = 0; i < 12; i++) { const a = i * 2.4, d = i ? r * (0.45 + 0.3 * ((i * 5) % 3) / 2) : 0; m.blob([x + Math.cos(a) * d, y + Math.sin(a) * d, h * (0.6 + 0.035 * i)], r * 0.46, [0.23 + 0.03 * (i % 3), 0.37 + 0.03 * (i % 2), 0.15], 7, i + s, 1.05, 0.85, 1); } }
}
