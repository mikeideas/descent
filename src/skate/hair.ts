// Long hair as strands, the way games do real-time hair cheaply (guide strands as particle chains, rendered as ribbons):
// each strand is rooted on the scalp and hangs to about the shoulders. Verlet particles with gravity, damping and the wind of
// the rider's speed; segment lengths are held; the head and shoulders push them out; and a SHAPE PULL draws every particle
// toward its combed rest position (in the head's frame), stronger near the root, so the hair moves and streams but stays
// fairly steady instead of whipping about. One BufferGeometry of ribbons, rebuilt each frame (a few hundred vertices).
import * as THREE from 'three/webgpu';

export interface HairSpec { strands?: number; segs?: number; length?: number; color?: number; tip?: number; width?: number; steady?: number }

export class Hair {
  readonly mesh: THREE.Mesh;
  readonly wind = new THREE.Vector3();
  private S: number; private N: number; private seg: number; private steady: number; private width: number; private ls: number;
  private p: Float32Array; private q: Float32Array; private rest: THREE.Vector3[];   // rest offsets in the head's frame
  private pos: Float32Array; private nor: Float32Array;
  private started = false;
  private hq = new THREE.Quaternion(); private hc = new THREE.Vector3(); private v = new THREE.Vector3(); private w = new THREE.Vector3();

