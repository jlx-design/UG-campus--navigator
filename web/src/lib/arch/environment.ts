// Campus surroundings: ground surfaces, roads with kerbs and markings, trees, palms, shrubs, garden beds, lamps and benches.
// All decorative: placed procedurally, not from a survey.
import { CELL, SPECS, bush, clump, palmTree, tree as grown } from './flora';
import { Mesh, P2, V3, earcut, cleanRing } from './mesh';
const C = (h: string): [number, number, number] => [parseInt(h.slice(1, 3), 16) / 255, parseInt(h.slice(3, 5), 16) / 255, parseInt(h.slice(5, 7), 16) / 255];
export const COL = { grass: C('#7fa452'), asphalt: C('#5b5d61'), kerb: C('#d8d4cc'), line: C('#f1efe6'), paver: C('#c9a982'), soil: C('#9a4a32'), gravel: C('#e9e6df'), trunk: C('#6b4d33'),
  leafA: C('#4f7d34'), leafB: C('#6d9a3f'), leafC: C('#3f6a2c'), palm: C('#5c8f38'), lamp: C('#d9dbdc'), bench: C('#8a6242'), tile: C('#e7e2d9') };

export function polygon(m: Mesh, ring: P2[], z: number, col: [number, number, number], mat: number) {
  const r = cleanRing(ring); for (const [i, j, k] of earcut(r)) m.tri([r[i][0], r[i][1], z], [r[j][0], r[j][1], z], [r[k][0], r[k][1], z], col, mat, [0, 0, 1]);
}

/** A road along a polyline: asphalt, raised kerbs and sidewalks, dashed centre line. */
export function road(m: Mesh, pts: P2[], width = 7, walk = 1.8) {
  const hw = width / 2;
  for (let i = 0; i < pts.length - 1; i++) {
    const a = pts[i], b = pts[i + 1], L = Math.hypot(b[0] - a[0], b[1] - a[1]); if (L < 0.5) continue;
    const u: P2 = [(b[0] - a[0]) / L, (b[1] - a[1]) / L], n: P2 = [-u[1], u[0]];
    const at = (s: number, d: number, z: number): V3 => [a[0] + u[0] * s + n[0] * d, a[1] + u[1] * s + n[1] * d, z];
    const ext = i < pts.length - 2 ? 0.0 : 0;
    m.quad(at(0, -hw, 0.03), at(L + ext, -hw, 0.03), at(L + ext, hw, 0.03), at(0, hw, 0.03), COL.asphalt, 6);
    for (let s = 1; s < L - 1; s += 6) m.quad(at(s, -0.07, 0.05), at(Math.min(s + 3, L), -0.07, 0.05), at(Math.min(s + 3, L), 0.07, 0.05), at(s, 0.07, 0.05), COL.line);
    for (const side of [-1, 1]) {
      const k0 = side * hw, k1 = side * (hw + 0.25), w1 = side * (hw + 0.25 + walk);
      const q = (s0: number, d0: number, d1: number, z0: number, z1: number) => side > 0 ? m.quad(at(s0, d0, z0), at(L, d0, z0), at(L, d1, z1), at(s0, d1, z1), COL.kerb) : m.quad(at(s0, d1, z1), at(L, d1, z1), at(L, d0, z0), at(s0, d0, z0), COL.kerb);
      // kerb face + top, then sidewalk (pavers)
      if (side > 0) m.quad(at(0, k0, 0.03), at(L, k0, 0.03), at(L, k0, 0.18), at(0, k0, 0.18), COL.kerb); else m.quad(at(L, k0, 0.03), at(0, k0, 0.03), at(0, k0, 0.18), at(L, k0, 0.18), COL.kerb);
      q(0, k0, k1, 0.18, 0.18);
      if (side > 0) m.quad(at(0, k1, 0.16), at(L, k1, 0.16), at(L, w1, 0.16), at(0, w1, 0.16), COL.paver, 4); else m.quad(at(0, w1, 0.16), at(L, w1, 0.16), at(L, k1, 0.16), at(0, k1, 0.16), COL.paver, 4);
    }
  }
}

