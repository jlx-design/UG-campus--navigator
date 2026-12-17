import { Gate } from './components/Gate';
import { FEATURES } from './config';
import { prefetchEvents, warmSavedFlyers } from './lib/campusEvents';
import { playChime } from './lib/sound';
import { setPlaceTint } from './theme';
import { placeColor } from './lib/placeColor';
import React, { Suspense, lazy, useEffect, useRef, useState } from 'react';
import { StoreProvider, useStore } from './store';
import { MapView, type MapApi } from './components/MapView';
import { Icon } from './components/Icon';
import { ExploreOverlay } from './screens/Explore';
import { NavigateOverlay } from './screens/Navigate';
import { LocationReask } from './components/LocationAccess';
import { db } from './lib/api';
import { track } from './lib/track';
import { K } from './lib/keys';
import { readLocalAudience } from './lib/audience';

// First run: ask who the person is before anything else (campus is chosen at the front door).
// Deep links (shared trips, password resets, places) are never interrupted.
function needsWelcome() {
  try { if (localStorage.getItem(K('welcome.seen')) || readLocalAudience()) return false; } catch { return false; }
  const h = location.hash; return !h || h === '#/' || h === '#/map';
}
if (needsWelcome()) history.replaceState(null, '', '#/welcome');

// Password-reset emails link to `<app>/?token=…#/reset-password`: the auth service adds the token
// to the page address, before the `#`, but this app reads its parameters from after the `#`.
// Move token/error into the hash route (and out of the address bar) before anything reads it.
(() => {
  const q = new URLSearchParams(location.search);
  const token = q.get('token'), error = q.get('error');
  if (!token && !error) return;
  const [path, qs] = (location.hash.slice(1) || '/reset-password').split('?');
  if (!/^\/?reset-password/.test(path)) return;
  const hp = new URLSearchParams(qs || '');
  if (token && !hp.get('token')) hp.set('token', token);
  if (error && !hp.get('error')) hp.set('error', error);
  q.delete('token'); q.delete('error');
  const rest = q.toString();
  history.replaceState(null, '', location.pathname + (rest ? '?' + rest : '') + '#' + path + '?' + hp.toString());
})();

// Non-map screens are code-split so the map opens first.
const Fresher = lazy(() => import('./screens/Fresher').then(m => ({ default: m.FresherRoute })));
const Updates = lazy(() => import('./screens/Updates').then(m => ({ default: m.UpdatesRoute })));
const Exams = lazy(() => import('./screens/Exams').then(m => ({ default: m.Exams })));
const Follow = lazy(() => import('./screens/Follow').then(m => ({ default: m.FollowOverlay })));
const Gpa = lazy(() => import('./screens/Gpa').then(m => ({ default: m.Gpa })));
const MyDetails = lazy(() => import('./screens/Details').then(m => ({ default: m.MyDetails })));
const Assistant = lazy(() => import('./screens/Assistant').then(m => ({ default: m.Assistant })));
const Account = lazy(() => import('./screens/Account').then(m => ({ default: m.AccountRoute })));
const Admin = lazy(() => import('./screens/Admin').then(m => ({ default: m.Admin })));
const Schedule = lazy(() => import('./screens/Schedule').then(m => ({ default: m.Schedule })));
const Emergency = lazy(() => import('./screens/Emergency').then(m => ({ default: m.Emergency })));
const Shuttles = lazy(() => import('./screens/Shuttles').then(m => ({ default: m.Shuttles })));
const Welcome = lazy(() => import('./screens/Welcome').then(m => ({ default: m.Welcome })));

function useHash() {
  const [h, setH] = useState(location.hash || '#/map');
  useEffect(() => { const on = () => setH(location.hash || '#/map'); addEventListener('hashchange', on); return () => removeEventListener('hashchange', on); }, []);
  return h;
}

