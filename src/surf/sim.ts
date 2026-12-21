// The skim simulation: pure, deterministic, metres and seconds, fixed step. No rendering here.
// A ride: run down the beach with the board, drop it on the thin sheet of water at the waterline and step on, skim across the
// flats to the endless wave, ride up its face and down the line in the barrel; wipe out or ride back in, and run again.
// Everything happens on one cross-shore coordinate sx (./wave.ts): sx > 0 up the face from the trough, sx < 0 the flat water,
// the wet sheet and the beach. x is along the wave, th the direction of travel (0 = down the line along +x, + = toward the wave /
// up the face, pi = back toward the curl, - = toward the beach).
// Numbers from the skim research (docs/SKIM-PHYSICS.md): run-on at a sprint (6-8 m/s), board dropped a stride ahead, one-step
// mount, glide decel about 1.2 m/s^2 on a 6 mm film and about twice that in deeper water, planing lost under about 2 m/s.
// Controls, on the skate game's two sticks (each stick is a foot):
//   both sticks the same way sideways = carve (the rails are the fins on a skimboard)
//   sticks apart up and down (one up, one down) = wider stance: steadier, and lets the board go fully sideways
//   sticks apart sideways (pushed away from each other, or toward) = swing the board sideways and hydroplane on its flat bottom
//   both sticks swung left and right together in a rhythm = pump (weight rail to rail, about 1.2 full pumps a second)
//   back stick down then let it snap back = pop (on the beach: drop the board and step on); front stick flick = flip; GRAB grabs
//   RUN (the push button) sprints on the beach; STALL (the brake button) drags the back hand; on the beach it is DROP
// The rider is a Skater (../skate/sim.ts) with extra fields, so the skate body motion and rider pose run on it unchanged.
import { newSkater, G, type Skater, type SkateInput } from '../skate/sim';
import { stepTricks, flickTrick, stanceSticks, leanInput, startAir, type TrickEvent, type TrickInput, type Stick } from '../skate/tricks';
import { radiusAt, faceR, isRoll, launchZ, peelAt, barrelK, pocketK, pushK, sTop, facePoint, surfaceAt, SHORE, SHEET, PEEL } from './wave';

export const SP = {
  // on the wave
  TURN: 2.7,         // rad/s carve rate at full input
  TURN_ACC: 14,      // rad/s^2
  // the wave's push in its sweet spot (pushK) on a steep face, set from the wave's speed so a glide on a good line settles just
  // faster than the curl (drag + friction balance it at about 1.08x PEEL), whatever speed the wave peels at
  THRUST: (0.019 * (1.08 * PEEL) ** 2 + 0.35) / 0.82,
  BASE: 0.35,        // m/s^2 push anywhere on the face
  CATCH_DV: 2.2,     // m/s the wave gives you when you skim up onto its face in the sweet spot (it picks you up and throws you along)
  DRAG: 0.019,       // per metre, water drag (V^2)
  FRICTION: 0.35,    // m/s^2 on the wave
  LIFT: 0.9,         // m/s the face carries you up (the water flowing up it) in the pocket
  SLIP: 2.0,         // m/s the board slips down a steep face (x sin of the incline): with LIFT it trims you mid-face
  STALL: 4.5,        // m/s^2 hand drag
  POP_HOP: 2.6,      // m/s off the surface for a pop (plus 0.8 for a full high pop)
  LAUNCH: 0.72,      // share of the up-face speed kept as height when you leave the top
  BOG: 1.8,          // m/s: slower and the wave leaves you
  CAUGHT: -1.6,      // m behind the curl: the lip and the foam ball land on you
  WIPE_T: 1.0,       // s of tumbling before you are back up (short: Michael wants quick resets)
  TUBE_MIN: 0.4,     // s in the barrel to score it
  // skimming the flats (research: ~1.2 m/s^2 on a thin film, about double in deeper water; sinks under ~2 m/s)
  SHEET_FRIC: 0.9,   // m/s^2 on the wet sand sheet (a 6 mm film: the board barely touches)
  FLAT_FRIC: 0.75,   // m/s^2 at the waterline, rising to FLAT_DEEP by the trough
  FLAT_DEEP: 1.0,
  FLAT_DRAG: 0.006,  // per metre: a planing flat bottom has little V^2 drag; its loss is mostly the friction above
  DRAW: 2.4,         // m/s^2 the wave draws water off the flats toward it as it stands up (the backwash helps you out to it)
  DRAW_W: 7,         // m: how far in front of the trough the draw reaches
  SAND_FRIC: 8,      // dropped on dry sand: it just stops
  PLANE_V: 2.0,      // m/s: slower on the flats and the board sinks and sticks
  // the run and the drop
  RUN_ACC: 3.0,      // m/s^2 holding RUN: a steady run
  RUN_HOLD: 6.3,     // m/s holding RUN gets you this fast
  RUN_MAX: 9.2,      // m/s tapping RUN fast: an all-out sprint
  TAP_DV: 0.75,      // m/s each tap of RUN adds (tap fast to sprint), up to RUN_MAX
  RUN_SETTLE: 1.1,   // m/s^2 back down toward the held pace when you stop tapping
  STEP_DV: 0.75,     // m/s per alternate stick step (stick running), up to RUN_MAX
  RUN_TURN: 1.3,     // rad/s
  DROP_T: 0.36,      // s from throwing the board to standing on it (one-step drop)
  DROP_AHEAD: 0.9,   // m the board lands ahead (about a stride)
  STEP_KEEP: 0.93,   // share of run speed kept stepping on (a clean one-step mount)
  // the two-stick pump
  // pumping (docs/SKIM-PHYSICS.md, pump research): a good pump multiplies speed by 6-10% (skateboard pumping studies: about
  // 16% more energy, 7-8% more speed a pump), best timed on the drop; a small fixed part helps at low speed; it fades out as
  // you pass 1.2-1.6x the wave's peel speed (what a surfer needs to stay with the curl), so you can outrun the pocket but not
  // the whole wave
  PUMP_PCT: 0.13,    // share of speed added by a perfect pump timed on the drop, in the pocket
  PUMP_DV: 0.5,      // m/s fixed part of a perfect pump
  PUMP_PACE: 1.7,    // x peel speed where pumping stops adding (high enough to get out in front of the barrel)
  // carving up and down the face is a pump too: each turn at the bottom after a real drop adds speed (the legs press through
  // the bottom of the turn), the turn at the top a little (unweighting); this one runs to 1.5x the wave so S-turns can carry
  // you out of the barrel and ahead of the wave
  CARVE_PCT: 0.14,   // share of speed a full-height bottom turn adds
  CARVE_PACE: 1.9,
  RAIL_DRAG: 1.1,    // m/s^2 a rail grab drags (a little: it holds you, it does not stop you)
  PUMP_HALF: 0.42,   // s: the ideal time from one side to the other (about 1.2 full pumps a second)
  // the sideways hydroplane
  SLIDE_RATE: 6.5,   // rad/s the board swings round
  SLIDE_MAX: 0.95,   // rad (54 deg) sideways with a normal stance; a wide stance lets it go to 90 and round to 180
  SLIDE_DRAG: 2.2,   // friction multiplier fully sideways on flat water (it scrubs speed, as the research says)
  SLIDE_FALL: 2.6,   // m/s^2 extra speed fully sideways on the face: the board stops gripping and free-falls down it
  SLIDE_KICK: 0.9,   // m/s when you swing it back straight (the release)
  SPREAD_RATE: 7,
};

