// The Legon manner, taken from the owner's photos of campus: white walls, clay-tile roofs on dark eaves, tall brown
// louvred shutters, round-arched entrances under an upper verandah, stone footings, blue name boards on posts; and the
// long hostel blocks with a balcony grid. Outlines are real map outlines; doors and windows are representative.
import { Mesh, P2, RGB, V3 } from './mesh';
import { hallGarden } from './hallcourt';
import { courtRoof, hipRoof, SignFn, STYLES } from './building';
import { businessWall, foodWall, hangingStair, leaningEdge, nursingWall } from './depts';
import { akuafoPorch, akuafoWall, annexWall, blankEnd, Design, designOf, flatTop, gableRoof, legonFront, lowAnnexWall, plainDoor, PORCH, sarbahGable, sarbahHall, sarbahWing } from './halls';

const hex = (h: string): RGB => [parseInt(h.slice(1, 3), 16) / 255, parseInt(h.slice(3, 5), 16) / 255, parseInt(h.slice(5, 7), 16) / 255];
const WHITE = hex('#f6f2ea'), SHADE = hex('#ded8cc'), DARK = hex('#2a201b'), LOUVRE = hex('#3f2d25'), STONE = hex('#c39a63'), CAP = hex('#cfc7b8'), FLOORC = hex('#b9ab98'), GLASS = hex('#232a33'), AC = hex('#dcdcd8');
const F = 3.3;
export interface LegonOpts { levels: number; seed: number; name?: string; kind: string; area: number; sign: SignFn | null; /** Which wall holds the entrance; the longest if not given. */ front?: number; /** One of the first halls, with a planted court and a three-arch gatehouse. */ old?: boolean; /** Design worked out from the place on the map, when the name alone does not say it. */ design?: Design; /** Where the hall's courtyard is, for a hall made of separate blocks. */ court?: P2 }
export const OLD = /\b(legon|akuafo|commonwealth|volta|mensah sarbah|sarbah) (hall )?(main|hall)\b/i;
export const isOld = (name = '') => OLD.test(name) && !/annex|church|chapel|mosque|library|dinn?ing|joint|field|ict|laundromat|caf|car park/i.test(name);
/** The part standing forward of a front, on the two halls that have one here: its half width and how far it comes out. */
export const gatehouse = (L: number, levels: number, area: number, name = '') => (L > 27 && levels <= 3 && area > 380 && /^commonwealth hall/i.test(name) ? { half: 7.9, out: 2.2 } : L > 16 && designOf(name) === 'akuafo' ? PORCH : null);

