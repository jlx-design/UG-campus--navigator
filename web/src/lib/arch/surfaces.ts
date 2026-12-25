// Loads the campus surface textures (drawn by tools/textures, no photographs) and hands them to a WebGL 2 context.
export const LAYERS = 9;
export interface Sheets { colour: TexImageSource[]; relief: TexImageSource[]; leaves: TexImageSource; size: number }
let want: Promise<Sheets> | null = null;
const picture = (url: string) => new Promise<HTMLImageElement>((ok, bad) => { const i = new Image(); i.onload = () => ok(i); i.onerror = () => bad(new Error(url)); i.src = url; });
const shrink = (i: HTMLImageElement, n: number): TexImageSource => { if (i.naturalWidth <= n) return i; const c = document.createElement('canvas'); c.width = c.height = n; const x = c.getContext('2d')!; x.imageSmoothingQuality = 'high'; x.drawImage(i, 0, 0, n, n); return c; };
export function loadSurfaces(base = './tex/'): Promise<Sheets> {
  return (want ??= (async () => {
    const small = ((navigator as any).deviceMemory || 8) <= 3, size = small ? 512 : 1024, all = (k: string) => Promise.all(Array.from({ length: LAYERS }, (_, i) => picture(`${base}${k}${i}.webp`)));
    const [c, n, leaves] = await Promise.all([all('s'), all('n'), picture(`${base}leaves.webp`)]);
    return { colour: c.map(i => shrink(i, size)), relief: n, leaves, size };
  })().catch(e => { want = null; throw e; }));
}
/** Lighter copy for the map, where surfaces are seen from further away. */
export const smaller = (s: Sheets, n: number): Sheets => (s.size <= n ? s : { ...s, colour: s.colour.map(i => shrink(i as HTMLImageElement, n)), size: n });
export interface Surfaces { colour: WebGLTexture; relief: WebGLTexture; leaves: WebGLTexture }
export function uploadSurfaces(g: WebGL2RenderingContext, s: Sheets, unit = 6): Surfaces {
  g.pixelStorei(g.UNPACK_FLIP_Y_WEBGL, false); g.pixelStorei(g.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false); g.activeTexture(g.TEXTURE0 + unit);
  const an = g.getExtension('EXT_texture_filter_anisotropic'), sharp = (t: number, k: number) => { if (an) g.texParameterf(t, an.TEXTURE_MAX_ANISOTROPY_EXT, Math.min(k, g.getParameter(an.MAX_TEXTURE_MAX_ANISOTROPY_EXT))); };
  const stack = (list: TexImageSource[], n: number, fmt: number) => { const t = g.createTexture()!, A = g.TEXTURE_2D_ARRAY; g.bindTexture(A, t); g.texStorage3D(A, Math.log2(n) + 1, fmt, n, n, list.length); list.forEach((im, i) => g.texSubImage3D(A, 0, 0, 0, i, n, n, 1, g.RGBA, g.UNSIGNED_BYTE, im as any)); g.generateMipmap(A); g.texParameteri(A, g.TEXTURE_MIN_FILTER, g.LINEAR_MIPMAP_LINEAR); g.texParameteri(A, g.TEXTURE_MAG_FILTER, g.LINEAR); g.texParameteri(A, g.TEXTURE_WRAP_S, g.REPEAT); g.texParameteri(A, g.TEXTURE_WRAP_T, g.REPEAT); sharp(A, 8); g.bindTexture(A, null); return t; };
  const colour = stack(s.colour, s.size, g.SRGB8_ALPHA8), relief = stack(s.relief, 512, g.RGBA8);
  const leaves = g.createTexture()!; g.bindTexture(g.TEXTURE_2D, leaves); g.texImage2D(g.TEXTURE_2D, 0, g.SRGB8_ALPHA8, g.RGBA, g.UNSIGNED_BYTE, s.leaves as any); g.generateMipmap(g.TEXTURE_2D); g.texParameteri(g.TEXTURE_2D, g.TEXTURE_MIN_FILTER, g.LINEAR_MIPMAP_LINEAR); g.texParameteri(g.TEXTURE_2D, g.TEXTURE_MAX_LOD, 6); for (const k of [g.TEXTURE_WRAP_S, g.TEXTURE_WRAP_T]) g.texParameteri(g.TEXTURE_2D, k, g.CLAMP_TO_EDGE); sharp(g.TEXTURE_2D, 4); g.bindTexture(g.TEXTURE_2D, null); g.activeTexture(g.TEXTURE0);
  return { colour, relief, leaves };
}
