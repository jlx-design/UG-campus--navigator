// Building designs taken from the owner's reference images. Each is a style a building can use:
//  - 'jna'    : Jean Nelson Aka Hall (recessed balconies, vent pairs, grilled ground floor, arched entrance tower, 4-column portico)
//  - 'sey'    : Elizabeth Frances Sey Hall (peach entrance, tall white columns, maroon glass doors, crest + name board)
//  - 'atrium' : glazed-atrium block (tiled atrium, overhanging roof slab, glass canopy, black louvred windows, beige base)
// The look follows the reference images; dimensions come from the map outline and are not surveyed.
import { Mesh, V3, RGB, P2, earcut, inset, cleanRing, area2 } from './mesh';

import { eaves } from './legon';
const hex = (h: string): RGB => [parseInt(h.slice(1, 3), 16) / 255, parseInt(h.slice(3, 5), 16) / 255, parseInt(h.slice(5, 7), 16) / 255];
const sh = (c: RGB, k: number): RGB => [c[0] * k, c[1] * k, c[2] * k];
export type Hero = 'jna' | 'sey' | 'atrium';
export interface HeroFootprint { ring: P2[]; hero: Hero; levels?: number; entrance?: number; name?: string; seed?: number }
type Sign = ((name: string, crest?: boolean) => [number, number, number, number] | null) | null;
let SIGN: Sign = null; export const setHeroSigns = (f: Sign) => { SIGN = f; };

const F = 3.25, PL = 0.45;
const PAL = {
  jna:    { wall: hex('#ece6d8'), base: hex('#d9d1c0'), roof: hex('#c0694a'), fascia: hex('#3b2a24'), dark: hex('#1c1a19'), grille: hex('#4a2c25'), trim: hex('#f6f3ec') },
  sey:    { wall: hex('#f0e7d6'), base: hex('#ddd0b8'), roof: hex('#b45a3c'), fascia: hex('#3b2a24'), dark: hex('#201c1a'), grille: hex('#3a2622'), trim: hex('#fbfaf6'), peach: hex('#efcfa3'), door: hex('#5b2d35') },
  atrium: { wall: hex('#f1e4c6'), base: hex('#d6c3a0'), roof: hex('#e9e2d4'), fascia: hex('#6d4c45'), dark: hex('#141516'), grille: hex('#222'), trim: hex('#f4f1ea') },
};

