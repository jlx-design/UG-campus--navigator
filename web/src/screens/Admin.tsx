import React, { useEffect, useState } from 'react';
import { PinPicker } from '../components/PinPicker';
import { APP_NAME, CAMPUS, CONFIG, FEATURES, SITES } from '../config';
import { useStore } from '../store';
import { db, importOsm, rpc } from '../lib/api';
import { SearchBox } from '../components/SearchBox';
import { EVENT_CATS } from './Events';
import { prepareFlyer, type PreparedFlyer } from '../lib/flyer';
import { flyerUrl } from '../lib/campusEvents';
import { Icon } from '../components/Icon';
import { BackLink, Empty, Loading, Notice, VerificationTag } from '../components/common';
import { SECTIONS } from './Fresher';
import { ANN_CATEGORIES } from './Updates';
import type { Announcement, ChecklistItem, FresherResource, Location, Report } from '../lib/types';
import { fmtDate } from '../lib/geo';

type Tab = 'overview' | 'analytics' | 'users' | 'insights' | 'locations' | 'rooms' | 'hours' | 'listings' | 'events' | 'announcements' | 'resources' | 'checklist' | 'emergency' | 'shuttles' | 'team' | 'reports' | 'audit';

export function Admin({ tab }: { tab: Tab }) {
  const { role, authReady, user } = useStore();
  if (!authReady) return <div className="screen"><Loading /></div>;
  if (!user || (role !== 'editor' && role !== 'admin'))
    return <div className="screen"><h1>Administration</h1><Notice kind="error">You need an editor or administrator role to view this area. Roles are granted by an administrator, not from inside the app.</Notice></div>;
  const tabs: [Tab, string, string][] = [['overview', 'Overview', 'grid'], ['analytics', 'Analytics', 'chart'], ...(role === 'admin' ? [['users', 'Users', 'user'] as [Tab, string, string]] : []),
    ['locations', 'Places', 'pin'], ['rooms', 'Rooms', 'door'], ['hours', 'Hours', 'clock'], ['listings', 'Listings', 'shop'], ['events', 'Events', 'event'],
    ['announcements', 'Updates', 'bell'], ['resources', 'Guide', 'book'], ['checklist', 'Checklist', 'check'], ['emergency', 'Emergency', 'sos'], ['shuttles', 'Shuttles', 'bus'],
    ['insights', 'Top places', 'star'], ...(role === 'admin' ? [['team', 'Team', 'shield'] as [Tab, string, string]] : []), ['reports', 'Reports', 'flag'], ['audit', 'Audit log', 'list']];
  return (
    <div className="screen admin" style={{ maxWidth: 1000 }}>
      <BackLink href="#/me" label="Me" />
      <header className="admin-head">
        <img className="admin-logo" src="./icons/logo.png" alt="" width="52" height="52" onError={e => { (e.currentTarget as HTMLImageElement).style.display = 'none'; }} />
        <div style={{ minWidth: 0, flex: 1 }}>
          <h1>{CAMPUS.short} admin</h1>
          <p>{CAMPUS.university}, {CAMPUS.campusName}</p>
        </div>
        <span className={`role-badge ${role}`}><Icon name="shield" />{role === 'admin' ? 'Admin' : 'Editor'}</span>
      </header>
      <nav className="admin-tabs" aria-label="Admin sections">
        {tabs.map(([k, l, ic]) => <a key={k} href={`#/admin/${k}`} aria-current={tab === k ? 'page' : undefined}><Icon name={ic} /><span>{l}</span></a>)}
      </nav>
      {tab === 'overview' && <Overview />}
      {tab === 'insights' && <Insights />}
      {tab === 'analytics' && <Analytics />}
      {tab === 'users' && role === 'admin' && <UsersAdmin />}
      {tab === 'rooms' && <RoomsAdmin />}
      {tab === 'hours' && <HoursAdmin />}
      {tab === 'listings' && <ListingsAdmin />}
      {tab === 'events' && <EventsAdmin />}
      {tab === 'emergency' && <EmergencyAdmin />}
      {tab === 'shuttles' && <ShuttlesAdmin />}
      {tab === 'team' && role === 'admin' && <TeamAdmin />}
      {tab === 'locations' && <LocationsAdmin />}
      {tab === 'announcements' && <AnnouncementsAdmin />}
      {tab === 'resources' && <ResourcesAdmin />}
      {tab === 'checklist' && <ChecklistAdmin />}
      {tab === 'reports' && <ReportsAdmin />}
      {tab === 'audit' && <AuditAdmin />}
    </div>
  );
}

function useRows<T>(table: string, query: string) {
  const [rows, setRows] = useState<T[] | null>(null); const [err, setErr] = useState<string | null>(null);
  const load = () => { setErr(null); db<T[]>(table, query).then(setRows).catch(e => setErr(e.message)); };
  useEffect(load, [table, query]);
  return { rows, err, load };
}

function Input({ label, ...p }: { label: string } & React.InputHTMLAttributes<HTMLInputElement>) {
  return <div className="field"><label>{label}</label><input className="input" {...p} /></div>;
}
function Text({ label, ...p }: { label: string } & React.TextareaHTMLAttributes<HTMLTextAreaElement>) {
  return <div className="field"><label>{label}</label><textarea className="input" {...p} /></div>;
}
const blank = (v: string) => (v.trim() === '' ? null : v.trim());

// ───────── Locations ─────────
function LocationsAdmin() {
  const { role, categories, reloadLocations, toast } = useStore();
  const [filter, setFilter] = useState<'all' | 'unverified' | 'verified'>('unverified');
  const [q, setQ] = useState('');
  const query = `select=*&order=name.asc&limit=500${filter === 'verified' ? '&verification=eq.verified' : filter === 'unverified' ? '&verification=neq.verified' : ''}${q.trim().length >= 2 ? `&name=ilike.*${encodeURIComponent(q.trim())}*` : ''}`;
  const { rows, err, load } = useRows<Location>('locations', query);
  const [edit, setEdit] = useState<Partial<Location> | null>(null);
  const [importing, setImporting] = useState(false);

  const save = async () => {
    if (!edit) return;
    const body = {
      name: edit.name?.trim(), category: edit.category, description: blank(edit.description || ''), lat: Number(edit.lat), lng: Number(edit.lng),
      location_context: blank(edit.location_context || ''), alt_names: (edit.alt_names || []).map(s => s.trim()).filter(Boolean),
      accessibility: blank(edit.accessibility || ''), source_label: edit.source_label?.trim() || `${APP_NAME} editors`, source_url: blank(edit.source_url || ''),
      verification: edit.verification, is_published: edit.is_published ?? true, ...(SITES.length > 1 ? { site: edit.site || 'main' } : {}),
      ...(FEATURES.placeColors ? { theme_color: edit.theme_color || null } : {}),
      last_verified_at: edit.verification === 'verified' ? new Date().toISOString() : edit.last_verified_at ?? null,
    };
    if (!body.name || !body.category || !Number.isFinite(body.lat) || !Number.isFinite(body.lng)) { toast(!body.name ? 'Type the place name' : 'Tap the map to drop the pin', 'error'); return; }
    try {
      if (edit.id) await db('locations', `id=eq.${edit.id}`, { method: 'PATCH', body, prefer: 'return=minimal' });
      else await db('locations', '', { method: 'POST', body, prefer: 'return=minimal' });
      toast('Location saved'); setEdit(null); load(); reloadLocations();
    } catch (e: any) { toast(e.message, 'error'); }
  };
  const verify = async (l: Location) => {
    try { await db('locations', `id=eq.${l.id}`, { method: 'PATCH', body: { verification: 'verified', last_verified_at: new Date().toISOString() }, prefer: 'return=minimal' }); toast(`${l.name} marked verified`); load(); reloadLocations(); }
    catch (e: any) { toast(e.message, 'error'); }
  };
  const [verifyingAll, setVerifyingAll] = useState(false);
  const verifyAll = async () => {
    const n = rows?.length || 0; if (!n) return;
    if (!confirm(`Mark all ${n} places in this list as verified?\n\nOnly do this if you have checked them.`)) return;
    setVerifyingAll(true);
    try {
      const nameFilter = q.trim().length >= 2 ? `&name=ilike.*${encodeURIComponent(q.trim())}*` : '';
      await db('locations', `verification=neq.verified${nameFilter}`, { method: 'PATCH', body: { verification: 'verified', last_verified_at: new Date().toISOString() }, prefer: 'return=minimal' });
      toast(`${n} places marked verified`); load(); reloadLocations();
    } catch (e: any) { toast(e.message, 'error'); } finally { setVerifyingAll(false); }
  };
  const runImport = async (siteId = 'main') => {
    setImporting(true);
    try { const r = await importOsm(SITES.find(x => x.id === siteId)); toast(`OpenStreetMap import${siteId !== 'main' ? ` (${SITES.find(x => x.id === siteId)?.label})` : ''}: ${r.inserted} new, ${r.updated} updated`); load(); reloadLocations(); }
    catch (e: any) { toast(e.message, 'error'); } finally { setImporting(false); }
  };

  return (
    <>
      <div className="row wrap" style={{ marginBottom: 12 }}>
        <div className="seg">{(['unverified', 'verified', 'all'] as const).map(f => <button key={f} aria-pressed={filter === f} onClick={() => setFilter(f)}>{f}</button>)}</div>
        <input className="input" style={{ width: 200 }} placeholder="Filter by name" value={q} onChange={e => setQ(e.target.value)} />
        <span className="spacer" />
        <button className="btn" onClick={() => setEdit({ verification: 'verified', is_published: true, alt_names: [], category: 'academic', source_label: '' })}><Icon name="plus" />Add place</button>
        {role === 'admin' && filter !== 'verified' && (rows?.length || 0) > 0 && <button className="btn primary" onClick={verifyAll} disabled={verifyingAll}>{verifyingAll ? <span className="spinner" /> : <Icon name="check" />}Verify all ({rows?.length})</button>}
        {role === 'admin' && (SITES.length > 1 ? SITES : [{ id: 'main', label: '' }]).map(st => <button key={st.id} className="btn" onClick={() => runImport(st.id)} disabled={importing}>{importing ? <span className="spinner" /> : <Icon name="refresh" />}Import from OpenStreetMap{st.label ? ` · ${st.label}` : ''}</button>)}
      </div>
      <p className="hint">OpenStreetMap imports arrive as “unverified”. Verify a place only after checking it on the ground or against an official {CAMPUS.short} source. Imports never overwrite verified records.</p>
      {edit && (
        <div className="card" style={{ margin: '12px 0' }}>
          <h3>{edit.id ? 'Edit place' : 'New place'}</h3>
          <Input label="Official / verified name" value={edit.name || ''} onChange={e => setEdit({ ...edit, name: e.target.value })} />
          <div className="field"><label>Category</label><select className="input" value={edit.category} onChange={e => setEdit({ ...edit, category: e.target.value })}>{categories.map(c => <option key={c.slug} value={c.slug}>{c.label}</option>)}</select></div>
          <PinPicker lat={edit.lat as any} lng={edit.lng as any} color={categories.find(c => c.slug === edit.category)?.theme_color || '#2563eb'} onChange={(la, ln) => setEdit({ ...edit, lat: la, lng: ln })} />
          <details style={{ margin: '8px 0' }}><summary style={{ cursor: 'pointer', fontWeight: 700, padding: '8px 0' }}>More details (optional)</summary>
          <Input label="Alternative names (comma-separated)" value={(edit.alt_names || []).join(', ')} onChange={e => setEdit({ ...edit, alt_names: e.target.value.split(',') })} />
          <Text label="Description" value={edit.description || ''} onChange={e => setEdit({ ...edit, description: e.target.value })} />
          <Input label="Location context (e.g. near which landmark)" value={edit.location_context || ''} onChange={e => setEdit({ ...edit, location_context: e.target.value })} />
          <Input label="Accessibility (verified facts only)" value={edit.accessibility || ''} onChange={e => setEdit({ ...edit, accessibility: e.target.value })} />
          {FEATURES.placeColors && (() => { const catCol = categories.find(c => c.slug === edit.category)?.theme_color || '#1d4ed8'; const cur = edit.theme_color || catCol; return (
            <div className="field"><label>Place colour <span className="sub">(the app takes on this colour when someone selects or walks here)</span></label>
              <div className="row wrap" style={{ gap: 8 }}>
                <input type="color" aria-label="Place colour" value={cur} onChange={e => setEdit({ ...edit, theme_color: e.target.value.toLowerCase() })} style={{ width: 52, height: 44, padding: 2, borderRadius: 10, border: '1px solid var(--line)', background: 'var(--surface)' }} />
                <span className="sub">{edit.theme_color ? 'Custom colour' : 'Using the category colour'}</span>
                {edit.theme_color && <button className="btn small ghost" onClick={() => setEdit({ ...edit, theme_color: null })}>Use category colour</button>}
              </div></div>); })()}
          <div className="row"><Input label="Source label" value={edit.source_label || ''} onChange={e => setEdit({ ...edit, source_label: e.target.value })} /><Input label="Source URL" type="url" value={edit.source_url || ''} onChange={e => setEdit({ ...edit, source_url: e.target.value })} /></div>
          <div className="row wrap">
            {SITES.length > 1 && <div className="field"><label>Site</label><select className="input" value={edit.site || 'main'} onChange={e => setEdit({ ...edit, site: e.target.value })}>{SITES.map(st => <option key={st.id} value={st.id}>{st.label}</option>)}</select></div>}
            <div className="field"><label>Verification</label><select className="input" value={edit.verification} onChange={e => setEdit({ ...edit, verification: e.target.value as any })}><option value="verified">Verified</option><option value="unverified">Unverified</option><option value="osm_imported">OSM imported</option></select></div>
            <label className="row" style={{ gap: 8 }}><input type="checkbox" checked={edit.is_published ?? true} onChange={e => setEdit({ ...edit, is_published: e.target.checked })} />Published</label>
          </div>
          </details>
          <div className="row"><button className="btn primary" onClick={save}>Save</button><button className="btn ghost" onClick={() => setEdit(null)}>Cancel</button></div>
        </div>
      )}
      {err && <Notice kind="error">{err}</Notice>}
      {!rows && !err && <Loading />}
      {rows && rows.length === 0 && <Empty title="No places match" />}
      {rows && rows.length > 0 && (
        <div style={{ overflowX: 'auto' }}><table className="table"><thead><tr><th>Name</th><th>Category</th><th>Status</th><th>Coordinates</th><th></th></tr></thead><tbody>
          {rows.map(l => (
            <tr key={l.id}>
              <td><b>{l.name}</b>{!l.is_published && <span className="tag" style={{ marginLeft: 6 }}>hidden</span>}<div className="sub">{l.source_url ? <a href={l.source_url} target="_blank" rel="noopener noreferrer">{l.source_label}</a> : l.source_label}</div></td>
              <td>{categories.find(c => c.slug === l.category)?.label}</td>
              <td><VerificationTag v={l.verification} /></td>
              <td className="sub">{l.lat.toFixed(5)}, {l.lng.toFixed(5)}<br /><a href={`https://www.openstreetmap.org/?mlat=${l.lat}&mlon=${l.lng}#map=19/${l.lat}/${l.lng}`} target="_blank" rel="noopener noreferrer">check on OSM</a></td>
              <td style={{ whiteSpace: 'nowrap' }}>
                <button className="btn small" onClick={() => setEdit(l)}><Icon name="edit" /></button>{' '}
                {l.verification !== 'verified' && <button className="btn small" onClick={() => verify(l)}><Icon name="check" />Verify</button>}
              </td>
            </tr>
          ))}
        </tbody></table></div>
      )}
    </>
  );
}

