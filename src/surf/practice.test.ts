// Practice runs: a sloppy-thumb rider runs in, drops, skims out and surfs, carving and pumping with both sticks the way thumbs
// on glass really move: each thumb arcs up or down as it pushes sideways, jitters, and now and then lifts off (the stick snaps
// to centre). It never means to pop or flip, so any pop, flip or trick bail is an accident. 30 rides with different thumbs.
import { describe, it, expect } from 'vitest';
import { newSurfer, stepSurfer, type Surfer } from './sim';
import { sTop, peelAt, SHORE, SHEET } from './wave';
import type { SkateInput } from '../skate/sim';

const dt = 1 / 60;
const rng = (seed: number) => () => { seed = (seed * 1664525 + 1013904223) >>> 0; return seed / 4294967296; };

export function practiceRide(seed: number, sec = 40, log?: string[]) {
  const r = rng(seed); for (let k = 0; k < 8; k++) r();   // stir: neighbouring seeds start apart
  const arcL = (r() * 0.75) * (r() < 0.5 ? -1 : 1), arcR = (r() * 0.75) * (r() < 0.5 ? -1 : 1);   // how each thumb curls as it slides sideways
  const pumpHalf = 0.32 + r() * 0.2, jit = 0.05 + r() * 0.08, tapHz = 3.5 + r() * 2.5;
  const s = newSurfer(r() < 0.5);
  let t = 0, dropped = false, liftL = 0, liftR = 0;
  const out = { pops: 0, flips: 0, trickBails: 0, wipes: [] as string[], barrel: 0, rides: 0, best: 0, clean: 0, names: new Set<string>() };
  let lastMode = s.mode;
  for (let i = 0; i < sec / dt; i++) {
    t += dt;
    let inp: SkateInput = { left: { x: 0, y: 0 }, right: { x: 0, y: 0 }, turn: 0, push: false, brake: false, grabL: false, grabR: false };
    if (s.mode === 'run') {
      const go = -s.sx < SHORE + SHEET - 0.2 - r() * 0.6;
      inp.push = (t * tapHz) % 1 < 0.5; inp.brake = go && !dropped; dropped = go;
    } else if (s.mode === 'face' || s.mode === 'hop' || s.mode === 'launch') {
      const wantS = sTop(s.R) * 0.4;
      const wantTh = s.sx < -3 ? 0.8 : s.sx < 0.3 ? 0.45 : Math.max(-0.6, Math.min(0.6, -(s.sx - wantS) * 0.8));
      const steer = Math.max(-1, Math.min(1, (s.th - wantTh) * 2.5));
      const pump = s.sx > 0 && s.sx < sTop(s.R) * 0.6 && s.d < 8 && s.V < peelAt(s.curlX) + 0.5 ? 0.9 * Math.sin(Math.PI * t / pumpHalf) : 0;   // pump low on the face, on the drop
      // carve intent: both thumbs the same way
      const c = Math.max(-1, Math.min(1, steer * 0.5 + pump));   // the game reads both sticks right as the same turn in either stance
      if (r() < dt / 2.5) liftL = 0.08 + r() * 0.1; if (r() < dt / 2.5) liftR = 0.08 + r() * 0.1;
      const thumb = (arc: number, lift: number) => {
        if (lift > 0) return { x: 0, y: 0 };
        let x = c + (r() - 0.5) * 2 * jit, y = Math.abs(c) * arc + (r() - 0.5) * 2 * jit;
        const m = Math.hypot(x, y); if (m > 1) { x /= m; y /= m; }
        return { x, y };
      };
      inp.left = thumb(arcL, liftL); inp.right = thumb(arcR, liftR);
      liftL = Math.max(0, liftL - dt); liftR = Math.max(0, liftR - dt);
      inp.brake = s.sx > 0 && s.d > 10 && s.V > peelAt(s.curlX) * 0.95;   // ahead of the barrel: stall back into it
    }
    const ev = stepSurfer(s, inp, dt);
    if (log && s.mode === 'face') { log.push(`t${t.toFixed(2)} sx${s.sx.toFixed(2)}/${sTop(s.R).toFixed(2)} th${s.th.toFixed(2)} V${s.V.toFixed(1)} d${s.d.toFixed(1)} pk${s.pumpOn.toFixed(1)} x${inp.left.x.toFixed(2)} ${s.wipe}`); if (log.length > 400) log.shift(); if (s.wipe) break; }
    for (const e of ev) {
      if (e.kind === 'pop') out.pops++;
      if (e.kind === 'land' && /flip|Shove|Shuv|Heel|Kick/i.test(e.name)) { out.flips++; out.names.add(e.name); }
    }
    if (s.mode === 'face' && lastMode === 'drop') out.rides++;
    if (s.inTube) out.barrel += dt;
    if (s.bailT > 0 && s.wipe && out.wipes[out.wipes.length - 1] !== s.wipe + '@' + out.rides) { out.wipes.push(s.wipe + '@' + out.rides); if (/Wiped out/.test(s.wipe)) out.trickBails++; }
    out.best = Math.max(out.best, s.bestRide);
    lastMode = s.mode;
  }
  return out;
}

describe('30 practice rides with sloppy thumbs', () => {
  it('carving and pumping never set off a pop or a flip by accident', () => {
    let pops = 0, flips = 0, bails = 0, barrel = 0, rides = 0; const wipes: Record<string, number> = {};
    for (let k = 1; k <= 30; k++) {
      const o = practiceRide(k * 7919);
      pops += o.pops; flips += o.flips; bails += o.trickBails; barrel += o.barrel; rides += o.rides;
      for (const w of o.wipes) { const n = w.split('@')[0]; wipes[n] = (wipes[n] ?? 0) + 1; }
    }
    console.log(`30 sessions x 40 s: rides ${rides}, accidental pops ${pops}, flips ${flips}, trick bails ${bails}, barrel ${barrel.toFixed(0)} s total, wipeouts ${JSON.stringify(wipes)}`);
    expect(pops).toBe(0);
    expect(flips).toBe(0);
    expect(bails).toBe(0);
    expect(barrel / 30).toBeGreaterThan(8);
  });
});
void (0 as unknown as Surfer);
