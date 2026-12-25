"""Draws the plant sheet: sprays of leaves, flowers, fronds and grasses with see-through backgrounds. Usage: python3 leaves.py OUT.webp
4 x 4 cells of 512: 0 mahogany 1 broad 2 feathery 3 broad light | 4 hibiscus 5 bougainvillea 6 frangipani 7 croton | 8+9 palm frond 10 cycad 11 fan palm | 12 tall grass 13 blue spikes 14 ground cover 15 ixora"""
import sys, numpy as np, cv2
C = 512; K = 2; N = C * K; r = np.random.default_rng(21); A = np.array
class Cell:
    def __init__(s): s.c = np.zeros((N, N, 3), np.float32); s.a = np.zeros((N, N), np.float32)
    def poly(s, p, col): P = (np.asarray(p) * K * 16).astype(np.int32); cv2.fillPoly(s.c, [P], [float(x) for x in col], cv2.LINE_AA, 4); cv2.fillPoly(s.a, [P], 1.0, cv2.LINE_AA, 4)
    def line(s, p, col, w): P = (np.asarray(p) * K * 16).astype(np.int32).reshape(-1, 1, 2); cv2.polylines(s.c, [P], False, [float(x) for x in col], max(1, int(w * K)), cv2.LINE_AA, 4); cv2.polylines(s.a, [P], False, 1.0, max(1, int(w * K)), cv2.LINE_AA, 4)
    def leaf(s, x, y, ang, L, W, col, shape=1.0, bend=0.0, vein=.16, tip=None):
        t = np.linspace(0, 1, 13); w = np.sin(np.pi * t ** shape) ** .85 * W / 2; a = ang + bend * t; cx = x + np.cumsum(np.concatenate([[0], np.cos(a[1:]) * L / 12])); cy = y + np.cumsum(np.concatenate([[0], np.sin(a[1:]) * L / 12])); nx, ny = -np.sin(a), np.cos(a)
        up = np.stack([cx + nx * w, cy + ny * w], 1); dn = np.stack([cx - nx * w, cy - ny * w], 1); mid = np.stack([cx, cy], 1); lit = .5 + .5 * np.cos(ang + 1.9); c = A(col) * (.86 + .2 * lit)
        s.poly(np.concatenate([up, mid[::-1]]), c * (1.10)); s.poly(np.concatenate([dn, mid[::-1]]), c * .86)
        if tip is not None:
            m = 7; s.poly(np.concatenate([up[m:], mid[m:][::-1]]), A(tip) * 1.05); s.poly(np.concatenate([dn[m:], mid[m:][::-1]]), A(tip) * .85)
        if W > 7: s.line(mid[:12], np.clip(c * (1 + vein * 2.2), 0, 1), max(.5, W * .035))
        if W > 22:
            for i in range(2, 11): 
                for q in (up, dn): s.line([mid[i], mid[min(12, i + 1)] * .25 + q[min(12, i + 1)] * .7 + mid[i] * .05], c * (1 + vein), .5)
    def done(s):
        a = cv2.resize(s.a, (C, C), interpolation=cv2.INTER_AREA); pm = cv2.resize(s.c * s.a[..., None], (C, C), interpolation=cv2.INTER_AREA); c = pm / np.maximum(a, 1e-3)[..., None]; w = (a > .4).astype(np.float32); acc = c * w[..., None]; tot = w.copy()  # spread leaf colour outwards: no dark rims
        for sg in (2, 6, 18, 60): b = cv2.GaussianBlur(c * w[..., None], (0, 0), sg); d = cv2.GaussianBlur(w, (0, 0), sg); f = b / np.maximum(d, 1e-5)[..., None]; acc = np.where((tot > .5)[..., None], acc, np.where((d > 1e-3)[..., None], f, acc)); tot = np.maximum(tot, d > 1e-3)
        return np.dstack([acc, a])
g = lambda a, b: r.uniform(a, b)
def jit(c, k=.16, h=.05): return np.clip(A(c) * g(1 - k, 1 + k) * A([g(1 - h, 1 + h), 1, g(1 - h, 1 + h)]), 0, 1)
def twigs(s, n, reach, fn, bark=(.33, .27, .19), spread=2.7, cx=256, cy=486, pad=62):
    """Side shoots fanning out from the foot of the card; back ones first and darker."""
    order = []
    for i in range(n):
        a = -np.pi / 2 + (i / (n - 1) - .5) * spread + g(-.12, .12); L = min(reach * g(.72, 1.0) * (1 - .10 * abs(np.cos(a))), (cx - pad) / max(.2, abs(np.cos(a)))); order.append((a, L))
    r.shuffle(order)
    for k, (a, L) in enumerate(order):
        sh = .55 + .5 * k / n; b = g(-.35, .35); pts = []; x, y = cx, cy
        for j in range(15): q = a + b * j / 14; x += np.cos(q) * L / 15; y += np.sin(q) * L / 15; pts.append((x, y, q))
        s.line([(p[0], p[1]) for p in pts], A(bark) * sh, 2.2); fn(s, pts, sh)