function useUnreadCount() {
  const { user } = useStore();
  const [n, setN] = useState(0);
  const seen = useRef<number | null>(null);
  useEffect(() => { if (seen.current !== null && n > seen.current) playChime(); seen.current = n; }, [n]);
  useEffect(() => {
    if (!user) { setN(0); seen.current = null; return; }
    let stop = false;
    const run = async () => {
      try {
        const [prefs] = await db<any[]>('profiles', `select=notify_announcements&user_id=eq.${user.id}`);
        if (prefs && prefs.notify_announcements === false) { if (!stop) setN(0); return; }
        const [ann, reads] = await Promise.all([db<{ id: string }[]>('announcements', 'select=id&status=eq.published'), db<{ announcement_id: string }[]>('announcement_reads', 'select=announcement_id')]);
        const r = new Set(reads.map(x => x.announcement_id));
        if (!stop) setN(ann.filter(a => !r.has(a.id)).length);
      } catch { /* best-effort */ }
    };
    run(); const t = setInterval(run, 5 * 60 * 1000); addEventListener('focus', run);
    return () => { stop = true; clearInterval(t); removeEventListener('focus', run); };
  }, [user, location.hash.startsWith('#/updates')]);
  return n;
}

const TABS: [string, string, string][] = [['map', 'Map', 'tMap'], ['schedule', 'Schedule', 'tSchedule'], ['guide', 'Guide', 'tGuide'], ['updates', 'Updates', 'tUpdates'], ['me', 'Me', 'tMe']];
const TAB_OF: Record<string, string> = {
  '': 'map', map: 'map', follow: 'map', explore: 'map', navigate: 'map', schedule: 'schedule', gpa: 'schedule', details: 'me', guide: 'guide', fresher: 'guide', assistant: 'guide', emergency: 'guide', shuttles: 'guide',
  updates: 'updates', welcome: 'guide', me: 'me', profile: 'me', login: 'me', register: 'me', 'forgot-password': 'me', 'reset-password': 'me', about: 'me', report: 'me', admin: 'me', appearance: 'me',
};

