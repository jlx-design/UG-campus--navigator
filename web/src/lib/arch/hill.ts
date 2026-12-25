// Legon Hill in walking mode: the ground climbs from the end of the avenue to Commonwealth Hall, and again to the Great
// Hall. Known: the hall stands on the hill at the head of the avenue, with a terraced garden before it, an open-air
// theatre behind it and the Great Hall on the summit; all on one line (pins and handbook). Heights are estimates.
import { Mesh, P2, RGB, V3 } from './mesh';
import type { World, WorldBuilding } from './layer';

export interface Hill {
  /** West-going climbs: from x = a (foot) to x = b (top), rising h metres. */
  climbs: { a: number; b: number; h: number }[];
  garden: { x: number; y: number; L: number; W: number } | null; // foot of the garden, its length (westwards) and half width
  theatre: P2 | null; hall: WorldBuilding | null;
}
const FOOT = 0.2, TOP = 0.8; // parts of the garden's length before and after the climb
export const heightAt = (h: Hill | null, x: number) => (h ? h.climbs.reduce((z, c) => z + c.h * Math.max(0, Math.min(1, (c.a - x) / (c.a - c.b))), 0) : 0);
export const breaks = (h: Hill | null) => (h ? h.climbs.flatMap(c => [c.a, c.b]) : []);

/** Cuts triangles where the slope changes, so large flat pieces follow the ground exactly. */
export function cutAt(data: ArrayLike<number>, xs: number[]): number[] | Float32Array {
  let tris: number[][] = []; for (let i = 0; i < data.length; i += 36) tris.push(Array.prototype.slice.call(data, i, i + 36));
  for (const X of xs) { const out: number[][] = [];
    for (const t of tris) { const v = [t.slice(0, 12), t.slice(12, 24), t.slice(24, 36)], s = v.map(p => p[0] - X); if (s.every(d => d >= -1e-4) || s.every(d => d <= 1e-4)) { out.push(t); continue; }
      for (const side of [1, -1]) { const poly: number[][] = []; for (let i = 0; i < 3; i++) { const j = (i + 1) % 3, a = s[i] * side, b = s[j] * side; if (a >= 0) poly.push(v[i]); if (a * b < 0) { const k = a / (a - b); poly.push(v[i].map((q, n) => (n === 9 ? q : q + (v[j][n] - q) * k))); } } for (let i = 1; i + 1 < poly.length; i++) out.push([...poly[0], ...poly[i], ...poly[i + 1]]); } }
    tris = out; }
  const r = new Float32Array(tris.length * 36); tris.forEach((t, i) => r.set(t, i * 36)); return r;
}

const seg = (p: P2, a: P2, b: P2) => { const dx = b[0] - a[0], dy = b[1] - a[1], t = Math.max(0, Math.min(1, ((p[0] - a[0]) * dx + (p[1] - a[1]) * dy) / (dx * dx + dy * dy || 1))); return Math.hypot(p[0] - a[0] - dx * t, p[1] - a[1] - dy * t); };

