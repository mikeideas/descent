// The rider: a human-proportioned character (about 7.5 heads tall) in flowing clothes: a crimson cape, a long scarf,
// a tunic skirt and sleeves. The cloth is simulated (pinned verlet grids pushed by the air the rider moves through),
// so it hangs when slow, streams back in a dive and snaps when turning. Greybox: Astra replaces the look, keeps update(state).
import * as THREE from 'three/webgpu';

export interface BeingState {
  x: number; y: number; z: number;
  yaw: number; pitch: number; roll: number;
  grounded: boolean;
  speed: number;
  foot?: boolean; phase?: number; stride?: number; air?: boolean; // on foot: running pose
}

const GRAV = -13;      // units/s² (the figure is 4.6 units tall, about 1.8 m)
const DRAG = 2.3;      // how hard the air drags cloth along

/** A grid of particles pinned along its top row to points on the body. Optionally a closed ring (skirt). */
class Cloth {
  readonly cols: number; readonly rows: number;
  private pts: THREE.Vector3[]; private prev: THREE.Vector3[];
  private geo = new THREE.BufferGeometry();
  private pos: Float32Array;
  private rest: Array<[number, number, number]> = [];
  private p = new THREE.Vector3(); private v = new THREE.Vector3(); private a = new THREE.Vector3();
  private started = false;

  constructor(
    scene: THREE.Scene, mat: THREE.Material, cols: number, rows: number,
    private segW: number, private segL: number, private wrap: boolean,
    private anchors: THREE.Vector3[],
    private limit: (v: THREE.Vector3) => void,
    colorOf: (r: number, c: number) => [number, number, number],
    private iters = 6, private turb = 1,
  ) {
    this.cols = cols; this.rows = rows;
    const n = cols * rows;
    this.pts = Array.from({ length: n }, () => new THREE.Vector3());
    this.prev = Array.from({ length: n }, () => new THREE.Vector3());
    this.pos = new Float32Array(n * 3);
    const col = new Float32Array(n * 3);
    for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) col.set(colorOf(r, c), (r * cols + c) * 3);
    const idx: number[] = [];
    const cu = wrap ? cols : cols - 1;
    for (let r = 0; r < rows - 1; r++) for (let c = 0; c < cu; c++) {
      const c2 = (c + 1) % cols, a = r * cols + c, b = r * cols + c2, d = (r + 1) * cols + c, e = (r + 1) * cols + c2;
      idx.push(a, d, b, b, d, e);
    }
    this.geo.setIndex(idx);
    this.geo.setAttribute('position', new THREE.BufferAttribute(this.pos, 3));
    this.geo.setAttribute('normal', new THREE.BufferAttribute(new Float32Array(n * 3), 3));
    this.geo.setAttribute('color', new THREE.BufferAttribute(col, 3));
    const mesh = new THREE.Mesh(this.geo, mat); mesh.frustumCulled = false; scene.add(mesh);
    // constraints: structural (along and across), plus shear diagonals for body.
    const diag = Math.hypot(segW, segL);
    for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) {
      const i = r * cols + c, c2 = (c + 1) % cols;
      if (c < cols - 1 || wrap) if (r > 0) this.rest.push([i, r * cols + c2, segW]);
      if (r < rows - 1) {
        this.rest.push([i, (r + 1) * cols + c, segL]);
        if (c < cols - 1 || wrap) { this.rest.push([i, (r + 1) * cols + c2, diag]); this.rest.push([r * cols + c2, (r + 1) * cols + c, diag]); }
      }
      if (r > 0 && (c < cols - 2 || wrap)) { const c3 = (c + 2) % cols; this.rest.push([i, r * cols + c3, wrap ? 2 * this.segW * Math.cos(Math.PI / cols) : 2 * segW]); }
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
      this.v.copy(pt).sub(pv);                                // displacement this step
      this.a.copy(air).addScaledVector(this.v, -1 / dt).multiplyScalar(DRAG); // drag toward the moving air
      this.a.y += GRAV;
      const g = this.turb * Math.min(1, r * 0.15);            // flutter grows toward the free edge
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
        const diff = (d - L) / d * 0.5;
        const ai = i < this.cols, bj = j < this.cols;
        if (ai && bj) continue;
        if (ai) b.addScaledVector(this.v, -diff * 2);
        else if (bj) a.addScaledVector(this.v, diff * 2);
        else { a.addScaledVector(this.v, diff); b.addScaledVector(this.v, -diff); }
      }
      // keep cloth out of the body (limit works in body space)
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