function Shell() {
  useEffect(() => { track('app_open'); }, []);
  // Warm up the Campus Puzzle in the background once the map is up, so its flyers are already downloading when you open Updates.
  useEffect(() => { if (!FEATURES.campusPuzzle) return; warmSavedFlyers(); const t = setTimeout(() => { prefetchEvents().catch(() => {}); }, 400); return () => clearTimeout(t); }, []);
  const hash = useHash();
  const [path, qs] = hash.slice(1).split('?');
  const params = new URLSearchParams(qs || '');
  const seg = path.split('/').filter(Boolean);
  const top = seg[0] || 'map';
  const isMap = top === 'map' || top === 'explore' || top === 'navigate' || top === 'follow';
  const mapApi = useRef<MapApi | null>(null);
  const [filter, setFilter] = useState<string | null>(null);
  const [siteId, setSiteId] = useState<string>('main');
  const { toastMsg, navigating, selectedId, byId, categories, user } = useStore();
  // Destination colour: on the map, the selected place lends the app its colour. Navigate sets its own
  // (deepening as you walk); every other screen fades back to the person's accent.
  useEffect(() => {
    if (!FEATURES.placeColors || top === 'navigate') return;
    const loc = (top === 'map' || top === 'explore') && selectedId ? byId.get(selectedId) : null;
    setPlaceTint(placeColor(loc, categories), 0.55);
  }, [top, selectedId, byId, categories]);
  const unread = useUnreadCount();
  const [online, setOnline] = useState(navigator.onLine);
  useEffect(() => { const on = () => setOnline(true), off = () => setOnline(false); addEventListener('online', on); addEventListener('offline', off); return () => { removeEventListener('online', on); removeEventListener('offline', off); }; }, []);
  useEffect(() => { if (top === 'map' && params.get('cat')) setFilter(params.get('cat')); }, [hash]);
  useEffect(() => { if (!isMap) window.scrollTo(0, 0); document.querySelector('.screen')?.scrollTo(0, 0); }, [path]);
  const activeTab = TAB_OF[top] || 'me';

  let page: React.ReactNode = null;
  const G = (feature: string, icon: string, blurb: string, el: React.ReactNode, preview = false, extra?: React.ReactNode) => <Gate feature={feature} icon={icon} blurb={blurb} preview={preview} extra={extra}>{el}</Gate>;
  const sos = <a className="gate-sos" href="#/emergency"><Icon name="sos" />Emergency contacts (no account needed)</a>;
  const guideBlurb = 'The first-year guide, campus services and checklists are for members. It only takes a minute.';
  if (top === 'fresher') page = G('the Guide', 'book', guideBlurb, <Fresher seg={seg} />, true, sos);
  else if (top === 'guide') page = G('the Guide', 'book', guideBlurb, <Fresher seg={['fresher']} />, true, sos);
  else if (top === 'updates') page = G('Updates', 'bell', 'Campus news, events and announcements, with alerts for what matters to you.', <Updates seg={seg} />, true);
  else if (top === 'assistant') page = G('Campus AI', 'sparkle', 'Ask anything about campus life and get answers with directions to the right place.', <Assistant />);
  else if (top === 'schedule' && seg[1] === 'exams') page = G('Exams', 'calendar', 'Keep your exam dates in one place, with reminders before each paper.', <Exams />);
  else if (top === 'schedule') page = G('your Schedule', 'calendar', 'Your timetable with reminders before each class, saved to your account.', <Schedule />);
  else if (top === 'gpa') page = G('the GPA calculator', 'calc', 'Track your grades and GPA each semester, saved to your account.', <Gpa />);
  else if (top === 'details') page = G('My details', 'idcard', 'Your programme, level and hall, so the app can tailor itself to you.', <MyDetails />);
  else if (top === 'emergency') page = <Emergency />;
  else if (top === 'shuttles') page = G('Shuttles', 'bus', 'Live campus shuttle positions and stops.', <Shuttles />);
  else if (top === 'navigate') page = user ? null : G('Directions', 'walk', 'Step-by-step walking directions along real footpaths, with voice guidance.', null);
  else if (top === 'welcome') page = <Welcome />;
  else if (top === 'admin') page = <Admin tab={(seg[1] as any) || 'overview'} />;
  else if (!isMap) page = <Account top={top === 'profile' ? 'me' : top} params={params} />;

  return (
    <div className={`app ${isMap ? 'on-map' : ''}`}>
      {!online && <div className="offline-bar" role="status">Offline — saved screens work; maps, search, routes and AI need a connection.</div>}
      <MapView visible={isMap} apiRef={mapApi} filter={top === 'map' || top === 'explore' ? filter : null} site={siteId} />
      {FEATURES.placeColors && <div className="place-wash" aria-hidden="true" />}
      {(top === 'map' || top === 'explore') && <ExploreOverlay mapApi={mapApi} filter={filter} setFilter={setFilter} siteId={siteId} setSiteId={setSiteId} />}
      {top === 'navigate' && user && <NavigateOverlay mapApi={mapApi} />}
      {top === 'follow' && <Suspense fallback={null}><Follow mapApi={mapApi} token={seg[1] || ''} /></Suspense>}
      {page && <Suspense fallback={<div className="screen"><span className="spinner" /></div>}><div className="page" key={top}>{page}</div></Suspense>}
      {!(navigating && top === 'navigate') && top !== 'welcome' && (
        <nav className={`bottom-nav glass ${top === 'updates' && seg[1] === 'events' && FEATURES.campusPuzzle ? 'on-dark' : ''}`} aria-label="Main" style={{ ['--i' as any]: Math.max(0, TABS.findIndex(t => t[0] === activeTab)) }}>
          <span className="nav-glow" aria-hidden="true" />
          {TABS.map(([k, label, icon]) => (
            <a key={k} href={`#/${k}`} aria-current={activeTab === k ? 'page' : undefined}>
              <span className="nav-ic"><Icon name={icon} /></span><span>{label}</span>
              {k === 'updates' && unread > 0 && <span className="badge" aria-label={`${unread} unread`}>{unread > 9 ? '9+' : unread}</span>}
            </a>
          ))}
        </nav>
      )}
      {!isMap && top !== 'assistant' && top !== 'welcome' && top !== 'admin' && !(top === 'updates' && seg[1] === 'events' && FEATURES.campusPuzzle) && !['login', 'register', 'forgot-password', 'reset-password'].includes(top) && (
        <a href="#/assistant" className="ai-fab" aria-label="Ask Campus AI"><Icon name="askAi" /></a>
      )}
      <LocationReask />
      {toastMsg && <div key={toastMsg.id} className={`toast glass ${toastMsg.kind}`} role="status">{toastMsg.msg}</div>}
    </div>
  );
}

export function App() { return <StoreProvider><Shell /></StoreProvider>; }
