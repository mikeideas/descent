// The skater: the rigged CC0 mannequin (Quaternius) in plain clothes (tee, dark trousers, white shoes), no suit, posed procedurally
// every frame on top of its bind pose: side-on stance, knees bent over the toes, two-bone IK puts each foot on its spot on the deck,
// the back bends with the crouch, chest and head turn to look down the line, arms hang loose and go out for balance in the air.
// The body's movement through a trick (wind-up, pop, tuck, spot, absorb) comes from ./motion.ts. Over the body: a loose tee and
// baggy trousers simulated as cloth (./cloth.ts), so they lag, flare and flap through every pop, drop and turn.
// Units are metres. The rider's frame is the board's flat frame (heading + body spin, no flip), at ground height.
import * as THREE from 'three/webgpu';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/examples/jsm/libs/meshopt_decoder.module.js';
import riderUrl from '../assets/rider.glb?url';
import { DECK } from './board';
import { Tube, ring, type Capsule } from './cloth';
import { Hair } from './hair';
import type { Motion } from './motion';

export const RIDER_H = 1.78;

export interface Pose {
  goofy: boolean;
  /** Feet in board space (metres, x across toward the toe edge = +x for regular, z along the board, + toward the tail). */
  front: THREE.Vector3; back: THREE.Vector3;
  /** Feet off the deck (flipping): they hover over where the board was, not on the spinning deck. */
  frontFree: boolean; backFree: boolean;
  lean: number;      // board roll: its rotation about the board's long axis (radians, rotation.z); the body leans with it
  m: Motion;         // body motion (crouch, spine, arms, head, twist)
  mongo?: boolean;   // pushing with the front foot
  shiftZ?: number;   // body shifted along the board (m, + toward the tail): kickturns
  bailT?: number;    // >= 0: seconds into a bail (the CC0 Roll clip plays instead of the skate pose); undefined when riding
  fakie?: boolean;
  push: number;      // 0..1 pushing: the back foot steps down beside the board
  pushPhase: number; // 0..1 through a push stroke
  /** Play one of the rig's own CC0 clips instead of the board pose (the skim run up the beach: Sprint_Loop, Jump_Start ...):
   *  phase 0..1 through it; the body faces the rider frame's nose (-z). */
  clip?: { name: string; phase: number };
  /** While a clip plays, one arm reaches for a world point instead (the skim run: the hand on the board's rail); the elbow bends toward pole. */
  hold?: { left: boolean; target: THREE.Vector3; pole: THREE.Vector3 }[];
}

type Chain = { a: THREE.Object3D | null; b: THREE.Object3D | null; c: THREE.Object3D | null };