export function tree(m: Mesh, x: number, y: number, h: number, seed: number) {
  m.cylinder([x, y, 0], 0.18 + h * 0.012, h * 0.45, COL.trunk, 7);
  const leaf = [COL.leafA, COL.leafB, COL.leafC][seed % 3];
  const r = h * 0.28;
  m.blob([x, y, h * 0.62], r, leaf, 7, seed, 1.15, 0.9);
  for (let i = 0; i < 7; i++) { const a = seed * 2.1 + i * 0.9, rr = r * (0.75 + 0.2 * Math.sin(i * 3.3)); m.blob([x + Math.cos(a) * rr, y + Math.sin(a) * rr, h * (0.6 + 0.14 * Math.cos(i * 1.7))], r * 0.45, leaf.map(v => v * (0.85 + 0.05 * i)) as any, 7, seed + 11 + i); }
  for (let i = 0; i < 4; i++) { const a = seed * 1.3 + i * 1.57; m.blob([x + Math.cos(a) * r * 0.7, y + Math.sin(a) * r * 0.7, h * (0.5 + 0.12 * (i % 2))], r * 0.62, leaf.map(v => v * (0.9 + 0.08 * i)) as any, 7, seed + i * 3); }
}

/** Topiary spiral like the clipped conifers at hall entrances. */
export function topiary(m: Mesh, x: number, y: number, h: number, seed: number) {
  m.cylinder([x, y, 0], 0.12, h * 0.2, COL.trunk, 6);
  // spiral: a stack of tapering tiers with tight waists, like the clipped conifers at the halls
  const tiers = Math.max(5, Math.round(h / 0.9));
  for (let i = 0; i < tiers; i++) { const t = i / (tiers - 1), r = h * (0.16 - 0.11 * t) + 0.12, a = i * 1.9 + seed;
    m.blob([x + Math.cos(a) * r * 0.15, y + Math.sin(a) * r * 0.15, h * (0.2 + 0.74 * t)], r, COL.leafC.map(v => v * (0.92 + 0.12 * (i % 2))) as any, 7, seed + i, 1, 0.8); }
  m.blob([x, y, h * 0.98], 0.18, COL.leafC, 7, seed);
}

