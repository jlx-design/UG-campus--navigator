// One design per hall, each read off photographs of that hall. Nothing here is shared as a "house style": a building whose
// front we have not seen gets none of these (see `designOf`) and is drawn as plain walls on its own map outline.
//
// legon  - Legon Hall front, 2012 photo with the hall's "60 years" banner (hall opened 1952): flush white front, three round
//          arches as high as they are wide on heavy square piers, open verandah above in three wide bays with two black
//          slatted shutters each, a black rail, tiles on a deep black fascia. No mouldings, no stone.
// akuafo - photo with the hall's own board: flat-roofed porch with a cut-off corner under a thin dark-edged slab, tall dark
//          louvres beside it, small dark windows below and a ribbon of openings between posts under the eaves. Courtyard
//          photo: great room with tall fins and a high grille band, round pond with bronze figures.
// sarbah - picture captioned with the hall's name (no board visible): three-storey gable ends with red-brown shutters, wings
//          with three rows of wide dark windows, a tall hall with red-brown louvre panels on a rubble stone terrace, a round
//          window, a raised strip along the ridge and a dark ringed lantern.
// annex  - photos of the long block by the road: five rows of balconies over a set-back dark ground floor, blank white ends,
//          flat top. Published: Legon Hall annexes have five floors.
import { Mesh, P2, RGB, V3 } from './mesh';
import { polygon } from './environment';
import { kit } from './legon';

const hex = (h: string): RGB => [parseInt(h.slice(1, 3), 16) / 255, parseInt(h.slice(3, 5), 16) / 255, parseInt(h.slice(5, 7), 16) / 255];
const WHITE = hex('#f8f5ee'), SHADE = hex('#e6e1d6'), BLACK = hex('#1b1716'), SLAT = hex('#2b2421'), RUST = hex('#6b2c20'), RUSTD = hex('#4a1f18'), GLASS = hex('#20262c'), FLOORC = hex('#b9ab98'), STONE = hex('#c39a63'), TILE = hex('#b5573a'), CAP = hex('#cfc7b8');
const F = 3.3;
type Pt = (s: number, z: number, d: number) => V3;
export type Design = 'legon' | 'akuafo' | 'sarbah' | 'annex' | 'annexLow' | 'food' | 'nursing' | 'business' | 'ugcs';
const other = /church|chapel|mosque|library|dinn?ing|joint|field|ict|laundromat|caf|car park|block/i;
export function designOf(name = ''): Design | undefined {
  // The three oldest halls each have annexes A and B at the ends of a group and C (and D) between them. Published: Legon's are two
  // blocks of five floors, B is "identical to about six" others on campus: read here as the A and B blocks of the three halls.
  if (/^(legon hall|akuafo hall|mensah sarbah( hall)?) annex [ab]\b/i.test(name)) return 'annex';
  if (/^(legon hall|akuafo hall|mensah sarbah( hall)?) annex [cd]\b/i.test(name)) return 'annexLow';
  if (/^mensah sarbah dining hall$/i.test(name)) return 'sarbah';
  if (/^department of nutrition/i.test(name)) return 'food';
  if (/^school of nursing/i.test(name)) return 'nursing';
  if (/^university of ghana business school$/i.test(name)) return 'business';
  if (/computing systems/i.test(name)) return 'ugcs';
  if (/annex/i.test(name) || other.test(name)) return undefined;
  if (/^legon hall( main)?$/i.test(name)) return 'legon';
  if (/^akuafo hall( main)?$/i.test(name) || /^jubilee hall$/i.test(name)) return 'akuafo'; // handbook: Jubilee was modelled on Akuafo
  if (/^(mensah )?sarbah( hall)?( main)?$/i.test(name)) return 'sarbah';
  return undefined;
}