function frame(a: P2, b: P2) {
  const L = Math.hypot(b[0] - a[0], b[1] - a[1]); const u: P2 = [(b[0] - a[0]) / L, (b[1] - a[1]) / L]; const n: P2 = [u[1], -u[0]];
  const P = (s: number, z: number, d: number): V3 => [a[0] + u[0] * s + n[0] * d, a[1] + u[1] * s + n[1] * d, z];
  return { L, u, n, P };
}
type Pf = (s: number, z: number, d: number) => V3;
const rect = (m: Mesh, P: Pf, s0: number, s1: number, z0: number, z1: number, d: number, c: RGB, mat = 2) => { const n = Math.max(1, Math.ceil((s1 - s0) / 9)); for (let i = 0; i < n; i++) { const a = s0 + ((s1 - s0) * i) / n, b = s0 + ((s1 - s0) * (i + 1)) / n; m.quad(P(a, z0, d), P(b, z0, d), P(b, z1, d), P(a, z1, d), c, mat); } }; // long walls in shorter pieces: very thin triangles draw badly
/** Recessed opening: reveals + back panel. */
function hole(m: Mesh, P: Pf, s0: number, s1: number, z0: number, z1: number, D: number, wall: RGB, back: RGB, backMat = 0) {
  m.quad(P(s0, z0, 0), P(s0, z0, -D), P(s0, z1, -D), P(s0, z1, 0), sh(wall, 0.8), 2);
  m.quad(P(s1, z0, -D), P(s1, z0, 0), P(s1, z1, 0), P(s1, z1, -D), sh(wall, 0.8), 2);
  m.quad(P(s0, z1, -D), P(s1, z1, -D), P(s1, z1, 0), P(s0, z1, 0), sh(wall, 0.62), 2);
  m.quad(P(s0, z0, 0), P(s1, z0, 0), P(s1, z0, -D), P(s0, z0, -D), sh(wall, 0.95), 2);
  rect(m, P, s0, s1, z0, z1, -D, back, backMat);
}
/** Wall strip with rectangular holes cut on one row: holes = [s0,s1] pairs, between z0..z1 (holes span hz0..hz1). */
function wallRow(m: Mesh, P: Pf, L: number, z0: number, z1: number, hz0: number, hz1: number, holes: [number, number][], c: RGB) {
  rect(m, P, 0, L, z0, hz0, 0, c); rect(m, P, 0, L, hz1, z1, 0, c);
  let s = 0; for (const [a, b] of holes.sort((x, y) => x[0] - y[0])) { if (a > s) rect(m, P, s, a, hz0, hz1, 0, c); s = Math.max(s, b); } if (s < L) rect(m, P, s, L, hz0, hz1, 0, c);
}
function louvres(m: Mesh, P: Pf, s0: number, s1: number, z0: number, z1: number, d: number, c: RGB, step = 0.13) {
  for (let z = z0 + step; z < z1 - 0.02; z += step) m.quad(P(s0, z - 0.05, d), P(s1, z - 0.05, d), P(s1, z + 0.02, d + 0.06), P(s0, z + 0.02, d + 0.06), c, 11);
}
function grid(m: Mesh, P: Pf, s0: number, s1: number, z0: number, z1: number, d: number, c: RGB, cell = 0.2, t = 0.035) {
  for (let s = s0; s <= s1 + 1e-6; s += cell) rect(m, P, s - t / 2, s + t / 2, z0, z1, d, c, 11);
  for (let z = z0; z <= z1 + 1e-6; z += cell) rect(m, P, s0, s1, z - t / 2, z + t / 2, d, c, 11);
}
function glazing(m: Mesh, P: Pf, s0: number, s1: number, z0: number, z1: number, d: number, cols: number, rows: number, frame: RGB, glass: RGB) {
  rect(m, P, s0, s1, z0, z1, d, glass, 1);
  for (let i = 0; i <= cols; i++) { const s = s0 + ((s1 - s0) * i) / cols; rect(m, P, s - 0.04, s + 0.04, z0, z1, d + 0.03, frame, 11); }
  for (let j = 0; j <= rows; j++) { const z = z0 + ((z1 - z0) * j) / rows; rect(m, P, s0, s1, z - 0.04, z + 0.04, d + 0.03, frame, 11); }
}

export function buildHero(m: Mesh, fp: HeroFootprint) {
  const ring = cleanRing(fp.ring); if (ring.length < 3 || area2(ring) < 30) return;
  const levels = Math.max(2, Math.min(8, fp.levels || 4)), top = levels * F + 0.3, n = ring.length;
  let ent = fp.entrance ?? -1; if (ent < 0) { let best = 0; for (let i = 0; i < n; i++) { const a = ring[i], b = ring[(i + 1) % n], L = Math.hypot(b[0] - a[0], b[1] - a[1]); if (L > best) { best = L; ent = i; } } }
  for (let i = 0; i < n; i++) {
    const f = frame(ring[i], ring[(i + 1) % n]);
    if (fp.hero === 'atrium') atriumWall(m, f, levels, top, i === ent, fp.name);
    else hallWall(m, f, levels, top, i === ent, fp.hero, fp.name, (fp.seed || 0) + i);
  }
  if (fp.hero === 'atrium') slabRoof(m, ring, top, PAL.atrium); else hipRoof(m, ring, top, fp.hero === 'sey' ? PAL.sey : PAL.jna);
}

