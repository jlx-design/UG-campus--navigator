// Loads the campus surface textures (drawn by tools/textures, no photographs) and hands them to a WebGL 2 context.
declare const __ASSET_V__: string;
export const LAYERS = 9;
export interface Sheets { colour: TexImageSource[]; relief: TexImageSource[]; leaves: TexImageSource; size: number }
const tag = typeof __ASSET_V__ === 'undefined' ? '' : `?v=${__ASSET_V__}`; // changes only when these files change, so phones keep them across app updates
const picture = (url: string) => new Promise<HTMLImageElement>((ok, bad) => { const i = new Image(); i.decoding = 'async'; i.onload = () => { const done = () => ok(i); i.decode ? i.decode().then(done, done) : done(); }; i.onerror = () => bad(new Error(url)); i.src = url + tag; });
const files = new Map<string, number>(), watch = new Set<(done: number, all: number) => void>();
const kept = new Map<string, Promise<Sheets>>();
/** The light set (about 0.4 MB) is enough to start; the full one sharpens close-up views once the walk is running. */
export function loadSurfaces(full = false, tick?: (done: number, all: number) => void): Promise<Sheets> {
  const base = full ? './tex/' : './tex/sm/'; let p = kept.get(base);
  if (!p) { let n0 = 0; const one = (u: string) => picture(u).then(i => { files.set(base, ++n0); watch.forEach(f => f(n0, 2 * LAYERS + 1)); return i; }); p = (async () => { const all = (k: string) => Promise.all(Array.from({ length: LAYERS }, (_, i) => one(`${base}${k}${i}.webp`))), [c, n, leaves] = await Promise.all([all('s'), all('n'), one(`${base}leaves.webp`)]); return { colour: c, relief: n, leaves, size: c[0].naturalWidth }; })().catch(e => { kept.delete(base); throw e; }); kept.set(base, p); }
  if (tick) { watch.add(tick); tick(files.get(base) || 0, 2 * LAYERS + 1); const off = () => { watch.delete(tick); }; p.then(off, off); } return p;
}
/** The full set can be let go once it is on the graphics chip. */
export const forgetFull = () => { kept.delete('./tex/'); };
export interface Surfaces { colour: WebGLTexture; relief: WebGLTexture; leaves: WebGLTexture }
export function uploadSurfaces(g: WebGL2RenderingContext, s: Sheets, unit = 6): Surfaces {
  g.pixelStorei(g.UNPACK_FLIP_Y_WEBGL, false); g.pixelStorei(g.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false); g.activeTexture(g.TEXTURE0 + unit);
  const an = g.getExtension('EXT_texture_filter_anisotropic'), sharp = (t: number, k: number) => { if (an) g.texParameterf(t, an.TEXTURE_MAX_ANISOTROPY_EXT, Math.min(k, g.getParameter(an.MAX_TEXTURE_MAX_ANISOTROPY_EXT))); };
  const stack = (list: TexImageSource[], n: number, fmt: number) => { const t = g.createTexture()!, A = g.TEXTURE_2D_ARRAY; g.bindTexture(A, t); g.texStorage3D(A, Math.log2(n) + 1, fmt, n, n, list.length); list.forEach((im, i) => g.texSubImage3D(A, 0, 0, 0, i, n, n, 1, g.RGBA, g.UNSIGNED_BYTE, im as any)); g.generateMipmap(A); g.texParameteri(A, g.TEXTURE_MIN_FILTER, g.LINEAR_MIPMAP_LINEAR); g.texParameteri(A, g.TEXTURE_MAG_FILTER, g.LINEAR); g.texParameteri(A, g.TEXTURE_WRAP_S, g.REPEAT); g.texParameteri(A, g.TEXTURE_WRAP_T, g.REPEAT); sharp(A, 8); g.bindTexture(A, null); return t; };
  const colour = stack(s.colour, s.size, g.SRGB8_ALPHA8), relief = stack(s.relief, (s.relief[0] as HTMLImageElement).naturalWidth || 512, g.RGBA8);
  const leaves = g.createTexture()!; g.bindTexture(g.TEXTURE_2D, leaves); g.texImage2D(g.TEXTURE_2D, 0, g.SRGB8_ALPHA8, g.RGBA, g.UNSIGNED_BYTE, s.leaves as any); g.generateMipmap(g.TEXTURE_2D); g.texParameteri(g.TEXTURE_2D, g.TEXTURE_MIN_FILTER, g.LINEAR_MIPMAP_LINEAR); g.texParameteri(g.TEXTURE_2D, g.TEXTURE_MAX_LOD, 6); for (const k of [g.TEXTURE_WRAP_S, g.TEXTURE_WRAP_T]) g.texParameteri(g.TEXTURE_2D, k, g.CLAMP_TO_EDGE); sharp(g.TEXTURE_2D, 4); g.bindTexture(g.TEXTURE_2D, null); g.activeTexture(g.TEXTURE0);
  return { colour, relief, leaves };
}