export function palm(m: Mesh, x: number, y: number, h: number, seed: number) {
  if (Mesh.sheet) return palmTree(m, x, y, h, seed, true, false);
  const lean = 0.06; let px = x, py = y;
  for (let i = 0; i < 6; i++) { const z = (i * h) / 6; m.cylinder([px, py, z], 0.21 - i * 0.008, h / 6 + 0.02, C('#93806a'), 9); px += lean * Math.cos(seed); py += lean * Math.sin(seed); }
  const top: V3 = [px, py, h];
  if (Mesh.leafy) { // feathered fronds: a curved stem with narrow leaflets hanging off both sides
    for (let i = 0; i < 15; i++) {
      const a = (i / 15) * Math.PI * 2 + seed, L = h * (0.36 + 0.06 * ((i * 7) % 3)), lift = 0.75 - 0.42 * (i % 3), d: P2 = [Math.cos(a), Math.sin(a)], s: P2 = [-d[1], d[0]];
      const at = (t: number): V3 => [top[0] + d[0] * L * t * (1 - 0.1 * t), top[1] + d[1] * L * t * (1 - 0.1 * t), top[2] + L * (lift * t - 0.95 * t * t)];
      for (let k = 1; k <= 16; k++) { const t = k / 16, p = at(t), q = at(t + 0.035), w = L * 0.24 * Math.sin(Math.PI * Math.min(0.96, 0.16 + 0.8 * t)), g = 0.72 + 0.5 * t;
        for (const e of [-1, 1]) m.tri(p, q, [p[0] + s[0] * e * w + d[0] * w * 0.55, p[1] + s[1] * e * w + d[1] * w * 0.55, p[2] - w * 0.42], [COL.palm[0] * g, COL.palm[1] * g, COL.palm[2] * g], 7, [s[0] * e * 0.3, s[1] * e * 0.3, 0.9]);
        const o = at(t - 1 / 16); m.quad([o[0] - s[0] * 0.03, o[1] - s[1] * 0.03, o[2]], [o[0] + s[0] * 0.03, o[1] + s[1] * 0.03, o[2]], [p[0] + s[0] * 0.02, p[1] + s[1] * 0.02, p[2]], [p[0] - s[0] * 0.02, p[1] - s[1] * 0.02, p[2]], C('#8a8f4a'), 0); }
    }
    return;
  }
  for (let i = 0; i < 9; i++) {
    const a = (i / 9) * Math.PI * 2 + seed, L = h * 0.42, dir: P2 = [Math.cos(a), Math.sin(a)], side: P2 = [-dir[1], dir[0]];
    const p = (t: number, w: number): V3 => [top[0] + dir[0] * L * t + side[0] * w, top[1] + dir[1] * L * t + side[1] * w, top[2] + L * (0.25 * t - 0.75 * t * t)];
    for (let k = 0; k < 4; k++) { const t0 = k / 4, t1 = (k + 1) / 4, w0 = 0.55 * Math.sin(Math.PI * Math.max(t0, 0.08)), w1 = 0.55 * Math.sin(Math.PI * t1);
      m.quad(p(t0, -w0), p(t1, -w1), p(t1, w1), p(t0, w0), COL.palm, 7); m.quad(p(t0, w0), p(t1, w1), p(t1, -w1), p(t0, -w0), COL.palm, 7); }
  }
}

export function shrub(m: Mesh, x: number, y: number, r: number, seed: number, flowers = false) {
  if (Mesh.sheet) return bush(m, x, y, 0, r * 1.35, flowers ? [CELL.hibiscus, CELL.ixora, CELL.broad] : [CELL.broad, CELL.light], seed, { n: 14 });
 
  m.blob([x, y, r * 0.55], r, [COL.leafA, COL.leafB, COL.leafC][seed % 3], 7, seed, 1, 0.65);
  if (flowers) for (let i = 0; i < 6; i++) { const a = seed + i * 1.1; m.blob([x + Math.cos(a) * r * 0.7, y + Math.sin(a) * r * 0.7, r * (0.75 + 0.2 * (i % 2))], 0.09, i % 2 ? C('#f2f2ea') : C('#e2536a'), 0, i); }
}

/** Spiky plant (agave / dracaena) */
export function spiky(m: Mesh, x: number, y: number, h: number, seed: number, col = C('#3f7f5a')) {
  if (Mesh.sheet) return clump(m, x, y, 0, h * 1.2, h * 1.05, seed % 3 ? CELL.cycad : CELL.fan, seed, 3);
 
  for (let i = 0; i < 12; i++) { const a = seed + i * 2.4, t = 0.35 + 0.65 * ((i * 7) % 12) / 12, dx = Math.cos(a) * h * 0.55 * t, dy = Math.sin(a) * h * 0.55 * t;
    const b: V3 = [x, y, 0.05], tip: V3 = [x + dx, y + dy, h * (0.5 + 0.5 * t)], s: V3 = [-Math.sin(a) * 0.05, Math.cos(a) * 0.05, 0];
    m.tri([b[0] - s[0], b[1] - s[1], b[2]], [b[0] + s[0], b[1] + s[1], b[2]], tip, col, 7); m.tri([b[0] + s[0], b[1] + s[1], b[2]], [b[0] - s[0], b[1] - s[1], b[2]], tip, col, 7); }
}

