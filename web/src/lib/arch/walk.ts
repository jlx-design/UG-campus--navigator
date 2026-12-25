// Game-style walk through the campus, seen through the walker's own eyes: joystick, drag to look, building collision,
// minimap and "go to" list. Scene is built from the same map outlines as the map layer; details are illustrative.
import { drawStadium, inStadium } from './stadium';
import { Mesh, P2, V3, RGB } from './mesh';
import { buildSimple, STYLES } from './building';
import { Scene, sunMatrix } from './render';
import { RealRenderer, View } from './real';
import { PbrRenderer } from './pbr';
import { ball } from './flora';
import { buildRoads, litter } from './roads';
import { forecourt, skirt } from './grounds';
import { Sheets, forgetFull, loadSurfaces, uploadGently } from './surfaces';
import { COL, polygon, topiary, shrub, palm, gardenBed, croton, hedge, stoneWall, lilyPond } from './environment';
import { gatehouse, isBlock, longest } from './legon';
import { groundMap, plant, Scatter } from './scatter';
import type { World, WorldBuilding } from './layer';
import { Hill, breaks, buildHill, cutAt, findHill, footLift, heightAt, hillTrees, inHill, keepOff, median, theatreRing } from './hill';
import { heart } from './hallcourt';
import { Fit, inSquare, pushOut, squareTrees } from './square';
import { LANDMARKS, SHEET_URL, at, garden, getBytes, landmarkFor, placeModel, swapIn, Pose } from './models';

export interface WalkOptions {
  load: (to?: { lat: number; lng: number }) => Promise<World>;
  destination?: { id: string; name: string; lat: number; lng: number } | null;
  onExit: () => void;
  /** Fixes the drawing quality (0–2) instead of adapting to the phone. */
  quality?: number;
}
interface Item { b: WorldBuilding; near?: Scene; far?: Scene }

const SLAB: RGB = [0.86, 0.79, 0.69];
const SUN0 = (() => { const v = [0.55, -0.62, 0.72], l = Math.hypot(v[0], v[1], v[2]); return v.map(a => a / l); })();
const CSS = `
.wk{position:fixed;inset:0;z-index:10000;background:linear-gradient(#6f9fd6 0%,#cfe2f3 55%,#cfe2f3 100%);touch-action:none;user-select:none;-webkit-user-select:none;-webkit-touch-callout:none;font-family:inherit;color:#111827;overflow:hidden}
.wk canvas.wk-3d{position:absolute;inset:0;width:100%;height:100%;display:block}
.wk button{font:inherit;font-weight:700;font-size:13px;border:0;border-radius:999px;background:#ffffffe6;color:#111827;padding:10px 14px;box-shadow:0 2px 10px #0003}
.wk .top{position:absolute;left:12px;right:12px;top:calc(10px + env(safe-area-inset-top));display:flex;gap:8px;align-items:flex-start;justify-content:space-between;pointer-events:none}
.wk .top>*{pointer-events:auto}
.wk .map{width:112px;height:112px;border-radius:50%;border:3px solid #fff;box-shadow:0 2px 10px #0004;background:#8fae6a}
.wk .col{display:flex;flex-direction:column;gap:8px;align-items:flex-end}
.wk .where{pointer-events:none;position:absolute;left:50%;transform:translateX(-50%);top:calc(134px + env(safe-area-inset-top));background:#111827d0;color:#fff;border-radius:999px;padding:6px 12px;font-size:12px;font-weight:700;white-space:nowrap;max-width:92%;overflow:hidden;text-overflow:ellipsis}
.wk .stick{position:absolute;left:22px;bottom:calc(28px + env(safe-area-inset-bottom));width:128px;height:128px;border-radius:50%;background:#ffffff55;border:2px solid #ffffffaa;touch-action:none}
.wk .knob{position:absolute;left:36px;top:36px;width:56px;height:56px;border-radius:50%;background:#fff;box-shadow:0 2px 8px #0005;pointer-events:none}
.wk .run{position:absolute;right:22px;bottom:calc(50px + env(safe-area-inset-bottom));width:76px;height:76px;padding:0;border-radius:50%}
.wk .court{position:absolute;left:50%;transform:translateX(-50%);bottom:calc(196px + env(safe-area-inset-bottom));padding:12px 16px;white-space:nowrap}.wk .court[hidden]{display:none}
.wk .run.on{background:#1d4ed8;color:#fff}
.wk .list{position:absolute;inset:calc(60px + env(safe-area-inset-top)) 16px calc(24px + env(safe-area-inset-bottom));background:#fff;border-radius:18px;box-shadow:0 8px 30px #0005;display:none;flex-direction:column;padding:12px;gap:8px;z-index:3}
.wk .list.open{display:flex}
.wk .list input{font:inherit;font-size:16px;padding:10px 12px;border:1px solid #d1d5db;border-radius:12px;user-select:text;-webkit-user-select:text}
.wk .list .rows{overflow:auto;flex:1;touch-action:pan-y}
.wk .list .rows button{display:block;width:100%;text-align:left;box-shadow:none;background:none;border-radius:8px;border-bottom:1px solid #eee;font-weight:600}
.wk .facts{position:absolute;left:0;right:0;bottom:calc(4px + env(safe-area-inset-bottom));text-align:center;font-size:11px;line-height:1.35;color:#0b1b33;padding:0 12px;z-index:3;pointer-events:none;text-shadow:0 0 3px #fff,0 0 3px #fff,0 0 3px #fff;transition:opacity .6s}
.wk .busy{white-space:pre-line;text-align:center;padding:0 24px;position:absolute;inset:0;display:flex;align-items:center;justify-content:center;background:#cfe2f3;font-weight:700;z-index:2}
`;

const cross = (a: number[], b: number[]) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const dot = (a: number[], b: number[]) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const unit = (a: number[]) => { const l = Math.hypot(a[0], a[1], a[2]) || 1; return a.map(v => v / l); };
function mul4(a: number[], b: number[]) { const o = new Array(16).fill(0); for (let i = 0; i < 4; i++) for (let j = 0; j < 4; j++) for (let k = 0; k < 4; k++) o[j * 4 + i] += a[k * 4 + i] * b[j * 4 + k]; return o; }
const NEAR = 0.3, FAR = 1600;
function viewOf(eye: number[], at: number[], fovY: number, aspect: number): View {
  const z = unit([eye[0] - at[0], eye[1] - at[1], eye[2] - at[2]]), x = unit(cross([0, 0, 1], z)), y = cross(z, x);
  const V = [x[0], y[0], z[0], 0, x[1], y[1], z[1], 0, x[2], y[2], z[2], 0, -dot(x, eye), -dot(y, eye), -dot(z, eye), 1], t = 1 / Math.tan(fovY / 2);
  return { matrix: mul4([t / aspect, 0, 0, 0, 0, t, 0, 0, 0, 0, (FAR + NEAR) / (NEAR - FAR), -1, 0, 0, (2 * FAR * NEAR) / (NEAR - FAR), 0], V), eye, right: x, up: y, fwd: z.map(v => -v), tan: 1 / t, aspect, near: NEAR, far: FAR };
}
const segDist = (x: number, y: number, a: P2, b: P2) => { const dx = b[0] - a[0], dy = b[1] - a[1], t = Math.max(0, Math.min(1, ((x - a[0]) * dx + (y - a[1]) * dy) / (dx * dx + dy * dy || 1))); return { d: Math.hypot(x - a[0] - dx * t, y - a[1] - dy * t), x: a[0] + dx * t, y: a[1] + dy * t }; };
const inRing = (x: number, y: number, r: P2[]) => { let c = false; for (let i = 0, j = r.length - 1; i < r.length; j = i++) { const a = r[i], b = r[j]; if ((a[1] > y) !== (b[1] > y) && x < ((b[0] - a[0]) * (y - a[1])) / (b[1] - a[1]) + a[0]) c = !c; } return c; };
const inside = (x: number, y: number, b: WorldBuilding) => Math.abs(x - b.cx) <= b.r && Math.abs(y - b.cy) <= b.r && inRing(x, y, b.outer) && !b.holes.some(h => inRing(x, y, h));

