// The campus look for WebGL 2 phones: drawn surface textures with relief, sun and sky light in linear colour, two ranges
// of soft shadow, leaves that glow against the sun, haze, and water that mirrors the scene. `real.ts` stays as the plainer
// version for older phones.
import { ArchRenderer, NOISE, Scene, begin } from './render';
import type { View } from './real';
import { Sheets, Surfaces, uploadSurfaces } from './surfaces';

const PLACE = `
uniform vec3 uHill[2]; uniform float uTime;
float hill(float x){ float z = 0.0; for (int i = 0; i < 2; i++) z += uHill[i].z * clamp((uHill[i].x - x) / max(uHill[i].x - uHill[i].y, 0.001), 0.0, 1.0); return z; }
vec3 turn(vec3 p, float a){ float c = cos(a), s = sin(a); return vec3(c * p.x - s * p.y, s * p.x + c * p.y, p.z); }`;
const VS = `#version 300 es
in vec3 aPos; in vec3 aNor; in vec4 aCol; in vec2 aUV; in vec4 aInst;
uniform mat4 uMatrix; uniform mat4 uLight; ${PLACE}
out vec3 vNor; out vec4 vCol; out vec3 vW; out vec4 vL; out vec2 vUV; out float vH;
void main() { vec3 P = turn(aPos, aInst.w) * aInst.z + vec3(aInst.xy, 0.0); vH = hill(P.x); vCol = aCol; vUV = aUV; vNor = turn(aNor, aInst.w);
  if (aCol.a == 18.0) { float k = min(P.z * 0.012, 0.16); P.xy += k * vec2(sin(uTime * 1.1 + P.x * 0.35 + P.z), cos(uTime * 0.9 + P.y * 0.4 + P.x)) + 0.25 * k * sin(uTime * 3.1 + P.yx * 2.3); }
  if (aInst.x != 0.0 && (aCol.a == 18.0 || aCol.a == 7.0)) { float t = fract(sin(dot(aInst.xy, vec2(12.99, 78.23))) * 43758.5), u = fract(t * 57.3); vCol.rgb *= vec3(0.80 + 0.42 * t, 0.86 + 0.26 * u, 0.78 + 0.34 * t); }
  vW = P; vec4 q = vec4(P + vec3(0.0, 0.0, vH), 1.0); vL = uLight * q; gl_Position = uMatrix * q; }`;
