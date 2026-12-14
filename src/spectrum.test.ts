import { describe, it, expect } from 'vitest';
import { Spectrum, TARGETS } from './spectrum';

describe('Spectrum', () => {
  it('idles without drifting (no hue cycling)', () => {
    const s = new Spectrum();
    const a = s.toRGB();
    for (let i = 0; i < 600; i++) s.update(1 / 60);
    const b = s.toRGB();
    for (let k = 0; k < 3; k++) expect(Math.abs(a[k] - b[k])).toBeLessThan(0.05);
  });

  it('moves toward an event and settles near its target color', () => {
    const s = new Spectrum();
    const before = s.toRGB();
    s.trigger('dive');
    for (let i = 0; i < 300; i++) s.update(1 / 60);
    const after = s.toRGB();
    expect(after[2]).toBeGreaterThan(before[2]); // dive pushes toward blue
    const t = new Spectrum(); t.lobes = TARGETS.dive.map((l) => ({ ...l }));
    while (t.lobes.length < 4) t.lobes.push({ center: 470, width: 35, amp: 0 });
    const want = t.toRGB();
    for (let k = 0; k < 3; k++) expect(Math.abs(after[k] - want[k])).toBeLessThan(0.05);
  });

  it('never overshoots amp below zero', () => {
    const s = new Spectrum();
    s.trigger('dislodge');
    for (let i = 0; i < 120; i++) { s.update(1 / 60); s.lobes.forEach((l) => expect(l.amp).toBeGreaterThan(-0.05)); }
  });
});
