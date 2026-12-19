// The rider: a rigged, skinned human (Quaternius Universal Animation Library mannequin, CC0) wearing a sniper ghillie suit.
// The suit is thousands of jute/burlap strand cards skinned to the same skeleton, so they move with every bone; in the shader they
// stream back with the airflow, sag with gravity and flutter. A share of strand tips hold stardust: lit tips = charge, boosting flares them.
// Animation clips (CC0) are blended by state: idle / jog / sprint on foot, jump start-loop-land, roll on hard landings,
// a crouched stance on the board, and the arms-out T pose turned prone for the wingsuit glide.
// The spectrum scarf is still verlet cloth, pinned at the neck.
import * as THREE from 'three/webgpu';
import { attribute, uniform, uv, positionLocal, time, sin, vec3, float, smoothstep, step, fract, vertexColor, pow, floor, int, ivec2, textureLoad } from 'three/tsl';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/examples/jsm/libs/meshopt_decoder.module.js';
import riderUrl from './assets/rider.glb?url';
import { makeBoard, DECK_TOP } from './board';

export interface BeingState {
  x: number; y: number; z: number;
  yaw: number; pitch: number; roll: number;
  grounded: boolean;
  speed: number;
  foot?: boolean; phase?: number; stride?: number; air?: boolean; // on foot: running pose
  boardAir?: boolean; tuck?: boolean; // on the board: off the ground without wings; tucked for speed
  grabHand?: string; grind2?: boolean;
  /** Stance: goofy = right foot forward (faces the other side of the board). */
  goofy?: boolean;
  /** Foot control (the sticks move the feet): each stick y down positive; trick phase and timings from src/tricks.ts. */
  feet?: { nose: { x: number; y: number }; tail: { x: number; y: number }; phase: string; popStick: string; airT: number; caught: boolean; caughtL: boolean; caughtR: boolean; strength: number };
  trickFlip?: number; trickShuv?: number; spin?: number; manual?: number; feetUp?: boolean; tweak?: { pitch: number; roll: number; shifty: number }; slide?: boolean; grab?: string; bail?: boolean; // board tricks (src/tricks.ts)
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
      // long-range attachment (tether): no point further from its column's pin than its rest distance along the cloth (x1.05),
      // so fast moves and flips can't stretch the scarf out however hard the air pulls
      for (let i = this.cols; i < n; i++) {
        const pin = this.pts[i % this.cols], max = Math.floor(i / this.cols) * this.segL * 1.05;
        this.v.copy(this.pts[i]).sub(pin); const d = this.v.length();
        if (d > max) this.pts[i].copy(pin).addScaledVector(this.v, max / d);
      }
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
/** Per-strand data for the CPU strand simulation, in skeleton bind space (bindMatrix applied), plus the skin weights of each root. */
export interface StrandSim { n: number; root: Float32Array; mid: Float32Array; tip: Float32Array; nrm: Float32Array; si: Uint16Array; sw: Float32Array }
export const GUIDE_EVERY = 6;   // one simulated guide strand per clump of about six
function buildGhillie(src: THREE.SkinnedMesh[], count: number, height: number, mat: THREE.Material): { mesh: THREE.SkinnedMesh; sim: StrandSim } {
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

  const ROWS = 5, VPS = ROWS * 4;                       // two crossed cards, ROWS rows of 2 vertices each (5 rows so the strand can curve)
  const n = count, V = n * VPS;
  const pos = new Float32Array(V * 3), nor = new Float32Array(V * 3), uvs = new Float32Array(V * 2), col = new Float32Array(V * 3);
  const sIdx = new Uint16Array(V * 4), sWt = new Float32Array(V * 4), strand = new Float32Array(V * 4); // length, tip threshold, phase, strand index
  const simMid = new Float32Array(n * 3), strandCol = new Float32Array(n * 3);
  const simRoot = new Float32Array(n * 3), simTip = new Float32Array(n * 3), simNrm = new Float32Array(n * 3), simSi = new Uint16Array(n * 4), simSw = new Float32Array(n * 4);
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
    const L = height * (head ? 0.08 + 0.07 * r() : upper ? 0.06 + 0.07 * r() : 0.045 + 0.055 * r());
    const wd = height * (0.012 + 0.01 * r());
    d.copy(nn).multiplyScalar(0.3).addScaledVector(down, 1).normalize();   // jute hangs: strands start pointing down, the simulation keeps them there
    sa.crossVectors(d, nn); if (sa.lengthSq() < 1e-6) sa.set(1, 0, 0); sa.normalize();
    sb.crossVectors(d, sa).normalize();
    cc.copy(PALETTE[Math.floor(r() * PALETTE.length)]).multiplyScalar(0.75 + 0.5 * r()); strandCol.set([cc.r, cc.g, cc.b], s * 3);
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
          strand.set([L, isTip, phase, s], vi * 4);
        }
      }
      for (let row = 0; row < ROWS - 1; row++) {
        const a = base + card * ROWS * 2 + row * 2;
        index.push(a, a + 2, a + 1, a + 1, a + 2, a + 3);
      }
    }
    // simulation data: root on the skin, rigid tip at the end of the strand, surface normal, skin weights
    simRoot.set([p.x, p.y, p.z], s * 3);
    c3.copy(p).addScaledVector(d, L).addScaledVector(down, L * 0.25); simTip.set([c3.x, c3.y, c3.z], s * 3);
    c3.copy(p).addScaledVector(d, L * 0.5).addScaledVector(down, L * 0.0625); simMid.set([c3.x, c3.y, c3.z], s * 3);
    simNrm.set([nn.x, nn.y, nn.z], s * 3);
    for (let j = 0; j < 4; j++) { simSi[s * 4 + j] = w.si.getComponent(corner, j); simSw[s * 4 + j] = w.sw.getComponent(corner, j); }
    s++;
  }
  // Clumps: every GUIDE_EVERY-th strand is a simulated guide; every strand follows its nearest guide (TressFX-style follow strands),
  // and takes half its colour, so the suit reads as layered clumps rather than an even fuzz.
  const G = Math.ceil(s / GUIDE_EVERY), guideOf = new Int32Array(s);
  for (let i = 0; i < s; i++) {
    let best = 0, bd = Infinity;
    for (let g2 = 0; g2 < G; g2++) {
      const j = g2 * GUIDE_EVERY, dx = simRoot[i * 3] - simRoot[j * 3], dy = simRoot[i * 3 + 1] - simRoot[j * 3 + 1], dz = simRoot[i * 3 + 2] - simRoot[j * 3 + 2], dd = dx * dx + dy * dy + dz * dz;
      if (dd < bd) { bd = dd; best = g2; }
    }
    guideOf[i] = best;
    const gj = best * GUIDE_EVERY;
    for (let v = i * VPS; v < (i + 1) * VPS; v++) {
      strand[v * 4 + 3] = best;
      const ao = 0.45 + 0.55 * uvs[v * 2 + 1];
      for (let k = 0; k < 3; k++) col[v * 3 + k] = col[v * 3 + k] * 0.5 + strandCol[gj * 3 + k] * ao * 0.5;
    }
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
  g.setAttribute('aStrand', new THREE.BufferAttribute(strand.subarray(0, cut * 4), 4)); // packed: WebGPU allows 8 vertex buffers
  g.setIndex(index);
  const mesh = new THREE.SkinnedMesh(g, mat);
  mesh.position.copy(ref.position); mesh.quaternion.copy(ref.quaternion); mesh.scale.copy(ref.scale);
  mesh.bind(ref.skeleton, ref.bindMatrix);
  mesh.frustumCulled = false;
  // simulation points into bind space: world (bind pose) -> mesh local -> bindMatrix
  const toBind = new THREE.Matrix4().multiplyMatrices(ref.bindMatrix, inv), nb = new THREE.Matrix3().setFromMatrix4(toBind);
  const gRoot = new Float32Array(G * 3), gMid = new Float32Array(G * 3), gTip = new Float32Array(G * 3), gNrm = new Float32Array(G * 3), gSi = new Uint16Array(G * 4), gSw = new Float32Array(G * 4);
  for (let g2 = 0; g2 < G; g2++) {
    const i = g2 * GUIDE_EVERY;
    p.fromArray(simRoot, i * 3).applyMatrix4(toBind).toArray(gRoot, g2 * 3);
    p.fromArray(simMid, i * 3).applyMatrix4(toBind).toArray(gMid, g2 * 3);
    p.fromArray(simTip, i * 3).applyMatrix4(toBind).toArray(gTip, g2 * 3);
    nn.fromArray(simNrm, i * 3).applyMatrix3(nb).normalize().toArray(gNrm, g2 * 3);
    gSi.set(simSi.subarray(i * 4, i * 4 + 4), g2 * 4); gSw.set(simSw.subarray(i * 4, i * 4 + 4), g2 * 4);
  }
  return { mesh, sim: { n: G, root: gRoot, mid: gMid, tip: gTip, nrm: gNrm, si: gSi, sw: gSw } };
}