export const SKY = `
vec3 skyCol(vec3 d){ float z = max(d.z, 0.0), k = pow(1.0 - z, 4.0); vec3 c = mix(vec3(0.135, 0.30, 0.66), vec3(0.62, 0.75, 0.90), k); float s = max(dot(d, uSun), 0.0); return c + vec3(1.0, 0.80, 0.52) * (0.10 * pow(s, 4.0) + 0.28 * pow(s, 32.0)); }`;
const HEAD = `#version 300 es
precision highp float; precision highp sampler2DArray; precision highp sampler2DShadow;
in vec3 vNor; in vec4 vCol; in vec3 vW; in vec4 vL; in vec2 vUV; in float vH; out vec4 o;
uniform float uBias; uniform vec3 uSun; uniform vec3 uEye; uniform sampler2D uSigns; uniform sampler2D uPhoto; uniform float uShadowOn; uniform float uHi; uniform float uDim; uniform float uTex;
uniform sampler2DArray uSurf; uniform sampler2DArray uBump; uniform sampler2D uLeaf;
${NOISE}${SKY}`;
const FS = (cascade: boolean) => `${HEAD}
${cascade ? `uniform sampler2DShadow uS0; uniform sampler2DShadow uS1; uniform mat4 uL0; uniform mat4 uL1;
float tap(sampler2DShadow m, vec3 p, float r, float b){ float s = 0.0, a = 6.2832 * fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715)))); for (int i = 0; i < 8; i++) { float k = sqrt((float(i) + 0.5) / 8.0) * r, t = a + float(i) * 2.39996; s += texture(m, vec3(p.xy + vec2(cos(t), sin(t)) * k, p.z - b)); } return s / 8.0; }
float shadowAt(float nl, vec3 n){ vec3 w = vW + vec3(0.0, 0.0, vH); float g = 1.0 - nl; vec3 p = (uL0 * vec4(w + n * (0.02 + 0.05 * g), 1.0)).xyz * 0.5 + 0.5, q = (uL1 * vec4(w + n * (0.08 + 0.25 * g), 1.0)).xyz * 0.5 + 0.5; vec2 e = abs(p.xy - 0.5), f = abs(q.xy - 0.5); float in0 = 1.0 - smoothstep(0.42, 0.49, max(e.x, e.y)), in1 = 1.0 - smoothstep(0.44, 0.495, max(f.x, f.y)), far = 1.0;
  if (in0 < 1.0 && in1 > 0.0) far = mix(1.0, tap(uS1, q, 1.4 / 2048.0, 0.00025), in1); if (in0 > 0.0) return mix(far, tap(uS0, p, 2.6 / 2048.0, 0.00010), in0); return far; }`
: `uniform sampler2D uShadow; float unpack(vec4 c){ return dot(c, vec4(1.0, 1.0/255.0, 1.0/65025.0, 1.0/16581375.0)); }
float shadowAt(float nl, vec3 n){ if (uShadowOn < 0.5) return 1.0; vec3 p = vL.xyz / vL.w * 0.5 + 0.5; if (p.x < 0.0 || p.x > 1.0 || p.y < 0.0 || p.y > 1.0) return 1.0; float s = 0.0, px = 1.0 / 2048.0, bias = uBias * (1.0 + 3.0 * (1.0 - nl)); vec2 g = p.xy * 2048.0 - 0.5, fr = fract(g), b = (floor(g) + 0.5) * px;
  for (int x = -1; x <= 2; x++) for (int y = -1; y <= 2; y++) { float wx = x == -1 ? 1.0 - fr.x : x == 2 ? fr.x : 1.0, wy = y == -1 ? 1.0 - fr.y : y == 2 ? fr.y : 1.0; s += (p.z - bias > unpack(texture(uShadow, b + vec2(float(x), float(y)) * px))) ? 0.0 : wx * wy; } return s / 9.0; }`}
uniform vec3 uHill[2]; vec3 N0; // surface direction once the ground is lifted
void lean(){ vec3 n = vNor; for (int i = 0; i < 2; i++) if (vW.x < uHill[i].x && vW.x > uHill[i].y) n.x += n.z * uHill[i].z / max(uHill[i].x - uHill[i].y, 0.001); N0 = normalize(n); }
vec3 lin(vec3 c){ return pow(max(c, 0.0), vec3(2.2)); }
void main() { lean();
  vec3 n = N0; float mat = floor(vCol.a + 0.5); vec2 wp = vW.xy; vec3 toEye = uEye - (vW + vec3(0.0, 0.0, vH)); float d0 = length(toEye); vec3 v = toEye / d0;
  float leaf = 0.0, alpha = 1.0, rough = 0.85, ao = 1.0, spec = 0.04; vec3 alb = lin(vCol.rgb);
  if (mat == 13.0) { float edge = 1.0 - smoothstep(0.3, 0.5, distance(vUV, vec2(0.5))), a = (1.0 - shadowAt(1.0, vec3(0.0, 0.0, 1.0))) * 0.56 + 0.14 * smoothstep(0.35, 0.75, fbm(wp * 0.11)) + 0.08 * vn(wp * 0.9); o = vec4(vec3(0.03, 0.05, 0.03) * a * edge, a * edge); return; }
  if (mat == 18.0) { // a spray of leaves, a frond or flowers from the plant sheet
    vec4 t = texture(uLeaf, vUV); vec2 z = fwidth(vUV) * 2048.0; float lod = max(0.0, log2(max(max(z.x, z.y), 1.0))); float a = t.a * (1.0 + 0.32 * lod);
    ${cascade ? `alpha = clamp((a - 0.45) / max(fwidth(a), 0.001) + 0.5, 0.0, 1.0); alpha *= smoothstep(0.7, 1.5, d0); if (alpha < 0.05) discard;` : `if (a < 0.45) discard;`}
    alb = t.rgb * vCol.rgb; leaf = 1.0; rough = 0.55;
  } else if (mat == 7.0 || mat == 16.0) { if (d0 < 3.0) discard; vec3 w = vW + 0.35 * vec3(vn(vW.yz * 2.0), vn(vW.zx * 2.0), vn(vW.xy * 2.0)); float a = vn(w.xy * 2.3 + w.z * 1.9) * 0.6 + vn(w.yz * 5.1 - w.x * 3.3) * 0.4; alb *= (0.4 + 0.9 * smoothstep(0.22, 0.85, a)) * 0.62; leaf = 1.0; }
  else if (mat == 26.0) { alb *= mix(vec3(0.60, 0.63, 0.40), vec3(0.95, 0.76, 0.46), 0.8 * smoothstep(0.42, 0.74, fbm(wp * 0.05 + 3.0) + 0.3 * (fbm(wp * 0.31) - 0.5))) * (0.75 + 0.5 * vn(wp * 1.3)); leaf = 0.7; }
  else if (mat == 10.0) { alb = lin(texture(uSigns, vUV).rgb) * 0.75; rough = 0.4; }
  else if (mat == 15.0) alb = lin(texture(uPhoto, vUV).rgb) * 0.8;
  else if (mat == 1.0) { rough = 0.05; spec = 0.05; }
  else if (mat == 17.0) { rough = 0.12; spec = 0.05; }
  else if (mat == 11.0) { rough = 0.6; spec = 0.06; alb *= 0.8; }
  else { // solid surfaces: which texture, how large, how much of its own colour
    float layer = -1.0, sz = 1.0, own = 1.0, k = 1.0; vec3 ref = vec3(0.5); bool up = abs(n.z) > 0.62;
    vec3 T = up ? vec3(1.0, 0.0, 0.0) : normalize(cross(vec3(0.0, 0.0, 1.0), n)); vec3 B = up ? vec3(0.0, 1.0, 0.0) : cross(n, T); vec2 q = up ? wp : vec2(dot(vW, T), vW.z); vec2 mul = vec2(1.0);
    if (mat == 22.0 || mat == 28.0) { layer = 0.0; sz = 2.1; ref = vec3(0.329, 0.160, 0.057); own = 0.12; rough = 0.92; }
    else if (mat == 23.0 || mat == 12.0) { layer = 1.0; sz = mat == 12.0 ? 2.0 : 2.6; ref = vec3(0.275, 0.215, 0.15); own = 0.6; rough = 0.74; }
    else if (mat == 2.0 || mat == 21.0 || mat == 25.0) { layer = 2.0; sz = 3.1; ref = vec3(0.79, 0.76, 0.70); own = 0.9; rough = 0.88; }
    else if (mat == 3.0) { layer = 3.0; T = normalize(cross(vec3(0.0, 0.0, 1.0), n) + vec3(1e-5)); B = cross(n, T); q = vec2(dot(vW, T), dot(vW, B)); sz = 1.76; mul = vec2(1.0, 0.667); ref = vec3(0.21, 0.058, 0.026); own = 0.35; rough = 0.82; }
    else if (mat == 5.0) { layer = 4.0; sz = 2.4; own = 0.45; ref = vec3(0.18, 0.26, 0.05); rough = 0.95; }
    else if (mat == 6.0) { layer = 5.0; sz = 2.6; own = 0.4; ref = vec3(0.15); rough = 0.9; }
    else if (mat == 30.0) { layer = 6.0; q = vUV; sz = 1.0; own = 0.7; ref = vec3(0.213, 0.170, 0.115); T = normalize(cross(vec3(0.0, 0.0, 1.0), n) + vec3(1e-4)); B = cross(n, T); rough = 0.95; }
    else if (mat == 31.0) { layer = 7.0; sz = 1.7; if (!up) q = vec2(abs(n.x) > abs(n.y) ? vW.y : vW.x, vW.z); own = 0.75; ref = vec3(0.42, 0.37, 0.29); rough = 0.8; }
    else if (mat == 8.0) { layer = 8.0; sz = 1.7; own = 0.2; rough = 0.95; }
    else if (mat == 32.0) { layer = 8.0; sz = 1.5; own = 0.0; rough = 0.95; }
    else if (mat == 33.0) { alb *= 0.72; alpha = clamp(smoothstep(0.30, 0.52, 0.55 * vn(wp * 11.0) + 0.6 * fbm(wp * 1.3)) + 0.25, 0.0, 1.0); if (alpha < 0.3) discard; }
    else if (mat == 9.0) { layer = 5.0; sz = 0.9; own = 1.0; ref = vec3(0.045); rough = 0.9; }
    else if (mat == 0.0) { layer = 7.0; sz = 1.3; if (!up) q = vec2(abs(n.x) > abs(n.y) ? vW.y : vW.x, vW.z); own = 1.0; ref = vec3(0.42, 0.37, 0.29); k = 0.5; rough = 0.7; }
    if (layer >= 0.0 && uTex > 0.5) {
      vec2 g = vec2(q.x, -q.y) / sz * mul, gx = dFdx(g), gy = dFdy(g); if (layer == 1.0) g.x += floor(h1(vec2(floor(g.y), layer + 3.0)) * 64.0) / 64.0;
      vec3 t = textureGrad(uSurf, vec3(g, layer), gx, gy).rgb; vec3 b = textureGrad(uBump, vec3(g, layer), gx, gy).rgb; float far = smoothstep(18.0, 70.0, d0); if (layer < 1.5) { t = max(t, ref * (layer < 0.5 ? 0.42 : 0.50)); b.z = mix(b.z, 1.0, 0.45); } if (layer == 0.0) t = mix(t, vec3(dot(t, vec3(0.35, 0.45, 0.2))) * vec3(1.12, 0.98, 0.84), 0.22) * 1.08;
      if (layer == 2.0) t = mix(ref * 1.02, t, 0.5);
      if (mat == 5.0) { vec2 g2 = mat2(0.8, 0.6, -0.6, 0.8) * g * 0.31; vec3 t2 = texture(uSurf, vec3(g2, layer)).rgb; t = mix(t, t2 * 1.05, 0.38 + 0.3 * far); float m = fbm(wp * 0.05 + 3.0), m2 = fbm(wp * 0.31); t *= 0.72 + 0.62 * m2; t = mix(t, t * vec3(1.9, 1.36, 1.0), 0.85 * smoothstep(0.42, 0.74, m + 0.3 * (m2 - 0.5))); t = mix(t, vec3(0.19, 0.115, 0.06) * (0.6 + 0.8 * m2), 0.8 * smoothstep(0.74, 0.92, m + 0.4 * (vn(wp * 0.8) - 0.4))); }
      else if (mat == 6.0) { t *= 0.86 + 0.32 * fbm(wp * 0.23);
        if (vUV.y > 2.5) { float a = abs(vUV.y - 4.0), side = step(4.0, vUV.y), cell = floor(vUV.x / 7.0 + side * 37.0), f = fract(vUV.x / 7.0), pick = h1(vec2(cell, 7.0)); // worn lanes, a dusty edge, old repairs
          t *= 1.0 - 0.17 * (smoothstep(0.16, 0.0, abs(a - 0.27)) + smoothstep(0.16, 0.0, abs(a - 0.72))); t *= 1.0 + 0.16 * smoothstep(0.10, 0.0, abs(a - 0.5));
          float e = pick * 0.25, box = step(0.88, pick) * smoothstep(e, e + 0.01, f) * smoothstep(0.55 + e, 0.54 + e, f) * smoothstep(0.15, 0.17, a) * smoothstep(0.86, 0.84, a); t *= 1.0 - 0.34 * box;
          t = mix(t, vec3(0.25, 0.155, 0.095) * (0.7 + 0.6 * vn(wp * 7.0)), 0.75 * smoothstep(0.80, 1.02, a + 0.22 * (fbm(wp * 0.8) - 0.5) + 0.1 * (vn(wp * 5.0) - 0.5))); } } else if (layer < 1.5) { t *= 0.78 + 0.44 * fbm(q * 0.27 + 5.0); }
      else if (layer == 7.0) t = mix(ref, t, k) * (0.86 + 0.28 * fbm(q * 0.6));
      if (mat == 32.0) { t = mix(t * 1.75, vec3(0.27, 0.165, 0.10) * (0.65 + 0.7 * fbm(wp * 2.1)), 0.35 + 0.4 * fbm(wp * 0.7)); alpha = clamp(smoothstep(1.0, 0.48, vUV.x + 0.75 * (fbm(wp * 0.8) - 0.5) + 0.5 * (vn(wp * 5.0) - 0.5)) * 1.15, 0.0, 1.0); if (alpha < 0.06) discard; }
      vec3 tint = clamp(alb / ref, vec3(0.0), vec3(3.2)); if (layer == 2.0) t = mix(ref, t, 0.45); alb = t * mix(vec3(1.0), tint, own); if (mat == 23.0 || mat == 12.0) alb *= 1.12; if (layer == 2.0) alb *= 1.10;
      vec2 nx = (b.xy * 2.0 - 1.0) * (mat == 0.0 ? 0.6 : layer == 2.0 ? 0.4 : 1.0) * (1.0 - 0.65 * far); n = normalize(T * nx.x + B * nx.y + n * sqrt(max(1.0 - dot(nx, nx), 0.05))); ao = mix(b.z, 1.0, 0.45 * far); ao = mix(1.0, ao, k);
      if (!up && (layer == 0.0 || layer == 2.0 || layer == 7.0)) { float s = q.x, low = smoothstep(0.75, 0.0, vW.z + 0.35 * vn(vec2(s * 1.9, 2.0))); if (layer == 2.0) { alb = mix(alb, alb * vec3(0.72, 0.56, 0.42), 0.42 * low); float run = smoothstep(0.62, 0.95, vn(vec2(s * 2.6, vW.z * 0.12))) * smoothstep(0.35, 0.7, vn(vec2(s * 9.0, vW.z * 0.35))); alb *= 1.0 - 0.20 * run; alb *= 0.92 + 0.13 * fbm(vec2(s, vW.z) * 0.7); } else alb = mix(alb, alb * vec3(0.62, 0.68, 0.46), 0.6 * low); }
      if (mat == 25.0) { float w = fract(q.x / 2.9); alb = mix(vec3(0.045, 0.028, 0.02), alb, step(0.42, w)); }
    }
    if (mat == 24.0) { float g = fract(vW.z * 9.0), nr = clamp(1.0 - d0 / 60.0, 0.0, 1.0); alb *= mix(0.8, 0.45 + 0.75 * smoothstep(0.0, 0.55, g), nr) * (0.8 + 0.4 * h1(floor(vec2(dot(vW, T) * 0.7, vW.z * 9.0)))); n = normalize(n + vec3(0.0, 0.0, 0.8 - 1.1 * g) * nr); ao = mix(1.0, 0.45 + 0.55 * smoothstep(0.0, 0.3, g), nr); rough = 0.62; }
    else if (mat == 4.0) { vec2 g = wp * 4.2, c = floor(g), f = fract(g), id; float z = mod(c.x - c.y, 4.0), e; if (z < 0.5) { id = c; e = min(min(f.x, f.y), 1.0 - f.y); } else if (z < 1.5) { id = c - vec2(1.0, 0.0); e = min(min(1.0 - f.x, f.y), 1.0 - f.y); } else if (z < 2.5) { id = c - vec2(0.0, 1.0); e = min(min(f.x, 1.0 - f.x), 1.0 - f.y); } else { id = c; e = min(min(f.x, 1.0 - f.x), f.y); } alb *= 0.7 * (0.75 + 0.4 * h1(id)) * (0.4 + 0.6 * smoothstep(0.0, 0.08, e)) * (0.85 + 0.3 * vn(g * 3.0)); }
    else if (mat == 14.0) { vec2 g = wp * 1.25, f = fract(g) - 0.5, d = abs(f) - vec2(0.2); float j = smoothstep(0.0, 0.025, 0.5 - max(abs(f.x), abs(f.y))), rr = length(max(d, 0.0)) + min(max(d.x, d.y), 0.0) - 0.12; alb *= 0.66 * (0.85 + 0.25 * h1(floor(g))) * (0.35 + 0.65 * j) * (0.6 + 0.4 * smoothstep(0.008, 0.022, abs(rr))) * (0.85 + 0.25 * fbm(wp * 2.0)); }
    else if (mat == 27.0) { alb *= 0.6; rough = 0.1; }
  }
  if (leaf < 0.5 && dot(n, v) < 0.0 && dot(N0, v) < 0.0) n = -n;
  float raw = dot(n, uSun), nl = leaf > 0.5 ? max(raw * 0.6 + 0.4, 0.0) : max(raw, 0.0), sh = nl > 0.0 ? shadowAt(max(raw, 0.0), leaf > 0.5 ? uSun : N0 * sign(dot(N0, v) + 1e-3)) : 0.0;
  vec3 sun = vec3(1.0, 0.905, 0.76) * 3.35, sky = mix(vec3(0.42, 0.34, 0.23), vec3(0.50, 0.63, 0.86), 0.5 + 0.5 * n.z) * 0.98; if (leaf > 0.5) { sh = 0.16 + 0.84 * sh; sky *= vec3(1.22, 1.28, 0.88); } else sky += vec3(0.34, 0.29, 0.20) * (1.0 - abs(n.z)); // light thrown back up from sunlit ground onto walls
  vec3 c = alb * (sun * nl * sh * mix(1.0, ao, 0.35) + sky * ao);
  if (leaf > 0.5) c += alb * vec3(1.25, 1.35, 0.45) * sun * 0.42 * pow(max(dot(-v, uSun), 0.0), 2.5) * sh * leaf; // light through the leaf
  vec3 h = normalize(uSun + v), r = reflect(-v, n); float nh = max(dot(n, h), 0.0), nv = max(dot(n, v), 0.02), a2 = max(pow(rough, 4.0), 1e-4), den = nh * nh * (a2 - 1.0) + 1.0, F = spec + (1.0 - spec) * pow(1.0 - max(dot(h, v), 0.0), 5.0), vis = 0.25 / mix(nl * nv, 1.0, 0.25 + 0.5 * rough);
  c += sun * min(a2 / (3.1416 * den * den), 60.0) * F * vis * max(raw, 0.0) * sh * (leaf > 0.5 ? 0.35 : 1.0);
  float Fe = spec + (max(1.0 - rough, spec) - spec) * pow(1.0 - nv, 5.0); vec3 env = r.z > 0.0 ? skyCol(r) : mix(vec3(0.17, 0.16, 0.10), skyCol(vec3(1.0, 0.0, 0.02)), smoothstep(-0.3, 0.0, r.z)); c += env * Fe * ao * (leaf > 0.5 ? 0.10 : 1.0);
  if (mat == 1.0) { vec3 sc = env; if (r.z > 0.02) sc += vec3(0.7) * smoothstep(0.55, 0.8, fbm(r.xy / (r.z + 0.2) + 2.0)); else sc = mix(sc, vec3(0.06, 0.10, 0.04), 0.5); c = alb * 0.3 * (sun * nl * sh + sky) + sc * (0.06 + 0.94 * pow(1.0 - nv, 5.0) + 0.05); }
  ${cascade ? `float hz = 1.0 - exp(-pow(d0 / 620.0, 1.35)); vec3 hc = vec3(0.60, 0.72, 0.87) + vec3(0.55, 0.36, 0.14) * pow(max(dot(-v, uSun), 0.0), 6.0); c = mix(c, hc, hz * 0.86);
  c = mix(c, vec3(0.05, 0.2, 1.0), uHi * 0.3) * uDim; o = vec4(sqrt(clamp(c / 6.0, 0.0, 1.0)), alpha);`
: `c *= 0.66 * uDim; c = (c * (2.51 * c + 0.03)) / (c * (2.43 * c + 0.59) + 0.14); o = vec4(mix(pow(clamp(c, 0.0, 1.0), vec3(0.4545)), vec3(0.22, 0.45, 1.0), uHi * 0.38), 1.0);`}
}`;
const SHV = `#version 300 es
in vec3 aPos; in vec4 aCol; in vec2 aUV; in vec4 aInst; uniform mat4 uLight; ${PLACE}
out vec2 vUV; flat out float vM; void main(){ vec3 P = turn(aPos, aInst.w) * aInst.z + vec3(aInst.xy, 0.0); P.z += hill(P.x); vUV = aUV; vM = aCol.a; gl_Position = uLight * vec4(P, 1.0); }`;
const SHF = (pack: boolean) => `#version 300 es
precision highp float; in vec2 vUV; flat in float vM; uniform sampler2D uLeaf; ${pack ? 'out vec4 o;' : ''}
void main(){ if (vM > 17.5 && vM < 18.5 && texture(uLeaf, vUV, 1.0).a < 0.42) discard; ${pack ? 'vec4 e = fract(vec4(1.0, 255.0, 65025.0, 16581375.0) * gl_FragCoord.z); o = e - e.yzww * vec4(1.0/255.0, 1.0/255.0, 1.0/255.0, 0.0);' : ''} }`;