  /** head: the head bone; centre: head centre in the head's frame; R: head radius; fwd/up: the face's forward and up in the head's frame. */
  constructor(private head: THREE.Object3D, private centre: THREE.Vector3, private R: number, fwd: THREE.Vector3, up: THREE.Vector3,
    private shoulders: () => { c: THREE.Vector3; r: number }[], spec: HairSpec = {}) {
    this.S = spec.strands ?? 64; this.N = (spec.segs ?? 7) + 1; this.seg = (spec.length ?? 0.3) / (this.N - 1);
    // the head bone's frame may be scaled (the model is scaled to its height): lengths in that frame = world lengths x ls
    head.updateMatrixWorld(true); this.ls = 1 / head.getWorldScale(new THREE.Vector3()).x;
    this.steady = spec.steady ?? 0.5; this.width = spec.width ?? 0.03;
    this.p = new Float32Array(this.S * this.N * 3); this.q = new Float32Array(this.S * this.N * 3);
    const side = new THREE.Vector3().crossVectors(up, fwd).normalize();
    // roots: round the back and sides of the scalp, parted in the middle, none over the face; combed down and a little out
    this.rest = [];
    for (let s = 0; s < this.S; s++) {
      const a = (s / this.S) * Math.PI * 2, around = Math.cos(a), sideK = Math.sin(a);   // around = +1 at the face, -1 at the back
      if (around > 0.45) { // over the face: these become strands swept to the sides (bangs pushed aside)
        const sgn = sideK >= 0 ? 1 : -1;
        this.addStrand(fwd, up, side, -0.15 + 0.35 * Math.random(), sgn * (0.9 + 0.1 * Math.random()), 0.55 + 0.3 * Math.random());
      } else this.addStrand(fwd, up, side, around, sideK, 0.25 + 0.45 * Math.random());
    }
    const verts = this.S * this.N * 2;
    this.pos = new Float32Array(verts * 3); this.nor = new Float32Array(verts * 3);
    const col = new Float32Array(verts * 3), base = new THREE.Color(spec.color ?? 0xcaa25a), tip = new THREE.Color(spec.tip ?? 0xf0d898), c = new THREE.Color();
    const idx: number[] = [];
    for (let s = 0; s < this.S; s++) for (let k = 0; k < this.N; k++) {
      const vi = (s * this.N + k) * 2; c.copy(base).lerp(tip, k / (this.N - 1)).multiplyScalar(0.9 + 0.2 * ((s * 37) % 11) / 11);
      col.set([c.r, c.g, c.b], vi * 3); col.set([c.r, c.g, c.b], vi * 3 + 3);
      if (k < this.N - 1) idx.push(vi, vi + 1, vi + 2, vi + 1, vi + 3, vi + 2);
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(this.pos, 3)); g.setAttribute('normal', new THREE.BufferAttribute(this.nor, 3));
    g.setAttribute('color', new THREE.BufferAttribute(col, 3)); g.setIndex(idx);
    this.mesh = new THREE.Mesh(g, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.55, metalness: 0.05, side: THREE.DoubleSide }));
    this.mesh.frustumCulled = false; this.mesh.castShadow = true;
  }

  /** A strand rooted on the scalp at (around, side, height): around/side on the horizontal circle, height up the dome 0..1. */
  private addStrand(fwd: THREE.Vector3, up: THREE.Vector3, side: THREE.Vector3, around: number, sideK: number, height: number) {
    const hz = Math.sqrt(Math.max(0, 1 - height * height));
    const dir = new THREE.Vector3().addScaledVector(fwd, around * hz).addScaledVector(side, sideK * hz).addScaledVector(up, height).normalize();
    const L = this.ls, root = this.centre.clone().addScaledVector(dir, this.R * 1.02 * L);
    const outward = new THREE.Vector3().addScaledVector(fwd, around).addScaledVector(side, sideK).normalize();
    for (let k = 0; k < this.N; k++) {
      // combed: over the dome first (following the scalp), then hanging down, a touch out from the head and back off the face
      const along = k * this.seg * L;
      const overDome = Math.min(along, this.R * 1.2 * L);
      const pt = root.clone();
      if (along > 0) {
        const t = overDome / (this.R * 1.2 * L);
        const d2 = dir.clone().lerp(outward.clone().multiplyScalar(0.6).addScaledVector(up, -0.8), t).normalize();
        pt.copy(this.centre).addScaledVector(d2, this.R * L * (1.03 + 0.04 * t));
        if (along > overDome) pt.addScaledVector(up, -(along - overDome)).addScaledVector(outward, 0.12 * (along - overDome)).addScaledVector(fwd, -0.08 * (along - overDome));
      }
      this.rest.push(pt);
    }
  }

  step(dt: number) {
    const { S, N, p: P, q: Q } = this;
    this.head.updateMatrixWorld(true);
    const M = this.head.matrixWorld; this.head.getWorldQuaternion(this.hq);
    this.hc.copy(this.centre).applyMatrix4(M);
    const target = (i: number, out: THREE.Vector3) => out.copy(this.rest[i]).applyMatrix4(M);
    if (!this.started || dt > 0.25) {
      for (let i = 0; i < S * N; i++) { target(i, this.v); P.set([this.v.x, this.v.y, this.v.z], i * 3); Q.set([this.v.x, this.v.y, this.v.z], i * 3); }
      this.started = true;
    }
    const SUB = 3, h = Math.min(dt, 1 / 30) / SUB, damp = Math.exp(-3.2 * h), g = 9.81, colliders = this.shoulders();
    const ws = this.wind.length();
    for (let sub = 0; sub < SUB; sub++) {
      for (let s = 0; s < S; s++) for (let k = 0; k < N; k++) {
        const n = s * N + k, i = n * 3;
        target(n, this.v);
        if (k === 0) { Q[i] = P[i]; Q[i + 1] = P[i + 1]; Q[i + 2] = P[i + 2]; P[i] = this.v.x; P[i + 1] = this.v.y; P[i + 2] = this.v.z; continue; }
        const vx = (P[i] - Q[i]) * damp, vy = (P[i + 1] - Q[i + 1]) * damp, vz = (P[i + 2] - Q[i + 2]) * damp;
        Q[i] = P[i]; Q[i + 1] = P[i + 1]; Q[i + 2] = P[i + 2];
        const f = k / (N - 1), flut = Math.sin(performance.now() * 0.013 + s * 1.9 + k) * ws * 0.02 * f;
        const pull = this.steady * (1 - 0.65 * f) * 0.35;   // steady: strongly combed near the root, freer at the tips
        P[i] += vx + this.wind.x * 0.9 * f * h * h + (this.v.x - P[i]) * pull + flut;
        P[i + 1] += vy - g * h * h + this.wind.y * 0.9 * f * h * h + (this.v.y - P[i + 1]) * pull;
        P[i + 2] += vz + this.wind.z * 0.9 * f * h * h + (this.v.z - P[i + 2]) * pull + flut;
      }
      // keep each segment its length (from the root down), then push out of the head and shoulders
      for (let s = 0; s < S; s++) for (let k = 1; k < N; k++) {
        const i = (s * N + k) * 3, j = i - 3;
        let dx = P[i] - P[j], dy = P[i + 1] - P[j + 1], dz = P[i + 2] - P[j + 2]; const d = Math.hypot(dx, dy, dz) || 1e-6;
        const kk = this.seg / d; P[i] = P[j] + dx * kk; P[i + 1] = P[j + 1] + dy * kk; P[i + 2] = P[j + 2] + dz * kk;
        for (const c of [{ c: this.hc, r: this.R * 1.04 }, ...colliders]) {
          dx = P[i] - c.c.x; dy = P[i + 1] - c.c.y; dz = P[i + 2] - c.c.z; const dd = Math.hypot(dx, dy, dz);
          if (dd < c.r && dd > 1e-6) { const m = c.r / dd; P[i] = c.c.x + dx * m; P[i + 1] = c.c.y + dy * m; P[i + 2] = c.c.z + dz * m; }
        }
      }
    }
    this.build();
  }

  /** Ribbons: each strand a strip a few centimetres wide, turned to lie across the head (side = strand direction x head outward). */
  private build() {
    const { S, N, p: P } = this, a = this.v, b = this.w, side = new THREE.Vector3(), out = new THREE.Vector3(), nrm = new THREE.Vector3();
    for (let s = 0; s < S; s++) for (let k = 0; k < N; k++) {
      const i = (s * N + k) * 3, i2 = (s * N + Math.min(N - 1, k + 1)) * 3, i0 = (s * N + Math.max(0, k - 1)) * 3;
      a.set(P[i2] - P[i0], P[i2 + 1] - P[i0 + 1], P[i2 + 2] - P[i0 + 2]).normalize();
      out.set(P[i] - this.hc.x, P[i + 1] - this.hc.y, P[i + 2] - this.hc.z).normalize();
      side.crossVectors(a, out).normalize(); nrm.crossVectors(side, a).normalize();
      const w = this.width * (1 - 0.55 * k / (N - 1)) * 0.5;
      const vi = (s * N + k) * 2 * 3;
      b.set(P[i], P[i + 1], P[i + 2]);
      this.pos[vi] = b.x - side.x * w; this.pos[vi + 1] = b.y - side.y * w; this.pos[vi + 2] = b.z - side.z * w;
      this.pos[vi + 3] = b.x + side.x * w; this.pos[vi + 4] = b.y + side.y * w; this.pos[vi + 5] = b.z + side.z * w;
      this.nor.set([nrm.x, nrm.y, nrm.z, nrm.x, nrm.y, nrm.z], vi);
    }
    const g = this.mesh.geometry; g.attributes.position.needsUpdate = true; g.attributes.normal.needsUpdate = true;
  }
}
