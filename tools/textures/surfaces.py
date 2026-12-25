"""Makes the campus surface textures (colour + relief). Everything is drawn here from scratch: no photographs.
Usage: python3 surfaces.py OUTDIR   ->  s0.webp..s8.webp (colour) and n0.webp..n8.webp (normal x, normal y, hollow shading)"""
import sys, os, numpy as np, cv2
S = 1024; out = sys.argv[1]; os.makedirs(out, exist_ok=True); rng = np.random.default_rng(7)

def noise(cells, seed, oct=5, gain=0.5, sy=1):
    """Tileable value noise, 0..1."""
    r = np.random.default_rng(seed); a = np.zeros((S, S), np.float32); w = 1; tot = 0
    for o in range(oct):
        n = cells * 2 ** o; m = max(1, int(n * sy))
        if n > S // 2: break
        g = r.random((m, n)).astype(np.float32); g = np.pad(g, 3, mode='wrap'); big = cv2.resize(g, (int(S * (n + 6) / n), int(S * (m + 6) / m)), interpolation=cv2.INTER_CUBIC)
        x0 = int(3 * S / n); y0 = int(3 * S / m); a += w * big[y0:y0 + S, x0:x0 + S]; tot += w; w *= gain
    a /= tot; return np.clip((a - a.mean()) / (a.std() * 4 + 1e-6) + 0.5, 0, 1)