export function createBeing(scene: THREE.Scene) {
  const root = new THREE.Group();
  root.rotation.order = 'YXZ';
  const body = new THREE.Group();     // pitched from standing to prone
  root.add(body);
  scene.add(root);

  const lit = (color: number, rough = 0.85) => new THREE.MeshStandardMaterial({ color, roughness: rough, metalness: 0 });
  const skin = lit(0xc98f6b, 0.7), hair = lit(0x241a16), tunic = lit(0xa9854e), trouser = lit(0x3b3029), boot = lit(0x2a2220), belt = lit(0x5a3a1c);
  const clothMat = (): THREE.MeshStandardMaterial => new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.9, side: THREE.DoubleSide });
  const scarfMat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.8, side: THREE.DoubleSide, emissive: 0xffffff, emissiveIntensity: 0.25 });

  const add = (geo: THREE.BufferGeometry, mat: THREE.Material, parent: THREE.Object3D, x = 0, y = 0, z = 0) => {
    const m = new THREE.Mesh(geo, mat); m.position.set(x, y, z); parent.add(m); return m;
  };
  // Standing pose, hips at origin, +y up, facing -z. Height 4.6: feet -2.39, knees -1.1, shoulders +1.38, head top +2.26.
  const torso = add(new THREE.CapsuleGeometry(0.3, 0.8, 4, 12), tunic, body, 0, 0.7, 0); torso.scale.set(1.3, 1, 0.85);
  add(new THREE.CylinderGeometry(0.11, 0.13, 0.3, 10), skin, body, 0, 1.5, 0);                       // neck
  const head = add(new THREE.SphereGeometry(0.29, 16, 12), skin, body, 0, 1.96, 0); head.scale.set(0.9, 1.12, 1);
  const cap = add(new THREE.SphereGeometry(0.31, 16, 12, 0, Math.PI * 2, 0, Math.PI * 0.62), hair, body, 0, 2.0, 0.04); cap.scale.set(0.93, 1.12, 1.06); // hair
  const mkLeg = (sx: number) => {
    const g = new THREE.Group(); g.position.set(sx, -0.1, 0);
    add(new THREE.CapsuleGeometry(0.16, 1.75, 4, 10), trouser, g, 0, -1.0, 0);
    add(new THREE.CapsuleGeometry(0.19, 0.4, 4, 10), boot, g, 0, -2.0, -0.03);
    body.add(g); return g;
  };
  const legL = mkLeg(-0.22), legR = mkLeg(0.22);                                                          // legs pivot at the hips so they can swing
  const beltM = add(new THREE.CylinderGeometry(0.42, 0.42, 0.14, 16), belt, body, 0, 0.1, 0); beltM.scale.set(1.0, 1, 0.72);
  const armGeo = (sign: number) => {
    const g = new THREE.CapsuleGeometry(0.1, 1.6, 4, 8);             // sleeve, shoulder to wrist
    g.rotateZ(Math.PI / 2); g.translate(sign * 0.9, 0, 0); return g;
  };
  const armL = new THREE.Group(), armR = new THREE.Group();
  armL.position.set(-0.52, 1.3, 0); armR.position.set(0.52, 1.3, 0);
  add(armGeo(-1), tunic, armL); add(armGeo(1), tunic, armR);
  add(new THREE.SphereGeometry(0.13, 10, 8), skin, armL, -1.9, 0, 0); add(new THREE.SphereGeometry(0.13, 10, 8), skin, armR, 1.9, 0, 0);
  body.add(armL, armR);
  // neck wrap for the scarf
  const wrap = add(new THREE.TorusGeometry(0.18, 0.08, 8, 16), scarfMat, body, 0, 1.46, 0); wrap.rotation.x = Math.PI / 2;
  const wrapCol = new Float32Array(wrap.geometry.attributes.position.count * 3).fill(1);
  wrap.geometry.setAttribute('color', new THREE.BufferAttribute(wrapCol, 3));

  // Surfboard: only while riding the surface. The rider stands side-on to the travel direction.
  const boardMat = new THREE.MeshStandardMaterial({ color: 0xf1e6cc, roughness: 0.5 });
  const boardGeo = new THREE.CapsuleGeometry(0.5, 3.6, 4, 12); boardGeo.rotateX(Math.PI / 2);
  const board = new THREE.Mesh(boardGeo, boardMat); board.scale.set(1, 0.16, 1); board.position.y = -1.22;
  board.visible = false; root.add(board);
  let stance = 0, boardK = 0;

  // ---- cloth ----
  const V = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z);
  /** Push a body-space point out of an upright ellipse (radii rx, rz) between heights y0 and y1: the cloth cannot sink into the body. */
  const pushOut = (p: THREE.Vector3, y0: number, y1: number, rx: number, rz: number) => {
    if (p.y < y0 || p.y > y1) return;
    const e = Math.hypot(p.x / rx, p.z / rz);
    if (e < 1) { const k = 1 / (e || 1e-6); p.x *= k; p.z = (e < 1e-6 ? rz : p.z * k); }
  };
  const crimson = (r: number, c: number, w: number): [number, number, number] => {
    const f = 1 - 0.35 * (r / 13), edge = (c === 0 || c === w - 1) ? 1.15 : 1;
    return [0.30 * f * edge, 0.035 * f, 0.07 * f];
  };
  const cape = new Cloth(scene, clothMat(), 9, 14, 0.17, 0.3, false,
    Array.from({ length: 9 }, (_, c) => V(-0.68 + c * 0.17, 1.3, 0.3)),
    (p) => pushOut(p, -2.4, 1.25, 0.5, 0.34),
    (r, c) => crimson(r, c, 9), 12, 2.4);
  const scarf = new Cloth(scene, scarfMat, 3, 24, 0.14, 0.32, false,
    [V(-0.1, 1.5, 0.2), V(0, 1.5, 0.22), V(0.1, 1.5, 0.2)],
    (p) => pushOut(p, -0.2, 1.7, 0.4, 0.3),
    () => [1, 1, 1], 8, 2.6);
  const R = 0.46;
  const skirt = new Cloth(scene, clothMat(), 10, 7, 2 * R * Math.sin(Math.PI / 10), 0.24, true,
    Array.from({ length: 10 }, (_, c) => { const a = (c / 10) * Math.PI * 2; return V(Math.sin(a) * R * 1.0, 0.04, Math.cos(a) * R * 0.78); }),
    (p) => pushOut(p, -2.0, 0.2, 0.48, 0.38),
    (r, c) => [0.55 * (1 - r * 0.04), 0.40 * (1 - r * 0.04), 0.2 * (1 - r * 0.04)], 6, 1.8);
  const cloths = [cape, scarf, skirt];

  let droop = 0.2, prone = 1, started = false, t = 0;
  const lastPos = new THREE.Vector3(), air = new THREE.Vector3();
  const M = new THREE.Matrix4(), invM = new THREE.Matrix4();
  const tint = new THREE.Color();

  function update(s: BeingState, dt: number, rgb: [number, number, number]) {
    t += dt;
    root.position.set(s.x, s.y, s.z);
    const k = Math.min(1, 6 * dt);
    if (s.foot) { // on foot: upright, facing the way it runs, legs and arms swinging
      root.rotation.set(0, s.yaw, -s.roll * 0.5);
      prone += (0 - prone) * k; droop += (1.25 - droop) * k; stance += (0 - stance) * Math.min(1, 14 * dt); boardK += (0 - boardK) * Math.min(1, 14 * dt);
      const ph = s.phase ?? 0, am = s.stride ?? 0, air = !!s.air;
      body.rotation.set(-0.08 - am * 0.28, stance, 0); body.position.y = 0;
      legL.rotation.x = air ? -0.9 : Math.sin(ph) * 1.0 * am; legR.rotation.x = air ? 0.5 : -Math.sin(ph) * 1.0 * am;
      armL.rotation.x = air ? -1.2 : -Math.sin(ph) * 0.9 * am; armR.rotation.x = air ? -0.8 : Math.sin(ph) * 0.9 * am;
      armL.rotation.z = droop - (air ? 0.9 : 0); armR.rotation.z = -droop + (air ? 0.9 : 0);
      board.visible = false;
    } else {
      root.rotation.set(s.grounded ? s.pitch * 0.5 : s.pitch, s.yaw, -s.roll);
      // Prone in the air (wingsuit), upright and leaning forward while carving.
      prone += ((s.grounded ? 0 : 1) - prone) * k;
      droop += ((s.grounded ? 1.1 : 0.12) - droop) * k;
      body.rotation.x = -Math.PI / 2 * prone + (s.grounded ? 0.45 : 0);
      body.position.y = s.grounded ? 1.1 : 0; // upright: hips high enough that the feet meet the surface
      stance += ((s.grounded ? 1.25 : 0) - stance) * k;
      body.rotation.y = stance;
      boardK += ((s.grounded ? 1 : 0) - boardK) * k;
      board.visible = boardK > 0.05; board.scale.set(boardK, 0.16, boardK);
      armL.rotation.z = droop; armR.rotation.z = -droop;
      armL.rotation.y = armR.rotation.y = 0; armL.rotation.x = armR.rotation.x = 0; legL.rotation.x = legR.rotation.x = 0;
    }
    // The scarf carries the spectrum colour; everything else is cloth.
    tint.setRGB(rgb[0], rgb[1], rgb[2]);
    scarfMat.emissive.copy(tint);
    scarfMat.color.copy(tint);

    root.updateMatrixWorld(true);
    if (!started) lastPos.copy(root.position);
    const sdt = Math.min(dt, 1 / 30);
    air.copy(lastPos).sub(root.position).multiplyScalar(1 / Math.max(dt, 1e-4)); // the air moves opposite to the rider
    if (air.length() > 400) air.setLength(400);
    lastPos.copy(root.position);
    M.copy(body.matrixWorld); invM.copy(M).invert();
    for (let sub = 0; sub < 2; sub++) for (const c of cloths) c.step(sdt / 2, M, invM, air, t);
    for (const c of cloths) c.upload();
    started = true;
  }

  return { root, update };
}
