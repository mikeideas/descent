import { describe, it, expect } from 'vitest';
import { newSurfer, stepSurfer, respawn, skimSticks, readPump, newPump, readLoad, newLoad, chainMult, SP, type Surfer, type PumpState } from './sim';
import { sTop, barrelK, spanAt, profilePoint, facePoint, peelAt, SHORE, SHEET } from './wave';
import type { SkateInput } from '../skate/sim';

const dt = 1 / 60;
const I = (o: Partial<SkateInput> = {}): SkateInput => ({ left: { x: 0, y: 0 }, right: { x: 0, y: 0 }, turn: 0, push: false, brake: false, grabL: false, grabR: false, ...o });
const onWave = () => { const s = newSurfer(); respawn(s, 0); return s; };
const run = (s: Surfer, f: (s: Surfer) => SkateInput, sec: number) => { const ev = []; for (let i = 0; i < Math.round(sec / dt); i++) ev.push(...stepSurfer(s, f(s), dt)); return ev; };

/** A simple surfer: hold a line in the barrel, mid face, at the pocket: pump when the curl gets close, stall when too far ahead. */
const tubeRider = (s: Surfer): SkateInput => {
  const wantS = sTop(s.R) * 0.4, turn = Math.max(-1, Math.min(1, (s.sx - wantS) * 1.2 + s.th * 2.5));
  return I({ turn: s.goofy ? -turn : turn, push: s.d < 5, brake: s.d > 11 });
};

describe('the wave', () => {
  it('is a barrel just ahead of the curl and an open face out on the shoulder', () => {
    expect(barrelK(6)).toBe(1);
    expect(barrelK(60)).toBe(0);
    expect(spanAt(1)).toBeGreaterThan(spanAt(30));
  });
  it('the face point matches the inside profile on the lower face', () => {
    const R = 2.2, s = 1.4, f = facePoint(s, R), [z, y] = profilePoint(-Math.PI / 2 - s / R, R, spanAt(8));
    expect(Math.abs(f.z - z) + Math.abs(f.y - y)).toBeLessThan(1e-9);
  });
});

describe('surf sim', () => {
  it('a rider who holds the pocket stays in the barrel and scores it, and is never caught', () => {
    const s = onWave();
    run(s, tubeRider, 30);
    expect(s.wipe).toBe('');
    expect(s.tubes + (s.tubeT > SP.TUBE_MIN ? 1 : 0)).toBeGreaterThan(0);
    expect(s.tubeT + s.bestTube).toBeGreaterThan(3);
  });
  it('stalling the whole time, the wave leaves you: caught, or off the face and stopped', () => {
    const s = onWave();
    let ended = '';
    for (let i = 0; i < 60 * 6 && !ended; i++) { stepSurfer(s, I({ brake: true }), dt); ended = s.wipe || (s.mode === 'out' ? 'out' : ''); }
    expect(ended).toMatch(/Caught inside|Closed out|Sank|out/);   // caught, or slid off the face and stopped on the flats
  });
  it('racing up the open face launches an air and you land it', () => {
    const s = onWave(); s.x = s.curlX + 45; s.sx = 0.3; s.th = 0.9; s.V = 11;
    let launched = false;
    for (let i = 0; i < 240; i++) { stepSurfer(s, I(), dt); if (s.mode === 'launch') launched = true; }
    expect(launched).toBe(true);
    expect(s.mode).toBe('face');
    expect(s.last?.name).toMatch(/Air|Rollover/);
  });
  it('steering up the face in the barrel puts you into the lip', () => {
    const s = onWave(); s.x = s.curlX + 7; s.th = 1.0; s.V = 10;
    run(s, () => I({ turn: -1 }), 1.5);
    expect(s.wipe).toMatch(/lip|Caught|Closed/);
  });
});

