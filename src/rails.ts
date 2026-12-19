// Rails and ledges down the run, and grind/slide classification the way modern skate sims do it: no grind button, the trick is
// read from how the board meets the edge (its angle to the rail) and where the feet push it (the sticks). Pure, testable.
import { heightAt, pathX, VALLEY_Z } from './terrain';

export interface Rail { ax: number; ay: number; az: number; bx: number; by: number; bz: number; len: number; dx: number; dy: number; dz: number; ledge: boolean }
export const RAIL_H = 2.4;          // rail top above the ground at each end (world units, about 0.95 m)
export const LEDGE_H = 1.8;
export const SNAP = 1.4;            // horizontal distance from the rail line that still locks on

/** Rails every ~260 m down the line, alternating sides of the riding line, laid along the line's direction; every third is a ledge. */
export function makeRails(): Rail[] {
  const out: Rail[] = [];
  for (let i = 0, z = -700; z > VALLEY_Z + 2600; i++, z -= 260) {
    const len = 34 + (i % 3) * 8, ledge = i % 3 === 2, h = ledge ? LEDGE_H : RAIL_H;
    // The hills are everywhere, so look for a stretch where the ground runs straight under the rail (within 0.8 m of its line).
    for (let tries = 0; tries < 24; tries++) {
      const side = (i + tries) % 2 ? 1 : -1, z0 = z - tries * 9, z1 = z0 - len, off = side * (10 + ((i + tries) % 4) * 3);
      const ax = pathX(z0) + off, bx = pathX(z1) + off;
      const ay = heightAt(ax, z0) + h, by = heightAt(bx, z1) + h;
      let ok = true;
      for (let k = 1; k < 16 && ok; k++) {
        const u = k / 16, x = ax + (bx - ax) * u, zz = z0 + (z1 - z0) * u, top = ay + (by - ay) * u, gap = top - heightAt(x, zz);
        if (gap < h - 0.9 || gap > h + 0.9) ok = false;
      }
      if (!ok) continue;
      const dx = bx - ax, dy = by - ay, dz = z1 - z0, l = Math.hypot(dx, dy, dz);
      out.push({ ax, ay, az: z0, bx, by, bz: z1, len: l, dx: dx / l, dy: dy / l, dz: dz / l, ledge });
      break;
    }
  }
  return out;
}

/** Closest point on a rail to (x, z) in plan: returns the parameter s in metres along it and the horizontal distance; null if off the ends. */
export function nearRail(r: Rail, x: number, z: number): { s: number; dist: number; y: number } | null {
  const hx = r.dx, hz = r.dz, hl = Math.hypot(hx, hz) || 1;
  const px = x - r.ax, pz = z - r.az;
  const sPlan = (px * hx + pz * hz) / hl;                 // along, in plan
  const planLen = r.len * hl;
  if (sPlan < 0 || sPlan > planLen) return null;
  const dist = Math.abs(px * hz - pz * hx) / hl;
  const s = sPlan / hl;
  return { s, dist, y: r.ay + r.dy * s };
}

/** Name of the grind or slide from the board's angle to the rail (radians, wrapped) and the sticks (y down positive). */
export function grindName(angle: number, nose: { x: number; y: number }, tail: { x: number; y: number }, ledge: boolean): string {
  let a = Math.atan2(Math.sin(angle), Math.cos(angle));
  const fakieish = Math.abs(a) > Math.PI / 2;
  if (fakieish) a = Math.atan2(Math.sin(a + Math.PI), Math.cos(a + Math.PI));   // riding backwards along it: same family
  const deg = Math.abs(a) * 180 / Math.PI, side = a > 0 ? 'FS' : 'BS';
  const noseUp = nose.y < -0.3, tailDown = tail.y > 0.3;
  if (deg > 55) return `${side} ${ledge ? 'Lipslide' : 'Boardslide'}`;
  if (deg > 12) return noseUp ? `${side} Crooked` : tailDown ? `${side} Smith` : `${side} Feeble`;
  if (noseUp) return `${side} Nosegrind`;
  if (tailDown) return `${side} 5-0`;
  return `${side} 50-50`;
}
