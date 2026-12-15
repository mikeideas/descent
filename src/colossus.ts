// One colossus: a vast, hooded, slow figure standing on the mountainside, off the descent line. It never moves toward you.
// It breathes, and its head turns slowly to follow the rider. Built from a few primitives so it costs almost nothing.
import * as THREE from 'three/webgpu';

export interface Colossus { group: THREE.Group; update(t: number, rx: number, ry: number, rz: number): void; }

export function createColossus(x: number, groundY: number, z: number, height = 900): Colossus {
  const u = height / 10; // one unit = a tenth of the figure's height
  const stone = new THREE.MeshStandardMaterial({ color: 0x2e3340, roughness: 1, flatShading: true });
  const cloth = new THREE.MeshStandardMaterial({ color: 0x3b3550, roughness: 1, flatShading: true });
  const glow = new THREE.MeshBasicMaterial({ color: 0xffe2b0, fog: false });
  const group = new THREE.Group();
  group.position.set(x, groundY, z);

  // Legs, robe and torso: a tall tapering cloak.
  const robe = new THREE.Mesh(new THREE.ConeGeometry(2.4 * u, 7.2 * u, 7, 1, true), cloth);
  robe.position.y = 3.6 * u; group.add(robe);
  const torso = new THREE.Mesh(new THREE.CylinderGeometry(1.0 * u, 1.7 * u, 2.2 * u, 7), stone);
  torso.position.y = 7.4 * u; group.add(torso);
  // Shoulders and arms hanging down.
  const shoulders = new THREE.Mesh(new THREE.BoxGeometry(4.2 * u, 0.7 * u, 1.5 * u), stone);
  shoulders.position.y = 8.4 * u; group.add(shoulders);
  const armL = new THREE.Mesh(new THREE.CylinderGeometry(0.4 * u, 0.28 * u, 5.2 * u, 6), stone);
  const armR = armL.clone();
  armL.position.set(-2.2 * u, 6.0 * u, 0); armR.position.set(2.2 * u, 6.0 * u, 0);
  group.add(armL, armR);

  // Head: pivots on the neck so it can follow the rider. A hood with a small warm light inside.
  const head = new THREE.Group(); head.position.y = 9.0 * u; group.add(head);
  const hood = new THREE.Mesh(new THREE.ConeGeometry(0.95 * u, 1.9 * u, 6), cloth);
  hood.position.y = 0.7 * u; head.add(hood);
  const eye = new THREE.Mesh(new THREE.SphereGeometry(0.1 * u, 8, 6), glow);
  eye.position.set(0, 0.35 * u, -0.7 * u); head.add(eye);

  return {
    group,
    update(t, rx, ry, rz) {
      const breath = Math.sin(t * 0.35) * 0.012;
      torso.scale.set(1 + breath, 1 + breath * 0.5, 1 + breath);
      armL.rotation.z = 0.05 + Math.sin(t * 0.21) * 0.03; armR.rotation.z = -0.05 - Math.sin(t * 0.23) * 0.03;
      // Turn the head toward the rider, slowly, never fully: it is aware, not hunting.
      const want = Math.atan2(rx - group.position.x, rz - group.position.z) + Math.PI;
      const cur = head.rotation.y;
      let d = Math.atan2(Math.sin(want - cur), Math.cos(want - cur));
      d = Math.max(-1.2, Math.min(1.2, d));
      head.rotation.y = cur + d * 0.004;
      head.rotation.x = Math.sin(t * 0.17) * 0.04;
      void ry;
    },
  };
}
