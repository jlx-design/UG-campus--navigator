// WebGL renderer for the architectural layer: procedural surface textures, sun shadows, glass reflections and signs.
export const NOISE = `
float h1(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
float vn(vec2 p){ vec2 i = floor(p), f = fract(p); f = f*f*(3.0-2.0*f);
  return mix(mix(h1(i), h1(i+vec2(1,0)), f.x), mix(h1(i+vec2(0,1)), h1(i+vec2(1,1)), f.x), f.y); }
float fbm(vec2 p){ return 0.55*vn(p) + 0.3*vn(p*2.03+7.1) + 0.15*vn(p*4.11+3.3); }`;

export const VS = `
attribute vec3 aPos; attribute vec3 aNor; attribute vec4 aCol; attribute vec2 aUV;
uniform mat4 uMatrix; uniform mat4 uLight;
varying vec3 vNor; varying vec4 vCol; varying vec3 vW; varying vec4 vL; varying vec2 vUV;
void main() { vW = aPos; vNor = aNor; vCol = aCol; vUV = aUV; vL = uLight * vec4(aPos, 1.0); gl_Position = uMatrix * vec4(aPos, 1.0); }`;

export const FS = `
precision highp float;
varying vec3 vNor; varying vec4 vCol; varying vec3 vW; varying vec4 vL; varying vec2 vUV;
uniform float uBias; uniform vec3 uSun; uniform vec3 uEye; uniform sampler2D uShadow; uniform sampler2D uSigns; uniform sampler2D uPhoto; uniform float uShadowOn; uniform vec3 uFog; uniform float uFogFar; uniform float uHi; uniform float uDim;
${NOISE}
float unpack(vec4 c){ return dot(c, vec4(1.0, 1.0/255.0, 1.0/65025.0, 1.0/16581375.0)); }
float shadowAt(float ndl){
  if (uShadowOn < 0.5) return 1.0;
  vec3 p = vL.xyz / vL.w * 0.5 + 0.5;
  if (p.x < 0.0 || p.x > 1.0 || p.y < 0.0 || p.y > 1.0) return 1.0;
  float s = 0.0; float px = 1.0 / 2048.0; float bias = 0.0006 + 0.0025 * (1.0 - ndl);
#ifdef REAL
  bias = uBias * (1.0 + 3.0 * (1.0 - ndl));
#endif
#ifdef REAL
  vec2 g = p.xy * 2048.0 - 0.5, fr = fract(g), b = (floor(g) + 0.5) * px; // smooth-edged: neighbours blended by distance
  for (int x = -1; x <= 2; x++) for (int y = -1; y <= 2; y++) { float wx = x == -1 ? 1.0 - fr.x : x == 2 ? fr.x : 1.0, wy = y == -1 ? 1.0 - fr.y : y == 2 ? fr.y : 1.0; s += (p.z - bias > unpack(texture2D(uShadow, b + vec2(float(x), float(y)) * px))) ? 0.0 : wx * wy; }
  return s / 9.0;
#endif
  for (int x = -1; x <= 1; x++) for (int y = -1; y <= 1; y++) s += (p.z - bias > unpack(texture2D(uShadow, p.xy + vec2(float(x), float(y)) * px * 1.2))) ? 0.0 : 1.0;
  return s / 9.0;
}
void main() {
  vec3 n = normalize(vNor); float mat = floor(vCol.a + 0.5); vec3 base = vCol.rgb; float gloss = 0.0;
  vec2 wp = vW.xy;
  if (mat == 2.0) { // plaster: soft blotches + faint vertical streaks
    vec2 q = abs(n.x) > abs(n.y) ? vec2(vW.y, vW.z) : vec2(vW.x, vW.z);
    base *= 0.93 + 0.1 * fbm(q * 0.9) - 0.04 * vn(vec2(q.x * 3.0, q.y * 0.15));
  } else if (mat == 3.0) { // clay roof tiles
    float row = fract(vW.z * 3.2); float col = fract((vW.x + vW.y) * 2.6 + floor(vW.z * 3.2) * 0.5);
    base *= (0.82 + 0.18 * smoothstep(0.0, 0.25, row)) * (0.93 + 0.07 * smoothstep(0.0, 0.08, col)) * (0.9 + 0.2 * h1(floor(vec2((vW.x + vW.y) * 2.6, vW.z * 3.2))));
  } else if (mat == 4.0) { // herringbone pavers (2:1 bricks)
    vec2 g = wp * 4.2; vec2 c = floor(g); vec2 f = fract(g); float k = mod(c.x - c.y, 4.0);
    vec2 id; float e;
    if (k < 0.5) { id = c; e = min(min(f.x, f.y), 1.0 - f.y); }
    else if (k < 1.5) { id = c - vec2(1.0, 0.0); e = min(min(1.0 - f.x, f.y), 1.0 - f.y); }
    else if (k < 2.5) { id = c - vec2(0.0, 1.0); e = min(min(f.x, 1.0 - f.x), 1.0 - f.y); }
    else { id = c; e = min(min(f.x, 1.0 - f.x), f.y); }
    base *= (0.84 + 0.26 * h1(id)) * (0.68 + 0.32 * smoothstep(0.0, 0.07, e)) * (0.95 + 0.08 * vn(g * 3.0));
  } else if (mat == 5.0) { // grass
    float g = fbm(wp * 0.35) * 0.6 + fbm(wp * 3.1) * 0.4; base *= 0.78 + 0.42 * g; base.r += 0.04 * vn(wp * 0.07);
  } else if (mat == 6.0) { // asphalt
    base *= 0.88 + 0.14 * fbm(wp * 0.5) + 0.12 * (h1(floor(wp * 40.0)) - 0.5);
  } else if (mat == 7.0) { // foliage: leaf clusters, darker in the gaps, sun-tipped
    if (distance(uEye, vW) < 5.0) discard; // never let leaves fill the screen when walking under a tree
    vec3 q = vW * 3.4; float l = vn(q.xy + q.z * 1.7) * 0.6 + vn(q.yz * 2.1 + q.x) * 0.4;
#ifdef REAL
    vec3 w = vW + 0.35 * vec3(vn(vW.yz * 2.0), vn(vW.zx * 2.0), vn(vW.xy * 2.0)); float a = vn(w.xy * 2.3 + w.z * 1.9) * 0.5 + vn(w.yz * 5.1 - w.x * 3.3) * 0.32 + vn(w.zx * 11.0 + w.y * 7.0) * 0.3;
    base *= (0.42 + 0.95 * smoothstep(0.22, 0.85, a)) * (0.62 + 0.46 * (0.5 + 0.5 * n.z)) * vec3(1.0 + 0.18 * a, 1.0, 0.92);
#else
    base *= (0.45 + 0.85 * smoothstep(0.25, 0.8, l)) * (0.75 + 0.35 * n.z);
#endif
  } else if (mat == 8.0) { // red soil / mulch
    base *= 0.8 + 0.3 * fbm(wp * 2.5);
  } else if (mat == 9.0) { // white gravel
    float s = vn(wp * 18.0); base *= 0.75 + 0.35 * s;
  } else if (mat == 12.0) { // large floor tiles
    vec2 f = fract(wp * 1.6); base *= 0.92 + 0.08 * smoothstep(0.0, 0.04, min(min(f.x, 1.0 - f.x), min(f.y, 1.0 - f.y)));
  } else if (mat == 14.0) { // square paving with rounded-square inlay, like the garden walks
    vec2 g = wp * 1.25; vec2 f = fract(g) - 0.5; float joint = smoothstep(0.0, 0.025, 0.5 - max(abs(f.x), abs(f.y)));
    vec2 d = abs(f) - vec2(0.2); float rr = length(max(d, 0.0)) + min(max(d.x, d.y), 0.0) - 0.12;
    base *= (0.92 + 0.14 * h1(floor(g))) * (0.45 + 0.55 * joint) * (0.7 + 0.3 * smoothstep(0.008, 0.022, abs(rr))) * (0.97 + 0.05 * vn(wp * 9.0));
  } else if (mat == 24.0) { // louvred timber shutters
    float l = fract(vW.z * 9.0); base *= (0.55 + 0.75 * smoothstep(0.0, 0.75, l) * (1.0 - smoothstep(0.9, 1.0, l))) * (0.9 + 0.2 * h1(floor(vec2(vW.x + vW.y, vW.z * 9.0))));
  } else if (mat == 25.0) { // far-off row of shuttered windows on a white wall
    float s = abs(n.x) > abs(n.y) ? vW.y : vW.x; float w = fract(s / 2.9 / max(abs(n.x), abs(n.y))); base = mix(base, vec3(0.94, 0.92, 0.88), step(0.42, w));
  } else if (mat == 11.0) { gloss = 0.25; }
#ifdef REAL
  if (mat == 13.0) { // over the flat basemap: shadows and a little unevenness, fading at the edges
    float edge = 1.0 - smoothstep(0.3, 0.5, distance(vUV, vec2(0.5))); float a = (1.0 - shadowAt(1.0)) * 0.5 + 0.16 * smoothstep(0.35, 0.75, fbm(wp * 0.11)) + 0.10 * vn(wp * 0.9); gl_FragColor = vec4(vec3(0.03, 0.05, 0.02) * a * edge, a * edge); return; }
  float dn = distance(uEye, vW), close = clamp(1.0 - dn / 22.0, 0.0, 1.0);
  if (mat == 5.0) base *= 1.0 + close * (0.75 * (vn(wp * 26.0 + vn(wp * 9.0) * 3.0) - 0.5) + 0.5 * (vn(wp * 71.0) - 0.5));
  if (mat == 6.0) base = vCol.rgb * (0.9 + 0.14 * fbm(wp * 0.5) + close * 0.34 * (vn(wp * 85.0) - 0.5) + close * 0.16 * (vn(wp * 210.0) - 0.5));
  else if (mat == 22.0 || mat == 28.0) { // rough stone walling (28: smaller, evener stones)
    float fine = mat == 28.0 ? 1.75 : 1.0;
    vec2 q = vec2(abs(n.x) > abs(n.y) ? vW.y : vW.x, vW.z) * vec2(2.6, 3.4); if (abs(n.z) > 0.5) q = wp * 3.0; q *= fine; vec2 c = floor(q), f = fract(q); float a = 9.0, b = 9.0; vec2 id = c;
    for (int x = -1; x <= 1; x++) for (int y = -1; y <= 1; y++) { vec2 g = vec2(float(x), float(y)); vec2 o = g + vec2(h1(c + g), h1(c + g + 7.7)) - f; float e = dot(o, o); if (e < a) { b = a; a = e; id = c + g; } else if (e < b) b = e; }
    if (fine > 1.0) base *= (0.8 + 0.4 * h1(id + 1.3)) * vec3(1.0, 0.94 + 0.12 * h1(id + 4.0), 0.9 + 0.2 * h1(id + 9.0)) * mix(1.0, 0.6 + 0.4 * smoothstep(0.02, 0.12, sqrt(b) - sqrt(a)), clamp(1.4 - length(uEye - vW) / 70.0, 0.25, 1.0));
    else base *= (0.62 + 0.85 * h1(id + 1.3)) * vec3(1.0, 0.92 + 0.16 * h1(id + 4.0), 0.85 + 0.25 * h1(id + 9.0)) * (0.35 + 0.65 * smoothstep(0.02, 0.12, sqrt(b) - sqrt(a)));
  } else if (mat == 23.0) { // large worn paving slabs
    vec2 q = wp / vec2(1.2, 0.9); q.x += 0.5 * mod(floor(q.y), 2.0); vec2 f = fract(q); float e = min(min(f.x, 1.0 - f.x) * 1.2, min(f.y, 1.0 - f.y) * 0.9); base *= (0.86 + 0.22 * h1(floor(q))) * (0.62 + 0.38 * smoothstep(0.004, 0.03, e)) * (0.82 + 0.3 * fbm(wp * 0.9));
  }
  if (mat == 2.0 || mat == 21.0) base *= 1.0 + close * 0.05 * (vn((vW.xy + vW.yx + vW.zz) * 60.0) - 0.5);
  { // relief: tile rolls, louvre slats, plaster grain and tree bark catch the light
    float near = clamp(1.0 - dn / 90.0, 0.0, 1.0); vec2 side = abs(n.x) > abs(n.y) ? vec2(0.0, 1.0) : vec2(1.0, 0.0); vec3 T = normalize(cross(vec3(0.0, 0.0, 1.0), n) + 1e-4), B = cross(n, T); float s = dot(vW, T);
    if (mat == 3.0) { vec3 up = normalize(vec3(0.0, 0.0, 1.0) - n * n.z + 1e-4), al = normalize(cross(up, n)); float u = dot(vW, al) * 4.6, v = dot(vW, up) * 2.9, id = h1(floor(vec2(u, v)) + 0.5); float f = fract(u) - 0.5, g = fract(v);
      float sharp = clamp(1.5 - dn / 150.0, 0.0, 1.0); id = mix(0.45, id, sharp); f *= sharp; g = mix(0.5, g, sharp);
      base = vCol.rgb * (0.74 + 0.42 * id) * mix(vec3(1.0), vec3(0.82, 0.86, 0.84), 0.6 * smoothstep(0.5, 0.75, fbm(vW.xy * 0.5))) * (0.62 + 0.38 * smoothstep(0.0, 0.16, g)) * (1.0 - 0.42 * smoothstep(0.36, 0.5, abs(f))); n = normalize(n + al * f * 1.5 * near + up * (0.18 - 0.36 * g) * near); }
    else if (mat == 24.0) { float g = fract(vW.z * 9.0); n = normalize(n + vec3(0.0, 0.0, 0.75 - 1.1 * g) * near); }
    else if (mat == 2.0 || mat == 21.0) { float e = 0.012, a = vn(vec2(s, vW.z) * 34.0), b = vn(vec2(s + e, vW.z) * 34.0), c = vn(vec2(s, vW.z + e) * 34.0); n = normalize(n - (T * (b - a) + vec3(0.0, 0.0, 1.0) * (c - a)) * 0.32 * close);
      if (abs(n.z) < 0.6) { float low = smoothstep(1.1, 0.0, vW.z + 0.5 * vn(vec2(s * 1.7, 2.0))); base = mix(base, vec3(0.62, 0.47, 0.36), 0.34 * low); float run = smoothstep(0.62, 0.95, vn(vec2(s * 2.6, vW.z * 0.12))) * smoothstep(0.35, 0.7, vn(vec2(s * 9.0, vW.z * 0.35))); base *= 1.0 - 0.13 * run; base *= 0.95 + 0.08 * fbm(vec2(s, vW.z) * 0.7); } }
  }
  if (mat == 26.0) base *= 0.85 + 0.3 * vn(wp * 1.3);
  if (mat == 16.0) { // a spray of leaves on a card
    if (distance(uEye, vW) < 4.0) discard;
    vec2 q = vUV * 2.0; vec2 c = floor(q); vec2 f = fract(q) - 0.5; float a = h1(c + 3.0) * 6.283; f = mat2(cos(a), sin(a), -sin(a), cos(a)) * (f + (vec2(h1(c + 9.0), h1(c + 5.0)) - 0.5) * 0.18);
    float e = f.x * f.x / 0.21 + f.y * f.y / (0.065 * (1.1 - f.x)); if (e > 1.0 && distance(uEye, vW) < 70.0) discard;
    base *= (0.72 + 0.6 * h1(c + floor(vCol.r * 90.0))) * (0.86 + 0.14 * smoothstep(0.0, 0.05, abs(f.y)));
  }
#endif
  if (mat == 10.0) base = texture2D(uSigns, vUV).rgb;
#ifdef REAL
  float d0 = length(uEye - vW); vec3 v0 = (uEye - vW) / d0; if (mat != 16.0 && mat != 7.0 && dot(n, v0) < 0.0) n = -n;
  if (mat == 15.0) base = texture2D(uPhoto, vUV).rgb;
  vec3 alb = pow(max(base, 0.0), vec3(2.2));
  if (mat == 0.0 || mat == 2.0 || mat == 11.0 || mat == 10.0) alb *= 0.70; else if (mat == 3.0) alb = mix(alb, vec3(dot(alb, vec3(0.333))), 0.24) * vec3(0.88, 0.92, 0.90); else if (mat == 26.0) alb *= vec3(0.62, 0.60, 0.5); else if (mat == 17.0) alb *= 0.9; else if (mat == 5.0) { alb = mix(alb, vec3(dot(alb, vec3(0.333))), 0.08) * vec3(0.47, 0.46, 0.38); float dry = fbm(wp * 0.045 + 3.0) + 0.35 * fbm(wp * 0.6); alb = mix(alb, vec3(0.30, 0.25, 0.10) * (0.7 + 0.5 * vn(wp * 4.0)), 0.42 * smoothstep(0.58, 1.0, dry)); alb = mix(alb, vec3(0.27, 0.15, 0.08) * (0.7 + 0.5 * vn(wp * 3.0)), 0.85 * smoothstep(0.98, 1.12, dry + 0.12 * vn(wp * 1.7))); } else if (mat == 6.0) alb *= 1.15; else if (mat == 4.0 || mat == 14.0 || mat == 12.0 || mat == 23.0) alb *= 0.62; else if (mat == 16.0 || mat == 7.0) alb *= 0.62;
  float nl = dot(n, uSun); float leaf = (mat == 16.0 || mat == 7.0 || mat == 26.0) ? 1.0 : 0.0; if (leaf > 0.5) nl = nl * 0.62 + 0.38;
  float s0 = nl > 0.0 ? shadowAt(max(nl, 0.0)) : 0.0; if (leaf > 0.5) s0 = 0.25 + 0.75 * s0;
  vec3 light = vec3(1.0, 0.92, 0.80) * 2.5 * max(nl, 0.0) * s0 + mix(vec3(0.44, 0.40, 0.32), vec3(0.40, 0.52, 0.70), 0.5 + 0.5 * n.z) * 1.08;
  vec3 c0 = alb * light; float ndv = max(dot(n, v0), 0.0); vec3 hv = normalize(uSun + v0); float nh = max(dot(n, hv), 0.0);
  if (mat == 1.0) { vec3 r = reflect(-v0, n); float fr = 0.05 + 0.95 * pow(1.0 - ndv, 5.0); vec3 e = r.z > 0.02 ? skyCol(r) + vec3(0.5) * smoothstep(0.55, 0.8, fbm(r.xy / (r.z + 0.2) + 2.0)) : vec3(0.22, 0.21, 0.17); c0 = alb * light * 0.35 + e * (fr + 0.07); if (r.z > 0.02) c0 += vec3(3.0, 2.7, 2.2) * pow(max(dot(r, uSun), 0.0), 400.0) * s0; }
  if (mat == 17.0) { vec3 r = reflect(-v0, n); float fr = 0.045 + 0.955 * pow(1.0 - ndv, 5.0); vec3 e = r.z > 0.0 ? skyCol(r) * 1.1 : mix(vec3(0.20, 0.19, 0.16), skyCol(vec3(1.0, 0.0, 0.05)), smoothstep(-0.25, 0.0, r.z)); c0 = c0 * (1.0 - fr) + e * fr + vec3(3.4, 3.0, 2.5) * pow(max(dot(r, uSun), 0.0), 500.0) * s0; }
  if (mat == 27.0) { // shallow pool: green water, soft ripples, the sky mirrored at a low angle
    float k = clamp(1.0 - d0 / 60.0, 0.12, 1.0), e = 0.05; vec2 q = wp * vec2(1.7, 2.3); float a = fbm(q), bx = fbm(q + vec2(e, 0.0)), by = fbm(q + vec2(0.0, e)); vec3 w = normalize(vec3((a - bx) * 0.9 * k, (a - by) * 0.9 * k, 1.0));
    vec3 r = reflect(-v0, w); r.z = abs(r.z); float fr = 0.03 + 0.62 * pow(1.0 - max(dot(w, v0), 0.0), 4.0);
    c0 = alb * (0.86 + 0.28 * fbm(wp * 0.35)) * light * 0.8 * (1.0 - fr) + skyCol(r) * vec3(0.86, 0.95, 0.86) * fr + vec3(3.0, 2.7, 2.2) * pow(max(dot(r, uSun), 0.0), 300.0) * s0; }
  if (gloss > 0.0) c0 += vec3(0.25) * pow(nh, 40.0) * s0;
  c0 = mix(c0, vec3(0.50, 0.64, 0.84), clamp((d0 - uFogFar * 0.0667) / uFogFar, 0.0, 0.6));
  c0 *= 0.62; c0 = (c0 * (2.51 * c0 + 0.03)) / (c0 * (2.43 * c0 + 0.59) + 0.14);
  gl_FragColor = vec4(mix(pow(clamp(c0, 0.0, 1.0), vec3(0.4545)), vec3(0.22, 0.45, 1.0), uHi * 0.38) * uDim, 1.0); return;
#endif
  if (mat == 15.0) { gl_FragColor = vec4(min(texture2D(uPhoto, vUV).rgb * 1.06 + 0.01, 1.0), 1.0); return; } // the picture already carries its own light
  if (mat == 13.0) { float a = (1.0 - shadowAt(1.0)) * 0.3; gl_FragColor = vec4(0.0, 0.0, 0.0, a); return; } // ground shadow only
  float ndl = max(dot(n, uSun), 0.0); float sh = ndl > 0.0 ? shadowAt(ndl) : 1.0;
  float diff = max(dot(n, uSun), 0.0) * sh;
  float sky = 0.5 + 0.5 * n.z;
  vec3 amb = mix(vec3(0.70, 0.64, 0.58), vec3(0.80, 0.86, 0.96), sky);
  vec3 col = base * (0.74 * amb + 0.62 * diff * vec3(1.0, 0.95, 0.86));
  col *= 0.84 + 0.16 * clamp(vW.z / 1.6, 0.0, 1.0);
  col = pow(col, vec3(0.95)) * 1.03; // gentle filmic lift
  vec3 v = normalize(uEye - vW);
  if (mat == 1.0) { vec3 r = reflect(-v, n); float fres = pow(1.0 - max(dot(n, v), 0.0), 3.0);
    vec3 env = mix(vec3(0.42, 0.46, 0.5), vec3(0.7, 0.82, 0.96), clamp(r.z * 1.6 + 0.35, 0.0, 1.0));
    col = mix(col, env, 0.3 + 0.55 * fres) + pow(max(dot(r, uSun), 0.0), 80.0) * sh; }
  else if (gloss > 0.0) { vec3 r = reflect(-v, n); col += gloss * pow(max(dot(r, uSun), 0.0), 24.0) * sh; }
  float d = length(uEye - vW); col = mix(col, uFog, clamp((d - uFogFar * 0.35) / uFogFar, 0.0, 0.55));
  col = mix(col, vec3(0.22, 0.45, 1.0), uHi * 0.38) * uDim;
  gl_FragColor = vec4(col, 1.0);
}`;

