// Descent platform starter: renderer, fixed-step loop, input, greybox flight, spectrum events, quality tiers.
// Placeholder art. Astra replaces scene content, keeps the architecture (see docs/MASTER-PROMPT.md).
// Composition (Michael, 2026-12-14): start on a summit, look down an enormous mountain; the lake is a tiny shining speck
// high in the frame that swells slowly; the sun stays modest beside it until the very end.
import * as THREE from 'three/webgpu';
import { vertexColor, positionWorld, mx_noise_float } from 'three/tsl';
import { Spectrum } from './spectrum';
import { Bus } from './core/events';
import { createLoop } from './core/loop';
import { createInput } from './core/input';
import { createMenu } from './core/menu';
import { settings } from './core/settings';
import { createHud } from './core/hud';
import { TIERS, pickTier, adapt, type Tier } from './core/quality';
import { newFlight, stepFlight, speedOf, MAX_SPEED } from './flight';
import { sunAt } from './sun';
import { createBeing } from './being';
import { createColossus } from './colossus';
import { stepCarve, tryLand, jump, attach, fallAssist, RIDE_HEIGHT } from './carve';
import { biomeAt, progressAt, biomeIndex, type RGB } from './biomes';
import { createGame, createOrbs } from './game';
import { createMotes } from './motes';
import { newTricks, stepTricks, startAir, leanInput, stanceSticks, trickName, trickPoints, type TrickInput } from './tricks';
import { makeRails, nearRail, grindName, SNAP, type Rail } from './rails';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { makeBoard } from './board';
import { terrainMaterial, rockMaterial, groundColour, createGroundTiles, boulderGeometry, spireGeometry, coniferGeometry, coniferMaterial, createWaveLips, lipPoint, LIP_END } from './ground';
import { uniform, pass, uv, vec2, float } from 'three/tsl';
import { stepFoot, newFoot, FOOT, JOG, SPRINT } from './foot';
import { sectionAt, WAVE_IN, WAVE_X } from './terrain';
import { FLAT, heightAt, baseHeightAt, grain, VALLEY_Z, LAKE_R, GORGE_Z, RAMP_FIRST, RAMP_SPACING, RAMP_COUNT, RAMP_H, RAMP_RUN, rampX, rampZ, pathX } from './terrain';

let tier: Tier = (/tier=(low|medium|high)/.exec(location.hash)?.[1] as Tier | undefined) ?? pickTier(); // #tier=low forces a tier (testing)
const renderer = new THREE.WebGPURenderer({ antialias: true });
renderer.setPixelRatio(Math.min(window.devicePixelRatio, TIERS[tier].pixelRatio));
renderer.setSize(window.innerWidth, window.innerHeight);
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.05;
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
document.body.appendChild(renderer.domElement);

const SKY = 0xe58a5c;
const scene = new THREE.Scene();
scene.background = new THREE.Color(SKY);
scene.fog = new THREE.FogExp2(SKY, 0.00011); // depth layers: far ranges fade to haze
const camera = new THREE.PerspectiveCamera(55, window.innerWidth / window.innerHeight, 1, 60000);
// Filmer lens (the skate-video look, after Session's mini-DV camera): mild barrel distortion and a vignette in one cheap pass.
// The centre is magnified a touch and the edges bow out; corners map to corners, so nothing is cropped away.
const post = new THREE.PostProcessing(renderer);
const lensAspect = uniform(window.innerWidth / window.innerHeight);
{
  const K = tier === 'low' ? 0.12 : 0.18;
  const scenePass = pass(scene, camera);
  const p = uv().sub(0.5);
  const r2 = p.x.mul(lensAspect).mul(p.x.mul(lensAspect)).add(p.y.mul(p.y)).div(lensAspect.mul(lensAspect).add(1).mul(0.25));   // 0 centre, 1 corner
  const duv = vec2(0.5, 0.5).add(p.mul(float(1).add(r2.mul(K))).div(1 + K));
  const vignette = float(1).sub(r2.pow(1.5).mul(0.38));
  post.outputNode = (scenePass.getTextureNode() as unknown as THREE.TextureNode).uv(duv).mul(vignette);   // (the types miss TextureNode.uv)
}

// Terrain: a coarse displaced grid out to the far ranges, plus streamed fine tiles around the rider (src/ground.ts).
// Both share one PBR material: biome colour from vertex colours, photo-scanned ground and cliff detail, normal detail.
const camU = uniform(new THREE.Vector3());
const tiles = createGroundTiles(scene, terrainMaterial({ vertexColors: true, lite: tier === 'low' }),
  { tile: 120, seg: tier === 'low' ? 32 : 48, radius: tier === 'low' ? 4 : 5, shadows: true });   // 2.5 to 3.75 unit grid: moguls stay round
createWaveLips(scene, terrainMaterial({ vertexColors: true, sand: true, lite: tier === 'low' }), tier !== 'low');
{
  const W = 9000, L = 22000, nx = tier === 'low' ? 200 : 280, nz = tier === 'low' ? 380 : 480;
  const g = new THREE.PlaneGeometry(W, L, nx, nz);
  g.rotateX(-Math.PI / 2);
  const pos = g.attributes.position as THREE.BufferAttribute;
  const col = new Float32Array(pos.count * 3);
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i), z = pos.getZ(i) - 8500; // grid spans z +2500 to -19500
    const h = baseHeightAt(x, z);
    pos.setXYZ(i, x, h, z);
    const sl = Math.hypot(baseHeightAt(x + 45, z) - baseHeightAt(x - 45, z), baseHeightAt(x, z + 45) - baseHeightAt(x, z - 45)) / 90;
    groundColour(x, z, h, sl, col, i * 3);
  }
  g.setAttribute('color', new THREE.BufferAttribute(col, 3));
  g.computeVertexNormals();
  const far = new THREE.Mesh(g, terrainMaterial({ vertexColors: true, lite: tier === 'low', farDrop: { cam: camU, r: tiles.reach * 0.92 } }));
  far.frustumCulled = false; // the vertex shader moves it
  scene.add(far);
}

// Trees: instanced cones, density, size and colour set by the region (pines, dry scrub, red-rock shrubs, blossom trees).
{
  const count = tier === 'low' ? 3500 : 7000;
  const mesh = new THREE.InstancedMesh(coniferGeometry(), coniferMaterial(), count);
  const m = new THREE.Matrix4(), q = new THREE.Quaternion(), s = new THREE.Vector3(), p = new THREE.Vector3(), cc = new THREE.Color();
  let n = 0, seed = 1;
  const rnd = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };
  for (let tries = 0; tries < count * 14 && n < count; tries++) {
    const z = -300 - rnd() * 14000, x = pathX(z) + (rnd() - 0.5) * 5200;
    const h = heightAt(x, z), bm = biomeAt(progressAt(z));
    if (h < 40 || h > 6600) continue;
    if (Math.abs(x - pathX(z)) < 70) continue;          // the riding line stays open: no trunks to clip through
    if (rnd() > bm.trees) continue;
    const k = (0.7 + rnd() * 1.8) * bm.treeScale;
    p.set(x, h - 1, z); s.set(k, k * (0.8 + rnd() * 1.2), k);
    q.setFromAxisAngle(THREE.Object3D.DEFAULT_UP, rnd() * 6.28);
    m.compose(p, q, s);
    mesh.setMatrixAt(n, m);
    const v = 0.8 + rnd() * 0.45; cc.setRGB(bm.tree[0] * v, bm.tree[1] * v, bm.tree[2] * v); mesh.setColorAt(n, cc); n++;
  }
  mesh.count = n;
  scene.add(mesh);
}
// Obstacles for collision: [x, y, z, radius, kind(0 boulder sphere, 1 spire column), top] in a coarse grid.
const OB_CELL = 160;
const obGrid = new Map<number, number[][]>();
const obKey = (ix: number, iz: number) => (ix + 1000) * 4096 + (iz + 1000);
function addObstacle(o: number[]) {
  const ix = Math.floor(o[0] / OB_CELL), iz = Math.floor(o[2] / OB_CELL), key = obKey(ix, iz);
  const cell = obGrid.get(key); if (cell) cell.push(o); else obGrid.set(key, [o]);
}
// Boulders and rock spires: near-field markers so speed and slope can be read against something, all the way down.
{
  const rockMat = rockMaterial(), rcol = new THREE.Color();
  const tint = (mesh: THREE.InstancedMesh, i: number, z: number) => { const bm = biomeAt(progressAt(z)), v = 0.85 + Math.random() * 0.4; rcol.setRGB(Math.min(1, bm.rock[0] * 1.5 * v + 0.12), Math.min(1, bm.rock[1] * 1.5 * v + 0.12), Math.min(1, bm.rock[2] * 1.5 * v + 0.12)); mesh.setColorAt(i, rcol); };
  const boulder = new THREE.InstancedMesh(boulderGeometry(tier === 'high' ? 3 : tier === 'medium' ? 2 : 1), rockMat, tier === 'low' ? 600 : 1300);
  const spire = new THREE.InstancedMesh(spireGeometry(tier === 'low' ? 1 : 2), rockMat, tier === 'low' ? 90 : 180);
  boulder.receiveShadow = spire.receiveShadow = true; boulder.castShadow = spire.castShadow = tier === 'high';
  const m = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(), sc = new THREE.Vector3(), p = new THREE.Vector3();
  let nb = 0, ns = 0, seed = 7;
  const rnd = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };
  for (let tries = 0; tries < 40000 && (nb < boulder.count || ns < spire.count); tries++) {
    const z = -400 - rnd() * 13480; // keep the start clear: a boulder on the centre line stopped the rider at spawn
    let off = (rnd() - 0.5) * 2 * (50 + 900 * rnd() * rnd()); // dense in the channel, thinner up the walls
    if (Math.abs(off) < 90) off = (off < 0 ? -1 : 1) * (90 + rnd() * 60);  // the channel floor itself stays a clear line: the rocks frame it
    const x = pathX(z) + off;
    const h = heightAt(x, z);
    if (rnd() < 0.8 && nb < boulder.count) {
      const k = 3 + rnd() * rnd() * 24;
      e.set(rnd() * 3, rnd() * 6, rnd() * 3); q.setFromEuler(e);
      p.set(x, h + k * 0.3, z); sc.set(k, k * (0.6 + rnd() * 0.5), k * (0.8 + rnd() * 0.5));
      m.compose(p, q, sc); tint(boulder, nb, z); boulder.setMatrixAt(nb++, m);
      addObstacle([x, h + k * 0.3, z, k * 0.95, 0, 0]);
    } else if (ns < spire.count) {
      const k = 6 + rnd() * rnd() * 45;
      q.setFromAxisAngle(THREE.Object3D.DEFAULT_UP, ns * 2.399); p.set(x, h - 1.3 * k, z); sc.set(k * 0.35, k, k * 0.35); // base sunk into the slope, top at h + 3.7k (collision)
      m.compose(p, q, sc); tint(spire, ns, z); spire.setMatrixAt(ns++, m);
      addObstacle([x, h, z, k * 0.33, 1, h + k * 3.7]);
    }
  }
  boulder.count = nb; spire.count = ns;
  scene.add(boulder, spire);
}
const hemi = new THREE.HemisphereLight(0xdfe9f0, 0x4a4030, 1.1);
scene.add(hemi);
// Sun light from the valley side. Its shadow box follows the rider (soft PCF shadows: rider, suit, board, near rocks).
const SUN_DIR = new THREE.Vector3(-0.3, 0.6, -1).normalize();
const dir = new THREE.DirectionalLight(0xfff0d8, 2.4);
dir.castShadow = true;
dir.shadow.mapSize.setScalar(tier === 'low' ? 1024 : 2048);
{ const c = dir.shadow.camera; c.left = c.bottom = -36; c.right = c.top = 36; c.near = 1; c.far = 900; }
dir.shadow.bias = -0.0004; dir.shadow.normalBias = 0.6; dir.shadow.radius = 3;
scene.add(dir, dir.target);

