import React, { useEffect, useMemo, useRef, useState } from 'react';
import { useStore } from '../store';
import { Icon } from '../components/Icon';
import { Empty, Loading, Notice, SourceLink } from '../components/common';
import { icsFile } from '../lib/ics';
import { jigsawGrid, jigsawRow } from '../lib/jigsaw';
import { EVENT_CATS } from './Events';
import { eventColor, flyerUrl, sameDay, useSavedEvents, useUpcomingEvents, venuePlace, weekStart, type PuzzleEvent } from '../lib/campusEvents';

// ───── Campus Puzzle: campus events as jigsaw pieces ─────
// The week is a row of interlocking pieces; picking an event assembles its flyer from nine pieces over a
// blurred copy of the flyer; "Snap to plans" saves it into the person's own week puzzle.

const WD = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];
const time = (iso: string) => new Date(iso).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' });
const dshort = (iso: string) => new Date(iso).toLocaleDateString(undefined, { weekday: 'short', day: 'numeric', month: 'short' });
/** "5:00 PM", or for multi-day events "Mon 21 Dec – Sun 27 Dec · from 10:00 AM". */
const when = (e: PuzzleEvent) => e.ends_at && !sameDay(new Date(e.starts_at), new Date(e.ends_at)) ? `${dshort(e.starts_at)} – ${dshort(e.ends_at)} · from ${time(e.starts_at)}` : time(e.starts_at);
const reduceMotion = () => document.documentElement.dataset.motion === 'reduced' || matchMedia('(prefers-reduced-motion: reduce)').matches;

function useFlyerSize(url: string | null) {
  const [ratio, setRatio] = useState(1.33);
  useEffect(() => {
    if (!url) { setRatio(1.33); return; }
    const im = new Image(); im.onload = () => setRatio(Math.min(1.5, Math.max(0.9, im.naturalHeight / im.naturalWidth || 1.33))); im.src = url;
  }, [url]);
  return ratio;
}

/** The flyer (or a typographic stand-in) built from nine jigsaw pieces that fly together. */
export function PuzzleFlyer({ ev, color, width, maxHeight = 9999, assembled, onClick }: { ev: PuzzleEvent; color: string; width: number; maxHeight?: number; assembled: boolean; onClick?: () => void }) {
  const url = flyerUrl(ev);
  const ratio = useFlyerSize(url);
  const w = Math.round(Math.min(width, maxHeight / ratio)), h = Math.round(w * ratio);
  const pieces = useMemo(() => jigsawGrid(w, h, 3, 3, 11, 18), [w, h]);
  const scatter = [[-1.3, -1.2, -38], [0, -1.6, 22], [1.3, -1.2, 34], [-1.6, 0.1, -28], [0, 0, 0], [1.6, 0.15, 26], [-1.3, 1.4, 30], [0.1, 1.7, -20], [1.3, 1.4, -34]];
  const art = url
    ? <img src={url} alt="" draggable={false} style={{ width: w, height: h, objectFit: 'cover', display: 'block' }} />
    : <div className="pz-standin" style={{ width: w, height: h, background: color }}>
        <span className="pz-standin-cat">{EVENT_CATS[ev.category] || 'Event'}</span>
        <span className="pz-standin-title">{ev.title}</span>
        <span className="pz-standin-date">{new Date(ev.starts_at).toLocaleDateString(undefined, { weekday: 'short', day: 'numeric', month: 'short' })} · {time(ev.starts_at)}</span>
      </div>;
  return (
    <button type="button" className="pz-flyer" onClick={onClick} style={{ width: w, height: h }} aria-label={`${ev.title}. Open details`}>
      {pieces.map((p, i) => {
        const [sx, sy, r] = scatter[i];
        const style: any = {
          clipPath: `path('${p.d}')`, WebkitClipPath: `path('${p.d}')`, transformOrigin: `${p.cx}px ${p.cy}px`,
          transform: assembled ? 'none' : `translate(${sx * w * 0.7}px, ${sy * h * 0.55}px) rotate(${r * 1.4}deg) scale(${i === 4 ? .5 : .8})`,
          opacity: assembled ? 1 : 0, transitionDelay: assembled ? `${i * 130}ms` : '0ms',
        };
        return <div key={i} className="pz-piece" style={style} aria-hidden="true">{art}</div>;
      })}
      <svg className="pz-seams" width={w} height={h} viewBox={`0 0 ${w} ${h}`} aria-hidden="true" style={{ opacity: assembled ? 1 : 0 }}>
        {pieces.map((p, i) => <path key={i} d={p.d} />)}
      </svg>
    </button>
  );
}

