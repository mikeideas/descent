// Sloppy thumbs on the load-and-flick: thumbs that jitter, arrive apart, arc, and lift off at the end of the swipe.
import { describe, it, expect } from 'vitest';
import { readLoad, newLoad, SP } from './sim';

const dt = 1 / 60;
const rng = (seed: number) => () => { seed = (seed * 1664525 + 1013904223) >>> 0; return seed / 4294967296; };
type P = { x: number; y: number };
const clampM = (p: P): P => { const m = Math.hypot(p.x, p.y); return m > 1 ? { x: p.x / m, y: p.y / m } : p; };

describe('sloppy thumbs', () => {
  it('meant flicks register as the trick that was meant, at 60 and 30 updates a second', () => {
    for (const every of [1, 2]) {
      const r = rng(11 + every); let ok = 0, n = 0; const miss: Record<string, number> = {};
      const kinds = { pop: [0, 0], kick: [-1, 0], heel: [1, 0], shuv: [0, -1], fs: [0, 1], both: [-1, 1] } as const;
      for (let k = 0; k < 600; k++) {
        const name = Object.keys(kinds)[k % 6] as keyof typeof kinds, [a, b] = kinds[name], d = r() < 0.7 ? 1 : -1;
        const l = newLoad(), hold = 0.18 + r() * 0.4, sec = 0.05 + r() * 0.06, lag = r() * 0.04;
        const mk = (side: number, late: number) => {
          const x0 = (r() - 0.5) * 0.4, y0 = d * (0.85 + r() * 0.15), stay = side === 0 && (a !== 0 || b !== 0);
          const x1 = stay ? x0 : side ? side * (0.8 + r() * 0.2) : (r() - 0.5) * 0.6, y1 = stay ? y0 : side ? d * (0.5 - r() * 0.9) : -d * (0.7 + r() * 0.3);
          return (t: number): P => { const q = Math.max(0, Math.min(1, (t - hold - late) / sec)); if (q >= 1 && t > hold + late + sec + 0.03) return { x: 0, y: 0 };
            return clampM({ x: x0 + (x1 - x0) * q + (r() - 0.5) * 0.06, y: y0 + (y1 - y0) * q + (r() - 0.5) * 0.06 }); };
        };
        const N = mk(d > 0 ? a : b, 0), T = mk(d > 0 ? b : a, lag); let got: string | null = null, cn = { x: 0, y: 0 }, ct = { x: 0, y: 0 };
        for (let i = 0; i < 70; i++) { if (i % every === 0) { cn = N(i * dt); ct = T(i * dt); } const m = readLoad(l, cn, ct, dt); if (m) got = `${m.flip + 0},${m.shuv + 0}`; }
        n++; if (got === `${-a + 0},${-b + 0}`) ok++; else miss[`${name}->${got}`] = (miss[`${name}->${got}`] ?? 0) + 1;
      }
      console.log(`updates ${60 / every}/s: ${ok}/${n} right`, miss);
      expect(ok / n).toBeGreaterThan(0.95);
    }
  });
  it('messy riding never sets one off: turning, fore-aft pumps with curl, leaning back then carving, lifting off', () => {
    const r = rng(5); let n = 0; const by: Record<string, number> = {};
    for (let k = 0; k < 400; k++) {
      const l = newLoad(), half = SP.PUMP_HALF * (0.7 + r() * 0.6), curl = (r() - 0.5) * 0.8, lag = r() * 0.12, kind = k % 4, sgn = r() < 0.5 ? 1 : -1, off = 0.4 + r() * 0.8;
      const at = (t: number): P => {
        const w = Math.sin(Math.PI * t / half), j = () => (r() - 0.5) * 0.16;
        if (kind === 0) return clampM({ x: w + j(), y: Math.abs(w) * curl + j() });
        if (kind === 1) return clampM({ x: Math.abs(w) * curl + j(), y: w + j() });
        if (kind === 2) { const q = Math.max(0, Math.min(1, (t - off) / 0.12)); return clampM({ x: sgn * q + j(), y: 0.95 * (1 - q) + j() }); }   // weight back, then a quick carve
        return t < off ? clampM({ x: j(), y: sgn + j() }) : { x: 0, y: 0 };
      };
      for (let i = 0; i < 180; i++) if (readLoad(l, at(i * dt), at(Math.max(0, i * dt - (kind === 2 ? lag * 0.3 : lag))), dt)) { n++; by[kind] = (by[kind] ?? 0) + 1; }
    }
    console.log('accidental tricks', n, by);
    expect(n).toBe(0);
  });
});
