// Greybox mountain: a summit at the start, one enormous descent, a lake basin at the end, cliffs forming the gorge beyond it.
// Pure functions so they are testable and reusable for collision.
export const VALLEY_Z = -14000;  // lake centre
export const PEAK_H = 8000;      // summit height: steep enough that the whole descent reads as a fall, about 30 degrees on average
export const LAKE_R = 300;
export const GORGE_Z = -16800;   // where the sun sits, between the cliffs

const clamp01 = (x: number) => Math.min(1, Math.max(0, x));
const smooth = (a: number, b: number, x: number) => { const t = clamp01((x - a) / (b - a)); return t * t * (3 - 2 * t); };

function hash(ix: number, iz: number): number {
  const s = Math.sin(ix * 127.1 + iz * 311.7) * 43758.5453;
  return s - Math.floor(s);
}
function vnoise(x: number, z: number): number {
  const ix = Math.floor(x), iz = Math.floor(z), fx = x - ix, fz = z - iz;
  const ux = fx * fx * (3 - 2 * fx), uz = fz * fz * (3 - 2 * fz);
  const a = hash(ix, iz), b = hash(ix + 1, iz), c = hash(ix, iz + 1), d = hash(ix + 1, iz + 1);
  return a + (b - a) * ux + (c - a) * uz + (a - b - c + d) * ux * uz;
}
function fbm(x: number, z: number): number {
  let v = 0, amp = 0.5, f = 1;
  for (let i = 0; i < 4; i++) { v += amp * vnoise(x * f, z * f); amp *= 0.5; f *= 2.03; }
  return v; // 0..~0.94
}

/** Smooth 0..1 ground grain used to vary colour; wavelength ~260 m up to ~30 m. */
export function grain(x: number, z: number): number {
  return Math.min(1, fbm(x / 260, z / 260) / 0.94);
}

function baseHeight(x: number, z: number): number {
  const t = clamp01(-z / -VALLEY_Z);
  let h = PEAK_H * Math.pow(1 - t, 1.2);
  // Bowl: the further from the descent line, the higher the mountains.
  const ax = Math.abs(x);
  h += Math.pow(ax / 2600, 2) * 2200 * (0.4 + 0.6 * (1 - t));
  // Ridges: calm along the centre line, wild at the sides.
  h += (fbm(x / 900, z / 900) - 0.45) * (160 + 1400 * smooth(300, 2200, ax));
  // Lake basin flattens to the floor.
  const d = Math.hypot(x, z - VALLEY_Z);
  h *= smooth(LAKE_R * 1.1, LAKE_R * 3.2, d);
  // Gorge cliffs beyond the lake, leaving a narrow opening on the centre line.
  h += smooth(150, 700, ax) * smooth(VALLEY_Z - 600, VALLEY_Z - 1800, z) * 3000;
  return Math.max(0, h);
}

// Kickers: small ramps down the line, a hop and a gate every ~170 m, so something is always just ahead. They live in physics height only.
export const RAMP_FIRST = -260, RAMP_SPACING = 170, RAMP_COUNT = 70, RAMP_H = 4.5, RAMP_RUN = 18;
export const rampX = (z: number) => Math.sin(z / 800) * 60;
export const rampZ = (i: number) => RAMP_FIRST - i * RAMP_SPACING;
function rampBump(x: number, z: number): number {
  const i = Math.round((RAMP_FIRST - z) / RAMP_SPACING);
  if (i < 0 || i >= RAMP_COUNT) return 0;
  const zc = rampZ(i), u = z - zc;            // u > 0 on the approach side (the rider travels toward -z)
  if (u > RAMP_RUN || u < -3) return 0;
  const lat = 1 - smooth(14, 22, Math.abs(x - rampX(zc)));
  if (lat <= 0) return 0;
  const prof = u >= 0 ? RAMP_H * (1 - u / RAMP_RUN) : RAMP_H * (1 + u / 3); // long rise, short sharp drop at the lip
  return prof * lat;
}
/** Terrain without kickers: used for the coarse render mesh and scenery. */
export const baseHeightAt = baseHeight;
export function heightAt(x: number, z: number): number {
  return baseHeight(x, z) + rampBump(x, z);
}

/** Greybox colour by height: snow, rock, forest, valley. */
export function colorAt(h: number): [number, number, number] {
  const mix = (a: number[], b: number[], t: number): [number, number, number] =>
    [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
  const snow = [0.8, 0.82, 0.88], rock = [0.36, 0.34, 0.34], forest = [0.1, 0.2, 0.14], floor = [0.2, 0.3, 0.16];
  if (h > 6100) return mix(rock, snow, smooth(6100, 7200, h));
  if (h > 3200) return mix(forest, rock, smooth(3200, 4800, h));
  return mix(floor, forest, smooth(100, 1500, h));
}
