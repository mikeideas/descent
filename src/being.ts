// The being of light: a human-proportioned figure (about 7.5 heads tall, arms to mid-thigh) with a flowing cloak of ribbons.
// Greybox geometry (primitives plus rope-simulated ribbons). Astra replaces the look, keeps update(state) as the interface.
import * as THREE from 'three/webgpu';

export interface BeingState {
  x: number; y: number; z: number;
  yaw: number; pitch: number; roll: number;
  grounded: boolean;
  speed: number;
}

interface Ribbon {
  anchor: THREE.Vector3;   // local offset on the body (standing pose, metres)
  n: number; seg: number; width: number; gain: number;
  pts: THREE.Vector3[];
  geo: THREE.BufferGeometry;
  pos: Float32Array; col: Float32Array;
}

const UP = new THREE.Vector3(0, 1, 0);

export function createBeing(scene: THREE.Scene) {
  const root = new THREE.Group();
  root.rotation.order = 'YXZ';
  const body = new THREE.Group();     // pitched from standing to prone
  root.add(body);
  scene.add(root);

  const mat = new THREE.MeshBasicMaterial({ color: 0xffffff });
  const add = (geo: THREE.BufferGeometry, parent: THREE.Object3D, x = 0, y = 0, z = 0) => {
    const m = new THREE.Mesh(geo, mat); m.position.set(x, y, z); parent.add(m); return m;
  };
  // Standing pose, hips at origin, +y up, facing -z. Height 4.6 units, human proportions:
  // feet -2.39, knees -1.1, shoulders +1.38, chin +1.66, head top +2.26; arm 2.0 long, shoulder width about 1.05.
  const torso = add(new THREE.CapsuleGeometry(0.3, 0.8, 4, 12), body, 0, 0.7, 0); torso.scale.set(1.3, 1, 0.85);
  add(new THREE.CylinderGeometry(0.11, 0.13, 0.3, 10), body, 0, 1.5, 0);          // neck
  const head = add(new THREE.SphereGeometry(0.29, 16, 12), body, 0, 1.96, 0); head.scale.set(0.9, 1.12, 1); // head
  add(new THREE.CapsuleGeometry(0.16, 2.05, 4, 10), body, -0.22, -1.2, 0);         // legs
  add(new THREE.CapsuleGeometry(0.16, 2.05, 4, 10), body, 0.22, -1.2, 0);
  const armGeo = (sign: number) => {
    const g = new THREE.CapsuleGeometry(0.085, 1.83, 4, 8); // shoulder to fingertip 2.0
    g.rotateZ(Math.PI / 2); g.translate(sign * 1.0, 0, 0); return g;
  };
  const armL = new THREE.Group(), armR = new THREE.Group();
  armL.position.set(-0.52, 1.3, 0); armR.position.set(0.52, 1.3, 0);
  add(armGeo(-1), armL); add(armGeo(1), armR);
  body.add(armL, armR);
  body.rotation.order = 'YXZ';
  // Surfboard: only while riding the surface. Rider stands side-on to the travel direction.
  const boardMat = new THREE.MeshBasicMaterial({ color: 0xf4efe0 });
  const boardGeo = new THREE.CapsuleGeometry(0.5, 3.6, 4, 12); boardGeo.rotateX(Math.PI / 2);
  const board = new THREE.Mesh(boardGeo, boardMat); board.scale.set(1, 0.16, 1); board.position.y = -1.22;
  board.visible = false; root.add(board);
  let stance = 0, boardK = 0;

  // Soft halo so the figure reads as light.
  const c = document.createElement('canvas'); c.width = c.height = 64;
  const g2 = c.getContext('2d')!;
  const rg = g2.createRadialGradient(32, 32, 0, 32, 32, 32);
  rg.addColorStop(0, 'rgba(255,255,255,0.5)'); rg.addColorStop(1, 'rgba(255,255,255,0)');
  g2.fillStyle = rg; g2.fillRect(0, 0, 64, 64);
  const halo = new THREE.Sprite(new THREE.SpriteMaterial({
    map: new THREE.CanvasTexture(c), blending: THREE.AdditiveBlending, depthWrite: false, transparent: true, fog: false,
  }));
  halo.scale.setScalar(9);
  body.add(halo); halo.position.set(0, 0.5, 0);

  // Ribbons: shoulder streamers, a two-part cloak, and trailing arm tips.
  const ribbonMat = new THREE.MeshBasicMaterial({
    vertexColors: true, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, depthWrite: false, transparent: true, fog: false,
  });
  const spec: Array<[number, number, number, number, number, number, number]> = [
    // ax, ay, az, points, seg, width, gain
    [-0.5, 1.35, 0.15, 16, 1.1, 0.45, 1],
    [0.5, 1.35, 0.15, 16, 1.1, 0.45, 1],
    [-0.25, 1.2, 0.3, 14, 1.2, 0.8, 0.8],
    [0.25, 1.2, 0.3, 14, 1.2, 0.8, 0.8],
    [-2.5, 1.3, 0, 10, 0.9, 0.3, 1.2],
    [2.5, 1.3, 0, 10, 0.9, 0.3, 1.2],
  ];
  const ribbons: Ribbon[] = spec.map(([ax, ay, az, n, seg, width, gain]) => {
    const geo = new THREE.BufferGeometry();
    const pos = new Float32Array(n * 2 * 3), col = new Float32Array(n * 2 * 3);
    const idx: number[] = [];
    for (let i = 0; i < n - 1; i++) { const a = i * 2; idx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2); }
    geo.setIndex(idx);
    geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    geo.setAttribute('color', new THREE.BufferAttribute(col, 3));
    const mesh = new THREE.Mesh(geo, ribbonMat); mesh.frustumCulled = false; scene.add(mesh);
    return { anchor: new THREE.Vector3(ax, ay, az), n, seg, width, gain, pts: Array.from({ length: n }, () => new THREE.Vector3()), geo, pos, col };
  });

  let prone = 1, droop = 0.2, started = false, t = 0;
  const tmp = new THREE.Vector3(), tan = new THREE.Vector3(), side = new THREE.Vector3(), anchorW = new THREE.Vector3();

  function update(s: BeingState, dt: number, rgb: [number, number, number]) {
    t += dt;
    root.position.set(s.x, s.y, s.z);
    root.rotation.set(s.grounded ? s.pitch * 0.5 : s.pitch, s.yaw, -s.roll);
    // Prone in the air (wingsuit), upright and leaning forward while carving.
    const k = Math.min(1, 6 * dt);
    prone += ((s.grounded ? 0 : 1) - prone) * k;
    droop += ((s.grounded ? 1.1 : 0.12) - droop) * k;
    body.rotation.x = -Math.PI / 2 * prone + (s.grounded ? 0.45 : 0);
    body.position.y = s.grounded ? 1.1 : 0; // upright: hips high enough that the feet meet the surface
    stance += ((s.grounded ? 1.25 : 0) - stance) * k;
    body.rotation.y = stance;
    boardK += ((s.grounded ? 1 : 0) - boardK) * k;
    board.visible = boardK > 0.05; board.scale.set(boardK, 0.16, boardK);
    armL.rotation.z = droop; armR.rotation.z = -droop;
    armL.rotation.y = armR.rotation.y = 0;
    mat.color.setRGB(rgb[0], rgb[1], rgb[2]);
    halo.material.color.setRGB(rgb[0], rgb[1], rgb[2]);
    ribbonMat.color.setRGB(1, 1, 1);
    root.updateMatrixWorld(true);

    for (const r of ribbons) {
      const isArm = Math.abs(r.anchor.x) > 2;
      tmp.copy(r.anchor);
      if (isArm) { const sg = Math.sign(r.anchor.x); tmp.set(sg * (0.52 + 2.0 * Math.cos(droop)), 1.3 - 2.0 * Math.sin(droop), 0); }
      anchorW.copy(tmp); body.localToWorld(anchorW);
      if (!started) for (const p of r.pts) p.copy(anchorW);
      r.pts[0].copy(anchorW);
      const follow = Math.min(1, (6 + s.speed * 0.05) * dt * r.gain);
      for (let i = 1; i < r.n; i++) {
        const p = r.pts[i], prev = r.pts[i - 1];
        p.lerp(prev, follow);
        // Gentle wave plus a downward settle when slow, so the ribbons flow rather than hang rigid.
        p.y += Math.sin(t * 5 + i * 0.7 + r.anchor.x * 3) * 0.02 * i - dt * 0.5 * (1 - Math.min(1, s.speed / 40));
        tmp.copy(p).sub(prev);
        const d = tmp.length() || 1e-6;
        p.copy(prev).addScaledVector(tmp, r.seg / d);
      }
      for (let i = 0; i < r.n; i++) {
        const a = r.pts[Math.max(0, i - 1)], b = r.pts[Math.min(r.n - 1, i + 1)];
        tan.copy(b).sub(a).normalize();
        side.crossVectors(tan, UP);
        if (side.lengthSq() < 1e-4) side.set(1, 0, 0);
        side.normalize();
        const w = r.width * (1 - 0.6 * (i / r.n)) * 0.5;
        const p = r.pts[i];
        r.pos.set([p.x - side.x * w, p.y - side.y * w, p.z - side.z * w, p.x + side.x * w, p.y + side.y * w, p.z + side.z * w], i * 6);
        const fade = Math.pow(1 - i / (r.n - 1), 1.4) * 0.8;
        // Spectrum along the ribbon: shift the hue slightly with distance so the cloak is not one flat colour.
        const sh = i / r.n;
        r.col.set([rgb[0] * fade * (1 - 0.3 * sh), rgb[1] * fade, rgb[2] * fade * (1 + 0.3 * sh), rgb[0] * fade * (1 - 0.3 * sh), rgb[1] * fade, rgb[2] * fade * (1 + 0.3 * sh)], i * 6);
      }
      (r.geo.attributes.position as THREE.BufferAttribute).needsUpdate = true;
      (r.geo.attributes.color as THREE.BufferAttribute).needsUpdate = true;
    }
    started = true;
  }

  return { root, update };
}
