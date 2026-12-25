import { PREVIEW } from './config';
import React from 'react';
import './lib/install'; // start listening for the install prompt before React mounts
import { createRoot } from 'react-dom/client';
import { App } from './App';
import { CAMPUS } from './config';

// Campus brand colours (the stylesheet defaults are UG's).
document.documentElement.style.setProperty('--navy', CAMPUS.brand.navy);
document.documentElement.style.setProperty('--gold', CAMPUS.brand.gold);

createRoot(document.getElementById('root')!).render(<App />);

// Service worker: offline app shell + update handling. Never caches API, auth or tile responses.
if (!PREVIEW && 'serviceWorker' in navigator && location.protocol === 'https:') {
  // A new version takes over by itself when the app has just been opened; later on it waits for a tap, so nobody is interrupted.
  let shown = Date.now(), asked = Date.now(), had = !!navigator.serviceWorker.controller, done = false;
  const offer = () => {
    if (document.querySelector('.toast.update')) return;
    const bar = document.createElement('div');
    bar.className = 'toast glass update'; bar.setAttribute('role', 'status');
    bar.innerHTML = 'A new version is available. <button class="btn small primary" style="margin-left:8px">Update</button>';
    bar.querySelector('button')!.onclick = () => location.reload();
    document.body.appendChild(bar);
  };
  navigator.serviceWorker.addEventListener('controllerchange', () => {
    if (!had) { had = true; return; } // first visit: nothing older to replace
    if (done) return; done = true;
    if (Date.now() - shown < 8000 && !document.querySelector('.wk')) location.reload(); else offer();
  });
  addEventListener('load', () => {
    navigator.serviceWorker.register('./sw.js', { updateViaCache: 'none' }).then(reg => {
      document.addEventListener('visibilitychange', () => {
        if (document.hidden) return; shown = Date.now();
        if (Date.now() - asked > 60000) { asked = Date.now(); reg.update().catch(() => { /* offline */ }); }
      });
    }).catch(() => { /* app works without SW */ });
  });
}
