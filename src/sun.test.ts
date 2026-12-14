import { describe, it, expect } from 'vitest';
import { sunAt } from './sun';

describe('sun', () => {
  it('starts high behind and tiny', () => {
    const s = sunAt(0);
    expect(s.elevationDeg).toBeCloseTo(70, 0);
    expect(s.azimuthDeg).toBeCloseTo(180, 0);
    expect(s.diameterDeg).toBeCloseTo(0.5, 1);
  });
  it('ends half-sunk, dead ahead and at least 10 degrees across', () => {
    const s = sunAt(1);
    expect(s.elevationDeg).toBeLessThan(0);
    expect(s.azimuthDeg).toBeCloseTo(0, 0);
    expect(s.diameterDeg).toBeGreaterThanOrEqual(10);
  });
  it('only grows and sinks', () => {
    let prev = sunAt(0);
    for (let i = 1; i <= 100; i++) {
      const s = sunAt(i / 100);
      expect(s.diameterDeg).toBeGreaterThanOrEqual(prev.diameterDeg);
      expect(s.elevationDeg).toBeLessThanOrEqual(prev.elevationDeg);
      prev = s;
    }
  });
});