// ---------- Halls (Jean Nelson Aka / Elizabeth Sey) ----------
function hallWall(m: Mesh, f: ReturnType<typeof frame>, levels: number, top: number, entrance: boolean, hero: Hero, name: string | undefined, seed: number) {
  const pal = hero === 'sey' ? PAL.sey : PAL.jna, { L, P } = f;
  rect(m, P, 0, L, 0, PL, 0.05, pal.base); m.quad(P(0, PL, 0.05), P(L, PL, 0.05), P(L, PL, 0), P(0, PL, 0), sh(pal.base, 1.1));
  // Bay rhythm: [loggia pair | solid bay with vents] repeating, like the reference facade.
  const unit = 8.4, units = Math.max(1, Math.floor((L - 2) / unit)), m0 = (L - units * unit) / 2;
  const entU = entrance && units >= 3 ? Math.floor(units / 2) : -1;
  for (let f0 = 0; f0 < levels; f0++) {
    const z0 = f0 === 0 ? PL : f0 * F, z1 = (f0 + 1) * F;
    const holes: [number, number][] = []; const hz0 = f0 === 0 ? 0.75 : f0 * F + 0.95, hz1 = f0 === 0 ? 3.05 : f0 * F + 2.9;
    for (let k = 0; k < units; k++) {
      if (k === entU) continue;
      const s = m0 + k * unit;
      holes.push([s + 0.45, s + 2.95], [s + 3.15, s + 5.65]);
    }
    wallRow(m, P, L, z0, z1, hz0, hz1, holes, pal.wall);
    for (const [a, b] of holes) {
      if (f0 === 0) { hole(m, P, a, b, hz0, hz1, 0.25, pal.wall, sh(pal.grille, 0.6)); grid(m, P, a, b, hz0, hz1, -0.12, pal.grille, 0.22, 0.04); }
      else { // recessed balcony: deep dark loggia, thin rail, ledge and two slots below
        hole(m, P, a, b, hz0, hz1, 1.3, pal.wall, pal.dark);
        rect(m, P, a + 0.25, a + 1.15, hz0, hz1 - 0.35, -1.27, hex('#2a2422'), 0);
        rect(m, P, a, b, hz0 + 0.42, hz0 + 0.48, -0.03, hex('#4a3a34'), 11);
        for (let s2 = a + 0.2; s2 < b; s2 += 0.4) rect(m, P, s2 - 0.012, s2 + 0.012, hz0, hz0 + 0.45, -0.03, hex('#4a3a34'), 11);
        rect(m, P, a - 0.08, b + 0.08, hz0 - 0.1, hz0, 0.06, hex('#3b2a24'), 0);
        for (const s2 of [a + 0.3, b - 1.05]) rect(m, P, s2, s2 + 0.75, hz0 - 0.5, hz0 - 0.42, 0.015, pal.dark, 0);
      }
    }
    // vents in the solid bays: two pairs of small squares + slot vents below (seen on the reference)
    if (f0 > 0) for (let k = 0; k < units; k++) { if (k === entU) continue; const s = m0 + k * unit + 6.1;
      for (const ds of [0.0, 0.75, 1.45, 2.2]) { if (s + ds + 0.4 > (k === units - 1 ? L : m0 + (k + 1) * unit + 0.4)) continue; rect(m, P, s + ds, s + ds + 0.38, f0 * F + 2.15, f0 * F + 2.5, 0.015, pal.dark, 0); }
      rect(m, P, s + 0.05, s + 0.75, f0 * F + 1.45, f0 * F + 1.55, 0.015, pal.dark, 0); rect(m, P, s + 1.45, s + 2.15, f0 * F + 1.45, f0 * F + 1.55, 0.015, pal.dark, 0); }
    else for (let k = 0; k < units; k++) { if (k === entU) continue; const s = m0 + k * unit + 6.1; for (const ds of [0.0, 0.75]) rect(m, P, s + ds + 0.2, s + ds + 0.58, 2.2, 2.55, 0.015, pal.dark, 0); }
  }
  if (Mesh.leafy && Mesh.sheet) { const tr = sh(pal.trim, 0.93), bar = (s0: number, s1: number, z: number, t: number, d: number) => m.box(P(s0, z, 0), [f.u[0], f.u[1], 0], [f.n[0], f.n[1], 0], s1 - s0, d, t, tr, 31, true, true), c0 = entU >= 0 ? m0 + entU * unit : L, c1 = entU >= 0 ? c0 + unit : L; for (let q = 1; q < levels; q++) { bar(0, c0, q * F - 0.06, 0.12, 0.06); if (c1 < L) bar(c1, L, q * F - 0.06, 0.12, 0.06); } bar(0, c0, PL, 0.06, 0.1); if (c1 < L) bar(c1, L, PL, 0.06, 0.1); eaves(m, P, L, top, 0.8, true); }
  // AC unit now and then
  if (seed % 3 === 0 && units > 1) m.box(P(m0 + unit + 6.2, 2 * F + 2.25, 0), [f.u[0], f.u[1], 0], [f.n[0], f.n[1], 0], 0.9, 0.3, 0.6, hex('#ecebe7'), 11);
  if (entU >= 0) { const c = m0 + (entU + 0.5) * unit; hero === 'sey' ? seyEntrance(m, f, c, levels, top, name) : jnaEntrance(m, f, c, levels, top, name); }
}