type Pt = (s: number, z: number, d: number) => V3;
/** One wall seen from outside: s runs left to right, d outwards. */
export function frame(a: P2, b: P2) {
  const L = Math.hypot(b[0] - a[0], b[1] - a[1]), u: P2 = [(b[0] - a[0]) / L, (b[1] - a[1]) / L], n: P2 = [u[1], -u[0]];
  const P: Pt = (s, z, d) => [a[0] + u[0] * s + n[0] * d, a[1] + u[1] * s + n[1] * d, z];
  return { L, P };
}
export function kit(m: Mesh, P: Pt) {
  const face = (s0: number, s1: number, z0: number, z1: number, d: number, c: RGB, mat = 2) => { if (s1 - s0 > 0.01 && z1 - z0 > 0.01) m.quad(P(s0, z0, d), P(s1, z0, d), P(s1, z1, d), P(s0, z1, d), c, mat); };
  const flat = (s0: number, s1: number, z: number, d0: number, d1: number, c: RGB, mat = 0, up = true) => up ? m.quad(P(s0, z, d1), P(s1, z, d1), P(s1, z, d0), P(s0, z, d0), c, mat) : m.quad(P(s0, z, d0), P(s1, z, d0), P(s1, z, d1), P(s0, z, d1), c, mat);
  const side = (s: number, z0: number, z1: number, d0: number, d1: number, c: RGB, right: boolean, mat = 2) => right ? m.quad(P(s, z0, d1), P(s, z0, d0), P(s, z1, d0), P(s, z1, d1), c, mat) : m.quad(P(s, z0, d0), P(s, z0, d1), P(s, z1, d1), P(s, z1, d0), c, mat);
  /** Solid bar standing off the wall. */
  const bar = (s0: number, s1: number, z0: number, z1: number, d0: number, d1: number, c: RGB, mat = 0) => { face(s0, s1, z0, z1, d1, c, mat); flat(s0, s1, z1, d0, d1, c, mat); flat(s0, s1, z0, d0, d1, c, mat, false); side(s0, z0, z1, d0, d1, c, false, mat); side(s1, z0, z1, d0, d1, c, true, mat); };
  /** Inner faces of an opening going `t` into the wall. */
  const reveal = (s0: number, s1: number, z0: number, z1: number, t: number) => { side(s0, z0, z1, -t, 0, SHADE, true); side(s1, z0, z1, -t, 0, SHADE, false); flat(s0, s1, z0, -t, 0, SHADE, 2); flat(s0, s1, z1, -t, 0, SHADE, 2, false); };
  /** Shutter leaf standing ajar: hinged at s, d = 0, free edge at s1, d1. Seen from both sides. */
  const leaf = (s0: number, s1: number, z0: number, z1: number, d1: number, c: RGB) => { m.quad(P(s0, z0, 0.02), P(s1, z0, d1), P(s1, z1, d1), P(s0, z1, 0.02), c, 24); m.quad(P(s1, z0, d1), P(s0, z0, 0.02), P(s0, z1, 0.02), P(s1, z1, d1), c, 24); };
  return { face, flat, side, bar, reveal, leaf };
}
type K = ReturnType<typeof kit>;
/** Fine detail is only drawn in walking mode, where walls are seen from close by. */
const fine = () => Mesh.leafy && !!Mesh.sheet;
const TRIM = hex('#e4ddd0');
/** Rafter ends under the eaves, a gutter along them and rain pipes down the corners. */
export function eaves(m: Mesh, P: Pt, L: number, top: number, over: number, pipes = true) {
  if (!fine() || L < 1.5) return; const k = kit(m, P), n = Math.max(1, Math.round(L / 0.95)), g = hex('#8f8d88');
  for (let i = 0; i <= n; i++) { const s = Math.max(0.05, Math.min(L - 0.05, (L * i) / n)); k.bar(s - 0.045, s + 0.045, top - 0.15, top, 0, over - 0.05, hex('#3a2a22')); }
  k.bar(-over * 0.6, L + over * 0.6, top + 0.12, top + 0.25, over, over + 0.13, g, 11);
  if (pipes && L > 9) for (const s of [0.3, L - 0.42]) { k.bar(s, s + 0.1, 0.1, top - 0.1, 0.09, 0.19, hex('#d6d2c8'), 11); for (let z = 1.2; z < top - 0.5; z += 2.4) k.bar(s - 0.04, s + 0.14, z, z + 0.06, 0, 0.21, g, 11); }
}
/** A slim band standing off the wall. */
const band = (k: K, s0: number, s1: number, z: number, h: number, d: number) => { if (fine()) k.bar(s0, s1, z, z + h, 0, d, TRIM, 31); };

/** Wall panel with a row of openings cut out: solid below, above and between. */
function panel(k: K, s0: number, s1: number, z0: number, z1: number, d: number, holes: [number, number][], h0: number, h1: number) {
  if (!holes.length) return k.face(s0, s1, z0, z1, d, WHITE);
  k.face(s0, s1, z0, h0, d, WHITE); k.face(s0, s1, h1, z1, d, WHITE); let at = s0;
  for (const [a, b] of holes) { k.face(at, a, h0, h1, d, WHITE); at = b; } k.face(at, s1, h0, h1, d, WHITE);
}

