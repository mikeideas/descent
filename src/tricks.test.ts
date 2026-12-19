import { describe, it, expect } from 'vitest';
import { newTricks, stepTricks, trickName, spinInput, leanInput, detectFlick, stanceSticks, type TrickInput, type TrickEvent } from './tricks';

const dt = 1 / 60;
const S = (nx: number, ny: number, tx: number, ty: number): TrickInput => ({ nose: { x: nx, y: ny }, tail: { x: tx, y: ty } });
const idle = S(0, 0, 0, 0);
/** a thumb flick of the nose stick over three frames (about 20 stick units per second) */
const flickNose = (dir: number): [number, TrickInput, boolean][] => [0.35, 0.7, 1].map((k) => [1, S(dir * k, -0.2 * k, 0, 0), false]);
function play(seq: [number, TrickInput, boolean][]) {
  const st = newTricks(), ev: TrickEvent[] = [];
  for (const [n, inp, g] of seq) for (let i = 0; i < n; i++) ev.push(...stepTricks(st, inp, g, dt));
  return { st, ev };
}
const landed = (ev: TrickEvent[]) => { const l = ev.find((e) => e.kind === 'land'); return l && l.kind === 'land' ? l.name : ev.find((e) => e.kind === 'bail') ? 'BAIL' : 'none'; };

