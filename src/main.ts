// Descent platform starter: renderer, fixed-step loop, input, greybox flight, spectrum events, quality tiers.
// Placeholder art. Astra replaces scene content, keeps the architecture (see docs/MASTER-PROMPT.md).
// Composition (Michael, 2026-12-14): start on a summit, look down an enormous mountain; the lake is a tiny shining speck
// high in the frame that swells slowly; the sun stays modest beside it until the very end.
import * as THREE from 'three/webgpu';
import { Spectrum } from './spectrum';
import { Bus } from './core/events';
import { createLoop } from './core/loop';
import { createInput } from './core/input';
import { createHud } from './core/hud';
import { TIERS, pickTier, adapt, type Tier } from './core/quality';
import { newFlight, stepFlight, speedOf } from './flight';
import { sunAt } from './sun';
import { createBeing } from './being';
import { stepCarve, tryLand, jump, attach } from './carve';
import { heightAt, colorAt, VALLEY_Z, LAKE_R, GORGE_Z } from './terrain';

let tier: Tier = pickTier();
const renderer = new THREE.WebGPURenderer({ antialias: true });
renderer.setPixelRatio(Math.min(window.devicePixelRatio, TIERS[tier].pixelRatio));
renderer.setSize(window.innerWidth, window.innerHeight);
document.body.appendChild(renderer.domElement);

const SKY = 0xb9c4cc;
const scene = new THREE.Scene();
scene.background = new THREE.Color(SKY);
scene.fog = new THREE.FogExp2(SKY, 0.00011); // depth layers: far ranges fade to haze
const camera = new THREE.PerspectiveCamera(55, window.innerWidth / window.innerHeight, 1, 60000);

// Terrain: one big displaced grid with vertex colours (snow, rock, forest, valley floor).
{
  const W = 14000, L = 22000, nx = 150, nz = 300;
  const g = new THREE.PlaneGeometry(W, L, nx, nz);
  g.rotateX(-Math.PI / 2);
  const pos = g.attributes.position as THREE.BufferAttribute;
  const col = new Float32Array(pos.count * 3);
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i), z = pos.getZ(i) - 8500; // grid spans z +2500 to -19500
    const h = heightAt(x, z);
    pos.setXYZ(i, x, h, z);
    const c = colorAt(h);
    col.set(c, i * 3);
  }
  g.setAttribute('color', new THREE.BufferAttribute(col, 3));
  g.computeVertexNormals();
  scene.add(new THREE.Mesh(g, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 1, flatShading: false })));
}

// Forest: instanced cones on the forest band (greybox stand-ins for the giant trees).
{
  const count = tier === 'low' ? 3500 : 7000;
  const geo = new THREE.ConeGeometry(14, 90, 5);
  geo.translate(0, 45, 0);
  const mesh = new THREE.InstancedMesh(geo, new THREE.MeshStandardMaterial({ color: 0x14261a, roughness: 1 }), count);
  const m = new THREE.Matrix4(), q = new THREE.Quaternion(), s = new THREE.Vector3(), p = new THREE.Vector3();
  let n = 0, seed = 1;
  const rnd = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };
  for (let tries = 0; tries < count * 12 && n < count; tries++) {
    const x = (rnd() - 0.5) * 6000, z = -300 - rnd() * 14000;
    const h = heightAt(x, z);
    if (h < 120 || h > 1500) continue;
    const k = 0.7 + rnd() * 1.8;
    p.set(x, h, z); s.set(k, k * (0.8 + rnd() * 1.2), k);
    m.compose(p, q, s);
    mesh.setMatrixAt(n++, m);
  }
  mesh.count = n;
  scene.add(mesh);
}
scene.add(new THREE.HemisphereLight(0xdfe9f0, 0x3b3a2c, 1.1));
const dir = new THREE.DirectionalLight(0xfff0d8, 1.6);
dir.position.set(-0.3, 0.6, -1).multiplyScalar(1000); // light comes from the valley side
scene.add(dir);

const spectrum = new Spectrum();
const being = createBeing(scene);

// Lake: a bright disc plus a soft additive glow so it always shines, even as a speck.
const lakeY = 3;
const lake = new THREE.Mesh(
  new THREE.CircleGeometry(LAKE_R, 48),
  new THREE.MeshBasicMaterial({ color: 0xffe2b0, fog: false }),
);
lake.rotation.x = -Math.PI / 2;
lake.position.set(0, lakeY, VALLEY_Z);
scene.add(lake);

function glowTexture(): THREE.CanvasTexture {
  const c = document.createElement('canvas'); c.width = c.height = 128;
  const x = c.getContext('2d')!;
  const g = x.createRadialGradient(64, 64, 0, 64, 64, 64);
  g.addColorStop(0, 'rgba(255,236,190,1)'); g.addColorStop(0.25, 'rgba(255,220,160,0.45)'); g.addColorStop(1, 'rgba(255,220,160,0)');
  x.fillStyle = g; x.fillRect(0, 0, 128, 128);
  return new THREE.CanvasTexture(c);
}
const glow = new THREE.Sprite(new THREE.SpriteMaterial({
  map: glowTexture(), blending: THREE.AdditiveBlending, depthWrite: false, fog: false, transparent: true,
}));
glow.position.set(0, lakeY + 40, VALLEY_Z);
glow.scale.setScalar(1800);
scene.add(glow);

