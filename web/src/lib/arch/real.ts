// Walking-mode renderer: sunlight, sky light and bounced ground light in linear colour, a drawn sky, soft corner
// shadows (from the depth picture) and film-style tones. Falls back to plain drawing where WebGL 2 is missing.
import { ArchRenderer, Scene, FS, VS, SVS, NOISE, compile } from './render';

export interface View { matrix: number[]; eye: number[]; right: number[]; up: number[]; fwd: number[]; tan: number; aspect: number; near: number; far: number }

// Copies of one shape are placed by aInst (x, y, scale, turn); leaves vary a little in tone from copy to copy.
const PLACE = 'attribute vec4 aInst; vec3 place(vec3 p){ float c = cos(aInst.w), s = sin(aInst.w); return vec3(c * p.x - s * p.y, s * p.x + c * p.y, p.z); }\nuniform vec3 uHill[2]; float hill(float x){ float z = 0.0; for (int i = 0; i < 2; i++) z += uHill[i].z * clamp((uHill[i].x - x) / max(uHill[i].x - uHill[i].y, 0.001), 0.0, 1.0); return z; }\n';
const RVS = PLACE + VS.replace('vW = aPos; vNor = aNor; vCol = aCol;', 'vec3 P = place(aPos) * aInst.z + vec3(aInst.xy, 0.0); vW = P; vH = hill(P.x); vNor = place(aNor); vCol = aCol; if (aCol.a == 7.0 || aCol.a == 16.0) { float t = fract(sin(dot(aInst.xy, vec2(12.99, 78.23))) * 43758.5); vCol.rgb *= aInst.x == 0.0 && aInst.y == 0.0 ? vec3(1.0) : vec3(0.72 + 0.55 * t, 0.8 + 0.38 * t, 0.8 + 0.3 * t); }').replace(/vec4\(aPos, 1\.0\)/g, 'vec4(P + vec3(0.0, 0.0, vH), 1.0)').replace('varying vec2 vUV;', 'varying vec2 vUV; varying float vH;');
const RSVS = PLACE + SVS.replace('void main(){', 'void main(){ vec3 P = place(aPos) * aInst.z + vec3(aInst.xy, 0.0); P.z += hill(P.x);').replace('vec4(aPos, 1.0)', 'vec4(P, 1.0)');
const SKY = `
vec3 skyCol(vec3 d){ float k = pow(1.0 - clamp(d.z, 0.0, 1.0), 3.0); return vec3(0.21, 0.39, 0.68) + vec3(0.46, 0.38, 0.20) * k; }`;
const SKY_VS = `attribute vec2 aPos; varying vec2 vP; void main(){ vP = aPos; gl_Position = vec4(aPos, 0.99999, 1.0); }`;
const SKY_FS = `precision highp float; varying vec2 vP; uniform vec3 uR, uU, uF, uSun; uniform vec2 uK;
${NOISE}${SKY}
void main(){ vec3 d = normalize(uF + uR * vP.x * uK.x + uU * vP.y * uK.y); vec3 c = skyCol(d);
  if (d.z > 0.015) { vec2 q = d.xy / (d.z + 0.16); float n = fbm(q * 0.95 + 2.0) + 0.28 * fbm(q * 4.3); float cl = smoothstep(0.60, 0.86, n) * smoothstep(0.015, 0.14, d.z);
    float lit = 0.86 + 0.5 * (n - fbm((q + uSun.xy * 0.12) * 0.95 + 2.0) - 0.14); c = mix(c, vec3(1.25, 1.22, 1.18) * lit, cl * 0.88); }
  c += vec3(1.0, 0.9, 0.7) * 0.35 * pow(max(dot(d, uSun), 0.0), 24.0);
  c *= 0.62; c = (c * (2.51 * c + 0.03)) / (c * (2.43 * c + 0.59) + 0.14); gl_FragColor = vec4(pow(clamp(c, 0.0, 1.0), vec3(0.4545)), 1.0); }`;
