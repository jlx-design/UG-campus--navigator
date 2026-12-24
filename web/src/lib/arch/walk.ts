// Game-style walk through the campus, seen through the walker's own eyes: joystick, drag to look, building collision,
// minimap and "go to" list. Scene is built from the same map outlines as the map layer; details are illustrative.
import { Mesh, P2, V3, RGB } from './mesh';
import { buildSimple, STYLES } from './building';
import { Scene, sunMatrix } from './render';
import { RealRenderer, View } from './real';
import { COL, polygon, topiary, shrub, palm, gardenBed } from './environment';
import type { World, WorldBuilding } from './layer';
import { LANDMARKS, Landmark, Pose, SHEET_URL, at, garden, getBytes, landmarkFor, placeModel, stand } from './models';

export interface WalkOptions {
  load: (to?: { lat: number; lng: number }) => Promise<World>;
  destination?: { id: string; name: string; lat: number; lng: number } | null;
  onExit: () => void;
  /** Fixes the drawing quality (0–2) instead of adapting to the phone. */
  quality?: number;
}
interface Site { l: Landmark; pose: Pose; data: ArrayBuffer }
interface Item { b: WorldBuilding & { site?: Site; hidden?: boolean }; near?: Scene; far?: Scene }

const SUN0 = (() => { const v = [0.55, -0.62, 0.72], l = Math.hypot(v[0], v[1], v[2]); return v.map(a => a / l); })();
const CSS = `
.wk{position:fixed;inset:0;z-index:10000;background:linear-gradient(#6f9fd6 0%,#cfe2f3 55%,#cfe2f3 100%);touch-action:none;user-select:none;-webkit-user-select:none;-webkit-touch-callout:none;font-family:inherit;color:#111827;overflow:hidden}
.wk canvas.wk-3d{position:absolute;inset:0;width:100%;height:100%;display:block}
.wk button{font:inherit;font-weight:700;font-size:13px;border:0;border-radius:999px;background:#ffffffe6;color:#111827;padding:10px 14px;box-shadow:0 2px 10px #0003}
.wk .top{position:absolute;left:12px;right:12px;top:calc(10px + env(safe-area-inset-top));display:flex;gap:8px;align-items:flex-start;justify-content:space-between;pointer-events:none}
.wk .top>*{pointer-events:auto}
.wk .map{width:112px;height:112px;border-radius:50%;border:3px solid #fff;box-shadow:0 2px 10px #0004;background:#8fae6a}
.wk .col{display:flex;flex-direction:column;gap:8px;align-items:flex-end}
.wk .where{position:absolute;left:50%;transform:translateX(-50%);top:calc(134px + env(safe-area-inset-top));background:#111827d0;color:#fff;border-radius:999px;padding:6px 12px;font-size:12px;font-weight:700;white-space:nowrap;max-width:92%;overflow:hidden;text-overflow:ellipsis}
.wk .stick{position:absolute;left:22px;bottom:calc(28px + env(safe-area-inset-bottom));width:128px;height:128px;border-radius:50%;background:#ffffff55;border:2px solid #ffffffaa;touch-action:none}
.wk .knob{position:absolute;left:36px;top:36px;width:56px;height:56px;border-radius:50%;background:#fff;box-shadow:0 2px 8px #0005;pointer-events:none}
.wk .run{position:absolute;right:22px;bottom:calc(50px + env(safe-area-inset-bottom));width:76px;height:76px;padding:0;border-radius:50%}
.wk .run.on{background:#1d4ed8;color:#fff}
.wk .list{position:absolute;inset:calc(60px + env(safe-area-inset-top)) 16px calc(24px + env(safe-area-inset-bottom));background:#fff;border-radius:18px;box-shadow:0 8px 30px #0005;display:none;flex-direction:column;padding:12px;gap:8px;z-index:3}
.wk .list.open{display:flex}
.wk .list input{font:inherit;font-size:16px;padding:10px 12px;border:1px solid #d1d5db;border-radius:12px;user-select:text;-webkit-user-select:text}
.wk .list .rows{overflow:auto;flex:1;touch-action:pan-y}
.wk .list .rows button{display:block;width:100%;text-align:left;box-shadow:none;background:none;border-radius:8px;border-bottom:1px solid #eee;font-weight:600}
.wk .busy{position:absolute;inset:0;display:flex;align-items:center;justify-content:center;background:#cfe2f3;font-weight:700;z-index:2}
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

export function startWalk(opts: WalkOptions) {
  const root = document.createElement('div'); root.className = 'wk'; root.setAttribute('role', 'application'); root.setAttribute('aria-label', 'Walk the campus');
  root.innerHTML = `<style>${CSS}</style><canvas class="wk-3d"></canvas>
    <div class="top"><canvas class="map" width="224" height="224" aria-label="Small map"></canvas>
      <div class="col"><button data-a="exit">✕ Exit</button><button data-a="goto">Go to…</button></div></div>
    <div class="where" hidden></div><div class="stick" aria-label="Move"><div class="knob"></div></div><button class="run">Run</button>
    <div class="list"><input placeholder="Search a place" aria-label="Search a place"><div class="rows"></div><button data-a="close">Close</button></div>
    <div class="busy">Building the campus…</div>`;
  document.body.appendChild(root);
  const $ = <T extends HTMLElement>(s: string) => root.querySelector(s) as T;
  const cv = $<HTMLCanvasElement>('.wk-3d'), mini = $<HTMLCanvasElement>('.map'), mc = mini.getContext('2d')!, where = $('.where'), knob = $('.knob'), stick = $('.stick'), runBtn = $('.run'), list = $('.list'), rows = $('.rows'), busy = $('.busy'), search = $<HTMLInputElement>('input');
  const gl = (cv.getContext('webgl2', { antialias: false, alpha: false }) || cv.getContext('webgl', { antialias: true, alpha: false })) as WebGLRenderingContext | null;

  let R: RealRenderer, world: World | null = null, items: Item[] = [], statics: Scene[] = [], models = new Map<string, ArrayBuffer>(), SUN = SUN0, scale = 1.5, slow = 20, seenFrames = 0, prev = 0, beacon: Scene | null = null;
  let px = 0, py = 0, face = 0, yaw = 0, pitch = 0, run = false, phase = 0, moving = false;
  let mx = 0, my = 0, stopped = false, raf = 0, last = 0, light: number[] = [], shadowX = 1e9, shadowY = 1e9, shadowYaw = 0, lodAt = 0, hudAt = 0, dest = opts.destination || null, destXY: P2 | null = null;
  const keys = new Set<string>();

  const free = (s?: Scene | null) => { if (s) R.free(s); };
  function clearWorld() { for (const it of items) { free(it.near); free(it.far); } items = []; statics.forEach(free); statics = []; free(beacon); beacon = null; }

  // ── Static surroundings: grass, roads with pavements, trees, lamps ──
  function buildGround(w: World) {
    const g = new Mesh(); g.quad([-1500, -1500, 0], [1500, -1500, 0], [1500, 1500, 0], [-1500, 1500, 0], COL.grass, 5); statics.push(R.upload(g.data));
    const m = new Mesh();
    const strip = (a: P2, b: P2, hw: number, z: number, col: RGB, mat: number) => {
      const L = Math.hypot(b[0] - a[0], b[1] - a[1]); if (L < 0.3) return; const u: P2 = [(b[0] - a[0]) / L, (b[1] - a[1]) / L], n: P2 = [-u[1], u[0]];
      const P = (p: P2, s: number, e: number): V3 => [p[0] + n[0] * s + u[0] * e, p[1] + n[1] * s + u[1] * e, z];
      m.quad(P(a, -hw, -hw * 0.6), P(b, -hw, hw * 0.6), P(b, hw, hw * 0.6), P(a, hw, -hw * 0.6), col, mat);
    };
    const wide = (c: string) => (c === 'primary' || c === 'secondary' ? 4.5 : c === 'tertiary' ? 4 : c === 'minor' ? 3.2 : 2.2);
    for (const r of w.roads) if (r.cls !== 'path') for (let i = 0; i < r.pts.length - 1; i++) strip(r.pts[i], r.pts[i + 1], wide(r.cls) + 2, 0.02, COL.paver, 4);
    for (const r of w.roads) for (let i = 0; i < r.pts.length - 1; i++) {
      const a = r.pts[i], b = r.pts[i + 1];
      if (r.cls === 'path') { strip(a, b, 1.3, 0.045, COL.paver, 4); continue; }
      strip(a, b, wide(r.cls), 0.06 + (r.cls === 'service' ? 0 : 0.005), COL.asphalt, 6);
      if (r.cls !== 'service') { const L = Math.hypot(b[0] - a[0], b[1] - a[1]), u: P2 = [(b[0] - a[0]) / L, (b[1] - a[1]) / L];
        for (let s = 2; s < L - 2; s += 6) strip([a[0] + u[0] * s, a[1] + u[1] * s], [a[0] + u[0] * (s + 2.4), a[1] + u[1] * (s + 2.4)], 0.08, 0.08, COL.line, 0); }
    }
    if (m.data.length) statics.push(R.upload(m.data));
    // Trees and lamps beside the roads (decoration).
    Mesh.leafy = true; const cells = new Map<string, Mesh>(); const taken = new Set<string>(); let count = 0;
    const blocked = (x: number, y: number) => w.roads.some(r => r.pts.some((p, i) => i && segDist(x, y, r.pts[i - 1], p).d < (r.cls === 'path' ? 2.5 : 6))) || w.buildings.some(b => Math.abs(x - b.cx) < b.r + 4 && Math.abs(y - b.cy) < b.r + 4 && (inside(x, y, b) || inside(x + 3.5, y, b) || inside(x - 3.5, y, b) || inside(x, y + 3.5, b) || inside(x, y - 3.5, b)));
    for (const r of w.roads) if (r.cls !== 'path') for (let i = 0; i < r.pts.length - 1; i++) {
      const a = r.pts[i], b = r.pts[i + 1], L = Math.hypot(b[0] - a[0], b[1] - a[1]); if (L < 1) continue; const u: P2 = [(b[0] - a[0]) / L, (b[1] - a[1]) / L];
      for (let s = 5; s < L; s += 14) for (const side of [-1, 1]) {
        const x = a[0] + u[0] * s - u[1] * side * 8.5, y = a[1] + u[1] * s + u[0] * side * 8.5, k = `${Math.round(x / 9)},${Math.round(y / 9)}`;
        if (count >= 500 || taken.has(k) || Math.hypot(x, y) > 600) continue; taken.add(k); if (blocked(x, y)) continue;
        const h = Math.abs(Math.round(x * 13 + y * 7)); count++;
        const ck = `${Math.floor(x / 90)},${Math.floor(y / 90)}`; let t = cells.get(ck); if (!t) cells.set(ck, (t = new Mesh()));
        if (h % 9 === 0) { t.cylinder([x, y, 0], 0.1, 6, COL.lamp, 6, 11); t.box([x - 0.25, y - 0.2, 5.9], [1, 0, 0], [0, 1, 0], 0.7, 0.4, 0.2, COL.lamp, 11); continue; }
        if (h % 7 === 0) { palm(t, x, y, 6 + (h % 3), h % 11); continue; }
        const th = 5 + (h % 5), leaf = [COL.leafA, COL.leafB, COL.leafC][h % 3];
        t.cylinder([x, y, 0], 0.22, th * 0.48, COL.trunk, 6);
        t.blob([x, y, th * 0.68], th * 0.29, leaf, 7, h % 17, 1.1, 0.9, 1);
        t.blob([x + th * 0.05, y + th * 0.04, th * 0.88], th * 0.2, leaf.map(v => v * 1.12) as RGB, 7, h % 13, 1, 0.85, 1);
        t.blob([x + th * 0.17, y - th * 0.1, th * 0.57], th * 0.2, leaf.map(v => v * 0.9) as RGB, 7, h % 23, 1, 0.9, 1);
        t.blob([x - th * 0.14, y + th * 0.13, th * 0.62], th * 0.2, leaf.map(v => v * 1.08) as RGB, 7, h % 29, 1, 0.9, 1);
      }
    }
    for (const [k, t] of cells) { const [i, j] = k.split(',').map(Number), sc = R.upload(t.data); sc.cx = i * 90 + 45; sc.cy = j * 90 + 45; sc.r = 70; statics.push(sc); }
    Mesh.leafy = false;
  }

  /** Paved forecourt, clipped conifers, flower beds and palms at the front of halls and the library (decoration). */
  function frontage(m: Mesh, b: WorldBuilding, w: World) {
    if (b.holes.length || !(b.hero || b.kind === 'library')) return;
    const ring = b.outer; let e = 0, L = 0;
    for (let i = 0; i < ring.length; i++) { const p = ring[i], q = ring[(i + 1) % ring.length], l = Math.hypot(q[0] - p[0], q[1] - p[1]); if (l > L) { L = l; e = i; } }
    if (L < 14) return;
    const a = ring[e], q = ring[(e + 1) % ring.length], u: P2 = [(q[0] - a[0]) / L, (q[1] - a[1]) / L];
    let n: P2 = [u[1], -u[0]]; if (inRing(a[0] + (u[0] * L) / 2 + n[0], a[1] + (u[1] * L) / 2 + n[1], ring)) n = [-n[0], -n[1]];
    const units = Math.floor((L - 2) / 8.4), c = b.hero && units >= 3 ? (L - units * 8.4) / 2 + (Math.floor(units / 2) + 0.5) * 8.4 : L / 2;
    const at = (s: number, d: number): P2 => [a[0] + u[0] * (c + s) + n[0] * d, a[1] + u[1] * (c + s) + n[1] * d];
    const clear = (p: P2, r: number) => !w.buildings.some(o => o !== b && inside(p[0], p[1], o)) && !w.roads.some(rd => rd.cls !== 'path' && rd.pts.some((x, i) => i && segDist(p[0], p[1], rd.pts[i - 1], x).d < r + 3));
    let depth = 0; while (depth < 18 && clear(at(0, depth + 3), 0)) depth += 3;
    if (depth >= 6) polygon(m, [at(-7, 0), at(7, 0), at(7, depth), at(-7, depth)], 0.035, [0.85, 0.72, 0.54], 14);
    for (const side of [-1, 1]) {
      let p = at(side * 5.8, 3); if (clear(p, 1)) topiary(m, p[0], p[1], 6.2, side + 3);
      p = at(side * 7, 5); if (clear(p, 1)) shrub(m, p[0], p[1], 1.2, side + 5, true);
      p = at(side * 12.5, 8); if (depth >= 9 && clear(p, 4)) gardenBed(m, p[0], p[1], 4, 3, side + 2);
      p = at(side * 17.5, 5); if (clear(p, 1)) palm(m, p[0], p[1], 7.5, side + 1);
    }
  }

  /** Swaps the buildings we have models of into the scene, on their map outline or else at their listed position. */
  function landmarks(w: World) {
    const road = (p: P2) => { let best = { d: 1e9, x: p[0], y: p[1] - 1 }; for (const r of w.roads) if (r.cls !== 'path') for (let i = 1; i < r.pts.length; i++) { const s = segDist(p[0], p[1], r.pts[i - 1], r.pts[i]); if (s.d < best.d) best = s; } return best; };
    for (const l of LANDMARKS) {
      const data = models.get(l.url), place = w.places.find(p => l.name.test(p.name)), named = w.buildings.filter(b => b.name && l.name.test(b.name)).sort((a, b) => b.area - a.area)[0] || (place && w.buildings.find(b => inside(place.x, place.y, b)));
      if (!data || (!place && !named)) continue;
      const c: P2 = named ? [named.cx, named.cy] : [place!.x, place!.y], to = l.faces ? w.toLocal(l.faces.lng, l.faces.lat) : ((q => [q.x, q.y]) as (q: { x: number; y: number }) => P2)(road(c)), k = l.away ? -1 : 1;
      const pose = stand(l, c, [(to[0] - c[0]) * k, (to[1] - c[1]) * k], named?.outer);
      const parts = l.solid.map(([s0, s1, o0, o1], i) => { const outer = [at(pose, s0, o1), at(pose, s1, o1), at(pose, s1, o0), at(pose, s0, o0)].reverse(), m = at(pose, (s0 + s1) / 2, (o0 + o1) / 2);
        return { key: `${l.id}${i}`, outer, holes: [], cx: m[0], cy: m[1], r: Math.hypot(s1 - s0, o1 - o0) / 2, area: (s1 - s0) * (o1 - o0), levels: l.levels, kind: 'generic', seed: 1, name: place?.name || named?.name, ...(i ? { hidden: true } : { site: { l, pose, data } }) } as Item['b']; });
      w.buildings = [...w.buildings.filter(b => b !== named && !parts.some(p => inRing(b.cx, b.cy, p.outer) || (b.area < 6000 && (inRing(p.cx, p.cy, b.outer) || b.outer.some(q => inRing(q[0], q[1], p.outer)) || p.outer.some(q => inRing(q[0], q[1], b.outer)))))), ...parts];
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
      if (it.near && (d > (it.b.site ? 600 : 170) || verts + it.near.count > 900000)) { free(it.near); it.near = undefined; }
      if (it.near) { verts += it.near.count; continue; }
      const site = it.b.site;
      if (d < (site ? 560 : 120) && verts < 800000 && performance.now() - t0 < budgetMs) {
        let data: Float32Array | number[]; Mesh.leafy = true;
        if (site) { const g = new Mesh(); garden(g, site.l, site.pose); const a = placeModel(site.l, site.data, site.pose); data = new Float32Array(a.length + g.data.length); data.set(a); data.set(g.data, a.length); }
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
    busy.hidden = false; busy.style.display = 'flex'; busy.textContent = 'Building the campus…';
    try {
      const w = await opts.load(to || undefined); if (stopped) return;
      const want = [...new Set(LANDMARKS.filter(l => w.places.some(p => l.name.test(p.name))).map(l => l.url))].filter(u => !models.has(u));
      await Promise.all(want.map(u => getBytes(u).then(b => models.set(u, b)).catch(e => console.warn('walk mode: model', e)))); if (stopped) return;
      clearWorld(); landmarks(w); world = w; items = w.buildings.map(b => ({ b }));
      buildGround(w); const t: P2 = to ? w.toLocal(to.lng, to.lat) : [0, 0]; spawn(w, t[0], t[1]); setDestination(dest); SUN = SUN0;
      // Arriving at a modelled building: stand before its entrance, with the sun on the front.
      const l = to && landmarkFor(to.name), site = l && (w.buildings as Item['b'][]).find(b => b.site?.l === l)?.site;
      if (l && site) { const { u, n } = site.pose; [px, py] = collide(...at(site.pose, l.door, l.stand), w.buildings); face = yaw = Math.atan2(-n[0], -n[1]); pitch = -0.13;
        destXY = at(site.pose, l.door, 3); SUN = unit([-u[0] * 0.55 + n[0] * 0.6, -u[1] * 0.55 + n[1] * 0.6, 0.72]); }
      updateDetail(600); R.setSigns(w.signs()); shadowX = 1e9;
      if (!items.length) { busy.textContent = 'No buildings are mapped here yet. Tap Go to… or Exit.'; setTimeout(() => (busy.style.display = 'none'), 2500); }
      else busy.style.display = 'none';
    } catch (e) { console.warn('walk mode', e); busy.textContent = 'Could not load this area. Check your connection, then tap Exit.'; busy.style.pointerEvents = 'none'; }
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
  function hud() {
    if (!world) return;
    let text = '';
    if (destXY && dest) { const d = Math.hypot(destXY[0] - px, destXY[1] - py); text = d < 25 ? `You've reached ${dest.name}` : `${dest.name} · ${Math.round(d / 5) * 5} m`; }
    else { let best = 45, name = ''; for (const p of world.places) { const d = Math.hypot(p.x - px, p.y - py); if (d < best) { best = d; name = p.name; } } text = name ? `Near ${name}` : ''; }
    if (Math.hypot(px, py) > 680) text = 'Edge of this area · tap Go to… to travel further';
    where.textContent = text; where.hidden = !text;
  }

  function frame(t: number) {
    if (stopped) return; raf = requestAnimationFrame(frame);
    const dt = Math.min(0.05, (t - last) / 1000 || 0.016); last = t;
    // If the phone struggles, drop the corner shadows first, then the sharpness.
    if (opts.quality === undefined && world && ++seenFrames > 40) { slow = slow * 0.95 + (t - prev) * 0.05; if (slow > 42 && seenFrames > 100) { seenFrames = 41; slow = 25; if (R.quality > 1) R.quality = 1; else if (scale > 1) scale = 1; } } prev = t;
    const dpr = Math.min(scale, window.devicePixelRatio || 1), W = Math.round(root.clientWidth * dpr), H = Math.round(root.clientHeight * dpr);
    if (cv.width !== W || cv.height !== H) { cv.width = W; cv.height = H; }
    if (!world || !gl) return;
    // Movement, relative to where the camera looks.
    const ky = (keys.has('w') || keys.has('arrowup') ? 1 : 0) - (keys.has('s') || keys.has('arrowdown') ? 1 : 0), kx = (keys.has('d') ? 1 : 0) - (keys.has('a') ? 1 : 0);
    yaw += ((keys.has('arrowright') ? 1 : 0) - (keys.has('arrowleft') ? 1 : 0)) * dt * 2;
    let ix = mx + kx, iy = my + ky; const mag = Math.min(1, Math.hypot(ix, iy)); moving = mag > 0.08;
    if (moving) {
      const a = yaw + Math.atan2(ix, iy), v = (run || keys.has('shift') ? 9 : 3.2) * mag, step = v * dt, n = Math.ceil(step / 0.3);
      for (let i = 0; i < n; i++) { let x = px + (Math.sin(a) * step) / n, y = py + (Math.cos(a) * step) / n; [x, y] = collide(x, y, world.buildings); if (Math.hypot(x, y) < 700) { px = x; py = y; } }
      let d = a - face; d = Math.atan2(Math.sin(d), Math.cos(d)); face += d * Math.min(1, dt * 10); phase += step * 4.2;
    }
    if (t - lodAt > 350) { lodAt = t; updateDetail(25); }
    if (t - hudAt > 120) { hudAt = t; hud(); drawMini(); }
    // Camera at eye height, with a slight step motion.
    const f = [Math.sin(yaw), Math.cos(yaw)], z = 1.7 + (moving ? Math.abs(Math.sin(phase)) * (run ? 0.045 : 0.025) : 0);
    const eye = [px, py, z], at = [px + f[0] * Math.cos(pitch) * 10, py + f[1] * Math.cos(pitch) * 10, z - Math.sin(pitch) * 10];
    const seen = statics.filter(s => s.r === undefined || (Math.hypot(s.cx! - px, s.cy! - py) < 420 && (s.cx! - px) * f[0] + (s.cy! - py) * f[1] > -s.r - 12));
    const visible: Scene[] = [...seen], casters: Scene[] = statics.filter(s => s.r !== undefined && Math.hypot(s.cx! - px, s.cy! - py) < 75 + s.r);
    for (const it of items) {
      const dx = it.b.cx - px, dy = it.b.cy - py, d = Math.hypot(dx, dy) - it.b.r, s = it.near || it.far; if (!s || d > 600) continue;
      if (d < 90) casters.push(s);
      if (d < 25 || dx * f[0] + dy * f[1] + it.b.r > -12) { s.hi = false; visible.push(s); }
    }
    if (Math.hypot(px - shadowX, py - shadowY) > 6 || Math.abs(Math.atan2(Math.sin(yaw - shadowYaw), Math.cos(yaw - shadowYaw))) > 0.5) { shadowYaw = yaw; shadowX = px; shadowY = py; light = sunMatrix(SUN as any, px + f[0] * 20, py + f[1] * 20, 55); R.shadowPass(casters, light, null, [0, 0, W, H]); }
    if (beacon && destXY && Math.hypot(destXY[0] - px, destXY[1] - py) > 120) visible.push(beacon); // the pole only guides from far off
    const aspect = W / H, fov = aspect < 1 ? 1.15 : 0.95;
    R.render(visible, viewOf(eye, at, fov, aspect), light, SUN, W, H);
    api.debug = { x: px, y: py, yaw, buildings: items.length, detailed: items.filter(i => i.near).length };
  }

  // ── Controls ──
  let stickId: number | null = null, lookId: number | null = null, lx = 0, ly = 0;
  const moveStick = (e: PointerEvent) => { const r = stick.getBoundingClientRect(); let x = e.clientX - r.left - r.width / 2, y = e.clientY - r.top - r.height / 2; const d = Math.hypot(x, y), max = 46; if (d > max) { x = (x / d) * max; y = (y / d) * max; } mx = x / max; my = -y / max; knob.style.transform = `translate(${x}px,${y}px)`; };
  const stopStick = () => { stickId = null; mx = my = 0; knob.style.transform = ''; };
  stick.addEventListener('pointerdown', e => { e.preventDefault(); stickId = e.pointerId; stick.setPointerCapture(e.pointerId); moveStick(e); });
  stick.addEventListener('pointermove', e => { if (e.pointerId === stickId) moveStick(e); });
  stick.addEventListener('pointerup', stopStick); stick.addEventListener('pointercancel', stopStick);
  cv.addEventListener('pointerdown', e => { lookId = e.pointerId; lx = e.clientX; ly = e.clientY; cv.setPointerCapture(e.pointerId); });
  cv.addEventListener('pointermove', e => { if (e.pointerId !== lookId) return; yaw += (e.clientX - lx) * 0.006; pitch = Math.max(-0.9, Math.min(0.7, pitch + (e.clientY - ly) * 0.004)); lx = e.clientX; ly = e.clientY; });
  const endLook = () => { lookId = null; }; cv.addEventListener('pointerup', endLook); cv.addEventListener('pointercancel', endLook);
  runBtn.addEventListener('pointerdown', e => { e.preventDefault(); run = !run; runBtn.classList.toggle('on', run); });
  const fill = () => {
    const q = search.value.trim().toLowerCase(); rows.textContent = '';
    for (const p of (world?.directory || []).filter(p => !q || p.name.toLowerCase().includes(q)).slice(0, 80)) {
      const b = document.createElement('button'); b.textContent = p.name; b.onclick = () => { list.classList.remove('open'); search.blur(); dest = p; void travel(p); }; rows.appendChild(b); }
  };
  search.addEventListener('input', fill);
  root.addEventListener('click', e => {
    const a = (e.target as HTMLElement).closest('button')?.dataset.a; if (!a) return;
    if (a === 'exit') stop();
    else if (a === 'goto') { list.classList.add('open'); fill(); }
    else if (a === 'close') { list.classList.remove('open'); search.blur(); }
  });
  const kd = (e: KeyboardEvent) => { if (e.key === 'Escape') return stop(); if (document.activeElement !== search) keys.add(e.key.toLowerCase()); };
  const ku = (e: KeyboardEvent) => keys.delete(e.key.toLowerCase());
  addEventListener('keydown', kd); addEventListener('keyup', ku);

  function stop() {
    if (stopped) return; stopped = true; cancelAnimationFrame(raf); removeEventListener('keydown', kd); removeEventListener('keyup', ku);
    try { clearWorld(); gl?.getExtension('WEBGL_lose_context')?.loseContext(); } catch { /* context already gone */ }
    root.remove(); opts.onExit();
  }
  const api = { stop, debug: null as any };
  if (!gl) { busy.textContent = 'This phone cannot show the walking view. Tap Exit.'; busy.style.pointerEvents = 'none'; }
  else { R = new RealRenderer(gl); if (opts.quality !== undefined) R.quality = Math.min(R.quality, opts.quality); const img = new Image(); img.onload = () => { if (!stopped) R.setPhoto(img); }; img.src = SHEET_URL; raf = requestAnimationFrame(frame); void travel(dest); }
  return api;
}