// ───────── Announcements ─────────
function AnnouncementsAdmin() {
  const { role, toast, locations } = useStore();
  const { rows, err, load } = useRows<Announcement>('announcements', 'select=*&order=updated_at.desc&limit=200');
  const [edit, setEdit] = useState<Partial<Announcement> | null>(null);
  const save = async (status?: Announcement['status']) => {
    if (!edit) return;
    const body: any = { title: edit.title?.trim(), summary: edit.summary?.trim(), body: blank(edit.body || ''), category: edit.category, source_org: edit.source_org?.trim(),
      source_url: blank(edit.source_url || ''), location_id: edit.location_id || null, published_at: edit.published_at || null, expires_at: edit.expires_at || null, status: status || edit.status || 'draft' };
    if (!body.title || !body.summary || !body.source_org) { toast('Title, summary and source organisation are required', 'error'); return; }
    if (body.status === 'published' && !body.source_url) { toast('Add a link to the original source before publishing', 'error'); return; }
    try {
      if (edit.id) await db('announcements', `id=eq.${edit.id}`, { method: 'PATCH', body, prefer: 'return=minimal' });
      else await db('announcements', '', { method: 'POST', body, prefer: 'return=minimal' });
      toast(status === 'published' ? 'Published' : 'Saved'); setEdit(null); load();
    } catch (e: any) { toast(e.message, 'error'); }
  };
  const setStatus = async (a: Announcement, status: Announcement['status']) => {
    try { await db('announcements', `id=eq.${a.id}`, { method: 'PATCH', body: { status }, prefer: 'return=minimal' }); toast(`Marked ${status}`); load(); } catch (e: any) { toast(e.message, 'error'); }
  };
  const dt = (v?: string | null) => (v ? v.slice(0, 10) : '');
  return (
    <>
      <div className="row" style={{ marginBottom: 12 }}><span className="sub">Editors draft and submit; administrators publish. Every announcement needs its original source.</span><span className="spacer" />
        <button className="btn" onClick={() => setEdit({ category: 'official', status: 'draft' })}><Icon name="plus" />New announcement</button></div>
      {edit && (
        <div className="card" style={{ marginBottom: 12 }}>
          <Input label="Title" value={edit.title || ''} onChange={e => setEdit({ ...edit, title: e.target.value })} maxLength={200} />
          <Text label="Summary" value={edit.summary || ''} onChange={e => setEdit({ ...edit, summary: e.target.value })} maxLength={600} />
          <Text label="Full text (optional — prefer linking the source)" value={edit.body || ''} onChange={e => setEdit({ ...edit, body: e.target.value })} />
          <div className="row wrap">
            <div className="field"><label>Category</label><select className="input" value={edit.category} onChange={e => setEdit({ ...edit, category: e.target.value })}>{Object.entries(ANN_CATEGORIES).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select></div>
            <Input label="Source organisation" value={edit.source_org || ''} onChange={e => setEdit({ ...edit, source_org: e.target.value })} />
          </div>
          <Input label="Original source URL" type="url" value={edit.source_url || ''} onChange={e => setEdit({ ...edit, source_url: e.target.value })} />
          <div className="row wrap">
            <Input label="Source publication date" type="date" value={dt(edit.published_at)} onChange={e => setEdit({ ...edit, published_at: e.target.value || null })} />
            <Input label="Expires (optional)" type="date" value={dt(edit.expires_at)} onChange={e => setEdit({ ...edit, expires_at: e.target.value || null })} />
          </div>
          <div className="field"><label>Related place (optional)</label><select className="input" value={edit.location_id || ''} onChange={e => setEdit({ ...edit, location_id: e.target.value || null })}><option value="">None</option>{locations.map(l => <option key={l.id} value={l.id}>{l.name}</option>)}</select></div>
          <div className="row wrap"><button className="btn" onClick={() => save('draft')}>Save draft</button><button className="btn" onClick={() => save('pending')}>Submit for approval</button>
            {role === 'admin' && <button className="btn primary" onClick={() => save('published')}>Publish</button>}<button className="btn ghost" onClick={() => setEdit(null)}>Cancel</button></div>
        </div>
      )}
      {err && <Notice kind="error">{err}</Notice>}
      {!rows && !err && <Loading />}
      {rows?.length === 0 && <Empty icon="bell" title="No announcements yet" />}
      <div className="list">
        {rows?.map(a => (
          <div key={a.id} className="card">
            <div className="row wrap"><span className={`tag ${a.status === 'published' ? 'ok' : a.status === 'pending' ? 'warn' : ''}`}>{a.status}</span><span className="sub">{ANN_CATEGORIES[a.category]} · {a.source_org} · source date {fmtDate(a.published_at)}</span></div>
            <h3 style={{ marginTop: 6 }}>{a.title}</h3>
            <div className="row wrap">
              <button className="btn small" onClick={() => setEdit(a)}><Icon name="edit" />Edit</button>
              {role === 'admin' && a.status !== 'published' && <button className="btn small" onClick={() => setStatus(a, 'published')}>Publish</button>}
              {a.status === 'published' && <button className="btn small" onClick={() => setStatus(a, 'unpublished')}>Unpublish</button>}
            </div>
          </div>
        ))}
      </div>
    </>
  );
}

// ───────── Fresher resources ─────────
function ResourcesAdmin() {
  const { toast, locations } = useStore();
  const { rows, err, load } = useRows<FresherResource>('fresher_resources', 'select=*&order=section.asc,sort_order.asc');
  const [edit, setEdit] = useState<Partial<FresherResource> | null>(null);
  const save = async () => {
    if (!edit) return;
    const body = { section: edit.section, title: edit.title?.trim(), body: edit.body?.trim(), is_official: !!edit.is_official, source_label: blank(edit.source_label || ''), source_url: blank(edit.source_url || ''),
      source_updated_at: edit.source_updated_at || null, location_id: edit.location_id || null, contact_phone: blank(edit.contact_phone || ''), contact_email: blank(edit.contact_email || ''),
      opening_hours: blank(edit.opening_hours || ''), sort_order: Number(edit.sort_order ?? 100), is_published: !!edit.is_published };
    if (!body.title || !body.body) { toast('Title and text are required', 'error'); return; }
    if (body.is_official && !body.source_url) { toast(`Official content must link to its ${CAMPUS.short} source`, 'error'); return; }
    try {
      if (edit.id) await db('fresher_resources', `id=eq.${edit.id}`, { method: 'PATCH', body, prefer: 'return=minimal' });
      else await db('fresher_resources', '', { method: 'POST', body, prefer: 'return=minimal' });
      toast('Saved'); setEdit(null); load();
    } catch (e: any) { toast(e.message, 'error'); }
  };
  return (
    <>
      <div className="row" style={{ marginBottom: 12 }}><span className="sub">Only mark content “official” when it restates an authoritative {CAMPUS.short} source you link to.</span><span className="spacer" />
        <button className="btn" onClick={() => setEdit({ section: 'getting_started', is_official: false, is_published: false, sort_order: 100 })}><Icon name="plus" />New item</button></div>
      {edit && (
        <div className="card" style={{ marginBottom: 12 }}>
          <div className="field"><label>Section</label><select className="input" value={edit.section} onChange={e => setEdit({ ...edit, section: e.target.value })}>{SECTIONS.map(s => <option key={s.key} value={s.key}>{s.label}</option>)}</select></div>
          <Input label="Title" value={edit.title || ''} onChange={e => setEdit({ ...edit, title: e.target.value })} />
          <Text label="Text" value={edit.body || ''} onChange={e => setEdit({ ...edit, body: e.target.value })} />
          <div className="row wrap"><Input label="Source label" value={edit.source_label || ''} onChange={e => setEdit({ ...edit, source_label: e.target.value })} /><Input label="Source URL" type="url" value={edit.source_url || ''} onChange={e => setEdit({ ...edit, source_url: e.target.value })} /><Input label="Source last updated" type="date" value={edit.source_updated_at || ''} onChange={e => setEdit({ ...edit, source_updated_at: e.target.value })} /></div>
          <div className="row wrap"><Input label="Phone (verified)" value={edit.contact_phone || ''} onChange={e => setEdit({ ...edit, contact_phone: e.target.value })} /><Input label="Email (verified)" value={edit.contact_email || ''} onChange={e => setEdit({ ...edit, contact_email: e.target.value })} /><Input label="Opening hours (verified)" value={edit.opening_hours || ''} onChange={e => setEdit({ ...edit, opening_hours: e.target.value })} /></div>
          <div className="field"><label>Related place</label><select className="input" value={edit.location_id || ''} onChange={e => setEdit({ ...edit, location_id: e.target.value || null })}><option value="">None</option>{locations.map(l => <option key={l.id} value={l.id}>{l.name}</option>)}</select></div>
          <div className="row wrap"><Input label="Sort order" type="number" value={edit.sort_order ?? 100} onChange={e => setEdit({ ...edit, sort_order: Number(e.target.value) })} />
            <label className="row" style={{ gap: 8 }}><input type="checkbox" checked={!!edit.is_official} onChange={e => setEdit({ ...edit, is_official: e.target.checked })} />Official {CAMPUS.short} information</label>
            <label className="row" style={{ gap: 8 }}><input type="checkbox" checked={!!edit.is_published} onChange={e => setEdit({ ...edit, is_published: e.target.checked })} />Published</label></div>
          <div className="row"><button className="btn primary" onClick={save}>Save</button><button className="btn ghost" onClick={() => setEdit(null)}>Cancel</button></div>
        </div>
      )}
      {err && <Notice kind="error">{err}</Notice>}
      {!rows && !err && <Loading />}
      {rows?.length === 0 && <Empty icon="book" title="No guide content yet" />}
      <div className="list">{rows?.map(r => (
        <div key={r.id} className="card row"><div style={{ flex: 1, minWidth: 0 }}><b>{r.title}</b><div className="sub">{SECTIONS.find(s => s.key === r.section)?.label} · {r.is_official ? 'official' : 'guidance'} · {r.is_published ? 'published' : 'draft'}</div></div><button className="btn small" onClick={() => setEdit(r)}><Icon name="edit" /></button></div>
      ))}</div>
    </>
  );
}

// ───────── Checklist ─────────
function ChecklistAdmin() {
  const { toast } = useStore();
  const { rows, err, load } = useRows<ChecklistItem>('checklist_items', 'select=*&order=sort_order.asc');
  const [edit, setEdit] = useState<Partial<ChecklistItem> | null>(null);
  const save = async () => {
    if (!edit) return;
    const body = { title: edit.title?.trim(), explanation: blank(edit.explanation || ''), kind: edit.kind, source_label: blank(edit.source_label || ''), source_url: blank(edit.source_url || ''),
      deadline: edit.deadline || null, sort_order: Number(edit.sort_order ?? 100), is_published: !!edit.is_published };
    if (!body.title) { toast('Title is required', 'error'); return; }
    if ((body.kind === 'official' || body.deadline) && !body.source_url) { toast('Official items and deadlines must link to their source', 'error'); return; }
    try {
      if (edit.id) await db('checklist_items', `id=eq.${edit.id}`, { method: 'PATCH', body, prefer: 'return=minimal' });
      else await db('checklist_items', '', { method: 'POST', body, prefer: 'return=minimal' });
      toast('Saved'); setEdit(null); load();
    } catch (e: any) { toast(e.message, 'error'); }
  };
  return (
    <>
      <div className="row" style={{ marginBottom: 12 }}><span className="spacer" /><button className="btn" onClick={() => setEdit({ kind: 'suggestion', is_published: false, sort_order: 100 })}><Icon name="plus" />New item</button></div>
      {edit && (
        <div className="card" style={{ marginBottom: 12 }}>
          <Input label="Task" value={edit.title || ''} onChange={e => setEdit({ ...edit, title: e.target.value })} />
          <Text label="Explanation" value={edit.explanation || ''} onChange={e => setEdit({ ...edit, explanation: e.target.value })} />
          <div className="row wrap"><div className="field"><label>Type</label><select className="input" value={edit.kind} onChange={e => setEdit({ ...edit, kind: e.target.value as any })}><option value="suggestion">Suggestion</option><option value="official">Official requirement</option></select></div>
            <Input label={`Deadline (only if published by ${CAMPUS.short})`} type="date" value={edit.deadline || ''} onChange={e => setEdit({ ...edit, deadline: e.target.value })} /></div>
          <div className="row wrap"><Input label="Source label" value={edit.source_label || ''} onChange={e => setEdit({ ...edit, source_label: e.target.value })} /><Input label="Source URL" type="url" value={edit.source_url || ''} onChange={e => setEdit({ ...edit, source_url: e.target.value })} /></div>
          <div className="row wrap"><Input label="Sort order" type="number" value={edit.sort_order ?? 100} onChange={e => setEdit({ ...edit, sort_order: Number(e.target.value) })} />
            <label className="row" style={{ gap: 8 }}><input type="checkbox" checked={!!edit.is_published} onChange={e => setEdit({ ...edit, is_published: e.target.checked })} />Published</label></div>
          <div className="row"><button className="btn primary" onClick={save}>Save</button><button className="btn ghost" onClick={() => setEdit(null)}>Cancel</button></div>
        </div>
      )}
      {err && <Notice kind="error">{err}</Notice>}
      {!rows && !err && <Loading />}
      {rows?.length === 0 && <Empty icon="check" title="No checklist items yet" />}
      <div className="list">{rows?.map(r => (
        <div key={r.id} className="card row"><div style={{ flex: 1 }}><b>{r.title}</b><div className="sub">{r.kind} · {r.is_published ? 'published' : 'draft'}{r.deadline ? ` · due ${fmtDate(r.deadline)}` : ''}</div></div><button className="btn small" onClick={() => setEdit(r)}><Icon name="edit" /></button></div>
      ))}</div>
    </>
  );
}

// ───────── Reports ─────────
function ReportsAdmin() {
  const { toast, byId } = useStore();
  const [status, setStatusF] = useState('open');
  const { rows, err, load } = useRows<Report>('reports', `select=*&status=eq.${status}&order=created_at.desc&limit=200`);
  const update = async (r: Report, s: Report['status']) => {
    const note = s === 'rejected' || s === 'resolved' ? prompt('Reviewer note (optional)') ?? '' : '';
    try { await db('reports', `id=eq.${r.id}`, { method: 'PATCH', body: { status: s, reviewer_note: note || r.reviewer_note }, prefer: 'return=minimal' }); toast(`Report ${s}`); load(); } catch (e: any) { toast(e.message, 'error'); }
  };
  return (
    <>
      <div className="seg" style={{ marginBottom: 12 }}>{['open', 'reviewing', 'resolved', 'rejected'].map(s => <button key={s} aria-pressed={status === s} onClick={() => setStatusF(s)}>{s}</button>)}</div>
      {err && <Notice kind="error">{err}</Notice>}
      {!rows && !err && <Loading />}
      {rows?.length === 0 && <Empty icon="flag" title={`No ${status} reports`} />}
      <div className="list">{rows?.map(r => (
        <div key={r.id} className="card">
          <div className="row wrap"><span className="tag">{r.kind.replace(/_/g, ' ')}</span><span className="sub">{fmtDate(r.created_at, true)}</span>{r.location_id && <span className="sub">· {byId.get(r.location_id)?.name || 'place'}</span>}</div>
          <p style={{ margin: '8px 0' }}>{r.message}</p>
          {r.reviewer_note && <p className="sub">Note: {r.reviewer_note}</p>}
          <div className="row wrap">{status !== 'reviewing' && <button className="btn small" onClick={() => update(r, 'reviewing')}>Reviewing</button>}<button className="btn small" onClick={() => update(r, 'resolved')}>Resolve</button><button className="btn small" onClick={() => update(r, 'rejected')}>Reject</button></div>
        </div>
      ))}</div>
    </>
  );
}

function AuditAdmin() {
  const { rows, err } = useRows<any>('audit_log', 'select=id,actor_id,table_name,row_id,action,at,new_data&order=at.desc&limit=100');
  return (
    <>
      {err && <Notice kind="error">{err}</Notice>}
      {!rows && !err && <Loading />}
      {rows?.length === 0 && <Empty title="No audit entries yet" />}
      {rows && rows.length > 0 && <div style={{ overflowX: 'auto' }}><table className="table"><thead><tr><th>When</th><th>Action</th><th>Table</th><th>Record</th><th>Actor</th></tr></thead><tbody>
        {rows.map((r: any) => <tr key={r.id}><td className="sub">{fmtDate(r.at, true)}</td><td>{r.action}</td><td>{r.table_name}</td><td className="sub">{r.new_data?.name || r.new_data?.title || r.row_id || (r.action === 'OSM_IMPORT' ? JSON.stringify(r.new_data) : '')}</td><td className="sub">{r.actor_id ? r.actor_id.slice(0, 8) : 'system'}</td></tr>)}
      </tbody></table></div>}
    </>
  );
}


// ───────── Overview ─────────
function Overview() {
  const [st, setSt] = useState<Record<string, number> | null>(null); const [err, setErr] = useState<string | null>(null);
  const { toast, reloadLocations } = useStore(); const [importing, setImporting] = useState(false);
  const load = () => { setErr(null); rpc<any>('admin_stats', {}).then(setSt).catch(e => setErr(e.message)); };
  useEffect(load, []);
  if (err) return <Notice kind="error">Couldn't load the overview: {err} <button className="btn small" onClick={load}>Retry</button></Notice>;
  if (!st) return <Loading />;
  const n = (k: string) => Number((st as any)?.[k] ?? 0);
  const runImport = async () => {
    setImporting(true);
    try { const r = await importOsm(); toast(`Imported ${r.inserted} places from OpenStreetMap`); reloadLocations(); load(); }
    catch (e: any) { toast(e.message, 'error'); } finally { setImporting(false); }
  };
  // Setup steps, in the order a new campus needs them. Only unfinished steps are shown.
  const steps: { done: boolean; title: string; text: string; action: React.ReactNode }[] = [
    { done: n('locations') > 0, title: 'Import campus buildings', text: 'Pull named buildings from OpenStreetMap. They arrive marked unverified.',
      action: <button className="btn small primary" disabled={importing} onClick={runImport}>{importing ? <span className="spinner" /> : <Icon name="download" />}Import</button> },
    { done: n('verified_locations') > 0, title: 'Verify your first places', text: 'Check names and positions on the ground, then mark them verified.', action: <a className="btn small" href="#/admin/locations">Open places</a> },
    { done: n('guide_items') > 0, title: 'Add guide content', text: 'Registration, orientation and services, each linked to its official source.', action: <a className="btn small" href="#/admin/resources">Add guide</a> },
    { done: n('published_announcements') > 0, title: 'Post your first update', text: 'Share an official announcement with everyone on this campus.', action: <a className="btn small" href="#/admin/announcements">New update</a> },
  ];
  const todo = steps.filter(x => !x.done); const doneCount = steps.length - todo.length;
  const tiles: [string, string, number, string, string][] = [
    ['user', 'Users', n('users'), `${n('verified_users')} with verified email`, '#/admin/users'],
    ['pin', 'Places', n('locations'), `${n('verified_locations')} verified`, '#/admin/locations'],
    ['flag', 'Open reports', n('open_reports'), n('open_reports') ? 'need review' : 'nothing to review', '#/admin/reports'],
    ['bell', 'Updates', n('published_announcements'), `${n('pending_announcements')} awaiting approval`, '#/admin/announcements'],
    ['book', 'Guide items', n('guide_items'), 'published', '#/admin/resources'],
    ['bus', 'Shuttles live', n('live_shuttles'), `${n('shuttle_routes')} active routes`, '#/admin/shuttles'],
    ['calendar', 'Timetable courses', n('courses'), 'added by students', '#/admin/analytics'],
  ];
  return (
    <>
      {todo.length > 0 && (
        <section className="card setup" aria-labelledby="setup-h">
          <div className="row"><h2 id="setup-h" style={{ flex: 1 }}>Get your campus ready</h2><span className="sub">{doneCount} of {steps.length} done</span></div>
          <div className="progress" style={{ margin: '10px 0 6px' }}><i style={{ width: `${(doneCount / steps.length) * 100}%` }} /></div>
          <ol className="setup-steps">
            {steps.map((x, i) => !x.done && (
              <li key={i}><span className="step-n" aria-hidden="true">{i + 1}</span>
                <div style={{ flex: 1, minWidth: 0 }}><b>{x.title}</b><div className="sub">{x.text}</div></div>{x.action}</li>
            ))}
          </ol>
        </section>
      )}
      <div className="stat-grid admin-stats">{tiles.map(([ic, l, v, sub, href]) => (
        <a key={l} className="stat" href={href}><span className="stat-top"><i className="stat-ic"><Icon name={ic} /></i>{l}</span><b>{(v ?? 0).toLocaleString()}</b><small>{sub}</small></a>
      ))}</div>
    </>
  );
}

// ───────── Emergency contacts ─────────
function EmergencyAdmin() {
  const { toast } = useStore();
  const { rows, err, load } = useRows<any>('emergency_contacts', 'select=*&order=sort_order.asc');
  const [edit, setEdit] = useState<any | null>(null);
  const save = async () => {
    const e = edit; const body = { name: e.name?.trim(), category: e.category, phone: blank(e.phone || ''), is_emergency: !!e.is_emergency, description: blank(e.description || ''), source_label: e.source_label?.trim(), source_url: e.source_url?.trim(), checked_at: e.checked_at || new Date().toISOString().slice(0, 10), sort_order: Number(e.sort_order ?? 100), is_published: e.is_published ?? true };
    if (!body.name || !body.source_label || !body.source_url) { toast('Name and a source (label + URL) are required', 'error'); return; }
    try { if (e.id) await db('emergency_contacts', `id=eq.${e.id}`, { method: 'PATCH', body, prefer: 'return=minimal' }); else await db('emergency_contacts', '', { method: 'POST', body, prefer: 'return=minimal' }); setEdit(null); load(); toast('Saved'); } catch (x: any) { toast(x.message, 'error'); }
  };
  return (
    <>
      <div className="row" style={{ marginBottom: 12 }}><span className="sub">Every number must cite the page you checked it against.</span><span className="spacer" /><button className="btn" onClick={() => setEdit({ category: 'campus', is_emergency: true, is_published: true, sort_order: 100 })}><Icon name="plus" />Add contact</button></div>
      {edit && (
        <div className="card" style={{ marginBottom: 12 }}>
          <Input label="Name" value={edit.name || ''} onChange={e => setEdit({ ...edit, name: e.target.value })} />
          <div className="row wrap"><div className="field"><label>Category</label><select className="input" value={edit.category} onChange={e => setEdit({ ...edit, category: e.target.value })}>{['national', 'medical', 'security', 'counselling', 'campus', 'other'].map(c => <option key={c}>{c}</option>)}</select></div>
            <Input label="Phone" value={edit.phone || ''} onChange={e => setEdit({ ...edit, phone: e.target.value })} /></div>
          <Text label="Description" value={edit.description || ''} onChange={e => setEdit({ ...edit, description: e.target.value })} />
          <div className="row wrap"><Input label="Source label" value={edit.source_label || ''} onChange={e => setEdit({ ...edit, source_label: e.target.value })} /><Input label="Source URL" type="url" value={edit.source_url || ''} onChange={e => setEdit({ ...edit, source_url: e.target.value })} /><Input label="Checked on" type="date" value={edit.checked_at || ''} onChange={e => setEdit({ ...edit, checked_at: e.target.value })} /></div>
          <div className="row wrap"><label className="row" style={{ gap: 8 }}><input type="checkbox" checked={!!edit.is_emergency} onChange={e => setEdit({ ...edit, is_emergency: e.target.checked })} />Emergency line</label>
            <label className="row" style={{ gap: 8 }}><input type="checkbox" checked={edit.is_published ?? true} onChange={e => setEdit({ ...edit, is_published: e.target.checked })} />Published</label>
            <Input label="Order" type="number" value={edit.sort_order ?? 100} onChange={e => setEdit({ ...edit, sort_order: e.target.value })} /></div>
          <div className="row"><button className="btn primary" onClick={save}>Save</button><button className="btn ghost" onClick={() => setEdit(null)}>Cancel</button></div>
        </div>
      )}
      {err && <Notice kind="error">{err}</Notice>}
      {!rows && !err && <Loading />}
      <div className="list">{rows?.map(r => <div key={r.id} className="card row"><div style={{ flex: 1 }}><b>{r.name}</b> {r.phone && <span className="tag">{r.phone}</span>}<div className="sub">{r.category} · {r.is_emergency ? 'emergency' : 'info line'} · {r.is_published ? 'published' : 'hidden'} · {r.source_label}</div></div><button className="btn small" onClick={() => setEdit(r)}><Icon name="edit" /></button></div>)}</div>
    </>
  );
}

// ───────── Shuttles ─────────
function ShuttlesAdmin() {
  const { toast, geo, startGeo } = useStore();
  const routes = useRows<any>('shuttle_routes', 'select=*&order=name.asc');
  const vehicles = useRows<any>('shuttle_vehicles', 'select=id,label,route_id,is_active,tracker_added_at,tracker_note&order=label.asc');
  const [linkFor, setLinkFor] = useState<any | null>(null);
  const stops = useRows<any>('shuttle_stops', 'select=*&order=route_id.asc,seq.asc');
  const [r, setR] = useState<any | null>(null); const [v, setV] = useState<any | null>(null); const [st, setSt] = useState<any | null>(null);
  const saveRoute = async () => { const body = { name: r.name?.trim(), color: r.color || '#0ea5e9', description: blank(r.description || ''), hours: blank(r.hours || ''), source_label: blank(r.source_label || ''), source_url: blank(r.source_url || ''), is_active: r.is_active ?? true };
    if (!body.name) return toast('Route name required', 'error');
    try { if (r.id) await db('shuttle_routes', `id=eq.${r.id}`, { method: 'PATCH', body, prefer: 'return=minimal' }); else await db('shuttle_routes', '', { method: 'POST', body, prefer: 'return=minimal' }); setR(null); routes.load(); toast('Route saved'); } catch (e: any) { toast(e.message, 'error'); } };
  const saveVehicle = async () => { const body = { label: v.label?.trim(), route_id: v.route_id || null, is_active: v.is_active ?? true };
    if (!body.label) return toast('Vehicle label required', 'error');
    try { if (v.id) await db('shuttle_vehicles', `id=eq.${v.id}`, { method: 'PATCH', body, prefer: 'return=minimal' }); else await db('shuttle_vehicles', '', { method: 'POST', body, prefer: 'return=minimal' }); setV(null); vehicles.load(); toast('Vehicle saved'); } catch (e: any) { toast(e.message, 'error'); } };
  const saveStop = async () => { const body = { route_id: st.route_id, seq: Number(st.seq), name: st.name?.trim(), lat: Number(st.lat), lng: Number(st.lng) };
    if (!body.route_id || !body.name || !Number.isFinite(body.lat) || !Number.isFinite(body.lng)) return toast('Route, name and coordinates required', 'error');
    try { if (st.id) await db('shuttle_stops', `id=eq.${st.id}`, { method: 'PATCH', body, prefer: 'return=minimal' }); else await db('shuttle_stops', '', { method: 'POST', body, prefer: 'return=minimal' }); setSt(null); stops.load(); toast('Stop saved'); } catch (e: any) { toast(e.message, 'error'); } };
  const del = async (table: string, id: string, reload: () => void) => { if (!confirm('Delete this item?')) return; try { await db(table, `id=eq.${id}`, { method: 'DELETE', prefer: 'return=minimal' }); reload(); } catch (e: any) { toast(e.message, 'error'); } };
  return (
    <>
      <p className="hint">Enter routes and stops only as confirmed with the {CAMPUS.short} transport office. Each bus reports its own position in one of two ways: a <b>GPS tracker</b> linked below (a tracker device, or the free Traccar Client app on a phone that stays in the bus — keeps working with the screen off), or a driver with the <b>driver</b> role sharing from Shuttles → Driver mode (screen must stay on).</p>
      <div className="section-title row">Routes<span className="spacer" /><button className="btn small" onClick={() => setR({ color: '#0ea5e9', is_active: true })}><Icon name="plus" />Route</button></div>
      {r && <div className="card"><Input label="Route name" value={r.name || ''} onChange={e => setR({ ...r, name: e.target.value })} /><div className="row wrap"><div className="field"><label>Colour</label><input className="input" type="color" value={r.color || '#0ea5e9'} onChange={e => setR({ ...r, color: e.target.value })} /></div><Input label="Hours (verified)" value={r.hours || ''} onChange={e => setR({ ...r, hours: e.target.value })} /></div>
        <Text label="Description" value={r.description || ''} onChange={e => setR({ ...r, description: e.target.value })} /><div className="row wrap"><Input label="Source label" value={r.source_label || ''} onChange={e => setR({ ...r, source_label: e.target.value })} /><Input label="Source URL" value={r.source_url || ''} onChange={e => setR({ ...r, source_url: e.target.value })} /></div>
        <label className="row" style={{ gap: 8 }}><input type="checkbox" checked={r.is_active ?? true} onChange={e => setR({ ...r, is_active: e.target.checked })} />Active</label>
        <div className="row"><button className="btn primary" onClick={saveRoute}>Save</button><button className="btn ghost" onClick={() => setR(null)}>Cancel</button></div></div>}
      <div className="list">{routes.rows?.map(x => <div key={x.id} className="card row"><span className="route-dot" style={{ ['--c' as any]: x.color }} /><b style={{ flex: 1 }}>{x.name}</b><button className="btn small" onClick={() => setR(x)}><Icon name="edit" /></button><button className="btn small" onClick={() => del('shuttle_routes', x.id, routes.load)}><Icon name="trash" /></button></div>)}</div>
      {routes.rows?.length === 0 && <Empty icon="bus" title="No routes yet" />}

      <div className="section-title row">Stops<span className="spacer" /><button className="btn small" disabled={!routes.rows?.length} onClick={() => setSt({ route_id: routes.rows?.[0]?.id, seq: (stops.rows?.length || 0) + 1 })}><Icon name="plus" />Stop</button></div>
      {st && <div className="card"><div className="row wrap"><div className="field"><label>Route</label><select className="input" value={st.route_id} onChange={e => setSt({ ...st, route_id: e.target.value })}>{routes.rows?.map(x => <option key={x.id} value={x.id}>{x.name}</option>)}</select></div><Input label="Order" type="number" value={st.seq} onChange={e => setSt({ ...st, seq: e.target.value })} /></div>
        <Input label="Stop name" value={st.name || ''} onChange={e => setSt({ ...st, name: e.target.value })} />
        <div className="row wrap"><Input label="Latitude" value={st.lat ?? ''} onChange={e => setSt({ ...st, lat: e.target.value })} /><Input label="Longitude" value={st.lng ?? ''} onChange={e => setSt({ ...st, lng: e.target.value })} />
          <button className="btn small" style={{ alignSelf: 'center' }} onClick={() => { startGeo(); if (geo.status === 'ok') setSt({ ...st, lat: geo.pos[0].toFixed(6), lng: geo.pos[1].toFixed(6) }); else toast('Getting your GPS position… tap again in a moment'); }}><Icon name="locate" />Use my position</button></div>
        <div className="row"><button className="btn primary" onClick={saveStop}>Save</button><button className="btn ghost" onClick={() => setSt(null)}>Cancel</button></div></div>}
      <div className="list">{stops.rows?.map(x => <div key={x.id} className="card row"><span className="tag">{x.seq}</span><b style={{ flex: 1 }}>{x.name}</b><span className="sub">{routes.rows?.find(r2 => r2.id === x.route_id)?.name}</span><button className="btn small" onClick={() => setSt(x)}><Icon name="edit" /></button><button className="btn small" onClick={() => del('shuttle_stops', x.id, stops.load)}><Icon name="trash" /></button></div>)}</div>

      <div className="section-title row">Vehicles<span className="spacer" /><button className="btn small" onClick={() => setV({ is_active: true, route_id: routes.rows?.[0]?.id })}><Icon name="plus" />Vehicle</button></div>
      {v && <div className="card"><Input label="Label (e.g. fleet no.)" value={v.label || ''} onChange={e => setV({ ...v, label: e.target.value })} /><div className="field"><label>Route</label><select className="input" value={v.route_id || ''} onChange={e => setV({ ...v, route_id: e.target.value })}><option value="">None</option>{routes.rows?.map(x => <option key={x.id} value={x.id}>{x.name}</option>)}</select></div>
        <label className="row" style={{ gap: 8 }}><input type="checkbox" checked={v.is_active ?? true} onChange={e => setV({ ...v, is_active: e.target.checked })} />Active</label>
        <div className="row"><button className="btn primary" onClick={saveVehicle}>Save</button><button className="btn ghost" onClick={() => setV(null)}>Cancel</button></div></div>}
      {linkFor && <TrackerSetup vehicle={linkFor} onDone={() => { setLinkFor(null); vehicles.load(); }} />}
      <div className="list">{vehicles.rows?.map(x => <div key={x.id} className="card">
        <div className="row"><Icon name="bus" style={{ width: 18 }} /><b style={{ flex: 1 }}>{x.label}</b><span className="sub">{routes.rows?.find(r2 => r2.id === x.route_id)?.name || 'no route'}</span><button className="btn small" onClick={() => setV(x)} aria-label={`Edit ${x.label}`}><Icon name="edit" /></button><button className="btn small" onClick={() => del('shuttle_vehicles', x.id, vehicles.load)} aria-label={`Delete ${x.label}`}><Icon name="trash" /></button></div>
        <div className="row wrap" style={{ marginTop: 8, gap: 8 }}>
          {x.tracker_added_at ? <span className="tag ok"><Icon name="check" />GPS tracker linked {fmtDate(x.tracker_added_at)}{x.tracker_note ? ` · ${x.tracker_note}` : ''}</span> : <span className="tag">No GPS tracker</span>}
          <span className="spacer" />
          <button className="btn small" onClick={() => setLinkFor(x)}><Icon name="link" />{x.tracker_added_at ? 'Replace tracker' : 'Link GPS tracker'}</button>
          {x.tracker_added_at && <button className="btn small ghost" onClick={async () => { if (!confirm(`Unlink the tracker from ${x.label}? It will stop appearing on the map.`)) return; try { await rpc('set_vehicle_tracker', { p_vehicle: x.id, p_hash: null }); vehicles.load(); toast('Tracker unlinked'); } catch (e: any) { toast(e.message, 'error'); } }}>Unlink</button>}
        </div>
      </div>)}</div>
    </>
  );
}

// A random device id for one vehicle's tracker. Only its SHA-256 hash is stored; the id itself is shown once.
async function sha256Hex(text: string) {
  const d = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text));
  return Array.from(new Uint8Array(d), b => b.toString(16).padStart(2, '0')).join('');
}
function newDeviceId() {
  const b = new Uint8Array(24); crypto.getRandomValues(b);
  return Array.from(b, x => 'abcdefghjkmnpqrstuvwxyz23456789'[x % 31]).join('').replace(/(.{6})(?=.)/g, '$1-');
}
function TrackerSetup({ vehicle, onDone }: { vehicle: any; onDone: () => void }) {
  const { toast, shuttles } = useStore();
  const [note, setNote] = useState('');
  const [id, setId] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const url = `${CONFIG.API_URL}/tracker`;
  const live = shuttles.find(p => p.vehicle_id === vehicle.id && p.source === 'tracker');
  const create = async () => {
    setBusy(true);
    try { const dev = newDeviceId(); await rpc('set_vehicle_tracker', { p_vehicle: vehicle.id, p_hash: await sha256Hex(dev), p_note: note.trim() || null }); setId(dev); }
    catch (e: any) { toast(e.message, 'error'); } finally { setBusy(false); }
  };
  const copy = (t: string) => navigator.clipboard?.writeText(t).then(() => toast('Copied'), () => toast('Copy failed — select and copy it by hand', 'error'));
  return (
    <div className="card" style={{ marginBottom: 10 }}>
      <div className="row"><h3 style={{ flex: 1, margin: 0 }}>GPS tracker for {vehicle.label}</h3><button className="icon-btn" onClick={onDone} aria-label="Close"><Icon name="close" /></button></div>
      {!id ? <>
        <p className="sub">A tracker sends this bus’s position to the app on its own, every few seconds, like the trackers on a bike-share fleet. {vehicle.tracker_added_at && <b>Linking a new tracker stops the old one from working.</b>}</p>
        <Input label="What is the tracker? (optional)" placeholder="e.g. Traccar Client on Samsung A05, or a GPS tracker device" value={note} onChange={e => setNote(e.target.value)} />
        <button className="btn primary" disabled={busy} onClick={create}>{busy ? <span className="spinner" /> : <Icon name="link" />}Create device ID</button>
      </> : <>
        <Notice kind="warn">Copy this device ID now. It is shown only once; if it’s lost, link a new tracker.</Notice>
        <div className="field"><label>Device ID</label><div className="row"><code className="tracker-secret" style={{ flex: 1 }}>{id}</code><button className="btn small" onClick={() => copy(id)}>Copy</button></div></div>
        <div className="field"><label>Server URL</label><div className="row"><code className="tracker-secret" style={{ flex: 1 }}>{url}</code><button className="btn small" onClick={() => copy(url)}>Copy</button></div></div>
        <b style={{ display: 'block', marginTop: 10 }}>Phone that stays in the bus (free)</b>
        <ol className="setup-steps">
          <li>Install <b>Traccar Client</b> from the Play Store or App Store on a phone with mobile data that stays in this bus, plugged into a charger.</li>
          <li>Set <b>Device identifier</b> to the device ID and <b>Server URL</b> to the server URL above.</li>
          <li>Set location accuracy to <b>High</b> and the interval to <b>5 seconds</b>, allow location <b>all the time</b>, and turn off battery optimisation for the app.</li>
          <li>Switch <b>Service status</b> on. It keeps reporting with the screen off.</li>
        </ol>
        <b style={{ display: 'block', marginTop: 10 }}>GPS tracker device</b>
        <ol className="setup-steps">
          <li>Trackers that can send HTTP (OsmAnd protocol): point them at <code>{url}?id=DEVICE_ID&amp;lat=…&amp;lon=…&amp;timestamp=…&amp;speed=…&amp;bearing=…</code></li>
          <li>Common SIM trackers (GT06, Teltonika and similar) talk to a Traccar server instead; set that server to forward positions to the same URL, with this device ID as <code>id</code>.</li>
        </ol>
        <div className={`live-strip ${live ? 'on' : ''}`} style={{ marginTop: 12 }} role="status">
          {live ? <><span className="pulse" /><b>Receiving positions from this tracker</b></> : <><span className="spinner" /><span>Waiting for the first position… (buses outside the campus area are ignored)</span></>}
        </div>
        <button className="btn block" onClick={onDone}>Done</button>
      </>}
    </div>
  );
}