const spectrum = new Spectrum();
const being = createBeing(scene, { strands: tier === 'low' ? 2400 : tier === 'medium' ? 4000 : 6000, shadows: true });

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
function sunTexture(): THREE.CanvasTexture {
  // A banded disc: the lower half is cut by thin dark slits that widen downward, like light through the gorge haze.
  const S = 256, c = document.createElement('canvas'); c.width = c.height = S;
  const x = c.getContext('2d')!;
  x.fillStyle = '#fff'; x.beginPath(); x.arc(S / 2, S / 2, S / 2 - 1, 0, Math.PI * 2); x.fill();
  x.globalCompositeOperation = 'destination-out';
  for (let i = 0; i < 7; i++) { const y = S * (0.56 + i * 0.062), h = 1.5 + i * 1.6; x.fillRect(0, y, S, h); }
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
}
const sunDisc = new THREE.Mesh(
  new THREE.PlaneGeometry(2, 2),
  new THREE.MeshBasicMaterial({ color: 0xfff4d0, map: sunTexture(), alphaTest: 0.5, fog: false, depthTest: false, depthWrite: false }),
);
sunDisc.renderOrder = -10; // drawn first, so cliffs and ridges cut it cleanly instead of z-fighting it
sunDisc.frustumCulled = false;
sunDisc.position.set(0, 900, GORGE_Z - 2500);
scene.add(sunDisc);


// Sky dome: vertex colours repainted as the regions change (zenith, horizon haze, and a warm wash toward the gorge where the sun sets).
const skyDome = (() => {
  const g = new THREE.SphereGeometry(30000, 32, 20);
  const pos = g.attributes.position as THREE.BufferAttribute, col = new Float32Array(pos.count * 3);
  g.setAttribute('color', new THREE.BufferAttribute(col, 3));
  const d = new THREE.Mesh(g, new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.BackSide, fog: false, depthWrite: false }));
  d.renderOrder = -20; d.frustumCulled = false;
  (d.userData as { paint: (top: RGB, hor: RGB, warm: RGB) => void }).paint = (top, hor, warm) => {
    const below = [hor[0] * 0.85, hor[1] * 0.87, hor[2] * 0.88];
    for (let i = 0; i < pos.count; i++) {
      const x = pos.getX(i), y = pos.getY(i), z = pos.getZ(i), r = Math.hypot(x, y, z), ny = y / r;
      const up = Math.pow(Math.max(0, ny), 0.55), dn = Math.min(1, Math.max(0, -ny) * 2);
      const w = Math.pow(Math.max(0, -z / r), 5) * Math.max(0, 1 - Math.abs(ny - 0.04) * 2.2) * 0.65;
      for (let k = 0; k < 3; k++) { let c = hor[k] + (top[k] - hor[k]) * up; c += (below[k] - c) * dn; c += (warm[k] - c) * w; col[i * 3 + k] = c; }
    }
    (g.attributes.color as THREE.BufferAttribute).needsUpdate = true;
  };
  (d.userData as { paint: (a: RGB, b: RGB, c: RGB) => void }).paint([0.34, 0.46, 0.62], [0.73, 0.77, 0.8], [1.0, 0.78, 0.58]);
  return d;
})();
scene.add(skyDome);

// Cairns: small stacked-stone markers beside the descent line. They give scale and a quiet trail to follow, down the whole range.
{
  const stoneMat = rockMaterial();
  const geo = boulderGeometry(tier === 'low' ? 1 : 2);
  const N = 60, mesh = new THREE.InstancedMesh(geo, stoneMat, N * 3);
  const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(), s3 = new THREE.Vector3(), p3 = new THREE.Vector3();
  let sd = 11; const r = () => { sd = (sd * 16807) % 2147483647; return sd / 2147483647; };
  let n = 0;
  for (let i = 0; i < N; i++) {
    const z = -300 - (i / N) * 13000 - r() * 60;
    const side = i % 2 ? 1 : -1, x = pathX(z) + side * (14 + r() * 24);
    const base = heightAt(x, z);
    let y = base;
    for (let k = 0; k < 3; k++) {
      const rad = (2.4 - k * 0.65) * (0.9 + r() * 0.3);
      e.set(r() * 3, r() * 6, r() * 3); q.setFromEuler(e);
      p3.set(x + (r() - 0.5) * 0.5, y + rad * 0.55, z + (r() - 0.5) * 0.5); s3.set(rad * 1.15, rad * 0.7, rad);
      m4.compose(p3, q, s3); mesh.setMatrixAt(n++, m4); y += rad * 1.1;
    }
    addObstacle([x, base + 3, z, 2.6, 0, 0]);
  }
  mesh.count = n; scene.add(mesh);
}


// Rails and ledges (src/rails.ts): steel round rails on posts, and concrete ledges, laid along the line. Grind them by landing on them.
const rails = makeRails();
{
  const railParts: THREE.BufferGeometry[] = [], ledgeParts: THREE.BufferGeometry[] = [];
  const up = new THREE.Vector3(0, 1, 0), q = new THREE.Quaternion(), m = new THREE.Matrix4(), dirV = new THREE.Vector3();
  for (const r of rails) {
    dirV.set(r.dx, r.dy, r.dz);
    const mid = new THREE.Vector3((r.ax + r.bx) / 2, (r.ay + r.by) / 2, (r.az + r.bz) / 2);
    if (r.ledge) {
      const g = new THREE.BoxGeometry(1.7, 3, r.len); g.translate(0, -1.5, 0);   // top face on the grind line, sinking into the ground
      q.setFromUnitVectors(new THREE.Vector3(0, 0, 1), dirV); m.compose(mid, q, new THREE.Vector3(1, 1, 1)); g.applyMatrix4(m); ledgeParts.push(g);
    } else {
      const g = new THREE.CylinderGeometry(0.13, 0.13, r.len, 10); q.setFromUnitVectors(up, dirV); m.compose(mid, q, new THREE.Vector3(1, 1, 1)); g.applyMatrix4(m); railParts.push(g);
      for (let s2 = 2; s2 < r.len - 1; s2 += 9) {
        const px = r.ax + r.dx * s2, pz = r.az + r.dz * s2, top = r.ay + r.dy * s2, gy = heightAt(px, pz);
        const post = new THREE.CylinderGeometry(0.09, 0.09, top - gy + 0.4, 8); post.translate(px, (top + gy - 0.4) / 2, pz); railParts.push(post);
      }
    }
  }
  const metal = new THREE.MeshStandardMaterial({ color: 0xb9bcc0, metalness: 0.9, roughness: 0.3 });
  if (railParts.length) { const rm = new THREE.Mesh(mergeGeometries(railParts), metal); rm.castShadow = rm.receiveShadow = true; scene.add(rm); }
  if (ledgeParts.length) { const lm = new THREE.Mesh(mergeGeometries(ledgeParts), new THREE.MeshStandardMaterial({ color: 0xa9a49a, roughness: 0.85 })); lm.castShadow = lm.receiveShadow = true; scene.add(lm); }
}
let grind: { r: Rail; s: number; dir: number; speed: number; t: number; name: string } | null = null;
/** Rails near z (rails run every 260 m from z = -700). */
const railsNear = (z: number) => rails.filter((r) => z <= r.az + 2 && z >= r.bz - 2);   // ~45 rails: a scan is cheap

