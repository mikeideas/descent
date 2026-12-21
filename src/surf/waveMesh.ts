// The endless wave, drawn: a strip of columns along x that follows the rider, rebuilt every frame from the profile in ./wave.ts.
// Each column is the inside of the wave from far out in the flat in front, through the trough, up the face and over into the
// lip; behind the curl the column is whitewater (a lower, lumpy, white heap). The back of the wave is a second strip from the
// crest down behind. Colour runs deep blue in the trough to bright, backlit turquoise in the thin lip, with foam on the lip's
// edge, and faint streaks that run up the face (the water flowing up it) so the wave feels alive even when you hold still.
// Spray: points thrown off the lip and out of the foam ball.
import * as THREE from 'three/webgpu';
import { vertexColor, attribute, normalWorld, positionWorld, cameraPosition, cameraViewMatrix, time, faceDirection, vec3, vec4, float, pow, max, dot, reflect, normalize, mix, saturate, sin, cos, uniform, step, mx_noise_float, texture, vec2 } from 'three/tsl';
import { radiusAt, faceR, spanAt, profilePoint, TAU, SHORE, SHEET, BEACH_SLOPE } from './wave';

// columns: 1 m apart near the rider (30 m behind to 40 m ahead), 3 m apart further out where the fog softens it (60 m more
// behind for the wide view looking back at the curl, 150 m ahead), each tier snapped to its own grid so nothing swims
const NEAR_B = 30, NEAR_F = 40, FAR = 3, BACK_N = 20, FWD_N = 50;
const COLS = BACK_N + NEAR_B + NEAR_F + FWD_N;
const FLAT = 10, FACE = 64;           // rows: the flat in front of the trough, then the face and lip
const ROWS = FLAT + FACE;
const BROWS = 12;                    // back of the wave
const SPAN_MAX = 1.9 * Math.PI;      // the widest the inside profile ever sweeps (spanAt just ahead of the curl)

const deep = new THREE.Color(0x0e5d78), mid = new THREE.Color(0x1a9bb0), lipC = new THREE.Color(0x58cfc6), foam = new THREE.Color(0xf2f7f5), flatC = new THREE.Color(0x166f88), curtain = new THREE.Color(0x1b7f8f), shallowC = new THREE.Color(0x45c4b8);
const tmp = new THREE.Color();
const hash = (n: number) => { const s = Math.sin(n * 127.1) * 43758.5453; return s - Math.floor(s); };
const noise1 = (x: number) => { const i = Math.floor(x), f = x - i, u = f * f * (3 - 2 * f); return hash(i) * (1 - u) + hash(i + 1) * u; };

function strip(cols: number, rows: number) {
  const g = new THREE.BufferGeometry();
  const pos = new Float32Array(cols * rows * 3), col = new Float32Array(cols * rows * 3), nor = new Float32Array(cols * rows * 3), thin = new Float32Array(cols * rows), clear = new Float32Array(cols * rows), wave = new Float32Array(cols * rows * 2);
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('color', new THREE.BufferAttribute(col, 3));
  g.setAttribute('normal', new THREE.BufferAttribute(nor, 3));
  g.setAttribute('aThin', new THREE.BufferAttribute(thin, 1));   // 0..1 how thin the water is here (the lip glows through)
  g.setAttribute('aClear', new THREE.BufferAttribute(clear, 1));  // 0..1 shallow enough to see the sand through
  g.setAttribute('aWave', new THREE.BufferAttribute(wave, 2));   // metres along the profile from the trough (the way the water flows), and 0..1 white water
  const idx: number[] = [];
  for (let i = 0; i < cols - 1; i++) for (let j = 0; j < rows - 1; j++) {
    const a = i * rows + j, b = (i + 1) * rows + j;
    idx.push(a, b, a + 1, b, b + 1, a + 1);
  }
  g.setIndex(idx);
  return { g, pos, col, nor, thin, clear, wave };
}

/** Normals straight from each column's profile (perpendicular to it in the cross-section), far cheaper than recomputing them
 *  from the triangles every frame (that was half the frame's wave cost). */
function profileNormals(pos: Float32Array, nor: Float32Array, i: number, rows: number) {
  let lz = 0, ly = 1;
  for (let j = 0; j < rows; j++) {
    const a = (i * rows + Math.max(0, j - 1)) * 3, b = (i * rows + Math.min(rows - 1, j + 1)) * 3;
    const tz = pos[b + 2] - pos[a + 2], ty = pos[b + 1] - pos[a + 1], l = Math.hypot(tz, ty);
    if (l > 1e-5) { lz = ty / l; ly = -tz / l; }   // folded rows (the lip's edge) keep the last good normal
    const o = (i * rows + j) * 3; nor[o] = 0; nor[o + 1] = ly; nor[o + 2] = lz;
  }
}

/** The x of every column for a rider at riderX (see the tiers above). */
function columnXs(riderX: number, out: Float64Array) {
  const n0 = Math.floor(riderX) - NEAR_B, b0 = Math.floor((n0 - 1) / FAR) * FAR, f0 = Math.ceil((n0 + NEAR_B + NEAR_F) / FAR) * FAR;
  for (let k = 0; k < BACK_N; k++) out[k] = b0 - (BACK_N - 1 - k) * FAR;
  for (let k = 0; k < NEAR_B + NEAR_F; k++) out[BACK_N + k] = n0 + k;
  for (let k = 0; k < FWD_N; k++) out[BACK_N + NEAR_B + NEAR_F + k] = f0 + k * FAR;
}

