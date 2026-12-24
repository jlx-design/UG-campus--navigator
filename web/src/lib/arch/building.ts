// Turns a building outline (metres, local east/north) into architectural geometry.
// Shapes come from OpenStreetMap outlines; windows, roofs and entrances follow the building's style and are
// representative, not surveyed. Landmark buildings can later be replaced by their own models (see `model` in Footprint).
import { Mesh, V3, RGB, P2, earcut, inset, cleanRing, area2 } from './mesh';

export type Kind = 'hall' | 'academic' | 'library' | 'admin' | 'generic' | 'service';
export interface Footprint { ring: P2[]; levels?: number; kind?: Kind; roof?: 'hip' | 'flat'; entrance?: number; seed?: number; model?: string; name?: string }
/** Optional sign painter: returns the atlas uv rectangle for a building name (see signs.ts). */
export type SignFn = (name: string) => [number, number, number, number] | null;
let SIGN: SignFn | null = null; export const setSignPainter = (f: SignFn | null) => { SIGN = f; };

interface Style { wall: RGB; band: RGB; plinth: RGB; roof: RGB; glass: RGB; frame: RGB; louvre: boolean; bay: number; winW: number; winH: number; roofType: 'hip' | 'flat'; balconies: boolean; levels: number; trim: RGB }
const hex = (h: string): RGB => [parseInt(h.slice(1, 3), 16) / 255, parseInt(h.slice(3, 5), 16) / 255, parseInt(h.slice(5, 7), 16) / 255];
export const STYLES: Record<Kind, Style> = {
  hall:     { wall: hex('#f3efe6'), band: hex('#d8cbb0'), plinth: hex('#b9a78a'), roof: hex('#b5573a'), glass: hex('#3a2a22'), frame: hex('#4a2f2a'), trim: hex('#ffffff'), louvre: true,  bay: 3.4, winW: 1.5, winH: 1.4, roofType: 'hip',  balconies: true,  levels: 4 },
  academic: { wall: hex('#f3efe6'), band: hex('#cfc4b0'), plinth: hex('#8f8577'), roof: hex('#b5573a'), glass: hex('#3a2a22'), frame: hex('#3a3f46'), trim: hex('#f4f1ea'), louvre: true,  bay: 3.2, winW: 1.7, winH: 1.6, roofType: 'hip' , balconies: false, levels: 3 },
  library:  { wall: hex('#f3efe6'), band: hex('#c9bb9c'), plinth: hex('#9b8b6e'), roof: hex('#b5573a'), glass: hex('#3a2a22'), frame: hex('#2f2a26'), trim: hex('#ffffff'), louvre: false, bay: 3.0, winW: 1.2, winH: 2.2, roofType: 'hip',  balconies: false, levels: 3 },
  admin:    { wall: hex('#f3efe6'), band: hex('#d6cdbd'), plinth: hex('#9a9184'), roof: hex('#b5573a'), glass: hex('#3a2a22'), frame: hex('#3b3a38'), trim: hex('#ffffff'), louvre: false, bay: 3.2, winW: 1.6, winH: 1.7, roofType: 'hip',  balconies: false, levels: 2 },
  generic:  { wall: hex('#f3efe6'), band: hex('#d3cabc'), plinth: hex('#9d9486'), roof: hex('#b5573a'), glass: hex('#3a2a22'), frame: hex('#3f3c39'), trim: hex('#f7f4ee'), louvre: true,  bay: 3.3, winW: 1.4, winH: 1.4, roofType: 'hip',  balconies: false, levels: 2 },
  service:  { wall: hex('#f3efe6'), band: hex('#cbc2b4'), plinth: hex('#8e877c'), roof: hex('#b5573a'), glass: hex('#3a2a22'), frame: hex('#45423f'), trim: hex('#efebe4'), louvre: true,  bay: 4.0, winW: 1.2, winH: 1.0, roofType: 'hip' , balconies: false, levels: 1 },
};
const FLOOR = 3.3, PLINTH = 0.55;
const shade = (c: RGB, k: number): RGB => [c[0] * k, c[1] * k, c[2] * k];