/**
 * Ghillie strand physics, after the techniques of open-source hair and cloth solvers (TressFX, Unity Demo Team Hair, MagicaCloth,
 * VRM spring bones, Ten Minute Physics): one simulated GUIDE strand per clump, three points each (skinned root, free middle, free tip).
 *  - Inertia limit: the strands only feel a capped share of the rider's own movement and turning (the rest is carried rigidly),
 *    so speed, flips and spins never fling them out; a teleport snaps them back to the pose.
 *  - Two substeps of verlet with decay; gravity; air drag only ACROSS each segment (strands lying along the wind stop flapping) plus gusts.
 *  - Follow-the-leader length constraints root -> middle -> tip: the motion ripples down the strand with a lag (follow-through).
 *  - Shape: a gentle pull toward the rest pose near the root (it keeps its puff), almost none at the tip (gravity wins).
 *  - Max distance from the skinned pose, and a backstop so no point goes under the skin.
 * Each guide's middle and tip offsets go to a float texture (2 texels per guide); the vertex shader bends every strand of the clump
 * along a curve through those offsets.
 */
export class StrandPhysics {
  readonly tex: THREE.DataTexture; readonly W = 64;
  private st: Float32Array;   // per guide: mid p(3) q(3), tip p(3) q(3)
  private data: Float32Array; private started = false;
  private m = new THREE.Matrix4(); private wInv = new THREE.Matrix3();
  private prevRoot = new THREE.Matrix4(); private dM = new THREE.Matrix4(); private tq = new THREE.Quaternion();
  private tq2 = new THREE.Quaternion(); private ts = new THREE.Vector3(); private tp = new THREE.Vector3();
  static INERTIA = 0.6; static SPEED_CAP = 15; static TURN_CAP = 9.4;   // share of the rider's motion felt; caps in units/s and rad/s
  constructor(private sim: StrandSim, private mesh: THREE.SkinnedMesh) {
    const rows = Math.ceil(sim.n * 2 / this.W);
    this.data = new Float32Array(this.W * rows * 4);
    this.tex = new THREE.DataTexture(this.data as unknown as BufferSource, this.W, rows, THREE.RGBAFormat, THREE.FloatType);
    this.tex.needsUpdate = true;
    this.st = new Float32Array(sim.n * 12);
  }
  /** air: velocity of the air relative to the rider (world units/s). frame: the rider's root (its motion is what the strands inherit). */
  step(dt: number, air: THREE.Vector3, t: number, frame: THREE.Object3D) {
    const { sim, mesh, st } = this, sk = mesh.skeleton, B = sk.boneMatrices!;
    sk.update();
    this.m.multiplyMatrices(mesh.matrixWorld, mesh.bindMatrixInverse);
    const e = this.m.elements;
    this.wInv.setFromMatrix4(mesh.matrixWorld).invert();
    const wi = this.wInv.elements;
    // --- inertia limit: carry particles rigidly with the part of the rider's motion they should not feel ---
    const h = Math.min(dt, 1 / 30);
    let carry: THREE.Matrix4 | null = null, snap = !this.started;
    if (this.started) {
      this.dM.multiplyMatrices(frame.matrixWorld, this.prevRoot.clone().invert());   // the rider's rigid motion since last frame
      this.dM.decompose(this.tp, this.tq, this.ts);
      const pivot = new THREE.Vector3().setFromMatrixPosition(this.prevRoot);
      // translation of the root this frame
      const rootNow = new THREE.Vector3().setFromMatrixPosition(frame.matrixWorld), dPos = rootNow.clone().sub(pivot);
      const angle = 2 * Math.acos(Math.min(1, Math.abs(this.tq.w)));
      if (dPos.length() > 30 || angle > 1.05) snap = true;   // teleport or a huge snap turn: reset to the pose
      else {
        const feltPos = dPos.clone().multiplyScalar(StrandPhysics.INERTIA); if (feltPos.length() > StrandPhysics.SPEED_CAP * h) feltPos.setLength(StrandPhysics.SPEED_CAP * h);
        const feltAng = Math.min(angle * StrandPhysics.INERTIA, StrandPhysics.TURN_CAP * h), keep = angle > 1e-6 ? 1 - feltAng / angle : 1;
        this.tq2.identity().slerp(this.tq, keep);                                   // the rotation that is carried rigidly
        carry = new THREE.Matrix4().makeTranslation(-pivot.x, -pivot.y, -pivot.z)
          .premultiply(new THREE.Matrix4().makeRotationFromQuaternion(this.tq2))
          .premultiply(new THREE.Matrix4().makeTranslation(pivot.x + dPos.x - feltPos.x, pivot.y + dPos.y - feltPos.y, pivot.z + dPos.z - feltPos.z));
      }
    }
    this.prevRoot.copy(frame.matrixWorld);
    const ce = carry ? carry.elements : null;
    const xf = (o: number) => { if (!ce) return; const x = st[o], y = st[o + 1], z = st[o + 2];
      st[o] = ce[0] * x + ce[4] * y + ce[8] * z + ce[12]; st[o + 1] = ce[1] * x + ce[5] * y + ce[9] * z + ce[13]; st[o + 2] = ce[2] * x + ce[6] * y + ce[10] * z + ce[14]; };
    const SUB = 2, hs = h / SUB, hs2 = hs * hs, decay = Math.exp(-1.5 * hs), G = -26, drag = 3.0;
    const ax = air.x, ay = air.y, az = air.z, wind = Math.min(1, Math.hypot(ax, ay, az) / 40);
    const skin = (src: Float32Array, i: number, res: number[], w3: boolean) => {
      const x = src[i * 3], y = src[i * 3 + 1], z = src[i * 3 + 2];
      let rx = 0, ry = 0, rz = 0;
      for (let j = 0; j < 4; j++) {
        const wgt = sim.sw[i * 4 + j]; if (wgt === 0) continue;
        const o = sim.si[i * 4 + j] * 16;
        rx += wgt * (B[o] * x + B[o + 4] * y + B[o + 8] * z + (w3 ? B[o + 12] : 0));
        ry += wgt * (B[o + 1] * x + B[o + 5] * y + B[o + 9] * z + (w3 ? B[o + 13] : 0));
        rz += wgt * (B[o + 2] * x + B[o + 6] * y + B[o + 10] * z + (w3 ? B[o + 14] : 0));
      }
      res[0] = e[0] * rx + e[4] * ry + e[8] * rz + (w3 ? e[12] : 0);
      res[1] = e[1] * rx + e[5] * ry + e[9] * rz + (w3 ? e[13] : 0);
      res[2] = e[2] * rx + e[6] * ry + e[10] * rz + (w3 ? e[14] : 0);
    };
    const R = [0, 0, 0], QM = [0, 0, 0], QT = [0, 0, 0], N = [0, 0, 0];
    const out = this.data;
    for (let i = 0; i < sim.n; i++) {
      skin(sim.root, i, R, true); skin(sim.mid, i, QM, true); skin(sim.tip, i, QT, true); skin(sim.nrm, i, N, false);
      const nl = Math.hypot(N[0], N[1], N[2]) || 1; N[0] /= nl; N[1] /= nl; N[2] /= nl;
      const L1 = Math.hypot(QM[0] - R[0], QM[1] - R[1], QM[2] - R[2]), L2 = Math.hypot(QT[0] - QM[0], QT[1] - QM[1], QT[2] - QM[2]), L = L1 + L2;
      const o = i * 12;
      if (snap) { for (let k = 0; k < 3; k++) { st[o + k] = st[o + 3 + k] = QM[k]; st[o + 6 + k] = st[o + 9 + k] = QT[k]; } continue; }
      xf(o); xf(o + 3); xf(o + 6); xf(o + 9);
      for (let sub = 0; sub < SUB; sub++) {
        // integrate middle (o) and tip (o+6): inertia with decay, gravity, cross-wind drag, gusts
        for (const [pp, anchorIdx] of [[o, -1], [o + 6, o]] as const) {
          const qx = pp + 3;
          const vx = (st[pp] - st[qx]) / hs, vy = (st[pp + 1] - st[qx + 1]) / hs, vz = (st[pp + 2] - st[qx + 2]) / hs;
          // segment direction (from the point it hangs from)
          const sx0 = anchorIdx < 0 ? R[0] : st[anchorIdx], sy0 = anchorIdx < 0 ? R[1] : st[anchorIdx + 1], sz0 = anchorIdx < 0 ? R[2] : st[anchorIdx + 2];
          let dx = st[pp] - sx0, dy = st[pp + 1] - sy0, dz = st[pp + 2] - sz0; const dl = Math.hypot(dx, dy, dz) || 1; dx /= dl; dy /= dl; dz /= dl;
          let rx = ax - vx, ry = ay - vy, rz = az - vz; const along = rx * dx + ry * dy + rz * dz; rx -= along * dx; ry -= along * dy; rz -= along * dz;   // only across the segment
          const gust = Math.sin(t * 2.1 + i * 0.37) * 0.5 + 0.5, fl = (Math.sin(t * 9 + i * 1.7) * 5 + 3 * gust) * (0.3 + wind), fl2 = Math.cos(t * 7.3 + i * 2.3) * 5 * (0.3 + wind);
          const fx = drag * rx + fl, fy = G + drag * ry, fz = drag * rz + fl2;
          const nx = st[pp] + (st[pp] - st[qx]) * decay + fx * hs2, ny = st[pp + 1] + (st[pp + 1] - st[qx + 1]) * decay + fy * hs2, nz = st[pp + 2] + (st[pp + 2] - st[qx + 2]) * decay + fz * hs2;
          st[qx] = st[pp]; st[qx + 1] = st[pp + 1]; st[qx + 2] = st[pp + 2];
          // clamp the step (TressFX position-delta clamp)
          let mx = nx - st[pp], my = ny - st[pp + 1], mz = nz - st[pp + 2]; const ml = Math.hypot(mx, my, mz), cap = 0.15 * L;
          if (ml > cap) { mx *= cap / ml; my *= cap / ml; mz *= cap / ml; }
          st[pp] += mx; st[pp + 1] += my; st[pp + 2] += mz;
        }
        // shape (strong near the root, weak at the tip), max distance from the pose, backstop, follow-the-leader length
        const constrain = (pp: number, Q: number[], kShape: number, maxD: number) => {
          st[pp] += (Q[0] - st[pp]) * kShape; st[pp + 1] += (Q[1] - st[pp + 1]) * kShape; st[pp + 2] += (Q[2] - st[pp + 2]) * kShape;
          let dx = st[pp] - Q[0], dy = st[pp + 1] - Q[1], dz = st[pp + 2] - Q[2]; const d = Math.hypot(dx, dy, dz);
          if (d > maxD) { dx *= maxD / d; dy *= maxD / d; dz *= maxD / d; st[pp] = Q[0] + dx; st[pp + 1] = Q[1] + dy; st[pp + 2] = Q[2] + dz; }
          const into = (st[pp] - R[0]) * N[0] + (st[pp + 1] - R[1]) * N[1] + (st[pp + 2] - R[2]) * N[2], min = 0.05 * L;
          if (into < min) { st[pp] += N[0] * (min - into); st[pp + 1] += N[1] * (min - into); st[pp + 2] += N[2] * (min - into); }
        };
        constrain(o, QM, 0.3, 0.25 * L); constrain(o + 6, QT, 0.04, 0.6 * L);
        const ftl = (pp: number, ax0: number, ay0: number, az0: number, len: number) => {
          const dx = st[pp] - ax0, dy = st[pp + 1] - ay0, dz = st[pp + 2] - az0, d = Math.hypot(dx, dy, dz) || 1e-6, k = 1 - len / d;
          const cx = dx * k, cy = dy * k, cz = dz * k;
          st[pp] -= cx; st[pp + 1] -= cy; st[pp + 2] -= cz;
          st[pp + 3] -= cx * 0.85; st[pp + 4] -= cy * 0.85; st[pp + 5] -= cz * 0.85;   // FTL velocity correction (keeps energy from building up)
        };
        ftl(o, R[0], R[1], R[2], L1); ftl(o + 6, st[o], st[o + 1], st[o + 2], L2);
      }
      // offsets from the rigid pose, into mesh-local units: texel 2i = middle, 2i+1 = tip (w = guide length)
      for (const [pp, Q, tx] of [[o, QM, i * 2], [o + 6, QT, i * 2 + 1]] as const) {
        const wx = st[pp] - Q[0], wy = st[pp + 1] - Q[1], wz = st[pp + 2] - Q[2];
        out[tx * 4] = wi[0] * wx + wi[3] * wy + wi[6] * wz;
        out[tx * 4 + 1] = wi[1] * wx + wi[4] * wy + wi[7] * wz;
        out[tx * 4 + 2] = wi[2] * wx + wi[5] * wy + wi[8] * wz;
        out[tx * 4 + 3] = L;
      }
    }
    this.started = true;
    this.tex.needsUpdate = true;
  }
}