describe('dual-stick tricks', () => {
  it('tail stick down then let go: ollie', () => {
    const { ev } = play([[10, S(0, 0, 0, 1), true], [1, idle, true], [50, idle, false], [1, idle, true]]);
    expect(ev[0]).toMatchObject({ kind: 'pop', nollie: false });
    expect(landed(ev)).toBe('Ollie');
  });
  it('both sticks down while set up pops higher', () => {
    const lo = play([[10, S(0, 0, 0, 1), true], [1, idle, true]]).ev[0], hi = play([[10, S(0, 1, 0, 1), true], [1, idle, true]]).ev[0];
    expect(lo.kind === 'pop' && hi.kind === 'pop' && hi.power > lo.power + 0.5).toBe(true);
  });
  it('nose stick UP then let go: nollie', () => {
    const { ev } = play([[10, S(0, -1, 0, 0), true], [1, idle, true], [50, idle, false], [1, idle, true]]);
    expect(landed(ev)).toBe('Nollie');
  });
  it('flick the nose stick to the heel side after the pop: kickflip; toe side: heelflip', () => {
    const k = play([[10, S(0, 0, 0, 1), true], [1, idle, true], [1, idle, false], ...flickNose(-1), [60, idle, false], [1, idle, true]]);
    expect(landed(k.ev)).toBe('Kickflip');
    const h = play([[10, S(0, 0, 0, 1), true], [1, idle, true], [1, idle, false], ...flickNose(1), [60, idle, false], [1, idle, true]]);
    expect(landed(h.ev)).toBe('Heelflip');
  });
  it('a pre-flick during the setup counts when the pop comes', () => {
    const { ev } = play([[8, S(0, 0, 0, 1), true], [1, S(-0.35, 0, 0, 1), true], [1, S(-0.7, 0, 0, 1), true], [1, S(-1, 0, 0, 1), true], [1, S(-1, 0, 0, 0), true], [60, idle, false], [1, idle, true]]);
    expect(landed(ev)).toBe('Kickflip');
  });
  it('the catch is automatic (Skater XL): holding the flick stick out still lands the flip', () => {
    const { ev } = play([[10, S(0, 0, 0, 1), true], [1, idle, true], [1, idle, false], [60, S(-1, -0.2, 0, 0), false], [1, S(-1, -0.2, 0, 0), true]]);
    expect(landed(ev)).toMatch(/Kickflip/);
  });
  it('landing while the board is still flipping is a bail', () => {
    const { ev } = play([[10, S(0, 0, 0, 1), true], [1, idle, true], [1, idle, false], [1, S(-1, 0, 0, 0), false], [8, idle, false], [1, idle, true]]);
    expect(landed(ev)).toBe('BAIL');
  });
  it('scooping the tail to the heel side while set up: pop shove-it (backside)', () => {
    const scoop: [number, TrickInput, boolean][] = [0, -0.2, -0.4, -0.6].map((x) => [1, S(0, 0, x, 0.95), true]);
    const { ev } = play([...scoop, [1, idle, true], [60, idle, false], [1, idle, true]]);
    expect(landed(ev)).toBe('Pop Shove-it');
  });
  it('kickflip plus a big backside scoop is a 360 flip', () => {
    const scoop: [number, TrickInput, boolean][] = [0, -0.4, -0.8, -1].map((x) => [1, S(0, 0, x, 0.6), true]);
    const { ev } = play([[4, S(0, 0, 0, 1), true], ...scoop, [1, idle, true], [1, idle, false], ...flickNose(-1), [70, idle, false], [1, idle, true]]);
    expect(landed(ev)).toBe('360 Flip');
  });
  it('both sticks the same way in the air (after the flick window) spin the body; land a 180', () => {
    const ease: [number, TrickInput, boolean][] = [0.2, 0.4, 0.6, 0.8].map((x) => [1, S(x, 0, x, 0), false]);
    const { st, ev } = play([[10, S(0, 0, 0, 1), true], [1, idle, true], [12, idle, false], ...ease, [20, S(0.9, 0, 0.9, 0), false], [40, idle, false], [1, idle, true]]);
    expect(landed(ev)).toMatch(/^FS 180 /);
    expect(Math.abs(st.lastSpin)).toBeGreaterThan(2.2);
  });
  it('grab while caught', () => {
    const st = newTricks(), ev: TrickEvent[] = [];
    for (let i = 0; i < 10; i++) ev.push(...stepTricks(st, S(0, 0, 0, 1), true, dt));
    ev.push(...stepTricks(st, idle, true, dt));
    for (let i = 0; i < 50; i++) ev.push(...stepTricks(st, { ...idle, grabR: i > 15 }, false, dt));
    ev.push(...stepTricks(st, idle, true, dt));
    expect(landed(ev)).toBe('Indy');
  });
  it('a whip across in one frame is a double flip', () => {
    const { ev } = play([[10, S(0, 0, 0, 1), true], [1, idle, true], [1, idle, false], [1, S(-1, 0, 0, 0), false], [90, idle, false], [1, idle, true]]);
    expect(landed(ev)).toBe('Double Kickflip');
  });
  it('front hand plain = melon; with the nose tweaked up (both sticks down) = nosegrab', () => {
    const run = (inp: (i: number) => TrickInput) => { const st = newTricks(), ev: TrickEvent[] = [];
      for (let i = 0; i < 10; i++) ev.push(...stepTricks(st, S(0, 0, 0, 1), true, dt)); ev.push(...stepTricks(st, idle, true, dt));
      for (let i = 0; i < 50; i++) ev.push(...stepTricks(st, inp(i), false, dt)); ev.push(...stepTricks(st, idle, true, dt)); return landed(ev); };
    expect(run((i) => ({ ...idle, grabL: i > 15 }))).toBe('Melon');
    expect(run((i) => (i > 12 ? { ...S(0, 0.3, 0, 0.3), grabL: i > 20 } : idle))).toBe('Nosegrab');
  });
  it('triggers spin the body in the air', () => {
    const { ev } = play([[10, S(0, 0, 0, 1), true], [1, idle, true], [27, { ...idle, turn: -1 }, false], [40, idle, false], [1, idle, true]]);
    expect(landed(ev)).toMatch(/^BS 180 /);
  });
  it('goofy: the left stick pops (down), the right stick flicks, and flicking it out to the right is the kickflip', () => {
    const G = (l: [number, number], r: [number, number]) => stanceSticks({ x: l[0], y: l[1] }, { x: r[0], y: r[1] }, 0, true);
    const { ev } = play([[10, G([0, 1], [0, 0]), true], [1, G([0, 0], [0, 0]), true], [1, G([0, 0], [0, 0]), false], [1, G([0, 0], [0.5, -0.1]), false], [1, G([0, 0], [1, -0.1]), false], [70, G([0, 0], [0, 0]), false], [1, G([0, 0], [0, 0]), true]]);
    expect(landed(ev)).toBe('Kickflip');
    expect(stanceSticks({ x: 0, y: 1 }, { x: 0, y: 0 }, 0, false).nose.y).toBe(1);   // regular: the left stick is the nose foot
  });
  it('helpers', () => {
    expect(trickName(1, 2, 0, false, '')).toBe('360 Flip');
    expect(trickName(-1, -1, Math.PI, true, '')).toBe('FS 180 Nollie Varial Heelflip');
    expect(spinInput(S(0.9, 0, 0.8, 0))).toBeGreaterThan(0.5);     // both sticks the same way
    expect(spinInput(S(0.9, 0, -0.8, 0))).toBe(0);                 // opposite = powerslide, not a turn
    expect(spinInput({ ...S(0, 0, 0, 0), turn: 0.7 })).toBeCloseTo(0.7);
    expect(leanInput(S(-0.6, 0, -0.8, 0))).toBeLessThan(-0.6);
    expect(leanInput(S(-0.9, 0, 0, 0))).toBe(0);                  // one stick alone only slides that foot
    expect(leanInput({ ...S(0, 0, 0, 0), turn: -0.5 })).toBeCloseTo(-0.5);
    expect(detectFlick({ x: 0, y: -1 }, { x: 0, y: 0 }, dt)).toBeNull();      // straight up is not a flip
  });
});
