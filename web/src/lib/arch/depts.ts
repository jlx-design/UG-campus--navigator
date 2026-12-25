// Buildings known from published descriptions, not from photographs. Each comment says what the source states; everything
// else (sizes, window counts, colours) is kept neutral. Sources are listed in the project's building survey.
//
// food     - Nutrition and Food Science: a strongly cubical concrete block, pierced concrete shading screen, set-back windows
//            behind it, a tower standing at the entrance (Docomomo Journal, Shared Heritage Africa, 2023).
// nursing  - Nursing and Midwifery: late modern, bands of balconies along both long sides (same paper).
// business - the older Business School block: three storeys, pierced concrete screens, open galleries, a white roof edge that
//            leans outwards (summary of a campus modelling project).
// ugcs     - Computing Systems: a cantilevered concrete staircase with a solid balustrade (same paper). The rest is plain.
import { Mesh, P2, RGB, V3 } from './mesh';
import { kit } from './legon';

const hex = (h: string): RGB => [parseInt(h.slice(1, 3), 16) / 255, parseInt(h.slice(3, 5), 16) / 255, parseInt(h.slice(5, 7), 16) / 255];
const WHITE = hex('#f6f3ec'), SHADE = hex('#e2ddd2'), CONC = hex('#cfcabf'), CONCD = hex('#aaa59b'), GLASS = hex('#20262c'), DARK = hex('#2b2523'), FLOORC = hex('#b9ab98');
const F = 3.3;
type Pt = (s: number, z: number, d: number) => V3;

/** Wall of pierced blocks: a grid of thin concrete bars with a dim space behind. */
function screen(m: Mesh, P: Pt, a: number, b: number, z0: number, z1: number, d: number, cell: number, c: RGB) {
  const k = kit(m, P), n = Math.max(2, Math.round((b - a) / cell)), r = Math.max(2, Math.round((z1 - z0) / cell)), t = cell * 0.13;
  k.face(a, b, z0, z1, d - 0.55, hex('#55504a'), 0);
  for (let i = 0; i <= n; i++) { const s = a + ((b - a) * i) / n; if (Mesh.leafy) k.bar(Math.max(a, s - t), Math.min(b, s + t), z0, z1, d - 0.16, d, c); else k.face(Math.max(a, s - t), Math.min(b, s + t), z0, z1, d, c, 0); }
  for (let i = 0; i <= r; i++) { const z = z0 + ((z1 - z0) * i) / r; if (Mesh.leafy) k.bar(a, b, Math.max(z0, z - t), Math.min(z1, z + t), d - 0.16, d - 0.01, c); else k.face(a, b, Math.max(z0, z - t), Math.min(z1, z + t), d - 0.01, c, 0); }
}
function windows(m: Mesh, P: Pt, a: number, b: number, z0: number, z1: number, d: number, w = 1.5) { const k = kit(m, P), n = Math.max(1, Math.round((b - a) / w)); k.face(a, b, z0, z1, d, GLASS, 1); for (let i = 0; i <= n; i++) { const s = a + ((b - a) * i) / n; k.face(Math.max(a, s - 0.04), Math.min(b, s + 0.04), z0, z1, d + 0.02, DARK, 0); } }