// ───────── Team (admins only) ─────────
function TeamAdmin() {
  const { toast } = useStore();
  const [team, setTeam] = useState<any[] | null>(null);
  const invites = useRows<any>('admin_invites', 'select=*&order=created_at.desc');
  const [email, setEmail] = useState(''); const [role, setRole] = useState('editor');
  const load = () => rpc<any[]>('admin_team', {}).then(setTeam).catch(e => toast(e.message, 'error'));
  useEffect(() => { load(); }, []);
  const invite = async () => {
    const em = email.trim().toLowerCase(); if (!/^\S+@\S+\.\S+$/.test(em)) return toast('Enter a valid email', 'error');
    try { await db('admin_invites', 'on_conflict=email', { method: 'POST', body: { email: em, role }, prefer: 'resolution=merge-duplicates,return=minimal' }); setEmail(''); invites.load(); toast(`${em} will become ${role} after they verify their email and sign in`); } catch (e: any) { toast(e.message, 'error'); }
  };
  const setUserRole = async (user_id: string, r: string | null) => {
    try { if (r) await db('app_roles', `user_id=eq.${user_id}`, { method: 'PATCH', body: { role: r }, prefer: 'return=minimal' }); else await db('app_roles', `user_id=eq.${user_id}`, { method: 'DELETE', prefer: 'return=minimal' }); load(); toast('Role updated'); } catch (e: any) { toast(e.message, 'error'); }
  };
  return (
    <>
      <div className="card">
        <h3>Grant a role</h3>
        <p className="sub">The person gets the role automatically once they sign in with this email and verify it.</p>
        <div className="row wrap"><input className="input" style={{ flex: 2, minWidth: 200 }} type="email" placeholder="name@example.com" value={email} onChange={e => setEmail(e.target.value)} />
          <select className="input" style={{ flex: 1, minWidth: 120 }} value={role} onChange={e => setRole(e.target.value)}><option value="editor">Editor</option><option value="driver">Shuttle driver</option><option value="admin">Admin</option></select>
          <button className="btn primary" onClick={invite}>Grant</button></div>
      </div>
      <div className="section-title">Team</div>
      {!team && <Loading />}
      <div className="list">{team?.map(t => (
        <div key={t.user_id} className="card row"><div style={{ flex: 1, minWidth: 0 }}><b>{t.name || t.email}</b><div className="sub">{t.email}</div></div>
          <select className="input" style={{ width: 'auto' }} value={t.role} onChange={e => setUserRole(t.user_id, e.target.value)}><option value="editor">Editor</option><option value="driver">Driver</option><option value="admin">Admin</option></select>
          <button className="btn small" onClick={() => setUserRole(t.user_id, null)} aria-label="Remove role"><Icon name="trash" /></button></div>
      ))}</div>
      <div className="section-title">Pending grants</div>
      <div className="list">{invites.rows?.map(i => <div key={i.email} className="card row"><b style={{ flex: 1 }}>{i.email}</b><span className="tag">{i.role}</span>
        <button className="btn small" onClick={async () => { await db('admin_invites', `email=eq.${encodeURIComponent(i.email)}`, { method: 'DELETE', prefer: 'return=minimal' }).catch(() => {}); invites.load(); }}><Icon name="trash" /></button></div>)}</div>
    </>
  );
}