// Light orbs: trails that follow the channel, and arcs over every kicker that reward staying airborne.
const orbPositions: [number, number, number][] = [];
{
  let sd = 5; const r = () => { sd = (sd * 16807) % 2147483647; return sd / 2147483647; };
  for (let sgi = 0; sgi < 80; sgi++) {
    const z0 = -250 - sgi * 170, amp = 7 + r() * 10, ph = r() * 6, off = (r() - 0.5) * 16;
    for (let k = 0; k < 10; k++) { const z = z0 - k * 9, x = pathX(z) + off + amp * Math.sin(k * 0.55 + ph); orbPositions.push([x, heightAt(x, z) + 2.6, z]); }
  }
  for (let i = 0; i < RAMP_COUNT; i++) {
    const zl = rampZ(i);
    for (let k = 1; k <= 8; k++) { const z = zl - k * 6.5, x = rampX(z); orbPositions.push([x, heightAt(x, z) + 3 + 7 * Math.sin(Math.PI * k / 9), z]); }
  }
}
const orbs = createOrbs(scene, orbPositions);
const game = createGame();
const nearSet = new Set<number[]>();
function nearMiss(f: typeof flight) {
  if (speedOf(f) < 24) return;
  const cx = Math.floor(f.x / OB_CELL), cz = Math.floor(f.z / OB_CELL);
  for (let ix = cx - 1; ix <= cx + 1; ix++) for (let iz = cz - 1; iz <= cz + 1; iz++) {
    const cell = obGrid.get(obKey(ix, iz)); if (!cell) continue;
    for (const o of cell) {
      let dx = f.x - o[0], dy = f.y - o[1], dz = f.z - o[2];
      if (o[4] === 1) { if (f.y > o[5] + 2 || f.y < o[1] - 2) continue; dy = 0; }
      const gap = Math.hypot(dx, dy, dz) - o[3] - RIDER_R;
      if (gap > 0.1 && gap < 3.2 && o[3] > 2.5 && !nearSet.has(o)) { nearSet.add(o); game.near(); }
      else if (gap > 20 && nearSet.has(o)) nearSet.delete(o);
    }
  }
}

// Kickers and gates: a ramp every ~170 m with a ring of light hanging just past its lip. Pop off the ramp, hold the button for wings, thread the ring for a speed kick.
const gatePos: { x: number; y: number; z: number; passed: boolean }[] = [];
{
  const NX = 24, NZ = 18, W = 46, L = 34; // patch grid per ramp
  const verts = RAMP_COUNT * (NX + 1) * (NZ + 1), pos = new Float32Array(verts * 3), col = new Float32Array(verts * 3);
  const idx: number[] = [];
  let vi = 0;
  for (let i = 0; i < RAMP_COUNT; i++) {
    const zc = rampZ(i), xc = rampX(zc), base = vi;
    for (let a2 = 0; a2 <= NZ; a2++) for (let b2 = 0; b2 <= NX; b2++) {
      const x = xc - W / 2 + (b2 / NX) * W, z = zc + L * 0.62 - (a2 / NZ) * L, u = z - zc;
      pos.set([x, heightAt(x, z) + 0.15, z], vi * 3);
      const lip = Math.max(0, 1 - Math.abs(u) / 2.2), edge = Math.min(1, Math.abs(x - xc) / 20);
      col.set([0.2 + 0.8 * lip - edge * 0.05, 0.18 + 0.62 * lip - edge * 0.04, 0.4 - 0.2 * lip - edge * 0.06], vi * 3); // deep indigo ramp, bright gold lip: reads against every region
      vi++;
    }
    for (let a2 = 0; a2 < NZ; a2++) for (let b2 = 0; b2 < NX; b2++) {
      const p0 = base + a2 * (NX + 1) + b2, p1 = p0 + 1, p2 = p0 + NX + 1, p3 = p2 + 1;
      idx.push(p0, p1, p2, p1, p3, p2);
    }
    const gz = zc - 15;
    gatePos.push({ x: rampX(gz), y: heightAt(rampX(gz), gz) + 6.5, z: gz, passed: false });
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('color', new THREE.BufferAttribute(col, 3));
  g.setIndex(idx); g.computeVertexNormals();
  scene.add(new THREE.Mesh(g, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.9, polygonOffsetFactor: -2, polygonOffsetUnits: -2, polygonOffset: true })));
}
const GATE_R = 8;
const gateMesh = new THREE.InstancedMesh(new THREE.TorusGeometry(GATE_R, 0.45, 8, 36),
  new THREE.MeshBasicMaterial({ color: 0xffe2b0, transparent: true, opacity: 0.9, blending: THREE.AdditiveBlending, depthWrite: false, fog: false }), RAMP_COUNT);
gateMesh.frustumCulled = false;
scene.add(gateMesh);
const gateM = new THREE.Matrix4(), gateQ = new THREE.Quaternion(), gateS = new THREE.Vector3(), gateP = new THREE.Vector3();
const gatePulse = new Float32Array(RAMP_COUNT); // 0 idle, >0 flaring out after being threaded
function updateGates(dt: number) {
  const gi = Math.round((RAMP_FIRST - 15 - flight.z) / RAMP_SPACING);
  if (gi >= 0 && gi < RAMP_COUNT) {
    const g = gatePos[gi];
    if (!g.passed && Math.abs(flight.z - g.z) < 4 && Math.hypot(flight.x - g.x, flight.y - g.y) < GATE_R + 1.5) {
      g.passed = true; gatePulse[gi] = 1;
      const s = Math.hypot(flight.vx, flight.vz), k = Math.min(1.15, (s + 9) / Math.max(s, 1));
      flight.vx *= k; flight.vz *= k;           // a kick of speed, not a stop
      bus.emit('spectrum', 'updraft'); game.gate();
    }
  }
  for (let i = 0; i < RAMP_COUNT; i++) {
    const g = gatePos[i], pulse = gatePulse[i];
    if (pulse > 0) gatePulse[i] = Math.max(0, pulse - dt * 1.4);
    const k = g.passed ? (pulse > 0 ? 1 + (1 - pulse) * 2.2 : 0) : 1 + Math.sin(performance.now() / 600 + i) * 0.04;
    gateS.setScalar(Math.max(k, 1e-4)); gateP.set(g.x, g.y, g.z);
    gateM.compose(gateP, gateQ, gateS); gateMesh.setMatrixAt(i, gateM);
  }
  gateMesh.instanceMatrix.needsUpdate = true;
}

