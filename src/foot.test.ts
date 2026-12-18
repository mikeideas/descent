import { describe, it, expect } from 'vitest';
import { newFlight } from './flight';
import { stepFoot, newFoot, FOOT, JOG, SPRINT } from './foot';

const flat = () => 0, slope = (x: number, z: number) => -z * 0.5, wall = (x: number, z: number) => -z * 1.5; // wall: steep uphill when running toward -z? z negative => height positive
const mk = (h: (x: number, z: number) => number) => { const f = newFlight(); f.x = 0; f.z = 0; f.y = h(0, 0) + FOOT; f.vx = f.vz = f.vy = 0; f.grounded = true; f.yaw = 0; return f; };
const run = (f: ReturnType<typeof mk>, st: ReturnType<typeof newFoot>, secs: number, h: (x: number, z: number) => number, inp: Partial<Parameters<typeof stepFoot>[2]> = {}) => {
  for (let i = 0; i < secs * 60; i++) stepFoot(f, st, { fwd: 1, turn: 0, sprint: false, jump: false, ...inp }, 1 / 60, h);
};

describe('on foot', () => {
  it('jogs and sprints to their speeds', () => {
    let f = mk(flat), st = newFoot(); run(f, st, 2, flat); expect(Math.hypot(f.vx, f.vz)).toBeCloseTo(JOG, 0);
    f = mk(flat); st = newFoot(); run(f, st, 2, flat, { sprint: true }); expect(Math.hypot(f.vx, f.vz)).toBeCloseTo(SPRINT, 0);
  });
  it('stays on a slope and follows it', () => {
    const f = mk(slope), st = newFoot(); run(f, st, 3, slope);
    expect(f.grounded).toBe(true); expect(f.y).toBeCloseTo(slope(f.x, f.z) + FOOT, 1);
  });
  it('jumps, rises and lands', () => {
    const f = mk(flat), st = newFoot(); let peak = 0;
    for (let i = 0; i < 90; i++) { stepFoot(f, st, { fwd: 1, turn: 0, sprint: false, jump: i === 5 }, 1 / 60, flat); peak = Math.max(peak, f.y - FOOT); }
    expect(peak).toBeGreaterThan(2); expect(f.grounded).toBe(true);
  });
  it('slows on a very steep climb', () => {
    const f = mk(wall), st = newFoot(); run(f, st, 3, wall, { sprint: true });
    expect(Math.hypot(f.vx, f.vz)).toBeLessThan(SPRINT * 0.6);
  });
  it('walks off a cliff and falls', () => {
    const cliff = (x: number, z: number) => (z < -10 ? -30 : 0); const f = mk(cliff), st = newFoot(); run(f, st, 1.5, cliff);
    expect(f.grounded).toBe(false);
  });
});