export function createBeing(scene: THREE.Scene, opts: { strands?: number; shadows?: boolean } = {}) {
  const root = new THREE.Group();
  root.rotation.order = 'YXZ';
  const body = new THREE.Group();     // pivots at the hips: pitched from standing to prone
  body.rotation.order = 'YXZ';        // yaw (stance) last, so x is the rider's own forward lean and z their side bend
  root.add(body);
  scene.add(root);

  // Uniforms that drive the suit in the shader (vectors are in the strand mesh's local space, per world unit).
  let strands: StrandPhysics | null = null;
  let attachStrandTexture: (tex: THREE.DataTexture) => void = () => {};
  const uDust = uniform(1), uBoost = uniform(0), uTipCol = uniform(new THREE.Color(1, 0.78, 0.45));

    const strandMat = new THREE.MeshStandardNodeMaterial({ side: THREE.DoubleSide, roughness: 1, metalness: 0 });
  {
    const t = uv().y, sa = attribute('aStrand', 'vec4'), tipA = sa.y, phA = sa.z, idx = sa.w;
    // the bend from StrandPhysics is wired in once the rider has loaded (attachStrandTexture)
    attachStrandTexture = (tex: THREE.DataTexture) => {
      const i2 = idx.mul(2), row = floor(i2.div(64)), col = i2.sub(row.mul(64));
      const mid = textureLoad(tex, ivec2(int(col), int(row))), tip = textureLoad(tex, ivec2(int(col).add(1), int(row)));
      const k = sa.x.div(tip.w.max(1e-4));                                   // this strand's length over its guide's
      // curve through 0 at the root, the guide's middle offset at t=0.5 and its tip offset at t=1
      const off = mid.xyz.mul(4).sub(tip.xyz).mul(t).add(tip.xyz.mul(2).sub(mid.xyz.mul(4)).mul(t.mul(t)));
      strandMat.positionNode = positionLocal.add(off.mul(k));
      strandMat.needsUpdate = true;
    };
    // Three frayed fibres per card: a procedural mask across the card, ragged ends that stop at different lengths.
    const across = sin(uv().x.mul(9.42).add(phA)).abs();
    const fibre = smoothstep(0.25, 0.7, across);
    const ragged = step(t, float(1).sub(fract(phA.mul(7.31).add(uv().x.mul(2.3).floor().mul(0.37))).mul(0.35)));
    strandMat.colorNode = vertexColor().mul(fibre.mul(0.45).add(0.85));
    strandMat.opacityNode = fibre.mul(ragged);
    strandMat.alphaTest = 0.5;
    strandMat.alphaToCoverage = true;   // soft strand edges under MSAA, no sorting
    const lit = step(tipA, uDust).mul(smoothstep(0.8, 1.0, t));
    // jute is translucent: a little light always comes through the strands, so the suit never goes pitch black on its shadow side
    strandMat.emissiveNode = vertexColor().rgb.mul(0.22).add(vec3(uTipCol).mul(lit).mul(float(0.55).add(uBoost.mul(sin(time.mul(30).add(phA.mul(9))).mul(0.8).add(1.4)))));
  }
  // The suit's base layer: burlap-dyed netting over the body (vertex-painted mottling, no UVs needed).
  const suitMat = new THREE.MeshStandardNodeMaterial({ roughness: 1, metalness: 0 });
  suitMat.colorNode = vertexColor();

  // All-terrain skateboard: only while riding the surface. Its origin is the ground, RIDE_HEIGHT below the body origin.
  const boardRig = makeBoard(); boardRig.setShadow(!!opts.shadows);
  // The board hangs from a pivot at deck height so flips and shove-its turn it about its own middle.
  const PIV = 0.35;
  const boardPivot = new THREE.Group(); boardPivot.rotation.order = 'YXZ'; boardPivot.position.y = -RIDE_H + PIV; root.add(boardPivot);
  const board = boardRig.group; board.position.y = -PIV; board.visible = false; boardPivot.add(board);
  let boardLift = 0, slideK = 0;

  // Spectrum scarf (verlet cloth), pinned at the neck.
  const scarfMat = new THREE.MeshStandardMaterial({ roughness: 0.8, side: THREE.DoubleSide, emissive: 0xffffff, emissiveIntensity: 0.25 });
  const V3 = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z);
  const pushOut = (p: THREE.Vector3, y0: number, y1: number, rx: number, rz: number) => {
    if (p.y < y0 || p.y > y1) return;
    const e = Math.hypot(p.x / rx, p.z / rz);
    if (e < 1) { const k = 1 / (e || 1e-6); p.x *= k; p.z = (e < 1e-6 ? rz : p.z * k); }
  };
  const scarf = new Cloth(scene, scarfMat, 3, 11, 0.12, 0.28, [V3(-0.09, 1.5, 0.18), V3(0, 1.5, 0.2), V3(0.09, 1.5, 0.18)],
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
    const built = buildGhillie(skinned, opts.strands ?? 4200, sbox.max.y - sbox.min.y, strandMat);
    ghillie = built.mesh;
    strands = new StrandPhysics(built.sim, built.mesh);
    attachStrandTexture(strands.tex);
    ghillie.castShadow = !!opts.shadows;
    if (/bare/.test(location.hash)) ghillie.visible = false;   // test hook: #bare hides the suit strands to check the pose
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
      else if (/upper_?arm\.?L$/i.test(n)) arms.L.a = o; else if (/forearm\.?L$/i.test(n)) arms.L.b = o; else if (/hand\.?L$/i.test(n)) arms.L.c = o;
      else if (/upper_?arm\.?R$/i.test(n)) arms.R.a = o; else if (/forearm\.?R$/i.test(n)) arms.R.b = o; else if (/hand\.?R$/i.test(n)) arms.R.c = o;
      else if (/thigh\.?R$/i.test(n)) legs.R.a = o; else if (/shin\.?R$/i.test(n)) legs.R.b = o; else if (/foot\.?R$/i.test(n)) legs.R.c = o;
      else if (/spine\.?001$/.test(n)) spine1 = o; else if (/spine\.?003$/.test(n)) spine3 = o; else if (/-head$/i.test(n)) head = o;
      else if (/toe\.?L$/i.test(n)) toes.L = o; else if (/toe\.?R$/i.test(n)) toes.R = o; });
    posed = true;
  }).catch((e) => { console.error('rider failed to load', e); });

  let posed = false;   // skeleton found: the skate stance is posed procedurally (see skatePose)
  let spine1: THREE.Object3D | null = null, spine3: THREE.Object3D | null = null, head: THREE.Object3D | null = null;
  const toes: { L: THREE.Object3D | null; R: THREE.Object3D | null } = { L: null, R: null };
  type Leg = { a: THREE.Object3D | null; b: THREE.Object3D | null; c: THREE.Object3D | null };
  const legs: { L: Leg; R: Leg } = { L: { a: null, b: null, c: null }, R: { a: null, b: null, c: null } };
  const arms: { L: Leg; R: Leg } = { L: { a: null, b: null, c: null }, R: { a: null, b: null, c: null } };
  let wasBoardAir = false;
  let t = 0, prone = 0, stance = 0, boardK = 0, boostK = 0, airT = 0, wasAir = false, oneShot = '', oneShotT = 0;
  const lastPos = new THREE.Vector3(), air = new THREE.Vector3(), tmp = new THREE.Vector3(), side = new THREE.Vector3();
  const M = new THREE.Matrix4(), invM = new THREE.Matrix4(), q = new THREE.Quaternion(), neckW = new THREE.Vector3(), m3 = new THREE.Matrix3();
  let started = false;

  const fire = (name: string) => { const a = acts[name]; if (!a) return; a.reset(); a.play(); oneShot = name; oneShotT = a.getClip().duration; };

  // ---- feet follow their sticks (board-local targets: z along the board, + toward the tail; x across; y up) ----
  // After Skater XL's foot model (docs/TRICK-SYSTEM.md, "Feet"): each foot is planted on its spot and its stick slides it a little
  // (about 5 cm, 0.13 units, across and along); the setup stick's foot never slides along. Once the board is popped and released,
  // the sideways range jumps to about 50 cm (1.27 units): the flicking foot kicks off the toe or heel edge with its stick, the
  // scooping foot sweeps; both are free (lifted) until that foot catches, then it plants again. Feet ease at about 10/s.
  // Crouch follows the centre-of-mass heights of that model: riding 1.042, setup 0.79 down to 0.684 with pop strength, manual 0.95,
  // grind 0.89, powerslide 0.94, caught in the air knees up. Units: hips drop = (1.042 - height) metres x 2.55 units per metre.
  const M2U = 2.55, COM = { RIDE: 1.042, SETUP: 0.79, HIGH: 0.684, MANUAL: 0.95, GRIND: 0.89, SLIDE: 0.942, AIR: 0.9, IMPACT: 0.86 };
  const FOOT = { NOSE_Z: -0.62, TAIL_Z: 0.62, OFFSET: 0.05 * M2U, POP_OFFSET: 0.5 * M2U, LIFT: 0.34, DRAG: 0.42, EASE: 10, FREE_EASE: 8 };
  const footL = new THREE.Vector3(0, 0, FOOT.NOSE_Z), footR = new THREE.Vector3(0, 0, FOOT.TAIL_Z), wantL = new THREE.Vector3(), wantR = new THREE.Vector3();
  let crouch = 0, impact = 0, wasAirF = false, setupBlend = 0;
  const drop = (h: number) => Math.max(0, (COM.RIDE - h) * M2U);
  function footTargets(fr: BeingState['feet'], dt: number, extra: { manual: number; grind: boolean; slide: boolean }) {
    const y0 = DECK_TOP + ANKLE;
    wantL.set(0, y0, FOOT.NOSE_Z); wantR.set(0, y0, FOOT.TAIL_Z);
    let hips = 0, ease = FOOT.EASE;
    if (fr) {
      const n = fr.nose, tl = fr.tail;
      setupBlend += ((fr.phase === 'setup' ? fr.strength : 0) - setupBlend) * Math.min(1, 10 * dt);
      if (fr.phase === 'ride' || fr.phase === 'setup') {
        // planted: a small slide with each stick (across always; along only for a foot that is not setting up the pop)
        const tailSetting = fr.phase === 'setup' && fr.popStick === 'tail', noseSetting = fr.phase === 'setup' && fr.popStick === 'nose';
        wantL.x += n.x * FOOT.OFFSET; if (!noseSetting) wantL.z += n.y * FOOT.OFFSET;
        wantR.x += tl.x * FOOT.OFFSET; if (!tailSetting) wantR.z += tl.y * FOOT.OFFSET;
        hips = fr.phase === 'setup' ? drop(COM.SETUP - setupBlend * (COM.SETUP - COM.HIGH)) : extra.grind ? drop(COM.GRIND) : extra.manual ? drop(COM.MANUAL) : extra.slide ? drop(COM.SLIDE) : 0;
      } else if (fr.phase === 'air') {
        if (!fr.caught) {
          // released: wide sideways range; the flip foot kicks off the edge, the pop foot scoops; the front foot drags up the board
          ease = FOOT.FREE_EASE;
          const tailPop = fr.popStick === 'tail', drag = Math.min(1, fr.airT / 0.12);
          const flipS = tailPop ? n : tl, popS = tailPop ? tl : n;
          const flipFoot = tailPop ? wantL : wantR, popFoot = tailPop ? wantR : wantL;
          flipFoot.x = flipS.x * FOOT.POP_OFFSET;
          flipFoot.z += (tailPop ? -1 : 1) * FOOT.DRAG * drag;                   // the drag toward the other end
          flipFoot.y = y0 + FOOT.LIFT * (0.7 + 0.6 * Math.min(1, Math.abs(flipS.x)));
          popFoot.x = popS.x * FOOT.POP_OFFSET;
          popFoot.y = y0 + FOOT.LIFT * 1.25;
          if (fr.caughtL) wantL.set(0, y0, FOOT.NOSE_Z);                          // a foot that has caught plants again
          if (fr.caughtR) wantR.set(0, y0, FOOT.TAIL_Z);
          hips = drop(COM.AIR);
        } else {
          // caught: feet locked across, only the small along-board slide (the sticks tweak the board under them)
          wantL.z += n.y * FOOT.OFFSET; wantR.z += tl.y * FOOT.OFFSET;
          hips = drop(COM.AIR);
        }
      }
    }
    const inAir = !!fr && fr.phase === 'air';
    if (wasAirF && !inAir) impact = 1;
    wasAirF = inAir; impact = Math.max(0, impact - dt * 2.5);
    crouch += (Math.max(hips, impact * drop(COM.IMPACT)) - crouch) * Math.min(1, 10 * dt);
    const k = Math.min(1, ease * dt);
    footL.lerp(wantL, k); footR.lerp(wantR, k);
  }

  // ---- two-bone leg IK ----
  const ia = new THREE.Vector3(), ib = new THREE.Vector3(), ic = new THREE.Vector3(), it = new THREE.Vector3(), ik = new THREE.Vector3(), iq = new THREE.Quaternion(), iq2 = new THREE.Quaternion(), iv = new THREE.Vector3(), iw = new THREE.Vector3();
  const ANKLE = 0.24; // ankle above the sole, world units
  const flatM = new THREE.Matrix4();
  /** The board's frame without its flip/shuv: root, then the pivot's height (used to place hovering feet). */
  const rootFlat = () => flatM.copy(root.matrixWorld).multiply(new THREE.Matrix4().makeTranslation(0, boardPivot.position.y - PIV, 0));
  function rotateWorld(o: THREE.Object3D, from: THREE.Vector3, to: THREE.Vector3) {
    iq.setFromUnitVectors(from.normalize(), to.normalize());
    o.getWorldQuaternion(iq2); iq2.premultiply(iq);
    const pq = o.parent!.getWorldQuaternion(new THREE.Quaternion()).invert();
    o.quaternion.copy(pq.multiply(iq2)); o.updateMatrixWorld(true);
  }
  /** Plant a foot: two-bone solve to a board-local point, knees bent out over the toes (the rider's forward), then the foot turned
   *  flat along the deck with its toes to the toe edge (yaw radians: the front foot angles toward the nose, the back foot across). */
  const itoe = new THREE.Vector3(), fq = new THREE.Quaternion(), fu = new THREE.Vector3(), fw = new THREE.Vector3();
  function footIK(leg: Leg, local: THREE.Vector3, free: boolean, toe: THREE.Object3D | null, yaw: number) {
    if (!leg.a || !leg.b || !leg.c) return;
    leg.a.getWorldPosition(ia); leg.b.getWorldPosition(ib); leg.c.getWorldPosition(ic);
    boardPivot.updateMatrixWorld(true);
    const frame = free ? rootFlat() : board.matrixWorld;   // flipping: feet stay over where the board was, not on its spinning deck
    it.copy(local).applyMatrix4(frame);
    const la = ia.distanceTo(ib), lb = ib.distanceTo(ic);
    const dv = iv.copy(it).sub(ia), d = Math.min(la + lb - 1e-3, Math.max(1e-3, dv.length())); dv.normalize();
    const pole = iw.copy(vF); pole.addScaledVector(dv, -pole.dot(dv)); if (pole.lengthSq() < 1e-8) pole.copy(vF); pole.normalize();
    const cosA = (la * la + d * d - lb * lb) / (2 * la * d), sinA = Math.sqrt(Math.max(0, 1 - cosA * cosA));
    ik.copy(ia).addScaledVector(dv, la * cosA).addScaledVector(pole, la * sinA);
    rotateWorld(leg.a, ib.clone().sub(ia), ik.clone().sub(ia));
    leg.b.getWorldPosition(ib); leg.c.getWorldPosition(ic);
    rotateWorld(leg.b, ic.clone().sub(ib), it.clone().sub(ib));
    if (!toe) return;
    frame.decompose(fw, fq, itoe); fu.set(0, 1, 0).applyQuaternion(fq);
    leg.c.getWorldPosition(ic); toe.getWorldPosition(itoe);
    const cur = itoe.sub(ic), want = fw.copy(vF).applyAxisAngle(fu, yaw);
    cur.addScaledVector(fu, -cur.dot(fu)); want.addScaledVector(fu, -want.dot(fu));
    if (cur.lengthSq() > 1e-8 && want.lengthSq() > 1e-8) rotateWorld(leg.c, cur, want);
  }

  // ---- the skate stance (procedural, on the standing base pose) ----
  // Shaped after how Skater XL's rider stands: side-on, knees always a little bent and pushed out over the toes, hips low between
  // the feet, back bent forward with the crouch, shoulders and head turned to look down the line over the front shoulder,
  // arms hanging loose with soft elbows, thrown out for balance in the air.
  const KNEE_BEND = 0.42;   // hips this far under straight-legged height, always
  const qR = new THREE.Quaternion(), vF = new THREE.Vector3(1, 0, 0), vU = new THREE.Vector3(), vL = new THREE.Vector3(), vA = new THREE.Vector3(), vB = new THREE.Vector3();
  let airK = 0;
  function turnWorld(o: THREE.Object3D | null, axis: THREE.Vector3, ang: number) {
    if (!o) return;
    iq.setFromAxisAngle(axis, ang); o.getWorldQuaternion(iq2); iq2.premultiply(iq);
    const pq = o.parent!.getWorldQuaternion(new THREE.Quaternion()).invert();
    o.quaternion.copy(pq.multiply(iq2)); o.updateMatrixWorld(true);
  }
  function aimBone(a: THREE.Object3D | null, b: THREE.Object3D | null, dir: THREE.Vector3) {
    if (!a || !b) return;
    a.getWorldPosition(ia); b.getWorldPosition(ib); rotateWorld(a, ib.sub(ia), dir.clone());
  }
  function skatePose(s: BeingState, sg: number, dt: number) {
    root.getWorldQuaternion(qR);
    vU.set(0, 1, 0).applyQuaternion(qR); vF.set(sg, 0, 0).applyQuaternion(qR);
    vL.crossVectors(vU, vF).normalize();          // the rider's left; also the axis that bends the spine toward the toes
    airK += ((s.feet?.phase === 'air' ? 1 : 0) - airK) * Math.min(1, 8 * dt);
    const cr = Math.min(1, crouch / 0.7);
    turnWorld(spine1, vL, 0.14 + 0.26 * cr);      // back bends over the toes, more as the rider crouches
    turnWorld(spine3, vU, sg * 0.28);             // chest opens toward the nose
    turnWorld(neck as THREE.Object3D | null, vU, sg * 0.5);   // looking down the line over the front shoulder
    turnWorld(head, vL, 0.1 - 0.12 * cr);         // chin level when crouched (eyes stay on the line)
    for (const side of [1, -1]) {
      const arm = side > 0 ? arms.L : arms.R, out = vA.copy(vL).multiplyScalar(side);
      const ua = vB.copy(vU).multiplyScalar(-(1 - 0.65 * airK)).addScaledVector(out, 0.32 + 0.75 * airK).addScaledVector(vF, 0.14).normalize();
      aimBone(arm.a, arm.b, ua);
      const fa = vB.copy(vU).multiplyScalar(-(0.8 - 0.55 * airK)).addScaledVector(vF, 0.42).addScaledVector(out, 0.22 + 0.4 * airK).normalize();
      aimBone(arm.b, arm.c, fa);
    }
  }

  /** Reach a hand to a point on the board (grabs): same two-bone solve as the legs, the elbow keeps its animated bend plane. */
  function reachIK(arm: Leg, grab: string) {
    if (!arm.a || !arm.b || !arm.c) return;
    arm.c.getWorldPosition(ic); iv.copy(ic); board.worldToLocal(iv);
    const z = grab === 'Nosegrab' ? -1.0 : grab === 'Tailgrab' ? 1.0 : arm === arms.L ? -0.3 : 0.3;
    it.set(Math.sign(iv.x || 1) * 0.42, DECK_TOP + 0.06, z); board.localToWorld(it);
    arm.a.getWorldPosition(ia); arm.b.getWorldPosition(ib);
    const la = ia.distanceTo(ib), lb = ib.distanceTo(ic);
    const dv = iv.copy(it).sub(ia), d = Math.min(la + lb - 1e-3, Math.max(1e-3, dv.length())); dv.normalize();
    const pole = iw.copy(ib).sub(ia); pole.addScaledVector(dv, -pole.dot(dv)); if (pole.lengthSq() < 1e-8) pole.set(0, 1, 0); pole.normalize();
    const cosA = (la * la + d * d - lb * lb) / (2 * la * d), sinA = Math.sqrt(Math.max(0, 1 - cosA * cosA));
    ik.copy(ia).addScaledVector(dv, la * cosA).addScaledVector(pole, la * sinA);
    rotateWorld(arm.a, ib.clone().sub(ia), ik.clone().sub(ia));
    arm.b.getWorldPosition(ib); arm.c.getWorldPosition(ic);
    rotateWorld(arm.b, ic.clone().sub(ib), it.clone().sub(ib));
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
    else if (riding && posed) target.Idle_Loop = 1;          // standing base (breathing); skatePose bends it into the stance
    else if (riding) target.Crouch_Idle_Loop = 1;
    else target.A_TPose = 1;                                   // gliding: arms and legs spread, turned prone
    if (oneShot && run) { for (const n in target) target[n] *= 0.15; target[oneShot] = 1; }
    const kw = Math.min(1, 10 * dt);
    for (const n in acts) {
      wt[n] += ((target[n] ?? 0) - wt[n]) * kw;
      acts[n].setEffectiveWeight(wt[n]);
    }

    // Body pose: prone in the glide, side-on on the board, a lean into the run.
    // On the board the rider stands side-on: chest to the toe edge (regular faces +x, goofy -x), hips opened 10 degrees to the nose.
    const sg = s.goofy ? -1 : 1, pr = glide ? 1 : 0, st = riding ? -sg * (Math.PI / 2 - 0.17) : 0, bd = riding ? 1 : 0;
    prone += (pr - prone) * k; stance += (st - stance) * k; boardK += (bd - boardK) * Math.min(1, 12 * dt);
    const lean = run && !jumping ? -Math.min(0.22, sp * 0.008) : riding ? -0.06 : 0;
    root.rotation.set(run ? 0 : (s.grounded ? s.pitch * 0.5 : s.pitch), s.yaw + (run ? 0 : (s.spin ?? 0)), run ? 0 : -s.roll);
    body.rotation.set(-Math.PI / 2 * prone + lean, stance, 0);   // the carve lean is the root's roll: toes or heels, for a side-on rider
    // Standing, the hips sit HIP_H above the soles; on the board the soles stand on the deck.
    body.position.y = riding ? HIP_H - RIDE_H + DECK_TOP - KNEE_BEND - crouch : 0;   // the sticks crouch the rider (centre-of-mass heights above)
    board.visible = boardK > 0.05; board.scale.setScalar(Math.max(boardK, 1e-3));
    if (riding) boardRig.roll(sp * dt);
    // Board: the root carries half the slope pitch, the pivot the rest (all four wheels on the ground); tricks turn it about its middle.
    const flipA = (s.trickFlip ?? 0) * Math.PI * 2, shuvA = (s.trickShuv ?? 0) * Math.PI;
    slideK += ((s.slide ? 1 : 0) - slideK) * Math.min(1, 8 * dt);
    boardLift += ((s.boardAir ? 0.55 : 0) - boardLift) * Math.min(1, 10 * dt);       // the board comes up to the feet after the pop
    // manual: nose or tail up 15 degrees, more as the stick goes further, the other foot's stick adds up to 10 (Skater XL's manual target)
    const mf = s.feet, mPop = mf ? ((s.manual ?? 0) > 0 ? Math.abs(mf.tail.y) : Math.abs(mf.nose.y)) : 0.5, mOther = mf ? ((s.manual ?? 0) > 0 ? -mf.nose.y : mf.tail.y) : 0;
    const manualTilt = (s.manual ?? 0) * (15 + (mPop - 0.5) * 15 + mOther * 10) * Math.PI / 180, wobble = s.bail ? Math.sin(t * 30) * 0.25 : 0;
    const tw = s.tweak ?? { pitch: 0, roll: 0, shifty: 0 };   // caught in the air: the sticks tweak the board (pitch, roll, shifty)
    // tricks come in the rider's own frame (toe side +x): goofy mirrors flips, scoops, rolls and shifties across the board
    boardPivot.rotation.set((riding ? s.pitch * 0.5 : 0) + manualTilt + tw.pitch, sg * (shuvA + tw.shifty) + slideK * 1.1, sg * (flipA + tw.roll) + wobble);
    boardPivot.position.y = -RIDE_H + PIV + boardLift + Math.abs(manualTilt) * 0.6;

    if (mixer) mixer.update(dt);
    // The skate stance, posed on top of the standing base: spine bent over the toes, chest and head turned to the nose, arms loose
    // (out for balance in the air), knees over the toes, each foot to its stick's target on the deck (front foot = left for regular).
    if (riding && posed && boardK > 0.9) {
      root.updateMatrixWorld(true);
      const fr = s.feet, free = !!fr && fr.phase === 'air' && !fr.caught;
      footTargets(fr, dt, { manual: s.manual ?? 0, grind: !!s.grind2, slide: !!s.slide });
      skatePose(s, sg, dt);
      const front = sg > 0 ? legs.L : legs.R, back = sg > 0 ? legs.R : legs.L;
      footIK(front, tmp.copy(footL).setX(footL.x * sg), free, sg > 0 ? toes.L : toes.R, 0.3 * sg);
      footIK(back, tmp.copy(footR).setX(footR.x * sg), free, sg > 0 ? toes.R : toes.L, -0.08 * sg);
      if (s.grab && s.grabHand) reachIK(s.grabHand === 'L' ? arms.L : arms.R, s.grab);   // the grabbing hand goes to the board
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
    if (ghillie && strands) {
      strands.step(dt, air, t, root);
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

  if (/debug|still/.test(location.hash)) (window as unknown as { __rider: unknown }).__rider = { root, body, boardPivot };   // test hook
  return { root, update, ready };
}