/** sunDir: toward the sun (world). */
/** Billows of white water and mist: soft camera-facing puffs thrown off the lip all along the breaking section and blown up out of
 *  the foam ball, growing and thinning as they drift back. One draw call. */
function createBillows(scene: THREE.Scene, sunDir: THREE.Vector3) {
  const N = 230, S = 128, cv = document.createElement('canvas'); cv.width = cv.height = S;
  const g = cv.getContext('2d')!, im = g.createImageData(S, S);
  const n2 = (x: number, y: number) => { const X = Math.floor(x), Y = Math.floor(y), u = x - X, v = y - Y, U = u * u * (3 - 2 * u), V = v * v * (3 - 2 * v), h = (a: number, b: number) => hash(a * 7.3 + b * 131.7);
    return (h(X, Y) * (1 - U) + h(X + 1, Y) * U) * (1 - V) + (h(X, Y + 1) * (1 - U) + h(X + 1, Y + 1) * U) * V; };
  for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) {   // a torn, lumpy puff lit from above
    const r = Math.hypot(x - S / 2, y - S / 2) / (S / 2), f = n2(x / 21, y / 21) * 0.5 + n2(x / 9, y / 9) * 0.3 + n2(x / 4, y / 4) * 0.2;
    const a = Math.max(0, Math.min(1, (1 - r) * 1.9 - (1 - f) * 0.95)), o = (y * S + x) * 4, l = 205 + 50 * Math.min(1, f + (1 - y / S) * 0.45);
    im.data[o] = l * 0.95; im.data[o + 1] = l * 0.985; im.data[o + 2] = l; im.data[o + 3] = a * 255;
  }
  g.putImageData(im, 0, 0);
  const tex = new THREE.CanvasTexture(cv); tex.colorSpace = THREE.SRGBColorSpace;
  const geo = new THREE.PlaneGeometry(1, 1), alpha = new Float32Array(N); geo.setAttribute('aA', new THREE.InstancedBufferAttribute(alpha, 1));
  const mat = new THREE.MeshBasicNodeMaterial({ transparent: true, depthWrite: false, fog: true });
  const smp = texture(tex); mat.colorNode = smp.rgb.mul(0.97); mat.opacityNode = smp.a.mul(attribute('aA', 'float'));
  const mesh = new THREE.InstancedMesh(geo, mat, N); mesh.frustumCulled = false; mesh.renderOrder = 5; scene.add(mesh); void sunDir;
  const p = new Float32Array(N * 3), v = new Float32Array(N * 3), age = new Float32Array(N).fill(9), life = new Float32Array(N).fill(1), size = new Float32Array(N), rot = new Float32Array(N), op = new Float32Array(N);
  let next = 0, acc = 0; const m = new THREE.Matrix4(), q = new THREE.Quaternion(), qr = new THREE.Quaternion(), P = new THREE.Vector3(), Sc = new THREE.Vector3(), Z = new THREE.Vector3(0, 0, 1);
  const add = (x: number, y: number, z: number, vx: number, vy: number, vz: number, sz: number, l: number, o: number) => { const k = next++ % N; p.set([x, y, z], k * 3); v.set([vx, vy, vz], k * 3); age[k] = 0; life[k] = l; size[k] = sz; rot[k] = Math.random() * 6.3; op[k] = o; };
  const R = Math.random;
  return (curlX: number, cam: THREE.Camera, dt: number) => {
    acc += dt * 95;
    while (acc > 1) {
      acc--; const pick = R();
      if (pick < 0.45) {          // the foam ball: where the lip lands and just behind it, bursting up and out toward the beach
        const x = curlX - 6 * R() ** 1.4 + 1, rr = radiusAt(x); add(x, 0.2 + R() * rr * 1.1, (R() - 0.35) * rr * 1.7, 2 + R() * 4, 1.2 + R() * 3.2, (R() - 0.3) * 2.5, 0.9 + R() * 1.3, 0.8 + R() * 0.9, 0.85);
      } else if (pick < 0.75) {   // the wind tearing mist off the top of the lip and blowing it back over the wave
        const d = 24 * R() ** 1.2, x = curlX + d, rr = radiusAt(x); add(x, rr * 2.05 + R() * 0.2, (R() - 0.55) * rr, -1 + R() * 2, 0.8 + R() * 1.6, -2.5 - R() * 3, 0.5 + R() * 0.9, 0.9 + R() * 0.8, 0.4);
      } else {                    // the broken wave rolling on behind
        const x = curlX - 5 - 22 * R(), rr = radiusAt(x) * 0.7; add(x, 0.2 + R() * rr * 1.5, (R() - 0.25) * rr * 2.6, 1 + R() * 2, 0.6 + R() * 1.4, R() * 1.5, 1.2 + R() * 1.6, 1.1 + R(), 0.7);
      }
    }
    cam.getWorldQuaternion(q);
    for (let k = 0; k < N; k++) {
      age[k] += dt; const u = age[k] / life[k];
      if (u >= 1) { m.makeScale(0, 0, 0); mesh.setMatrixAt(k, m); continue; }
      v[k * 3 + 1] -= 3.2 * dt; for (let a = 0; a < 3; a++) { v[k * 3 + a] *= 1 - 0.7 * dt; p[k * 3 + a] += v[k * 3 + a] * dt; }
      P.fromArray(p, k * 3); const z = size[k] * (0.7 + 1.5 * u); Sc.set(z, z, 1); qr.setFromAxisAngle(Z, rot[k] + u * 0.4).premultiply(q);
      const near = Math.min(1, Math.max(0, (P.distanceTo(cam.position) - 1.6) / 2.5));   // never a white-out right on the lens
      alpha[k] = op[k] * Math.min(1, u * 8) * (1 - u) ** 1.1 * near; m.compose(P, qr, Sc); mesh.setMatrixAt(k, m);
    }
    mesh.instanceMatrix.needsUpdate = true; geo.attributes.aA.needsUpdate = true;
  };
}