export type Mode = 'run' | 'drop' | 'face' | 'hop' | 'launch' | 'out' | 'swim';
export interface PumpState { clock: number; c: number; dir: number; cur: number; tCur: number; ext: number; tExt: number; nMin: number; nMax: number; tMin: number; tMax: number; q: number; glow: number;
  nx: number; tx: number; nd: number; td: number; nRev: number; tRev: number; snake: boolean }
export const newPump = (): PumpState => ({ clock: 0, c: 0, dir: 0, cur: 0, tCur: 0, ext: 0, tExt: 0, nMin: 0, nMax: 0, tMin: 0, tMax: 0, q: 0, glow: 0, nx: 0, tx: 0, nd: 0, td: 0, nRev: -9, tRev: -9, snake: false });

export interface Surfer extends Skater {
  sx: number;        // cross-shore coordinate (m): + up the face, - toward the beach
  th: number;        // direction of travel (rad)
  V: number;         // speed (m/s)
  curlX: number;     // where the wave is breaking (m along x)
  mode: Mode;
  h: number; vh: number;           // hop: height off the surface along its normal, and its speed
  ya: number; vya: number;         // launch: height over the top of the face, and its speed
  rollover: boolean;               // this air is a rollover (over the rolling part, no lip)
  R: number; d: number;            // barrel radius here; m ahead of the curl
  inTube: boolean; tubeT: number; deepT: number; bestTube: number; tubes: number;
  stall: boolean;
  snapArm: number; cutArm: boolean;
  wipe: string;
  px: number; py: number; pz: number;
  // skim
  spread: number;    // 0..1 how wide the stance is
  slideA: number;    // board angle off the direction of travel (rad)
  slideHold: number; slide180: number; slideMax: number; slideT: number;
  pump: PumpState;
  pumpFA: PumpState;   // the fore-and-aft pump: both feet forward then both back in rhythm (hop, hop, hop)
  foreAft: number; flickT: number; flickHop: number; prevRaw: number;   // weight fore (+) / aft (-) from both sticks; time since a quick flick up the face
  pumpQ: number;     // 0..1 the last swing's quality (HUD)
  pumpOn: number;    // 0..1 how much you are in a pumping rhythm right now (decays without good swings)
  push: number;      // m/s^2 the wave is driving you forward right now (the HUD and the feel read it)
  tapT: number;      // seconds since the last PUMP button tap
  carveSeg: number; carveHi: number; carveLo: number; carveT: number;   // carving up (+1) / down (-1) the face, its high and low points, time since a carve pump
  railGrab: boolean; railT: number;   // a hand on the rail (GRAB held on the face), and how long of this barrel it was held
  // the combo chain: every scored move joins it and raises the multiplier; 3 s with nothing new banks it (base x multiplier),
  // a wipeout loses the multiplier's bonus. HUD: chain names, base points, multiplier; the last banked or lost chain
  chain: string[]; chainPts: number; chainT: number;
  banked: { name: string; pts: number; mult: number; lost: boolean; t: number } | null;
  skimDist: number; waveDist: number;   // metres skimmed across the flats this ride, and ridden on the face since the last bank
  beatT: number;     // the PUMP beat clock (the button pulses every PUMP_HALF s)
  tapRate: string; tapRateT: number; held: number;   // how the last tap landed (Perfect / Good / Early / Late / Hold) and when
  catchT: number;    // seconds since the wave picked you up (feedback), large when it has not
  steerAvg: number;  // the slow part of the steering (what you mean to do, under the pump's swing)
  runPhase: number;  // 0..1 through a stride (rider animation)
  stepSide: number;  // the last stick step (-1 left, +1 right)
  bS: number; bX: number; bV: number; bY: number; bZ: number;   // the dropped board, while it is not under the feet
  dropT: number; dropSurf: 'face' | 'water' | 'sheet' | 'sand';   // where the board landed when you threw it
  prevBrake: boolean; prevPush: boolean;
  load: LoadState;   // both feet loaded (both sticks down, or both forward), waiting for the flick
  outT: number;      // seconds since the ride ended
  rideScore: number; bestRide: number;
  hint: string;
  surface: 'face' | 'water' | 'sheet' | 'sand';
}

export function newSurfer(goofy = false): Surfer {
  const s = newSkater(goofy) as Surfer;
  Object.assign(s, { sx: 0, th: 0, V: 0, curlX: 0, mode: 'run', h: 0, vh: 0, ya: 0, vya: 0, rollover: false, R: 2.2, d: 0, inTube: false, tubeT: 0, deepT: 0, bestTube: 0, tubes: 0,
    stall: false, snapArm: 0, cutArm: false, wipe: '', px: 0, py: 0, pz: 0,
    spread: 0, slideA: 0, slideHold: 0, slide180: 0, slideMax: 0, slideT: 0, pump: newPump(), pumpFA: newPump(), flickT: 99, flickHop: 0, foreAft: 0, prevRaw: 0, pumpQ: 0, pumpOn: 0, steerAvg: 0, push: 0, catchT: 99, tapT: 9, carveSeg: 0, carveHi: 0, carveLo: 0, carveT: 99, railGrab: false, railT: 0, chain: [], chainPts: 0, chainT: 0, banked: null, skimDist: 0, waveDist: 0, beatT: 0, tapRate: '', tapRateT: 99, held: 0,
    runPhase: 0, stepSide: 0, bS: 0, bX: 0, bV: 0, bY: 0, bZ: 0, dropT: 0, dropSurf: 'sand', prevBrake: false, prevPush: false, load: newLoad(), outT: 0, rideScore: 0, bestRide: 0, hint: '', surface: 'sand' });
  startRun(s, 0);
  return s;
}

/** Where the run starts: this far up the beach from the trough (m). */
export const RUN_START = SHORE + SHEET + 19;
/** How far ahead of the curl the run starts: about how far it peels while you run and skim out, plus the open face you meet. */
export const RUN_LEAD = PEEL * 6.2 + 6;   // tuned so a tapped sprint meets the face about 20-30 m ahead of the curl; a lazy held run arrives as it breaks

/** A new ride: standing up the beach with the board under your arm. */
export function startRun(s: Surfer, curlX: number) {
  s.curlX = curlX; s.x = curlX + RUN_LEAD; s.R = radiusAt(s.x); s.sx = -RUN_START; s.th = Math.PI / 2 - 0.42; s.V = 0;
  resetRide(s); s.mode = 'run';
  s.hint = 'Tap RUN fast to sprint. At the wet sand: DROP (or pop: back stick down, let go)';
  place(s); s.px = s.x; s.py = s.y; s.pz = s.z; s.vx = s.vy = s.vz = 0;
}

/** Straight onto the wave (tests): mid face just ahead of the curl at the wave's speed. */
export function respawn(s: Surfer, curlX: number) {
  s.curlX = curlX; s.x = curlX + 9; s.R = radiusAt(s.x); s.sx = sTop(s.R) * 0.45; s.th = 0.05; s.V = peelAt(curlX) + 0.5;
  resetRide(s); s.mode = 'face'; s.hint = '';
  place(s); s.px = s.x; s.py = s.y; s.pz = s.z; s.vx = s.V; s.vy = 0; s.vz = 0;
}

