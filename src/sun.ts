// Sun as the clock: driven by progress p (0 to 1), never real time. Sets down the gorge and swells to a huge disc.
export interface SunState {
  elevationDeg: number; // above the gorge horizon line; goes slightly negative at arrival (half-sunk)
  azimuthDeg: number;   // 180 = behind the player, 0 = dead ahead
  diameterDeg: number;  // apparent size
  color: [number, number, number]; // white-gold to peach to rose to deep wine
}

const clamp01 = (x: number) => Math.min(1, Math.max(0, x));
const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
const smooth = (t: number) => t * t * (3 - 2 * t);

export function sunAt(p: number): SunState {
  p = clamp01(p);
  const elevationDeg = lerp(70, -1.5, smooth(p));
  const azimuthDeg = lerp(180, 0, smooth(p));
  // 0.5 deg at p=0, ~3 at p=0.75, 12 at p=1: exponential-ish swell.
  const diameterDeg = 0.5 * Math.pow(24, Math.pow(p, 1.5));
  const t = smooth(clamp01((p - 0.3) / 0.7));
  const hi: [number, number, number] = [1, 0.96, 0.82];
  const lo: [number, number, number] = [0.85, 0.3, 0.32];
  const color: [number, number, number] = [lerp(hi[0], lo[0], t), lerp(hi[1], lo[1], t), lerp(hi[2], lo[2], t)];
  return { elevationDeg, azimuthDeg, diameterDeg, color };
}