/** Both sticks swung left and right together at the pump rhythm (plus a line-holding carve). */
const pumpX = (t: number) => 0.9 * Math.sin(2 * Math.PI * t / (2 * SP.PUMP_HALF));
/** Runs down the beach, drops on the wet sand, skims out diagonally and holds a line on the face; pumps with both sticks if asked. */
const skimmer = (pump: boolean) => { let t = 0, dropped = false; return (s: Surfer): SkateInput => {
  t += dt;
  if (s.mode === 'run') { const go = -s.sx < SHORE + SHEET - 0.4; const i = I({ push: (t * 5) % 1 < 0.5, brake: go && !dropped }); dropped = go; return i; }   // tapping RUN five times a second
  if (s.mode !== 'face') return I();
  const wantS = sTop(s.R) * 0.4;
  const wantTh = s.sx < -3 ? 0.8 : s.sx < 0.3 ? 0.45 : Math.max(-0.6, Math.min(0.6, -(s.sx - wantS) * 0.8));
  const turn = Math.max(-1, Math.min(1, (s.th - wantTh) * 2.5));
  const x = Math.max(-1, Math.min(1, turn * 0.7 + (pump && s.sx > 0 && s.sx < sTop(s.R) * 0.6 && s.d < 10 && s.V < peelAt(s.curlX) + 0.5 ? pumpX(t) * 0.8 : 0)));
  return I({ left: { x, y: 0 }, right: { x, y: 0 }, brake: s.sx > 0 && s.d > 11 && s.V > peelAt(s.curlX) });
}; };