/** Slatted dark timber: a frame with upright bars, light behind. */
function slats(m: Mesh, P: Pt, a: number, b: number, z0: number, z1: number, d: number, c: RGB = SLAT, gap = 0.17) {
  const k = kit(m, P); k.face(a, b, z0, z1, d, BLACK, 0);
  const n = Math.max(2, Math.round((b - a) / gap)); for (let i = 0; i <= n; i++) { const s = a + ((b - a) * i) / n; k.face(Math.max(a, s - 0.04), Math.min(b, s + 0.04), z0, z1, d + 0.03, c, 0); }
  for (const z of [z0, (z0 + z1) / 2, z1 - 0.08]) k.face(a, b, z, z + 0.08, d + 0.045, c, 0);
}

export function legonFront(m: Mesh, P: Pt, s0: number, s1: number, top: number) {
  const k = kit(m, P), bays = 3, W = (s1 - s0) / bays, R = W * 0.43, sp = 1.42, D = 2.5, rail = 4.5, head = top - 0.62, D2 = 1.9, N = 16;
  for (let i = 0; i < bays; i++) {
    const a = s0 + i * W, c = a + W / 2;
    k.face(a, c - R, 0, rail, 0, WHITE); k.face(c + R, a + W, 0, rail, 0, WHITE); k.side(c - R, 0, sp, -0.6, 0, SHADE, true); k.side(c + R, 0, sp, -0.6, 0, SHADE, false);
    for (let j = 0; j < N; j++) { const t0 = Math.PI * (1 - j / N), t1 = Math.PI * (1 - (j + 1) / N), x0 = c + R * Math.cos(t0), x1 = c + R * Math.cos(t1), y0 = sp + R * Math.sin(t0), y1 = sp + R * Math.sin(t1);
      m.quad(P(x0, y0, 0), P(x1, y1, 0), P(x1, rail, 0), P(x0, rail, 0), WHITE, 2); m.quad(P(x0, y0, 0), P(x0, y0, -0.6), P(x1, y1, -0.6), P(x1, y1, 0), SHADE, 2); }
    if (i === 1) { slats(m, P, c - 1.25, c + 1.25, 0.14, 2.75, -D + 0.03); k.face(c - 0.28, c + 0.42, 0.14, 2.2, -D + 0.09, hex('#8d8a80'), 0); k.face(c + 0.5, c + 1.18, 0.14, 2.35, -D + 0.1, BLACK, 0); k.face(c + 0.62, c + 1.05, 1.35, 2.0, -D + 0.12, hex('#e9e6dc'), 0); k.bar(c - 0.7, c + 0.7, 3.68, 3.76, 0, 0.07, hex('#f4f4f0')); }
    else { const o = i ? 0.1 : -0.1; slats(m, P, c + o - 0.78, c + o + 0.78, i ? 0.95 : 0.8, 2.85, -D + 0.03); }
    k.bar(a - 0.07, a + 0.07, 3.62, 3.76, 0, 0.12, BLACK); // small square lamps between the arches
    // Upper verandah
    const p = 0.24; k.face(a, a + p, rail, head, 0, WHITE); k.face(a + W - p, a + W, rail, head, 0, WHITE); k.side(a + p, rail, head, -0.5, 0, SHADE, true); k.side(a + W - p, rail, head, -0.5, 0, SHADE, false);
    for (const e of [0.3, 0.7]) { const q = a + W * e; slats(m, P, q - 0.55, q + 0.55, 3.62, head - 0.28, -D2 + 0.03, hex('#241f22'), 0.27); }
  }
  k.side(s0, rail, head, -D2, 0, SHADE, true); k.side(s1, rail, head, -D2, 0, SHADE, false);
  k.face(s0, s1, 0, 3.55, -D, SHADE); k.flat(s0, s1, 0.14, -D, 0.3, FLOORC, 12); k.face(s0, s1, 0, 0.14, 0.3, CAP, 0); k.flat(s0, s1, 3.4, -D, -0.02, SHADE, 2, false); k.side(s0, 0, 3.4, -D, 0, SHADE, true); k.side(s1, 0, 3.4, -D, 0, SHADE, false);
  k.face(s0, s1, 3.55, head, -D2, SHADE); k.flat(s0, s1, rail, -0.22, 0, WHITE, 2); k.flat(s0, s1, head, -D2, 0, SHADE, 2, false); k.face(s0, s1, head, top, 0, WHITE);
  k.bar(s0 - 0.5, s1 + 0.45, rail - 0.05, rail + 0.06, -0.1, 0.13, BLACK);
}

