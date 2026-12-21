// The beach around the wave, built in code and merged into a few meshes (cheap on a phone): rocky points and scattered
// boulders up the beach (never in the water you ride), palms along the dunes, tufts of dune grass, and a sky dome with a hazy
// horizon, soft clouds and the sun's glow. Everything repeats every PERIOD metres along the beach and the whole set shifts
// with the rider (by whole periods, so nothing ever pops), like the sand strip it sits on.
import * as THREE from 'three/webgpu';
import { mergeGeometries, mergeVertices } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { SHORE, SHEET, BEACH_SLOPE } from './wave';
import { BEACH_TOP } from './waveMesh';
import cliffDiff from '../assets/cliff_side_diff.jpg?url';
import cliffNor from '../assets/cliff_side_nor_gl.jpg?url';

const PERIOD = 240;
const rnd = (seed: number) => () => { seed = (seed * 1664525 + 1013904223) >>> 0; return seed / 4294967296; };
const groundY = (z: number) => (z - SHORE) * BEACH_SLOPE + (z > BEACH_TOP ? (1 - Math.cos(Math.min(1, (z - BEACH_TOP) / 18) * Math.PI)) * 2.4 * 0.9 : 0);

function paint(g: THREE.BufferGeometry, c: THREE.Color, jitter = 0.08, r = Math.random) {
  const n = g.attributes.position.count, col = new Float32Array(n * 3), t = new THREE.Color();
  for (let i = 0; i < n; i++) { t.copy(c).multiplyScalar(1 - jitter + 2 * jitter * r()); col.set([t.r, t.g, t.b], i * 3); }
  g.setAttribute('color', new THREE.BufferAttribute(col, 3));
  return g;
}

/** A boulder: a lumpy, flattened icosphere, weathered darker at the bottom. */
function boulder(r: () => number, size: number) {
  const g0 = new THREE.IcosahedronGeometry(1, 3); g0.deleteAttribute('uv'); g0.deleteAttribute('normal');
  const g = mergeVertices(g0);   // shared vertices: smooth, rounded stone instead of big flat shards
  const p = g.attributes.position, v = new THREE.Vector3();
  const k1 = r() * 10, k2 = r() * 10;
  for (let i = 0; i < p.count; i++) {
    v.fromBufferAttribute(p, i);
    const n = 1 + 0.22 * Math.sin(v.x * 2.3 + k1) * Math.cos(v.z * 2.1 + k2) + 0.12 * Math.sin(v.y * 4.1 + k1 * 2);
    v.multiplyScalar(n); v.y *= 0.62; p.setXYZ(i, v.x * size, v.y * size, v.z * size * (0.8 + 0.4 * r()));
  }
  g.computeVertexNormals();
  { const uv = new Float32Array(p.count * 2); for (let i = 0; i < p.count; i++) { v.fromBufferAttribute(p, i); uv[i * 2] = (Math.atan2(v.z, v.x) / (Math.PI * 2) + 0.5) * 2; uv[i * 2 + 1] = v.y / size * 0.8 + 0.5; } g.setAttribute('uv', new THREE.BufferAttribute(uv, 2)); }
  const base = new THREE.Color().setHSL(0.07 + 0.03 * r(), 0.06 + 0.05 * r(), 0.42 + 0.12 * r());   // tints the photo rock texture
  const col = new Float32Array(p.count * 3), t = new THREE.Color();
  for (let i = 0; i < p.count; i++) { const y = p.getY(i) / size; t.copy(base).multiplyScalar(0.75 + 0.35 * Math.max(0, y + 0.4) + 0.1 * r()); col.set([t.r, t.g, t.b], i * 3); }
  g.setAttribute('color', new THREE.BufferAttribute(col, 3));
  return g;
}

/** A palm: a leaning, curving trunk with rings, and a crown of drooping fronds. */
function palm(r: () => number) {
  const h = 6 + r() * 4, lean = 0.12 + r() * 0.25, dir = r() * Math.PI * 2;
  const pts: THREE.Vector3[] = [];
  for (let i = 0; i <= 8; i++) { const t = i / 8; pts.push(new THREE.Vector3(Math.cos(dir) * lean * h * t * t, h * t, Math.sin(dir) * lean * h * t * t)); }
  const curve = new THREE.CatmullRomCurve3(pts);
  const trunk = paint(new THREE.TubeGeometry(curve, 12, 0.16, 6, false), new THREE.Color(0x8a7458), 0.12, r);
  const top = pts[8];
  const fronds: THREE.BufferGeometry[] = [trunk];
  const nF = 8 + Math.floor(r() * 4);
  for (let f = 0; f < nF; f++) {
    const a = (f / nF) * Math.PI * 2 + r() * 0.4, len = 2.6 + r() * 1.4, droop = 0.6 + r() * 0.5;
    const seg = 8, pos: number[] = [], idx: number[] = [];
    for (let k = 0; k <= seg; k++) {
      const t = k / seg, w = Math.sin(t * Math.PI) * 0.55 * (1 - t * 0.3);
      const x = Math.cos(a) * len * t, z = Math.sin(a) * len * t, y = 0.5 * t - droop * len * 0.45 * t * t;
      const sx = -Math.sin(a) * w, sz = Math.cos(a) * w;
      pos.push(top.x + x - sx, top.y + y, top.z + z - sz, top.x + x + sx, top.y + y - 0.05, top.z + z + sz);
      if (k < seg) { const b = k * 2; idx.push(b, b + 1, b + 2, b + 1, b + 3, b + 2); }
    }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(idx);
    fronds.push(paint(g.toNonIndexed(), new THREE.Color().setHSL(0.27 + 0.05 * r(), 0.45, 0.3 + 0.08 * r()), 0.1, r));
  }
  for (const g of fronds) if (g.index) g.toNonIndexed();
  const m = mergeGeometries(fronds.map((g) => (g.index ? g.toNonIndexed() : g)).map((g) => { g.deleteAttribute('uv'); g.deleteAttribute('normal'); return g; }));
  m.computeVertexNormals();
  return m;
}