def pinnate(pair, L, W, col, step=1, hang=0.):
    def f(s, pts, sh):
        for j in range(3, 15, step):
            x, y, q = pts[j]; a0 = q + g(.5, .9) * (1 if j % 2 else -1); ln = L * pair * .36; px = [(x + np.cos(a0) * ln * t, y + np.sin(a0) * ln * t + hang * t * t * 30) for t in np.linspace(0, 1, pair)]; s.line(px, A(col) * .5 * sh, .9)
            for i, (u, v) in enumerate(px):
                for e in (-1, 1): s.leaf(u, v, a0 + e * g(.8, 1.1), L * g(.85, 1.1), W, jit(col) * sh, .9)
            s.leaf(px[-1][0], px[-1][1], a0, L, W, jit(col) * sh, .9)
    return f
def simple(L, W, col, per=2, shape=.9, young=None):
    def f(s, pts, sh):
        for j in range(2, 15):
            x, y, q = pts[j]
            for e in range(per): c = jit(col if young is None or j < 12 else young); s.leaf(x, y, q + (1 if (j + e) % 2 else -1) * g(.35, 1.15), L * g(.75, 1.1) * (1.1 - .3 * j / 14), W * g(.85, 1.1), c * sh, shape, g(-.4, .4))
    return f
def airy(L, W, col, young, reach=236, mains=11, shoots=9, per=4, hang=0., shape=.9, dens=1.0):
    """Tree foliage: fine branching twigs with many small leaves and real gaps between them, back to front."""
    def f(s):
        tw = []
        for i in range(mains):
            a = -np.pi / 2 + (i / (mains - 1) - .5) * 4.3 + g(-.2, .2); R = reach * g(.72, 1.0); x, y = 256, 300; b = g(-.5, .5); q0 = (x, y, a)
            for j in range(shoots):
                t = (j + 1) / shoots; q = a + b * t; nx, ny = x + np.cos(q) * R / shoots, y + np.sin(q) * R / shoots; tw.append((x, y, nx, ny, q, t, 1.6 - t)); x, y = nx, ny
                e = q + (1 if j % 2 else -1) * g(.5, 1.1); l = R * g(.16, .30) * (1.15 - .5 * t); tw.append((x, y, x + np.cos(e) * l, y + np.sin(e) * l + hang * 10, e, t, .8))
        r.shuffle(tw)
        for k, (x0, y0, x1, y1, q, t, w) in enumerate(tw):
            sh = .50 + .62 * k / len(tw); s.line([(x0, y0), (x1, y1)], A((.30, .25, .18)) * sh, w)
            for i in range(max(1, int(per * dens * g(.7, 1.4)))):
                u = g(.1, 1.05); px, py = x0 + (x1 - x0) * u, y0 + (y1 - y0) * u; e = q + (1 if i % 2 else -1) * g(.35, 1.25); ln = L * g(.7, 1.15)
                if 18 < px + np.cos(e) * ln < 494 and 18 < py + np.sin(e) * ln + hang * 6 < 494: s.leaf(px, py, e + hang * .3 * np.cos(e), ln, W * g(.8, 1.15), jit(young if g(0, 1) < .12 + .2 * t else col, .22, .08) * sh, shape, g(-.35, .35))
    return f
cells = []
def new(): c = Cell(); cells.append(c); return c
s = new(); airy(34, 12, (.155, .265, .085), (.24, .36, .11), per=7)(s)
s = new(); airy(38, 17, (.20, .335, .10), (.31, .44, .14), per=5)(s)
s = new(); airy(17, 6, (.27, .395, .125), (.36, .48, .16), per=15, mains=12, shoots=11)(s)
s = new(); airy(34, 13, (.30, .43, .145), (.44, .55, .21), per=6)(s)
def blooms(s, n, fn, box=(60, 450, 40, 330)):
    k = 0
    for _ in range(n * 40):
        x, y = g(box[0], box[1]), g(box[2], box[3])
        if s.a[int(y * K), int(x * K)] > .5: fn(s, x, y); k += 1
        if k >= n: break