/** The map layer with the same surfaces; drawn into the map's own picture. */
export const mapPbr = (gl: WebGLRenderingContext) => { const r = new Textured(gl, FS(false), VS, SHV, SHF(true)); r.bias = 0.0011; return r; };

class Textured extends ArchRenderer {
  tex: Surfaces | null = null; protected spot = new Map<WebGLProgram, Record<string, any>>();
  constructor(gl: WebGLRenderingContext, fs: string, vs: string, svs: string, sfs: string) { super(gl, fs, vs, svs, sfs); }
  u(p: WebGLProgram, n: string) { let m = this.spot.get(p); if (!m) this.spot.set(p, (m = {})); return n in m ? m[n] : (m[n] = this.gl.getUniformLocation(p, n)); }
  /** Swaps in another set that is already on the chip. */
  swapSurfaces(t: Surfaces) { const g = this.gl, o = this.tex; this.tex = t; if (o) for (const x of [o.colour, o.relief, o.leaves]) g.deleteTexture(x); }
  setSurfaces(s: Sheets) { this.tex = uploadSurfaces(this.gl as unknown as WebGL2RenderingContext, s); }
  protected surfaces(p: WebGLProgram) {
    const g = this.gl as unknown as WebGL2RenderingContext; g.useProgram(p); g.uniform1f(this.u(p, 'uTex'), this.tex ? 1 : 0); g.uniform1i(this.u(p, 'uSurf'), 6); g.uniform1i(this.u(p, 'uBump'), 7); g.uniform1i(this.u(p, 'uLeaf'), 8); if (!this.tex) return;
    g.activeTexture(g.TEXTURE6); g.bindTexture(g.TEXTURE_2D_ARRAY, this.tex.colour); g.activeTexture(g.TEXTURE7); g.bindTexture(g.TEXTURE_2D_ARRAY, this.tex.relief); g.activeTexture(g.TEXTURE8); g.bindTexture(g.TEXTURE_2D, this.tex.leaves); g.activeTexture(g.TEXTURE0);
  }
  draw(...a: Parameters<ArchRenderer['draw']>) { this.surfaces(this.main); super.draw(...a); }
  shadowPass(...a: Parameters<ArchRenderer['shadowPass']>) { this.surfaces(this.shadow); return super.shadowPass(...a); }
}

