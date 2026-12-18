// Seven regions down the range. Each has a palette for ground, rock, sky and trees; the world blends smoothly between them by progress (0 summit, 1 lake).
export type RGB = [number, number, number];
export interface Biome { t: number; name: string; ground: RGB; rock: RGB; skyTop: RGB; horizon: RGB; warm: RGB; tree: RGB; trees: number; treeScale: number; strata: number; light: RGB }
const B: Biome[] = [
  { t: 0.00, name: 'EMBER RIDGE',        ground: [0.24, 0.17, 0.18], rock: [0.12, 0.09, 0.11], skyTop: [0.20, 0.13, 0.36], horizon: [0.97, 0.52, 0.34], warm: [1.0, 0.45, 0.22], tree: [0.10, 0.05, 0.06], trees: 0.03, treeScale: 0.8, strata: 0.06, light: [1.0, 0.80, 0.62] },
  { t: 0.17, name: 'SUNSTONE MESAS',     ground: [0.86, 0.55, 0.33], rock: [0.52, 0.28, 0.20], skyTop: [0.42, 0.38, 0.62], horizon: [0.96, 0.72, 0.52], warm: [1.0, 0.70, 0.42], tree: [0.42, 0.30, 0.10], trees: 0.16, treeScale: 0.55, strata: 0.16, light: [1.0, 0.86, 0.70] },
  { t: 0.34, name: 'CRIMSON CANYON',     ground: [0.72, 0.26, 0.18], rock: [0.34, 0.14, 0.14], skyTop: [0.30, 0.20, 0.42], horizon: [0.96, 0.52, 0.38], warm: [1.0, 0.55, 0.30], tree: [0.30, 0.10, 0.08], trees: 0.10, treeScale: 0.5, strata: 0.22, light: [1.0, 0.76, 0.62] },
  { t: 0.50, name: 'GOLDEN STEPPE',      ground: [0.80, 0.68, 0.28], rock: [0.46, 0.36, 0.24], skyTop: [0.30, 0.50, 0.74], horizon: [0.96, 0.86, 0.60], warm: [1.0, 0.82, 0.50], tree: [0.36, 0.40, 0.10], trees: 0.30, treeScale: 0.7, strata: 0.05, light: [1.0, 0.92, 0.76] },
  { t: 0.66, name: 'EMERALD PINES',      ground: [0.12, 0.44, 0.22], rock: [0.30, 0.31, 0.30], skyTop: [0.22, 0.48, 0.66], horizon: [0.70, 0.86, 0.80], warm: [1.0, 0.86, 0.62], tree: [0.04, 0.24, 0.12], trees: 1.0, treeScale: 1.3, strata: 0, light: [0.95, 0.98, 0.88] },
  { t: 0.82, name: 'AURORA BLOSSOM',     ground: [0.36, 0.58, 0.52], rock: [0.40, 0.34, 0.44], skyTop: [0.16, 0.20, 0.48], horizon: [0.88, 0.58, 0.74], warm: [1.0, 0.62, 0.70], tree: [0.86, 0.42, 0.58], trees: 0.75, treeScale: 1.0, strata: 0, light: [1.0, 0.82, 0.88] },
  { t: 1.00, name: 'THE LAKE VALLEY',    ground: [0.30, 0.52, 0.20], rock: [0.40, 0.36, 0.30], skyTop: [0.34, 0.50, 0.68], horizon: [1.0, 0.84, 0.62], warm: [1.0, 0.78, 0.50], tree: [0.10, 0.30, 0.12], trees: 0.6, treeScale: 1.0, strata: 0, light: [1.0, 0.90, 0.72] },
];
const mixc = (a: RGB, b: RGB, k: number): RGB => [a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k, a[2] + (b[2] - a[2]) * k];
const sm = (k: number) => k * k * (3 - 2 * k);
export const biomeIndex = (t: number) => { let i = 0; while (i < B.length - 2 && t >= B[i + 1].t) i++; return i; };
export const biomeName = (t: number) => B[biomeIndex(t) + (t >= B[biomeIndex(t) + 1].t - 0.02 ? 1 : 0)].name;
/** Blended biome at progress t in 0..1 (blend widens near each boundary so there is no hard seam). */
export function biomeAt(t: number): Biome {
  t = Math.min(1, Math.max(0, t));
  const i = biomeIndex(t), a = B[i], b = B[i + 1], k = sm(Math.min(1, Math.max(0, (t - a.t) / (b.t - a.t))));
  return {
    t, name: k > 0.5 ? b.name : a.name,
    ground: mixc(a.ground, b.ground, k), rock: mixc(a.rock, b.rock, k), skyTop: mixc(a.skyTop, b.skyTop, k), horizon: mixc(a.horizon, b.horizon, k),
    warm: mixc(a.warm, b.warm, k), tree: mixc(a.tree, b.tree, k), light: mixc(a.light, b.light, k),
    trees: a.trees + (b.trees - a.trees) * k, treeScale: a.treeScale + (b.treeScale - a.treeScale) * k, strata: a.strata + (b.strata - a.strata) * k,
  };
}
export const progressAt = (z: number) => Math.min(1, Math.max(0, -z / 14000));