function shutters(k: K, a: number, b: number, z0: number, z1: number, h: number) {
  k.reveal(a, b, z0, z1, 0.18); const mid = (a + b) / 2, way = fine() ? (h * 7) % 10 : -1;
  if (way === 3 || way === 6) { // one or both leaves ajar, a dim room and glass behind
    k.face(a, b, z0, z1, -0.18, GLASS, 1); const w = mid - a; k.leaf(a, a + w * 0.5, z0, z1, w * 0.86, LOUVRE); if (way === 6) k.leaf(b, b - w * 0.72, z0, z1, w * 0.68, LOUVRE); else k.face(mid + 0.015, b, z0, z1, -0.08, LOUVRE, 24);
  } else if (way === 8) { // glass blades behind an iron grille
    k.face(a, b, z0, z1, -0.18, [0.03, 0.035, 0.04], 0); const n = Math.max(4, Math.round((z1 - z0) / 0.16)); for (let i = 0; i < n; i++) { const z = z0 + ((z1 - z0) * i) / n; k.bar(a + 0.05, b - 0.05, z + 0.02, z + (z1 - z0) / n - 0.02, -0.16, -0.12, [0.32, 0.37, 0.38], 1); } for (let s = a + 0.12; s < b; s += 0.16) k.face(s - 0.009, s + 0.009, z0, z1, -0.05, DARK, 11); for (const z of [z0 + 0.35, z1 - 0.35]) k.face(a, b, z, z + 0.025, -0.045, DARK, 11);
  } else if (h % 5 === 1) { // open: leaves folded back on the wall, glass behind bars
    k.face(a, b, z0, z1, -0.18, GLASS, 1); k.bar(a - (mid - a) - 0.03, a - 0.03, z0, z1, 0, 0.06, LOUVRE, 24); k.bar(b + 0.03, b + (b - mid) + 0.03, z0, z1, 0, 0.06, LOUVRE, 24);
    for (const s of [mid, a + 0.04, b - 0.04]) k.face(s - 0.03, s + 0.03, z0, z1, -0.12, DARK, 0); k.face(a, b, (z0 + z1) / 2 - 0.03, (z0 + z1) / 2 + 0.03, -0.12, DARK, 0);
  } else { k.face(a, mid - 0.015, z0, z1, -0.08, LOUVRE, 24); k.face(mid + 0.015, b, z0, z1, -0.08, LOUVRE, 24); k.face(mid - 0.015, mid + 0.015, z0, z1, -0.12, DARK, 0); }
  k.bar(a - 0.08, b + 0.08, z0 - 0.09, z0, 0, 0.1, CAP);
  }
function airCon(k: K, s: number, z: number) { k.bar(s, s + 0.85, z, z + 0.6, 0.1, 0.45, AC); k.face(s + 0.08, s + 0.55, z + 0.06, z + 0.54, 0.46, hex('#8b8d8c'), 0); }

/** Plain stretch of wall: shutters in every bay, a stone footing and a dark line under the eaves. */
function plain(m: Mesh, P: Pt, s0: number, s1: number, levels: number, top: number, seed: number, from = 0) {
  const k = kit(m, P), L = s1 - s0, bays = Math.max(0, Math.floor((L - 0.8) / 2.9));
  for (let f = from; f < levels; f++) {
    const z0 = f ? f * F + 0.2 : 0, z1 = f === levels - 1 ? top : (f + 1) * F + 0.2, base = f * F + 0.2, holes: [number, number][] = [], slim = (seed + f) % 4 === 2;
    for (let i = 0; i < bays; i++) { const c = s0 + (L * (i + 0.5)) / bays, w = slim ? 0.4 : 0.58; holes.push([c - w, c + w]); }
    const h0 = base + (slim ? 1.0 : 0.8), h1 = base + 2.6; panel(k, s0, s1, z0, z1, 0, holes, h0, h1);
    holes.forEach(([a, b], i) => { const h = (seed * 7 + f * 13 + i * 5) % 41; shutters(k, a, b, h0, h1, h); if (h % 9 === 4 && L / bays > 2.7) airCon(k, b + 0.22, h0 - 0.1); });
  }
  
}