function arch(s0: number, s1: number, zs: number, seg = 12): [number, number][] {
  const r = (s1 - s0) / 2, c = s0 + r, out: [number, number][] = [];
  for (let i = 0; i <= seg; i++) { const a = Math.PI - (i / seg) * Math.PI; out.push([c + Math.cos(a) * r, zs + Math.sin(a) * r]); }
  return out;
}

function jnaEntrance(m: Mesh, f: ReturnType<typeof frame>, c: number, levels: number, top: number, name?: string) {
  const pal = PAL.jna, { P, u, n } = f, hw = 3.7, pj = 2.4, h = top + 0.6, pz = 2 * F - 0.1, wall = hex('#f3ecdc'), bar = hex('#2e211d'), glass = hex('#222a33');
  const g0 = c - 2.05, g1 = c + 2.05, gz0 = pz + 0.55, gzA = h - 2.75;
  // Tower from the second floor up: sides, soffit and front around the window
  m.quad(P(c - hw, pz, 0), P(c - hw, pz, pj), P(c - hw, h, pj), P(c - hw, h, 0), sh(wall, 0.9), 2);
  m.quad(P(c + hw, pz, pj), P(c + hw, pz, 0), P(c + hw, h, 0), P(c + hw, h, pj), sh(wall, 0.9), 2);
  m.quad(P(c - hw, pz, 0), P(c + hw, pz, 0), P(c + hw, pz, pj), P(c - hw, pz, pj), sh(wall, 0.7), 2);
  rect(m, P, c - hw, c + hw, pz, gz0, pj, wall); rect(m, P, c - hw, g0, gz0, h, pj, wall); rect(m, P, g1, c + hw, gz0, h, pj, wall);
  rect(m, P, g0, g1, gz0, gzA, pj - 0.2, glass, 1);
  const ar = arch(g0, g1, gzA, 16);
  for (let i = 0; i < ar.length - 1; i++) {
    const [s0, z0] = ar[i], [s1, z1] = ar[i + 1];
    m.quad(P(s0, gzA, pj - 0.2), P(s1, gzA, pj - 0.2), P(s1, z1, pj - 0.2), P(s0, z0, pj - 0.2), glass, 1);
    m.quad(P(s0, z0, pj), P(s1, z1, pj), P(s1, h, pj), P(s0, h, pj), wall, 2);
    m.quad(P(s0, z0, pj), P(s0, z0, pj - 0.2), P(s1, z1, pj - 0.2), P(s1, z1, pj), sh(wall, 0.7), 2);
  }
  const r = (g1 - g0) / 2;
  for (const s of [g0 + 0.03, g0 + r / 2, c, g1 - r / 2, g1 - 0.03]) rect(m, P, s - 0.045, s + 0.045, gz0, gzA + Math.sqrt(Math.max(0, r * r - (s - c) ** 2)), pj - 0.17, bar, 11);
  for (let z = gz0; z <= gzA + 0.01; z += (gzA - gz0) / 4) rect(m, P, g0, g1, z - 0.045, z + 0.045, pj - 0.16, bar, 11);
  const band = (gz0 + gzA) / 2; rect(m, P, g0, g1, band - 0.3, band + 0.25, pj - 0.15, hex('#cdb08a'), 0);
  for (const s of [c - 1.0, c + 0.1]) for (const z of [gz0 + (gzA - gz0) * 0.2, gz0 + (gzA - gz0) * 0.72]) m.quad(P(s, z, pj - 0.14), P(s + 0.9, z, pj - 0.14), P(s + 0.9, z + 0.85, pj + 0.3), P(s, z + 0.85, pj + 0.3), hex('#77879a'), 1);
  // Gable roof and dark fascia
  const ridge = h + 2.3, ov = 0.6;
  m.quad(P(c - hw - ov, h, pj + ov), P(c, ridge, pj + ov), P(c, ridge, -1), P(c - hw - ov, h, -1), pal.roof, 3);
  m.quad(P(c, ridge, pj + ov), P(c + hw + ov, h, pj + ov), P(c + hw + ov, h, -1), P(c, ridge, -1), sh(pal.roof, 0.9), 3);
  m.tri(P(c - hw, h, pj), P(c + hw, h, pj), P(c, ridge - 0.25, pj), wall, 2);
  m.quad(P(c - hw - ov, h - 0.3, pj + ov), P(c, ridge - 0.3, pj + ov), P(c, ridge, pj + ov + 0.02), P(c - hw - ov, h, pj + ov + 0.02), pal.fascia);
  m.quad(P(c, ridge - 0.3, pj + ov), P(c + hw + ov, h - 0.3, pj + ov), P(c + hw + ov, h, pj + ov + 0.02), P(c, ridge, pj + ov + 0.02), pal.fascia);
  // Paired white columns carrying the tower
  for (const s of [-3.4, -2.6, 2.6, 3.4]) { m.cylinder(P(c + s, 0, pj - 0.25), 0.19, pz, pal.trim, 14); m.box(P(c + s - 0.26, 0, pj - 0.51), [u[0], u[1], 0], [n[0], n[1], 0], 0.52, 0.52, 0.3, pal.base, 0, true, true); }
  // Entrance wall: dark windows above, name board, maroon doors, side grilles
  for (const s of [c - 2.1, c - 0.65, c + 0.8]) { rect(m, P, s, s + 1.3, 4.3, 5.6, 0.02, pal.dark, 1); rect(m, P, s + 0.62, s + 0.68, 4.3, 5.6, 0.04, bar, 11); }
  rect(m, P, c - 1.45, c + 1.45, PL, 3.05, 0.02, hex('#d8cbb0'), 2);
  for (const s of [c - 1.15, c + 0.05]) { rect(m, P, s, s + 1.1, PL, 2.75, 0.04, hex('#5e2b2c'), 0); rect(m, P, s + 0.14, s + 0.96, 1.0, 2.6, 0.06, hex('#39434d'), 1); }
  for (const s of [c - 2.25, c + 1.65]) { rect(m, P, s, s + 0.6, 1.0, 2.6, 0.02, sh(pal.grille, 0.6), 0); grid(m, P, s, s + 0.6, 1.0, 2.6, 0.04, pal.grille, 0.2, 0.035); }
  sign(m, P, c, 3.55, 0.08, 1.75, 0.45, name, true);
  steps(m, f, c, hw + 0.3, pj - 0.2, 3);
}

