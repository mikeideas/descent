// World surfaces: PBR terrain material (CC0 photo-scanned ground and cliff textures from Poly Haven), streamed high-resolution
// terrain tiles around the rider over a coarse far mesh, sculpted boulders, and conifers built from painted needle cards.
import * as THREE from 'three/webgpu';
import {
  texture, positionWorld, positionLocal, normalWorld, vertexColor, vec2, vec3, vec4, float, smoothstep, mix, uniform,
  cameraViewMatrix, mx_noise_float, abs, normalize, max, instanceIndex,
} from 'three/tsl';
import { mergeVertices } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { baseHeightAt, grain, pathX, sectionAt, SEC_START, SEC_EVERY, SEC_LEN, WAVE_X, VALLEY_Z } from './terrain';
import { biomeAt, progressAt } from './biomes';
import groundDiff from './assets/dry_ground_rocks_diff.jpg?url';
import groundNor from './assets/dry_ground_rocks_nor_gl.jpg?url';
import rockDiff from './assets/cliff_side_diff.jpg?url';
import rockNor from './assets/cliff_side_nor_gl.jpg?url';

const loader = new THREE.TextureLoader();
function tex(url: string, srgb: boolean): THREE.Texture {
  const t = loader.load(url);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace;
  t.anisotropy = 8;
  return t;
}
const T = {
  gD: tex(groundDiff, true), gN: tex(groundNor, false),
  rD: tex(rockDiff, true), rN: tex(rockNor, false),
};
// Average linear brightness of each albedo, so the photo detail modulates the biome colour instead of replacing it.
const G_AVG = 0.2, R_AVG = 0.2;

/** Triplanar sample of a texture at world scale s (world units per tile), weighted by the surface normal. */
function triplanar(t: THREE.Texture, p: ReturnType<typeof vec3>, n: ReturnType<typeof vec3>, s: number) {
  const w = abs(n).pow(vec3(4)); const ws = w.div(w.x.add(w.y).add(w.z));
  const k = float(1 / s);
  return texture(t, p.zy.mul(k)).mul(ws.x).add(texture(t, p.xz.mul(k)).mul(ws.y)).add(texture(t, p.xy.mul(k)).mul(ws.z));
}

/**
 * Terrain material. Biome colour (vertex colours) carries the palette; photo albedo adds grain at two scales;
 * steep faces switch to triplanar cliff rock; tangent-free normal detail from both normal maps.
 */
export function terrainMaterial(opts: { vertexColors: boolean; lite?: boolean; sand?: boolean; farDrop?: { cam: ReturnType<typeof uniform>; r: number } }): THREE.MeshStandardNodeMaterial {
  const mat = new THREE.MeshStandardNodeMaterial({ roughness: 0.95, metalness: 0 });
  const p = positionWorld, n = normalize(normalWorld);
  const rockT = opts.sand ? float(0) : smoothstep(0.86, 0.62, n.y);   // sand waves stay sand even where they overhang
  // ground: planar xz at two scales (8 and 41 units) mixed by noise so the repeat never lines up
  // (lite, for phones: one ground sample and no procedural noise; the fragment shader covers the whole screen)
  const g1 = opts.sand ? triplanar(T.gD, p, n, 8) : texture(T.gD, p.xz.mul(1 / 8));
  const gAlb = opts.lite ? g1.rgb.div(G_AVG)
    : mix(g1, texture(T.gD, p.xz.mul(1 / 41).add(vec2(0.37, 0.71))), mx_noise_float(p.xz.mul(0.013)).mul(0.3).add(0.3)).rgb.div(G_AVG);
  const rAlb = triplanar(T.rD, p, n, 14).rgb.div(R_AVG);
  const detail = mix(gAlb, rAlb, rockT);
  const base = opts.vertexColors ? vertexColor().rgb : vec3(1, 1, 1);
  const macro = opts.lite ? float(1) : mx_noise_float(p.xz.mul(0.0021)).mul(0.12).add(1);
  mat.colorNode = vec4(base.mul(detail).mul(macro).mul(0.85), 1);
  // Normal detail: tangent-space maps applied around the projection axes (good enough for terrain, no tangents needed).
  const gn = texture(T.gN, p.xz.mul(1 / 8)).rgb.mul(2).sub(1);
  const rn = triplanar(T.rN, p, n, 14).rgb.mul(2).sub(1);
  const dn = mix(vec3(gn.x, float(0), gn.y.negate()), vec3(rn.x, rn.y.mul(0.3), rn.y.negate()), rockT);
  const nw = normalize(n.add(dn.mul(0.9)));
  mat.normalNode = normalize(cameraViewMatrix.mul(vec4(nw, 0)).xyz);
  mat.roughnessNode = mix(float(0.97), float(0.88), rockT);
  if (opts.farDrop) {
    // The coarse far mesh sinks out of sight where the fine tiles cover the ground (it has an identity transform: local = world).
    const cam = opts.farDrop.cam, r = opts.farDrop.r;
    const d = positionLocal.xz.sub(vec2(cam.x, cam.z)).length();
    mat.positionNode = positionLocal.sub(vec3(0, smoothstep(r * 1.02, r * 0.86, d).mul(40), 0));
  }
  return mat;
}