export function buildBuilding(m: Mesh, fp: Footprint) {
  const ring = cleanRing(fp.ring);
  if (ring.length < 3 || area2(ring) < 12) return;
  const st = STYLES[fp.kind || 'generic'];
  const levels = Math.max(1, Math.min(14, Math.round(fp.levels || st.levels)));
  const roofType = fp.roof || st.roofType;
  const top = levels * FLOOR + PLINTH * 0.4;
  const n = ring.length;
  // Entrance edge: given, else the longest edge.
  let ent = fp.entrance ?? -1;
  if (ent < 0) { let best = 0; for (let i = 0; i < n; i++) { const a = ring[i], b = ring[(i + 1) % n], L = Math.hypot(b[0] - a[0], b[1] - a[1]); if (L > best) { best = L; ent = i; } } }

  for (let i = 0; i < n; i++) wall(m, ring[i], ring[(i + 1) % n], st, levels, top, i === ent, roofType === 'flat', (fp.seed || 0) + i, i === ent || i === (ent + Math.floor(n / 2)) % n, fp.name);
  if (roofType === 'hip') hipRoof(m, ring, top, st); else flatRoof(m, ring, top, st, fp.seed || 0);
}

function frameAt(a: P2, b: P2) {
  const L = Math.hypot(b[0] - a[0], b[1] - a[1]); const u: P2 = [(b[0] - a[0]) / L, (b[1] - a[1]) / L]; const nrm: P2 = [u[1], -u[0]]; // outward for CCW
  const P = (s: number, z: number, d: number): V3 => [a[0] + u[0] * s + nrm[0] * d, a[1] + u[1] * s + nrm[1] * d, z];
  return { L, u, nrm, P };
}

function wall(m: Mesh, a: P2, b: P2, st: Style, levels: number, top: number, entrance: boolean, parapet: boolean, seed: number, balconyFace: boolean, name?: string) {
  const { L, u, nrm, P } = frameAt(a, b);
  const Q = (s0: number, s1: number, z0: number, z1: number, d: number, c: RGB, sh = 2) => m.quad(P(s0, z0, d), P(s1, z0, d), P(s1, z1, d), P(s0, z1, d), c, sh);
  const wallTop = parapet ? top + 0.9 : top;
  // Plinth band and floor bands (slightly proud of the wall).
  Q(0, L, 0, PLINTH, 0.06, st.plinth); m.quad(P(0, PLINTH, 0.06), P(L, PLINTH, 0.06), P(L, PLINTH, 0), P(0, PLINTH, 0), shade(st.plinth, 1.1));
  const bays = Math.floor((L - 1.2) / st.bay);
  const margin = (L - bays * st.bay) / 2;
  const entBay = entrance && bays >= 3 ? Math.floor(bays / 2) : -1;
  for (let f = 0; f < levels; f++) {
    const z0 = f === 0 ? PLINTH : f * FLOOR, z1 = (f + 1) * FLOOR;
    const sill = f * FLOOR + 1.0, head = sill + st.winH;
    if (f > 0) { Q(0, L, f * FLOOR - 0.12, f * FLOOR + 0.16, 0.08, st.band); m.quad(P(0, f * FLOOR + 0.16, 0.08), P(L, f * FLOOR + 0.16, 0.08), P(L, f * FLOOR + 0.16, 0), P(0, f * FLOOR + 0.16, 0), shade(st.band, 1.12)); }
    if (bays < 1) { Q(0, L, z0, z1, 0, st.wall); continue; }
    Q(0, L, z0, Math.max(z0, sill), 0, st.wall); Q(0, L, head, z1, 0, st.wall);
    Q(0, margin, sill, head, 0, st.wall); Q(L - margin, L, sill, head, 0, st.wall);
    for (let k = 0; k < bays; k++) {
      const c = margin + (k + 0.5) * st.bay, w = st.winW / 2;
      const s0 = margin + k * st.bay, s1 = s0 + st.bay;
      Q(s0, c - w, sill, head, 0, st.wall); Q(c + w, s1, sill, head, 0, st.wall);
      if (f === 0 && k === entBay) { Q(c - w, c + w, sill, head, 0, st.wall); continue; } // the entrance bay in front carries the door
      windowAt(m, P, c - w, c + w, sill, head, st, (seed + k + f) % 7 === 0, f === 0 && st.balconies);
      if (st.balconies && k % 2 === 0) vents(m, P, c + w + (st.bay - st.winW) / 4, head - 0.5, st);
      if ((seed * 7 + k * 3 + f * 5) % 11 === 0 && f > 0) m.box(P(c - 0.45, sill - 0.75, 0), [u[0], u[1], 0], [nrm[0], nrm[1], 0], 0.9, 0.35, 0.55, hex('#e9e9e6'), 11);
      if (st.balconies && balconyFace && f > 0 && k % 2 === 1 && k !== entBay) balcony(m, P, s0 + 0.25, s1 - 0.25, f * FLOOR, st);
    }
  }
  if (wallTop > levels * FLOOR) Q(0, L, levels * FLOOR, wallTop, 0, st.wall);
  if (entrance && entBay >= 0) portico(m, P, margin + (entBay + 0.5) * st.bay, levels, st, name);
  // Drainpipes near both ends and every ~24 m.
  const pipe = shade(st.trim, 0.92);
  for (let s = 0.6; s < L - 0.3; s += Math.max(8, Math.min(24, L / 2))) { if (entBay >= 0 && Math.abs(s - (margin + (entBay + 0.5) * st.bay)) < 5) continue;
    m.box(P(s, 0, 0.02), [u[0], u[1], 0], [nrm[0], nrm[1], 0], 0.12, 0.12, wallTop, pipe, 11); }
}