function seyEntrance(m: Mesh, f: ReturnType<typeof frame>, c: number, levels: number, top: number, name?: string) {
  const pal = PAL.sey, { P, u, n } = f, hw = 4.6, pj = 0.8;
  // Peach entrance wall, recessed under an upper slab, with two pairs of maroon glass doors.
  rect(m, P, c - hw, c + hw, 0, 2 * F + 0.4, pj, pal.peach);
  m.quad(P(c - hw, 0, 0), P(c - hw, 0, pj), P(c - hw, 2 * F + 0.4, pj), P(c - hw, 2 * F + 0.4, 0), sh(pal.peach, 0.9), 2);
  m.quad(P(c + hw, 0, pj), P(c + hw, 0, 0), P(c + hw, 2 * F + 0.4, 0), P(c + hw, 2 * F + 0.4, pj), sh(pal.peach, 0.9), 2);
  rect(m, P, c - hw, c + hw, 2 * F + 0.4, top, pj, pal.wall);
  for (const s0 of [c - 3.9, c - 0.9]) { // door sets
    rect(m, P, s0, s0 + 2.6, PL, 3.3, pj + 0.02, pal.door, 0);
    for (const k of [0, 1]) rect(m, P, s0 + 0.15 + k * 1.25, s0 + 1.2 + k * 1.25, PL + 0.25, 2.65, pj + 0.04, hex('#5d564c'), 1);
    rect(m, P, s0 + 0.15, s0 + 2.45, 2.8, 3.2, pj + 0.04, hex('#3a3f46'), 1);
  }
  // Upper storey: dark window band with posters-like glazing
  rect(m, P, c - 3.8, c + 2.4, 4.6, 6.1, pj + 0.02, hex('#2a2422'), 1);
  for (let s = c - 3.8; s <= c + 2.4; s += 1.55) rect(m, P, s - 0.05, s + 0.05, 4.6, 6.1, pj + 0.04, hex('#4b2a2c'), 11);
  sign(m, P, c - 0.6, 3.55, pj + 0.05, 2.7, 0.6, name, true);
  // Tall white columns in front
  const pd = pj + 3.0, cz = levels >= 3 ? 3 * F : 2 * F;
  for (const s of [c - hw + 0.4, c + hw - 0.4, c + hw + 1.6]) m.cylinder(P(s, 0, pd), 0.34, cz, pal.trim, 18);
  m.box(P(c - hw - 0.4, cz, pj), [u[0], u[1], 0], [n[0], n[1], 0], 2 * hw + 2.6, pd - pj + 0.6, 0.4, pal.trim, 0, true, true);
  // Light floor tiles and steps
  m.box(P(c - hw - 0.5, 0, pj), [u[0], u[1], 0], [n[0], n[1], 0], 2 * hw + 3, pd - pj + 0.7, PL, hex('#e6ddd2'), 12);
  steps(m, f, c + 0.6, hw + 1.6, pd + 0.7, 3);
}

