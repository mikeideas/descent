import { describe, it, expect } from 'vitest';
import { encode, decode, Track, roomCode, validRoom, riderOf, PACKET, DELAY, HZ, type Rider } from './net';
import { newSurfer, respawn, stepSurfer } from './sim';

const base = (): Rider => { const s = newSurfer(true); respawn(s, 0); return riderOf(s, 0.2); };
describe('riding with friends', () => {
  it('a rider survives the trip in 32 bytes', () => {
    const r = { ...base(), d: 12.34, sx: -7.5, th: -2.9, slide: 1.2, lean: -0.4, V: 11.3, h: 0.6, ya: 1.25, flip: -0.75, shuv: 0.5, spin: 2.2, phase: 0.4, caught: false, bail: true };
    const b = encode(r, 70000), o = decode(b)!; expect(b.byteLength).toBe(PACKET); expect(o.ms).toBe(70000 & 0xffff);
    for (const k of Object.keys(r) as (keyof Rider)[]) { const a = r[k], c = o.r[k]; if (typeof a === 'number') expect(Math.abs(a - (c as number))).toBeLessThan(0.06); else expect(c).toBe(a); }
  });
  it('throws away junk from a phone it cannot trust', () => {
    expect(decode(new ArrayBuffer(8))).toBeNull(); expect(decode(new ArrayBuffer(PACKET))).toBeNull();
    for (const [d, sx] of [[NaN, 0], [Infinity, 0], [1e9, 0], [0, 1e9]]) expect(decode(encode({ ...base(), d, sx }, 0))).toBeNull();
  });
  it('stays smooth and close over a bad line: 60-200 ms late, 15% lost, clock wrapping round', () => {
    let seed = 3; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
    const s = newSurfer(); respawn(s, 0); const tr = new Track(), truth: { t: number; d: number }[] = [], fly: { at: number; b: ArrayBuffer }[] = [];
    let jump = 0, err = 0, n = 0, last: number | null = null, lastAt = 0;
    for (let i = 0; i < 60 * 25; i++) {
      const t = i / 60; stepSurfer(s, { left: { x: 0, y: 0 }, right: { x: 0, y: 0 }, turn: Math.max(-1, Math.min(1, (s.sx - 1.4) * 1.2 + s.th * 2.5 + Math.sin(t))), push: s.d < 6, brake: s.d > 12, grabL: false, grabR: false }, 1 / 60);
      truth.push({ t, d: s.x - s.curlX });
      if (i % (60 / HZ) === 0 && rnd() > 0.15) { lastAt = Math.max(lastAt, t + 0.06 + rnd() * 0.14); fly.push({ at: lastAt, b: encode(riderOf(s, 0.1), t * 1000 + 60000) }); }
      while (fly.length && fly[0].at <= t) { const p = decode(fly.shift()!.b)!; tr.push(p, t + 500); }
      const r = tr.at(t + 500); if (!r || t < 2) continue;
      if (last !== null) jump = Math.max(jump, Math.abs(r.d - last)); last = r.d;
      const was = truth[Math.max(0, Math.round((t - DELAY - 0.07) * 60))]; err += Math.abs(was.d - r.d); n++;
    }
    console.log(`biggest step between frames ${jump.toFixed(3)} m, average error ${(err / n).toFixed(3)} m`);
    expect(jump).toBeLessThan(0.35); expect(err / n).toBeLessThan(0.25);
  });
  it('a restart up the beach is a cut, not a slide across the sand', () => {
    const tr = new Track(); tr.push(decode(encode({ ...base(), d: 5, sx: 1 }, 0))!, 1); tr.push(decode(encode({ ...base(), d: 55, sx: -34, mode: 'run' }, 100))!, 1.1);
    for (let t = 1; t < 1.5; t += 0.01) { const r = tr.at(t)!; expect(r.d < 7 || r.d > 50).toBe(true); }
  });
  it('room codes are valid and different', () => { const a = new Set(Array.from({ length: 200 }, () => roomCode())); expect(a.size).toBe(200); for (const c of a) expect(validRoom(c)).toBe(true); expect(validRoom('../x')).toBe(false); expect(validRoom(null)).toBe(false); });
});
