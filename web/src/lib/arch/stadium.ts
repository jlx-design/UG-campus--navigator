// University of Ghana Sports Stadium. Published: 8-lane synthetic track (nine on the main straight), a single-level ring of
// stands right round it, about 11,000 seats (stadiumdb.com, myjoyonline.com). Its place and direction come from the pitch on
// the map; without that pitch nothing is drawn. Row count follows from the seat number. Track colour, gates and any roof over
// the main stand are not known: plain red, four gaps, no roof.
import { Mesh, P2, RGB, V3 } from './mesh';
export interface Stadium { c: P2; u: P2; n: P2 }
const H = 42.2, R0 = 36.5, LANE = 1.22, IN = R0 + LANE * 8 + 4.5, ROWS = 12, STEP = 0.8, RISE = 0.42, GAP = 0.045;
export function findStadium(areas: { kind: string; ring: P2[] }[], at?: P2): Stadium | null {
  if (!at) return null; let best: Stadium | null = null, near = 150;
  for (const kind of ['pitch', 'stadium']) { if (best) break; for (const a of areas) { if (a.kind !== kind) continue;
    // Direction by the spread of the outline, sampled evenly, so ovals work as well as rectangles.
    const pts: P2[] = []; a.ring.forEach((p, i) => { const q = a.ring[(i + 1) % a.ring.length], d = Math.hypot(q[0] - p[0], q[1] - p[1]), n = Math.max(1, Math.round(d / 2)); for (let k = 0; k < n; k++) pts.push([p[0] + ((q[0] - p[0]) * k) / n, p[1] + ((q[1] - p[1]) * k) / n]); });
    const mx = pts.reduce((v, p) => v + p[0], 0) / pts.length, my = pts.reduce((v, p) => v + p[1], 0) / pts.length; let xx = 0, yy = 0, xy = 0; for (const p of pts) { xx += (p[0] - mx) ** 2; yy += (p[1] - my) ** 2; xy += (p[0] - mx) * (p[1] - my); }
    const t = 0.5 * Math.atan2(2 * xy, xx - yy), u: P2 = [Math.cos(t), Math.sin(t)], n: P2 = [u[1], -u[0]]; let s0 = 1e9, s1 = -1e9, d0 = 1e9, d1 = -1e9; for (const p of pts) { const s = p[0] * u[0] + p[1] * u[1], d = p[0] * n[0] + p[1] * n[1]; s0 = Math.min(s0, s); s1 = Math.max(s1, s); d0 = Math.min(d0, d); d1 = Math.max(d1, d); }
    if (s1 - s0 < (kind === 'pitch' ? 85 : 140) || s1 - s0 > (kind === 'pitch' ? 215 : 320) || d1 - d0 < 50) continue;
    const s = (s0 + s1) / 2, d = (d0 + d1) / 2, c: P2 = [u[0] * s + n[0] * d, u[1] * s + n[1] * d], w = Math.hypot(c[0] - at[0], c[1] - at[1]); if (w < near) { near = w; best = { c, u, n }; } } }
  return best;
}
/** Point on the oval at radius r; t runs 0..1 round it, starting on the long side. */
function oval(st: Stadium, r: number, t: number): P2 {
  const A = Math.PI * IN, per = 4 * H + 2 * A; let k = (((t % 1) + 1) % 1) * per, s: number, d: number;
  if (k < 2 * H) { s = -H + k; d = r; } else if ((k -= 2 * H) < A) { const a = Math.PI / 2 - k / IN; s = H + r * Math.cos(a); d = r * Math.sin(a); } else if ((k -= A) < 2 * H) { s = H - k; d = -r; } else { k -= 2 * H; const a = -Math.PI / 2 - k / IN; s = -H + r * Math.cos(a); d = r * Math.sin(a); }
  return [st.c[0] + st.u[0] * s + st.n[0] * d, st.c[1] + st.u[1] * s + st.n[1] * d];
}
export const inStadium = (st: Stadium, x: number, y: number, more = 2) => { const a = x - st.c[0], b = y - st.c[1], s = Math.abs(a * st.u[0] + b * st.u[1]), d = a * st.n[0] + b * st.n[1]; return Math.hypot(Math.max(0, s - H), d) < IN + ROWS * STEP + more; };
/** The four stretches of stand as outlines, for walls you cannot walk through. */
const SPANS: [number, number][] = [0, 0.25, 0.5, 0.75].map(q => [q + 0.125 + GAP / 2, q + 0.375 - GAP / 2] as [number, number]);
export const stands = (st: Stadium): P2[][] => SPANS.flatMap(([a, b]) => { const out: P2[][] = [], n = 7; for (let i = 0; i < n; i++) { const t0 = a + ((b - a) * i) / n, t1 = a + ((b - a) * (i + 1)) / n; const r = [oval(st, IN, t0), oval(st, IN, t1), oval(st, IN + ROWS * STEP, t1), oval(st, IN + ROWS * STEP, t0)]; let area = 0; r.forEach((p, k) => { const q = r[(k + 1) % 4]; area += p[0] * q[1] - q[0] * p[1]; }); out.push(area < 0 ? r.reverse() : r); } return out; });
export function drawStadium(m: Mesh, st: Stadium) {
  const N = 96, v = (p: P2, z: number): V3 => [p[0], p[1], z], TRACK: RGB = [0.5, 0.17, 0.12], WHITE: RGB = [0.93, 0.92, 0.88], CONC: RGB = [0.74, 0.72, 0.68], BACK: RGB = [0.95, 0.93, 0.89];
  const ring = (r0: number, r1: number, z: number, c: RGB, mat: number) => { for (let i = 0; i < N; i++) { const a = i / N, b = (i + 1) / N; m.quad(v(oval(st, r0, a), z), v(oval(st, r1, a), z), v(oval(st, r1, b), z), v(oval(st, r0, b), z), c, mat); } };
  ring(R0, R0 + 8 * LANE, 0.09, TRACK, 0); for (let i = 0; i <= 8; i++) ring(R0 + i * LANE - 0.03, R0 + i * LANE + 0.03, 0.105, WHITE, 0); ring(R0 + 8 * LANE, IN, 0.07, CONC, 0);
  for (const [a, b] of SPANS) { const n = 22; for (let i = 0; i < n; i++) { const t0 = a + ((b - a) * i) / n, t1 = a + ((b - a) * (i + 1)) / n;
      for (let k = 0; k < ROWS; k++) { const r = IN + k * STEP, z0 = k ? 1.1 + (k - 1) * RISE : 0, z1 = 1.1 + k * RISE; m.quad(v(oval(st, r, t0), z0), v(oval(st, r, t1), z0), v(oval(st, r, t1), z1), v(oval(st, r, t0), z1), k ? [0.3, 0.285, 0.265] : BACK, 0); m.quad(v(oval(st, r, t0), z1), v(oval(st, r, t1), z1), v(oval(st, r + STEP, t1), z1), v(oval(st, r + STEP, t0), z1), CONC, 0); }
      const r = IN + ROWS * STEP, z = 1.1 + (ROWS - 1) * RISE + 1; m.quad(v(oval(st, r, t1), 0), v(oval(st, r, t0), 0), v(oval(st, r, t0), z), v(oval(st, r, t1), z), BACK, 2); m.quad(v(oval(st, r - 0.18, t0), z - 1), v(oval(st, r - 0.18, t1), z - 1), v(oval(st, r - 0.18, t1), z), v(oval(st, r - 0.18, t0), z), BACK, 2); m.quad(v(oval(st, r - 0.18, t0), z), v(oval(st, r - 0.18, t1), z), v(oval(st, r, t1), z), v(oval(st, r, t0), z), CONC, 0); }
    for (let j = 1; j < 6; j++) { const t = a + ((b - a) * j) / 6, w = 0.0011; for (let k = 1; k < ROWS; k++) { const r = IN + k * STEP - 0.4, z = 1.1 + (k - 1) * RISE + RISE / 2 + 0.01; m.quad(v(oval(st, r, t - w), z), v(oval(st, r, t + w), z), v(oval(st, r + 0.4, t + w), z), v(oval(st, r + 0.4, t - w), z), WHITE, 0); } } // steps between the blocks of seats
    for (const t of [a, b]) for (let k = 0; k < ROWS; k++) { const r = IN + k * STEP, z = 1.1 + k * RISE; m.quad(v(oval(st, r, t), 0), v(oval(st, r + STEP, t), 0), v(oval(st, r + STEP, t), z), v(oval(st, r, t), z), BACK, 2); } }
}