/** Round arches at ground level opening on a deep porch, with a verandah of square posts above. */
export function entrance(m: Mesh, P: Pt, s0: number, s1: number, levels: number, top: number, bays: number) {
  const k = kit(m, P), W = (s1 - s0) / bays, R = Math.min(1.6, W * 0.42), sp = 1.15, D = 2.6, first = levels > 1 ? F + 0.2 : top, N = 12;
  for (let i = 0; i < bays; i++) {
    const a = s0 + i * W, c = a + W / 2; k.face(a, c - R, 0, first, 0, WHITE); k.face(c + R, a + W, 0, first, 0, WHITE);
    k.side(c - R, 0, sp, -0.55, 0, SHADE, true); k.side(c + R, 0, sp, -0.55, 0, SHADE, false);
    for (let j = 0; j < N; j++) { const t0 = Math.PI * (1 - j / N), t1 = Math.PI * (1 - (j + 1) / N), x0 = c + R * Math.cos(t0), x1 = c + R * Math.cos(t1), y0 = sp + R * Math.sin(t0), y1 = sp + R * Math.sin(t1);
      m.quad(P(x0, y0, 0), P(x1, y1, 0), P(x1, first, 0), P(x0, first, 0), WHITE, 2); m.quad(P(x0, y0, 0), P(x0, y0, -0.55), P(x1, y1, -0.55), P(x1, y1, 0), SHADE, 2); }
    if (fine()) { for (let j = 0; j < N; j++) { const t0 = Math.PI * (1 - j / N), t1 = Math.PI * (1 - (j + 1) / N), q = (t: number, r: number, d: number) => P(c + r * Math.cos(t), sp + r * Math.sin(t), d), w = 0.2; m.quad(q(t0, R, 0.06), q(t1, R, 0.06), q(t1, R + w, 0.06), q(t0, R + w, 0.06), TRIM, 31); m.quad(q(t0, R + w, 0.06), q(t1, R + w, 0.06), q(t1, R + w, 0), q(t0, R + w, 0), TRIM, 31); m.quad(q(t0, R, 0), q(t1, R, 0), q(t1, R, 0.06), q(t0, R, 0.06), TRIM, 31); }
      for (const e of [-1, 1]) { const x = c + e * R, w = e * 0.24; k.bar(Math.min(x, x + w), Math.max(x, x + w), sp - 0.12, sp, 0, 0.1, TRIM, 31); k.bar(Math.min(x, x + w), Math.max(x, x + w), 0.12, sp - 0.12, 0, 0.04, WHITE, 2); k.bar(Math.min(x, x + w * 1.2), Math.max(x, x + w * 1.2), 0.12, 0.34, 0, 0.09, CAP, 31); }
      k.bar(c - 0.012, c + 0.012, first - 0.55, first - 0.05, -1.4, -1.37, DARK, 11); k.bar(c - 0.13, c + 0.13, first - 0.85, first - 0.55, -1.52, -1.26, hex('#f3e6c4'), 0); k.bar(c - 0.16, c + 0.16, first - 0.55, first - 0.5, -1.55, -1.23, DARK, 11); } // raised ring, springing blocks, a lantern in the porch
    const door = i === Math.floor(bays / 2), hw = door ? 1.0 : 0.7; // porch back wall
    if (door) { k.face(c - hw, c + hw, 0.12, 2.6, -D + 0.02, LOUVRE, 24); k.face(c - 0.55, c + 0.55, 0.12, 2.3, -D + 0.04, GLASS, 1); k.face(c - 0.03, c + 0.03, 0.12, 2.3, -D + 0.06, DARK, 0); }
    else k.face(c - hw, c + hw, 0.9, 2.6, -D + 0.02, LOUVRE, 24);
  }
  k.face(s0, s1, 0, first, -D, SHADE); k.flat(s0, s1, 0.12, -D, 0.35, FLOORC, 12); k.face(s0, s1, 0, 0.12, 0.35, CAP, 0); k.flat(s0, s1, first - 0.05, -D, -0.02, SHADE, 2, false); k.side(s0, 0, first, -D, 0, SHADE, true); k.side(s1, 0, first, -D, 0, SHADE, false);
  for (let f = 1; f < levels; f++) {
    const z = f * F + 0.2, end = f === levels - 1 ? top : z + F, rail = z + 1.0, head = Math.min(end - 0.2, z + 2.85), D2 = 1.7, p = 0.24;
    band(k, s0, s1, z - 0.12, 0.16, 0.09); if (fine()) for (let i = 0; i < bays; i++) { const a = s0 + i * W + p + 0.16, b = a + W - 2 * p - 0.32; for (const [x0, x1, y0, y1] of [[a, b, z + 0.2, z + 0.25], [a, b, rail - 0.2, rail - 0.15], [a, a + 0.05, z + 0.25, rail - 0.2], [b - 0.05, b, z + 0.25, rail - 0.2]]) k.bar(x0, x1, y0, y1, 0, 0.03, TRIM, 31); }
    k.face(s0, s1, z, rail, 0, WHITE); k.bar(s0, s1, rail, rail + 0.09, -0.12, 0.12, DARK); k.face(s0, s1, head, end, 0, WHITE); k.flat(s0, s1, head, -D2, 0, SHADE, 2, false); k.face(s0, s1, z, head, -D2, SHADE); k.flat(s0, s1, z, -D2, 0, FLOORC, 0);
    for (let i = 0; i <= bays; i++) { const s = Math.max(s0 + p, Math.min(s1 - p, s0 + i * W)); k.face(s - p, s + p, rail, head, 0, WHITE); k.side(s - p, rail, head, -0.45, 0, SHADE, false); k.side(s + p, rail, head, -0.45, 0, SHADE, true); if (fine()) { k.bar(s - p - 0.05, s + p + 0.05, head - 0.13, head, 0, 0.06, TRIM, 31); k.bar(s - p - 0.04, s + p + 0.04, rail + 0.09, rail + 0.2, 0, 0.05, TRIM, 31); } }
    k.side(s0, z, head, -D2, 0, SHADE, true); k.side(s1, z, head, -D2, 0, SHADE, false);
    for (let i = 0; i < bays; i++) for (const e of [0.3, 0.7]) { const c = s0 + (i + e) * W; k.face(c - 0.5, c + 0.5, z + 0.9, z + 2.45, -D2 + 0.02, LOUVRE, 24); }
  }
}

