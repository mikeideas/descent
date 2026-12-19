// Retarget CMU Graphics Lab mocap (ASF/AMC) onto the rider rig in src/assets/rider.glb and write compact clips JSON.
// Usage: node scripts/retarget-cmu.mjs <dir with 134.asf and 134_XX.amc> src/assets/skate-clips.json [rider.glb]
// Needs three, @gltf-transform/core, @gltf-transform/extensions and meshoptimizer installed where it runs (dev tooling, not game deps).
// Method: each CMU bone's world rotation relative to its rest pose (a delta) is applied to the matching rider bone,
// after first aligning the rider's rest bone direction to the CMU rest direction (so T-pose vs A-pose differences cancel).
// The performance is turned so the board's travel runs along +z (the rider faces +z in glTF; the game turns the model to face -z).
// Hips keep their height (scaled to the rider's legs) and their sway relative to the feet; the travel itself is removed.
import fs from 'node:fs';
import path from 'node:path';
import * as THREE from 'three';
import { NodeIO } from '@gltf-transform/core';
import { ALL_EXTENSIONS } from '@gltf-transform/extensions';
import { MeshoptDecoder } from 'meshoptimizer';

const [dir, outFile, riderPath = 'src/assets/rider.glb'] = process.argv.slice(2);
const D2R = Math.PI / 180;

// ---------- ASF ----------
function parseASF(text) {
  const bones = {}, kids = { root: [] };
  let cur = null, section = '';
  for (const raw of text.split('\n')) {
    const line = raw.trim(); if (!line || line.startsWith('#')) continue;
    if (line.startsWith(':')) { section = line.split(/\s+/)[0]; continue; }
    const t = line.split(/\s+/);
    if (section === ':bonedata') {
      if (t[0] === 'begin') cur = { dof: [] };
      else if (t[0] === 'end') { bones[cur.name] = cur; cur = null; }
      else if (t[0] === 'name') cur.name = t[1];
      else if (t[0] === 'direction') cur.dir = new THREE.Vector3(+t[1], +t[2], +t[3]);
      else if (t[0] === 'length') cur.len = +t[1];
      else if (t[0] === 'axis') cur.axis = [+t[1], +t[2], +t[3]];
      else if (t[0] === 'dof') cur.dof = t.slice(1);
    } else if (section === ':hierarchy' && t[0] !== 'begin' && t[0] !== 'end') {
      kids[t[0]] = (kids[t[0]] || []).concat(t.slice(1));
    }
  }
  for (const b of Object.values(bones)) {
    b.C = eulerXYZ(b.axis[0], b.axis[1], b.axis[2]); b.Ci = b.C.clone().invert();
  }
  return { bones, kids };
}
/** Static XYZ Euler (R = Rz * Ry * Rx), degrees, as a quaternion. */
function eulerXYZ(x, y, z) {
  const qx = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(1, 0, 0), x * D2R);
  const qy = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), y * D2R);
  const qz = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 0, 1), z * D2R);
  return qz.multiply(qy).multiply(qx);
}
function parseAMC(text) {
  const frames = []; let f = null;
  for (const raw of text.split('\n')) {
    const line = raw.trim(); if (!line || line.startsWith('#') || line.startsWith(':')) continue;
    if (/^\d+$/.test(line)) { f = {}; frames.push(f); continue; }
    const t = line.split(/\s+/); f[t[0]] = t.slice(1).map(Number);
  }
  return frames;
}
/** Forward kinematics for one frame: world rotation W and end position P of every CMU bone (P of root = root position). */
function fk(asf, frame) {
  const W = {}, P = {};
  const r = frame.root; // TX TY TZ RX RY RZ
  W.root = eulerXYZ(r[3], r[4], r[5]); P.root = new THREE.Vector3(r[0], r[1], r[2]);
  const walk = (parent) => {
    for (const name of asf.kids[parent] || []) {
      const b = asf.bones[name], v = frame[name] || [], rot = [0, 0, 0];
      b.dof.forEach((d, i) => { rot['xyz'.indexOf(d[1])] = v[i] || 0; });
      W[name] = W[parent].clone().multiply(b.C).multiply(eulerXYZ(rot[0], rot[1], rot[2])).multiply(b.Ci);
      P[name] = P[parent].clone().add(b.dir.clone().applyQuaternion(W[name]).multiplyScalar(b.len));
      walk(name);
    }
  };
  walk('root');
  return { W, P };
}