const POST_VS = `#version 300 es
in vec2 aPos; out vec2 p; void main(){ p = aPos * 0.5 + 0.5; gl_Position = vec4(aPos, 0.0, 1.0); }`;
const AO_FS = `#version 300 es
precision highp float; precision highp sampler2D; out vec4 o; uniform sampler2D uDepth; uniform vec2 uK; uniform vec2 uNF; uniform vec2 uPx; uniform vec2 uRad;
float lz(vec2 q){ float d = texture(uDepth, q).r * 2.0 - 1.0; return 2.0 * uNF.x * uNF.y / (uNF.y + uNF.x - d * (uNF.y - uNF.x)); }
vec3 vp(vec2 q){ float z = lz(q); return vec3((q * 2.0 - 1.0) * uK * z, z); }
vec2 snap(vec2 q){ return (floor(q / uPx) + 0.5) * uPx; }
void main(){ vec2 p = (floor(gl_FragCoord.xy) * 2.0 + 0.5) * uPx; vec3 c = vp(p); if (c.z > uRad.y * 1.8) { o = vec4(1.0); return; }
  vec3 l = vp(p - vec2(uPx.x, 0)), r = vp(p + vec2(uPx.x, 0)), t = vp(p + vec2(0, uPx.y)), b = vp(p - vec2(0, uPx.y));
  vec3 dx = abs(l.z - c.z) < abs(r.z - c.z) ? c - l : r - c, dy = abs(b.z - c.z) < abs(t.z - c.z) ? c - b : t - c; vec3 n = normalize(cross(dx, dy)); if (n.z > 0.0) n = -n;
  float rad = uRad.x, sr = min(rad / (c.z * uK.y) * 0.5, 0.16), a = 0.0; float ph = 6.2832 * fract(52.9829 * fract(dot(gl_FragCoord.xy, vec2(0.06711, 0.00584))));
  for (int i = 0; i < 12; i++) { float k = (float(i) + 0.5) / 12.0, an = ph + float(i) * 2.4; vec2 q = p + vec2(cos(an) * uK.y / uK.x, sin(an)) * sr * k; if (q.x < 0.0 || q.y < 0.0 || q.x > 1.0 || q.y > 1.0) continue; q = snap(q); vec3 v = vp(q) - c; float d2 = dot(v, v);
    a += max(0.0, dot(v, n) - 0.012 * c.z * 0.35 - 0.015) / (d2 + 0.05) * rad / 1.3 * step(d2, rad * rad * 2.0); }
  o = vec4(mix(clamp(1.0 - a * 0.115, 0.0, 1.0), 1.0, smoothstep(uRad.y, uRad.y * 1.8, c.z))); }`;
const MIX_FS = `#version 300 es
precision highp float; precision highp sampler2D; in vec2 p; out vec4 o; uniform sampler2D uCol; uniform sampler2D uAO; uniform sampler2D uDepth; uniform vec2 uNF; uniform vec2 uPx; uniform float uOn;
float lz(vec2 q){ float d = texture(uDepth, q).r * 2.0 - 1.0; return 2.0 * uNF.x * uNF.y / (uNF.y + uNF.x - d * (uNF.y - uNF.x)); }
void main(){ vec3 c = texture(uCol, p).rgb; float ao = 1.0;
  if (uOn > 0.5) { float z = lz(p), s = 0.0, w = 0.0; for (int x = -2; x <= 1; x++) for (int y = -2; y <= 1; y++) { vec2 q = p + (vec2(x, y) + 0.5) * uPx * 2.0; float k = exp(-abs(lz(q) - z) * 14.0 / (0.4 + z * 0.08)) + 1e-4; s += texture(uAO, q).r * k; w += k; } ao = s / w; }
  c *= mix(vec3(1.0), vec3(ao, ao * 0.995, ao * 0.985), 0.9); vec2 e = p - 0.5; c *= 1.0 - 0.22 * dot(e, e); o = vec4(c, 1.0); }`;