/** A tuft of dune grass: a fan of thin blades. */
function tuft(r: () => number) {
  const pos: number[] = [];
  const n = 7 + Math.floor(r() * 6);
  for (let i = 0; i < n; i++) {
    const a = r() * Math.PI * 2, h = 0.35 + r() * 0.45, tilt = 0.25 + r() * 0.35, w = 0.03;
    const tx = Math.cos(a) * h * tilt, tz = Math.sin(a) * h * tilt, sx = -Math.sin(a) * w, sz = Math.cos(a) * w;
    pos.push(-sx, 0, -sz, sx, 0, sz, tx, h, tz);
  }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  return paint(g, new THREE.Color().setHSL(0.2 + 0.06 * r(), 0.35, 0.42), 0.15, r);
}

export function createProps(scene: THREE.Scene, sunDir: THREE.Vector3) {
  const r = rnd(20261221);
  const rocks: THREE.BufferGeometry[] = [], palms: THREE.BufferGeometry[] = [], grass: THREE.BufferGeometry[] = [];
  const place = (g: THREE.BufferGeometry, x: number, z: number, rotY: number, sink = 0) => { g.rotateY(rotY); g.translate(x, groundY(z) - sink, z); return g; };
  for (let k = -2; k <= 1; k++) {
    const r2 = rnd(77 + 0);   // the same layout every period
    const ox = k * PERIOD;
    // a rocky outcrop every period up the beach behind where runs start (never in the run's path or the water), and pebbles
    // and small stones scattered along the waterline
    const px = ox + 60 + r2() * 40, pz = SHORE + SHEET + 32 + r2() * 8;
    for (let i = 0; i < 16; i++) {
      const sz = i < 5 ? 1.6 + r2() * 2.0 : 0.4 + r2() * 1.0;
      rocks.push(place(boulder(r2, sz), px + (r2() - 0.5) * 24, pz + (r2() - 0.2) * 14, r2() * 6, sz * 0.3));
    }
    for (let i = 0; i < 26; i++) { const sz = 0.08 + r2() * 0.22; rocks.push(place(boulder(r2, sz), ox + r2() * PERIOD, SHORE + SHEET * 0.5 + r2() * 26, r2() * 6, sz * 0.3)); }
    // palms along the dunes in loose groups, grass all over the dunes
    for (let i = 0; i < 14; i++) palms.push(place(palm(r2), ox + r2() * PERIOD, BEACH_TOP + 3 + r2() * 22, r2() * 6, 0.1));
    for (let i = 0; i < 90; i++) grass.push(place(tuft(r2), ox + r2() * PERIOD, BEACH_TOP - 6 + r2() * 30, r2() * 6, 0.02));
  }
  void r;
  const mk = (gs: THREE.BufferGeometry[], rough: number, side: THREE.Side = THREE.FrontSide, keepUv = false, map?: THREE.Texture, nmap?: THREE.Texture) => {
    const g = mergeGeometries(gs.map((x) => { for (const a of keepUv ? ['normal'] : ['uv', 'normal']) if (x.attributes[a]) x.deleteAttribute(a); return x.index ? x.toNonIndexed() : x; }));
    g.computeVertexNormals();
    const m = new THREE.Mesh(g, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: rough, side, flatShading: false, map: map ?? null, normalMap: nmap ?? null }));
    m.castShadow = true; m.receiveShadow = true; m.frustumCulled = false; return m;
  };
  // hazy hills behind the dunes (a second clip's backdrop): a soft ridge that repeats every period
  const HC = 97, hpos: number[] = [], hidx: number[] = [], hcol: number[] = [];
  const ridge = (x: number) => { const u = ((x % PERIOD) + PERIOD) % PERIOD / PERIOD * Math.PI * 2; return 26 + 12 * Math.sin(u) + 7 * Math.sin(u * 2 + 1.3) + 4 * Math.sin(u * 5 + 0.4); };
  for (let i = 0; i < HC; i++) {
    const x = -2 * PERIOD + i * (4 * PERIOD) / (HC - 1);
    for (const [zz, hh] of [[BEACH_TOP + 22, 0.0], [BEACH_TOP + 80, 0.75], [BEACH_TOP + 130, 1.0], [BEACH_TOP + 200, 0.6]] as const) {
      hpos.push(x, groundY(BEACH_TOP + 22) + ridge(x + zz * 0.3) * hh, zz); const c = new THREE.Color(0xb7a47e).lerp(new THREE.Color(0x4f6b3a), Math.min(1, hh * 1.4)).lerp(new THREE.Color(0x7f9488), hh * 0.25); hcol.push(c.r, c.g, c.b);   // sandy at the foot, green scrub up the slopes
    }
  }
  for (let i = 0; i < HC - 1; i++) for (let j = 0; j < 3; j++) { const a2 = i * 4 + j, b2 = a2 + 4; hidx.push(a2, b2, a2 + 1, b2, b2 + 1, a2 + 1); }
  const hg = new THREE.BufferGeometry(); hg.setAttribute('position', new THREE.Float32BufferAttribute(hpos, 3)); hg.setAttribute('color', new THREE.Float32BufferAttribute(hcol, 3)); hg.setIndex(hidx); hg.computeVertexNormals();
  const hills = new THREE.Mesh(hg, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 1, side: THREE.DoubleSide })); hills.frustumCulled = false;
  const group = new THREE.Group();
  // the rocks wear a CC0 photo-scanned cliff texture (Poly Haven "Cliff Side", already in the project's assets)
  const tl = new THREE.TextureLoader(), rockMap = tl.load(cliffDiff), rockNor = tl.load(cliffNor);
  rockMap.colorSpace = THREE.SRGBColorSpace; for (const t of [rockMap, rockNor]) { t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 4; }
  group.add(mk(rocks, 0.92, THREE.FrontSide, true, rockMap, rockNor), mk(palms, 0.8, THREE.DoubleSide), mk(grass, 0.9, THREE.DoubleSide), hills);
  scene.add(group);

  // the sky: a dome painted once on a canvas: deep blue overhead to a pale haze at the horizon, soft clouds, the sun's glow
  const cv = document.createElement('canvas'); cv.width = 1024; cv.height = 512;
  const c = cv.getContext('2d')!;
  const grad = c.createLinearGradient(0, 0, 0, 256);
  grad.addColorStop(0, '#2c6cb6'); grad.addColorStop(0.5, '#4f92cf'); grad.addColorStop(0.8, '#86bde4'); grad.addColorStop(0.95, '#c4e0ef'); grad.addColorStop(1, '#dcebf1');
  c.fillStyle = grad; c.fillRect(0, 0, 1024, 256); c.fillStyle = '#e4f0f4'; c.fillRect(0, 256, 1024, 256);
  const sunU = (Math.atan2(sunDir.x, -sunDir.z) / (Math.PI * 2) + 0.5) * 1024, sunV = (0.5 - Math.asin(sunDir.y) / Math.PI) * 512;
  for (const [rad, a] of [[150, 0.18], [60, 0.4], [18, 0.95]] as const) {
    const sg = c.createRadialGradient(sunU, sunV, 0, sunU, sunV, rad); sg.addColorStop(0, `rgba(255,250,235,${a})`); sg.addColorStop(1, 'rgba(255,250,235,0)');
    c.fillStyle = sg; c.fillRect(0, 0, 1024, 512);
  }
  const rc = rnd(4242);
  for (let i = 0; i < 30; i++) {   // clouds: clusters of soft puffs, flatter toward the horizon
    const cx = rc() * 1024, cy = 60 + rc() * 170, w = 40 + rc() * 120;
    for (let j = 0; j < 9; j++) {
      const x = cx + (rc() - 0.5) * w, y = cy + (rc() - 0.5) * w * 0.18, rr = w * (0.18 + rc() * 0.22) * (0.6 + cy / 300);
      const g2 = c.createRadialGradient(x, y, 0, x, y, rr); g2.addColorStop(0, `rgba(255,255,255,${0.35 + rc() * 0.3})`); g2.addColorStop(1, 'rgba(255,255,255,0)');
      c.save(); c.translate(x, y); c.scale(1, 0.45); c.translate(-x, -y); c.fillStyle = g2; c.fillRect(x - rr, y - rr, rr * 2, rr * 2); c.restore();
    }
  }
  const tex = new THREE.CanvasTexture(cv); tex.colorSpace = THREE.SRGBColorSpace; tex.mapping = THREE.EquirectangularReflectionMapping;
  const sky = new THREE.Mesh(new THREE.SphereGeometry(700, 48, 24), new THREE.MeshBasicMaterial({ map: tex, side: THREE.BackSide, fog: false, depthWrite: false, toneMapped: false }));
  sky.renderOrder = -1; sky.frustumCulled = false; scene.add(sky);
  return {
    update(riderX: number, cam: THREE.Vector3) { group.position.x = Math.round(riderX / PERIOD) * PERIOD; sky.position.copy(cam); },
  };
}