/** Garden bed: red soil, gravel patch, white stone border, plants. */
export function gardenBed(m: Mesh, cx: number, cy: number, rx: number, ry: number, seed: number) {
  const ring: P2[] = []; for (let i = 0; i < 28; i++) { const a = (i / 28) * Math.PI * 2; ring.push([cx + Math.cos(a) * rx, cy + Math.sin(a) * ry]); }
  polygon(m, ring, 0.2, COL.soil, 8);
  const g: P2[] = ring.map(([x, y]) => [cx + (x - cx) * 0.45 - rx * 0.35, cy + (y - cy) * 0.45]); polygon(m, g, 0.22, COL.gravel, 9);
  for (let i = 0; i < 28; i++) { const [x0, y0] = ring[i], [x1, y1] = ring[(i + 1) % 28];
    m.quad([x0, y0, 0.03], [x1, y1, 0.03], [x1, y1, 0.2], [x0, y0, 0.2], COL.kerb);
    for (let k = 0; k < 6; k++) { const t = k / 6; m.blob([x0 + (x1 - x0) * t, y0 + (y1 - y0) * t, 0.23], 0.07 + 0.02 * ((i + k) % 3), k % 4 ? COL.gravel : C('#d9b8a0'), 0, i * 3 + k, 1, 0.7); } }
  for (let i = 0; i < 16; i++) { const a = seed + i * 0.9, r = 0.35 + 0.5 * ((i * 5) % 7) / 7, x = cx + Math.cos(a) * rx * r, y = cy + Math.sin(a) * ry * r;
    if (i % 4 === 0) spiky(m, x, y, 1.2, i); else if (i % 4 === 1) shrub(m, x, y, 0.75, i + seed, true); else if (i % 4 === 2) spiky(m, x, y, 1.3, i + 3, C('#c2c04e')); else shrub(m, x, y, 0.5, i + seed + 1); }
}

export function lamp(m: Mesh, x: number, y: number, dir: number) {
  m.cylinder([x, y, 0], 0.08, 7.5, COL.lamp, 8, 11);
  const ex = x + Math.cos(dir) * 1.2, ey = y + Math.sin(dir) * 1.2;
  m.box([x, y, 7.3], [Math.cos(dir), Math.sin(dir), 0], [-Math.sin(dir), Math.cos(dir), 0], 1.3, 0.08, 0.08, COL.lamp, 11);
  m.box([ex - Math.cos(dir) * 0.3 - (-Math.sin(dir)) * 0.15, ey - Math.sin(dir) * 0.3 - Math.cos(dir) * 0.15, 7.15], [Math.cos(dir), Math.sin(dir), 0], [-Math.sin(dir), Math.cos(dir), 0], 0.6, 0.3, 0.15, C('#3d4247'), 11, true, true);
}

export function bench(m: Mesh, x: number, y: number, a: number) {
  const u: V3 = [Math.cos(a), Math.sin(a), 0], w: V3 = [-Math.sin(a), Math.cos(a), 0];
  const o: V3 = [x - u[0] * 0.9, y - u[1] * 0.9, 0];
  m.box([o[0], o[1], 0.42], u, w, 1.8, 0.45, 0.06, COL.bench, 0, true, true);
  m.box([o[0] + w[0] * 0.42, o[1] + w[1] * 0.42, 0.5], u, w, 1.8, 0.05, 0.4, COL.bench);
  for (const s of [0.1, 1.6]) m.box([o[0] + u[0] * s, o[1] + u[1] * s, 0], u, w, 0.08, 0.45, 0.42, C('#3a3a3a'), 11);
}

