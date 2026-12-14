import { describe, it, expect } from 'vitest';
import { newFlight, stepFlight, speedOf } from './flight';

function run(seconds: number, pitch = 0, roll = 0, flare = false) {
  const f = newFlight();
  for (let i = 0; i < seconds * 60; i++) stepFlight(f, pitch, roll, flare, 1 / 60);
  return f;
}

describe('flight', () => {
  it('is deterministic', () => {
    expect(run(10)).toEqual(run(10));
  });
  it('descends on average and stays finite', () => {
    const f = run(30);
    expect(f.y).toBeLessThan(400);
    expect(Number.isFinite(speedOf(f))).toBe(true);
    expect(speedOf(f)).toBeLessThan(200);
  });
  it('flare slows the being', () => {
    expect(speedOf(run(8, 0, 0, true))).toBeLessThan(speedOf(run(8)));
  });
  it('banking turns the heading', () => {
    expect(Math.abs(run(5, 0, 1).yaw)).toBeGreaterThan(0.2);
  });
});
