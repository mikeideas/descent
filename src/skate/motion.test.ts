import { describe, it, expect } from 'vitest';
import { newMotion, stepMotion, timeToGround, type MotionEvent } from './motion';
import { newSkater, stepSkater, type SkateInput } from './sim';

const dt = 1 / 60;
const I = (o: Partial<SkateInput> = {}): SkateInput => ({ left: { x: 0, y: 0 }, right: { x: 0, y: 0 }, turn: 0, push: false, brake: false, grabL: false, grabR: false, ...o });

/** Ride an ollie through sim + motion, recording the hips and the tuck. */
function ollie(high: boolean) {
  const s = newSkater(); s.vz = -4; const m = newMotion();
  const log: { crouch: number; tuck: number; air: boolean; armUp: number }[] = [];
  const go = (inp: SkateInput, n: number) => { for (let i = 0; i < n; i++) {
    const g0 = s.grounded; const ev = stepSkater(s, inp, dt);
    const me: MotionEvent[] = ev.flatMap<MotionEvent>((e) => e.kind === 'pop' ? [{ kind: 'pop' as const, power: e.power }] : e.kind === 'land' ? [{ kind: 'land' as const, vy: s.landVy, sketch: s.landSketch }] : []);
    if (!g0 && s.grounded && !me.some((e) => e.kind === 'land')) me.push({ kind: 'land', vy: s.landVy, sketch: 0 });
    stepMotion(m, s, me, dt); log.push({ crouch: m.crouch, tuck: m.tuck, air: !s.grounded, armUp: m.armUp });
  } };
  go(I({ right: { x: 0, y: 1 }, left: { x: 0, y: high ? 1 : 0 } }), 20);
  const setupCrouch = m.crouch;
  go(I(), 90);
  return { log, setupCrouch };
}

describe('body motion', () => {
  it('winds up, extends at the pop, tucks in the air, reaches for the ground, absorbs the landing', () => {
    const { log, setupCrouch } = ollie(false);
    expect(setupCrouch).toBeGreaterThan(0.17);                                   // wind-up crouch
    const minCrouch = Math.min(...log.slice(20, 32).map((l) => l.crouch));
    expect(minCrouch).toBeLessThan(0.05);                                        // extension right after the pop
    expect(Math.max(...log.map((l) => l.armUp))).toBeGreaterThan(0.6);           // arms swing up
    const airTuck = Math.max(...log.filter((l) => l.air).map((l) => l.tuck));
    expect(airTuck).toBeGreaterThan(0.12);                                       // knees up
    const landI = log.findIndex((l, i) => i > 25 && !l.air && log[i - 1].air);
    expect(log[landI - 1].tuck).toBeLessThan(airTuck - 0.03);                    // legs reached down before touchdown
    const absorb = Math.max(...log.slice(landI, landI + 20).map((l) => l.crouch));
    expect(absorb).toBeGreaterThan(0.1);                                         // knees take the landing
    expect(log[log.length - 1].crouch).toBeLessThan(0.08);                       // and recover
  });
  it('a higher pop winds up deeper', () => {
    expect(ollie(true).setupCrouch).toBeGreaterThan(ollie(false).setupCrouch + 0.05);
  });
  it('time to ground', () => {
    expect(timeToGround(0, 3)).toBeCloseTo(6 / 9.81, 3);
    expect(timeToGround(0.5, 0)).toBeCloseTo(Math.sqrt(1 / 9.81), 3);
  });
  it('joint springs: braking tips the torso forward, a landing folds the back and throws the arms down', () => {
    const s = newSkater(); s.vz = -5; const m = newMotion(); m.pvz = -5;
    for (let i = 0; i < 30; i++) { stepSkater(s, I({ brake: true }), dt); stepMotion(m, s, [], dt); }
    expect(m.lagZ).toBeLessThan(-0.05);                 // rolling toward -z, the torso tips toward -z
    const l = newSkater(); const ml = newMotion(); l.grounded = false; l.y = 0.3; l.vy = -3; ml.pvy = -3;
    let maxFold = 0, maxDrop = 0;
    for (let i = 0; i < 40; i++) { stepSkater(l, I(), dt); stepMotion(ml, l, [], dt); maxFold = Math.max(maxFold, ml.fold); maxDrop = Math.max(maxDrop, ml.drop); }
    expect(maxFold).toBeGreaterThan(0.12); expect(maxDrop).toBeGreaterThan(0.25);
  });
});