/** Keeps a circle of radius `rad` out of building walls. */
export function collide(x: number, y: number, list: WorldBuilding[], rad = 0.55): P2 {
  for (let pass = 0; pass < 2; pass++) for (const b of list) {
    if (Math.abs(x - b.cx) > b.r + 2 || Math.abs(y - b.cy) > b.r + 2) continue;
    for (const ring of [b.outer, ...b.holes]) for (let i = 0; i < ring.length; i++) {
      const s = segDist(x, y, ring[i], ring[(i + 1) % ring.length]);
      if (s.d < rad && s.d > 1e-4) { x = s.x + ((x - s.x) / s.d) * rad; y = s.y + ((y - s.y) / s.d) * rad; }
    }
  }
  return [x, y];
}

const COURT = 'balme-courtyard'; // a stop inside the library's garden court
declare const __BUILD_LABEL__: string;
export function startWalk(opts: WalkOptions) {
  const root = document.createElement('div'); root.className = 'wk'; root.setAttribute('role', 'application'); root.setAttribute('aria-label', 'Walk the campus');
  root.innerHTML = `<style>${CSS}</style><canvas class="wk-3d"></canvas>
    <div class="top"><canvas class="map" width="224" height="224" aria-label="Small map"></canvas>
      <div class="col"><button data-a="exit">✕ Exit</button><button data-a="goto">Go to…</button></div></div>
    <div class="where" hidden></div><div class="stick" aria-label="Move"><div class="knob"></div></div><button class="run">Run</button><button class="court" data-a="court" hidden></button>
    <div class="list"><input placeholder="Search a place" aria-label="Search a place"><div class="rows"></div><button data-a="close">Close</button></div>
    <div class="busy">Building the campus…</div><div class="facts"></div>`;
  document.body.appendChild(root);
  const $ = <T extends HTMLElement>(s: string) => root.querySelector(s) as T;
  const cv = $<HTMLCanvasElement>('.wk-3d'), mini = $<HTMLCanvasElement>('.map'), mc = mini.getContext('2d')!, where = $('.where'), knob = $('.knob'), stick = $('.stick'), runBtn = $('.run'), courtBtn = $('.court'), list = $('.list'), rows = $('.rows'), busy = $('.busy'), search = $<HTMLInputElement>('input');
  const gl = (cv.getContext('webgl2', { antialias: false, alpha: false }) || cv.getContext('webgl', { antialias: true, alpha: false })) as WebGLRenderingContext | null;

  let R: RealRenderer | PbrRenderer, fine: PbrRenderer | null = null, foot = 0, shades = [[1e9, 1e9, 0], [1e9, 1e9, 0]], scatter: Scatter, world: World | null = null, items: Item[] = [], statics: Scene[] = [], models = new Map<string, ArrayBuffer>(), SUN = SUN0, scale = 1.5, slow = 20, seenFrames = 0, prev = 0, beacon: Scene | null = null;
  let px = 0, py = 0, face = 0, yaw = 0, pitch = 0, run = false, phase = 0, moving = false;
  let mx = 0, my = 0, stopped = false, raf = 0, last = 0, light: number[] = [], shadowX = 1e9, shadowY = 1e9, shadowYaw = 0,  lodAt = 0, hudAt = 0, dest = opts.destination || null, destXY: P2 | null = null;
  const keys = new Set<string>();

  const free = (s?: Scene | null) => { if (s) R.free(s); };
  function clearWorld() { for (const it of items) { free(it.near); free(it.far); } items = []; statics.forEach(free); statics = []; free(beacon); beacon = null; }

  // ── Static surroundings: grass, roads with pavements, trees, lamps ──
  function buildGround(w: World) {
    const g = new Mesh(); g.quad([-1500, -1500, 0], [1500, -1500, 0], [1500, 1500, 0], [-1500, 1500, 0], COL.grass, 5); statics.push(R.upload(cutAt(g.data, breaks(hill))));
    const m = new Mesh();
    const strip = (a: P2, b: P2, hw: number, z: number, col: RGB, mat: number) => {
      const L = Math.hypot(b[0] - a[0], b[1] - a[1]); if (L < 0.3) return; const u: P2 = [(b[0] - a[0]) / L, (b[1] - a[1]) / L], n: P2 = [-u[1], u[0]];
      const P = (p: P2, s: number, e: number): V3 => [p[0] + n[0] * s + u[0] * e, p[1] + n[1] * s + u[1] * e, z];
      m.quad(P(a, -hw, -hw * 0.6), P(b, -hw, hw * 0.6), P(b, hw, hw * 0.6), P(a, hw, -hw * 0.6), col, mat);
    };
    const wide = (c: string) => (c === 'primary' || c === 'secondary' ? 4.5 : c === 'tertiary' ? 4 : c === 'minor' ? 3.2 : 2.2);
    if (Mesh.sheet) for (const t of buildRoads(w.roads, wide)) { const s = R.upload(cutAt(t.m.data, breaks(hill))); s.cx = t.cx; s.cy = t.cy; s.r = 95; s.flat = true; statics.push(s); } else {
    for (const r of w.roads) if (r.cls !== 'path' && !r.aisle) for (let i = 0; i < r.pts.length - 1; i++) { strip(r.pts[i], r.pts[i + 1], wide(r.cls) + 3.4, 0.015, [0.66, 0.5, 0.39], 8); strip(r.pts[i], r.pts[i + 1], wide(r.cls) + 2, 0.02, SLAB, 23); strip(r.pts[i], r.pts[i + 1], wide(r.cls) + 0.22, 0.03, [0.93, 0.92, 0.88], 0); }
    for (const r of w.roads) for (let i = 0; i < r.pts.length - 1; i++) {
      const a = r.pts[i], b = r.pts[i + 1];
      if (r.cls === 'path') { strip(a, b, 1.3, 0.045, SLAB, 23); continue; }
      if (r.aisle) { strip(a, b, 7.4, 0.05, COL.asphalt, 6); const L = Math.hypot(b[0] - a[0], b[1] - a[1]), u: P2 = [(b[0] - a[0]) / L, (b[1] - a[1]) / L]; for (let s = 1.65; s < L - 1; s += 2.7) for (const e of [-1, 1]) { const c = (d: number): P2 => [a[0] + u[0] * s - u[1] * e * d, a[1] + u[1] * s + u[0] * e * d]; strip(c(2.7), c(7.2), 0.05, 0.07, COL.line, 0); } continue; }
      strip(a, b, wide(r.cls), 0.06 + (r.cls === 'service' ? 0 : 0.005), COL.asphalt, 6);
      if (r.cls !== 'service') { const L = Math.hypot(b[0] - a[0], b[1] - a[1]), u: P2 = [(b[0] - a[0]) / L, (b[1] - a[1]) / L];
        for (let s = 2; s < L - 2; s += 6) strip([a[0] + u[0] * s, a[1] + u[1] * s], [a[0] + u[0] * (s + 2.4), a[1] + u[1] * (s + 2.4)], 0.08, 0.08, COL.line, 0); }
    }
    }
    if (m.data.length) statics.push(R.upload(cutAt(m.data, breaks(hill))));
    { const k = new Mesh(); Mesh.leafy = true; median(k, w.roads, wide); Mesh.leafy = false; if (k.data.length) statics.push(R.upload(cutAt(k.data, breaks(hill)))); }
    drawAreas(w);
    if (hill) { const k = new Mesh(); Mesh.leafy = true; buildHill(k, hill); Mesh.leafy = false; const s = R.upload(k.data), c = hill.garden; if (c) { s.cx = c.x - c.L / 2 - 40; s.cy = c.y; s.r = c.L + 130; } statics.push(s); }
    const ground = groundMap(w, inRing), blocked = (x: number, y: number) => ground(x, y) > 1;
    const lib = w.buildings.find(b => b.site?.fit)?.site; square = lib ? { pose: lib.pose, fit: lib.fit! } : null;
    paved = w.buildings.filter(b => b.site).map(b => { const { l, pose } = b.site!, [s0, s1] = l.id === 'balme' ? [-40, 40] : l.id === 'greathall' ? [-20, 33] : [-5, 82], d = l.id === 'balme' ? 9 : l.id === 'greathall' ? 30.5 : 22.5; return [at(pose, s0, 0), at(pose, s1, 0), at(pose, s1, d), at(pose, s0, d)]; });
    scatter.clear(); scatter.spots = plant(w, ground, wide).filter(s => /lamp|croton|hedge/.test(s.k) || !w.buildings.some(b => { // keep the view of an entrance clear
      if (!b.name || Math.hypot(b.cx - s.x, b.cy - s.y) > b.r + 60) return false; let o: P2, n: P2, d = 24, half = 7; if (b.site) { const { l, pose } = b.site; o = at(pose, l.door, 0); n = pose.n; d = l.stand + 6; half = 16; } else { const e = b.front ?? longest(b.outer), p = b.outer[e], q = b.outer[(e + 1) % b.outer.length], L = Math.hypot(q[0] - p[0], q[1] - p[1]) || 1; n = [(q[1] - p[1]) / L, -(q[0] - p[0]) / L]; o = [(p[0] + q[0]) / 2, (p[1] + q[1]) / 2]; }
      const x = s.x - o[0], y = s.y - o[1], f = x * n[0] + y * n[1]; return f > 0 && f < d && Math.abs(x * n[1] - y * n[0]) < half; })); 
    if (w.stadium) { const st = w.stadium; scatter.spots = scatter.spots.filter(s => !inStadium(st, s.x, s.y, 4)); }
    if (square) { const q = square; scatter.spots = [...scatter.spots.filter(s => !inSquare(q.pose, q.fit, s.x, s.y)), ...squareTrees(q.pose, q.fit).filter(s => ground(s.x, s.y) < 3 || inSquare(q.pose, q.fit, s.x, s.y))]; }
    if (hill) { const q = hill; scatter.spots = [...scatter.spots.filter(s => !inHill(q, s.x, s.y)), ...hillTrees(q)]; }
    if (Mesh.sheet) { const k = new Mesh(); for (const s of scatter.spots) if (/shade|khaya|pelto|sass|rain|mille|cork|mango|pine|ashoka/.test(s.k) && Math.hypot(s.x, s.y) < 330) litter(k, s.x, s.y, (s.k === 'khaya' || s.k === 'rain' ? 4.4 : 3) * s.s); if (k.data.length) statics.push(R.upload(cutAt(k.data, breaks(hill)))); } // earth and dry leaves under the trees
    scatter.open = (x, y) => { if (ground(x, y) > 3 || (w.stadium && inStadium(w.stadium, x, y)) || inHill(hill, x, y) || (square && inSquare(square.pose, square.fit, x, y))) return false; for (const r of w.roads) for (let i = 1; i < r.pts.length; i++) { const a = r.pts[i - 1], b = r.pts[i]; if (segDist(x, y, a, b).d < (r.cls === 'path' ? 1.5 : r.aisle ? 7.6 : wide(r.cls) + 3)) return false; } return !paved.some(p => inRing(x, y, p)); }; Mesh.leafy = true;
    const pond = w.toLocal(-0.1870479, 5.6510737); // listed as Balme Library Fountain; its size is judged from a photo
    if (!square && Math.hypot(pond[0], pond[1]) < 600 && !blocked(pond[0], pond[1])) { const t = new Mesh(); lilyPond(t, pond[0], pond[1], 15, 10); const sc = R.upload(t.data); sc.cx = pond[0]; sc.cy = pond[1]; sc.r = 20; statics.push(sc); }
    Mesh.leafy = false;
  }

  /** Paved forecourt, clipped conifers, flower beds and palms at the front of halls and the library (decoration). */
  function drawAreas(w: World) {
    const m = new Mesh(), white: RGB = [0.95, 0.95, 0.92];
    for (const a of w.areas) { if (a.kind === 'wood' || a.kind === 'stadium' || a.ring.length > 120) continue; if (a.kind === 'water') { polygon(m, a.ring, 0.04, [0.13, 0.2, 0.19], 1); continue; }
      const r = a.ring, e = longest(r), p = r[e], q = r[(e + 1) % r.length], L = Math.hypot(q[0] - p[0], q[1] - p[1]), u: P2 = [(q[0] - p[0]) / L, (q[1] - p[1]) / L], n: P2 = [-u[1], u[0]]; let s0 = 1e9, s1 = -1e9, d0 = 1e9, d1 = -1e9, area = 0;
      r.forEach((c, i) => { const s = (c[0] - p[0]) * u[0] + (c[1] - p[1]) * u[1], d = (c[0] - p[0]) * n[0] + (c[1] - p[1]) * n[1], b = r[(i + 1) % r.length]; s0 = Math.min(s0, s); s1 = Math.max(s1, s); d0 = Math.min(d0, d); d1 = Math.max(d1, d); area += (c[0] * b[1] - b[0] * c[1]) / 2; });
      const big = area > 2500; polygon(m, r, 0.03, big ? [0.62, 0.6, 0.36] : [0.42, 0.55, 0.46], big ? 5 : 0); if (area < 0.82 * (s1 - s0) * (d1 - d0)) continue; // odd shapes get no markings
      const g = big ? 4 : 1, w0 = big ? 0.12 : 0.06, P = (s: number, d: number): V3 => [p[0] + u[0] * s + n[0] * d, p[1] + u[1] * s + n[1] * d, 0.07]; const bar = (a0: number, a1: number, b0: number, b1: number) => m.quad(P(a0, b0), P(a1, b0), P(a1, b1), P(a0, b1), white, 0);
      const box = (a0: number, a1: number, b0: number, b1: number) => { bar(a0, a1, b0 - w0, b0 + w0); bar(a0, a1, b1 - w0, b1 + w0); bar(a0 - w0, a0 + w0, b0, b1); bar(a1 - w0, a1 + w0, b0, b1); };
      const A = s0 + g, B = s1 - g, C = d0 + g, D = d1 - g, ms = (A + B) / 2, md = (C + D) / 2, rad = Math.min(9.15, (D - C) * 0.14); box(A, B, C, D); bar(ms - w0, ms + w0, C, D);
      for (let i = 0; i < 40; i++) { const t0 = (i / 40) * 6.2832, t1 = ((i + 1) / 40) * 6.2832, c = (t: number, k: number) => P(ms + Math.cos(t) * k, md + Math.sin(t) * k); m.quad(c(t0, rad - w0), c(t0, rad + w0), c(t1, rad + w0), c(t1, rad - w0), white, 0); }
      if (big) { const bw = Math.min(20, (D - C) * 0.3), bd = Math.min(16.5, (B - A) * 0.16); box(A, A + bd, md - bw, md + bw); box(B - bd, B, md - bw, md + bw); }
    }
    if (w.stadium) { drawStadium(m, w.stadium); }
    if (m.data.length) statics.push(R.upload(cutAt(m.data, breaks(hill))));
  }

  let hill: Hill | null = null; // Legon Hill, when Commonwealth Hall is in reach
  let square: { pose: Pose; fit: Fit } | null = null; // the library's square
  let paved: P2[][] = []; // forecourts, where no grass grows
  function frontage(m: Mesh, b: WorldBuilding, w: World) {
    const ring = b.outer, e = b.front ?? longest(ring), a = ring[e], q = ring[(e + 1) % ring.length], L = Math.hypot(q[0] - a[0], q[1] - a[1]); if (L < 11 || b.area < 110) return;
    const u: P2 = [(q[0] - a[0]) / L, (q[1] - a[1]) / L], n: P2 = [u[1], -u[0]];
    if (!b.hero) { // Legon forecourt: slabs up to the arches, hedges under the shutters, crotons and a stone terrace wall
      const P = (s: number, d: number): P2 => [a[0] + u[0] * (L / 2 + s) + n[0] * d, a[1] + u[1] * (L / 2 + s) + n[1] * d];
      const free = (p: P2, r: number) => !w.buildings.some(o => o !== b && !o.key.startsWith('porch:') && inside(p[0], p[1], o)) && !w.roads.some(rd => rd.pts.some((x, i) => i && segDist(p[0], p[1], rd.pts[i - 1], x).d < (rd.cls === 'path' ? 1.6 : 6.4) + r));
      let depth = 0; while (depth < 14 && free(P(0, depth + 2), 0) && free(P(-6, depth + 2), 0) && free(P(6, depth + 2), 0)) depth += 2;
      const half = isBlock(b.levels, b.area) ? L / 2 : Math.min(L - 3, (L > 26 ? 5 : 3) * 3.7) / 2;
      if (depth >= 2) paved.push([P(-Math.min(half, 7), 0), P(Math.min(half, 7), 0), P(Math.min(half, 7), depth), P(-Math.min(half, 7), depth)]);
      if (Mesh.sheet) { const g = hill?.garden, own = (p: P2, r: number) => free(p, r) && !(g && inHill(hill, p[0], p[1])) && !(square && inSquare(square.pose, square.fit, p[0], p[1])); forecourt(m, P, { left: L / 2, right: L / 2, half, depth: g && inHill(hill, P(0, 6)[0], P(0, 6)[1]) ? 0 : depth, seed: b.seed, block: isBlock(b.levels, b.area), out: gatehouse(L, b.levels, b.area, b.name)?.out || 0, free: own, wall: /^(akuafo|jubilee|commonwealth) hall( main)?$/i.test(b.name || '') }); return skirt(m, ring, e, b.seed, own); }
      if (depth >= 2) polygon(m, [P(-Math.min(half, 7), 0.3), P(Math.min(half, 7), 0.3), P(Math.min(half, 7), depth), P(-Math.min(half, 7), depth)], 0.05, SLAB, 23);
      if (half < L / 2 - 2) for (const k of [-1, 1]) hedge(m, P(k * (half + 0.8), 0.9), P(k * (L / 2 - 0.6), 0.9), 0.42);
      for (const k of [-1, 1]) { const c = P(k * (Math.min(half, 7) + 1), 2.2); if (free(c, 0)) { croton(m, c[0], c[1], 0.7, b.seed + k + 1); }
        if (depth >= 8) { const s0 = k * (Math.min(half, 7) + 0.4), s1 = k * Math.max(L / 2, 12); if (free(P(s1, depth - 1), 0)) { stoneWall(m, P(s0, depth - 1), P(s1, depth - 1), 0.7); const p = P(k * (Math.min(half, 7) + 5), depth - 4); if (free(p, 1)) palm(m, p[0], p[1], 6.4, b.seed + k); } } }
      return;
    }
    const units = Math.floor((L - 2) / 8.4), c = b.hero && units >= 3 ? (L - units * 8.4) / 2 + (Math.floor(units / 2) + 0.5) * 8.4 : L / 2;
    const at = (s: number, d: number): P2 => [a[0] + u[0] * (c + s) + n[0] * d, a[1] + u[1] * (c + s) + n[1] * d];
    const clear = (p: P2, r: number) => !w.buildings.some(o => o !== b && inside(p[0], p[1], o)) && !w.roads.some(rd => rd.cls !== 'path' && rd.pts.some((x, i) => i && segDist(p[0], p[1], rd.pts[i - 1], x).d < r + 3));
    let depth = 0; while (depth < 18 && clear(at(0, depth + 3), 0)) depth += 3;
    if (depth >= 6) polygon(m, [at(-7, 0), at(7, 0), at(7, depth), at(-7, depth)], 0.035, [0.85, 0.72, 0.54], 14);
    if (Mesh.sheet) { forecourt(m, at, { left: c, right: L - c, half: 5.4, depth: Math.min(depth, 14), seed: b.seed, bare: true, free: (p, r) => clear(p, Math.max(0, r - 1)) }); for (const side of [-1, 1]) { const p = at(side * 6.6, 2.6); topiary(m, p[0], p[1], 5.4, side + 3); } return skirt(m, ring, e, b.seed, (p, r) => clear(p, r)); }
    for (const side of [-1, 1]) {
      let p = at(side * 5.8, 3); if (clear(p, 1)) topiary(m, p[0], p[1], 6.2, side + 3);
      p = at(side * 7, 5); if (clear(p, 1)) shrub(m, p[0], p[1], 1.2, side + 5, true);
      p = at(side * 12.5, 8); if (depth >= 9 && clear(p, 4)) gardenBed(m, p[0], p[1], 4, 3, side + 2);
      p = at(side * 17.5, 5); if (clear(p, 1)) palm(m, p[0], p[1], 7.5, side + 1);
    }
  }

  /** Detailed geometry for the closest buildings, simple walls and roofs for the rest (a few per call). */
  function updateDetail(budgetMs: number) {
    if (!world) return;
    const t0 = performance.now();
    const near = items.map(it => ({ it, d: Math.hypot(it.b.cx - px, it.b.cy - py) - it.b.r })).sort((a, b) => a.d - b.d);
    let verts = 0, built = false;
    for (const { it, d } of near) {
      if (it.b.hidden) continue;
      if (it.near && (d > (it.b.site ? 600 : 170) || verts + it.near.count > 700000)) { free(it.near); it.near = undefined; }
      if (it.near) { verts += it.near.count; continue; }
      const site = it.b.site;
      if (d < (site ? 560 : 120) && verts < 600000 && performance.now() - t0 < budgetMs) {
        let data: Float32Array | number[]; Mesh.leafy = true;
        if (site) { const g = new Mesh(); garden(g, site.l, site.pose, site.fit); const a = placeModel(site.l, site.data, site.pose); data = new Float32Array(a.length + g.data.length); data.set(a); data.set(g.data, a.length); }
        else { const m = world.detail(it.b); frontage(m, it.b, world); data = m.data; }
        Mesh.leafy = false; if (data.length) { it.near = R.upload(data); verts += it.near.count; built = true; }
      }
      if (!site && !it.near && !it.far && d < 600) { const m = new Mesh(); buildSimple(m, it.b.outer, it.b.holes, it.b.levels, it.b.hero ? STYLES.hall : STYLES[it.b.kind]); it.far = R.upload(m.data); }
    }
    if (built) { R.setSigns(world.signs()); shadowX = 1e9; }
  }

  function setDestination(d: typeof dest) {
    dest = d; free(beacon); beacon = null; destXY = d && world ? world.toLocal(d.lng, d.lat) : null;
    if (destXY) { const m = new Mesh(); m.cylinder([destXY[0], destXY[1], 18], 0.6, 40, [1, 0.72, 0.1], 10); beacon = R.upload(m.data); beacon.hi = false; }
  }

  /** Start on the road or path nearest the target, facing it. */
  function spawn(w: World, tx: number, ty: number) {
    let best: { d: number; x: number; y: number } | null = null;
    for (const r of w.roads) for (let i = 1; i < r.pts.length; i++) { const s = segDist(tx, ty, r.pts[i - 1], r.pts[i]); if ((!best || s.d < best.d) && !w.buildings.some(b => inside(s.x, s.y, b))) best = s; }
    if (best && best.d < 150) { px = best.x; py = best.y; } else { px = tx; py = ty; for (let k = 0; k < 200 && w.buildings.some(b => inside(px, py, b)); k++) py -= 2; }
    [px, py] = collide(px, py, w.buildings);
    face = yaw = Math.hypot(tx - px, ty - py) > 2 ? Math.atan2(tx - px, ty - py) : 0; pitch = -0.08;
  }

  async function travel(to?: { id: string; name: string; lat: number; lng: number } | null) {
    busy.hidden = false; busy.style.display = 'flex'; busy.textContent = 'Building the campus…'; const wait = setTimeout(() => { if (!stopped && busy.style.display !== 'none') busy.textContent = 'Still downloading. The connection is slow; this part is only needed once.'; }, 7000);
    try {
      const w = await (first || opts.load(to || undefined)); first = null; if (stopped) return;
      const want = [...new Set(LANDMARKS.filter(l => w.places.some(p => l.name.test(p.name))).map(l => l.url))].filter(u => !models.has(u));
      await Promise.all(want.map(u => getBytes(u).then(b => models.set(u, b)).catch(e => console.warn('walk mode: model', e)))); if (stopped) return;
      clearWorld(); w.buildings = swapIn(w.buildings, w.roads, w.places, models, w.toLocal, w.areas.filter(a => a.kind === 'water').map(a => a.ring)); world = w;
      hill = findHill(w, inRing); R.setHill(hill ? hill.climbs : []); const seats = hill && theatreRing(hill); if (seats && hill!.theatre) w.buildings.push({ key: 'theatre', outer: seats, holes: [], cx: hill!.theatre[0], cy: hill!.theatre[1], r: 18, area: 300, levels: 1, kind: 'generic', seed: 1, hidden: true } as WorldBuilding);
      items = w.buildings.map(b => ({ b }));
      buildGround(w); const t: P2 = to ? w.toLocal(to.lng, to.lat) : [0, 0]; spawn(w, t[0], t[1]); setDestination(dest); SUN = SUN0;
      // Arriving at a modelled building: stand before its entrance, with the sun on the front.
      const l = to && landmarkFor(to.name), site = l && w.buildings.find(b => b.site?.l === l)?.site;
      if (to?.id === COURT && square) { const p = square.pose; [px, py] = at(p, -8.4, -28.6); const d = at(p, 13, -20.6); face = yaw = Math.atan2(d[0] - px, d[1] - py); pitch = -0.12; destXY = at(p, 2, -24.5);
        SUN = unit([-p.u[0] * 0.5 - p.n[0] * 0.42, -p.u[1] * 0.5 - p.n[1] * 0.42, 0.76]); }
      else if (l && site) { const { u, n } = site.pose; [px, py] = collide(...at(site.pose, l.door, l.stand), w.buildings); face = yaw = Math.atan2(-n[0], -n[1]); pitch = -0.13;
        destXY = at(site.pose, l.door, 3); SUN = unit([-u[0] * 0.55 + n[0] * 0.6, -u[1] * 0.55 + n[1] * 0.6, 0.72]); }
      else if (to && hill?.garden && /^commonwealth hall$/i.test(to.name)) { const g = hill.garden; [px, py] = [g.x + 0.5, g.y - 0.01]; face = yaw = -Math.PI / 2; pitch = 0.04; destXY = [g.x - g.L - 2, g.y]; SUN = unit([0.6, -0.5, 0.72]); } // at the foot of the hill, looking up
      else if (to && w.stadium && /sports stadium/i.test(to.name)) { const { c, u, n } = w.stadium; [px, py] = [c[0] - u[0] * 30 - n[0] * 42, c[1] - u[1] * 30 - n[1] * 42]; face = yaw = Math.atan2(u[0] * 0.75 + n[0] * 0.65, u[1] * 0.75 + n[1] * 0.65); pitch = -0.02; destXY = [px, py]; SUN = unit([-u[0] * 0.5 - n[0] * 0.6, -u[1] * 0.5 - n[1] * 0.6, 0.72]); } // beside the track, looking down the straight
      else if (to) { // any other building: stand in front of its entrance if there is room
        const b = w.buildings.find(b => b.place === to.id && !b.hidden) || w.buildings.find(b => inside(t[0], t[1], b)) || w.buildings.find(b => b.holes.length && inRing(t[0], t[1], b.outer)); if (b) { const e = b.front ?? longest(b.outer), p = b.outer[e], q = b.outer[(e + 1) % b.outer.length], L = Math.hypot(q[0] - p[0], q[1] - p[1]) || 1, n: P2 = [(q[1] - p[1]) / L, -(q[0] - p[0]) / L], c: P2 = [(p[0] + q[0]) / 2, (p[1] + q[1]) / 2];
          for (const d of [26, 20, 14]) { const x = c[0] + n[0] * d, y = c[1] + n[1] * d; if (w.buildings.some(o => inside(x, y, o) || inside(c[0] + n[0] * d * 0.5, c[1] + n[1] * d * 0.5, o))) continue; [px, py] = collide(x, y, w.buildings); face = yaw = Math.atan2(-n[0], -n[1]); pitch = -0.1; SUN = unit([n[1] * 0.55 + n[0] * 0.6, -n[0] * 0.55 + n[1] * 0.6, 0.72]); break; }
          destXY = [c[0] + n[0] * 2, c[1] + n[1] * 2]; } }
      updateDetail(600); R.setSigns(w.signs()); shadowX = 1e9;
      if (!items.length) { busy.textContent = 'No buildings are mapped here yet. Tap Go to… or Exit.'; setTimeout(() => (busy.style.display = 'none'), 2500); }
      else { stamp('built'); report(); if (!opened) requestAnimationFrame(() => requestAnimationFrame(() => { busy.style.display = 'none'; opened = performance.now(); stamp('ready'); report(); setTimeout(() => (facts.style.opacity = '0'), 40000); })); else busy.style.display = 'none'; }
    } catch (e) { console.warn('walk mode', e); busy.textContent = 'Could not load this area. Check your connection, then tap Exit.'; busy.style.pointerEvents = 'none'; } finally { clearTimeout(wait); }
  }

  function drawMini() {
    if (!world) return; const k = 1.5, W = mini.width;
    mc.save(); mc.clearRect(0, 0, W, W); mc.beginPath(); mc.arc(W / 2, W / 2, W / 2, 0, 7); mc.clip(); mc.fillStyle = '#8fae6a'; mc.fillRect(0, 0, W, W);
    mc.translate(W / 2, W / 2); mc.rotate(-yaw); mc.scale(k, -k); mc.translate(-px, -py);
    mc.strokeStyle = '#f3f4f6'; mc.lineCap = 'round';
    for (const r of world.roads) { mc.lineWidth = r.cls === 'path' ? 2 : 5; mc.beginPath(); r.pts.forEach((p, i) => (i ? mc.lineTo(p[0], p[1]) : mc.moveTo(p[0], p[1]))); mc.stroke(); }
    mc.fillStyle = '#b45a3c';
    for (const b of world.buildings) { if (Math.hypot(b.cx - px, b.cy - py) > 100 + b.r) continue; mc.beginPath(); for (const ring of [b.outer, ...b.holes]) ring.forEach((p, i) => (i ? mc.lineTo(p[0], p[1]) : mc.moveTo(p[0], p[1]))), mc.closePath(); mc.fill('evenodd'); }
    if (destXY) { const dx = destXY[0] - px, dy = destXY[1] - py, d = Math.hypot(dx, dy), m = Math.min(1, 62 / (d || 1)); mc.fillStyle = '#f59e0b'; mc.beginPath(); mc.arc(px + dx * m, py + dy * m, 6, 0, 7); mc.fill(); }
    mc.restore(); mc.save(); mc.translate(W / 2, W / 2); mc.rotate(face - yaw); mc.fillStyle = '#1d4ed8'; mc.strokeStyle = '#fff'; mc.lineWidth = 3; mc.beginPath(); mc.moveTo(0, -14); mc.lineTo(10, 11); mc.lineTo(0, 5); mc.lineTo(-10, 11); mc.closePath(); mc.fill(); mc.stroke(); mc.restore();
  }
  // Halls built round a court: a button at the gate leads in, and out again.
  let gate: { b: WorldBuilding; into: boolean } | null = null;
  const front = (b: WorldBuilding) => { const e = b.front ?? longest(b.outer), p = b.outer[e], q = b.outer[(e + 1) % b.outer.length], L = Math.hypot(q[0] - p[0], q[1] - p[1]) || 1; return { c: [(p[0] + q[0]) / 2, (p[1] + q[1]) / 2] as P2, n: [(q[1] - p[1]) / L, -(q[0] - p[0]) / L] as P2 }; };
  const court = (b: WorldBuilding) => b.holes.map(h => ({ h, ...heart(h) })).sort((x, y) => y.r - x.r)[0];
  function findGate() {
    gate = null; for (const b of world!.buildings) { if (!b.holes.length || Math.hypot(b.cx - px, b.cy - py) > b.r + 28 || court(b).r < 6) continue; const { c, n } = front(b); if (inRing(px, py, court(b).h)) { gate = { b, into: false }; break; } const x = px - c[0], y = py - c[1], f = x * n[0] + y * n[1]; if (f > 0 && f < 28 && Math.abs(x * n[1] - y * n[0]) < 9) gate = { b, into: true }; }
    courtBtn.hidden = !gate; if (gate) { const t = gate.into ? 'Enter the courtyard' : 'Leave the courtyard'; if (courtBtn.textContent !== t) courtBtn.textContent = t; }
  }
  function passThrough() {
    if (!gate || !world) return; const { b, into } = gate, { c, n } = front(b);
    if (into) { const k = court(b), d = Math.min(k.r - 1.6, 11); [px, py] = collide(k.p[0] + n[0] * d, k.p[1] + n[1] * d, world.buildings); face = yaw = Math.atan2(k.p[0] - px, k.p[1] - py); } else { [px, py] = collide(c[0] + n[0] * 9, c[1] + n[1] * 9, world.buildings); face = yaw = Math.atan2(n[0], n[1]); const g = hill?.garden; if (g && g.x - px > g.L * 0.86 && g.x - px < g.L + 14 && Math.abs(py - g.y) < g.W) { px = g.x - g.L * 0.8 - 0.3; py = g.y; face = yaw = Math.PI / 2; } } // out of the hall: at the head of the garden, looking down the steps
    pitch = -0.08; shadowX = 1e9; findGate();
  }
  function hud() {
    if (!world) return; findGate();
    let text = '';
    if (destXY && dest) { const d = Math.hypot(destXY[0] - px, destXY[1] - py); text = d < 25 ? `You've reached ${dest.name}` : `${dest.name} · ${Math.round(d / 5) * 5} m`; }
    else { let best = 45, name = ''; for (const p of world.places) { const d = Math.hypot(p.x - px, p.y - py); if (d < best) { best = d; name = p.name; } } text = name ? `Near ${name}` : ''; }
    if (gate && !gate.into && gate.b.name) text = `${gate.b.name} courtyard`;
    if (Math.hypot(px, py) > 680) text = 'Edge of this area · tap Go to… to travel further';
    where.textContent = text; where.hidden = !text;
  }

  function frame(t: number) {
    if (stopped) return; raf = requestAnimationFrame(frame);
    const dt = Math.min(0.05, (t - last) / 1000 || 0.016); last = t;
    // If the phone struggles, drop the corner shadows first, then the sharpness.
    if (opts.quality === undefined && world && ++seenFrames > 40) { slow = slow * 0.95 + (t - prev) * 0.05; if (slow > 42 && seenFrames > 100) { seenFrames = 41; slow = 25; if (R.quality > 1) R.quality = 1; else if (scale > 1.25) scale = 1.25; else if (R.quality > 0) R.quality = 0; else if (scale > 0.8) scale = 0.8; } } prev = t;
    const dpr = Math.min(scale, window.devicePixelRatio || 1), W = Math.round(root.clientWidth * dpr), H = Math.round(root.clientHeight * dpr);
    if (cv.width !== W || cv.height !== H) { cv.width = W; cv.height = H; }
    if (!world || !gl) return;
    // Movement, relative to where the camera looks.
    const ky = (keys.has('w') || keys.has('arrowup') ? 1 : 0) - (keys.has('s') || keys.has('arrowdown') ? 1 : 0), kx = (keys.has('d') ? 1 : 0) - (keys.has('a') ? 1 : 0);
    yaw += ((keys.has('arrowright') ? 1 : 0) - (keys.has('arrowleft') ? 1 : 0)) * dt * 2;
    let ix = mx + kx, iy = my + ky; const mag = Math.min(1, Math.hypot(ix, iy)); moving = mag > 0.08;
    if (moving) {
      const a = yaw + Math.atan2(ix, iy), v = (run || keys.has('shift') ? 9 : 3.2) * mag, step = v * dt, n = Math.ceil(step / 0.3);
      for (let i = 0; i < n; i++) { let x = px + (Math.sin(a) * step) / n, y = py + (Math.cos(a) * step) / n; [x, y] = collide(x, y, world.buildings); if (square) [x, y] = pushOut(square.pose, square.fit, x, y); if (hill) [x, y] = keepOff(hill, x, y); if (Math.hypot(x, y) < 700) { px = x; py = y; } }
      let d = a - face; d = Math.atan2(Math.sin(d), Math.cos(d)); face += d * Math.min(1, dt * 10); phase += step * 4.2;
    }
    if (t - lodAt > 350) { lodAt = t; updateDetail(25); }
    if (t - hudAt > 120) { hudAt = t; hud(); drawMini(); }
    // Camera at eye height, with a slight step motion.
    const f = [Math.sin(yaw), Math.cos(yaw)], z = heightAt(hill, px) + (foot += (footLift(hill, px, py) - foot) * 0.25) + 1.7 + (moving ? Math.abs(Math.sin(phase)) * (run ? 0.045 : 0.025) : 0);
    const eye = [px, py, z], at = [px + f[0] * Math.cos(pitch) * 10, py + f[1] * Math.cos(pitch) * 10, z - Math.sin(pitch) * 10];
    if (scatter.update(px, py, 55, fine && fine.quality < 1 ? 220 : 380)) shadowX = 1e9;
    const half0 = Math.min(1.45, Math.atan(Math.tan((W / H < 1 ? 1.15 : 0.95) / 2) * Math.max(W / H, 0.4) * 1.05) + Math.abs(pitch) * 0.5 + 0.06), hc = Math.cos(half0), hs = Math.sin(half0);
    const seen = statics.filter(s => s.r === undefined || (Math.hypot(s.cx! - px, s.cy! - py) < 420 && (s.cx! - px) * f[0] + (s.cy! - py) * f[1] > -s.r - 12 && Math.abs((s.cx! - px) * f[1] - (s.cy! - py) * f[0]) * hc - ((s.cx! - px) * f[0] + (s.cy! - py) * f[1]) * hs < s.r));
    const aspect = W / H, fov = aspect < 1 ? 1.15 : 0.95;
    const reach = 55, visible: Scene[] = [...seen, ...scatter.ahead(px, py, yaw, Math.atan(Math.tan(fov / 2) * Math.max(aspect, 0.4) * 1.05) + Math.abs(pitch) * 0.5)], casters: Scene[] = [...statics.filter(s => s.r !== undefined && Math.hypot(s.cx! - px, s.cy! - py) < reach + 20 + s.r), ...scatter.scenes];
    for (const it of items) {
      const dx = it.b.cx - px, dy = it.b.cy - py, d = Math.hypot(dx, dy) - it.b.r, s = it.near || it.far; if (!s || d > 600) continue;
      if (d < 90) casters.push(s);
      if (d < 25 || dx * f[0] + dy * f[1] + it.b.r > -12) { s.hi = false; visible.push(s); }
    }
    if (fine) { // close shadows follow the walker; the wide ones are redrawn now and then
      const h = heightAt(hill, px), fresh = shadowX > 1e8; if (fresh) { shades = [[1e9, 1e9, 0], [1e9, 1e9, 0]]; shadowX = px; }
      const need = (i: number, step: number, r: number, ahead: number) => { const s = shades[i]; if (Math.hypot(px - s[0], py - s[1]) < step && Math.abs(Math.atan2(Math.sin(yaw - s[2]), Math.cos(yaw - s[2]))) < 0.45) return; shades[i] = [px, py, yaw]; const c = [px + f[0] * ahead, py + f[1] * ahead], lit: Scene[] = [...statics.filter(q => q.r !== undefined && Math.hypot(q.cx! - c[0], q.cy! - c[1]) < r + q.r), ...scatter.scenes]; for (const it of items) { const q = it.near || it.far; if (q && Math.hypot(it.b.cx - c[0], it.b.cy - c[1]) < r * 1.4 + it.b.r + 10) lit.push(q); } fine!.shade(i, lit, SUN, [c[0], c[1], h], r); };
      need(0, 3.5, 26, 17); need(1, 16, 135, 95);
    } else if (Math.hypot(px - shadowX, py - shadowY) > 6 || Math.abs(Math.atan2(Math.sin(yaw - shadowYaw), Math.cos(yaw - shadowYaw))) > 0.5) { shadowYaw = yaw; shadowX = px; shadowY = py; const lift = heightAt(hill, px) / SUN[2]; light = sunMatrix(SUN as any, px + f[0] * 20 - SUN[0] * lift, py + f[1] * 20 - SUN[1] * lift, reach); R.shadowPass(casters, light, null, [0, 0, W, H]); }
    if (beacon && destXY && Math.hypot(destXY[0] - px, destXY[1] - py) > 120) visible.push(beacon); // the pole only guides from far off
    if (fine) { fine.time = (t / 1000) % 3600; fine.renderView(visible, viewOf(eye, at, fov, aspect), SUN, W, H); } else (R as RealRenderer).render(visible, viewOf(eye, at, fov, aspect), light, SUN, W, H, reach);
    api.debug = { x: px, y: py, yaw, buildings: items.length, detailed: items.filter(i => i.near).length, verts: Math.round((seen.reduce((s, q) => s + q.count, 0) + visible.reduce((s, q) => s + ((q as any).inst ? q.count * (q as any).copies : 0), 0) + items.reduce((s, i) => s + ((i.near || i.far)?.count || 0), 0)) / 1000), draws: [statics.map(q => Math.round(q.count / 1000)), scatter.sizes()], q: R.quality, scale };
  }

  // ── Controls ──
  let stickId: number | null = null, lookId: number | null = null, lx = 0, ly = 0;
  const moveStick = (e: PointerEvent) => { const r = stick.getBoundingClientRect(); let x = e.clientX - r.left - r.width / 2, y = e.clientY - r.top - r.height / 2; const d = Math.hypot(x, y), max = 46; if (d > max) { x = (x / d) * max; y = (y / d) * max; } mx = x / max; my = -y / max; knob.style.transform = `translate(${x}px,${y}px)`; };
  const stopStick = () => { stickId = null; mx = my = 0; knob.style.transform = ''; };
  stick.addEventListener('pointerdown', e => { e.preventDefault(); stickId = e.pointerId; stick.setPointerCapture(e.pointerId); moveStick(e); });
  stick.addEventListener('pointermove', e => { if (e.pointerId === stickId) moveStick(e); });
  stick.addEventListener('pointerup', stopStick); stick.addEventListener('pointercancel', stopStick);
  cv.addEventListener('pointerdown', e => { lookId = e.pointerId; lx = e.clientX; ly = e.clientY; cv.setPointerCapture(e.pointerId); });
  cv.addEventListener('pointermove', e => {
    if (e.pointerId !== lookId) return; yaw += (e.clientX - lx) * 0.006; pitch = Math.max(-0.9, Math.min(0.7, pitch + (e.clientY - ly) * 0.004)); lx = e.clientX; ly = e.clientY; });
  const endLook = () => { lookId = null; }; cv.addEventListener('pointerup', endLook); cv.addEventListener('pointercancel', endLook);
  runBtn.addEventListener('pointerdown', e => { e.preventDefault(); run = !run; runBtn.classList.toggle('on', run); });
  const fill = () => {
    const q = search.value.trim().toLowerCase(); rows.textContent = '';
    const all = (world?.directory || []).flatMap(p => (landmarkFor(p.name)?.id === 'balme' && /^the /i.test(p.name) ? [p, { ...p, id: COURT, name: 'Balme Library courtyard' }] : [p]));
    for (const p of all.filter(p => !q || p.name.toLowerCase().includes(q)).slice(0, 80)) {
      const b = document.createElement('button'); b.textContent = p.name; b.onclick = () => { list.classList.remove('open'); search.blur(); dest = p; void travel(p); }; rows.appendChild(b); }
  };
  search.addEventListener('input', fill);
  root.addEventListener('click', e => {
    const a = (e.target as HTMLElement).closest('button')?.dataset.a; if (!a) return;
    if (a === 'exit') stop();
    else if (a === 'court') passThrough();
    else if (a === 'goto') { list.classList.add('open'); fill(); }
    else if (a === 'close') { list.classList.remove('open'); search.blur(); }
  });
  const kd = (e: KeyboardEvent) => { if (e.key === 'Escape') return stop(); if (document.activeElement !== search) keys.add(e.key.toLowerCase()); };
  const ku = (e: KeyboardEvent) => keys.delete(e.key.toLowerCase());
  addEventListener('keydown', kd); addEventListener('keyup', ku);

  let first: Promise<World> | null = null;
  // What was loaded and how long each step took, shown under the picture for a while: one screenshot tells what a phone is doing.
  const born = performance.now(), took: Record<string, number> = {}, facts = root.querySelector('.facts') as HTMLElement; let why = '', opened = 0;
  const secs = (t: number) => ((t - born) / 1000).toFixed(1), stamp = (k: string) => { if (!(k in took)) took[k] = performance.now(); };
  function report() { const l = Object.entries(took).map(([k, t]) => `${k} ${secs(t)}s`).join(' · '); facts.textContent = `Version ${typeof __BUILD_LABEL__ === 'undefined' ? 'test' : __BUILD_LABEL__} · ${fine ? 'full graphics' : R ? `simple graphics${why ? ` (${why.slice(0, 90)})` : ''}` : 'starting'}${world ? ` · ${world.found[0]} of ${world.found[1]} own designs` : ''}${l ? ` · ${l}` : ''}`; }
  const step = (t: string) => { if (busy.style.display !== 'none') busy.textContent = t; report(); };
  /** Once the walk is running, brings in the full-size surfaces bit by bit (not on data saver or small-memory phones). */
  async function sharpen() {
    const f = fine, c = (navigator as any).connection; if (!f || c?.saveData || /2g|3g/.test(c?.effectiveType || '') || ((navigator as any).deviceMemory || 8) <= 3) return;
    await new Promise(r => setTimeout(r, 2500)); if (stopped) return;
    try { const s = await loadSurfaces(true); const t = await uploadGently(gl as unknown as WebGL2RenderingContext, s, () => !stopped); forgetFull(); if (t && !stopped) f.swapSurfaces(t); } catch { /* the light set stays */ }
  }
  let before = Mesh.sheet; // what the map was using, put back on exit
  function stop() {
    if (stopped) return; stopped = true; cancelAnimationFrame(raf); removeEventListener('keydown', kd); removeEventListener('keyup', ku);
    try { clearWorld(); scatter.destroy(); gl?.getExtension('WEBGL_lose_context')?.loseContext(); } catch { /* context already gone */ }
    Mesh.sheet = before; root.remove(); opts.onExit();
  }
  const api = { stop, debug: null as any, jump(x: number, y: number, a: number, p = -0.05, sun?: number[]) { if (sun) SUN = unit(sun as V3); px = x; py = y; face = yaw = a; pitch = p; shadowX = 1e9; }, get hill() { return hill; } }; // used by the tests
  if (!gl) { busy.textContent = 'This phone cannot show the walking view. Tap Exit.'; busy.style.pointerEvents = 'none'; }
  else void (async () => { before = Mesh.sheet; report(); first = opts.load(dest || undefined); first.then(() => { stamp('map'); report(); }, () => {}); // the map data comes in while the surfaces download
    let sheets: Sheets | null = null; const g2 = typeof WebGL2RenderingContext !== 'undefined' && gl instanceof WebGL2RenderingContext ? gl : null; busy.style.display = 'flex';
    if (g2) try { sheets = await loadSurfaces(false, (d, n) => step(`Downloading surfaces\n${d} of ${n}`)); stamp('files'); } catch (e) { why = 'files'; console.warn('walk mode: surfaces', e); } else why = 'no WebGL 2'; step('Preparing the graphics…'); await new Promise(r => setTimeout(r, 30)); if (stopped) return;
    if (g2 && sheets) try { fine = new PbrRenderer(g2); fine.setSurfaces(sheets); Mesh.sheet = ball; } catch (e) { why = String((e as any)?.message || e); console.warn('walk mode: plainer drawing', e); fine = null; } if (!fine) Mesh.sheet = null;
    R = fine || new RealRenderer(gl); stamp('graphics'); scatter = new Scatter(R); if (opts.quality !== undefined) R.quality = Math.min(R.quality, opts.quality); const img = new Image(); img.onload = () => { if (!stopped) R.setPhoto(img); }; img.src = SHEET_URL; raf = requestAnimationFrame(frame); await travel(dest); void sharpen(); })();
  return api;
}
