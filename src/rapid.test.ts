import { describe, it, expect } from 'vitest';
import { RAPID_Z0, RAPID_Z1, WAVE_SPACING, rapidX, waterMask, flowAt, flowDir, sweetSpot, waveHeight, wavePhase } from './rapid';
import { newFlight } from './flight';
import { stepCarve, attach } from './carve';

const mid = (RAPID_Z0 + RAPID_Z1) / 2;
describe('rapid', () => {
  it('has water mid-stream and none outside', () => {
    expect(waterMask(rapidX(mid), mid)).toBeCloseTo(1, 1);
    expect(waterMask(rapidX(mid) + 200, mid)).toBe(0);
    expect(waterMask(0, RAPID_Z0 + 500)).toBe(0);
    expect(waterMask(0, RAPID_Z1 - 500)).toBe(0);
  });
  it('flows downstream (toward -z), fastest mid-stream, still on dry land', () => {
    const [, fz] = flowAt(rapidX(mid), mid), [, fe] = flowAt(rapidX(mid) + 18, mid);
    expect(fz).toBeLessThan(0);
    expect(Math.abs(fz)).toBeGreaterThan(Math.abs(fe));
    expect(flowAt(rapidX(mid) + 300, mid)).toEqual([0, 0]);
    expect(flowDir(mid)[1]).toBeLessThan(-0.9);
  });
  it('waves repeat and the sweet spot sits on the upstream face', () => {
    const z = RAPID_Z0 - WAVE_SPACING * 3;
    expect(wavePhase(z)).toBeCloseTo(0, 5);
    expect(waveHeight(rapidX(z - WAVE_SPACING * 0.5), z - WAVE_SPACING * 0.5)).toBeGreaterThan(1);
    expect(sweetSpot(rapidX(z - WAVE_SPACING * 0.35), z - WAVE_SPACING * 0.35)).toBeGreaterThan(0.9);
    expect(sweetSpot(rapidX(z - WAVE_SPACING * 0.8), z - WAVE_SPACING * 0.8)).toBe(0);
  });
  it('current speeds up a rider in the water compared with the same ride on a flat dry bed', () => {
    const flat = () => 0;
    const ride = (flow: boolean) => {
      const f = newFlight(); f.x = rapidX(mid); f.z = mid; f.yaw = 0; f.vx = 0; f.vz = -15; attach(f, flat);
      for (let i = 0; i < 120; i++) stepCarve(f, 0, false, 1 / 60, flat, false, flow ? flowAt : undefined);
      return Math.hypot(f.vx, f.vz);
    };
    expect(ride(true)).toBeGreaterThan(ride(false) + 3);
  });
});
