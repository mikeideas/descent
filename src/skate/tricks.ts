// Dual-stick foot trick system: each thumb stick is one foot on the board, the scheme modern skate sims use
// (written from scratch for Descent from a public study of how those games play: docs/TRICK-SYSTEM.md).
// Pure and deterministic: feed it both sticks every step; it returns events and keeps the board's rotation, tweak and the body spin.
// main.ts applies the physics (pop impulse, speed changes); being.ts draws the board and the rider.
//
// Sticks: x right positive, y DOWN positive (screen convention), each -1..1. Stance regular: left stick = nose (front) foot,
// right stick = tail (back) foot. "setup" = how far a stick is pushed toward the end of the board under that foot:
// tail stick DOWN, nose stick UP.
//
// Riding   turn: both sticks the same way sideways, or the triggers (LT / RT, or tilt). One stick alone slides that foot.
//          powerslide: sticks pushed opposite ways sideways (toward or away from each other)
//          manual: tail stick gently down (0.15..0.75); nose manual: nose stick gently up
//          pump: tail stick up or nose stick down, then release (main.ts gives speed on a downslope)
// Setup    tail stick past 0.8 down = ollie setup; nose stick past 0.8 up = nollie setup (or magnitude > 0.8 with setup > 0.325)
//          high pop: while set up, pull the OTHER stick the opposite way (ollie: both sticks down) - strength rises instantly, decays 5/s
//          pre-flick: a flick of the flip stick during setup is kept 0.3 s and used if the pop comes
//          pre-wind: both sticks set up > 0.2 s, flip stick sideways charges a spin that is released at the pop
// Pop      the pop stick snaps back toward centre (letting go of it is the fastest snap)
// Flip     flip stick (the other foot) flicked faster than 8 units/s, angled 15..150 degrees from straight up, within the window
//          (0.12 s after the pop, +0.08 s once a flip is seen). Toward the heel side (screen-left for regular) = kickflip,
//          toe side = heelflip. A fast, straight-sideways flick spins it twice.
// Scoop    the pop stick moving sideways during setup/window: heel side = backside shove-it, toe side = frontside; a big or fast scoop = 360.
// Spin     in the air, both sticks the same way sideways (or the triggers) turn the body up to 7 rad/s.
// Catch    automatic, as in Skater XL: once the window is over and the board has finished its flip and scoop, the feet catch it.
//          Once caught the board
//          settles flat and the sticks tilt it: same way sideways = roll to an edge, both outward = shifty (toes to the line), y = pitch.
// Grab     hold a hand's grab while caught: front hand (left, regular) + nose tweaked up = nosegrab, plain = melon, shifty = mute;
//          back hand (right) + tail tweaked up (nose down) = tailgrab, plain = indy, shifty = stalefish. Both sticks down tweaks the nose up.
// Turn     triggers (or Q / R) spin the body in the air and add to the carve on the ground.
// Land     uncaught, board > ~89 degrees off, or body more than 60 degrees off the line = bail; else the trick is named and scored.

export interface Stick { x: number; y: number }
export interface TrickInput { nose: Stick; tail: Stick; grabL?: boolean; grabR?: boolean; turn?: number }   // grabL = front hand (regular), grabR = back hand; turn = triggers
export type TrickEvent =
  | { kind: 'pop'; power: number; nollie: boolean }
  | { kind: 'land'; name: string; points: number }
  | { kind: 'bail'; why: string }
  | { kind: 'grab'; name: string }
  | { kind: 'manual'; nose: boolean }
  | { kind: 'pump' };