// Sun: sits in the gorge beyond the lake. Apparent size is tied to the lake's, so it stays big next to it but modest overall.
const sunDisc = new THREE.Mesh(
  new THREE.CircleGeometry(1, 48),
  new THREE.MeshBasicMaterial({ color: 0xfff4d0, fog: false }),
);
sunDisc.position.set(0, 170, GORGE_Z);
scene.add(sunDisc);

// River: thin bright ribbon from the lake out through the gorge to the sea.
const river = new THREE.Mesh(
  new THREE.PlaneGeometry(14, 6000),
  new THREE.MeshBasicMaterial({ color: 0xffd9a0, fog: false }),
);
river.rotation.x = -Math.PI / 2;
river.position.set(0, lakeY, VALLEY_Z - 3500);
scene.add(river);

const bus = new Bus();
bus.on('spectrum', (e) => spectrum.trigger(e));

const flight = newFlight();
flight.x = 0; flight.z = 0; flight.vx = 0; flight.vy = 0; flight.vz = -14; // on the summit, pushing off
attach(flight, heightAt);
const read = createInput();
let prevPitchIn = 0, prevFlare = false;

function step(dt: number) {
  const c = read();
  if (flight.grounded) {
    if (c.flare && !prevFlare) jump(flight);          // press to hop off the surface
    else stepCarve(flight, c.roll, false, dt, heightAt);
  }
  if (!flight.grounded) {
    stepFlight(flight, -c.pitch, c.roll, c.flare, dt);
    tryLand(flight, heightAt);
    const rock = heightAt(flight.x, flight.z) + 8;     // never pass through terrain
    if (flight.y < rock) flight.y = rock;
  }
  prevFlare = c.flare;
  if (c.flare) bus.emit('spectrum', 'updraft');
  else if (c.pitch < -0.5 && prevPitchIn >= -0.5) bus.emit('spectrum', 'dive');
  else if (Math.abs(c.pitch) < 0.2 && Math.abs(c.roll) < 0.2) bus.emit('spectrum', 'rest');
  prevPitchIn = c.pitch;
  spectrum.update(dt);
}

let backend = '?';
let progress = 0;
const hud = createHud(() => `${backend} ${tier} ${flight.grounded ? 'carve' : 'air'} spd ${Math.round(speedOf(flight))} alt ${Math.round(flight.y)} p ${progress.toFixed(2)}`);
let frames = 0, acc = 0, lastT = performance.now();
const tmp = new THREE.Vector3();
let prevRender = performance.now();
function render() {
  const nowR = performance.now(); const rdt = Math.min(0.05, (nowR - prevRender) / 1000); prevRender = nowR;
  // Progress p is distance toward the lake, not altitude: the reveal is slow and steady.
  progress = Math.min(1, Math.max(0, -flight.z / -VALLEY_Z));
  const sun = sunAt(progress);
  const dLake = Math.hypot(flight.x, flight.z - VALLEY_Z, flight.y - lakeY);
  const lakeAng = 2 * Math.atan(LAKE_R / Math.max(dLake, 1));            // radians
  const sunAng = Math.min(14 * Math.PI / 180, Math.max(3.5 * Math.PI / 180, 1.5 * lakeAng));
  const dSun = Math.hypot(flight.x, flight.z - GORGE_Z, flight.y - sunDisc.position.y);
  sunDisc.scale.setScalar(Math.tan(sunAng / 2) * dSun);
  sunDisc.lookAt(camera.position);
  (sunDisc.material as THREE.MeshBasicMaterial).color.setRGB(...sun.color);
  (lake.material as THREE.MeshBasicMaterial).color.setRGB(...sun.color);
  glow.material.color.setRGB(...sun.color);
  glow.scale.setScalar(1800 + 3000 * progress);

  being.update({ x: flight.x, y: flight.y, z: flight.z, yaw: flight.yaw, pitch: flight.pitch, roll: flight.roll,
    grounded: flight.grounded, speed: speedOf(flight) }, rdt, spectrum.toRGB());

  // Camera: behind and above, pitched down so the lake sits in the upper part of the frame.
  const back = 30, up = 16;
  camera.position.set(flight.x + Math.sin(flight.yaw) * back, flight.y + up, flight.z + Math.cos(flight.yaw) * back);
  const toLake = Math.atan2(lakeY - flight.y, Math.hypot(flight.x, flight.z - VALLEY_Z)); // negative when lake is below
  const camPitch = Math.max(-0.75, Math.min(0.12, toLake - 0.3));
  tmp.set(-Math.sin(flight.yaw) * Math.cos(camPitch), Math.sin(camPitch), -Math.cos(flight.yaw) * Math.cos(camPitch));
  camera.lookAt(camera.position.x + tmp.x * 100, camera.position.y + tmp.y * 100, camera.position.z + tmp.z * 100);
  renderer.render(scene, camera);
  hud();

  const now = performance.now();
  acc += now - lastT; lastT = now; frames++;
  if (acc > 1000) {
    const next = adapt(tier, acc / frames);
    if (next) { tier = next; renderer.setPixelRatio(Math.min(window.devicePixelRatio, TIERS[tier].pixelRatio)); }
    acc = 0; frames = 0;
  }
  (window as unknown as { __descent: object }).__descent = { speed: speedOf(flight), y: flight.y, tier };
}

addEventListener('resize', () => {
  camera.aspect = innerWidth / innerHeight;
  camera.updateProjectionMatrix();
  renderer.setSize(innerWidth, innerHeight);
});

await renderer.init();
backend = (renderer.backend as unknown as { isWebGPUBackend?: boolean }).isWebGPUBackend ? 'WebGPU' : 'WebGL2';
const tick = createLoop(step, render);
renderer.setAnimationLoop(tick);