// Dirt: clods flung off the back wheels (more on hard carves, thrown to the outside of the turn) and a dust plume that hangs behind.
// Both take the colour of the ground in the current region.
const SPRAY = tier === 'low' ? 140 : 240;
const clodGeo = new THREE.DodecahedronGeometry(0.085, 0);
const sprayMesh = new THREE.InstancedMesh(clodGeo, new THREE.MeshStandardMaterial({ color: 0x6b4a32, roughness: 1 }), SPRAY);
sprayMesh.frustumCulled = false; sprayMesh.count = SPRAY;
scene.add(sprayMesh);
const sprayP = new Float32Array(SPRAY * 7); // x y z vx vy vz life
{ const zero = new THREE.Matrix4().makeScale(0, 0, 0); for (let i = 0; i < SPRAY; i++) sprayMesh.setMatrixAt(i, zero); }
let sprayHead = 0;
const sprayM = new THREE.Matrix4(), sprayQ = new THREE.Quaternion(), sprayS = new THREE.Vector3(), sprayV = new THREE.Vector3(), sprayE = new THREE.Euler();
const DUST = tier === 'low' ? 12 : 20;
const dustTex = (() => {
  const c = document.createElement('canvas'); c.width = c.height = 64; const x = c.getContext('2d')!;
  const g = x.createRadialGradient(32, 32, 0, 32, 32, 32); g.addColorStop(0, 'rgba(255,255,255,0.9)'); g.addColorStop(0.5, 'rgba(255,255,255,0.35)'); g.addColorStop(1, 'rgba(255,255,255,0)');
  x.fillStyle = g; x.fillRect(0, 0, 64, 64); return new THREE.CanvasTexture(c);
})();
const dust3 = Array.from({ length: DUST }, () => {
  const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: dustTex, transparent: true, depthWrite: false, opacity: 0 }));
  sp.visible = false; scene.add(sp); return { sp, vx: 0, vy: 0, vz: 0, life: 0 };
});
let dustHead = 0, dustClock = 0;
const dirtCol = new THREE.Color(), dustCol = new THREE.Color();
function updateSpray(dt: number) {
  const sp = speedOf(flight), riding = !onFoot && flight.grounded;
  const bm = biomeAt(progress);
  dirtCol.setRGB(bm.ground[0] * 0.55, bm.ground[1] * 0.5, bm.ground[2] * 0.45);
  (sprayMesh.material as THREE.MeshStandardMaterial).color.copy(dirtCol);
  dustCol.setRGB(Math.min(1, bm.ground[0] * 0.75 + 0.22), Math.min(1, bm.ground[1] * 0.72 + 0.18), Math.min(1, bm.ground[2] * 0.7 + 0.14));
  const sy = Math.sin(flight.yaw), cy = Math.cos(flight.yaw);
  if (riding && sp > 8) {
    const carve = Math.min(1, Math.abs(flight.roll) * 1.6), n = Math.min(7, Math.round(sp / 22 + carve * 3) + 1);
    for (let k = 0; k < n; k++) {
      const i = sprayHead++ % SPRAY, o = i * 7, wheel = (k % 2 ? 1 : -1) * 0.6, out = -Math.sign(flight.roll || 1) * carve;
      sprayP[o] = flight.x + 1.0 * sy + cy * wheel;          // back wheels (the board's tail is behind the heading)
      sprayP[o + 1] = flight.y - RIDE_HEIGHT + 0.15;
      sprayP[o + 2] = flight.z + 1.0 * cy - sy * wheel;
      const side = (Math.random() - 0.5) * 4 + out * 7;
      sprayP[o + 3] = flight.vx * 0.35 + sy * (3 + Math.random() * 4) + cy * side;
      sprayP[o + 4] = 3.5 + Math.random() * 6 + sp * 0.04 + carve * 3;
      sprayP[o + 5] = flight.vz * 0.35 + cy * (3 + Math.random() * 4) - sy * side;
      sprayP[o + 6] = 0.7 + Math.random() * 0.6;
    }
    dustClock -= dt;
    if (sp > 16 && dustClock <= 0) {
      dustClock = 0.07;
      const d = dust3[dustHead++ % DUST];
      d.life = 1.4; d.sp.visible = true;
      d.sp.position.set(flight.x + 1.2 * sy, flight.y - RIDE_HEIGHT + 0.6, flight.z + 1.2 * cy);
      d.vx = flight.vx * 0.15 + (Math.random() - 0.5) * 2; d.vy = 1 + Math.random(); d.vz = flight.vz * 0.15 + (Math.random() - 0.5) * 2;
    }
  }
  for (let i = 0; i < SPRAY; i++) {
    const o = i * 7; let life = sprayP[o + 6];
    if (life <= 0) continue;
    life -= dt; sprayP[o + 6] = life;
    sprayP[o + 4] -= 22 * dt; sprayP[o] += sprayP[o + 3] * dt; sprayP[o + 1] += sprayP[o + 4] * dt; sprayP[o + 2] += sprayP[o + 5] * dt;
    sprayP[o + 3] *= 1 - 1.2 * dt; sprayP[o + 5] *= 1 - 1.2 * dt;
    const gy = heightAt(sprayP[o], sprayP[o + 2]);
    if (sprayP[o + 1] < gy) { sprayP[o + 1] = gy; sprayP[o + 4] *= -0.25; sprayP[o + 3] *= 0.5; sprayP[o + 5] *= 0.5; }
    const k = life > 0 ? Math.min(1, life * 3) : 0;
    sprayV.set(sprayP[o], sprayP[o + 1], sprayP[o + 2]); sprayS.setScalar(k * (0.5 + (i % 5) * 0.3));
    sprayE.set(life * 9 + i, life * 7, i); sprayQ.setFromEuler(sprayE);
    sprayM.compose(sprayV, sprayQ, sprayS); sprayMesh.setMatrixAt(i, sprayM);
  }
  sprayMesh.instanceMatrix.needsUpdate = true;
  for (const d of dust3) {
    if (d.life <= 0) { d.sp.visible = false; continue; }
    d.life -= dt; const age = 1 - d.life / 1.4;
    d.sp.position.x += d.vx * dt; d.sp.position.y += d.vy * dt; d.sp.position.z += d.vz * dt; d.vx *= 1 - dt; d.vz *= 1 - dt;
    d.sp.scale.setScalar(2.2 + age * 10);
    const m = d.sp.material as THREE.SpriteMaterial; m.opacity = 0.42 * (1 - age) * Math.min(1, age * 5); m.color.copy(dustCol);
  }
}

// Sand pouring off the wave lip near the rider: the wave keeps "throwing" its curtain over the face.
const GRAINS = tier === 'low' ? 240 : 480;
const grainMesh = new THREE.InstancedMesh(new THREE.DodecahedronGeometry(0.05, 0), new THREE.MeshBasicMaterial({ color: 0xe0c08a }), GRAINS);
grainMesh.frustumCulled = false; scene.add(grainMesh);
const grainP = new Float32Array(GRAINS * 7);
{ const zero = new THREE.Matrix4().makeScale(0, 0, 0); for (let i = 0; i < GRAINS; i++) grainMesh.setMatrixAt(i, zero); }
let grainHead = 0, grainAcc = 0;
const grainV = new THREE.Vector3(), grainM = new THREE.Matrix4(), grainS = new THREE.Vector3(), grainQ = new THREE.Quaternion();
function updateSandFall(dt: number) {
  const d0 = -flight.z, sec = sectionAt(d0 + 30);
  if (sec && sec.fade * sec.size > 0.3) {
    const bm = biomeAt(progress);
    (grainMesh.material as THREE.MeshBasicMaterial).color.setRGB(Math.min(1, bm.ground[0] * 0.8 + 0.3), Math.min(1, bm.ground[1] * 0.8 + 0.26), Math.min(1, bm.ground[2] * 0.75 + 0.2));
    grainAcc += dt * 360;
    while (grainAcc > 1) {
      grainAcc -= 1;
      const d = d0 - 15 + Math.random() * 95, tip = lipPoint(d, LIP_END - Math.random() * 0.25, Math.random() * 1.4, grainV);
      if (!tip) continue;
      const i = grainHead++ % GRAINS, o = i * 7, side = sectionAt(d)?.side ?? 1;
      grainP[o] = tip.x; grainP[o + 1] = tip.y; grainP[o + 2] = tip.z;
      grainP[o + 3] = -side * (1 + Math.random() * 3); grainP[o + 4] = -Math.random() * 2; grainP[o + 5] = (Math.random() - 0.5) * 2;
      grainP[o + 6] = 1.6;
    }
  }
  for (let i = 0; i < GRAINS; i++) {
    const o = i * 7; let life = grainP[o + 6]; if (life <= 0) continue;
    life -= dt; grainP[o + 6] = life;
    grainP[o + 4] -= 20 * dt; grainP[o] += grainP[o + 3] * dt; grainP[o + 1] += grainP[o + 4] * dt; grainP[o + 2] += grainP[o + 5] * dt;
    if (grainP[o + 1] < heightAt(grainP[o], grainP[o + 2])) grainP[o + 6] = life = 0;
    grainV.set(grainP[o], grainP[o + 1], grainP[o + 2]); grainS.setScalar(life > 0 ? 0.6 + (i % 4) * 0.35 : 0);
    grainM.compose(grainV, grainQ, grainS); grainMesh.setMatrixAt(i, grainM);
  }
  grainMesh.instanceMatrix.needsUpdate = true;
}

// One colossus on the first plateau, off the descent line: you pass beneath its gaze.
const colossus = createColossus(pathX(-4800) + 520, heightAt(pathX(-4800) + 520, -4800), -4800, 950);
scene.add(colossus.group);

// River: thin bright ribbon from the lake out through the gorge to the sea.
const river = new THREE.Mesh(
  new THREE.PlaneGeometry(14, 6000),
  new THREE.MeshBasicMaterial({ color: 0xffd9a0, fog: false }),
);
river.rotation.x = -Math.PI / 2;
river.position.set(0, lakeY, VALLEY_Z - 3500);
scene.add(river);

// Wind streaks: thin slivers that stream past the rider, stretched along the motion. Speed you can see.
const STREAKS = tier === 'low' ? 160 : 320;
const streakMesh = new THREE.InstancedMesh(
  new THREE.BoxGeometry(0.07, 0.07, 1),
  new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.45, blending: THREE.AdditiveBlending, depthWrite: false, fog: false }),
  STREAKS,
);
streakMesh.frustumCulled = false;
scene.add(streakMesh);
const streakPos = new Float32Array(STREAKS * 3);
{ let sd = 3; const r = () => { sd = (sd * 16807) % 2147483647; return sd / 2147483647 - 0.5; };
  for (let i = 0; i < STREAKS; i++) { streakPos[i * 3] = r() * 160; streakPos[i * 3 + 1] = r() * 90; streakPos[i * 3 + 2] = r() * 260; } }
