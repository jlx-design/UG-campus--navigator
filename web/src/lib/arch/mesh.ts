// Mesh builder for the architectural layer: interleaved position, normal, colour, material id and uv.
// Materials: 0 plain, 1 glass, 2 plaster, 3 roof tiles, 4 pavers, 5 grass, 6 asphalt, 7 foliage, 8 soil, 9 gravel, 10 sign (uses uv), 11 metal, 12 tiles (floor).
export type V3 = [number, number, number];
export type RGB = [number, number, number];

export class Mesh {
  data: number[] = []; // x y z  nx ny nz  r g b  mat  u v
  get vertexCount() { return this.data.length / 12; }
  uv: [number, number] = [0, 0];
  v(p: V3, n: V3, c: RGB, s: number) { this.data.push(p[0], p[1], p[2], n[0], n[1], n[2], c[0], c[1], c[2], s, this.uv[0], this.uv[1]); }
  /** Textured quad (sign): uv rectangle u0,v0 → u1,v1 of the atlas. */
  quadUV(a: V3, b: V3, c: V3, d: V3, col: RGB, mat: number, uv: [number, number, number, number]) {
    const n = norm(cross(sub(b, a), sub(d, a)));
    const t = (p: V3, u: number, v: number) => { this.uv = [u, v]; this.v(p, n, col, mat); };
    t(a, uv[0], uv[3]); t(b, uv[2], uv[3]); t(c, uv[2], uv[1]); t(a, uv[0], uv[3]); t(c, uv[2], uv[1]); t(d, uv[0], uv[1]); this.uv = [0, 0];
  }
  /** Lumpy sphere for foliage. */
  /** Set once the plant sheet is on the graphics chip: foliage then uses its leaves. */
  static sheet: ((m: Mesh, c: V3, r: number, col: RGB, seed: number, sx: number, sz: number) => void) | null = null;
  static leafy = false; // walking mode: foliage is built from cards of leaves around a dark core
  blob(c: V3, r: number, col: RGB, mat = 7, seed = 1, sx = 1, sz = 1, level = 2) {
    if (Mesh.leafy && mat === 7) return this.leaves(c, r, col, seed, sx, sz);
    const ico = icosphere(level);
    const f = (p: V3): V3 => { const k = 1 + 0.18 * Math.sin(p[0] * 5.1 + seed) * Math.sin(p[1] * 4.3 + seed * 1.7) + 0.1 * Math.sin(p[2] * 7.7 + seed * 2.3); return [c[0] + p[0] * r * k * sx, c[1] + p[1] * r * k * sx, c[2] + p[2] * r * k * sz]; };
    for (const [a, b, d] of ico.f) { const A = f(ico.v[a]), B = f(ico.v[b]), D = f(ico.v[d]); this.v(A, ico.v[a], col, mat); this.v(B, ico.v[b], col, mat); this.v(D, ico.v[d], col, mat); }
  }
  private leaves(c: V3, r: number, col: RGB, seed: number, sx: number, sz: number) {
    if (Mesh.sheet) { Mesh.leafy = false; this.blob(c, r * 0.6, [col[0] * 0.3, col[1] * 0.32, col[2] * 0.3], 7, seed, sx, sz, 1); Mesh.leafy = true; return Mesh.sheet(this, c, r, col, seed, sx, sz); }
    Mesh.leafy = false; this.blob(c, r * 0.8, [col[0] * 0.5, col[1] * 0.5, col[2] * 0.5], 7, seed, sx, sz, 1); Mesh.leafy = true;
    let q = Math.floor(seed * 7919 + c[0] * 131 + c[1] * 317 + c[2] * 53) | 1; const R = () => { q = Math.imul(q ^ (q >>> 15), 2246822519) ^ (q << 7); return ((q >>> 0) % 100003) / 100003; };
    const size = 0.2 * r + 0.13, count = Math.round(Math.min(120, 46 + 30 * r));
    for (let i = 0; i < count; i++) {
      const z = 1 - (2 * (i + 0.5)) / count, a = i * 2.39996 + seed, k = Math.sqrt(1 - z * z), n: V3 = [Math.cos(a) * k, Math.sin(a) * k, z], e = 0.8 + 0.26 * R();
      const o: V3 = [c[0] + n[0] * r * e * sx, c[1] + n[1] * r * e * sx, c[2] + n[2] * r * e * sz], j = norm([n[0] + (R() - 0.5) * 1.3, n[1] + (R() - 0.5) * 1.3, n[2] + (R() - 0.5) * 1.3]);
      const t = norm(cross(j, Math.abs(j[2]) > 0.8 ? [1, 0, 0] : [0, 0, 1])), b = cross(j, t), g = 0.75 + 0.35 * (0.5 + 0.5 * z) + 0.2 * (R() - 0.5), w: RGB = [col[0] * g, col[1] * g, col[2] * g], u0 = Math.floor(R() * 40);
      const P = (x: number, y: number) => { this.uv = [u0 + x, y]; this.v([o[0] + (t[0] * x + b[0] * y) * size, o[1] + (t[1] * x + b[1] * y) * size, o[2] + (t[2] * x + b[2] * y) * size], n, w, 16); };
      P(-1, -1); P(1, -1); P(1, 1); P(-1, -1); P(1, 1); P(-1, 1);
    }
    this.uv = [0, 0];
  }
  tri(a: V3, b: V3, c: V3, col: RGB, shine = 0, n?: V3) {
    const nn = n || norm(cross(sub(b, a), sub(c, a)));
    this.v(a, nn, col, shine); this.v(b, nn, col, shine); this.v(c, nn, col, shine);
  }
  /** Quad a-b-c-d, counter-clockwise seen from its front. */
  quad(a: V3, b: V3, c: V3, d: V3, col: RGB, shine = 0) {
    const n = norm(cross(sub(b, a), sub(d, a)));
    this.tri(a, b, c, col, shine, n); this.tri(a, c, d, col, shine, n);
  }
  /** Axis-aligned-in-frame box: origin o, unit axes u (length), w (depth), up z. */
  box(o: V3, u: V3, w: V3, lu: number, lw: number, h: number, col: RGB, shine = 0, top = true, bottom = false) {
    const P = (a: number, b: number, c: number): V3 => [o[0] + u[0] * a + w[0] * b, o[1] + u[1] * a + w[1] * b, o[2] + c];
    const p000 = P(0, 0, 0), p100 = P(lu, 0, 0), p110 = P(lu, lw, 0), p010 = P(0, lw, 0);
    const p001 = P(0, 0, h), p101 = P(lu, 0, h), p111 = P(lu, lw, h), p011 = P(0, lw, h);
    const flip = cross([u[0], u[1], 0], [w[0], w[1], 0])[2] < 0;
    const q = (a: V3, b: V3, c: V3, d: V3) => flip ? this.quad(d, c, b, a, col, shine) : this.quad(a, b, c, d, col, shine);
    q(p000, p100, p101, p001); q(p100, p110, p111, p101); q(p110, p010, p011, p111); q(p010, p000, p001, p011);
    if (top) q(p001, p101, p111, p011);
    if (bottom) q(p010, p110, p100, p000);
  }
  cylinder(c: V3, r: number, h: number, col: RGB, seg = 10, shine = 0) {
    for (let i = 0; i < seg; i++) {
      const a0 = (i / seg) * Math.PI * 2, a1 = ((i + 1) / seg) * Math.PI * 2;
      const p0: V3 = [c[0] + Math.cos(a0) * r, c[1] + Math.sin(a0) * r, c[2]], p1: V3 = [c[0] + Math.cos(a1) * r, c[1] + Math.sin(a1) * r, c[2]];
      const n0: V3 = [Math.cos(a0), Math.sin(a0), 0], n1: V3 = [Math.cos(a1), Math.sin(a1), 0];
      const t0: V3 = [p0[0], p0[1], c[2] + h], t1: V3 = [p1[0], p1[1], c[2] + h];
      this.v(p0, n0, col, shine); this.v(p1, n1, col, shine); this.v(t1, n1, col, shine);
      this.v(p0, n0, col, shine); this.v(t1, n1, col, shine); this.v(t0, n0, col, shine);
      this.tri([c[0], c[1], c[2] + h], t0, t1, col, shine, [0, 0, 1]);
    }
  }
}