// ───────── Place picker used by the editors below ─────────
function PlacePick({ value, onChange, label = 'Building / place' }: { value: string | null; onChange: (id: string | null) => void; label?: string }) {
  const { byId } = useStore();
  return <div className="field"><label>{label}</label>{value ? <div className="chip-sel"><Icon name="pin" />{byId.get(value)?.name || 'Selected place'}<button className="icon-btn sm" aria-label="Clear" onClick={() => onChange(null)}><Icon name="close" /></button></div> : <SearchBox onPick={l => onChange(l.id)} placeholder="Search the directory…" />}</div>;
}
const SRC = ({ v, set }: { v: any; set: (x: any) => void }) => (
  <div className="row wrap"><Input label="Source label (required)" value={v.source_label || ''} onChange={e => set({ ...v, source_label: e.target.value })} /><Input label="Source URL" type="url" value={v.source_url || ''} onChange={e => set({ ...v, source_url: e.target.value })} /></div>
);

// ───────── Insights (aggregate counts only) ─────────
function Insights() {
  const [d, setD] = useState<any>(null); const [err, setErr] = useState(''); const [days, setDays] = useState(30);
  useEffect(() => { setD(null); rpc<any>('admin_insights', { p_days: days }).then(setD).catch(e => setErr(e.message)); }, [days]);
  if (err) return <Notice kind="error">{err}</Notice>;
  const totals: Record<string, number> = {}; for (const r of d?.daily || []) totals[r.event] = (totals[r.event] || 0) + r.n;
  const opens = (d?.daily || []).filter((r: any) => r.event === 'app_open'); const max = Math.max(1, ...opens.map((r: any) => r.n));
  const L: Record<string, string> = { app_open: 'App opens', search: 'Searches', place_view: 'Places viewed', route: 'Routes planned', nav_start: 'Navigations started', nav_arrive: 'Arrivals', ai_question: 'AI questions', install: 'Installs' };
  return (
    <>
      <div className="row" style={{ marginBottom: 12 }}><span className="sub">Anonymous daily counts — no personal data or search text is stored.</span><span className="spacer" /><div className="seg">{[7, 30, 90].map(n => <button key={n} aria-pressed={days === n} onClick={() => setDays(n)}>{n}d</button>)}</div></div>
      {!d ? <Loading /> : <>
        <div className="stat-grid">{Object.keys(L).map(k => <div key={k} className="stat"><span>{L[k]}</span><b>{totals[k] || 0}</b></div>)}</div>
        <div className="card"><h3>App opens per day</h3>{opens.length === 0 ? <p className="sub">No data yet.</p> : <div className="bars">{opens.map((r: any) => <div key={r.day} title={`${r.day}: ${r.n}`}><i style={{ height: `${(r.n / max) * 100}%` }} /></div>)}</div>}</div>
        <div className="row wrap" style={{ alignItems: 'stretch', marginTop: 10 }}>
          {[['Top destinations (routes)', d.top_destinations], ['Most viewed places', d.top_viewed]].map(([t, list]: any) => (
            <div key={t} className="card" style={{ flex: 1, minWidth: 240, marginTop: 0 }}><h3>{t}</h3>{list.length === 0 ? <p className="sub">No data yet.</p> : <ol className="rank">{list.map((x: any) => <li key={x.name}><span>{x.name}</span><b>{x.n}</b></li>)}</ol>}</div>))}
        </div>
      </>}
    </>
  );
}

