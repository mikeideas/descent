import { describe, it, expect } from 'vitest';
import { newFlight, stepFlight } from './flight';
import { stepCarve, tryLand, jump, attach, speedGround, RIDE_HEIGHT } from './carve';

const slope = (x: number, z: number) => 1000 + z * 0.25;          // falls 0.25 per unit towards -z
const cliff = (x: number, z: number) => (z > -300 ? 1000 + z * 0.1 : 400 + z * 0.1); // drop at z=-300

function rider(h: (x: number, z: number) => number) {
  const f = newFlight(); f.vz = -20; attach(f, h); return f;
}
function run(f: ReturnType<typeof newFlight>, h: (x: number, z: number) => number, sec: number, roll = 0) {
  for (let i = 0; i < sec * 60; i++) {
    if (f.grounded) stepCarve(f, roll, false, 1 / 60, h);
    else { stepFlight(f, 0, 0, false, 1 / 60); tryLand(f, h); }
  }
  return f;
}

describe('carve', () => {
  it('speeds up downhill, stays on the surface, stays finite', () => {
    const f = run(rider(slope), slope, 10);
    expect(f.grounded).toBe(true);
    expect(f.y).toBeCloseTo(slope(f.x, f.z) + RIDE_HEIGHT, 3);
    expect(speedGround(f)).toBeGreaterThan(20);
    expect(Number.isFinite(speedGround(f))).toBe(true);
  });
  it('steers', () => {
    expect(Math.abs(run(rider(slope), slope, 3, 1).yaw)).toBeGreaterThan(0.5);
  });
  it('is deterministic', () => {
    expect(run(rider(slope), slope, 5, 0.3)).toEqual(run(rider(slope), slope, 5, 0.3));
  });
  it('launches off a cliff lip and lands again', () => {
    const f = newFlight(); f.vz = -45; f.z = -200; attach(f, cliff);
    let wasAir = false, landed = false;
    for (let i = 0; i < 60 * 90; i++) {
      if (f.grounded) { stepCarve(f, 0, false, 1 / 60, cliff); if (wasAir) landed = true; }
      else { wasAir = true; stepFlight(f, 0, 0, false, 1 / 60); tryLand(f, cliff); }
    }
    expect(wasAir).toBe(true);
    expect(landed).toBe(true);
  });
  it('jump leaves the ground', () => {
    const f = rider(slope); jump(f);
    expect(f.grounded).toBe(false);
    expect(f.vy).toBeGreaterThan(10);
  });
});