const sM = new THREE.Matrix4(), sQ = new THREE.Quaternion(), sP = new THREE.Vector3(), sS = new THREE.Vector3(), sFwd = new THREE.Vector3(), sAxis = new THREE.Vector3(0, 0, -1);
function updateStreaks(dt: number) {
  const sp = speedOf(flight);
  sFwd.set(flight.vx, flight.vy, flight.vz);
  if (sFwd.lengthSq() < 1e-4) { streakMesh.count = 0; return; }
  sFwd.normalize();
  sQ.setFromUnitVectors(sAxis, sFwd);
  streakMesh.count = STREAKS;
  const len = Math.min(18, 0.5 + sp * 0.25);
  for (let i = 0; i < STREAKS; i++) {
    // Each streak lives in a box around the rider; it slides backwards relative to the rider and wraps to the front.
    let z = streakPos[i * 3 + 2] - sp * dt * 1.0;
    if (z < -130) z += 260;
    streakPos[i * 3 + 2] = z;
    // Box axes follow the heading so streaks stay in front of and around the camera.
    const lx = streakPos[i * 3], ly = streakPos[i * 3 + 1] - 25;
    const cy = Math.cos(flight.yaw), sy = Math.sin(flight.yaw);
    sP.set(flight.x + lx * cy + (-z) * (-sy) * -1 + 0, flight.y + ly, flight.z - lx * sy + (-z) * (-cy) * -1);
    sS.set(1, 1, len * (0.4 + (i % 5) * 0.2));
    sM.compose(sP, sQ, sS);
    streakMesh.setMatrixAt(i, sM);
  }
  streakMesh.instanceMatrix.needsUpdate = true;
  (streakMesh.material as THREE.MeshBasicMaterial).opacity = Math.min(0.55, Math.max(0, (sp - 25) / 80));
}

const bus = new Bus();
bus.on('spectrum', (e) => spectrum.trigger(e));

const flight = newFlight();
flight.x = 0; flight.z = 0; flight.vx = 0; flight.vy = 0; flight.vz = -14; // on the summit, pushing off
attach(flight, heightAt);
{ // Test hook: #z=-4000 starts the run partway down (used for screenshots).
  const mz = /z=(-?\d+)/.exec(location.hash), mx = /x=(-?\d+)/.exec(location.hash);
  if (mz) { flight.z = +mz[1]; flight.x = mx ? +mx[1] : pathX(flight.z); flight.y = heightAt(flight.x, flight.z) + 2;
    const tx = pathX(flight.z - 70); flight.yaw = Math.atan2(-(tx - flight.x), 70);
    flight.vx = -Math.sin(flight.yaw) * 50; flight.vz = -Math.cos(flight.yaw) * 50; attach(flight, heightAt); }
}
const motes = createMotes(scene);
const read = createInput();
const menu = createMenu(matchMedia('(pointer: coarse)').matches || 'ontouchstart' in window);
const AUTO = /auto/.test(location.hash);
const STILL = /still/.test(location.hash);
const POSE = /pose=(\w+)/.exec(location.hash)?.[1] ?? '';
const SIDE = /side/.test(location.hash);   // test hook: camera beside the rider instead of behind // test hook: freeze the rider (screenshots of a spot)
let prevPitchIn = 0, prevFlare = false, prevSpace = false, tuckNow = false;
// On foot (E): hop off the board, run, jump, sprint; E near the board gets back on.
let onFoot = false, footGlide = false, footAir = 0, boosting = false, dust = 1, boostT = 0; const foot = newFoot();
const dropRig = makeBoard(); dropRig.setShadow(true);
const dropBoard = dropRig.group; dropBoard.visible = false; dropBoard.rotation.order = 'YXZ'; scene.add(dropBoard);
const brd = { x: 0, y: 0, z: 0, yaw: 0, sp: 0 };
const BOARD_REACH = 11;
const BOOST_T = 1.1, BOOST_ACC = 42; // seconds, units/s² of surge
const trk = newTricks();
let pushT = 0; const PUSH_ACC = 26, PUSH_MAX = 30;   // flat-ground push: up to about 12 m/s
let lastTin: TrickInput = { nose: { x: 0, y: 0 }, tail: { x: 0, y: 0 } };   // sticks of the last step, for the rider's feet
let c0grab = '';   // which hand is grabbing ('L' front, 'R' back) for the rider's arm reach
let fakie = false, manualT = 0, sliding = false, bailT = 0;
let airHold = 0, wingsOpen = false, wingsLatch = false, glideLatch = false, barrelT = 0; // wings open only after holding the button in the air; the ground and the fall are the default

// Landscape only: ask for the orientation lock where the browser allows it, otherwise pause behind a rotate prompt.
try { (screen.orientation as unknown as { lock?: (o: string) => Promise<void> }).lock?.('landscape')?.catch(() => {}); } catch { /* not supported */ }
const rotate = document.createElement('div');
rotate.style.cssText = 'position:fixed;inset:0;z-index:9;display:none;align-items:center;justify-content:center;flex-direction:column;' +
  'background:#0b0f0d;color:#f4efe0;font:600 18px system-ui;letter-spacing:.04em;text-align:center;gap:14px';
rotate.innerHTML = '<div style="font-size:44px;transform:rotate(90deg)">&#9645;</div><div>Turn your phone sideways to play</div>';
document.body.appendChild(rotate);
const portrait = () => innerHeight > innerWidth * 1.05 && matchMedia('(pointer: coarse)').matches;
const syncRotate = () => { rotate.style.display = portrait() ? 'flex' : 'none'; };
addEventListener('resize', syncRotate); addEventListener('orientationchange', syncRotate); syncRotate();

const RIDER_R = 1.6;
/** Landing on the downslope of a bump (steeper than the hill around it) keeps flow: a small speed kick and points. */
/** Pump: tail stick up or nose stick down, released on the back side of a hill, turns the drop into speed. */
function pump() {
  const sp = Math.hypot(flight.vx, flight.vz); if (sp < 1 || !flight.grounded) return;
  const dx = flight.vx / sp, dz = flight.vz / sp;
  const local = (heightAt(flight.x + dx * 2, flight.z + dz * 2) - heightAt(flight.x - dx * 2, flight.z - dz * 2)) / 4;
  const broad = (baseHeightAt(flight.x + dx * 25, flight.z + dz * 25) - baseHeightAt(flight.x - dx * 25, flight.z - dz * 25)) / 50;
  const k = Math.min(1.08, (sp + (local < broad - 0.08 ? 8 : 2)) / sp); flight.vx *= k; flight.vz *= k;
}
/** Coming down onto a rail or ledge: lock on. The grind is read from the board's angle to the rail and the sticks (src/rails.ts). */
function tryLockRail() {
  if (grind) return;
  for (const r of railsNear(flight.z)) {
    const n = nearRail(r, flight.x, flight.z); if (!n || n.dist > SNAP) continue;
    const board = flight.y - RIDE_HEIGHT;
    if (board > n.y + 0.9 || board < n.y - 1.4) continue;
    if (trk.phase === 'air' && !trk.caught) { game.bail('still flipping'); bailT = 1; flight.vx *= 0.35; flight.vz *= 0.35; trk.phase = 'ride'; return; }
    if (trk.phase === 'air' && (Math.round(trk.flipTarget) || Math.round(trk.shuvTarget))) game.trick(trickName(trk.flipTarget, trk.shuvTarget, 0, trk.nollie, trk.grab).toUpperCase() + ' IN', trickPoints(trk), 2);
    const along = flight.vx * r.dx + flight.vy * r.dy + flight.vz * r.dz, dir = along >= 0 ? 1 : -1;
    const sgn = settings.goofy ? -1 : 1, railYaw = Math.atan2(-r.dx * dir, -r.dz * dir), boardYaw = flight.yaw + trk.spin * sgn;
    trk.phase = 'ride'; trk.spin = sgn * Math.atan2(Math.sin(boardYaw - railYaw), Math.cos(boardYaw - railYaw)); trk.flip = trk.flipTarget = trk.shuv = trk.shuvTarget = 0;
    flight.yaw = railYaw;
    grind = { r, s: n.s, dir, speed: Math.max(10, Math.abs(along)), t: 0, name: '' };
    flight.grounded = true; flight.air = 0;
    return;
  }
}
/** Ride the rail: gravity along it, a little friction; pop out with the sticks, or roll off the end. */
function stepGrind(c: ReturnType<typeof read>, tin: TrickInput, dt: number) {
  const g = grind!, r = g.r;
  g.t += dt; g.name = grindName(trk.spin, tin.nose, tin.tail, r.ledge);
  g.speed = Math.max(4, g.speed + (-9.8 * r.dy * g.dir - 0.6) * dt);
  g.s += g.dir * g.speed * dt;
  const x = r.ax + r.dx * g.s, y = r.ay + r.dy * g.s, z = r.az + r.dz * g.s;
  flight.x = x; flight.y = y + RIDE_HEIGHT; flight.z = z;
  flight.vx = r.dx * g.dir * g.speed; flight.vy = r.dy * g.dir * g.speed; flight.vz = r.dz * g.dir * g.speed;
  flight.grounded = true; wingsOpen = false; sliding = false; void tin;
  if (g.s < 0 || g.s > r.len) endGrind(false);
}
function endGrind(popped: boolean) {
  const g = grind!; grind = null;
  if (g.t > 0.25) game.trick(g.name.toUpperCase(), Math.round(120 + 260 * g.t), 3);
  const half = Math.round(trk.spin / Math.PI); if (Math.abs(half) % 2) fakie = !fakie; trk.spin = 0;   // leave straight (or fakie)
  if (!popped) { flight.grounded = false; flight.air = 0.2; startAir(trk); }
}
function landedOnBack() {
  const sp = Math.hypot(flight.vx, flight.vz); if (sp < 1) return;
  const dx = flight.vx / sp, dz = flight.vz / sp;
  const local = (heightAt(flight.x + dx * 2, flight.z + dz * 2) - heightAt(flight.x - dx * 2, flight.z - dz * 2)) / 4;
  const broad = (baseHeightAt(flight.x + dx * 25, flight.z + dz * 25) - baseHeightAt(flight.x - dx * 25, flight.z - dz * 25)) / 50;
  if (local < broad - 0.12) { const k = Math.min(1.1, (sp + 9) / sp); flight.vx *= k; flight.vz *= k; game.trick('BACKSIDE LANDING', 60); }
}
/** Barrel: riding the wave face under the lip. Time inside scores on the way out. */
function updateBarrel(dt: number) {
  const d = -flight.z, sec = sectionAt(d);
  let inside = false;
  if (sec && !onFoot && sec.fade * sec.size > 0.45) {
    const so = (flight.x - pathX(flight.z)) * sec.side, top = lipPoint(d, Math.PI / 2, 0, barrelV);
    inside = !!top && so > WAVE_IN + 6 && so < WAVE_X - 1 && flight.y < top.y - 3;
  }
  if (inside) { if (barrelT === 0) bus.emit('spectrum', 'updraft'); barrelT += dt; }
  else if (barrelT > 0) { if (barrelT > 0.6) game.trick(barrelT > 2.5 ? 'DEEP BARREL' : 'BARREL', Math.round(120 * barrelT), 3); barrelT = 0; }
}
const barrelV = new THREE.Vector3();
const CAM_CLEAR = 1.8; // metres of snow clearance under the camera and its line of sight
let camLift = 0, camBack = 8;
const camN = new THREE.Vector3(0, 1, 0), camF = new THREE.Vector3(0, 0, -1);
/** True when a point is inside a boulder or spire (used so rocks never come between the camera and the rider). */
function insideRock(x: number, y: number, z: number): boolean {
  const cx = Math.floor(x / OB_CELL), cz = Math.floor(z / OB_CELL);
  for (let ix = cx - 1; ix <= cx + 1; ix++) for (let iz = cz - 1; iz <= cz + 1; iz++) {
    const cell = obGrid.get(obKey(ix, iz)); if (!cell) continue;
    for (const o of cell) {
      const dx = x - o[0], dz = z - o[2];
      if (o[4] === 1) { if (y >= o[1] - 1 && y <= o[5] && dx * dx + dz * dz < (o[3] + 0.8) ** 2) return true; }
      else { const dy = y - o[1]; if (dx * dx + dy * dy + dz * dz < (o[3] + 1.2) ** 2) return true; }
    }
  }
  return false;
}
/** Push the rider out of rocks, kill the speed that went into them, and scrape a little off the rest. */
function collide(f: typeof flight) {
  const cx = Math.floor(f.x / OB_CELL), cz = Math.floor(f.z / OB_CELL);
  for (let ix = cx - 1; ix <= cx + 1; ix++) for (let iz = cz - 1; iz <= cz + 1; iz++) {
    const cell = obGrid.get(obKey(ix, iz)); if (!cell) continue;
    for (const o of cell) {
      let dx = f.x - o[0], dy = f.y - o[1], dz = f.z - o[2];
      if (o[4] === 1) { if (f.y > o[5] + RIDER_R || f.y < o[1] - 2) continue; dy = 0; }
      const d = Math.hypot(dx, dy, dz), reach = o[3] + RIDER_R;
      if (d >= reach) continue;
      const inv = d > 1e-4 ? 1 / d : 0;
      const nx = d > 1e-4 ? dx * inv : 1, ny = dy * inv, nz = dz * inv;
      f.x = o[0] + nx * reach; f.z = o[2] + nz * reach;
      if (o[4] === 0) f.y = o[1] + ny * reach;
      const vn = f.vx * nx + f.vy * ny + f.vz * nz;
      if (vn < 0) { f.vx -= 1.3 * vn * nx; f.vy -= 1.3 * vn * ny; f.vz -= 1.3 * vn * nz; }
      f.vx *= 0.85; f.vz *= 0.85;
      if (f.grounded) { f.yaw = Math.atan2(-f.vx, -f.vz); f.vy = 0; }
    }
  }
}