export function findHill(w: Pick<World, 'buildings' | 'roads' | 'places' | 'toLocal'>, inside: (x: number, y: number, r: P2[]) => boolean): Hill | null {
  const pin = w.places.find(p => /^commonwealth hall$/i.test(p.name)); if (!pin) return null;
  const hall = w.buildings.filter(b => !b.hidden && Math.hypot(b.cx - pin.x, b.cy - pin.y) < b.r + 30).sort((a, b) => Number(inside(pin.x, pin.y, b.outer)) - Number(inside(pin.x, pin.y, a.outer)) || b.area - a.area)[0]; if (!hall) return null;
  // The axis: the avenue's line where it is known, else the middle of the hall.
  const av = w.roads.filter(r => r.avenue).flatMap(r => r.pts).filter(p => p[0] > hall.cx).sort((a, b) => a[0] - b[0]).slice(0, 6), y = av.length > 1 ? av.reduce((s, p) => s + p[1], 0) / av.length : hall.cy;
  const xh = Math.max(...hall.outer.filter(p => Math.abs(p[1] - y) < 45).map(p => p[0]), hall.cx);
  // The longest open stretch between the hall and the avenue.
  const clear = (x: number, d: number, pad: number) => !w.buildings.some(b => !b.hidden && Math.abs(b.cx - x) < b.r + 4 && inside(x, y + d, b.outer)) && !w.roads.some(r => r.cls !== 'path' && r.pts.some((p, i) => i && seg([x, y + d], r.pts[i - 1], p) < pad));
  let best = [0, 0], from: number | null = null; for (let x = xh + 2; x < xh + 230; x += 2) { const ok = clear(x, 0, 7) && clear(x, 9, 5) && clear(x, -9, 5); if (ok && from === null) from = x; if (!ok || x + 2 >= xh + 230) { if (from !== null && x - from > best[1] - best[0]) best = [from, x - 2]; from = null; } }
  let L = best[1] - best[0], garden: Hill['garden'] = null; if (L < 44) return null; if (L > 140) { best[1] = best[0] + 140; L = 140; }
  let W = 32; for (let x = best[0] + 2; x < best[1]; x += 4) for (const e of [-1, 1]) for (let d = 9; d < W; d += 1.5) if (!clear(x, d * e, 5)) { W = d - 1; break; }
  if (W >= 11) garden = { x: best[1], y, L, W };
  const h = Math.min(16, L * (TOP - FOOT) * 0.2), climbs = [{ a: best[1] - L * FOOT, b: best[1] - L * TOP, h }];
  const top = w.places.find(p => /^great hall$/i.test(p.name)), th = w.places.find(p => /^amphitheatre/i.test(p.name)); if (top && top.x < hall.cx - 150) climbs.push({ a: top.x + 175, b: top.x + 105, h: 5 });
  const ok = th && !w.buildings.some(b => !b.hidden && Math.hypot(b.cx - th.x, b.cy - th.y) < b.r + 20 && [0, 1, 2, 3, 4, 5, 6, 7].some(k => inside(th.x + Math.cos(k * 0.785) * 15, th.y + Math.sin(k * 0.785) * 15, b.outer)));
  return { climbs, garden, theatre: ok ? [th!.x, th!.y] : null, hall };
}

const STONE: RGB = [0.5, 0.36, 0.29], COPE: RGB = [0.86, 0.82, 0.74], LAWN: RGB = [0.44, 0.55, 0.25], PAVE: RGB = [0.78, 0.69, 0.58], WHITE: RGB = [0.93, 0.92, 0.88];
const N = 8, wide = (g: NonNullable<Hill['garden']>) => Math.max(6, g.W - 4.4), zone = (g: NonNullable<Hill['garden']>) => { const t0 = g.L * FOOT, t1 = g.L * TOP, d = (t1 - t0) / (N + 1); return { t0, t1, d, wall: g.L * 0.885 }; };

/** Lawn terraces, the wall and the fountain keep the walker on the steps. */
export function keepOff(h: Hill | null, x: number, y: number): P2 {
  const g = h?.garden; if (!g) return [x, y]; let t = g.x - x, s = y - g.y; const z = zone(g), w = wide(g); if (t < 0 || t > g.L || Math.abs(s) > g.W + 2) return [x, y];
  for (const [a, b, c] of [[z.t0 + z.d, z.t1, w], [z.wall - 0.2, z.wall + 1.5, w], [z.t0 * 0.5 - 4.4, z.t0 * 0.5 + 4.4, 4.4]]) { const p = 0.45, k = [t - a + p, b + p - t, s + c + p, c + p - s], m = Math.min(...k); if (m <= 0) continue; if (m === k[0]) t = a - p; else if (m === k[1]) t = b + p; else if (m === k[2]) s = -c - p; else s = c + p; }
  return [g.x - t, g.y + s];
}
export const inHill = (h: Hill | null, x: number, y: number) => { const g = h?.garden, q = h?.theatre; return !!(g && x < g.x + 2 && x > g.x - g.L - 1 && Math.abs(y - g.y) < g.W + 3) || !!(q && Math.hypot(x - q[0], y - q[1]) < 19); };
/** Royal palms along each terrace. */
export function hillTrees(h: Hill) {
  const g = h.garden, out: { k: any; x: number; y: number; s: number; a: number }[] = []; if (!g) return out; const z = zone(g), w = wide(g), n = Math.max(1, Math.floor((w - 8) / 8.5));
  for (let i = 0; i < N; i++) for (const e of [-1, 1]) for (let j = 0; j < n; j++) out.push({ k: 'palm', x: g.x - (z.t0 + z.d * (i + 2) - 1.1), y: g.y + e * (11 + j * 8.5), s: 0.4 + 0.05 * ((i + j) % 3), a: i * 2.1 + j + e });
  return out;
}

