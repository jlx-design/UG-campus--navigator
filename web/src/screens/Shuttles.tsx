import React, { useEffect, useRef, useState } from 'react';
import { db, rpc } from '../lib/api';
import { useStore } from '../store';
import { Icon } from '../components/Icon';
import { Empty, Notice } from '../components/common';
import { CAMPUS } from '../config';
import { fmtDistance } from '../lib/geo';
import { agoText, ageSec, motion, motionText, nearestBus, stopNear, vehicleLabel } from '../lib/shuttle';

interface Vehicle { id: string; label: string; route_id: string | null }

export function Shuttles() {
  const { shuttles, shuttleRoutes, shuttleStops, shuttlesErr, role, user, setShowShuttles, setTrackedBus, geo, startGeo } = useStore();
  const [now, setNow] = useState(Date.now());
  useEffect(() => { const t = setInterval(() => setNow(Date.now()), 1000); return () => clearInterval(t); }, []);
  const track = (id: string) => { setShowShuttles(true); setTrackedBus(id); location.hash = '#/map'; };
  const fresh = shuttles.filter(p => motion(p, now) !== 'stale');
  const nearest = geo.status === 'ok' ? nearestBus(geo.pos, shuttles, now) : null;
  const routeOf = (id: string | null) => shuttleRoutes.find(r => r.id === id);
  return (
    <div className="screen">
      <header className="page-head"><h1>Campus shuttles</h1>
        <p className="lede">Live buses on {CAMPUS.short}. Each position comes from a GPS tracker fitted in the bus or from the driver’s phone, and refreshes every few seconds.</p></header>

      <div className={`live-strip ${fresh.length ? 'on' : ''}`} role="status">
        {fresh.length ? <><span className="pulse" /><b>{fresh.length} {fresh.length === 1 ? 'bus' : 'buses'} live now</b></> : <><Icon name="bus" /><b>No buses reporting right now</b></>}
        <span className="spacer" />
        <a className="btn small" href="#/map" onClick={() => setShowShuttles(true)}><Icon name="map" />Map</a>
      </div>
      {shuttlesErr && <Notice kind="error">Can’t reach the server. Positions below may be out of date.</Notice>}

      {fresh.length > 0 && (geo.status === 'ok' ? (nearest && (
        <button className="card nearest-bus" style={{ ['--c' as any]: routeOf(nearest.p.route_id)?.color || '#0ea5e9' }} onClick={() => track(nearest.p.vehicle_id)}>
          <span className="bus-badge" aria-hidden><Icon name="bus" /></span>
          <span style={{ flex: 1, minWidth: 0, textAlign: 'left' }}>
            <span className="eyebrow">Nearest bus to you</span>
            <b className="nb-title">{vehicleLabel(nearest.p)}{routeOf(nearest.p.route_id) ? ` · ${routeOf(nearest.p.route_id)!.name}` : ''}</b>
            <span className="sub">{fmtDistance(nearest.d)} away (straight line) · {motionText(nearest.p, now)}</span>
          </span>
          <Icon name="chevron" />
        </button>
      )) : (
        <button className="card nearest-bus ask" onClick={startGeo} disabled={geo.status === 'requesting'}>
          <span className="bus-badge" aria-hidden><Icon name="locate" /></span>
          <span style={{ flex: 1, textAlign: 'left' }}><b className="nb-title">Find the nearest bus</b><span className="sub">{geo.status === 'denied' ? 'Location is off for this site. Turn it on to see which bus is closest.' : 'Uses your location once, on this device only.'}</span></span>
          {geo.status === 'requesting' ? <span className="spinner" /> : <Icon name="chevron" />}
        </button>
      ))}

      {shuttles.length > 0 && <>
        <div className="section-title">On the road</div>
        <div className="list">
          {shuttles.map(p => {
            const r = routeOf(p.route_id); const near = stopNear(p, shuttleStops); const m = motion(p, now);
            return (
              <div key={p.vehicle_id} className={`card bus-row ${m}`} style={{ ['--c' as any]: r?.color || '#0ea5e9' }}>
                <span className="bus-badge" aria-hidden><Icon name="bus" /></span>
                <div style={{ flex: 1, minWidth: 0 }}>
                  <div className="row" style={{ gap: 6 }}><b>{vehicleLabel(p)}</b>{r && <span className="route-chip"><span className="route-dot" />{r.name}</span>}</div>
                  <div className={`bus-status ${m}`}>{m !== 'stale' && <span className="pulse" />}{motionText(p, now)}{near && m !== 'stale' ? ` · at ${near.stop.name}` : ''}</div>
                  <div className="sub" style={{ fontSize: 12 }}>{p.source === 'tracker' ? 'GPS tracker' : 'Driver’s phone'} · updated {agoText(ageSec(p, now))}</div>
                </div>
                <button className="btn small primary" onClick={() => track(p.vehicle_id)} aria-label={`Track ${vehicleLabel(p)} on the map`}><Icon name="locate" />Track</button>
              </div>
            );
          })}
        </div>
      </>}

      <div className="section-title">Routes</div>
      {shuttleRoutes.length === 0 && <Empty icon="bus" title="No shuttle routes published yet">Routes and stops are added by administrators once confirmed with the transport office.</Empty>}
      <div className="list">
        {shuttleRoutes.map(r => {
          const live = shuttles.filter(p => p.route_id === r.id && motion(p, now) !== 'stale');
          const rs = shuttleStops.filter(st => st.route_id === r.id);
          const busAt = (stId: string) => live.find(p => stopNear(p, rs)?.stop.id === stId);
          return (
            <div key={r.id} className="card route-card" style={{ ['--c' as any]: r.color }}>
              <div className="row"><span className="route-dot" /><h3 style={{ flex: 1 }}>{r.name}</h3>{live.length ? <span className="tag ok"><span className="pulse" />{live.length} live</span> : <span className="tag">no bus live</span>}</div>
              {r.description && <p className="sub">{r.description}</p>}
              {r.hours && <p className="sub"><Icon name="clock" style={{ width: 14 }} /> {r.hours}</p>}
              {rs.length > 0 && <ol className="stops">{rs.map(st => { const b = busAt(st.id); return <li key={st.id} className={b ? 'here' : ''}>{st.name}{b && <span className="tag ok bus-here"><Icon name="bus" style={{ width: 12 }} />{vehicleLabel(b)} here</span>}</li>; })}</ol>}
            </div>
          );
        })}
      </div>
      {(role === 'driver' || role === 'admin') && user && <DriverMode />}
    </div>
  );
}