// ---------- rider rig (rest pose) ----------
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({ 'meshopt.decoder': MeshoptDecoder });
await MeshoptDecoder.ready;
const doc = await io.read(path.resolve(riderPath));
const nodes = new Map();
for (const n of doc.getRoot().listNodes()) {
  const o = new THREE.Object3D(); o.name = n.getName();
  o.position.fromArray(n.getTranslation()); o.quaternion.fromArray(n.getRotation()); o.scale.fromArray(n.getScale());
  nodes.set(n, o);
}
const scene = new THREE.Object3D();
for (const [n, o] of nodes) { for (const c of n.listChildren()) o.add(nodes.get(c)); }
for (const s of doc.getRoot().listScenes()) for (const c of s.listChildren()) scene.add(nodes.get(c));
scene.updateMatrixWorld(true);
const bone = (name) => { let f = null; scene.traverse((o) => { if (o.name === name) f = o; }); if (!f) throw new Error('missing ' + name); return f; };

// rider bone <- CMU bone; tip = the rider bone whose head marks the end of this segment (for the rest direction)
const MAP = [
  ['DEF-hips', 'root', null],
  ['DEF-spine.001', 'lowerback', 'DEF-spine.002'], ['DEF-spine.002', 'upperback', 'DEF-spine.003'], ['DEF-spine.003', 'thorax', 'DEF-neck'],
  ['DEF-neck', 'lowerneck', 'DEF-head'], ['DEF-head', 'head', null],
  ['DEF-shoulder.L', 'lclavicle', 'DEF-upper_arm.L'], ['DEF-upper_arm.L', 'lhumerus', 'DEF-forearm.L'], ['DEF-forearm.L', 'lradius', 'DEF-hand.L'], ['DEF-hand.L', 'lwrist', null],
  ['DEF-shoulder.R', 'rclavicle', 'DEF-upper_arm.R'], ['DEF-upper_arm.R', 'rhumerus', 'DEF-forearm.R'], ['DEF-forearm.R', 'rradius', 'DEF-hand.R'], ['DEF-hand.R', 'rwrist', null],
  ['DEF-thigh.L', 'lfemur', 'DEF-shin.L'], ['DEF-shin.L', 'ltibia', 'DEF-foot.L'], ['DEF-foot.L', 'lfoot', 'DEF-toe.L'], ['DEF-toe.L', 'ltoes', null],
  ['DEF-thigh.R', 'rfemur', 'DEF-shin.R'], ['DEF-shin.R', 'rtibia', 'DEF-foot.R'], ['DEF-foot.R', 'rfoot', 'DEF-toe.R'], ['DEF-toe.R', 'rtoes', null],
];
const asf = parseASF(fs.readFileSync(path.join(dir, '134.asf'), 'utf8'));
const restQ = {}, align = {};
const wp = (o) => o.getWorldPosition(new THREE.Vector3());
for (const [t, c, tip] of MAP) {
  const o = bone(t); restQ[t] = o.getWorldQuaternion(new THREE.Quaternion());
  if (tip && asf.bones[c]) {
    const ut = wp(bone(tip)).sub(wp(o)).normalize(), uc = asf.bones[c].dir.clone().normalize();
    align[t] = new THREE.Quaternion().setFromUnitVectors(ut, uc);
  } else align[t] = new THREE.Quaternion();
}
// left side check: the rider's .L thigh should sit at +x like CMU's left hip
const riderLeftX = wp(bone('DEF-thigh.L')).x - wp(bone('DEF-hips')).x;
console.log('rider left hip x', riderLeftX.toFixed(3), '(CMU left = +x)');
// scale: rider hip height over CMU standing hip height (femur + tibia + foot drop, in CMU units)
const riderHip = wp(bone('DEF-thigh.L')).y - Math.min(wp(bone('DEF-foot.L')).y, wp(bone('DEF-toe.L')).y);
const cmuLeg = (b) => -asf.bones[b].dir.y * asf.bones[b].len;
const cmuHip = cmuLeg('lfemur') + cmuLeg('ltibia') + cmuLeg('lfoot');
const S = riderHip / cmuHip;
const hipsRestY = wp(bone('DEF-hips')).y;
const floorRest = Math.min(wp(bone('DEF-foot.L')).y, wp(bone('DEF-toe.L')).y, wp(bone('DEF-foot.R')).y);
const hipJointRest = hipsRestY - floorRest, hipsRestW = wp(bone('DEF-hips')), hipsParent = bone('DEF-hips').parent;
console.log('scale', S.toFixed(4), 'rider hip', riderHip.toFixed(3));