describe('skim', () => {
  it('runs, drops cleanly on the wet sand, skims across the flats and reaches the wave at planing speed', () => {
    const s = newSurfer(); const f = skimmer(false);
    let drop = '', reached = 0;
    for (let i = 0; i < 60 * 12 && !reached; i++) { stepSurfer(s, f(s), dt); if (/drop/.test(s.last?.name ?? '')) drop = s.last!.name; if (s.sx > 0 && s.mode === 'face') reached = s.V; }
    expect(drop).toBe('Perfect drop');
    expect(reached).toBeGreaterThan(SP.PLANE_V + 1.5);
  });
  it('dropping the board on dry sand stops it dead: you eat sand', () => {
    const s = newSurfer();
    for (let i = 0; i < 60 * 2; i++) stepSurfer(s, I({ push: true }), dt);
    stepSurfer(s, I({ push: true, brake: true }), dt);
    for (let i = 0; i < 40; i++) stepSurfer(s, I(), dt);
    expect(s.wipe).toMatch(/sand/);
  });
  it('running into the water without dropping ends the run', () => {
    const s = newSurfer();
    for (let i = 0; i < 60 * 9 && s.mode !== 'out'; i++) stepSurfer(s, I({ push: true }), dt);
    expect(s.mode).toBe('out');
  });
  it('the wave carries you in its sweet spot; sitting deep you have to pump or the curl takes you', () => {
    // a glider on a good line: the wave alone keeps it in the barrel
    const glide = onWave(); glide.x = glide.curlX + 10; glide.V = 8;
    const hold = (s: Surfer) => { const wantTh = Math.max(-0.5, Math.min(0.5, -(s.sx - sTop(s.R) * 0.45) * 0.8)); return (s.th - wantTh) * 2.5 * 0.7; };
    let tube = 0;
    for (let i = 0; i < 60 * 25; i++) { const x = Math.max(-1, Math.min(1, hold(glide))); stepSurfer(glide, I({ left: { x, y: 0 }, right: { x, y: 0 } }), dt); if (glide.inTube) tube += dt; }
    expect(glide.wipe).toBe('');
    expect(tube).toBeGreaterThan(18);
    // deep (stall back to 3 m from the curl): without pumping it is caught, pumping holds the deep barrel
    const deep = (pump: boolean) => {
      const s = onWave(); s.x = s.curlX + 6; s.V = 9; let t = 0, deepT = 0;
      for (let i = 0; i < 60 * 20 && !s.wipe; i++) { t += dt;
        const x = Math.max(-1, Math.min(1, hold(s) + (pump && s.V < peelAt(s.curlX) + 0.3 && s.sx < sTop(s.R) * 0.6 ? pumpX(t) * 0.8 : 0)));
        stepSurfer(s, I({ left: { x, y: 0 }, right: { x, y: 0 }, brake: s.d > 4 && s.V > peelAt(s.curlX) - 0.5 }), dt); if (s.inTube && s.d < 5) deepT += dt; }
      return { wipe: s.wipe, deepT };
    };
    const lazy = deep(false), pumped = deep(true);
    expect(lazy.wipe).toMatch(/Caught|Closed/);
    expect(pumped.wipe).toBe('');
    expect(pumped.deepT).toBeGreaterThan(4);   // pumping and carving also drive you forward out of the deep spot (stall to stay)
  });
  it('skimming up onto the face in the sweet spot the wave picks you up and throws you along', () => {
    const s = onWave(); s.x = s.curlX + 8; s.sx = -0.5; s.th = 0.6; s.V = 5;
    run(s, () => I(), 0.2);
    expect(s.catchT).toBeLessThan(0.2);
    expect(s.V).toBeGreaterThan(6.2);
  });
  it('the pump wants both feet in rhythm: one stick counts for about half, the wrong tempo for little', () => {
    const score = (both: boolean, half: number) => {
      const p: PumpState = newPump();
      let sum = 0;
      for (let t = 0; t < 6; t += dt) { const x = 0.9 * Math.sin(Math.PI * t / half); sum += readPump(p, { x, y: 0 }, { x: both ? x : 0, y: 0 }, dt); }
      return sum;
    };
    const good = score(true, SP.PUMP_HALF);
    expect(good).toBeGreaterThan(5);
    const one = score(false, SP.PUMP_HALF);
    expect(one).toBeGreaterThan(good * 0.3);   // one thumb counts (a phone is forgiving)
    expect(one).toBeLessThan(good * 0.75);     // but both together are clearly better
    expect(score(true, 1.4)).toBeLessThan(good * 0.35);
    expect(score(true, 0.12)).toBeLessThan(good * 0.35);
  });
  it('a wide stance (sticks apart up and down) never reads as a pop setup, and lets the board go fully sideways', () => {
    const k = skimSticks({ x: -1, y: -1 }, { x: 1, y: 1 });   // front stick up-left, back stick down-right: wide and pushed apart
    expect(k.spread).toBe(1); expect(k.slide).toBe(1);
    expect(Math.abs(k.nose.y) + Math.abs(k.tail.y) + Math.abs(k.nose.x) + Math.abs(k.tail.x)).toBe(0);
    const narrow = onWave(), wide = onWave();
    const ev = [...run(narrow, () => I({ left: { x: -1, y: 0 }, right: { x: 1, y: 0 } }), 0.5), ...run(wide, () => I({ left: { x: -1, y: -1 }, right: { x: 1, y: 1 } }), 0.5)];
    expect(ev.some((e) => e.kind === 'pop')).toBe(false);
    expect(Math.abs(narrow.slideA)).toBeLessThan(SP.SLIDE_MAX + 0.01);
    expect(Math.abs(wide.slideA)).toBeGreaterThan(1.4);
  });
  it('sideways on the wave face the board lets go and runs faster; sideways on flat water it scrubs speed', () => {
    const face = (slide: boolean) => { const s = onWave(); s.x = s.curlX + 12; s.sx = 1.4; s.V = 7; run(s, () => I(slide ? { left: { x: -1, y: -1 }, right: { x: 1, y: 1 } } : {}), 0.6); return s.V; };
    expect(face(true)).toBeGreaterThan(face(false));
    const flat = (slide: boolean) => { const s = onWave(); s.x = s.curlX + 40; s.sx = -6; s.th = 0.6; s.V = 6; run(s, () => I(slide ? { left: { x: -1, y: -1 }, right: { x: 1, y: 1 } } : {}), 0.6); return s.V; };
    expect(flat(true)).toBeLessThan(flat(false));
  });
  it('held fully round with a wide stance the board comes 180 and you ride on backwards', () => {
    const s = onWave(); s.x = s.curlX + 14; s.sx = 1.2;
    run(s, () => I({ left: { x: -1, y: -1 }, right: { x: 1, y: 1 } }), 1.2);
    expect(s.fakie).toBe(true);
    expect(s.score).toBeGreaterThan(0);
  });
  it('on the run either stick alone steers: right turns you right (toward +x), left turns you left', () => {
    for (const goofy of [false, true]) {
      const heading = (stick: 'left' | 'right', x: number) => { const s = newSurfer(goofy); run(s, () => I({ push: true, [stick]: { x, y: 0 } }), 1); return s.th; };
      const straight = (() => { const s = newSurfer(goofy); run(s, () => I({ push: true }), 1); return s.th; })();
      expect(heading('left', 1)).toBeLessThan(straight - 0.3);
      expect(heading('right', 1)).toBeLessThan(straight - 0.3);
      expect(heading('left', -1)).toBeGreaterThan(straight + 0.3);
      expect(heading('right', -1)).toBeGreaterThan(straight + 0.3);
    }
  });
  it('tapping RUN sprints faster than holding it, so you reach the wave sooner and faster', () => {
    const runTo = (tapHz: number) => { const s = newSurfer(); let t = 0, top = 0; while (s.mode === 'run' && t < 6) { t += dt; stepSurfer(s, I({ push: tapHz ? (t * tapHz) % 1 < 0.5 : true }), dt); top = Math.max(top, s.V); if (-s.sx < SHORE + SHEET + 1) break; } return { top, t }; };
    const held = runTo(0), tapped = runTo(5);
    expect(held.top).toBeCloseTo(SP.RUN_HOLD, 1);
    expect(tapped.top).toBeGreaterThan(SP.RUN_MAX - 0.3);
    expect(tapped.t).toBeLessThan(held.t - 0.5);
  });
  it('tapping PUMP in rhythm speeds you up as well as stick pumping does', () => {
    const ride = (mode: 'none' | 'tap' | 'stick') => {
      const s = onWave(); s.x = s.curlX + 14; s.V = 7; s.sx = 1.3; let t = 0;
      for (let i = 0; i < 60 * 3; i++) { t += dt;
        const wantTh = Math.max(-0.5, Math.min(0.5, -(s.sx - sTop(s.R) * 0.4) * 0.8)), hold = Math.max(-1, Math.min(1, (s.th - wantTh) * 2.5));
        const x = Math.max(-1, Math.min(1, hold * 0.6 + (mode === 'stick' ? pumpX(t) * 0.8 : 0)));
        stepSurfer(s, I({ left: { x, y: 0 }, right: { x, y: 0 }, push: mode === 'tap' && (t / SP.PUMP_HALF) % 1 < 0.4 }), dt); }
      return s.V;
    };
    const none = ride('none'), tap = ride('tap'), stick = ride('stick');
    expect(tap).toBeGreaterThan(none + 1.5);
    expect(stick).toBeGreaterThan(none + 1.5);
  });
  it('holding PUMP pumps on every beat for you; tapping on the beat beats holding; off-beat taps give little', () => {
    const ride = (mode: 'none' | 'hold' | 'beat' | 'off') => {
      const s = onWave(); s.x = s.curlX + 14; s.V = 7; s.sx = 1.3; s.beatT = 0; let t = 0; const rates = new Set<string>();
      for (let i = 0; i < 60 * 3; i++) { t += dt;
        const wantTh = Math.max(-0.5, Math.min(0.5, -(s.sx - sTop(s.R) * 0.4) * 0.8)), x = Math.max(-1, Math.min(1, (s.th - wantTh) * 2.5 * 0.6));
        const ph = (t + (mode === 'off' ? SP.PUMP_HALF / 2 : 0)) / SP.PUMP_HALF % 1;
        const push = mode === 'hold' || ((mode === 'beat' || mode === 'off') && ph < 0.3);
        stepSurfer(s, I({ left: { x, y: 0 }, right: { x, y: 0 }, push }), dt); if (s.tapRateT <= dt + 1e-9) rates.add(s.tapRate); }
      return { V: s.V, rates };
    };
    const none = ride('none'), hold = ride('hold'), beat = ride('beat'), off = ride('off');
    expect(hold.V).toBeGreaterThan(none.V + 1);
    expect(beat.V).toBeGreaterThan(hold.V + 0.5);
    expect(off.V).toBeLessThan(beat.V - 0.8);
    expect(hold.rates.has('Hold')).toBe(true);
    expect([...beat.rates].some((r) => /Perfect|Good/.test(r))).toBe(true);
    expect([...off.rates].some((r) => /Early|Late/.test(r))).toBe(true);
  });
  it('carving up and down the face gains enough speed to take you out of the barrel and ahead of the wave', () => {
    const ride = (carve: boolean) => {
      const s = onWave(); s.x = s.curlX + 6; s.V = 9; s.sx = 1.2; let up = true;
      for (let i = 0; i < 60 * 12 && !s.wipe; i++) {
        const top = sTop(s.R); let want: number;
        if (carve) { if (up && s.sx > top * 0.72) up = false; if (!up && s.sx < top * 0.15) up = true; want = up ? 0.55 : -0.55; }
        else want = Math.max(-0.5, Math.min(0.5, -(s.sx - top * 0.45) * 0.8));
        const x = Math.max(-1, Math.min(1, (s.th - want) * 2.5));
        stepSurfer(s, I({ left: { x, y: 0 }, right: { x, y: 0 } }), dt);
      }
      return s;
    };
    const glide = ride(false), carve = ride(true);
    expect(carve.wipe).toBe('');
    expect(carve.d).toBeGreaterThan(glide.d + 4);
    expect(carve.d).toBeGreaterThan(14);
  });
  it('the snake (one foot leading, the other following a beat later) is the best stick pump', () => {
    const score = (lag: number) => { const p = newPump(); let sum = 0, snakes = 0;
      for (let t = 0; t < 6; t += dt) { const n = 0.9 * Math.sin(Math.PI * t / SP.PUMP_HALF), tl = 0.9 * Math.sin(Math.PI * (t - lag) / SP.PUMP_HALF); const q = readPump(p, { x: n, y: 0 }, { x: tl, y: 0 }, dt); sum += q; if (q && p.snake) snakes++; }
      return { sum, snakes }; };
    const together = score(0), snake = score(0.14);
    expect(snake.snakes).toBeGreaterThan(5);
    expect(together.snakes).toBe(0);
    expect(snake.sum).toBeGreaterThan(together.sum * 1.05);
  });
  it('a rail grab holds you tight to the face and a barrel ridden holding it scores more', () => {
    const slide = (grab: boolean) => { const s = onWave(); s.x = s.curlX + 9; s.sx = 2.2; s.th = 0; s.V = 10; run(s, () => I({ grabR: grab }), 0.8); return s.sx; };
    expect(slide(true)).toBeGreaterThan(slide(false) + 0.3);
    const tube = (grab: boolean) => { const s = onWave(); s.x = s.curlX + 8; s.V = 10; s.sx = 1.3; let pts = 0;
      for (let i = 0; i < 60 * 4; i++) { const want = Math.max(-0.5, Math.min(0.5, -(s.sx - sTop(s.R) * 0.4) * 0.8)), x = Math.max(-1, Math.min(1, (s.th - want) * 2.5 * 0.6));
        stepSurfer(s, I({ left: { x, y: 0 }, right: { x, y: 0 }, grabR: grab }), dt); }
      s.x = s.curlX + 40; stepSurfer(s, I(), dt); pts = s.score; return { pts, name: s.last?.name ?? '' }; };
    const plain = tube(false), grabbed = tube(true);
    expect(grabbed.name).toMatch(/Rail-grab/);
    expect(grabbed.pts).toBeGreaterThan(plain.pts);
  });
  it('moves chain into a combo that banks after 3 s with its multiplier; a wipeout loses the bonus', () => {
    const s = onWave(); s.x = s.curlX + 30; s.sx = 1.2; s.V = 9;
    const before = s.score;
    // two quick snaps of points straight into the chain, then ride quietly for 3.5 s
    (s as unknown as { chain: string[] }).chain.length = 0;
    run(s, () => I(), 0.1);
    const chainNow = () => (s as unknown as { chain: string[] }).chain.length;
    const award = (name: string, pts: number) => { s.score += pts; s.rideScore += pts; s.chain.push(name); s.chainPts += pts; s.chainT = 0; };
    award('Wrap', 130); award('Cutback', 150);
    expect(chainMult(s)).toBe(2);
    run(s, () => I(), 3.5);
    expect(chainNow()).toBe(0);
    expect(s.banked?.mult).toBeGreaterThanOrEqual(2);
    expect(s.score - before).toBeGreaterThanOrEqual(280 * 2);
    // a wipeout with a chain running: the chain is shown lost
    award('Wrap', 130); s.x = s.curlX - 2; run(s, () => I(), 0.1);
    expect(s.banked?.lost).toBe(true);
  });
  it('after a wipeout in the water you wade out to the board and get it back, then run again', () => {
    const s = onWave(); s.x = s.curlX - 2; s.sx = 1.0;
    run(s, () => I(), 0.1);
    expect(s.bailT).toBeGreaterThan(0);
    run(s, () => I(), SP.WIPE_T + 0.1);
    expect(s.mode).toBe('swim');
    let back = false;
    for (let i = 0; i < 60 * 12 && !back; i++) { stepSurfer(s, I({ push: true }), dt); back = s.mode === 'run'; }
    expect(back).toBe(true);
    expect(s.last?.name).toBe('Board recovered');
  });
  it('both sticks forward = nose down (faster), both back = nose up (slower), and neither one sets up a pop', () => {
    const ride = (y: number) => { const s = onWave(); s.x = s.curlX + 25; s.sx = 1.4; s.V = 8; const ev = run(s, () => I({ left: { x: 0, y }, right: { x: 0, y } }), 1); ev.push(...run(s, () => I(), 0.3)); return { V: s.V, pops: ev.filter((e) => e.kind === 'pop').length }; };
    const fwd = ride(-1), mid = ride(0), back = ride(1);
    expect(fwd.V).toBeGreaterThan(mid.V + 0.5);
    expect(back.V).toBeLessThan(mid.V - 2);
    expect(fwd.pops + back.pops).toBe(0);
  });
  it('pumping fore and aft (both feet forward, both back, in rhythm) gains speed', () => {
    const ride = (pump: boolean) => { const s = onWave(); s.x = s.curlX + 14; s.sx = 1.3; s.V = 7; let t = 0;
      for (let i = 0; i < 60 * 3; i++) { t += dt; const want = Math.max(-0.5, Math.min(0.5, -(s.sx - sTop(s.R) * 0.4) * 0.8)), x = Math.max(-1, Math.min(1, (s.th - want) * 2.5 * 0.6));
        const y = pump ? 0.9 * Math.sin(Math.PI * t / SP.PUMP_HALF) : 0; stepSurfer(s, I({ left: { x, y }, right: { x, y } }), dt); }
      return s.V; };
    expect(ride(true)).toBeGreaterThan(ride(false) + 1);
  });
  it('a quick flick up the face at the arch of the bottom turn gives extra speed and keeps you on the water', () => {
    const turn = (flick: boolean) => { const s = onWave(); s.x = s.curlX + 12; s.sx = 2.6; s.th = -0.55; s.V = 10; s.carveSeg = -1; s.carveHi = 2.6; s.carveLo = 2.6; let gain = 0, hop = false;
      for (let i = 0; i < 60 * 2; i++) {
        const bottom = s.sx < sTop(s.R) * 0.15 || s.th > -0.2;
        const x = bottom ? (flick ? -1 : -0.45) : 0.2;   // carve down, then at the bottom turn back up: a snap of both sticks, or a lazy turn
        const V0 = s.V; stepSurfer(s, I({ left: { x, y: 0 }, right: { x, y: 0 } }), dt);
        if (s.carveT === 0) gain = s.V / V0; if (s.mode === 'hop') hop = true;
      }
      return { gain, hop };
    };
    const lazy = turn(false), snap = turn(true);
    expect(snap.gain).toBeGreaterThan(lazy.gain);
    expect(snap.hop).toBe(false);
  });
  it('both sticks left turns left (up the face), both right turns right, in both stances', () => {
    for (const goofy of [false, true]) {
      const turn = (x: number) => { const s = onWave(); s.goofy = goofy; s.x = s.curlX + 25; s.sx = 1.3; s.th = 0; run(s, () => I({ left: { x, y: 0 }, right: { x, y: 0 } }), 0.4); return s.th; };
      expect(turn(-1)).toBeGreaterThan(0.3);
      expect(turn(1)).toBeLessThan(-0.3);
    }
  });
});

