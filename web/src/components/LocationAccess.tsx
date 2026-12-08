import React, { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { useStore } from '../store';
import { Icon } from './Icon';
import { K } from '../lib/keys';
import { isIOS, isIOSNonSafari, isStandalone } from '../lib/install';

// Asking for location again after someone tapped "Don't Allow".
// A web page can't change the browser's permission itself, so we try, in order:
//   1. ask again right away (works when the browser still allows a prompt);
//   2. if the browser refuses without showing a prompt, reload the page and show a
//      "Turn on location" button. Safari on iPhone refuses every request on a page
//      once one was refused, and may refuse one that no tap started, so the new
//      request must come from a tap on a freshly loaded page;
//   3. if it's still refused straight away, show the exact Settings steps for this device.
const GEO_REASK = K('geo.reask'); // read on startup in store.tsx
const TRIES = K('geo.tries');
const getTries = () => { try { return Number(sessionStorage.getItem(TRIES) || 0); } catch { return 0; } };
const setTries = (n: number) => { try { sessionStorage.setItem(TRIES, String(n)); } catch { /* ignore */ } };
/** Reload so the next request runs on a fresh page. Returns false if that isn't possible. */
function reloadAndAsk(destId: string | null): boolean {
  setTries(2);
  try { sessionStorage.setItem(GEO_REASK, JSON.stringify({ dest: destId })); } catch { return false; }
  location.reload(); return true;
}

export function useAskLocation() {
  const { geo, startGeo, destId } = useStore();
  const [help, setHelp] = useState(false);
  const askedAt = useRef(0);

  useEffect(() => {
    if (geo.status === 'ok') { try { sessionStorage.removeItem(TRIES); } catch { /* ignore */ } setHelp(false); }
    // Denied again almost instantly = the browser didn't show a prompt at all.
    if (geo.status === 'denied' && askedAt.current && Date.now() - askedAt.current < 1000 && getTries() === 1) { askedAt.current = 0; if (!reloadAndAsk(destId)) setHelp(true); }
  }, [geo.status]);

  const ask = () => {
    if (geo.status !== 'denied') { startGeo(); return; }
    const n = getTries();
    if (n === 0) { setTries(1); askedAt.current = Date.now(); startGeo(); return; }
    if (n === 1) { if (!reloadAndAsk(destId)) setHelp(true); return; }
    setHelp(true);
  };
  const blockedHard = geo.status === 'denied' && getTries() >= 2;
  // Portal to <body>: the buttons sit inside glass panels, whose backdrop-filter would trap a fixed overlay.
  const sheet = help ? createPortal(<LocationHelpSheet onClose={() => setHelp(false)} />, document.body) : null;
  return { ask, sheet, label: blockedHard ? 'How to allow' : 'Allow location' };
}

/** Shown once after the reload in step 2. Rendered once, in App.tsx. */
export function LocationReask() {
  const { reaskOpen, setReaskOpen } = useStore();
  if (!reaskOpen) return null;
  return createPortal(<LocationHelpSheet fresh onClose={() => setReaskOpen(false)} />, document.body);
}

function LocationHelpSheet({ onClose, fresh = false }: { onClose: () => void; fresh?: boolean }) {
  const { geo, startGeo, destId } = useStore();
  const ios = isIOS(); const iosChrome = isIOSNonSafari(); const homeScreen = isStandalone();
  // "Try again" keeps the sheet open so the person sees what the phone answered.
  // Before, the sheet closed and a second refusal looked like nothing happening.
  const [triedAt, setTriedAt] = useState(0);
  useEffect(() => { if (geo.status === 'ok' && triedAt) onClose(); }, [geo.status]);
  // Once refused on this page, Safari on iPhone refuses again without asking, so reload first.
  // (On the page just reloaded for this, nothing has been refused yet, so ask directly.)
  const retry = () => {
    if (geo.status === 'denied' && !(fresh && !triedAt)) { if (reloadAndAsk(destId)) return; }
    setTriedAt(Date.now()); startGeo();
  };
  const waiting = triedAt > 0 && geo.status === 'requesting';
  const refusedAgain = triedAt > 0 && geo.status === 'denied' && (geo.at ?? 0) >= triedAt;
  const instant = refusedAgain && (geo.at ?? 0) - triedAt < 1500;
  const timedOut = triedAt > 0 && geo.status === 'unavailable';
  // Fresh page: lead with one big button. Show the Settings steps only once that is refused.
  const showAsk = fresh && !refusedAgain && !timedOut;
  let n = 0; const N = () => <span className="n">{++n}</span>;
  const host = location.host;
  return (
    <div className="modal-back" onClick={onClose}>
      <div className="modal install-sheet" role="dialog" aria-modal="true" aria-labelledby="loc-help" onClick={e => e.stopPropagation()}>
        <div className="row"><h2 id="loc-help" style={{ flex: 1, margin: 0 }}>Turn on location</h2><button className="icon-btn" onClick={onClose} aria-label="Close"><Icon name="close" /></button></div>
        {showAsk && <p className="sub" style={{ margin: '8px 0 14px' }}>Tap <b>Allow location</b>, then choose <b>Allow</b> when your {ios ? 'iPhone' : 'browser'} asks.</p>}
        {showAsk && <button className="btn primary block" onClick={retry} disabled={waiting}><Icon name="locate" />Allow location</button>}
        {showAsk && waiting && <p className="sub" role="status" style={{ margin: '12px 0 0' }}><span className="spinner" /> Waiting for your answer…</p>}
        {!showAsk && <p className="sub" style={{ margin: '8px 0 4px' }}>Your {ios ? 'iPhone' : 'browser'} is blocking location for this app, so it can’t ask you again. Change it once in Settings:</p>}
        {!showAsk && (ios ? (
          <ol className="install-steps">
            <li><N /><span className="t">Open <b>Settings</b> → <b>Privacy &amp; Security</b> → <b>Location Services</b> and make sure it’s <b>on</b>.</span></li>
            {iosChrome
              ? <li><N /><span className="t">On the same screen tap <b>Chrome</b> → <b>While Using the App</b>, with <b>Precise Location</b> on.</span></li>
              : <li><N /><span className="t">On the same screen tap <b>Safari Websites</b> → <b>While Using the App</b>, with <b>Precise Location</b> on.</span></li>}
            {!iosChrome && <li><N /><span className="t">Go to <b>Settings</b> → <b>Apps</b> → <b>Safari</b> → <b>Location</b>. Set it to <b>Ask</b>, and if <b>{host}</b> is listed below as <b>Deny</b>, tap <b>Edit</b> and remove it (or set it to <b>Allow</b>).</span></li>}
            {!iosChrome && !homeScreen && <li><N /><span className="t">Back here in Safari, tap <b>aA</b> in the address bar → <b>Website Settings</b> → <b>Location</b> → <b>Allow</b>.</span></li>}
            <li><N /><span className="t">Tap <b>Try again</b> below, then <b>Allow</b>.</span></li>
            {homeScreen && <li><N /><span className="t">Still blocked? An app added to the Home Screen keeps its own setting. Delete its icon, open <b>{host}</b> in Safari, allow location there, then use <b>Share</b> → <b>Add to Home Screen</b> again.</span></li>}
          </ol>
        ) : (
          <ol className="install-steps">
            <li><N /><span className="t">Tap the icon to the left of the web address (a lock or sliders).</span></li>
            <li><N /><span className="t">Open <b>Permissions</b> or <b>Site settings</b> and set <b>Location</b> to <b>Allow</b>.</span></li>
            <li><N /><span className="t">Make sure location (GPS) is on for the device, then tap <b>Try again</b>.</span></li>
          </ol>
        ))}
        {!showAsk && waiting && <p className="sub" role="status" style={{ margin: '0 0 12px' }}><span className="spinner" /> Asking your {ios ? 'iPhone' : 'browser'}… if a popup appears, choose <b>Allow</b>.</p>}
        {refusedAgain && <p className="error-text" role="alert" style={{ margin: '0 0 12px' }}>{instant
          ? <>Still blocked: your {ios ? 'iPhone' : 'browser'} said no straight away without showing a popup, so a setting above is still off.</>
          : <>Location was refused.</>}
          {geo.status === 'denied' && geo.message ? <span className="sub" style={{ display: 'block', fontWeight: 400, marginTop: 4 }}>Message from the {ios ? 'iPhone' : 'browser'}: “{geo.message}”</span> : null}</p>}
        {timedOut && geo.status === 'unavailable' && <p className="error-text" role="alert" style={{ margin: '0 0 12px' }}>Location is allowed now, but the phone couldn’t get a GPS fix. {geo.message}</p>}
        {!showAsk && <button className="btn primary block" onClick={retry} disabled={waiting}><Icon name="locate" />Try again</button>}
      </div>
    </div>
  );
}
