// Greybox glide model. Pure and deterministic. Intentionally has inertia (Steep's weakness was weightlessness).
export interface Flight {
  x: number; y: number; z: number;
  vx: number; vy: number; vz: number;
  yaw: number; pitch: number; roll: number;
  grounded: boolean; // true while carving on a surface (see carve.ts)
}

export const G = 9.8;
export const LIFT = 0.0035;  // lift per speed^2 (equilibrium ~53 units/s)
export const DRAG = 0.0008;  // drag per speed^2
export const MIN_SPEED = 6;
export const MAX_SPEED = 220;
export const CEILING = 3500; // soft ceiling just above the summit

export function newFlight(): Flight {
  return { x: 0, y: 400, z: 0, vx: 0, vy: 0, vz: -30, yaw: 0, pitch: -0.15, roll: 0, grounded: false };
}

/** pitchIn, rollIn in -1..1; positive pitchIn = nose up. */
export function stepFlight(f: Flight, pitchIn: number, rollIn: number, flare: boolean, dt: number): void {
  // Attitude eases toward input with lag (inertia).
  const targetPitch = -0.15 + pitchIn * 0.6 + (flare ? 0.4 : 0);
  const targetRoll = rollIn * 1.0;
  f.pitch += (targetPitch - f.pitch) * Math.min(1, 2.2 * dt);
  f.roll += (targetRoll - f.roll) * Math.min(1, 4.5 * dt);
  f.yaw += -Math.sin(f.roll) * 2.6 * dt;

  const speed = Math.hypot(f.vx, f.vy, f.vz) || 1e-6;
  // Body-forward vector from yaw/pitch.
  const fx = -Math.sin(f.yaw) * Math.cos(f.pitch);
  const fy = Math.sin(f.pitch);
  const fz = -Math.cos(f.yaw) * Math.cos(f.pitch);

  const lift = Math.min(LIFT * speed * speed * (1 + f.pitch), G * 0.75); // capped: gliding always sinks a little, never balloons
  const drag = DRAG * speed * speed * (flare ? 4 : 1);

  // Lift acts up; drag opposes velocity; thrust is gravity along the glide via forward projection.
  f.vy += (lift * Math.cos(f.roll) - G) * dt;
  f.vx += (fx * G * 1.0 - (f.vx / speed) * drag) * dt;
  f.vz += (fz * G * 1.0 - (f.vz / speed) * drag) * dt;
  f.vy += (-(f.vy / speed) * drag) * dt;

  // Direct vertical control: nose up climbs by trading speed for height, nose down dives and gains speed.
  const hs = Math.hypot(f.vx, f.vz) || 1e-6;
  if (pitchIn > 0) {
    f.vy += pitchIn * 20 * dt;
    const k = 1 - Math.min(0.5, pitchIn * 0.35 * dt * (1 + hs / 40));
    f.vx *= k; f.vz *= k;
  } else if (pitchIn < 0) {
    f.vy += pitchIn * 14 * dt;
    f.vx += (f.vx / hs) * -pitchIn * 8 * dt; f.vz += (f.vz / hs) * -pitchIn * 8 * dt;
  }
  if (f.y > CEILING && f.vy > 0) f.vy *= 0.9;

  const sp = speedOf(f);
  if (sp > MAX_SPEED) { const k = MAX_SPEED / sp; f.vx *= k; f.vy *= k; f.vz *= k; }
  f.x += f.vx * dt; f.y += f.vy * dt; f.z += f.vz * dt;
}

export function speedOf(f: Flight): number { return Math.hypot(f.vx, f.vy, f.vz); }