/** Verandah on slim posts, along the inside of a courtyard. */
function verandah(m: Mesh, P: Pt, L: number, levels: number, top: number) {
  const k = kit(m, P), bays = Math.max(1, Math.round(L / 3.2)), W = L / bays, D = 1.6;
  for (let f = 0; f < levels; f++) {
    const z = f ? f * F + 0.2 : 0, end = f === levels - 1 ? top : (f + 1) * F + 0.2, rail = f ? z + 1.0 : 0.15, head = end - 0.45;
    k.face(0, L, z, rail, 0, WHITE); if (f) k.bar(0, L, rail, rail + 0.08, -0.1, 0.1, DARK); k.face(0, L, head, end, 0, WHITE); k.flat(0, L, head, -D, 0, SHADE, 2, false); k.face(0, L, z, head, -D, SHADE); k.flat(0, L, z + 0.1, -D, 0, FLOORC, 12);
    for (let i = 0; i <= bays; i++) { const s = Math.max(0.16, Math.min(L - 0.16, i * W)); k.face(s - 0.16, s + 0.16, rail, head, 0, WHITE); k.side(s - 0.16, rail, head, -0.32, 0, SHADE, false); k.side(s + 0.16, rail, head, -0.32, 0, SHADE, true); }
    for (let i = 0; i < bays; i++) { const c = (i + 0.5) * W, dr = (i + f) % 3 === 0; k.face(c - 0.5, c + 0.5, z + (dr ? 0.1 : 0.95), z + 2.5, -D + 0.02, LOUVRE, 24); }
  }
}

/** The hall's great room along one side of the court: tall doors between slim fins, a strip of barred windows under the eaves. */
function dining(m: Mesh, P: Pt, L: number, levels: number, top: number) {
  const k = kit(m, P), n = Math.max(3, Math.round(L / 3.9)), W = L / n, D = 0.5, z1 = Math.min(3.0, top - 1.8), hi0 = top - 1.35, hi1 = top - 0.35;
  k.face(0, L, hi1, top, 0, WHITE); k.flat(0, L, hi1, -D, 0, SHADE, 2, false); k.flat(0, L, 0.1, -D, 0.5, FLOORC, 12);
  for (let i = 0; i < n; i++) { const a = i * W, c = a + W / 2, door = i % 2 === 0, w = door ? 1.05 : 0.55, z0 = door ? 0.12 : 0.9;
    k.face(a, c - w, 0, hi0, -D, WHITE); k.face(c + w, a + W, 0, hi0, -D, WHITE); k.face(c - w, c + w, z1, hi0, -D, WHITE); if (!door) k.face(c - w, c + w, 0, z0, -D, WHITE);
    k.face(c - w, c + w, z0, z1, -D - 0.12, DARK, 1); for (let q = 0; q <= (door ? 4 : 2); q++) { const x = c - w + (2 * w * q) / (door ? 4 : 2); k.face(Math.max(c - w, x - 0.05), Math.min(c + w, x + 0.05), z0, z1, -D - 0.08, LOUVRE, 0); } if (door) k.face(c - w, c + w, z0, 0.95, -D - 0.07, LOUVRE, 24);
    k.face(a, a + W, hi0, hi1, -D, GLASS, 1); for (let q = 0; q < 9; q++) k.face(a + (W * (q + 0.5)) / 9 - 0.03, a + (W * (q + 0.5)) / 9 + 0.03, hi0, hi1, -D + 0.03, DARK, 0); k.bar(a, a + W, hi0 - 0.1, hi0, -D, -D + 0.14, WHITE, 2); }
  for (let i = 0; i <= n; i++) { const s = Math.max(0.13, Math.min(L - 0.13, i * W)); k.bar(s - 0.13, s + 0.13, 0, hi1, -D, 0, WHITE, 2); }
}