/** Akuafo's outside wall: small dark windows below, a ribbon of openings between posts under the eaves. */
export function akuafoWall(m: Mesh, P: Pt, s0: number, s1: number, top: number, tallAt = -1) {
  const k = kit(m, P), L = s1 - s0; if (L < 2.4) { k.face(s0, s1, 0, top, 0, WHITE); return; }
  const n = Math.max(1, Math.floor((L - 0.6) / 2.05)), W = L / n, z0 = 4.98, z1 = top - 0.4, g0 = 1.0, g1 = 2.35;
  for (let i = 0; i < n; i++) { const a = s0 + i * W, b = a + W, c = a + W / 2, tall = tallAt >= 0 && Math.abs(c - tallAt) < W * 0.5, lo = tall ? 0.7 : g0, hi = tall ? 3.55 : g1, w = tall ? 0.62 : 0.42;
    k.face(a, c - w, 0, z0, 0, WHITE); k.face(c + w, b, 0, z0, 0, WHITE); k.face(c - w, c + w, 0, lo, 0, WHITE); k.face(c - w, c + w, hi, z0, 0, WHITE); k.reveal(c - w, c + w, lo, hi, 0.16); if (tall) { k.face(c - w, c + w, lo, hi, -0.1, SLAT, 24); k.face(c - 0.03, c + 0.03, lo, hi, -0.08, BLACK, 0); } else slats(m, P, c - w, c + w, lo, hi, -0.14, SLAT, 0.21);
    // ribbon: two openings to a bay, a post standing forward every second one
    k.face(a, b, z1, top, 0, WHITE); for (const e of [0, 0.5]) { const q = a + W * e + 0.16, r = q + W / 2 - 0.32; k.face(q, r, z0, z1, -0.3, GLASS, 1); k.face((q + r) / 2 - 0.025, (q + r) / 2 + 0.025, z0, z1, -0.27, SLAT, 0); k.face(q, r, z0 + 0.5, z0 + 0.55, -0.27, SLAT, 0); k.reveal(q, r, z0, z1, 0.3); k.face(r, r + 0.16, z0, z1, 0, WHITE); k.face(q - 0.16, q, z0, z1, 0, WHITE); if (!e || Mesh.leafy) k.bar(q - 0.24, q - 0.06, z0, z1, 0, 0.14, WHITE, 2); }
    k.bar(a, b, z0 - 0.09, z0, 0, 0.12, CAP); }
}
/** The porch by the board: box with one corner cut off, a doorway in front, a thin slab reaching past it. */
export const PORCH = { half: 3.3, out: 3.1 };
export function akuafoPorch(m: Mesh, P: Pt, c: number) {
  const k = kit(m, P), { half: H, out: O } = PORCH, h = 3.55, cut = 1.25, Q = (pts: P2[], z: number): V3[] => pts.map(([s, d]) => P(c + s, z, d));
  const walls: P2[] = [[-H, 0], [-H, O], [H - cut, O], [H, O - cut], [H, 0]];
  const wall = (a: P2, b: P2, z0: number, z1: number, col = WHITE) => { const [A, B] = Q([a, b], z0), [D, C] = Q([a, b], z1); m.quad(A, B, C, D, col, 2); };
  wall(walls[0], walls[1], 0, h); wall(walls[2], walls[3], 0, h); wall(walls[3], walls[4], 0, h);
  // front: a tall doorway to the right of centre, a slatted window seen through it
  const d0 = -0.75, d1 = 1.1; wall([-H, O], [d0, O], 0, h); wall([d1, O], [H - cut, O], 0, h); wall([d0, O], [d1, O], 2.95, h);
  wall([d0, O], [d0, 0.1], 0, 2.95, SHADE); wall([d1, 0.1], [d1, O], 0, 2.95, SHADE); wall([d0, 0.12], [d1, 0.12], 0, 2.95, SHADE); k.flat(c + d0, c + d1, 0.14, 0, O + 0.4, FLOORC, 12); slats(m, P, c - 0.5, c + 0.85, 0.16, 2.6, 0.15);
  k.face(c - 2.55, c - 1.6, 0.75, 2.95, O + 0.02, SLAT, 24);
  // slab
  const e = 0.75, sl: P2[] = [[-H - e, 0], [-H - e, O + e], [H - cut + e * 0.45, O + e], [H + e, O - cut + e * 0.45], [H + e, 0]], lo = Q(sl, h), hi = Q(sl, h + 0.24);
  for (let i = 1; i < 4; i++) { m.tri(hi[0], hi[i], hi[i + 1], CAP, 0); m.tri(lo[0], lo[i + 1], lo[i], SHADE, 2); } for (let i = 0; i < 4; i++) m.quad(lo[i], lo[i + 1], hi[i + 1], hi[i], hex('#4b4541'), 0);
  for (let i = 0; i < 2; i++) k.bar(c - 1.9 - i * 0.3, c + 2.1 + i * 0.3, 0, 0.14 - i * 0.07, O, O + 0.55 + i * 0.35, CAP);
}
/** Mensah Sarbah: rows of wide dark windows between slim piers. */
export function sarbahWing(m: Mesh, P: Pt, s0: number, s1: number, levels: number, top: number) {
  const k = kit(m, P), L = s1 - s0; if (L < 3) { k.face(s0, s1, 0, top, 0, WHITE); return; } const n = Math.max(1, Math.round(L / 2.75)), W = L / n;
  for (let f = 0; f < levels; f++) { const z = f * F, end = f === levels - 1 ? top : z + F, h0 = z + 1.0, h1 = z + 2.4; k.face(s0, s1, z, h0, 0, WHITE); k.face(s0, s1, h1, end, 0, WHITE);
    for (let i = 0; i < n; i++) { const a = s0 + i * W, q = a + 0.22, r = a + W - 0.22; k.face(a, q, h0, h1, 0, WHITE); k.face(r, a + W, h0, h1, 0, WHITE); k.reveal(q, r, h0, h1, 0.22); k.face(q, r, h0, h1, -0.2, hex('#1c2326'), 1); for (let j = 0; j <= 4; j++) { const x = q + ((r - q) * j) / 4; k.face(Math.max(q, x - 0.025), Math.min(r, x + 0.025), h0, h1, -0.17, hex('#3a3a38'), 0); } if (Mesh.leafy) for (let z2 = h0 + 0.2; z2 < h1; z2 += 0.2) k.face(q, r, z2, z2 + 0.03, -0.175, hex('#55605f'), 0); } }
}
/** Three-storey gable end: narrow, wide and narrow red-brown shutters, a dark ledge, a doorway below. Returns the width used. */
export function sarbahGable(m: Mesh, P: Pt, s0: number, s1: number, levels: number, top: number) {
  const k = kit(m, P), c = (s0 + s1) / 2, H = (s1 - s0) / 2, out = 1.2, Q: Pt = (s, z, d) => P(s, z, d + out), q = kit(m, Q), doorL = c - 0.4, doorR = c + 1.5;
  k.side(s0, 0, top, 0, out, WHITE, false); k.side(s1, 0, top, 0, out, WHITE, true);
  q.face(s0, doorL, 0, F, 0, WHITE); q.face(doorR, s1, 0, F, 0, WHITE); q.face(doorL, doorR, 2.65, F, 0, WHITE); q.side(doorL, 0, 2.65, -1.1, 0, SHADE, true); q.side(doorR, 0, 2.65, -1.1, 0, SHADE, false); q.face(doorL, doorR, 0, 2.65, -1.1, SHADE); q.flat(doorL, doorR, 2.65, -1.1, 0, SHADE, 2, false); q.face(doorL + 0.1, doorL + 0.95, 0.1, 2.4, -1.07, RUSTD, 24);
  for (let f = 1; f < levels; f++) { const z = f * F, end = f === levels - 1 ? top : z + F, h0 = z + 0.95, h1 = z + 2.65, op: [number, number][] = [[c - H * 0.66, c - H * 0.66 + 0.55], [c - 0.95, c + 0.95], [c + H * 0.66 - 0.55, c + H * 0.66]];
    q.face(s0, s1, z, h0, 0, WHITE); q.face(s0, s1, h1, end, 0, WHITE); let at = s0; for (const [a, b] of op) { q.face(at, a, h0, h1, 0, WHITE); at = b; q.reveal(a, b, h0, h1, 0.14); if (b - a > 1) { q.face(a, a + 0.62, h0, h1, -0.06, RUST, 24); q.face(b - 0.62, b, h0, h1, -0.06, RUST, 24); slats(m, Q, a + 0.62, b - 0.62, h0, h1, -0.13, RUSTD, 0.16); } else q.face(a, b, h0, h1, -0.06, RUST, 24); } q.face(at, s1, h0, h1, 0, WHITE); }
  q.bar(s0, s1, F - 0.08, F + 0.04, 0, 0.16, hex('#54372f'));
  // Gable roof running back over the wing, deep at the front
  const ov = 0.9, fr = 1.35, back = -7.5, z0 = top + 0.12, rise = (H + ov) * 0.42, r = z0 + rise, dark = hex('#3b2620');
  m.tri(Q(s0, top, 0), Q(s1, top, 0), Q(c, top + H * 0.42, 0), WHITE, 2); q.face(c - 0.8, c + 0.8, top + 0.35, top + 0.85, 0.02, BLACK, 0);
  for (const e of [-1, 1]) { const x = e < 0 ? s0 - ov : s1 + ov; m.quad(Q(x, z0, fr), Q(c, r, fr), Q(c, r, back), Q(x, z0, back), TILE, 3); m.quad(Q(x, z0 - 0.14, fr), Q(c, r - 0.14, fr), Q(c, r - 0.14, back), Q(x, z0 - 0.14, back), dark, 0); m.quad(Q(x, z0 - 0.28, fr + 0.01), Q(c, r - 0.28, fr + 0.01), Q(c, r + 0.02, fr + 0.01), Q(x, z0 + 0.02, fr + 0.01), RUSTD, 0); q.face(Math.min(x, x), x + 0.02, z0 - 0.2, z0, fr, dark, 0); m.quad(Q(x, z0 - 0.26, fr), Q(x, z0 - 0.26, back), Q(x, z0 + 0.03, back), Q(x, z0 + 0.03, fr), dark, 0); }
}
/** The hall on the court: red-brown louvre panels over a rubble terrace, round window, raised strip and lantern on the roof. */
export function sarbahHall(m: Mesh, P: Pt, L: number, top: number) {
  const k = kit(m, P), n = Math.max(3, Math.round((L - 4) / 4.4)), base = 1.5, z0 = 2.0, z1 = Math.min(6.4, top - 1.6), from = 4, W = (L - from - 1) / n, T = 3.2;
  k.face(0, from, 0, top, 0, WHITE); k.face(L - 1, L, 0, top, 0, WHITE);
  const rc = 2.2, rz = z1 + 0.3; for (let i = 0; i < 20; i++) { const a = (i / 20) * 6.28318, b = ((i + 1) / 20) * 6.28318; m.tri(P(rc, rz, 0.03), P(rc + 0.42 * Math.cos(a), rz + 0.42 * Math.sin(a), 0.03), P(rc + 0.42 * Math.cos(b), rz + 0.42 * Math.sin(b), 0.03), RUST, 0); m.tri(P(rc, rz, 0.05), P(rc + 0.27 * Math.cos(a), rz + 0.27 * Math.sin(a), 0.05), P(rc + 0.27 * Math.cos(b), rz + 0.27 * Math.sin(b), 0.05), RUSTD, 0); }
  for (let i = 0; i < n; i++) { const a = from + i * W, c = a + W / 2, w = Math.min(1.15, W * 0.28); k.face(a, c - w, 0, top, 0, WHITE); k.face(c + w, a + W, 0, top, 0, WHITE); k.face(c - w, c + w, 0, z0, 0, WHITE); k.face(c - w, c + w, z1, top, 0, WHITE); k.reveal(c - w, c + w, z0, z1, 0.3); k.face(c - w, c + w, z0, z1, -0.28, BLACK, 0);
    for (const e of [-1, 1]) k.bar(c + (e < 0 ? -w : w - 0.45), c + (e < 0 ? -w + 0.45 : w), z0, z1, -0.28, -0.06, RUST, 0); for (let q = 0; q < 11; q++) { const z = z0 + ((z1 - z0) * (q + 0.5)) / 11; k.face(c - w + 0.45, c + w - 0.45, z, z + (z1 - z0) / 26, -0.24, RUST, 0); } }
  // Terrace of broken stone with steps at the left
  k.bar(5, L - 1, 0, base, 0, T, STONE, 28); k.flat(5, L - 1, base + 0.01, 0, T, CAP, 23); k.bar(5, L - 1, base, base + 0.12, T - 0.32, T + 0.08, CAP); for (let i = 0; i < 6; i++) k.bar(7.5, 12.5, 0, base - (i * base) / 6, T, T + 0.38 * (i + 1), CAP);
  // Raised strip on the ridge and the lantern
  const s0 = L * 0.22, s1 = L * 0.86, y = -3.6, hw = 1.7, zb = top + 1.0, zt = top + 2.7, t2 = kit(m, (s, z, d) => P(s, z, d + y)), tileTop = (e: number) => m.quad(P(s0 - 0.6, zt, y + e * (hw + 0.6)), P(s1 + 0.6, zt, y + e * (hw + 0.6)), P(s1 + 0.6, zt + 0.85, y), P(s0 - 0.6, zt + 0.85, y), TILE, 3);
  t2.bar(s0, s1, zb, zt, -hw, hw, hex('#33241f')); t2.face(s0, s1, zb, zt, -hw, hex('#33241f'), 0); tileTop(1); tileTop(-1); t2.bar(s0 - 0.6, s1 + 0.6, zt - 0.14, zt + 0.02, -hw - 0.6, hw + 0.6, RUSTD);
  const lc = L * 0.62, at = (z: number): V3 => P(lc, z, y), dk = hex('#26201f'); let z = zt + 0.5; for (const [r, h] of [[1.0, 0.5], [0.8, 1.3], [1.0, 0.16], [0.62, 0.7], [0.8, 0.14], [0.46, 0.7], [0.62, 0.12], [0.3, 0.7], [0.42, 0.1], [0.1, 1.4]] as [number, number][]) { m.cylinder(at(z), r, h, dk, 12, 11); z += h; }
}

