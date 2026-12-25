// Campus roads for walking mode: dark asphalt with worn lanes and dusty edges, a concrete gutter, white raised kerbs, slab
// footways with a covered drain on the main roads, and earth verges. Kerbs open where roads meet. Widths follow the map's
// road classes; kerbs, bays and stone walls follow photographs of the campus.
import { Mesh, P2, RGB, V3 } from './mesh';
import type { World } from './layer';

const KERB: RGB = [0.93, 0.92, 0.88], GUTTER: RGB = [0.62, 0.61, 0.58], SLAB: RGB = [0.74, 0.69, 0.61], DRAIN: RGB = [0.68, 0.66, 0.62], TAR: RGB = [0.36, 0.365, 0.38], LINE: RGB = [0.95, 0.94, 0.9], BRICK: RGB = [0.7, 0.45, 0.36];
type Roads = World['roads'];
const segD = (p: P2, a: P2, b: P2) => { const x = b[0] - a[0], y = b[1] - a[1], t = Math.max(0, Math.min(1, ((p[0] - a[0]) * x + (p[1] - a[1]) * y) / (x * x + y * y || 1))); return Math.hypot(a[0] + x * t - p[0], a[1] + y * t - p[1]); };

/** Soft patch of bare earth and dry leaves, as under the campus trees. */
export function litter(m: Mesh, x: number, y: number, r: number, z = 0.012) {
  for (let i = 0; i < 8; i++) { const a = (i / 8) * 6.28318, b = ((i + 1) / 8) * 6.28318; for (const [t, k] of [[0, 0], [a, 1], [b, 1]]) { m.uv = [k, 0]; m.v([x + Math.cos(t) * r * k, y + Math.sin(t) * r * k, z], [0, 0, 1], [0.42, 0.29, 0.18], 32); } } m.uv = [0, 0];
}
/** Returns the roads in squares of 120 m, so that only those in view are drawn. */
export function buildRoads(roads: Roads, wide: (c: string) => number, reach = 640): { m: Mesh; cx: number; cy: number }[] {
  const T = 120, tiles = new Map<string, { m: Mesh; cx: number; cy: number }>(); let m = new Mesh(); const tile = (p: ArrayLike<number>) => { const i = Math.floor(p[0] / T), j = Math.floor(p[1] / T), k = `${i},${j}`; let t = tiles.get(k); if (!t) tiles.set(k, (t = { m: new Mesh(), cx: (i + 0.5) * T, cy: (j + 0.5) * T })); m = t.m; };
  const near = (p: P2) => Math.hypot(p[0], p[1]) < reach + 80, segs: { a: P2; b: P2; hw: number; r: Roads[number] }[] = [];
  for (const r of roads) for (let i = 1; i < r.pts.length; i++) if (near(r.pts[i - 1]) || near(r.pts[i])) segs.push({ a: r.pts[i - 1], b: r.pts[i], hw: r.cls === 'path' ? 1.3 : r.aisle ? 7.4 : wide(r.cls), r });
  // Segments by 40 m cell, so each kerb stone only looks at the roads around it.
  const cells = new Map<string, typeof segs>(), key = (x: number, y: number) => `${Math.floor(x / 40)},${Math.floor(y / 40)}`; for (const s of segs) { const x0 = Math.floor((Math.min(s.a[0], s.b[0]) - 12) / 40), x1 = Math.floor((Math.max(s.a[0], s.b[0]) + 12) / 40), y0 = Math.floor((Math.min(s.a[1], s.b[1]) - 12) / 40), y1 = Math.floor((Math.max(s.a[1], s.b[1]) + 12) / 40); for (let x = x0; x <= x1; x++) for (let y = y0; y <= y1; y++) { const k = `${x},${y}`; (cells.get(k) || cells.set(k, []).get(k)!).push(s); } }
  /** On another road's surface? */
  const crossed = (p: P2, own: Roads[number], pad: number, paths: boolean) => (cells.get(key(p[0], p[1])) || []).some(s => (s.r !== own) && (paths || s.r.cls !== 'path') && segD(p, s.a, s.b) < s.hw + pad);
  const quad = (a: V3, b: V3, c: V3, d: V3, col: RGB, mat: number, uv?: [number, number][]) => { const n: V3 = [0, 0, 1], put = (p: V3, i: number) => { m.uv = uv ? uv[i] : [0, 0]; m.v(p, n, col, mat); }; put(a, 0); put(b, 1); put(c, 2); put(a, 0); put(c, 2); put(d, 3); m.uv = [0, 0]; };
  let run = 0;
  for (const s of segs) { const { a, b, hw, r } = s, L = Math.hypot(b[0] - a[0], b[1] - a[1]); if (L < 0.3) continue; const u: P2 = [(b[0] - a[0]) / L, (b[1] - a[1]) / L], n: P2 = [-u[1], u[0]], P = (t: number, d: number, z: number): V3 => [a[0] + u[0] * t + n[0] * d, a[1] + u[1] * t + n[1] * d, z]; run += L;
    const flat = (t0: number, t1: number, d0: number, d1: number, z: number, col: RGB, mat: number, uv?: [number, number][]) => quad(P(t0, d0, z), P(t1, d0, z), P(t1, d1, z), P(t0, d1, z), col, mat, uv);
    const face = (t0: number, t1: number, d: number, z0: number, z1: number, col: RGB, out: number, mat = 31) => (out > 0 ? m.quad(P(t1, d, z0), P(t0, d, z0), P(t0, d, z1), P(t1, d, z1), col, mat) : m.quad(P(t0, d, z0), P(t1, d, z0), P(t1, d, z1), P(t0, d, z1), col, mat));
    if (r.cls === 'path') { for (let t = 0; t < L; t += 24) { const t1 = Math.min(L, t + 24); tile(P((t + t1) / 2, 0, 0)); flat(t ? t : -0.7, t1 === L ? L + 0.7 : t1, -1.15, 1.15, 0.05, SLAB, 23); } for (const e of [-1, 1]) for (let t = 0; t < L; t += 6) { const t1 = Math.min(L, t + 6); tile(P(t, 0, 0)); if (crossed(P(t, e * 1.25, 0).slice(0, 2) as P2, r, 0.4, false) || crossed(P(t1, e * 1.25, 0).slice(0, 2) as P2, r, 0.4, false)) continue; flat(t, t1, Math.min(e * 1.15, e * 1.32), Math.max(e * 1.15, e * 1.32), 0.085, GUTTER, 31); face(t, t1, e * 1.32, 0, 0.085, GUTTER, e); verge(t, t1, e, 1.32, 0.9); } continue; }
    function verge(t0: number, t1: number, e: number, d: number, w: number) { const x = (t: number): number => (run + t) * 0.13; const q: V3[] = [P(t0, e * d, 0.012), P(t1, e * d, 0.012), P(t1, e * (d + w), 0.012), P(t0, e * (d + w), 0.012)], U: [number, number][] = [[0.35, x(t0)], [0.35, x(t1)], [1, x(t1)], [1, x(t0)]]; quad(q[0], q[1], q[2], q[3], [0.44, 0.3, 0.19], 32, U); }
    const main = r.cls !== 'service' && r.cls !== 'minor' && !r.aisle, foot = r.aisle || r.cls === 'service' ? 0 : main ? 1.75 : 1.35, top = 0.17;
    // Carriageway; v runs across it (offset by 4 so the shader knows it is a road).
    for (let t = 0; t < L; t += 20) { const t1 = Math.min(L, t + 20), e0 = t === 0 ? -hw * 0.55 : t, e1 = t1 === L ? L + hw * 0.55 : t1, _ = tile(P((t + t1) / 2, 0, 0)), U: [number, number][] = [[run + e0, 3], [run + e1, 3], [run + e1, 5], [run + e0, 5]]; flat(e0, e1, -hw, hw, 0.05 + (r.cls === 'service' || r.aisle ? 0 : 0.006), r.aisle ? [0.42, 0.42, 0.43] : TAR, 6, U); }
    if (r.aisle) { for (let t = 1.65; t < L - 1; t += 2.7, tile(P(Math.min(t, L), 0, 0))) for (const e of [-1, 1]) flat(t - 0.05, t + 0.05, Math.min(e * 2.7, e * 7.2), Math.max(e * 2.7, e * 7.2), 0.064, LINE, 33); }
    else if (r.cls !== 'service') for (let t = 2; t < L - 2; t += 6) { const p = P(t + 1.2, 0, 0); tile(p); if (!crossed([p[0], p[1]], r, 0.5, false)) flat(t, t + 2.4, -0.06, 0.06, 0.07, LINE, 33); }
    if (main) for (const e of [-1, 1]) for (let t = 0; t < L; t += 8) { const t1 = Math.min(L, t + 8), p = P((t + t1) / 2, e * (hw - 0.5), 0); tile(p); if (!crossed([p[0], p[1]], r, 1, false)) flat(t, t1, e * (hw - 0.5) - 0.05, e * (hw - 0.5) + 0.05, 0.07, LINE, 33); }
    // Edges, laid in pieces that stop where another road joins; the last stone before a gap dips to the road.
    const step = 4; for (const e of [-1, 1]) { const N = Math.max(1, Math.round(L / step)), len = L / N, open = Array.from({ length: N + 2 }, (_, i) => { const p = P(Math.max(0, Math.min(L, (i - 0.5) * len)), e * (hw + 0.6), 0); return crossed([p[0], p[1]], r, 1.0, false); }), lowered = (i: number) => { const p = P((i - 0.5) * len, e * (hw + 0.6), 0); return crossed([p[0], p[1]], r, 0.3, true); };
      for (let i = 1; i <= N; i++) { if (open[i]) continue; tile(P((i - 0.5) * len, 0, 0)); const t0 = (i - 1) * len, t1 = i * len, low = lowered(i), h0 = low || open[i - 1] ? 0.075 : top, h1 = low || open[i + 1] ? 0.075 : top, D = (d: number) => e * d, W: RGB = [KERB[0] * (0.93 + 0.07 * ((i * 7) % 5) / 4), KERB[1] * (0.93 + 0.07 * ((i * 7) % 5) / 4), KERB[2] * (0.92 + 0.07 * ((i * 7) % 5) / 4)], K = (t: number, d: number, z: number) => P(t, D(d), z), Q = (p: V3, q: V3, s2: V3, w: V3, c: RGB, mat: number) => (e > 0 ? m.quad(p, q, s2, w, c, mat) : m.quad(w, s2, q, p, c, mat)), g = 0.012;
        Q(K(t0, hw - 0.34, 0.062), K(t1, hw - 0.34, 0.062), K(t1, hw, 0.066), K(t0, hw, 0.066), GUTTER, 31);
        Q(K(t0 + g, hw, 0.05), K(t1 - g, hw, 0.05), K(t1 - g, hw + 0.03, h1), K(t0 + g, hw + 0.03, h0), W, 0); Q(K(t0 + g, hw + 0.03, h0), K(t1 - g, hw + 0.03, h1), K(t1 - g, hw + 0.17, h1), K(t0 + g, hw + 0.17, h0), W, 0);
        if (!foot) { Q(K(t0, hw + 0.17, h0), K(t1, hw + 0.17, h1), K(t1, hw + 0.19, 0), K(t0, hw + 0.19, 0), W, 0); verge(t0, t1, e, hw + 0.19, 1.5); continue; }
        const o = hw + 0.17 + foot; Q(K(t0, hw + 0.17, h0 - 0.008), K(t1, hw + 0.17, h1 - 0.008), K(t1, o, h1 - 0.008), K(t0, o, h0 - 0.008), main ? SLAB : BRICK, main ? 23 : 4);
        if (main) { Q(K(t0, o, 0.03), K(t1, o, 0.03), K(t1, o + 0.62, 0.03), K(t0, o + 0.62, 0.03), [0.07, 0.065, 0.06], 0); for (let k = 0; k < 2; k++) { const x0 = t0 + (len * k) / 2 + 0.03, x1 = t0 + (len * (k + 1)) / 2 - 0.03; Q(K(x0, o + 0.03, top - 0.012), K(x1, o + 0.03, top - 0.012), K(x1, o + 0.6, top - 0.012), K(x0, o + 0.6, top - 0.012), [DRAIN[0] * (0.9 + 0.05 * ((i + k * 3) % 4)), DRAIN[1] * (0.9 + 0.05 * ((i + k * 3) % 4)), DRAIN[2] * (0.9 + 0.05 * ((i + k * 3) % 4))], 31); } Q(K(t0, o + 0.6, top - 0.012), K(t1, o + 0.6, top - 0.012), K(t1, o + 0.64, 0), K(t0, o + 0.64, 0), DRAIN, 31); verge(t0, t1, e, o + 0.64, 1.7); }
        else { Q(K(t0, o, h0 - 0.008), K(t1, o, h1 - 0.008), K(t1, o + 0.03, 0), K(t0, o + 0.03, 0), GUTTER, 31); verge(t0, t1, e, o + 0.03, 1.4); } } }
    // Rounded tarmac where roads meet.
    if (!r.aisle) for (const [t, p] of [[0, a], [L, b]] as [number, P2][]) if (crossed(p, r, 0.5, false)) { tile(p); const R = hw + 1.3; for (let i = 0; i < 16; i++) { const x = (i / 16) * 6.28318, y = ((i + 1) / 16) * 6.28318, z = 0.048; for (const [q, k] of [[0, 0], [x, 1], [y, 1]]) { m.uv = [run + t, 4]; m.v([p[0] + Math.cos(q) * R * k, p[1] + Math.sin(q) * R * k, z], [0, 0, 1], TAR, 6); } } m.uv = [0, 0]; }
  }
  return [...tiles.values()].filter(t => t.m.data.length);
}
