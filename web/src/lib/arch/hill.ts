// Legon Hill in walking mode: the ground climbs from the end of the avenue to Commonwealth Hall, and again to the Great
// Hall. Known: the hall stands on the hill at the head of the avenue, with a terraced garden before it, an open-air
// theatre behind it and the Great Hall on the summit; all on one line (pins and handbook). Heights are estimates.
import { Mesh, P2, RGB, V3 } from './mesh';
import { FOOT, LAWN, PAVE, STONE, TOP, garden, gardenPalms, solids, stepLift } from './terraces';
import { CELL, bush as flower, clump } from './flora';
import type { World, WorldBuilding } from './layer';

export interface Hill {
  /** West-going climbs: from x = a (foot) to x = b (top), rising h metres. */
  climbs: { a: number; b: number; h: number }[];
  garden: { x: number; y: number; L: number; W: number } | null; // foot of the garden, its length (westwards) and half width
  theatre: P2 | null; hall: WorldBuilding | null;
}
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
  let L = best[1] - best[0], garden: Hill['garden'] = null; if (L < 44) return null; if (L > 190) { best[0] = best[1] - 190; L = 190; }
  let W = 32; for (let x = best[0] + 2; x < best[1]; x += 4) for (const e of [-1, 1]) for (let d = 9; d < W; d += 1.5) if (!clear(x, d * e, 5)) { W = d - 1; break; }
  if (W >= 11) garden = { x: best[1], y, L, W };
  const h = Math.min(16, L * (TOP - FOOT) * 0.2), climbs = [{ a: best[1] - L * FOOT, b: best[1] - L * TOP, h }];
  const top = w.places.find(p => /^great hall$/i.test(p.name)), th = w.places.find(p => /^amphitheatre/i.test(p.name)); if (top && top.x < hall.cx - 150) climbs.push({ a: top.x + 175, b: top.x + 105, h: 5 });
  const ok = th && !w.buildings.some(b => !b.hidden && Math.hypot(b.cx - th.x, b.cy - th.y) < b.r + 20 && [0, 1, 2, 3, 4, 5, 6, 7].some(k => inside(th.x + Math.cos(k * 0.785) * 15, th.y + Math.sin(k * 0.785) * 15, b.outer)));
  return { climbs, garden, theatre: ok ? [th!.x, th!.y] : null, hall };
}

const WHITE: RGB = [0.93, 0.92, 0.88];
/** Lawn terraces, walls and the fountain keep the walker on the steps. */
export function keepOff(h: Hill | null, x: number, y: number): P2 {
  const g = h?.garden; if (!g) return [x, y]; let t = g.x - x, s = y - g.y; if (t < -1 || t > g.L || Math.abs(s) > g.W + 2) return [x, y];
  for (const [a, b, c, d] of solids(g)) { const p = 0.45, k = [t - a + p, b + p - t, s - c + p, d + p - s], m = Math.min(...k); if (m <= 0) continue; if (m === k[0]) t = a - p; else if (m === k[1]) t = b + p; else if (m === k[2]) s = c - p; else s = d + p; }
  return [g.x - t, g.y + s];
}
/** What the walker stands on above the even slope: stairs and landings. */
export const footLift = (h: Hill | null, x: number, y: number) => (h?.garden ? stepLift(h.garden, h.climbs[0].h, x, y) : 0);
export const inHill = (h: Hill | null, x: number, y: number) => { const g = h?.garden, q = h?.theatre; return !!(g && x < g.x + 2 && x > g.x - g.L - 1 && Math.abs(y - g.y) < g.W + 3) || !!(q && Math.hypot(x - q[0], y - q[1]) < 19); };
export const hillTrees = (h: Hill) => (h.garden ? gardenPalms(h.garden) : []);

export function buildHill(m: Mesh, h: Hill) {
  if (h.garden) garden(m, h.garden, h.climbs[0].h, x => heightAt(h, x));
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
      else if (Mesh.sheet && n % 5 !== 4 && d1 - d0 > 1.4) { const B = Math.min(0.9, (d1 - d0) * 0.3), T = Math.floor(n / 5) % 3; m.quad(q(s + 0.4, (d0 + d1) / 2 - B, 0.2), q(e - 0.4, (d0 + d1) / 2 - B, 0.2), q(e - 0.4, (d0 + d1) / 2 + B, 0.2), q(s + 0.4, (d0 + d1) / 2 + B, 0.2), [0.3, 0.2, 0.13], 8); for (let i = 0; i < 9; i++) { const w = q(s + 0.7 + (i * (e - s - 1.4)) / 8, (d0 + d1) / 2 + (i % 2 ? 0.28 : -0.28) * B, 0.19), W = q(s + 0.7 + (i * (e - s - 1.4)) / 8, (d0 + d1) / 2 + (i % 2 ? -0.75 : 0.75) * B, 0.19); if (i % 3 !== 2) flower(m, w[0], w[1], w[2], 0.5 + 0.1 * ((i * 7 + n) % 3), [[CELL.ixora, CELL.hibiscus, CELL.croton][T]], n * 9 + i, { n: 9 }); else clump(m, w[0], w[1], w[2], 0.9, 0.95, T ? CELL.grass : CELL.blue, n + i, 3); clump(m, W[0], W[1], W[2], 0.8, 0.36, CELL.cover, n * 3 + i, 2); } }
      else if (n % 5 !== 4 && d1 - d0 > 1.4) for (const k of [-1, 1]) m.blob([c[0] + u[0] * k * 1.1, c[1] + u[1] * k * 1.1, 0.55], 0.5, k > 0 ? [0.3, 0.45, 0.17] : [0.38, 0.47, 0.18], 7, n + k, 1.1, 0.8, 1); } }
  return lamps;
}