function step(dt: number) {
  if (STILL && POSE) { // test hook: #still&pose=setup|flick|catch|grab freezes a trick pose (to check the feet on screen)
    const S = (nx: number, ny: number, tx: number, ty: number): TrickInput => ({ nose: { x: nx, y: ny }, tail: { x: tx, y: ty } });
    Object.assign(trk, { phase: POSE === 'setup' ? 'setup' : 'air', popStick: 'tail', strength: 1, airT: 0.1, caught: POSE !== 'flick', caughtL: POSE !== 'flick', caughtR: POSE !== 'flick', flip: POSE === 'flick' ? 0.2 : 0, grab: POSE === 'grab' ? 'Indy' : '' });
    lastTin = POSE === 'setup' ? S(0, 0.8, 0, 1) : POSE === 'flick' ? S(-1, -0.2, 0, 0) : S(0, 0, 0, 0); c0grab = POSE === 'grab' ? 'R' : '';
    if (POSE !== 'setup') { flight.grounded = false; }
  }
  menu.poll();
  if (portrait() || STILL || menu.open) return;
  const c = read();
  // Stance (Skater XL): each stick is the foot on its side. Regular: left foot on the nose, right foot on the tail. Goofy: the
  // right stick is the nose foot and the left the tail foot, mirrored across so the same outward flick is still a kickflip.
  // The trick system works in the rider's own frame (toe side = +x); the triggers are mirrored in and the results out (sg).
  const sg = settings.goofy ? -1 : 1, tin: TrickInput = stanceSticks(c.left, c.right, c.turn, settings.goofy);
  lastTin = tin;
  if (AUTO && !onFoot) { // test autopilot (#auto): follows the channel so screenshots and demo captures show real riding
    const tx = pathX(flight.z - 70), want = Math.atan2(-(tx - flight.x), 70), err = Math.atan2(Math.sin(want - flight.yaw), Math.cos(want - flight.yaw));
    c.roll = Math.max(-1, Math.min(1, -err * 2.2)); c.turn = c.roll; tin.turn = c.turn * sg;
  }
  if (c.interact) {
    if (!onFoot) { // hop off: the board slides on without you
      onFoot = true; wingsOpen = false; airHold = 0;
      const sp = Math.hypot(flight.vx, flight.vz);
      brd.x = flight.x; brd.z = flight.z; brd.yaw = flight.yaw; brd.sp = flight.grounded ? sp : sp * 0.5; brd.y = heightAt(brd.x, brd.z);
      dropBoard.visible = true;
      foot.sp = Math.min(sp, SPRINT * 1.4); foot.buf = 0; foot.coyote = 0.1;
      const k = foot.sp / Math.max(sp, 1e-3); flight.vx *= k; flight.vz *= k;
      if (flight.grounded) { flight.y = heightAt(flight.x, flight.z) + FOOT; flight.vy = 3; flight.grounded = false; } // a little hop off
      flight.pitch = 0; flight.roll = 0; flight.alpha = 0;
    } else { // E anywhere: the board comes to you
      onFoot = false; footGlide = false; boosting = false; dropBoard.visible = false;
      const hgt = flight.y - heightAt(flight.x, flight.z) - RIDE_HEIGHT;
      if (hgt > 3) { flight.grounded = false; flight.air = 0.5; }   // still high: carry on in the air (hold jump for wings)
      else { const near = Math.hypot(flight.x - brd.x, flight.z - brd.z) < BOARD_REACH, sp = Math.hypot(flight.vx, flight.vz);
        if (near) flight.yaw = brd.yaw;
        const s0 = Math.max(JOG, near ? brd.sp * 0.8 : sp);
        flight.vx = -Math.sin(flight.yaw) * s0; flight.vz = -Math.cos(flight.yaw) * s0; attach(flight, heightAt); prevFlare = true; }
    }
  }
  if (onFoot) {
    boosting = false;
    if (flight.grounded) { footGlide = false; footAir = 0; dust = Math.min(1, dust + 0.35 * dt); }
    else { footAir = c.space ? footAir + dt : 0; }
    if (!flight.grounded && !footGlide && c.flareDouble) glideLatch = true;   // double tap: squirrel suit glide without the stardust lift
    if (!flight.grounded && !footGlide && (footAir > 0.18 || glideLatch)) { // hold jump in the air: open the wings
      footGlide = true;
      const hs = Math.hypot(flight.vx, flight.vz); flight.pitch = Math.atan2(flight.vy, Math.max(hs, 1)); flight.alpha = 0.06; flight.air = 0.3;
    }
    if (footGlide && glideLatch && c.flareDouble) glideLatch = false;   // double tap again: fold the suit
    if (footGlide && ((!c.space && !glideLatch) || flight.grounded)) { footGlide = false; glideLatch = false; foot.sp = Math.hypot(flight.vx, flight.vz); }
    if (footGlide) {
      stepFlight(flight, -c.pitch, c.roll, false, dt, true);
      if (dust > 0 && !glideLatch) { boosting = true; flight.vy += 17 * dt; dust = Math.max(0, dust - 0.2 * dt); } // stardust lift: coast up and float
      const gnd = heightAt(flight.x, flight.z) + FOOT;
      if (flight.y <= gnd && flight.vy <= 0.5) { // touch down running
        flight.y = gnd; flight.vy = 0; flight.grounded = true; footGlide = false;
        flight.yaw = Math.atan2(-flight.vx, -flight.vz); foot.sp = Math.min(Math.hypot(flight.vx, flight.vz), SPRINT * 1.3);
      } else if (flight.y < gnd) flight.y = gnd;
    } else {
      stepFoot(flight, foot, { fwd: -c.pitch, turn: c.roll, sprint: c.shift, jump: c.space && !prevFlare }, dt, heightAt);
    }
    if (!footGlide) { flight.pitch = 0; flight.roll = 0; }
    // the board slides on and slows to a stop
    const dx = -Math.sin(brd.yaw), dz = -Math.cos(brd.yaw), sa = (heightAt(brd.x + dx * 2, brd.z + dz * 2) - heightAt(brd.x - dx * 2, brd.z - dz * 2)) / 4;
    brd.sp = Math.max(0, brd.sp + (9.8 * (-sa) / Math.sqrt(1 + sa * sa) - 0.4 * brd.sp * 0.1 - 2.5) * dt);
    brd.x += dx * brd.sp * dt; brd.z += dz * brd.sp * dt; brd.y += (heightAt(brd.x, brd.z) - brd.y) * Math.min(1, 12 * dt); dropRig.roll(brd.sp * dt);
    dropBoard.position.set(brd.x, brd.y, brd.z); dropBoard.rotation.set(Math.atan(sa), brd.yaw, 0);
    const near = Math.hypot(flight.x - brd.x, flight.z - brd.z) < BOARD_REACH;
    read.setLabel(near ? 'ON BOARD' : 'CALL BOARD');
  } else read.setLabel('OFF BOARD');
  if (!onFoot && grind) stepGrind(c, tin, dt);
  else if (!onFoot) {
  if (flight.grounded) {
    wingsOpen = false; airHold = 0; wingsLatch = false;
    // carve: the triggers (or tilt / turn pads); sticks toward or away from each other = powerslide (brake)
    sliding = trk.slide;
    if ((c.space && !prevSpace) || c.tapHop) { jump(flight); airHold = 0; startAir(trk); }   // easy ollie: HOP button, Space, pad A, or a tap on the right stick
    else stepCarve(flight, bailT > 0 ? 0 : leanInput(tin) * sg, sliding || bailT > 0, dt, heightAt);   // the triggers turn; never the sticks
  }
  if (!flight.grounded) {
    airHold = c.shift ? airHold + dt : 0;
    if (c.flareDouble) wingsLatch = !wingsLatch;      // double tap (HOP button, right stick, Space): squirrel suit stays open, no stardust, until you land or double tap again
    wingsOpen = wingsLatch || airHold > 0.25;         // or hold Shift
    stepFlight(flight, wingsOpen ? -c.pitch : 0, wingsOpen ? c.roll : 0, false, dt, wingsOpen);   // without wings the sticks are feet, not steering
    if (!wingsOpen) fallAssist(flight, heightAt, dt);   // a hop is a hop: snap back down unless you open the wings
    if (!wingsOpen && flight.vy < 3) tryLockRail();
    if (!grind && tryLand(flight, heightAt)) landedOnBack();
    const rock = heightAt(flight.x, flight.z) + RIDE_HEIGHT; // never pass through terrain
    if (flight.y < rock) flight.y = rock;
  }
  }
  // Foot-stick tricks: pops, flips, shove-its, grabs, manuals, catches and bails (src/tricks.ts).
  if (!onFoot) {
    c0grab = trk.grab ? (c.grabL && !c.grabR ? 'L' : 'R') : '';
    const hl = c.grabL, hr = c.grabR || (c.space && !flight.grounded);   // physical hands; the trick system wants front / back hand
    tin.grabL = !wingsOpen && (settings.goofy ? hr : hl); tin.grabR = !wingsOpen && (settings.goofy ? hl : hr);   // top-corner GRAB buttons (U / O, LB / RB); holding Space in the air grabs with the back hand
    for (const e of stepTricks(trk, wingsOpen ? { nose: { x: 0, y: 0 }, tail: { x: 0, y: 0 } } : tin, flight.grounded, dt)) {
      if (e.kind === 'pop') { if (grind) endGrind(true); jump(flight, 7.5 + 5.5 * e.power); bus.emit('spectrum', 'updraft'); }
      else if (e.kind === 'land') { game.trick(e.name.toUpperCase(), e.points, 2); if (Math.round(Math.abs(trk.lastSpin) / Math.PI) % 2) fakie = !fakie; }
      else if (e.kind === 'pump') pump();
      else if (e.kind === 'bail') { game.bail(e.why); bailT = 1.0; flight.vx *= 0.35; flight.vz *= 0.35; }
      else if (e.kind === 'grab') game.trick(e.name.toUpperCase(), 20, 0);
    }
    if (flight.grounded && trk.manual) manualT += dt;
    else if (manualT > 0) { if (manualT > 0.8) game.trick(trk.manual < 0 ? 'NOSE MANUAL' : 'MANUAL', Math.round(45 * manualT), 1); manualT = 0; }
    if (bailT > 0) bailT -= dt;
  }
  // Boost (BOOST button, a quick tap on the stick, B, or pad B): spends stardust for a surge of speed along the line of travel.
  // Flat ground: the same button pushes (Skater XL's push): free, a 0.45 s kick toward cruising speed.
  if (FLAT && !onFoot && flight.grounded && c.boost) pushT = 0.45;
  if (pushT > 0) {
    pushT -= dt;
    const sp = Math.hypot(flight.vx, flight.vz), k = Math.min(Math.max(sp, PUSH_MAX), sp + PUSH_ACC * dt) / Math.max(sp, 1);
    flight.vx *= k; flight.vz *= k;
  }
  if (!(FLAT && !onFoot) && c.boost && boostT <= 0 && dust >= 0.25) {
    dust -= 0.3; boostT = BOOST_T; bus.emit('spectrum', 'updraft');
    if (onFoot && flight.grounded) foot.sp = Math.min(SPRINT * 1.7, Math.max(foot.sp, 0) + 22);   // on foot: a dash
  }
  if (boostT > 0) {
    boostT -= dt;
    if (!onFoot) {
      const sp = Math.hypot(flight.vx, flight.vz), k = Math.min(MAX_SPEED * 1.05, sp + BOOST_ACC * dt) / Math.max(sp, 1);
      flight.vx *= k; flight.vz *= k;
    }
    boosting = true;
  } else if (!onFoot) boosting = false;
  if (!onFoot && flight.grounded) dust = Math.min(1, dust + 0.07 * dt);   // rolling slowly recharges the stardust
  collide(flight);
  updateBarrel(dt);
  updateGates(dt);
  nearMiss(flight);
  const prog = Math.min(1, Math.max(0, -flight.z / -VALLEY_Z));
  orbs.update(dt, flight.x, flight.y, flight.z, 4.8, () => {
    if (game.orb()) { dust = Math.min(1, dust + 0.3); const sp = Math.hypot(flight.vx, flight.vz), k = Math.min(1.05, (sp + 3) / Math.max(sp, 1)); flight.vx *= k; flight.vz *= k; } });
  game.update(dt, flight.grounded && !onFoot || onFoot, speedOf(flight), flight.vy, wingsOpen, prog, biomeAt(prog).name, biomeIndex(prog) + 1);
  prevFlare = c.flare; prevSpace = c.space;
  if (c.flare) bus.emit('spectrum', 'updraft');
  else if (c.pitch < -0.5 && prevPitchIn >= -0.5) bus.emit('spectrum', 'dive');
  else if (Math.abs(c.pitch) < 0.2 && Math.abs(c.roll) < 0.2) bus.emit('spectrum', 'rest');
  prevPitchIn = c.pitch; tuckNow = false;
  spectrum.update(dt);
}