function resetRide(s: Surfer) {
  s.h = s.vh = s.ya = s.vya = 0; s.grounded = true; s.bailT = 0; s.fakie = false; s.lean = 0; s.yawVel = 0;
  s.inTube = false; s.tubeT = 0; s.deepT = 0; s.snapArm = 0; s.cutArm = false; s.combo = 0;
  s.spread = 0; s.slideA = 0; s.slideHold = 0; s.slide180 = 0; s.slideMax = 0; s.slideT = 0; s.pumpQ = 0; s.pump = newPump(); s.pumpOn = 0; s.steerAvg = 0; s.push = 0; s.catchT = 99;
  s.dropT = 0; s.outT = 0; s.rideScore = 0; s.wipe = ''; s.stepSide = 0;
  s.chain = []; s.chainPts = 0; s.chainT = 0; s.skimDist = 0; s.waveDist = 0;
  Object.assign(s.tricks, { phase: 'ride', caught: true, caughtL: true, caughtR: true, flip: 0, flipTarget: 0, shuv: 0, shuvTarget: 0, spin: 0, spinVel: 0 });
}

const wrap = (a: number) => Math.atan2(Math.sin(a), Math.cos(a));
const clamp = (v: number, a = 0, b = 1) => Math.max(a, Math.min(b, v));

function award(s: Surfer, name: string, points: number) {
  s.score += points; s.rideScore += points; s.last = { name, points, t: 0 };
  if (points > 0) { s.chain.push(name); s.chainPts += points; s.chainT = 0; }
}

/** Multiplier of the chain: one per move in it, up to 10. */
export const chainMult = (s: { chain: string[] }) => Math.min(10, s.chain.length);

/** Bank the chain: its base points were already counted; the multiplier adds base x (mult - 1). The wave ridden since the
 *  last bank joins it first. */
function bankChain(s: Surfer) {
  if (s.waveDist > 5) award(s, `Wave ${Math.round(s.waveDist)} m`, Math.round(s.waveDist * 4));
  s.waveDist = 0;
  if (!s.chain.length) return;
  const mult = chainMult(s), bonus = s.chainPts * (mult - 1);
  s.score += bonus; s.rideScore += bonus;
  s.banked = { name: s.chain.join(' + '), pts: s.chainPts, mult, lost: false, t: 0 };
  s.chain = []; s.chainPts = 0; s.chainT = 0;
}

function wipeout(s: Surfer, why: string) {
  if (s.bailT > 0) return;
  if (s.chain.length) s.banked = { name: s.chain.join(' + '), pts: s.chainPts, mult: chainMult(s), lost: true, t: 0 };   // the multiplier is lost
  s.chain = []; s.chainPts = 0; s.waveDist = 0;
  s.bailT = SP.WIPE_T; s.wipe = why; s.combo = 0; s.tubeT = 0; s.deepT = 0; s.inTube = false; s.slideA = 0; s.slide180 = 0;
  s.last = { name: why, points: 0, t: 0 };
  s.bestRide = Math.max(s.bestRide, s.rideScore);
}

/** The ride is over without a wipeout (rode in, or ran out of water): step off, then back up the beach. */
function rideOver(s: Surfer, why: string) {
  if (s.mode === 'out') return;
  bankChain(s);
  s.mode = 'out'; s.outT = 0; s.grounded = true; s.slideA = 0; s.inTube = false;
  s.bestRide = Math.max(s.bestRide, s.rideScore);
  s.last = { name: s.rideScore > 0 ? `${why}: ${s.rideScore} pts` : why, points: 0, t: 0 };
}

/** The stance sticks, split into what the skim moves read and what the skate trick reader sees.
 *  spread: sticks apart up and down (one up, one down); slide: sticks apart sideways (+ = tail stick toe side, nose stick heel
 *  side: pushed away from each other). The trick reader gets the sticks with the spread and the slide taken out, so holding a
 *  wide or sideways stance never reads as a pop or a flip setup. */
export function skimSticks(nose: Stick, tail: Stick) {
  const opY = Math.sign(nose.y) === -Math.sign(tail.y) ? Math.min(Math.abs(nose.y), Math.abs(tail.y)) : 0;
  const opX = Math.sign(nose.x) === -Math.sign(tail.x) ? Math.min(Math.abs(nose.x), Math.abs(tail.x)) : 0;
  const strip = (v: Stick) => ({ x: v.x - Math.sign(v.x) * opX, y: v.y - Math.sign(v.y) * opY });
  return { spread: opY, slide: opX * Math.sign(tail.x), nose: strip(nose), tail: strip(tail) };
}

/** Both sticks the same way sideways = the turn (a spin in the air); the triggers win when they are used. */
export function stickTurn(nose: Stick, tail: Stick, turn: number): number {
  if (Math.abs(turn) > 0.1) return turn;
  const a = Math.abs(nose.x), b = Math.abs(tail.x);
  return Math.sign(nose.x) === Math.sign(tail.x) && Math.min(a, b) > 0.25 ? Math.sign(nose.x) * Math.min(1, Math.min(a, b) * 1.15) : 0;
}

export const LOAD = {
  IN: 0.6,        // both sticks past this, nearly straight, to load
  HOLD: 0.12,     // s both must be held there
  FRESH: 0.2,     // s the load lasts once a stick leaves it: the flick has to come now
  STEPS: 6,       // a flick is measured over this many steps (0.1 s)
  STRAIGHT: 1.25, // stick travel in that time for a flick straight across
  SIDE: 0.8,      // and for a flick out to the side
  GATHER: 0.06,   // s after the first foot flicks to see what the other one does
};
export interface LoadState { dir: number; held: number; left: number; gather: number; still: number; hist: { n: Stick; t: Stick }[]; n: Flicked; t: Flicked; speed: number }
interface Flicked { side: number; straight: boolean }
export interface FlickMove { nollie: boolean; power: number; flip: number; shuv: number; speed: number }
export const newLoad = (): LoadState => ({ dir: 0, held: 0, left: 0, gather: 0, still: 0, hist: [], n: { side: 0, straight: false }, t: { side: 0, straight: false }, speed: 0 });
/** Loaded and waiting for the flick. */
export const loaded = (l: LoadState) => l.dir !== 0 && l.held >= LOAD.HOLD;

/** The one way into a trick (Skater XL's crouch and flick, on both feet): load BOTH sticks, both down (weight on the tail) or
 *  both forward (weight on the nose), hold a beat, then flick. What each foot does in the flick picks the trick:
 *  - straight across (one or both) = a plain pop; the front foot out to the side = a flip; the back foot out to the side = a
 *    shove-it; both, opposite ways = both at once. Loaded forward, the feet swap jobs (nollie).
 *  - both feet to the SAME side is a turn, never a trick. One stick alone, a slow return, a pump, or lifting the thumbs off
 *    never does anything. */