/** Photo water: real photographs of sea foam laid on the wave and carried along by its flow (up the face, over with the lip), so
 *  the detail is a camera's, not a formula's. foamUrl: churning white water from above; laceUrl: thin foam lace on dark water. */
export interface PhotoWater { foam: THREE.Texture; lace: THREE.Texture }
export type { PhotoWater as WaterPictures };
export function loadPhotoWater(foamUrl: string, laceUrl: string): PhotoWater {
  const l = new THREE.TextureLoader(); l.setCrossOrigin('anonymous');
  const t = (u: string) => { const x = l.load(u); x.wrapS = x.wrapT = THREE.MirroredRepeatWrapping; x.colorSpace = THREE.SRGBColorSpace; x.anisotropy = 8; return x; };
  return { foam: t(foamUrl), lace: t(laceUrl) };
}

/** The same water without downloads: foam drawn once at start-up into two small tiling pictures, from noise that wraps at the edges
 *  (so it repeats without seams). lace = thin veins of foam (ridges of the noise), churn = thick lumpy white water. */
export function drawnWater(S = 256): PhotoWater {
  const P = 8, h = (x: number, y: number, o: number) => { const s = Math.sin(((x % P + P) % P) * 127.1 + ((y % P + P) % P) * 311.7 + o * 74.7) * 43758.5453; return s - Math.floor(s); };
  const vn = (x: number, y: number, o: number, per: number) => {   // value noise that tiles every `per` cells
    const X = Math.floor(x), Y = Math.floor(y), u = x - X, v = y - Y, U = u * u * (3 - 2 * u), V = v * v * (3 - 2 * v), w = (a: number, b: number) => h(((a % per) + per) % per, ((b % per) + per) % per, o);
    return (w(X, Y) * (1 - U) + w(X + 1, Y) * U) * (1 - V) + (w(X, Y + 1) * (1 - U) + w(X + 1, Y + 1) * U) * V;
  };
  const fbm = (x: number, y: number, o: number) => { let a = 0, f = 1, t = 0; for (let k = 0; k < 5; k++) { a += vn(x * f, y * f, o + k, P * f) / f ** 0.85; t += 1 / f ** 0.85; f *= 2; } return a / t; };
  const pic = (fn: (x: number, y: number) => number) => {
    const c = document.createElement('canvas'); c.width = c.height = S; const g = c.getContext('2d')!, im = g.createImageData(S, S);
    for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) { const l = Math.max(0, Math.min(255, fn(x / S * P, y / S * P) * 255)), o = (y * S + x) * 4; im.data[o] = im.data[o + 1] = im.data[o + 2] = l; im.data[o + 3] = 255; }
    g.putImageData(im, 0, 0); const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; return t;
  };
  return {
    lace: pic((x, y) => { const r = 1 - Math.abs(fbm(x, y, 1) * 2 - 1), r2 = 1 - Math.abs(fbm(x * 2 + 3, y * 2, 7) * 2 - 1); return Math.pow(r, 9) * 0.85 + Math.pow(r2, 14) * 0.5 + 0.18 * fbm(x * 3, y * 3, 11); }),
    foam: pic((x, y) => { const a = fbm(x, y, 21), b = fbm(x * 3 + 1, y * 3, 33); return Math.pow(Math.max(0, a * 1.15 - 0.08), 1.4) * 1.1 + b * 0.35 - Math.pow(1 - Math.abs(fbm(x * 1.5, y * 1.5, 41) * 2 - 1), 6) * 0.35; }),
  };
}