function windowAt(m: Mesh, P: (s: number, z: number, d: number) => V3, s0: number, s1: number, z0: number, z1: number, st: Style, open: boolean, grille = false) {
  const D = -0.28; // recess
  const reveal = shade(st.wall, 0.82);
  m.quad(P(s0, z0, 0), P(s0, z0, D), P(s0, z1, D), P(s0, z1, 0), reveal);          // left reveal
  m.quad(P(s1, z0, D), P(s1, z0, 0), P(s1, z1, 0), P(s1, z1, D), reveal);          // right reveal
  m.quad(P(s0, z1, D), P(s1, z1, D), P(s1, z1, 0), P(s0, z1, 0), shade(st.wall, 0.7)); // head
  m.quad(P(s0, z0, 0), P(s1, z0, 0), P(s1, z0, D), P(s0, z0, D), shade(st.trim, 0.95)); // sill
  m.quad(P(s0 - 0.08, z0 - 0.1, 0.05), P(s1 + 0.08, z0 - 0.1, 0.05), P(s1 + 0.08, z0, 0.05), P(s0 - 0.08, z0, 0.05), st.trim); // projecting sill
  m.quad(P(s0, z0, D), P(s1, z0, D), P(s1, z1, D), P(s0, z1, D), open ? shade(st.glass, 0.6) : st.glass, 1); // glass
  const fd = D + 0.03, t = 0.05, mid = (s0 + s1) / 2;
  const bar = (a0: number, a1: number, b0: number, b1: number) => m.quad(P(a0, b0, fd), P(a1, b0, fd), P(a1, b1, fd), P(a0, b1, fd), st.frame);
  bar(s0, s1, z0, z0 + t); bar(s0, s1, z1 - t, z1); bar(s0, s0 + t, z0, z1); bar(s1 - t, s1, z0, z1); bar(mid - t / 2, mid + t / 2, z0, z1);
  if (grille) { // burglar-proof grid on ground-floor windows
    const g = hex('#3a2622'); for (let s = s0 + 0.18; s < s1; s += 0.18) m.quad(P(s - 0.015, z0, 0.02), P(s + 0.015, z0, 0.02), P(s + 0.015, z1, 0.02), P(s - 0.015, z1, 0.02), g, 11);
    for (let z = z0 + 0.18; z < z1; z += 0.18) m.quad(P(s0, z - 0.015, 0.02), P(s1, z - 0.015, 0.02), P(s1, z + 0.015, 0.02), P(s0, z + 0.015, 0.02), g, 11); return; }
  if (st.louvre) { const h = z1 - z0; for (let i = 1; i <= 5; i++) { const z = z0 + (h * i) / 6; m.quad(P(s0 + t, z - 0.035, fd + 0.02), P(s1 - t, z - 0.035, fd + 0.02), P(s1 - t, z + 0.035, fd + 0.05), P(s0 + t, z + 0.035, fd + 0.05), shade(st.frame, 1.6)); } }
  else bar(s0, s1, z0 + (z1 - z0) * 0.68, z0 + (z1 - z0) * 0.68 + t);
}