const SKY_FS = `#version 300 es
precision highp float; in vec2 p; out vec4 o; uniform vec3 uR, uU, uF, uSun; uniform vec2 uK; uniform float uTime;
${NOISE}${SKY}
float dens(vec2 q){ vec2 w = q + 0.35 * vec2(vn(q * 1.7 + 4.0), vn(q * 1.7 + 9.0)); float a = fbm(w * 0.9), b = fbm(w * 3.7 + 11.0), c = vn(w * 17.0); return a + 0.30 * (b - 0.5) + 0.07 * (c - 0.5); }
void main(){ vec2 s = p * 2.0 - 1.0; vec3 d = normalize(uF + uR * s.x * uK.x + uU * s.y * uK.y), c = skyCol(d);
  if (d.z > 0.01) { vec2 q = d.xy / (d.z + 0.13) + vec2(uTime * 0.0035, 0.0); float n = dens(q), cl = smoothstep(0.545, 0.75, n) * smoothstep(0.01, 0.12, d.z), lit = clamp(0.80 + 2.2 * (n - dens(q + uSun.xy * 0.10)), 0.35, 1.35), edge = pow(max(dot(d, uSun), 0.0), 6.0); vec3 cc = mix(vec3(0.60, 0.68, 0.80), vec3(1.55, 1.46, 1.32), smoothstep(0.35, 1.2, lit)) * (1.0 - 0.18 * smoothstep(0.7, 0.95, n)) + vec3(1.0, 0.8, 0.5) * edge * (1.0 - cl) * 0.8; c = mix(c, cc, cl * (0.90 - 0.45 * pow(1.0 - d.z, 6.0))); float th = smoothstep(0.42, 0.8, fbm(q * vec2(0.5, 1.7) + 30.0)) * 0.16; c = mix(c, vec3(0.95, 0.97, 1.0), th * smoothstep(0.02, 0.2, d.z)); }
  c += vec3(9.0, 7.6, 5.4) * smoothstep(0.99962, 0.99990, dot(d, uSun)); float hz = pow(1.0 - clamp(d.z, 0.0, 1.0), 14.0); c = mix(c, vec3(0.60, 0.72, 0.87) + vec3(0.55, 0.36, 0.14) * pow(max(dot(d, uSun), 0.0), 6.0), hz * 0.8);
  c += (h1(gl_FragCoord.xy) - 0.5) * 0.008; o = vec4(sqrt(clamp(c / 6.0, 0.0, 1.0)), 1.0); }`;
