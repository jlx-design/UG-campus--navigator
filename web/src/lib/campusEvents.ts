import { useCallback, useEffect, useState } from 'react';
import { CONFIG } from '../config';
import { db } from './api';
import { K } from './keys';
import { placeColor } from './placeColor';
import type { Category, Location } from './types';
import type { CampusEvent } from '../screens/Events';

export interface PuzzleEvent extends CampusEvent {
  flyer_version: number | null; accent: string | null;
  ticket_url: string | null; ticket_note: string | null; price_note: string | null;
}

export const EVENT_COLORS: Record<string, string> = {
  general: '#1d4ed8', academic: '#2563eb', sports: '#15803d', culture: '#c2410c', religious: '#b3242e',
  career: '#0f766e', src: '#7c3aed', club: '#db2777', health: '#dc2626',
};

export const flyerUrl = (e: Pick<PuzzleEvent, 'id' | 'flyer_version'>) => (e.flyer_version ? `${CONFIG.API_URL}/flyer/${e.id}?v=${e.flyer_version}` : null);

/** The event's own colour (picked from its flyer), else its venue's place colour, else its category's. */
export function eventColor(e: PuzzleEvent, byId: Map<string, Location>, categories: Category[]) {
  if (e.accent && /^#[0-9a-f]{6}$/i.test(e.accent)) return e.accent;
  return placeColor(e.location_id ? byId.get(e.location_id) : null, categories) || EVENT_COLORS[e.category] || '#1d4ed8';
}

/** Upcoming published or cancelled events (from 6 hours ago), soonest first. */
const EV_KEY = 'ugnav.events.v1';
const readSaved = (): PuzzleEvent[] | null => { try { const r = JSON.parse(localStorage.getItem(EV_KEY) || 'null'); return Array.isArray(r) ? r : null; } catch { return null; } };
// The last list we saw is kept on the device, so on the next open the flyers start loading before the network even answers.
let cachedEvents: PuzzleEvent[] | null = readSaved();
let warmed = false;
/** Download flyers nearest-first, two at a time, so the one you'll see first isn't queued behind the others. */
function warmFlyers(rows: PuzzleEvent[]) {
  const urls = rows.filter(e => e.flyer_version && new Date(e.ends_at || e.starts_at).getTime() >= Date.now() - 6 * 3600e3).slice(0, 6).map(e => flyerUrl(e) as string);
  let i = 0;
  const next = () => { if (i >= urls.length) return; const im = new Image(); im.decoding = 'async'; const go = () => next(); im.onload = go; im.onerror = go; im.src = urls[i++]; };
  next(); next();
}
export function warmSavedFlyers() { if (warmed || !cachedEvents) return; warmed = true; warmFlyers(cachedEvents); }
let inflight: Promise<PuzzleEvent[]> | null = null;
/** Fetch the upcoming events once, remember them, and start downloading their flyers so the puzzle opens with them ready. */
export function prefetchEvents(): Promise<PuzzleEvent[]> {
  if (inflight) return inflight;
  const since = new Date(Date.now() - 6 * 3600e3).toISOString();
  inflight = db<PuzzleEvent[]>('events', `select=*&status=neq.draft&or=(ends_at.gte.${since},and(ends_at.is.null,starts_at.gte.${since}))&order=starts_at.asc&limit=200`)
    .then(r => {
      cachedEvents = r;
      try { localStorage.setItem(EV_KEY, JSON.stringify(r)); } catch { /* storage full or blocked: fine */ }
      if (!warmed) { warmed = true; warmFlyers(r); }
      return r;
    })
    .finally(() => { inflight = null; });
  return inflight;
}

export function useUpcomingEvents() {
  const [rows, setRows] = useState<PuzzleEvent[] | null>(cachedEvents); const [err, setErr] = useState('');
  const load = useCallback(() => {
    setErr('');
    prefetchEvents().then(setRows).catch(e => setErr(e.message));
  }, []);
  useEffect(load, [load]);
  return { rows, err, load };
}

const GUEST_KEY = K('saved_events');
/** "Snap to plans": saved to the account when signed in, otherwise kept on this device only. */
export function useSavedEvents(userId: string | null | undefined) {
  const [saved, setSaved] = useState<Set<string>>(new Set());
  useEffect(() => {
    if (userId) db<{ event_id: string }[]>('saved_events', 'select=event_id').then(r => setSaved(new Set(r.map(x => x.event_id)))).catch(() => {});
    else { try { setSaved(new Set(JSON.parse(localStorage.getItem(GUEST_KEY) || '[]'))); } catch { setSaved(new Set()); } }
  }, [userId]);
  const toggle = useCallback(async (id: string) => {
    const on = !saved.has(id);
    const next = new Set(saved); if (on) next.add(id); else next.delete(id);
    setSaved(next);
    try {
      if (userId) {
        if (on) await db('saved_events', 'on_conflict=user_id,event_id', { method: 'POST', body: { event_id: id }, prefer: 'resolution=ignore-duplicates,return=minimal' });
        else await db('saved_events', `event_id=eq.${id}`, { method: 'DELETE', prefer: 'return=minimal' });
      } else localStorage.setItem(GUEST_KEY, JSON.stringify([...next]));
    } catch (e) { setSaved(saved); throw e; }
    return on;
  }, [saved, userId]);
  return { saved, toggle, synced: !!userId };
}

/** Monday 00:00 (local) of the week holding d. */
export function weekStart(d: Date) { const x = new Date(d); x.setHours(0, 0, 0, 0); x.setDate(x.getDate() - ((x.getDay() + 6) % 7)); return x; }
export const sameDay = (a: Date, b: Date) => a.toDateString() === b.toDateString();

const norm = (s: string) => s.toLowerCase().normalize('NFKD').replace(/[̀-ͯ]/g, '').replace(/[^a-z0-9]+/g, ' ').trim();

/**
 * The directory place for an event's venue: its linked place, else a place whose name or alternative name
 * matches the venue text exactly (or is contained in it). Returns null when nothing matches clearly, so
 * the app never guesses a destination.
 */
export function venuePlace(e: Pick<PuzzleEvent, 'location_id' | 'venue_text'>, byId: Map<string, Location>, locations: Location[]): Location | null {
  if (e.location_id && byId.get(e.location_id)) return byId.get(e.location_id)!;
  const v = norm(e.venue_text || ''); if (v.length < 3) return null;
  const names = (l: Location) => [l.name, ...(l.alt_names || [])].map(norm).filter(n => n.length >= 4);
  const exact = locations.filter(l => names(l).includes(v));
  if (exact.length === 1) return exact[0];
  if (exact.length > 1) return null;
  const inside = locations.filter(l => names(l).some(n => v.includes(n)));
  return inside.length === 1 ? inside[0] : null;
}
