// MapLibre custom layer: replaces the grey extruded blocks with architectural buildings, using the outlines already
// in the map tiles (OpenStreetMap). Full detail near the camera, simple walls and roofs further out.
// Windows, roofs, trees and lamps are illustrative; they are not surveyed.
import { Mesh, P2, RGB, area2 } from './mesh';
import { buildSimple, prepareRings, setSignPainter, STYLES, Kind } from './building';
import { Design, designOf } from './halls';
import { hallGarden } from './hallcourt';
import { findStadium, inStadium, stands, Stadium } from './stadium';
import { buildLegon, gatehouse, isBlock, isOld } from './legon';
import { inSquare, squareTrees } from './square';
import { TREES } from './trees';
import { at, garden, landmarkFor, getBytes, LANDMARKS, placeModel, SHEET_URL, Site, swapIn } from './models';
import { buildHero, setHeroSigns, Hero } from './heroes';
import { ArchRenderer, Scene, sunMatrix } from './render';
import { mapRenderer } from './real';
import { mapPbr } from './pbr';
import { ball } from './flora';
import { Sheets, loadSurfaces } from './surfaces';
import { groundMap, plant, Scatter } from './scatter';
import { SignAtlas } from './signs';
import { COL } from './environment';

export interface ArchPlace { id: string; name: string; category: string; lat: number; lng: number }
interface B { key: string; outer: P2[]; holes: P2[][]; cx: number; cy: number; r: number; area: number; levels: number; kind: Kind; hero?: Hero; name?: string; place?: string; seed: number; front?: number; old?: boolean; design?: Design; court?: P2; site?: Site; hidden?: boolean; detail?: Scene | null }

export type WorldBuilding = B;
export interface World {
  buildings: B[]; roads: { cls: string; pts: P2[]; aisle?: boolean; avenue?: boolean }[]; areas: { kind: 'wood' | 'pitch' | 'water' | 'stadium'; ring: P2[] }[]; places: { id: string; name: string; x: number; y: number }[]; directory: ArchPlace[];
  toLocal: (lng: number, lat: number) => P2; detail: (b: B) => Mesh; stadium: Stadium | null; /** Buildings with their own design: found on this map, and all in reach. */ found: [number, number]; signs: () => HTMLCanvasElement;
}

const LAYER = 'ug-arch', MIN_ZOOM = 15.5, DETAIL_R = 230, FAR_R = 1100, TREE_R = 400, VERT_BUDGET = 900000;
const FLOOR = 3.3, FOV = 36.87 * Math.PI / 180;
const SUN = (() => { const v = [0.55, -0.62, 0.72], l = Math.hypot(v[0], v[1], v[2]); return v.map(a => a / l); })();
const HALL_STYLE = STYLES.hall;

export function inRing(x: number, y: number, r: P2[]) {
  let inside = false;
  for (let i = 0, j = r.length - 1; i < r.length; j = i++) { const a = r[i], b = r[j]; if ((a[1] > y) !== (b[1] > y) && x < ((b[0] - a[0]) * (y - a[1])) / (b[1] - a[1]) + a[0]) inside = !inside; }
  return inside;
}
const inB = (x: number, y: number, b: B) => inRing(x, y, b.outer) && !b.holes.some(h => inRing(x, y, h));
const hash = (s: string) => { let h = 0; for (let i = 0; i < s.length; i++) h = (h * 31 + s.charCodeAt(i)) | 0; return Math.abs(h); };

function kindFor(category: string | undefined): Kind {
  switch (category) { case 'hall': return 'hall'; case 'academic': case 'lecture_hall': return 'academic'; case 'library': return 'library';
    case 'administration': case 'student_services': case 'bank': case 'health': return 'admin'; case 'food': case 'transport': return 'service'; default: return 'generic'; }
}

