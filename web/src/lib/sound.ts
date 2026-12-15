import { useEffect, useState } from 'react';

// A short, soft two-note chime made on the device with Web Audio (no audio file to download).
const KEY = 'ugnav.sound';
export const soundEnabled = () => { try { return localStorage.getItem(KEY) !== 'off'; } catch { return true; } };
export const setSoundEnabled = (on: boolean) => { try { localStorage.setItem(KEY, on ? 'on' : 'off'); } catch { /* ignore */ } };

let ctx: AudioContext | null = null;
const getCtx = () => {
  if (ctx) return ctx;
  const AC = (window as any).AudioContext || (window as any).webkitAudioContext; if (!AC) return null;
  try { ctx = new AC(); } catch { ctx = null; } return ctx;
};
// Phones only allow sound after the person has touched the screen once, so unlock the audio on the first tap.
if (typeof window !== 'undefined') {
  const unlock = () => { const c = getCtx(); if (c && c.state === 'suspended') c.resume().catch(() => {}); removeEventListener('pointerdown', unlock); removeEventListener('keydown', unlock); };
  addEventListener('pointerdown', unlock); addEventListener('keydown', unlock);
}

/** Play the chime. Only while the app is open and on screen, and only if the person hasn't turned it off. */
export function playChime(force = false) {
  if (!force && (!soundEnabled() || document.visibilityState !== 'visible')) return;
  const c = getCtx(); if (!c) return;
  if (c.state === 'suspended') c.resume().catch(() => {});
  if (c.state !== 'running' && c.state !== 'suspended') return;
  const t0 = c.currentTime + 0.02;
  [[784, 0], [1175, 0.13]].forEach(([f, d]) => {
    const o = c.createOscillator(), g = c.createGain();
    o.type = 'sine'; o.frequency.value = f;
    g.gain.setValueAtTime(0.0001, t0 + d); g.gain.exponentialRampToValueAtTime(0.22, t0 + d + 0.02); g.gain.exponentialRampToValueAtTime(0.0001, t0 + d + 0.5);
    o.connect(g); g.connect(c.destination); o.start(t0 + d); o.stop(t0 + d + 0.55);
  });
}

export function useSoundPref(): [boolean, (v: boolean) => void] {
  const [on, setOn] = useState(soundEnabled());
  useEffect(() => { setSoundEnabled(on); }, [on]);
  return [on, setOn];
}