/** Same as uploadSurfaces but spread over many frames, so walking does not stutter. Returns null if stopped. */
export async function uploadGently(g: WebGL2RenderingContext, s: Sheets, going: () => boolean): Promise<Surfaces | null> {
  const frame = () => new Promise(r => requestAnimationFrame(r)), an = g.getExtension('EXT_texture_filter_anisotropic'), max = an ? g.getParameter(an.MAX_TEXTURE_MAX_ANISOTROPY_EXT) : 1, plain = () => { g.pixelStorei(g.UNPACK_FLIP_Y_WEBGL, false); g.pixelStorei(g.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false); g.activeTexture(g.TEXTURE6); }, made: WebGLTexture[] = [];
  const give = () => { made.forEach(t => g.deleteTexture(t)); return null; };
  const stack = async (list: TexImageSource[], n: number, fmt: number, k: number) => { const t = g.createTexture()!, A = g.TEXTURE_2D_ARRAY; made.push(t); plain(); g.bindTexture(A, t); g.texStorage3D(A, Math.log2(n) + 1, fmt, n, n, list.length); g.texParameteri(A, g.TEXTURE_MIN_FILTER, g.LINEAR_MIPMAP_LINEAR); g.texParameteri(A, g.TEXTURE_MAG_FILTER, g.LINEAR); g.texParameteri(A, g.TEXTURE_WRAP_S, g.REPEAT); g.texParameteri(A, g.TEXTURE_WRAP_T, g.REPEAT); if (an) g.texParameterf(A, an.TEXTURE_MAX_ANISOTROPY_EXT, Math.min(k, max));
    for (let i = 0; i < list.length; i++) { await frame(); if (!going()) return null; plain(); g.bindTexture(A, t); g.texSubImage3D(A, 0, 0, 0, i, n, n, 1, g.RGBA, g.UNSIGNED_BYTE, list[i] as any); } await frame(); if (!going()) return null; plain(); g.bindTexture(A, t); g.generateMipmap(A); g.bindTexture(A, null); return t; };
  const colour = await stack(s.colour, s.size, g.SRGB8_ALPHA8, 8); if (!colour) return give(); const relief = await stack(s.relief, (s.relief[0] as HTMLImageElement).naturalWidth || 512, g.RGBA8, 4); if (!relief) return give(); await frame(); if (!going()) return give();
  const T = g.TEXTURE_2D, leaves = g.createTexture()!; plain(); g.bindTexture(T, leaves); g.texImage2D(T, 0, g.SRGB8_ALPHA8, g.RGBA, g.UNSIGNED_BYTE, s.leaves as any); g.generateMipmap(T); g.texParameteri(T, g.TEXTURE_MIN_FILTER, g.LINEAR_MIPMAP_LINEAR); g.texParameteri(T, g.TEXTURE_MAX_LOD, 6); for (const k of [g.TEXTURE_WRAP_S, g.TEXTURE_WRAP_T]) g.texParameteri(T, k, g.CLAMP_TO_EDGE); if (an) g.texParameterf(T, an.TEXTURE_MAX_ANISOTROPY_EXT, Math.min(4, max)); g.bindTexture(T, null); g.activeTexture(g.TEXTURE0);
  return { colour, relief, leaves };
}
