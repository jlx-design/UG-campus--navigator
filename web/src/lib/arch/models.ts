// Landmark models for walking mode (public/models), shaped from the owner's photos with soft shading baked in.
// Sizes are judged from the photos, not surveyed; sides and backs nobody has photographed are a guess.
// Model space: s along the front (left to right seen from outside), o outwards from the front wall, z up, in metres.
import { BAND, WALL, kitOn } from './grounds';
import { Mesh, P2, RGB, cleanRing } from './mesh';
import { COL, palm, polygon, shrub, spiky } from './environment';

import { COURT_SOLID, balmeCourt } from './court';
import { Fit, balmeSquare, fitSquare } from './square';

type Box = [number, number, number, number]; // s0, s1, o0, o1
export interface Landmark {
  id: string; name: RegExp; url: string;
  /** Solid parts seen from above; the first is the main block. */
  solid: Box[]; levels: number;
  /** Point of the model that sits on the map position, the entrance, and how far back to stand. */
  middle: P2; door: number; stand: number;
  /** A map point the front looks at; `away` turns the front away from the nearest road; otherwise it faces the road. */
  faces?: { lat: number; lng: number }; away?: boolean;
  /** Row of the name board in the picture sheet (halls built to the same design). */
  board?: number;
}
declare const __ASSET_V__: string; const tag = typeof __ASSET_V__ === 'undefined' ? '' : `?v=${__ASSET_V__}`;
export const SHEET_URL = `photos/landmarks.jpg${tag}`;
const HALL = { url: 'models/jna.bin', solid: [[0, 76, -13.2, 0]] as Box[], levels: 4, middle: [38, -6.6] as P2, door: 26.16, stand: 21 };
export const LANDMARKS: Landmark[] = [
  { ...HALL, id: 'jna', name: /^jean nelson aka hall$/i, board: 12 },
  { ...HALL, id: 'limann', name: /^(dr\.? )?hilla limann hall$/i, board: 14 },
  // The pond in the owner's photo is the listed fountain, so the library looks towards it.
  { id: 'balme', name: /^the balme library$/i, url: 'models/balme.bin', solid: [[-9.6, 9.6, -17, 5.2], [-37, -21, -30, 4.6], [21, 37, -30, 4.6], [-21, -9.6, -13, -2], [9.6, 21, -13, -2], ...COURT_SOLID], levels: 5, middle: [0, -13], door: 0, stand: 119, faces: { lat: 5.6510737, lng: -0.1870479 } },
  { id: 'greathall', name: /^great hall$/i, url: 'models/greathall.bin', solid: [[-15.8, 15.8, -31.6, 5.6], [-32.2, -15.8, -10, -4], [15.8, 32.2, -10, -4], [-27.8, -19.2, 4.7, 13.3]], levels: 4, middle: [0, -13], door: 0, stand: 38, away: true },
];
export const landmarkFor = (name?: string) => (name ? LANDMARKS.find(l => l.name.test(name.trim()) || (l.id === 'balme' && /^balme library$/i.test(name.trim()))) : undefined);

const bytes = new Map<string, Promise<ArrayBuffer>>();
/** A model file, asked for once and shared by the map and the walk. The packed copy is a fifth of the size. */
export function getBytes(url: string): Promise<ArrayBuffer> {
  let p = bytes.get(url); if (p) return p;
  const plain = async () => { const r = await fetch(url + tag); if (!r.ok) throw new Error(`${url}: ${r.status}`); return r.arrayBuffer(); };
  const packed = async () => { const r = await fetch(`${url}z${tag}`); if (!r.ok || !r.body) throw new Error(`${url}z: ${r.status}`); return new Response(r.body.pipeThrough(new (window as any).DecompressionStream('gzip'))).arrayBuffer(); };
  p = ('DecompressionStream' in window ? packed().catch(plain) : plain()).catch(e => { bytes.delete(url); throw e; }); bytes.set(url, p); return p;
}

/** Where a model stands: origin and unit directions along the front (u) and outwards (n). */
export interface Pose { o: P2; u: P2; n: P2 }
export const at = (p: Pose, s: number, o: number): P2 => [p.o[0] + p.u[0] * s + p.n[0] * o, p.o[1] + p.u[1] * s + p.n[1] * o];
/** Puts `middle` of the model on a map point, the front looking along `dir`, squared up to the building's own walls if known. */
export function stand(l: Landmark, c: P2, dir: P2, outline?: P2[]): Pose {
  let a = Math.atan2(dir[1], dir[0]);
  if (outline) { const r = cleanRing(outline); let best = 0, wall = 0; r.forEach((p, i) => { const q = r[(i + 1) % r.length], L = Math.hypot(q[0] - p[0], q[1] - p[1]); if (L > best) { best = L; wall = Math.atan2(q[1] - p[1], q[0] - p[0]); } });
    const k = Math.round((a - wall) / (Math.PI / 2)); if (best > 12) a = wall + (k * Math.PI) / 2; }
  const n: P2 = [Math.cos(a), Math.sin(a)], u: P2 = [-n[1], n[0]];
  return { o: [c[0] - u[0] * l.middle[0] - n[0] * l.middle[1], c[1] - u[1] * l.middle[0] - n[1] * l.middle[1]], u, n };
}

