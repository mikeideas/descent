// Loose clothes as cloth: a tube of particles (rings around, rows down), Verlet integration in world space so the hem lags,
// flares and flaps with every pop, drop and turn. The top ring is pinned to a bone; the bottom ring can be loosely tied to another
// bone (a trouser cuff to the ankle). Capsules on the body keep the cloth outside the skin. Air drag (still air) makes it stream
// back with speed; a little turbulence keeps it alive.
import * as THREE from 'three/webgpu';

export interface Capsule { a: THREE.Object3D; b: THREE.Object3D; r: number; aOff?: THREE.Vector3; bOff?: THREE.Vector3 }
export interface TubeSpec {
  cols: number; rows: number;
  top: THREE.Object3D;                 // bone the top ring is pinned to
  topRing: THREE.Vector3[];            // ring points in world space at build time (bind pose)
  bottomRing: THREE.Vector3[];         // the hem's rest ring in world space at build time
  cuff?: THREE.Object3D;               // optional bone the hem is loosely tied to
  cuffStiff?: number;                  // 0..1 per iteration
  cuffSlack?: number;                  // metres of play before the tie pulls
  colliders: Capsule[];
  drag?: number; gravity?: number; turb?: number;
}

const GRAV = 9.81;
export class Tube {
  readonly mesh: THREE.Mesh;
  private n: number; private cols: number; private rows: number;
  private p: Float32Array; private q: Float32Array;      // current and previous positions
  private pinLocal: THREE.Vector3[] = []; private cuffLocal: THREE.Vector3[] = [];
  private links: Array<[number, number, number]> = [];
  private geo = new THREE.BufferGeometry(); private pos: Float32Array;
  private started = false; private t = 0;
  private v = new THREE.Vector3(); private w = new THREE.Vector3(); private a = new THREE.Vector3(); private b = new THREE.Vector3();
  constructor(private spec: TubeSpec, mat: THREE.Material) {
    const { cols, rows } = spec; this.cols = cols; this.rows = rows; this.n = cols * rows;
    this.p = new Float32Array(this.n * 3); this.q = new Float32Array(this.n * 3);
    spec.top.updateMatrixWorld(true);
    const inv = spec.top.matrixWorld.clone().invert();
    this.pinLocal = spec.topRing.map((v) => v.clone().applyMatrix4(inv));
    if (spec.cuff) { spec.cuff.updateMatrixWorld(true); const ic = spec.cuff.matrixWorld.clone().invert(); this.cuffLocal = spec.bottomRing.map((v) => v.clone().applyMatrix4(ic)); }
    // rest shape: rows interpolate from the top ring to the hem ring
    const rest: THREE.Vector3[] = [];
    for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) rest.push(spec.topRing[c].clone().lerp(spec.bottomRing[c], r / (rows - 1)));
    const idx = (r: number, c: number) => r * cols + ((c + cols) % cols);
    const link = (i: number, j: number, k = 1) => this.links.push([i, j, rest[i].distanceTo(rest[j]) * k]);
    for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) {
      link(idx(r, c), idx(r, c + 1));                                // around
      if (r < rows - 1) { link(idx(r, c), idx(r + 1, c)); link(idx(r, c), idx(r + 1, c + 1)); link(idx(r, c + 1), idx(r + 1, c)); }   // down, shear
      if (r < rows - 2) link(idx(r, c), idx(r + 2, c));              // bend (keeps it from crumpling)
    }
    for (let i = 0; i < this.n; i++) { this.p.set([rest[i].x, rest[i].y, rest[i].z], i * 3); }
    this.q.set(this.p);
    // mesh: a quad strip tube, uv v down the rows
    this.pos = new Float32Array(this.n * 3);
    const ind: number[] = [], uvs: number[] = [];
    for (let r = 0; r < rows - 1; r++) for (let c = 0; c < cols; c++) { const a = idx(r, c), b = idx(r, c + 1), d = idx(r + 1, c), e = idx(r + 1, c + 1); ind.push(a, d, b, b, d, e); }
    for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) uvs.push(c / cols, r / (rows - 1));
    this.geo.setIndex(ind);
    this.geo.setAttribute('position', new THREE.BufferAttribute(this.pos, 3));
    this.geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
    this.mesh = new THREE.Mesh(this.geo, mat); this.mesh.frustumCulled = false; this.mesh.castShadow = true;
  }
  /** Teleport the whole cloth onto its pins (first frame, respawn). */
  reset() { this.started = false; }
  step(dt: number) {
    const { cols, rows, spec } = this, P = this.p, Q = this.q;
    const T = spec.top.matrixWorld;
    if (!this.started) {
      // hang straight down from the pins
      for (let c = 0; c < cols; c++) {
        this.v.copy(this.pinLocal[c]).applyMatrix4(T);
        for (let r = 0; r < rows; r++) { const i = (r * cols + c) * 3, len = (r / (rows - 1)) * (spec.bottomRing[c].distanceTo(spec.topRing[c])); P[i] = this.v.x; P[i + 1] = this.v.y - len; P[i + 2] = this.v.z; }
      }
      Q.set(P); this.started = true;
    }
    this.t += dt;
    const drag = spec.drag ?? 1.6, g = (spec.gravity ?? 1) * GRAV, turb = spec.turb ?? 0.6, damp = Math.exp(-drag * dt);
    for (let k = cols; k < this.n; k++) {
      const i = k * 3, r = Math.floor(k / cols), c = k % cols;
      const vx = (P[i] - Q[i]) * damp, vy = (P[i + 1] - Q[i + 1]) * damp, vz = (P[i + 2] - Q[i + 2]) * damp;
      Q[i] = P[i]; Q[i + 1] = P[i + 1]; Q[i + 2] = P[i + 2];
      const f = turb * (r / rows);
      P[i] += vx + Math.sin(this.t * 9.1 + c * 1.7 + r) * f * dt * dt * 6;
      P[i + 1] += vy - g * dt * dt;
      P[i + 2] += vz + Math.cos(this.t * 7.3 + c * 1.1 + r * 0.7) * f * dt * dt * 6;
    }
    const C = spec.cuff?.matrixWorld;
    for (let it = 0; it < 8; it++) {
      for (let c = 0; c < cols; c++) { this.v.copy(this.pinLocal[c]).applyMatrix4(T); P.set([this.v.x, this.v.y, this.v.z], c * 3); }
      for (const [i0, j0, L] of this.links) {
        const i = i0 * 3, j = j0 * 3, dx = P[j] - P[i], dy = P[j + 1] - P[i + 1], dz = P[j + 2] - P[i + 2];
        const d = Math.hypot(dx, dy, dz); if (d < 1e-7) continue;
        const pi = i0 < cols, pj = j0 < cols; if (pi && pj) continue;
        const k = (d - L) / d * (pi || pj ? 1 : 0.5);
        if (!pi) { P[i] += dx * k; P[i + 1] += dy * k; P[i + 2] += dz * k; }
        if (!pj) { P[j] -= dx * k; P[j + 1] -= dy * k; P[j + 2] -= dz * k; }
      }
      if (C) {   // the cuff: the hem ring is drawn toward its spot on the ankle, with some play
        const st = spec.cuffStiff ?? 0.25, slack = spec.cuffSlack ?? 0.03;
        for (let c = 0; c < cols; c++) {
          const i = ((rows - 1) * cols + c) * 3; this.v.copy(this.cuffLocal[c]).applyMatrix4(C);
          const dx = this.v.x - P[i], dy = this.v.y - P[i + 1], dz = this.v.z - P[i + 2], d = Math.hypot(dx, dy, dz);
          if (d > slack) { const k = (d - slack) / d * st; P[i] += dx * k; P[i + 1] += dy * k; P[i + 2] += dz * k; }
        }
      }
      // keep outside the body
      for (const cap of spec.colliders) {
        cap.a.getWorldPosition(this.a); cap.b.getWorldPosition(this.b);
        if (cap.aOff) this.a.add(cap.aOff); if (cap.bOff) this.b.add(cap.bOff);
        const abx = this.b.x - this.a.x, aby = this.b.y - this.a.y, abz = this.b.z - this.a.z, ab2 = abx * abx + aby * aby + abz * abz || 1e-9;
        for (let k = cols; k < this.n; k++) {
          const i = k * 3;
          let tt = ((P[i] - this.a.x) * abx + (P[i + 1] - this.a.y) * aby + (P[i + 2] - this.a.z) * abz) / ab2; tt = Math.max(0, Math.min(1, tt));
          const cx = this.a.x + abx * tt, cy = this.a.y + aby * tt, cz = this.a.z + abz * tt;
          const dx = P[i] - cx, dy = P[i + 1] - cy, dz = P[i + 2] - cz, d = Math.hypot(dx, dy, dz);
          if (d < cap.r && d > 1e-6) { const s = cap.r / d; P[i] = cx + dx * s; P[i + 1] = cy + dy * s; P[i + 2] = cz + dz * s; }
        }
      }
    }
    // a teleport (respawn, huge frame): start over rather than whip across the map
    const top0 = this.v.copy(this.pinLocal[0]).applyMatrix4(T);
    if (Math.hypot(P[3 * cols] - top0.x, P[3 * cols + 1] - top0.y, P[3 * cols + 2] - top0.z) > 2) this.started = false;
    this.pos.set(P);
    (this.geo.attributes.position as THREE.BufferAttribute).needsUpdate = true;
    this.geo.computeVertexNormals();
  }
}

/** A horizontal ellipse of n points (world space) around a centre, rx along ax, rz along az. */
export function ring(n: number, centre: THREE.Vector3, ax: THREE.Vector3, rx: number, az: THREE.Vector3, rz: number): THREE.Vector3[] {
  return Array.from({ length: n }, (_, i) => { const a = (i / n) * Math.PI * 2; return centre.clone().addScaledVector(ax, Math.cos(a) * rx).addScaledVector(az, Math.sin(a) * rz); });
}
