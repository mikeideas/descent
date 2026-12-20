// A shortboard built in code: about 1.83 m (6'0"), 0.49 m wide, 6 cm thick, a pointed nose with rocker, a squash tail,
// three fins underneath. Its top deck sits at y = 0 of the group, nose toward -z (the rider's frame).
import * as THREE from 'three/webgpu';

export const BOARD = { L: 1.83, W: 0.49, T: 0.06 };

export function makeSurfboard() {
  const g = new THREE.Group();
  // outline: half-width along the board, widest just ahead of the middle
  const half = (u: number) => {   // u: 0 = nose .. 1 = tail
    const nose = Math.sin(Math.min(1, u / 0.45) * Math.PI / 2) ** 0.9;
    const tail = 0.55 + 0.45 * Math.cos(Math.max(0, (u - 0.45) / 0.55) * Math.PI / 2);
    return BOARD.W / 2 * (u < 0.45 ? nose : tail);
  };
  const NU = 40, NV = 10;
  const pos: number[] = [], idx: number[] = [], col: number[] = [];
  const rocker = (u: number) => 0.11 * (1 - u / 0.3) ** 2 * (u < 0.3 ? 1 : 0) + 0.03 * Math.max(0, (u - 0.8) / 0.2) ** 2;
  const white = new THREE.Color(0xf4f1ea), stripe = new THREE.Color(0xe2563c), rail = new THREE.Color(0xd8d3c8);
  // top and bottom skins, each a grid across and along
  for (const side of [0, 1]) {
    const base = pos.length / 3;
    for (let i = 0; i <= NU; i++) {
      const u = i / NU, w = Math.max(0.004, half(u)), z = (u - 0.5) * BOARD.L, y0 = rocker(u);
      for (let j = 0; j <= NV; j++) {
        const v = j / NV * 2 - 1, x = v * w;
        const dome = (1 - v * v) * BOARD.T * 0.5 * (1 - Math.abs(u - 0.5) * 1.2);
        const y = side === 0 ? y0 + dome * 0.5 : y0 - BOARD.T * 0.5 - dome * 0.6;
        pos.push(x, y - (side === 0 ? 0 : 0), z);
        const c = side === 0 ? (Math.abs(u - 0.62) < 0.012 || Math.abs(v) < 0.03 ? stripe : white) : rail;
        col.push(c.r, c.g, c.b);
      }
    }
    for (let i = 0; i < NU; i++) for (let j = 0; j < NV; j++) {
      const a = base + i * (NV + 1) + j, b = a + NV + 1;
      if (side === 0) idx.push(a, a + 1, b, b, a + 1, b + 1); else idx.push(a, b, a + 1, b, b + 1, a + 1);
    }
  }
  // rails: join the edges of the two skins
  const top0 = 0, bot0 = (NU + 1) * (NV + 1);
  for (let i = 0; i < NU; i++) for (const j of [0, NV]) {
    const a = top0 + i * (NV + 1) + j, b = top0 + (i + 1) * (NV + 1) + j, c = bot0 + i * (NV + 1) + j, d = bot0 + (i + 1) * (NV + 1) + j;
    if (j === 0) idx.push(a, b, c, b, d, c); else idx.push(a, c, b, b, c, d);
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geo.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  geo.setIndex(idx); geo.computeVertexNormals();
  const mesh = new THREE.Mesh(geo, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.35, side: THREE.DoubleSide }));
  mesh.castShadow = true; mesh.position.y = -0.01; g.add(mesh);
  // three fins under the tail
  const fin = new THREE.Shape(); fin.moveTo(0, 0); fin.lineTo(0.11, 0); fin.quadraticCurveTo(0.04, -0.05, -0.02, -0.11); fin.lineTo(0, 0);
  const fg = new THREE.ShapeGeometry(fin), fm = new THREE.MeshStandardMaterial({ color: 0x2a2f36, roughness: 0.5, side: THREE.DoubleSide });
  for (const [x, z, toe] of [[0, 0.82, 0], [-0.17, 0.62, 0.08], [0.17, 0.62, -0.08]] as const) {
    const f = new THREE.Mesh(fg, fm); f.rotation.set(0, Math.PI / 2 + toe, 0); f.position.set(x, -BOARD.T * 0.6, z - 0.05); g.add(f);
  }
  return g;
}
