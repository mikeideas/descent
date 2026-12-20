// The surf simulation: pure, deterministic, metres and seconds, fixed step. No rendering here.
// The surfer rides the inside of the endless wave (./wave.ts) in face coordinates: x along the wave, s up the face from the
// trough (arc length), th the board's angle on the face (0 = down the line along +x, + = up the face, pi = back toward the curl).
// The same two-stick trick reader as the skate game (../skate/tricks.ts) does the pops, flicks, spins and grabs, so the
// controls are the skate controls: both sticks sideways (or the triggers) carve, the back stick down then released pops,
// flick the front stick for a flip, both sticks sideways in the air to spin, GRAB to grab. PUMP (the push button) pumps for
// speed, STALL (the brake button) drags a hand in the face to slow down and sit deeper in the barrel.
// The surfer is a Skater (../skate/sim.ts) with extra fields, so the skate body motion and rider pose run on it unchanged.
import { newSkater, G, type Skater, type SkateInput } from '../skate/sim';
import { stepTricks, stanceSticks, leanInput, startAir, type TrickEvent } from '../skate/tricks';
import { radiusAt, peelAt, barrelK, pocketK, sTop, facePoint } from './wave';

export const SP = {
  TURN: 2.7,         // rad/s carve rate at full input
  TURN_ACC: 14,      // rad/s^2
  THRUST: 3.4,       // m/s^2 the wave's push in the pocket on a vertical face
  BASE: 0.5,         // m/s^2 push anywhere on the face
  DRAG: 0.019,       // per metre, water drag (V^2)
  FRICTION: 0.35,    // m/s^2
  LIFT: 0.9,         // m/s the face carries you up (the water flowing up it) in the pocket
  SLIP: 2.0,         // m/s the board slips down a steep face (x sin of the incline): with LIFT it trims you mid-face
  PUMP: 5.0,         // m/s^2 while a pump drives (0.2..0.55 s of each 0.55 s pump)
  PUMP_T: 0.55,
  STALL: 4.5,        // m/s^2 hand drag
  POP_HOP: 2.6,      // m/s off the face for a pop (plus 0.8 for a full high pop)
  LAUNCH: 0.72,      // share of the up-face speed kept as height when you leave the top
  BOG: 1.8,          // m/s: slower and the wave leaves you
  CAUGHT: -1.6,      // m behind the curl: the lip and the foam ball land on you
  WIPE_T: 1.6,
  TUBE_MIN: 0.4,     // s in the barrel to score it
};

export interface Surfer extends Skater {
  sx: number;        // arc up the face (m)
  th: number;        // board angle on the face (rad)
  V: number;         // board speed (m/s)
  curlX: number;     // where the wave is breaking (m along x)
  mode: 'face' | 'hop' | 'launch';
  h: number; vh: number;           // hop: height off the face along its normal, and its speed
  ya: number; vya: number;         // launch: height over the top of the face, and its speed
  R: number;         // barrel radius here
  d: number;         // m ahead of the curl
  inTube: boolean; tubeT: number; deepT: number; bestTube: number; tubes: number;
  pumpT: number; stall: boolean;
  snapArm: number; cutArm: boolean;
  wipe: string;      // why the last wipeout happened
  px: number; py: number; pz: number;   // last world position (velocity for the body motion)
}

export function newSurfer(goofy = false): Surfer {
  const s = newSkater(goofy) as Surfer;
  Object.assign(s, { sx: 0, th: 0, V: 0, curlX: 0, mode: 'face', h: 0, vh: 0, ya: 0, vya: 0, R: 2.2, d: 0, inTube: false, tubeT: 0, deepT: 0, bestTube: 0, tubes: 0,
    pumpT: 0, stall: false, snapArm: 0, cutArm: false, wipe: '', px: 0, py: 0, pz: 0 });
  respawn(s, 0);
  return s;
}

/** Back on the wave: a little ahead of the curl, mid face, at the wave's speed. */
export function respawn(s: Surfer, curlX: number) {
  s.curlX = curlX; s.x = curlX + 9; s.R = radiusAt(s.x); s.sx = sTop(s.R) * 0.45; s.th = 0.05; s.V = peelAt(curlX) + 0.5;
  s.mode = 'face'; s.h = s.vh = s.ya = s.vya = 0; s.grounded = true; s.bailT = 0; s.fakie = false; s.lean = 0; s.yawVel = 0;
  s.inTube = false; s.tubeT = 0; s.deepT = 0; s.pumpT = 0; s.snapArm = 0; s.cutArm = false;
  place(s); s.px = s.x; s.py = s.y; s.pz = s.z; s.vx = s.V; s.vy = 0; s.vz = 0;
}

const wrap = (a: number) => Math.atan2(Math.sin(a), Math.cos(a));

function award(s: Surfer, name: string, points: number) {
  s.score += points; s.last = { name, points, t: 0 };
}

function wipeout(s: Surfer, why: string) {
  if (s.bailT > 0) return;
  s.bailT = SP.WIPE_T; s.wipe = why; s.combo = 0; s.tubeT = 0; s.deepT = 0; s.inTube = false;
  s.last = { name: why, points: 0, t: 0 };
}