export function readLoad(l: LoadState, nose: Stick, tail: Stick, dt: number): FlickMove | null {
  l.hist.push({ n: { ...nose }, t: { ...tail } }); if (l.hist.length > LOAD.STEPS + 1) l.hist.shift();
  const clear = () => { l.dir = 0; l.held = 0; l.left = 0; l.gather = 0; l.speed = 0; l.n = { side: 0, straight: false }; l.t = { side: 0, straight: false }; };
  const down = (v: Stick, d: number) => v.y * d > LOAD.IN && Math.abs(v.x) < 0.5 * Math.abs(v.y);
  const d = down(nose, 1) && down(tail, 1) ? 1 : down(nose, -1) && down(tail, -1) ? -1 : 0;
  // both thumbs off the glass: the load is gone (a flick only passes through the middle)
  l.still = Math.hypot(nose.x, nose.y) < 0.1 && Math.hypot(tail.x, tail.y) < 0.1 ? l.still + 1 : 0;
  if (l.still >= 3) { clear(); return null; }
  if (d && d === l.dir) { l.held += dt; l.left = LOAD.FRESH; l.gather = 0; return null; }
  if (!loaded(l)) { clear(); if (d) { l.dir = d; l.held = dt; l.left = LOAD.FRESH; } return null; }
  const from = l.hist[0], was = l.dir;
  const look = (v: Stick, v0: Stick, f: Flicked) => {
    const dx = v.x - v0.x, dy = v.y - v0.y, D = Math.hypot(dx, dy);
    if (D > LOAD.SIDE && Math.abs(v.x) > 0.55 && Math.abs(v.x) > 0.6 * Math.abs(v.y) && Math.abs(dx) > 0.5) f.side = Math.sign(v.x);
    else if (D > LOAD.STRAIGHT && v.y * was < -0.35) f.straight = true;
    else return;
    l.speed = Math.max(l.speed, D / (LOAD.STEPS * dt));
  };
  look(nose, from.n, l.n); look(tail, from.t, l.t);
  const any = l.n.side || l.t.side || l.n.straight || l.t.straight;
  if (any) {
    l.gather += dt;
    if (l.gather < LOAD.GATHER) return null;
    const { n, t, speed } = l; clear(); l.hist.length = 0;
    if (n.side && n.side === t.side) return null;   // both the same way: that is a turn
    const nollie = was < 0, flipF = nollie ? t : n, popF = nollie ? n : t;
    // heel side = kickflip / backside shove-it, toe side = heelflip / frontside (stance space, so it holds for goofy)
    return { nollie, power: clamp((speed - 9) / 9), flip: -flipF.side, shuv: -popF.side, speed: Math.max(8, speed) };
  }
  l.left -= dt; if (l.left <= 0) clear();
  return null;
}

/** The pump reader: both sticks swung from side to side together. Each swing that reaches the far side and turns back scores a
 *  quality from how far it went, how close its timing is to PUMP_HALF, and whether both feet swung (one stick alone barely
 *  counts). Returns the quality of a swing that just finished, else 0. */
export function readPump(p: PumpState, nose: Stick, tail: Stick, dt: number): number {
  const c = (nose.x + tail.x) / 2;
  p.clock += dt; p.glow = Math.max(0, p.glow - dt * 1.5);
  p.nMin = Math.min(p.nMin, nose.x); p.nMax = Math.max(p.nMax, nose.x); p.tMin = Math.min(p.tMin, tail.x); p.tMax = Math.max(p.tMax, tail.x);
  // each foot's own turning points: the snake is one foot leading and the other following a beat later
  const nd = Math.sign(nose.x - p.nx), td = Math.sign(tail.x - p.tx);
  if (nd && p.nd && nd !== p.nd && Math.abs(nose.x) > 0.2) p.nRev = p.clock; if (nd) p.nd = nd; p.nx = nose.x;
  if (td && p.td && td !== p.td && Math.abs(tail.x) > 0.2) p.tRev = p.clock; if (td) p.td = td; p.tx = tail.x;
  let q = 0;
  if (p.dir === 0) {
    if (Math.abs(c - p.c) > 1e-3) { p.dir = c > p.c ? 1 : -1; p.cur = c; p.tCur = p.clock; p.ext = p.c; p.tExt = p.clock; }
  } else if (p.dir > 0 ? c >= p.cur : c <= p.cur) { p.cur = c; p.tCur = p.clock; }
  else if (Math.abs(c - p.cur) > 0.12) {
    // turned back from p.cur: the swing from p.ext to p.cur is done
    const swing = Math.abs(p.cur - p.ext), T = p.tCur - p.tExt;
    if (swing > 0.35 && T > 0.1 && T < 1.6 && Math.abs(p.cur) > 0.2 && Math.sign(p.cur) === p.dir) {
      const swN = p.nMax - p.nMin, swT = p.tMax - p.tMin;
      const bothK = clamp((Math.min(swN, swT) / Math.max(0.05, swN, swT) - 0.3) / 0.5);
      // forgiving on a phone: a swing from a third of the way out counts, 0.2..0.7 s a swing still counts well, one thumb alone
      // gets a little over half (both together get it all); frantic shaking still does not pay
      const amp = clamp((swing - 0.35) / 0.85), rhythm = T < 0.2 ? 0 : Math.exp(-(((T - SP.PUMP_HALF) / 0.24) ** 2));
      q = amp * rhythm * (0.55 + 0.45 * bothK);
      // the snake: both feet swung, one leading the other by 0.05-0.3 s (the way the weight really rolls rail to rail through
      // the front foot then the back) is the best pump of all
      const lag = Math.abs(p.nRev - p.tRev);
      p.snake = bothK > 0.5 && lag > 0.05 && lag < 0.3;
      if (p.snake) q = Math.min(1.25, q * 1.25 + 0.05);   // the snake can go past a plain perfect swing
      p.q = q; p.glow = 1;
    }
    p.ext = p.cur; p.tExt = p.tCur; p.dir = -p.dir; p.cur = c; p.tCur = p.clock;
    p.nMin = p.nMax = nose.x; p.tMin = p.tMax = tail.x;
  }
  p.c = c;
  return q;
}

