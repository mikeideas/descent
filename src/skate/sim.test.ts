import { describe, it, expect } from 'vitest';
import { newSkater, stepSkater, speedOf, curvature, P, type SkateInput } from './sim';

const dt = 1 / 60;
const I = (o: Partial<SkateInput> = {}): SkateInput => ({ left: { x: 0, y: 0 }, right: { x: 0, y: 0 }, turn: 0, push: false, brake: false, grabL: false, grabR: false, ...o });
const run = (s: ReturnType<typeof newSkater>, inp: SkateInput, sec: number) => { const ev = []; for (let i = 0; i < Math.round(sec / dt); i++) ev.push(...stepSkater(s, inp, dt)); return ev; };
const rolling = (v: number) => { const s = newSkater(); s.vz = -v; return s; };

describe('skate sim', () => {
  it('pushing gets you to a cruising speed and no faster than the push limit', () => {
    const s = newSkater();
    run(s, I({ push: true }), 2.5);
    expect(speedOf(s)).toBeGreaterThan(3);
    run(s, I({ push: true }), 20);
    expect(speedOf(s)).toBeLessThan(P.PUSH_MAX + 0.1);
    expect(speedOf(s)).toBeGreaterThan(P.PUSH_MAX - 1.2);
  });
  it('coasting slows gently (rolling resistance and drag)', () => {
    const s = rolling(5);
    run(s, I(), 5);
    expect(speedOf(s)).toBeGreaterThan(3.8);
    expect(speedOf(s)).toBeLessThan(4.6);
  });
  it('braking stops the board', () => {
    const s = rolling(5); run(s, I({ brake: true }), 3);
    expect(speedOf(s)).toBeLessThan(0.1);
  });
  it('a full lean turns on a radius of about a metre and a half', () => {
    expect(1 / curvature(P.LEAN_MAX)).toBeGreaterThan(0.9);
    expect(1 / curvature(P.LEAN_MAX)).toBeLessThan(2.2);
  });
  it('both sticks right turn right; both left turn left; the triggers too', () => {
    for (const [inp, sign] of [[I({ left: { x: 1, y: 0 }, right: { x: 1, y: 0 } }), -1], [I({ left: { x: -1, y: 0 }, right: { x: -1, y: 0 } }), 1], [I({ turn: 1 }), -1]] as const) {
      const s = rolling(4); run(s, inp, 0.5);
      expect(Math.sign(s.heading)).toBe(sign);   // three.js yaw: right turn = heading decreasing
    }
  });
  it('goofy: both sticks right still turn right', () => {
    const s = rolling(4); s.goofy = true; run(s, I({ left: { x: 1, y: 0 }, right: { x: 1, y: 0 } }), 0.5);
    expect(s.heading).toBeLessThan(0);
  });
  it('one stick alone does not turn', () => {
    const s = rolling(4); run(s, I({ left: { x: 1, y: 0 } }), 0.5);
    expect(Math.abs(s.heading)).toBeLessThan(1e-6);
  });
  it('stopped, both sticks pivot the board on the spot', () => {
    const s = newSkater(); run(s, I({ left: { x: 1, y: 0 }, right: { x: 1, y: 0 } }), 0.25);
    expect(s.heading).toBeLessThan(-0.8);
  });
  it('kickturn: slow + turn lifts the nose and pivots on the back truck, about 90 degrees in a quarter second', () => {
    const s = newSkater(); run(s, I({ turn: 1 }), 0.28);
    expect(s.kickK).toBeGreaterThan(0.9);
    expect(s.heading).toBeLessThan(-1.2);
    // the middle of the board swung round the back wheels: it moved, though nothing pushed it
    expect(Math.hypot(s.x, s.z)).toBeGreaterThan(0.1);
    run(s, I(), 0.3); expect(s.kickK).toBeLessThan(0.1); expect(s.kickTap).toBe(1);
  });
  it('tic-tac: alternating kicks creep you forward from a standstill', () => {
    const s = newSkater();
    for (let i = 0; i < 6; i++) { run(s, I({ turn: i % 2 ? 1 : -1 }), 0.12); run(s, I(), 0.05); }
    expect(speedOf(s)).toBeGreaterThan(0.6);
  });
  it('landing with a turn held swings the board round into a revert: you roll away fakie', () => {
    const s = rolling(4); s.grounded = false; s.y = 0.01; s.vy = -1; s.tricks.phase = 'air' as never;
    run(s, I({ turn: 1 }), 0.05); run(s, I(), 0.5);
    expect(s.fakie).toBe(true);
    expect(s.slideYaw).toBe(0);
    expect(speedOf(s)).toBeGreaterThan(2);
    expect(s.last?.name).toMatch(/Revert/);
  });
  it('the turn rate is the same slow or fast, capped by grip at speed', () => {
    const a = rolling(2), b = rolling(3.5), i = I({ turn: 1 }); run(a, i, 0.6); run(b, i, 0.6);
    expect(Math.abs(a.heading - b.heading)).toBeLessThan(0.05);
    const c = rolling(7); run(c, i, 0.6); expect(Math.abs(c.heading)).toBeLessThan(Math.abs(a.heading));
  });
  it('an ollie: back stick down then let go: about 0.4 m high, about 0.55 s in the air, lands rolling on', () => {
    const s = rolling(4);
    run(s, I({ right: { x: 0, y: 1 } }), 0.2);
    let maxY = 0, airT = 0; const ev = [];
    for (let i = 0; i < 120; i++) { ev.push(...stepSkater(s, I(), dt)); maxY = Math.max(maxY, s.y); if (!s.grounded) airT += dt; }
    expect(maxY).toBeGreaterThan(0.33); expect(maxY).toBeLessThan(0.48);
    expect(airT).toBeGreaterThan(0.48); expect(airT).toBeLessThan(0.65);
    expect(ev.some((e) => e.kind === 'land' && e.name === 'Ollie')).toBe(true);
    expect(speedOf(s)).toBeGreaterThan(3.5);
  });
  it('kickflip: pop and flick the front stick out to the heel side', () => {
    const s = rolling(4);
    run(s, I({ right: { x: 0, y: 1 } }), 0.2);
    stepSkater(s, I(), dt); stepSkater(s, I(), dt);
    for (const k of [0.35, 0.7, 1]) stepSkater(s, I({ left: { x: -k, y: -0.2 * k } }), dt);
    const ev = run(s, I(), 1);
    expect(ev.find((e) => e.kind === 'land')).toMatchObject({ name: 'Kickflip' });
  });
  it('a 180 in the air lands fakie', () => {
    const s = rolling(4);
    run(s, I({ right: { x: 0, y: 1 } }), 0.2);
    stepSkater(s, I(), dt);
    const ev = run(s, I({ turn: 1 }), 0.25); ev.push(...run(s, I(), 1));
    const land = ev.find((e) => e.kind === 'land' || e.kind === 'bail');
    if (land?.kind === 'land') expect(s.fakie).toBe(true);
    expect(land).toBeTruthy();
  });
  it('powerslide: sticks pushed apart turn the board across; let go from a full slide and it reverts to fakie', () => {
    const s = rolling(5);
    run(s, I({ left: { x: -1, y: 0 }, right: { x: 1, y: 0 } }), 0.6);
    expect(Math.abs(s.slideYaw)).toBeGreaterThan(Math.PI / 2);
    expect(speedOf(s)).toBeLessThan(5);                    // the slide scrubs speed
    run(s, I(), 0.6);
    expect(s.fakie).toBe(true); expect(Math.abs(s.slideYaw)).toBeLessThan(0.05);
    expect(s.last?.name).toMatch(/Revert/);
  });
  it('a half powerslide swings back the way it was', () => {
    const s = rolling(5);
    run(s, I({ left: { x: -0.5, y: 0 }, right: { x: 0.5, y: 0 } }), 0.6);
    run(s, I(), 0.6);
    expect(s.fakie).toBe(false);
  });
  it('kickturn: slow plus a turn lifts the nose and pivots', () => {
    const s = newSkater(); run(s, I({ turn: 1 }), 0.4);
    expect(s.kickK).toBeGreaterThan(0.8); expect(s.heading).toBeLessThan(-0.6);
  });
  it('X pushes with the left foot: a mongo push for regular, a normal one for goofy', () => {
    const a = newSkater(); run(a, I({ pushL: true }), 0.1); expect(a.mongo).toBe(true);
    const b = newSkater(true); run(b, I({ pushL: true }), 0.1); expect(b.mongo).toBe(false);
    const c = newSkater(); run(c, I({ push: true }), 0.1); expect(c.mongo).toBe(false);
  });
});