/** Hostel block face: a grid of deep balconies between white fins, coloured dado, shuttered ground floor. */
function grid(m: Mesh, P: Pt, L: number, levels: number, top: number, tint: RGB) {
  const k = kit(m, P), bays = Math.max(1, Math.round((L - 0.6) / 3.5)), W = L / bays, D = 1.5;
  k.face(0, L, 0, 0.35, -1.1, CAP); k.face(0, L, 0.35, F + 0.2, -1.1, LOUVRE, 24); k.flat(0, L, F + 0.2, -1.1, 0, SHADE, 2, false); k.flat(0, L, 0.06, -1.1, 0.3, FLOORC, 12);
  for (let i = 0; i <= bays; i += 2) { const s = Math.max(0.2, Math.min(L - 0.2, i * W)); k.bar(s - 0.2, s + 0.2, 0, F + 0.2, -0.45, -0.02, WHITE, 2); }
  for (let f = 1; f < levels; f++) {
    const z = f * F + 0.2, end = f === levels - 1 ? top : z + F;
    band(k, 0, L, z - 0.1, 0.16, 0.07); if (fine()) { k.bar(0, L, z + 1.05, z + 1.12, -0.18, 0.05, TRIM, 31); band(k, 0, L, z + 2.85, 0.07, 0.04); for (let i = 0; i < bays; i++) if ((i * 7 + f * 3 + Math.round(L)) % 5 === 1) { const s = i * W + W * 0.55; k.bar(s, s + 0.8, z + 2.15, z + 2.6, -D + 0.02, -D + 0.32, AC, 0); } }
    k.face(0, L, z, z + 1.05, 0, WHITE); k.flat(0, L, z + 1.05, -0.14, 0, WHITE, 2); k.face(0, L, z + 2.85, end, 0, WHITE); k.flat(0, L, z + 2.85, -D, 0, SHADE, 2, false);
    k.face(0, L, z + 1.0, z + 1.5, -D, tint); k.face(0, L, z + 1.5, z + 2.85, -D, SHADE);
    for (let i = 0; i < bays; i++) { const a = i * W, c = a + W / 2; k.face(c - W * 0.36, c + W * 0.1, z + 1.35, z + 2.5, -D + 0.02, GLASS, 1); k.face(c + W * 0.16, c + W * 0.38, z + 1, z + 2.5, -D + 0.02, LOUVRE, 24);
      for (const e of [0.2, 0.62]) k.face(a + W * e, a + W * (e + 0.2), z + 0.2, z + 0.27, 0.01, DARK, 0);
      k.side(a + 0.09, z + 1.05, z + 2.85, -D, 0, SHADE, true); if (i) k.side(a - 0.09, z + 1.05, z + 2.85, -D, 0, SHADE, false); k.face(a - (i ? 0.09 : 0), a + 0.09, z + 1.05, z + 2.85, 0, WHITE); }
    k.face(L - 0.09, L, z + 1.05, z + 2.85, 0, WHITE); k.side(L - 0.09, z + 1.05, z + 2.85, -D, 0, SHADE, false);
  }
}

/** Blue board on two posts, like the one at Akuafo Hall. */
function board(m: Mesh, P: Pt, s: number, d: number, uv: [number, number, number, number]) {
  const k = kit(m, P), steel = hex('#8d8f90'); for (const x of [s - 1.55, s + 1.55]) k.bar(x - 0.035, x + 0.035, 0, 1.75, d - 0.04, d + 0.03, steel); k.bar(s - 1.55, s + 1.55, 1.68, 1.75, d - 0.04, d + 0.03, steel);
  k.face(s - 1.48, s + 1.48, 1.12, 1.6, d, hex('#22408c'), 0); m.quadUV(P(s - 1.48, 1.12, d + 0.02), P(s + 1.48, 1.12, d + 0.02), P(s + 1.48, 1.6, d + 0.02), P(s - 1.48, 1.6, d + 0.02), [1, 1, 1], 10, uv); m.quad(P(s + 1.48, 1.12, d - 0.03), P(s - 1.48, 1.12, d - 0.03), P(s - 1.48, 1.6, d - 0.03), P(s + 1.48, 1.6, d - 0.03), hex('#22408c'), 0);
}

