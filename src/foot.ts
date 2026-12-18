// On foot: the rider steps off the board and runs. Uses the same Flight body (x,y,z = hips) as riding.
// Ideas borrowed from open-source third-person controllers (pmndrs/ecctrl, three-player-controller): acceleration toward a target speed,
// a sprint jump bonus, jump buffering, coyote time, and a slope limit that slows steep climbs.
import type { Flight } from './flight';
import type { Height } from './carve';

export const FOOT = 2.45;            // hips above the ground (the figure is about 4.6 units tall)
export const JOG = 15, SPRINT = 26, BACK = 6, FOOT_G = 34, JUMP_V = 13;
export interface FootState { sp: number; phase: number; coyote: number; buf: number }
export const newFoot = (sp = 0): FootState => ({ sp, phase: 0, coyote: 0, buf: 0 });

export interface FootInput { fwd: number; turn: number; sprint: boolean; jump: boolean }

export function stepFoot(f: Flight, st: FootState, inp: FootInput, dt: number, h: Height): void {
  f.yaw += -inp.turn * 2.3 * dt;
  const dx = -Math.sin(f.yaw), dz = -Math.cos(f.yaw);
  st.buf = inp.jump ? 0.15 : Math.max(0, st.buf - dt);
  const grounded = f.grounded;
  if (grounded) {
    st.coyote = 0.1;
    const rise = (h(f.x + dx * 2, f.z + dz * 2) - h(f.x - dx * 2, f.z - dz * 2)) / 4;   // rise per unit run, uphill positive
    const climb = 1 - Math.max(0, Math.min(1, (rise - 0.45) * 1.3));                     // steep uphill slows to a scramble
    const target = (inp.fwd > 0.05 ? (inp.sprint ? SPRINT : JOG) * inp.fwd : inp.fwd < -0.05 ? BACK * inp.fwd : 0) * (inp.fwd > 0 ? Math.max(0.3, climb) : 1);
    const a = (Math.abs(target) > Math.abs(st.sp) ? 70 : 90) * dt;
    st.sp += Math.max(-a, Math.min(a, target - st.sp));
    f.vx = dx * st.sp; f.vz = dz * st.sp;
  } else {
    st.coyote = Math.max(0, st.coyote - dt);
    // steer the velocity toward the heading a little while airborne
    const s = Math.hypot(f.vx, f.vz), tvx = dx * Math.max(s, 6) * Math.sign(st.sp || 1), tvz = dz * Math.max(s, 6) * Math.sign(st.sp || 1), k = Math.min(1, 2.5 * dt);
    f.vx += (tvx - f.vx) * k; f.vz += (tvz - f.vz) * k; st.sp = Math.hypot(f.vx, f.vz) * Math.sign(st.sp || 1);
  }
  f.x += f.vx * dt; f.z += f.vz * dt;
  const ground = h(f.x, f.z) + FOOT;
  if (f.grounded) {
    if (st.buf > 0) { f.vy = JUMP_V * (inp.sprint && Math.abs(st.sp) > JOG ? 1.2 : 1); f.grounded = false; st.buf = 0; st.coyote = 0; }
    else if (f.y - ground > 1.6) { f.grounded = false; f.vy = 0; }   // walked off a ledge
    else { f.y = ground; f.vy = 0; }
  }
  if (!f.grounded) {
    if (st.coyote > 0 && st.buf > 0) { f.vy = JUMP_V; st.buf = 0; st.coyote = 0; }
    f.vy -= FOOT_G * dt; f.y += f.vy * dt;
    if (f.y <= ground && f.vy <= 0) { f.y = ground; f.vy = 0; f.grounded = true; st.sp *= 0.92; }
  }
  st.phase += Math.abs(st.sp) * dt * 0.42 * (f.grounded ? 1 : 0);
}