/** Rock material for boulders, spires and cairns (instance colours tint it per biome). */
export function rockMaterial(): THREE.MeshStandardNodeMaterial {
  const mat = new THREE.MeshStandardNodeMaterial({ roughness: 0.9, metalness: 0 });
  const p = positionLocal.mul(1), n = normalize(normalWorld);
  // Sample in object space so each boulder keeps its texture as it is placed; vary by instance so repeats don't match.
  const off = vec3(float(instanceIndex).mul(0.173), float(instanceIndex).mul(0.311), 0);
  const alb = triplanar(T.rD, p.add(off), n, 0.7).rgb.div(R_AVG);
  mat.colorNode = vec4(alb.mul(0.8), 1);
  const rn = triplanar(T.rN, p.add(off), n, 0.7).rgb.mul(2).sub(1);
  const nw = normalize(n.add(vec3(rn.x, rn.y, rn.x.mul(-0.5)).mul(0.8)));
  mat.normalNode = normalize(cameraViewMatrix.mul(vec4(nw, 0)).xyz);
  return mat;
}

/** Ground colour at a point: biome palette by distance down the run, rock where steep, strata, ember cracks near the top. */
export function groundColour(x: number, z: number, h: number, sl: number, out: Float32Array, o: number) {
  const bm = biomeAt(progressAt(z)), c = bm.ground;
  const gn = grain(x, z), g2 = grain(x * 3.1 + 900, z * 3.1 - 400);
  const rockT = Math.min(1, Math.max(0, (sl - 0.75) / 0.7));
  const lum = (0.82 + 0.3 * gn + 0.12 * (g2 - 0.5)) * (1 + bm.strata * Math.sin(h * 0.33 + gn * 4));
  let r = c[0] * lum, gg = c[1] * lum, b = c[2] * lum;
  r += (bm.rock[0] - r) * rockT * 0.8; gg += (bm.rock[1] - gg) * rockT * 0.8; b += (bm.rock[2] - b) * rockT * 0.8;
  const crack = Math.pow(Math.max(0, g2 - 0.62) * 2.6, 2) * Math.max(0, 1 - bm.t * 5); r += crack * 1.4; gg += crack * 0.45; b += crack * 0.1;
  out[o] = r; out[o + 1] = gg; out[o + 2] = b;
}

/**
 * Streamed terrain tiles: a ring of fine tiles (TILE units square, SEG segments) around the camera, built a few per frame,
 * cached and reused. The coarse far mesh sinks under them (see terrainMaterial farDrop).
 */
