// Draws the other riders in the room on your wave (./net.ts says where they are). A lighter rider than yours: the same body and
// board, without the simulated clothes and hair, in a tee of their own colour.
import * as THREE from 'three/webgpu';
import { createRider, type Pose } from '../skate/rider';
import { DECK } from '../skate/board';
import { newMotion } from '../skate/motion';
import { makeSkimboard, SKIM } from './skimboard';
import { facePoint, sTop, faceR, isRoll, launchZ } from './wave';
import type { Rider, Room } from './net';

export const TEES = [0xe4572e, 0x2e86de, 0xf2b705, 0x2ca58d, 0x9b5de5, 0xf15bb5, 0xeeeeee, 0x4a4a4a];
const v = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);

function makeFriend(scene: THREE.Scene, id: number) {
  const rig = new THREE.Group(), pivot = new THREE.Group(), board = makeSkimboard(), carried = makeSkimboard();
  pivot.rotation.order = 'YXZ'; pivot.position.y = DECK.TOP; rig.add(pivot); pivot.add(board); scene.add(rig, carried);
  const rider = createRider(rig, pivot, { outfit: 'skim', lite: true, tee: TEES[(id - 1) % TEES.length] });
  const m = newMotion(), pose: Pose = { goofy: false, front: v(0, 0, -0.12), back: v(0, 0, 0.34), frontFree: false, backFree: false, lean: 0, m, push: 0, pushPhase: 0 };
  let bailT = 0, dropT = 0; const q = new THREE.Quaternion(), M = new THREE.Matrix4(); let first = true;
  return {
    hide() { rig.visible = carried.visible = false; first = true; },
    draw(r: Rider, curlX: number, side: number, dt: number) {
      const foot = r.mode === 'run' || r.mode === 'drop' || r.mode === 'out';
      const x = curlX + r.d + (r.sx < -12 ? side : side * Math.max(0, Math.min(1, (-r.sx - 6) / 6))), R = faceR(x, x - curlX), f = facePoint(Math.min(r.sx, sTop(R)), R);   // on the beach they start beside you, not inside you
      const up = v(0, 1, 0), fwd = v(Math.cos(r.th), 0, -Math.sin(r.th)), n = v(0, f.ny, f.nz), sg = r.goofy ? -1 : 1;
      if (r.mode === 'launch') fwd.set(Math.cos(r.th) >= 0 ? 1 : -1, 0, 0);
      else if (!foot) { up.set(0, f.ny + 1.1, f.nz).normalize(); fwd.set(Math.cos(r.th), Math.sin(r.th) * f.ty, Math.sin(r.th) * f.tz); }
      if (!foot) { fwd.applyAxisAngle(up, (r.spin + r.slide) * sg); if (r.fakie) fwd.negate(); }
      const right = v().crossVectors(fwd, up).normalize(); fwd.crossVectors(up, right).normalize();
      q.setFromRotationMatrix(M.makeBasis(right, up, fwd.clone().negate())); if (first) rig.quaternion.copy(q); else rig.quaternion.slerp(q, 1 - Math.exp(-20 * dt)); first = false;
      const at = r.mode === 'launch' ? v(x, R + r.ya, launchZ(R, r.ya, isRoll(r.d), r.d)) : v(x, f.y + f.ny * r.h - (r.mode === 'swim' ? 0.4 : 0), f.z + f.nz * r.h);
      rig.position.copy(at); if (!foot) rig.position.addScaledVector(r.mode === 'launch' ? up : n, SKIM.T + 0.012).addScaledVector(up, -DECK.TOP);
      const rail = r.mode === 'launch' || foot ? 0 : Math.asin(Math.max(-1, Math.min(1, v().crossVectors(up, n).dot(fwd.clone().negate()))));
      pivot.rotation.set(0, sg * r.shuv * Math.PI, -r.lean + rail + sg * r.flip * Math.PI * 2); pivot.position.y = DECK.TOP;
      const air = r.mode === 'hop' || r.mode === 'launch';
      bailT = r.bail ? bailT + dt : 0; dropT = r.mode === 'drop' ? dropT + dt : 0;
      m.crouch += (r.crouch - m.crouch) * Math.min(1, 12 * dt); m.armOut += ((air ? 1 : 0.35) - m.armOut) * Math.min(1, 8 * dt);
      pose.goofy = r.goofy; pose.fakie = r.fakie; pose.lean = air ? 0 : -r.lean; pose.frontFree = pose.backFree = !r.caught; pose.front.y = pose.back.y = r.caught ? 0 : 0.09;
      pose.bailT = r.bail ? bailT : undefined;
      pose.clip = r.mode === 'run' ? { name: r.V > 3.2 ? 'Sprint_Loop' : r.V > 0.4 ? 'Jog_Fwd_Loop' : 'Idle_Loop', phase: r.V > 0.4 ? r.phase : (performance.now() / 4000) % 1 } : r.mode === 'drop' ? { name: 'Jump_Start', phase: Math.min(0.9, dropT * 2) } : r.mode === 'out' ? { name: 'Idle_Loop', phase: 0.3 } : undefined;
      rig.visible = true; board.visible = !foot && !r.bail; carried.visible = foot || r.bail;
      if (carried.visible) {   // under the arm on the run, flat on the water otherwise
        const c = right.clone().multiplyScalar(r.goofy ? -1 : 1);
        carried.quaternion.copy(rig.quaternion);
        carried.position.copy(at); if (r.mode === 'run') carried.position.addScaledVector(up, 0.9).addScaledVector(c, 0.4); else carried.position.addScaledVector(fwd, 0.9).addScaledVector(up, 0.03);
      }
      rig.updateMatrixWorld(true); rider.update(pose);
    },
  };
}

/** Draw everyone in the room. Riders appear as their first news arrives and are kept (hidden) for reuse when they leave. */
export function createFriends(scene: THREE.Scene, room: Room) {
  const made = new Map<number, ReturnType<typeof makeFriend>>();
  return (curlX: number, dt: number) => {
    const now = performance.now() / 1000;
    for (const [id, fr] of made) if (!room.riders.has(id)) fr.hide();
    for (const [id, tr] of room.riders) {
      const r = tr.at(now); if (!r) continue;
      let fr = made.get(id); if (!fr) made.set(id, fr = makeFriend(scene, id));
      if (now - tr.seen > 4) { fr.hide(); continue; }
      fr.draw(r, curlX, (id - room.id) * 1.7, dt);
    }
  };
}
