// Landmark models for walking mode (public/models), shaped from the owner's photos with soft shading baked in.
// Sizes are judged from the photos, not surveyed; sides and backs nobody has photographed are a guess.
// Model space: s along the front (left to right seen from outside), o outwards from the front wall, z up, in metres.
import { Mesh, P2, RGB, cleanRing } from './mesh';
import { COL, palm, polygon, shrub, spiky } from './environment';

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
export const SHEET_URL = 'photos/landmarks.jpg';
const HALL = { url: 'models/jna.bin', solid: [[0, 76, -13.2, 0]] as Box[], levels: 4, middle: [38, -6.6] as P2, door: 26.16, stand: 21 };
export const LANDMARKS: Landmark[] = [
  { ...HALL, id: 'jna', name: /^jean nelson aka hall$/i, board: 12 },
  { ...HALL, id: 'limann', name: /^(dr\.? )?hilla limann hall$/i, board: 14 },
  // The pond in the owner's photo is the listed fountain, so the library looks towards it.
  { id: 'balme', name: /^the balme library$/i, url: 'models/balme.bin', solid: [[-9.6, 9.6, -17, 5.2], [-37, -21, -30, 4.6], [21, 37, -30, 4.6], [-21, -9.6, -13, -2], [9.6, 21, -13, -2]], levels: 5, middle: [0, -13], door: 1.1, stand: 44, faces: { lat: 5.6510737, lng: -0.1870479 } },
  { id: 'greathall', name: /^great hall$/i, url: 'models/greathall.bin', solid: [[-15.8, 15.8, -31.6, 5.6], [-32.2, -15.8, -10, -4], [15.8, 32.2, -10, -4], [-27.8, -19.2, 4.7, 13.3]], levels: 4, middle: [0, -13], door: 0, stand: 38, away: true },
];
export const landmarkFor = (name?: string) => (name ? LANDMARKS.find(l => l.name.test(name.trim()) || (l.id === 'balme' && /^balme library$/i.test(name.trim()))) : undefined);

export async function getBytes(url: string): Promise<ArrayBuffer> { const r = await fetch(url); if (!r.ok) throw new Error(`${url}: ${r.status}`); return r.arrayBuffer(); }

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
export function garden(m: Mesh, l: Landmark, ps: Pose) {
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
    for (let s = -14.8; s < -5.8; s += 0.55) { const p = P(s, 4.7 + (Math.round(s * 7) % 3) * 0.12); spiky(m, p[0], p[1], 0.5, Math.round(s * 9), [0.3, 0.44, 0.16]); }
  } else if (l.id === 'balme') {
    slab(-40, 38, 5, 15, 0.1, [0.5, 0.51, 0.52], 6); slab(-4, 4, 5.4, 9, 0.115, [0.86, 0.79, 0.68], 12);
    for (const [a, b] of [[-38, -6], [6, 36]]) { block(a, b, 15, 15.45, 0.75, [0.64, 0.5, 0.36], 22); block(a, b, 14.95, 15.5, 0.1, [0.8, 0.76, 0.68], 0, 0.75); }
    hedge(-18, -9.5, 1.2); hedge(9.5, 20, 1.2); hedge(-7.5, -4.4, 6.6, 0.45); hedge(4.6, 7.5, 6.6, 0.45);
    for (const s of [-31, -12, 17, 34]) tall(s, 9.5, 7.2);
    for (const [s, r] of [[-20, 2.7], [23, 1.9]]) { const p = P(s, 9); m.cylinder([p[0], p[1], 0], 0.2, r * 1.5, COL.trunk, 7); for (let i = 0; i < 6; i++) m.blob([p[0] + Math.cos(i * 1.9) * r * 0.55, p[1] + Math.sin(i * 1.9) * r * 0.55, r * (1.5 + 0.22 * i)], r * 0.62, i % 2 ? COL.leafC : COL.leafA, 7, i + s, 1, 0.85); }
  } else if (l.id === 'greathall') {
    slab(-19, 32, 7, 30, 0.1, [0.84, 0.77, 0.67], 23); slab(-6, 6, 5.6, 7.4, 0.11, [0.84, 0.77, 0.67], 23);
    for (const s of [-13, 13]) block(s - 1.3, s + 1.3, 26, 27.3, 0.95, [0.93, 0.92, 0.89]);
    hedge(-15, -7.5, 6.9, 0.5); hedge(7.5, 15, 6.9, 0.5); hedge(17, 31, -2.6, 0.45);
    for (const [s, o] of [[-9.5, 27], [-16, 24], [10, 27.4], [17, 25]]) { const p = P(s, o); shrub(m, p[0], p[1], 0.9, Math.round(s + 20), true); }
    for (const s of [-9.8, 9.8]) { const p = P(s, 7.6); spiky(m, p[0], p[1], 2.2, s, [0.3, 0.44, 0.18]); }
    tall(29, 14, 8.5);
  }
}