// ───────── Rooms ─────────
function RoomsAdmin() {
  const { toast, byId } = useStore();
  const { rows, err, load } = useRows<any>('rooms', 'select=*&order=code.asc&limit=1000');
  const [e, setE] = useState<any | null>(null); const [q, setQ] = useState('');
  const save = async () => {
    const body = { location_id: e.location_id, code: e.code?.trim(), name: blank(e.name || ''), floor: blank(e.floor || ''), capacity: e.capacity ? Number(e.capacity) : null, directions: blank(e.directions || ''),
      source_label: e.source_label?.trim(), source_url: blank(e.source_url || ''), verification: e.verification || 'unverified', is_published: e.is_published ?? true };
    if (!body.location_id || !body.code || !body.source_label) return toast('Building, room code and source are required', 'error');
    try { if (e.id) await db('rooms', `id=eq.${e.id}`, { method: 'PATCH', body, prefer: 'return=minimal' }); else await db('rooms', '', { method: 'POST', body, prefer: 'return=minimal' }); setE(null); load(); toast('Room saved'); } catch (x: any) { toast(x.message, 'error'); }
  };
  const shown = (rows || []).filter(r => !q || `${r.code} ${r.name || ''} ${byId.get(r.location_id)?.name || ''}`.toLowerCase().includes(q.toLowerCase()));
  return (
    <>
      <div className="row" style={{ marginBottom: 12 }}><input className="input" style={{ flex: 1 }} placeholder="Filter rooms…" value={q} onChange={x => setQ(x.target.value)} /><button className="btn" onClick={() => setE({ verification: 'unverified', is_published: true })}><Icon name="plus" />Room</button></div>
      {e && <div className="card" style={{ marginBottom: 12 }}>
        <PlacePick value={e.location_id || null} onChange={id => setE({ ...e, location_id: id })} />
        <div className="row wrap"><Input label="Room code" placeholder="e.g. JQB 23" value={e.code || ''} onChange={x => setE({ ...e, code: x.target.value })} /><Input label="Name (optional)" value={e.name || ''} onChange={x => setE({ ...e, name: x.target.value })} /></div>
        <div className="row wrap"><Input label="Floor" placeholder="e.g. First floor" value={e.floor || ''} onChange={x => setE({ ...e, floor: x.target.value })} /><Input label="Capacity" type="number" value={e.capacity || ''} onChange={x => setE({ ...e, capacity: x.target.value })} /></div>
        <Text label="How to find it inside" value={e.directions || ''} onChange={x => setE({ ...e, directions: x.target.value })} />
        <SRC v={e} set={setE} />
        <div className="row wrap"><label className="row" style={{ gap: 8 }}><input type="checkbox" checked={e.verification === 'verified'} onChange={x => setE({ ...e, verification: x.target.checked ? 'verified' : 'unverified' })} />Verified on site</label>
          <label className="row" style={{ gap: 8 }}><input type="checkbox" checked={e.is_published ?? true} onChange={x => setE({ ...e, is_published: x.target.checked })} />Published</label></div>
        <div className="row"><button className="btn primary" onClick={save}>Save</button><button className="btn ghost" onClick={() => setE(null)}>Cancel</button></div></div>}
      {err && <Notice kind="error">{err}</Notice>}{!rows && !err && <Loading />}
      {rows?.length === 0 && <Empty icon="door" title="No rooms yet">Add lecture rooms so students can search “JQB 23” and get directions to the right building.</Empty>}
      <div className="list">{shown.slice(0, 300).map(r => <div key={r.id} className="card row"><div style={{ flex: 1, minWidth: 0 }}><b>{r.code}</b>{r.name ? ` · ${r.name}` : ''}<div className="sub">{byId.get(r.location_id)?.name}{r.floor ? ` · ${r.floor}` : ''} · {r.verification}{r.is_published ? '' : ' · hidden'}</div></div>
        <button className="btn small" onClick={() => setE(r)}><Icon name="edit" /></button><button className="btn small" onClick={async () => { if (confirm(`Delete ${r.code}?`)) { await db('rooms', `id=eq.${r.id}`, { method: 'DELETE', prefer: 'return=minimal' }).catch(x => toast(x.message, 'error')); load(); } }}><Icon name="trash" /></button></div>)}</div>
    </>
  );
}