export const SETUP = { IN: 0.8, MAG_IN: 0.8, MAG_SETUP: 0.325, CANCEL: 0.2, POP_SPEED: 5 /* units/s back toward centre */ };
export const HIGH = { GAIN: 1.1, DECAY: 5 };
export const FLICK = { SPEED: 8, MIN_ANG: 15, MAX_ANG: 150, PRE_KEEP: 0.3, WINDOW: 0.12, EXTRA: 0.08, DOUBLE_SPEED: 70 };   // double flips need a really fast, straight flick (phone thumbs flick fast)
export const SCOOP = { MIN: 0.35, BIG: 0.85, FAST: 14 };
export const RATES = { FLIP: 3.0 /* turns/s */, SHUV: 3.4 /* half turns/s */, SPIN_MAX: 7, SPIN_ACC: 22, SPIN_DAMP: 3 };
export const CATCH = { MIN_T: 0.15, CENTRE: 0.35, ALIGN: 35 * Math.PI / 180 };
export const MANUAL = { LO: 0.25, HI: 0.78, HOLD: 0.27 };   // wide band: a thumb on glass cannot hold a fine partial pull

type Phase = 'ride' | 'setup' | 'air';
export interface TrickState {
  phase: Phase; popStick: 'tail' | 'nose'; nollie: boolean;
  setupT: number; doubleT: number; strength: number; windUp: number;
  preFlick: { dir: number; turns: number; speed: number; t: number } | null;
  flipRate: number;   // turns/s of this flip: a faster flick spins it faster (Skater XL: flip speed = stick speed x a multiplier)
  popX0: number; scoopV: number; scoopSweep: number;
  airT: number; window: number; flipSeen: boolean;
  flipTarget: number; flip: number; shuvTarget: number; shuv: number;
  spin: number; spinVel: number;
  caughtL: boolean; caughtR: boolean; caught: boolean;
  tweak: { pitch: number; roll: number; shifty: number };
  grab: string; grabT: number; manual: number; manualHold: number; manualWant: number; pumpArm: boolean; slide: boolean;
  lastSpin: number;   // body spin of the last landing (radians): odd half turns land fakie
  sinceGround: number; // seconds since the board last touched (coyote time: a pop just after a bump still counts)
  last: TrickInput;
}
export const newTricks = (): TrickState => ({
  phase: 'ride', popStick: 'tail', nollie: false, setupT: 0, doubleT: 0, strength: 0, windUp: 0, preFlick: null, flipRate: RATES.FLIP, popX0: 0, scoopV: 0, scoopSweep: 0,
  airT: 0, window: 0, flipSeen: false, flipTarget: 0, flip: 0, shuvTarget: 0, shuv: 0, spin: 0, spinVel: 0,
  caughtL: true, caughtR: true, caught: true, tweak: { pitch: 0, roll: 0, shifty: 0 }, grab: '', grabT: 0, manual: 0, manualHold: 0, manualWant: 0, pumpArm: false, slide: false, lastSpin: 0, sinceGround: 0,
  last: { nose: { x: 0, y: 0 }, tail: { x: 0, y: 0 } },
});

const tailSetup = (s: Stick) => s.y;           // toward the tail end = stick down
const noseSetup = (s: Stick) => -s.y;          // toward the nose end = stick up
const mag = (s: Stick) => Math.hypot(s.x, s.y);

/** A flick of a stick this step: direction -1 (heel side, screen-left) / +1 (toe side), turns 1 or 2; or null. */
export function detectFlick(now: Stick, last: Stick, dt: number): { dir: number; turns: number; speed: number } | null {
  const vx = (now.x - last.x) / dt, vy = (now.y - last.y) / dt, speed = Math.hypot(vx, vy);
  if (speed < FLICK.SPEED || mag(now) < 0.3 || mag(now) <= mag(last)) return null;           // fast, outside the deadzone, moving outward
  const ang = Math.atan2(Math.abs(now.x), -now.y) * 180 / Math.PI;                              // 0 = straight up, 180 = straight down
  if (ang < FLICK.MIN_ANG || ang > FLICK.MAX_ANG || Math.abs(now.x) < 0.2) return null;
  const straight = ang > 65 && ang < 115;
  return { dir: Math.sign(now.x), turns: straight && speed > FLICK.DOUBLE_SPEED ? 2 : 1, speed };
}

/** Flip speed from flick speed (stick units/s): a lazy flick floats a slow flip, a sharp one snaps it. */
export const flipRateOf = (speed: number) => Math.max(2.4, Math.min(3.6, 2.4 + 0.03 * (speed - 8)));   // real kickflip: 3-4 rev/s

