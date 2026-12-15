import { describe, it, expect } from 'vitest';
import { newFlight, stepFlight, speedOf } from './flight';
import { stepCarve, tryLand, attach, fallAssist } from './carve';
import { heightAt, pathX, VALLEY_Z } from './terrain';

// A simple bot that steers along the channel: proves the whole run is rideable end to end.
describe('the run is rideable', () => {
  it('a bot following the channel reaches the lake, with speed, air time and no getting stuck', () => {
    const f = newFlight(); f.vz = -14; attach(f, heightAt);
    let t = 0, air = 0, minV = 1e9, maxV = 0, stuck = 0, lipsLaunched = 0, wasGround = true;
    const dt = 1 / 60;
    while (f.z > VALLEY_Z + 900 && t < 900) {
      const tx = pathX(f.z - 70), ex = tx - f.x;                       // aim a little ahead
      const want = Math.atan2(-(tx - f.x), 70), err = Math.atan2(Math.sin(want - f.yaw), Math.cos(want - f.yaw));
      const roll = Math.max(-1, Math.min(1, -err * 2.2 - 0.0 * ex));    // yaw += -roll * rate
      if (f.grounded) { stepCarve(f, roll, false, dt, heightAt); if (!wasGround) wasGround = true; }
      else { if (wasGround) { lipsLaunched++; wasGround = false; } stepFlight(f, 0, roll, false, dt, false); fallAssist(f, heightAt, dt); tryLand(f, heightAt); air += dt; if (f.y < heightAt(f.x, f.z) + 1.2) f.y = heightAt(f.x, f.z) + 1.2; }
      const v = speedOf(f); if (t > 5) { minV = Math.min(minV, v); } maxV = Math.max(maxV, v);
      stuck = v < 8 ? stuck + dt : 0; expect(stuck).toBeLessThan(6);
      t += dt;
    }
    expect(f.z).toBeLessThanOrEqual(VALLEY_Z + 900);
    expect(maxV).toBeGreaterThan(80);
    expect(t).toBeLessThan(600);        // finishes the first range
    expect(lipsLaunched).toBeGreaterThan(5);
    console.log('run', { seconds: Math.round(t), air: Math.round(air), launches: lipsLaunched, minV: Math.round(minV), maxV: Math.round(maxV) });
  });
});