s = new(); twigs(s, 10, 420, simple(70, 42, (.17, .33, .10), 3, .75))
def hib(s, x, y):
    c = jit((.78, .075, .085), .12); 
    for i in range(5): s.leaf(x, y, i * 1.257 + g(-.1, .1), 34, 30, c * g(.82, 1.08), 1.45, 0, .12)
    s.line([(x, y), (x + g(-9, 9), y - 17)], (.95, .78, .35), 2.4)
blooms(s, 13, hib)
s = new(); twigs(s, 11, 440, simple(44, 25, (.22, .37, .13), 2, .75), spread=3.0)
def bou(s, x, y):
    c = jit((.80, .13, .47), .16, .09)
    for i in range(3): s.leaf(x, y, i * 2.094 + g(-.5, .5), g(19, 26), g(18, 23), c * g(.8, 1.12), .8)
    s.poly([(x - 1.6, y - 1.6), (x + 1.6, y - 1.6), (x + 1.6, y + 1.6), (x - 1.6, y + 1.6)], (.97, .94, .78))
blooms(s, 210, bou, (45, 467, 40, 440))
s = new(); twigs(s, 8, 370, lambda s, p, sh: [s.leaf(p[-1][0], p[-1][1], p[-1][2] + a + g(-.1, .1), g(105, 135), 36, jit((.225, .38, .14)) * sh, .85, g(-.2, .2)) for a in np.linspace(-1.7, 1.7, 9)], (.47, .44, .38), pad=128)
def fra(s, x, y):
    for i in range(5): a = i * 1.257 + .2; s.leaf(x, y, a, 21, 13, (.975, .965, .92), 1.3, .5, 0); 
    for i in range(5): a = i * 1.257 + .2; s.leaf(x, y, a, 9, 6, (.98, .80, .25), 1.2, .5, 0)
blooms(s, 26, fra, (90, 420, 50, 330))
s = new()
def cro(s, pts, sh):
    for j in range(3, 15):
        x, y, q = pts[j]; k = r.random(); c = [(.20, .33, .10), (.62, .55, .13), (.56, .20, .10), (.36, .12, .10)][0 if k < .34 else 1 if k < .62 else 2 if k < .85 else 3]
        for e in (0, 1): s.leaf(x, y, q + (1 if (j + e) % 2 else -1) * g(.3, 1.0), g(80, 112), g(21, 30), jit(c) * sh, .9, g(-.35, .35), .3, tip=jit([(.68, .58, .16), (.60, .25, .11)][int(r.integers(0, 2))]) * sh if r.random() < .35 else None)
twigs(s, 10, 400, cro)
# Palm frond lying along two cells: foot at the left
fr = [Cell(), Cell()]
class Wide:
    def leaf(s, x, *a, **k): [fr[i].leaf(x - 512 * i, *a, **k) for i in (0, 1)]
    def line(s, p, c, w): [fr[i].line(A(p) - [512 * i, 0], c, w) for i in (0, 1)]
w = Wide(); 
for side in (1, -1):
    for i in range(118):
        t = i / 117; x = 60 + 930 * t; L = 236 * np.sin(np.pi * (.13 + .80 * t)) ** .7; a = side * (1.18 - .72 * t + g(-.09, .09)); c = jit((.235, .37, .10) if side > 0 else (.29, .425, .135), .13) * (.86 + .22 * t); w.leaf(x, 256 + g(-2, 2), a, L * g(.92, 1.05), 11.5, c, .62, side * g(.10, .42), .22)
w.line([(0, 256), (300, 256), (1000, 256)], (.50, .52, .24), 5); cells += fr
s = new()
for k, a in enumerate(np.concatenate([np.linspace(-3.05, -.09, 15), np.linspace(-2.7, -.45, 9)])):
    L = min(g(400, 450), 235 / max(.3, abs(np.cos(a)))) if k < 15 else g(230, 290); x, y = 256., 500.; b = (-.42 if a < -np.pi / 2 else .42) * g(.6, 1.3); sh = .62 + .45 * (k / 24); pts = []
    for j in range(40): q = a + b * j / 39; x += np.cos(q) * L / 40; y += np.sin(q) * L / 40; pts.append((x, y, q))
    s.line([(p[0], p[1]) for p in pts], A((.40, .43, .18)) * sh, 2.2)
    for j in range(5, 40):
        for e in (-1, 1): s.leaf(pts[j][0], pts[j][1], pts[j][2] + e * 1.05, 62 * np.sin(np.pi * (.12 + .82 * j / 39)) ** .6, 6.2, jit((.195, .345, .11), .13) * sh, .7)