function door(m: Mesh, P: (s: number, z: number, d: number) => V3, c: number, z0: number, _head: number, st: Style) {
  const w = 1.2, D = -0.3, z = PLINTH, h = 2.7;
  // Opening (fills the window column) then a recessed double door.
  m.quad(P(c - w, z, D), P(c + w, z, D), P(c + w, z + h, D), P(c - w, z + h, D), hex('#5a2e2b'), 0);
  for (const s of [c - w + 0.12, c + 0.06]) m.quad(P(s, z + 1.0, D + 0.02), P(s + w - 0.18, z + 1.0, D + 0.02), P(s + w - 0.18, z + h - 0.25, D + 0.02), P(s, z + h - 0.25, D + 0.02), hex('#38424c'), 1);
  m.quad(P(c - w, z, 0), P(c - w, z, D), P(c - w, z + h, D), P(c - w, z + h, 0), shade(st.wall, 0.8));
  m.quad(P(c + w, z, D), P(c + w, z, 0), P(c + w, z + h, 0), P(c + w, z + h, D), shade(st.wall, 0.8));
  m.quad(P(c - w, z + h, D), P(c + w, z + h, D), P(c + w, z + h, 0), P(c - w, z + h, 0), shade(st.wall, 0.7));
  void z0;
}

function balcony(m: Mesh, P: (s: number, z: number, d: number) => V3, s0: number, s1: number, z: number, st: Style) {
  const d = 1.1;
  // Slab
  m.quad(P(s0, z + 0.15, 0), P(s1, z + 0.15, 0), P(s1, z + 0.15, d), P(s0, z + 0.15, d), shade(st.band, 1.05));
  m.quad(P(s0, z, d), P(s1, z, d), P(s1, z + 0.15, d), P(s0, z + 0.15, d), st.band);
  m.quad(P(s0, z, 0), P(s0, z, d), P(s1, z, d), P(s1, z, 0), shade(st.band, 0.7));
  // Railing: top rail and posts
  const rail = hex('#3b3330');
  m.quad(P(s0, z + 1.05, d), P(s1, z + 1.05, d), P(s1, z + 1.12, d), P(s0, z + 1.12, d), rail);
  for (let s = s0; s <= s1 + 1e-6; s += 0.45) m.quad(P(s, z + 0.15, d), P(s + 0.04, z + 0.15, d), P(s + 0.04, z + 1.05, d), P(s, z + 1.05, d), rail);
}

