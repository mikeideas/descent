// The camera promise, checked on every frame of real rides: behind the rider, out of the water, the whole board in the picture.
import { describe, it, expect } from 'vitest';
import { newChase, stepChase, inWater, type V3 } from './chaseCam';
import { newSurfer, stepSurfer, respawn, type Surfer } from './sim';
import { facePoint, sTop, SHORE, SHEET } from './wave';
import type { SkateInput } from '../skate/sim';

const dt = 1 / 60;
const I = (o: Partial<SkateInput> = {}): SkateInput => ({ left: { x: 0, y: 0 }, right: { x: 0, y: 0 }, turn: 0, push: false, brake: false, grabL: false, grabR: false, ...o });
/** The board's corners and the rider's head, as main.ts poses them (board along the line, swung by a slide). */
function body(s: Surfer): { board: V3[]; head: V3 } {
  const f = facePoint(Math.min(s.sx, sTop(s.R)), s.R), a = s.th, sl = s.slideA;
  const air = s.mode === 'launch', T = air ? { x: 1, y: 0, z: 0 } : { x: Math.cos(a), y: Math.sin(a) * f.ty, z: Math.sin(a) * f.tz }, n = air ? { x: 0, y: 1, z: 0 } : { x: 0, y: f.ny, z: f.nz };
  const B = { x: T.y * n.z - T.z * n.y, y: T.z * n.x - T.x * n.z, z: T.x * n.y - T.y * n.x }, c = Math.cos(sl), S = Math.sin(sl);
  const at = (l: number, w: number): V3 => ({ x: s.x + T.x * (l * c - w * S) + B.x * (l * S + w * c), y: s.y + T.y * (l * c - w * S) + B.y * (l * S + w * c), z: s.z + T.z * (l * c - w * S) + B.z * (l * S + w * c) });
  const u = Math.hypot(f.ny + 1.1, f.nz), foot = s.mode === 'run' || s.mode === 'drop' || s.mode === 'out';
  return { board: [at(0.67, 0), at(-0.67, 0), at(0.2, 0.26), at(0.2, -0.26), at(-0.45, 0.22), at(-0.45, -0.22)],
    head: { x: s.x, y: s.y + (foot || air ? 1.75 : (f.ny + 1.1) / u * 1.55), z: s.z + (foot || air ? 0 : f.nz / u * 1.55) } };
}
function watch(s: Surfer, drive: (s: Surfer, t: number) => SkateInput, sec: number, aspect: number, close = false) {
  const c = newChase(), o = { frames: 0, front: 0, wet: 0, cut: 0, jump: 0, near: 99, kinds: {} as Record<string, number> };
  let last: V3 | null = null, lx = 0, lsx = 0;
  for (let t = 0; t < sec; t += dt) {
    stepSurfer(s, drive(s, t), dt);
    const b = body(s);
    stepChase(c, { x: s.x, y: s.y, z: s.z, sx: s.sx, th: s.th, curlX: s.curlX, V: s.V, foot: s.mode === 'run' || s.mode === 'drop' || s.mode === 'out', launch: s.mode === 'launch', close }, b.board, b.head, aspect, dt);
    o.frames++; o.kinds[s.mode] = (o.kinds[s.mode] ?? 0) + 1;
    const f = facePoint(Math.min(s.sx, sTop(s.R)), s.R), vx = Math.cos(s.th), vy = Math.sin(s.th) * f.ty, vz = Math.sin(s.th) * f.tz;
    if ((c.pos.x - s.x) * vx + (s.mode === 'launch' ? 0 : (c.pos.y - s.y) * vy + (c.pos.z - s.z) * vz) > 0.3) o.front++;
    if (s.d > 1.5 && inWater(c.pos.x, c.pos.y, c.pos.z, s.curlX, 0.1)) o.wet++;
    // project every corner of the board
    const F = { x: c.look.x - c.pos.x, y: c.look.y - c.pos.y, z: c.look.z - c.pos.z }, rl = Math.hypot(F.x, F.z), T = Math.tan(c.fov * Math.PI / 360);
    const R = { x: -F.z / rl, z: F.x / rl }, U = { x: -R.z * F.y, y: rl, z: R.x * F.y };
    for (const p of b.board) { const q = { x: p.x - c.pos.x, y: p.y - c.pos.y, z: p.z - c.pos.z }, z = q.x * F.x + q.y * F.y + q.z * F.z;
      const u = (q.x * R.x + q.z * R.z) / z / T / aspect, v = (q.x * U.x + q.y * U.y + q.z * U.z) / z / T;
      if (z < 0.05 || Math.abs(u) > 1 || v < -0.65 || v > 1) { o.cut++; break; } }
    o.near = Math.min(o.near, Math.hypot(c.pos.x - s.x, c.pos.y - s.y, c.pos.z - s.z));
    if (last && Math.abs(s.x - lx) < 4 && Math.abs(s.sx - lsx) < 4) o.jump = Math.max(o.jump, Math.hypot(c.pos.x - last.x - (s.x - lx), c.pos.y - last.y, c.pos.z - last.z));
    last = c.pos; lx = s.x; lsx = s.sx;
  }
  return o;
}
const wave = (o: Partial<Surfer>) => { const s = newSurfer(); respawn(s, 0); Object.assign(s, o); if (o.x === undefined) s.x = s.curlX + 9; return s; };
/** Rides that wander everywhere: random turns, slides, stalls, tricks, from the beach on. */
const wild = (seed: number) => { let r = seed, x = 0, y = 0, sl = 0, br = false, next = 0, dropped = false; const rnd = () => (r = (r * 16807) % 2147483647) / 2147483647;
  return (s: Surfer, t: number): SkateInput => {
    if (s.mode === 'run') { const go = -s.sx < SHORE + SHEET - 0.4, i = I({ push: (t * 5) % 1 < 0.5, brake: go && !dropped }); dropped = go; return i; }
    if (t > next) { next = t + 0.2 + rnd() * 0.8; x = rnd() * 2 - 1; y = rnd() < 0.2 ? (rnd() < 0.5 ? 1 : -1) : 0; sl = rnd() < 0.25 ? rnd() * 2 - 1 : 0; br = rnd() < 0.2; }
    return I({ left: { x: Math.max(-1, Math.min(1, x - sl)), y }, right: { x: Math.max(-1, Math.min(1, x + sl)), y }, brake: br, push: rnd() < 0.5 }); }; };