s = new()
for k in range(11):
    a = -np.pi / 2 + g(-.95, .95); L = min(g(170, 340), 118 / max(.2, abs(np.cos(a)))); x, y = 256 + np.cos(a) * L, 500 + np.sin(a) * L; sh = .6 + .45 * k / 11; s.line([(256, 500), (x, y)], A((.36, .41, .17)) * sh, 3)
    for q in np.linspace(-1.55, 1.55, 17): s.leaf(x, y, a + q, g(125, 150) * (1 - .18 * abs(q)), 14, jit((.21, .37, .125), .12) * sh, .72, g(-.15, .15))
s = new()
for k in range(230): a = -np.pi / 2 + r.normal(0, .36); s.leaf(256 + g(-70, 70), 505, a, g(250, 500), g(5, 9), jit((.36, .46, .17) if r.random() > .22 else (.60, .54, .29)) * (.5 + .6 * k / 230), .55, r.normal(0, .55))
for k in range(9): a = -np.pi / 2 + g(-.3, .3); x, y = 256 + np.cos(a) * 420, 505 + np.sin(a) * 420; s.line([(256, 505), (x, y)], (.62, .57, .35), 1.6); [s.leaf(x - np.cos(a) * j * 7, y - np.sin(a) * j * 7, a + (1 if j % 2 else -1) * .35, 34, 6, jit((.80, .73, .56)), .8) for j in range(17)]
s = new()
for k in range(150): s.leaf(256 + g(-140, 140), 505, -np.pi / 2 + r.normal(0, .52), g(170, 330), g(9, 14), jit((.225, .39, .14)) * (.55 + .5 * k / 150), .6, r.normal(0, .6))
for k in range(19):
    a = -np.pi / 2 + g(-.42, .42); L = g(320, 455); x0 = 256 + g(-110, 110); x, y = x0 + np.cos(a) * L, 505 + np.sin(a) * L; s.line([(x0, 505), (x, y)], (.33, .47, .20), 2)
    for j in range(46): q = g(0, 6.283); d = g(2, 25); s.leaf(x + np.cos(q) * d, y + np.sin(q) * d, q, g(10, 16), g(5, 8), jit((.42, .36, .74) if k % 4 else (.88, .87, .93), .16), .8)
s = new()
for k in range(620): x = g(20, 492); top = 300 + 60 * np.sin(x / 60.) ; y = g(top, 500); s.leaf(x, y, -np.pi / 2 + g(-1.3, 1.3), g(24, 42), g(11, 18), jit((.25, .41, .14)) * (.5 + .55 * k / 620), .8)
for k in range(75):
    x = g(24, 488); y = g(300 + 60 * np.sin(x / 60.) - 10, 470); c = [(.96, .95, .90), (.93, .74, .19), (.86, .36, .52)][int(r.integers(0, 3))]
    for i in range(5): s.leaf(x, y, i * 1.257, 11, 9, jit(c, .07), 1.2, 0, 0)
    s.leaf(x - 2, y, 0, 5, 5, (.94, .70, .18), 1, 0, 0)
s = new(); twigs(s, 11, 420, simple(58, 27, (.17, .33, .11), 3, .85), spread=2.9)
for k in range(400):
    x, y = g(60, 452), g(50, 360)
    if s.a[int(y * K), int(x * K)] < .5 or k % 20: continue
    for j in range(60): q = g(0, 6.283); d = 33 * r.random() ** .5; u, v = x + np.cos(q) * d, y + np.sin(q) * d * .75; [s.leaf(u, v, i * 1.571 + q, 7.5, 5.5, jit((.90, .25, .085), .16), 1.1, 0, 0) for i in range(4)]
im = np.vstack([np.hstack([cells[k * 4 + i].done() for i in range(4)]) for k in range(4)]); im = np.clip(im, 0, 1); o = (im * 255).astype(np.uint8)[..., [2, 1, 0, 3]]; from PIL import Image; Image.fromarray(o[..., [2, 1, 0, 3]]).save(sys.argv[1], quality=74, exact=True, method=6)
if len(sys.argv) > 2: a = im[..., 3:]; cv2.imwrite(sys.argv[2], ((im[..., :3] * a + (1 - a) * A([.72, .80, .88])) * 255).astype(np.uint8)[..., ::-1])