export const sub = (a: V3, b: V3): V3 => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
export const add = (a: V3, b: V3): V3 => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
export const mul = (a: V3, s: number): V3 => [a[0] * s, a[1] * s, a[2] * s];
export const cross = (a: V3, b: V3): V3 => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
export const norm = (a: V3): V3 => { const l = Math.hypot(a[0], a[1], a[2]) || 1; return [a[0] / l, a[1] / l, a[2] / l]; };

export type P2 = [number, number];
export const area2 = (r: P2[]) => { let s = 0; for (let i = 0; i < r.length; i++) { const a = r[i], b = r[(i + 1) % r.length]; s += a[0] * b[1] - b[0] * a[1]; } return s / 2; };

/** Ear-clipping triangulation of a simple CCW polygon; returns index triples. */
export function earcut(r: P2[]): [number, number, number][] {
  const idx = r.map((_, i) => i), out: [number, number, number][] = [];
  const isEar = (i0: number, i1: number, i2: number) => {
    const [a, b, c] = [r[i0], r[i1], r[i2]];
    if ((b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]) <= 1e-9) return false;
    for (const j of idx) { if (j === i0 || j === i1 || j === i2) continue; const p = r[j];
      if ([a, b, c].some(q => Math.abs(q[0] - p[0]) < 1e-6 && Math.abs(q[1] - p[1]) < 1e-6)) continue;
      const d1 = (b[0] - a[0]) * (p[1] - a[1]) - (b[1] - a[1]) * (p[0] - a[0]), d2 = (c[0] - b[0]) * (p[1] - b[1]) - (c[1] - b[1]) * (p[0] - b[0]), d3 = (a[0] - c[0]) * (p[1] - c[1]) - (a[1] - c[1]) * (p[0] - c[0]);
      if (d1 >= 0 && d2 >= 0 && d3 >= 0) return false; }
    return true;
  };
  let guard = 0;
  while (idx.length > 3 && guard++ < 5000) {
    let cut = false;
    for (let k = 0; k < idx.length; k++) { const i0 = idx[(k + idx.length - 1) % idx.length], i1 = idx[k], i2 = idx[(k + 1) % idx.length];
      if (isEar(i0, i1, i2)) { out.push([i0, i1, i2]); idx.splice(k, 1); cut = true; break; } }
    if (!cut) break;
  }
  if (idx.length === 3) out.push([idx[0], idx[1], idx[2]]);
  return out;
}

