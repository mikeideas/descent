// The skateboard simulation: pure, deterministic, metres and seconds, fixed step. No rendering here.
// The board rolls only along its length (the wheels grip), turns by leaning (truck geometry), slows by rolling resistance and air drag,
// speeds up by pushing, pops into the air from the dual-stick trick system (./tricks.ts), and lands or bails.
// Constants and their sources: docs/SKATE-PHYSICS.md.
import { newTricks, stepTricks, stanceSticks, leanInput, type Stick, type TrickEvent, type TrickState } from './tricks';

export const G = 9.81;
export const P = {
  WHEELBASE: 0.362,          // m (14.25")
  KINGPIN: 0.785,            // rad, 45 degree trucks
  LEAN_MAX: 0.24,            // rad, the most the deck rolls under a hard carve (about 14 degrees)
  LEAN_TAU: 0.11,            // s, how quickly the deck follows the rider's lean
  GRIP: 1.3,                 // sideways grip cap (g): above real urethane (~0.75) so fast carves still bite, as in Skater XL
  TURN_RATE: 3.0,            // rad/s at full input: Skater XL's board yaw rate (decompiled early-access code), the same at any speed
  TURN_ACC: 16,              // rad/s^2, how fast the turn rate builds and settles
  SLIDE_RATE: 6,             // 1/s, board yaw toward the sticks' target in a powerslide
  SLIDE_SPIN: 5.2,           // rad/s the triggers add in a slide (Skater XL x1.75 of the turn)
  REVERT_RATE: 10,           // 1/s, the board swinging back onto the line (Skater XL revert speed 1.2)
  KICK_V: 1.0,               // m/s, under this a turn is a kickturn (weight on the tail, nose up, pivot on the back wheels)
  KICK_RATE: 5.0,            // rad/s, kickturn pivot at full input: 90 degrees in about 0.3 s (rust-skate-mod 120 deg/s; real kicks are snappier)
  KICK_NOSE: 0.26,           // rad, nose lift in a kickturn (15 degrees, rust-skate-mod TipDegrees)
  TICTAC_DV: 0.28,           // m/s gained by each alternating kick (tic-tac) at walking pace
  REV_SPIN: 10.5,            // rad/s, a committed revert: 600 deg/s, 180 degrees in 0.3 s (rust-skate-mod)
  REV_WINDOW: 0.2,           // s after touchdown a turn still starts a landing revert
  REV_ASK: 0.5,              // turn input held at touchdown that starts a revert
  CROUCH_TURN: 0.3,          // setting up a pop cuts the turn (Skater XL 0.5, Session-style clone 0.2)
  CRR: 0.009,                // rolling resistance, hard urethane on smooth concrete (assumed: no measurement exists; cars 0.010-0.015)
  DRAG: 0.0045,              // per metre: 0.5 * rho * CdA / mass (CdA 0.5 m^2, 75 kg)
  PUSH_DV: 1.8,              // m/s added by one push at low speed (clones: 2.0 to 2.4)
  PUSH_MAX: 7.0,             // m/s, pushes add nothing past this (Skater XL topSpeed default)
  PUSH_T: 0.62,              // s, one push stroke (foot down, kick, foot back on the board)
  BRAKE: 2.6,                // m/s^2, foot brake (heel dragging)
  SLIDE_MU: 0.55,            // powerslide: urethane sliding on concrete
  POP_V: 3.0,                // m/s, vertical take-off speed of a normal ollie (about 0.46 m, 0.61 s up)
  POP_DELAY: 0.06,           // s, release to wheels off the ground (Skater XL)
  POP_HIGH: 0.8,             // m/s extra for a full high pop (about 0.72 m)
  LAND_OK: 0.45,             // rad, board-to-travel mismatch landed clean (forward or fakie)
  LAND_MAX: 1.45,            // rad, past this the landing is a bail (Skater XL corrects up to about 90 degrees)
  BAIL_T: 1.4,               // s on the ground after a bail before the rider is back on the board
};

export interface SkateInput {
  left: Stick; right: Stick;   // y down positive
  turn: number;                // triggers / keys, -1..1, + = turn right (relative to the way you are rolling)
  push: boolean;               // held: keeps pushing, one stroke after another. Skater XL: A = right-foot push
  pushL?: boolean;             // Skater XL X: left-foot push (regular: mongo, the front foot pushes; goofy: normal)
  brake: boolean;
  grabL: boolean; grabR: boolean;
}