const FULL_VS = (z: string) => `#version 300 es
in vec2 aPos; out vec2 p; void main(){ p = aPos * 0.5 + 0.5; gl_Position = vec4(aPos, ${z}, 1.0); }`;
const LZ = `uniform vec2 uNF; float lz(float x){ float d = x * 2.0 - 1.0; return 2.0 * uNF.x * uNF.y / (uNF.y + uNF.x - d * (uNF.y - uNF.x)); }`;
const WATER_FS = `${HEAD}
uniform sampler2D uCol; uniform highp sampler2D uDepth; uniform vec2 uPx; uniform vec3 uR, uU, uF; uniform vec2 uK; uniform float uTime; uniform float uSSR; ${LZ}
vec2 wave(vec2 q, float t){ float e = 0.06; float a = vn(q + vec2(t, 0.3 * t)) + 0.6 * vn(q * 2.3 - vec2(0.4 * t, t)) + 0.35 * vn(q * 5.1 + vec2(-t, 0.6 * t)); float b = vn(q + vec2(e, 0.0) + vec2(t, 0.3 * t)) + 0.6 * vn((q + vec2(e, 0.0)) * 2.3 - vec2(0.4 * t, t)) + 0.35 * vn((q + vec2(e, 0.0)) * 5.1 + vec2(-t, 0.6 * t)); float c = vn(q + vec2(0.0, e) + vec2(t, 0.3 * t)) + 0.6 * vn((q + vec2(0.0, e)) * 2.3 - vec2(0.4 * t, t)) + 0.35 * vn((q + vec2(0.0, e)) * 5.1 + vec2(-t, 0.6 * t)); return vec2(a - b, a - c); }
void main(){ vec2 uv = gl_FragCoord.xy * uPx; float zs = lz(texture(uDepth, uv).r), zw = lz(gl_FragCoord.z); if (zs < zw - 0.02) discard;
  vec3 w = vW + vec3(0.0, 0.0, vH), te = uEye - w; float d0 = length(te); vec3 v = te / d0; float busy = vUV.x, calm = clamp(1.0 - d0 / 70.0, 0.10, 1.0);
  vec2 g = wave(vW.xy * 1.6, uTime * 0.35) * 0.05 + busy * wave(vW.xy * 4.0, uTime * 1.5) * 0.07; vec3 n = normalize(vec3(g * calm, 1.0)), r = reflect(-v, n); r.z = abs(r.z) + 0.01; r = normalize(r);
  float deep = clamp(zs - zw, 0.0, 3.0); vec2 ruv = uv + n.xy * 0.05 / max(1.0, d0 * 0.25); if (lz(texture(uDepth, ruv).r) < zw) ruv = uv; vec3 under = texture(uCol, ruv).rgb; under *= under * 6.0;
  vec3 tint = pow(vCol.rgb, vec3(2.2)); vec3 body = under * exp(-deep * vec3(1.9, 0.75, 0.95)) * mix(vec3(1.0), tint * 3.0, 0.35) + tint * (0.28 + 0.75 * smoothstep(0.0, 1.2, deep)) * 0.75;
  vec3 mir = skyCol(r) + vec3(0.55) * smoothstep(0.55, 0.78, fbm(r.xy / (r.z + 0.13) * 0.9)); 
  if (uSSR > 0.5) { float st = 0.25 + d0 * 0.02, t = st; vec3 q; for (int i = 0; i < 30; i++) { q = w + r * t - uEye; float z = dot(q, uF); if (z < 0.1) break; vec2 s = vec2(dot(q, uR) / (z * uK.x), dot(q, uU) / (z * uK.y)) * 0.5 + 0.5; if (s.x < 0.0 || s.x > 1.0 || s.y > 1.0 || s.y < 0.0) break; float zz = lz(texture(uDepth, s).r); if (z > zz && z - zz < st * 2.5 + z * 0.03) { vec3 h = texture(uCol, s).rgb; vec2 e = abs(s - 0.5) * 2.0; mir = mix(mir, h * h * 6.0, (1.0 - smoothstep(0.82, 1.0, max(e.x, e.y))) * 0.95); break; } st *= 1.14; t += st; } }
  float F = 0.025 + 0.975 * pow(1.0 - max(dot(n, v), 0.0), 5.0); float sp = pow(max(dot(r, uSun), 0.0), 420.0) * 14.0; float sh = shadowAt(1.0, vec3(0.0, 0.0, 1.0)); vec3 c = mix(body * (0.62 + 0.38 * sh), mir, clamp(F * 1.15 + 0.03, 0.0, 1.0)) + vec3(1.0, 0.88, 0.7) * sp * sh + busy * 0.10 * smoothstep(0.55, 0.9, vn(vW.xy * 9.0 + uTime)) * vec3(1.6);
  float edge = smoothstep(0.0, 0.05, deep); o = vec4(sqrt(clamp(mix(under, c, 0.35 + 0.65 * edge) / 6.0, 0.0, 1.0)), 1.0); }`;
const SPRAY_VS = `#version 300 es
in vec3 aPos; in vec3 aNor; in vec4 aCol; in vec2 aUV; uniform mat4 uMatrix; uniform vec3 uR, uU, uEye; ${PLACE} out vec2 q; out float vA; out float vZ;
void main(){ float t = fract(uTime / aCol.g + aCol.r) * aCol.g; vec3 P = aPos + aNor * t - vec3(0.0, 0.0, 4.9) * t * t; P.z += hill(aPos.x); vec3 V = aNor - vec3(0.0, 0.0, 9.8) * t; vec3 f = normalize(P - uEye); vec3 al = normalize(V + vec3(0.0, 0.0, 1e-3)), ac = normalize(cross(al, f)); float s = aCol.b * (0.6 + 1.1 * t / aCol.g), k = 1.0 + 0.30 * length(V); P += ac * aUV.x * s + al * aUV.y * s * k; q = aUV; vA = smoothstep(0.0, 0.08, t / aCol.g) * (1.0 - smoothstep(0.78, 1.0, t / aCol.g)); gl_Position = uMatrix * vec4(P, 1.0); vZ = gl_Position.w; }`;
const SPRAY_FS = `#version 300 es
precision highp float; in vec2 q; in float vA; in float vZ; out vec4 o; uniform highp sampler2D uDepth; uniform vec2 uPx; ${LZ}
void main(){ float zs = lz(texture(uDepth, gl_FragCoord.xy * uPx).r); float a = exp(-3.2 * dot(q, q)) * vA * 0.42 * clamp((zs - vZ) * 6.0, 0.0, 1.0); if (a < 0.004) discard; o = vec4(vec3(0.66), a); }`;
const AO_FS = `#version 300 es
precision highp float; in vec2 p; out vec4 o; uniform highp sampler2D uDepth; uniform vec2 uK; uniform vec2 uPx; ${LZ}
vec3 vp(vec2 q){ float z = lz(texture(uDepth, q).r); return vec3((q * 2.0 - 1.0) * uK * z, z); }
void main(){ vec2 P = (floor(gl_FragCoord.xy) * 2.0 + 0.5) * uPx; vec3 c = vp(P); if (c.z > 150.0) { o = vec4(1.0); return; } vec3 l = vp(P - vec2(uPx.x, 0)), r = vp(P + vec2(uPx.x, 0)), t = vp(P + vec2(0, uPx.y)), b = vp(P - vec2(0, uPx.y));
  vec3 dx = abs(l.z - c.z) < abs(r.z - c.z) ? c - l : r - c, dy = abs(b.z - c.z) < abs(t.z - c.z) ? c - b : t - c, n = normalize(cross(dx, dy)); if (n.z > 0.0) n = -n;
  float a = 0.0, ph = 6.2832 * fract(52.9829 * fract(dot(gl_FragCoord.xy, vec2(0.06711, 0.00584)))); for (int k = 0; k < 2; k++) { float rad = k == 0 ? 0.7 + c.z * 0.012 : 3.0 + c.z * 0.03, sr = min(rad / (c.z * uK.y) * 0.5, 0.22), s = 0.0; for (int i = 0; i < 8; i++) { float f = (float(i) + 0.5) / 8.0, an = ph + float(i) * 2.4 + float(k); vec2 q = P + vec2(cos(an) * uK.y / uK.x, sin(an)) * sr * f; if (q.x < 0.0 || q.y < 0.0 || q.x > 1.0 || q.y > 1.0) continue; vec3 e = vp((floor(q / uPx) + 0.5) * uPx) - c; float d2 = dot(e, e); s += max(0.0, dot(e, n) - 0.006 * c.z - 0.015) / (d2 + 0.03 * rad) * rad * step(d2, rad * rad * 2.0); } a += s * (k == 0 ? 0.075 : 0.05); }
  o = vec4(mix(clamp(1.0 - a, 0.0, 1.0), 1.0, smoothstep(90.0, 150.0, c.z))); }`;