/** "Find venue": walking directions to the event's place; says so plainly when the venue isn't in the directory. */
function FindVenue({ ev }: { ev: PuzzleEvent }) {
  const { byId, locations, goDirections, toast } = useStore();
  const place = venuePlace(ev, byId, locations);
  const go = () => {
    if (place) { goDirections(place.id); return; }
    toast(ev.venue_text ? `"${ev.venue_text}" isn't on the campus directory yet, so there's no walking route. Check the venue with the organiser.` : 'The organiser has not published a venue yet.', 'error');
  };
  return <button className="pz-btn solid" onClick={go} aria-label={place ? `Find venue: walk to ${place.name}` : 'Find venue'}><Icon name="walk" />Find venue</button>;
}

export function CampusPuzzle() {
  const { byId, categories, user, goDirections, toast } = useStore();
  const { rows, err, load } = useUpcomingEvents();
  const { saved, toggle, synced } = useSavedEvents(user?.id);
  const events = rows || [];
  const [idx, setIdx] = useState(0);
  const [week, setWeek] = useState(() => weekStart(new Date()));
  const [assembled, setAssembled] = useState(false);
  const [dx, setDx] = useState(0);
  const [snapPulse, setSnapPulse] = useState(false);
  const startX = useRef<number | null>(null); const moved = useRef(false);
  const stageRef = useRef<HTMLDivElement>(null);
  const [stageW, setStageW] = useState(260);

  useEffect(() => { const el = stageRef.current; if (!el) return; const ro = new ResizeObserver(() => setStageW(Math.min(300, Math.max(200, el.clientWidth - 116)))); ro.observe(el); return () => ro.disconnect(); }, [rows]);
  const ev = events[idx] as PuzzleEvent | undefined;
  // Re-assemble whenever the event changes.
  useEffect(() => {
    if (!ev) return; if (reduceMotion()) { setAssembled(true); return; }
    setAssembled(false); const t = setTimeout(() => setAssembled(true), 250); return () => clearTimeout(t);
  }, [ev?.id]);
  useEffect(() => { if (ev) setWeek(weekStart(new Date(ev.starts_at))); }, [ev?.id]);

  const color = ev ? eventColor(ev, byId, categories) : '#1d4ed8';
  const strip = useMemo(() => jigsawRow(7, 50, 54, 3), []);
  const days = Array.from({ length: 7 }, (_, k) => { const d = new Date(week); d.setDate(d.getDate() + k); return d; });
  const go = (n: number) => { if (n >= 0 && n < events.length) setIdx(n); setDx(0); };
  const nextWeekWith = (dir: 1 | -1) => { const w = new Date(week); w.setDate(w.getDate() + 7 * dir); setWeek(w); };

  const onDown = (e: any) => { if ((e.target as HTMLElement).closest('a,button:not(.pz-flyer)')) return; startX.current = e.clientX; moved.current = false; };
  const onMove = (e: any) => { if (startX.current === null) return; const d = e.clientX - startX.current; if (Math.abs(d) > 6) moved.current = true; setDx(d); };
  const onUp = () => { if (startX.current === null) return; startX.current = null; if (dx < -60) go(idx + 1); else if (dx > 60) go(idx - 1); else setDx(0); };
  const open = () => { if (moved.current) { moved.current = false; return; } if (ev) location.hash = `#/updates/events/${ev.id}`; };
  const snap = async () => {
    if (!ev) return;
    try { const on = await toggle(ev.id); if (on) { setSnapPulse(true); setTimeout(() => setSnapPulse(false), 500); toast(synced ? 'Snapped into your plans' : 'Saved on this phone. Sign in to keep it on all your devices'); } }
    catch (x: any) { toast(x.message, 'error'); }
  };
  const venue = (e: PuzzleEvent) => (e.location_id && byId.get(e.location_id)?.name) || e.venue_text || '';

  return (
    <div className="pz" style={{ ['--pz' as any]: color }}>
      <div className="pz-bg" aria-hidden="true">
        {events.map((e, k) => { const u = flyerUrl(e); const c = eventColor(e, byId, categories);
          return <div key={e.id} className="pz-bg-layer" style={{ opacity: k === idx ? 1 : 0, backgroundImage: u ? `url("${u}")` : `radial-gradient(120% 80% at 50% 30%, ${c}, #0b1220 80%)` }} />; })}
        <div className="pz-bg-shade" />
      </div>

      <div className="pz-inner">
        <header className="pz-head">
          <div><span className="pz-kicker">Events</span><h1>Campus Puzzle</h1></div>
          <a className="pz-plans" href="#/updates/events/plans"><Icon name="puzzle" />My plans<span className={`pz-count ${snapPulse ? 'pz-snap' : ''}`}>{saved.size}</span></a>
        </header>
        <nav className="pz-tabs" aria-label="Updates sections">
          <a href="#/updates">News</a><a href="#/updates/events" aria-current="page">Events</a><a href="#/updates/events/list">List</a>
        </nav>

        {err && <Notice kind="error">{err} <button className="btn small" onClick={load}>Retry</button></Notice>}
        {!rows && !err && <Loading />}
        {rows && events.length === 0 && <div className="pz-empty"><Icon name="puzzle" /><b>No events on the puzzle yet</b><span>When editors publish campus events, their flyers appear here as pieces.</span></div>}

        {events.length > 0 && <>
          <div className="pz-weekbar">
            <button className="pz-mini" aria-label="Previous week" onClick={() => nextWeekWith(-1)}><Icon name="arrowLeft" /></button>
            <span>{days[0].toLocaleDateString(undefined, { day: 'numeric', month: 'short' })} – {days[6].toLocaleDateString(undefined, { day: 'numeric', month: 'short' })}</span>
            <button className="pz-mini" aria-label="Next week" onClick={() => nextWeekWith(1)}><Icon name="chevron" /></button>
          </div>
          <div className="pz-strip" role="list" aria-label="Days of the week">
            {days.map((d, k) => {
              const dayEvs = events.map((e, i) => ({ e, i })).filter(x => sameDay(new Date(x.e.starts_at), d));
              const on = !!ev && sameDay(new Date(ev.starts_at), d); const first = dayEvs[0]?.e;
              const fill = first ? eventColor(first, byId, categories) : on ? 'rgb(255 255 255 / .22)' : 'rgb(255 255 255 / .08)';
              const anySaved = dayEvs.some(x => saved.has(x.e.id)); const today = sameDay(d, new Date());
              return (
                <button key={k} role="listitem" className={`pz-day ${on ? 'on' : ''}`} disabled={!first}
                  aria-label={`${d.toLocaleDateString(undefined, { weekday: 'long', day: 'numeric', month: 'long' })}${first ? `: ${dayEvs.length} event${dayEvs.length > 1 ? 's' : ''}` : ', nothing listed'}`}
                  onClick={() => first && go(on && dayEvs.length > 1 ? dayEvs[(dayEvs.findIndex(x => x.i === idx) + 1) % dayEvs.length].i : dayEvs[0].i)}>
                  <svg width="50" height="54" viewBox="0 0 50 54" aria-hidden="true"><path d={strip[k]} fill={fill} stroke={on ? '#fff' : 'rgb(255 255 255 / .28)'} strokeWidth={on ? 2.5 : 1.2} /></svg>
                  <span className="pz-wd">{today ? 'TODAY' : WD[k].toUpperCase()}</span><span className="pz-dn">{d.getDate()}</span>
                  {dayEvs.length > 1 && <span className="pz-more">{dayEvs.length}</span>}
                  {anySaved && <span className="pz-tick"><Icon name="check" /></span>}
                </button>);
            })}
          </div>

          <div className="pz-stage" ref={stageRef} onPointerDown={onDown} onPointerMove={onMove} onPointerUp={onUp} onPointerCancel={onUp} onPointerLeave={onUp}>
            <button className="pz-arrow" aria-label="Previous event" disabled={idx === 0} onClick={() => go(idx - 1)}><Icon name="arrowLeft" /></button>
            {ev && <div className="pz-card" style={{ transform: `translateX(${dx}px) rotate(${dx / 28}deg)` }}>
              <PuzzleFlyer ev={ev} color={color} width={stageW} maxHeight={Math.max(260, Math.min(340, innerHeight - 520))} assembled={assembled} onClick={open} />
            </div>}
            <button className="pz-arrow" aria-label="Next event" disabled={idx >= events.length - 1} onClick={() => go(idx + 1)}><Icon name="chevron" /></button>
          </div>
          <div className="pz-counter">{idx + 1} of {events.length} · swipe the flyer</div>

          {ev && <div className="pz-info glass-dark">
            <div className="pz-info-top">
              <div className="pz-date" style={{ background: color }}><span>{WD[(new Date(ev.starts_at).getDay() + 6) % 7].toUpperCase()}</span><b>{new Date(ev.starts_at).getDate()}</b></div>
              <div style={{ minWidth: 0 }}>
                <h2>{ev.title}</h2>
                <div className="pz-meta">{ev.status === 'cancelled' ? <b className="pz-cancel">Cancelled · </b> : null}{when(ev)}{venue(ev) ? ` · ${venue(ev)}` : ''}</div>
                {ev.price_note && <div className="pz-meta">{ev.price_note}</div>}
              </div>
            </div>
            <div className="pz-actions">
              <FindVenue ev={ev} />
              <button className="pz-btn" aria-pressed={saved.has(ev.id)} onClick={snap}><Icon name={saved.has(ev.id) ? 'check' : 'puzzle'} />{saved.has(ev.id) ? 'Snapped in' : 'Snap to plans'}</button>
              {ev.ticket_url && ev.status !== 'cancelled' && <a className="pz-btn" href={ev.ticket_url} target="_blank" rel="noopener noreferrer"><Icon name="ticket" />Tickets</a>}
            </div>
          </div>}
        </>}
      </div>
    </div>
  );
}