/** Name of a trick: flip turns (+kickflip / -heelflip), shuv half turns (+backside / -frontside), body spin (radians, + frontside). */
export function trickName(flip: number, shuv: number, spin: number, nollie: boolean, grab: string): string {
  const f = Math.round(flip), s = Math.round(shuv), half = Math.round(Math.abs(spin) / Math.PI);
  const af = Math.abs(f), as = Math.abs(s), n = af === 2 ? 'Double ' : af === 3 ? 'Triple ' : '';
  let base: string;
  if (af && !as) base = n + (f > 0 ? 'Kickflip' : 'Heelflip');
  else if (af) {
    if (f > 0 && s === 1) base = n + 'Varial Kickflip';
    else if (f > 0 && s === 2) base = n + '360 Flip';
    else if (f > 0 && s === -1) base = n + 'Hardflip';
    else if (f < 0 && s === -1) base = n + 'Varial Heelflip';
    else if (f < 0 && s === -2) base = n + 'Laser Flip';
    else if (f < 0 && s === 1) base = n + 'Inward Heelflip';
    else base = n + (f > 0 ? 'Kickflip' : 'Heelflip') + ` ${as * 180} ${s > 0 ? 'BS' : 'FS'} Shuv`;
  } else if (as) base = (as === 2 ? '360 ' : '') + (s > 0 ? 'Pop Shove-it' : 'FS Pop Shove-it');
  else base = 'Ollie';
  if (nollie) base = base === 'Ollie' ? 'Nollie' : 'Nollie ' + base;
  if (half) base = `${spin > 0 ? 'FS' : 'BS'} ${half * 180} ` + base;
  if (grab) base += (base === 'Ollie' ? '' : ' +') + ` ${grab}`;
  return base.replace(/^Ollie (\w)/, '$1');
}

/** Base score of a clean trick. */
export function trickPoints(st: TrickState): number {
  return Math.round(100 + 150 * Math.abs(Math.round(st.flipTarget)) + 100 * Math.abs(Math.round(st.shuvTarget)) +
    120 * Math.round(Math.abs(st.spin) / Math.PI) + (st.grab ? 80 + 140 * st.grabT : 0) + (st.nollie ? 60 : 0));
}

