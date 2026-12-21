// Loose clothes as skinned cloth, the way game engines rig character clothing (NvCloth / Chaos Cloth / Magica Cloth):
// every particle has an ANIMATED TARGET carried by the bones (rings attached to bones, rows interpolated between them, so a
// trouser leg bends through the knee), and the simulation may only move it within a MAX DISTANCE of that target. Max distance is
// zero at the pinned top ring and grows toward the hem, so the garment always keeps its shape around the body (no ballooning,
// no drifting) while the loose parts lag, flare and flap. A BACKSTOP keeps particles from sinking behind their target toward
// the body, capsule colliders keep them off the skin, and a gentle ANIM DRIVE pulls everything back toward the shape.
// Inertia: the cloth feels only part of the character's world motion (INERTIA), so a 7 m/s roll does not rip the hem backward
// while pops, drops and turns still read.
import * as THREE from 'three/webgpu';

export interface Capsule { a: THREE.Object3D; b: THREE.Object3D; r: number }
export interface Anchor { bone: THREE.Object3D; ring: THREE.Vector3[]; row: number }   // ring in world space at build (bind pose)
export interface TubeSpec {
  cols: number; rows: number;
  anchors: Anchor[];                    // sorted by row; the first must be row 0 (the pinned top)
  maxDist: (v: number) => number;       // metres the cloth may leave its target, v = 0 top .. 1 hem
  backstop?: number;                    // metres a particle may sink inward behind its target (toward the body axis)
  drive?: number;                       // 0..1 per step pull back toward the target shape
  inertia?: number;                     // 0..1 share of the character's world motion the cloth feels (studios: 0.1-0.3; vertical +0.12)
  colliders: Capsule[];
  drag?: number; gravity?: number; turb?: number;
}

