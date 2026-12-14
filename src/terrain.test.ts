import { describe, it, expect } from 'vitest';
import { heightAt, VALLEY_Z, PEAK_H, LAKE_R } from './terrain';

describe('terrain', () => {
  it('starts on a summit and ends at the lake floor', () => {
    expect(heightAt(0, 0)).toBeGreaterThan(PEAK_H * 0.9);
    expect(heightAt(0, VALLEY_Z)).toBe(0);
    expect(heightAt(LAKE_R * 0.5, VALLEY_Z)).toBe(0);
  });
  it('descends along the centre line', () => {
    let prev = heightAt(0, 0);
    for (let z = -1000; z >= -12000; z -= 1000) {
      const h = heightAt(0, z);
      expect(h).toBeLessThan(prev + 150); // ridges may bump, but the trend is down
      prev = h;
    }
    expect(heightAt(0, -12000)).toBeLessThan(heightAt(0, -2000));
  });
  it('is deterministic and finite', () => {
    expect(heightAt(123.4, -5678.9)).toBe(heightAt(123.4, -5678.9));
    expect(Number.isFinite(heightAt(-9000, 4000))).toBe(true);
  });
  it('has cliffs flanking the gorge opening', () => {
    expect(heightAt(600, -16800)).toBeGreaterThan(heightAt(0, -16800) + 1600);
  });
});