export function buildHill(m: Mesh, h: Hill) {
  const g = h.garden;
  if (g) {
    const z = zone(g), w = wide(g), W = g.W, H = h.climbs[0].h;
    // Heights given here are true ones; the ground's own rise is taken off, because the renderer adds it back.
    const P = (t: number, s: number, a: number): V3 => [g.x - t, g.y + s, a - heightAt(h, g.x - t)], r = (t: number) => heightAt(h, g.x - t);
    const top = (t0: number, t1: number, s0: number, s1: number, a: number, b: number, c: RGB, mat: number) => m.quad(P(t0, s0, a), P(t0, s1, a), P(t1, s1, b), P(t1, s0, b), c, mat);
    const box = (t0: number, t1: number, s0: number, s1: number, a: number, b: number, c: RGB, mat = 0) => { top(t0, t1, s0, s1, b, b, c, mat); m.quad(P(t0, s1, a), P(t0, s0, a), P(t0, s0, b), P(t0, s1, b), c, mat); m.quad(P(t1, s0, a), P(t1, s1, a), P(t1, s1, b), P(t1, s0, b), c, mat); m.quad(P(t0, s0, a), P(t1, s0, a), P(t1, s0, b), P(t0, s0, b), c, mat); m.quad(P(t1, s1, a), P(t0, s1, a), P(t0, s1, b), P(t1, s1, b), c, mat); };
    const bush = (t: number, s: number, a: number, q: number, k: number, c: RGB = [0.24, 0.4, 0.16]) => { const p = P(t, s, a + q * 0.6); m.blob(p, q, c, 7, k, 1.05, 0.85, 1); };
    // Plaza with a round fountain at the foot.
    top(0, z.t0, -W, W, 0.07, 0.07, PAVE, 23);
    const c: P2 = [g.x - z.t0 * 0.5, g.y], R = 4, K = 32, ring = (q: number, i: number, a: number): V3 => [c[0] + Math.cos((i / K) * 6.28318) * q, c[1] + Math.sin((i / K) * 6.28318) * q, a];
    const basin = (q: number, a: number, b: number, th: number, col: RGB, wet: number) => { for (let i = 0; i < K; i++) { m.quad(ring(q, i, a), ring(q, i + 1, a), ring(q, i + 1, b), ring(q, i, b), col, 0); m.quad(ring(q - th, i + 1, a), ring(q - th, i, a), ring(q - th, i, b), ring(q - th, i + 1, b), col, 0); m.quad(ring(q, i, b), ring(q, i + 1, b), ring(q - th, i + 1, b), ring(q - th, i, b), col, 0); m.tri([c[0], c[1], wet], ring(q - th, i, wet), ring(q - th, i + 1, wet), [0.36, 0.5, 0.42], 27, [0, 0, 1]); } };
    basin(R, 0.05, 0.62, 0.38, COPE, 0.44); m.cylinder([c[0], c[1], 0.3], 0.42, 1.0, COPE, 14); basin(1.7, 1.2, 1.5, 0.2, COPE, 1.4); m.cylinder([c[0], c[1], 1.4], 0.2, 0.75, COPE, 12); basin(0.75, 2.05, 2.25, 0.13, COPE, 2.2);
    if (W > 18) for (const e of [-1, 1]) { const a = z.t0 * 0.14, b = z.t0 * 0.84, s0 = Math.min(e * 9.5, e * (W - 2.5)), s1 = Math.max(e * 9.5, e * (W - 2.5)); box(a, b, s0, s1, 0, 0.32, STONE, 28); top(a - 0.05, b + 0.05, s0 - 0.05, s1 + 0.05, 0.34, 0.34, COPE, 0); top(a + 0.35, b - 0.35, s0 + 0.35, s1 - 0.35, 0.36, 0.36, LAWN, 5);
      for (let i = 0; i < 6; i++) { const s = s0 + 1.4 + ((s1 - s0 - 2.8) * i) / 5; bush(b - 1.3, s, 0.36, 0.6, i + e, i % 2 ? [0.5, 0.27, 0.18] : [0.27, 0.43, 0.16]); } }
    // Steps: full width first, then a flight up each side of the terraces.
    const flight = (a: number, b: number, s0: number, s1: number) => { const n = Math.max(2, Math.round((r(b) - r(a)) / 0.17)); for (let i = 0; i < n; i++) { const t = a + ((b - a) * i) / n, u = a + ((b - a) * (i + 1)) / n, y = r(u) + 0.04; m.quad(P(t, s1, r(t) - 0.02), P(t, s0, r(t) - 0.02), P(t, s0, y), P(t, s1, y), [0.62, 0.55, 0.47], 0); top(t, u, s0, s1, y, y, PAVE, 0); } };
    flight(z.t0, z.t0 + z.d, -W, W);
    for (const e of [-1, 1]) { const s0 = Math.min(e * w, e * (W - 0.7)), s1 = Math.max(e * w, e * (W - 0.7)); flight(z.t0 + z.d, z.t1, s0, s1);
      for (let i = 0; i < N; i++) { const a = z.t0 + z.d * (i + 1), b = a + z.d, q = Math.min(e * (W - 0.7), e * W), q1 = Math.max(e * (W - 0.7), e * W); box(a, b, q, q1, r(a) - 0.3, r(b) + 0.45, STONE, 28); box(a - 0.05, b, q - 0.05, q1 + 0.05, r(b) + 0.45, r(b) + 0.53, COPE); }
      top(z.t1, g.L, s0, s1, H + 0.07, H + 0.07, PAVE, 23); }
    // Eight terraces, each a lawn behind a stone face with a clipped hedge along the edge.
    for (let i = 0; i < N; i++) { const a = z.t0 + z.d * (i + 1), b = a + z.d, y = r(b) + 0.05; box(a, a + 0.4, -w, w, r(a) - 0.3, y + 0.18, STONE, 28); box(a - 0.05, a + 0.46, -w - 0.03, w + 0.03, y + 0.18, y + 0.26, COPE);
      top(a + 0.4, b, -w, w, y, y, LAWN, 5); for (const e of [-1, 1]) m.quad(P(e > 0 ? b : a, e * w, r(e > 0 ? b : a) - 0.3), P(e > 0 ? a : b, e * w, r(e > 0 ? a : b) - 0.3), P(e > 0 ? a : b, e * w, y + 0.1), P(e > 0 ? b : a, e * w, y + 0.1), STONE, 28);
      const n = Math.round((2 * w - 1) / 1.9); for (let k = 0; k <= n; k++) bush(a + 0.95, -w + 0.5 + ((2 * w - 1) * k) / n, y, 0.48, k + i * 7, i % 2 ? [0.3, 0.44, 0.17] : [0.23, 0.38, 0.15]); }
    // Hedge garden on the first level ground.
    const h0 = z.t1 + 0.8, h1 = z.wall - 2; top(z.t1, g.L, -w, w, H + 0.05, H + 0.05, PAVE, 23);
    if (h1 - h0 > 4) for (const e of [-1, 1]) { const s0 = e > 0 ? 1.4 : -w + 0.4, s1 = e > 0 ? w - 0.4 : -1.4; box(h0, h1, s0, s1, H, H + 0.13, COPE); top(h0 + 0.15, h1 - 0.15, s0 + 0.15, s1 - 0.15, H + 0.15, H + 0.15, LAWN, 5);
      const line = (t: number, s: number, T: number, S: number) => { const n = Math.max(1, Math.round(Math.hypot(T - t, S - s) / 1.1)); for (let k = 0; k <= n; k++) bush(t + ((T - t) * k) / n, s + ((S - s) * k) / n, H + 0.1, 0.46, k + t, [0.27, 0.42, 0.16]); };
      line(h0 + 0.7, s0 + 0.7, h0 + 0.7, s1 - 0.7); line(h1 - 0.7, s0 + 0.7, h1 - 0.7, s1 - 0.7); line(h0 + 1.6, s0 + 0.7, h1 - 1.6, s0 + 0.7); line(h0 + 1.6, s1 - 0.7, h1 - 1.6, s1 - 0.7); for (let s = s0 + 3; s < s1 - 2; s += 3.4) bush((h0 + h1) / 2, s, H + 0.1, 0.8, s, Math.round(s) % 2 ? [0.52, 0.26, 0.17] : [0.62, 0.58, 0.2]); }
    // The tall red stone wall with three arched niches.
    const T = z.wall, HW = 2.7, D = 1.3, q = Math.min(1.25, w * 0.16), cs = [-w * 0.55, 0, w * 0.55], spring = 1.2, back = T + 0.75; let s = -w;
    for (const k of cs) { box(T, T + D, s, k - q, H - 0.2, H + HW, STONE, 28); s = k + q; const A = 10, arc = (i: number): [number, number] => [k - q * Math.cos((i / A) * Math.PI), H + spring + q * Math.sin((i / A) * Math.PI)];
      m.quad(P(back, k + q, H), P(back, k - q, H), P(back, k - q, H + HW), P(back, k + q, H + HW), [0.4, 0.27, 0.21], 28); box(T + 0.1, back, k - q, k + q, H, H + 0.55, COPE);
      m.quad(P(T, k - q, H), P(back, k - q, H), P(back, k - q, H + spring), P(T, k - q, H + spring), STONE, 28); m.quad(P(back, k + q, H), P(T, k + q, H), P(T, k + q, H + spring), P(back, k + q, H + spring), STONE, 28);
      for (let i = 0; i < A; i++) { const [a, b] = arc(i), [d, f] = arc(i + 1); m.quad(P(T, d, f), P(T, a, b), P(T, a, H + HW), P(T, d, H + HW), STONE, 28); m.quad(P(T, a, b), P(T, d, f), P(back, d, f), P(back, a, b), [0.44, 0.3, 0.24], 28); }
      box(back, T + D, k - q, k + q, H, H + HW, STONE, 28); top(T, T + D, k - q, k + q, H + HW, H + HW, COPE, 0); }
    box(T, T + D, s, w, H - 0.2, H + HW, STONE, 28); box(T - 0.1, T + D + 0.1, -w - 0.1, w + 0.1, H + HW, H + HW + 0.16, COPE); for (let k = -w + 1; k < w; k += 1.5) bush(T + D * 0.5, k, H + HW, 0.42, k, Math.round(k) % 3 ? [0.28, 0.44, 0.17] : [0.72, 0.24, 0.36]);
  }
  if (h.theatre) { // open-air theatre: curved stone seats climbing to the west, round paved stage
    const [x, y] = h.theatre, K = 28, at = (q: number, i: number, a: number): V3 => { const t = Math.PI / 2 + (i / K) * Math.PI; return [x + Math.cos(t) * q, y + Math.sin(t) * q, a]; }, seat: RGB = [0.74, 0.7, 0.62];
    for (let i = 0; i < 40; i++) { const a = (i / 40) * 6.28318, b = ((i + 1) / 40) * 6.28318; m.tri([x, y, 0.09], [x + Math.cos(a) * 6, y + Math.sin(a) * 6, 0.09], [x + Math.cos(b) * 6, y + Math.sin(b) * 6, 0.09], PAVE, 23, [0, 0, 1]); }
    for (let k = 0; k < 10; k++) { const a = 6.6 + k * 1.05, b = a + 1.05, z = 0.42 * (k + 1); for (let i = 0; i < K; i++) { const aisle = i === 9 || i === 18, c = aisle ? PAVE : k % 2 ? seat : [0.7, 0.66, 0.58] as RGB; m.quad(at(a, i + 1, z - 0.42), at(a, i, z - 0.42), at(a, i, z), at(a, i + 1, z), c, 0); m.quad(at(a, i, z), at(b, i, z), at(b, i + 1, z), at(a, i + 1, z), c, 0); if (k === 9) m.quad(at(b, i, 0), at(b, i + 1, 0), at(b, i + 1, z), at(b, i, z), STONE, 28); }
      m.quad(at(b, 0, 0), at(a, 0, 0), at(a, 0, z), at(b, 0, z), STONE, 28); m.quad(at(a, K, 0), at(b, K, 0), at(b, K, z), at(a, K, z), STONE, 28); }
  }
}
/** The seats as a solid shape for the walker. */
export function theatreRing(h: Hill): P2[] | null {
  if (!h.theatre) return null; const [x, y] = h.theatre, a: P2[] = [], b: P2[] = []; for (let i = 0; i <= 14; i++) { const t = Math.PI / 2 + (i / 14) * Math.PI; a.push([x + Math.cos(t) * 17.1, y + Math.sin(t) * 17.1]); b.unshift([x + Math.cos(t) * 6.6, y + Math.sin(t) * 6.6]); } return [...a, ...b];
}

