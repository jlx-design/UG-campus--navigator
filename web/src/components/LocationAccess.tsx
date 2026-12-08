import React, { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { useStore } from '../store';
import { Icon } from './Icon';
import { K } from '../lib/keys';
import { isIOS, isIOSNonSafari, isStandalone } from '../lib/install';

// Asking for location again after someone tapped "Don't Allow".
// A web page can't change the browser's permission itself, so we try, in order:
//   1. ask again right away (works when the browser still allows a prompt);
//   2. if the browser refuses without showing a prompt, reload and ask on startup
//      (Safari on iPhone asks again after a reload when the site is set to "Ask");
//   3. if it's still blocked, show the exact Settings steps for this device.
const GEO_REASK = K('geo.reask'); // read on startup in store.tsx
const TRIES = K('geo.tries');
const getTries = () => { try { return Number(sessionStorage.getItem(TRIES) || 0); } catch { return 0; } };
const setTries = (n: number) => { try { sessionStorage.setItem(TRIES, String(n)); } catch { /* ignore */ } };

export function useAskLocation() {
  const { geo, startGeo, destId } = useStore();
  const [help, setHelp] = useState(false);
  const askedAt = useRef(0);

  const reloadAndAsk = () => {
    setTries(2);
    try { sessionStorage.setItem(GEO_REASK, JSON.stringify({ dest: destId })); } catch { setHelp(true); return; }
    location.reload();
  };

  useEffect(() => {
    if (geo.status === 'ok') { try { sessionStorage.removeItem(TRIES); } catch { /* ignore */ } setHelp(false); }
    // Denied again almost instantly = the browser didn't show a prompt at all.
    if (geo.status === 'denied' && askedAt.current && Date.now() - askedAt.current < 1000 && getTries() === 1) { askedAt.current = 0; reloadAndAsk(); }
  }, [geo.status]);

  const ask = () => {
    if (geo.status !== 'denied') { startGeo(); return; }
    const n = getTries();
    if (n === 0) { setTries(1); askedAt.current = Date.now(); startGeo(); return; }
    if (n === 1) { reloadAndAsk(); return; }
    setHelp(true);
  };
  const blockedHard = geo.status === 'denied' && getTries() >= 2;
  // Portal to <body>: the buttons sit inside glass panels, whose backdrop-filter would trap a fixed overlay.
  const sheet = help ? createPortal(<LocationHelpSheet onClose={() => setHelp(false)} onRetry={() => { setHelp(false); startGeo(); }} />, document.body) : null;
  return { ask, sheet, label: blockedHard ? 'How to allow' : 'Allow location' };
}

function LocationHelpSheet({ onClose, onRetry }: { onClose: () => void; onRetry: () => void }) {
  const ios = isIOS(); const iosChrome = isIOSNonSafari(); const homeScreen = isStandalone();
  return (
    <div className="modal-back" onClick={onClose}>
      <div className="modal install-sheet" role="dialog" aria-modal="true" aria-labelledby="loc-help" onClick={e => e.stopPropagation()}>
        <div className="row"><h2 id="loc-help" style={{ flex: 1, margin: 0 }}>Turn on location</h2><button className="icon-btn" onClick={onClose} aria-label="Close"><Icon name="close" /></button></div>
        <p className="sub" style={{ margin: '8px 0 4px' }}>Your {ios ? 'iPhone' : 'browser'} is blocking location for this app, so it can’t ask you again. Change it once in Settings:</p>
        {ios ? (
          <ol className="install-steps">
            <li><span className="n">1</span><span className="t">Open <b>Settings</b> → <b>Privacy &amp; Security</b> → <b>Location Services</b> and make sure it’s <b>on</b>.</span></li>
            {iosChrome
              ? <li><span className="n">2</span><span className="t">On the same screen tap <b>Chrome</b> → <b>While Using the App</b>, with <b>Precise Location</b> on.</span></li>
              : <li><span className="n">2</span><span className="t">On the same screen tap <b>Safari Websites</b> → <b>While Using the App</b>, with <b>Precise Location</b> on.</span></li>}
            {!iosChrome && <li><span className="n">3</span><span className="t">Go back to <b>Settings</b> → <b>Apps</b> → <b>Safari</b> → <b>Location</b> and choose <b>Ask</b> or <b>Allow</b>.</span></li>}
            <li><span className="n">{iosChrome ? 3 : 4}</span><span className="t">Come back here and tap <b>Try again</b>, then <b>Allow</b>.{homeScreen && <> If nothing happens, close this app fully (swipe it away) and open it again.</>}</span></li>
          </ol>
        ) : (
          <ol className="install-steps">
            <li><span className="n">1</span><span className="t">Tap the icon to the left of the web address (a lock or sliders).</span></li>
            <li><span className="n">2</span><span className="t">Open <b>Permissions</b> or <b>Site settings</b> and set <b>Location</b> to <b>Allow</b>.</span></li>
            <li><span className="n">3</span><span className="t">Make sure location (GPS) is on for the device, then tap <b>Try again</b>.</span></li>
          </ol>
        )}
        <button className="btn primary block" onClick={onRetry}><Icon name="locate" />Try again</button>
      </div>
    </div>
  );
}