/** Long balcony block by the road. */
export function annexWall(m: Mesh, P: Pt, L: number, levels: number, top: number, tint: RGB, pass: 'start' | 'end' | null = null) {
  const k = kit(m, P), n = Math.max(1, Math.round(L / 3.55)), W = L / n, D = 1.45, up = F + 0.25, H = (top - 0.55 - up) / (levels - 1), G = 1.9;
  // Set-back ground floor: dark folding panels, a few white posts, soffit above
  const g0 = pass === 'start' ? 2 * W : 0, g1 = pass === 'end' ? L - 2 * W : L; // published: the ground floor held stores and a way through for people on foot
  if (pass) { const s = pass === 'start' ? g0 : g1; k.side(s, 0, up, -9, -G, WHITE, pass === 'end'); k.flat(Math.min(s, pass === 'start' ? 0 : L), Math.max(s, pass === 'start' ? 0 : L), up, -9, -G, SHADE, 2, false); k.flat(Math.min(s, pass === 'start' ? 0 : L), Math.max(s, pass === 'start' ? 0 : L), 0.08, -9, -G, FLOORC, 12); }
  k.face(g0, g1, 0, up, -G, hex('#46403c'), 0); const pn = Math.round((g1 - g0) / 0.62); for (let i = 0; i <= pn; i++) { const s = g0 + ((g1 - g0) * i) / pn; k.face(Math.max(0, s - 0.03), Math.min(L, s + 0.03), 0.1, up - 0.5, -G + 0.03, hex('#2d2826'), 0); } k.face(g0, g1, up - 0.5, up, -G + 0.02, SHADE); k.flat(0, L, 0.08, -G, 0.1, FLOORC, 12); k.flat(0, L, up, -G, 0, SHADE, 2, false); k.side(0, 0, up, -G, 0, SHADE, true); k.side(L, 0, up, -G, 0, SHADE, false);
  for (let i = 4; i < n - 1; i += 4) k.bar(i * W - 0.14, i * W + 0.14, 0, up, -0.75, -0.45, WHITE, 2);
  for (let f = 0; f < levels - 1; f++) { const z = up + f * H, rail = z + 0.95, head = z + H - 0.12;
    k.face(0, L, z + 0.2, rail, 0, WHITE); k.face(0, L, z, z + 0.2, -0.04, hex('#8f8b84'), 0); for (let i = 0; i < n; i++) for (let j = 0; j < 7; j++) { const s = (i + (j + 0.3) / 7) * W; k.face(s, s + W * 0.055, z + 0.02, z + 0.18, 0, WHITE, 0); } // row of short drain slots under each parapet
    k.flat(0, L, rail, -0.13, 0, WHITE, 2); k.face(0, L, head, z + H, 0, WHITE); k.flat(0, L, head, -D, 0, SHADE, 2, false); k.face(0, L, rail - 0.2, rail + 0.45, -D, tint); k.face(0, L, rail + 0.45, head, -D, SHADE);
    for (let i = 0; i < n; i++) { const a = i * W; k.face(a + W * 0.12, a + W * 0.62, rail + 0.1, head - 0.25, -D + 0.02, GLASS, 1); k.face(a + W * 0.36, a + W * 0.38, rail + 0.1, head - 0.25, -D + 0.04, hex('#4a4a48'), 0); k.face(a + W * 0.68, a + W * 0.92, rail - 0.2, head - 0.15, -D + 0.02, hex('#3a332f'), 0);
      for (const [s, r] of [[a + 0.07, true], [a + W - 0.07, false]] as [number, boolean][]) { k.side(s, rail, rail + 0.62, -D, 0, tint, r); k.side(s, rail + 0.62, head, -D, 0, SHADE, r); } k.face(a, a + 0.07, rail, head, 0, WHITE); k.face(a + W - 0.07, a + W, rail, head, 0, WHITE); } }
  k.face(0, L, top - 0.55, top, 0, WHITE);
}
/** The lower tiled annex beside the tall one in the same photos: bands of balconies between white fins, pale inner walls, blank ends, tile roof. */
export function lowAnnexWall(m: Mesh, P: Pt, L: number, levels: number, top: number) {
  const k = kit(m, P), n = Math.max(1, Math.round(L / 3.4)), W = L / n, D = 1.3, tint = hex('#efc9a0'), door = [hex('#2f5f86'), hex('#5a3a2a')];
  for (let f = 0; f < levels; f++) { const z = f * F, end = f === levels - 1 ? top : z + F, rail = z + 1.0, head = end - 0.28;
    k.face(0, L, z + 0.14, rail, 0, WHITE); k.face(0, L, z, z + 0.14, -0.03, hex('#5a4c44'), 0); k.flat(0, L, rail, -0.12, 0, WHITE, 2); k.face(0, L, head, end, 0, WHITE); k.flat(0, L, head, -D, 0, SHADE, 2, false); k.face(0, L, rail - 0.1, rail + 0.4, -D, tint); k.face(0, L, rail + 0.4, head, -D, SHADE);
    for (let i = 0; i < n; i++) { const a = i * W; k.face(a + W * 0.14, a + W * 0.58, rail + 0.05, head - 0.25, -D + 0.02, GLASS, 1); k.face(a + W * 0.66, a + W * 0.9, rail - 0.1, head - 0.15, -D + 0.02, door[(i + f) & 1], 0); k.side(a + 0.08, rail, head, -D, 0, SHADE, true); k.side(a + W - 0.08, rail, head, -D, 0, SHADE, false); k.face(a, a + 0.08, rail, head, 0, WHITE); k.face(a + W - 0.08, a + W, rail, head, 0, WHITE); } }
}
export function blankEnd(m: Mesh, P: Pt, L: number, top: number) { const k = kit(m, P); k.face(0, L, 0, top, 0, WHITE); k.bar(0.25, L - 0.6, 3.4, 3.48, 0, 0.07, hex('#8b857c'), 11); k.bar(1.4, 1.48, 2.9, 3.4, 0, 0.07, hex('#8b857c'), 11); }
export function flatTop(m: Mesh, ring: P2[], top: number) { polygon(m, ring, top, hex('#c9c3b8'), 0); ring.forEach((a, i) => { const b = ring[(i + 1) % ring.length], L = Math.hypot(b[0] - a[0], b[1] - a[1]), u: P2 = [(b[0] - a[0]) / L, (b[1] - a[1]) / L]; m.box([a[0], a[1], top], [u[0], u[1], 0], [-u[1], u[0], 0], L, 0.22, 0.3, WHITE, 2, true, true); }); }