export const isBlock = (levels: number, area: number) => levels >= 4 && area > 260;
export function longest(r: P2[]) { let i = 0, best = 0; r.forEach((p, k) => { const q = r[(k + 1) % r.length], L = Math.hypot(q[0] - p[0], q[1] - p[1]); if (L > best) { best = L; i = k; } }); return i; }

export function buildLegon(m: Mesh, outer: P2[], holes: P2[][], o: LegonOpts) {
  const levels = Math.max(1, Math.min(10, Math.round(o.levels))), top = levels * F + 0.25, front = o.front ?? longest(outer), block = isBlock(levels, o.area), look = o.design ?? designOf(o.name), long = Math.max(...outer.map((p, i) => Math.hypot(outer[(i + 1) % outer.length][0] - p[0], outer[(i + 1) % outer.length][1] - p[1]))), tint = /annex b/i.test(o.name || '') ? hex('#a5d3b0') : hex('#efc98c');
  const name = (P: Pt, L: number) => { if (o.name && o.sign && L > 5) { const uv = o.sign(o.name); if (uv) board(m, P, Math.min(L - 2, L / 2 + Math.min(L * 0.3, fine() ? 6.6 : 5)), fine() ? (gatehouse(L, levels, o.area, o.name) ? 7.2 : 4.9) : 3.6, uv); } };
  if (look === 'annex') { outer.forEach((a, i) => { const { L, P } = frame(a, outer[(i + 1) % outer.length]); if (L < 0.3) return; if (L > 18 || L > long * 0.6) annexWall(m, P, L, levels, top, tint, outer.length === 4 && L > 40 ? (i < 2 ? 'start' : 'end') : null); else blankEnd(m, P, L, top); if (i === front) name(P, L); }); flatTop(m, outer, top); return; }
  let inner = -1; if (o.court && look === 'sarbah') { let best = 1e9; outer.forEach((a, i) => { const b = outer[(i + 1) % outer.length], L = Math.hypot(b[0] - a[0], b[1] - a[1]), x = (a[0] + b[0]) / 2, y = (a[1] + b[1]) / 2; if (L < 16) return; const f = (((b[1] - a[1]) / L) * (o.court![0] - x) - ((b[0] - a[0]) / L) * (o.court![1] - y)), w = Math.hypot(o.court![0] - x, o.court![1] - y); if (f > 0 && w < best) { best = w; inner = i; } }); }
  const hall = (d: Design, P: Pt, L: number, front: boolean) => {
    if (d === 'legon') { const h = 6.4; if (front && L > 16) { plain(m, P, 0, L / 2 - h, levels, top, o.seed); legonFront(m, P, L / 2 - h, L / 2 + h, top); plain(m, P, L / 2 + h, L, levels, top, o.seed + 3); } else plain(m, P, 0, L, levels, top, o.seed + 1); }
    else if (d === 'akuafo') { akuafoWall(m, P, 0, L, top, front ? L / 2 - 5.4 : -1); if (front && L > 16) akuafoPorch(m, P, L / 2); }
    else if (d === 'annexLow') { if (L > 18 || L > long * 0.6) lowAnnexWall(m, P, L, levels, top); else blankEnd(m, P, L, top); }
    else if (d === 'food') foodWall(m, P, L, levels, top, front);
    else if (d === 'nursing') nursingWall(m, P, L, levels, top, L > long * 0.5, front);
    else if (d === 'business') businessWall(m, P, L, levels, top, front);
    else if (d === 'ugcs') { if (front && L > 9) { const c = L / 2; plain(m, P, 0, c - 1.9, levels, top, o.seed); plain(m, P, c + 1.9, L, levels, top, o.seed + 3); kit(m, P).face(c - 1.9, c + 1.9, 0, top, 0, WHITE); plainDoor(m, P, c); if (L > 20 && levels > 1) hangingStair(m, P, L - 8, levels); } else plain(m, P, 0, L, levels, top, o.seed + 1); }
    else if (front && L > 30) { sarbahGable(m, P, 0.6, 9.8, levels, top); kit(m, P).face(0, 0.6, 0, top, 0, WHITE); sarbahWing(m, P, 9.8, L - 9.8, levels, top); sarbahGable(m, P, L - 9.8, L - 0.6, levels, top); kit(m, P).face(L - 0.6, L, 0, top, 0, WHITE); plainDoor(m, P, L / 2); }
    else sarbahWing(m, P, 0, L, levels, top);
  };
  outer.forEach((a, i) => {
    const b = outer[(i + 1) % outer.length], { L, P } = frame(a, b); if (L < 0.3) return; const flat = !holes.length && (look === 'food' || look === 'nursing' || look === 'business'); if (!flat) eaves(m, P, L, top, holes.length ? 0.6 : 1.0, !look); if (look === 'legon') kit(m, P).bar(-0.5, L + 0.5, top - 0.02, top + 0.34, 0, 0.66, hex('#1f1917'));
    if (look && i === inner) sarbahHall(m, P, L, top);
    else if (look) { hall(look, P, L, i === front); }
    else if (i === front && gatehouse(L, levels, o.area, o.name)) {
      const { half, out } = gatehouse(L, levels, o.area, o.name)!, c = L / 2, s0 = c - half, s1 = c + half, up = top + 0.55, Q: Pt = (s, z, d) => P(s, z, d + out), k = kit(m, Q);
      plain(m, P, 0, s0, levels, top, o.seed + i); plain(m, P, s1, L, levels, top, o.seed + i + 3);
      entrance(m, Q, s0 + 1.5, s1 - 1.5, levels, up, 3); for (const [a, b] of [[s0, s0 + 1.5], [s1 - 1.5, s1]]) { k.face(a, b, 0, up, 0, WHITE); k.bar(a, b, 0, 0.45, 0, 0.06, STONE, 22); }
      k.side(s0, 0, up, -out, 0, WHITE, false); k.side(s1, 0, up, -out, 0, WHITE, true);
      const g = (s: number, d: number): P2 => { const p = P(s, 0, d); return [p[0], p[1]]; }; hipRoof(m, [g(s0, out), g(s1, out), g(s1, -5.5), g(s0, -5.5)], up, { ...STYLES.generic, trim: hex('#3a2a22') });
      for (const [x, d] of [[s0 + 0.7, out + 0.7], [s0 + 5.3, out + 0.7], [s1 - 5.3, out + 0.7], [s1 - 0.7, out + 0.7]]) { const p = P(x, 0, d); m.cylinder(p, 0.24, 0.42, hex('#e8e2d6'), 10); m.blob([p[0], p[1], 0.62], 0.32, [0.3, 0.44, 0.17], 7, x, 1, 0.9, 1); }
      if (o.old) { const p = P(s1 + 3.2, 0, out + 5.5); m.cylinder(p, 0.09, 9.5, hex('#d9d9d6'), 8, 11); m.cylinder([p[0], p[1], 0], 0.32, 0.35, hex('#cfc7b8'), 10); }
    }
    else if (i === front && L > 9 && o.area > 110) { // entrance not seen: a door under a slab
      const c = L / 2, k = kit(m, P); plain(m, P, 0, c - 1.9, levels, top, o.seed + i); plain(m, P, c + 1.9, L, levels, top, o.seed + i + 3); k.face(c - 1.9, c + 1.9, 0, F + 0.2, 0, WHITE); plain(m, P, c - 1.9, c + 1.9, levels, top, o.seed + i, 1); plainDoor(m, P, c);
    } else plain(m, P, 0, L, levels, top, o.seed + i);
    if (i === front) name(P, L);
  });
  for (const h of holes) hallGarden(m, h, look === 'akuafo' ? 'statue' : !!o.old && !look, o.seed);
  for (const h of holes) h.forEach((a, i) => { const { L, P } = frame(a, h[(i + 1) % h.length]); if (L > 14 && i === longest(h) && look === 'akuafo') dining(m, P, L, levels, top); else if (look === 'sarbah') { if (L > 18 && i === longest(h)) sarbahHall(m, P, L, top); else sarbahWing(m, P, 0, L, levels, top); } else if (L > 5) verandah(m, P, L, levels, top); else if (L > 0.3) plain(m, P, 0, L, levels, top, o.seed + i); });
  const st = { ...STYLES.generic, trim: hex('#3a2a22') }; if (!holes.length && (look === 'food' || look === 'nursing' || look === 'business')) { flatTop(m, outer, top); if (look === 'business') leaningEdge(m, outer, top); } else if (holes.length) courtRoof(m, outer, holes, top, st); else if (!gableRoof(m, outer, top)) hipRoof(m, outer, top, st);
}