/** Renderer vertices of a model at a pose. */
export function placeModel(l: Landmark, buf: ArrayBuffer, ps: Pose): Float32Array {
  const d = new DataView(buf), count = d.getUint32(0, true), { u, n } = ps, out = new Float32Array(count * 12), hall = l.board !== undefined;
  for (let i = 0, p = 20, k = 0; i < count; i++, p += 16, k += 12) {
    const [x, y] = at(ps, d.getInt16(p, true) / 250, d.getInt16(p + 2, true) / 250), ns = d.getInt8(p + 6) / 127, no = d.getInt8(p + 7) / 127, tu = d.getUint8(p + 12) / 255, tv = d.getUint8(p + 13) / 255;
    out[k] = x; out[k + 1] = y; out[k + 2] = d.getInt16(p + 4, true) / 250;
    out[k + 3] = u[0] * ns + n[0] * no; out[k + 4] = u[1] * ns + n[1] * no; out[k + 5] = d.getInt8(p + 14) / 127;
    for (let c = 0; c < 3; c++) out[k + 6 + c] = d.getUint8(p + 8 + c) / 255;
    out[k + 9] = d.getUint8(p + 11); out[k + 10] = hall ? tu * 0.5 : tu; out[k + 11] = hall ? 0.75 + tv * 0.25 : tv;
  }
  return out;
}

