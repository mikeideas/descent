// Body motion: the procedural "mocap" that moves the skater through a trick. Pure (no three.js), driven by the sim each step.
// The beats, after how skaters move in ollie video and the kinematics studies (docs/SKATE-PHYSICS.md):
//   wind-up   setting up: hips sink, back rounds over the toes, arms drop and come back, eyes on the board
//   pop       a sharp extension: legs straighten and hips rise, arms swing up and forward (the board snaps first)
//   tuck      0.1 s later the knees pull up toward the chest (the board rises with the feet), arms go out for balance
//   spot      in the last 0.18 s before touchdown the legs reach down to meet the ground, head comes up to the landing
//   absorb    landing: the knees take the impact (a damped spring, harder landings sink deeper), arms drop, back folds
//   recover   back to the riding stance in about 0.4 s
// Hips are a spring-damper so every move has weight: overshoot on the pop, a little bounce out of a landing.
import type { Skater } from './sim';

export interface Motion {
  crouch: number; crouchV: number;    // hips below riding height (m) and its speed: the spring
  tuck: number;                        // knees up in the air: board lifted toward the hips (m)
  spine: number;                       // forward bend of the back (rad)
  head: number;                        // head pitch down (rad, + = looking down at the board)
  armUp: number;                       // 0..1 arms swung up and forward (the pop)
  armOut: number;                      // 0..1 arms out to the sides (balance)
  armBack: number;                     // 0..1 arms drawn back (wind-up, landing)
  sway: number; swayV: number;         // side-to-side balance sway of the arms (rad), springy
  twist: number;                       // upper-body twist leading a spin (rad, + = frontside)
  impact: number;                      // 0..1 last landing's force, decays
  popT: number;                        // time since the pop (s), large when not popping
  wobble: number; wobbleV: number;     // board wobble after a sketchy landing (rad)
}

export const newMotion = (): Motion => ({
  crouch: 0.04, crouchV: 0, tuck: 0, spine: 0.15, head: 0.1, armUp: 0, armOut: 0, armBack: 0, sway: 0, swayV: 0,
  twist: 0, impact: 0, popT: 9, wobble: 0, wobbleV: 0,
});

const K = 260, DAMP = 2 * 0.55 * Math.sqrt(K);     // hip spring: stiff, slightly under-damped (a small bounce)
const ease = (cur: number, want: number, rate: number, dt: number) => cur + (want - cur) * Math.min(1, rate * dt);

/** Seconds until the board reaches the ground (in the air), from height and vertical speed. */
export function timeToGround(y: number, vy: number, g = 9.81): number {
  const d = vy * vy + 2 * g * y; return d < 0 ? 0 : (vy + Math.sqrt(d)) / g;
}

export type MotionEvent = { kind: 'pop'; power: number } | { kind: 'land'; vy: number; sketch: number } | { kind: 'bail' };

/** Advance one step. */
export function stepMotion(m: Motion, s: Skater, ev: MotionEvent[], dt: number) {
  const t = s.tricks, air = !s.grounded;
  m.popT += dt;
  for (const e of ev) {
    if (e.kind === 'pop') { m.popT = 0; m.crouchV -= 2.6 + 1.2 * e.power; }                         // the extension: hips shoot up
    if (e.kind === 'land') {
      m.impact = Math.min(1, Math.abs(e.vy) / 4.5);
      m.crouchV += 0.55 + Math.abs(e.vy) * 0.42;                                                     // knees take it
      m.wobbleV += e.sketch * 9 * (Math.random() < 0.5 ? -1 : 1);
    }
    if (e.kind === 'bail') { m.crouchV += 1.5; m.impact = 1; }
  }
  // ---- what the hips want ----
  let want = 0.04 + Math.abs(s.lean) * 0.3;                         // riding: knees soft, lower in a hard carve
  if (s.pushT > 0) want = 0.07 + 0.05 * Math.sin(Math.PI * (1 - s.pushT / 0.62));   // the standing leg bends as the other kicks
  if (s.braking) want = 0.09;
  if (s.manual) want = 0.07;
  if (s.slideK > 0.2) want = 0.14 * s.slideK;
  if (t.phase === 'setup') want = 0.2 + 0.13 * t.strength;          // wind-up: deeper for a high pop
  if (air) {
    // tuck after the extension, legs reach for the ground just before touchdown
    const ttg = timeToGround(s.y, s.vy);
    const tuckWant = m.popT < 0.08 ? 0 : ttg < 0.18 ? 0.06 + 0.14 * (ttg / 0.18) : 0.16 + 0.1 * Math.min(1, s.y / 0.5);
    m.tuck = ease(m.tuck, t.caught || m.popT > 0.1 ? tuckWant : Math.max(tuckWant, 0.12), m.popT < 0.15 ? 18 : 10, dt);
    want = m.popT < 0.1 ? -0.03 : 0.1;                              // extended at the pop, then a seated air position
  } else m.tuck = ease(m.tuck, 0, 22, dt);
  if (s.bailT > 0) want = 0.32;
  // ---- spring ----
  m.crouchV += (K * (want - m.crouch) - DAMP * m.crouchV) * dt;
  m.crouch += m.crouchV * dt;
  m.crouch = Math.max(-0.06, Math.min(0.42, m.crouch));
  m.impact *= Math.max(0, 1 - 2.5 * dt);
  // ---- upper body ----
  const setup = t.phase === 'setup';
  const cr = Math.max(0, m.crouch) / 0.3;
  m.spine = ease(m.spine, 0.12 + 0.35 * cr + (setup ? 0.15 : 0) - (m.popT < 0.12 ? 0.07 : 0) + (air ? 0.12 : 0), setup ? 10 : 7, dt);
  m.head = ease(m.head, setup || (air && !t.caught) ? 0.35 : air ? 0.05 : 0.12 + 0.1 * m.impact, 6, dt);
  const popping = m.popT < 0.18;
  m.armUp = ease(m.armUp, popping ? 1 : 0, popping ? 16 : 5, dt);
  m.armOut = ease(m.armOut, air ? 1 : s.slideK > 0.2 ? 0.7 : Math.min(0.5, Math.abs(s.lean) * 2.5) + m.impact * 0.4, air ? 7 : 4, dt);
  m.armBack = ease(m.armBack, setup ? 0.8 * (0.5 + 0.5 * t.strength) : m.impact * 0.6, setup ? 8 : 5, dt);
  // arms sway against turns and wobbles, like a real balance reaction (a light spring)
  const swayWant = -s.lean * 1.6 + m.wobble * 1.5 + (air ? Math.sin(m.popT * 7) * 0.08 : 0);
  m.swayV += (60 * (swayWant - m.sway) - 7 * m.swayV) * dt; m.sway += m.swayV * dt;
  // shoulders lead the body spin (and wind up against it while crouched for a spin)
  m.twist = ease(m.twist, air ? t.spinVel * 0.09 : setup ? -t.windUp * 0.5 : 0, 6, dt);
  // board wobble after a sketchy landing: a quickly damped spring
  m.wobbleV += (-180 * m.wobble - 9 * m.wobbleV) * dt; m.wobble += m.wobbleV * dt;
}
