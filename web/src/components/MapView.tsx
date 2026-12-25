import React, { useEffect, useRef, useState } from 'react';
import { ARCH3D, PREVIEW, CAMPUS, CAMPUS_BOUNDS, CAMPUS_CENTER, CAMPUS_ZOOM, CONFIG, MAX_BOUNDS, SITES } from '../config';
import { useStore } from '../store';
import { resolvedMapStyle } from '../theme';
import { iconSvgString } from './Icon';
import type { LatLng } from '../lib/geo';
import { STALE_SEC, ageSec, vehicleLabel } from '../lib/shuttle';
import type { Arch } from '../lib/arch/layer';

declare const maplibregl: any; // MapLibre GL JS, loaded from CDN in index.html

export interface MapApi {
  flyTo: (p: LatLng, z?: number) => void; fitRoute: () => void; home: () => void;
  /** Google-Maps-style follow camera: centre on the user, heading-up, tilted. */
  navCamera: (p: LatLng, bearing: number, opts?: { zoom?: number; pitch?: number }) => void;
  /** Grey out the part of the route already walked. */
  setRouteProgress: (done: LatLng[] | null) => void;
  /** Called when the user drags/rotates the map themselves (to pause following). */
  onUserMove: (cb: (() => void) | null) => void;
  /** Someone else's shared live position ("Walk with me") and where they're heading. */
  setFollow: (who: { lat: number; lng: number; heading: number | null; name: string } | null, dest: { lat: number; lng: number } | null) => void;
  toggle3d: () => boolean; resetNorth: () => void; bearing: () => number; pitch: () => number;
  /** Keep the tracked shuttle centred again after the rider moved the map. */
  followBus: () => void;
}

const CAT_COLORS: Record<string, string> = {
  academic: '#2563eb', lecture_hall: '#7c3aed', library: '#0d9488', administration: '#475569', hall: '#ea580c',
  student_services: '#db2777', health: '#dc2626', sports: '#16a34a', food: '#ca8a04', worship: '#9333ea',
  bank: '#0891b2', transport: '#0284c7', other: '#64748b',
};
const FONT = ['Noto Sans Regular'];
const satelliteStyle = () => ({
  version: 8,
  glyphs: 'https://tiles.openfreemap.org/fonts/{fontstack}/{range}.pbf',
  sources: { sat: { type: 'raster', tiles: [CONFIG.SATELLITE_TILES], tileSize: 256, maxzoom: 19, attribution: CONFIG.SATELLITE_ATTRIBUTION } },
  layers: [{ id: 'sat', type: 'raster', source: 'sat' }],
});
const styleFor = (s: string) => (s === 'satellite' ? satelliteStyle() : s === 'dark' ? CONFIG.STYLE_DARK : CONFIG.STYLE_STREETS);

/** Accuracy ring as a polygon (metres → degrees). */
function circle([lat, lng]: LatLng, r: number) {
  const pts: number[][] = []; const dLat = r / 111320; const dLng = r / (111320 * Math.cos((lat * Math.PI) / 180));
  for (let i = 0; i <= 48; i++) { const a = (i / 48) * 2 * Math.PI; pts.push([lng + dLng * Math.cos(a), lat + dLat * Math.sin(a)]); }
  return { type: 'Feature', geometry: { type: 'Polygon', coordinates: [pts] }, properties: {} };
}