/** outfit 'skate': tee, dark trousers, white shoes (the skate game). 'skim': t-shirt, board shorts, bare feet, long blond hair. */
export function createRider(parent: THREE.Object3D, boardMesh: THREE.Object3D, opts: { outfit?: 'skate' | 'skim'; lite?: boolean; tee?: number } = {}) {
  const skim = opts.outfit === 'skim';
  let hairSim: Hair | null = null;
  const headVerts: { m: THREE.SkinnedMesh; scalp: number[]; face: number[] }[] = [];
  /** Build the hair from the posed head mesh itself (skinned vertex positions), so it sits on the head whatever the rig's
   *  bone conventions: centre = middle of the scalp less a radius, forward = from the scalp toward the face. */
  function initHair(faceW?: THREE.Vector3) {
    if (!head || !headVerts.length) return;
    const hb = head as THREE.Object3D; root.updateMatrixWorld(true);
    const w = new THREE.Vector3(), sc = new THREE.Vector3(), fc = new THREE.Vector3(); let ns = 0, nf = 0, top = -1e9;
    for (const hv of headVerts) {
      hv.m.skeleton.update();
      for (const i of hv.scalp) { hv.m.getVertexPosition(i, w).applyMatrix4(hv.m.matrixWorld); sc.add(w); ns++; }
      for (const i of hv.face) { hv.m.getVertexPosition(i, w).applyMatrix4(hv.m.matrixWorld); fc.add(w); nf++; }
    }
    sc.divideScalar(ns); fc.divideScalar(Math.max(1, nf));
    const upW = new THREE.Vector3(0, 1, 0).applyQuaternion(root.getWorldQuaternion(new THREE.Quaternion()));
    for (const hv of headVerts) for (const i of hv.scalp) { hv.m.getVertexPosition(i, w).applyMatrix4(hv.m.matrixWorld); top = Math.max(top, w.dot(upW)); }
    const R = 0.104, cW = sc.clone().addScaledVector(upW, top - sc.dot(upW) - R * 1.02);
    const fwdW = faceW ? faceW.clone() : fc.clone().sub(sc); fwdW.addScaledVector(upW, -fwdW.dot(upW)); if (fwdW.lengthSq() < 1e-8) fwdW.set(0, 0, -1); fwdW.normalize();
    hb.updateMatrixWorld(true);
    const inv = hb.getWorldQuaternion(new THREE.Quaternion()).invert();
    const cL = hb.worldToLocal(cW.clone()), fL = fwdW.applyQuaternion(inv).normalize(), uL = upW.clone().applyQuaternion(inv).normalize();
    const sh = [arms.L.a, arms.R.a].filter(Boolean) as THREE.Object3D[];
    const tmpA = sh.map(() => new THREE.Vector3()), back = new THREE.Vector3();
    hairSim = new Hair(hb, cL, R, fL, uL, () => {
      const out = sh.map((b, i) => ({ c: b.getWorldPosition(tmpA[i]), r: 0.075 }));
      if (spine3) { spine3.getWorldPosition(back); out.push({ c: back, r: 0.13 }); }
      return out;
    }, { strands: 96, segs: 8, length: 0.42, steady: 0.55, width: 0.038 });
    parent.parent!.add(hairSim.mesh);
  }
  const root = new THREE.Group(); parent.add(root);           // board flat frame (ground under the board's middle)
  const body = new THREE.Group(); root.add(body);              // turned side-on, lowered by the crouch
  const model = new THREE.Group(); body.add(model);
  let ready = false;
  let mixer: THREE.AnimationMixer | null = null, roll: THREE.AnimationAction | null = null;
  const clips = new Map<string, THREE.AnimationAction>();
  let playing: THREE.AnimationAction | null = null;
  const rest = new Map<THREE.Object3D, THREE.Quaternion>();
  const restPos = new Map<THREE.Object3D, THREE.Vector3>();
  const legs: { L: Chain; R: Chain } = { L: { a: null, b: null, c: null }, R: { a: null, b: null, c: null } };
  const arms: { L: Chain; R: Chain } = { L: { a: null, b: null, c: null }, R: { a: null, b: null, c: null } };
  const toes: { L: THREE.Object3D | null; R: THREE.Object3D | null } = { L: null, R: null };
  let hips: THREE.Object3D | null = null, spine2: THREE.Object3D | null = null, spine1: THREE.Object3D | null = null, spine3: THREE.Object3D | null = null, neck: THREE.Object3D | null = null, head: THREE.Object3D | null = null;
  let hipH = 0.95;
  const clothes: Tube[] = [];
  const fingers: THREE.Object3D[] = [];
  const teeCol = () => new THREE.Color(opts.tee ?? (skim ? 0xdedbd2 : 0xe9e4da)), pantsCol = () => new THREE.Color(skim ? 0x22405a : 0x2c3340);
  /** The loose tee (chest to below the hips) and two baggy trouser legs (mid thigh to the ankle, tied loosely at the cuff). */
  function buildClothes(tee: THREE.Color, pants: THREE.Color) {
    model.updateMatrixWorld(true);
    const mq = model.getWorldQuaternion(new THREE.Quaternion());
    const ax = new THREE.Vector3(1, 0, 0).applyQuaternion(mq), az = new THREE.Vector3(0, 0, 1).applyQuaternion(mq), up = new THREE.Vector3(0, 1, 0).applyQuaternion(mq);
    const wp = (o: THREE.Object3D) => o.getWorldPosition(new THREE.Vector3());
    const cloth = (c: THREE.Color) => new THREE.MeshStandardMaterial({ color: c, roughness: 0.92, side: THREE.DoubleSide });
    const chest = wp(spine3!), pelvis = wp(hips ?? spine1!);
    const thighCaps: Capsule[] = [legs.L, legs.R].map((l) => ({ a: l.a!, b: l.b!, r: 0.08 }));
    const torso: Capsule = { a: hips ?? spine1!, b: spine3!, r: 0.135 };
    const belly: Capsule = { a: spine1!, b: spine2 ?? spine3!, r: 0.145 };
    const waist = wp(spine1!);
    // tee: sewn at the chest, shaped through the waist, hem below the belt; the hem may swing up to ~10 cm off its shape
    const t = new Tube({ cols: 22, rows: 8, anchors: [
      { bone: spine3!, row: 0, ring: ring(22, chest.clone().addScaledVector(up, -0.02), ax, 0.175, az, 0.13) },
      { bone: spine1!, row: 4, ring: ring(22, waist, ax, 0.185, az, 0.145) },
      { bone: hips ?? spine1!, row: 7, ring: ring(22, pelvis.clone().addScaledVector(up, -0.13), ax, 0.205, az, 0.16) },
    ], maxDist: (v) => 0.005 + 0.06 * Math.pow(v, 1.5), backstop: 0.005, drive: 0.04, inertia: 0.28, colliders: [torso, belly, ...thighCaps], drag: 2.2, turb: 0.4 }, cloth(tee));
    clothes.push(t); parent.parent!.add(t.mesh);
    // trousers: sewn at mid thigh, shaped through the knee (so a bent leg stays a leg), loose at the ankle (~4 cm of flap)
    if (skim) {
      // board shorts: sewn at the hip, loose and flappy to just above the knee (wide legs that the wind gets under)
      for (const l of [legs.L, legs.R]) {
        const hipP = wp(l.a!), kneeP = wp(l.b!);
        const leg = new Tube({ cols: 16, rows: 6, anchors: [
          { bone: l.a!, row: 0, ring: ring(16, hipP.clone().lerp(kneeP, 0.04), ax, 0.098, az, 0.1) },
          { bone: l.a!, row: 5, ring: ring(16, hipP.clone().lerp(kneeP, 0.82), ax, 0.092, az, 0.092) },
        ], maxDist: (v) => 0.006 + 0.045 * Math.pow(v, 1.4), backstop: 0.006, drive: 0.05, inertia: 0.3,
          colliders: [{ a: l.a!, b: l.b!, r: 0.068 }], drag: 2.2, turb: 0.5 }, cloth(pants));
        clothes.push(leg); parent.parent!.add(leg.mesh);
      }
      return;
    }
    for (const l of [legs.L, legs.R]) {
      const hipP = wp(l.a!), kneeP = wp(l.b!), ankleP = wp(l.c!);
      const leg = new Tube({ cols: 14, rows: 9, anchors: [
        { bone: l.a!, row: 0, ring: ring(14, hipP.clone().lerp(kneeP, 0.3), ax, 0.085, az, 0.085) },
        { bone: l.b!, row: 4, ring: ring(14, kneeP, ax, 0.074, az, 0.074) },
        { bone: l.b!, row: 8, ring: ring(14, ankleP.clone().addScaledVector(up, 0.035), ax, 0.07, az, 0.07) },
      ], maxDist: (v) => (v < 0.55 ? 0.01 : 0.01 + 0.04 * ((v - 0.55) / 0.45)), backstop: 0.004, drive: 0.06, inertia: 0.28,
        colliders: [{ a: l.a!, b: l.b!, r: 0.061 }, { a: l.b!, b: l.c!, r: 0.047 }], drag: 2.6, turb: 0.3 }, cloth(pants));
      clothes.push(leg); parent.parent!.add(leg.mesh);
    }
  }

  const loader = new GLTFLoader(); loader.setMeshoptDecoder(MeshoptDecoder);
  loader.loadAsync(riderUrl).then((gltf) => {
    const scn = gltf.scene; scn.updateMatrixWorld(true);
    const box = new THREE.Box3().setFromObject(scn), h = box.max.y - box.min.y, k = RIDER_H / h;
    scn.scale.setScalar(k);
    scn.position.set(-(box.min.x + box.max.x) / 2 * k, -box.min.y * k, -(box.min.z + box.max.z) / 2 * k);
    model.add(scn); scn.updateMatrixWorld(true);
    // plain clothes, painted by height in the bind pose
    const mat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.85 });
    const shoe = new THREE.Color(0xf1efe9), sole = new THREE.Color(0x2a2a2a), pants = pantsCol(), tee = teeCol(), skin = new THREE.Color(skim ? 0xbf8661 : 0xc89878), hair = new THREE.Color(skim ? 0xc9a35a : 0x2a211b);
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
        const col = skim
          ? (y < 0.33 ? skin : y < 0.555 ? pants : ax > 0.3 ? skin : y > 0.94 ? hair : y > 0.83 ? skin : tee)   // bare feet and shins, board shorts, blond
          : (y < 0.012 ? sole : y < 0.06 ? shoe : y < 0.555 ? pants : ax > 0.3 ? skin : y > 0.94 ? hair : y > 0.83 ? skin : tee);
        c.set([col.r, col.g, col.b], i * 3);
      }
      m.geometry.setAttribute('color', new THREE.BufferAttribute(c, 3));
      m.material = mat; m.castShadow = true; m.frustumCulled = false;
    }
    scn.traverse((o) => {
      const n = o.name; rest.set(o, o.quaternion.clone()); restPos.set(o, o.position.clone());
      if (/DEF-(f_|thumb|palm)/i.test(n) && !/palm/i.test(n)) fingers.push(o);
      if (/thigh\.?L$/i.test(n)) legs.L.a = o; else if (/shin\.?L$/i.test(n)) legs.L.b = o; else if (/foot\.?L$/i.test(n)) legs.L.c = o;
      else if (/thigh\.?R$/i.test(n)) legs.R.a = o; else if (/shin\.?R$/i.test(n)) legs.R.b = o; else if (/foot\.?R$/i.test(n)) legs.R.c = o;
      else if (/upper_?arm\.?L$/i.test(n)) arms.L.a = o; else if (/forearm\.?L$/i.test(n)) arms.L.b = o; else if (/hand\.?L$/i.test(n)) arms.L.c = o;
      else if (/upper_?arm\.?R$/i.test(n)) arms.R.a = o; else if (/forearm\.?R$/i.test(n)) arms.R.b = o; else if (/hand\.?R$/i.test(n)) arms.R.c = o;
      else if (/toe\.?L$/i.test(n)) toes.L = o; else if (/toe\.?R$/i.test(n)) toes.R = o;
      else if (/-spine$/i.test(n) && !hips) hips = o; else if (/spine\.?002$/.test(n)) spine2 = o;
      else if (/spine\.?001$/.test(n)) spine1 = o; else if (/spine\.?003$/.test(n)) spine3 = o;
      else if (/neck/i.test(n) && !neck) neck = o; else if (/-head$/i.test(n)) head = o;
    });
    if (legs.L.a) { const p = new THREE.Vector3(); legs.L.a.getWorldPosition(p); hipH = p.y - model.getWorldPosition(new THREE.Vector3()).y; }
    // the rig's own CC0 clips (Quaternius UAL): a bail is a real tumble (Roll), not a pose
    mixer = new THREE.AnimationMixer(scn);
    const clip = gltf.animations.find((a) => a.name === 'Roll');
    if (clip) { roll = mixer.clipAction(clip); roll.setLoop(THREE.LoopOnce, 1); roll.clampWhenFinished = true; }
    for (const a of gltf.animations) if (a.name !== 'Roll') { const ac = mixer.clipAction(a); ac.setLoop(THREE.LoopOnce, 1); ac.clampWhenFinished = true; clips.set(a.name, ac); }
    if (/debug/.test(location.hash)) console.log('bones', [spine1, spine3, neck, head, toes.L, legs.L.a, arms.L.a].map((o) => (o as THREE.Object3D | null)?.name).join(' | '));
    ready = !!(legs.L.a && legs.L.b && legs.L.c && legs.R.a && legs.R.b && legs.R.c);
    if (ready && !opts.lite && spine3 && spine1 && !/noclothes/.test(location.hash)) buildClothes(teeCol(), pantsCol());
    if (ready && skim && head && !opts.lite) {
      // remember which vertices are the scalp and which the face (bind pose, relative heights), to place the hair on the
      // first posed frame (see initHair)
      for (const m of meshes) {
        const P = m.geometry.attributes.position, sc: number[] = [], fc: number[] = [];
        for (let i = 0; i < P.count; i++) {
          v.fromBufferAttribute(P, i).applyMatrix4(m.matrixWorld);
          const y = (v.y - ext.min.y) / H, ax = Math.abs(v.x - cx) / H;
          if (y > 0.93) sc.push(i); else if (y > 0.86 && y < 0.91 && ax < 0.06) fc.push(i);
        }
        if (sc.length) headVerts.push({ m, scalp: sc, face: fc });
      }
    }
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
      if (p.bailT !== undefined && p.bailT >= 0 && roll && mixer) {
        // bailed: off the board, facing the way you were rolling, tumbling forward with the Roll clip
        body.quaternion.setFromAxisAngle(Y, p.fakie ? 0 : Math.PI); body.position.set(0, 0, 0);
        roll.enabled = true; roll.setEffectiveWeight(1); if (!roll.isRunning()) roll.play();
        roll.time = Math.min(roll.getClip().duration - 1e-3, p.bailT * 1.05); mixer.update(0);
        return;
      }
      if (roll) { roll.stop(); roll.enabled = false; }
      if (p.clip && mixer && clips.has(p.clip.name)) {
        const ac = clips.get(p.clip.name)!;
        if (playing !== ac) { playing?.stop(); playing = ac; ac.reset(); ac.enabled = true; ac.setEffectiveWeight(1); ac.play(); }
        body.quaternion.setFromAxisAngle(Y, Math.PI); body.position.set(0, 0, 0);
        ac.time = Math.max(0, Math.min(ac.getClip().duration - 1e-3, p.clip.phase * ac.getClip().duration)); mixer.update(0);
        if (p.hold) { root.updateMatrixWorld(true); for (const hd of p.hold) twoBone(hd.left ? arms.L : arms.R, hd.target, hd.pole); }
        // in a clip the body faces the rider frame's nose (-z): the surest moment to learn which way the face points
        if (skim && !hairSim && headVerts.length) { root.updateMatrixWorld(true); initHair(new THREE.Vector3(0, 0, -1).applyQuaternion(root.getWorldQuaternion(new THREE.Quaternion()))); }
        return;
      }
      if (playing) { playing.stop(); playing.enabled = false; playing = null; }
      for (const [o, q] of rest) o.quaternion.copy(q);
      for (const [o, v] of restPos) o.position.copy(v);
      for (const f of fingers) f.rotateX(/thumb/i.test(f.name) ? 0.15 : 0.3);   // relaxed, half-closed hands
      const sg = p.goofy ? -1 : 1;
      // side-on: regular faces +x (toe edge on the rider's right of the nose), goofy faces -x; opened 10 degrees toward the nose
      const m = p.m;
      const yaw = sg * (Math.PI / 2) + sg * 0.17;
      body.quaternion.setFromAxisAngle(Z, p.lean * 0.8).multiply(q1.setFromAxisAngle(Y, yaw));   // lean with the board's roll
      body.position.set(0, DECK.TOP - 0.21 - m.crouch + m.tuck * 0.15, p.shiftZ ?? 0);   // knees always bent; hips come up a little with the tuck
      root.updateMatrixWorld(true);
      root.getWorldQuaternion(q1);
      vU.set(0, 1, 0).applyQuaternion(q1);
      vN.set(0, 0, -1).applyQuaternion(q1);                     // toward the nose
      vF.set(sg, 0, 0).applyQuaternion(q1);                     // the rider's facing (toe edge)
      vL.crossVectors(vU, vF).normalize();
      // back: bend forward over the toes (axis along the board), split over the lower and upper spine
      const bendAxis = tmp.copy(vN).multiplyScalar(sg).clone();
      turnWorld(spine1, bendAxis, m.spine * 0.6);
      turnWorld(spine3, bendAxis, m.spine * 0.4);
      turnWorld(spine3, vU, sg * 0.35 + m.twist * sg);          // chest opens toward the nose; leads a spin
      turnWorld(neck, vU, sg * 0.7 - m.twist * sg * 0.5);       // look down the line over the front shoulder
      turnWorld(head, bendAxis, m.head - m.spine * 0.75);       // eyes stay near level as the back bends
      // joint springs: the torso tips the way inertia throws it, the fold adds to the bend; the head counters to keep the eyes steady
      const lagAng = Math.hypot(m.lagX, m.lagZ);
      if (lagAng > 1e-4) {
        const lagAxis = new THREE.Vector3(0, 1, 0).cross(new THREE.Vector3(m.lagX, 0, m.lagZ).normalize()).normalize();
        turnWorld(spine1, lagAxis, lagAng * 0.55); turnWorld(spine3, lagAxis, lagAng * 0.45); turnWorld(head, lagAxis, -lagAng * 0.7);
      }
      turnWorld(spine1, bendAxis, m.fold * 0.6); turnWorld(spine3, bendAxis, m.fold * 0.4); turnWorld(head, bendAxis, -m.fold * 0.6);
      // arms: a blend of hanging, swung up (pop), out (balance) and drawn back (wind-up), seesawed by the sway
      for (const side of [1, -1]) {
        const arm = side > 0 ? arms.L : arms.R;
        const out = new THREE.Vector3().copy(vN).multiplyScalar(side * sg);   // the arm's own side, along the board
        const ua = new THREE.Vector3()
          .addScaledVector(vU, -1).addScaledVector(out, side * sg > 0 ? 0.36 : 0.26).addScaledVector(vF, side * sg > 0 ? 0.2 : -0.06)   // hang: front arm a little forward, back arm a little behind
          .addScaledVector(vU, m.armUp * 0.95).addScaledVector(vF, m.armUp * 0.55).addScaledVector(out, m.armUp * 0.9)   // swing up
          .addScaledVector(out, m.armOut * 1.1).addScaledVector(vU, m.armOut * 0.15).addScaledVector(vF, m.armOut * 0.15)                          // out
          .addScaledVector(vF, -m.armBack * 0.9).addScaledVector(out, m.armBack * 0.2);                       // back
        ua.applyAxisAngle(vF, m.sway * side * sg * 0.6).normalize();
        { const ax = new THREE.Vector3().crossVectors(ua, vU); if (ax.lengthSq() > 1e-6) ua.applyAxisAngle(ax.normalize(), -m.drop * 0.6).normalize(); }   // thrown down / up by jolts
        aimBone(arm.a, arm.b, ua);
        const bend = 0.22 + 0.25 * m.armUp + 0.1 * m.armBack - 0.08 * m.armOut;   // elbow: straighter when the arms are out
        // forearm: relaxed, hanging a little forward of the upper arm (down-forward), lifting only when the arm swings up
        const relax = new THREE.Vector3().copy(vF).multiplyScalar(0.45).addScaledVector(vU, -1 + 1.3 * m.armUp).normalize();
        const fa = ua.clone().lerp(relax, Math.min(0.6, bend)).normalize();
        aimBone(arm.b, arm.c, fa);
      }
      // a hand reaching for something (the skim rail grab) wins over the arm pose
      if (p.hold) { root.updateMatrixWorld(true); for (const hd of p.hold) twoBone(hd.left ? arms.L : arms.R, hd.target, hd.pole); }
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
        // the pushing foot steps off beside the board (heel side) and sweeps back along it; a mongo push uses the front foot
        const ph = p.pushPhase, stroke = Math.sin(ph * Math.PI);
        const g = new THREE.Vector3(-0.16, ANKLE, (p.mongo ? -0.3 : -0.05) + 0.55 * (ph - 0.4));
        const gw = new THREE.Vector3(g.x * sg, g.y + 0.06 * (1 - stroke), g.z).applyMatrix4(root.matrixWorld);
        (p.mongo ? fT : bT).lerp(gw, p.push);
      }
      twoBone(front, fT, knee);
      twoBone(back, bT, knee);
      // toes: front foot angled toward the nose a little, back foot across
      const fDir = new THREE.Vector3().copy(vF).applyAxisAngle(vU, sg * 0.35);
      aimFoot(front, frontToe, fDir, vU);
      aimFoot(back, backToe, new THREE.Vector3().copy(vF).applyAxisAngle(vU, -sg * 0.08), vU);
    },
    /** World transform of a hand (the board carried under the arm on the run). */
    handWorld(left: boolean, pos: THREE.Vector3, quat: THREE.Quaternion) {
      const h = left ? arms.L.c : arms.R.c; if (!h) return false;
      h.getWorldPosition(pos); h.getWorldQuaternion(quat); return true;
    },
    /** World position of the head (first-person camera). */
    headWorld(out: THREE.Vector3) { if (head) (head as THREE.Object3D).getWorldPosition(out); else root.getWorldPosition(out).setY(1.6); return out; },
    /** Step the clothes (after update has posed the bones). */
    clothStep(dt: number) { const r = root.getWorldPosition(new THREE.Vector3()); for (const c of clothes) c.step(Math.min(dt, 1 / 30), r); hairSim?.step(Math.min(dt, 1 / 30)); },
    /** Air moving past the rider (m/s, world: minus the rider's velocity): the clothes and hair stream back and flutter. */
    setWind(x: number, y: number, z: number) { for (const c of clothes) c.wind.set(x, y, z); hairSim?.wind.set(x, y, z); },
  };
}
