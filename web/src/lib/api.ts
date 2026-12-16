// Data access: Neon Data API (PostgREST-compatible, RLS-enforced) + the server function.
import { CONFIG } from '../config';
import { CAMPUS } from '../config';
import { getJwt } from './auth';
import type { AssistantReply, RouteResult } from './types';

export class ApiError extends Error { constructor(message: string, public status = 0, public code = 'error') { super(message); } }

async function headers(extra?: Record<string, string>) {
  const h: Record<string, string> = { Accept: 'application/json', ...extra };
  const t = await getJwt().catch(() => null);
  if (t) h.Authorization = `Bearer ${t}`;
  return h;
}

function friendly(status: number, body: any): string {
  if (status === 401) return 'Your session has expired. Please sign in again.';
  if (status === 403 || body?.code === '42501') return 'You do not have permission to do that.';
  if (body?.code === '23505') return 'That item already exists.';
  if (body?.code === '23514') return 'Some values are not allowed. Please check the form.';
  return body?.message || `Request failed (${status}).`;
}

/** db('locations', 'select=*&is_published=eq.true') */
export async function db<T = any>(table: string, query = '', init: { method?: string; body?: unknown; prefer?: string } = {}): Promise<T> {
  const method = init.method || 'GET';
  const h = await headers({ ...(init.body !== undefined ? { 'Content-Type': 'application/json' } : {}), ...(init.prefer ? { Prefer: init.prefer } : method !== 'GET' ? { Prefer: 'return=representation' } : {}) });
  let res: Response;
  try {
    res = await fetch(`${CONFIG.DATA_API_URL}/${table}${query ? '?' + query : ''}`, { method, headers: h, body: init.body !== undefined ? JSON.stringify(init.body) : undefined });
  } catch { throw new ApiError('Network unavailable. Check your connection and try again.', 0, 'network'); }
  if (res.status === 204) return [] as unknown as T;
  const body = await res.json().catch(() => null);
  if (!res.ok) throw new ApiError(friendly(res.status, body), res.status, body?.code);
  return body as T;
}

export const rpc = <T = any>(fn: string, args: Record<string, unknown>) => db<T>(`rpc/${fn}`, '', { method: 'POST', body: args, prefer: 'return=representation' });

export async function fn<T>(path: string, body: unknown, timeoutMs = 20000): Promise<T> {
  let res: Response;
  try {
    res = await fetch(`${CONFIG.API_URL}${path}`, { method: 'POST', headers: await headers({ 'Content-Type': 'application/json' }), body: JSON.stringify(body), signal: AbortSignal.timeout(timeoutMs) });
  } catch (e: any) {
    throw new ApiError(e?.name === 'TimeoutError' ? 'The server took too long to respond. Please try again.' : 'Network unavailable. Check your connection and try again.', 0, 'network');
  }
  const data = await res.json().catch(() => null);
  if (!res.ok) throw new ApiError(data?.error?.message || `Server error (${res.status}).`, res.status, data?.error?.code);
  return data as T;
}

export const getRoute = (from: [number, number], to: [number, number]) => fn<RouteResult>('/route', { from, to });
export const askAssistant = (messages: { role: string; content: string }[]) => fn<AssistantReply>('/assistant', { messages }, 50000);
// A plain map box around the campus is far quicker for Overpass than looking the university up by name first.
const [[bw0, bs0], [be0, bn0]] = CAMPUS.bounds as unknown as [[number, number], [number, number]];
const BOX = `${(bs0 - 0.008).toFixed(4)},${(bw0 - 0.008).toFixed(4)},${(bn0 + 0.008).toFixed(4)},${(be0 + 0.008).toFixed(4)}`;
const OVERPASS_QUERY = `[out:json][timeout:60][bbox:${BOX}];
(
nwr["name"]["building"];
nwr["name"]["amenity"];
nwr["name"]["leisure"];
nwr["name"]["office"];
nwr["name"]["shop"];
nwr["name"]["healthcare"];
nwr["name"]["tourism"];
nwr["name"]["highway"="bus_stop"];
);
out center tags;`;

const OVERPASS_MIRRORS = ['https://overpass-api.de/api/interpreter', 'https://lz4.overpass-api.de/api/interpreter', 'https://z.overpass-api.de/api/interpreter', 'https://overpass.openstreetmap.fr/api/interpreter', 'https://maps.mail.ru/osm/tools/overpass/api/interpreter', 'https://overpass.kumi.systems/api/interpreter', 'https://overpass.private.coffee/api/interpreter'];

async function overpassBrowser(q: string): Promise<any> {
  let lastErr = '';
  const mirrors = OVERPASS_MIRRORS;
  for (let round = 0; round < 2; round++) {
    for (const url of mirrors) {
      try {
        const r = await fetch(`${url}?data=${encodeURIComponent(q)}`, { signal: AbortSignal.timeout(45000) });
        const text = await r.text();
        if (!r.ok) { lastErr = `${new URL(url).host} replied ${r.status}`; continue; }
        let j: any; try { j = JSON.parse(text); } catch { lastErr = `${new URL(url).host} sent something that is not data (it may be busy)`; continue; }
        if (Array.isArray(j.elements)) return j;
      } catch (e: any) { lastErr = `${new URL(url).host}: ${e?.message || 'unreachable'}`; }
    }
    if (round === 0) await new Promise(r => setTimeout(r, 4000));
  }
  throw new ApiError(`Could not download OpenStreetMap data (${lastErr}). Try again later.`, 0, 'overpass');
}