describe('the front of the wave', () => {
  it('ahead of the barrel the wave smooths out into a lower, open shoulder', async () => {
    const { shoulderK, spanAt, barrelK } = await import('./wave');
    expect(shoulderK(10)).toBe(1); expect(shoulderK(90)).toBeLessThan(0.6);
    expect(spanAt(90)).toBeLessThan(Math.PI * 0.7); expect(barrelK(60)).toBe(0);
  });
  it('racing up the rolling part (no lip) is a rollover: up over the top, out past the crest, back down onto the face', () => {
    const s = onWave(); s.x = s.curlX + 55; s.sx = 0.3; s.th = 0.9; s.V = 11; let over = false, back = 0;
    for (let i = 0; i < 240; i++) { stepSurfer(s, I(), dt); if (s.mode === 'launch') { over = over || s.rollover; back = Math.min(back, s.z + s.R); } }
    expect(over).toBe(true); expect(back).toBeLessThan(-0.5);
    expect(s.mode).toBe('face'); expect(s.last?.name).toMatch(/Rollover/);
  });
  it('pumping on the beat and carving, you can get out in front of the barrel onto the shoulder', () => {
    const s = onWave(); let far = 0, beat = 0;
    for (let i = 0; i < 60 * 40 && !s.wipe; i++) {
      beat += 1 / 60; const tap = (beat % (2 * SP.PUMP_HALF)) < 0.06 || ((beat + SP.PUMP_HALF) % (2 * SP.PUMP_HALF)) < 0.06;
      const want = sTop(s.R) * (0.5 + 0.25 * Math.sin(beat * 1.6)), turn = Math.max(-1, Math.min(1, (s.sx - want) * 1.2 + s.th * 2.5));
      stepSurfer(s, I({ turn: s.goofy ? -turn : turn, push: tap }), 1 / 60); far = Math.max(far, s.d);
    }
    console.log('furthest ahead of the curl', far.toFixed(0), 'm', s.wipe);
    expect(far).toBeGreaterThan(45);
  });
});