/** Ground and planting in front, laid out like the photos (decoration). */
export function garden(m: Mesh, l: Landmark, ps: Pose, fit?: Fit) {
  const c = l.door, P = (s: number, o: number) => at(ps, c + s, o);
  const slab = (s0: number, s1: number, o0: number, o1: number, z: number, col: RGB, mat: number) => polygon(m, [P(s0, o0), P(s1, o0), P(s1, o1), P(s0, o1)], z, col, mat);
  const block = (s0: number, s1: number, o0: number, o1: number, h: number, col: RGB, mat = 0, z = 0) => { const p = P(s0, o0); m.box([p[0], p[1], z], [ps.u[0], ps.u[1], 0], [ps.n[0], ps.n[1], 0], s1 - s0, o1 - o0, h, col, mat); };
  const hedge = (s0: number, s1: number, o: number, r = 0.55) => { for (let s = s0; s <= s1; s += r * 1.35) { const p = P(s, o); m.blob([p[0], p[1], r * 0.9], r, COL.leafC, 7, s + o, 1, 0.95); } };
  const tall = (s: number, o: number, h: number) => { const p = P(s, o); palm(m, p[0], p[1], h, s); };
  if (l.board !== undefined) {
    // name board, in the hall's colour
    const q = (s: number, z: number) => { const p = at(ps, 21.98 + s, 0.16); return [p[0], p[1], z] as [number, number, number]; };
    m.quadUV(q(1.6, 3.4), q(5.9, 3.4), q(5.9, 4.6), q(1.6, 4.6), [1, 1, 1], 15, [0.5, l.board / 16, 1, (l.board + 2) / 16]);
    slab(-c - 4, 54, 2.4, 22, 0.1, [0.5, 0.51, 0.52], 6); slab(-7, 17, 5, 17, 0.115, [0.88, 0.76, 0.64], 4); slab(-5, 5, 0, 5, 0.12, [0.86, 0.78, 0.68], 12);
    const bed = (s0: number, s1: number, o0: number, o1: number, h: number, rim: RGB) => { const t = 0.2;
      for (const [a, b, d, e] of [[s0, s1, o0, o0 + t], [s0, s1, o1 - t, o1], [s0, s0 + t, o0, o1], [s1 - t, s1, o0, o1]]) block(a, b, d, e, h, rim);
      slab(s0 + t, s1 - t, o0 + t, o1 - t, h - 0.06, [0.24, 0.19, 0.16], 8); };
    bed(-15.5, -5.2, 2.2, 5.4, 0.4, [0.66, 0.64, 0.6]); bed(5.2, 17, 2.2, 5, 0.36, [0.6, 0.58, 0.55]); bed(-9, -4.4, 8, 9.6, 0.32, [0.95, 0.94, 0.9]);
    if (l.id === 'jna') { const p = P(8.3, 3.4); m.cylinder([p[0], p[1], 0], 0.11, 8.4, COL.trunk, 8);
      for (const [z, r] of [[1.6, 1.6], [3.1, 1.36], [4.4, 1.1], [5.5, 0.92], [6.5, 0.7], [7.4, 0.56], [8.15, 0.44], [8.8, 0.32]]) m.blob([p[0], p[1], z], r, COL.leafC, 7, z, 1, 0.66); }
    for (const [s, r] of [[-6.6, 1.6], [6.1, 1.25]]) { const p = P(s, 4); m.cylinder([p[0], p[1], 0], 0.09, r, COL.trunk, 6); m.blob([p[0], p[1], r * 1.15], r, COL.leafA, 7, r * 9, 1, 0.85); }
    if (Mesh.sheet) { // planted beds, a front wall with gate piers, lamps and planters
      const k = kitOn(m, P, l.id.length * 7 + l.board), w0 = -c + 0.6, w1 = l.solid[0][1] - c - 0.6; k.bed(-15.2, -7.8, 2.5, 5.1, 0.35); k.bed(7.2, 16.7, 2.5, 4.7, 0.31); k.bed(-8.8, -4.6, 8.2, 9.4, 0.27);
      if (w0 < -17) k.bed(w0, -16, 0.2, 2.1, 0.05); if (w1 > 19) k.bed(17.5, w1, 0.2, 2.1, 0.05); for (const e of [-1, 1]) { k.planter(e * 3.4, 5.7, 0.12, 1.15); k.lamp(e * 7.9, 17.6, 0.1, 3.4); }
      const a = Math.max(w0, -26), b = Math.min(w1, 40); for (const [s0, s1] of [[a, -5.8], [18.6, b]]) if (s1 - s0 > 3) { k.box(s0, s1, 22.4, 22.8, 0, 0.62, WALL, 28); k.cope(s0 - 0.04, s1 + 0.04, 22.33, 22.87, 0.62); k.bed(s0 + 0.2, s1 - 0.2, 22.9, 24.6, 0.04); for (let s = s0; s <= s1 + 0.1; s += (s1 - s0) / Math.max(1, Math.round((s1 - s0) / 7))) k.pier(s, 22.6, 0.85, 0.3); } }
    else for (let s = -14.8; s < -5.8; s += 0.55) { const p = P(s, 4.7 + (Math.round(s * 7) % 3) * 0.12); spiky(m, p[0], p[1], 0.5, Math.round(s * 9), [0.3, 0.44, 0.16]); }
  } else if (l.id === 'balme') {
    balmeSquare(m, ps, fit ?? fitSquare(ps, [])); balmeCourt(m, ps);
    if (Mesh.sheet) { const k = kitOn(m, (s, o) => at(ps, s, o), 5); for (const e of [-1, 1]) { k.bed(e * 20.5, e * 36.5, 0.35, 2.3, 0.05); k.bed(e * 9.6, e * 19.5, 2.05, 3.7, 0.05); k.planter(e * 4.2, 5.7, 0.11, 1.2); k.lamp(e * 9.6, 9.6, 0.1, 3.4); k.bench(e * 9.4, 13, 0.1); } }
  } else if (l.id === 'greathall') {
    slab(-19, 32, 7, 30, 0.1, [0.84, 0.77, 0.67], 23); slab(-6, 6, 5.6, 7.4, 0.11, [0.84, 0.77, 0.67], 23);
    for (const s of [-13, 13]) block(s - 1.3, s + 1.3, 26, 27.3, 0.95, [0.93, 0.92, 0.89]);
    hedge(-15, -7.5, 6.9, 0.5); hedge(7.5, 15, 6.9, 0.5); hedge(17, 31, -2.6, 0.45);
    for (const [s, o] of [[-9.5, 27], [-16, 24], [10, 27.4], [17, 25]]) { const p = P(s, o); shrub(m, p[0], p[1], 0.9, Math.round(s + 20), true); }
    for (const s of [-9.8, 9.8]) { const p = P(s, 7.6); spiky(m, p[0], p[1], 2.2, s, [0.3, 0.44, 0.18]); }
    tall(29, 14, 8.5);
    if (Mesh.sheet) { const k = kitOn(m, P, 9); for (const e of [-1, 1]) { k.bed(e * 7.6, e * 15, 7.5, 9.1, 0.12); k.planter(e * 5.2, 8.3, 0.1, 1.25); k.lamp(e * 7, 16, 0.1, 3.6); k.lamp(e * 7, 26, 0.1, 3.6); k.box(e * 11.4, e * 14.6, 26, 27.3, 0.1, 0.99, WALL, 28); k.bench(e * 16.5, 18, 0.1); k.box(e * 7.2, e * 7.45, 9.6, 25, 0.1, 0.16, BAND); }
      k.box(-18.6, -9, 29.4, 29.8, 0, 0.6, WALL, 28); k.cope(-18.6, -9, 29.33, 29.87, 0.6); k.bed(-18.4, -9.2, 30, 31.7, 0.05); k.box(9, 31.6, 29.4, 29.8, 0, 0.6, WALL, 28); k.cope(9, 31.6, 29.33, 29.87, 0.6); k.bed(9.2, 31.4, 30, 31.7, 0.05); for (const s of [-18.6, -9, 9, 20.3, 31.6]) k.pier(s, 29.6, Math.abs(s) === 9 ? 1.25 : 0.85, 0.32); for (const e of [-1, 1]) { k.lamp(e * 9, 29.6, 1.38, 1.7); k.grow(e * 14, 20.5, 'frangi', 5); } }
  }
}