/** Offset a CCW ring inward by d (miter joins). Returns null if it collapses. */
export function inset(r: P2[], d: number): P2[] | null {
  const n = r.length, lines: { p: P2; u: P2 }[] = [];
  for (let i = 0; i < n; i++) { const a = r[i], b = r[(i + 1) % n]; const L = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1; const u: P2 = [(b[0] - a[0]) / L, (b[1] - a[1]) / L];
    lines.push({ p: [a[0] - u[1] * d, a[1] + u[0] * d], u }); }
  const out: P2[] = [];
  for (let i = 0; i < n; i++) { const A = lines[(i + n - 1) % n], B = lines[i]; const den = A.u[0] * B.u[1] - A.u[1] * B.u[0];
    if (Math.abs(den) < 1e-6) { out.push(B.p); continue; }
    const t = ((B.p[0] - A.p[0]) * B.u[1] - (B.p[1] - A.p[1]) * B.u[0]) / den; out.push([A.p[0] + A.u[0] * t, A.p[1] + A.u[1] * t]); }
  const a0 = area2(r), a1 = area2(out);
  if (a1 <= a0 * 0.12) return null;
  for (let i = 0; i < n; i++) { const e0: P2 = [r[(i + 1) % n][0] - r[i][0], r[(i + 1) % n][1] - r[i][1]], e1: P2 = [out[(i + 1) % n][0] - out[i][0], out[(i + 1) % n][1] - out[i][1]];
    if (e0[0] * e1[0] + e0[1] * e1[1] <= 0) return null; }
  return out;
}

/** Remove near-duplicate and collinear points; make CCW. */
export function cleanRing(r: P2[]): P2[] {
  let pts = r.slice(); if (pts.length > 1 && Math.hypot(pts[0][0] - pts[pts.length - 1][0], pts[0][1] - pts[pts.length - 1][1]) < 0.05) pts.pop();
  pts = pts.filter((p, i) => { const q = pts[(i + 1) % pts.length]; return Math.hypot(p[0] - q[0], p[1] - q[1]) > 0.4; });
  let changed = true;
  while (changed && pts.length > 3) { changed = false;
    for (let i = 0; i < pts.length; i++) { const a = pts[(i + pts.length - 1) % pts.length], b = pts[i], c = pts[(i + 1) % pts.length];
      const cr = (b[0] - a[0]) * (c[1] - b[1]) - (b[1] - a[1]) * (c[0] - b[0]); const l = Math.hypot(b[0] - a[0], b[1] - a[1]) * Math.hypot(c[0] - b[0], c[1] - b[1]);
      if (Math.abs(cr) / (l || 1) < 0.03) { pts.splice(i, 1); changed = true; break; } } }
  if (area2(pts) < 0) pts.reverse();
  return pts;
}

const ICO: { v: V3[]; f: [number, number, number][] }[] = [];
function icosphere(sub: number) {
  if (ICO[sub]) return ICO[sub];
  const t = (1 + Math.sqrt(5)) / 2;
  let v: V3[] = [[-1, t, 0], [1, t, 0], [-1, -t, 0], [1, -t, 0], [0, -1, t], [0, 1, t], [0, -1, -t], [0, 1, -t], [t, 0, -1], [t, 0, 1], [-t, 0, -1], [-t, 0, 1]].map(p => norm(p as V3));
  let f: [number, number, number][] = [[0, 11, 5], [0, 5, 1], [0, 1, 7], [0, 7, 10], [0, 10, 11], [1, 5, 9], [5, 11, 4], [11, 10, 2], [10, 7, 6], [7, 1, 8], [3, 9, 4], [3, 4, 2], [3, 2, 6], [3, 6, 8], [3, 8, 9], [4, 9, 5], [2, 4, 11], [6, 2, 10], [8, 6, 7], [9, 8, 1]];
  for (let s = 0; s < sub; s++) { const cache = new Map<string, number>(); const mid = (a: number, b: number) => { const k = a < b ? a + ',' + b : b + ',' + a; let i = cache.get(k); if (i === undefined) { i = v.length; v.push(norm(mul(add(v[a], v[b]), 0.5))); cache.set(k, i); } return i; };
    const nf: [number, number, number][] = []; for (const [a, b, c] of f) { const ab = mid(a, b), bc = mid(b, c), ca = mid(c, a); nf.push([a, ab, ca], [b, bc, ab], [c, ca, bc], [ab, bc, ca]); } f = nf; }
  // z-up: swap so faces are fine for any orientation (sphere)
  ICO[sub] = { v, f }; return ICO[sub];
}