export function createWave(scene: THREE.Scene, sunDir = new THREE.Vector3(0.35, 1, 0.55).normalize(), photo?: PhotoWater) {
  const face = strip(COLS, ROWS), back = strip(COLS, BROWS);
  const xs = new Float64Array(COLS);
  // sunlight through the water: the colour glows a little on its own, so the inside of the tube reads bright turquoise, not black
  const mat = waterMaterial(sunDir, photo);
  // the back of the wave shows only from the sea side: from inside the barrel it used to show through at the crest as a blue stripe
  const backMat = waterMaterial(sunDir, photo); backMat.side = THREE.FrontSide;
  const faceMesh = new THREE.Mesh(face.g, mat), backMesh = new THREE.Mesh(back.g, backMat);
  faceMesh.frustumCulled = false; backMesh.frustumCulled = false; faceMesh.receiveShadow = true;
  scene.add(faceMesh, backMesh);

  // the flat sea in front (toward the shore) and behind
  // the open sea out behind the wave: the same water as the wave (Fresnel sky, ripples, glints), deepening with distance
  const seaG = new THREE.PlaneGeometry(1200, 600, 24, 12);
  { const n = seaG.attributes.position.count, col = new Float32Array(n * 3), thin = new Float32Array(n), c = new THREE.Color();
    for (let i = 0; i < n; i++) { const far = Math.min(1, Math.abs(seaG.attributes.position.getY(i) - 300) / 600); c.set(0x177a93).lerp(new THREE.Color(0x0f5f7a), far); col.set([c.r, c.g, c.b], i * 3); }
    seaG.setAttribute('color', new THREE.BufferAttribute(col, 3)); seaG.setAttribute('aThin', new THREE.BufferAttribute(thin, 1)); seaG.setAttribute('aClear', new THREE.BufferAttribute(new Float32Array(n), 1)); }
  const sea = new THREE.Mesh(seaG, waterMaterial(sunDir));
  sea.rotation.x = -Math.PI / 2; sea.position.set(0, -0.35, -300); scene.add(sea);   // out behind the wave, below the back's foot so they never fight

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
    columnXs(riderX, xs);
    for (let i = 0; i < COLS; i++) {
      const x = xs[i], d = x - curlX, R0 = faceR(x, d), span1 = i > 0 ? x - xs[i - 1] : 1;
      const broken = d < 0;
      // behind the curl the barrel closes into whitewater over a few metres (no hard seam at the curl): the lip comes down,
      // the foam takes over, and further back the heap slumps lower and its foam runs in over the flats toward the beach
      const foamK = broken ? Math.min(1, -d / 3.5) : 0;
      const R = d < -1.5 ? R0 * (0.5 + 0.5 * Math.exp((d + 1.5) / 4)) : R0;
      const span = broken ? spanAt(0.01) + (spanAt(-1) - spanAt(0.01)) * Math.min(1, -d / 5) : spanAt(d);
      let lastZ = 0, lastY = 0, topZ = 0, topY = 0;
      for (let j = 0; j < ROWS; j++) {
        let z: number, y: number, k: number;   // k: 0 = deep trough .. 1 = lip edge
        if (j < FLAT) {
          const u = j / (FLAT - 1);
          // the flat water from just under the beach's edge to the trough (the board skims this at y = 0)
          z = (SHORE + 0.8) * (1 - u) ** 1.5; y = 0; k = 0;
        } else {
          // every column uses the same angle per row (so neighbouring columns line up row for row, with no long stretched
          // triangles where the span changes, as at the curl); rows past this column's span fold onto its lip edge
          const u = (j - FLAT) / (FACE - 1), a = -Math.PI / 2 - Math.min(u * SPAN_MAX, span);
          [z, y] = profilePoint(a, R, span);
          k = Math.min(1, (u * SPAN_MAX) / span);
          if (broken) {   // lumpy foam
            const n = (noise1(x * 0.7 + t * 2.1 + j * 0.3) - 0.5) * foamK;
            z += n * 0.5; y += Math.abs(n) * 0.6 * Math.sin(Math.min(1, u * SPAN_MAX / span) * Math.PI);
          } else {
            // ripples running up the face
            const w = (0.018 * Math.sin(u * 22 - t * 5 + x * 0.4) + 0.01 * Math.sin(x * 1.3 + t * 2)) * Math.min(1, u * 6);
            z += w * -Math.cos(a); y += w * -Math.sin(a);
          }
        }
        const o = (i * ROWS + j) * 3;
        face.pos[o] = x; face.pos[o + 1] = y; face.pos[o + 2] = z;
        // colour
        if (j < FLAT) {
          // the flat water: varied, not one flat colour, and it darkens into the trough over the last 4 m so the face rises out
          // of it in one curve with no crease
          const n = noise1(x * 0.23 + z * 0.4 + t * 0.15), n2 = noise1(x * 0.9 - z * 0.7 - t * 0.6);
          tmp.copy(flatC).multiplyScalar(0.9 + 0.14 * n + 0.06 * n2).lerp(shallowC, Math.min(1, Math.max(0, (z - 2) / 9))).lerp(deep, Math.max(0, 1 - z / 4) * 0.9);
          face.clear[i * ROWS + j] = broken ? 0 : Math.min(1, Math.max(0, (z - 1.5) / 8));
          if (broken) tmp.lerp(foam, foamK * Math.max(0, Math.min(1, 1.4 - z / (2.5 - d * 0.35))) * (0.75 + 0.25 * noise1(x * 0.5 + z)));
        } else {
          // along the profile: ang = 0 in the trough, pi at the crest, then the lip throwing over and falling to its landing
          const ang = Math.min((j - FLAT) / (FACE - 1) * SPAN_MAX, span), flow = Math.sin(ang * 7 - t * 6 + noise1(x * 0.35) * 6);
          if (ang <= Math.PI) {
            // the face: deep in the trough, clearer up the face, glowing thin and turquoise near the crest where the sun comes through
            const h = ang / Math.PI;
            if (h < 0.45) tmp.copy(deep).lerp(mid, h / 0.45); else tmp.copy(mid).lerp(lipC, (h - 0.45) / 0.55);
            tmp.multiplyScalar(1 + 0.06 * flow);
          } else {
            // the curtain: thin and bright as it leaves the crest, thickening and darker as it falls, with streaks running down it
            const c = Math.min(1, (ang - Math.PI) / Math.max(0.3, span - Math.PI));
            tmp.copy(lipC).lerp(curtain, c * 0.85).multiplyScalar(1 + 0.1 * Math.sin(ang * 11 + t * 9 + noise1(x * 0.6 + c * 3) * 5));
          }
          const edge = Math.max(0, (k - 0.92) / 0.08);         // foam where the lip lands
          const pitch = Math.max(0, 1 - d / 2.5) * Math.max(0, (k - 0.55) / 0.45);   // the lip about to land: white
          tmp.lerp(foam, Math.min(1, edge * 0.8 * (0.6 + 0.4 * noise1(x * 1.7 + t * 3)) + pitch * 0.7));
          if (broken) tmp.lerp(foam, Math.min(1, 0.35 + foamK * 0.65)).lerp(lipC, 0.12 * noise1(x + j));
        }
        face.col[o] = tmp.r; face.col[o + 1] = tmp.g; face.col[o + 2] = tmp.b;
        // thin water: up the face it thins toward the crest; the thrown lip is thinnest leaving the crest, thicker as it falls
        { const ang = j < FLAT ? 0 : Math.min((j - FLAT) / (FACE - 1) * SPAN_MAX, span);
          face.thin[i * ROWS + j] = broken ? 0.1 : ang <= Math.PI ? Math.max(0, (ang / Math.PI - 0.55) / 0.45) : 1 - 0.55 * Math.min(1, (ang - Math.PI) / Math.max(0.3, span - Math.PI)); }
        lastZ = z; lastY = y;
        { const ang = j < FLAT ? 0 : Math.min((j - FLAT) / (FACE - 1) * SPAN_MAX, span), q = (i * ROWS + j) * 2;
          // white water: the lip's falling edge, thickening toward the curl; everything behind the curl; its foam running out over the flats
          const edge = Math.max(0, (k - 0.9) / 0.1), lip = Math.max(edge * 0.85, Math.max(0, (ang - Math.PI * 1.35) / (Math.PI * 0.5)) * 0.6 * Math.min(1, Math.max(0, 1.1 - d / 14)));   // white only at the falling edge, and thicker right by the curl
          face.wave[q] = j < FLAT ? -z : ang * R;
          face.wave[q + 1] = broken ? (j < FLAT ? foamK * Math.max(0, Math.min(1, 1.5 - z / (3 - d * 0.5))) : Math.min(1, 0.7 + foamK * 0.6)) : j < FLAT ? 0.35 * Math.max(0, 1 - d / 5) : Math.min(1, lip); }
        // the crest: half a turn round from the trough (straight over the barrel's axis); a broken column ends below it
        if (j === FLAT + Math.round((FACE - 1) * Math.min(1, Math.PI / SPAN_MAX, span / SPAN_MAX))) { topZ = z; topY = y; }
      }
      // back of the wave: from the top of the crest down behind it
      if (topY === 0) { topZ = lastZ; topY = lastY; }
      for (let j = 0; j < BROWS; j++) {
        const u = j / (BROWS - 1), o = (i * BROWS + j) * 3;
        // out of the crest and down the back to the sea behind, always outside the face's circle (so it never shows inside the tube)
        const sm = u * u * (3 - 2 * u);
        back.pos[o] = x; back.pos[o + 1] = (topY + 0.36) * (1 - sm) - 0.36; back.pos[o + 2] = topZ - R0 * (0.12 * Math.min(1, u * 8) + 3.4 * u);
        tmp.copy(broken ? foam : mid).lerp(flatC, u); back.col[o] = tmp.r; back.col[o + 1] = tmp.g; back.col[o + 2] = tmp.b;
        back.wave[(i * BROWS + j) * 2] = -u * 3.4 * R0; back.wave[(i * BROWS + j) * 2 + 1] = broken ? Math.max(0.15, 1 - u * 1.1) : Math.max(0, 0.5 - u * 3);
      }
      profileNormals(face.pos, face.nor, i, ROWS); profileNormals(back.pos, back.nor, i, BROWS);
      // spray: off the lip just ahead of the curl, and the foam ball exploding where it lands
      if (!broken && d < 22 && Math.random() < 0.5 * dt * 60 * span1) {
        const [lz, ly] = profilePoint(-Math.PI / 2 - span, R, span);
        emit(x, ly, lz, (Math.random() - 0.3) * 1.5, 0.5 + Math.random(), -1 - Math.random() * 2, 0.6 + Math.random() * 0.5);
      }
      if (d > -3 && d < 0.5 && Math.random() < 3 * dt * 60 * span1) {
        emit(x + Math.random(), 0.3 + Math.random() * R0, (Math.random() - 0.3) * R0 * 1.4, 2 + Math.random() * 4, 1 + Math.random() * 3, (Math.random() - 0.5) * 3, 0.5 + Math.random() * 0.6);
      }
    }
    face.g.attributes.position.needsUpdate = true; face.g.attributes.color.needsUpdate = true; face.g.attributes.aThin.needsUpdate = true; face.g.attributes.aClear.needsUpdate = true; face.g.attributes.aWave.needsUpdate = true; back.g.attributes.aWave.needsUpdate = true;
    back.g.attributes.position.needsUpdate = true; back.g.attributes.color.needsUpdate = true;
    face.g.attributes.normal.needsUpdate = true; back.g.attributes.normal.needsUpdate = true;
    sea.position.x = riderX;
    for (let k = 0; k < N; k++) {
      if (life[k] <= 0) { sp[k * 3 + 1] = -50; continue; }
      life[k] -= dt; sv[k * 3 + 1] -= 9.81 * dt * 0.6;
      sp[k * 3] += sv[k * 3] * dt; sp[k * 3 + 1] += sv[k * 3 + 1] * dt; sp[k * 3 + 2] += sv[k * 3 + 2] * dt;
      if (sp[k * 3 + 1] < 0) life[k] = 0;
    }
    sprayG.attributes.position.needsUpdate = true;
  }
  const billows = photo ? createBillows(scene, sunDir) : undefined;
  return { update, emit, TAU, billows };
}

