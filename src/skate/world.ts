// The world: nothing but endless flat, smooth concrete. A faint grid (1 m lines, a stronger line every 5 m) so speed and turns read,
// a plain sky, fog to soften the horizon, a sun that follows the rider so the shadow is always crisp.
import * as THREE from 'three/webgpu';

export function createWorld(scene: THREE.Scene, shadows: boolean) {
  const SKY = 0xcfd6dc;
  scene.background = new THREE.Color(SKY);
  scene.fog = new THREE.Fog(SKY, 40, 220);

  const tex = (() => {
    const c = document.createElement('canvas'); c.width = c.height = 512;
    const g = c.getContext('2d')!;
    g.fillStyle = '#8d8f90'; g.fillRect(0, 0, 512, 512);
    // concrete speckle
    for (let i = 0; i < 9000; i++) {
      const v = 128 + Math.floor((Math.random() - 0.5) * 34);
      g.fillStyle = `rgb(${v},${v + 1},${v + 2})`; g.fillRect(Math.random() * 512, Math.random() * 512, 1.5, 1.5);
    }
    // one texture tile = 5 m: thin lines each metre, a thicker one at the tile edge
    g.strokeStyle = 'rgba(255,255,255,0.10)'; g.lineWidth = 2;
    for (let k = 1; k < 5; k++) { const p = k * 512 / 5; g.beginPath(); g.moveTo(p, 0); g.lineTo(p, 512); g.moveTo(0, p); g.lineTo(512, p); g.stroke(); }
    g.strokeStyle = 'rgba(30,30,30,0.35)'; g.lineWidth = 4; g.strokeRect(0, 0, 512, 512);
    const t = new THREE.CanvasTexture(c);
    t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 8; t.colorSpace = THREE.SRGBColorSpace;
    return t;
  })();
  const SIZE = 1000;
  tex.repeat.set(SIZE / 5, SIZE / 5);
  const ground = new THREE.Mesh(new THREE.PlaneGeometry(SIZE, SIZE), new THREE.MeshStandardMaterial({ map: tex, roughness: 0.92 }));
  ground.rotation.x = -Math.PI / 2; ground.receiveShadow = true; scene.add(ground);

  scene.add(new THREE.HemisphereLight(0xeef3f8, 0x6d6a64, 1.4));
  const sun = new THREE.DirectionalLight(0xfff4e2, 2.6);
  const SUN = new THREE.Vector3(-0.45, 1, 0.35).normalize();
  sun.castShadow = shadows;
  sun.shadow.mapSize.set(2048, 2048);
  const S = 6; Object.assign(sun.shadow.camera, { left: -S, right: S, top: S, bottom: -S, near: 0.5, far: 40 });
  sun.shadow.bias = -0.0004; sun.shadow.normalBias = 0.02;
  scene.add(sun, sun.target);

  return {
    /** Keep the endless floor and the sun's shadow box under the rider (the floor moves in whole 5 m tiles so the grid never slides). */
    follow(x: number, z: number) {
      ground.position.set(Math.round(x / 5) * 5, 0, Math.round(z / 5) * 5);
      sun.target.position.set(x, 0, z); sun.position.set(x + SUN.x * 20, SUN.y * 20, z + SUN.z * 20);
    },
  };
}
