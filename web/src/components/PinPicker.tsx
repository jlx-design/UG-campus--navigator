import React, { useEffect, useRef, useState } from 'react';
import { CAMPUS_CENTER, CAMPUS_ZOOM, CONFIG, MAX_BOUNDS } from '../config';
import { Icon } from './Icon';

declare const maplibregl: any; // MapLibre GL JS, loaded from CDN in index.html

/** Drop a pin on the map instead of typing coordinates: tap where the place is, drag the pin to fine-tune. */
export function PinPicker({ lat, lng, onChange, color = '#2563eb' }: { lat?: number | null; lng?: number | null; onChange: (lat: number, lng: number) => void; color?: string }) {
  const el = useRef<HTMLDivElement>(null);
  const map = useRef<any>(null); const pin = useRef<any>(null);
  const cb = useRef(onChange); cb.current = onChange;
  const has = Number.isFinite(lat) && Number.isFinite(lng) && lat !== null && lng !== null && (lat !== 0 || lng !== 0);
  const [sat, setSat] = useState(false);
  const [gps, setGps] = useState('');
  const [fail, setFail] = useState('');

  const place = (la: number, ln: number, pan = false) => {
    const m = map.current; if (!m) return;
    if (!pin.current) {
      const d = document.createElement('div');
      d.style.cssText = `width:30px;height:30px;border-radius:50% 50% 50% 0;transform:rotate(-45deg);background:${color};border:3px solid #fff;box-shadow:0 3px 10px rgb(0 0 0 / .4);cursor:grab`;
      pin.current = new maplibregl.Marker({ element: d, draggable: true, anchor: 'bottom', offset: [0, 4] }).setLngLat([ln, la]).addTo(m);
      pin.current.on('dragend', () => { const p = pin.current.getLngLat(); cb.current(+p.lat.toFixed(6), +p.lng.toFixed(6)); });
    } else pin.current.setLngLat([ln, la]);
    if (pan) m.easeTo({ center: [ln, la], zoom: Math.max(m.getZoom(), 18) });
  };

  useEffect(() => {
    if (!el.current || typeof maplibregl === 'undefined') { setFail('The map could not load. Check your connection and try again.'); return; }
    const c: [number, number] = has ? [lng as number, lat as number] : [CAMPUS_CENTER[1], CAMPUS_CENTER[0]];
    const m = new maplibregl.Map({ container: el.current, style: CONFIG.STYLE_STREETS, center: c, zoom: has ? 18 : Math.max(CAMPUS_ZOOM, 16), maxBounds: MAX_BOUNDS ? [[MAX_BOUNDS[0][1], MAX_BOUNDS[0][0]], [MAX_BOUNDS[1][1], MAX_BOUNDS[1][0]]] : undefined, attributionControl: { compact: true } });
    map.current = m;
    m.addControl(new maplibregl.NavigationControl({ showCompass: false }), 'top-right');
    m.on('click', (e: any) => { const la = +e.lngLat.lat.toFixed(6), ln = +e.lngLat.lng.toFixed(6); place(la, ln); cb.current(la, ln); });
    m.on('load', () => { if (has) place(lat as number, lng as number); });
    return () => { m.remove(); map.current = null; pin.current = null; };
  }, []); // eslint-disable-line

  useEffect(() => {
    const m = map.current; if (!m) return;
    m.setStyle(sat ? { version: 8, glyphs: 'https://tiles.openfreemap.org/fonts/{fontstack}/{range}.pbf', sources: { sat: { type: 'raster', tiles: [CONFIG.SATELLITE_TILES], tileSize: 256, maxzoom: 19, attribution: CONFIG.SATELLITE_ATTRIBUTION } }, layers: [{ id: 'sat', type: 'raster', source: 'sat' }] } : CONFIG.STYLE_STREETS);
  }, [sat]);

  const here = () => {
    if (!navigator.geolocation) { setGps('This phone cannot share its location.'); return; }
    setGps('Finding you…');
    navigator.geolocation.getCurrentPosition(p => { const la = +p.coords.latitude.toFixed(6), ln = +p.coords.longitude.toFixed(6); place(la, ln, true); cb.current(la, ln); setGps(''); },
      () => setGps('Location is off. Tap the map instead.'), { enableHighAccuracy: true, timeout: 15000 });
  };

  return (
    <div className="field">
      <label>Where is it? <span className="sub">{has ? 'Drag the pin or tap the map to move it' : 'Tap the map to drop a pin'}</span></label>
      {fail ? <div className="notice error">{fail}</div> : <div ref={el} style={{ height: 300, borderRadius: 14, overflow: 'hidden', border: '1px solid var(--line)', touchAction: 'none' }} aria-label="Map: tap to place the pin" />}
      <div className="row wrap" style={{ gap: 8, marginTop: 8 }}>
        <button type="button" className="btn small" onClick={here}><Icon name="locate" />I'm standing here</button>
        <button type="button" className="btn small ghost" aria-pressed={sat} onClick={() => setSat(!sat)}>{sat ? 'Street map' : 'Satellite'}</button>
        <span className="sub">{gps || (has ? 'Pin placed' : 'No pin yet')}</span>
      </div>
    </div>
  );
}