/** Royal palm: tall smooth pale trunk, green crownshaft and a full head, as along the campus roads. */
export function royalPalm(m: Mesh, x: number, y: number, h: number, seed: number) {
  if (Mesh.sheet) return palmTree(m, x, y, h, seed, true, true);
 
  const grey = C('#b3aa9b'), rings = 6; for (let i = 0; i < rings; i++) { const t = i / rings, r = 0.2 + 0.09 * Math.sin(Math.PI * (0.25 + t * 0.6)); m.cylinder([x, y, h * t], r, h / rings + 0.01, grey.map(v => v * (0.94 + 0.08 * (i % 2))) as any, 9); }
  m.cylinder([x, y, h], 0.17, 1.3, C('#6f8f45'), 8); const top: V3 = [x, y, h + 1.2];
  for (let i = 0; i < 15; i++) {
    const a = i * 2.39996 + seed, tier = i / 14, L = 3.3 + 0.5 * ((i * 5) % 3), lift = 1.05 - 1.25 * tier, d: P2 = [Math.cos(a), Math.sin(a)], s: P2 = [-d[1], d[0]];
    const at = (t: number): V3 => [top[0] + d[0] * L * t * (1 - 0.15 * t), top[1] + d[1] * L * t * (1 - 0.15 * t), top[2] + L * (lift * t - 0.8 * t * t)];
    for (let k = 1; k <= 12; k++) { const t = k / 12, p = at(t), q = at(t - 0.075), w = 0.62 * Math.sin(Math.PI * Math.min(0.95, 0.2 + 0.72 * t)), g = 0.62 + 0.45 * t;
      for (const e of [-1, 1]) m.tri(q, p, [p[0] + s[0] * e * w + d[0] * 0.2, p[1] + s[1] * e * w + d[1] * 0.2, p[2] - w * 0.6], [COL.palm[0] * g * 0.85, COL.palm[1] * g * 0.92, COL.palm[2] * g * 0.8], 7, [s[0] * e * 0.4, s[1] * e * 0.4, 0.85]); }
  }
}

/** Broad old shade tree: forked trunk under a wide, layered crown. */
export function shadeTree(m: Mesh, x: number, y: number, h: number, seed: number) {
  if (Mesh.sheet) return grown(m, x, y, { ...SPECS.broad, h, trunk: 0.034 * h, R: h * 0.52, size: 0.17 * h }, seed, true);
 
  const bark = C('#8c7a66'), leaf = [C('#46702f'), C('#527c33'), C('#3c652c')][seed % 3], R = h * 0.52; m.cylinder([x, y, 0], 0.2 + h * 0.022, h * 0.34, bark, 8);
  for (let i = 0; i < 5; i++) { const a = seed + i * 1.257, d: P2 = [Math.cos(a), Math.sin(a)], r = R * (0.5 + 0.12 * (i % 3)), z = h * (0.66 + 0.07 * (i % 2)), w = 0.1 + h * 0.006, s: P2 = [-d[1] * w, d[0] * w];
    const b0: V3 = [x, y, h * 0.3], b1: V3 = [x + d[0] * r, y + d[1] * r, z]; m.quad([b0[0] - s[0], b0[1] - s[1], b0[2]], [b0[0] + s[0], b0[1] + s[1], b0[2]], [b1[0] + s[0] * 0.5, b1[1] + s[1] * 0.5, b1[2]], [b1[0] - s[0] * 0.5, b1[1] - s[1] * 0.5, b1[2]], bark, 0); m.quad([b0[0], b0[1], b0[2] - w], [b0[0], b0[1], b0[2] + w], [b1[0], b1[1], b1[2] + w * 0.5], [b1[0], b1[1], b1[2] - w * 0.5], bark, 0);
    m.blob([x + d[0] * r, y + d[1] * r, z], R * 0.52, leaf.map(v => v * (0.9 + 0.07 * (i % 4))) as any, 7, seed + i, 1.1, 0.72, 1); }
  m.blob([x, y, h * 0.86], R * 0.6, leaf.map(v => v * 1.1) as any, 7, seed + 9, 1.1, 0.6, 1);
}

