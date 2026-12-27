import { describe, it, expect } from 'vitest';
import { SEC, RIB, FACE_IN, FACE_OUT, TUBE_A, TUBE_B, BODY, kindOf, caveOf, tubeP, tubeR, heightAt, floorY, centreX, lineAt, probe, spikesOf, gatesOf,
  newFlyer, stepFlyer, autopilot, sectionOf, TRIM, OPEN_DIVE, tubeOy, BAR_H } from './world';

describe('the mountain', () => {
  it('alternates caves and spike fields after an open start', () => {
    expect(kindOf(0)).toBe('open'); expect(kindOf(1)).toBe('cave'); expect(kindOf(2)).toBe('spikes'); expect(kindOf(3)).toBe('cave');
  });
  it('a rock rib walls off the whole gully over every cave', () => {
    for (const k of [1, 3, 9, 21]) for (let off = -300; off <= 300; off += 25) {
      const d = k * SEC + 560, x = centreX(d) + off;
      expect(heightAt(x, -d) - floorY(d)).toBeGreaterThan(RIB - 90);
    }
  });
  it('the tunnel stays under the rib and breaks the surface only at its two mouths', () => {
    for (const k of [1, 3, 9, 21]) {
      const c = caveOf(k)!;
      for (let u = FACE_IN + 30; u <= FACE_OUT - 30; u += 10) { const p = tubeP(c, u); expect(heightAt(p[0], p[2]) - p[1]).toBeGreaterThan(tubeR(c, u) + 15); }
      const a = tubeP(c, TUBE_A), b = tubeP(c, TUBE_B);
      expect(a[1]).toBeGreaterThan(heightAt(a[0], a[2])); expect(b[1]).toBeGreaterThan(heightAt(b[0], b[2]));
    }
  });
  it('inside the tunnel is free, the rock beside it is not, and there is no flying over the rib at the mouth', () => {
    const c = caveOf(1)!, p = tubeP(c, 560);
    expect(probe(p[0], p[1], p[2]).hit).toBe('');
    expect(probe(p[0], p[1], p[2]).inTube).toBe(true);
    expect(probe(p[0] + tubeR(c, 560) + 30, p[1], p[2]).hit).not.toBe('');
    const m = tubeP(c, 400);
    expect(probe(m[0], m[1] + tubeR(c, 400) + 20, m[2]).hit).not.toBe('');
  });
  it('every spike fence has a gate, and the guide line passes through it', () => {
    for (const k of [0, 2, 4, 14, 30]) for (const g of gatesOf(k)) {
      const d = k * SEC + g.u, a = lineAt(d);
      expect(Math.abs(a.x - centreX(d) - g.off)).toBeLessThan(1);
      expect(probe(a.x, a.y, -d).near).toBeGreaterThan(8);
    }
    expect(spikesOf(2).length).toBeGreaterThan(100);
  });
  it('the spikes on screen at once fit the one instanced mesh (1000)', () => {
    for (let k = 0; k < 40; k++) { let n = 0; for (let i = k - 1; i <= k + 3; i++) n += spikesOf(i).length; expect(n).toBeLessThan(1000); }
  });
  it('the guide line never touches rock or a spike, for 40 km', () => {
    for (let d = 0; d < 40 * SEC; d += 2) { const a = lineAt(d), q = probe(a.x, a.y, -d, BODY + 3); if (q.hit) throw new Error(`line hits ${q.hit} at d=${d}`); }
  });
  it('the course can be flown: the autopilot gets 30 km down it without a crash', () => {
    const f = newFlyer(0); let t = 0, minSpeed = 999, maxSpeed = 0;
    while (-f.z < 30 * SEC && t < 600) {
      const q = probe(f.x, f.y, f.z);
      if (q.hit) throw new Error(`autopilot hit ${q.hit} at d=${(-f.z).toFixed(0)} (section ${sectionOf(-f.z)}, ${kindOf(sectionOf(-f.z))})`);
      const a = autopilot(f); stepFlyer(f, a.pitch, a.roll, 1 / 60, q.inTube ? 0 : q.agl, a.tuck); t += 1 / 60;
      minSpeed = Math.min(minSpeed, f.speed); maxSpeed = Math.max(maxSpeed, f.speed);
    }
    expect(-f.z).toBeGreaterThanOrEqual(30 * SEC);
    expect(minSpeed).toBeGreaterThan(70); expect(maxSpeed).toBeLessThan(300);
  });
  it('closing the wings dives steeper and flies faster; spread, they cannot follow a cave plunge', () => {
    const open = newFlyer(0), shut = newFlyer(0);
    for (let i = 0; i < 480; i++) { stepFlyer(open, -1, 0, 1 / 60, 40, 0); stepFlyer(shut, -1, 0, 1 / 60, 40, 1); }
    expect(open.gamma).toBeGreaterThan(OPEN_DIVE - 0.01); expect(shut.gamma).toBeLessThan(OPEN_DIVE - 0.4); expect(shut.speed).toBeGreaterThan(open.speed + 30);
    for (const k of [1, 3, 9, 21]) {
      const c = caveOf(k)!; let steep = 0;
      for (let u = 400; u < 500; u += 2) { const a = tubeP(c, u), b = tubeP(c, u + 2); steep = Math.min(steep, Math.atan2(b[1] - a[1], Math.hypot(b[0] - a[0], b[2] - a[2]))); }
      expect(steep).toBeLessThan(OPEN_DIVE - 0.08);
      expect(tubeOy(c, 500)).toBeLessThan(0);
    }
  });
  it('a bar gate can only be passed low: the line ducks under the bottom beam, and above it is blocked', () => {
    const k = 2, g = gatesOf(k).find((x) => x.kind === 'bar')!, d = k * SEC + g.u, a = lineAt(d);
    expect(a.y - floorY(d)).toBeLessThan(BAR_H - 20);
    for (let h = BAR_H + 6; h < 125; h += 24) expect(probe(a.x, floorY(d) + h, -d).hit).toBe('spike');
  });
  it('hands off, the suit glides parallel to the slope at its cruising speed; pulling up cannot climb the rib', () => {
    const f = newFlyer(0); for (let i = 0; i < 600; i++) stepFlyer(f, 0, 0, 1 / 60, 40);
    expect(f.gamma).toBeCloseTo(TRIM, 2); expect(f.speed).toBeGreaterThan(112); expect(f.speed).toBeLessThan(130);
    const g = newFlyer(0); let top = -1e9, agl = 40;
    for (let i = 0; i < 1200; i++) { stepFlyer(g, 1, 0, 1 / 60, agl); agl = g.y - heightAt(g.x, g.z); top = Math.max(top, agl); if (agl < 2) break; }
    expect(top).toBeLessThan(RIB - 120);
    const t = newFlyer(3000); for (let i = 0; i < 600; i++) stepFlyer(t, 0, 1, 1 / 60, 40);
    expect(Math.abs(t.yaw)).toBeLessThan(1.6);   // a held turn never points back up the mountain
  });
});
