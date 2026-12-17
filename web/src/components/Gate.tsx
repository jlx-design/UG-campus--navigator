import React from 'react';
import { useStore } from '../store';
import { Icon } from './Icon';

/** Where to return after signing in from a locked feature. */
export function afterAuth(): string {
  try { const n = sessionStorage.getItem('ugnav.next'); sessionStorage.removeItem('ugnav.next'); if (n && n.startsWith('#/') && !/^#\/(login|register)/.test(n)) return n; } catch { /* storage off */ }
  return '#/me';
}

/**
 * Members-only feature. Guests see a blurred, inert glimpse of the screen (when `preview`) with a card to sign up.
 * This is a courtesy screen: features that cost money (directions, Campus AI) are also refused by the server.
 */
export function Gate({ feature, icon, blurb, preview = false, extra, children }: { feature: string; icon: string; blurb: string; preview?: boolean; extra?: React.ReactNode; children: React.ReactNode }) {
  const { user, authReady } = useStore();
  if (!authReady) return <div className="screen"><span className="spinner" /></div>;
  if (user) return <>{children}</>;
  const remember = () => { try { sessionStorage.setItem('ugnav.next', location.hash || '#/map'); } catch { /* storage off */ } };
  return (
    <div className="gate">
      {preview ? <div className="gate-preview" aria-hidden="true" {...{ inert: '' }}>{children}</div> : <div className="gate-backdrop" aria-hidden="true"><Icon name={icon} /></div>}
      <section className="gate-card glass" role="dialog" aria-labelledby="gate-t">
        <span className="gate-ic" aria-hidden="true"><Icon name={icon} /></span>
        <h2 id="gate-t">Create a free account to use {feature}</h2>
        <p>{blurb}</p>
        <a className="btn primary" href="#/register" onClick={remember}>Sign up free</a>
        <a className="btn ghost" href="#/login" onClick={remember}>I already have an account</a>
        {extra}
        <a className="gate-back" href="#/map">Back to the map</a>
      </section>
    </div>
  );
}
