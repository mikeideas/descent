// Wingsuit glide model. Pure and deterministic. A point mass with real lift and drag:
// the stick sets the angle of attack, lift grows with it until stall, drag grows with lift squared,
// so pulling up trades speed for height (a flare) and diving trades height for speed.
// Numbers follow published wingsuit studies: best L/D about 2.5 to 3 at roughly 8 to 10 degrees,
// stall between about 27 and 47 degrees, drag rising sharply toward stall (see docs/CONTROLS-RESEARCH.md).
export interface Flight {
  x: number; y: number; z: number;
  vx: number; vy: number; vz: number;
  yaw: number; pitch: number; roll: number;
  alpha: number;     // angle of attack in radians (lagged toward the stick)
  air: number;       // seconds since leaving the surface
  grounded: boolean; // true while carving on a surface (see carve.ts)
}

export const G = 9.8;
export const MIN_SPEED = 6;
export const MAX_SPEED = 220;
export const CEILING = 8500;      // soft ceiling just above the summit
const GF = G * 1.6;               // arcade gravity: dives gain speed faster than real life
const Q = 0.0016 * 1.6;           // scaled with GF so cruise stays near 110 units/s at trim
const DEG = Math.PI / 180;
const ALPHA_TRIM = 3.5 * DEG;     // neutral stick: a steep, fast glide that follows the mountain (best glide is a pull away, near 8 degrees)
const ALPHA_STALL = 32 * DEG;

export function newFlight(): Flight {
  return { x: 0, y: 400, z: 0, vx: 0, vy: 0, vz: -30, yaw: 0, pitch: -0.15, roll: 0, alpha: ALPHA_TRIM, air: 0, grounded: false };
}

/** Lift coefficient: linear in angle of attack up to stall, then it falls away. */
export function liftCoef(a: number): number {
  const slope = 0.06 / DEG; // per radian
  const peak = slope * ALPHA_STALL;
  if (a <= ALPHA_STALL) return slope * a;
  const t = Math.min(1, (a - ALPHA_STALL) / (12 * DEG));
  return peak * (1 - 0.5 * t * t * (3 - 2 * t));
}
/** Drag coefficient: profile drag, induced drag with lift squared, plus flat-plate drag at high angles. */
export function dragCoef(a: number): number {
  const cl = liftCoef(a), s = Math.sin(a);
  return 0.12 + 0.10 * cl * cl + 0.6 * s * s;
}

/** pitchIn, rollIn in -1..1; positive pitchIn = pull up (nose up). */
/** wings=false is the unwinged fall after a jump or lip: no lift, little drag, weak steering. */
export function stepFlight(f: Flight, pitchIn: number, rollIn: number, flare: boolean, dt: number, wings = true): void {
  // Stick sets angle of attack: neutral = trim, pull = toward stall, push = unloaded dive.
  let aT = pitchIn >= 0 ? ALPHA_TRIM + pitchIn * (27 * DEG - ALPHA_TRIM) : ALPHA_TRIM + pitchIn * 10 * DEG;
  if (flare) aT = Math.max(aT, ALPHA_STALL - 2 * DEG);
  // Near stall speed the wing unloads and the nose drops, so a long pull-up never turns into a hover.
  const sp0 = Math.hypot(f.vx, f.vy, f.vz);
  const w = Math.min(1, Math.max(0, (sp0 - 45) / 30)); const ease = w * w * (3 - 2 * w);
  aT = ALPHA_TRIM + (aT - ALPHA_TRIM) * (aT > ALPHA_TRIM ? ease : 1);
  f.alpha += (aT - f.alpha) * Math.min(1, 3.5 * dt);

  f.air += dt;
  const targetRoll = rollIn * 1.0;
  f.roll += (targetRoll - f.roll) * Math.min(1, 4.5 * dt);
  const dyaw = -Math.sin(f.roll) * (wings ? 1.3 : 0.55) * dt;
  f.yaw += dyaw;
  // Arcade turn: the velocity swings with the heading; a hard bank costs a little speed.
  const c = Math.cos(dyaw), s = Math.sin(dyaw);
  const nvx = f.vx * c + f.vz * s, nvz = -f.vx * s + f.vz * c;
  const keep = 1 - 0.12 * Math.abs(dyaw) * 60 * dt;
  f.vx = nvx * keep; f.vz = nvz * keep;

  const speed = Math.max(1e-3, Math.hypot(f.vx, f.vy, f.vz));
  const ux = f.vx / speed, uy = f.vy / speed, uz = f.vz / speed;
  // Lift acts perpendicular to the flight path, in the vertical plane, reduced by bank.
  const hn = Math.sqrt(Math.max(1e-6, 1 - uy * uy));
  const nx = -uy * ux / hn, ny = hn, nz = -uy * uz / hn;
  const q = Q * speed * speed;
  const aL = wings ? q * liftCoef(f.alpha) * Math.cos(f.roll) : 0;
  const aD = q * (wings ? dragCoef(f.alpha) * (flare ? 1.5 : 1) : 0.3);

  f.vx += (nx * aL - ux * aD) * dt;
  f.vy += (ny * aL - uy * aD - GF) * dt;
  f.vz += (nz * aL - uz * aD) * dt;

  if (f.y > CEILING && f.vy > 0) f.vy *= 0.9;
  const sp = speedOf(f);
  if (sp > MAX_SPEED) { const k = MAX_SPEED / sp; f.vx *= k; f.vy *= k; f.vz *= k; }
  f.x += f.vx * dt; f.y += f.vy * dt; f.z += f.vz * dt;

  // Body pitch for the camera and figure: flight path angle plus angle of attack, lagged.
  const gamma = Math.atan2(f.vy, Math.hypot(f.vx, f.vz));
  const bodyPitch = Math.max(-1.2, Math.min(0.9, gamma + f.alpha));
  f.pitch += (bodyPitch - f.pitch) * Math.min(1, 6 * dt);
}

export function speedOf(f: Flight): number { return Math.hypot(f.vx, f.vy, f.vz); }
