// Surface carving: the same body as flight, in contact with terrain. Pure and deterministic.
// Gravity along the slope accelerates; steering turns the heading; the rider follows the ground and lifts off
// when the surface falls away faster than gravity can follow (a lip). Landing hands back to carving.
import { G, MAX_SPEED, type Flight } from './flight';

export type Height = (x: number, z: number) => number;
export const RIDE_HEIGHT = 1.2;

const slopeAlong = (h: Height, x: number, z: number, dx: number, dz: number) => {
  const e = 2;
  return (h(x + dx * e, z + dz * e) - h(x - dx * e, z - dz * e)) / (2 * e);
};

export function speedGround(f: Flight): number { return Math.hypot(f.vx, f.vz); }

/** Rider is on the surface. rollIn: +1 turns right. brake: flare held. */
/** tuck lowers drag (faster); brake adds heavy drag. */
export type Flow = (x: number, z: number) => [number, number];

export function stepCarve(f: Flight, rollIn: number, brake: boolean, dt: number, h: Height, tuck = false, flow?: Flow): void {
  let s = speedGround(f);
  const dx = -Math.sin(f.yaw), dz = -Math.cos(f.yaw);
  const sa = slopeAlong(h, f.x, f.z, dx, dz);          // rise per unit run along heading
  const along = -sa / Math.sqrt(1 + sa * sa);          // sin of downhill angle: positive when heading downhill
  const drag = (0.0003 * s * s + 0.3) * (tuck ? 0.45 : 1) + (brake ? 9 : 0);
  let push = 0;
  if (flow) {
    // Moving water pulls the rider with it: speed gains the flow along the heading (faster than the water is free, slower is dragged up to it),
    // and the heading is turned gently toward the current.
    const [wx, wz] = flow(f.x, f.z), ws = Math.hypot(wx, wz);
    if (ws > 0.5) {
      push = Math.max(-6, Math.min(14, 0.35 * (wx * dx + wz * dz)));
      const cross = dx * (wz / ws) - dz * (wx / ws);   // + when the current lies to the rider's right
      f.yaw -= cross * Math.min(1, ws / 20) * 0.9 * dt;
    }
  }
  s = Math.min(MAX_SPEED, Math.max(3, s + (G * along - drag + push) * dt));
  f.yaw += -rollIn * 3.2 * Math.min(1.2, Math.max(0.5, s / 25)) * dt;
  f.roll += (rollIn * 0.8 - f.roll) * Math.min(1, 6 * dt);
  f.pitch += (Math.atan(sa) - f.pitch) * Math.min(1, 8 * dt); // nose follows the ground

  const nx = -Math.sin(f.yaw), nz = -Math.cos(f.yaw);
  const x = f.x + nx * s * dt, z = f.z + nz * s * dt;
  const ground = h(x, z) + RIDE_HEIGHT;
  const vyGround = (ground - f.y) / dt;
  f.x = x; f.z = z; f.vx = nx * s; f.vz = nz * s;
  // Lift off only at a real lip: look 0.25 s ahead, and leave only if free fall would clear the surface there by over 4 m.
  // Small bumps and ridge noise no longer throw the rider into the air.
  const LA = 0.25, gAhead = h(f.x + nx * s * LA, f.z + nz * s * LA) + RIDE_HEIGHT;
  const gap = f.y + f.vy * LA - 0.5 * G * 1.6 * LA * LA - gAhead;
  if (s > 12 && vyGround < f.vy - G * dt * 1.7 && gap > 4) {
    // The surface fell away faster than free fall: lift off, keep the old vertical velocity.
    f.grounded = false; f.air = 0;
    f.y += f.vy * dt;
  } else {
    f.y = ground; f.vy = vyGround;
  }
}

/** Put the rider on the surface with the surface's own vertical velocity (use at spawn and on landing). */
export function attach(f: Flight, h: Height): void {
  const s = speedGround(f);
  const dx = s > 0 ? f.vx / s : 0, dz = s > 0 ? f.vz / s : -1;
  f.y = h(f.x, f.z) + RIDE_HEIGHT;
  f.vy = slopeAlong(h, f.x, f.z, dx, dz) * s;
  f.grounded = true; f.air = 0;
}

/** Jump from the surface. */
export function jump(f: Flight, power = 9): void { f.grounded = false; f.air = 0; f.vy = Math.max(f.vy, 0) + power; }

/** Call after a flight step: lands if at or below the surface. Returns true when it landed. */
export function tryLand(f: Flight, h: Height): boolean {
  const ground = h(f.x, f.z) + RIDE_HEIGHT;
  if (f.y > ground + 0.05 || f.vy > 4 || f.air < 0.1) return false; // touchdown: reached the surface, after at least a moment in the air (stops lift-off and landing flicker)
  const sh = Math.hypot(f.vx, f.vz);
  f.yaw = Math.atan2(-f.vx, -f.vz);
  // Keep the speed along the slope: the part of the velocity that runs with the surface carries over, only the part into it is lost.
  const dx = sh > 1e-6 ? f.vx / sh : 0, dz = sh > 1e-6 ? f.vz / sh : -1;
  const sa = slopeAlong(h, f.x, f.z, dx, dz);
  const k = 1 / Math.sqrt(1 + sa * sa);
  const vt = (f.vx * dx + f.vz * dz + f.vy * sa) * k;  // speed along the surface tangent
  const s = Math.max(sh * 0.6, vt * k);                // horizontal share of that speed (no loss, so quick lift and land cycles cannot bleed speed)
  f.vx = dx * s; f.vz = dz * s;
  attach(f, h);
  return true;
}

/** Extra pull while airborne without wings: stronger the higher above the surface, so a hop is a hop even on a steep slope
 *  (where the ground falls away faster than free fall and the rider would otherwise float for seconds). */
export function fallAssist(f: Flight, h: Height, dt: number): void {
  const clear = Math.max(0, f.y - (h(f.x, f.z) + RIDE_HEIGHT));
  f.vy -= (9 + 5 * clear) * dt;
}