/** Grass between the two carriageways of the avenue, with a kerb, low planting and lamps. */
export function median(m: Mesh, roads: World['roads'], width: (c: string) => number): P2[] {
  const lamps: P2[] = [], av = roads.filter(r => r.avenue && r.cls !== 'path'); let n = 0;
  for (const r of av) for (let i = 1; i < r.pts.length; i++) { let a = r.pts[i - 1], b = r.pts[i]; if (a[0] > b[0]) [a, b] = [b, a]; const L = Math.hypot(b[0] - a[0], b[1] - a[1]); if (L < 2) continue; const u: P2 = [(b[0] - a[0]) / L, (b[1] - a[1]) / L], v: P2 = [-u[1], u[0]], hw = width(r.cls);
    const across = (s: number) => { const p: P2 = [a[0] + u[0] * s, a[1] + u[1] * s]; let d = 1e9; for (const o of av) for (let k = 1; k < o.pts.length; k++) { const c = o.pts[k - 1], e = o.pts[k], ex = e[0] - c[0], ey = e[1] - c[1], den = v[0] * ey - v[1] * ex; if (Math.abs(den) < 1e-6 || Math.abs(ex * u[0] + ey * u[1]) < 0.9 * Math.hypot(ex, ey)) continue; const wx = c[0] - p[0], wy = c[1] - p[1], t = (wx * ey - wy * ex) / den, f = (wx * v[1] - wy * v[0]) / den; if (f >= -0.02 && f <= 1.02 && t > 4 && t < d) d = t - width(o.cls); } return d; };
    const step = 6, P = (s: number, d: number): V3 => [a[0] + u[0] * s + v[0] * d, a[1] + u[1] * s + v[1] * d, 0];
    for (let s = 0; s < L - 0.5; s += step, n++) { const e = Math.min(L, s + step), f = across((s + e) / 2), d0 = hw + 0.5, d1 = f - 0.5; if (f > 26 || d1 - d0 < 0.8) continue;
      const q = (x: number, y: number, z: number): V3 => { const p = P(x, y); return [p[0], p[1], z]; };
      m.quad(q(s, d0 - 0.2, 0.17), q(e, d0 - 0.2, 0.17), q(e, d1 + 0.2, 0.17), q(s, d1 + 0.2, 0.17), WHITE, 0); m.quad(q(s, d0, 0.185), q(e, d0, 0.185), q(e, d1, 0.185), q(s, d1, 0.185), LAWN, 5);
      m.quad(q(s, d0 - 0.2, 0), q(e, d0 - 0.2, 0), q(e, d0 - 0.2, 0.17), q(s, d0 - 0.2, 0.17), WHITE, 0); m.quad(q(e, d1 + 0.2, 0), q(s, d1 + 0.2, 0), q(s, d1 + 0.2, 0.17), q(e, d1 + 0.2, 0.17), WHITE, 0);
      const c = q((s + e) / 2, (d0 + d1) / 2, 0); if (n % 5 === 0) { lamps.push([c[0], c[1]]); m.cylinder([c[0], c[1], 0.1], 0.08, 7.2, [0.8, 0.8, 0.78], 8, 11); for (const k of [-1, 1]) { m.box([c[0] + v[0] * (k > 0 ? 0 : -1.5) - u[0] * 0.05, c[1] + v[1] * (k > 0 ? 0 : -1.5) - u[1] * 0.05, 7.15], [u[0], u[1], 0], [v[0], v[1], 0], 0.1, 1.5, 0.09, [0.8, 0.8, 0.78], 11); m.box([c[0] + v[0] * (k > 0 ? 1.4 : -2.1) - u[0] * 0.13, c[1] + v[1] * (k > 0 ? 1.4 : -2.1) - u[1] * 0.13, 7.12], [u[0], u[1], 0], [v[0], v[1], 0], 0.26, 0.7, 0.13, [0.9, 0.9, 0.88], 11); } }
      else if (n % 5 !== 4 && d1 - d0 > 1.4) for (const k of [-1, 1]) m.blob([c[0] + u[0] * k * 1.1, c[1] + u[1] * k * 1.1, 0.55], 0.5, k > 0 ? [0.3, 0.45, 0.17] : [0.38, 0.47, 0.18], 7, n + k, 1.1, 0.8, 1); } }
  return lamps;
}