export function foodWall(m: Mesh, P: Pt, L: number, levels: number, top: number, front: boolean) {
  const k = kit(m, P), c = L / 2, tw = 2.6, out = 1.7, up = top + 2.6;
  const run = (s0: number, s1: number) => { const n = Math.max(1, Math.round((s1 - s0) / 6)), W = (s1 - s0) / n; if (s1 - s0 < 2) { k.face(s0, s1, 0, top, 0, CONC, 0); return; }
    for (let i = 0; i < n; i++) { const a = s0 + i * W, b = a + W, scr = n < 2 || i % 3 !== 2; k.bar(a, a + 0.45, 0, top, -0.5, 0.12, CONC); k.face(a + 0.45, b, 0, 0.7, 0, CONC, 0); k.face(a + 0.45, b, top - 0.7, top, 0, CONC, 0);
      if (scr) screen(m, P, a + 0.45, b, 0.7, top - 0.7, 0, 0.42, CONC);
      else for (let f = 0; f < levels; f++) { const z = f * F, h0 = Math.max(0.7, z + 1), h1 = Math.min(top - 0.7, z + 2.7); k.face(a + 0.45, b, h1, Math.min(top - 0.7, z + F + 1), 0, CONC, 0); if (!f) k.face(a + 0.45, b, 0.7, h0, 0, CONC, 0); k.reveal(a + 0.45, b, h0, h1, 0.7); windows(m, P, a + 0.45, b, h0, h1, -0.68); } } };
  if (!front || L < 13) { run(0, L); return; }
  run(0, c - tw); run(c + tw, L);
  k.bar(c - tw, c + tw, 2.9, up, -3, out, CONC); k.face(c - tw, c + tw, top, up, -3, CONC, 0); k.side(c - tw, 0, 2.9, -1.2, out, CONC, false, 0); k.side(c + tw, 0, 2.9, -1.2, out, CONC, true, 0); k.bar(c - tw, c - tw + 0.6, 0, 2.9, -1.2, out, CONC); k.bar(c + tw - 0.6, c + tw, 0, 2.9, -1.2, out, CONC); k.face(c - tw, c + tw, 0, 2.9, -1.2, SHADE, 0); k.face(c - 1, c + 1, 0.1, 2.5, -1.17, GLASS, 1); k.face(c - 0.04, c + 0.04, 0.1, 2.5, -1.15, DARK, 0); k.flat(c - tw, c + tw, 0.1, -1.2, out + 0.6, FLOORC, 12);
  k.face(c - 0.3, c + 0.3, 3.6, up - 0.8, out + 0.02, hex('#4a4642'), 0);
}

export function nursingWall(m: Mesh, P: Pt, L: number, levels: number, top: number, long: boolean, front: boolean) {
  const k = kit(m, P), D = 1.5; if (!long) { k.face(0, L, 0, top, 0, WHITE); return; }
  const n = Math.max(1, Math.round(L / 3.6)), W = L / n;
  for (let f = 0; f < levels; f++) { const z = f * F, end = f === levels - 1 ? top : z + F, rail = f ? z + 1.0 : 0.12, head = end - 0.3;
    if (f) { k.bar(0, L, z - 0.12, rail, -0.12, 0.35, WHITE, 2); k.flat(0, L, z, -D, 0, FLOORC, 0); } else k.flat(0, L, 0.12, -D, 0.3, FLOORC, 12);
    k.face(0, L, head, end, 0, WHITE); k.flat(0, L, head, -D, 0, SHADE, 2, false); k.face(0, L, z, head, -D, SHADE);
    for (let i = 0; i < n; i++) { const a = i * W; windows(m, P, a + 0.5, a + W * 0.62, z + 0.95, head - 0.2, -D + 0.02, 1.1); k.face(a + W * 0.7, a + W * 0.7 + 0.85, z + 0.05, z + 2.35, -D + 0.02, DARK, 0); if (i) k.bar(a - 0.1, a + 0.1, rail, head, -0.3, -0.02, WHITE, 2); } }
  k.side(0, 0, top, -D, 0, WHITE, true); k.side(L, 0, top, -D, 0, WHITE, false); k.face(0, 0.2, 0, top, 0, WHITE); k.face(L - 0.2, L, 0, top, 0, WHITE);
  if (front) k.bar(L / 2 - 2.2, L / 2 + 2.2, 2.95, 3.12, 0, 2.2, WHITE);
}

