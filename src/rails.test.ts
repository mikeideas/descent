import { describe, it, expect } from 'vitest';
import { makeRails, nearRail, grindName, RAIL_H, LEDGE_H } from './rails';
import { heightAt } from './terrain';

describe('rails and grinds', () => {
  const rails = makeRails();
  it('lays rails down the run, each sitting about its height above the ground all along', () => {
    expect(rails.length).toBeGreaterThan(20);
    for (const r of rails) for (let k = 0; k <= 10; k++) {
      const u = k / 10, x = r.ax + (r.bx - r.ax) * u, z = r.az + (r.bz - r.az) * u, y = r.ay + (r.by - r.ay) * u;
      const h = r.ledge ? LEDGE_H : RAIL_H;
      expect(y - heightAt(x, z)).toBeGreaterThan(h - 1.0); expect(y - heightAt(x, z)).toBeLessThan(h + 1.0);
    }
  });
  it('finds the closest point on a rail', () => {
    const r = rails[0], n = nearRail(r, (r.ax + r.bx) / 2 + 0.5, (r.az + r.bz) / 2);
    expect(n).not.toBeNull(); expect(n!.dist).toBeLessThan(0.6);
    expect(nearRail(r, r.ax, r.az + 50)).toBeNull();
  });
  it('names grinds from the board angle and the feet', () => {
    const c = { x: 0, y: 0 };
    expect(grindName(0, c, c, false)).toMatch(/50-50/);
    expect(grindName(0, c, { x: 0, y: 0.6 }, false)).toMatch(/5-0/);
    expect(grindName(0.05, { x: 0, y: -0.6 }, c, false)).toMatch(/Nosegrind/);
    expect(grindName(0.4, { x: 0, y: -0.6 }, c, false)).toMatch(/Crooked/);
    expect(grindName(Math.PI / 2, c, c, false)).toMatch(/Boardslide/);
    expect(grindName(-Math.PI / 2, c, c, true)).toMatch(/BS Lipslide/);
    expect(grindName(Math.PI, c, c, false)).toMatch(/50-50/);       // backwards along it: same family
  });
});