export interface Skater {
  x: number; y: number; z: number;
  vx: number; vy: number; vz: number;
  heading: number;      // yaw of the nose (three.js rotation.y: 0 = nose toward -z)
  takeoff: number;      // heading at the pop (body spin is measured from it)
  lean: number;         // deck roll, rad (+ = right edge of the board down... see rollOf)
  steer: number;        // -1..1 the turn being asked for (after stance mapping)
  yawVel: number;       // rad/s, the board's turn rate on the ground
  grounded: boolean;
  fakie: boolean;       // rolling tail first
  pushT: number;        // > 0 during a push stroke (counts down)
  pushes: number;
  braking: boolean;
  slideK: number;       // 0..1 how sideways the board is (|sin slideYaw|): the scrub
  slideYaw: number;     // rad, the board turned against the travel line in a powerslide; past 90 degrees on release = revert
  slideSpin: number;    // rad added by the triggers during a slide (Skater XL: they rotate the whole skater)
  revertT: number;      // > 0 just after a revert (turning locked 0.15 s)
  sinceLand: number;    // s since the last touchdown (the landing revert window is 0.15 s)
  mongo: boolean;       // this push is with the front foot
  pushHeld: number;     // s the push button has been held (over 0.2 s: chained, quicker strokes)
  kickK: number;        // 0..1 into a kickturn (slow + trigger: weight to the back truck, nose up)
  kickDir: number;      // -1 / 0 / 1 the side of the kick under way
  kickLast: number;     // side of the previous kick (tic-tac: alternate sides to creep forward)
  kickGap: number;      // s since the last kick ended
  kickTap: number;      // counts nose touchdowns (the sound plays on a change)
  revDir: number;       // -1 / 0 / 1 a committed revert spinning that way
  manual: number;       // -1 nose manual, 0, +1 manual (eased)
  bailT: number;        // > 0: bailed, counting down
  popDelay: number;     // > 0: the pop has fired, the legs are extending, the wheels leave the ground when it runs out
  popV: number;         // take-off speed waiting for that moment
  landVy: number;       // vertical speed at the last touchdown (m/s, negative)
  landSketch: number;   // 0 clean .. 1 nearly a bail: how crooked the last landing was
  airT: number;
  goofy: boolean;
  tricks: TrickState;
  last: { name: string; points: number; t: number } | null;
  score: number;
  combo: number;
}

export function newSkater(goofy = false): Skater {
  return {
    x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, heading: 0, takeoff: 0, lean: 0, steer: 0, yawVel: 0, grounded: true, fakie: false,
    pushT: 0, pushes: 0, braking: false, slideK: 0, slideYaw: 0, slideSpin: 0, revertT: 0, sinceLand: 9, mongo: false, pushHeld: 0, kickK: 0, kickDir: 0, kickLast: 0, kickGap: 9, kickTap: 0, revDir: 0, manual: 0, bailT: 0, popDelay: 0, popV: 0, landVy: 0, landSketch: 0, airT: 0, goofy, tricks: newTricks(), last: null, score: 0, combo: 0,
  };
}

/** Unit vector of the nose on the ground (x, z). */
export const noseDir = (h: number): [number, number] => [-Math.sin(h), -Math.cos(h)];
/** Signed speed along the board: + rolling nose first. */
export const alongSpeed = (s: Skater) => { const [nx, nz] = noseDir(s.heading); return s.vx * nx + s.vz * nz; };
export const speedOf = (s: Skater) => Math.hypot(s.vx, s.vz);
/** Turn curvature (1/m) of a skateboard leaning phi: both trucks steer, each by atan(tan(phi) sin(kingpin)). */
export const curvature = (phi: number) => 2 * Math.tan(phi) * Math.sin(P.KINGPIN) / P.WHEELBASE;
const wrap = (a: number) => Math.atan2(Math.sin(a), Math.cos(a));

