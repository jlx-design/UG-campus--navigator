// Jigsaw piece outlines as SVG path strings (also usable in CSS clip-path: path()).
// Neighbouring pieces share each edge exactly, with a tab on one side and a blank on the other.

function rnd(seed: number) { let s = seed >>> 0 || 1; return () => { s ^= s << 13; s ^= s >>> 17; s ^= s << 5; return (s >>> 0) / 4294967296; }; }

function edge(x0: number, y0: number, x1: number, y1: number, t: number, h: number, horiz: boolean): string {
  if (!t) return `L${x1.toFixed(1)},${y1.toFixed(1)}`;
  const dx = x1 - x0, dy = y1 - y0; const nx = horiz ? 0 : 1, ny = horiz ? 1 : 0;
  const P = (s: number, o: number) => `${(x0 + dx * s + nx * o * h * t).toFixed(1)},${(y0 + dy * s + ny * o * h * t).toFixed(1)}`;
  return `L${P(.38, 0)} C${P(.42, 0)} ${P(.30, 1)} ${P(.5, 1)} C${P(.70, 1)} ${P(.58, 0)} ${P(.62, 0)} L${P(1, 0)}`;
}

/** cols×rows pieces covering w×h, row by row. Each path is in the w×h coordinate space. */
export function jigsawGrid(w: number, h: number, cols: number, rows: number, seed = 7): { d: string; cx: number; cy: number }[] {
  const r = rnd(seed); const tab = Math.min(w / cols, h / rows) * 0.22;
  const hs = Array.from({ length: rows - 1 }, () => Array.from({ length: cols }, () => (r() < .5 ? -1 : 1)));
  const vs = Array.from({ length: rows }, () => Array.from({ length: cols - 1 }, () => (r() < .5 ? -1 : 1)));
  const cw = w / cols, ch = h / rows; const out: { d: string; cx: number; cy: number }[] = [];
  for (let y = 0; y < rows; y++) for (let x = 0; x < cols; x++) {
    const x0 = x * cw, y0 = y * ch, x1 = x0 + cw, y1 = y0 + ch;
    const d = `M${x0.toFixed(1)},${y0.toFixed(1)} ` +
      edge(x0, y0, x1, y0, y > 0 ? hs[y - 1][x] : 0, tab, true) + ' ' +
      edge(x1, y0, x1, y1, x < cols - 1 ? vs[y][x] : 0, tab, false) + ' ' +
      edge(x1, y1, x0, y1, y < rows - 1 ? hs[y][x] : 0, tab, true) + ' ' +
      edge(x0, y1, x0, y0, x > 0 ? vs[y][x - 1] : 0, tab, false) + ' Z';
    out.push({ d, cx: x0 + cw / 2, cy: y0 + ch / 2 });
  }
  return out;
}

/** One interlocking row of n pieces, each w×h; paths are local to their own piece (0,0 at its top-left). */
export function jigsawRow(n: number, w: number, h: number, seed = 3): string[] {
  return jigsawGrid(n * w, h, n, 1, seed).map((p, i) => p.d.replace(/(-?[\d.]+),(-?[\d.]+)/g, (_, a, b) => `${(Number(a) - i * w).toFixed(1)},${b}`));
}