/** Advance one step. grounded: the board is on the surface this step. */
export function stepTricks(st: TrickState, inp: TrickInput, grounded: boolean, dt: number): TrickEvent[] {
  const ev: TrickEvent[] = [];
  const { nose, tail } = inp, last = st.last;
  const ts = tailSetup(tail), ns = noseSetup(nose);
  st.sinceGround = grounded ? 0 : st.sinceGround + dt;
  const canPop = st.sinceGround < 0.15;   // on the ground, or left it a moment ago (the hills throw you constantly)

  if (st.phase === 'ride') {
    st.slide = Math.sign(nose.x) === -Math.sign(tail.x) && Math.abs(nose.x) > 0.3 && Math.abs(tail.x) > 0.3;   // sticks toward / away from each other
    // setup?
    const tailIn = ts > SETUP.IN || (mag(tail) > SETUP.MAG_IN && ts > SETUP.MAG_SETUP);
    const noseIn = ns > SETUP.IN || (mag(nose) > SETUP.MAG_IN && ns > SETUP.MAG_SETUP);
    if (canPop && (tailIn || noseIn) && !st.slide) {
      st.phase = 'setup'; st.popStick = tailIn ? 'tail' : 'nose'; st.setupT = 0; st.doubleT = 0; st.strength = 0; st.windUp = 0;
      st.popX0 = (tailIn ? tail : nose).x; st.scoopSweep = 0; st.manual = 0;
    } else {
      // manuals: a gentle hold below the setup band
      const m = grounded && ts > MANUAL.LO && ts < MANUAL.HI && Math.abs(ns) < 0.2 ? 1 : grounded && ns > MANUAL.LO && ns < MANUAL.HI && Math.abs(ts) < 0.2 ? -1 : 0;
      // Skater XL: a manual starts only after the stick has been held in the band for 16 frames (0.27 s), so passing through it
      // on the way to a pop does not tip the board
      st.manualHold = m && m === st.manualWant ? st.manualHold + dt : 0; st.manualWant = m;
      const on = m && (st.manual === m || st.manualHold >= MANUAL.HOLD) ? m : 0;
      if (on !== st.manual) { st.manual = on; if (on) ev.push({ kind: 'manual', nose: on < 0 }); }
      // pump: tail stick up or nose stick down, then released
      if (tail.y < -0.5 || nose.y > 0.5) st.pumpArm = true;
      else if (st.pumpArm && mag(tail) < 0.2 && mag(nose) < 0.2) { st.pumpArm = false; if (grounded) ev.push({ kind: 'pump' }); }
    }
  }

  if (st.phase === 'setup') {
    st.setupT += dt;
    const popS = st.popStick === 'tail' ? tail : nose, otherS = st.popStick === 'tail' ? nose : tail;
    const popLast = st.popStick === 'tail' ? last.tail : last.nose, otherLast = st.popStick === 'tail' ? last.nose : last.tail;
    const setupNow = st.popStick === 'tail' ? ts : ns, setupLast = st.popStick === 'tail' ? tailSetup(last.tail) : noseSetup(last.nose);
    // high pop: the other stick pulled the opposite way (ollie: nose stick down; nollie: tail stick up)
    const opp = st.popStick === 'tail' ? Math.max(0, nose.y) : Math.max(0, -tail.y);
    st.strength = Math.max(st.strength - HIGH.DECAY * dt, Math.min(1, HIGH.GAIN * opp));
    // pre-wind: both sticks set up, then the flip stick's sideways offset charges a spin
    const otherSetup = st.popStick === 'tail' ? noseSetup(otherS) : tailSetup(otherS);
    if (otherSetup > 0.6 || opp > 0.6) { st.doubleT += dt; if (st.doubleT > 0.2) st.windUp = Math.max(-1, Math.min(1, st.windUp + otherS.x * dt * 2.5)); } else st.doubleT = 0;
    // pre-flick on the flip stick
    const f = detectFlick(otherS, otherLast, dt);
    if (f) st.preFlick = { ...f, t: 0 };
    if (st.preFlick) { st.preFlick.t += dt; if (st.preFlick.t > FLICK.PRE_KEEP) st.preFlick = null; }
    st.scoopV = (popS.x - popLast.x) / dt;
    if (mag(popS) > 0.3 && Math.abs(popS.x - st.popX0) > Math.abs(st.scoopSweep)) st.scoopSweep = popS.x - st.popX0;   // furthest sideways travel of the pop foot
    // pop: the pop stick snaps back toward centre
    const back = (setupLast - setupNow) / dt;
    if (setupNow < SETUP.CANCEL + 0.25 && back > SETUP.POP_SPEED && (canPop || st.setupT < 0.6)) {
      st.phase = 'air'; st.nollie = st.popStick === 'nose'; st.airT = 0; st.window = FLICK.WINDOW; st.flipSeen = false;
      st.flip = st.flipTarget = 0; st.shuv = st.shuvTarget = 0; st.spin = 0; st.spinVel = st.windUp * RATES.SPIN_MAX;
      st.caughtL = st.caughtR = st.caught = false; st.grab = ''; st.grabT = 0; st.tweak = { pitch: 0, roll: 0, shifty: 0 };
      if (st.preFlick) { st.flipRate = flipRateOf(st.preFlick.speed); st.flipTarget = -st.preFlick.dir * st.preFlick.turns; st.flipSeen = true; st.window += FLICK.EXTRA; st.preFlick = null; }
      const sweep = st.scoopSweep;                                                     // scoop during the setup
      if (Math.abs(sweep) > SCOOP.MIN) st.shuvTarget = -Math.sign(sweep) * (Math.abs(sweep) > SCOOP.BIG ? 2 : 1);
      st.popX0 = 0;
      ev.push({ kind: 'pop', power: st.strength, nollie: st.nollie });
    } else if (setupNow < SETUP.CANCEL) st.phase = 'ride';                           // eased back without a snap: no pop
  } else if (st.phase === 'air') {
    st.airT += dt;
    const flipS = st.nollie ? tail : nose, flipLast = st.nollie ? last.tail : last.nose;
    const popS = st.nollie ? nose : tail;
    if (st.airT < st.window) {
      if (!st.flipSeen) { const f = detectFlick(flipS, flipLast, dt); if (f) { st.flipRate = flipRateOf(f.speed); st.flipTarget = -f.dir * f.turns; st.flipSeen = true; st.window += FLICK.EXTRA; } }
      const sweep = popS.x;                                                            // a late scoop in the window
      if (st.shuvTarget === 0 && Math.abs(sweep) > SCOOP.MIN && mag(popS) > 0.3) st.shuvTarget = -Math.sign(sweep) * (Math.abs(sweep) > SCOOP.BIG ? 2 : 1);
    }
    // board rotations run toward their targets
    st.flip += Math.sign(st.flipTarget - st.flip) * Math.min(Math.abs(st.flipTarget - st.flip), st.flipRate * dt);
    st.shuv += Math.sign(st.shuvTarget - st.shuv) * Math.min(Math.abs(st.shuvTarget - st.shuv), RATES.SHUV * dt);
    // body spin: both sticks the same way sideways
    const sp = spinInput(inp);   // Skater XL: the triggers spin the body; the sticks stay on the feet
    if (sp) st.spinVel += (sp * RATES.SPIN_MAX - st.spinVel) * Math.min(1, RATES.SPIN_ACC * dt / RATES.SPIN_MAX);
    else st.spinVel *= Math.max(0, 1 - RATES.SPIN_DAMP * dt);
    st.spin += st.spinVel * dt;
    // catch (Skater XL default): once the flick window is over and the board has finished its flip and scoop, the feet catch it.
    if (!st.caught && st.airT > Math.max(st.window, CATCH.MIN_T)) {
      const flipOff = Math.abs(st.flip - Math.round(st.flip)) * Math.PI * 2, shuvOff = Math.abs(st.shuv - Math.round(st.shuv)) * Math.PI;
      if (st.flip === st.flipTarget && st.shuv === st.shuvTarget && flipOff + shuvOff < 1e-6) st.caught = st.caughtL = st.caughtR = true;
    }
    if (st.caught) {
      // the board settles flat on the feet, and the sticks tweak it
      st.flip += (Math.round(st.flip) - st.flip) * Math.min(1, 14 * dt); st.shuv += (Math.round(st.shuv) - st.shuv) * Math.min(1, 14 * dt);
      const k = Math.min(1, 10 * dt);
      st.tweak.pitch += ((nose.y + tail.y) * 0.35 - st.tweak.pitch) * k;                  // both sticks down = nose up (radians)
      st.tweak.roll += (sp ? 0 : (nose.x + tail.x) * 0.22 - st.tweak.roll) * k;          // one stick sideways rolls the board (both = spin)
      st.tweak.shifty += ((tail.x - nose.x) * 0.45 - st.tweak.shifty) * k;               // both outward: toes turn toward the line (shifty)
      if (inp.grabL || inp.grabR) {
        const front = !!inp.grabL && !inp.grabR, sh = Math.abs(st.tweak.shifty) > 0.15;
        const g = front ? (st.tweak.pitch > 0.12 ? 'Nosegrab' : sh ? 'Mute' : 'Melon') : (st.tweak.pitch < -0.12 ? 'Tailgrab' : sh ? 'Stalefish' : 'Indy');
        if (!st.grab) { st.grab = g; ev.push({ kind: 'grab', name: g }); }
        st.grabT += dt;
      }
    }
    if (grounded && st.airT > 0.08) {
      const flipOff = Math.abs(st.flip - Math.round(st.flip)) * Math.PI * 2, shuvOff = Math.abs(st.shuv - Math.round(st.shuv)) * Math.PI;
      const spinOff = Math.abs(st.spin - Math.round(st.spin / Math.PI) * Math.PI);
      if (!st.caught) ev.push({ kind: 'bail', why: 'still flipping' });
      else if (flipOff > 1.55 || shuvOff > 1.55) ev.push({ kind: 'bail', why: 'board off' });
      else if (spinOff > 1.05) ev.push({ kind: 'bail', why: 'sideways' });
      else ev.push({ kind: 'land', name: trickName(st.flipTarget, st.shuvTarget, st.spin, st.nollie, st.grab), points: trickPoints(st) });
      st.phase = 'ride'; st.caught = st.caughtL = st.caughtR = true; st.tweak = { pitch: 0, roll: 0, shifty: 0 };
      st.lastSpin = st.spin;
      st.flip = st.flipTarget = st.shuv = st.shuvTarget = 0; st.spin = 0; st.spinVel = 0; st.grab = ''; st.grabT = 0;
    }
  }
  st.last = { nose: { ...nose }, tail: { ...tail } };
  return ev;
}

