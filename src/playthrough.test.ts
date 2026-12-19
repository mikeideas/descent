import { describe, it, expect } from 'vitest';
import { newFlight, stepFlight } from './flight';
import { stepCarve, tryLand, attach, fallAssist, jump, RIDE_HEIGHT } from './carve';
import { heightAt, pathX } from './terrain';
import { newTricks, stepTricks, leanInput, type TrickInput, type TrickEvent } from './tricks';

// Rides the real terrain with the real physics (as main.ts does, without wings) and performs tricks with scripted thumbs.
// Proves the tricks are landable: the air time after a pop is long enough for the board to turn and be caught.
const dt = 1 / 60;
const S = (nx: number, ny: number, tx: number, ty: number): TrickInput => ({ nose: { x: nx, y: ny }, tail: { x: tx, y: ty } });
const idle = S(0, 0, 0, 0);

function ride(startZ: number, script: (t: number, airT: number) => TrickInput) {
  const f = newFlight(); f.z = startZ; f.x = pathX(startZ); f.vz = -60; attach(f, heightAt);
  const st = newTricks(), ev: TrickEvent[] = [];
  let t = 0, popAt = -1, airMax = 0;
  for (; t < 8; t += dt) {
    const inp = script(t, st.phase === 'air' ? st.airT : 0);
    if (f.grounded) stepCarve(f, leanInput(inp), false, dt, heightAt);
    else { stepFlight(f, 0, 0, false, dt, false); fallAssist(f, heightAt, dt); tryLand(f, heightAt); const g = heightAt(f.x, f.z) + RIDE_HEIGHT; if (f.y < g) f.y = g; }
    for (const e of stepTricks(st, inp, f.grounded, dt)) {
      ev.push(e);
      if (e.kind === 'pop') { jump(f, 7.5 + 5.5 * e.power); popAt = t; }
    }
    if (st.phase === 'air') airMax = Math.max(airMax, st.airT);
    if (ev.some((e) => e.kind === 'land' || e.kind === 'bail')) break;
  }
  return { ev, popAt, airMax };
}
const result = (ev: TrickEvent[]) => { const l = ev.find((e) => e.kind === 'land'); return l && l.kind === 'land' ? l.name : ev.find((e) => e.kind === 'bail') ? 'BAIL' : 'none'; };
// thumb scripts, by time: set the tail up, let go at 0.4 s, flick at 0.45 s
const popAt = 0.4;
const ollie = (t: number) => (t < popAt ? S(0, 0, 0, 1) : idle);
const highOllie = (t: number) => (t < popAt ? S(0, 1, 0, 1) : idle);
const kickflip = (t: number) => (t < popAt ? S(0, 0.8, 0, 1) : t < popAt + 0.02 ? idle : t < popAt + 0.07 ? S(-(t - popAt) * 20, -0.1, 0, 0) : idle);
const treflip = (t: number) => (t < popAt - 0.07 ? S(0, 0.8, 0, 1) : t < popAt ? S(0, 0.8, -(popAt - 0.07 - t) * -14, 0.6) : t < popAt + 0.02 ? idle : t < popAt + 0.07 ? S(-(t - popAt) * 20, -0.1, 0, 0) : idle);

describe('tricks on the real mountain', () => {
  for (const z of [-1600, -3200, -6400, -9000]) {
    it(`ollie, high ollie and kickflip land at z=${z}`, () => {
      expect(result(ride(z, ollie).ev)).toBe('Ollie');
      expect(result(ride(z, highOllie).ev)).toBe('Ollie');
      const k = ride(z, kickflip);
      expect(result(k.ev)).toBe('Kickflip');
    });
  }
  it('a 360 flip is landable from a high pop', () => {
    const r = ride(-3200, treflip);
    expect(result(r.ev)).toMatch(/360 Flip|Varial Kickflip/);
  });
});