export function createArch(map: any, opts: { onError: (e: unknown) => void }) {
  let R: ArchRenderer | null = null, scatter: Scatter | null = null, gl: any = null, signs: SignAtlas | null = null;
  let origin: any = null, unit = 1, places: ArchPlace[] = [], selected: string | null = null, dim = 1;
  let buildings = new Map<string, B>(), far: Scene | null = null, ground: Scene | null = null;
  let light: number[] | null = null, shadowDirty = true, shadowAtXY: [number, number] = [0, 0];
  let timer: any = 0, queueTimer: any = 0, queue: B[] = [], active = false, signsDirty = false, lastKey = '', dead = false, paused = false;
  const restore: (() => void)[] = [];

  const toLocal = (lng: number, lat: number): P2 => { const mc = (window as any).maplibregl.MercatorCoordinate.fromLngLat([lng, lat], 0); return [(mc.x - origin.x) / unit, -(mc.y - origin.y) / unit]; };
  const centre = (): P2 => { const c = map.getCenter(); return toLocal(c.lng, c.lat); };
  const setOrigin = () => { const c = map.getCenter(); origin = (window as any).maplibregl.MercatorCoordinate.fromLngLat([c.lng, c.lat], 0); unit = origin.meterInMercatorCoordinateUnits(); };
  /** Camera position in scene metres, from zoom, pitch and bearing. */
  const eye = (): number[] => {
    const c = centre(), lat = map.getCenter().lat * Math.PI / 180;
    const mpp = (Math.cos(lat) * 40075016.686) / (512 * Math.pow(2, map.getZoom()));
    const d = (0.5 * map.getContainer().clientHeight / Math.tan(FOV / 2)) * mpp, p = map.getPitch() * Math.PI / 180, b = map.getBearing() * Math.PI / 180;
    return [c[0] - d * Math.sin(p) * Math.sin(b), c[1] - d * Math.sin(p) * Math.cos(b), d * Math.cos(p)];
  };

  const free = (s: Scene | null | undefined) => { if (s && R) R.free(s); };
  const clearAll = () => { for (const b of buildings.values()) free(b.detail); buildings = new Map(); free(far); scatter?.clear(); free(ground); far = ground = null; queue = []; lastKey = ''; shadowDirty = true; };

  // ── Data from the map tiles ──
  function readBuildings(): B[] {
    const out: B[] = [], seen: { x: number; y: number; a: number }[] = [];
    const feats = map.querySourceFeatures('openmaptiles', { sourceLayer: 'building' });
    const c = centre();
    const raw: { rings: P2[][]; h: number; a: number }[] = [];
    for (const f of feats) {
      const g = f.geometry; const polys = g.type === 'Polygon' ? [g.coordinates] : g.type === 'MultiPolygon' ? g.coordinates : [];
      for (const poly of polys) {
        const q = toLocal(poly[0][0][0], poly[0][0][1]); if (Math.hypot(q[0] - c[0], q[1] - c[1]) > FAR_R) continue;
        const rings = poly.map((r: number[][]) => r.map(p => toLocal(p[0], p[1])));
        raw.push({ rings, h: Number(f.properties?.render_height) || 0, a: Math.abs(area2(rings[0])) });
      }
    }
    raw.sort((a, b) => b.a - a.a); // larger pieces first, so tile-clipped duplicates are dropped
    for (const it of raw) {
      const { outer, holes } = prepareRings(it.rings[0], it.rings.slice(1));
      if (outer.length < 3 || outer.length > 160) continue;
      const area = area2(outer); if (area < 25) continue;
      let cx = 0, cy = 0; for (const p of outer) { cx += p[0]; cy += p[1]; } cx /= outer.length; cy /= outer.length;
      const pt: P2 = [(outer[0][0] + cx) / 2, (outer[0][1] + cy) / 2];
      if (seen.some(s => Math.hypot(s.x - cx, s.y - cy) < 1.5) || out.some(o => inB(cx, cy, o) && inB(pt[0], pt[1], o))) continue;
      seen.push({ x: cx, y: cy, a: area });
      let r = 0; for (const p of outer) r = Math.max(r, Math.hypot(p[0] - cx, p[1] - cy));
      const key = `${Math.round(cx)},${Math.round(cy)},${Math.round(area)}`;
      out.push({ key, outer, holes, cx, cy, r, area, levels: it.h, kind: 'generic', seed: hash(key) % 97 });
    }
    return out;
  }
  const NEW_HALL = /^(elizabeth frances sey|alexander kwapong|jean nelson aka|(dr\.? )?hilla limann) hall$/i;
  const ours = (name = '') => !!designOf(name) || NEW_HALL.test(name.trim());
  function classify(b: B, given?: (typeof places)[number]) {
    const inside = places.filter(p => { const [x, y] = toLocal(p.lng, p.lat); return Math.abs(x - b.cx) <= b.r + 2 && Math.abs(y - b.cy) <= b.r + 2 && inRing(x, y, b.outer); }); // a hall's pin often stands in its courtyard
    const rank = ['hall', 'library', 'administration', 'academic', 'lecture_hall'];
    inside.sort((a, c) => Number(ours(c.name)) - Number(ours(a.name)) || ((rank.indexOf(a.category) + 1) || 99) - ((rank.indexOf(c.category) + 1) || 99));
    const p = given || inside[0];
    b.place = p?.id; b.name = p?.name; b.kind = p ? kindFor(p.category) : b.area < 90 ? 'service' : 'generic';
    const h = b.levels; // tile height in metres (often a default)
    const def = b.kind === 'hall' ? 4 : b.kind === 'service' ? 1 : b.area > 600 ? 3 : 2;
    b.levels = h > 6.5 ? Math.min(10, Math.round(h / FLOOR)) : def;
    // The older halls are two or three storeys round courtyards; only the newer halls share the Jean Nelson Aka design.
    b.old = isOld(b.name); if (b.old) { b.kind = 'hall'; b.levels = Math.min(b.levels, /sarbah|commonwealth/i.test(b.name!) ? 3 : 2); if (/commonwealth/i.test(b.name!)) b.levels = 3; }
    form(b, designOf(b.name));
    if (b.area > 250 && NEW_HALL.test((b.name || '').trim())) { b.kind = 'hall'; b.old = false; b.hero = /\bsey\b/i.test(b.name!) ? 'sey' : 'jna'; b.levels = 4; } // published: four halls of four storeys built as one project
  }

  /** Floors for a building of known design: published or counted in photos. */
  function form(b: B, d?: Design) {
    b.design = d; if (!d) return; const floors: Partial<Record<Design, number>> = { annex: 6, annexLow: 4, sarbah: 3, akuafo: 2, legon: 2, business: 3 };
    if (floors[d]) b.levels = floors[d]!; if (!['food', 'nursing', 'business', 'ugcs'].includes(d)) b.kind = 'hall';
  }
  /** Gives every building we have a design for to its place, also where the map pin stands beside the building or in the middle
   *  of a hall made of several blocks. Returns how many were found. */
  const between = new Set<string>();
  function assign(list: B[]): [number, number] {
    const away = (b: B, x: number, y: number) => { if (inRing(x, y, b.outer)) return 0; let d = 1e9; b.outer.forEach((p, i) => { const q = b.outer[(i + 1) % b.outer.length], dx = q[0] - p[0], dy = q[1] - p[1], t = Math.max(0, Math.min(1, ((x - p[0]) * dx + (y - p[1]) * dy) / (dx * dx + dy * dy || 1))); d = Math.min(d, Math.hypot(x - p[0] - dx * t, y - p[1] - dy * t)); }); return d; };
    const pins = places.map(p => { const [x, y] = toLocal(p.lng, p.lat); return { p, x, y }; }), todo = pins.filter(q => ours(q.p.name) && list.some(b => away(b, q.x, q.y) < 150)); let ok = 0, all = 0;
    for (const q of todo) {
      const d = designOf(q.p.name), site = d === 'legon' || d === 'akuafo' || d === 'sarbah', near = (r: number) => list.map(b => ({ b, d: away(b, q.x, q.y) })).filter(x => x.d < r && x.b.area > 150);
      if (site && pins.filter(o => / annex /i.test(o.p.name) && designOf(o.p.name) && Math.hypot(o.x - q.x, o.y - q.y) < 75).length > 1) { between.add(q.p.id); continue; } // the middle of a group of annexes, not the main hall
      all++; const dining = /dining/i.test(q.p.name), quad = dining ? pins.find(o => /^mensah sarbah hall$/i.test(o.p.name)) : undefined;
      let b = list.find(x => x.place === q.p.id);
      if (!b) { const minor = (x: B) => !x.name || /^block ?[a-z]$/i.test(x.name) || ['food', 'bank', 'transport', 'health', 'sports', 'worship'].includes(places.find(o => o.id === x.place)?.category || ''); // a shop or a cash machine does not name a building; a hall or department does
        const free = near(site ? 75 : 45).filter(x => !ours(x.b.name) && !x.b.design && minor(x.b)), bare = free.filter(x => !x.b.name), pick = bare.length ? bare : free; pick.sort((m, n) => (site ? n.b.area - m.b.area : m.d - n.d)); if (pick[0]) { b = pick[0].b; classify(b, q.p); } }
      if (!b) continue; ok++; if (quad) b.court = [quad.x, quad.y];
      if (site && !b.holes.length && !dining) for (const x of near(75)) if (x.b !== b && !x.b.design && (!x.b.name || /^block ?[a-z]$/i.test(x.b.name))) { x.b.old = false; x.b.hero = undefined; form(x.b, d); } // the hall's other blocks
    }
    return [ok, all];
  }

  // Models of the best-known buildings, fetched once when their places are known.
  const models = new Map<string, ArrayBuffer>(); let asked = false, sheet: HTMLImageElement | null = null, sheetFor: any = null;
  function fetchModels() {
    if (asked) return; const urls = [...new Set(LANDMARKS.filter(l => places.some(p => l.name.test(p.name))).map(l => l.url))]; if (!urls.length) return; asked = true;
    const img = new Image(); img.onload = () => { sheet = img; map.triggerRepaint(); }; img.src = SHEET_URL;
    void Promise.all(urls.map(u => getBytes(u).then(b => { models.set(u, b); }).catch(e => console.warn('3D map: model', e)))).then(() => { if (!dead && models.size) { lastKey = ''; refresh(); } });
  }
  function readRoads(range: number): World['roads'] {
    const roads: World['roads'] = [], seen = new Set<string>(), c = centre();
    for (const f of map.querySourceFeatures('openmaptiles', { sourceLayer: 'transportation' })) {
      let cls = f.properties?.class as string; if (cls === 'pedestrian') cls = 'path';
      if (!['primary', 'secondary', 'tertiary', 'minor', 'service', 'path', 'track'].includes(cls)) continue;
      const g = f.geometry; const lines = g.type === 'LineString' ? [g.coordinates] : g.type === 'MultiLineString' ? g.coordinates : [];
      for (const l of lines) {
        const pts: P2[] = l.map((q: number[]) => toLocal(q[0], q[1]));
        if (pts.length < 2 || !pts.some(q => Math.hypot(q[0] - c[0], q[1] - c[1]) < range)) continue;
        const k = `${cls}|${Math.round(pts[0][0])},${Math.round(pts[0][1])},${Math.round(pts[pts.length - 1][0])},${Math.round(pts[pts.length - 1][1])}`;
        if (!seen.has(k)) { seen.add(k); roads.push({ cls: cls === 'track' ? 'path' : cls, pts, aisle: f.properties?.service === 'parking_aisle' }); }
      }
    }
    // The main avenue, by its name on the map.
    const main: P2[][] = []; for (const f of map.querySourceFeatures('openmaptiles', { sourceLayer: 'transportation_name' }) || []) { if (!/university avenue|danquah ave/i.test(String(f.properties?.name || ''))) continue; const g = f.geometry; for (const l of g.type === 'LineString' ? [g.coordinates] : g.type === 'MultiLineString' ? g.coordinates : []) main.push(l.map((q: number[]) => toLocal(q[0], q[1]))); }
    const off = (p: P2) => { let d = 1e9; for (const l of main) for (let i = 1; i < l.length; i++) { const a = l[i - 1], b = l[i], dx = b[0] - a[0], dy = b[1] - a[1], t = Math.max(0, Math.min(1, ((p[0] - a[0]) * dx + (p[1] - a[1]) * dy) / (dx * dx + dy * dy || 1))); d = Math.min(d, Math.hypot(p[0] - a[0] - dx * t, p[1] - a[1] - dy * t)); } return d; };
    if (main.length) for (const r of roads) if (r.cls !== 'path' && r.cls !== 'service') { const mids = r.pts.slice(1).map((p, i): P2 => [(p[0] + r.pts[i][0]) / 2, (p[1] + r.pts[i][1]) / 2]); r.avenue = mids.filter(p => off(p) < 5).length > mids.length / 2; }
    // Not named on every map: the road on the line from the Main Entrance to Commonwealth Hall.
    if (!roads.some(r => r.avenue)) { const e = toLocal(-0.1813, 5.65064), h = toLocal(-0.1912, 5.6507); for (const r of roads) { if (r.cls === 'path' || r.cls === 'service') continue; const p = r.pts[0], q = r.pts[r.pts.length - 1], x = (p[0] + q[0]) / 2, y = (p[1] + q[1]) / 2; r.avenue = x > h[0] && x < e[0] && Math.abs(y - e[1]) < 24 && Math.abs(q[1] - p[1]) < 0.12 * Math.abs(q[0] - p[0]); } }
    return roads;
  }
  /** Woods, sports pitches and water from the map. */
  function readAreas(): World['areas'] {
    const c = centre(), out: World['areas'] = [], seen = new Set<string>();
    for (const [layer, pick] of [['landcover', (p: any) => (p.class === 'wood' ? 'wood' : null)], ['landuse', (p: any) => (p.class === 'pitch' || p.class === 'stadium' ? p.class : null)], ['water', () => 'water']] as [string, (p: any) => any][])
      for (const f of map.querySourceFeatures('openmaptiles', { sourceLayer: layer }) || []) { const kind = pick(f.properties || {}); if (!kind) continue; const g = f.geometry;
        for (const poly of g.type === 'Polygon' ? [g.coordinates] : g.type === 'MultiPolygon' ? g.coordinates : []) { const ring: P2[] = poly[0].slice(0, -1).map((q: number[]) => toLocal(q[0], q[1])); if (ring.length < 3 || !ring.some(q => Math.hypot(q[0] - c[0], q[1] - c[1]) < 900)) continue;
          const k = `${kind}${Math.round(ring[0][0])},${Math.round(ring[0][1])},${ring.length}`; if (!seen.has(k)) { seen.add(k); out.push({ kind, ring: area2(ring) < 0 ? ring.reverse() : ring }); } } }
    return out;
  }
  const localPlaces = () => places.map(p => { const [x, y] = toLocal(p.lng, p.lat); return { id: p.id, name: p.name, x, y }; });

  function detailMesh(b: B): Mesh {
    const m = new Mesh();
    if (b.site) { garden(m, b.site.l, b.site.pose, b.site.fit); const g = m.data, a = placeModel(b.site.l, b.site.data, b.site.pose), all = new Float32Array(a.length + g.length); all.set(a); all.set(g, a.length); (m as any).data = all; return m; }
    const named = b.place && b.name ? b.name : undefined;
    if (b.hero) { buildHero(m, { ring: b.outer, holes: b.holes, hero: b.hero, levels: b.levels, seed: b.seed, name: named, entrance: b.front }); for (const h of b.holes) hallGarden(m, h, false, b.seed); }
    else buildLegon(m, b.outer, b.holes, { kind: b.kind, levels: b.levels, seed: b.seed, name: named, area: b.area, front: b.front, old: b.old, design: b.design, court: b.court, sign: signs ? signs.get : null });
    return m;
  }

  // ── Trees, palms, lamps and cars: placed from the mapped roads, woods and parking (decoration) ──
  // Slow phones: fewer trees after a run of slow frames while the map moves, then none.
  let ease = 0, slow = 0, lastFrame = 0; const reach = () => [TREE_R, 200, 0][ease];
  function pace() {
    const t = performance.now(), dt = t - lastFrame; lastFrame = t; if (dt > 400 || queue.length || !map.isMoving()) return;
    slow = dt > 48 ? slow + 1 : Math.max(0, slow - 1); if (slow > 24 && ease < 2) { slow = 0; ease++; const c = centre(); scatter!.update(c[0], c[1], 0, reach()); shadowDirty = true; }
  }
  function buildTrees(list: B[]) {
    const c = centre(), shift = (r: P2[]): P2[] => r.map(p => [p[0] - c[0], p[1] - c[1]]);
    const w = { roads: readRoads(700).map(r => ({ ...r, pts: shift(r.pts) })), areas: readAreas().map(a => ({ ...a, ring: shift(a.ring) })), buildings: list.filter(b => Math.hypot(b.cx - c[0], b.cy - c[1]) < 720).map(b => ({ ...b, outer: shift(b.outer), holes: [], cx: b.cx - c[0], cy: b.cy - c[1] })) };
    const taken = groundMap(w, inRing); scatter!.clear(); scatter!.spots = plant(w, taken, k => (k === 'primary' || k === 'secondary' ? 4.5 : k === 'tertiary' ? 4 : k === 'minor' ? 3.2 : 2.2), c[0], c[1], 520).map(s => ({ ...s, x: s.x + c[0], y: s.y + c[1], s: s.k in TREES ? s.s * 0.7 : s.s })); // shorter here, so they do not hide the buildings
    for (const b of list) if (b.site) { const { l, pose, fit } = b.site, o = at(pose, l.door, 0); // keep entrances clear; the library has its own trees
      scatter!.spots = scatter!.spots.filter(s => { if (fit) return !inSquare(pose, fit, s.x, s.y); const x = s.x - o[0], y = s.y - o[1], f = x * pose.n[0] + y * pose.n[1]; return /car|lamp|croton|hedge/.test(s.k) || f < 0 || f > l.stand + 6 || Math.abs(x * pose.n[1] - y * pose.n[0]) > 16; });
      if (fit) scatter!.spots.push(...squareTrees(pose, fit).filter(s => inSquare(pose, fit, s.x, s.y) || taken(s.x - c[0], s.y - c[1]) < 3)); }
    scatter!.update(c[0], c[1], 0, reach());
  }

  // ── Refresh when the view settles or tiles arrive ──
  function refresh() {
    if (paused || !active || !R || map.getZoom() < MIN_ZOOM || !map.getSource('openmaptiles') || map.isMoving()) return;
    try {
      let c = centre();
      if (Math.hypot(c[0], c[1]) > 2500) { clearAll(); setOrigin(); c = [0, 0]; } // e.g. switching Legon ↔ Korle Bu
      let list = readBuildings(); if (!list.length) return;
      const key = `${list.length}|${Math.round(c[0] / 60)},${Math.round(c[1] / 60)}|${places.length}`;
      if (key === lastKey) return; lastKey = key;
      const next = new Map<string, B>();
      fetchModels(); for (const b of list) classify(b); assign(list); const roads = readRoads(FAR_R); faceRoads(list, roads, c);
      if (models.size) list = swapIn(list, roads, localPlaces().filter(p => Math.hypot(p.x - c[0], p.y - c[1]) < FAR_R), models, toLocal, readAreas().filter(a => a.kind === 'water').map(a => a.ring));
      for (const b of list) { const old = buildings.get(b.key); if (old && old.name === b.name && old.kind === b.kind && old.design === b.design) { b.detail = old.detail; old.detail = null; } next.set(b.key, b); }
      for (const b of buildings.values()) free(b.detail);
      buildings = next;
      const near = list.map(b => ({ b, d: Math.hypot(b.cx - c[0], b.cy - c[1]) - b.r })).sort((a, b) => a.d - b.d);
      queue = near.filter(x => (x.d < DETAIL_R || x.b.site) && !x.b.detail && !x.b.hidden).map(x => x.b);
      for (const x of near) if (x.d >= DETAIL_R * 1.4 && x.b.detail && !x.b.site) { free(x.b.detail); x.b.detail = null; }
      buildFar(); buildTrees(list);
      free(ground);
      const g = new Mesh(), h = 420; g.quadUV([c[0] - h, c[1] - h, 0.06], [c[0] + h, c[1] - h, 0.06], [c[0] + h, c[1] + h, 0.06], [c[0] - h, c[1] + h, 0.06], [0, 0, 0], 13, [0, 0, 1, 1]);
      ground = R.upload(g.data);
      shadowDirty = true; map.triggerRepaint(); pump();
    } catch (e) { fail(e); }
  }
  /** Everything without a detailed model yet, merged into one cheap mesh. */
  function buildFar() {
    const m = new Mesh();
    for (const b of buildings.values()) if (!b.detail && !b.hidden) buildSimple(m, b.outer, b.holes, b.levels, b.hero ? HALL_STYLE : STYLES[b.kind]);
    free(far); far = m.data.length ? R!.upload(m.data) : null;
  }
  function pump() {
    clearTimeout(queueTimer); if (!queue.length || !active) return;
    queueTimer = setTimeout(() => {
      try {
        const t0 = performance.now(); let total = 0; for (const b of buildings.values()) total += b.detail?.count || 0;
        while (queue.length && performance.now() - t0 < 30) {
          if (total > VERT_BUDGET) { queue = []; break; }
          const b = queue.shift()!; const m = detailMesh(b); if (!m.data.length) continue;
          b.detail = R!.upload(m.data); total += b.detail.count; signsDirty = true;
        }
        buildFar(); shadowDirty = true; map.triggerRepaint(); if (queue.length) pump();
      } catch (e) { fail(e); }
    }, 40);
  }
  const schedule = () => { clearTimeout(timer); timer = setTimeout(refresh, 250); };
  const onData = (e: any) => { if (e.sourceId === 'openmaptiles' && e.tile) { lastKey = ''; schedule(); } };

  function scenes(): Scene[] {
    const out: Scene[] = []; if (far) out.push(far); if (scatter) out.push(...scatter.scenes);
    for (const b of buildings.values()) if (b.detail) { b.detail.hi = !!selected && b.place === selected; out.push(b.detail); }
    return out;
  }

  let rich: ReturnType<typeof mapPbr> | null = null, fresh: Sheets | null = null;
  const layer = {
    id: LAYER, type: 'custom', renderingMode: '3d',
    onAdd(_m: any, ctx: any) {
      if (gl !== ctx || !R) { gl = ctx; signs = new SignAtlas(); setSignPainter(signs.get); setHeroSigns(signs.get); rich = null; Mesh.sheet = null;
        if (typeof WebGL2RenderingContext !== 'undefined' && ctx instanceof WebGL2RenderingContext) try { const p = mapPbr(ctx as any); R = p; loadSurfaces().then(s => { if (R === p) { fresh = s; map.triggerRepaint(); } }).catch(() => { /* plain colours stay */ }); rich = p; } catch (e) { console.warn('3D map: plainer drawing', e); R = mapRenderer(ctx); } else R = mapRenderer(ctx);
        scatter = new Scatter(R!); signsDirty = true; }
    },
    prerender(ctx: any) {
      if (!R || !active || map.getZoom() < MIN_ZOOM) return;
      if (fresh && rich === R) { rich.setSurfaces(fresh); fresh = null; Mesh.sheet = ball; for (const b of buildings.values()) { free(b.detail); b.detail = null; } lastKey = ''; schedule(); } // redraw everything with real surfaces and leaves
      const c = centre(); if (Math.hypot(c[0] - shadowAtXY[0], c[1] - shadowAtXY[1]) > 30) shadowDirty = true;
      if (!shadowDirty) return;
      const prevFbo = ctx.getParameter(ctx.FRAMEBUFFER_BINDING), vp = ctx.getParameter(ctx.VIEWPORT);
      shadowAtXY = c; light = sunMatrix(SUN as any, c[0], c[1], 210);
      ctx.bindVertexArray?.(null); ctx.disable(ctx.CULL_FACE); ctx.disable(ctx.BLEND); ctx.disable(ctx.STENCIL_TEST); ctx.disable(ctx.SCISSOR_TEST);
      ctx.depthMask(true); ctx.depthFunc(ctx.LESS); ctx.depthRange(0, 1); ctx.colorMask(true, true, true, true);
      R.shadowPass(scenes(), light!, prevFbo, vp); shadowDirty = false; disableAttribs(ctx);
    },
    render(ctx: any, matrix: any) {
      if (!R || !active || map.getZoom() < MIN_ZOOM || !light) return;
      ctx.bindVertexArray?.(null); ctx.disable(ctx.CULL_FACE); ctx.disable(ctx.STENCIL_TEST); ctx.disable(ctx.BLEND);
      ctx.enable(ctx.DEPTH_TEST); ctx.depthMask(true); ctx.depthFunc(ctx.LEQUAL);
      if (sheet && R && sheetFor !== R) { ctx.pixelStorei(ctx.UNPACK_FLIP_Y_WEBGL, false); ctx.pixelStorei(ctx.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false); ctx.activeTexture(ctx.TEXTURE2); R.setPhoto(sheet); sheetFor = R; }
      if (signsDirty && signs) { ctx.activeTexture(ctx.TEXTURE1); ctx.pixelStorei(ctx.UNPACK_FLIP_Y_WEBGL, false); ctx.pixelStorei(ctx.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false); R.setSigns(signs.canvas); signsDirty = false; }
      // scene metres (x east, y north) → mercator units, then MapLibre's camera matrix
      const mm = matrix, s = unit, M = new Array(16);
      for (let i = 0; i < 4; i++) { M[i] = mm[i] * s; M[4 + i] = -mm[4 + i] * s; M[8 + i] = mm[8 + i] * s; M[12 + i] = mm[i] * origin.x + mm[4 + i] * origin.y + mm[12 + i]; }
      const e = eye(); pace();
      R.draw(scenes(), M, light, SUN, e, [0.8, 0.85, 0.9], 1e7, true, dim);
      if (ground) { ctx.enable(ctx.BLEND); ctx.blendFunc(ctx.ONE, ctx.ONE_MINUS_SRC_ALPHA); ctx.depthMask(false); R.draw([ground], M, light, SUN, e, [0, 0, 0], 1e7, true, 1); ctx.depthMask(true); }
      disableAttribs(ctx);
    },
  };
  const disableAttribs = (ctx: any) => { for (let i = 0; i < 6; i++) ctx.disableVertexAttribArray(i); };

  // ── Basemap dressing: grass, asphalt and paving under the buildings (streets style only) ──
  function dress() {
    const paint = (id: string, prop: string, value: any) => { const old = map.getPaintProperty(id, prop); map.setPaintProperty(id, prop, value); restore.push(() => { if (map.getLayer(id)) map.setPaintProperty(id, prop, old); }); };
    for (const l of map.getStyle().layers) {
      const src = l['source-layer'];
      if (l.type === 'background') paint(l.id, 'background-color', '#90ad6c');
      else if (l.type === 'fill' && src === 'landuse') paint(l.id, 'fill-opacity', 0.18);
      else if (l.type === 'fill' && (src === 'landcover' || src === 'park')) { if (/grass|wood|park|scrub/i.test(l.id)) paint(l.id, 'fill-color', /wood|scrub/i.test(l.id) ? '#6f9150' : '#83a85c'); }
      else if (l.type === 'line' && src === 'transportation' && !/rail|ferry|aerialway|transit|oneway/i.test(l.id)) {
        if (/casing/i.test(l.id)) paint(l.id, 'line-color', '#d8cfbd');
        else if (/path|pedestrian|footway|track/i.test(l.id)) paint(l.id, 'line-color', '#c3a47c');
        else paint(l.id, 'line-color', '#62666d');
      }
    }
  }
  function zoomCap(id: string) { const l = map.getStyle().layers.find((x: any) => x.id === id); if (!l) return; map.setLayerZoomRange(id, l.minzoom ?? 0, MIN_ZOOM); restore.push(() => { if (map.getLayer(id)) map.setLayerZoomRange(id, l.minzoom ?? 0, l.maxzoom ?? 24); }); }

  function fail(e: unknown) { if (dead) return; dead = true; detach(); opts.onError(e); }
  function attach(style: string) {
    if (dead || style === 'satellite' || !map.getSource('openmaptiles') || map.getLayer(LAYER)) return;
    try {
      active = true; dim = style === 'dark' ? 0.55 : 1; restore.length = 0;
      if (!origin) setOrigin();
      const firstSymbol = map.getStyle().layers.find((l: any) => l.type === 'symbol' && /label|name|poi|place/i.test(l.id));
      const before = map.getLayer('building-3d') ? 'building-3d' : map.getLayer('ug-acc') ? 'ug-acc' : firstSymbol?.id;
      map.addLayer(layer, before);
      zoomCap('building-3d'); zoomCap('ug-buildings-3d'); zoomCap('building');
      if (style !== 'dark') dress();
      map.on('moveend', schedule); map.on('sourcedata', onData);
      lastKey = ''; schedule();
    } catch (e) { fail(e); }
  }
  /** Removes the layer and puts the basemap back. `styleGone` when setStyle already dropped everything. */
  function detach(styleGone = false) {
    active = false; clearTimeout(timer); clearTimeout(queueTimer); map.off('moveend', schedule); map.off('sourcedata', onData);
    if (!styleGone) { try { if (map.getLayer(LAYER)) map.removeLayer(LAYER); for (const f of restore.splice(0)) f(); } catch { /* style already changing */ } }
    else restore.length = 0;
    lastKey = '';
  }

  /** Which place's building is under a screen point (checks roofs and walls, not just the ground). */
  function pick(lngLat: { lng: number; lat: number }): string | null {
    if (!active || map.getZoom() < MIN_ZOOM) return null;
    const g = toLocal(lngLat.lng, lngLat.lat), e = eye();
    for (let z = 34; z >= 0; z -= 1) {
      const t = z / e[2], x = g[0] + (e[0] - g[0]) * t, y = g[1] + (e[1] - g[1]) * t;
      for (const b of buildings.values()) if (z <= b.levels * FLOOR + 2 && Math.abs(x - b.cx) <= b.r && Math.abs(y - b.cy) <= b.r && inB(x, y, b)) return b.place || null;
    }
    return null;
  }

  /** Entrances look onto the nearest road: the closest of the longer walls. */
  function faceRoads(list: B[], roads: World['roads'], c: P2) {
    const far = (p: P2) => { let d = 1e9; for (const r of roads) if (r.cls !== 'path') for (let i = 1; i < r.pts.length; i++) { const a = r.pts[i - 1], b = r.pts[i], dx = b[0] - a[0], dy = b[1] - a[1], t = Math.max(0, Math.min(1, ((p[0] - a[0]) * dx + (p[1] - a[1]) * dy) / (dx * dx + dy * dy || 1))); d = Math.min(d, Math.hypot(p[0] - a[0] - dx * t, p[1] - a[1] - dy * t)); } return d; };
    for (const b of list) { const w = b.outer.map((p, i) => { const q = b.outer[(i + 1) % b.outer.length], L = Math.hypot(q[0] - p[0], q[1] - p[1]) || 1, n: P2 = [(q[1] - p[1]) / L, -(q[0] - p[0]) / L]; return { i, L, m: [(p[0] + q[0]) / 2 + n[0] * 4, (p[1] + q[1]) / 2 + n[1] * 4] as P2 }; }), long = Math.max(...w.map(x => x.L));
      if (Math.hypot(b.cx - c[0], b.cy - c[1]) < 700) b.front = w.filter(x => x.L >= long * 0.55).map(x => ({ i: x.i, d: far(x.m) })).sort((x, y) => x.d - y.d)[0]?.i;
      if (/^commonwealth hall$/i.test(b.name || '')) { const e = w.filter(x => x.L > long * 0.3 && x.m[0] > b.cx && Math.abs(b.outer[x.i][0] - b.outer[(x.i + 1) % b.outer.length][0]) < x.L * 0.4).sort((x, y) => y.L - x.L)[0]; if (e) b.front = e.i; } } // it looks down the avenue, to the east
  }
  /** Buildings, roads and places around the map centre, for the walking view. */
  function world(): World {
    if (!signs) { signs = new SignAtlas(); setSignPainter(signs.get); setHeroSigns(signs.get); }
    clearAll(); setOrigin();
    const list = readBuildings(); for (const b of list) classify(b); const found = assign(list);
    const roads = readRoads(800);
    faceRoads(list, roads, [0, 0]);
    // The gatehouses that stand forward of a front are solid too.
    for (const b of [...list]) { if (b.front === undefined || b.hero || landmarkFor(b.name) || !gatehouse(99, b.levels, b.area, b.name)) continue; const p = b.outer[b.front], q = b.outer[(b.front + 1) % b.outer.length], L = Math.hypot(q[0] - p[0], q[1] - p[1]), g = gatehouse(L, b.levels, b.area, b.name); if (!g) continue;
      const u: P2 = [(q[0] - p[0]) / L, (q[1] - p[1]) / L], n: P2 = [u[1], -u[0]], P = (s: number, d: number): P2 => [p[0] + u[0] * (L / 2 + s) + n[0] * d, p[1] + u[1] * (L / 2 + s) + n[1] * d], m = P(0, g.out / 2); list.push({ key: `porch:${b.key}`, outer: [P(-g.half, g.out), P(g.half, g.out), P(g.half, -0.2), P(-g.half, -0.2)], holes: [], cx: m[0], cy: m[1], r: g.half + 1, area: g.half * 2 * g.out, levels: 1, kind: 'generic', seed: 1, hidden: true }); }
    const areas = readAreas(), sp = localPlaces().find(p => /sports stadium/i.test(p.name)), stadium = findStadium(areas, sp && [sp.x, sp.y]);
    if (stadium) { for (let i = list.length - 1; i >= 0; i--) if (inStadium(stadium, list[i].cx, list[i].cy)) list.splice(i, 1);
      stands(stadium).forEach((outer, i) => { const cx = outer.reduce((a, p) => a + p[0], 0) / 4, cy = outer.reduce((a, p) => a + p[1], 0) / 4; list.push({ key: `stand:${i}`, outer, holes: [], cx, cy, r: 20, area: 200, levels: 2, kind: 'generic', seed: 1, hidden: true }); }); }
    return { buildings: list, roads, areas, stadium, found, toLocal, detail: detailMesh, signs: () => signs!.canvas,
      places: localPlaces(),
      directory: places.filter(p => !between.has(p.id) || !places.some(o => o.id !== p.id && o.name === p.name)).sort((a, b) => a.name.localeCompare(b.name)) };
  }

  return {
    attach, detach, pick, world,
    pause(on: boolean) { paused = on; if (!on) { lastKey = ''; clearAll(); if (active) { setOrigin(); schedule(); } } }, refresh: () => { lastKey = ''; schedule(); },
    setPlaces(p: ArchPlace[]) { places = p; lastKey = ''; schedule(); },
    setSelected(id: string | null) { selected = id; if (active) map.triggerRepaint(); },
    destroy() { detach(true); clearAll(); },
    stats: () => ({ buildings: buildings.size, detailed: [...buildings.values()].filter(b => b.detail).length, verts: scenes().reduce((a, s) => a + s.count, 0) }),
  };
}
export type Arch = ReturnType<typeof createArch>;