/** One event: the flyer, details, walk there, tickets, calendar, save. */
export function EventPass({ id }: { id: string }) {
  const { byId, categories, user, select, toast, locations } = useStore();
  const { rows, err } = useUpcomingEvents();
  const { saved, toggle } = useSavedEvents(user?.id);
  const [assembled, setAssembled] = useState(false);
  const ev = rows?.find(r => r.id === id);
  useEffect(() => { if (!ev) return; const t = setTimeout(() => setAssembled(true), reduceMotion() ? 0 : 60); return () => clearTimeout(t); }, [ev?.id]);
  if (err) return <div className="screen"><Notice kind="error">{err}</Notice></div>;
  if (!rows) return <div className="screen"><Loading /></div>;
  if (!ev) return <div className="screen"><a className="btn ghost small" href="#/updates/events"><Icon name="arrowLeft" />Campus Puzzle</a><Empty icon="event" title="Event not found">It may have ended or been removed.</Empty></div>;
  const color = eventColor(ev, byId, categories); const s = new Date(ev.starts_at); const u = flyerUrl(ev);
  const place = venuePlace(ev, byId, locations); const v = place?.name || ev.venue_text;
  return (
    <div className="pz pz-detail" style={{ ['--pz' as any]: color }}>
      <div className="pz-bg" aria-hidden="true"><div className="pz-bg-layer" style={{ opacity: 1, backgroundImage: u ? `url("${u}")` : `radial-gradient(120% 80% at 50% 30%, ${color}, #0b1220 80%)` }} /><div className="pz-bg-shade" /></div>
      <div className="pz-inner">
        <a className="pz-back" href="#/updates/events"><Icon name="arrowLeft" />Campus Puzzle</a>
        <div className="pz-stage single"><PuzzleFlyer ev={ev} color={color} width={Math.min(320, innerWidth - 60)} assembled={assembled} onClick={() => u && window.open(u, '_blank', 'noopener')} /></div>
        <div className="pz-info glass-dark">
          <div className="pz-info-top">
            <div className="pz-date" style={{ background: color }}><span>{WD[(s.getDay() + 6) % 7].toUpperCase()}</span><b>{s.getDate()}</b></div>
            <div style={{ minWidth: 0 }}>
              <span className="pz-kicker">{EVENT_CATS[ev.category]}{ev.status === 'cancelled' ? ' · Cancelled' : ''}</span>
              <h1 className="pz-title">{ev.title}</h1>
              <div className="pz-meta">{ev.ends_at && !sameDay(s, new Date(ev.ends_at)) ? when(ev) : `${s.toLocaleDateString(undefined, { weekday: 'long', day: 'numeric', month: 'long' })} · ${time(ev.starts_at)}${ev.ends_at ? ` – ${time(ev.ends_at)}` : ''}`}</div>
              {v && <div className="pz-meta"><Icon name="pin" style={{ width: 14, verticalAlign: -2 }} /> {v}</div>}
              {ev.organiser && <div className="pz-meta">By {ev.organiser}</div>}
            </div>
          </div>
          <div className="pz-actions">
            <FindVenue ev={ev} />
            <button className="pz-btn" aria-pressed={saved.has(ev.id)} onClick={() => toggle(ev.id).catch(x => toast(x.message, 'error'))}><Icon name={saved.has(ev.id) ? 'check' : 'puzzle'} />{saved.has(ev.id) ? 'Snapped in' : 'Snap to plans'}</button>
            {ev.status !== 'cancelled' && <button className="pz-btn" onClick={() => icsFile({ uid: ev.id, title: ev.title, start: s, minutes: ev.ends_at ? Math.max(15, (new Date(ev.ends_at).getTime() - s.getTime()) / 6e4) : 120, location: v || undefined, description: ev.description || undefined, alarmMin: 60 })}><Icon name="calendar" />Calendar</button>}
            {place && <button className="pz-btn" onClick={() => { select(place.id); location.hash = '#/map'; }}><Icon name="map" />Map</button>}
          </div>
          {ev.ticket_url && ev.status !== 'cancelled' && (
            <div className="pz-tickets">
              <div><b><Icon name="ticket" style={{ width: 16, verticalAlign: -3 }} /> Tickets</b>{ev.price_note && <span>{ev.price_note}</span>}{ev.ticket_note && <span>{ev.ticket_note}</span>}</div>
              <a className="pz-btn solid" href={ev.ticket_url} target="_blank" rel="noopener noreferrer">Get tickets<Icon name="external" /></a>
            </div>)}
          {ev.description && <p className="pz-desc">{ev.description}</p>}
          <div className="pz-src"><SourceLink url={ev.source_url} label={ev.source_label} /></div>
          {ev.ticket_url && <p className="pz-fine">Tickets are sold by the organiser on their own page, not by this app.</p>}
        </div>
      </div>
    </div>
  );
}