function portico(m: Mesh, P: (s: number, z: number, d: number) => V3, c: number, levels: number, st: Style, name?: string) {
  const half = 3.2, proj = 2.4, h = Math.min(levels, 3) * FLOOR + 1.2;
  const Q = (s0: number, s1: number, z0: number, z1: number, d: number, col: RGB, sh = 2) => m.quad(P(s0, z0, d), P(s1, z0, d), P(s1, z1, d), P(s0, z1, d), col, sh);
  // Projecting entrance bay: side walls, front wall with a tall glazed panel, gable roof.
  m.quad(P(c - half, 0, 0), P(c - half, 0, proj), P(c - half, h, proj), P(c - half, h, 0), shade(st.wall, 0.9), 2);
  m.quad(P(c + half, 0, proj), P(c + half, 0, 0), P(c + half, h, 0), P(c + half, h, proj), shade(st.wall, 0.9), 2);
  const g0 = c - 1.7, g1 = c + 1.7, gz0 = 3.4, gz1 = h - 0.8;
  Q(c - half, c + half, 0, gz0, proj, st.wall); Q(c - half, c + half, gz1, h, proj, st.wall);
  Q(c - half, g0, gz0, gz1, proj, st.wall); Q(g1, c + half, gz0, gz1, proj, st.wall);
  Q(g0, g1, gz0, gz1, proj - 0.15, st.glass, 1);
  for (let s = g0; s <= g1 + 1e-6; s += 0.85) Q(s - 0.03, s + 0.03, gz0, gz1, proj - 0.12, st.frame);
  for (let z = gz0; z <= gz1 + 1e-6; z += 1.1) Q(g0, g1, z - 0.03, z + 0.03, proj - 0.12, st.frame);
  // Door at the foot of the bay
  Q(c - 1.1, c + 1.1, PLINTH, 2.9, proj + 0.01, hex('#5a2e2b'), 0);
  Q(c - 0.95, c - 0.08, 1.4, 2.7, proj + 0.02, hex('#38424c'), 1); Q(c + 0.08, c + 0.95, 1.4, 2.7, proj + 0.02, hex('#38424c'), 1);
  // Name board above the door (real building names from the app's places).
  const uv = name && SIGN ? SIGN(name) : null;
  if (uv) m.quadUV(P(c - 2.6, 2.95, proj + 0.06), P(c + 2.6, 2.95, proj + 0.06), P(c + 2.6, 3.75, proj + 0.06), P(c - 2.6, 3.75, proj + 0.06), [1, 1, 1], 10, uv);
  // Gable roof over the bay
  const r = st.roof, ridge = h + 2.2, ov = 0.5;
  m.quad(P(c - half - ov, h, proj + ov), P(c, ridge, proj + ov), P(c, ridge, -0.5), P(c - half - ov, h, -0.5), r, 3);
  m.quad(P(c, ridge, proj + ov), P(c + half + ov, h, proj + ov), P(c + half + ov, h, -0.5), P(c, ridge, -0.5), shade(r, 0.92), 3);
  m.tri(P(c - half, h, proj), P(c + half, h, proj), P(c, ridge - 0.25, proj), st.wall, 2);
  // Canopy and columns in front of the entrance
  const cd = proj + 2.6, cz = 3.6;
  m.box(P(c - half - 0.4, cz, proj), [P(1, 0, 0)[0] - P(0, 0, 0)[0], P(1, 0, 0)[1] - P(0, 0, 0)[1], 0], [P(0, 0, 1)[0] - P(0, 0, 0)[0], P(0, 0, 1)[1] - P(0, 0, 0)[1], 0], 2 * half + 0.8, cd - proj, 0.25, st.trim, 0, true, true);
  for (const s of [c - half + 0.3, c + half - 0.3]) m.cylinder(P(s, 0, cd - 0.35), 0.28, cz, st.trim, 14);
  // Steps
  for (let i = 0; i < 3; i++) m.box(P(c - half, 0, proj + i * 0.4), [P(1, 0, 0)[0] - P(0, 0, 0)[0], P(1, 0, 0)[1] - P(0, 0, 0)[1], 0], [P(0, 0, 1)[0] - P(0, 0, 0)[0], P(0, 0, 1)[1] - P(0, 0, 0)[1], 0], 2 * half, cd + 0.6 - proj - i * 0.4, PLINTH - i * 0.18, hex('#e6e1d8'), 12);
}

export function hipRoof(m: Mesh, ring: P2[], top: number, st: Style) {
  const ov = 1.0, pitch = Math.tan((24 * Math.PI) / 180);
  const out = inset(ring, -ov) || ring;
  let run = 5.5, inner: P2[] | null = null;
  while (run > 1 && !(inner = inset(ring, run))) run *= 0.7;
  const n = ring.length, r = st.roof;
  const rise = (run + ov) * pitch;
  // Soffit and fascia
  for (let i = 0; i < n; i++) {
    const a = ring[i], b = ring[(i + 1) % n], A = out[i], B = out[(i + 1) % n];
    m.quad([a[0], a[1], top], [b[0], b[1], top], [B[0], B[1], top], [A[0], A[1], top], shade(st.trim, 0.75));
    m.quad([A[0], A[1], top - 0.05], [B[0], B[1], top - 0.05], [B[0], B[1], top + 0.28], [A[0], A[1], top + 0.28], hex('#4b3a34'));
  }
  if (!inner) { // tiny or odd footprint: low flat-topped roof
    for (const [i, j, k] of earcut(out)) m.tri([out[i][0], out[i][1], top + 0.28], [out[j][0], out[j][1], top + 0.28], [out[k][0], out[k][1], top + 0.28], r);
    return;
  }
  for (let i = 0; i < n; i++) {
    const A = out[i], B = out[(i + 1) % n], C = inner[(i + 1) % n], D = inner[i];
    const tone = 0.86 + 0.14 * Math.abs(Math.sin(i * 1.7));
    m.quad([A[0], A[1], top + 0.28], [B[0], B[1], top + 0.28], [C[0], C[1], top + 0.28 + rise], [D[0], D[1], top + 0.28 + rise], shade(r, tone), 3);

  }
  for (const [i, j, k] of earcut(inner)) m.tri([inner[i][0], inner[i][1], top + 0.28 + rise], [inner[j][0], inner[j][1], top + 0.28 + rise], [inner[k][0], inner[k][1], top + 0.28 + rise], shade(r, 1.04), 3);
}

