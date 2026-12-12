// Live shuttle helpers shared by the map, the shuttle sheet and the Shuttles screen.
// Everything here is computed from real reported positions; nothing is predicted or simulated.
import { haversine, type LatLng } from './geo';

export interface ShuttlePos {
  vehicle_id: string; route_id: string | null; lat: number; lng: number; heading: number | null;
  speed_mps: number | null; accuracy_m: number | null; updated_at: string; recorded_at: string | null;
  source: 'phone' | 'tracker'; battery: number | null; shuttle_vehicles?: { label: string } | null;
}
export interface ShuttleRoute { id: string; name: string; color: string; description: string | null; hours: string | null }
export interface ShuttleStop { id: string; route_id: string; seq: number; name: string; lat: number; lng: number }
export interface TrailPoint { vehicle_id: string; lat: number; lng: number; at: string }

/** Seconds since the GPS fix was taken (falls back to when the server received it). */
export const ageSec = (p: ShuttlePos, now = Date.now()) => Math.max(0, Math.round((now - new Date(p.recorded_at || p.updated_at).getTime()) / 1000));
export const agoText = (s: number) => (s < 10 ? 'just now' : s < 60 ? `${s}s ago` : `${Math.round(s / 60)} min ago`);
/** Older than this, a bus is drawn faded: its tracker or phone has stopped reporting (it leaves the map at 3 min). */
export const STALE_SEC = 45;

export type Motion = 'moving' | 'stopped' | 'unknown' | 'stale';
export function motion(p: ShuttlePos, now = Date.now()): Motion {
  if (ageSec(p, now) > STALE_SEC) return 'stale';
  if (p.speed_mps === null || p.speed_mps === undefined) return 'unknown';
  return p.speed_mps >= 1.2 ? 'moving' : 'stopped';
}
export const kmh = (mps: number) => Math.round(mps * 3.6);

export function motionText(p: ShuttlePos, now = Date.now()) {
  const m = motion(p, now);
  if (m === 'stale') return `Signal lost · last seen ${agoText(ageSec(p, now))}`;
  if (m === 'moving') return `Moving · ${kmh(p.speed_mps!)} km/h`;
  if (m === 'stopped') return 'Stopped';
  return `Updated ${agoText(ageSec(p, now))}`;
}

export const vehicleLabel = (p: ShuttlePos) => p.shuttle_vehicles?.label || 'Shuttle';

/** The closest published stop on the bus's own route, if it is within `within` metres. */
export function stopNear(p: ShuttlePos, stops: ShuttleStop[], within = 120) {
  let best: { stop: ShuttleStop; d: number } | null = null;
  for (const s of stops) if (!p.route_id || s.route_id === p.route_id) {
    const d = haversine([p.lat, p.lng], [s.lat, s.lng]);
    if (d <= within && (!best || d < best.d)) best = { stop: s, d };
  }
  return best;
}

/** Nearest live (non-stale) bus to a point, by straight-line distance. */
export function nearestBus(from: LatLng, list: ShuttlePos[], now = Date.now()) {
  let best: { p: ShuttlePos; d: number } | null = null;
  for (const p of list) {
    if (motion(p, now) === 'stale') continue;
    const d = haversine(from, [p.lat, p.lng]);
    if (!best || d < best.d) best = { p, d };
  }
  return best;
}