/** One fixed step. Returns the trick events (pop, land, bail, grab). */
export function stepSurfer(s: Surfer, inp: SkateInput, dt: number): TrickEvent[] {
  const tin = { ...stanceSticks(inp.left, inp.right, inp.turn, s.goofy), grabL: s.goofy ? inp.grabR : inp.grabL, grabR: s.goofy ? inp.grabL : inp.grabR };
  const sg = s.goofy ? -1 : 1;
  s.curlX += peelAt(s.curlX) * dt;
  if (s.last) s.last.t += dt;
  if (s.bailT > 0) {
    s.bailT -= dt;
    s.x += peelAt(s.curlX) * 0.8 * dt;   // tumbling in the foam, carried along
    if (s.bailT <= 0) respawn(s, s.curlX);
    else { s.vx = s.vy = s.vz = 0; }
    return [];
  }
  s.R = radiusAt(s.x); s.d = s.x - s.curlX;
  const top = sTop(s.R), bk = barrelK(s.d), pk = pocketK(s.d);
  s.steer = leanInput(tin) * sg;            // + = right of travel; riding along +x that is down the face, toward the shore
  const ev = stepTricks(s.tricks, tin, s.mode === 'face', dt);
  for (const e of ev) if (e.kind === 'pop' && s.mode === 'face') {
    const up = s.V * Math.sin(s.th);
    if (s.sx > top * 0.72 && up > 1.5 && bk < 0.55) launch(s, up * SP.LAUNCH + 1.6 + 1.2 * e.power);
    else { s.mode = 'hop'; s.h = 0.01; s.vh = SP.POP_HOP + 0.8 * e.power; }
    s.grounded = false; s.airT = 0; s.takeoff = s.th;
  }

  // ---- carving (on the face, and a little in a hop) ----
  const turnAsk = -s.steer * SP.TURN * (s.mode === 'face' ? 1 : 0);
  s.yawVel += Math.max(-SP.TURN_ACC * dt, Math.min(SP.TURN_ACC * dt, turnAsk - s.yawVel));
  if (s.mode !== 'launch') s.th = wrap(s.th + s.yawVel * dt);
  s.lean += ((s.mode === 'face' ? Math.max(-0.55, Math.min(0.55, -s.yawVel * 0.2)) : 0) - s.lean) * Math.min(1, 9 * dt);

  // ---- speed: falling down the face, the wave's push, pumping, the hand drag, water drag ----
  const incl = s.sx / s.R;
  s.pushT = Math.max(0, s.pumpT - dt) ; s.pumpT = Math.max(0, s.pumpT - dt);
  if (inp.push && s.pumpT <= 0 && s.mode === 'face') s.pumpT = SP.PUMP_T;
  s.pushT = s.pumpT > 0 ? s.pumpT * (0.62 / SP.PUMP_T) : 0;   // the skate motion reads pushT on a 0.62 s stroke
  s.stall = inp.brake && s.mode === 'face'; s.braking = s.stall;
  let a = -G * Math.sin(Math.min(incl, Math.PI / 2)) * Math.sin(s.th);
  if (s.mode === 'face') {
    a += (SP.THRUST * pk * Math.sin(Math.min(incl + 0.25, Math.PI / 2)) + SP.BASE) * Math.max(0, Math.cos(s.th) * 0.6 + 0.4);
    if (s.pumpT > 0.2 * SP.PUMP_T / 0.55 && s.pumpT < SP.PUMP_T) a += SP.PUMP * pk * 0.5 + SP.PUMP * 0.5;
    if (s.stall) a -= SP.STALL;
  }
  a -= SP.DRAG * s.V * s.V + SP.FRICTION;
  if (s.mode !== 'launch') s.V = Math.max(0, s.V + a * dt);

  // ---- move ----
  if (s.mode === 'launch') {
    s.ya += s.vya * dt; s.vya -= G * dt; s.airT += dt;
    s.x += s.V * Math.cos(s.th) * dt;
  } else {
    s.x += s.V * Math.cos(s.th) * dt;
    s.sx += (s.V * Math.sin(s.th) + (s.mode === 'face' ? SP.LIFT * pk - SP.SLIP * Math.sin(Math.min(incl, Math.PI / 2)) : 0)) * dt;
    if (s.mode === 'hop') { s.h += s.vh * dt; s.vh -= G * Math.max(0.45, Math.cos(incl)) * dt; s.airT += dt; }
    if (s.sx < 0) { s.sx = 0; if (s.th < 0 && s.th > -Math.PI) s.th *= 0.9; }   // the flat of the trough: the board levels out
    if (s.sx > top) {
      const up = s.V * Math.sin(s.th);
      if (bk > 0.55) { if (up > 1 && s.mode === 'face') wipeout(s, 'Hit the lip'); s.sx = top; s.th = Math.min(s.th, 0); }
      else if (up > 2.2 && s.mode === 'face') launch(s, up * SP.LAUNCH);
      else { s.sx = top; if (Math.sin(s.th) > 0) s.th -= Math.sign(s.th) * 1.5 * dt; }
    }
  }
  if (s.bailT > 0) { place(s); return ev; }

  // ---- landing ----
  const landed = (s.mode === 'hop' && s.h <= 0 && s.vh < 0) || (s.mode === 'launch' && s.ya <= 0 && s.vya < 0);
  if (landed) {
    const fromLaunch = s.mode === 'launch';
    s.landVy = fromLaunch ? s.vya : -s.vh;
    s.mode = 'face'; s.h = s.vh = 0; s.ya = 0; s.grounded = true;
    if (fromLaunch) { s.sx = top * 0.93; s.th = -Math.abs(s.th) * 0.5 - 0.5; s.V *= 0.92; }
    const lev = stepTricks(s.tricks, tin, true, 1e-4);
    ev.push(...lev);
    if (lev.some((e) => e.kind === 'bail')) wipeout(s, 'Wiped out');
    else for (const e of lev) if (e.kind === 'land') {
      const half = Math.round(Math.abs(s.tricks.lastSpin) / Math.PI) % 2 === 1;
      if (half) { s.fakie = !s.fakie; s.V *= 0.8; }   // landed fins first: ride it backwards (a reverse) or spin back
      const name = e.name === 'Ollie' ? (fromLaunch ? 'Air' : 'Hop') : e.name;
      const pts = Math.round((fromLaunch ? e.points * 2 + 150 : e.points) * (1 + 0.1 * Math.min(10, s.combo)));
      if (name !== 'Hop') s.combo++;
      award(s, (fromLaunch && name !== 'Air' ? 'Air ' : '') + name, name === 'Hop' ? 0 : pts);
    }
  }
  s.grounded = s.mode === 'face';
  if (s.mode === 'launch') s.th = s.takeoff;   // the board keeps its line in the air; the body spin is drawn on top

  // ---- the wave: the curl catching you, bogging, the barrel ----
  if (s.mode === 'face') {
    if (s.d < SP.CAUGHT) { wipeout(s, s.inTube ? 'Closed out' : 'Caught inside'); place(s); return ev; }
    if (s.V < SP.BOG && s.d > 30) { wipeout(s, 'Bogged'); place(s); return ev; }
    const inTube = bk > 0.6 && s.sx < top * 0.95 && s.d < 18;
    if (inTube) { s.tubeT += dt; if (s.d < 4) s.deepT += dt; }
    else if (s.inTube && s.tubeT > 0) {
      if (s.tubeT >= SP.TUBE_MIN) {
        const deep = s.deepT / s.tubeT, pts = Math.round(s.tubeT * 150 * (1 + deep));
        s.tubes++; s.bestTube = Math.max(s.bestTube, s.tubeT); s.combo++;
        award(s, `${deep > 0.4 ? 'Deep barrel' : 'Barrel'} ${s.tubeT.toFixed(1)} s`, pts);
      }
      s.tubeT = 0; s.deepT = 0;
    }
    s.inTube = inTube;
    // snap: up the face fast, then hard back down near the top
    const sn = Math.sin(s.th);
    if (s.sx > top * 0.55 && sn > 0.35 && s.V > 5) s.snapArm = 0.8;
    if (s.snapArm > 0) { s.snapArm -= dt; if (sn < -0.35) { s.snapArm = 0; award(s, 'Snap', 100); s.combo++; } }
    // cutback: turn back toward the curl, then round onto the line again
    const cs = Math.cos(s.th);
    if (cs < -0.5 && s.V > 4) s.cutArm = true;
    if (s.cutArm && cs > 0.5) { s.cutArm = false; award(s, 'Cutback', 150); s.combo++; }
  }
  place(s);
  return ev;
}

function launch(s: Surfer, vy: number) {
  s.snapArm = 0; s.cutArm = false;
  s.mode = 'launch'; s.ya = 0.02; s.vya = Math.max(2, vy); s.grounded = false; s.airT = 0; s.takeoff = s.th;
  if (s.tricks.phase === 'ride' || s.tricks.phase === 'setup') startAir(s.tricks);
}

/** World position and velocity from the face coordinates (for the camera, the rider and the body motion). */
export function place(s: Surfer) {
  const top = sTop(s.R), f = facePoint(Math.min(s.sx, top), s.R);
  if (s.mode === 'launch') { s.y = s.R + s.ya; s.z = -s.R + 0.15; }
  else { s.y = f.y + f.ny * s.h; s.z = f.z + f.nz * s.h; }
  const dt = 1 / 60;
  s.vx = (s.x - s.px) / dt; s.vy = (s.y - s.py) / dt; s.vz = (s.z - s.pz) / dt;
  if (Math.abs(s.vx) > 40 || Math.abs(s.vy) > 40 || Math.abs(s.vz) > 40) s.vx = s.vy = s.vz = 0;
  s.px = s.x; s.py = s.y; s.pz = s.z;
}