/** Yellow and red croton bushes and clipped hedges. */
export function croton(m: Mesh, x: number, y: number, r: number, seed: number) {
  if (Mesh.sheet) return bush(m, x, y, 0, r * 1.5, [seed % 3 === 1 ? CELL.hibiscus : CELL.croton], seed, { n: 13 });
  m.blob([x, y, r * 0.75], r, [C('#b7a22e'), C('#8f9a35'), C('#b0652c')][seed % 3], 7, seed, 1, 0.85); }
export function hedge(m: Mesh, a: P2, b: P2, r = 0.45) { const L = Math.hypot(b[0] - a[0], b[1] - a[1]), n = Math.max(1, Math.round(L / (r * 1.4))); for (let i = 0; i <= n; i++) m.blob([a[0] + ((b[0] - a[0]) * i) / n, a[1] + ((b[1] - a[1]) * i) / n, r * 0.9], r, COL.leafC, 7, i + a[0], 1, 0.95); }
/** Low garden wall of golden-brown stone with a pale coping. */
export function stoneWall(m: Mesh, a: P2, b: P2, h = 0.75) {
  const L = Math.hypot(b[0] - a[0], b[1] - a[1]); if (L < 0.5) return; const u: V3 = [(b[0] - a[0]) / L, (b[1] - a[1]) / L, 0], n: V3 = [-u[1], u[0], 0];
  m.box([a[0] - n[0] * 0.2, a[1] - n[1] * 0.2, 0], u, n, L, 0.4, h, C('#c39a63'), 22); m.box([a[0] - n[0] * 0.26 - u[0] * 0.05, a[1] - n[1] * 0.26 - u[1] * 0.05, h], u, n, L + 0.1, 0.52, 0.09, C('#cfc6b6'), 0);
}
/** The lily pond by the library: stone rim, dark water, lily pads, reeds and a few flowers. */
export function lilyPond(m: Mesh, cx: number, cy: number, rx: number, ry: number) {
  const N = 36, ring: P2[] = []; for (let i = 0; i < N; i++) { const a = (i / N) * Math.PI * 2; ring.push([cx + Math.cos(a) * rx, cy + Math.sin(a) * ry]); }
  polygon(m, ring, 0.1, C('#26352f'), 1); ring.forEach((p, i) => stoneWall(m, p, ring[(i + 1) % N], 0.42));
  let q = 77; const R = () => ((q = (q * 16807) % 2147483647) / 2147483647);
  for (let i = 0; i < 230; i++) { const a = R() * 6.283, d = Math.sqrt(R()) * 0.93, x = cx + Math.cos(a) * d * rx, y = cy + Math.sin(a) * d * ry, r = 0.25 + R() * 0.35, z = 0.16 + R() * 0.3, c = [C('#5f8c3c'), C('#779f49'), C('#4d7a36')][i % 3], pts: V3[] = []; const t = R() * 6;
    for (let k = 0; k < 9; k++) pts.push([x + Math.cos(t + k * 0.68) * r, y + Math.sin(t + k * 0.68) * r, z + 0.05 * Math.sin(k * 1.3 + i)]); for (let k = 1; k < 8; k++) m.tri(pts[0], pts[k], pts[k + 1], c, 0, [0, 0, 1]);
    if (i % 23 === 0) m.blob([x, y, z + 0.35], 0.14, C('#e9b3cd'), 0, i, 1, 0.8, 1); }
  for (let i = 0; i < 260; i++) { const a = -0.4 + R() * 2.0, d = 0.72 + R() * 0.22, x = cx + Math.cos(a) * d * rx, y = cy + Math.sin(a) * d * ry, h = 1 + R() * 0.8, w = 0.03, lx = (R() - 0.5) * 0.4, ly = (R() - 0.5) * 0.4; m.tri([x - w, y, 0.1], [x + w, y + w, 0.1], [x + lx, y + ly, h], C('#6d8c3e'), 0, [0, 0, 1]); }
}