/** One fixed step. Returns the trick events (pop, land, bail, grab). */
export function stepSurfer(s: Surfer, inp: SkateInput, dt: number): TrickEvent[] {
  const raw = stanceSticks(inp.left, inp.right, inp.turn, s.goofy);
  const sk = skimSticks(raw.nose, raw.tail);
  const turn = stickTurn(sk.nose, sk.tail, raw.turn ?? 0), airborne = s.mode === 'hop' || s.mode === 'launch', none = { x: 0, y: 0 };
  // on the water the skate reader sees no sticks at all (tricks only come from the load and flick below); in the air they tweak the board
  const air = (v: Stick) => airborne ? { x: turn ? 0 : v.x, y: v.y } : none;
  const tin = { nose: air(sk.nose), tail: air(sk.tail), turn, grabL: s.goofy ? inp.grabR : inp.grabL, grabR: s.goofy ? inp.grabL : inp.grabR };
  const sg = s.goofy ? -1 : 1;
  const brakeEdge = inp.brake && !s.prevBrake; s.prevBrake = inp.brake;
  const pushEdge = inp.push && !s.prevPush; s.prevPush = inp.push;
  s.curlX += peelAt(s.curlX) * dt;
  if (s.last) s.last.t += dt;
  s.d = s.x - s.curlX; s.R = faceR(s.x, s.d);
  if ((s.mode === 'face' || s.mode === 'hop') && s.sx > sTop(s.R)) s.sx = sTop(s.R);   // the shoulder is lower: you ride down with it
  s.surface = surfaceAt(s.sx);
  if (s.tricks.phase === 'setup') s.tricks.phase = 'ride';   // (set below while loaded, for the crouch only)

  if (s.bailT > 0) {
    s.load = newLoad();
    s.bailT -= dt;
    if (s.sx > -SHORE) {   // tumbling in the foam, carried along and washed down off the face onto the flats
      s.x += peelAt(s.curlX) * 0.7 * dt; if (s.sx > -1.5) s.sx += (-1.6 - s.sx) * Math.min(1, 5 * dt);
      s.h = s.vh = s.ya = 0; if (s.mode === 'launch' || s.mode === 'hop') s.mode = 'face';
      place(s);
    }
    if (s.bailT <= 0) {
      if (s.sx > -SHORE - 0.5) {   // in the water: wade out of the foam to fetch the board, washed in a few metres toward the beach
        s.mode = 'swim'; s.sx = Math.min(-1.5, s.sx); const way = Math.cos(s.th) >= 0 ? 1 : -1; s.th = way > 0 ? 0 : Math.PI; s.V = 0; s.outT = 0;
        s.bX = s.x + 3 * way; s.bS = s.sx - 0.3; s.bV = 0;   // the board pops up ahead, along the way you were going: the camera stays behind you
        place(s);
      } else startRun(s, s.curlX);
    } else s.vx = s.vy = s.vz = 0;
    if (s.banked) s.banked.t += dt;
    return [];
  }
  if (s.mode === 'swim') {   // wading to the board (on its own; hold RUN to hurry); it drifts in toward the beach
    s.outT += dt;
    if (-s.bS < SHORE - 0.5) s.bS -= 0.2 * dt;
    const dx = s.bX - s.x, ds = s.bS - s.sx, dist = Math.hypot(dx, ds), sp = inp.push ? 2.3 : 1.2;
    if (dist < 0.7 || s.outT > 1.4) { s.last = { name: 'Board recovered', points: 0, t: 0 }; startRun(s, s.curlX); s.last = { name: 'Board recovered', points: 0, t: 0 }; return []; }
    s.x += dx / dist * sp * dt; s.sx += ds / dist * sp * dt; s.th = Math.atan2(ds, dx); s.V = sp;
    s.runPhase = (s.runPhase + dt * 0.7) % 1;
    if (s.banked) s.banked.t += dt;
    place(s); return [];
  }
  // the chain banks itself after 3 s without a new move
  s.chainT += dt; if (s.banked) s.banked.t += dt;
  if (s.chain.length && s.chainT > 3 && (s.mode === 'face' || s.mode === 'out')) bankChain(s);
  if (s.mode === 'out') {   // stepped off: a moment to see the score, then back up the beach
    s.outT += dt; s.V = Math.max(0, s.V - 6 * dt); s.x += s.V * Math.cos(s.th) * dt; s.sx += s.V * Math.sin(s.th) * dt;
    if (s.outT > 1.8) startRun(s, s.curlX);
    else place(s);
    return [];
  }
  if (s.mode === 'run' || s.mode === 'drop') return stepRun(s, inp, tin, brakeEdge, pushEdge, dt);

  const top = sTop(s.R), bk = barrelK(s.d), pk = pocketK(s.d);
  const onFace = s.sx > 0;
  // in a pumping rhythm the swing is a weight shift rail to rail, not a full turn: the fast part of the sticks steers only a
  // third as hard, the slow part (where you mean to go) fully, so pumping no longer walks you off the face
  const rawSteer = leanInput(tin) * sg;
  // a quick flick of both sticks up the face (left of the line): the snap that hops you back up at the arch of a bottom turn
  s.flickT += dt;
  if ((rawSteer - s.prevRaw) / dt < -6 && rawSteer < -0.4) s.flickT = 0;
  s.prevRaw = rawSteer;
  s.steerAvg += (rawSteer - s.steerAvg) * Math.min(1, dt / 0.3);
  s.steer = s.steerAvg + (rawSteer - s.steerAvg) * (1 - 0.5 * s.pumpOn);
  const move = readLoad(s.load, raw.nose, raw.tail, dt);
  const ev = stepTricks(s.tricks, tin, s.mode === 'face', dt);
  s.tricks.last = { nose: { ...raw.nose }, tail: { ...raw.tail } };   // where the feet are drawn
  if (move && s.mode === 'face') { flickTrick(s.tricks, move); ev.push({ kind: 'pop', power: move.power, nollie: move.nollie }); }
  else if (move && airborne && s.tricks.caught && (move.flip || move.shuv)) flickTrick(s.tricks, move);   // a flip after you leave the lip
  else if (s.mode === 'face' && s.tricks.phase === 'ride' && loaded(s.load)) s.tricks.phase = 'setup';   // knees bent, arms back
  for (const e of ev) if (e.kind === 'pop' && s.mode === 'face') {
    const up = s.V * Math.sin(s.th);
    if (s.sx > top * 0.72 && up > 1.5 && bk < 0.55) launch(s, up * SP.LAUNCH + 1.6 + 1.2 * e.power);
    else { s.mode = 'hop'; s.h = 0.01; s.vh = SP.POP_HOP + 0.8 * e.power; }
    s.grounded = false; s.airT = 0; s.takeoff = s.th;
  }

  // ---- stance: how wide (the sticks apart up and down) ----
  s.spread += (sk.spread - s.spread) * Math.min(1, SP.SPREAD_RATE * dt);

  // ---- the sideways hydroplane: sticks pushed apart sideways swing the board across its line ----
  if (s.mode === 'face') {
    const max = SP.SLIDE_MAX + (Math.PI / 2 - SP.SLIDE_MAX) * clamp(s.spread * 1.6);
    if (s.slide180 === 0) {
      const want = clamp(sk.slide * 1.15, -1, 1) * max;
      s.slideA += clamp(want - s.slideA, -SP.SLIDE_RATE * dt, SP.SLIDE_RATE * dt);
      // fully sideways with a wide stance and still pushing: it comes all the way round (a 180 slide), and you ride on backwards
      s.slideHold = Math.abs(sk.slide) > 0.85 && Math.abs(s.slideA) > 1.35 && s.spread > 0.45 ? s.slideHold + dt : 0;
      if (s.slideHold > 0.3) s.slide180 = Math.sign(s.slideA);
    } else {
      s.slideA += s.slide180 * SP.SLIDE_RATE * 0.8 * dt;
      if (Math.abs(s.slideA) >= Math.PI) {
        s.fakie = !s.fakie; s.slideA = 0; s.slide180 = 0; s.slideHold = 0; s.slideT = 0; s.slideMax = 0;
        award(s, '180 Slide', Math.round(220 * (1 + 0.1 * Math.min(10, s.combo)))); s.combo++;
      }
    }
    const sa = Math.abs(s.slideA);
    if (sa > 0.6) { s.slideT += dt; s.slideMax = Math.max(s.slideMax, sa); }
    else if (s.slideT > 0) {
      // swung back straight: the release kick, and points for a real slide
      if (s.slideT > 0.35 && s.slideMax > 0.9) {
        s.V += SP.SLIDE_KICK * clamp(s.slideMax / 1.5);
        award(s, onFace ? 'Face slide' : 'Power slide', Math.round((60 + 160 * Math.min(2, s.slideT)) * (onFace ? 1.5 : 1))); s.combo++;
      }
      s.slideT = 0; s.slideMax = 0;
    }
  } else if (s.slide180 === 0) s.slideA *= Math.max(0, 1 - 3 * dt);
  const side = Math.abs(Math.sin(s.slideA));

  // ---- carving (the rails are the only fins: less bite sideways; a wide stance is steadier and a touch slower to turn) ----
  // the rails only grip so hard: above 8 m/s the turn rate eases off (turn rate = grip / speed), so a carve at speed is a long
  // drawn line, not a flick from the bottom to the lip
  const grip = Math.min(1, (8 / Math.max(1, s.V)) ** 0.75) * ((inp.grabL || inp.grabR) && s.sx > 0 ? 1.3 : 1);
  const turnAsk = -s.steer * SP.TURN * grip * (s.mode === 'face' ? 1 : 0) * (1 - 0.6 * side) * (1 - 0.2 * s.spread);
  s.yawVel += clamp(turnAsk - s.yawVel, -SP.TURN_ACC * dt, SP.TURN_ACC * dt);
  if (s.mode !== 'launch') s.th = wrap(s.th + s.yawVel * dt);
  s.lean += ((s.mode === 'face' ? clamp(-s.yawVel * 0.2, -0.55, 0.55) : 0) - s.lean) * Math.min(1, 9 * dt);

  // ---- the pump: both feet swung rail to rail in a rhythm ----
  let pq = readPump(s.pump, raw.nose, raw.tail, dt);
  // fore and aft: both sticks forward then both back, in rhythm (the same reader on the up / down axis)
  const pqFA = readPump(s.pumpFA, { x: -raw.nose.y, y: 0 }, { x: -raw.tail.y, y: 0 }, dt);
  if (pqFA > pq) { pq = pqFA; s.pump.q = pqFA; s.pump.glow = 1; s.pump.snake = s.pumpFA.snake; }
  // the PUMP button: tap it in rhythm, one tap per weight shift (about two a second); the first tap after a pause counts too
  // the PUMP button runs on a beat (one every PUMP_HALF s; the button pulses with it). Hold it and you pump on every beat for
  // you (steady, medium); tap on the beat for more: within 0.08 s Perfect, within 0.16 s Good, else Early / Late for a little.
  // Mashing (taps under 0.16 s apart) does nothing.
  s.tapT += dt;
  const beat0 = s.beatT; s.beatT += dt;
  const onBeat = Math.floor(s.beatT / SP.PUMP_HALF) > Math.floor(beat0 / SP.PUMP_HALF);
  if (s.mode === 'face') {
    let bq = 0;
    if (pushEdge) {
      const ph = s.beatT % SP.PUMP_HALF, off = Math.min(ph, SP.PUMP_HALF - ph);
      if (s.tapT < 0.16) s.tapRate = 'Too fast';
      else if (off < 0.08) { bq = 0.95; s.tapRate = 'Perfect'; }
      else if (off < 0.16) { bq = 0.72; s.tapRate = 'Good'; }
      else { bq = 0.35; s.tapRate = ph < SP.PUMP_HALF / 2 ? 'Late' : 'Early'; }
      s.tapT = 0; s.tapRateT = 0; s.held = 0;
    } else if (inp.push && onBeat && s.tapT > 0.2) { s.held++; bq = 0.5; s.tapRate = 'Hold'; s.tapRateT = 0; }
    if (bq > pq) { pq = bq; s.pump.q = bq; s.pump.glow = 1; }
  }
  s.tapRateT += dt;
  s.pumpOn = pq > 0.25 ? Math.min(1, s.pumpOn + 0.5) : Math.max(0, s.pumpOn - dt * 0.9);
  if (pq > 0 && s.mode === 'face') {
    s.pumpQ = pq;
    const pace = s.V / peelAt(s.curlX), taper = clamp((SP.PUMP_PACE - pace) / 0.4);
    // timed on the drop (heading down or across the face) it is worth the most; climbing, about half; on flat water, a little
    const place = onFace ? (Math.sin(s.th) < 0.15 ? 1 : 0.55) * (0.55 + 0.45 * pk) : 0.3;
    const k = pq * place * taper * (1 - 0.5 * side);
    s.V = s.V * (1 + SP.PUMP_PCT * k) + SP.PUMP_DV * k;
  }

  // ---- speed: the slope, the wave's push, friction and drag by what is under the board ----
  const f = facePoint(s.sx, s.R);
  let a = -G * f.dyds * Math.sin(s.th);
  if (s.mode === 'face' && onFace) {
    s.push = (SP.THRUST * pushK(s.d) * Math.sin(Math.min(f.incline + 0.25, Math.PI / 2)) + SP.BASE) * Math.max(0, Math.cos(s.th) * 0.3 + 0.7);
    a += s.push;
    a += SP.SLIDE_FALL * side * Math.sin(Math.min(f.incline, Math.PI / 2)) * (0.5 + 0.5 * pk);   // sideways on the face: it lets go and runs down
  }
  s.stall = inp.brake && s.mode === 'face'; s.braking = s.stall;
  // rail grab: a hand on the wave-side rail holds you tight to the face (less slip, more bite) for a little drag
  s.railGrab = (inp.grabL || inp.grabR) && s.mode === 'face' && onFace;
  if (s.railGrab) a -= SP.RAIL_DRAG;
  // weight fore / aft: both sticks forward drops the nose (it runs a little faster, less drag), both back lifts it (slows)
  const fy = Math.sign(raw.nose.y) === Math.sign(raw.tail.y) ? -Math.sign(raw.nose.y) * Math.min(Math.abs(raw.nose.y), Math.abs(raw.tail.y)) : 0;
  s.foreAft += (fy - s.foreAft) * Math.min(1, 10 * dt);
  if (s.mode === 'face') { if (s.foreAft > 0) a += 0.9 * s.foreAft; else a += 3.2 * s.foreAft; }
  if (s.stall) a -= SP.STALL;
  let fric = SP.FRICTION, drag = SP.DRAG * (1 - 0.12 * s.spread);
  if (!onFace) {
    const z = -s.sx;
    drag = SP.FLAT_DRAG;
    if (z < SP.DRAW_W) a += SP.DRAW * (1 - z / SP.DRAW_W) * Math.sin(s.th);
    fric = s.surface === 'sand' ? SP.SAND_FRIC : s.surface === 'sheet' ? SP.SHEET_FRIC : SP.FLAT_FRIC + (SP.FLAT_DEEP - SP.FLAT_FRIC) * clamp(1 - z / SHORE);
    fric *= 1 + (SP.SLIDE_DRAG - 1) * side * side;
    drag *= 1 + side;
  } else drag *= 1 + 0.5 * side;
  if (s.mode === 'face') a -= drag * s.V * s.V + fric;
  else if (s.mode === 'hop') a -= drag * s.V * s.V;
  if (s.mode !== 'launch') s.V = Math.max(0, s.V + a * dt);

  // ---- move ----
  const sx0 = s.sx;
  if (s.mode === 'launch') {
    s.ya += s.vya * dt; s.vya -= G * dt; s.airT += dt;
    s.x += s.V * Math.cos(s.th) * dt;
  } else {
    s.x += s.V * Math.cos(s.th) * dt;
    const slip = onFace && s.mode === 'face' ? SP.LIFT * pk - SP.SLIP * (s.railGrab ? 0.45 : 1) * (1 + 1.2 * side) * Math.sin(Math.min(f.incline, Math.PI / 2)) : 0;
    s.sx += (s.V * Math.sin(s.th) + slip) * dt;
    // the slip down the face is a drop too: the height it loses becomes speed (it used to vanish, so every S-turn bled speed)
    if (slip < 0) { const drop = -SP.SLIP * (1 + 1.2 * side) * Math.sin(Math.min(f.incline, Math.PI / 2)) * dt; s.V += G * f.dyds * Math.min(-drop, -slip * dt) / Math.max(2, s.V); }
    if (s.mode === 'hop') { s.h += s.vh * dt; s.vh -= G * Math.max(0.45, Math.cos(f.incline)) * dt; s.airT += dt; }
    if (s.sx > top) {
      const up = s.V * Math.sin(s.th);
      if (bk > 0.55) { if (up > 1 && s.mode === 'face') wipeout(s, 'Hit the lip'); s.sx = top; s.th = Math.min(s.th, 0); }
      else if (up > 2.2 && s.mode === 'face') launch(s, up * SP.LAUNCH);
      else { s.sx = top; if (Math.sin(s.th) > 0) s.th -= Math.sign(s.th) * 1.5 * dt; }
    }
  }
  if (s.bailT > 0) { place(s); return ev; }
  if (s.mode === 'face') { if (s.sx < 0 && Math.sin(s.th) > 0) s.skimDist += s.V * dt; else if (s.sx > 0) s.waveDist += s.V * Math.abs(Math.cos(s.th)) * dt; }
  // the catch: skimming up onto the face, the moving water grabs the board and throws you along the line
  s.catchT += dt;
  if (s.mode === 'face' && sx0 <= 0 && s.sx > 0 && Math.sin(s.th) > 0 && s.catchT > 2) {
    const k = pushK(s.d);
    s.V += SP.CATCH_DV * k; s.catchT = 0;
    if (s.skimDist > 3) award(s, `Skim ${Math.round(s.skimDist)} m`, Math.round(s.skimDist * 6));
    s.skimDist = 0;
    if (k > 0.35) award(s, k > 0.75 ? `Deep catch ${Math.round(Math.max(0, s.d))} m` : 'Caught the wave', Math.round(60 * k + (k > 0.75 ? 60 : 0)));
  }
  if (s.mode !== 'face') s.push = 0;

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
      if (half) { s.fakie = !s.fakie; s.V *= 0.85; }   // a skimboard has no fins: land it backwards and ride on
      const name = e.name === 'Ollie' ? (fromLaunch ? (s.rollover ? 'Rollover' : 'Air') : 'Hop') : e.name;
      const pts = Math.round((fromLaunch ? e.points * 2 + 150 : e.points) * (1 + 0.1 * Math.min(10, s.combo)));
      if (name !== 'Hop') s.combo++;
      award(s, (fromLaunch && name !== 'Air' && name !== 'Rollover' ? (s.rollover ? 'Rollover ' : 'Air ') : '') + name, name === 'Hop' ? 0 : pts);
    }
  }
  s.grounded = s.mode === 'face';
  if (s.mode === 'launch') s.th = s.takeoff;

  // ---- carving pumps: up and down the face, each bottom turn after a real drop presses speed out of the wave ----
  s.carveT += dt;
  if (s.mode === 'face' && s.sx > -2) {   // a bottom turn may dip just past the trough onto the flat
    const sn = Math.sin(s.th), topS = sTop(s.R), pace = s.V / peelAt(s.curlX), taper = clamp((SP.CARVE_PACE - pace) / 0.4);
    if (sn > 0.15 && s.carveSeg !== 1) {
      const drop = s.carveHi - s.carveLo;   // the descent just finished (high point before it to the low point)
      if (s.carveSeg === -1 && drop > topS * 0.18) {
        // flicked up out of the bottom turn (front foot leading the back = best): it hops you up the face with half as much again
        const flick = s.flickT < 0.6 ? (s.pump.snake ? 1.6 : 1.4) : 1;
        s.V *= 1 + SP.CARVE_PCT * clamp(drop / (topS * 0.5)) * taper * flick; s.carveT = 0;
        if (flick > 1) s.flickHop = 1;   // the snap's extra speed; you stay on the water (no hop)
      }
      s.carveSeg = 1; s.carveHi = s.sx;
    } else if (sn < -0.15 && s.carveSeg !== -1) {
      const climb = s.carveHi - s.carveLo;
      if (s.carveSeg === 1 && climb > topS * 0.18) { s.V *= 1 + SP.CARVE_PCT * 0.4 * clamp(climb / (topS * 0.5)) * taper; s.carveT = 0; }
      s.carveSeg = -1; s.carveLo = s.sx;
    }
    if (s.carveSeg === 1) s.carveHi = Math.max(s.carveHi, s.sx); else if (s.carveSeg === -1) s.carveLo = Math.min(s.carveLo, s.sx);
  } else s.carveSeg = 0;

  // ---- the wave and the flats: caught, bogged, sunk, ridden in; the barrel; wraps, cutbacks ----
  if (s.mode === 'face') {
    s.surface = surfaceAt(s.sx);
    const on = s.sx > 0;
    if (s.d < SP.CAUGHT && s.sx > -4) { wipeout(s, s.inTube ? 'Closed out' : on ? 'Caught inside' : 'Washed by the foam'); place(s); return ev; }
    if (on && s.V < SP.BOG && s.d > 30) { wipeout(s, 'Bogged'); place(s); return ev; }
    if (!on && s.V < SP.PLANE_V) {
      if (s.surface === 'water' && -s.sx < SHORE - 1.5) { wipeout(s, 'Sank'); place(s); return ev; }   // stopped in deep water: it sinks under you
      rideOver(s, 'Rode it in'); place(s); return ev;
    }
    const inTube = on && bk > 0.6 && s.sx < top * 0.95 && s.d < 18;
    if (inTube) { s.tubeT += dt; if (s.d < 4) s.deepT += dt; if (s.railGrab) s.railT += dt; }
    else if (s.inTube && s.tubeT > 0) {
      if (s.tubeT >= SP.TUBE_MIN) {
        const deep = s.deepT / s.tubeT, rail = s.railT / s.tubeT > 0.5, pts = Math.round(s.tubeT * 150 * (1 + deep) * (rail ? 1.4 : 1));
        s.tubes++; s.bestTube = Math.max(s.bestTube, s.tubeT); s.combo++;
        award(s, `${rail ? 'Rail-grab ' : ''}${deep > 0.4 ? 'deep barrel' : 'barrel'} ${s.tubeT.toFixed(1)} s`.replace(/^./, (ch) => ch.toUpperCase()), pts);
      }
      s.tubeT = 0; s.deepT = 0; s.railT = 0;
    }
    s.inTube = inTube;
    // wrap: up the face, then hard round and back down it (the skim move)
    const sn = Math.sin(s.th);
    if (on && s.sx > top * 0.4 && sn > 0.35 && s.V > 4) s.snapArm = 0.9;
    if (s.snapArm > 0) { s.snapArm -= dt; if (sn < -0.35) { s.snapArm = 0; award(s, 'Wrap', Math.round(130 * (1 + 0.1 * Math.min(10, s.combo)))); s.combo++; } }
    const cs = Math.cos(s.th);
    if (on && cs < -0.5 && s.V > 4) s.cutArm = true;
    if (s.cutArm && cs > 0.5) { s.cutArm = false; award(s, 'Cutback', 150); s.combo++; }
    s.hint = '';
  }
  place(s);
  return ev;
}

