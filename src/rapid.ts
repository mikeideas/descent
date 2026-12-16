// A rapid: one stretch of the channel where water runs, with a flow field and standing waves. Pure and deterministic.
// The same field drives the rider (push, sweet spot) and the water shader (scroll speed, foam).
import { pathX } from './terrain';

export const RAPID_Z0 = -2400;       // upstream end (z, the rider travels toward -z)
export const RAPID_Z1 = -4200;       // downstream end
export const RAPID_HALF = 22;        // half-width of the water, metres
export const WAVE_SPACING = 130;     // a standing wave every this many metres
export const WAVE_H = 1.6;           // crest height above the water surface
export const FLOW_SPEED = 26;        // m/s at the centre line

const clamp01 = (x: number) => Math.min(1, Math.max(0, x));
const smooth = (a: number, b: number, x: number) => { const t = clamp01((x - a) / (b - a)); return t * t * (3 - 2 * t); };

/** Water centre line: follows the channel with a slow sway of its own. */
export const rapidX = (z: number) => pathX(z) + 9 * Math.sin(z / 210);

/** 0 outside the water, 1 across the middle, soft at the banks and at both ends. */
export function waterMask(x: number, z: number): number {
  if (z > RAPID_Z0 + 60 || z < RAPID_Z1 - 60) return 0;
  const along = smooth(RAPID_Z0 + 60, RAPID_Z0 - 80, z) * smooth(RAPID_Z1 - 60, RAPID_Z1 + 80, z);
  const across = 1 - smooth(RAPID_HALF * 0.6, RAPID_HALF, Math.abs(x - rapidX(z)));
  return along * across;
}

/** Unit downstream direction at z (x, z components). */
export function flowDir(z: number): [number, number] {
  const dx = rapidX(z - 2) - rapidX(z + 2), dz = -4, l = Math.hypot(dx, dz);
  return [dx / l, dz / l];
}

/** Position within the current standing wave, 0..1: 0 is the trough, 0.5 the crest, 1 the next trough. */
export function wavePhase(z: number): number {
  const p = ((RAPID_Z0 - z) / WAVE_SPACING) % 1;
  return p < 0 ? p + 1 : p;
}

/** Wave crest height at a point (0 outside the water). The water surface is terrain + this. */
export function waveHeight(x: number, z: number): number {
  const m = waterMask(x, z);
  if (m <= 0) return 0;
  const p = wavePhase(z);
  return WAVE_H * m * Math.pow(Math.sin(p * Math.PI), 2);
}

/** Sweet spot weight 0..1: the upstream face of a wave, near the centre line. Gravity down the face balances the push. */
export function sweetSpot(x: number, z: number): number {
  const m = waterMask(x, z);
  if (m <= 0) return 0;
  const p = wavePhase(z);
  const face = smooth(0.12, 0.3, p) * (1 - smooth(0.42, 0.55, p));
  const centre = 1 - smooth(RAPID_HALF * 0.15, RAPID_HALF * 0.55, Math.abs(x - rapidX(z)));
  return m * face * centre;
}

/** Flow velocity of the water at a point (m/s): fastest mid-stream, near zero at the bank, stronger on the sweet spot. */
export function flowAt(x: number, z: number): [number, number] {
  const m = waterMask(x, z);
  if (m <= 0) return [0, 0];
  const off = Math.abs(x - rapidX(z)) / RAPID_HALF;
  const prof = 1 - 0.7 * off * off;
  const sp = FLOW_SPEED * m * prof * (1 + 0.6 * sweetSpot(x, z));
  const [dx, dz] = flowDir(z);
  return [dx * sp, dz * sp];
}