/** Start an air phase without a stick pop (the easy-ollie button, or leaving a lip): the board is already caught. */
export function startAir(st: TrickState) {
  st.phase = 'air'; st.nollie = false; st.airT = CATCH.MIN_T; st.window = 0; st.flipSeen = true;
  st.flip = st.flipTarget = st.shuv = st.shuvTarget = 0; st.spin = 0; st.spinVel = 0; st.caught = st.caughtL = st.caughtR = true; st.grab = ''; st.grabT = 0;
}

/** Start a trick decided somewhere else (the skim game's load-and-flick reader): the board leaves the feet with this flip and scoop.
 *  In the air already, it adds to what the board has done, so a flip can follow a launch off the lip. */
export function flickTrick(st: TrickState, k: { nollie: boolean; power: number; flip: number; shuv: number; speed: number }) {
  if (st.phase !== 'air') {
    st.phase = 'air'; st.airT = 0; st.flip = st.flipTarget = st.shuv = st.shuvTarget = 0; st.spin = 0; st.spinVel = 0;
    st.grab = ''; st.grabT = 0; st.tweak = { pitch: 0, roll: 0, shifty: 0 };
  }
  st.nollie = k.nollie; st.strength = k.power; st.window = 0; st.flipSeen = true; st.preFlick = null; st.windUp = 0;
  st.flipRate = flipRateOf(k.speed); st.flipTarget = Math.round(st.flip) + k.flip; st.shuvTarget = Math.round(st.shuv) + k.shuv;
  st.caught = st.caughtL = st.caughtR = !k.flip && !k.shuv;
}