/** The run down the beach and the drop: sprint with RUN (or step the sticks up one after the other), steer with both sticks,
 *  then drop the board flat a stride ahead on the wet sand and step on. */
function stepRun(s: Surfer, inp: SkateInput, tin: TrickInput, brakeEdge: boolean, tap: boolean, dt: number): TrickEvent[] {
  const sg = s.goofy ? -1 : 1;
  const flicked = readLoad(s.load, inp.left, inp.right, dt);
  stepTricks(s.tricks, tin, true, dt);
  const f = facePoint(s.sx, s.R);
  if (s.mode === 'run') {
    // standing at the top, not yet off: the wave waits for you (the run's timing starts when you do)
    if (s.V < 0.05 && s.sx <= -RUN_START + 0.01) s.curlX = s.x - RUN_LEAD;
    const step = inp.left.y < -0.55 && inp.right.y > -0.3 ? -1 : inp.right.y < -0.55 && inp.left.y > -0.3 ? 1 : 0;
    if (step && step !== s.stepSide) { s.stepSide = step; s.V = Math.min(SP.RUN_MAX, s.V + SP.STEP_DV * (s.V < 2 ? 1.6 : 1)); }
    // RUN: hold it for a steady run, tap it fast for an all-out sprint (each tap is a harder stride)
    if (tap) s.V = Math.min(SP.RUN_MAX, s.V + SP.TAP_DV * (s.V < 2 ? 1.6 : 1));
    if (inp.push && s.V < SP.RUN_HOLD) s.V = Math.min(SP.RUN_HOLD, s.V + SP.RUN_ACC * dt * Math.max(0.25, 1 - s.V / (SP.RUN_HOLD * 1.3)) * 1.6);
    if (!tap && !step && s.V > SP.RUN_HOLD) s.V = Math.max(SP.RUN_HOLD, s.V - SP.RUN_SETTLE * dt);
    if (!inp.push && !step) s.V = Math.max(0, s.V - 1.2 * dt);
    s.V = Math.max(0, s.V - G * f.dyds * Math.sin(s.th) * dt * 0.25);   // the beach helps a little going down
    // on foot either stick steers on its own (whichever is pushed further sideways; right = turn right), or the triggers
    const one = Math.abs(inp.left.x) > Math.abs(inp.right.x) ? inp.left.x : inp.right.x;
    const steer = Math.abs(inp.turn) > 0.1 ? Math.max(-1, Math.min(1, inp.turn)) : Math.abs(one) > 0.12 ? one : 0;
    void sg; void tin;
    if (s.V > 0.3) s.th = clamp(s.th - steer * SP.RUN_TURN * dt, 0.18, Math.PI - 0.18);
    s.runPhase = (s.runPhase + dt * (0.6 + s.V * 0.13)) % 1;
    // into the water on foot: wading kills the run
    if (s.surface === 'water') { s.V = Math.max(0, s.V - 9 * dt); if (-s.sx < SHORE - 2.5 || s.V < 0.5) { rideOver(s, 'Ran into the water'); place(s); return []; } }
    if ((flicked || brakeEdge || inp.pushL) && s.V > 0.5) {
      // the drop: the board goes down flat a stride ahead, a touch faster than you, and you step on
      s.mode = 'drop'; s.dropT = 0;
      s.bS = s.sx + SP.DROP_AHEAD * Math.sin(s.th); s.bX = s.x + SP.DROP_AHEAD * Math.cos(s.th); s.bV = s.V * 1.04; s.dropSurf = surfaceAt(s.bS);
      Object.assign(s.tricks, { phase: 'ride', caught: true, caughtL: true, caughtR: true, flip: 0, flipTarget: 0, shuv: 0, shuvTarget: 0, spin: 0, spinVel: 0 });
    }
    s.x += s.V * Math.cos(s.th) * dt; s.sx += s.V * Math.sin(s.th) * dt;
  } else {
    s.dropT += dt;
    const bsurf = surfaceAt(s.bS);
    const bf = bsurf === 'sand' ? SP.SAND_FRIC : bsurf === 'sheet' ? SP.SHEET_FRIC : SP.FLAT_FRIC;
    s.bV = Math.max(0, s.bV - bf * dt);
    s.bX += s.bV * Math.cos(s.th) * dt; s.bS += s.bV * Math.sin(s.th) * dt;
    // the last stride: you close the gap onto the board
    const k = clamp(s.dropT / SP.DROP_T);
    s.runPhase = (s.runPhase + dt * (0.6 + s.V * 0.13)) % 1;
    const rx = s.x + s.V * Math.cos(s.th) * dt, rs = s.sx + s.V * Math.sin(s.th) * dt;
    s.x = rx + (s.bX - rx) * k * k; s.sx = rs + (s.bS - rs) * k * k;
    if (s.dropT >= SP.DROP_T) {
      s.x = s.bX; s.sx = s.bS;
      s.mode = 'face'; s.grounded = true; s.hint = '';
      const ds = s.dropSurf;   // where it went down decides the drop: dry sand stops it dead, deep water drags it
      if (ds === 'sand') { s.V = 0; wipeout(s, 'Ate sand: dropped it on dry sand'); place(s); return []; }
      s.V = (s.V * 0.96 + s.bV * 0.04) * SP.STEP_KEEP * (ds === 'sheet' ? 1 : 0.88);
      const pts = ds === 'sheet' ? 50 : 10;
      award(s, ds === 'sheet' ? 'Perfect drop' : 'Late drop', pts);
    }
  }
  s.surface = surfaceAt(s.sx);
  place(s);
  return [];
}