const GLOW_FS = `#version 300 es
precision highp float; in vec2 p; out vec4 o; uniform sampler2D uCol; uniform vec2 uStep; uniform float uFirst;
void main(){ vec3 s = vec3(0.0); float w = 0.0; for (int i = -5; i <= 5; i++) { float k = exp(-float(i * i) / 11.0); vec3 c = texture(uCol, p + uStep * float(i)).rgb; c *= c * 6.0; if (uFirst > 0.5) c = max(c - 1.15, 0.0); s += c * k; w += k; } o = vec4(sqrt(clamp(s / w / 6.0, 0.0, 1.0)), 1.0); }`;
const MIX_FS = `#version 300 es
precision highp float; in vec2 p; out vec4 o; uniform sampler2D uCol; uniform sampler2D uAO; uniform sampler2D uGlow; uniform highp sampler2D uDepth; uniform vec2 uPx; uniform float uOn; ${LZ}
vec3 film(vec3 x){ x = mat3(0.59719, 0.076, 0.0284, 0.35458, 0.90834, 0.13383, 0.04823, 0.01566, 0.83777) * x; vec3 a = x * (x + 0.0245786) - 0.000090537, b = x * (0.983729 * x + 0.4329510) + 0.238081; return clamp(mat3(1.60475, -0.10208, -0.00327, -0.53108, 1.10813, -0.07276, -0.07367, -0.00605, 1.07602) * (a / b), 0.0, 1.0); }
void main(){ vec3 c = texture(uCol, p).rgb; c *= c * 6.0; if (uOn > 0.5) { vec3 b = texture(uCol, p + vec2(uPx.x, 0)).rgb + texture(uCol, p - vec2(uPx.x, 0)).rgb + texture(uCol, p + vec2(0, uPx.y)).rgb + texture(uCol, p - vec2(0, uPx.y)).rgb; b *= 0.25; b *= b * 6.0; c = max(c + clamp(c - b, -0.25, 0.25) * 0.28, 0.0);
    float z = lz(texture(uDepth, p).r), s = 0.0, w = 0.0; for (int x = -2; x <= 1; x++) for (int y = -2; y <= 1; y++) { vec2 q = p + (vec2(x, y) + 0.5) * uPx * 2.0; float k = exp(-abs(lz(texture(uDepth, q).r) - z) * 14.0 / (0.4 + z * 0.08)) + 1e-4; s += texture(uAO, q).r * k; w += k; } float ao = s / w; c *= mix(vec3(1.0), vec3(ao, ao * 0.985, ao * 0.97), 0.92 * (1.0 - 0.35 * smoothstep(0.5, 2.2, dot(c, vec3(0.33))))); vec3 g = texture(uGlow, p).rgb; c += g * g * 6.0 * 0.22; }
  c = film(c * 1.02); c = pow(c, vec3(0.4545)); float l = dot(c, vec3(0.299, 0.587, 0.114)); c = mix(vec3(l), c, 1.10); c = mix(c, c * c * (3.0 - 2.0 * c), 0.20); c *= mix(vec3(0.985, 0.995, 1.02), vec3(1.022, 1.004, 0.972), smoothstep(0.1, 0.8, l)); vec2 e = p - 0.5; c *= 1.0 - 0.26 * dot(e, e);
  float d = fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715)))); o = vec4(c + (d - 0.5) / 255.0, 1.0); }`;

/** Sun camera over a square of half-size r around a point, moved in whole shadow pixels so edges do not crawl. */
function sunView(sun: number[], c: number[], r: number, px = 2048) {
  const cr = (a: number[], b: number[]) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]], dot = (a: number[], b: number[]) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2], nz = (a: number[]) => { const l = Math.hypot(...a); return a.map(v => v / l); };
  const z = sun, x = nz(cr([0, 0, 1], z)), y = cr(z, x), t = (2 * r) / px, cx = Math.round(dot(x, c) / t) * t, cy = Math.round(dot(y, c) / t) * t, cz = dot(z, c), D = r * 1.6 + 120;
  return [x[0] / r, y[0] / r, -z[0] / D, 0, x[1] / r, y[1] / r, -z[1] / D, 0, x[2] / r, y[2] / r, -z[2] / D, 0, -cx / r, -cy / r, cz / D, 1];
}