/** My plans: the person's saved events as their own row of pieces. */
export function MyPlans() {
  const { byId, categories, user } = useStore();
  const { rows, err } = useUpcomingEvents();
  const { saved, toggle, synced } = useSavedEvents(user?.id);
  const mine = (rows || []).filter(e => saved.has(e.id));
  const all = rows || [];
  const strip = useMemo(() => jigsawRow(7, 46, 50, 3), []);
  const w0 = weekStart(new Date());
  const weeks = [0, 1].map(k => Array.from({ length: 7 }, (_, j) => { const d = new Date(w0); d.setDate(d.getDate() + k * 7 + j); return d; }));
  return (
    <div className="pz pz-plans-page" style={{ ['--pz' as any]: '#1d4ed8' }}>
      <div className="pz-bg" aria-hidden="true"><div className="pz-bg-layer" style={{ opacity: 1, backgroundImage: 'radial-gradient(120% 80% at 50% 0%, #1d4ed8, #0b1220 75%)' }} /><div className="pz-bg-shade" /></div>
      <div className="pz-inner">
        <a className="pz-back" href="#/updates/events"><Icon name="arrowLeft" />Campus Puzzle</a>
        <h1 style={{ margin: '6px 0 4px' }}>My plans</h1>
        <p className="pz-lede">Your next two weeks as a puzzle. Events you snap in fill their piece; dashed pieces are events you haven't saved.{!synced && ' Saved on this phone only. Sign in to keep them everywhere.'}</p>
        {err && <Notice kind="error">{err}</Notice>}{!rows && !err && <Loading />}
        <div className="pz-board">
          {weeks.map((wk, r) => <div className="pz-strip small" key={r}>{wk.map((d, k) => {
            const evs = all.filter(e => sameDay(new Date(e.starts_at), d)); const mineDay = evs.filter(e => saved.has(e.id));
            const c = mineDay[0] ? eventColor(mineDay[0], byId, categories) : evs[0] ? eventColor(evs[0], byId, categories) : null;
            return (<div key={k} className="pz-day static" aria-label={`${d.toDateString()}: ${mineDay.length} saved`}>
              <svg width="46" height="50" viewBox="0 0 46 50" aria-hidden="true"><path d={strip[k]} fill={mineDay.length ? c! : 'rgb(255 255 255 / .06)'} stroke={!mineDay.length && c ? c : 'rgb(255 255 255 / .25)'} strokeWidth={!mineDay.length && c ? 2 : 1} strokeDasharray={!mineDay.length && c ? '4 3' : undefined} /></svg>
              <span className="pz-wd">{WD[k].toUpperCase()}</span><span className="pz-dn">{d.getDate()}</span></div>);
          })}</div>)}
          <p className="pz-meta" style={{ textAlign: 'center', marginTop: 10 }}>{mine.length} of {all.length} upcoming events snapped in</p>
        </div>
        {rows && mine.length === 0 && <div className="pz-empty"><Icon name="puzzle" /><b>No pieces yet</b><span>Tap "Snap to plans" on an event in Campus Puzzle.</span></div>}
        <div className="pz-list">{mine.map(e => { const u = flyerUrl(e); const c = eventColor(e, byId, categories); return (
          <div key={e.id} className="pz-row">
            <a href={`#/updates/events/${e.id}`} className="pz-thumb" style={{ background: c }}>{u && <img src={u} alt="" />}</a>
            <a href={`#/updates/events/${e.id}`} className="pz-row-txt"><b>{e.title}</b><span>{e.ends_at && !sameDay(new Date(e.starts_at), new Date(e.ends_at)) ? when(e) : `${dshort(e.starts_at)} · ${time(e.starts_at)}`}</span></a>
            <button className="pz-mini" aria-label={`Remove ${e.title} from plans`} onClick={() => toggle(e.id)}><Icon name="close" /></button>
          </div>); })}</div>
      </div>
    </div>
  );
}
