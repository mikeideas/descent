// The rider: a rigged, skinned human (Quaternius Universal Animation Library mannequin, CC0) wearing a sniper ghillie suit.
// The suit is thousands of jute/burlap strand cards skinned to the same skeleton, so they move with every bone; in the shader they
// stream back with the airflow, sag with gravity and flutter. A share of strand tips hold stardust: lit tips = charge, boosting flares them.
// Animation clips (CC0) are blended by state: idle / jog / sprint on foot, jump start-loop-land, roll on hard landings,
// a crouched stance on the board, and the arms-out T pose turned prone for the wingsuit glide.
// The spectrum scarf is still verlet cloth, pinned at the neck.
import * as THREE from 'three/webgpu';
import { attribute, uniform, uv, positionLocal, time, sin, vec3, float, smoothstep, step, fract, vertexColor, pow } from 'three/tsl';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/examples/jsm/libs/meshopt_decoder.module.js';
import riderUrl from './assets/rider.glb?url';
import { makeBoard, DECK_TOP } from './board';
import skateClipsUrl from './assets/skate-clips.json?url';

export interface BeingState {
  x: number; y: number; z: number;
  yaw: number; pitch: number; roll: number;
  grounded: boolean;
  speed: number;
  foot?: boolean; phase?: number; stride?: number; air?: boolean; // on foot: running pose
  boardAir?: boolean; tuck?: boolean; // on the board: off the ground without wings; tucked for speed
  dust?: number; boost?: boolean; // ghillie stardust charge 0..1 and whether it is being spent
}

export const FIGURE_H = 4.6;   // world units, about 1.8 m
const HIP_H = 2.45;            // hips above the soles when standing (matches foot.ts FOOT)
const RIDE_H = 1.2;            // body origin above the ground while riding (carve.ts RIDE_HEIGHT)
const GRAV = -13, DRAG = 2.3;

/** A grid of particles pinned along its top row to points on the body. */
class Cloth {
  readonly cols: number; readonly rows: number;
  private pts: THREE.Vector3[]; private prev: THREE.Vector3[];
  private geo = new THREE.BufferGeometry();
  private pos: Float32Array;
  private rest: Array<[number, number, number]> = [];
  private p = new THREE.Vector3(); private v = new THREE.Vector3(); private a = new THREE.Vector3();
  private started = false;
  readonly mesh: THREE.Mesh;

