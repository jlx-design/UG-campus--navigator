// Admin: prepare an event flyer in the browser (resize, compress, pick colours) before saving it.
export interface PreparedFlyer { data: string; mime: 'image/jpeg'; width: number; height: number; preview: string; palette: string[] }

const hex = (r: number, g: number, b: number) => '#' + [r, g, b].map(v => Math.round(v).toString(16).padStart(2, '0')).join('');

/** Up to 5 distinct, lively colours from the image, most prominent first. */
export function paletteOf(img: CanvasImageSource): string[] {
  const c = document.createElement('canvas'); c.width = 64; c.height = 64;
  const x = c.getContext('2d', { willReadFrequently: true })!; x.drawImage(img, 0, 0, 64, 64);
  const px = x.getImageData(0, 0, 64, 64).data;
  const buckets = new Map<number, { n: number; r: number; g: number; b: number; sat: number }>();
  for (let i = 0; i < px.length; i += 4) {
    const r = px[i], g = px[i + 1], b = px[i + 2]; const mx = Math.max(r, g, b), mn = Math.min(r, g, b);
    const light = (mx + mn) / 510, sat = mx === mn ? 0 : (mx - mn) / (255 - Math.abs(mx + mn - 255) || 1);
    if (light > .92 || light < .07) continue;                      // paper white and near black
    const key = (r >> 5) << 6 | (g >> 5) << 3 | (b >> 5);
    const o = buckets.get(key) || { n: 0, r: 0, g: 0, b: 0, sat: 0 };
    o.n++; o.r += r; o.g += g; o.b += b; o.sat += sat; buckets.set(key, o);
  }
  const ranked = [...buckets.values()].map(o => ({ c: [o.r / o.n, o.g / o.n, o.b / o.n], score: o.n * (0.25 + o.sat / o.n) }))
    .sort((a, b) => b.score - a.score);
  const out: number[][] = [];
  for (const k of ranked) {
    if (out.every(o => Math.hypot(o[0] - k.c[0], o[1] - k.c[1], o[2] - k.c[2]) > 70)) out.push(k.c);
    if (out.length === 5) break;
  }
  // Darken very light picks a little so white text stays readable on them.
  return out.map(([r, g, b]) => { const l = (0.2126 * r + 0.7152 * g + 0.0722 * b) / 255; const f = l > .62 ? .62 / l : 1; return hex(r * f, g * f, b * f); });
}

export async function prepareFlyer(file: File): Promise<PreparedFlyer> {
  if (!/^image\/(jpeg|png|webp|heic|heif)$/i.test(file.type) && !/\.(jpe?g|png|webp)$/i.test(file.name)) throw new Error('Please choose a JPG, PNG or WebP image.');
  if (file.size > 25 * 1024 * 1024) throw new Error('That image is over 25 MB. Please choose a smaller one.');
  const bmp = await createImageBitmap(file).catch(() => { throw new Error('This image could not be read. Try a JPG or PNG.'); });
  const scale = Math.min(1, 1080 / bmp.width, 1600 / bmp.height);
  const w = Math.round(bmp.width * scale), h = Math.round(bmp.height * scale);
  const c = document.createElement('canvas'); c.width = w; c.height = h;
  const x = c.getContext('2d')!; x.fillStyle = '#fff'; x.fillRect(0, 0, w, h); x.drawImage(bmp, 0, 0, w, h);
  const palette = paletteOf(c);
  let q = 0.84, url = c.toDataURL('image/jpeg', q);
  while (url.length > 1_300_000 && q > 0.45) { q -= 0.1; url = c.toDataURL('image/jpeg', q); }
  if (url.length > 1_390_000) throw new Error('This flyer is too detailed to store. Try a smaller image.');
  return { data: url.slice(url.indexOf(',') + 1), mime: 'image/jpeg', width: w, height: h, preview: url, palette };
}
