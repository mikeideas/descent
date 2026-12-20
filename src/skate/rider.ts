// The skater: the rigged CC0 mannequin (Quaternius) in plain clothes (tee, dark trousers, white shoes), no suit, posed procedurally
// every frame on top of its bind pose: side-on stance, knees bent over the toes, two-bone IK puts each foot on its spot on the deck,
// the back bends with the crouch, chest and head turn to look down the line, arms hang loose and go out for balance in the air.
// Units are metres. The rider's frame is the board's flat frame (heading + body spin, no flip), at ground height.
import * as THREE from 'three/webgpu';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/examples/jsm/libs/meshopt_decoder.module.js';
import riderUrl from '../assets/rider.glb?url';
import { DECK } from './board';

export const RIDER_H = 1.78;

export interface Pose {
  goofy: boolean;
  /** Feet in board space (metres, x across toward the toe edge = +x for regular, z along the board, + toward the tail). */
  front: THREE.Vector3; back: THREE.Vector3;
  /** Feet off the deck (flipping): they hover over where the board was, not on the spinning deck. */
  frontFree: boolean; backFree: boolean;
  crouch: number;    // hips drop, metres (0 = riding height)
  lean: number;      // board roll: its rotation about the board's long axis (radians, rotation.z); the body leans with it
  air: number;       // 0..1 arms out
  push: number;      // 0..1 pushing: the back foot steps down beside the board
  pushPhase: number; // 0..1 through a push stroke
}

type Chain = { a: THREE.Object3D | null; b: THREE.Object3D | null; c: THREE.Object3D | null };

