// The six trees that line Legon's roads, at the average heights and trunk sizes measured in a published campus study
// (six 600 m plots). Which road has which tree is not published: here each road gets one kind, chosen by its position.
import { SPECS, tree } from './flora';
import { Mesh, RGB, V3 } from './mesh';

export const TREES = {
  /** gap = metres between trees on one side, from the number counted in a 600 m plot with a row on each side. */
  khaya: { h: 26.7, trunk: 0.55, gap: 15.4 }, // African mahogany
  pelto: { h: 17, trunk: 0.39, gap: 9.1 }, // yellow flame tree
  sass: { h: 18, trunk: 0.39, gap: 18 }, // Erythrophleum
  rain: { h: 15.7, trunk: 0.47, gap: 16.7 }, // rain tree
  mille: { h: 15.3, trunk: 0.26, gap: 7.4 }, // Millettia
  cork: { h: 18.3, trunk: 0.25, gap: 7.7 }, // Indian cork tree
} as const;
export type TreeKind = keyof typeof TREES;
const KINDS = Object.keys(TREES) as TreeKind[];
export const kindFor = (n: number): TreeKind => KINDS[Math.abs(Math.floor(n)) % KINDS.length];

export function campusTree(m: Mesh, k: TreeKind, near = true, seed = 1, dim = false) {
  if (Mesh.sheet) return tree(m, 0, 0, SPECS[k], seed * 7 + 3, near, 0, dim);
  const { h, trunk } = TREES[k];
  const shape: Record<TreeKind, { bole: number; R: number; flat: number; z: number; n: number; q: number; leaf: RGB; bark: RGB }> = {
    khaya: { bole: 0.4, R: 5.6, flat: 0.95, z: 0.62, n: 6, q: 4.1, leaf: [0.19, 0.31, 0.14], bark: [0.46, 0.41, 0.36] },
    pelto: { bole: 0.34, R: 4.7, flat: 0.72, z: 0.66, n: 6, q: 3.1, leaf: [0.28, 0.44, 0.17], bark: [0.52, 0.47, 0.4] },
    sass: { bole: 0.33, R: 4.2, flat: 0.95, z: 0.62, n: 6, q: 3.2, leaf: [0.18, 0.32, 0.15], bark: [0.4, 0.34, 0.28] },
    rain: { bole: 0.27, R: 7.6, flat: 0.46, z: 0.74, n: 8, q: 3.9, leaf: [0.34, 0.47, 0.2], bark: [0.42, 0.36, 0.3] },
    mille: { bole: 0.3, R: 2.5, flat: 1.15, z: 0.6, n: 5, q: 2.5, leaf: [0.31, 0.46, 0.19], bark: [0.55, 0.5, 0.42] },
    cork: { bole: 0.3, R: 1.0, flat: 1.35, z: 0.5, n: 3, q: 1.9, leaf: [0.25, 0.41, 0.17], bark: [0.58, 0.52, 0.42] },
  };
  const s = shape[k], top = h * s.bole; m.cylinder([0, 0, 0], trunk * 1.25, 1.1, s.bark, 10); m.cylinder([0, 0, 1.0], trunk, top, s.bark, 10);
  const tint = (f: number): RGB => [s.leaf[0] * f, s.leaf[1] * f, s.leaf[2] * f];
  for (let i = 0; i < s.n; i++) { const a = i * (6.2832 / s.n) + s.n, d = s.R * (0.86 + 0.24 * ((i * 5) % 3) / 2), z = h * (s.z + 0.05 * ((i * 7) % 3 - 1)), c = Math.cos(a), t = Math.sin(a), w = trunk * 0.5;
    const A: V3 = [0, 0, top * 0.92], B: V3 = [c * d * 0.85, t * d * 0.85, z]; m.quad([A[0] + t * w, A[1] - c * w, A[2]], [A[0] - t * w, A[1] + c * w, A[2]], [B[0] - t * w * 0.4, B[1] + c * w * 0.4, B[2]], [B[0] + t * w * 0.4, B[1] - c * w * 0.4, B[2]], s.bark, 0); m.quad([0, 0, A[2] - w], [0, 0, A[2] + w], [B[0], B[1], B[2] + w * 0.4], [B[0], B[1], B[2] - w * 0.4], s.bark, 0);
    m.blob([c * d, t * d, z], s.q, tint(0.92 + 0.1 * (i % 3)), 7, i + s.n * 3, 1.05, s.flat, 1); }
  if (k === 'cork') for (let i = 0; i < 3; i++) m.blob([0.3 * (i - 1), 0.25 * (1 - i), h * (0.66 + 0.11 * i)], 1.95 - i * 0.3, tint(1.05 + 0.08 * i), 7, i + 40, 1, 1.3, 1);
  else { const up = h - s.q * s.flat * 0.86; m.blob([0, 0, up], s.q * 1.02, tint(1.12), 7, 31, 1.05, s.flat, 1); m.blob([s.R * 0.4, -s.R * 0.35, (up + h * s.z) / 2], s.q, tint(1.04), 7, 33, 1.05, s.flat, 1); m.blob([-s.R * 0.4, s.R * 0.35, (up + h * s.z) / 2], s.q, tint(1.0), 7, 35, 1.05, s.flat, 1); }
  if (k === 'pelto') for (let i = 0; i < 5; i++) { const a = i * 1.9; m.blob([Math.cos(a) * s.R * 0.75, Math.sin(a) * s.R * 0.75, h * 0.83 + (i % 2)], 1.15, [0.66, 0.56, 0.14], 7, i + 60, 1.2, 0.6, 1); }
}
