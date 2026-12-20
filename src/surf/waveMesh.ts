// The endless wave, drawn: a strip of columns along x that follows the rider, rebuilt every frame from the profile in ./wave.ts.
// Each column is the inside of the wave from far out in the flat in front, through the trough, up the face and over into the
// lip; behind the curl the column is whitewater (a lower, lumpy, white heap). The back of the wave is a second strip from the
// crest down behind. Colour runs deep blue in the trough to bright, backlit turquoise in the thin lip, with foam on the lip's
// edge, and faint streaks that run up the face (the water flowing up it) so the wave feels alive even when you hold still.
// Spray: points thrown off the lip and out of the foam ball.
import * as THREE from 'three/webgpu';
import { vertexColor } from 'three/tsl';
import { radiusAt, spanAt, profilePoint, TAU } from './wave';

const COLS = 230, BACK = 50;          // columns (1 m apart), columns kept behind the rider
const FLAT = 8, FACE = 64;           // rows: the flat in front of the trough, then the face and lip
const ROWS = FLAT + FACE;
const BROWS = 10;                    // back of the wave

const deep = new THREE.Color(0x0e5d78), mid = new THREE.Color(0x1a9bb0), lipC = new THREE.Color(0x6fe3d8), foam = new THREE.Color(0xf2f7f5), flatC = new THREE.Color(0x166f88);
const tmp = new THREE.Color();
const hash = (n: number) => { const s = Math.sin(n * 127.1) * 43758.5453; return s - Math.floor(s); };
const noise1 = (x: number) => { const i = Math.floor(x), f = x - i, u = f * f * (3 - 2 * f); return hash(i) * (1 - u) + hash(i + 1) * u; };

function strip(cols: number, rows: number) {
  const g = new THREE.BufferGeometry();
  const pos = new Float32Array(cols * rows * 3), col = new Float32Array(cols * rows * 3);
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('color', new THREE.BufferAttribute(col, 3));
  const idx: number[] = [];
  for (let i = 0; i < cols - 1; i++) for (let j = 0; j < rows - 1; j++) {
    const a = i * rows + j, b = (i + 1) * rows + j;
    idx.push(a, b, a + 1, b, b + 1, a + 1);
  }
  g.setIndex(idx);
  return { g, pos, col };
}