  constructor(
    scene: THREE.Scene, mat: THREE.Material, cols: number, rows: number,
    private segW: number, private segL: number,
    private anchors: THREE.Vector3[],
    private limit: (v: THREE.Vector3) => void,
    private iters = 6, private turb = 1,
  ) {
    this.cols = cols; this.rows = rows;
    const n = cols * rows;
    this.pts = Array.from({ length: n }, () => new THREE.Vector3());
    this.prev = Array.from({ length: n }, () => new THREE.Vector3());
    this.pos = new Float32Array(n * 3);
    const idx: number[] = [];
    for (let r = 0; r < rows - 1; r++) for (let c = 0; c < cols - 1; c++) {
      const a = r * cols + c, b = a + 1, d = a + cols, e = d + 1;
      idx.push(a, d, b, b, d, e);
    }
    this.geo.setIndex(idx);
    this.geo.setAttribute('position', new THREE.BufferAttribute(this.pos, 3));
    this.geo.setAttribute('normal', new THREE.BufferAttribute(new Float32Array(n * 3), 3));
    this.mesh = new THREE.Mesh(this.geo, mat); this.mesh.frustumCulled = false; scene.add(this.mesh);
    const diag = Math.hypot(segW, segL);
    for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) {
      const i = r * cols + c;
      if (c < cols - 1 && r > 0) this.rest.push([i, i + 1, segW]);
      if (r < rows - 1) {
        this.rest.push([i, i + cols, segL]);
        if (c < cols - 1) { this.rest.push([i, i + cols + 1, diag]); this.rest.push([i + 1, i + cols, diag]); }
      }
    }
  }
  private pin(M: THREE.Matrix4) { for (let c = 0; c < this.cols; c++) this.pts[c].copy(this.anchors[c]).applyMatrix4(M); }
  step(dt: number, M: THREE.Matrix4, invM: THREE.Matrix4, air: THREE.Vector3, t: number) {
    if (!this.started) {
      for (let r = 0; r < this.rows; r++) for (let c = 0; c < this.cols; c++) {
        const i = r * this.cols + c;
        this.pts[i].copy(this.anchors[c]); this.pts[i].y -= this.segL * r; this.pts[i].applyMatrix4(M); this.prev[i].copy(this.pts[i]);
      }
      this.started = true;
    }
    const n = this.pts.length;
    for (let i = this.cols; i < n; i++) {
      const pt = this.pts[i], pv = this.prev[i], r = Math.floor(i / this.cols), c = i % this.cols;
      this.v.copy(pt).sub(pv);
      this.a.copy(air).addScaledVector(this.v, -1 / dt).multiplyScalar(DRAG);
      this.a.y += GRAV;
      const g = this.turb * Math.min(1, r * 0.15);
      this.a.x += Math.sin(t * 5.1 + c * 1.3 + r * 0.8) * 6 * g;
      this.a.z += Math.cos(t * 4.3 + c * 0.9 + r * 1.1) * 6 * g;
      this.p.copy(pt).addScaledVector(this.v, 0.985).addScaledVector(this.a, dt * dt);
      pv.copy(pt); pt.copy(this.p);
    }
    for (let k = 0; k < this.iters; k++) {
      this.pin(M);
      for (const [i, j, L] of this.rest) {
        const a = this.pts[i], b = this.pts[j];
        this.v.copy(b).sub(a);
        const d = this.v.length(); if (d < 1e-6) continue;
        const diff = (d - L) / d * 0.5, ai = i < this.cols, bj = j < this.cols;
        if (ai && bj) continue;
        if (ai) b.addScaledVector(this.v, -diff * 2);
        else if (bj) a.addScaledVector(this.v, diff * 2);
        else { a.addScaledVector(this.v, diff); b.addScaledVector(this.v, -diff); }
      }
      for (let i = this.cols; i < n; i++) { this.p.copy(this.pts[i]).applyMatrix4(invM); this.limit(this.p); this.pts[i].copy(this.p).applyMatrix4(M); }
    }
    this.pin(M);
  }
  upload() {
    for (let i = 0; i < this.pts.length; i++) { const p = this.pts[i]; this.pos[i * 3] = p.x; this.pos[i * 3 + 1] = p.y; this.pos[i * 3 + 2] = p.z; }
    (this.geo.attributes.position as THREE.BufferAttribute).needsUpdate = true;
    this.geo.computeVertexNormals();
  }
}

const PALETTE = [0x5e6a2c, 0x6e5a3a, 0x9c8a62, 0x48502a, 0x7d7d44, 0x52402c, 0xb09f70].map((h) => new THREE.Color(h));

