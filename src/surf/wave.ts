// The endless wave: one wave-pool wave that peels forever along +x. Pure (no three.js).
// World frame: x along the wave (the way it peels), y up, z toward the shore (the face looks toward +z).
// The wave stands still in this frame and the water flows up its face; the breaking point (the curl) runs along x.
// Cross-section: the face is the inside of a spiral. From the trough (angle -90 degrees, under the barrel's axis) the face
// climbs backward to a vertical wall, carries on up and over the top and throws forward as the lip. How far round it goes
// (the span) depends on how far ahead of the curl the column is: just ahead it is a full barrel whose lip lands in the
// trough; further out it opens into a steep face, then a shoulder. Behind the curl the wave is broken: whitewater.

export const TAU = Math.PI * 2;
const clamp = (v: number, a = 0, b = 1) => Math.max(a, Math.min(b, v));
const lerp = (a: number, b: number, t: number) => a + (b - a) * clamp(t);

/** Barrel radius (m) at a point along the wave: about 2.2 m (a lip about 4 m over the trough), swelling and easing in sections. */
export const radiusAt = (x: number) => 2.2 * (1 + 0.14 * Math.sin(x / 110) + 0.06 * Math.sin(x / 37 + 1));
/** The wave's size d m ahead of the curl: full height through the barrel, then it eases down into a smooth, lower shoulder
 *  out in front (Michael: the barrel must end somewhere, so you can get out ahead of it). */
export const shoulderK = (d: number) => d <= 10 ? 1 : 1 - 0.55 * Math.min(1, ((d - 10) / 60) ** 1.1);
/** Where an air off the top of the face is, across the wave (z), at height ya over the top. Under a lip the crest hangs over you, so you
 *  arc out toward the beach past it and drop back in; on the rolling part there is no lip: a rollover, up and over the rounded top,
 *  out above the back of the wave, then back down onto the face. */
export const isRoll = (d: number) => spanAt(d) < 0.8 * Math.PI;
/** How far over the rounded top an air at height ya can go: only once it is up clear of the top (0..1). */
export function rollClear(R: number, ya: number, d: number) {
  const top = R * Math.sin(Math.max(0, spanAt(d) - Math.PI / 2));   // the rounded top's height above the vertical part of the face
  return Math.max(0, Math.min(1, (ya - top + 0.15) / 0.45));
}
export const launchZ = (R: number, ya: number, over: boolean, d = 99) => over ? -R + 0.15 - 0.75 * R * (1 - Math.exp(-ya / 0.45)) * rollClear(R, ya, d) : -R + 0.15 + R * (1 - Math.exp(-ya / 0.5));
/** Radius of the face at x, d m ahead of the curl. */
export const faceR = (x: number, d: number) => radiusAt(x) * shoulderK(d);
/** How fast the curl runs along the wave (m/s): 11 give or take 1.4, so some sections race and some slow down. Riding with
 *  the curl you go about this fast (40 km/h, around a pro's top speed in a contest), so this sets the game's speed. */
export const PEEL = 8;   // slowed from 11 (Michael: slower, so you can learn to carve, get out in front and air off it)
export const peelAt = (curlX: number) => PEEL + 1.4 * Math.sin(curlX / 90);

/** Angle (rad) the inside profile sweeps from the trough, by distance ahead of the curl (d, m). */
export function spanAt(d: number): number {
  // a rolling wave with a short barrel only at its end by the curl (Michael: a roll, a little barrel on the last 30%, not a long tube)
  if (d < 0) return Math.PI * 0.95;
  if (d < 3) return lerp(1.9, 1.74, d / 3) * Math.PI;
  if (d < 9) return 1.74 * Math.PI;
  if (d < 24) return lerp(1.74, 1.0, (d - 9) / 15) * Math.PI;
  if (d < 45) return lerp(1.0, 0.56, (d - 24) / 21) * Math.PI;
  return 0.56 * Math.PI;
}
/** 0..1 how much of a barrel the column is (1 = the lip is over you). */
export const barrelK = (d: number) => clamp((spanAt(d) - 1.3 * Math.PI) / (0.4 * Math.PI));
/** 0..1 the wave's push: strongest in the pocket by the curl, fading out on the shoulder. */
export const pocketK = (d: number) => (d < 0 ? 1 : Math.exp(-d / 20));
/** 0..1 how hard the wave drives you forward at d m ahead of the curl: a sweet spot in the pocket about 7 m ahead, where the
 *  face is steepest just in front of the falling lip; it fades fast further out on the shoulder (a little push is left there)
 *  and right under the lip as it lands. Ride the sweet spot and the wave carries you; drift out of it and it lets you go. */