export const SVS = `attribute vec3 aPos; uniform mat4 uLight; void main(){ gl_Position = uLight * vec4(aPos, 1.0); }`;
const SFS = `precision highp float;
vec4 pack(float d){ vec4 e = vec4(1.0, 255.0, 65025.0, 16581375.0) * d; e = fract(e); e -= e.yzww * vec4(1.0/255.0, 1.0/255.0, 1.0/255.0, 0.0); return e; }
void main(){ gl_FragColor = pack(gl_FragCoord.z); }`;

/** Starts building a graphics program and returns the function that waits for it. Starting them all first lets the phone work on several at once. */
export function begin(gl: WebGLRenderingContext, vs: string, fs: string): () => WebGLProgram {
  const p = gl.createProgram()!, sh = [vs, fs].map((src, i) => { const s = gl.createShader(i ? gl.FRAGMENT_SHADER : gl.VERTEX_SHADER)!; gl.shaderSource(s, src); gl.compileShader(s); gl.attachShader(p, s); return s; }); gl.linkProgram(p);
  return () => { if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw new Error(sh.map(s => gl.getShaderInfoLog(s) || '').join(' ').trim() || gl.getProgramInfoLog(p) || 'graphics program'); return p; };
}
export const compile = (gl: WebGLRenderingContext, vs: string, fs: string) => begin(gl, vs, fs)();