// ───────── Opening hours ─────────
const WD = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];
function HoursAdmin() {
  const { toast } = useStore();
  const [loc, setLoc] = useState<string | null>(null); const [rows, setRows] = useState<any[] | null>(null);
  const [form, setForm] = useState<any>({ days: [1, 2, 3, 4, 5], opens: '08:00', closes: '17:00', checked_at: new Date().toISOString().slice(0, 10) });
  const load = (id: string) => db<any[]>('location_hours', `select=*&location_id=eq.${id}&order=weekday.asc,opens.asc`).then(setRows).catch(e => toast(e.message, 'error'));
  useEffect(() => { if (loc) load(loc); else setRows(null); }, [loc]);
  const add = async () => {
    if (!loc || !form.days.length || !form.source_label?.trim()) return toast('Pick a place, days and a source', 'error');
    if (form.closes <= form.opens) return toast('Closing time must be after opening time', 'error');
    try { await db('location_hours', '', { method: 'POST', prefer: 'return=minimal', body: form.days.map((d: number) => ({ location_id: loc, weekday: d, opens: form.opens, closes: form.closes, note: blank(form.note || ''), source_label: form.source_label.trim(), source_url: blank(form.source_url || ''), checked_at: form.checked_at })) }); load(loc); toast('Hours added'); } catch (x: any) { toast(x.message, 'error'); }
  };
  return (
    <>
      <p className="hint">Only enter hours you've confirmed (signage, official page, or the office itself), and cite where they came from. Students see “Open now” on the place card.</p>
      <PlacePick value={loc} onChange={setLoc} label="Place" />
      {loc && <div className="card">
        <div className="field"><label>Days</label><div className="seg wrap">{WD.map((d, i) => <button key={d} aria-pressed={form.days.includes(i + 1)} onClick={() => setForm({ ...form, days: form.days.includes(i + 1) ? form.days.filter((x: number) => x !== i + 1) : [...form.days, i + 1] })}>{d}</button>)}</div></div>
        <div className="row wrap"><Input label="Opens" type="time" value={form.opens} onChange={e => setForm({ ...form, opens: e.target.value })} /><Input label="Closes" type="time" value={form.closes} onChange={e => setForm({ ...form, closes: e.target.value })} /><Input label="Checked on" type="date" value={form.checked_at} onChange={e => setForm({ ...form, checked_at: e.target.value })} /></div>
        <Input label="Note (optional)" placeholder="e.g. semester time only" value={form.note || ''} onChange={e => setForm({ ...form, note: e.target.value })} />
        <SRC v={form} set={setForm} />
        <button className="btn primary" onClick={add}>Add hours</button>
      </div>}
      {rows && <div className="list" style={{ marginTop: 10 }}>{rows.length === 0 && <p className="sub">No hours yet for this place.</p>}{rows.map(r => <div key={r.id} className="card row"><b style={{ width: 44 }}>{WD[r.weekday - 1]}</b><span style={{ flex: 1 }}>{r.opens.slice(0, 5)}–{r.closes.slice(0, 5)}{r.note ? ` · ${r.note}` : ''}<div className="sub">{r.source_label} · {r.checked_at}</div></span>
        <button className="btn small" onClick={async () => { await db('location_hours', `id=eq.${r.id}`, { method: 'DELETE', prefer: 'return=minimal' }).catch(x => toast(x.message, 'error')); load(loc!); }}><Icon name="trash" /></button></div>)}</div>}
    </>
  );
}