// ---- the beach: wet sand with a glassy film at the waterline, dry sand rising up to the dunes ----
const BCOLS = 300, SROWS = 30, BSTEP = 2, BPERIOD = 40;
export const BEACH_TOP = SHORE + 62;   // z where the dunes start
export function createBeach(scene: THREE.Scene, sunDir = new THREE.Vector3(0.35, 1, 0.55).normalize()) {
  const g = new THREE.BufferGeometry();
  const pos = new Float32Array(BCOLS * SROWS * 3), col = new Float32Array(BCOLS * SROWS * 3), wetA = new Float32Array(BCOLS * SROWS), idx: number[] = [];
  const dry = new THREE.Color(0xeadcbc), wet = new THREE.Color(0xa88f68), dune = new THREE.Color(0xd9c9a2), c = new THREE.Color();
  const per = (x: number) => noise1(((x % BPERIOD) + BPERIOD) % BPERIOD * 0.5) * 0.5 + noise1((((x * 2.3) % BPERIOD) + BPERIOD) % BPERIOD) * 0.5;
  for (let i = 0; i < BCOLS; i++) for (let j = 0; j < SROWS; j++) {
    const x = (i - BCOLS / 2) * BSTEP, u = j / (SROWS - 1);
    const z = -1 + u ** 1.6 * (BEACH_TOP + 30 + 1);   // from under the trough (the sea floor you see through the shallows) up to the dunes
    let y = (z - SHORE) * BEACH_SLOPE;                      // under the water too, so the shore line is a clean edge
    if (z > BEACH_TOP) y += (1 - Math.cos(Math.min(1, (z - BEACH_TOP) / 18) * Math.PI)) * 2.4 * (0.7 + 0.6 * per(x + 7));   // dunes
    const o = (i * SROWS + j) * 3; pos[o] = x; pos[o + 1] = y; pos[o + 2] = z;
    const n = per(x + z * 0.7);
    if (z < SHORE + SHEET + 1.5) c.copy(wet).lerp(dry, Math.max(0, (z - SHORE - SHEET) / 1.5));
    else if (z > BEACH_TOP) c.copy(dry).lerp(dune, Math.min(1, (z - BEACH_TOP) / 10));
    else c.copy(dry);
    c.multiplyScalar(0.94 + 0.1 * n); col.set([c.r, c.g, c.b], o);
    wetA[i * SROWS + j] = z < SHORE + SHEET ? 1 : Math.max(0, 1 - (z - SHORE - SHEET) / 3);   // wet and glassy at the waterline, drying up the beach
  }
  for (let i = 0; i < BCOLS - 1; i++) for (let j = 0; j < SROWS - 1; j++) { const a = i * SROWS + j, b = (i + 1) * SROWS + j; idx.push(a, a + 1, b, b, a + 1, b + 1); }
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('color', new THREE.BufferAttribute(col, 3)); g.setAttribute('aWet', new THREE.BufferAttribute(wetA, 1)); g.setIndex(idx); g.computeVertexNormals();
  const sand = new THREE.Mesh(g, sandMaterial(sunDir));
  sand.receiveShadow = true; sand.frustumCulled = false; scene.add(sand);
  // the swash: a thin glassy sheet over the wet sand whose edge runs up and back, with a line of foam at the top
  const film = new THREE.Mesh(new THREE.PlaneGeometry(BCOLS * BSTEP, 1, 1, 1), new THREE.MeshPhysicalMaterial({ color: 0x7cc4cc, roughness: 0.02, metalness: 0.1, transparent: true, opacity: 0.32, clearcoat: 1, depthWrite: false }));
  film.rotation.x = -Math.PI / 2 - Math.atan(BEACH_SLOPE); scene.add(film);
  const foamLine = new THREE.Mesh(new THREE.PlaneGeometry(BCOLS * BSTEP, 0.35), new THREE.MeshStandardMaterial({ color: 0xf4f8f6, roughness: 0.8, transparent: true, opacity: 0.85, depthWrite: false }));
  foamLine.rotation.x = film.rotation.x; scene.add(foamLine);
  return {
    update(riderX: number, t: number) {
      const ox = Math.round(riderX / BPERIOD) * BPERIOD; sand.position.x = ox; film.position.x = ox; foamLine.position.x = ox;
      const edge = SHORE + SHEET * (0.7 + 0.3 * Math.sin(t * 0.55)), z0 = SHORE - 0.5, len = edge - z0;
      film.scale.y = len / Math.cos(Math.atan(BEACH_SLOPE));
      film.position.set(ox, (z0 + len / 2 - SHORE) * BEACH_SLOPE + 0.012, z0 + len / 2);
      foamLine.position.set(ox, (edge - SHORE) * BEACH_SLOPE + 0.016, edge);
    },
  };
}