export interface Site { l: Landmark; pose: Pose; data: ArrayBuffer; fit?: Fit }
const hit = (x: number, y: number, r: P2[]) => { let c = false; for (let i = 0, j = r.length - 1; i < r.length; j = i++) { const a = r[i], b = r[j]; if ((a[1] > y) !== (b[1] > y) && x < ((b[0] - a[0]) * (y - a[1])) / (b[1] - a[1]) + a[0]) c = !c; } return c; };
/** Swaps the buildings we have models of into a list, on their map outline or else at their listed position. */
export function swapIn<B extends { key: string; outer: P2[]; holes: P2[][]; cx: number; cy: number; r: number; area: number; name?: string; site?: Site; hidden?: boolean }>(
  list: B[], roads: { cls: string; pts: P2[] }[], places: { id: string; name: string; x: number; y: number }[], models: Map<string, ArrayBuffer>, toLocal: (lng: number, lat: number) => P2, waters: P2[][] = []): B[] {
  const road = (p: P2): P2 => { let d = 1e9, best: P2 = [p[0], p[1] - 1]; for (const r of roads) if (r.cls !== 'path') for (let i = 1; i < r.pts.length; i++) { const a = r.pts[i - 1], b = r.pts[i], dx = b[0] - a[0], dy = b[1] - a[1], t = Math.max(0, Math.min(1, ((p[0] - a[0]) * dx + (p[1] - a[1]) * dy) / (dx * dx + dy * dy || 1))), q: P2 = [a[0] + dx * t, a[1] + dy * t], e = Math.hypot(p[0] - q[0], p[1] - q[1]); if (e < d) { d = e; best = q; } } return best; };
  for (const l of LANDMARKS) {
    const data = models.get(l.url), place = places.find(p => l.name.test(p.name));
    const named = list.filter(b => b.name && l.name.test(b.name)).sort((a, b) => b.area - a.area)[0] || (place && list.find(b => hit(place.x, place.y, b.outer) && !b.holes.some(h => hit(place.x, place.y, h))));
    if (!data || !place) continue;
    const c: P2 = named ? [named.cx, named.cy] : [place.x, place.y], to = l.faces ? toLocal(l.faces.lng, l.faces.lat) : road(c), k = l.away ? -1 : 1;
    const pose = stand(l, c, [(to[0] - c[0]) * k, (to[1] - c[1]) * k], named?.outer);
    const parts = l.solid.map(([s0, s1, o0, o1], i) => { const outer = [at(pose, s0, o1), at(pose, s1, o1), at(pose, s1, o0), at(pose, s0, o0)], m = at(pose, (s0 + s1) / 2, (o0 + o1) / 2);
      return { key: `${l.id}${i}:${Math.round(m[0])},${Math.round(m[1])}`, outer, holes: [], cx: m[0], cy: m[1], r: Math.hypot(s1 - s0, o1 - o0) / 2, area: (s1 - s0) * (o1 - o0), levels: l.levels, kind: 'generic', seed: 1, name: place.name, place: place.id, ...(i ? { hidden: true } : { site: { l, pose, data, fit: l.id === 'balme' ? fitSquare(pose, roads, waters) : undefined } }) } as unknown as B; });
    list = [...list.filter(b => b !== named && !parts.some(p => hit(b.cx, b.cy, p.outer) || (b.area < 6000 && (hit(p.cx, p.cy, b.outer) || b.outer.some(q => hit(q[0], q[1], p.outer)) || p.outer.some(q => hit(q[0], q[1], b.outer)))))), ...parts];
  }
  return list;
}