def blur(a, s): p = int(s * 4) + 2; return cv2.GaussianBlur(np.pad(a, [(p, p), (p, p)] + [(0, 0)] * (a.ndim - 2), mode='wrap'), (0, 0), s)[p:-p, p:-p]
def ss(a, b, x): t = np.clip((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t)
def mix(a, b, t): t = t[..., None] if a.ndim == 3 or (hasattr(b, 'ndim') and b.ndim == 3) else t; return a * (1 - t) + b * t
def rgb(*c): return np.ones((S, S, 3), np.float32) * np.array(c, np.float32)
def save(i, col, h, depth, hollow=6):
    """depth = height range as a share of the tile's width."""
    k = depth * S; dx = (np.roll(h, -1, 1) - np.roll(h, 1, 1)) * 0.5 * k; dy = (np.roll(h, -1, 0) - np.roll(h, 1, 0)) * 0.5 * k
    l = np.sqrt(dx * dx + dy * dy + 1); nx = -dx / l; ny = dy / l  # y up
    ao = np.clip(1 - 2.2 * np.clip(blur(h, hollow) - h, 0, 1) - 1.0 * np.clip(blur(h, hollow * 3) - h, 0, 1), 0.15, 1)
    n = np.dstack([nx * 0.5 + 0.5, ny * 0.5 + 0.5, ao]); cv2.imwrite(f'{out}/n{i}.webp', (np.clip(cv2.resize(n, (512, 512), interpolation=cv2.INTER_AREA), 0, 1) * 255).astype(np.uint8)[..., ::-1], [cv2.IMWRITE_WEBP_QUALITY, 84])
    cv2.imwrite(f'{out}/s{i}.webp', (np.clip(col, 0, 1) * 255).astype(np.uint8)[..., ::-1], [cv2.IMWRITE_WEBP_QUALITY, 74])
    print(i, os.path.getsize(f'{out}/s{i}.webp') // 1024, os.path.getsize(f'{out}/n{i}.webp') // 1024, 'mean', (col.reshape(-1, 3).mean(0)).round(3))

def courses(rows, wmin, wmax, seed, joint, wob, merge=0.0):
    """Blocks in courses: returns stone number, distance to the nearest joint (pixels)."""
    r = np.random.default_rng(seed); hs = r.uniform(0.72, 1.32, rows); ys = np.concatenate([[0], np.cumsum(hs) / hs.sum()]) * S
    wx = (noise(6, seed + 1, 4) - 0.5) * wob; wy = (noise(6, seed + 2, 4) - 0.5) * wob; yy, xx = np.mgrid[0:S, 0:S].astype(np.float32); edge = ss(0, 30, np.minimum(yy, S - yy)); Y = yy + wy * edge; X = xx + wx * edge
    idm = np.zeros((S, S), np.int32); d = np.full((S, S), 1e9, np.float32); n = 1
    for i in range(rows):
        ws = []; 
        while sum(ws) < 1: ws.append(r.uniform(wmin, wmax))
        ws = np.array(ws) / sum(ws); xs = np.cumsum(ws) * S; off = r.uniform(0, S); a = Y - ys[i]; b = ys[i + 1] - Y; row = (a >= 0) & (b > 0) if i < rows - 1 else (a >= 0)
        if i == 0: row |= Y < 0
        XX = np.mod(X - off, S); k = np.searchsorted(xs, XX.ravel(), side='right').reshape(S, S) % len(ws); lo = np.concatenate([[0], xs[:-1]])[k]; hi = xs[k]
        lean = (r.uniform(-1, 1, len(ws)) * 7)[k] * ((Y - ys[i]) / max(1, ys[i + 1] - ys[i]) - 0.5); c = np.minimum(np.minimum(XX - lo + lean, hi - XX - lean), np.minimum(a, b))
        ax = np.minimum(XX - lo, hi - XX); ay = np.minimum(a, b); R = 13; cr = R - np.hypot(np.clip(R - ax, 0, None), np.clip(R - ay, 0, None)); c = np.where((ax < R) & (ay < R), np.minimum(c, cr), c)
        idm[row] = (n + k)[row]; d[row] = c[row]; n += len(ws)
    return idm, d - joint, n

# 0 ── Legon stone facing: angular honey, ochre and rust flagstones set on edge like crazy paving, dark recessed joints
def crazy(n, seed, wob):
    """Irregular angular stones that tile: stone number and distance to the nearest joint in pixels."""
    r = np.random.default_rng(seed); g = int(round(n ** .5)); P = np.array([[(x + .5 + r.uniform(-.42, .42)) / g, (y + .5 + r.uniform(-.42, .42)) / g] for y in range(g) for x in range(g)], np.float32) * S; w = r.uniform(-1, 1, len(P)) * (S / g) ** 2 * .16
    yy, xx = np.mgrid[0:S, 0:S].astype(np.float32); xx = xx + (noise(7, seed + 1, 4) - .5) * wob; yy = yy + (noise(7, seed + 2, 4) - .5) * wob; f1 = np.full((S, S), 1e12, np.float32); id1 = np.zeros((S, S), np.int32); p1 = np.zeros((S, S, 2), np.float32); L = []
    for k, (px, py) in enumerate(P):
        for ox in (-S, 0, S):
            for oy in (-S, 0, S):
                if -300 < px + ox < S + 300 and -300 < py + oy < S + 300: L.append((k, px + ox, py + oy, w[k]))
    for k, px, py, q in L: d = (xx - px) ** 2 + (yy - py) ** 2 - q; b = d < f1; f1[b] = d[b]; id1[b] = k; p1[b] = (px, py)
    e = np.full((S, S), 1e9, np.float32)
    for k, px, py, q in L: d = (xx - px) ** 2 + (yy - py) ** 2 - q; D = np.hypot(p1[..., 0] - px, p1[..., 1] - py); m = D > 1; e[m] = np.minimum(e[m], ((d - f1) / (2 * np.maximum(D, 1)))[m])
    return id1, e, len(P)
idm, d, n = crazy(64, 11, 15); r = np.random.default_rng(6); d = d - 4.0
pal = np.array([[.80, .58, .33], [.72, .47, .25], [.84, .66, .42], [.62, .38, .21], [.77, .53, .29], [.68, .50, .33], [.55, .36, .24], [.86, .70, .48]], np.float32)
c = pal[r.integers(0, len(pal), n)] * r.uniform(.84, 1.10, (n, 1)).astype(np.float32); st = c[idm]; fine = noise(60, 21, 4, .62); mid = noise(14, 22, 5); big = noise(5, 23, 4); lvl = r.uniform(.6, 1., n).astype(np.float32)[idm]
body = ss(-1, 8, d); cleft = noise(9, 27, 5, .55, .45); h = body * (lvl * .6 + .30 * cleft + .10 * mid + .08 * fine); stain = noise(11, 28, 5)
col = st * (.80 + .26 * mid + .22 * (fine - .5))[..., None]; col = mix(col, rgb(.50, .27, .13), ss(.60, .86, stain) * .5); col = mix(col, rgb(.90, .80, .62), ss(.70, .92, noise(8, 29, 5)) * .35)
mort = rgb(.36, .29, .215) * (.6 + .5 * fine)[..., None]; col = mix(mort, col, ss(-1.5, 3, d)); col = mix(col, col * np.array([.62, .60, .55], np.float32), ss(.62, .92, big) * .5)
save(0, col, np.clip(h, 0, 1.2), 0.019)

# 1 ── Paving: worn sandstone-coloured slabs, tight joints with grit and a little moss
idm, d, n = courses(6, 0.17, 0.30, 31, 2.2, 3); r = np.random.default_rng(9); base = np.array([.655, .585, .50], np.float32) * r.uniform(0.84, 1.10, (n, 1)).astype(np.float32); base *= 1 + r.uniform(-.014, .014, (n, 3)).astype(np.float32)
fine = noise(90, 41, 3, 0.7); mid = noise(16, 42, 5); big = noise(4, 43, 5); body = ss(-0.5, 5.5, d); worn = ss(0.72, 0.9, noise(24, 44, 4)); lvl = r.uniform(0.8, 1, n).astype(np.float32)[idm]
h = body * (lvl * 0.7 + 0.10 * mid + 0.05 * fine) - 0.10 * worn * body; crack = np.abs(noise(5, 45, 5) - 0.5); ck = ss(0.0045, 0.0, crack) * (r.random(n) < 0.22)[idm]; h -= 0.3 * ck
col = base[idm] * (0.84 + 0.20 * mid + 0.16 * (fine - .5))[..., None]; pits = ss(0.80, 0.9, noise(150, 46, 2)); col *= (1 - 0.20 * pits)[..., None]; col = mix(col, col * np.array([.70, .66, .60], np.float32), ss(0.55, 0.85, big) * 0.55); col = mix(col, rgb(.76, .70, .62), ss(0.7, 0.95, noise(6, 47, 5)) * 0.22)
j = 1 - ss(-1.5, 2.5, d); jc = rgb(.27, .235, .185) * (0.8 + .5 * fine)[..., None]; jc = mix(jc, rgb(.25, .29, .13), ss(0.45, 0.7, noise(9, 48, 4)) * 0.75); col = mix(col, jc, np.maximum(j, 0.8 * ck)); col *= (0.86 + 0.14 * ss(0, 26, d))[..., None]
save(1, col, np.clip(h, 0, 1), 0.0060, 5)

# 2 ── Limewashed plaster: trowel marks, hair cracks, faint patches
fine = noise(120, 51, 3, .7); mid = noise(20, 52, 5, .55); big = noise(4, 53, 5); tro = noise(10, 54, 4, .5, .5); crack = np.abs(noise(4, 55, 6) - .5); ck = ss(0.0032, 0, crack) * ss(.5, .7, noise(3, 56, 3)); h = .5 + .22 * (mid - .5) + .18 * (fine - .5) + .5 * (tro - .5) - .12 * ck
col = rgb(.925, .915, .885) * (.95 + .05 * mid + .045 * (fine - .5))[..., None]; col = mix(col, rgb(.84, .81, .755), ss(.55, .9, big) * .38); col = mix(col, rgb(.60, .56, .50), ck * .5)
save(2, col, h, 0.0030, 8)

# 3 ── Clay roof tiles: rolled profile, staggered tones, lichen and soot. 8 across, 8 courses.
yy, xx = np.mgrid[0:S, 0:S].astype(np.float32); C = 128.; r = np.random.default_rng(12); jit = r.uniform(-3, 3, (8, 8)); cy = (yy // C).astype(int); jx = np.repeat(np.repeat(jit, 128, 0), 128, 1).astype(np.float32); u = np.mod(xx + jx * np.clip(np.minimum(xx % C, C - xx % C) / 12, 0, 1), C) / C; v = (yy % C) / C; cx = (xx // C).astype(int)
roll = np.where(u < .62, np.clip(np.sin(np.clip(u / .62, 0, 1) * np.pi), 0, 1) ** .8, -.34 * np.sin((u - .62) / .38 * np.pi)); lap = .30 * v + .25 * ss(.0, .035, v) * 0; h = .40 + .40 * roll + .26 * v; h = np.where(v > .97, h - .5 * ss(.97, 1., v), h); fine = noise(100, 61, 3, .65); mid = noise(18, 62, 5); h += .04 * (mid - .5) + .02 * (fine - .5)
pal = np.array([[.66, .34, .22], [.60, .29, .18], [.72, .40, .27], [.55, .27, .18], [.68, .37, .22], [.62, .35, .25]], np.float32); c = pal[r.integers(0, 6, (8, 8))] * r.uniform(.84, 1.12, (8, 8, 1)).astype(np.float32); col = c[cy, cx] * (.82 + .24 * mid + .16 * (fine - .5))[..., None]
col *= (0.52 + .48 * ss(0., .10, v) * 1)[..., None]; col *= (.50 + .50 * ss(-.34, .7, roll))[..., None]; lich = ss(.70, .84, noise(26, 63, 4)) * ss(.45, .7, noise(4, 64, 4)); col = mix(col, rgb(.56, .54, .46), lich * .45); col = mix(col, col * np.array([.66, .63, .60], np.float32), ss(.6, .95, noise(5, 65, 5)) * .5)
save(3, col, np.clip(h, 0, 1.2), 0.026, 7)

# 4 ── Lawn seen from above: thousands of blades over dark thatch
r = np.random.default_rng(3); im = (rgb(.17, .17, .075) * (.7 + .6 * noise(60, 71, 3))[..., None]).copy(); hh = np.zeros((S, S), np.float32); dry = noise(5, 72, 4); im = np.ascontiguousarray(im)
for k in range(46000):
    t = k / 46000; x, y = r.random(2) * S; a = r.random() * 6.283; L = r.uniform(9, 26); q = dry[int(y), int(x)]
    b = np.array([.30, .37, .115]) if r.random() > .10 + .5 * max(0, q - .55) else np.array([.52, .45, .22]); b = b * (.50 + .75 * t) * r.uniform(.8, 1.2) * np.array([r.uniform(.85, 1.2), 1, r.uniform(.8, 1.2)])
    p0 = (x, y); p1 = (x + np.cos(a) * L * .6, y + np.sin(a) * L * .6); a2 = a + r.uniform(-.5, .5); p2 = (p1[0] + np.cos(a2) * L * .5, p1[1] + np.sin(a2) * L * .5)
    for ox in ((0,) if 30 < x < S - 30 else (-S, 0, S)):
        for oy in ((0,) if 30 < y < S - 30 else (-S, 0, S)):
            P = np.array([[p0[0] + ox, p0[1] + oy], [p1[0] + ox, p1[1] + oy], [p2[0] + ox, p2[1] + oy]]) * 8; P = P.astype(np.int32).reshape(-1, 1, 2)
            cv2.polylines(im, [P], False, b.tolist(), 2 if t < .8 else 1, cv2.LINE_AA, 3); cv2.polylines(hh, [P], False, .25 + .75 * t, 2, cv2.LINE_AA, 3)
save(4, im, blur(hh, .7), 0.012, 5)

# 5 ── Asphalt: aggregate in binder, patches, faint cracks
g = noise(200, 81, 2, .7); mid = noise(24, 82, 5); big = noise(4, 83, 5); r = np.random.default_rng(8); sp = np.zeros((S, S), np.float32)
for k in range(15000): cv2.circle(sp, (int(r.integers(0, S)), int(r.integers(0, S))), int(r.integers(1, 4)), float(r.uniform(.35, 1)), -1, cv2.LINE_AA)
crack = np.abs(noise(4, 84, 6) - .5); ck = ss(.0030, 0, crack) * ss(.55, .75, noise(3, 85, 3)); h = .35 * sp + .35 * g - .4 * ck; v = .275 + .15 * (sp - .4) + .10 * (g - .5) + .06 * (mid - .5) - .05 * ss(.5, .9, big) - .13 * ck; save(5, np.dstack([v * 1.03, v, v * .96]), h, 0.0045, 4)

# 6 ── Bark: long broken plates with deep furrows
w = noise(5, 91, 4) ; yy, xx = np.mgrid[0:S, 0:S].astype(np.float32); ridg = 1 - np.abs(np.sin((xx / S * 13 + (noise(6, 92, 3, .4, .25) - .5) * 1.5) * np.pi)) ; plates = noise(22, 93, 4, .55, .30); h = np.clip(1 - ridg ** 2.6, 0, 1) * (.55 + .6 * plates); fine = noise(70, 94, 4, .6, .4); h = np.clip(h + .22 * (fine - .5), 0, 1.2); col = mix(rgb(.27, .22, .175), rgb(.53, .475, .40), ss(.10, .75, h)) * (.8 + .4 * fine)[..., None]; col = mix(col, rgb(.55, .56, .47), ss(.64, .82, noise(12, 95, 4)) * .35); save(6, col, h, 0.018, 8)

# 7 ── Dressed stone and cast concrete: copings, basins, steps
fine = noise(110, 101, 3, .7); mid = noise(22, 102, 5); big = noise(4, 103, 5); pit = ss(.82, .95, noise(230, 104, 2, .6)); h = .6 + .16 * (fine - .5) + .22 * (mid - .5) - .32 * pit; col = rgb(.78, .74, .665) * (.86 + .14 * mid + .11 * (fine - .5) - .20 * pit)[..., None]; col = mix(col, rgb(.49, .46, .39), ss(.52, .88, big) * .45); col = mix(col, rgb(.40, .405, .33), ss(.72, .92, noise(9, 105, 5)) * .32); save(7, col, h, 0.0045, 5)

# 8 ── Planting bed: dark soil, wood chips and fallen leaves
r = np.random.default_rng(4); im = np.ascontiguousarray(rgb(.175, .115, .08) * (.6 + .8 * noise(40, 111, 4))[..., None]); hh = noise(40, 112, 4) * .3; hh = np.ascontiguousarray(hh)
for k in range(5200):
    t = k / 5200; x, y = r.random(2) * S; a = r.random() * 6.283; L = r.uniform(8, 26); W = L * r.uniform(.18, .5); leaf = r.random() < .33; q = np.linspace(0, 6.283, 11)[:-1]; pts = np.stack([np.cos(q) * L * .5, np.sin(q) * W * .5 * (1 if not leaf else (1 - .5 * np.cos(q)))], 1); R = np.array([[np.cos(a), -np.sin(a)], [np.sin(a), np.cos(a)]]); pts = pts @ R.T + [x, y]
    b = np.array([.36, .245, .15]) if not leaf else np.array([[.46, .31, .14], [.38, .19, .10], [.40, .36, .15], [.29, .18, .10]][r.integers(0, 4)]); b = b * r.uniform(.6, 1.2) * (.7 + .4 * t)
    for ox in (-S, 0, S):
        for oy in (-S, 0, S):
            if -30 < x + ox < S + 30 and -30 < y + oy < S + 30: P = ((pts + [ox, oy]) * 8).astype(np.int32); cv2.fillPoly(im, [P], b.tolist(), cv2.LINE_AA, 3); cv2.fillPoly(hh, [P], float(.3 + .7 * t), cv2.LINE_AA, 3)
save(8, im, blur(hh, 1.), 0.014, 5)

# The light set the walk starts with (see surfaces.ts)
if '--light' in sys.argv:
    from PIL import Image
    os.makedirs(f'{out}/sm', exist_ok=True)
    for i in range(9): Image.open(f'{out}/s{i}.webp').convert('RGB').resize((512, 512), Image.LANCZOS).save(f'{out}/sm/s{i}.webp', quality=58, method=6); Image.open(f'{out}/n{i}.webp').convert('RGB').resize((256, 256), Image.LANCZOS).save(f'{out}/sm/n{i}.webp', quality=72, method=6)