function DriverMode() {
  const { toast } = useStore();
  const [vehicles, setVehicles] = useState<Vehicle[]>([]);
  const [vehicle, setVehicle] = useState('');
  const [sharing, setSharing] = useState(false);
  const [last, setLast] = useState<{ at: number; acc: number } | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const watch = useRef<number | null>(null); const lastSent = useRef(0); const wake = useRef<any>(null);
  useEffect(() => { db<Vehicle[]>('shuttle_vehicles', 'select=id,label,route_id&is_active=eq.true&order=label.asc').then(v => { setVehicles(v); if (v[0]) setVehicle(v[0].id); }).catch(e => setErr(e.message)); }, []);
  const stop = async () => {
    if (watch.current !== null) navigator.geolocation.clearWatch(watch.current); watch.current = null;
    wake.current?.release?.().catch(() => {}); setSharing(false);
    if (vehicle) await rpc('stop_shuttle_sharing', { p_vehicle: vehicle }).catch(() => {});
  };
  useEffect(() => () => { if (watch.current !== null) navigator.geolocation.clearWatch(watch.current); }, []);
  const start = () => {
    if (!vehicle) return; setErr(null); setSharing(true);
    (navigator as any).wakeLock?.request('screen').then((l: any) => { wake.current = l; }).catch(() => {});
    watch.current = navigator.geolocation.watchPosition(async p => {
      if (Date.now() - lastSent.current < 4000) return; lastSent.current = Date.now();
      try {
        await rpc('report_shuttle_position', { p_vehicle: vehicle, p_lat: p.coords.latitude, p_lng: p.coords.longitude, p_heading: p.coords.heading, p_speed: p.coords.speed, p_accuracy: p.coords.accuracy });
        setLast({ at: Date.now(), acc: p.coords.accuracy });
      } catch (e: any) { setErr(e.message); }
    }, e => { setErr(e.code === e.PERMISSION_DENIED ? 'Location permission is blocked.' : 'GPS unavailable.'); if (e.code === e.PERMISSION_DENIED) stop(); }, { enableHighAccuracy: true, maximumAge: 2000, timeout: 20000 });
    toast('Sharing shuttle location');
  };
  return (
    <>
      <div className="section-title">Driver mode</div>
      <div className="card">
        {vehicles.length === 0 ? <p className="sub">No active vehicles. An administrator adds vehicles in Admin → Shuttles.</p> : (
          <>
            <div className="field"><label>Vehicle</label><select className="input" value={vehicle} disabled={sharing} onChange={e => setVehicle(e.target.value)}>{vehicles.map(v => <option key={v.id} value={v.id}>{v.label}</option>)}</select></div>
            {sharing ? <button className="btn danger block" onClick={stop}><span className="pulse" />Stop sharing</button> : <button className="btn primary block" onClick={start}><Icon name="steering" />Start sharing my location</button>}
            {sharing && last && <p className="sub" style={{ marginTop: 8 }}>Last update {Math.round((Date.now() - last.at) / 1000)}s ago · ±{Math.round(last.acc)} m</p>}
            <p className="hint" style={{ marginTop: 8 }}>Keep this screen open while driving — phones pause GPS for background web pages. For tracking that keeps running with the screen off, an administrator can link a GPS tracker or the Traccar Client app to this bus (Admin → Shuttles). Positions leave the public map 3 minutes after the last update.</p>
          </>
        )}
        {err && <Notice kind="error">{err}</Notice>}
      </div>
    </>
  );
}