/** Gable roof in red clay tile, the roof the campus planning study describes for Legon. Simple rectangles only. */
export function gableRoof(m: Mesh, ring: P2[], top: number): boolean {
  if (ring.length !== 4) return false; const len = (i: number) => Math.hypot(ring[(i + 1) % 4][0] - ring[i][0], ring[(i + 1) % 4][1] - ring[i][1]), e = len(0) >= len(1) ? 0 : 1, wid = (len(e + 1) + len((e + 3) % 4)) / 2; if (wid > 19 || Math.abs(len(e) - len(e + 2)) > 3) return false;
  const [A, B, C, D] = [0, 1, 2, 3].map(i => ring[(e + i) % 4]), u: P2 = [(B[0] - A[0]) / len(e), (B[1] - A[1]) / len(e)], n: P2 = [u[1], -u[0]], ov = 0.95, g = 0.8, k = Math.tan((23 * Math.PI) / 180), rise = (wid / 2) * k, z0 = top + 0.1 - ov * k * 0.0;
  const M: P2 = [(A[0] + D[0]) / 2, (A[1] + D[1]) / 2], N: P2 = [(B[0] + C[0]) / 2, (B[1] + C[1]) / 2], v = (p: P2, s: number, d: number, z: number): V3 => [p[0] + u[0] * s + n[0] * d, p[1] + u[1] * s + n[1] * d, z], dark = hex('#3b2620'), ridge = z0 + rise + 0.2, eave = z0 + 0.2 - ov * k + 0.18;
  for (const [p, q, s] of [[A, B, 1], [D, C, -1]] as [P2, P2, number][]) { const a = v(p, -g, s * ov, eave), b = v(q, g, s * ov, eave), c = v(N, g, 0, ridge), d = v(M, -g, 0, ridge); m.quad(a, b, c, d, TILE, 3); const lo = (x: V3): V3 => [x[0], x[1], x[2] - 0.16]; m.quad(lo(a), lo(b), lo(c), lo(d), dark, 0); m.quad(lo(lo(a)), lo(lo(b)), b, a, dark, 0); m.quad(lo(lo(a)), a, d, lo(lo(d)), dark, 0); m.quad(lo(lo(b)), b, c, lo(lo(c)), dark, 0); }
  m.tri(v(D, 0, 0, top), v(A, 0, 0, top), v(M, 0, 0, ridge - 0.2), WHITE, 2); m.tri(v(B, 0, 0, top), v(C, 0, 0, top), v(N, 0, 0, ridge - 0.2), WHITE, 2); return true;
}
/** Doorway for a building whose real entrance we have not seen: a door and a plain slab over it, nothing more. */
export function plainDoor(m: Mesh, P: Pt, c: number) { const k = kit(m, P); k.bar(c - 1.7, c + 1.7, 3.0, 3.16, 0, 1.3, CAP); k.face(c - 0.95, c + 0.95, 0.1, 2.55, 0.02, SLAT, 0); for (const s of [-0.85, 0.05]) k.face(c + s, c + s + 0.8, 0.25, 2.4, 0.035, GLASS, 1); k.bar(c - 1.5, c + 1.5, 0, 0.1, 0, 1.3, CAP); }