function sign(m: Mesh, P: Pf, c: number, z: number, d: number, hw: number, hh: number, name: string | undefined, crest: boolean) {
  const uv = name && SIGN ? SIGN(name, crest) : null; if (!uv) return;
  m.quadUV(P(c - hw, z - hh, d), P(c + hw, z - hh, d), P(c + hw, z + hh, d), P(c - hw, z + hh, d), [1, 1, 1], 10, uv);
}
function steps(m: Mesh, f: ReturnType<typeof frame>, c: number, hw: number, d0: number, k: number) {
  const { P, u, n } = f; for (let i = 0; i < k; i++) m.box(P(c - hw, 0, d0 + i * 0.35 - 0.1), [u[0], u[1], 0], [n[0], n[1], 0], 2 * hw, 1.2 - i * 0.35 + 0.35 * (k - 1 - i), PL - (i * PL) / k, hex('#ebe7e0'), 12);
}

// ---------- Glazed atrium block ----------
function atriumWall(m: Mesh, f: ReturnType<typeof frame>, levels: number, top: number, entrance: boolean, name?: string) {
  const pal = PAL.atrium, { L, P, u, n } = f;
  const aw = entrance && L > 22 ? 11 : 0, ac = L / 2;
  const holes: [number, number][] = [];
  // Louvred windows: pattern narrow + wide, like the reference
  const items: [number, number][] = []; for (let s = 1.2; s < L - 1.6; s += 3.6) { if (aw && s + 2.4 > ac - aw / 2 - 0.6 && s < ac + aw / 2 + 0.6) continue; items.push([s, s + 0.45], [s + 1.0, s + 2.1]); }
  for (let fl = 0; fl < levels; fl++) {
    const z0 = fl * F, z1 = (fl + 1) * F, hz0 = z0 + 1.05, hz1 = z0 + 2.4;
    holes.length = 0; for (const it of items) holes.push(it); if (aw) holes.push([ac - aw / 2, ac + aw / 2]);
    const col = fl === 0 ? pal.base : pal.wall;
    if (fl === 0) { rect(m, P, 0, L, 0, 1.2, 0, pal.base); wallRow(m, P, L, 1.2, z1, hz0, hz1, holes, pal.wall); }
    else wallRow(m, P, L, z0, z1, hz0, hz1, holes, col);
    if (aw) { rect(m, P, ac - aw / 2, ac + aw / 2, z0, hz0, 0, pal.wall); rect(m, P, ac - aw / 2, ac + aw / 2, hz1, z1, 0, pal.wall); }
    for (const [a, b] of items) { hole(m, P, a, b, hz0, hz1, 0.18, pal.wall, pal.dark); louvres(m, P, a + 0.04, b - 0.04, hz0, hz1, -0.14, hex('#6b6e70')); }
  }
  rect(m, P, 0, L, levels * F, top + 0.2, 0, pal.wall);
  // Drainpipes
  for (const s of [ac - aw / 2 - 1.4, ac + aw / 2 + 1.4, 0.4, L - 0.4]) if (s > 0 && s < L) m.box(P(s, 0, 0.02), [u[0], u[1], 0], [n[0], n[1], 0], 0.11, 0.11, top, hex('#dedad2'), 11);
  if (!aw) return;
  // Atrium: projecting tiled frame + big dark glazing, overhanging slab, glass canopy over the doors
  const pj = 1.0, a0 = ac - aw / 2, a1 = ac + aw / 2, at = top + 1.0;
  m.quad(P(a0, 0, 0), P(a0, 0, pj), P(a0, at, pj), P(a0, at, 0), hex('#575a5d'), 0);
  m.quad(P(a1, 0, pj), P(a1, 0, 0), P(a1, at, 0), P(a1, at, pj), hex('#575a5d'), 0);
  const tones = ['#2e3032', '#4f5356', '#7d8285', '#a6aaab', '#1f2123', '#62676a'];
  for (let s = a0; s < a1 - 1e-6; s += 1.1) for (let z = 0; z < at - 1e-6; z += 1.1) {
    const inGlass = s >= a0 + 1.1 - 1e-6 && s < a1 - 1.1 - 1e-6 && z < at - 1.1; if (inGlass) continue;
    const t = tones[(Math.floor(s * 7.3) + Math.floor(z * 3.1) * 5) % tones.length];
    rect(m, P, s, Math.min(s + 1.1, a1), z, Math.min(z + 1.1, at), pj, hex(t), 0);
  }
  glazing(m, P, a0 + 1.1, a1 - 1.1, 3.3, at - 1.1, pj - 0.05, 6, Math.max(3, levels * 3 - 3), hex('#2a2b2d'), hex('#2c3137'));
  // Entrance shopfront
  rect(m, P, a0 + 1.1, a1 - 1.1, 3.0, 3.3, pj - 0.3, hex('#26282a'), 0); m.quad(P(a0 + 1.1, 0.02, pj), P(a1 - 1.1, 0.02, pj), P(a1 - 1.1, 0.02, pj - 0.3), P(a0 + 1.1, 0.02, pj - 0.3), hex('#9a8a78'), 12);
  glazing(m, P, a0 + 1.1, a1 - 1.1, 0.05, 3.0, pj - 0.3, 6, 1, hex('#3a3c3e'), hex('#5a5048'));
  m.box(P(a0 - 0.3, 3.35, pj), [u[0], u[1], 0], [n[0], n[1], 0], aw + 0.6, 1.8, 0.06, hex('#a9b9c4'), 1, true, true);
  for (let s = a0 + 0.4; s <= a1 - 0.3; s += 1.5) m.box(P(s, 3.4, pj), [u[0], u[1], 0], [n[0], n[1], 0], 0.04, 1.7, 0.04, hex('#bfc3c4'), 11);
  m.box(P(a0 - 1.3, at, -0.2), [u[0], u[1], 0], [n[0], n[1], 0], aw + 2.6, pj + 3.0, 0.28, pal.trim, 0, true, true);
  m.box(P(a0 - 1.3, at - 0.05, pj + 2.75), [u[0], u[1], 0], [n[0], n[1], 0], aw + 2.6, 0.05, 0.35, pal.fascia, 0);
  sign(m, P, a1 - 0.6, 2.2, pj - 0.2, 0.4, 0.35, undefined, false); void name;
}