/** One fixed step. Returns the trick events (pop, land, bail, grab, manual). */
export function stepSkater(s: Skater, inp: SkateInput, dt: number): TrickEvent[] {
  const tin = { ...stanceSticks(inp.left, inp.right, inp.turn, s.goofy), grabL: s.goofy ? inp.grabR : inp.grabL, grabR: s.goofy ? inp.grabL : inp.grabR };
  const sg = s.goofy ? -1 : 1;
  if (s.bailT > 0) {
    s.bailT -= dt;
    const v = speedOf(s), dv = Math.min(v, 6 * dt); if (v > 1e-6) { s.vx -= s.vx / v * dv; s.vz -= s.vz / v * dv; }
    s.x += s.vx * dt; s.z += s.vz * dt; s.y = 0; s.vy = 0; s.grounded = true;
    if (s.bailT <= 0) { s.bailT = 0; s.tricks = newTricks(); s.vx = s.vz = 0; s.fakie = false; }
    return [];
  }
  // the turn asked for, + = right relative to the travel direction: triggers, else both sticks the same way.
  // stanceSticks mirrored the sticks for goofy; undo it so screen-right is right for both stances.
  s.steer = leanInput(tin) * sg;
  const ev = stepTricks(s.tricks, tin, s.grounded, dt);
  for (const e of ev) {
    if (e.kind === 'pop') {
      // Skater XL applies the pop 0.06 s after the release: the legs extend first, then the board leaves the ground
      s.popDelay = P.POP_DELAY; s.popV = P.POP_V + P.POP_HIGH * e.power; s.pushT = 0;
    }
  }
  if (s.popDelay > 0) {
    s.popDelay -= dt;
    if (s.popDelay <= 0) { s.popDelay = 0; s.grounded = false; s.vy = s.popV; s.takeoff = s.heading; s.airT = 0; }
  }
  const phase = s.tricks.phase;

  if (s.grounded) {
    const [nx, nz] = noseDir(s.heading);
    let v = s.vx * nx + s.vz * nz;                  // along the board
    const travel = v < -0.05 ? -1 : v > 0.05 ? 1 : (s.fakie ? -1 : 1);
    s.fakie = travel < 0;
    // ---- powerslide and revert (Skater XL 0.2+): sticks pushed opposite ways turn the board across the line (yaw target from the
    // difference of the sticks), the triggers rotate it further; letting go past 90 degrees completes the revert (you ride the
    // other way), short of that the board swings back. Allowed above 0.7 m/s, or above 0.3 m/s in the 0.15 s after landing.
    const speed0 = Math.abs(v);
    s.sinceLand += dt; if (s.revertT > 0) s.revertT -= dt;
    if (s.revDir === 0 && s.sinceLand > 0 && s.sinceLand < P.REV_WINDOW && Math.abs(s.steer) > P.REV_ASK && speed0 > 1 && s.last && s.last.t < 0.3 && !/Revert/.test(s.last.name)) {
      s.revDir = Math.sign(-s.steer) * travel; s.slideYaw = 0;
    }
    const slideIn = s.revDir === 0 && s.tricks.slide && phase === 'ride' && (speed0 > 0.7 || (s.sinceLand < 0.15 && speed0 > 0.3));
    const sliding = slideIn || s.revDir !== 0;
    if (s.revDir !== 0) {
      // committed revert: the board swings round on its wheels at a steady rate, scrubbing speed, until it points back down the line
      const before = s.slideYaw;
      s.slideYaw += s.revDir * P.REV_SPIN * dt;
      if (Math.abs(s.slideYaw) > Math.PI / 2) { revertFlip(s); v = -v; }
      if (Math.sign(before) === -s.revDir && Math.sign(s.slideYaw) !== -s.revDir) { s.slideYaw = 0; s.revDir = 0; }
      if (speed0 < 0.05) { s.slideYaw = 0; s.revDir = 0; }
    } else if (slideIn) {
      const base = Math.max(-1, Math.min(1, (tin.nose.x - tin.tail.x) * 0.5)) * (Math.PI * 0.62) * sg * travel;   // full sticks: about 112 degrees, a revert on release
      s.slideSpin += -s.steer * P.SLIDE_SPIN * dt * (s.tricks.slide ? 1 : 0);
      s.slideYaw += (base + s.slideSpin - s.slideYaw) * Math.min(1, P.SLIDE_RATE * dt);
    } else {
      s.slideSpin = 0;
      if (Math.abs(s.slideYaw) > Math.PI / 2) {
        // past halfway: the revert. The board now points the other way along the line; you ride fakie (or back to regular)
        revertFlip(s); v = -v;
      }
      s.slideYaw += (0 - s.slideYaw) * Math.min(1, P.REVERT_RATE * dt);   // swing (or finish the revert) back onto the line
      if (Math.abs(s.slideYaw) < 1e-3) s.slideYaw = 0;
    }
    s.slideK = Math.abs(Math.sin(s.slideYaw)) * (speed0 > 0.05 ? 1 : 0);
    // lean toward the turn (truck geometry turns the board); the deck roll is lean (+ = toward the right of travel)
    // deck roll follows the actual turn (lean into the lateral acceleration, tan = v * yaw rate / g), plus a touch of the input
    // so the board answers the instant you ask; nothing while sliding
    const latLean = Math.atan(Math.abs(v) * -s.yawVel / G);
    const want = sliding ? 0 : Math.max(-P.LEAN_MAX, Math.min(P.LEAN_MAX, latLean * 0.9 + s.steer * P.LEAN_MAX * 0.3));
    s.lean += (want - s.lean) * (1 - Math.exp(-dt / P.LEAN_TAU));
    const speed = Math.abs(v);
    // turn: the yaw rate eases toward 3 rad/s x input (Skater XL), so turns are tight when slow and wide when fast;
    // past the wheels' grip (v x yaw rate > GRIP x g) it is capped
    // kickturn: slow, and asking for a turn, puts the weight on the tail: the nose lifts and the board pivots on its back wheels,
    // much quicker than a carve. Let go and the nose slaps down. Alternate sides quickly (tic-tac) and you creep forward.
    const kicking = speed < P.KICK_V && Math.abs(s.steer) > 0.2 && phase === 'ride' && !sliding && !s.manual && s.revertT <= 0;
    let tictac = 0;
    const kdir = kicking ? Math.sign(-s.steer) : 0;
    if (kdir !== 0 && s.kickDir === 0) {
      if (s.kickLast === -kdir && s.kickGap < 0.6) tictac = travel * P.TICTAC_DV * Math.max(0, 1 - speed / 2);
      s.kickLast = kdir;
    }
    if (kdir === 0 && s.kickDir !== 0) { s.kickGap = 0; s.kickTap++; }
    s.kickDir = kdir; s.kickGap += dt;
    // weight shift: linear in, 0.2 s up and 0.16 s down (rust-skate-mod 0.22 / 0.16 s); drawn through a smootherstep
    s.kickK = kicking ? Math.min(1, s.kickK + dt / 0.2) : Math.max(0, s.kickK - dt / 0.16);
    const ask = sliding || s.revertT > 0 ? 0 : kicking ? -s.steer * P.KICK_RATE : -s.steer * P.TURN_RATE * (phase === 'setup' ? P.CROUCH_TURN : 1);
    const cap = kicking ? 99 : P.GRIP * G / Math.max(0.3, speed);
    const target = Math.max(-cap, Math.min(cap, ask));
    const acc = kicking ? 60 : P.TURN_ACC;
    s.yawVel += Math.max(-acc * dt, Math.min(acc * dt, target - s.yawVel));
    const yawRate = s.yawVel;
    const oldHeading = s.heading;
    s.heading = wrap(s.heading + yawRate * dt);
    if (s.kickK > 0.05) {
      // pivot about the back truck (behind the way you roll), not the middle of the board
      const r = P.WHEELBASE / 2 * travel * s.kickK, [ox, oz] = noseDir(oldHeading), [qx, qz] = noseDir(s.heading);
      s.x += (qx - ox) * r; s.z += (qz - oz) * r;
    }
    // speed: rolling resistance, air drag, braking, powerslide, pushing
    let dec = P.CRR * G + P.DRAG * v * v;
    s.braking = inp.brake && phase === 'ride' && speed > 0.05;
    if (s.braking) dec += P.BRAKE;
    dec += s.slideK * P.SLIDE_MU * G * 0.6;
    if (s.manual) dec += 0.15;
    if (s.manual) s.yawVel *= 0.8;
    v = Math.sign(v) * Math.max(0, speed - dec * dt);
    v += tictac;   // after the friction, so a kick from a standstill still moves you
    // push (Skater XL): A pushes with the right foot, X with the left; with the back foot that is a normal push, with the front a
    // mongo. Held past 0.2 s the pushes chain, a quarter quicker. The first push from a standstill is the big one (x1.4).
    const anyPush = inp.push || !!inp.pushL;
    s.pushHeld = anyPush ? s.pushHeld + dt : 0;
    const stroke = s.pushHeld > 0.2 ? P.PUSH_T / 1.25 : P.PUSH_T;
    if (s.pushT > 0) s.pushT -= dt;
    if (anyPush && s.pushT <= 0 && phase === 'ride' && !sliding && !s.manual) {
      s.pushT = stroke; s.pushes++;
      const rightFoot = inp.push;                      // the right foot is the back foot for regular
      s.mongo = s.goofy ? rightFoot : !rightFoot;
    }
    if (s.pushT > stroke * 0.35 && s.pushT < stroke * 0.75) {  // the foot is on the ground kicking for 40% of the stroke
      const first = Math.abs(v) < 0.15 ? 1.4 : Math.abs(v) < 0.6 ? 1.2 : 1;
      const gain = first * P.PUSH_DV / (stroke * 0.4) * Math.max(0, 1 - Math.abs(v) / P.PUSH_MAX);
      v += travel * gain * dt;
    }
    const [nx2, nz2] = noseDir(s.heading);
    s.vx = nx2 * v; s.vz = nz2 * v;
    s.y = 0; s.vy = 0;
    s.manual += ((s.tricks.manual) - s.manual) * Math.min(1, 10 * dt);
  } else {
    s.airT += dt;
    s.vy -= G * dt;
    s.lean *= Math.max(0, 1 - 6 * dt);
    s.yawVel = 0;
    s.slideK *= Math.max(0, 1 - 9 * dt); s.slideYaw *= Math.max(0, 1 - 9 * dt); s.kickK = 0;
    s.manual = 0;
    // body spin (from the trick system) turns rider and board together
    s.heading = wrap(s.takeoff + s.tricks.spin * sg);
  }
  s.x += s.vx * dt; s.z += s.vz * dt; s.y += s.vy * dt;

  if (!s.grounded && s.y <= 0 && s.vy < 0) {
    s.landVy = s.vy; s.landSketch = 0; s.sinceLand = 0;
    s.y = 0; s.vy = 0; s.grounded = true;
    // the trick system judges the landing this same step
    const lev = stepTricks(s.tricks, tin, true, 1e-4);
    ev.push(...lev);
    const v = speedOf(s);
    if (lev.some((e) => e.kind === 'bail')) bail(s);
    else {
      // which way does the board point against the travel? clean forward / fakie, a scrub, or a bail
      const travelYaw = Math.atan2(-s.vx, -s.vz);
      const off = wrap(s.heading - travelYaw), offFwd = Math.abs(off), offBack = Math.PI - offFwd;
      const mis = Math.min(offFwd, offBack);
      if (v > 0.8 && mis > P.LAND_MAX) { bail(s); ev.push({ kind: 'bail', why: 'sideways' }); }
      else {
        const keep = mis < P.LAND_OK ? 0.97 : Math.cos(mis);
        s.landSketch = Math.max(0, Math.min(1, (mis - P.LAND_OK * 0.5) / (P.LAND_MAX - P.LAND_OK * 0.5)));
        s.fakie = offBack < offFwd;
        // the wheels set the board rolling along itself
        const [nx, nz] = noseDir(s.heading), dir = s.fakie ? -1 : 1;
        s.vx = nx * dir * v * keep; s.vz = nz * dir * v * keep;
        // holding a turn as the wheels touch down swings the board round into a revert (you roll away the other way)
        if (Math.abs(s.steer) > P.REV_ASK && v > 1) { s.revDir = Math.sign(-s.steer) * (s.fakie ? -1 : 1); s.slideYaw = 0; }
        for (const e of lev) if (e.kind === 'land') {
          // a crooked landing still counts, for less; a clean one keeps the combo growing
          const sketchy = s.landSketch > 0.35, pts = Math.round(e.points * (sketchy ? 0.5 : 1) * (1 + 0.1 * Math.min(10, s.combo)));
          s.combo = sketchy ? 0 : s.combo + 1; s.score += pts; s.last = { name: (sketchy ? 'Sketchy ' : '') + e.name, points: pts, t: 0 };
        }
      }
    }
  }
  if (s.last) s.last.t += dt;
  return ev;
}

function revertFlip(s: Skater) {
  // past halfway: the board now points the other way along the line; you ride fakie (or back to regular)
  const sgn = Math.sign(s.slideYaw);
  s.heading = wrap(s.heading + Math.PI * sgn); s.slideYaw -= Math.PI * sgn;
  s.revertT = 0.15; s.fakie = !s.fakie;
  if (s.last && s.last.t < 1.2 && !/Revert/.test(s.last.name) && s.last.points > 0) { s.last.name += ' Revert'; s.last.points += 50; s.score += 50; s.last.t = 0; }
  else { s.last = { name: 'Revert', points: 25, t: 0 }; s.score += 25; }
}

function bail(s: Skater) { s.revDir = 0; s.kickDir = 0; s.bailT = P.BAIL_T; s.combo = 0; s.pushT = 0; s.last = { name: 'Bail', points: 0, t: 0 }; }
