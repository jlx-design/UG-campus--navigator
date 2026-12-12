import React, { useEffect, useState } from 'react';
import { useStore } from '../store';
import { Icon } from './Icon';
import type { MapApi } from './MapView';
import { fmtDistance, haversine } from '../lib/geo';
import { agoText, ageSec, motion, motionText, stopNear, vehicleLabel } from '../lib/shuttle';

/** Live details for the shuttle a rider tapped on the map. Every figure comes from the bus's latest real fix. */
export function ShuttleSheet({ mapApi }: { mapApi: React.MutableRefObject<MapApi | null> }) {
  const { trackedBus, setTrackedBus, shuttles, shuttleRoutes, shuttleStops, geo, shuttlesErr } = useStore();
  const [now, setNow] = useState(Date.now());
  useEffect(() => { const t = setInterval(() => setNow(Date.now()), 1000); return () => clearInterval(t); }, []);
  if (!trackedBus) return null;
  const p = shuttles.find(x => x.vehicle_id === trackedBus);
  const close = () => setTrackedBus(null);

  if (!p) return (
    <section className="sheet glass bus-sheet" aria-label="Shuttle">
      <div className="grab" />
      <div className="row"><h2 style={{ flex: 1 }}>Shuttle not reporting</h2><button className="icon-btn" onClick={close} aria-label="Close"><Icon name="close" /></button></div>
      <p>This bus hasn’t sent a position for over 3 minutes, so it has been taken off the map. It may have parked, or its tracker may be offline.</p>
      <a className="btn block" href="#/shuttles" onClick={close}><Icon name="bus" />All shuttles</a>
    </section>
  );

  const r = shuttleRoutes.find(x => x.id === p.route_id);
  const near = stopNear(p, shuttleStops);
  const m = motion(p, now);
  const dist = geo.status === 'ok' ? haversine(geo.pos, [p.lat, p.lng]) : null;
  return (
    <section className="sheet glass bus-sheet" aria-label={`${vehicleLabel(p)} live`} style={{ ['--c' as any]: r?.color || '#0ea5e9' }}>
      <div className="grab" />
      <div className="row" style={{ alignItems: 'flex-start' }}>
        <span className="bus-badge" aria-hidden><Icon name="bus" /></span>
        <div style={{ minWidth: 0, flex: 1 }}>
          <h2>{vehicleLabel(p)}</h2>
          <div className="meta">{r ? <span className="route-chip"><span className="route-dot" />{r.name}</span> : <span>No route assigned</span>}</div>
        </div>
        <button className="icon-btn" onClick={close} aria-label="Stop tracking"><Icon name="close" /></button>
      </div>
      <div className={`bus-status ${m}`} role="status" aria-live="polite">
        {m !== 'stale' && <span className="pulse" />}<b>{motionText(p, now)}</b>
        {m !== 'stale' && <span className="sub">· updated {agoText(ageSec(p, now))}</span>}
      </div>
      <dl className="bus-facts">
        {near && <div><dt>Near stop</dt><dd>{near.stop.name}</dd></div>}
        {dist !== null && <div><dt>From you</dt><dd>{fmtDistance(dist)} <span className="sub">straight line</span></dd></div>}
        <div><dt>Position from</dt><dd>{p.source === 'tracker' ? 'GPS tracker in the bus' : 'Driver’s phone'}{p.accuracy_m ? <span className="sub"> · ±{Math.round(p.accuracy_m)} m</span> : null}</dd></div>
        {r?.hours && <div><dt>Hours</dt><dd>{r.hours}</dd></div>}
      </dl>
      {shuttlesErr && <p className="sub" style={{ fontSize: 13 }}>Can’t reach the server right now. Showing the last position received.</p>}
      <div className="row wrap" style={{ marginTop: 10 }}>
        <button className="btn primary" onClick={() => mapApi.current?.followBus()}><Icon name="locate" />Centre on bus</button>
        <a className="btn" href="#/shuttles"><Icon name="list" />Route & stops</a>
      </div>
    </section>
  );
}
