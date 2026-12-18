// The rider: a human-proportioned character (about 7.5 heads tall) in flowing clothes: a ghillie suit of moss rags with stardust tips and a spectrum scarf. The cloth is simulated (pinned verlet grids pushed by the air the rider moves through),
// so it hangs when slow, streams back in a dive and snaps when turning. Greybox: Astra replaces the look, keeps update(state).
import * as THREE from 'three/webgpu';

export interface BeingState {
  x: number; y: number; z: number;
  yaw: number; pitch: number; roll: number;
  grounded: boolean;
  speed: number;
  foot?: boolean; phase?: number; stride?: number; air?: boolean; // on foot: running pose
  dust?: number; boost?: boolean; // ghillie stardust charge 0..1 and whether it is being spent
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
  const skin = lit(0xc98f6b, 0.7), tunic = lit(0x4a5530, 0.95), trouser = lit(0x3a4426, 0.95), boot = lit(0x2a2220), belt = lit(0x5a3a1c), hood = lit(0x3b4a28, 1);
  const clothMat = (): THREE.MeshStandardMaterial => new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.9, side: THREE.DoubleSide });
  const scarfMat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.8, side: THREE.DoubleSide, emissive: 0xffffff, emissiveIntensity: 0.25 });

  const add = (geo: THREE.BufferGeometry, mat: THREE.Material, parent: THREE.Object3D, x = 0, y = 0, z = 0) => {
    const m = new THREE.Mesh(geo, mat); m.position.set(x, y, z); parent.add(m); return m;
  };
  // Ghillie-suited rider, hips at origin, +y up, facing -z. Height 4.6: feet -2.4, knees -1.25, shoulders +1.38, head top +2.26.
  // Limbs are two-segment (thigh+shin, upper arm+forearm) on pivots so running, tucking and gliding read like a real body.
  const torso = add(new THREE.CapsuleGeometry(0.3, 0.8, 4, 12), tunic, body, 0, 0.7, 0); torso.scale.set(1.3, 1, 0.85);
  add(new THREE.CylinderGeometry(0.11, 0.13, 0.3, 10), skin, body, 0, 1.5, 0);                       // neck
  const head = add(new THREE.SphereGeometry(0.29, 16, 12), skin, body, 0, 1.96, 0); head.scale.set(0.9, 1.12, 1);
  const cap = add(new THREE.SphereGeometry(0.34, 16, 12, 0, Math.PI * 2, 0, Math.PI * 0.68), hood, body, 0, 2.0, 0.05); cap.scale.set(0.95, 1.12, 1.1); // hood
  const beltM = add(new THREE.CylinderGeometry(0.42, 0.42, 0.14, 16), belt, body, 0, 0.1, 0); beltM.scale.set(1.0, 1, 0.72);
  const mkLeg = (sx: number) => {
    const hip = new THREE.Group(); hip.position.set(sx, -0.1, 0); body.add(hip);
    add(new THREE.CapsuleGeometry(0.17, 0.85, 4, 10), trouser, hip, 0, -0.62, 0);                       // thigh
    const knee = new THREE.Group(); knee.position.y = -1.2; hip.add(knee);
    add(new THREE.CapsuleGeometry(0.14, 0.8, 4, 10), trouser, knee, 0, -0.58, 0);                       // shin
    add(new THREE.CapsuleGeometry(0.17, 0.3, 4, 10), boot, knee, 0, -1.2, -0.06);                       // boot
    return { hip, knee };
  };
  const legL = mkLeg(-0.22), legR = mkLeg(0.22);
  const mkArm = (sx: number) => {
    const sh = new THREE.Group(); sh.position.set(sx * 0.52, 1.3, 0); body.add(sh);
    add(new THREE.CapsuleGeometry(0.1, 0.62, 4, 8), tunic, sh, 0, -0.42, 0);                            // upper arm
    const elbow = new THREE.Group(); elbow.position.y = -0.84; sh.add(elbow);
    add(new THREE.CapsuleGeometry(0.085, 0.55, 4, 8), tunic, elbow, 0, -0.38, 0);                       // forearm
    add(new THREE.SphereGeometry(0.12, 10, 8), skin, elbow, 0, -0.78, 0);                               // hand
    return { sh, elbow };
  };
  const armL = mkArm(-1), armR = mkArm(1);
  // neck wrap for the scarf
  const wrap = add(new THREE.TorusGeometry(0.18, 0.08, 8, 16), scarfMat, body, 0, 1.46, 0); wrap.rotation.x = Math.PI / 2;
  const wrapCol = new Float32Array(wrap.geometry.attributes.position.count * 3).fill(1);
  wrap.geometry.setAttribute('color', new THREE.BufferAttribute(wrapCol, 3));

  // Ghillie suit: tapered rag tufts hung on every limb. Each tuft tip holds a grain of stardust: full charge lights every tip,
  // boosting flutters the lit tips out and spends them, an orb refills them.
  const tuftGeo = new THREE.ConeGeometry(0.075, 0.62, 5); tuftGeo.rotateX(Math.PI); tuftGeo.translate(0, -0.31, 0);
  const tipGeo = new THREE.SphereGeometry(0.075, 8, 6);
  const mosses = [0x4a5a30, 0x3b4a28, 0x5d6b3a, 0x2f3a22, 0x6b6a3e].map((c) => new THREE.MeshStandardMaterial({ color: c, roughness: 1 }));
  const tipMat = new THREE.MeshBasicMaterial({ color: 0xffe9a8 });
  interface Tuft { g: THREE.Group; tip: THREE.Mesh; rx: number; rz: number; i: number }
  const tufts: Tuft[] = [];
  const tuft = (parent: THREE.Object3D, x: number, y: number, z: number, rx: number, rz: number, len = 1) => {
    const g = new THREE.Group(); g.position.set(x, y, z); g.rotation.set(rx, 0, rz); g.scale.setScalar(len); parent.add(g);
    g.add(new THREE.Mesh(tuftGeo, mosses[tufts.length % mosses.length]));
    const tip = new THREE.Mesh(tipGeo, tipMat); tip.position.y = -0.62; g.add(tip);
    tufts.push({ g, tip, rx, rz, i: tufts.length });
  };
  const ring = (parent: THREE.Object3D, n: number, y: number, rx: number, rz: number, len: number, splay: number) => {
    for (let i = 0; i < n; i++) { const a = (i / n) * Math.PI * 2 + y; tuft(parent, Math.sin(a) * rx, y, Math.cos(a) * rz, Math.cos(a) * splay, -Math.sin(a) * splay, len * (0.85 + 0.3 * ((i * 7) % 5) / 4)); }
  };
  ring(body, 9, 1.25, 0.46, 0.3, 1.0, 0.35); ring(body, 8, 0.45, 0.46, 0.32, 1.25, 0.28);                   // shoulders and waist
  for (const L of [legL, legR]) { ring(L.hip, 4, -0.3, 0.2, 0.2, 1.0, 0.3); ring(L.knee, 3, -0.2, 0.17, 0.17, 0.9, 0.3); }
  for (const A of [armL, armR]) { ring(A.sh, 3, -0.2, 0.12, 0.12, 0.9, 0.35); ring(A.elbow, 3, -0.15, 0.1, 0.1, 0.8, 0.3); }
  ring(body, 4, 1.7, 0.3, 0.3, 0.8, 0.4);                                                                 // hood fringe
  const NT = tufts.length;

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
  const scarf = new Cloth(scene, scarfMat, 3, 24, 0.14, 0.32, false,
    [V(-0.1, 1.5, 0.2), V(0, 1.5, 0.22), V(0.1, 1.5, 0.2)],
    (p) => pushOut(p, -0.2, 1.7, 0.4, 0.3),
    () => [1, 1, 1], 8, 2.6);
  const cloths = [scarf];

  const P = { tL: 0, kL: 0, tR: 0, kR: 0, uL: 0, eL: 0, uR: 0, eR: 0, ab: 0.1, lg: 0, hipY: 0 }; let boostK = 0;
  let prone = 1, started = false, t = 0;
  const lastPos = new THREE.Vector3(), air = new THREE.Vector3();
  const M = new THREE.Matrix4(), invM = new THREE.Matrix4();
  const tint = new THREE.Color();

  function update(s: BeingState, dt: number, rgb: [number, number, number]) {
    t += dt;
    root.position.set(s.x, s.y, s.z);
    const k = Math.min(1, 6 * dt), kp = Math.min(1, 16 * dt);
    const ph = s.phase ?? 0, am = s.stride ?? 0, run = !!s.foot, jumping = !!s.air;
    const sw = (o: number) => Math.sin(ph + o), cw = (o: number) => Math.cos(ph + o);
    const idle = Math.sin(t * 1.6) * 0.02;
    // targets: [thighL, kneeL, thighR, kneeR, upperL, elbowL, upperR, elbowR, abduct arms, spread legs]
    let tL = 0, kL = 0, tR = 0, kR = 0, uL = 0, eL = 0, uR = 0, eR = 0, ab = 0.12, lg = 0.03, lean = 0, hipY = 0, pr = 0, st = 0, bd = 0, twist = 0;
    if (run && !jumping) {            // running: contralateral swing, knees fold on the forward swing, elbows bent, torso leans and twists
      tL = sw(0) * 1.0 * am; tR = sw(Math.PI) * 1.0 * am;
      kL = -(0.15 + 1.1 * am * Math.max(0, cw(0))); kR = -(0.15 + 1.1 * am * Math.max(0, cw(Math.PI)));
      uL = -sw(0) * 0.95 * am; uR = -sw(Math.PI) * 0.95 * am;
      eL = 0.5 + 0.9 * am; eR = 0.5 + 0.9 * am; ab = 0.1 + 0.08 * am; lean = -0.06 - am * 0.3;
      hipY = -(0.08 + Math.abs(sw(0)) * 0.2) * am; twist = sw(0) * 0.28 * am;
      if (am < 0.05) { tL = tR = 0; kL = kR = -0.05; eL = eR = 0.25 + idle; }
    } else if (run && jumping) {      // jump: knees tucked, one arm up, one forward
      tL = 0.9; kL = -1.3; tR = 0.2; kR = -0.6; uL = 1.5; eL = 0.4; uR = 0.7; eR = 0.7; ab = 0.55; lean = -0.15;
    } else if (s.grounded) {      // riding: crouched side-on, front knee deep, arms out for balance
      tL = 0.55; kL = -1.0; tR = 0.2; kR = -0.55; uL = 0.35; eL = 0.5; uR = -0.2; eR = 0.35; ab = 0.75 + Math.abs(s.roll) * 0.3; lean = 0.35; hipY = -0.3; st = 1.25; bd = 1;
    } else {                      // gliding: prone, arms swept out like wings, legs straight and slightly apart
      pr = 1; ab = 0.95; lg = 0.2; kL = kR = -0.08; eL = eR = 0.1;
    }
    const lerp = (a: number, b: number, f: number) => a + (b - a) * f;
    P.tL = lerp(P.tL, tL, kp); P.kL = lerp(P.kL, kL, kp); P.tR = lerp(P.tR, tR, kp); P.kR = lerp(P.kR, kR, kp);
    P.uL = lerp(P.uL, uL, kp); P.eL = lerp(P.eL, eL, kp); P.uR = lerp(P.uR, uR, kp); P.eR = lerp(P.eR, eR, kp);
    P.ab = lerp(P.ab, ab, kp); P.lg = lerp(P.lg, lg, kp); P.hipY = lerp(P.hipY, hipY, kp);
    prone += (pr - prone) * k; stance += (st - stance) * k; boardK += (bd - boardK) * Math.min(1, 12 * dt);
    root.rotation.set(run ? 0 : (s.grounded ? s.pitch * 0.5 : s.pitch), s.yaw, run ? 0 : -s.roll);
    body.rotation.set(-Math.PI / 2 * prone + (run ? lean : s.grounded ? lean : 0), stance + twist, 0);
    body.position.y = (s.grounded && !run ? 1.1 + hipY * 0.5 : 0) + P.hipY + (run && !jumping ? 0.1 : 0);
    legL.hip.rotation.set(P.tL, 0, -P.lg); legR.hip.rotation.set(P.tR, 0, P.lg); legL.knee.rotation.x = P.kL; legR.knee.rotation.x = P.kR;
    armL.sh.rotation.set(P.uL, 0, P.ab); armR.sh.rotation.set(P.uR, 0, -P.ab); armL.elbow.rotation.x = P.eL; armR.elbow.rotation.x = P.eR;
    board.visible = boardK > 0.05; board.scale.set(boardK, 0.16, boardK);
    // ghillie stardust: lit tips = charge; boosting flutters the lit tips outward
    const dust = Math.max(0, Math.min(1, s.dust ?? 1)), lit = Math.round(dust * NT), boost = s.boost ? 1 : 0;
    boostK += (boost - boostK) * Math.min(1, 10 * dt);
    for (const f of tufts) {
      const on = f.i < lit; f.tip.visible = on;
      const fl = on ? boostK * (0.35 + 0.35 * Math.sin(t * 26 + f.i * 1.7)) : 0;
      f.g.rotation.x = f.rx + fl * Math.sign(f.rx || 1) * 1.2; f.g.rotation.z = f.rz + fl * Math.sign(f.rz || 1);
      f.tip.scale.setScalar(on ? 1 + boostK * 0.6 * Math.sin(t * 30 + f.i) : 1);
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