export interface Scene { buf: WebGLBuffer; count: number; hi?: boolean; cx?: number; cy?: number; r?: number; /** Per-copy placement (x, y, scale, turn) and how many copies. */ inst?: WebGLBuffer; copies?: number; /** Too small to cast shadows. */ flat?: boolean }
const STRIDE = 48;

export class ArchRenderer {
  gl: WebGLRenderingContext; main: WebGLProgram; shadow: WebGLProgram; fbo: WebGLFramebuffer | null = null; shadowTex: WebGLTexture | null = null; signTex: WebGLTexture; photoTex: WebGLTexture; size = 2048;
  loc: Record<string, any> = {}; bias = 0.00022;
  constructor(gl: WebGLRenderingContext, fs = FS, vs = VS, svs = SVS, sfs = SFS) {
    this.gl = gl; const m = begin(gl, vs, fs), sw = begin(gl, svs, sfs); this.main = m(); this.shadow = sw(); this.loc.aInst = gl.getAttribLocation(this.main, 'aInst'); this.loc.sInst = gl.getAttribLocation(this.shadow, 'aInst');
    for (const n of ['aPos', 'aNor', 'aCol', 'aUV']) this.loc[n] = gl.getAttribLocation(this.main, n);
    for (const n of ['uMatrix', 'uLight', 'uSun', 'uEye', 'uShadow', 'uSigns', 'uPhoto', 'uShadowOn', 'uFog', 'uFogFar', 'uHi', 'uDim', 'uBias']) this.loc[n] = gl.getUniformLocation(this.main, n);
    this.loc.sPos = gl.getAttribLocation(this.shadow, 'aPos'); this.loc.sLight = gl.getUniformLocation(this.shadow, 'uLight');
    this.signTex = gl.createTexture()!; gl.bindTexture(gl.TEXTURE_2D, this.signTex);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, 1, 1, 0, gl.RGBA, gl.UNSIGNED_BYTE, new Uint8Array([255, 255, 255, 255]));
    this.photoTex = gl.createTexture()!; gl.bindTexture(gl.TEXTURE_2D, this.photoTex);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, 1, 1, 0, gl.RGBA, gl.UNSIGNED_BYTE, new Uint8Array([209, 201, 184, 255]));
    try { this.makeShadowTarget(); } catch { this.fbo = null; }
  }
  private makeShadowTarget() {
    const gl = this.gl; this.shadowTex = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, this.shadowTex);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, this.size, this.size, 0, gl.RGBA, gl.UNSIGNED_BYTE, null);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.NEAREST); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.NEAREST);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    const rb = gl.createRenderbuffer(); gl.bindRenderbuffer(gl.RENDERBUFFER, rb); gl.renderbufferStorage(gl.RENDERBUFFER, gl.DEPTH_COMPONENT16, this.size, this.size);
    this.fbo = gl.createFramebuffer(); gl.bindFramebuffer(gl.FRAMEBUFFER, this.fbo);
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, this.shadowTex, 0); gl.framebufferRenderbuffer(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.RENDERBUFFER, rb);
    if (gl.checkFramebufferStatus(gl.FRAMEBUFFER) !== gl.FRAMEBUFFER_COMPLETE) this.fbo = null;
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
  }
  setSigns(canvas: HTMLCanvasElement) {
    const gl = this.gl; gl.bindTexture(gl.TEXTURE_2D, this.signTex); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, canvas);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
  }
  setPhoto(img: HTMLImageElement) {
    const gl = this.gl; gl.bindTexture(gl.TEXTURE_2D, this.photoTex); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, img);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
  }
  upload(data: Float32Array | number[]): Scene {
    const gl = this.gl, b = gl.createBuffer()!; gl.bindBuffer(gl.ARRAY_BUFFER, b); gl.bufferData(gl.ARRAY_BUFFER, data instanceof Float32Array ? data : new Float32Array(data), gl.STATIC_DRAW);
    return { buf: b, count: data.length / 12 };
  }
  /** Draws a scene once, or many placed copies of it. */
  private put(s: Scene, at: number) {
    const gl = this.gl as any; if (at < 0) return gl.drawArrays(gl.TRIANGLES, 0, s.count);
    if (!s.inst) { gl.disableVertexAttribArray(at); gl.vertexAttrib4f(at, 0, 0, 1, 0); return gl.drawArrays(gl.TRIANGLES, 0, s.count); }
    if (!gl.drawArraysInstanced) return;
    gl.bindBuffer(gl.ARRAY_BUFFER, s.inst); gl.enableVertexAttribArray(at); gl.vertexAttribPointer(at, 4, gl.FLOAT, false, 16, 0); gl.vertexAttribDivisor(at, 1);
    gl.drawArraysInstanced(gl.TRIANGLES, 0, s.count, s.copies); gl.vertexAttribDivisor(at, 0); gl.disableVertexAttribArray(at);
  }
  /** Renders the sun's depth map. `light` maps scene metres to clip space as seen from the sun. Restores the previous framebuffer and viewport. */
  shadowPass(scenes: Scene[], light: number[], restoreFbo: WebGLFramebuffer | null, viewport: Int32Array | number[]) {
    const gl = this.gl; if (!this.fbo) return false;
    gl.bindFramebuffer(gl.FRAMEBUFFER, this.fbo); gl.viewport(0, 0, this.size, this.size); gl.clearColor(1, 1, 1, 1); gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
    gl.enable(gl.DEPTH_TEST); gl.useProgram(this.shadow); gl.uniformMatrix4fv(this.loc.sLight, false, light);
    for (const s of scenes) { if (s.flat) continue; gl.bindBuffer(gl.ARRAY_BUFFER, s.buf); gl.enableVertexAttribArray(this.loc.sPos); gl.vertexAttribPointer(this.loc.sPos, 3, gl.FLOAT, false, STRIDE, 0); this.put(s, this.loc.sInst); }
    gl.bindFramebuffer(gl.FRAMEBUFFER, restoreFbo); gl.viewport(viewport[0], viewport[1], viewport[2], viewport[3]);
    return true;
  }
  draw(scenes: Scene[], matrix: number[] | Float32Array, light: number[], sun: number[], eye: number[], fog: number[], fogFar: number, shadows: boolean, dim = 1) {
    const gl = this.gl, L = this.loc; gl.useProgram(this.main);
    gl.uniformMatrix4fv(L.uMatrix, false, matrix); gl.uniformMatrix4fv(L.uLight, false, light);
    gl.uniform3fv(L.uSun, sun); gl.uniform3fv(L.uEye, eye); gl.uniform3fv(L.uFog, fog); gl.uniform1f(L.uFogFar, fogFar); gl.uniform1f(L.uShadowOn, shadows && this.fbo ? 1 : 0); gl.uniform1f(L.uDim, dim); if (L.uBias) gl.uniform1f(L.uBias, this.bias);
    gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, this.shadowTex); gl.uniform1i(L.uShadow, 0);
    gl.activeTexture(gl.TEXTURE1); gl.bindTexture(gl.TEXTURE_2D, this.signTex); gl.uniform1i(L.uSigns, 1); gl.activeTexture(gl.TEXTURE2); gl.bindTexture(gl.TEXTURE_2D, this.photoTex); gl.uniform1i(L.uPhoto, 2); gl.activeTexture(gl.TEXTURE0);
    for (const s of scenes) {
      gl.bindBuffer(gl.ARRAY_BUFFER, s.buf);
      gl.enableVertexAttribArray(L.aPos); gl.vertexAttribPointer(L.aPos, 3, gl.FLOAT, false, STRIDE, 0);
      gl.enableVertexAttribArray(L.aNor); gl.vertexAttribPointer(L.aNor, 3, gl.FLOAT, false, STRIDE, 12);
      gl.enableVertexAttribArray(L.aCol); gl.vertexAttribPointer(L.aCol, 4, gl.FLOAT, false, STRIDE, 24);
      gl.enableVertexAttribArray(L.aUV); gl.vertexAttribPointer(L.aUV, 2, gl.FLOAT, false, STRIDE, 40);
      gl.uniform1f(L.uHi, s.hi ? 1 : 0); this.put(s, L.aInst);
    }
  }
  free(s: Scene) { this.gl.deleteBuffer(s.buf); }
}