const GRAV = 9.81;
export class Tube {
  readonly mesh: THREE.Mesh;
  /** Air moving past the character (m/s, world): pushes the loose parts back and makes them flutter. */
  readonly wind = new THREE.Vector3();
  private n: number; private cols: number; private rows: number;
  private p: Float32Array; private q: Float32Array; private tgt: Float32Array; private ctr: Float32Array;
  private local: THREE.Vector3[][];      // per anchor: ring points in that bone's space
  private links: Array<[number, number, number, number]> = [];   // i, j, rest length, kind (0 = hoop around the tube)
  private prevT: Float32Array;
  private geo = new THREE.BufferGeometry(); private pos: Float32Array;
  private started = false; private t = 0;
  private prevRoot = new THREE.Vector3(); private hasRoot = false;
  private v = new THREE.Vector3(); private a = new THREE.Vector3(); private b = new THREE.Vector3();
  constructor(private spec: TubeSpec, mat: THREE.Material) {
    const { cols, rows } = spec; this.cols = cols; this.rows = rows; this.n = cols * rows;
    this.p = new Float32Array(this.n * 3); this.q = new Float32Array(this.n * 3); this.tgt = new Float32Array(this.n * 3); this.prevT = new Float32Array(this.n * 3); this.ctr = new Float32Array(rows * 3);
    this.local = spec.anchors.map((an) => { an.bone.updateMatrixWorld(true); const inv = an.bone.matrixWorld.clone().invert(); return an.ring.map((v) => v.clone().applyMatrix4(inv)); });
    // rest shape from the build-time rings
    const restRow = (r: number, c: number) => this.lerpRows(r, c, (k, cc) => spec.anchors[k].ring[cc]);
    const rest: THREE.Vector3[] = [];
    for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) rest.push(restRow(r, c));
    const idx = (r: number, c: number) => r * cols + ((c + cols) % cols);
    const link = (i: number, j: number, kind = 1) => this.links.push([i, j, rest[i].distanceTo(rest[j]), kind]);
    for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) {
      link(idx(r, c), idx(r, c + 1), 0);
      if (r < rows - 1) { link(idx(r, c), idx(r + 1, c)); link(idx(r, c), idx(r + 1, c + 1)); link(idx(r, c + 1), idx(r + 1, c)); }
      if (r < rows - 2) link(idx(r, c), idx(r + 2, c));
      link(idx(r, c), idx(r, c + 2), 0);   // ring bending: keeps the tube round instead of crumpling into pleats
    }
    this.pos = new Float32Array(this.n * 3);
    const ind: number[] = [], uvs: number[] = [];
    for (let r = 0; r < rows - 1; r++) for (let c = 0; c < cols; c++) { const a = idx(r, c), b = idx(r, c + 1), d = idx(r + 1, c), e = idx(r + 1, c + 1); ind.push(a, d, b, b, d, e); }
    for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) uvs.push(c / cols, r / (rows - 1));
    this.geo.setIndex(ind);
    this.geo.setAttribute('position', new THREE.BufferAttribute(this.pos, 3));
    this.geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
    this.mesh = new THREE.Mesh(this.geo, mat); this.mesh.frustumCulled = false; this.mesh.castShadow = true;
  }
  /** Point on row r, column c, interpolated between the anchor rings around it. */
  private lerpRows(r: number, c: number, at: (k: number, c: number) => THREE.Vector3): THREE.Vector3 {
    const A = this.spec.anchors;
    let k = 0; while (k < A.length - 2 && A[k + 1].row < r) k++;
    const r0 = A[k].row, r1 = A[k + 1].row, f = r1 === r0 ? 0 : Math.max(0, Math.min(1, (r - r0) / (r1 - r0)));
    return at(k, c).clone().lerp(at(k + 1, c), f);
  }
  reset() { this.started = false; }
  /** dt: frame time. root: the character's world position (for the inertia blend). */
  step(dt: number, root: THREE.Vector3) {
    const { cols, rows, spec } = this, P = this.p, Q = this.q, T = this.tgt, C = this.ctr;
    // animated targets: anchor rings carried by their bones, rows in between interpolated
    const world = spec.anchors.map((an, k) => this.local[k].map((v) => v.clone().applyMatrix4(an.bone.matrixWorld)));
    for (let r = 0; r < rows; r++) {
      let cx = 0, cy = 0, cz = 0;
      for (let c = 0; c < cols; c++) { const w = this.lerpRows(r, c, (k, cc) => world[k][cc]), i = (r * cols + c) * 3; T[i] = w.x; T[i + 1] = w.y; T[i + 2] = w.z; cx += w.x; cy += w.y; cz += w.z; }
      C[r * 3] = cx / cols; C[r * 3 + 1] = cy / cols; C[r * 3 + 2] = cz / cols;
    }
    // teleport or a long stall: start over on the targets
    const jump = this.hasRoot ? root.distanceTo(this.prevRoot) : 0;
    if (!this.started || dt > 0.25 || jump > 0.5) { P.set(T); Q.set(T); this.prevT.set(T); this.started = true; this.prevRoot.copy(root); this.hasRoot = true; }
    // rest lengths follow the skinned shape (Blender "dynamic mesh", Chaos shape target): when the torso crunches or a knee bends
    // the garment's edges shorten with it instead of buckling into one big pleat
    for (const L of this.links) { const i = L[0] * 3, j = L[1] * 3; const d = Math.hypot(T[j] - T[i], T[j + 1] - T[i + 1], T[j + 2] - T[i + 2]); L[2] += (d - L[2]) * 0.7; }
    // inertia: carry (1 - k) of the character's motion rigidly, so only k of it acts on the cloth (vertical reads more: jumps)
    const kH = spec.inertia ?? 0.3, kV = Math.min(1, kH + 0.12);
    const mx = (root.x - this.prevRoot.x) * (1 - kH), my = (root.y - this.prevRoot.y) * (1 - kV), mz = (root.z - this.prevRoot.z) * (1 - kH);
    this.prevRoot.copy(root);
    const SUB = 4, h = Math.min(dt, 1 / 30) / SUB;
    const drag = spec.drag ?? 2.5, g = (spec.gravity ?? 1) * GRAV, turb = spec.turb ?? 0.4, damp = Math.exp(-drag * h), drive = (spec.drive ?? 0.06) / SUB;
    const md = new Float32Array(rows); for (let r = 0; r < rows; r++) md[r] = r < 2 ? 0 : spec.maxDist(r / (rows - 1));   // top two rows sewn on
    const bs = spec.backstop ?? 0.01;
    const TT = new Float32Array(this.n * 3);
    for (let sub = 1; sub <= SUB; sub++) {
      const f = sub / SUB;
      for (let i = 0; i < this.n * 3; i++) TT[i] = this.prevT[i] + (T[i] - this.prevT[i]) * f;   // targets glide across the substeps
      this.t += h;
      for (let k = 0; k < this.n; k++) {
        const i = k * 3, r = Math.floor(k / cols), c = k % cols;
        P[i] += mx / SUB; P[i + 1] += my / SUB; P[i + 2] += mz / SUB; Q[i] += mx / SUB; Q[i + 1] += my / SUB; Q[i + 2] += mz / SUB;
        if (md[r] === 0) { Q[i] = P[i]; Q[i + 1] = P[i + 1]; Q[i + 2] = P[i + 2]; P[i] = TT[i]; P[i + 1] = TT[i + 1]; P[i + 2] = TT[i + 2]; continue; }
        let vx = (P[i] - Q[i]) * damp, vy = (P[i + 1] - Q[i + 1]) * damp, vz = (P[i + 2] - Q[i + 2]) * damp;
        const sp = Math.hypot(vx, vy, vz) / h; if (sp > 5) { const s2 = 5 / sp; vx *= s2; vy *= s2; vz *= s2; }   // relative speed clamp
        Q[i] = P[i]; Q[i + 1] = P[i + 1]; Q[i + 2] = P[i + 2];
        const ws = this.wind.length(), tb = turb * (r / rows) * h * h * 6 * (1 + ws * 0.35), wk = 1.6 * (r / rows) * h * h;
        P[i] += vx + Math.sin(this.t * (9.1 + ws) + c * 1.7 + r) * tb + (TT[i] - P[i]) * drive + this.wind.x * wk;
        P[i + 1] += vy - g * h * h + (TT[i + 1] - P[i + 1]) * drive + this.wind.y * wk;
        P[i + 2] += vz + Math.cos(this.t * (7.3 + ws) + c * 1.1 + r * 0.7) * tb + (TT[i + 2] - P[i + 2]) * drive + this.wind.z * wk;
      }
      // stretch / shear / bend; hoops are one-sided (stiff when stretched, soft when squeezed) so folds form instead of bulges
      for (const [i0, j0, L, kind] of this.links) {
        const i = i0 * 3, j = j0 * 3, dx = P[j] - P[i], dy = P[j + 1] - P[i + 1], dz = P[j + 2] - P[i + 2];
        const d = Math.hypot(dx, dy, dz); if (d < 1e-7) continue;
        const pi = md[Math.floor(i0 / cols)] === 0, pj = md[Math.floor(j0 / cols)] === 0; if (pi && pj) continue;
        let k = (d - L) / d * (pi || pj ? 1 : 0.5);
        if (kind === 0 && d < L) k *= 0.1;
        if (!pi) { P[i] += dx * k; P[i + 1] += dy * k; P[i + 2] += dz * k; }
        if (!pj) { P[j] -= dx * k; P[j + 1] -= dy * k; P[j + 2] -= dz * k; }
      }
      for (const cap of spec.colliders) {
        cap.a.getWorldPosition(this.a); cap.b.getWorldPosition(this.b);
        const abx = this.b.x - this.a.x, aby = this.b.y - this.a.y, abz = this.b.z - this.a.z, ab2 = abx * abx + aby * aby + abz * abz || 1e-9;
        for (let k = 0; k < this.n; k++) {
          if (md[Math.floor(k / cols)] === 0) continue;
          const i = k * 3;
          let tt = ((P[i] - this.a.x) * abx + (P[i + 1] - this.a.y) * aby + (P[i + 2] - this.a.z) * abz) / ab2; tt = Math.max(0, Math.min(1, tt));
          const cx = this.a.x + abx * tt, cy = this.a.y + aby * tt, cz = this.a.z + abz * tt;
          const dx = P[i] - cx, dy = P[i + 1] - cy, dz = P[i + 2] - cz, d = Math.hypot(dx, dy, dz);
          if (d < cap.r && d > 1e-6) { const s2 = cap.r / d; P[i] = cx + dx * s2; P[i + 1] = cy + dy * s2; P[i + 2] = cz + dz * s2; }
        }
      }
      // backstop, then max distance last and hard
      for (let k = cols; k < this.n; k++) {
        const r = Math.floor(k / cols); if (md[r] === 0) continue;
        const i = k * 3;
        let dx = P[i] - TT[i], dy = P[i + 1] - TT[i + 1], dz = P[i + 2] - TT[i + 2];
        const ox = TT[i] - C[r * 3], oy = TT[i + 1] - C[r * 3 + 1], oz = TT[i + 2] - C[r * 3 + 2], ol = Math.hypot(ox, oy, oz) || 1;
        const inward = -(dx * ox + dy * oy + dz * oz) / ol;
        if (inward > bs) { const push = (inward - bs) / ol; P[i] += ox * push; P[i + 1] += oy * push; P[i + 2] += oz * push; dx = P[i] - TT[i]; dy = P[i + 1] - TT[i + 1]; dz = P[i + 2] - TT[i + 2]; }
        const d = Math.hypot(dx, dy, dz);
        if (d > md[r]) { const s2 = md[r] / d; P[i] = TT[i] + dx * s2; P[i + 1] = TT[i + 1] + dy * s2; P[i + 2] = TT[i + 2] + dz * s2; }
      }
    }
    this.prevT.set(T);
    this.pos.set(P);
    (this.geo.attributes.position as THREE.BufferAttribute).needsUpdate = true;
    this.geo.computeVertexNormals();
  }
}

/** A horizontal ellipse of n points (world space) around a centre, rx along ax, rz along az. */
export function ring(n: number, centre: THREE.Vector3, ax: THREE.Vector3, rx: number, az: THREE.Vector3, rz: number): THREE.Vector3[] {
  return Array.from({ length: n }, (_, i) => { const a = (i / n) * Math.PI * 2; return centre.clone().addScaledVector(ax, Math.cos(a) * rx).addScaledVector(az, Math.sin(a) * rz); });
}