describe('the camera stays behind and holds the board', () => {
  for (const [name, aspect] of [['portrait phone', 375 / 812], ['landscape phone', 812 / 375]] as const) {
    it(`${name}: 24 wild rides`, () => {
      const sum = { frames: 0, front: 0, wet: 0, cut: 0, jump: 0, near: 99, kinds: {} as Record<string, number> };
      for (let k = 1; k <= 24; k++) { const o = watch(newSurfer(k % 2 === 0), wild(k * 7919), 40, aspect, k % 3 === 0);
        sum.frames += o.frames; sum.front += o.front; sum.wet += o.wet; sum.cut += o.cut; sum.jump = Math.max(sum.jump, o.jump); sum.near = Math.min(sum.near, o.near); for (const m in o.kinds) sum.kinds[m] = (sum.kinds[m] ?? 0) + o.kinds[m]; }
      console.log(name, JSON.stringify(sum));
      expect(sum.cut).toBe(0);
      expect(sum.front / sum.frames).toBeLessThan(0.002);
      expect(sum.wet / sum.frames).toBeLessThan(0.01);
      expect(sum.jump).toBeLessThan(0.9);
    });
    it(`${name}: airs off the lip`, () => {
      let air = 0, wet = 0;
      for (const goofy of [false, true]) for (const x of [32, 40, 50]) for (const V of [9, 11, 13]) {
        const o = watch(wave({ x, sx: 0.5, V, th: 0.9, goofy }), () => I(), 2.5, aspect); air += o.kinds.launch ?? 0; wet += o.wet;
        expect(o.cut).toBe(0); expect(o.front).toBe(0); expect(o.jump).toBeLessThan(0.9);
      }
      console.log(name, 'air frames', air, 'wet', wet);
      expect(air).toBeGreaterThan(200); expect(wet).toBeLessThan(air * 0.1);
    });
    it(`${name}: a full cutback, and the curl right on your heels`, () => {
      const cut = watch(wave({ x: 30, sx: 1.6, V: 11, th: 0.3 }), (s) => I({ turn: s.th < 3 && s.th > -0.5 ? -1 : 0 }), 2.2, aspect);
      const curl = watch(wave({ x: 4, sx: 1.4, V: 8 }), (s) => I({ turn: Math.max(-1, Math.min(1, (s.sx - 1.4) * 1.2 + s.th * 2.5)) }), 3, aspect);
      console.log(name, 'cutback', JSON.stringify(cut), 'curl', JSON.stringify(curl));
      expect(cut.cut + curl.cut).toBe(0); expect(cut.front + curl.front).toBe(0);
    });
  }
});