export function MapView({ visible, apiRef, filter, site }: { visible: boolean; apiRef: React.MutableRefObject<MapApi | null>; filter: string | null; site?: string }) {
  const s = useStore();
  const { locations, selectedId, select, geo, route, navigating, pickingOrigin, setPickingOrigin, origin, setOrigin, destId, byId, prefs, shuttles, shuttleRoutes, showShuttles, shuttleStops, shuttleTrail, trackedBus, setTrackedBus } = s;
  const followBusRef = useRef(true);
  const arch = useRef<Arch | null>(null);
  const [archReady, setArchReady] = useState(0);
  const [archFailed, setArchFailed] = useState(false);
  const [opening, setOpening] = useState(false), [walkError, setWalkError] = useState(false);
  // Fetch the walk's code while the map is being looked at, so the button answers at once.
  useEffect(() => { if (!archReady) return; const t = setTimeout(() => { void import('../lib/arch/walk').catch(() => { /* tried again on tap */ }); }, 1500); return () => clearTimeout(t); }, [archReady]);
  const walking = useRef<{ stop: () => void } | null>(null);
  useEffect(() => () => walking.current?.stop(), []);
  /** Game-style walk through the campus (test copy). Starts at the selected place, else where the map is. */
  const openWalk = async () => {
    const m = map.current, a = arch.current; if (!m || !a || walking.current) return;
    setOpening(true); let mod: typeof import('../lib/arch/walk'); try { mod = await import('../lib/arch/walk'); } catch { setOpening(false); setWalkError(true); return; } setOpening(false); setWalkError(false); if (walking.current) return;
    const back = { center: m.getCenter(), zoom: m.getZoom(), bearing: m.getBearing(), pitch: m.getPitch() };
    const sel = selectedId && selectedId !== 'pin' ? byId.get(selectedId) : null;
    a.pause(true);
    walking.current = mod.startWalk({
      destination: sel ? { id: sel.id, name: sel.name, lat: sel.lat, lng: sel.lng } : null,
      // Move the hidden map there so its tiles (building outlines and roads) load, then read them.
      load: to => new Promise((resolve, reject) => {
        let done = false;
        const read = () => { if (done) return; done = true; clearTimeout(limit); try { resolve(a.world()); } catch (e) { reject(e); } };
        const limit = setTimeout(read, 9000), t0 = Date.now();
        const c = to ? { lng: to.lng, lat: to.lat } : m.getZoom() < 15 ? { lng: CAMPUS_CENTER[0], lat: CAMPUS_CENTER[1] } : m.getCenter();
        m.jumpTo({ center: c, zoom: 16.5, pitch: 0, bearing: 0 });
        m.once('idle', read); m.triggerRepaint();
        // Go as soon as the buildings here have arrived; labels and icons may still be loading.
        m.once('render', () => { const look = () => { if (done) return; const src = m.getSource('openmaptiles'); if (src && Date.now() - t0 > 250 && m.isSourceLoaded('openmaptiles') && m.querySourceFeatures('openmaptiles', { sourceLayer: 'building' }).length) return read(); setTimeout(look, 120); }; setTimeout(look, 120); });
      }),
      onExit: () => { walking.current = null; a.pause(false); m.jumpTo(back); },
    });
  };
  const el = useRef<HTMLDivElement>(null);
  const map = useRef<any>(null);
  const markers = useRef<{ sel?: any; me?: any; origin?: any; friend?: any; friendDest?: any; shuttles: Map<string, any> }>({ shuttles: new Map() });
  const [ready, setReady] = useState(0);              // bumps after every style load so layers get re-added
  const [failed, setFailed] = useState<string | null>(null);
  const styleName = resolvedMapStyle(prefs);
  const routeCoords = useRef<number[][]>([]);
  // Bounds of the directory's places: "Back to campus" frames the real campus once places exist. Campuses whose
  // centre isn't confirmed (centerApproximate) start framed on the town and re-frame to the places when they load.
  const dirBounds = useRef<[[number, number], [number, number]] | null>(null);
  const fittedOnce = useRef(false);
  useEffect(() => {
    const pts = locations.filter(l => l.id !== 'pin');
    if (pts.length < 3) { dirBounds.current = null; return; }
    const lngs = pts.map(l => l.lng).sort((a, b) => a - b), lats = pts.map(l => l.lat).sort((a, b) => a - b);
    const q = (a: number[], p: number) => a[Math.min(a.length - 1, Math.max(0, Math.round(p * (a.length - 1))))];
    dirBounds.current = [[q(lngs, 0.02), q(lats, 0.02)], [q(lngs, 0.98), q(lats, 0.98)]]; // trim outliers
    if ((CAMPUS as any).centerApproximate && !fittedOnce.current && map.current) { fittedOnce.current = true; map.current.fitBounds(dirBounds.current, { padding: 40, maxZoom: 17, duration: 0 }); }
  }, [locations, ready]);
  const latest = useRef({ pickingOrigin, select, setOrigin, setPickingOrigin, setPin: s.setPin, navigating, setTrackedBus, shuttles });
  latest.current = { pickingOrigin, select, setOrigin, setPickingOrigin, setPin: s.setPin, navigating, setTrackedBus, shuttles };

  // ── Create once ──
  useEffect(() => {
    if (typeof maplibregl === 'undefined') { setFailed('The map library could not be loaded. Check your connection and reload.'); return; }
    const m = new maplibregl.Map({
      container: el.current, style: styleFor(styleName), center: CAMPUS_CENTER, zoom: CAMPUS_ZOOM, maxBounds: MAX_BOUNDS,
      minZoom: 12, maxZoom: 19.5, pitch: prefs.buildings3d ? 45 : 0, attributionControl: { compact: true, ...(ARCH3D ? { customAttribution: '3D buildings and trees are illustrative' } : {}) }, dragRotate: true, touchPitch: true,
      fadeDuration: prefs.reduceMotion ? 0 : 300,
    });
    m.touchZoomRotate.enableRotation();
    m.on('style.load', () => setReady(n => n + 1));
    m.on('error', (e: any) => { if (/style|Failed to fetch/i.test(String(e?.error?.message || ''))) setFailed('Map data is not loading. You may be offline — saved info still works.'); });
    m.on('data', () => setFailed(null));
    m.on('click', (e: any) => {
      const L = latest.current;
      if (L.pickingOrigin) { L.setOrigin({ kind: 'point', pos: [e.lngLat.lat, e.lngLat.lng] }); L.setPickingOrigin(false); return; }
      const f = m.queryRenderedFeatures(e.point, { layers: ['ug-places', 'ug-places-label'].filter(id => m.getLayer(id)) })[0];
      if (f) { L.select(f.properties.id); return; }
      const hit = arch.current?.pick(e.lngLat); if (hit && !L.navigating) L.select(hit);
    });
    // Long-press (touch) or right-click drops a pin you can get walking directions to.
    const dropPin = (ll: any) => { const L = latest.current; if (L.navigating || L.pickingOrigin) return; L.setPin([ll.lat, ll.lng]); L.select('pin'); navigator.vibrate?.(30); };
    m.on('contextmenu', (e: any) => dropPin(e.lngLat));
    let press: any = null; let startPt: any = null;
    m.on('touchstart', (e: any) => { clearTimeout(press); if (e.originalEvent?.touches?.length !== 1) return; startPt = e.point; const ll = e.lngLat; press = setTimeout(() => dropPin(ll), 550); });
    m.on('touchmove', (e: any) => { if (startPt && Math.hypot(e.point.x - startPt.x, e.point.y - startPt.y) > 10) clearTimeout(press); });
    m.on('touchend', () => clearTimeout(press)); m.on('touchcancel', () => clearTimeout(press)); m.on('movestart', (e: any) => { if (e?.originalEvent) clearTimeout(press); });
    m.on('mouseenter', 'ug-places', () => { m.getCanvas().style.cursor = 'pointer'; });
    m.on('mouseleave', 'ug-places', () => { m.getCanvas().style.cursor = ''; });
    const userMove = { cb: null as null | (() => void) };
    const manual = (e: any) => { if (e?.originalEvent) userMove.cb?.(); };
    m.on('dragstart', manual); m.on('rotatestart', manual); m.on('pitchstart', manual); m.on('zoomstart', manual);
    m.on('dragstart', (e: any) => { if (e?.originalEvent) followBusRef.current = false; });
    // Bus heading arrows point at true north on the map, so they turn when the map rotates.
    m.on('rotate', () => { for (const mk of markers.current.shuttles.values()) mk.__setHeading?.(); });
    map.current = m;
    apiRef.current = {
      navCamera: (p, b, o = {}) => {
        const h = m.getContainer().clientHeight;
        m.easeTo({ center: [p[1], p[0]], bearing: b, pitch: o.pitch ?? (prefs.buildings3d ? 60 : 45), zoom: o.zoom ?? 18.3,
          padding: { top: Math.round(h * 0.42), bottom: 0, left: 0, right: 0 }, duration: prefs.reduceMotion ? 0 : 950, easing: (t: number) => t });
        const me = markers.current.me; if (me) { me.setRotation(b); me.getElement().classList.add('has-heading'); }
      },
      setRouteProgress: done => { const src = m.getSource('ug-route-done'); src?.setData(done && done.length > 1 ? { type: 'Feature', geometry: { type: 'LineString', coordinates: done.map(([la, ln]) => [ln, la]) }, properties: {} } : { type: 'FeatureCollection', features: [] }); },
      onUserMove: cb => { userMove.cb = cb; },
      setFollow: (who, dest) => {
        const mk = markers.current;
        if (!who) { mk.friend?.remove(); mk.friend = undefined; } else {
          if (!mk.friend) { const d = document.createElement('div'); d.className = 'me friend has-heading'; d.innerHTML = '<i class="me-cone"></i><i class="me-dot"></i><span class="friend-name"></span>'; mk.friend = new maplibregl.Marker({ element: d, rotationAlignment: 'map' }).setLngLat([who.lng, who.lat]).addTo(m); }
          mk.friend.setLngLat([who.lng, who.lat]); mk.friend.getElement().querySelector('.friend-name').textContent = who.name;
          mk.friend.getElement().classList.toggle('has-heading', who.heading !== null); if (who.heading !== null) mk.friend.setRotation(who.heading);
        }
        if (!dest) { mk.friendDest?.remove(); mk.friendDest = undefined; } else if (!mk.friendDest) {
          const d = document.createElement('div'); d.className = 'pin-sel'; d.innerHTML = iconSvgString('arrive'); mk.friendDest = new maplibregl.Marker({ element: d, anchor: 'bottom' }).setLngLat([dest.lng, dest.lat]).addTo(m);
        }
      },
      flyTo: (p, z = 17.5) => m.flyTo({ center: [p[1], p[0]], zoom: Math.max(m.getZoom(), z), duration: prefs.reduceMotion ? 0 : 900, essential: true }),
      fitRoute: () => { m.setPadding({ top: 0, bottom: 0, left: 0, right: 0 }); const c = routeCoords.current; if (c.length) { const b = c.reduce((bb: any, p: any) => bb.extend(p), new maplibregl.LngLatBounds(c[0], c[0])); m.fitBounds(b, { padding: { top: 170, bottom: 320, left: 50, right: 50 }, maxZoom: 18, bearing: 0, pitch: 0, duration: 800 }); } },
      home: () => m.setPadding({ top: 0, bottom: 0, left: 0, right: 0 }) && m.fitBounds(dirBounds.current || CAMPUS_BOUNDS, { padding: 40, maxZoom: 17, duration: 800 }),
      toggle3d: () => { const on = m.getPitch() < 10; m.easeTo({ pitch: on ? 55 : 0, duration: 600 }); return on; },
      resetNorth: () => m.easeTo({ bearing: 0, pitch: 0, duration: 500 }),
      bearing: () => m.getBearing(), pitch: () => m.getPitch(),
      followBus: () => { followBusRef.current = true; const mk = [...markers.current.shuttles.entries()].find(([id]) => id === trackedRef.current)?.[1]; if (mk) m.easeTo({ center: mk.__target, zoom: Math.max(m.getZoom(), 16.5), duration: prefs.reduceMotion ? 0 : 700 }); },
    };
    if (ARCH3D) import('../lib/arch/layer').then(mod => {
      if (map.current !== m) return;
      arch.current = mod.createArch(m, { onError: e => { console.warn('3D buildings unavailable', e); setArchFailed(true); } });
      setArchReady(n => n + 1);
    }).catch(() => setArchFailed(true));
    return () => { arch.current?.destroy(); arch.current = null; m.remove(); map.current = null; };
  }, []);

  // ── Switch basemap when the preference changes ──
  const lastStyle = useRef(styleName);
  useEffect(() => { if (map.current && lastStyle.current !== styleName) { lastStyle.current = styleName; arch.current?.detach(); map.current.setStyle(styleFor(styleName)); } }, [styleName]);
  useEffect(() => { if (visible && map.current) setTimeout(() => map.current?.resize(), 60); }, [visible]);
  useEffect(() => { if (map.current) map.current.getCanvas().style.cursor = pickingOrigin ? 'crosshair' : ''; }, [pickingOrigin]);

  // ── App layers (re-added after each style load) ──
  useEffect(() => {
    const m = map.current; if (!m || !ready) return;
    // 3D buildings for styles that lack them (dark); liberty ships its own "building-3d".
    if (styleName === 'dark' && !m.getLayer('ug-buildings-3d') && m.getSource('openmaptiles')) {
      m.addLayer({ id: 'ug-buildings-3d', type: 'fill-extrusion', source: 'openmaptiles', 'source-layer': 'building', minzoom: 15,
        paint: { 'fill-extrusion-color': '#2a3346', 'fill-extrusion-height': ['coalesce', ['get', 'render_height'], 6], 'fill-extrusion-base': ['coalesce', ['get', 'render_min_height'], 0], 'fill-extrusion-opacity': 0.75 } });
    }
    const add = (id: string, src: any) => { if (!m.getSource(id)) m.addSource(id, src); };
    add('ug-places', { type: 'geojson', data: { type: 'FeatureCollection', features: [] } });
    add('ug-route', { type: 'geojson', data: { type: 'FeatureCollection', features: [] } });
    add('ug-route-done', { type: 'geojson', data: { type: 'FeatureCollection', features: [] } });
    add('ug-acc', { type: 'geojson', data: { type: 'FeatureCollection', features: [] } });
    const dark = styleName !== 'streets';
    if (!m.getLayer('ug-acc')) m.addLayer({ id: 'ug-acc', type: 'fill', source: 'ug-acc', paint: { 'fill-color': '#3b82f6', 'fill-opacity': 0.12 } });
    if (!m.getLayer('ug-route-casing')) m.addLayer({ id: 'ug-route-casing', type: 'line', source: 'ug-route', layout: { 'line-join': 'round', 'line-cap': 'round' }, paint: { 'line-color': dark ? '#0b1220' : '#ffffff', 'line-width': ['interpolate', ['linear'], ['zoom'], 14, 7, 19, 16] } });
    if (!m.getLayer('ug-route')) m.addLayer({ id: 'ug-route', type: 'line', source: 'ug-route', layout: { 'line-join': 'round', 'line-cap': 'round' }, paint: { 'line-color': ['get', 'color'], 'line-width': ['interpolate', ['linear'], ['zoom'], 14, 4, 19, 10] } });
    if (!m.getLayer('ug-route-done')) m.addLayer({ id: 'ug-route-done', type: 'line', source: 'ug-route-done', layout: { 'line-join': 'round', 'line-cap': 'round' }, paint: { 'line-color': dark ? '#5b6475' : '#9aa3b2', 'line-width': ['interpolate', ['linear'], ['zoom'], 14, 4, 19, 10] } });
    if (!m.getLayer('ug-route-arrows')) m.addLayer({ id: 'ug-route-arrows', type: 'symbol', source: 'ug-route', minzoom: 16, layout: { 'symbol-placement': 'line', 'symbol-spacing': 60, 'text-field': '›', 'text-font': FONT, 'text-size': 22, 'text-keep-upright': false, 'text-allow-overlap': true, 'text-offset': [0, -0.12] }, paint: { 'text-color': '#ffffff', 'text-opacity': 0.9 } });
    add('ug-shuttle-trail', { type: 'geojson', data: { type: 'FeatureCollection', features: [] } });
    add('ug-shuttle-stops', { type: 'geojson', data: { type: 'FeatureCollection', features: [] } });
    if (!m.getLayer('ug-shuttle-trail')) m.addLayer({ id: 'ug-shuttle-trail', type: 'line', source: 'ug-shuttle-trail', layout: { 'line-join': 'round', 'line-cap': 'round' },
      paint: { 'line-color': ['get', 'color'], 'line-width': ['interpolate', ['linear'], ['zoom'], 14, 2.5, 19, 7], 'line-opacity': 0.55, 'line-dasharray': [1.2, 1.6] } });
    if (!m.getLayer('ug-shuttle-stops')) m.addLayer({ id: 'ug-shuttle-stops', type: 'circle', source: 'ug-shuttle-stops', minzoom: 13.5,
      paint: { 'circle-radius': ['interpolate', ['linear'], ['zoom'], 14, 3.5, 18, 7], 'circle-color': dark ? '#0b1220' : '#ffffff', 'circle-stroke-color': ['get', 'color'], 'circle-stroke-width': ['interpolate', ['linear'], ['zoom'], 14, 2, 18, 3.5] } });
    if (!m.getLayer('ug-shuttle-stops-label')) m.addLayer({ id: 'ug-shuttle-stops-label', type: 'symbol', source: 'ug-shuttle-stops', minzoom: 15.8, layout: {
      'text-field': ['get', 'name'], 'text-font': FONT, 'text-size': 11, 'text-offset': [0, 1], 'text-anchor': 'top', 'text-max-width': 8, 'text-optional': true },
      paint: { 'text-color': ['get', 'color'], 'text-halo-color': dark ? '#0b1220' : '#ffffff', 'text-halo-width': 1.4 } });
    if (!m.getLayer('ug-places')) m.addLayer({ id: 'ug-places', type: 'circle', source: 'ug-places', paint: {
      'circle-radius': ['interpolate', ['linear'], ['zoom'], 13, 3, 16, 6, 19, 10], 'circle-color': ['get', 'color'],
      'circle-stroke-color': dark ? '#0b1220' : '#ffffff', 'circle-stroke-width': 2, 'circle-opacity': ['case', ['get', 'verified'], 1, 0.85] } });
    if (!m.getLayer('ug-places-label')) m.addLayer({ id: 'ug-places-label', type: 'symbol', source: 'ug-places', minzoom: 16.2, layout: {
      'text-field': ['get', 'name'], 'text-font': FONT, 'text-size': 12, 'text-offset': [0, 1.1], 'text-anchor': 'top', 'text-max-width': 9, 'text-optional': true },
      paint: { 'text-color': dark ? '#e5e7eb' : '#1f2937', 'text-halo-color': dark ? '#0b1220' : '#ffffff', 'text-halo-width': 1.4 } });
  }, [ready]);

  // ── Architectural 3D buildings (test copy) ──
  useEffect(() => {
    const a = arch.current; if (!a || !ready) return;
    if (prefs.buildings3d) a.attach(styleName); else a.detach();
  }, [ready, archReady, prefs.buildings3d]);
  useEffect(() => { arch.current?.setPlaces(locations.filter(l => l.id !== 'pin')); }, [locations, archReady]);
  useEffect(() => { arch.current?.setSelected(navigating ? destId : selectedId); }, [selectedId, destId, navigating, archReady]);

  // ── Data → sources ──
  useEffect(() => {
    const m = map.current; const src = m?.getSource('ug-places'); if (!src) return;
    const shown = navigating ? locations.filter(l => l.id === destId) : locations.filter(l => (SITES.length < 2 || !site || (l.site || 'main') === site || l.id === selectedId) && (!filter || l.category === filter || l.id === selectedId));
    src.setData({ type: 'FeatureCollection', features: shown.map(l => ({ type: 'Feature', geometry: { type: 'Point', coordinates: [l.lng, l.lat] },
      properties: { id: l.id, name: l.name, color: CAT_COLORS[l.category] || CAT_COLORS.other, verified: l.verification === 'verified' } })) });
  }, [locations, filter, site, navigating, destId, selectedId, ready]);

  useEffect(() => {
    const m = map.current; const src = m?.getSource('ug-route'); if (!src) return;
    const accent = getComputedStyle(document.documentElement).getPropertyValue('--accent').trim() || '#1d4ed8';
    routeCoords.current = route ? route.coordinates.map(([la, ln]) => [ln, la]) : [];
    src.setData(route ? { type: 'Feature', geometry: { type: 'LineString', coordinates: routeCoords.current }, properties: { color: accent } } : { type: 'FeatureCollection', features: [] });
    if (route && !navigating) apiRef.current?.fitRoute();
    if (!route) apiRef.current?.setRouteProgress(null);
  }, [route, ready, prefs.accent]);

  // ── Selected place pin ──
  useEffect(() => {
    const m = map.current; if (!m) return;
    markers.current.sel?.remove(); markers.current.sel = undefined;
    const id = navigating ? destId : selectedId; const l = id ? byId.get(id) : null;
    if (!l) return;
    const cat = s.categories.find(c => c.slug === l.category);
    const div = document.createElement('div'); div.className = 'pin-sel'; div.innerHTML = iconSvgString(cat?.icon || 'pin'); div.style.setProperty('--pin', CAT_COLORS[l.category] || CAT_COLORS.other);
    markers.current.sel = new maplibregl.Marker({ element: div, anchor: 'bottom' }).setLngLat([l.lng, l.lat]).addTo(m);
    if (!navigating) m.flyTo({ center: [l.lng, l.lat], zoom: Math.max(m.getZoom(), 17.2), offset: [0, -80], duration: prefs.reduceMotion ? 0 : 700 });
  }, [selectedId, destId, navigating, byId]);

  // ── User location (real device fixes only) ──
  useEffect(() => {
    const m = map.current; if (!m) return;
    if (geo.status !== 'ok') { markers.current.me?.remove(); markers.current.me = undefined; m.getSource('ug-acc')?.setData({ type: 'FeatureCollection', features: [] }); return; }
    const stale = Date.now() - geo.at > 30000;
    if (!markers.current.me) { const d = document.createElement('div'); d.className = 'me'; d.innerHTML = '<i class="me-cone"></i><i class="me-dot"></i>'; markers.current.me = new maplibregl.Marker({ element: d, rotationAlignment: 'map' }).setLngLat([geo.pos[1], geo.pos[0]]).addTo(m); }
    const me = markers.current.me; me.setLngLat([geo.pos[1], geo.pos[0]]);
    me.getElement().classList.toggle('stale', stale);
    me.getElement().classList.toggle('has-heading', geo.heading !== null && !Number.isNaN(geo.heading));
    if (geo.heading !== null) me.setRotation(geo.heading);
    m.getSource('ug-acc')?.setData(circle(geo.pos, Math.min(geo.accuracy, 300)));
  }, [geo, navigating, ready]);

  // ── Picked start point ──
  useEffect(() => {
    const m = map.current; if (!m) return;
    markers.current.origin?.remove(); markers.current.origin = undefined;
    if (origin.kind === 'point') { const d = document.createElement('div'); d.className = 'origin-dot'; markers.current.origin = new maplibregl.Marker({ element: d }).setLngLat([origin.pos[1], origin.pos[0]]).addTo(m); }
  }, [origin]);

  // ── Live shuttles: real reported positions only. Markers glide between fixes, point the way the bus is heading,
  //    and fade when the vehicle stops reporting. Tapping one tracks it. ──
  const trackedRef = useRef<string | null>(null);
  useEffect(() => { trackedRef.current = trackedBus; followBusRef.current = true; }, [trackedBus]);
  const routeColor = (id: string | null) => shuttleRoutes.find(r => r.id === id)?.color || '#0ea5e9';
  useEffect(() => {
    const m = map.current; if (!m) return;
    const live = markers.current.shuttles; const seen = new Set<string>(); const now = Date.now();
    if (showShuttles) for (const p of shuttles) {
      seen.add(p.vehicle_id);
      let mk = live.get(p.vehicle_id);
      if (!mk) {
        const d = document.createElement('button'); d.type = 'button'; d.className = 'bus';
        d.innerHTML = `<i class="bus-dir"></i><span class="bus-body">${iconSvgString('bus')}</span><span class="bus-tag"></span>`;
        d.addEventListener('click', ev => { ev.stopPropagation(); latest.current.select(null); latest.current.setTrackedBus(p.vehicle_id); });
        mk = new maplibregl.Marker({ element: d }).setLngLat([p.lng, p.lat]).addTo(m);
        mk.__target = [p.lng, p.lat]; mk.__heading = null;
        mk.__setHeading = () => { const h = mk.__heading; const el2 = mk.getElement(); el2.classList.toggle('has-dir', h !== null); if (h !== null) el2.style.setProperty('--hd', `${h - m.getBearing()}deg`); };
        live.set(p.vehicle_id, mk);
      }
      const el2 = mk.getElement() as HTMLElement;
      const label = vehicleLabel(p); const routeName = shuttleRoutes.find(r => r.id === p.route_id)?.name;
      el2.style.setProperty('--bus', routeColor(p.route_id));
      el2.querySelector('.bus-tag')!.textContent = label;
      el2.setAttribute('aria-label', `${label}${routeName ? `, ${routeName}` : ''}. Tap to track.`);
      el2.classList.toggle('stale', ageSec(p, now) > STALE_SEC);
      el2.classList.toggle('tracked', trackedBus === p.vehicle_id);
      mk.__heading = p.heading !== null && p.heading !== undefined && (p.speed_mps ?? 1) >= 1 ? p.heading : mk.__heading;
      mk.__setHeading();
      // Glide from where the marker is to the new fix (skipped with reduced motion or after a long gap).
      const from = mk.getLngLat(); const to: [number, number] = [p.lng, p.lat]; mk.__target = to;
      cancelAnimationFrame(mk.__raf);
      const jump = Math.hypot(to[0] - from.lng, to[1] - from.lat) > 0.01;
      if (prefs.reduceMotion || jump || document.visibilityState !== 'visible') mk.setLngLat(to);
      else {
        const t0 = performance.now(); const dur = 1800;
        const step = (t: number) => { const k = Math.min(1, (t - t0) / dur); const e = k * (2 - k);
          mk.setLngLat([from.lng + (to[0] - from.lng) * e, from.lat + (to[1] - from.lat) * e]); if (k < 1) mk.__raf = requestAnimationFrame(step); };
        mk.__raf = requestAnimationFrame(step);
      }
      if (trackedBus === p.vehicle_id && followBusRef.current && !navigating)
        m.easeTo({ center: to, zoom: Math.max(m.getZoom(), 16.5), duration: prefs.reduceMotion ? 0 : 1200 });
    }
    for (const [id, mk] of live) if (!seen.has(id)) { cancelAnimationFrame(mk.__raf); mk.remove(); live.delete(id); }
  }, [shuttles, showShuttles, shuttleRoutes, trackedBus]);

  // ── Shuttle stops and the last few minutes of each bus's real GPS trail ──
  useEffect(() => {
    const m = map.current; if (!m) return;
    const stopsSrc = m.getSource('ug-shuttle-stops'); const trailSrc = m.getSource('ug-shuttle-trail'); if (!stopsSrc || !trailSrc) return;
    const active = new Set(shuttleRoutes.map(r => r.id));
    stopsSrc.setData({ type: 'FeatureCollection', features: showShuttles ? shuttleStops.filter(st => active.has(st.route_id)).map(st => ({ type: 'Feature',
      geometry: { type: 'Point', coordinates: [st.lng, st.lat] }, properties: { name: st.name, color: routeColor(st.route_id) } })) : [] });
    const byBus = new Map<string, number[][]>();
    for (const t of shuttleTrail) { const a = byBus.get(t.vehicle_id) || []; a.push([t.lng, t.lat]); byBus.set(t.vehicle_id, a); }
    const feats: any[] = [];
    if (showShuttles) for (const [id, coords] of byBus) {
      const p = shuttles.find(x => x.vehicle_id === id); if (!p || coords.length < 2) continue;
      feats.push({ type: 'Feature', geometry: { type: 'LineString', coordinates: coords }, properties: { color: routeColor(p.route_id) } });
    }
    trailSrc.setData({ type: 'FeatureCollection', features: feats });
  }, [shuttleStops, shuttleTrail, shuttles, shuttleRoutes, showShuttles, ready]);

  return (
    <div className="map-wrap" style={{ display: visible ? undefined : 'none' }} aria-hidden={!visible}>
      <div ref={el} className="map" role="application" aria-label="Campus map. Use the search box to find places." />
      {failed && <div className="map-banner" role="alert">{failed}</div>}
      {archReady > 0 && !navigating && <button type="button" className="walk-btn" onClick={() => void openWalk()}>{opening ? 'Opening…' : walkError ? 'No connection. Tap to try again' : 'Walk the campus'}</button>}
      {PREVIEW && <div className="test-tag">{archFailed ? 'Test copy · new buildings failed to load' : 'Test copy · new 3D buildings'}</div>}
    </div>
  );
}