export function createGroundTiles(scene: THREE.Scene, mat: THREE.Material, opts: { tile: number; seg: number; radius: number; shadows: boolean }) {
  const { tile: TILE, seg: SEG, radius: RAD } = opts;
  const tiles = new Map<string, THREE.Mesh>();
  const pool: THREE.Mesh[] = [];
  const N = SEG + 1;
  // shared index buffer for every tile
  const idx: number[] = [];
  for (let j = 0; j < SEG; j++) for (let i = 0; i < SEG; i++) { const a = j * N + i, b = a + 1, c = a + N, d = c + 1; idx.push(a, c, b, b, c, d); }
  const index = new THREE.BufferAttribute(new Uint32Array(idx), 1);
  const hpad = new Float32Array((N + 2) * (N + 2));

  function build(ix: number, iz: number): THREE.Mesh {
    const mesh = pool.pop() ?? (() => {
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(N * N * 3), 3));
      g.setAttribute('normal', new THREE.BufferAttribute(new Float32Array(N * N * 3), 3));
      g.setAttribute('color', new THREE.BufferAttribute(new Float32Array(N * N * 3), 3));
      g.setIndex(index);
      const m = new THREE.Mesh(g, mat); m.receiveShadow = opts.shadows; m.matrixAutoUpdate = false;
      return m;
    })();
    const g = mesh.geometry, pos = g.attributes.position.array as Float32Array, nor = g.attributes.normal.array as Float32Array, col = g.attributes.color.array as Float32Array;
    const x0 = ix * TILE, z0 = iz * TILE, d = TILE / SEG;
    for (let j = -1; j <= N; j++) for (let i = -1; i <= N; i++) hpad[(j + 1) * (N + 2) + (i + 1)] = baseHeightAt(x0 + i * d, z0 + j * d);
    for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) {
      const k = j * N + i, h = hpad[(j + 1) * (N + 2) + i + 1];
      const hl = hpad[(j + 1) * (N + 2) + i], hr = hpad[(j + 1) * (N + 2) + i + 2], hd = hpad[j * (N + 2) + i + 1], hu = hpad[(j + 2) * (N + 2) + i + 1];
      const gx = (hr - hl) / (2 * d), gz = (hu - hd) / (2 * d), nl = Math.hypot(gx, 1, gz);
      const x = x0 + i * d, z = z0 + j * d;
      pos[k * 3] = x; pos[k * 3 + 1] = h; pos[k * 3 + 2] = z;
      nor[k * 3] = -gx / nl; nor[k * 3 + 1] = 1 / nl; nor[k * 3 + 2] = -gz / nl;
      groundColour(x, z, h, Math.hypot(gx, gz), col, k * 3);
    }
    g.attributes.position.needsUpdate = true; g.attributes.normal.needsUpdate = true; g.attributes.color.needsUpdate = true;
    g.computeBoundingSphere();
    scene.add(mesh);
    return mesh;
  }

  /** Keep tiles around (x, z); builds at most `budget` new tiles per call (all of them when budget is Infinity). */
  function update(x: number, z: number, budget = 2) {
    const cx = Math.floor(x / TILE), cz = Math.floor(z / TILE);
    const want = new Set<string>();
    const todo: [number, number, number][] = [];
    for (let j = -RAD; j <= RAD; j++) for (let i = -RAD; i <= RAD; i++) {
      if (i * i + j * j > (RAD + 0.5) ** 2) continue;
      const key = `${cx + i},${cz + j}`; want.add(key);
      if (!tiles.has(key)) todo.push([cx + i, cz + j, i * i + j * j]);
    }
    for (const [key, m] of tiles) if (!want.has(key)) { scene.remove(m); pool.push(m); tiles.delete(key); }
    todo.sort((a, b) => a[2] - b[2]);
    for (let n = 0; n < todo.length && n < budget; n++) { const [i, j] = todo[n]; tiles.set(`${i},${j}`, build(i, j)); }
  }
  return { update, reach: (RAD + 0.5) * TILE };
}

/** A boulder: an icosphere pushed about by layered noise, so every rock has real facets and overhangs. */
export function boulderGeometry(detail: number): THREE.BufferGeometry {
  const ico = new THREE.IcosahedronGeometry(1, detail);
  ico.deleteAttribute('normal'); ico.deleteAttribute('uv');
  const g = mergeVertices(ico);                                   // shared vertices, so normals come out smooth (not faceted)
  const p = g.attributes.position as THREE.BufferAttribute, v = new THREE.Vector3();
  const n3 = (x: number, y: number, z: number) => Math.sin(x * 2.1 + y * 1.3) * Math.sin(y * 2.7 - z * 1.9) * Math.sin(z * 2.3 + x * 1.7);
  for (let i = 0; i < p.count; i++) {
    v.fromBufferAttribute(p, i).normalize();
    let k = 1 + 0.22 * n3(v.x * 1.5, v.y * 1.5, v.z * 1.5) + 0.08 * n3(v.x * 4.1 + 3, v.y * 4.1, v.z * 4.1);
    if (v.y < -0.3) k *= 0.85;                                  // flatter base that sits on the ground
    k = Math.max(0.6, k);
    p.setXYZ(i, v.x * k, v.y * k * (v.y > 0 ? 1 : 0.7), v.z * k);
  }
  g.computeVertexNormals();
  return g;
}