// ---------- clips ----------
let sessionYaw = null;
const CLIPS = [['02', 'Skate_Forward'], ['03', 'Skate_LeanRight'], ['15', 'Skate_LeanLeft'], ['05', 'Skate_PumpJump'], ['10', 'Skate_Start'], ['04', 'Skate_Tuck'], ['06', 'Skate_PushLeft']]; // Forward first: it sets the board axis
const FPS = 30, STEP = 120 / FPS;
const out = { source: 'CMU Graphics Lab Motion Capture Database, subject 134 (skateboard motions), http://mocap.cs.cmu.edu', fps: FPS, clips: {} };
const parentOf = (name) => { let p = bone(name).parent; while (p && !restQ[p.name]) p = p.parent; return p ? p.name : null; };
for (const [trial, name] of CLIPS) {
  const frames = parseAMC(fs.readFileSync(path.join(dir, `134_${trial}.amc`), 'utf8'));
  const fkAll = frames.map((f) => fk(asf, f));
  // travel heading over the clip, from the feet midpoint (the board)
  const mid = (k) => fkAll[k].P.lfoot.clone().add(fkAll[k].P.rfoot).multiplyScalar(0.5);
  // The skater hardly travels inside the capture room, so take the board's axis from the feet: back foot to front foot,
  // averaged over the clip (regular stance assumed: left foot forward).
  const fv = new THREE.Vector3();
  for (const f of fkAll) fv.add(f.P.lfoot.clone().sub(f.P.rfoot));
  // One board axis for the whole session (taken from "Go Forward"): in crouched clips the feet line wanders (Tuck read -96 degrees).
  if (sessionYaw === null) sessionYaw = Math.atan2(fv.x, fv.z);
  const travelYaw = sessionYaw;
  const turn = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), -travelYaw);
  const tracks = {};
  for (const [t] of MAP) tracks[t] = [];
  const hipsPos = [];
  for (let k = 0; k < frames.length; k += STEP) {
    const i = Math.floor(k), { W, P } = fkAll[i];
    const world = {};
    for (const [t, c] of MAP) {
      const d = turn.clone().multiply(W[c] || W.root);
      world[t] = d.multiply(align[t]).multiply(restQ[t]);
    }
    for (const [t] of MAP) {
      const p = parentOf(t), pq = p ? world[p] : bone(t).parent.getWorldQuaternion(new THREE.Quaternion());
      const local = pq.clone().invert().multiply(world[t]);
      tracks[t].push(...local.toArray().map((v) => +v.toFixed(3)));
    }
    // hips: sway relative to the feet midpoint (the board), height scaled to the rider's legs
    const m = mid(i), rel = P.root.clone().sub(m).applyQuaternion(turn);
    const floor = Math.min(P.lfoot.y, P.rfoot.y, P.ltoes.y, P.rtoes.y);
    const wpos = hipsRestW.clone().add(new THREE.Vector3(rel.x * S, (P.root.y - floor) * S - hipJointRest, rel.z * S));
    const lp = hipsParent.worldToLocal(wpos);
    hipsPos.push(+lp.x.toFixed(3), +lp.y.toFixed(3), +lp.z.toFixed(3));
  }
  out.clips[name] = { trial, frames: tracks['DEF-hips'].length / 4, tracks, hipsPos };
  console.log(name, 'trial', trial, 'frames', tracks['DEF-hips'].length / 4, 'travelYaw', (travelYaw / D2R).toFixed(0));
}
out.hipsRestY = hipsRestY; out.riderHip = riderHip;
fs.writeFileSync(outFile, JSON.stringify(out));
console.log('wrote', outFile, (fs.statSync(outFile).size / 1024).toFixed(0), 'KB');
