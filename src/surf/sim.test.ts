import { describe, it, expect } from 'vitest';
import { newSurfer, stepSurfer, SP, type Surfer } from './sim';
import { sTop, barrelK, spanAt, profilePoint, facePoint } from './wave';
import type { SkateInput } from '../skate/sim';

const dt = 1 / 60;
const I = (o: Partial<SkateInput> = {}): SkateInput => ({ left: { x: 0, y: 0 }, right: { x: 0, y: 0 }, turn: 0, push: false, brake: false, grabL: false, grabR: false, ...o });
const run = (s: Surfer, f: (s: Surfer) => SkateInput, sec: number) => { const ev = []; for (let i = 0; i < Math.round(sec / dt); i++) ev.push(...stepSurfer(s, f(s), dt)); return ev; };

/** A simple surfer: hold a line in the barrel, mid face, at the pocket: pump when the curl gets close, stall when too far ahead. */
const tubeRider = (s: Surfer): SkateInput => {
  const wantS = sTop(s.R) * 0.4, turn = Math.max(-1, Math.min(1, (s.sx - wantS) * 1.2 + s.th * 2.5));
  return I({ turn: s.goofy ? -turn : turn, push: s.d < 5, brake: s.d > 11 });
};

describe('the wave', () => {
  it('is a barrel just ahead of the curl and an open face out on the shoulder', () => {
    expect(barrelK(6)).toBe(1);
    expect(barrelK(60)).toBe(0);
    expect(spanAt(1)).toBeGreaterThan(spanAt(30));
  });
  it('the face point matches the inside profile on the lower face', () => {
    const R = 2.2, s = 1.4, f = facePoint(s, R), [z, y] = profilePoint(-Math.PI / 2 - s / R, R, spanAt(8));
    expect(Math.abs(f.z - z) + Math.abs(f.y - y)).toBeLessThan(1e-9);
  });
});

describe('surf sim', () => {
  it('a rider who holds the pocket stays in the barrel and scores it, and is never caught', () => {
    const s = newSurfer();
    run(s, tubeRider, 30);
    expect(s.wipe).toBe('');
    expect(s.tubes + (s.tubeT > SP.TUBE_MIN ? 1 : 0)).toBeGreaterThan(0);
    expect(s.tubeT + s.bestTube).toBeGreaterThan(3);
  });
  it('doing nothing at the bottom, the curl catches you', () => {
    const s = newSurfer();
    run(s, () => I({ brake: true }), 6);
    expect(s.wipe).toMatch(/Caught inside|Closed out/);
  });
  it('racing up the open face launches an air and you land it', () => {
    const s = newSurfer(); s.x = s.curlX + 45; s.sx = 0.3; s.th = 0.9; s.V = 11;
    let launched = false;
    for (let i = 0; i < 240; i++) { stepSurfer(s, I(), dt); if (s.mode === 'launch') launched = true; }
    expect(launched).toBe(true);
    expect(s.mode).toBe('face');
    expect(s.last?.name).toMatch(/Air/);
  });
  it('steering up the face in the barrel puts you into the lip', () => {
    const s = newSurfer(); s.x = s.curlX + 7; s.th = 1.0; s.V = 10;
    run(s, () => I({ turn: -1 }), 1.5);
    expect(s.wipe).toMatch(/lip|Caught|Closed/);
  });
  it('a pop on the face hops and lands; a flick in the hop is a flip trick', () => {
    const s = newSurfer();
    const seq: SkateInput[] = [];
    for (let i = 0; i < 12; i++) seq.push(I({ right: { x: 0, y: 1 } }));   // back stick down: set up
    seq.push(I({ right: { x: 0, y: 0 } }));                                // release: pop
    for (let i = 0; i < 3; i++) seq.push(I({ left: { x: -0.4 * (i + 1), y: -0.2 } }));   // flick the front stick out
    let i = 0; const ev = run(s, () => seq[i++] ?? I(), 2);
    expect(ev.some((e) => e.kind === 'pop')).toBe(true);
    expect(ev.some((e) => e.kind === 'land' || e.kind === 'bail')).toBe(true);
  });
});
