// Greybox mountain: a summit at the start, one enormous descent, a lake basin at the end, cliffs forming the gorge beyond it.
// Pure functions so they are testable and reusable for collision.
export const VALLEY_Z = -14000;  // lake centre
export const PEAK_H = 8000;      // summit height: steep enough that the whole descent reads as a fall, about 30 degrees on average
export const LAKE_R = 300;
export const GORGE_Z = -16800;   // where the sun sits, between the cliffs

import { settings } from './core/settings';
/** Flat ground (Michael, 2026-12-19: "try something on flat ground, this is too intense going downhill"): a level plain with the
 *  kickers and rails, ranges far off on both sides. The default; MENU > Where switches to the mountain. #flat / #mountain override. */
const hashWorld = typeof location !== 'undefined' ? /[#&](flat|mountain)\b/.exec(location.hash)?.[1] : undefined;
export const FLAT = typeof location !== 'undefined' && (hashWorld ? hashWorld === 'flat' : settings.world === 'flat');
export const FLAT_H = 300;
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

/** The run: a winding channel (like a river-cut gully with banked walls), steep drops and benches, huge ranges beyond the walls. */
const RUN = -VALLEY_Z;                       // length of the descent, metres
const TS = 5, TN = Math.ceil(RUN / TS) + 2;  // longitudinal profile table
const profile = new Float32Array(TN);        // centre-line height by distance
{
  const slopeAt = (d: number) => {
    // Variable gradient: long fast pitches, easier benches, and short sharp drops (lips you can fly off).
    let s = 0.5 + 0.3 * Math.sin(d / 950) + 0.14 * Math.sin(d / 330 + 1.3) + 0.06 * Math.sin(d / 97);
    const drop = Math.max(0, Math.sin(d / 1150 * Math.PI * 2 - 0.4));          // a drop every ~1150 m
    s += 0.9 * Math.pow(drop, 40);
    s = Math.max(0.1, s);
    return s * (0.08 + 0.92 * (1 - Math.pow(Math.min(1, Math.max(0, (d - (RUN - 3000)) / 3000)), 1.5))); // flattens into the valley
  };
  let total = 0;
  for (let i = 0; i < TN; i++) total += slopeAt(i * TS) * TS;
  const k = PEAK_H / total;
  let h = PEAK_H;
  for (let i = 0; i < TN; i++) { profile[i] = h; h -= slopeAt(i * TS) * TS * k; }
}
function centreHeight(d: number): number {
  const u = Math.min(TN - 2, Math.max(0, d / TS)), i = Math.floor(u), f = u - i;
  return profile[i] + (profile[i + 1] - profile[i]) * f;
}
/** Where the channel runs sideways at a given z: two slow waves, easing to the centre line at the summit and at the lake. */
export function pathX(z: number): number {
  const d = Math.min(RUN, Math.max(0, -z));
  const ease = smooth(0, 700, d) * (1 - smooth(RUN - 2600, RUN - 500, d));
  return ease * (330 * Math.sin(d / 1500) + 140 * Math.sin(d / 520 + 1));
}

// Feature sections (Michael, 2026-12-18): every SEC_EVERY metres a SEC_LEN stretch with a sand wave on one side and moguls in the middle.
export const SEC_START = 1100, SEC_EVERY = 760, SEC_LEN = 300;
export const WAVE_IN = 24, WAVE_X = 56, WAVE_H = 17;    // face starts WAVE_IN from the line, crest at WAVE_X, crest height
export const MOGUL_W = 22, MOGUL_H = 2.6;
export interface Section { k: number; local: number; side: number; fade: number; size: number }
/** The feature section at run distance d (metres down from the summit), or null. The wave grows along the section, so it peels. */
export function sectionAt(d: number): Section | null {
  if (FLAT || d < SEC_START || d > RUN - 2800) return null;
  const k = Math.floor((d - SEC_START) / SEC_EVERY), local = d - SEC_START - k * SEC_EVERY;
  if (local > SEC_LEN) return null;
  const fade = smooth(0, 60, local) * (1 - smooth(SEC_LEN - 60, SEC_LEN, local));
  return { k, local, side: k % 2 ? 1 : -1, fade, size: 0.55 + 0.45 * Math.sin(Math.PI * local / SEC_LEN) };
}

export const HILL_CELL = 70;
/** Height of the hill field at (x, z): the tallest of the nearby hills (they don't stack). */
export function hillField(x: number, z: number): number {
  const ix = Math.floor(x / HILL_CELL), iz = Math.floor(z / HILL_CELL);
  let top = 0;
  for (let j = -1; j <= 1; j++) for (let i = -1; i <= 1; i++) {
    const cx = ix + i, cz = iz + j;
    const hx = (cx + 0.2 + 0.6 * hash(cx, cz)) * HILL_CELL, hz = (cz + 0.2 + 0.6 * hash(cx + 17, cz - 9)) * HILL_CELL;
    // one story (~8 units, 3 m) 45%, two story (~15, 6 m) 35%, three story (~23, 9 m) 20%; taller hills are wider so their faces stay rideable
    const pick = hash(cx + 7, cz + 41), H = (pick < 0.45 ? 8 : pick < 0.8 ? 15 : 23) * (0.85 + 0.3 * hash(cx - 3, cz - 77));
    const R = 22 + H * 0.65 + 8 * hash(cx - 31, cz + 5);
    const dd = Math.hypot(x - hx, z - hz); if (dd >= R) continue;
    top = Math.max(top, H * 0.5 * (1 + Math.cos(Math.PI * dd / R)));
  }
  return top;
}

function baseHeight(x: number, z: number): number {
  if (FLAT) {
    const ao = Math.abs(x - pathX(z)), far = smooth(500, 2600, ao);
    return FLAT_H + smooth(320, 900, ao) * ((fbm(x / 800, z / 800) - 0.2) * (60 + 1500 * far) + far * 2200 * (0.4 + fbm(x / 2400 + 9, z / 2400)));
  }
  const d = Math.min(RUN + 600, Math.max(-600, -z));
  let h = centreHeight(d);
  const xc = pathX(z), off = x - xc, ao = Math.abs(off);
  // Channel walls: a bowl you can carve up the sides of, capped where the great ranges take over.
  h += 900 * Math.tanh((ao * ao) / (600 * 900));
  // Banking: the outside of each bend is raised, like a bobsled run.
  const curv = (pathX(z + 40) - 2 * xc + pathX(z - 40)) / 1600;
  h += -Math.max(-0.35, Math.min(0.35, curv * 600)) * off * 0.5 * (1 - smooth(60, 260, ao)) * smooth(0, 60, ao);
  // Ranges beyond the walls: tall, layered, wild.
  const far = smooth(500, 2600, ao);
  h += (fbm(x / 800, z / 800) - 0.45) * (60 + 1500 * far) + far * 2200 * (0.4 + fbm(x / 2400 + 9, z / 2400));
  // A little texture in the channel itself.
  h += (fbm(x / 70, z / 70) - 0.45) * 5 * (1 - far);
  // Hills everywhere (Michael, 2026-12-19): one-story (~8 units, 3 m), two-story (~15, 6 m) and three-story (~23, 9 m) rounded hills packed on a jittered
  // grid, covering about two thirds of the ground, so there is only a little flat between them. Faded in after the summit push-off
  // and flattened inside the wave/mogul sections.
  const inRun = smooth(250, 700, d);
  const secH = sectionAt(d);
  h += inRun * (1 - (secH ? secH.fade : 0)) * hillField(x, z);
  // Feature sections: a sand wave curling over one side (ride the face, get barrelled under its lip) and a mogul field in the middle.
  const sec = sectionAt(d);
  if (sec) {
    const so = off * sec.side;                                       // offset toward the wave side
    const u = clamp01((so - WAVE_IN) / (WAVE_X - WAVE_IN));
    const face = so < WAVE_X ? Math.pow(u, 2.2) : Math.max(0, 1 - (so - WAVE_X) / 26);   // concave face up to the crest, quick back side
    h += sec.fade * sec.size * WAVE_H * (so > WAVE_IN ? face : 0);
    if (Math.abs(off) < MOGUL_W) {                                    // moguls: staggered rounded bumps
      const a = 0.5 + 0.5 * Math.sin(d / 5.5), b = 0.5 + 0.5 * Math.sin(off / 5 + d / 11 + 1.7);   // bumps ~35 m apart down the line
      h += sec.fade * (1 - smooth(MOGUL_W - 8, MOGUL_W, Math.abs(off))) * MOGUL_H * Math.pow(a * b, 1.4);
    }
  }
  // Lake basin flattens to the floor.
  const dl = Math.hypot(x, z - VALLEY_Z);
  h *= smooth(LAKE_R * 1.1, LAKE_R * 3.2, dl);
  // Gorge cliffs beyond the lake, leaving a narrow opening on the centre line.
  h += smooth(150, 700, Math.abs(x)) * smooth(VALLEY_Z - 600, VALLEY_Z - 1800, z) * 3000;
  return Math.max(0, h);
}

// Kickers: small ramps down the line, a hop and a gate every ~170 m, so something is always just ahead. They live in physics height only.
export const RAMP_FIRST = -260, RAMP_SPACING = 420, RAMP_COUNT = 30, RAMP_H = 3.2, RAMP_RUN = 18;
export const rampX = (z: number) => pathX(z);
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