function flatRoof(m: Mesh, ring: P2[], top: number, st: Style, seed: number) {
  const inner = inset(ring, 0.3) || ring, n = ring.length, pz = top + 0.9;
  for (const [i, j, k] of earcut(inner)) m.tri([inner[i][0], inner[i][1], top], [inner[j][0], inner[j][1], top], [inner[k][0], inner[k][1], top], st.roof);
  for (let i = 0; i < n; i++) { const a = ring[i], b = ring[(i + 1) % n], A = inner[i], B = inner[(i + 1) % n];
    m.quad([b[0], b[1], top], [a[0], a[1], top], [A[0], A[1], pz], [B[0], B[1], pz], shade(st.wall, 0.75)); // inner parapet face (approx)
    m.quad([a[0], a[1], pz], [b[0], b[1], pz], [B[0], B[1], pz], [A[0], A[1], pz], st.trim); }
  // Black water tanks on the roof, as on many Ghanaian buildings.
  let cx = 0, cy = 0; for (const p of inner) { cx += p[0]; cy += p[1]; } cx /= inner.length; cy /= inner.length;
  const tank = hex('#1d1f22');
  m.cylinder([cx + (seed % 3) - 1, cy, top], 0.8, 1.6, tank, 12, 11);
  m.cylinder([cx + (seed % 3) + 1, cy + 1.2, top], 0.8, 1.6, tank, 12, 11);
}

/** Pair of small ventilation openings (common on Legon halls). */
function vents(m: Mesh, P: (s: number, z: number, d: number) => V3, s: number, z: number, st: Style) {
  for (const ds of [-0.32, 0.12]) { const a = s + ds, b = a + 0.22, D = -0.12;
    m.quad(P(a, z, D), P(b, z, D), P(b, z + 0.22, D), P(a, z + 0.22, D), hex('#2a2420'));
    m.quad(P(a, z, 0), P(a, z, D), P(a, z + 0.22, D), P(a, z + 0.22, 0), shade(st.wall, 0.8), 2);
    m.quad(P(b, z, D), P(b, z, 0), P(b, z + 0.22, 0), P(b, z + 0.22, D), shade(st.wall, 0.8), 2);
    m.quad(P(a, z + 0.22, D), P(b, z + 0.22, D), P(b, z + 0.22, 0), P(a, z + 0.22, 0), shade(st.wall, 0.65), 2); }
}

