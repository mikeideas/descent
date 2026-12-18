// Ambient drifting motes around the camera: embers on the ridge, dust in the canyons, pollen on the steppe, fireflies in the pines, petals in the blossom. They give depth and speed cues.
import * as THREE from 'three/webgpu';
const N = 260, BX = 70, BY = 35;
export function createMotes(scene: THREE.Scene) {
  const mat = new THREE.MeshBasicMaterial({ color: 0xffa060, transparent: true, opacity: 0.85, blending: THREE.AdditiveBlending, depthWrite: false, fog: false });
  const mesh = new THREE.InstancedMesh(new THREE.IcosahedronGeometry(0.11, 0), mat, N);
  mesh.frustumCulled = false; scene.add(mesh);
  const P = new Float32Array(N * 4); let sd = 3; const r = () => { sd = (sd * 16807) % 2147483647; return sd / 2147483647; };
  for (let i = 0; i < N; i++) { P[i * 4] = r() * BX * 2; P[i * 4 + 1] = r() * BY * 2; P[i * 4 + 2] = r() * BX * 2; P[i * 4 + 3] = r() * 6.28; }
  const m = new THREE.Matrix4(), q = new THREE.Quaternion(), s = new THREE.Vector3(), p = new THREE.Vector3(); let t = 0;
  const wrap = (v: number, c: number, size: number) => ((((v - c) % (2 * size)) + 2 * size + size) % (2 * size)) - size;
  return {
    update(dt: number, cam: THREE.Vector3, tint: [number, number, number], prog: number) {
      t += dt;
      const rise = prog < 0.17 ? 2.2 : prog > 0.62 && prog < 0.8 ? 0.2 : prog > 0.8 ? -0.8 : 0.4; // embers rise, petals fall
      mat.color.setRGB(Math.min(1, tint[0] * 0.5 + 0.55), Math.min(1, tint[1] * 0.5 + 0.4), Math.min(1, tint[2] * 0.5 + 0.25));
      for (let i = 0; i < N; i++) {
        const ph = P[i * 4 + 3];
        P[i * 4 + 1] += rise * dt * (0.6 + (i % 5) * 0.2);
        const x = P[i * 4] + Math.sin(t * 0.6 + ph) * 1.5, y = P[i * 4 + 1], z = P[i * 4 + 2] + Math.cos(t * 0.5 + ph) * 1.5;
        p.set(cam.x + wrap(x, cam.x, BX), cam.y + wrap(y, cam.y, BY), cam.z + wrap(z, cam.z, BX));
        s.setScalar(0.7 + 0.5 * Math.sin(t * 3 + ph)); m.compose(p, q, s); mesh.setMatrixAt(i, m);
      }
      mesh.instanceMatrix.needsUpdate = true;
    },
  };
}