export class PbrRenderer extends Textured {
  private g: WebGL2RenderingContext; private P: Record<string, WebGLProgram> = {}; private tri: WebGLBuffer; private t: any = null; private w = 0; private h = 0; private sh: { f: WebGLFramebuffer; t: WebGLTexture; m: number[] }[] = [];
  /** 2 = everything, 1 = no corner shadows, glow or mirrored scene, 0 = also without smoothed edges. */
  quality = 2; private made = -1; time = 0; private climbs = new Float32Array(6);
  constructor(gl: WebGL2RenderingContext) {
    super(gl as unknown as WebGLRenderingContext, FS(true), VS, SHV, SHF(false)); const g = (this.g = gl), G = this.gl, F = FULL_VS('0.0');
    const Q: Record<string, () => WebGLProgram> = { sky: begin(G, FULL_VS('0.99999'), SKY_FS), water: begin(G, VS, WATER_FS.replace('void main(){ vec2 uv', `${FS(true).match(/uniform sampler2DShadow uS0;[\s\S]*?return far; \}/)![0]}\nvoid main(){ vec2 uv`)), spray: begin(G, SPRAY_VS, SPRAY_FS), ao: begin(G, F, AO_FS), glow: begin(G, F, GLOW_FS), mix: begin(G, F, MIX_FS) }; for (const k in Q) this.P[k] = Q[k]();
    this.tri = g.createBuffer()!; g.bindBuffer(g.ARRAY_BUFFER, this.tri); g.bufferData(g.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), g.STATIC_DRAW);
    for (let i = 0; i < 2; i++) { const t = g.createTexture()!, f = g.createFramebuffer()!; g.bindTexture(g.TEXTURE_2D, t); g.texStorage2D(g.TEXTURE_2D, 1, g.DEPTH_COMPONENT24, 2048, 2048); for (const [k, v] of [[g.TEXTURE_MIN_FILTER, g.LINEAR], [g.TEXTURE_MAG_FILTER, g.LINEAR], [g.TEXTURE_WRAP_S, g.CLAMP_TO_EDGE], [g.TEXTURE_WRAP_T, g.CLAMP_TO_EDGE], [g.TEXTURE_COMPARE_MODE, g.COMPARE_REF_TO_TEXTURE], [g.TEXTURE_COMPARE_FUNC, g.LEQUAL]]) g.texParameteri(g.TEXTURE_2D, k, v); g.bindFramebuffer(g.FRAMEBUFFER, f); g.framebufferTexture2D(g.FRAMEBUFFER, g.DEPTH_ATTACHMENT, g.TEXTURE_2D, t, 0); g.drawBuffers([g.NONE]); this.sh.push({ f, t, m: [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1] }); } g.bindFramebuffer(g.FRAMEBUFFER, null);
  }
  /** Water and spray are taken out of a mesh and drawn after everything solid. */
  upload(data: Float32Array | number[]): Scene {
    let wet = 0, fly = 0; for (let i = 9; i < data.length; i += 36) { const m = data[i]; if (m === 27) wet += 36; else if (m === 19) fly += 36; } if (!wet && !fly) return super.upload(data);
    const a = new Float32Array(data.length - wet - fly), w = new Float32Array(wet), f = new Float32Array(fly); let i0 = 0, i1 = 0, i2 = 0; for (let i = 0; i < data.length; i += 36) { const m = data[i + 9], t = data instanceof Float32Array ? data.subarray(i, i + 36) : data.slice(i, i + 36); if (m === 27) { w.set(t, i1); i1 += 36; } else if (m === 19) { f.set(t, i2); i2 += 36; } else { a.set(t, i0); i0 += 36; } }
    const s = super.upload(a) as any; if (wet) s.water = super.upload(w); if (fly) s.spray = super.upload(f); return s;
  }
  free(s: Scene) { const x = s as any; if (x.water) super.free(x.water); if (x.spray) super.free(x.spray); super.free(s); }
  setHill(climbs: { a: number; b: number; h: number }[]) { this.climbs.fill(0); climbs.slice(0, 2).forEach((c, i) => this.climbs.set([c.a, c.b, c.h], i * 3)); }
  private ground(p: WebGLProgram) { this.g.useProgram(p); this.g.uniform3fv(this.u(p, 'uHill[0]'), this.climbs); this.g.uniform1f(this.u(p, 'uTime'), this.time); }
  /** One of the two shadow pictures: 0 close and sharp, 1 wide. */
  shade(i: number, scenes: Scene[], sun: number[], c: number[], r: number) {
    const g = this.g, s = this.sh[i]; s.m = sunView(sun, c, r); this.surfaces(this.shadow); this.ground(this.shadow); g.bindFramebuffer(g.FRAMEBUFFER, s.f); g.viewport(0, 0, 2048, 2048); g.colorMask(false, false, false, false); g.enable(g.DEPTH_TEST); g.depthMask(true); g.clear(g.DEPTH_BUFFER_BIT); g.enable(g.POLYGON_OFFSET_FILL); g.polygonOffset(1.5, 2);
    g.uniformMatrix4fv(this.u(this.shadow, 'uLight'), false, s.m); const A = (n: string) => g.getAttribLocation(this.shadow, n), a = [A('aPos'), A('aCol'), A('aUV'), A('aInst')];
    for (const x of scenes) { if (x.flat || !x.count) continue; g.bindBuffer(g.ARRAY_BUFFER, x.buf); [[a[0], 3, 0], [a[1], 4, 24], [a[2], 2, 40]].forEach(([l, n, o]) => { g.enableVertexAttribArray(l); g.vertexAttribPointer(l, n, g.FLOAT, false, 48, o); }); this.copies(x, a[3]); }
    g.disable(g.POLYGON_OFFSET_FILL); g.colorMask(true, true, true, true); g.bindFramebuffer(g.FRAMEBUFFER, null);
  }
  private copies(s: Scene, at: number) { const g = this.g; if (!s.inst) { g.disableVertexAttribArray(at); g.vertexAttrib4f(at, 0, 0, 1, 0); g.drawArrays(g.TRIANGLES, 0, s.count); return; } g.bindBuffer(g.ARRAY_BUFFER, s.inst); g.enableVertexAttribArray(at); g.vertexAttribPointer(at, 4, g.FLOAT, false, 16, 0); g.vertexAttribDivisor(at, 1); g.drawArraysInstanced(g.TRIANGLES, 0, s.count, s.copies!); g.vertexAttribDivisor(at, 0); g.disableVertexAttribArray(at); }
  private targets(w: number, h: number) {
    const g = this.g, q = this.quality > 0 ? 1 : 0; if (this.t && this.w === w && this.h === h && this.made === q) return; if (this.t) { const t = this.t; [t.c, t.c2, t.d, t.a, t.b, t.b2].forEach((x: any) => g.deleteTexture(x)); [t.rc, t.rd].forEach((x: any) => g.deleteRenderbuffer(x)); [t.ms, t.one, t.two, t.ao, t.g1, t.g2].forEach((x: any) => g.deleteFramebuffer(x)); } this.w = w; this.h = h; this.made = q;
    const tex = (W: number, H: number, f: number, l: number) => { const t = g.createTexture()!; g.bindTexture(g.TEXTURE_2D, t); g.texStorage2D(g.TEXTURE_2D, 1, f, Math.max(1, W), Math.max(1, H)); for (const k of [g.TEXTURE_MIN_FILTER, g.TEXTURE_MAG_FILTER]) g.texParameteri(g.TEXTURE_2D, k, l); for (const k of [g.TEXTURE_WRAP_S, g.TEXTURE_WRAP_T]) g.texParameteri(g.TEXTURE_2D, k, g.CLAMP_TO_EDGE); return t; }, n = q ? Math.min(4, g.getParameter(g.MAX_SAMPLES)) : 0, rb = (f: number) => { const r = g.createRenderbuffer()!; g.bindRenderbuffer(g.RENDERBUFFER, r); g.renderbufferStorageMultisample(g.RENDERBUFFER, n, f, w, h); return r; }, fb = (c?: WebGLTexture, d?: WebGLTexture) => { const f = g.createFramebuffer()!; g.bindFramebuffer(g.FRAMEBUFFER, f); if (c) g.framebufferTexture2D(g.FRAMEBUFFER, g.COLOR_ATTACHMENT0, g.TEXTURE_2D, c, 0); if (d) g.framebufferTexture2D(g.FRAMEBUFFER, g.DEPTH_ATTACHMENT, g.TEXTURE_2D, d, 0); return f; };
    const T = g.RGB10_A2, t: any = { c: tex(w, h, T, g.LINEAR), c2: tex(w, h, T, g.LINEAR), d: tex(w, h, g.DEPTH_COMPONENT24, g.NEAREST), a: tex(w >> 1, h >> 1, g.RGBA8, g.LINEAR), b: tex(w >> 2, h >> 2, T, g.LINEAR), b2: tex(w >> 2, h >> 2, T, g.LINEAR), rc: rb(T), rd: rb(g.DEPTH_COMPONENT24) };
    t.ms = fb(); g.framebufferRenderbuffer(g.FRAMEBUFFER, g.COLOR_ATTACHMENT0, g.RENDERBUFFER, t.rc); g.framebufferRenderbuffer(g.FRAMEBUFFER, g.DEPTH_ATTACHMENT, g.RENDERBUFFER, t.rd); if (g.checkFramebufferStatus(g.FRAMEBUFFER) !== g.FRAMEBUFFER_COMPLETE) console.warn('walk mode: picture target incomplete'); t.one = fb(t.c, t.d); t.two = fb(t.c2); t.ao = fb(t.a); t.g1 = fb(t.b); t.g2 = fb(t.b2); g.bindFramebuffer(g.FRAMEBUFFER, null); this.t = t;
  }
  private full(p: WebGLProgram) { const g = this.g, a = g.getAttribLocation(p, 'aPos'); for (let i = 0; i < 6; i++) if (i !== a) g.disableVertexAttribArray(i); g.bindBuffer(g.ARRAY_BUFFER, this.tri); g.enableVertexAttribArray(a); g.vertexAttribPointer(a, 2, g.FLOAT, false, 0, 0); g.drawArrays(g.TRIANGLES, 0, 3); }
  private pic(p: WebGLProgram, n: string, u: number, t: WebGLTexture) { const g = this.g; g.activeTexture(g.TEXTURE0 + u); g.bindTexture(g.TEXTURE_2D, t); g.uniform1i(this.u(p, n), u); }
  private suns(p: WebGLProgram) { const g = this.g; g.useProgram(p); this.sh.forEach((s, i) => { this.pic(p, `uS${i}`, 9 + i, s.t); g.uniformMatrix4fv(this.u(p, `uL${i}`), false, s.m); }); g.activeTexture(g.TEXTURE0); }

  renderView(scenes: Scene[], v: View, sun: number[], w: number, h: number) {
    const g = this.g; this.targets(w, h); const t = this.t, hq = this.quality > 1; g.bindFramebuffer(g.FRAMEBUFFER, t.ms); g.viewport(0, 0, w, h); g.enable(g.DEPTH_TEST); g.depthMask(true); g.disable(g.BLEND); g.clearColor(0.3, 0.35, 0.4, 1); g.clear(g.COLOR_BUFFER_BIT | g.DEPTH_BUFFER_BIT);
    this.ground(this.main); this.suns(this.main); if (this.made) g.enable(g.SAMPLE_ALPHA_TO_COVERAGE); super.draw(scenes, v.matrix, v.matrix, sun, v.eye, [0, 0, 0], 1, true, 1); g.disable(g.SAMPLE_ALPHA_TO_COVERAGE);
    const S = this.P.sky, view = (p: WebGLProgram) => { g.useProgram(p); g.uniform3fv(this.u(p, 'uR'), v.right); g.uniform3fv(this.u(p, 'uU'), v.up); g.uniform3fv(this.u(p, 'uF'), v.fwd); g.uniform3fv(this.u(p, 'uSun'), sun); g.uniform3fv(this.u(p, 'uEye'), v.eye); g.uniform2f(this.u(p, 'uK'), v.tan * v.aspect, v.tan); g.uniform2f(this.u(p, 'uNF'), v.near, v.far); g.uniform2f(this.u(p, 'uPx'), 1 / w, 1 / h); g.uniform1f(this.u(p, 'uTime'), this.time); };
    view(S); g.depthFunc(g.LEQUAL); this.full(S); g.depthFunc(g.LESS);
    const blit = (a: any, b: any, m: number) => { g.bindFramebuffer(g.READ_FRAMEBUFFER, a); g.bindFramebuffer(g.DRAW_FRAMEBUFFER, b); g.blitFramebuffer(0, 0, w, h, 0, 0, w, h, m, g.NEAREST); }; blit(t.ms, t.one, g.COLOR_BUFFER_BIT | g.DEPTH_BUFFER_BIT); g.disable(g.DEPTH_TEST); let out = t.c;
    const wet = scenes.map(s => (s as any).water).filter(Boolean) as Scene[], fly = scenes.map(s => (s as any).spray).filter(Boolean) as Scene[];
    if (wet.length || fly.length) { blit(t.one, t.two, g.COLOR_BUFFER_BIT); g.bindFramebuffer(g.FRAMEBUFFER, t.two); out = t.c2;
      if (wet.length) { const p = this.P.water; this.surfaces(p); this.ground(p); this.suns(p); view(p); this.pic(p, 'uCol', 3, t.c); this.pic(p, 'uDepth', 4, t.d); g.uniform1f(this.u(p, 'uSSR'), hq ? 1 : 0); g.uniformMatrix4fv(this.u(p, 'uMatrix'), false, v.matrix); this.solid(p, wet); }
      if (fly.length) { const p = this.P.spray; this.ground(p); view(p); this.pic(p, 'uDepth', 4, t.d); g.uniformMatrix4fv(this.u(p, 'uMatrix'), false, v.matrix); g.enable(g.BLEND); g.blendFunc(g.SRC_ALPHA, g.ONE_MINUS_SRC_ALPHA); this.solid(p, fly); g.disable(g.BLEND); } }
    if (hq) { let p = this.P.ao; g.bindFramebuffer(g.FRAMEBUFFER, t.ao); g.viewport(0, 0, w >> 1, h >> 1); view(p); this.pic(p, 'uDepth', 4, t.d); this.full(p);
      p = this.P.glow; g.useProgram(p); g.viewport(0, 0, w >> 2, h >> 2); g.bindFramebuffer(g.FRAMEBUFFER, t.g1); this.pic(p, 'uCol', 3, out); g.uniform2f(this.u(p, 'uStep'), 4 / w, 0); g.uniform1f(this.u(p, 'uFirst'), 1); this.full(p); g.bindFramebuffer(g.FRAMEBUFFER, t.g2); this.pic(p, 'uCol', 3, t.b); g.uniform2f(this.u(p, 'uStep'), 0, 6 / h); g.uniform1f(this.u(p, 'uFirst'), 0); this.full(p); }
    const p = this.P.mix; g.bindFramebuffer(g.FRAMEBUFFER, null); g.viewport(0, 0, w, h); view(p); this.pic(p, 'uCol', 3, out); this.pic(p, 'uDepth', 4, t.d); this.pic(p, 'uAO', 5, t.a); this.pic(p, 'uGlow', 2, t.b2); g.uniform1f(this.u(p, 'uOn'), hq ? 1 : 0); this.full(p); g.activeTexture(g.TEXTURE0); g.enable(g.DEPTH_TEST);
  }
  private solid(p: WebGLProgram, list: Scene[]) { const g = this.g, A = (n: string) => g.getAttribLocation(p, n), a = [[A('aPos'), 3, 0], [A('aNor'), 3, 12], [A('aCol'), 4, 24], [A('aUV'), 2, 40]], I = A('aInst'); for (let i = 0; i < 6; i++) g.disableVertexAttribArray(i); for (const s of list) { g.bindBuffer(g.ARRAY_BUFFER, s.buf); for (const [l, n, o] of a) if (l >= 0) { g.enableVertexAttribArray(l); g.vertexAttribPointer(l, n, g.FLOAT, false, 48, o); } if (I >= 0) { g.disableVertexAttribArray(I); g.vertexAttrib4f(I, 0, 0, 1, 0); } g.drawArrays(g.TRIANGLES, 0, s.count); } }
}