/** Build the ghillie: strand cards scattered over the mannequin's skin in its bind pose, skinned to the same bones. */
function buildGhillie(src: THREE.SkinnedMesh[], count: number, height: number, mat: THREE.Material): THREE.SkinnedMesh {
  // Gather every triangle in world space (bind pose) with its area, normal and the skin data of its corners.
  type Tri = { a: number; b: number; c: number; m: number };
  const tris: Tri[] = [], cum: number[] = [];
  const W: { pos: THREE.Vector3[]; nor: THREE.Vector3[]; si: THREE.BufferAttribute; sw: THREE.BufferAttribute }[] = [];
  let area = 0;
  const pa = new THREE.Vector3(), pb = new THREE.Vector3(), pc = new THREE.Vector3(), e1 = new THREE.Vector3(), e2 = new THREE.Vector3();
  src.forEach((m, mi) => {
    m.updateWorldMatrix(true, false);
    const g = m.geometry, P = g.attributes.position, N = g.attributes.normal, nm = new THREE.Matrix3().getNormalMatrix(m.matrixWorld);
    const pos = Array.from({ length: P.count }, (_, i) => new THREE.Vector3().fromBufferAttribute(P, i).applyMatrix4(m.matrixWorld));
    const nor = Array.from({ length: P.count }, (_, i) => new THREE.Vector3().fromBufferAttribute(N, i).applyMatrix3(nm).normalize());
    W.push({ pos, nor, si: g.attributes.skinIndex as THREE.BufferAttribute, sw: g.attributes.skinWeight as THREE.BufferAttribute });
    const idx = g.index!;
    for (let i = 0; i < idx.count; i += 3) {
      const a = idx.getX(i), b = idx.getX(i + 1), c = idx.getX(i + 2);
      e1.subVectors(pos[b], pos[a]); e2.subVectors(pos[c], pos[a]);
      area += e1.cross(e2).length() * 0.5; tris.push({ a, b, c, m: mi }); cum.push(area);
    }
  });
  let minY = Infinity; for (const w of W) for (const p of w.pos) minY = Math.min(minY, p.y);

  const ROWS = 4, VPS = ROWS * 4;                       // two crossed cards, ROWS rows of 2 vertices each
  const n = count, V = n * VPS;
  const pos = new Float32Array(V * 3), nor = new Float32Array(V * 3), uvs = new Float32Array(V * 2), col = new Float32Array(V * 3);
  const sIdx = new Uint16Array(V * 4), sWt = new Float32Array(V * 4), strand = new Float32Array(V * 3); // length, tip threshold, phase
  const index: number[] = [];
  let sd = 21; const r = () => { sd = (sd * 16807) % 2147483647; return sd / 2147483647; };
  const down = new THREE.Vector3(0, -1, 0), p = new THREE.Vector3(), nn = new THREE.Vector3(), d = new THREE.Vector3(), sa = new THREE.Vector3(), sb = new THREE.Vector3(), c3 = new THREE.Vector3();
  const cc = new THREE.Color();
  let s = 0, guard = 0;
  while (s < n && guard++ < n * 6) {
    // area-weighted triangle pick
    const k = r() * area; let lo = 0, hi = cum.length - 1;
    while (lo < hi) { const mid = (lo + hi) >> 1; if (cum[mid] < k) lo = mid + 1; else hi = mid; }
    const T = tris[lo], w = W[T.m];
    let u = r(), v = r(); if (u + v > 1) { u = 1 - u; v = 1 - v; }
    pa.copy(w.pos[T.a]); pb.copy(w.pos[T.b]); pc.copy(w.pos[T.c]);
    p.copy(pa).multiplyScalar(1 - u - v).addScaledVector(pb, u).addScaledVector(pc, v);
    nn.copy(w.nor[T.a]).multiplyScalar(1 - u - v).addScaledVector(w.nor[T.b], u).addScaledVector(w.nor[T.c], v).normalize();
    const hy = (p.y - minY) / height;                     // 0 soles, 1 crown
    if (hy < 0.04) continue;                              // no strands under the boots
    const head = hy > 0.84, upper = hy > 0.55;
    if (!head && !upper && r() < 0.35) continue;          // denser on hood, shoulders and back, as on a real suit
    const corner = 1 - u - v > Math.max(u, v) ? T.a : u > v ? T.b : T.c;
    const L = height * (head ? 0.07 + 0.06 * r() : upper ? 0.05 + 0.06 * r() : 0.035 + 0.05 * r());
    const wd = height * (0.012 + 0.01 * r());
    d.copy(nn).multiplyScalar(head ? 0.35 : 0.55).addScaledVector(down, head ? 0.9 : 0.6).normalize();
    sa.crossVectors(d, nn); if (sa.lengthSq() < 1e-6) sa.set(1, 0, 0); sa.normalize();
    sb.crossVectors(d, sa).normalize();
    cc.copy(PALETTE[Math.floor(r() * PALETTE.length)]).multiplyScalar(0.75 + 0.5 * r());
    const isTip = r() < 0.12 ? r() : 2, phase = r() * 6.28;
    const base = s * VPS;
    for (let card = 0; card < 2; card++) {
      const side = card ? sb : sa;
      for (let row = 0; row < ROWS; row++) {
        const t = row / (ROWS - 1);
        c3.copy(p).addScaledVector(nn, -height * 0.004).addScaledVector(d, L * t).addScaledVector(down, L * 0.25 * t * t);
        const hw = wd * (1 - 0.55 * t);
        for (let e = 0; e < 2; e++) {
          const vi = base + card * ROWS * 2 + row * 2 + e;
          pos.set([c3.x + side.x * hw * (e ? 1 : -1), c3.y + side.y * hw * (e ? 1 : -1), c3.z + side.z * hw * (e ? 1 : -1)], vi * 3);
          nor.set([nn.x, nn.y, nn.z], vi * 3);
          uvs.set([e, t], vi * 2);
          const ao = 0.45 + 0.55 * t;
          col.set([cc.r * ao, cc.g * ao, cc.b * ao], vi * 3);
          for (let j = 0; j < 4; j++) { sIdx[vi * 4 + j] = w.si.getComponent(corner, j); sWt[vi * 4 + j] = w.sw.getComponent(corner, j); }
          strand.set([L, isTip, phase], vi * 3);
        }
      }
      for (let row = 0; row < ROWS - 1; row++) {
        const a = base + card * ROWS * 2 + row * 2;
        index.push(a, a + 2, a + 1, a + 1, a + 2, a + 3);
      }
    }
    s++;
  }
  // Back to the source mesh's local space (all source primitives share one node transform and bind matrix).
  const ref = src[0], inv = new THREE.Matrix4().copy(ref.matrixWorld).invert(), m3 = new THREE.Matrix3().setFromMatrix4(ref.matrixWorld).transpose();
  for (let i = 0; i < s * VPS; i++) {
    p.fromArray(pos, i * 3).applyMatrix4(inv).toArray(pos, i * 3);
    nn.fromArray(nor, i * 3).applyMatrix3(m3).normalize().toArray(nor, i * 3);
  }
  const g = new THREE.BufferGeometry();
  const cut = s * VPS;
  g.setAttribute('position', new THREE.BufferAttribute(pos.subarray(0, cut * 3), 3));
  g.setAttribute('normal', new THREE.BufferAttribute(nor.subarray(0, cut * 3), 3));
  g.setAttribute('uv', new THREE.BufferAttribute(uvs.subarray(0, cut * 2), 2));
  g.setAttribute('color', new THREE.BufferAttribute(col.subarray(0, cut * 3), 3));
  g.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(sIdx.subarray(0, cut * 4), 4));
  g.setAttribute('skinWeight', new THREE.BufferAttribute(sWt.subarray(0, cut * 4), 4));
  g.setAttribute('aStrand', new THREE.BufferAttribute(strand.subarray(0, cut * 3), 3)); // packed: WebGPU allows 8 vertex buffers
  g.setIndex(index);
  const mesh = new THREE.SkinnedMesh(g, mat);
  mesh.position.copy(ref.position); mesh.quaternion.copy(ref.quaternion); mesh.scale.copy(ref.scale);
  mesh.bind(ref.skeleton, ref.bindMatrix);
  mesh.frustumCulled = false;
  return mesh;
}