/** Admin-only: the browser fetches named campus features from Overpass, the server validates and upserts them. */
export async function importOsm(site?: { id: string; anchor?: string; halfLat?: number; halfLng?: number; center?: number[] }) {
  if (site && site.id !== 'main') {
    // Other sites: this browser finds the anchor feature and downloads the area around it from Overpass
    // (Overpass refuses some cloud hosts); the server validates and upserts.
    const anchor = (site.anchor || '').replace(/[^A-Za-z0-9 \-\[\]?]/g, '').slice(0, 60);
    if (anchor.length < 3) throw new ApiError('This site has no anchor name to search for.', 0, 'bad_request');
    const halfLat = site.halfLat || 0.009, halfLng = site.halfLng || 0.01;
    // Like Legon: download a fixed area around the site's sourced centre. A worldwide name search times out on Overpass.
    let c: number[] | undefined = Array.isArray(site.center) && site.center.length === 2 ? site.center : undefined;
    if (!c) {
      const found = await overpassBrowser(`[out:json][timeout:25][bbox:5.4,-0.4,5.8,0];nwr["name"~"${anchor}",i]["amenity"~"^(hospital|university|college)$"];out center 3;`);
      c = (found.elements || []).map((e: any) => [e.lat ?? e.center?.lat, e.lon ?? e.center?.lon]).find(([la, lo]: number[]) => Number.isFinite(la) && Number.isFinite(lo));
    }
    if (!c) throw new ApiError(`OpenStreetMap did not return "${site.anchor}" in the Accra area.`, 0, 'overpass');
    const box = [c[0] - halfLat, c[1] - halfLng, c[0] + halfLat, c[1] + halfLng];
    const q = `[out:json][timeout:60][bbox:${box.map(n => n.toFixed(5)).join(',')}];\n(\n` + ['building', 'amenity', 'leisure', 'office', 'shop', 'healthcare', 'tourism'].map(k => `nwr["name"]["${k}"];`).join('\n') + `\nnwr["name"]["highway"="bus_stop"];\n);\nout center tags;`;
    const area = await overpassBrowser(q);
    const keepT = ['name', 'alt_name', 'short_name', 'old_name', 'official_name', 'description', 'building', 'amenity', 'leisure', 'office', 'shop', 'healthcare', 'tourism', 'barrier', 'highway', 'public_transport'];
    const els = (area.elements || []).filter((e: any) => e.tags?.name).map((e: any) => ({ type: e.type, id: e.id, lat: e.lat, lon: e.lon, center: e.center, tags: Object.fromEntries(keepT.filter(k => e.tags[k] !== undefined).map(k => [k, e.tags[k]])) }));
    return fn<{ inserted: number; updated: number; skipped: number }>('/admin/import-osm', { site: site.id, elements: els, box, osm_timestamp: area.osm3s?.timestamp_osm_base }, 120000);
  }
  let data: any = null; let lastErr = '';
  const mirrors = OVERPASS_MIRRORS;
  for (let round = 0; round < 2 && !data; round++) {
    for (const url of mirrors) {
      try {
        // GET with the query in the address: the most widely accepted form, and it avoids iOS Safari's form-body quirks.
        const r = await fetch(`${url}?data=${encodeURIComponent(OVERPASS_QUERY)}`, { signal: AbortSignal.timeout(45000) });
        const text = await r.text();
        if (!r.ok) { lastErr = `${new URL(url).host} replied ${r.status}`; continue; }
        let j: any;
        try { j = JSON.parse(text); } catch { lastErr = `${new URL(url).host} sent something that is not data (it may be busy)`; continue; }
        if (!Array.isArray(j.elements)) { lastErr = `${new URL(url).host} sent no places`; continue; }
        data = j; break;
      } catch (e: any) { lastErr = `${new URL(url).host}: ${e?.message || 'unreachable'}`; }
    }
    if (!data && round === 0) await new Promise(r => setTimeout(r, 4000));
  }
  if (!data) throw new ApiError(`Could not download OpenStreetMap data (${lastErr}). Try again later.`, 0, 'overpass');
  const keep = ['name', 'alt_name', 'short_name', 'old_name', 'official_name', 'description', 'building', 'amenity', 'leisure', 'office', 'shop', 'healthcare', 'tourism', 'barrier', 'highway', 'public_transport'];
  const elements = (data.elements || []).filter((e: any) => e.tags?.name).map((e: any) => ({
    type: e.type, id: e.id, lat: e.lat, lon: e.lon, center: e.center,
    tags: Object.fromEntries(keep.filter(k => e.tags[k] !== undefined).map(k => [k, e.tags[k]])),
  }));
  return fn<{ inserted: number; updated: number; skipped: number; osm_timestamp?: string }>('/admin/import-osm', { elements, osm_timestamp: data.osm3s?.timestamp_osm_base }, 120000);
}

export async function apiHealth(): Promise<Record<string, string> | null> {
  try { const r = await fetch(`${CONFIG.API_URL}/health`, { signal: AbortSignal.timeout(8000) }); return r.ok ? await r.json() : null; } catch { return null; }
}

export const enc = encodeURIComponent;