function hipRoof(m: Mesh, ring: P2[], top: number, pal: { roof: RGB; fascia: RGB; trim: RGB }) {
  const ov = 0.8, pitch = Math.tan((20 * Math.PI) / 180), out = inset(ring, -ov) || ring;
  let run = 6, inner: P2[] | null = null; while (run > 1 && !(inner = inset(ring, run))) run *= 0.7;
  const n = ring.length, rise = (run + ov) * pitch;
  for (let i = 0; i < n; i++) { const a = ring[i], b = ring[(i + 1) % n], A = out[i], B = out[(i + 1) % n];
    m.quad([a[0], a[1], top], [b[0], b[1], top], [B[0], B[1], top], [A[0], A[1], top], sh(pal.trim, 0.8));
    m.quad([A[0], A[1], top - 0.1], [B[0], B[1], top - 0.1], [B[0], B[1], top + 0.3], [A[0], A[1], top + 0.3], pal.fascia); }
  if (!inner) { for (const [i, j, k] of earcut(out)) m.tri([out[i][0], out[i][1], top + 0.3], [out[j][0], out[j][1], top + 0.3], [out[k][0], out[k][1], top + 0.3], pal.roof, 3); return; }
  for (let i = 0; i < n; i++) { const A = out[i], B = out[(i + 1) % n], C = inner[(i + 1) % n], D = inner[i];
    m.quad([A[0], A[1], top + 0.3], [B[0], B[1], top + 0.3], [C[0], C[1], top + 0.3 + rise], [D[0], D[1], top + 0.3 + rise], sh(pal.roof, 0.88 + 0.12 * Math.abs(Math.sin(i * 1.7))), 3); }
  for (const [i, j, k] of earcut(inner)) m.tri([inner[i][0], inner[i][1], top + 0.3 + rise], [inner[j][0], inner[j][1], top + 0.3 + rise], [inner[k][0], inner[k][1], top + 0.3 + rise], pal.roof, 3);
}

function slabRoof(m: Mesh, ring: P2[], top: number, pal: { roof: RGB; fascia: RGB; trim: RGB }) {
  const out = inset(ring, -0.9) || ring, z = top + 0.2, n = ring.length;
  for (const [i, j, k] of earcut(out)) { m.tri([out[i][0], out[i][1], z + 0.3], [out[j][0], out[j][1], z + 0.3], [out[k][0], out[k][1], z + 0.3], pal.roof, 0); m.tri([out[k][0], out[k][1], z], [out[j][0], out[j][1], z], [out[i][0], out[i][1], z], sh(pal.trim, 0.85), 0); }
  for (let i = 0; i < n; i++) { const A = out[i], B = out[(i + 1) % n]; m.quad([A[0], A[1], z], [B[0], B[1], z], [B[0], B[1], z + 0.3], [A[0], A[1], z + 0.3], pal.fascia); }
}