// ---- the water's look, per pixel (three.js TSL; formulas after three.js's MIT ocean examples and the open water shaders in
// docs/SKIM-PHYSICS.md v0.31): Schlick Fresnel reflection of the sky, wind ripples that move up the face (analytic sine
// normals: cheap on a phone), a sharp sun glint, and sunlight glowing through the thin lip (subsurface scatter) ----
function waterMaterial(sunDir: THREE.Vector3, photo?: PhotoWater) {
  const mat = new THREE.MeshStandardNodeMaterial({ vertexColors: true, roughness: 0.22, metalness: 0.0, side: THREE.DoubleSide });
  const L = uniform(sunDir.clone());
  const P = positionWorld, V = normalize(cameraPosition.sub(P));
  const N0 = normalize(normalWorld.mul(faceDirection));
  // ripples: four travelling waves in 3D (so they run up the curved face too), wavelengths 0.7-3 m; their slopes tilt the normal
  const waves: [number, number, number, number, number, number][] = [   // dir x, y, z, wavenumber k, speed, slope amplitude
    [0.31, 0.77, -0.56, 2.7, 2.6, 0.05], [-0.62, 0.33, -0.71, 4.3, 3.3, 0.04], [0.87, 0.13, 0.47, 6.1, 3.9, 0.03],
    [-0.23, 0.91, 0.35, 9.7, 5.2, 0.022], [0.55, -0.45, 0.7, 13.3, 6.1, 0.016], [-0.8, -0.2, -0.56, 17.9, 7.0, 0.012],
  ];
  // a slow patchiness over everything, so the ripples come and go in gusts instead of lining up into rings
  const gust = sin(dot(P, vec3(0.13, 0.21, 0.17)).add(time.mul(0.35))).mul(0.5).add(sin(dot(P, vec3(-0.19, 0.08, 0.27)).sub(time.mul(0.22))).mul(0.5)).mul(0.5).add(0.6);
  let g = vec3(0, 0, 0);
  for (const [x, y, z, k, w, a] of waves) {
    const d = vec3(x, y, z).normalize();
    g = g.add(d.mul(cos(dot(P, d).mul(k).sub(time.mul(w)).add(sin(dot(P, d.yzx).mul(k * 0.37)).mul(1.3))).mul(a)));
  }
  g = g.mul(gust);
  const fade = saturate(float(1).sub(P.sub(cameraPosition).length().sub(6).div(22)));   // ripples fade out by ~28 m (no rings, no sparkle)
  const gT = g.sub(N0.mul(dot(g, N0))).mul(fade);
  const N = normalize(N0.sub(gT));
  const NdV = max(dot(N, V), 0);
  const F = float(0.02).add(float(0.98).mul(pow(float(1).sub(NdV), 5))).min(0.85);   // Schlick, water F0 = 0.02, capped at grazing
  // the sky (no envmap): horizon to zenith; reflections that point down see the darker sea
  const R = reflect(V.negate(), N);
  const sky = mix(vec3(0.66, 0.84, 0.91), vec3(0.32, 0.6, 0.82), pow(saturate(R.y), 0.45));
  const seaRefl = vec3(0.05, 0.3, 0.38);
  const refl = mix(seaRefl, sky, saturate(R.y.mul(4).add(0.6)));
  const H = normalize(L.add(V));
  const glint = pow(max(dot(N, H), 0), 420).mul(5).mul(fade.mul(0.7).add(0.3));
  const thin = attribute('aThin', 'float');
  const sss = pow(saturate(dot(V, normalize(L.add(N.mul(0.35))).negate())), 4).mul(thin).mul(1.6);
  const body = vertexColor();
  // the shallows are clear: you see the rippled sand through them (opacity falls toward the waterline)
  const clr = attribute('aClear', 'float');
  mat.transparent = true; mat.opacityNode = float(1).sub(clr.mul(0.62)).add(F.mul(clr).mul(0.5)).min(1);
  mat.colorNode = body.mul(float(1).sub(F));
  mat.emissiveNode = body.mul(0.26).mul(float(1).sub(F))
    .add(refl.mul(F))
    .add(vec3(1.0, 0.97, 0.88).mul(glint))
    .add(vec3(0.12, 0.68, 0.58).mul(sss).add(body.mul(thin.mul(0.18))));
  if (photo) {
    const w = attribute('aWave', 'vec2'), arc = w.x, white = w.y, x = P.x;
    // two layers of each photo at different sizes and speeds, so the repeat never shows; both slide the way the water moves
    const wob = sin(x.mul(0.7).add(arc.mul(0.9))).mul(0.12);
    const lace1 = texture(photo.lace, vec2(x.mul(0.13).add(wob.mul(0.2)), arc.mul(0.045).sub(time.mul(0.075)))).rgb, lace2 = texture(photo.lace, vec2(x.mul(0.31).add(0.37), arc.mul(0.085).sub(time.mul(0.13)))).rgb;
    const churn1 = texture(photo.foam, vec2(x.mul(0.17).add(wob.mul(0.3)), arc.mul(0.12).sub(time.mul(0.28)))).rgb, churn2 = texture(photo.foam, vec2(x.mul(0.41).add(0.21), arc.mul(0.27).sub(time.mul(0.45)))).rgb;
    const lum = (c: typeof lace1) => dot(c, vec3(0.3, 0.59, 0.11));
    // dark, deep water that only turns turquoise where it is thin and the sun is behind it
    const deepW = mix(vec3(0.004, 0.022, 0.045), vec3(0.01, 0.11, 0.15), saturate(arc.div(7))), glow = vec3(0.03, 0.42, 0.42).mul(thin.mul(thin)).mul(0.55);
    const grain = lum(lace1).mul(0.6).add(lum(lace2).mul(0.4));
    const lace = saturate(grain.sub(0.36).mul(3.2)).mul(saturate(float(0.25).add(arc.mul(0.12)))).mul(0.55);
    const churn = lum(churn1).mul(0.55).add(lum(churn2).mul(0.45));
    // the photo itself decides where the foam breaks up: thick where it is bright, torn open to dark water where it is not
    const cover = saturate(white.mul(2.3).add(churn.sub(0.55).mul(2.6)).mul(saturate(white.mul(6))));
    const waterC = deepW.add(deepW.mul(grain.mul(2.6))).add(glow.mul(grain.mul(1.2).add(0.4)));
    const foamC = mix(vec3(0.17, 0.27, 0.34), vec3(0.93, 0.96, 0.97), saturate(churn.mul(1.75).sub(0.18)));
    const sunSide = saturate(dot(N0, L).mul(0.5).add(0.62));
    const wet = waterC.mul(float(1).sub(F)).add(refl.mul(F).mul(0.62)).add(vec3(1.0, 0.97, 0.88).mul(glint));
    mat.colorNode = vec3(0, 0, 0); mat.roughnessNode = float(1);
    mat.emissiveNode = mix(mix(wet, vec3(0.62, 0.76, 0.8).mul(sunSide), lace), foamC.mul(sunSide), cover);
    mat.opacityNode = max(float(1).sub(clr.mul(0.62)).add(F.mul(clr).mul(0.5)), cover).min(1);
  }
  return mat;
}