describe('tricks: load both feet, then flick', () => {
  type V = [number, number];
  const lerp = (a: V, b: V, k: number) => ({ x: a[0] + (b[0] - a[0]) * k, y: a[1] + (b[1] - a[1]) * k });
  /** Hold both sticks at `from`, then move each to its own target over `sec`, then let go. Regular: left = front foot. */
  const play = (from: [V, V], to: [V, V], sec = 0.07, hold = 0.25, goofy = false) => {
    const s = onWave(); s.goofy = goofy; s.x = s.curlX + 30; s.sx = 1.0; let t = 0;
    const ev = run(s, () => { t += dt; const k = Math.max(0, Math.min(1, (t - hold) / sec)); return t > hold + sec + 0.05 ? I() : I({ left: lerp(from[0], to[0], k), right: lerp(from[1], to[1], k) }); }, 2);
    return { s, pops: ev.filter((e) => e.kind === 'pop').length, bails: ev.filter((e) => e.kind === 'bail').length, name: ev.flatMap((e) => e.kind === 'land' ? [e.name] : [])[0] };
  };
  const D: V = [0, 1], U: V = [0, -1], L: V = [-0.95, 0.1], R: V = [0.95, 0.1], O: V = [0, 0];
  it('both down, flicked: straight = pop, front foot out = flip, back foot out = shove-it, opposite ways = both; all land', () => {
    const want: [[V, V], [V, V], RegExp][] = [
      [[D, D], [U, U], /^Ollie/], [[D, D], [U, D], /^Ollie/], [[D, D], [L, D], /^Kickflip$/], [[D, D], [R, D], /^Heelflip$/],
      [[D, D], [D, L], /^Pop Shove-it$/], [[D, D], [D, R], /^FS Pop Shove-it$/], [[D, D], [L, R], /Hardflip/],
      [[U, U], [D, D], /^Nollie$/], [[U, U], [U, L], /^Nollie Kickflip$/],
    ];
    for (const [from, to, re] of want) { const r = play(from, to); expect([r.pops, r.bails]).toEqual([1, 0]); expect(r.name).toMatch(re); }
  });
  it('the same outward flick is the same trick in goofy (right stick = front foot)', () => {
    expect(play([D, D], [D, R], 0.07, 0.25, true).name).toBe('Kickflip');
    expect(play([D, D], [L, D], 0.07, 0.25, true).name).toBe('FS Pop Shove-it');
  });
  it('nothing else is a trick: one stick alone, a lift, a slow return, no hold, or both flicked the same way (a turn)', () => {
    expect(play([O, D], [O, U]).pops).toBe(0);
    expect(play([D, O], [L, O]).pops).toBe(0);
    expect(play([O, O], [L, O]).pops).toBe(0);
    expect(play([D, D], [O, O], dt).pops).toBe(0);         // both thumbs lifted
    expect(play([D, D], [U, U], 0.4).pops).toBe(0);        // a slow shift of weight
    expect(play([D, D], [U, U], 0.07, 0.06).pops).toBe(0); // never really loaded
    expect(play([D, D], [L, L]).pops).toBe(0);
    expect(play([U, U], [R, R]).pops).toBe(0);
  });
  it('a fore-and-aft pump at any rhythm that pays never sets one off', () => {
    for (let half = 0.2; half <= 0.7; half += 0.05) { const l = newLoad(); let n = 0; for (let i = 0; i < 300; i++) { const y = 0.95 * Math.sin(Math.PI * i * dt / half); if (readLoad(l, { x: 0, y }, { x: 0, y }, dt)) n++; } expect(n).toBe(0); }
  });
  it('works in the air after launching off the lip', () => {
    const s = onWave(); s.x = s.curlX + 45; s.sx = 0.3; s.th = 0.9; s.V = 11; let t = 0, flip = 0;
    for (let i = 0; i < 300; i++) { if (s.mode === 'launch') t += dt; const l: V = t > 0.2 ? L : D;
      stepSurfer(s, t > 0 && t < 0.35 ? I({ left: { x: l[0], y: l[1] }, right: { x: 0, y: 1 } }) : I(), dt); flip = Math.max(flip, Math.abs(s.tricks.flip)); }
    expect(flip).toBeGreaterThan(0.99);
  });
});