// ---------- Buildings with courtyards (outer ring + holes) ----------
const signedArea = area2;
function offsetRing(r: P2[], d: number): P2[] { // move every edge to its left by d, mitred (capped at sharp corners)
  const n = r.length, out: P2[] = [];
  for (let i = 0; i < n; i++) { const p = r[(i + n - 1) % n], c = r[i], q = r[(i + 1) % n];
    const n1 = leftN(p, c), n2 = leftN(c, q); let x = n1[0] + n2[0], y = n1[1] + n2[1]; const k = Math.max(0.5, 1 + n1[0] * n2[0] + n1[1] * n2[1]);
    out.push([c[0] + (x / k) * d, c[1] + (y / k) * d]); }
  return out;
}
const leftN = (a: P2, b: P2): P2 => { const L = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1; return [-(b[1] - a[1]) / L, (b[0] - a[0]) / L]; };
const crosses = (a: P2, b: P2, c: P2, d: P2) => { const o = (p: P2, q: P2, r: P2) => Math.sign((q[0] - p[0]) * (r[1] - p[1]) - (q[1] - p[1]) * (r[0] - p[0])); return o(a, b, c) * o(a, b, d) < 0 && o(c, d, a) * o(c, d, b) < 0; };
/** Joins holes (clockwise) into the outer ring so it can be triangulated. */
function bridge(outer: P2[], holes: P2[][]): P2[] {
  let ring = outer.slice();
  for (const h of holes) {
    const edges = [ring, ...holes]; let best: [number, number] | null = null, bd = Infinity;
    for (let i = 0; i < ring.length; i++) for (let j = 0; j < h.length; j++) {
      const d = Math.hypot(ring[i][0] - h[j][0], ring[i][1] - h[j][1]); if (d >= bd) continue;
      if (edges.some(r => r.some((p, k) => crosses(ring[i], h[j], p, r[(k + 1) % r.length])))) continue;
      bd = d; best = [i, j]; }
    if (!best) continue;
    const [i, j] = best;
    ring = [...ring.slice(0, i + 1), ...h.slice(j), ...h.slice(0, j + 1), ...ring.slice(i)];
  }
  return ring;
}
export function prepareRings(outer: P2[], holes: P2[][]) {
  const o = cleanRing(outer);
  const hs = holes.map(h => cleanRing(h)).filter(h => h.length >= 3 && signedArea(h) > 8).map(h => h.reverse());
  return { outer: o, holes: hs };
}
export function courtRoof(m: Mesh, outer: P2[], holes: P2[][], top: number, st: { roof: RGB; trim: RGB }) {
  const ov = 0.6, run = 3.2, rise = (run + ov) * Math.tan((22 * Math.PI) / 180), z = top + 0.28;
  const rings = [outer, ...holes];
  const ridge = rings.map(r => offsetRing(r, run));
  rings.forEach((r, k) => { const eave = offsetRing(r, -ov), inn = ridge[k], n = r.length;
    for (let i = 0; i < n; i++) { const j = (i + 1) % n, A = eave[i], B = eave[j], C = inn[j], D = inn[i];
      m.quad([r[i][0], r[i][1], top], [r[j][0], r[j][1], top], [B[0], B[1], top], [A[0], A[1], top], shade(st.trim, 0.75));
      m.quad([A[0], A[1], top - 0.05], [B[0], B[1], top - 0.05], [B[0], B[1], z], [A[0], A[1], z], hex('#4b3a34'));
      m.quad([A[0], A[1], z], [B[0], B[1], z], [C[0], C[1], z + rise], [D[0], D[1], z + rise], shade(st.roof, 0.86 + 0.14 * Math.abs(Math.sin(i * 1.7))), 3); } });
  const flat = bridge(ridge[0], ridge.slice(1));
  for (const [i, j, k] of earcut(flat)) m.tri([flat[i][0], flat[i][1], z + rise], [flat[j][0], flat[j][1], z + rise], [flat[k][0], flat[k][1], z + rise], shade(st.roof, 1.04), 3, [0, 0, 1]);
}
/** Full-detail building with one or more courtyards. */
export function buildCourt(m: Mesh, outer: P2[], holes: P2[][], fp: Omit<Footprint, 'ring'>) {
  const st = STYLES[fp.kind || 'generic'], levels = Math.max(1, Math.min(10, Math.round(fp.levels || st.levels))), top = levels * FLOOR + PLINTH * 0.4;
  let ent = 0, best = 0; for (let i = 0; i < outer.length; i++) { const a = outer[i], b = outer[(i + 1) % outer.length], L = Math.hypot(b[0] - a[0], b[1] - a[1]); if (L > best) { best = L; ent = i; } }
  [outer, ...holes].forEach((r, k) => { for (let i = 0; i < r.length; i++) wall(m, r[i], r[(i + 1) % r.length], st, levels, top, k === 0 && i === ent, false, (fp.seed || 0) + i, k === 0 && i === ent, fp.name); });
  courtRoof(m, outer, holes, top, st);
}
/** Cheap version for distant buildings: walls, a window band per floor and a roof. */
export function buildSimple(m: Mesh, outer: P2[], holes: P2[][], levels: number, st: { wall: RGB; glass: RGB; roof: RGB; trim: RGB }) {
  const top = levels * FLOOR + PLINTH * 0.4;
  for (const r of [outer, ...holes]) for (let i = 0; i < r.length; i++) {
    const { L, P } = frameAt(r[i], r[(i + 1) % r.length]);
    m.quad(P(0, 0, 0), P(L, 0, 0), P(L, top, 0), P(0, top, 0), st.wall, 2);
    if (L > 3) for (let f = 0; f < levels; f++) m.quad(P(0.8, f * FLOOR + 1.1, 0.12), P(L - 0.8, f * FLOOR + 1.1, 0.12), P(L - 0.8, f * FLOOR + 2.4, 0.12), P(0.8, f * FLOOR + 2.4, 0.12), st.glass, 25);
  }
  if (holes.length) courtRoof(m, outer, holes, top, st); else hipRoof(m, outer, top, st as any);
}