export const pushK = (d: number) => {
  if (d < 0) return Math.max(0, 0.6 * (1 + d / 2));
  return Math.max(Math.exp(-(((d - 7) / 9) ** 2)) * (d < 7 ? 0.6 + 0.4 * d / 7 : 1), 0.16 * Math.exp(-d / 40));
};
/** Arc length (m) from the trough to the top of the rideable face (the vertical wall). */
export const sTop = (R: number) => R * Math.PI / 2;

/** A point on the inside profile at angle a (rad, from -pi/2 at the trough going round to -pi/2 - span), radius R.
 *  Up to the top of the wave the face is a circle; past the top the lip throws out, opening away from the axis like a
 *  thrown sheet, so it lands out in the flats in front of the trough and leaves an open oval mouth under it. Returns [z, y]. */
export function profilePoint(a: number, R: number, span: number): [number, number] {
  const past = clamp((-1.5 * Math.PI - a) / (0.5 * Math.PI), 0, 1.2);
  const r = R * (1 + 0.32 * past ** 1.3);
  void span;
  return [r * Math.cos(a), R + r * Math.sin(a)];
}

// ---- the shore: a shorebreak, so the beach is right there ----
// The cross-shore line is one coordinate s (m): s > 0 up the wave's face from the trough, s < 0 out over the flat water in front
// of it toward the beach (z = -s), the waterline at s = -SHORE, then the beach rising up to where the run starts.
export const SHORE = 12;          // m from the trough to the waterline: the flat water the board skims across to reach the wave
export const SHEET = 3;           // m of wet sand above the waterline with a thin sheet of water over it (the swash)
export const BEACH_SLOPE = 0.09;  // the beach rises about 5 degrees
/** Height of the ground / water surface at distance z toward the shore (z > 0). */
export const shoreY = (z: number) => (z <= SHORE ? 0 : (z - SHORE) * BEACH_SLOPE);
/** What is under the board at s: 'face' (the wave), 'water' (the flats), 'sheet' (wet sand, a skin of water), 'sand' (dry beach). */
export function surfaceAt(s: number): 'face' | 'water' | 'sheet' | 'sand' {
  if (s >= 0) return 'face';
  if (-s <= SHORE) return 'water';
  if (-s <= SHORE + SHEET) return 'sheet';
  return 'sand';
}

/** The rider's spot at arc s (m): [z, y], the surface normal [nz, ny] (on the face: toward the barrel's axis) and the tangent
 *  toward +s [tz, ty], plus dy/ds (the slope gravity pulls along). The lower face is a circle of radius R, so this is exact there;
 *  s < 0 is the flat water and the beach in front of the wave. */
export function facePoint(s: number, R: number) {
  if (s < 0) {
    const z = -s, slope = z > SHORE ? BEACH_SLOPE : 0, n = Math.hypot(1, slope);
    return { z, y: shoreY(z), nz: slope / n, ny: 1 / n, tz: -1 / n, ty: -slope / n, incline: 0, dyds: -slope };
  }
  const a = -Math.PI / 2 - s / R;
  const c = Math.cos(a), sn = Math.sin(a);
  return { z: R * c, y: R + R * sn, nz: -c, ny: -sn, tz: sn, ty: -c, incline: s / R, dyds: Math.sin(s / R) };
}
