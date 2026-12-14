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
  it('a dive gains speed', () => {
    const f = newFlight(); f.vz = -80;
    const v0 = speedOf(f);
    for (let i = 0; i < 60 * 6; i++) stepFlight(f, -1, 0, false, 1 / 60);
    expect(speedOf(f)).toBeGreaterThan(v0 + 30);
  });
  it('pulling up from speed trades it for height, then the nose drops (no hover)', () => {
    const f = newFlight(); f.vz = -100; f.vy = -30; f.y = 5000;
    let maxY = f.y, minSpeed = 1e9;
    for (let i = 0; i < 60 * 14; i++) { stepFlight(f, 1, 0, false, 1 / 60); maxY = Math.max(maxY, f.y); minSpeed = Math.min(minSpeed, speedOf(f)); }
    expect(maxY).toBeGreaterThan(5010);
    expect(minSpeed).toBeGreaterThan(30);
  });
});