let backend = '?';
let progress = 0;
const hud = createHud(() => `${backend} ${tier} ${onFoot ? (footGlide ? 'glide' : 'foot') : flight.grounded ? 'ride' : wingsOpen ? 'wings' : 'fall'}${boostT > 0 ? ' BOOST' : ''} dust ${dust.toFixed(2)} spd ${Math.round(speedOf(flight))} alt ${Math.round(flight.y)} p ${progress.toFixed(2)}`);
let frames = 0, acc = 0, lastT = performance.now();
const tmp = new THREE.Vector3();
let camYaw = 0, skateK = 1; // the camera follows the heading with lag, so turning swings the figure across the frame instead of orbiting the view
let prevRender = performance.now();
function render() {
  const nowR = performance.now(); const rdt = Math.min(0.05, (nowR - prevRender) / 1000); prevRender = nowR;
  // Progress p is distance toward the lake, not altitude: the reveal is slow and steady.
  progress = Math.min(1, Math.max(0, -flight.z / -VALLEY_Z));
  const sun = sunAt(progress);
  const dLake = Math.hypot(flight.x, flight.z - VALLEY_Z, flight.y - lakeY);
  const lakeAng = 2 * Math.atan(LAKE_R / Math.max(dLake, 1));            // radians
  const sunAng = Math.min(14 * Math.PI / 180, Math.max(3.5 * Math.PI / 180, 1.5 * lakeAng));
  const dSun = Math.hypot(flight.x - sunDisc.position.x, flight.z - sunDisc.position.z, flight.y - sunDisc.position.y);
  sunDisc.scale.setScalar(Math.tan(sunAng / 2) * dSun);
  sunDisc.lookAt(camera.position);
  (sunDisc.material as THREE.MeshBasicMaterial).color.setRGB(...sun.color);
  (lake.material as THREE.MeshBasicMaterial).color.setRGB(...sun.color);
  glow.material.color.setRGB(...sun.color);
  glow.scale.setScalar(1800 + 3000 * progress);

  {
    const bm = biomeAt(progress);
    if (frames % 6 === 0) (skyDome.userData as { paint: (a: RGB, b: RGB, c: RGB) => void }).paint(bm.skyTop, bm.horizon, bm.warm);
    if (frames % 6 === 0) scene.background = new THREE.Color().setRGB(bm.horizon[0], bm.horizon[1], bm.horizon[2]); // new object: the renderer caches the clear colour
    if (frames % 6 === 0) scene.fog = new THREE.FogExp2(new THREE.Color().setRGB(bm.horizon[0], bm.horizon[1], bm.horizon[2]), 0.00011); // new object each time so the renderer picks the colour up
    hemi.color.setRGB(bm.horizon[0] * 0.3 + 0.7, bm.horizon[1] * 0.3 + 0.7, bm.horizon[2] * 0.3 + 0.7);
    dir.color.setRGB(bm.light[0], bm.light[1], bm.light[2]);
    motes.update(rdt, camera.position, bm.warm, bm.t);
    game.renderHud();
  }
  being.update({ x: flight.x, y: flight.y, z: flight.z, yaw: flight.yaw, pitch: flight.pitch, roll: flight.roll,
    grounded: onFoot ? !footGlide : flight.grounded || !wingsOpen, speed: speedOf(flight), dust, boost: boosting,
    trickFlip: onFoot ? 0 : trk.flip, trickShuv: onFoot ? 0 : trk.shuv, spin: onFoot ? 0 : trk.spin * (settings.goofy ? -1 : 1) + (fakie ? Math.PI : 0), goofy: settings.goofy, manual: onFoot ? 0 : trk.manual, feetUp: !onFoot && trk.phase === 'air' && !trk.caught, tweak: onFoot ? undefined : trk.tweak, slide: !onFoot && sliding && flight.grounded, grab: onFoot ? '' : trk.grab, grabHand: c0grab, bail: bailT > 0, grind2: !!grind,
    feet: onFoot ? undefined : { nose: lastTin.nose, tail: lastTin.tail, phase: trk.phase, popStick: trk.popStick, airT: trk.airT, caught: trk.caught, caughtL: trk.caughtL, caughtR: trk.caughtR, strength: trk.strength },
    foot: onFoot && !footGlide, boardAir: !onFoot && !flight.grounded && !wingsOpen, tuck: !onFoot && tuckNow, phase: foot.phase, stride: Math.min(1, Math.abs(foot.sp) / JOG) * (flight.grounded ? 1 : 0.4), air: onFoot && !footGlide && !flight.grounded }, rdt, spectrum.toRGB());

  // Camera: close behind the rider (runner-game framing: the character fills about half the frame height),
  // and never below the snow: the line from the rider to the camera is kept above the terrain, rising instantly and settling slowly.
  // Skate camera (after Skater XL's follow cam, from gameplay screenshots): close behind the line of travel at about knee-to-hip height,
  // wide lens, the skater filling most of the frame with the board near the bottom; it holds its heading in the air and turns after the landing.
  // Flying (wings or the foot glide) eases back out to the high chase view.
  skateK += ((wingsOpen || footGlide || SIDE ? 0 : 1) - skateK) * Math.min(1, 3 * rdt);
  const back = 8 + (6.2 - 8) * skateK, up = 3.4 + (1.0 - 3.4) * skateK;
  let dYaw = Math.atan2(Math.sin(flight.yaw - camYaw), Math.cos(flight.yaw - camYaw));
  dYaw = Math.max(-0.9, Math.min(1.1, dYaw));            // never lose sight of the figure
  camYaw = flight.yaw - dYaw;
  const holdYaw = !onFoot && !flight.grounded && !wingsOpen;   // Skater XL: the camera doesn't turn in the air
  if (!holdYaw) camYaw += dYaw * (1 - Math.exp(-(2.6 + 1.4 * skateK) * rdt));   // slow follow
  if (SIDE) camYaw = flight.yaw + (/toeside/.test(location.hash) ? Math.PI / 2 : -Math.PI / 2);   // #toeside: from the front of the rider
  // The camera lives in the slope's own frame: back along the surface and up off it, so a 60 degree pitch still reads as a chase view
  // (a camera set level behind the rider ends up inside the hill, or high above him looking straight down).
  {
    const e = 6, h0 = heightAt(flight.x, flight.z);
    const gxs = (heightAt(flight.x + e, flight.z) - heightAt(flight.x - e, flight.z)) / (2 * e);
    const gzs = (heightAt(flight.x, flight.z + e) - heightAt(flight.x, flight.z - e)) / (2 * e);
    const nl = Math.hypot(gxs, 1, gzs), air01 = Math.min(1, Math.max(0, (flight.y - h0 - RIDE_HEIGHT) / 12)); // high in the air: drift toward world up
    const kN = 1 - Math.exp(-4 * rdt);
    camN.x += ((-gxs / nl) * (1 - air01) - camN.x) * kN;
    camN.y += ((1 / nl) * (1 - air01) + air01 - camN.y) * kN;
    camN.z += ((-gzs / nl) * (1 - air01) - camN.z) * kN;
    camN.normalize();
    // On steep side faces (the sand-wave walls) don't follow the slope all the way, or the view tips over and looks straight down.
    if (camN.y < 0.88) { const hk = Math.hypot(camN.x, camN.z), want = Math.sqrt(1 - 0.88 * 0.88); camN.x *= want / hk; camN.z *= want / hk; camN.y = 0.88; }
    camF.set(-Math.sin(camYaw), 0, -Math.cos(camYaw));
    camF.addScaledVector(camN, -camF.dot(camN)).normalize();   // forward, flattened onto the slope
  }
  // Rocks never hide the rider: if one lies on the line to the camera, pull the camera in until the view is clear.
  const ox = flight.x + camN.x * 2, oy = flight.y + camN.y * 2, oz = flight.z + camN.z * 2;   // the rider's head
  let want = back;
  for (; want > 2.2; want -= 0.6) {
    let clear = true;
    for (let k = 1; k <= 6 && clear; k++) {
      const t = k / 6;
      if (insideRock(ox + (flight.x - camF.x * want + camN.x * up - ox) * t, oy + (flight.y - camF.y * want + camN.y * up - oy) * t, oz + (flight.z - camF.z * want + camN.z * up - oz) * t)) clear = false;
    }
    if (clear) break;
  }
  camBack = want < camBack ? want : camBack + (want - camBack) * (1 - Math.exp(-2 * rdt));
  const cx = flight.x - camF.x * camBack + camN.x * up, cz = flight.z - camF.z * camBack + camN.z * up, hy = oy, cy = flight.y - camF.y * camBack + camN.y * up;
  let need = 0;
  for (let k = 1; k <= 12; k++) {
    const t = k / 12;
    const gy = heightAt(ox + (cx - ox) * t, oz + (cz - oz) * t);
    need = Math.max(need, (gy + CAM_CLEAR - (hy + (cy - hy) * t)) / t);
  }
  camLift = need > camLift ? need : camLift + (need - camLift) * (1 - Math.exp(-3 * rdt));
  camera.position.set(cx, Math.max(cy + camLift, heightAt(cx, cz) + CAM_CLEAR), cz);
  // Aim at the rider (a little ahead of him, along the slope), never at a fixed far point; a touch below him so he sits in the upper half (phones cut off the bottom of the canvas).
  const lookAhead = 4 - skateK, lookUp = -1.6 + 1.9 * skateK;   // skate cam aims at the skater's hips
  camera.lookAt(flight.x + camF.x * lookAhead, flight.y + camF.y * lookAhead + lookUp, flight.z + camF.z * lookAhead);
  const fov = 55 + 9 * skateK + Math.max(0, 1.8 - camera.aspect) * 18 + Math.min(30 - 20 * skateK, Math.max(0, speedOf(flight) - 30) * 0.25);
  if (Math.abs(camera.fov - fov) > 0.05) { camera.fov += (fov - camera.fov) * Math.min(1, 4 * rdt); camera.updateProjectionMatrix(); }
  colossus.update(performance.now() / 1000, flight.x, flight.y, flight.z);
  skyDome.position.copy(camera.position);
  camU.value.copy(camera.position);
  tiles.update(flight.x, flight.z, 2);
  dir.target.position.set(flight.x, flight.y, flight.z);
  dir.position.copy(dir.target.position).addScaledVector(SUN_DIR, 500);
  updateSpray(rdt);
  updateSandFall(rdt);
  updateStreaks(rdt);
  post.render();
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
  camera.updateProjectionMatrix(); lensAspect.value = camera.aspect;
  renderer.setSize(innerWidth, innerHeight);
});

tiles.update(flight.x, flight.z, Infinity);
await renderer.init();
backend = (renderer.backend as unknown as { isWebGPUBackend?: boolean }).isWebGPUBackend ? 'WebGPU' : 'WebGL2';
const tick = createLoop(step, render);
renderer.setAnimationLoop(tick);