function launch(s: Surfer, vy: number) {
  s.snapArm = 0; s.cutArm = false;
  s.mode = 'launch'; s.ya = 0.02; s.vya = Math.max(2, vy); s.grounded = false; s.airT = 0; s.takeoff = s.th; s.rollover = isRoll(s.d);
  if (s.tricks.phase === 'ride' || s.tricks.phase === 'setup') startAir(s.tricks);
}

/** World position and velocity from the line coordinates (camera, rider, body motion); also the dropped board's spot. */
export function place(s: Surfer) {
  const top = sTop(s.R), f = facePoint(Math.min(s.sx, top), s.R);
  if (s.mode === 'launch') { s.y = s.R + s.ya; s.z = launchZ(s.R, s.ya, s.rollover, s.d); }
  else { s.y = f.y + f.ny * s.h; s.z = f.z + f.nz * s.h; }
  if (s.mode === 'swim') s.y -= Math.min(0.55, Math.max(0, SHORE - (-s.sx)) * 0.07);   // waist-deep further out, ankle-deep at the edge
  if (s.mode === 'drop' || s.mode === 'swim') { const b = facePoint(s.bS, s.R); s.bY = b.y; s.bZ = b.z; }
  const dt = 1 / 60;
  s.vx = (s.x - s.px) / dt; s.vy = (s.y - s.py) / dt; s.vz = (s.z - s.pz) / dt;
  if (Math.abs(s.vx) > 40 || Math.abs(s.vy) > 40 || Math.abs(s.vz) > 40) s.vx = s.vy = s.vz = 0;
  s.px = s.x; s.py = s.y; s.pz = s.z;
}