// wet sand: dry sand is matte; the wet band at the waterline goes glassy, mirrors the sky at a low angle and flares where the
// low sun hits it (both reference clips' look)
function sandMaterial(sunDir: THREE.Vector3) {
  const mat = new THREE.MeshStandardNodeMaterial({ vertexColors: true, roughness: 0.95, metalness: 0 });
  const wet = attribute('aWet', 'float');
  const P = positionWorld, V = normalize(cameraPosition.sub(P)), N = normalize(normalWorld);
  const F = float(0.02).add(float(0.98).mul(pow(float(1).sub(max(dot(N, V), 0)), 5))).min(0.8);
  const R = reflect(V.negate(), N);
  const sky = mix(vec3(0.82, 0.9, 0.94), vec3(0.42, 0.66, 0.86), pow(saturate(R.y), 0.5));
  const L = uniform(sunDir.clone()), H = normalize(L.add(V));
  const flare = pow(max(dot(N, H), 0), 120).mul(2.2).add(pow(max(dot(N, H), 0), 12).mul(0.25));
  // sand you can almost feel: wind ripples running along the beach (crests parallel to the shore, bent by noise), finer ripples
  // on top, and a scatter of dark pebbles and shell bits
  const bend = mx_noise_float(vec3(P.x.mul(0.15), 0, P.z.mul(0.15))).mul(2.5);
  const ph = P.z.mul(30).add(bend.mul(3)).add(P.x.mul(3.1)), ph2 = P.z.mul(71).sub(P.x.mul(17)).add(bend.mul(5));
  const dz = cos(ph).mul(0.09).add(cos(ph2).mul(0.035)).mul(float(1).sub(wet.mul(0.7)));   // ripples about 20 cm apart, finer ones on top
  const near = saturate(float(1).sub(P.sub(cameraPosition).length().sub(3).div(14)));     // only close by (no stripes in the distance)
  const Nw = normalize(N.add(vec3(0, 0, dz.negate().mul(near))));
  mat.normalNode = normalize(cameraViewMatrix.mul(vec4(Nw, 0)).xyz);
  const peb = step(0.62, mx_noise_float(vec3(P.x.mul(5.5), 1.7, P.z.mul(5.5)))).mul(0.55).add(step(0.7, mx_noise_float(vec3(P.x.mul(17), 3.1, P.z.mul(17)))).mul(0.35));
  mat.roughnessNode = mix(float(0.95), float(0.16), wet);
  mat.colorNode = vertexColor().mul(mix(float(1), float(0.72), wet)).mul(float(1).sub(peb.mul(near.mul(0.6).add(0.4)))).mul(float(0.97).add(dz.mul(0.25)));
  mat.emissiveNode = sky.mul(F).mul(wet).mul(0.9).add(vec3(1.0, 0.95, 0.85).mul(flare).mul(wet));
  return mat;
}