export function createRider(parent: THREE.Object3D, boardMesh: THREE.Object3D) {
  const root = new THREE.Group(); parent.add(root);           // board flat frame (ground under the board's middle)
  const body = new THREE.Group(); root.add(body);              // turned side-on, lowered by the crouch
  const model = new THREE.Group(); body.add(model);
  let ready = false;
  const rest = new Map<THREE.Object3D, THREE.Quaternion>();
  const legs: { L: Chain; R: Chain } = { L: { a: null, b: null, c: null }, R: { a: null, b: null, c: null } };
  const arms: { L: Chain; R: Chain } = { L: { a: null, b: null, c: null }, R: { a: null, b: null, c: null } };
  const toes: { L: THREE.Object3D | null; R: THREE.Object3D | null } = { L: null, R: null };
  let spine1: THREE.Object3D | null = null, spine3: THREE.Object3D | null = null, neck: THREE.Object3D | null = null, head: THREE.Object3D | null = null;
  let hipH = 0.95;

  const loader = new GLTFLoader(); loader.setMeshoptDecoder(MeshoptDecoder);
  loader.loadAsync(riderUrl).then((gltf) => {
    const scn = gltf.scene; scn.updateMatrixWorld(true);
    const box = new THREE.Box3().setFromObject(scn), h = box.max.y - box.min.y, k = RIDER_H / h;
    scn.scale.setScalar(k);
    scn.position.set(-(box.min.x + box.max.x) / 2 * k, -box.min.y * k, -(box.min.z + box.max.z) / 2 * k);
    model.add(scn); scn.updateMatrixWorld(true);
    // plain clothes, painted by height in the bind pose
    const mat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.85 });
    const shoe = new THREE.Color(0xf1efe9), sole = new THREE.Color(0x2a2a2a), pants = new THREE.Color(0x2c3340), tee = new THREE.Color(0xe9e4da), skin = new THREE.Color(0xc89878), hair = new THREE.Color(0x2a211b);
    // the raw vertex positions (bind space through each mesh's matrixWorld) give the figure's own extent: paint relative to it
    const meshes: THREE.SkinnedMesh[] = [];
    scn.traverse((o) => { if ((o as THREE.SkinnedMesh).isSkinnedMesh) meshes.push(o as THREE.SkinnedMesh); });
    const ext = new THREE.Box3(), v = new THREE.Vector3();
    for (const m of meshes) { const P = m.geometry.attributes.position; for (let i = 0; i < P.count; i++) ext.expandByPoint(v.fromBufferAttribute(P, i).applyMatrix4(m.matrixWorld)); }
    const H = ext.max.y - ext.min.y, cx = (ext.min.x + ext.max.x) / 2;
    for (const m of meshes) {
      const P = m.geometry.attributes.position, c = new Float32Array(P.count * 3);
      for (let i = 0; i < P.count; i++) {
        v.fromBufferAttribute(P, i).applyMatrix4(m.matrixWorld);
        const y = (v.y - ext.min.y) / H, ax = Math.abs(v.x - cx) / H;
        const col = y < 0.012 ? sole : y < 0.06 ? shoe : y < 0.555 ? pants : ax > 0.3 ? skin : y > 0.94 ? hair : y > 0.83 ? skin : tee;
        c.set([col.r, col.g, col.b], i * 3);
      }
      m.geometry.setAttribute('color', new THREE.BufferAttribute(c, 3));
      m.material = mat; m.castShadow = true; m.frustumCulled = false;
    }
    scn.traverse((o) => {
      const n = o.name; rest.set(o, o.quaternion.clone());
      if (/thigh\.?L$/i.test(n)) legs.L.a = o; else if (/shin\.?L$/i.test(n)) legs.L.b = o; else if (/foot\.?L$/i.test(n)) legs.L.c = o;
      else if (/thigh\.?R$/i.test(n)) legs.R.a = o; else if (/shin\.?R$/i.test(n)) legs.R.b = o; else if (/foot\.?R$/i.test(n)) legs.R.c = o;
      else if (/upper_?arm\.?L$/i.test(n)) arms.L.a = o; else if (/forearm\.?L$/i.test(n)) arms.L.b = o; else if (/hand\.?L$/i.test(n)) arms.L.c = o;
      else if (/upper_?arm\.?R$/i.test(n)) arms.R.a = o; else if (/forearm\.?R$/i.test(n)) arms.R.b = o; else if (/hand\.?R$/i.test(n)) arms.R.c = o;
      else if (/toe\.?L$/i.test(n)) toes.L = o; else if (/toe\.?R$/i.test(n)) toes.R = o;
      else if (/spine\.?001$/.test(n)) spine1 = o; else if (/spine\.?003$/.test(n)) spine3 = o;
      else if (/neck/i.test(n) && !neck) neck = o; else if (/-head$/i.test(n)) head = o;
    });
    if (legs.L.a) { const p = new THREE.Vector3(); legs.L.a.getWorldPosition(p); hipH = p.y - model.getWorldPosition(new THREE.Vector3()).y; }
    if (/debug/.test(location.hash)) console.log('bones', [spine1, spine3, neck, head, toes.L, legs.L.a, arms.L.a].map((o) => (o as THREE.Object3D | null)?.name).join(' | '));
    ready = !!(legs.L.a && legs.L.b && legs.L.c && legs.R.a && legs.R.b && legs.R.c);
  }).catch((e) => console.error('rider failed to load', e));

  // scratch
  const ia = new THREE.Vector3(), ib = new THREE.Vector3(), ic = new THREE.Vector3(), it = new THREE.Vector3(), ik = new THREE.Vector3(), iv = new THREE.Vector3(), iw = new THREE.Vector3();
  const q1 = new THREE.Quaternion(), q2 = new THREE.Quaternion(), q3 = new THREE.Quaternion();
  const vF = new THREE.Vector3(), vU = new THREE.Vector3(), vL = new THREE.Vector3(), vN = new THREE.Vector3(), tmp = new THREE.Vector3(), tmp2 = new THREE.Vector3();

  function rotateWorld(o: THREE.Object3D, from: THREE.Vector3, to: THREE.Vector3) {
    if (from.lengthSq() < 1e-10 || to.lengthSq() < 1e-10) return;
    q1.setFromUnitVectors(from.normalize(), to.normalize());
    o.getWorldQuaternion(q2); q2.premultiply(q1);
    o.parent!.getWorldQuaternion(q3).invert();
    o.quaternion.copy(q3.multiply(q2)); o.updateMatrixWorld(true);
  }
  function turnWorld(o: THREE.Object3D | null, axis: THREE.Vector3, ang: number) {
    if (!o) return;
    q1.setFromAxisAngle(axis, ang); o.getWorldQuaternion(q2); q2.premultiply(q1);
    o.parent!.getWorldQuaternion(q3).invert();
    o.quaternion.copy(q3.multiply(q2)); o.updateMatrixWorld(true);
  }
  /** Two-bone solve to a world point; the knee/elbow bends toward pole. */
  function twoBone(ch: Chain, target: THREE.Vector3, pole: THREE.Vector3) {
    if (!ch.a || !ch.b || !ch.c) return;
    ch.a.getWorldPosition(ia); ch.b.getWorldPosition(ib); ch.c.getWorldPosition(ic);
    const la = ia.distanceTo(ib), lb = ib.distanceTo(ic);
    const dv = iv.copy(target).sub(ia), d = Math.min(la + lb - 1e-4, Math.max(1e-4, dv.length())); dv.normalize();
    const p = iw.copy(pole); p.addScaledVector(dv, -p.dot(dv)); if (p.lengthSq() < 1e-8) p.copy(vF); p.normalize();
    const cosA = Math.max(-1, Math.min(1, (la * la + d * d - lb * lb) / (2 * la * d))), sinA = Math.sqrt(1 - cosA * cosA);
    ik.copy(ia).addScaledVector(dv, la * cosA).addScaledVector(p, la * sinA);
    rotateWorld(ch.a, tmp.copy(ib).sub(ia), tmp2.copy(ik).sub(ia));
    ch.b.getWorldPosition(ib); ch.c.getWorldPosition(ic);
    rotateWorld(ch.b, tmp.copy(ic).sub(ib), tmp2.copy(target).sub(ib));
  }
  /** Turn a foot flat, toes pointing along dir (world, horizontal-ish). */
  function aimFoot(ch: Chain, toe: THREE.Object3D | null, dir: THREE.Vector3, up: THREE.Vector3) {
    if (!ch.c || !toe) return;
    ch.c.getWorldPosition(ic); toe.getWorldPosition(it);
    const cur = it.sub(ic); const want = tmp2.copy(dir);
    // keep the sole parallel to the deck: drop the toe a little (ankle above the sole)
    want.addScaledVector(up, -0.35).normalize();
    rotateWorld(ch.c, cur, want);
  }
  function aimBone(a: THREE.Object3D | null, b: THREE.Object3D | null, dir: THREE.Vector3) {
    if (!a || !b) return; a.getWorldPosition(ia); b.getWorldPosition(ib); rotateWorld(a, tmp.copy(ib).sub(ia), tmp2.copy(dir));
  }

  const ANKLE = 0.075;
  const Y = new THREE.Vector3(0, 1, 0), Z = new THREE.Vector3(0, 0, 1);   // ankle joint above the sole
  const flat = new THREE.Matrix4();
  return {
    root,
    get ready() { return ready; },
    update(p: Pose) {
      if (!ready) return;
      for (const [o, q] of rest) o.quaternion.copy(q);
      const sg = p.goofy ? -1 : 1;
      // side-on: regular faces +x (toe edge on the rider's right of the nose), goofy faces -x; opened 10 degrees toward the nose
      const yaw = sg * (Math.PI / 2) + sg * 0.17;
      body.quaternion.setFromAxisAngle(Z, p.lean * 0.8).multiply(q1.setFromAxisAngle(Y, yaw));   // lean with the board's roll
      body.position.set(0, DECK.TOP - 0.17 - p.crouch, 0);   // knees always bent (hips 17 cm under straight-legged)
      root.updateMatrixWorld(true);
      root.getWorldQuaternion(q1);
      vU.set(0, 1, 0).applyQuaternion(q1);
      vN.set(0, 0, -1).applyQuaternion(q1);                     // toward the nose
      vF.set(sg, 0, 0).applyQuaternion(q1);                     // the rider's facing (toe edge)
      vL.crossVectors(vU, vF).normalize();
      const cr = Math.min(1, p.crouch / 0.3);
      // bend the back forward over the toes, more as the rider crouches (axis = the rider's left-right axis = along the board)
      const bendAxis = tmp.copy(vN).multiplyScalar(sg);         // rotating about the nose direction tips the chest toward the toes
      turnWorld(spine1, bendAxis.clone(), 0.12 + 0.3 * cr);
      turnWorld(spine3, vU, sg * 0.35);                         // chest opens toward the nose
      turnWorld(neck, vU, sg * 0.7);                           // look down the line over the front shoulder
      turnWorld(head, bendAxis.clone(), -0.12 * cr);
      // arms
      for (const side of [1, -1]) {
        const arm = side > 0 ? arms.L : arms.R;
        const out = tmp.copy(vN).multiplyScalar(side * sg);     // left arm reaches toward the nose for regular
        const ua = new THREE.Vector3().copy(vU).multiplyScalar(-(1 - 0.6 * p.air)).addScaledVector(out, 0.28 + 0.8 * p.air).addScaledVector(vF, 0.12).normalize();
        aimBone(arm.a, arm.b, ua);
        const fa = new THREE.Vector3().copy(vU).multiplyScalar(-(0.85 - 0.5 * p.air)).addScaledVector(vF, 0.35).addScaledVector(out, 0.2 + 0.4 * p.air).normalize();
        aimBone(arm.b, arm.c, fa);
      }
      // feet: board space -> world (the board's own frame unless the foot is off the deck)
      boardMesh.updateMatrixWorld(true);
      flat.copy(root.matrixWorld).multiply(new THREE.Matrix4().makeTranslation(0, boardMesh.position.y, 0));
      const front = sg > 0 ? legs.L : legs.R, back = sg > 0 ? legs.R : legs.L;
      const frontToe = sg > 0 ? toes.L : toes.R, backToe = sg > 0 ? toes.R : toes.L;
      const place = (local: THREE.Vector3, free: boolean) => {
        const w = new THREE.Vector3(local.x * sg, local.y + ANKLE, local.z);
        return w.applyMatrix4(free ? flat : boardMesh.matrixWorld);
      };
      const knee = tmp2.copy(vF).addScaledVector(vU, 0.2).normalize().clone();
      const fT = place(p.front, p.frontFree), bT = place(p.back, p.backFree);
      // pushing: the back foot steps off to the ground beside the board, toe side... no: heel side, swinging along the board
      if (p.push > 0.01) {
        const ph = p.pushPhase, stroke = Math.sin(ph * Math.PI);
        const g = new THREE.Vector3(-0.16, ANKLE, -0.05 + 0.55 * (ph - 0.4));
        const gw = new THREE.Vector3(g.x * sg, g.y + 0.06 * (1 - stroke), g.z).applyMatrix4(root.matrixWorld);
        bT.lerp(gw, p.push);
      }
      twoBone(front, fT, knee);
      twoBone(back, bT, knee);
      // toes: front foot angled toward the nose a little, back foot across
      const fDir = new THREE.Vector3().copy(vF).applyAxisAngle(vU, sg * 0.35);
      aimFoot(front, frontToe, fDir, vU);
      aimFoot(back, backToe, new THREE.Vector3().copy(vF).applyAxisAngle(vU, -sg * 0.08), vU);
    },
  };
}