/** Skater XL stance mapping: each stick is the foot on its side. Regular: left stick = nose foot, right = tail foot. Goofy: right stick
 *  = nose foot, left = tail foot, mirrored across (and the triggers too) so the same outward flick is a kickflip in either stance. */
export function stanceSticks(left: Stick, right: Stick, turn: number, goofy: boolean): TrickInput {
  const sg = goofy ? -1 : 1, mir = (v: Stick) => ({ x: v.x * sg, y: v.y });
  return { nose: mir(goofy ? right : left), tail: mir(goofy ? left : right), turn: turn * sg };
}

/** Both sticks pushed the same way sideways (-1..1): Michael's turn (2026-12-19), rate follows the smaller stick. */
export function bothSticks(inp: TrickInput): number {
  const a = inp.nose.x, b = inp.tail.x;
  if (Math.sign(a) !== Math.sign(b) || Math.abs(a) < 0.3 || Math.abs(b) < 0.3) return 0;
  return Math.sign(a) * Math.min(1, Math.min(Math.abs(a), Math.abs(b)) * 1.15);
}

/** Air spin input: the triggers, else both sticks the same way sideways (+ = frontside for regular stance). */
export function spinInput(inp: TrickInput): number {
  const t = inp.turn ?? 0;
  return Math.abs(t) > 0.1 ? Math.max(-1, Math.min(1, t)) : bothSticks(inp);
}

/** Ground turn: the triggers, else both sticks the same way sideways. One stick alone just slides that foot;
 *  sticks opposite ways are the powerslide. */
export function leanInput(inp: TrickInput): number {
  return spinInput(inp);
}