export function businessWall(m: Mesh, P: Pt, L: number, levels: number, top: number, front: boolean) {
  const k = kit(m, P), D = 1.8, n = Math.max(1, Math.round(L / 4)), W = L / n;
  for (let f = 0; f < levels; f++) { const z = f * F, end = f === levels - 1 ? top : z + F, head = end - 0.35; k.face(0, L, head, end, 0, WHITE); k.flat(0, L, head, -D, 0, SHADE, 2, false); k.flat(0, L, z + 0.1, -D, 0.1, FLOORC, f ? 0 : 12); k.face(0, L, z, head, -D, SHADE);
    for (let i = 0; i < n; i++) { const a = i * W, b = a + W, door = front && !f && i === n >> 1; k.bar(a, a + 0.28, z, head, -0.4, 0.02, WHITE, 2);
      if (door) { k.face(a + 0.8, b - 0.6, 0.1, 2.5, -D + 0.03, GLASS, 1); k.face((a + b) / 2, (a + b) / 2 + 0.08, 0.1, 2.5, -D + 0.05, DARK, 0); }
      else if (i % 3 === 1) screen(m, P, a + 0.28, b, z + 0.1, head, 0, 0.36, WHITE);
      else { k.bar(a + 0.28, b, z, z + 1.05, -0.14, 0, WHITE, 2); windows(m, P, a + 0.6, a + W * 0.62, z + 1.0, head - 0.25, -D + 0.02, 0.9); k.face(a + W * 0.7, a + W * 0.7 + 0.85, z + 0.1, z + 2.35, -D + 0.02, DARK, 0); } } }
  k.bar(L - 0.28, L, 0, top, -0.4, 0.02, WHITE, 2); k.side(0, 0, top, -D, 0, WHITE, true); k.side(L, 0, top, -D, 0, WHITE, false);
}
/** Roof edge leaning outwards all the way round. */
export function leaningEdge(m: Mesh, ring: P2[], top: number) {
  const n = ring.length, dir = ring.map((p, i) => { const q = ring[(i + 1) % n], L = Math.hypot(q[0] - p[0], q[1] - p[1]) || 1; return [(q[1] - p[1]) / L, -(q[0] - p[0]) / L] as P2; }), off = (d: number) => ring.map((p, i): P2 => { const a = dir[(i + n - 1) % n], b = dir[i], k = Math.max(0.5, 1 + a[0] * b[0] + a[1] * b[1]); return [p[0] + ((a[0] + b[0]) / k) * d, p[1] + ((a[1] + b[1]) / k) * d]; }), A = off(0.35), B = off(1.15), v = (p: P2, z: number): V3 => [p[0], p[1], z];
  for (let i = 0; i < n; i++) { const j = (i + 1) % n; m.quad(v(ring[i], top), v(ring[j], top), v(A[j], top), v(A[i], top), SHADE, 2); m.quad(v(A[i], top), v(A[j], top), v(B[j], top + 1.15), v(B[i], top + 1.15), WHITE, 2); m.quad(v(B[i], top + 1.15), v(B[j], top + 1.15), v(ring[j], top + 1.15), v(ring[i], top + 1.15), CONC, 0); m.quad(v(ring[j], top + 1.15), v(ring[i], top + 1.15), v(ring[i], top), v(ring[j], top), CONC, 0); }
}
/** Flights running out from the wall with nothing under them, each with a solid balustrade. */
export function hangingStair(m: Mesh, P: Pt, s0: number, levels: number) {
  const k = kit(m, P), run = 4.6, w = 1.3, steps = 11;
  for (let f = 0; f < levels - 1; f++) { const z0 = f * F + 0.1, back = f % 2 === 1, x = (i: number) => (back ? s0 + run - (run * i) / steps : s0 + (run * i) / steps);
    for (let i = 0; i < steps; i++) { const a = Math.min(x(i), x(i + 1)), b = Math.max(x(i), x(i + 1)), z = z0 + (F * (i + 1)) / steps; k.bar(a, b, z - 0.42, z, 0.02, w, CONC); }
    const p = x(0), q = x(steps), y0 = z0, y1 = z0 + F; for (const d of [w, w + 0.14]) m.quad(P(p, y0 - 0.35, d), P(q, y1 - 0.35, d), P(q, y1 + 1.0, d), P(p, y0 + 1.0, d), WHITE, 2); m.quad(P(p, y0 + 1.0, w), P(q, y1 + 1.0, w), P(q, y1 + 1.0, w + 0.14), P(p, y0 + 1.0, w + 0.14), CONCD, 0);
    const e0 = back ? s0 - 1.3 : s0 + run, e1 = e0 + 1.3; k.bar(e0, e1, z0 + F - 0.25, z0 + F, 0.02, w + 0.14, CONC); k.bar(e0, e1, z0 + F, z0 + F + 1.0, w, w + 0.14, WHITE, 2); k.face(e0 + 0.2, e0 + 1.1, z0 + F, z0 + F + 2.1, 0.03, DARK, 0); }
}
