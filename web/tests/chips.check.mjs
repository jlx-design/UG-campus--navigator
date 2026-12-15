// Checks the chosen chip is readable (contrast >= 4.5) and unblurred, on the map and on tab rows,
// in light, dark and solid-surface modes. Needs a built site served at BASE (default http://127.0.0.1:8781).
import { chromium } from 'playwright';
const BASE = process.env.BASE || 'http://127.0.0.1:8781';
const lum = ([r, g, b]) => { const f = c => { c /= 255; return c <= .03928 ? c / 12.92 : ((c + .055) / 1.055) ** 2.4; }; return .2126 * f(r) + .7152 * f(g) + .0722 * f(b); };
const rgb = s => (s.match(/[\d.]+/g) || []).slice(0, 3).map(Number);
const contrast = (a, b) => { const [x, y] = [lum(a), lum(b)].sort((m, n) => n - m); return (x + .05) / (y + .05); };
const LOC = [{ id: 'a1', name: 'A', category: 'academic', lat: 5.65, lng: -0.18, alt_names: [], verification: 'verified', is_published: true }];
const ANN = ['official', 'registration'].map((c, i) => ({ id: 'n' + i, title: 'T' + i, summary: 's', content: null, category: c, source_label: 'UG', source_url: null, published_at: new Date().toISOString(), updated_at: new Date().toISOString(), expires_at: null, status: 'published' }));
const CAT = [{ slug: 'academic', label: 'Academic building', icon: 'school', sort_order: 1 }];
const b = await chromium.launch({ executablePath: process.env.CHROME || '/usr/bin/google-chrome', args: ['--no-sandbox'] });
let bad = 0;
for (const theme of ['light', 'dark']) for (const surface of ['glass', 'solid']) for (const route of ['#/map', '#/updates']) {
  const ctx = await b.newContext({ viewport: { width: 390, height: 844 } });
  await ctx.addInitScript(([t, s]) => { localStorage.setItem('ugnav.welcome.seen', '1'); document.addEventListener('DOMContentLoaded', () => { document.documentElement.dataset.theme = t; document.documentElement.dataset.surface = s; }); }, [theme, surface]);
  await ctx.route(/apirest/, r => r.fulfill({ json: /\/announcements/.test(r.request().url()) ? ANN : /\/locations/.test(r.request().url()) ? LOC : /location_categories/.test(r.request().url()) ? CAT : [] }));
  await ctx.route(/unpkg|fonts|tile|anonymous-token/, r => r.abort());
  const page = await ctx.newPage(); await page.goto(BASE + '/' + route); await page.waitForTimeout(2000);
  const res = await page.evaluate(() => [...document.querySelectorAll('.chip[aria-pressed="true"]')].map(e => { const c = getComputedStyle(e); return { text: e.textContent.trim(), bg: c.backgroundColor, fg: c.color, blur: c.backdropFilter }; }));
  if (!res.length) console.log(`? ${theme}/${surface}/${route}: no chosen chip found`);
  for (const r of res) { const cr = contrast(rgb(r.fg), rgb(r.bg)); const ok = cr >= 4.5 && (r.blur === 'none' || !r.blur); if (!ok) bad++; console.log(`${ok ? 'ok ' : 'BAD'} ${theme}/${surface}/${route} "${r.text}" contrast ${cr.toFixed(1)} blur ${r.blur}`); }
  await ctx.close();
}
await b.close(); process.exit(bad ? 1 : 0);