export function createBeing(scene: THREE.Scene, opts: { strands?: number; shadows?: boolean } = {}) {
  const root = new THREE.Group();
  root.rotation.order = 'YXZ';
  const body = new THREE.Group();     // pivots at the hips: pitched from standing to prone
  root.add(body);
  scene.add(root);

  // Uniforms that drive the suit in the shader (vectors are in the strand mesh's local space, per world unit).
  const uAir = uniform(new THREE.Vector3()), uSide = uniform(new THREE.Vector3()), uGrav = uniform(new THREE.Vector3());
  const uDust = uniform(1), uBoost = uniform(0), uTipCol = uniform(new THREE.Color(1, 0.78, 0.45));

    const strandMat = new THREE.MeshStandardNodeMaterial({ side: THREE.DoubleSide, roughness: 1, metalness: 0 });
  {
    const t = uv().y, sa = attribute('aStrand', 'vec3'), L = sa.x, tipA = sa.y, phA = sa.z;
    const bend = pow(t, float(1.6)).mul(L);
    const flutter = sin(time.mul(float(7).add(phA)).add(phA.mul(3))).mul(0.25).add(sin(time.mul(13).add(phA.mul(5))).mul(0.1));
    strandMat.positionNode = positionLocal
      .add(uAir.mul(bend))
      .add(uSide.mul(bend.mul(flutter)))
      .add(uGrav.mul(t.mul(t).mul(L).mul(0.35)));
    // Three frayed fibres per card: a procedural mask across the card, ragged ends that stop at different lengths.
    const across = sin(uv().x.mul(9.42).add(phA)).abs();
    const fibre = smoothstep(0.25, 0.7, across);
    const ragged = step(t, float(1).sub(fract(phA.mul(7.31).add(uv().x.mul(2.3).floor().mul(0.37))).mul(0.35)));
    strandMat.colorNode = vertexColor().mul(fibre.mul(0.45).add(0.85));
    strandMat.opacityNode = fibre.mul(ragged);
    strandMat.alphaTest = 0.5;
    const lit = step(tipA, uDust).mul(smoothstep(0.8, 1.0, t));
    // jute is translucent: a little light always comes through the strands, so the suit never goes pitch black on its shadow side
    strandMat.emissiveNode = vertexColor().rgb.mul(0.22).add(vec3(uTipCol).mul(lit).mul(float(0.55).add(uBoost.mul(sin(time.mul(30).add(phA.mul(9))).mul(0.8).add(1.4)))));
  }
  // The suit's base layer: burlap-dyed netting over the body (vertex-painted mottling, no UVs needed).
  const suitMat = new THREE.MeshStandardNodeMaterial({ roughness: 1, metalness: 0 });
  suitMat.colorNode = vertexColor();

  // All-terrain skateboard: only while riding the surface. Its origin is the ground, RIDE_HEIGHT below the body origin.
  const boardRig = makeBoard(); boardRig.setShadow(!!opts.shadows);
  const board = boardRig.group; board.position.y = -RIDE_H; board.visible = false; root.add(board);

  // Spectrum scarf (verlet cloth), pinned at the neck.
  const scarfMat = new THREE.MeshStandardMaterial({ roughness: 0.8, side: THREE.DoubleSide, emissive: 0xffffff, emissiveIntensity: 0.25 });
  const V3 = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z);
  const pushOut = (p: THREE.Vector3, y0: number, y1: number, rx: number, rz: number) => {
    if (p.y < y0 || p.y > y1) return;
    const e = Math.hypot(p.x / rx, p.z / rz);
    if (e < 1) { const k = 1 / (e || 1e-6); p.x *= k; p.z = (e < 1e-6 ? rz : p.z * k); }
  };
  const scarf = new Cloth(scene, scarfMat, 3, 20, 0.12, 0.3, [V3(-0.09, 1.5, 0.18), V3(0, 1.5, 0.2), V3(0.09, 1.5, 0.18)],
    (p) => pushOut(p, -0.2, 1.7, 0.42, 0.32), 8, 2.6);
  scarf.mesh.visible = false;

  // ---- the character ----
  let mixer: THREE.AnimationMixer | null = null;
  const acts: Record<string, THREE.AnimationAction> = {};
  const wt: Record<string, number> = {};
  let neck: THREE.Object3D | null = null, ghillie: THREE.SkinnedMesh | null = null;
  const model = new THREE.Group(); body.add(model);
  model.rotation.y = Math.PI;                  // glTF characters face +z; the rider faces -z

  const loader = new GLTFLoader(); loader.setMeshoptDecoder(MeshoptDecoder);
  const ready = loader.loadAsync(riderUrl).then((gltf) => {
    const scn = gltf.scene;
    scn.updateMatrixWorld(true);
    const box = new THREE.Box3().setFromObject(scn), h = box.max.y - box.min.y, k = FIGURE_H / h;
    scn.scale.setScalar(k);
    scn.position.set(-(box.min.x + box.max.x) / 2 * k, -box.min.y * k - HIP_H, -(box.min.z + box.max.z) / 2 * k);
    model.add(scn);
    scn.updateMatrixWorld(true);
    const skinned: THREE.SkinnedMesh[] = [];
    scn.traverse((o) => {
      if ((o as THREE.SkinnedMesh).isSkinnedMesh) skinned.push(o as THREE.SkinnedMesh);
      if (/neck/i.test(o.name)) neck = o;
    });
    for (const m of skinned) {
      const g = m.geometry, P = g.attributes.position, c = new Float32Array(P.count * 3), v = new THREE.Vector3();
      for (let i = 0; i < P.count; i++) {   // mottled olive/brown/tan dye blotches, painted once in the bind pose
        v.fromBufferAttribute(P, i).applyMatrix4(m.matrixWorld);
        const n1 = Math.sin(v.x * 9.1 + v.y * 4.3) * Math.sin(v.z * 7.7 - v.y * 5.9), n2 = Math.sin(v.y * 21 + v.x * 13) * 0.5;
        const pick = PALETTE[Math.abs(Math.floor((n1 + n2) * 3)) % 4];
        c.set([pick.r * 0.7, pick.g * 0.7, pick.b * 0.7], i * 3);
      }
      g.setAttribute('color', new THREE.BufferAttribute(c, 3));
      m.material = suitMat; m.castShadow = !!opts.shadows; m.frustumCulled = false;
    }
    // world-space height of the figure in the scene's units, before it is posed
    const sbox = new THREE.Box3().setFromObject(scn);
    ghillie = buildGhillie(skinned, opts.strands ?? 4200, sbox.max.y - sbox.min.y, strandMat);
    ghillie.castShadow = !!opts.shadows;
    skinned[0].parent!.add(ghillie);
    mixer = new THREE.AnimationMixer(scn);
    for (const clip of gltf.animations) {
      const a = mixer.clipAction(clip); acts[clip.name] = a; wt[clip.name] = 0;
      if (/Jump_Start|Jump_Land|Roll/.test(clip.name)) { a.setLoop(THREE.LoopOnce, 1); a.clampWhenFinished = true; }
      a.enabled = true; a.setEffectiveWeight(0); a.play();
    }
    if (acts.A_TPose) acts.A_TPose.timeScale = 0;  // a held pose: the wingsuit spread
    scarf.mesh.visible = true;
    scn.traverse((o) => { const n = o.name;
      if (/thigh\.?L$/i.test(n)) legs.L.a = o; else if (/shin\.?L$/i.test(n)) legs.L.b = o; else if (/foot\.?L$/i.test(n)) legs.L.c = o;
      else if (/thigh\.?R$/i.test(n)) legs.R.a = o; else if (/shin\.?R$/i.test(n)) legs.R.b = o; else if (/foot\.?R$/i.test(n)) legs.R.c = o; });
    // Real skateboarding mocap (CMU subject 134), retargeted offline by scripts/retarget-cmu.mjs.
    return fetch(skateClipsUrl).then((r) => r.json()).then((data: SkateClips) => {
      for (const [name, c] of Object.entries(data.clips)) {
        const times = Array.from({ length: c.frames }, (_, i) => i / data.fps);
        const tracks: THREE.KeyframeTrack[] = Object.entries(c.tracks).map(([b, v]) => new THREE.QuaternionKeyframeTrack(`${THREE.PropertyBinding.sanitizeNodeName(b)}.quaternion`, times, v));
        tracks.push(new THREE.VectorKeyframeTrack(`${THREE.PropertyBinding.sanitizeNodeName('DEF-hips')}.position`, times, c.hipsPos));
        const a = mixer!.clipAction(new THREE.AnimationClip(name, -1, tracks)); acts[name] = a; wt[name] = 0;
        if (name === 'Skate_PumpJump' || name === 'Skate_Start') { a.setLoop(THREE.LoopOnce, 1); a.clampWhenFinished = true; }
        else a.setLoop(THREE.LoopPingPong, Infinity);
        a.enabled = true; a.setEffectiveWeight(0); a.play();
      }
      mocap = true;
    }).catch((e) => console.warn('skate clips unavailable, using the crouch', e));
  }).catch((e) => { console.error('rider failed to load', e); });

  interface SkateClips { fps: number; clips: Record<string, { frames: number; tracks: Record<string, number[]>; hipsPos: number[] }> }
  let mocap = false;
  type Leg = { a: THREE.Object3D | null; b: THREE.Object3D | null; c: THREE.Object3D | null };
  const legs: { L: Leg; R: Leg } = { L: { a: null, b: null, c: null }, R: { a: null, b: null, c: null } };
  let wasBoardAir = false;
  let t = 0, prone = 0, stance = 0, boardK = 0, boostK = 0, airT = 0, wasAir = false, oneShot = '', oneShotT = 0;
  const lastPos = new THREE.Vector3(), air = new THREE.Vector3(), tmp = new THREE.Vector3(), side = new THREE.Vector3();
  const M = new THREE.Matrix4(), invM = new THREE.Matrix4(), q = new THREE.Quaternion(), neckW = new THREE.Vector3(), m3 = new THREE.Matrix3();
  let started = false;

  const fire = (name: string) => { const a = acts[name]; if (!a) return; a.reset(); a.play(); oneShot = name; oneShotT = a.getClip().duration; };

  // ---- two-bone leg IK ----
  const ia = new THREE.Vector3(), ib = new THREE.Vector3(), ic = new THREE.Vector3(), it = new THREE.Vector3(), ik = new THREE.Vector3(), iq = new THREE.Quaternion(), iq2 = new THREE.Quaternion(), iv = new THREE.Vector3(), iw = new THREE.Vector3();
  const ANKLE = 0.24; // ankle above the sole, world units
  function rotateWorld(o: THREE.Object3D, from: THREE.Vector3, to: THREE.Vector3) {
    iq.setFromUnitVectors(from.normalize(), to.normalize());
    o.getWorldQuaternion(iq2); iq2.premultiply(iq);
    const pq = o.parent!.getWorldQuaternion(new THREE.Quaternion()).invert();
    o.quaternion.copy(pq.multiply(iq2)); o.updateMatrixWorld(true);
  }
  function footIK(leg: Leg, deckZ: number, weight: number) {
    if (!leg.a || !leg.b || !leg.c) return;
    leg.a.getWorldPosition(ia); leg.b.getWorldPosition(ib); leg.c.getWorldPosition(ic);
    it.set(0, DECK_TOP + ANKLE, deckZ); board.localToWorld(it);
    it.lerp(ic, 1 - weight);
    const la = ia.distanceTo(ib), lb = ib.distanceTo(ic);
    const dv = iv.copy(it).sub(ia), d = Math.min(la + lb - 1e-3, Math.max(1e-3, dv.length())); dv.normalize();
    // bend plane from the animated knee
    const pole = iw.copy(ib).sub(ia); pole.addScaledVector(dv, -pole.dot(dv)); if (pole.lengthSq() < 1e-8) pole.set(0, 0, -1); pole.normalize();
    const cosA = (la * la + d * d - lb * lb) / (2 * la * d), sinA = Math.sqrt(Math.max(0, 1 - cosA * cosA));
    ik.copy(ia).addScaledVector(dv, la * cosA).addScaledVector(pole, la * sinA);
    rotateWorld(leg.a, ib.clone().sub(ia), ik.clone().sub(ia));
    leg.b.getWorldPosition(ib); leg.c.getWorldPosition(ic);
    rotateWorld(leg.b, ic.clone().sub(ib), it.clone().sub(ib));
  }

  function update(s: BeingState, dt: number, rgb: [number, number, number]) {
    t += dt;
    root.position.set(s.x, s.y, s.z);
    const k = Math.min(1, 6 * dt);
    const run = !!s.foot, jumping = !!s.air, riding = !run && s.grounded, glide = !run && !s.grounded;
    const inAir = jumping || glide;
    airT = inAir ? airT + dt : 0;
    if (run && !jumping && wasAir) fire(s.speed > 21 ? 'Roll' : 'Jump_Land');          // touchdown on foot
    if (run && jumping && !wasAir) fire('Jump_Start');
    if (mocap && s.boardAir && !wasBoardAir) fire('Skate_PumpJump');
    if (mocap && !run && s.grounded && s.boost && oneShot !== 'Skate_Start' && boostK < 0.2) fire('Skate_Start');
    wasBoardAir = !!s.boardAir;
    wasAir = run ? jumping : glide;
    oneShotT -= dt; if (oneShotT <= 0) oneShot = '';

    // Target weights for every clip.
    const target: Record<string, number> = {};
    const sp = s.speed;
    if (run && !jumping) {
      const jog = Math.min(1, sp / 15), spr = Math.min(1, Math.max(0, (sp - 15) / 11));
      target.Idle_Loop = 1 - jog; target.Jog_Fwd_Loop = jog * (1 - spr); target.Sprint_Loop = jog * spr;
      if (acts.Jog_Fwd_Loop) acts.Jog_Fwd_Loop.timeScale = Math.max(0.7, Math.min(1.8, sp / 11));
      if (acts.Sprint_Loop) acts.Sprint_Loop.timeScale = Math.max(0.8, Math.min(1.6, sp / 22));
    } else if (run && jumping) target.Jump_Loop = 1;
    else if (riding && mocap) {
      // On the board: the CMU skater. Cruise, lean into turns by the carve roll, tuck for speed; pump-jump on a hop, push-off on a boost.
      const lean = Math.max(-1, Math.min(1, s.roll / 0.8));
      const tuck = s.tuck ? 1 : 0;
      target.Skate_Forward = (1 - Math.abs(lean)) * (1 - tuck); target.Skate_LeanRight = Math.max(0, lean) * (1 - tuck); target.Skate_LeanLeft = Math.max(0, -lean) * (1 - tuck);
      target.Skate_Tuck = tuck;
    }
    else if (riding) target.Crouch_Idle_Loop = 1;
    else target.A_TPose = 1;                                   // gliding: arms and legs spread, turned prone
    if (oneShot && (run || oneShot === 'Jump_Start' || (riding && oneShot.startsWith('Skate_')))) { for (const n in target) target[n] *= 0.15; target[oneShot] = 1; }
    const kw = Math.min(1, 10 * dt);
    for (const n in acts) {
      wt[n] += ((target[n] ?? 0) - wt[n]) * kw;
      acts[n].setEffectiveWeight(wt[n]);
    }

    // Body pose: prone in the glide, side-on on the board, a lean into the run.
    const pr = glide ? 1 : 0, st = riding && !mocap ? 1.25 : 0, bd = riding ? 1 : 0;   // the mocap skater already stands side-on
    prone += (pr - prone) * k; stance += (st - stance) * k; boardK += (bd - boardK) * Math.min(1, 12 * dt);
    const lean = run && !jumping ? -Math.min(0.22, sp * 0.008) : riding ? 0.12 : 0;
    root.rotation.set(run ? 0 : (s.grounded ? s.pitch * 0.5 : s.pitch), s.yaw, run ? 0 : -s.roll);
    body.rotation.set(-Math.PI / 2 * prone + lean, stance, riding ? s.roll * 0.35 : 0);
    // Standing, the hips sit HIP_H above the soles; on the board the soles stand on the deck.
    body.position.y = riding ? HIP_H - RIDE_H + DECK_TOP : 0;
    board.visible = boardK > 0.05; board.scale.setScalar(Math.max(boardK, 1e-3));
    if (riding) boardRig.roll(sp * dt);
    board.rotation.x = riding ? s.pitch * 0.5 : 0;   // the root carries half the slope pitch; the board takes the rest, so all four wheels sit on the ground

    if (mixer) mixer.update(dt);
    // Feet stay on the deck: two-bone IK pulls each foot to its strap (front foot left, regular stance), keeping the knee's bend plane.
    if (riding && mocap && boardK > 0.9) {
      root.updateMatrixWorld(true);
      const pushing = oneShot === 'Skate_Start';
      footIK(legs.L, -0.62, 1);
      if (!pushing) footIK(legs.R, 0.62, 1);
    }

    // Stardust: lit tips = charge; boosting makes them blaze and flutter.
    uDust.value = Math.max(0, Math.min(1, s.dust ?? 1));
    boostK += ((s.boost ? 1 : 0) - boostK) * Math.min(1, 10 * dt);
    uBoost.value = boostK;

    // Air the suit feels: opposite to the rider's motion, plus a slow gust. Expressed in the strand mesh's local space.
    root.updateMatrixWorld(true);
    if (!started) lastPos.copy(root.position);
    air.copy(lastPos).sub(root.position).multiplyScalar(1 / Math.max(dt, 1e-4));
    lastPos.copy(root.position);
    if (air.length() > 400) air.setLength(400);
    if (ghillie) {
      const sp01 = Math.min(1, air.length() / 60);
      tmp.copy(air).normalize().multiplyScalar(0.25 + 0.95 * sp01).add(side.set(Math.sin(t * 0.7) * 0.12, 0, Math.cos(t * 0.5) * 0.12));
      m3.setFromMatrix4(ghillie.matrixWorld).invert();
      uAir.value.copy(tmp).applyMatrix3(m3);
      side.set(-air.z, 0, air.x); if (side.lengthSq() < 1e-6) side.set(1, 0, 0);
      side.normalize().multiplyScalar(0.15 + 0.5 * sp01).add(tmp.set(0, 0.08, 0));
      uSide.value.copy(side).applyMatrix3(m3);
      uGrav.value.set(0, -1, 0).applyMatrix3(m3);
    }

    // Scarf: the spectrum colour, pinned at the neck bone.
    scarfMat.color.setRGB(rgb[0], rgb[1], rgb[2]); scarfMat.emissive.setRGB(rgb[0], rgb[1], rgb[2]);
    if (neck) {
      (neck as THREE.Object3D).getWorldPosition(neckW);
      body.getWorldQuaternion(q);
      M.compose(neckW, q, tmp.set(1, 1, 1)).multiply(invM.makeTranslation(0, -1.5, 0));
      invM.copy(M).invert();
      const sdt = Math.min(dt, 1 / 30);
      for (let sub = 0; sub < 2; sub++) scarf.step(sdt / 2, M, invM, air, t);
      scarf.upload();
    }
    started = true;
  }

  return { root, update, ready };
}