/** A rock spire: a tapered column, 1 unit radius at the base and 5 tall, with jagged faceted sides. */
export function spireGeometry(detail: number): THREE.BufferGeometry {
  const g = new THREE.CylinderGeometry(0.35, 1, 5, detail > 1 ? 9 : 6, detail > 1 ? 10 : 5);
  g.translate(0, 2.5, 0);
  const p = g.attributes.position as THREE.BufferAttribute;
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i), y = p.getY(i), z = p.getZ(i), a = Math.atan2(z, x);
    const k = 1 + 0.25 * Math.sin(a * 3 + y * 1.7) * Math.sin(y * 2.3 + a) + 0.12 * Math.sin(a * 7 - y * 3.1);
    p.setXYZ(i, x * k, y + (y > 4.9 ? Math.sin(a * 2) * 0.4 : 0), z * k);
  }
  g.computeVertexNormals();
  return g;
}

/** Painted conifer silhouette: drooping tiers of needle strokes, grey-green so per-tree tints set the species colour. */
function coniferTexture(): THREE.CanvasTexture {
  const W = 512, H = 1024, c = document.createElement('canvas'); c.width = W; c.height = H;
  const x = c.getContext('2d')!;
  let sd = 17; const r = () => { sd = (sd * 16807) % 2147483647; return sd / 2147483647; };
  x.lineCap = 'round';
  x.strokeStyle = 'rgb(78,58,44)'; x.lineWidth = 12; x.beginPath(); x.moveTo(W / 2, H); x.lineTo(W / 2, H * 0.03); x.stroke();
  const tiers = 22;
  for (let t = 0; t < tiers; t++) {
    const y0 = H * (0.95 - t * 0.041), span = (W * 0.48) * Math.pow(1 - t / tiers, 0.9) + 10;
    for (const sgn of [-1, 1]) for (let b = 0; b < 2; b++) {
      const len = span * (0.7 + 0.35 * r()), droop = 26 + r() * 30, yb = y0 + (r() - 0.5) * 22;
      // the branch itself, then sprays of needles hanging off it
      x.strokeStyle = 'rgb(70,60,48)'; x.lineWidth = 4;
      x.beginPath(); x.moveTo(W / 2, yb);
      for (let u = 0; u <= 1.001; u += 0.1) x.lineTo(W / 2 + sgn * len * u, yb + droop * u * u - 10 * u);
      x.stroke();
      const nNeedles = Math.round(140 * len / (W * 0.48)) + 30;
      for (let s = 0; s < nNeedles; s++) {
        const u = Math.pow(r(), 0.8), bx = W / 2 + sgn * len * u, by = yb + droop * u * u - 10 * u;
        const v = 90 + r() * 150, nl = 10 + r() * 16 * (1 - u * 0.4);
        const a = Math.PI / 2 + (r() - 0.5) * 2.2 + sgn * 0.5;
        x.strokeStyle = `rgb(${v * 0.82},${v},${v * 0.8})`; x.lineWidth = 3.2;
        x.beginPath(); x.moveTo(bx, by); x.lineTo(bx + Math.cos(a) * nl * 0.7 * sgn, by + Math.sin(a) * nl); x.stroke();
      }
    }
  }
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; return t;
}