export function createWave(scene: THREE.Scene) {
  const face = strip(COLS, ROWS), back = strip(COLS, BROWS);
  // sunlight through the water: the colour glows a little on its own, so the inside of the tube reads bright turquoise, not black
  const mat = new THREE.MeshStandardNodeMaterial({ vertexColors: true, roughness: 0.16, metalness: 0.05, side: THREE.DoubleSide });
  mat.emissiveNode = vertexColor().mul(0.45);
  const faceMesh = new THREE.Mesh(face.g, mat), backMesh = new THREE.Mesh(back.g, mat);
  faceMesh.frustumCulled = false; backMesh.frustumCulled = false; faceMesh.receiveShadow = true;
  scene.add(faceMesh, backMesh);

  // the flat sea in front (toward the shore) and behind
  const sea = new THREE.Mesh(new THREE.PlaneGeometry(1200, 600), new THREE.MeshStandardMaterial({ color: 0x15708a, roughness: 0.22, metalness: 0.05 }));
  sea.rotation.x = -Math.PI / 2; sea.position.set(0, -0.02, 0); scene.add(sea);

  // spray off the lip and out of the foam ball
  const N = 900;
  const sp = new Float32Array(N * 3), sv = new Float32Array(N * 3), life = new Float32Array(N);
  const sprayG = new THREE.BufferGeometry(); sprayG.setAttribute('position', new THREE.BufferAttribute(sp, 3));
  const spray = new THREE.Points(sprayG, new THREE.PointsMaterial({ color: 0xffffff, size: 0.09, transparent: true, opacity: 0.8, depthWrite: false }));
  spray.frustumCulled = false; scene.add(spray);
  let next = 0;
  const emit = (x: number, y: number, z: number, vx: number, vy: number, vz: number, l: number) => {
    const k = next++ % N; sp[k * 3] = x; sp[k * 3 + 1] = y; sp[k * 3 + 2] = z; sv[k * 3] = vx; sv[k * 3 + 1] = vy; sv[k * 3 + 2] = vz; life[k] = l;
  };

  /** Rebuild around the rider. t = seconds (the water streaks), curlX = where it breaks. */
  function update(riderX: number, curlX: number, t: number, dt: number) {
    const x0 = Math.floor(riderX) - BACK;
    for (let i = 0; i < COLS; i++) {
      const x = x0 + i, d = x - curlX, R0 = radiusAt(x);
      const broken = d < 0;
      // whitewater: a heap that slumps lower the further behind the curl it is
      const R = broken ? R0 * (0.5 + 0.5 * Math.exp(d / 4)) : R0;
      const span = spanAt(d);
      let lastZ = 0, lastY = 0, topZ = 0, topY = 0;
      for (let j = 0; j < ROWS; j++) {
        let z: number, y: number, k: number;   // k: 0 = deep trough .. 1 = lip edge
        if (j < FLAT) {
          const u = j / (FLAT - 1);
          z = 40 * (1 - u) ** 2 + R0 * 0.02; y = 0; k = 0;
          // the foot of the face sucks up a little ahead of it
          y = -0.15 * Math.exp(-z / 3) * (broken ? 0 : 1);
        } else {
          const u = (j - FLAT) / (FACE - 1), a = -Math.PI / 2 - u * span;
          [z, y] = profilePoint(a, R, span);
          k = u;
          if (broken) {   // lumpy foam
            const n = noise1(x * 0.7 + t * 2.1 + j * 0.3) - 0.5;
            z += n * 0.5; y += Math.abs(n) * 0.6 * Math.sin(u * Math.PI);
          } else {
            // ripples running up the face
            const w = 0.03 * Math.sin(u * 22 - t * 5 + x * 0.4) + 0.02 * Math.sin(x * 1.3 + t * 2);
            z += w * -Math.cos(a); y += w * -Math.sin(a);
          }
        }
        const o = (i * ROWS + j) * 3;
        face.pos[o] = x; face.pos[o + 1] = y; face.pos[o + 2] = z;
        // colour
        if (broken) tmp.copy(foam).lerp(lipC, 0.15 + 0.1 * noise1(x + j));
        else if (j < FLAT) tmp.copy(flatC);
        else {
          const streak = 1 + 0.07 * Math.sin((j - FLAT) * 0.9 - t * 7 + noise1(x * 0.35) * 6);
          if (k < 0.3) tmp.copy(deep).lerp(mid, k / 0.3);
          else if (k < 0.75) tmp.copy(mid).lerp(lipC, (k - 0.3) / 0.45);
          else tmp.copy(lipC);
          tmp.multiplyScalar(streak);
          const edge = Math.max(0, (k - 0.9) / 0.1);           // foam on the lip's edge
          const pitch = Math.max(0, 1 - d / 2.5) * Math.max(0, (k - 0.55) / 0.45);   // the lip about to land: white
          tmp.lerp(foam, Math.min(1, edge * 0.85 + pitch * 0.7));
        }
        face.col[o] = tmp.r; face.col[o + 1] = tmp.g; face.col[o + 2] = tmp.b;
        lastZ = z; lastY = y;
        if (j === FLAT + Math.round((FACE - 1) * Math.min(1, (1.5 * Math.PI) / span))) { topZ = z; topY = y; }
      }
      // back of the wave: from the top of the crest down behind it
      if (topY === 0) { topZ = lastZ; topY = lastY; }
      for (let j = 0; j < BROWS; j++) {
        const u = j / (BROWS - 1), o = (i * BROWS + j) * 3;
        back.pos[o] = x; back.pos[o + 1] = topY * (1 - u) ** 1.6; back.pos[o + 2] = topZ - R0 * 0.3 - u * R0 * 3.2;
        tmp.copy(broken ? foam : mid).lerp(flatC, u); back.col[o] = tmp.r; back.col[o + 1] = tmp.g; back.col[o + 2] = tmp.b;
      }
      // spray: off the lip just ahead of the curl, and the foam ball exploding where it lands
      if (!broken && d < 22 && Math.random() < 0.5 * dt * 60) {
        const [lz, ly] = profilePoint(-Math.PI / 2 - span, R, span);
        emit(x, ly, lz, (Math.random() - 0.3) * 1.5, 0.5 + Math.random(), -1 - Math.random() * 2, 0.6 + Math.random() * 0.5);
      }
      if (d > -3 && d < 0.5 && Math.random() < 3 * dt * 60) {
        emit(x + Math.random(), 0.3 + Math.random() * R0, (Math.random() - 0.3) * R0 * 1.4, 2 + Math.random() * 4, 1 + Math.random() * 3, (Math.random() - 0.5) * 3, 0.5 + Math.random() * 0.6);
      }
    }
    face.g.attributes.position.needsUpdate = true; face.g.attributes.color.needsUpdate = true;
    back.g.attributes.position.needsUpdate = true; back.g.attributes.color.needsUpdate = true;
    face.g.computeVertexNormals(); back.g.computeVertexNormals();
    sea.position.x = riderX;
    for (let k = 0; k < N; k++) {
      if (life[k] <= 0) { sp[k * 3 + 1] = -50; continue; }
      life[k] -= dt; sv[k * 3 + 1] -= 9.81 * dt * 0.6;
      sp[k * 3] += sv[k * 3] * dt; sp[k * 3 + 1] += sv[k * 3 + 1] * dt; sp[k * 3 + 2] += sv[k * 3 + 2] * dt;
      if (sp[k * 3 + 1] < 0) life[k] = 0;
    }
    sprayG.attributes.position.needsUpdate = true;
  }
  return { update, emit, TAU };
}