/** Orthographic sun camera covering a square of half-size r metres around (cx, cy). Column-major. */
export function sunMatrix(sun: number[], cx: number, cy: number, r: number): number[] {
  const z = sun.slice(), up = Math.abs(z[2]) > 0.95 ? [0, 1, 0] : [0, 0, 1];
  const cr = (a: number[], b: number[]) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
  const nz = (a: number[]) => { const l = Math.hypot(a[0], a[1], a[2]); return a.map(v => v / l); };
  const x = nz(cr(up, z)), y = cr(z, x), e = [cx + z[0] * 400, cy + z[1] * 400, z[2] * 400];
  const dot = (a: number[], b: number[]) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
  const V = [x[0], y[0], z[0], 0, x[1], y[1], z[1], 0, x[2], y[2], z[2], 0, -dot(x, e), -dot(y, e), -dot(z, e), 1];
  const n = 1, f = 900; const O = [1 / r, 0, 0, 0, 0, 1 / r, 0, 0, 0, 0, -2 / (f - n), 0, 0, 0, -(f + n) / (f - n), 1];
  const o = new Array(16).fill(0); for (let i = 0; i < 4; i++) for (let j = 0; j < 4; j++) for (let k = 0; k < 4; k++) o[j * 4 + i] += O[k * 4 + i] * V[j * 4 + k];
  return o;
}