/** Conifer: three crossed painted cards around a trunk, 90 units tall at scale 1, base at the origin. */
export function coniferGeometry(): THREE.BufferGeometry {
  const parts: THREE.BufferGeometry[] = [];
  for (let k = 0; k < 3; k++) {
    const q = new THREE.PlaneGeometry(46, 92, 1, 4); q.translate(0, 46, 0); q.rotateY((k / 3) * Math.PI);
    // normals tilted out from the trunk so the card lights like a rounded crown
    const p = q.attributes.position as THREE.BufferAttribute, n = q.attributes.normal as THREE.BufferAttribute;
    for (let i = 0; i < p.count; i++) { const xx = p.getX(i), zz = p.getZ(i), l = Math.hypot(xx, zz) || 1; n.setXYZ(i, xx / l * 0.7, 0.55, zz / l * 0.7); }
    parts.push(q);
  }
  const merged = new THREE.BufferGeometry();
  let count = 0; for (const p of parts) count += p.attributes.position.count;
  const pos = new Float32Array(count * 3), nor = new Float32Array(count * 3), uv = new Float32Array(count * 2); const idx: number[] = [];
  let o = 0;
  for (const p of parts) {
    pos.set(p.attributes.position.array as Float32Array, o * 3); nor.set(p.attributes.normal.array as Float32Array, o * 3); uv.set(p.attributes.uv.array as Float32Array, o * 2);
    const ii = p.index!; for (let i = 0; i < ii.count; i++) idx.push(ii.getX(i) + o);
    o += p.attributes.position.count;
  }
  merged.setAttribute('position', new THREE.BufferAttribute(pos, 3)); merged.setAttribute('normal', new THREE.BufferAttribute(nor, 3)); merged.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
  merged.setIndex(idx);
  return merged;
}

export function coniferMaterial(): THREE.MeshStandardNodeMaterial {
  const t = coniferTexture();
  const mat = new THREE.MeshStandardNodeMaterial({ map: t, alphaTest: 0.4, side: THREE.DoubleSide, roughness: 0.95, metalness: 0 });
  mat.colorNode = texture(t).mul(vec4(1.7, 1.7, 1.7, 1));
  mat.opacityNode = texture(t).a;
  return mat;
}


/** Lip of the sand wave at run distance d: a curl of radius r rising from the crest and hanging back over the face.
 *  theta 0 = crest, PI/2 = top, LIP_END = the hanging tip. Returns null outside a section. */
export const LIP_END = Math.PI * 1.12;
export function lipPoint(d: number, theta: number, inset = 0, out = new THREE.Vector3()): THREE.Vector3 | null {
  const sec = sectionAt(d); if (!sec) return null;
  const z = -d, xc = pathX(z), side = sec.side, crestX = xc + side * WAVE_X;
  const r = 10.5 * sec.fade * sec.size, cy = baseHeightAt(crestX, z);
  const rr = Math.max(0.01, r - inset);
  return out.set(crestX - side * r + side * rr * Math.cos(theta), cy + rr * Math.sin(theta), z);
}

/** One mesh per section: the curling lip (outer and inner skins plus the tip), sand material. */
export function createWaveLips(scene: THREE.Scene, mat: THREE.Material, shadows: boolean) {
  const RUNL = -VALLEY_Z, A = 16, STEP = 5, T = 1.6;
  const v = new THREE.Vector3(), cols: number[] = [], tmp = new Float32Array(3);
  for (let k = 0; SEC_START + k * SEC_EVERY < RUNL - 2800; k++) {
    const pos: number[] = [], idx: number[] = []; cols.length = 0;
    const rings = Math.floor(SEC_LEN / STEP) + 1, per = A * 2 + 2;   // outer arc, inner arc (reversed), joined at the tip
    for (let i = 0; i < rings; i++) {
      const d = SEC_START + k * SEC_EVERY + Math.min(SEC_LEN - 0.01, i * STEP);
      for (let j = 0; j < per; j++) {
        const outer = j <= A, tj = outer ? j / A : (per - 1 - j) / A;
        const p = lipPoint(d, tj * LIP_END, outer ? 0 : T, v) ?? v.set(0, -1e4, -d);
        pos.push(p.x, p.y, p.z);
        groundColour(p.x, p.z, p.y, 0.2, tmp, 0); cols.push(tmp[0] * 1.08, tmp[1] * 1.05, tmp[2]);
      }
    }
    for (let i = 0; i < rings - 1; i++) for (let j = 0; j < per - 1; j++) {
      const a = i * per + j, b = a + 1, c = a + per, e = c + 1; idx.push(a, c, b, b, c, e);
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute('color', new THREE.Float32BufferAttribute(cols, 3));
    g.setIndex(idx); g.computeVertexNormals(); g.computeBoundingSphere();
    const m = new THREE.Mesh(g, mat); m.castShadow = shadows; m.receiveShadow = shadows;
    scene.add(m);
  }
}