// ───────── Business listings (clearly separated from university facilities) ─────────
function ListingsAdmin() {
  const { toast, reloadLocations } = useStore();
  const { rows, err, load } = useRows<any>('locations', 'select=*&is_listing=eq.true&order=name.asc');
  const [e, setE] = useState<any | null>(null);
  const save = async () => {
    const lat = Number(e.lat), lng = Number(e.lng);
    const body = { name: e.name?.trim(), category: 'business', description: blank(e.description || ''), lat, lng, is_listing: true, is_sponsored: !!e.is_sponsored, listing_phone: blank(e.listing_phone || ''), listing_website: blank(e.listing_website || ''),
      source_label: e.source_label?.trim() || 'Business owner', source_url: blank(e.source_url || ''), verification: e.verification || 'unverified', is_published: e.is_published ?? true, alt_names: [] };
    if (!body.name || !Number.isFinite(lat) || !Number.isFinite(lng)) return toast('Name and map position are required', 'error');
    if (body.listing_website && !/^https:\/\//.test(body.listing_website)) return toast('Website must start with https://', 'error');
    try { if (e.id) await db('locations', `id=eq.${e.id}`, { method: 'PATCH', body, prefer: 'return=minimal' }); else await db('locations', '', { method: 'POST', body, prefer: 'return=minimal' }); setE(null); load(); reloadLocations(); toast('Listing saved'); } catch (x: any) { toast(x.message, 'error'); }
  };
  return (
    <>
      <p className="hint">Listings (shops, eateries, printing, salons…) show a “Business listing” or “Sponsored” label and are never mixed with official university information. Verify the business exists before publishing.</p>
      <button className="btn" style={{ marginBottom: 12 }} onClick={() => setE({ is_published: true })}><Icon name="plus" />New listing</button>
      {e && <div className="card" style={{ marginBottom: 12 }}>
        <Input label="Business name" value={e.name || ''} onChange={x => setE({ ...e, name: x.target.value })} />
        <Text label="What they offer" value={e.description || ''} onChange={x => setE({ ...e, description: x.target.value })} />
        <div className="row wrap"><Input label="Latitude" value={e.lat ?? ''} onChange={x => setE({ ...e, lat: x.target.value })} /><Input label="Longitude" value={e.lng ?? ''} onChange={x => setE({ ...e, lng: x.target.value })} /></div>
        <div className="row wrap"><Input label="Phone" type="tel" value={e.listing_phone || ''} onChange={x => setE({ ...e, listing_phone: x.target.value })} /><Input label="Website (https://)" value={e.listing_website || ''} onChange={x => setE({ ...e, listing_website: x.target.value })} /></div>
        <SRC v={e} set={setE} />
        <div className="row wrap"><label className="row" style={{ gap: 8 }}><input type="checkbox" checked={!!e.is_sponsored} onChange={x => setE({ ...e, is_sponsored: x.target.checked })} />Sponsored (paid)</label>
          <label className="row" style={{ gap: 8 }}><input type="checkbox" checked={e.verification === 'verified'} onChange={x => setE({ ...e, verification: x.target.checked ? 'verified' : 'unverified' })} />Verified it exists</label>
          <label className="row" style={{ gap: 8 }}><input type="checkbox" checked={e.is_published ?? true} onChange={x => setE({ ...e, is_published: x.target.checked })} />Published</label></div>
        <div className="row"><button className="btn primary" onClick={save}>Save</button><button className="btn ghost" onClick={() => setE(null)}>Cancel</button></div></div>}
      {err && <Notice kind="error">{err}</Notice>}{!rows && !err && <Loading />}
      {rows?.length === 0 && <Empty icon="shop" title="No business listings yet" />}
      <div className="list">{rows?.map(r => <div key={r.id} className="card row"><div style={{ flex: 1, minWidth: 0 }}><b>{r.name}</b> {r.is_sponsored && <span className="tag warn">Sponsored</span>}<div className="sub">{r.listing_phone || 'no phone'} · {r.is_published ? 'published' : 'hidden'}</div></div><button className="btn small" onClick={() => setE(r)}><Icon name="edit" /></button></div>)}</div>
    </>
  );
}

// ───────── Events ─────────
function EventsAdmin() {
  const { toast, byId } = useStore();
  const { rows, err, load } = useRows<any>('events', 'select=*&order=starts_at.desc&limit=300');
  const [e, setE] = useState<any | null>(null);
  const local = (iso: string | null) => { if (!iso) return ''; const d = new Date(iso); const p = (n: number) => String(n).padStart(2, '0'); return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}T${p(d.getHours())}:${p(d.getMinutes())}`; };
  const [flyer, setFlyer] = useState<PreparedFlyer | null>(null); const [dropFlyer, setDropFlyer] = useState(false); const [busy, setBusy] = useState(false);
  const formRef = React.useRef<HTMLDivElement>(null);
  const edit = (x: any) => { setE(x); setFlyer(null); setDropFlyer(false); };
  // The form sits above the list; bring it into view when an event is opened from further down.
  React.useEffect(() => { if (e) requestAnimationFrame(() => formRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' })); }, [e?.id, !!e]);
  const pickFlyer = async (f: File | undefined) => {
    if (!f) return;
    try { const p = await prepareFlyer(f); setFlyer(p); setDropFlyer(false); setE((cur: any) => ({ ...cur, accent: cur?.accent || p.palette[0] || null })); }
    catch (x: any) { toast(x.message, 'error'); }
  };
  // One tap: pick an image and it is saved as this event's flyer straight away (colour picked from it).
  const [quickId, setQuickId] = useState<string | null>(null);
  const quickFlyer = async (r: any, f: File | undefined) => {
    if (!f) return; setQuickId(r.id);
    try {
      const p = await prepareFlyer(f);
      await db('event_flyers', 'on_conflict=event_id', { method: 'POST', body: { event_id: r.id, mime: p.mime, data: p.data, width: p.width, height: p.height }, prefer: 'resolution=merge-duplicates,return=minimal' });
      await db('events', `id=eq.${r.id}`, { method: 'PATCH', body: { flyer_version: Math.floor(Date.now() / 1000), ...(r.accent ? {} : { accent: p.palette[0] || null }) }, prefer: 'return=minimal' });
      toast('Flyer added'); load();
    } catch (x: any) { toast(`Flyer not saved: ${x.message}`, 'error'); } finally { setQuickId(null); }
  };
  const save = async () => {
    const body: any = { title: e.title?.trim(), description: blank(e.description || ''), starts_at: e.starts !== undefined ? (e.starts ? new Date(e.starts).toISOString() : null) : e.starts_at ?? null, ends_at: e.ends !== undefined ? (e.ends ? new Date(e.ends).toISOString() : null) : e.ends_at ?? null,
      location_id: e.location_id || null, venue_text: e.location_id ? null : blank(e.venue_text || ''), organiser: blank(e.organiser || ''), category: e.category || 'general',
      source_label: e.source_label?.trim(), source_url: blank(e.source_url || ''), status: e.status || 'draft' };
    if (FEATURES.campusPuzzle) Object.assign(body, { accent: e.accent || null, ticket_url: blank(e.ticket_url || ''), ticket_note: blank(e.ticket_note || ''), price_note: blank(e.price_note || '') });
    if (!body.source_label) body.source_label = `${APP_NAME} admin`;
    if (!body.title || !body.starts_at) return toast('Add a title and a start time', 'error');
    if (body.ticket_url && !/^https:\/\//i.test(body.ticket_url)) return toast('The ticket link must start with https://', 'error');
    setBusy(true);
    try {
      let id = e.id as string | undefined;
      if (id) await db('events', `id=eq.${id}`, { method: 'PATCH', body, prefer: 'return=minimal' });
      else id = (await db<any[]>('events', 'select=id', { method: 'POST', body, prefer: 'return=representation' }))[0]?.id;
      if (id && flyer) {
        await db('event_flyers', 'on_conflict=event_id', { method: 'POST', body: { event_id: id, mime: flyer.mime, data: flyer.data, width: flyer.width, height: flyer.height }, prefer: 'resolution=merge-duplicates,return=minimal' });
        await db('events', `id=eq.${id}`, { method: 'PATCH', body: { flyer_version: Math.floor(Date.now() / 1000) }, prefer: 'return=minimal' });
      } else if (id && dropFlyer) {
        await db('event_flyers', `event_id=eq.${id}`, { method: 'DELETE', prefer: 'return=minimal' });
        await db('events', `id=eq.${id}`, { method: 'PATCH', body: { flyer_version: null }, prefer: 'return=minimal' });
      }
      edit(null); load(); toast('Event saved');
    } catch (x: any) { toast(x.message, 'error'); } finally { setBusy(false); }
  };
  return (
    <>
      <button className="btn" style={{ marginBottom: 12 }} onClick={() => edit({ category: 'general', status: 'published' })}><Icon name="plus" />New event</button>
      {e && <div className="card" ref={formRef} style={{ marginBottom: 12, scrollMarginTop: 12 }}>
        <Input label="Title" value={e.title || ''} onChange={x => setE({ ...e, title: x.target.value })} />
        <div className="dt-pair"><Input label="Starts" type="datetime-local" value={e.starts ?? local(e.starts_at)} onChange={x => setE({ ...e, starts: x.target.value })} /><Input label="Ends (optional)" type="datetime-local" value={e.ends ?? local(e.ends_at)} onChange={x => setE({ ...e, ends: x.target.value })} /></div>
        <div className="row wrap"><div className="field"><label>Category</label><select className="input" value={e.category} onChange={x => setE({ ...e, category: x.target.value })}>{Object.entries(EVENT_CATS).map(([k, l]) => <option key={k} value={k}>{l}</option>)}</select></div><Input label="Organiser" value={e.organiser || ''} onChange={x => setE({ ...e, organiser: x.target.value })} /></div>
        <PlacePick value={e.location_id || null} onChange={id => setE({ ...e, location_id: id })} label="Venue (from directory)" />
        {!e.location_id && <Input label="…or venue text" value={e.venue_text || ''} onChange={x => setE({ ...e, venue_text: x.target.value })} />}
        <Text label="Description" value={e.description || ''} onChange={x => setE({ ...e, description: x.target.value })} />
        {FEATURES.campusPuzzle && (() => { const cur = flyer?.preview || (!dropFlyer && flyerUrl(e)); const pal = flyer?.palette || []; return (
          <div className="field"><label>Flyer <span className="sub">(Campus Puzzle cuts it into pieces and uses its colours)</span></label>
            <div className="row wrap" style={{ alignItems: 'flex-start', gap: 12 }}>
              {cur ? <img src={cur} alt="Flyer preview" style={{ width: 110, maxHeight: 160, objectFit: 'cover', borderRadius: 10, border: '1px solid var(--line)' }} />
                : <div style={{ width: 110, height: 140, borderRadius: 10, border: '2px dashed var(--line)', display: 'grid', placeItems: 'center', color: 'var(--text-3)', fontSize: '.8rem', textAlign: 'center' }}>No flyer</div>}
              <div style={{ display: 'flex', flexDirection: 'column', gap: 8, minWidth: 0, flex: 1 }}>
                <label className="btn small" style={{ alignSelf: 'flex-start' }}><Icon name="plus" />{cur ? 'Replace flyer' : 'Upload flyer'}<input type="file" accept="image/*" hidden onChange={x => pickFlyer(x.target.files?.[0])} /></label>
                {cur && <button className="btn small ghost" style={{ alignSelf: 'flex-start' }} onClick={() => { setFlyer(null); setDropFlyer(true); }}><Icon name="trash" />Remove flyer</button>}
                <span className="sub">Piece colour{pal.length ? ', picked from the flyer' : ''}:</span>
                <div className="row wrap" style={{ gap: 6 }} role="radiogroup" aria-label="Piece colour">
                  {pal.map(c => <button key={c} role="radio" aria-checked={e.accent === c} aria-label={c} onClick={() => setE({ ...e, accent: c })} style={{ width: 34, height: 34, borderRadius: 9, background: c, border: e.accent === c ? '3px solid var(--text)' : '2px solid var(--surface)', boxShadow: '0 0 0 1px var(--line)', cursor: 'pointer' }} />)}
                  <input type="color" aria-label="Custom piece colour" value={e.accent || '#1d4ed8'} onChange={x => setE({ ...e, accent: x.target.value.toLowerCase() })} style={{ width: 40, height: 36, padding: 2, borderRadius: 9, border: '1px solid var(--line)', background: 'var(--surface)' }} />
                  {e.accent && <button className="btn small ghost" onClick={() => setE({ ...e, accent: null })}>Automatic</button>}
                </div>
              </div>
            </div></div>); })()}
        {FEATURES.campusPuzzle && <>
          <Input label="Ticket link (official seller, https://…)" value={e.ticket_url || ''} onChange={x => setE({ ...e, ticket_url: x.target.value })} />
          <div className="row wrap"><Input label="Prices (optional)" placeholder="e.g. From GH¢200" value={e.price_note || ''} onChange={x => setE({ ...e, price_note: x.target.value })} /><Input label="Other ways to buy (optional)" placeholder="e.g. Dial *714*2026#" value={e.ticket_note || ''} onChange={x => setE({ ...e, ticket_note: x.target.value })} /></div>
        </>}
        <SRC v={e} set={setE} />
        <div className="field"><label>Status</label><div className="seg">{['draft', 'published', 'cancelled'].map(st => <button key={st} aria-pressed={e.status === st} onClick={() => setE({ ...e, status: st })}>{st}</button>)}</div></div>
        <div className="row"><button className="btn primary" onClick={save} disabled={busy}>{busy ? <span className="spinner" /> : null}Save</button><button className="btn ghost" onClick={() => edit(null)}>Cancel</button></div></div>}
      {err && <Notice kind="error">{err}</Notice>}{!rows && !err && <Loading />}
      {rows?.length === 0 && <Empty icon="event" title="No events yet" />}
      <div className="list">{rows?.map(r => <div key={r.id} className="card row">{FEATURES.campusPuzzle && (flyerUrl(r) ? <img src={flyerUrl(r)!} alt="" style={{ width: 44, height: 56, objectFit: 'cover', borderRadius: 8, flex: 'none' }} /> : <div aria-hidden="true" style={{ width: 44, height: 56, borderRadius: 8, flex: 'none', border: '2px dashed var(--line)' }} />)}<div style={{ flex: 1, minWidth: 0 }}><b>{r.title}</b><div className="sub">{new Date(r.starts_at).toLocaleString()} · {(r.location_id && byId.get(r.location_id)?.name) || r.venue_text || 'no venue'} · <b>{r.status}</b></div></div>{FEATURES.campusPuzzle && <label className="btn small primary" aria-label={`${flyerUrl(r) ? 'Replace' : 'Add'} flyer for ${r.title}`} style={{ cursor: 'pointer' }}>{quickId === r.id ? <span className="spinner" /> : <Icon name="plus" />}{flyerUrl(r) ? 'Replace flyer' : 'Add flyer'}<input type="file" accept="image/*" hidden onChange={x => { quickFlyer(r, x.target.files?.[0]); x.target.value = ''; }} /></label>}<button className="btn small" onClick={() => edit(r)}><Icon name="edit" /></button>
        <button className="btn small" onClick={async () => { if (confirm('Delete this event?')) { await db('events', `id=eq.${r.id}`, { method: 'DELETE', prefer: 'return=minimal' }).catch(x => toast(x.message, 'error')); load(); } }}><Icon name="trash" /></button></div>)}</div>
    </>
  );
}

// ───────── Analytics (from admin_analytics) ─────────
const EV_LABEL: Record<string, string> = {
  app_open: 'App opens', search: 'Searches', place_view: 'Places viewed', route: 'Routes planned', nav_start: 'Navigations started', nav_arrive: 'Arrivals',
  ai_question: 'AI questions', install: 'Installs', sign_up: 'Sign-ups', sign_in: 'Sign-ins', course_add: 'Courses added', class_add: 'Class times added',
  exam_add: 'Exams added', gpa_add: 'Grades added', reminder_on: 'Reminders turned on', share_trip: 'Trips shared', offline_download: 'Offline maps saved',
  event_view: 'Events viewed', emergency_call: 'Emergency calls', details_saved: 'Details saved', onboard_fresher: 'Chose “fresher”', onboard_continuing: 'Chose “continuing”',
  onboard_staff: 'Chose “staff”', onboard_visitor: 'Chose “visitor”', room_found: 'Rooms found', guide_view: 'Guide views', checklist_done: 'Checklist ticks',
};
const PLATFORM: Record<string, string> = { android: 'Android', ios: 'iPhone / iPad', windows: 'Windows', mac: 'Mac', linux: 'Linux / ChromeOS', other: 'Other' };
const nf = (n: number) => (n ?? 0).toLocaleString();

/** Single-series column chart: one hue, thin columns, hover/focus tooltip per column. */
function Columns({ rows, label, value, title }: { rows: any[]; label: (r: any) => string; value: (r: any) => number; title: string }) {
  const max = Math.max(1, ...rows.map(value));
  const total = rows.reduce((a, r) => a + value(r), 0);
  return (
    <figure className="card chart" style={{ margin: 0 }}>
      <figcaption className="row"><h3 style={{ margin: 0, flex: 1 }}>{title}</h3><span className="sub">{nf(total)} total · peak {nf(max === 1 && total === 0 ? 0 : max)}</span></figcaption>
      {total === 0 ? <p className="sub">No data yet.</p> : <>
        <div className="cols" role="img" aria-label={`${title}: ${rows.map(r => `${label(r)} ${value(r)}`).join(', ')}`}>
          {rows.map((r, i) => <div key={i} className="col" tabIndex={0} data-tip={`${label(r)}: ${nf(value(r))}`}><i style={{ height: `${(value(r) / max) * 100}%` }} /></div>)}
        </div>
        <div className="cols-axis"><span>{label(rows[0])}</span><span>{label(rows[rows.length - 1])}</span></div>
      </>}
    </figure>
  );
}

/** Ranked horizontal bars for a breakdown (magnitude, one hue, labels in text ink). */
function Breakdown({ title, data, labels }: { title: string; data: Record<string, number> | { name: string; n: number }[]; labels?: Record<string, string> }) {
  const rows = (Array.isArray(data) ? data.map(x => [x.name, x.n] as [string, number]) : Object.entries(data || {})).sort((a, b) => b[1] - a[1]);
  const max = Math.max(1, ...rows.map(r => r[1])); const total = rows.reduce((a, r) => a + r[1], 0);
  return (
    <div className="card" style={{ margin: 0 }}>
      <h3>{title}</h3>
      {rows.length === 0 ? <p className="sub">No data yet.</p> : <ul className="hbars">{rows.slice(0, 12).map(([k, n]) => (
        <li key={k}><span className="hb-label">{labels?.[k] || k}</span><span className="hb-track"><i style={{ width: `${(n / max) * 100}%` }} /></span><b>{nf(n)}</b><small>{total ? Math.round((n / total) * 100) : 0}%</small></li>
      ))}</ul>}
    </div>
  );
}

function Analytics() {
  const [d, setD] = useState<any>(null); const [err, setErr] = useState(''); const [days, setDays] = useState(30);
  const load = () => { setErr(''); setD(null); rpc<any>('admin_analytics', { p_days: days }).then(setD).catch(e => setErr(e.message)); };
  useEffect(load, [days]);
  const csv = () => {
    const lines = ['day,active_devices,signed_in_users,sign_ups,app_opens', ...d.daily.map((r: any) => `${r.day},${r.devices},${r.users},${r.signups},${r.opens}`)];
    const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([lines.join('\n')], { type: 'text/csv' })); a.download = `${CAMPUS.id}-usage-${days}d.csv`; a.click(); URL.revokeObjectURL(a.href);
  };
  if (err) return <Notice kind="error">Could not load analytics: {err} <button className="btn small" onClick={load}>Retry</button></Notice>;
  return (
    <>
      <div className="row wrap" style={{ marginBottom: 12, gap: 8 }}>
        <div className="seg">{[7, 30, 90].map(n => <button key={n} aria-pressed={days === n} onClick={() => setDays(n)}>{n} days</button>)}</div>
        <span className="spacer" />
        {d && <button className="btn small" onClick={csv}><Icon name="download" />Export CSV</button>}
        <button className="btn small" onClick={load}><Icon name="refresh" />Refresh</button>
      </div>
      {!d ? <Loading /> : !d.users ? <Notice kind="error">You need an editor role to see analytics.</Notice> : <>
        <div className="section-title">People</div>
        <div className="stat-grid">
          <div className="stat"><span>Accounts</span><b>{nf(d.users.total)}</b><small>{nf(d.users.verified)} verified email</small></div>
          <div className="stat"><span>New accounts</span><b>{nf(d.users.new_in_period)}</b><small>last {days} days</small></div>
          <div className="stat"><span>Active today</span><b>{nf(d.active.dau_devices)}</b><small>devices · {nf(d.active.dau_users)} signed in</small></div>
          <div className="stat"><span>Active this week</span><b>{nf(d.active.wau_devices)}</b><small>devices · {nf(d.active.wau_users)} signed in</small></div>
          <div className="stat"><span>Active this month</span><b>{nf(d.active.mau_devices)}</b><small>devices · {nf(d.active.mau_users)} signed in</small></div>
          <div className="stat"><span>Returning devices</span><b>{nf(d.active.returning_devices)}</b><small>of {nf(d.active.devices_in_period)} used on 2+ days</small></div>
          <div className="stat"><span>Installed app</span><b>{nf(d.installed_devices)}</b><small>devices on home screen</small></div>
          <div className="stat"><span>Push reminders</span><b>{nf(d.users.push_devices)}</b><small>subscribed devices</small></div>
        </div>
        <div className="chart-grid">
          <Columns title="Active devices per day" rows={d.daily} label={r => fmtDate(r.day)} value={r => r.devices} />
          <Columns title="Signed-in users per day" rows={d.daily} label={r => fmtDate(r.day)} value={r => r.users} />
          <Columns title="New accounts per day" rows={d.daily} label={r => fmtDate(r.day)} value={r => r.signups} />
          <Columns title="When people open the app (hour of day)" rows={Array.from({ length: 24 }, (_, h) => ({ h, n: (d.hours.find((x: any) => x.hour === h) || {}).n || 0 }))} label={r => `${String(r.h).padStart(2, '0')}:00`} value={r => r.n} />
        </div>

        <div className="section-title">Students</div>
        <div className="chart-grid">
          <Breakdown title="Freshers vs continuing" data={d.students.by_type} labels={{ fresher: 'Freshers (Level 100)', continuing: 'Continuing (200+)', postgraduate: 'Postgraduate', staff: 'Staff', visitor: 'Visitors' }} />
          <Breakdown title="By level" data={d.students.by_level} labels={{ '100': 'Level 100', '200': 'Level 200', '300': 'Level 300', '400': 'Level 400', '500': 'Level 500', '600': 'Level 600', masters: "Master's", mphil: 'MPhil', phd: 'PhD' }} />
          <Breakdown title="Top halls" data={d.students.top_halls} />
          <Breakdown title="Top programmes" data={d.students.top_programmes} />
          <Breakdown title="Where they live" data={d.students.by_residence} labels={{ hall: 'Hall', hostel: 'Hostel', off_campus: 'Off campus', home: 'At home' }} />
          <Breakdown title="Devices" data={d.platforms} labels={PLATFORM} />
        </div>

        <div className="section-title">Feature use</div>
        <div className="stat-grid">
          <div className="stat"><span>Timetables</span><b>{nf(d.features.users_with_timetable)}</b><small>{nf(d.features.class_sessions)} class times</small></div>
          <div className="stat"><span>Exam planners</span><b>{nf(d.features.users_with_exams)}</b><small>people with exams added</small></div>
          <div className="stat"><span>{(CAMPUS.grading.mode as string) === 'cwa' ? 'CWA' : 'GPA'} users</span><b>{nf(d.features.users_with_gpa)}</b><small>people tracking grades</small></div>
          <div className="stat"><span>Saved places</span><b>{nf(d.features.saved_places)}</b><small>across all accounts</small></div>
          <div className="stat"><span>Trips shared</span><b>{nf(d.features.live_shares)}</b><small>last {days} days</small></div>
          <a className="stat" href="#/admin/reports"><span>Open reports</span><b>{nf(d.features.reports_open)}</b><small>awaiting review</small></a>
        </div>
        <div className="chart-grid">
          <Breakdown title={`All activity (last ${days} days)`} data={d.events} labels={EV_LABEL} />
          <div className="card" style={{ margin: 0 }}><h3>Activity counts</h3>
            <table className="table"><thead><tr><th>Action</th><th style={{ textAlign: 'right' }}>Count</th></tr></thead>
              <tbody>{Object.keys(EV_LABEL).map(k => <tr key={k}><td>{EV_LABEL[k]}</td><td style={{ textAlign: 'right' }}>{nf(d.events[k] || 0)}</td></tr>)}</tbody></table></div>
        </div>
        <div className="chart-grid">
          <Breakdown title="Top destinations (routes planned)" data={d.top_destinations} />
          <Breakdown title="Most viewed places" data={d.top_viewed} />
        </div>
        <p className="hint">Devices are counted by a random install ID made on each device; one person on two devices counts twice. Counts started when this dashboard was released — earlier activity wasn't recorded per device. No search text, locations or student IDs are collected.</p>
      </>}
    </>
  );
}

// ───────── Users (admin only, from admin_users) ─────────
function UsersAdmin() {
  const [q, setQ] = useState(''); const [rows, setRows] = useState<any[] | null>(null); const [err, setErr] = useState('');
  useEffect(() => { const t = setTimeout(() => { setErr(''); rpc<any[]>('admin_users', { p_q: q.trim(), p_limit: 500 }).then(setRows).catch(e => setErr(e.message)); }, 250); return () => clearTimeout(t); }, [q]);
  const type = (r: any) => r.affiliation === 'student' ? (r.level === '100' ? 'Fresher' : /^[2-6]00$/.test(r.level || '') ? 'Continuing' : ['masters', 'mphil', 'phd'].includes(r.level) ? 'Postgraduate' : 'Student') : r.affiliation ? r.affiliation[0].toUpperCase() + r.affiliation.slice(1) : '—';
  return (
    <>
      <div className="field"><label htmlFor="uq">Search by name or email</label><input id="uq" className="input" value={q} onChange={e => setQ(e.target.value)} placeholder="e.g. ama@" /></div>
      {err && <Notice kind="error">{err}</Notice>}
      {!rows ? <Loading /> : rows.length === 0 ? <Empty icon="user" title="No matching users" /> : <>
        <p className="sub">{rows.length} user{rows.length === 1 ? '' : 's'}{rows.length >= 500 ? ' (first 500)' : ''}</p>
        <div className="card" style={{ overflowX: 'auto' }}>
          <table className="table"><thead><tr><th>Name / email</th><th>Type</th><th>Level</th><th>Programme</th><th>Hall</th><th>Joined</th><th>Last active</th><th>Days active</th><th>Role</th></tr></thead>
            <tbody>{rows.map(r => <tr key={r.user_id}>
              <td><b>{r.name || '—'}</b><div className="sub">{r.email}{!r.verified && ' · unverified'}</div></td>
              <td>{type(r)}</td><td>{r.level || '—'}</td><td>{r.programme || '—'}</td><td>{r.hall || '—'}</td>
              <td>{fmtDate(r.joined)}</td><td>{r.last_active ? fmtDate(r.last_active) : '—'}</td><td>{r.active_days}</td><td>{r.role || 'user'}</td>
            </tr>)}</tbody></table>
        </div>
        <p className="hint">Only what people chose to share. The app never collects student IDs or index numbers.</p>
      </>}
    </>
  );
}