export const RFS = `#define REAL\n${FS.replace('varying vec2 vUV;', 'varying vec2 vUV; varying float vH;').replace(/uEye( - |, )vW/g, 'uEye$1(vW + vec3(0.0, 0.0, vH))').replace('void main() {', `${SKY}\nvoid main() {`)}`;
/** The same light for the map layer, drawn straight into the map's own picture. */
export const mapRenderer = (gl: WebGLRenderingContext) => { const r = new ArchRenderer(gl, RFS, RVS, RSVS); r.bias = 0.0011; return r; };

export class RealRenderer extends ArchRenderer {
  private g2: WebGL2RenderingContext | null; private skyP: WebGLProgram; private aoP: WebGLProgram | null = null; private mixP: WebGLProgram | null = null;
  private tri: WebGLBuffer; private L2 = new Map<WebGLProgram, Record<string, any>>(); private t: any = null; private w = 0; private h = 0;
  /** 2 = everything, 1 = no corner shadows, 0 = no smoothing pass at all. */
  quality = 2;
  /** The climbs of the ground: from x, to x, metres gained. Zero means flat. */
  setHill(climbs: { a: number; b: number; h: number }[]) {
    const G = this.gl, v = new Float32Array(6); climbs.slice(0, 2).forEach((c, i) => v.set([c.a, c.b, c.h], i * 3));
    for (const p of [this.main, this.shadow]) { G.useProgram(p); G.uniform3fv(G.getUniformLocation(p, 'uHill[0]'), v); }
  }
  constructor(gl: WebGLRenderingContext | WebGL2RenderingContext) {
    super(gl as WebGLRenderingContext, RFS, RVS, RSVS);
    this.g2 = typeof WebGL2RenderingContext !== 'undefined' && gl instanceof WebGL2RenderingContext ? gl : null; if (!this.g2) this.quality = 0;
    const G = this.gl; this.skyP = compile(G, SKY_VS, SKY_FS);
    this.tri = G.createBuffer()!; G.bindBuffer(G.ARRAY_BUFFER, this.tri); G.bufferData(G.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), G.STATIC_DRAW);
    if (this.g2) try { this.aoP = compile(G, POST_VS, AO_FS); this.mixP = compile(G, POST_VS, MIX_FS); } catch (e) { console.warn('walk mode: plain drawing', e); this.quality = 0; }
  }
  private u(p: WebGLProgram, n: string) { let m = this.L2.get(p); if (!m) this.L2.set(p, (m = {})); return n in m ? m[n] : (m[n] = this.gl.getUniformLocation(p, n)); }
  private targets(w: number, h: number) {
    const g = this.g2!; if (this.t && this.w === w && this.h === h) return; if (this.t) this.drop(); this.w = w; this.h = h;
    const tex = (W: number, H: number, i: number, f: number, ty: number, fl: number) => { const t = g.createTexture(); g.bindTexture(g.TEXTURE_2D, t); g.texImage2D(g.TEXTURE_2D, 0, i, W, H, 0, f, ty, null); for (const k of [g.TEXTURE_MIN_FILTER, g.TEXTURE_MAG_FILTER]) g.texParameteri(g.TEXTURE_2D, k, fl); for (const k of [g.TEXTURE_WRAP_S, g.TEXTURE_WRAP_T]) g.texParameteri(g.TEXTURE_2D, k, g.CLAMP_TO_EDGE); return t; };
    const ms = Math.min(4, g.getParameter(g.MAX_SAMPLES)), rb = (f: number) => { const r = g.createRenderbuffer(); g.bindRenderbuffer(g.RENDERBUFFER, r); g.renderbufferStorageMultisample(g.RENDERBUFFER, ms, f, w, h); return r; };
    const t: any = this.t = { c: tex(w, h, g.RGBA8, g.RGBA, g.UNSIGNED_BYTE, g.LINEAR), d: tex(w, h, g.DEPTH_COMPONENT24, g.DEPTH_COMPONENT, g.UNSIGNED_INT, g.NEAREST), a: tex(w >> 1, h >> 1, g.RGBA8, g.RGBA, g.UNSIGNED_BYTE, g.LINEAR), rc: rb(g.RGBA8), rd: rb(g.DEPTH_COMPONENT24), ms: g.createFramebuffer(), one: g.createFramebuffer(), ao: g.createFramebuffer() };
    g.bindFramebuffer(g.FRAMEBUFFER, t.ms); g.framebufferRenderbuffer(g.FRAMEBUFFER, g.COLOR_ATTACHMENT0, g.RENDERBUFFER, t.rc); g.framebufferRenderbuffer(g.FRAMEBUFFER, g.DEPTH_ATTACHMENT, g.RENDERBUFFER, t.rd);
    let ok = g.checkFramebufferStatus(g.FRAMEBUFFER) === g.FRAMEBUFFER_COMPLETE;
    g.bindFramebuffer(g.FRAMEBUFFER, t.one); g.framebufferTexture2D(g.FRAMEBUFFER, g.COLOR_ATTACHMENT0, g.TEXTURE_2D, t.c, 0); g.framebufferTexture2D(g.FRAMEBUFFER, g.DEPTH_ATTACHMENT, g.TEXTURE_2D, t.d, 0); ok = ok && g.checkFramebufferStatus(g.FRAMEBUFFER) === g.FRAMEBUFFER_COMPLETE;
    g.bindFramebuffer(g.FRAMEBUFFER, t.ao); g.framebufferTexture2D(g.FRAMEBUFFER, g.COLOR_ATTACHMENT0, g.TEXTURE_2D, t.a, 0); ok = ok && g.checkFramebufferStatus(g.FRAMEBUFFER) === g.FRAMEBUFFER_COMPLETE;
    g.bindFramebuffer(g.FRAMEBUFFER, null); if (!ok) { this.drop(); this.quality = 0; }
  }
  private drop() { const g = this.g2!, t = this.t; if (!t) return; [t.c, t.d, t.a].forEach((x: any) => g.deleteTexture(x)); [t.rc, t.rd].forEach((x: any) => g.deleteRenderbuffer(x)); [t.ms, t.one, t.ao].forEach((x: any) => g.deleteFramebuffer(x)); this.t = null; }
  private full(p: WebGLProgram) { const G = this.gl, a = G.getAttribLocation(p, 'aPos'); for (let i = 0; i < 5; i++) if (i !== a) G.disableVertexAttribArray(i); G.bindBuffer(G.ARRAY_BUFFER, this.tri); G.enableVertexAttribArray(a); G.vertexAttribPointer(a, 2, G.FLOAT, false, 0, 0); G.drawArrays(G.TRIANGLES, 0, 3); }

  render(scenes: Scene[], v: View, light: number[], sun: number[], w: number, h: number, reach = 55) {
    const G = this.gl, g = this.g2; if (this.quality > 0) this.targets(w, h); const post = this.quality > 0 && !!this.t;
    G.bindFramebuffer(G.FRAMEBUFFER, post ? this.t.ms : null); G.viewport(0, 0, w, h); G.enable(G.DEPTH_TEST); G.depthMask(true); G.clearColor(0.6, 0.72, 0.86, 1); G.clear(G.COLOR_BUFFER_BIT | G.DEPTH_BUFFER_BIT);
    const fog = [0.66, 0.77, 0.89];
    // `reach` is half the width the sun map covers: wider views need a coarser bias and wider corner shadows.
    this.bias = 0.00022 * Math.max(1, reach / 55); const rad = Math.max(1.3, reach / 38), fade = Math.max(90, reach * 3.2);
    this.draw(scenes, v.matrix, light, sun, v.eye, fog, reach > 60 ? 2600 : 900, true, 1);
    const S = this.skyP; G.useProgram(S); G.depthFunc(G.LEQUAL); G.uniform3fv(this.u(S, 'uR'), v.right); G.uniform3fv(this.u(S, 'uU'), v.up); G.uniform3fv(this.u(S, 'uF'), v.fwd); G.uniform3fv(this.u(S, 'uSun'), sun); G.uniform2f(this.u(S, 'uK'), v.tan * v.aspect, v.tan); this.full(S); G.depthFunc(G.LESS);
    if (!post || !g) return;
    g.bindFramebuffer(g.READ_FRAMEBUFFER, this.t.ms); g.bindFramebuffer(g.DRAW_FRAMEBUFFER, this.t.one); g.blitFramebuffer(0, 0, w, h, 0, 0, w, h, g.COLOR_BUFFER_BIT | g.DEPTH_BUFFER_BIT, g.NEAREST);
    g.disable(g.DEPTH_TEST); const bind = (u: number, t: any) => { g.activeTexture(g.TEXTURE0 + u); g.bindTexture(g.TEXTURE_2D, t); };
    if (this.quality > 1) { const p = this.aoP!; g.bindFramebuffer(g.FRAMEBUFFER, this.t.ao); g.viewport(0, 0, w >> 1, h >> 1); g.useProgram(p); bind(4, this.t.d); g.uniform1i(this.u(p, 'uDepth'), 4); g.uniform2f(this.u(p, 'uK'), v.tan * v.aspect, v.tan); g.uniform2f(this.u(p, 'uNF'), v.near, v.far); g.uniform2f(this.u(p, 'uRad'), rad, fade); g.uniform2f(this.u(p, 'uPx'), 1 / w, 1 / h); this.full(p); }
    const p = this.mixP!; g.bindFramebuffer(g.FRAMEBUFFER, null); g.viewport(0, 0, w, h); g.useProgram(p); bind(3, this.t.c); bind(4, this.t.d); bind(5, this.t.a); g.uniform1i(this.u(p, 'uCol'), 3); g.uniform1i(this.u(p, 'uDepth'), 4); g.uniform1i(this.u(p, 'uAO'), 5); g.uniform1f(this.u(p, 'uOn'), this.quality > 1 ? 1 : 0); g.uniform2f(this.u(p, 'uNF'), v.near, v.far); g.uniform2f(this.u(p, 'uPx'), 1 / w, 1 / h); this.full(p);
    g.activeTexture(g.TEXTURE0); g.enable(g.DEPTH_TEST);
  }
}
