// Descent: a wingsuit flight down an endless mountainside. Turn into the caves, follow them through the rock and out of the cliff,
// and thread the gaps in the fences of jagged spires. ./world.ts is the mountain and the flight (pure maths, tested); this file
// draws it, reads the stick, follows with the camera and keeps the score.
import * as THREE from 'three/webgpu';
import { positionWorld, uniform, float, dot, clamp as tclamp, length, step as tstep } from 'three/tsl';
import { createLoop } from '../core/loop';
import * as W from './world';

type GPUDeviceLike = { addEventListener(t: string, f: (e: Event) => void): void };
const PHONE = matchMedia('(pointer: coarse)').matches || 'ontouchstart' in window;
const AUTO = /auto/.test(location.hash);          // #auto: the autopilot flies (for looking at the course)
const renderer = new THREE.WebGPURenderer({ antialias: true });
renderer.setPixelRatio(Math.min(devicePixelRatio, PHONE ? 1.5 : 2));
renderer.setSize(innerWidth, innerHeight);
renderer.toneMapping = THREE.ACESFilmicToneMapping;
document.body.appendChild(renderer.domElement);
for (const ev of ['gesturestart', 'gesturechange', 'gestureend', 'dblclick']) document.addEventListener(ev, (e) => e.preventDefault(), { passive: false });
document.addEventListener('touchmove', (e) => e.preventDefault(), { passive: false });

const DAY = new THREE.Color(0xf0c9a4), DARK = new THREE.Color(0x17121c);
const scene = new THREE.Scene();
scene.background = DAY.clone();
const fog = new THREE.Fog(DAY.clone(), 250, 3300); scene.fog = fog;
const camera = new THREE.PerspectiveCamera(72, innerWidth / innerHeight, 0.5, 9500);
addEventListener('resize', () => { renderer.setSize(innerWidth, innerHeight); camera.aspect = innerWidth / innerHeight; camera.updateProjectionMatrix(); });
const hemi = new THREE.HemisphereLight(0xcfe0ff, 0x6a4a3a, 1.15);
const sun = new THREE.DirectionalLight(0xffe2bd, 2.7);
const lamp = new THREE.PointLight(0xffc48a, 0, 520, 1.0);       // the glow you carry through the caves
scene.add(hemi, sun, sun.target, lamp);
const SUN = new THREE.Vector3(-0.55, 0.62, 0.56).normalize();

// sky: a dome that travels with the camera (untouched by the fog, so daylight shows through a cave mouth from inside)
const sky = (() => {
  const g = new THREE.SphereGeometry(9000, 24, 14), p = g.attributes.position, col = new Float32Array(p.count * 3);
  const top = new THREE.Color(0x27488c), mid = new THREE.Color(0x8fb0dc), c = new THREE.Color();
  for (let i = 0; i < p.count; i++) {
    const t = Math.max(0, p.getY(i) / 9000);
    if (t < 0.28) c.copy(DAY).lerp(mid, t / 0.28); else c.copy(mid).lerp(top, Math.min(1, (t - 0.28) / 0.6));
    col.set([c.r, c.g, c.b], i * 3);
  }
  g.setAttribute('color', new THREE.BufferAttribute(col, 3));
  const m = new THREE.Mesh(g, new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.BackSide, fog: false, depthWrite: false }));
  m.renderOrder = -1; m.frustumCulled = false; scene.add(m); return m;
})();

// ---- the ground: strips of mesh built ahead of the flyer; the cave mouths are cut out of it in the shader ----
const NCAP = 6;
const capA = Array.from({ length: NCAP }, () => uniform(new THREE.Vector4(0, -1e7, 0, 1)));
const capB = Array.from({ length: NCAP }, () => uniform(new THREE.Vector3(0, -1e7, 1)));
const groundMat = new THREE.MeshLambertNodeMaterial({ vertexColors: true, flatShading: true });
{
  let keep = float(1) as ReturnType<typeof float>;
  for (let i = 0; i < NCAP; i++) {
    const pa = positionWorld.sub(capA[i].xyz), ba = capB[i].sub(capA[i].xyz);
    const h = tclamp(dot(pa, ba).div(dot(ba, ba)), 0, 1);
    keep = keep.mul(tstep(capA[i].w, length(pa.sub(ba.mul(h))))) as ReturnType<typeof float>;
  }
  groundMat.opacityNode = keep; groundMat.alphaTest = 0.5;
}
const CH = 300, ROW = 10, ROWS = CH / ROW + 1, COLS = 77, AHEAD = 12;
const colOff = Array.from({ length: COLS }, (_, i) => { const t = (i / (COLS - 1)) * 2 - 1, a = Math.abs(t); return Math.sign(t) * (a * 270 + a * a * a * 1050); });
const chunkIndex = (() => { const ix: number[] = []; for (let r = 0; r < ROWS - 1; r++) for (let c = 0; c < COLS - 1; c++) { const a = r * COLS + c, b = a + 1, d = a + COLS, e = d + 1; ix.push(a, b, d, b, e, d); } return ix; })();
const chunks = new Map<number, THREE.Mesh>();
function buildChunk(i: number): THREE.Mesh {
  const pos = new Float32Array(ROWS * COLS * 3), col = new Float32Array(ROWS * COLS * 3);
  let n = 0;
  for (let r = 0; r < ROWS; r++) {
    const d = i * CH + r * ROW, cx = W.centreX(d), fy = W.floorY(d), z = -d;
    for (let c = 0; c < COLS; c++) {
      const x = cx + colOff[c], y = W.heightAt(x, z), rel = y - fy, g = W.fbm(x / 90 + 3, z / 90);
      const snow = W.smooth(400, 520, rel + (g - 0.47) * 220), scree = 1 - W.smooth(10, 60, rel);
      const band = 0.86 + 0.14 * Math.sin(y / 11 + g * 6);
      let cr = (0.40 + 0.22 * g) * band, cg = (0.33 + 0.17 * g) * band, cb = (0.30 + 0.13 * g) * band;
      cr += (0.56 - cr) * scree * 0.6; cg += (0.49 - cg) * scree * 0.6; cb += (0.42 - cb) * scree * 0.6;
      cr += (0.93 - cr) * snow; cg += (0.95 - cg) * snow; cb += (0.98 - cb) * snow;
      pos[n] = x; pos[n + 1] = y; pos[n + 2] = z; col[n] = cr; col[n + 1] = cg; col[n + 2] = cb; n += 3;
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('color', new THREE.BufferAttribute(col, 3));
  g.setIndex(chunkIndex); g.computeVertexNormals();
  const m = new THREE.Mesh(g, groundMat); m.frustumCulled = false; scene.add(m); return m;
}
function refreshChunks(d: number, budget: number) {
  const i0 = Math.floor(d / CH);
  for (const [i, m] of chunks) if (i < i0 - 1 || i > i0 + AHEAD) { scene.remove(m); m.geometry.dispose(); chunks.delete(i); }
  for (let i = i0 - 1; i <= i0 + AHEAD && budget > 0; i++) if (!chunks.has(i)) { chunks.set(i, buildChunk(i)); budget--; }
}

// ---- the tunnels ----
const tubeMat = new THREE.MeshLambertNodeMaterial({ vertexColors: true, flatShading: true, side: THREE.DoubleSide });
const tubes = new Map<number, THREE.Mesh>();
function buildTube(c: W.Cave): THREE.Mesh {
  const SEG = 18, STEP = 9, U0 = W.FACE_IN - 24, rings = Math.floor((W.FACE_OUT + 24 - U0) / STEP) + 1;   // drawn only from just outside one cliff to just outside the other
  const pos = new Float32Array(rings * (SEG + 1) * 3), col = new Float32Array(rings * (SEG + 1) * 3), ix: number[] = [];
  let n = 0;
  for (let i = 0; i < rings; i++) {
    const u = U0 + i * STEP, f = W.tubeFrame(c, u), R = W.tubeR(c, u);
    const day = Math.max(u < W.FACE_IN ? 1 : Math.exp(-(u - W.FACE_IN) / 130), u > W.FACE_OUT ? 1 : Math.exp(-(W.FACE_OUT - u) / 130));
    for (let j = 0; j <= SEG; j++) {
      const a = (j / SEG) * Math.PI * 2, jj = j % SEG, g = W.fbm(jj * 0.83 + c.k * 5.1, u / 27), rr = R * (1.02 + 0.17 * g);
      const cs = Math.cos(a) * rr, sn = Math.sin(a) * rr;
      pos[n] = f.p[0] + cs * f.s[0] + sn * f.n[0]; pos[n + 1] = f.p[1] + cs * f.s[1] + sn * f.n[1]; pos[n + 2] = f.p[2] + cs * f.s[2] + sn * f.n[2];
      const k = (0.55 + 0.9 * g) * (0.62 + 0.38 * day);
      col[n] = 0.44 * k; col[n + 1] = 0.36 * k; col[n + 2] = 0.37 * k; n += 3;
    }
  }
  for (let i = 0; i < rings - 1; i++) for (let j = 0; j < SEG; j++) { const a = i * (SEG + 1) + j, b = a + 1, d = a + SEG + 1, e = d + 1; ix.push(a, d, b, b, d, e); }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('color', new THREE.BufferAttribute(col, 3));
  g.setIndex(ix); g.computeVertexNormals();
  const m = new THREE.Mesh(g, tubeMat); m.frustumCulled = false; scene.add(m); return m;
}

// ---- spikes: one instanced jagged cone ----
const MAXS = 1000;   // three.js keeps up to 1000 instances in one uniform buffer (64 KB, the WebGPU limit); more would need another mesh
const spikeGeo = (() => {
  const g = new THREE.ConeGeometry(1, 1, 6, 3); g.translate(0, 0.5, 0);
  const p = g.attributes.position;
  for (let i = 0; i < p.count; i++) {
    const y = p.getY(i); if (y < 0.02 || y > 0.98) continue;
    const a = Math.atan2(p.getZ(i), p.getX(i)), k = 0.78 + 0.5 * W.rnd(Math.round(a * 3), Math.round(y * 9));
    p.setX(i, p.getX(i) * k); p.setZ(i, p.getZ(i) * k);
  }
  g.computeVertexNormals(); return g;
})();
const spikeMesh = new THREE.InstancedMesh(spikeGeo, new THREE.MeshLambertNodeMaterial({ flatShading: true }), MAXS);
spikeMesh.frustumCulled = false; spikeMesh.count = 0; scene.add(spikeMesh);
{ const c = new THREE.Color(1, 1, 1); for (let i = 0; i < MAXS; i++) spikeMesh.setColorAt(i, c); }

// ---- lights to follow: a string of glowing orbs down the safe line ----
const ORB_GAP = 30, MAXO = 200;
const orbMesh = new THREE.InstancedMesh(new THREE.IcosahedronGeometry(1.25, 1),
  new THREE.MeshBasicMaterial({ color: 0xffdf9a, transparent: true, opacity: 0.95, blending: THREE.AdditiveBlending, depthWrite: false, fog: false }), MAXO);
orbMesh.frustumCulled = false; orbMesh.count = 0; scene.add(orbMesh);
const orbs: { i: number; x: number; y: number; z: number }[] = [], got = new Set<number>();

const _m = new THREE.Matrix4(), _q = new THREE.Quaternion(), _s = new THREE.Vector3(), _v = new THREE.Vector3(), _a = new THREE.Vector3(), UP = new THREE.Vector3(0, 1, 0), _c = new THREE.Color();
let builtFor = -999;
/** Everything that belongs to the sections around section k: tunnels, mouths, spikes, orbs. */
function refreshSection(k: number) {
  if (k === builtFor) return; builtFor = k;
  let cap = 0, n = 0;
  for (const [i, m] of tubes) if (i < k - 1 || i > k + 3) { scene.remove(m); m.geometry.dispose(); tubes.delete(i); }
  for (let i = 0; i < NCAP; i++) capA[i].value.set(0, -1e7, 0, 1);
  for (let i = k - 1; i <= k + 3; i++) {
    const c = W.caveOf(i);
    if (c && cap + 2 <= NCAP) {
      if (!tubes.has(i)) tubes.set(i, buildTube(c));
      const set = (u0: number, u1: number, face: number) => { const a = W.tubeP(c, u0), b = W.tubeP(c, u1); capA[cap].value.set(a[0], a[1], a[2], W.tubeR(c, face)); capB[cap].value.set(b[0], b[1], b[2]); cap++; };
      set(W.FACE_IN - 24, W.FACE_IN + 36, W.FACE_IN); set(W.FACE_OUT - 36, W.FACE_OUT + 24, W.FACE_OUT);
    }
    const dark = !!c;
    for (const s of W.spikesOf(i)) {
      if (n >= MAXS) break;
      _a.set(s.ax, s.ay, s.az); _v.set(s.bx - s.ax, s.by - s.ay, s.bz - s.az);
      const len = _v.length(); _q.setFromUnitVectors(UP, _v.divideScalar(len)); _s.set(s.ra, len, s.ra);
      spikeMesh.setMatrixAt(n, _m.compose(_a, _q, _s));
      const t = 0.75 + 0.5 * s.tint, inCave = dark && !s.deco ? 0.5 : 1;
      spikeMesh.setColorAt(n, _c.setRGB(0.47 * t * inCave, 0.39 * t * inCave, 0.36 * t * inCave)); n++;
    }
  }
  spikeMesh.count = n; spikeMesh.instanceMatrix.needsUpdate = true; if (spikeMesh.instanceColor) spikeMesh.instanceColor.needsUpdate = true;
  orbs.length = 0;
  for (let i = Math.floor((k * W.SEC) / ORB_GAP); i * ORB_GAP < (k + 3) * W.SEC && orbs.length < MAXO; i++) {
    if (i < 3 || got.has(i)) continue;
    const d = i * ORB_GAP, a = W.lineAt(d); orbs.push({ i, x: a.x, y: a.y, z: -d });
  }
  paintOrbs();
}
function paintOrbs() {
  _q.identity(); _s.setScalar(1);
  orbs.forEach((o, j) => orbMesh.setMatrixAt(j, _m.compose(_a.set(o.x, o.y, o.z), _q, _s)));
  orbMesh.count = orbs.length; orbMesh.instanceMatrix.needsUpdate = true;
}

// ---- the flyer: a small figure in a wingsuit (our own shapes) ----
const figure = (() => {
  const g = new THREE.Group(), body = new THREE.MeshLambertMaterial({ color: 0x23262c }), wing = new THREE.MeshLambertMaterial({ color: 0xff5a1f, emissive: 0x6a1c04, side: THREE.DoubleSide }), helmet = new THREE.MeshLambertMaterial({ color: 0xf4f1ea });
  const limb = (a: number[], b: number[], w: number) => {
    const A = new THREE.Vector3(...a), B = new THREE.Vector3(...b), m = new THREE.Mesh(new THREE.BoxGeometry(w, w, A.distanceTo(B)), body);
    m.position.copy(A).add(B).multiplyScalar(0.5); m.lookAt(B); g.add(m);
  };
  const torso = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.22, 1.0), body); torso.position.z = 0.05; g.add(torso);
  const head = new THREE.Mesh(new THREE.SphereGeometry(0.17, 10, 8), helmet); head.position.set(0, 0.04, -0.68); g.add(head);
  const sh = [0.23, 0, -0.42], hand = [1.05, 0, -0.08], hip = [0.14, 0, 0.55], foot = [0.5, 0, 1.4];
  const mir = (p: number[]) => [-p[0], p[1], p[2]];
  limb(sh, hand, 0.11); limb(mir(sh), mir(hand), 0.11); limb(hip, foot, 0.13); limb(mir(hip), mir(foot), 0.13);
  const tri = [sh, hand, hip, mir(sh), mir(hip), mir(hand), hip, foot, mir(foot), hip, mir(foot), mir(hip), hand, [0.34, 0, 0.75], hip, mir(hand), mir(hip), [-0.34, 0, 0.75]].flat();
  const wg = new THREE.BufferGeometry(); wg.setAttribute('position', new THREE.Float32BufferAttribute(tri, 3)); wg.computeVertexNormals();
  g.add(new THREE.Mesh(wg, wing));
  g.scale.setScalar(2.1); g.rotation.order = 'YXZ'; scene.add(g); return g;
})();

// ---- input: one stick anywhere on the screen (or WASD / arrows / a gamepad) ----
const keys = new Set<string>();
addEventListener('keydown', (e) => { keys.add(e.code); if (e.code === 'Enter') primary(); });
addEventListener('keyup', (e) => keys.delete(e.code));
let invert = localStorage.getItem('descent.fly.invert') === '1';
let stickX = 0, stickY = 0, stickId = -1, stickOx = 0, stickOy = 0;
const css = <T extends HTMLElement>(el: T, s: string) => { el.style.cssText = s; return el; };
const ring = css(document.createElement('div'), 'position:fixed;width:130px;height:130px;border-radius:50%;display:none;pointer-events:none;z-index:3;background:rgba(255,246,228,.10);border:2px solid rgba(255,246,228,.4)');
const knob = css(document.createElement('div'), 'position:absolute;left:37px;top:37px;width:56px;height:56px;border-radius:50%;background:rgba(255,246,228,.6)');
ring.appendChild(knob); document.body.appendChild(ring);
const cv = renderer.domElement;
const SR = 52;
const stickMove = (e: PointerEvent) => {
  let dx = e.clientX - stickOx, dy = e.clientY - stickOy; const m = Math.hypot(dx, dy);
  if (m > SR) { stickOx += dx * (1 - SR / m); stickOy += dy * (1 - SR / m); dx *= SR / m; dy *= SR / m; ring.style.left = `${stickOx - 65}px`; ring.style.top = `${stickOy - 65}px`; }   // the stick follows a drifting thumb
  stickX = dx / SR; stickY = dy / SR; knob.style.transform = `translate(${dx}px,${dy}px)`;
};
// the left half of a touch screen is the wings: touch = half closed, slide down = fully closed, slide up = barely, let go = spread
let wingId = -1, wingOy = 0, wingTouch = 0;
const gauge = css(document.createElement('div'), 'position:fixed;z-index:3;pointer-events:none;left:max(12px,env(safe-area-inset-left));top:34%;width:10px;height:32%;border-radius:6px;border:1.5px solid rgba(255,246,228,.45);background:rgba(20,16,24,.25);overflow:hidden;display:none');
const gaugeFill = css(document.createElement('div'), 'position:absolute;left:0;right:0;top:0;height:0;background:#ffd27a');
const gaugeLabel = css(document.createElement('div'), 'position:fixed;z-index:3;pointer-events:none;left:max(28px,calc(env(safe-area-inset-left) + 16px));top:34%;color:#fff6e4;font:800 10px system-ui;letter-spacing:.12em;opacity:.75;text-shadow:0 1px 3px rgba(0,0,0,.6);display:none');
gaugeLabel.textContent = 'WINGS'; gauge.appendChild(gaugeFill); document.body.append(gauge, gaugeLabel);
const wingMove = (e: PointerEvent) => { wingTouch = Math.min(1, Math.max(0.15, 0.55 + (e.clientY - wingOy) / 110)); };
cv.addEventListener('pointerdown', (e) => {
  wake();
  if (e.pointerType !== 'mouse' && e.clientX < innerWidth / 2) { if (wingId === -1) { wingId = e.pointerId; cv.setPointerCapture(e.pointerId); wingOy = e.clientY; wingMove(e); } e.preventDefault(); return; }
  if (stickId !== -1) return;
  stickId = e.pointerId; cv.setPointerCapture(e.pointerId); stickOx = e.clientX; stickOy = e.clientY;
  ring.style.left = `${stickOx - 65}px`; ring.style.top = `${stickOy - 65}px`; ring.style.display = 'block'; stickMove(e); e.preventDefault();
});
cv.addEventListener('pointermove', (e) => { if (e.pointerId === stickId) stickMove(e); else if (e.pointerId === wingId) wingMove(e); });
const stickUp = (e: PointerEvent) => { if (e.pointerId === wingId) { wingId = -1; wingTouch = 0; return; } if (e.pointerId !== stickId) return; stickId = -1; stickX = stickY = 0; knob.style.transform = ''; ring.style.display = 'none'; };
cv.addEventListener('pointerup', stickUp); cv.addEventListener('pointercancel', stickUp);
const curve = (v: number) => Math.sign(v) * Math.pow(Math.min(1, Math.abs(v)), 1.4);
function readStick(): { pitch: number; roll: number; tuck: number } {
  let roll = (keys.has('KeyD') || keys.has('ArrowRight') ? 1 : 0) - (keys.has('KeyA') || keys.has('ArrowLeft') ? 1 : 0);
  let pitch = (keys.has('KeyS') || keys.has('ArrowDown') ? 1 : 0) - (keys.has('KeyW') || keys.has('ArrowUp') ? 1 : 0);
  if (Math.abs(stickX) > 0.06 || Math.abs(stickY) > 0.06) { roll = curve(stickX); pitch = curve(stickY); }
  const gp = navigator.getGamepads?.()[0];
  if (gp) { if (Math.abs(gp.axes[0]) > 0.12) roll = gp.axes[0]; if (Math.abs(gp.axes[1]) > 0.12) pitch = gp.axes[1]; }
  let tuck = Math.max(wingTouch, keys.has('Space') || keys.has('ShiftLeft') || keys.has('ShiftRight') ? 1 : 0);
  if (gp) tuck = Math.max(tuck, gp.buttons[6]?.value ?? 0, gp.buttons[0]?.pressed ? 1 : 0);
  return { roll, pitch: invert ? -pitch : pitch, tuck };
}

// ---- sound: wind that rises with the speed, a chime for the lights ----
let ac: AudioContext | null = null, windGain: GainNode | null = null, windFilter: BiquadFilterNode | null = null;
function wake() {
  try {
    if (!ac) {
      ac = new (window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext)();
      const buf = ac.createBuffer(1, ac.sampleRate * 2, ac.sampleRate), ch = buf.getChannelData(0);
      for (let i = 0; i < ch.length; i++) ch[i] = Math.random() * 2 - 1;
      const src = ac.createBufferSource(); src.buffer = buf; src.loop = true;
      windFilter = ac.createBiquadFilter(); windFilter.type = 'bandpass'; windFilter.Q.value = 0.6;
      windGain = ac.createGain(); windGain.gain.value = 0;
      src.connect(windFilter).connect(windGain).connect(ac.destination); src.start();
    }
    if (ac.state === 'suspended') void ac.resume();
  } catch { /* no sound */ }
}
function tone(semi: number, dur: number, vol: number, type: OscillatorType = 'sine') {
  if (!ac || ac.state !== 'running') return;
  const o = ac.createOscillator(), g = ac.createGain(), t = ac.currentTime;
  o.type = type; o.frequency.value = 440 * Math.pow(2, semi / 12);
  g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(vol, t + 0.01); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  o.connect(g).connect(ac.destination); o.start(t); o.stop(t + dur + 0.05);
}
const SCALE = [0, 2, 4, 7, 9, 12, 14, 16, 19, 21, 24];

// ---- the screen ----
const style = document.createElement('style');
style.textContent = `.h{position:fixed;z-index:5;pointer-events:none;color:#fff6e4;font:700 13px/1.3 system-ui,sans-serif;text-shadow:0 1px 4px rgba(0,0,0,.6);letter-spacing:.06em}
#hs{top:max(12px,env(safe-area-inset-top));left:50%;transform:translateX(-50%);text-align:center}#hs b{display:block;font:900 30px/1 system-ui;letter-spacing:.05em}
#hv{left:max(14px,env(safe-area-inset-left));bottom:max(14px,env(safe-area-inset-bottom));font-size:12px;opacity:.85}
#hp{top:26%;left:50%;transform:translateX(-50%);font:900 19px system-ui;letter-spacing:.14em;text-align:center;opacity:0;transition:opacity .25s;white-space:nowrap}
#hf{position:fixed;inset:0;z-index:6;background:#fff;opacity:0;pointer-events:none}
#hm{position:fixed;z-index:7;top:max(10px,env(safe-area-inset-top));right:max(12px,env(safe-area-inset-right));padding:9px 13px;border-radius:10px;border:1.5px solid rgba(255,246,228,.5);background:rgba(20,16,24,.35);color:#fff6e4;font:800 12px system-ui;letter-spacing:.1em}
#ov{position:fixed;inset:0;z-index:8;display:flex;align-items:center;justify-content:center;background:rgba(14,11,20,.42);color:#fff6e4;font-family:system-ui,sans-serif;text-align:center;padding:20px}
#ov h1{font:900 46px/1 system-ui;letter-spacing:.3em;margin:0 0 10px .3em}#ov p{margin:6px auto;max-width:330px;font:600 14px/1.45 system-ui;opacity:.92}
#ov button,#ov a{display:block;margin:10px auto 0;font:800 13px system-ui;letter-spacing:.08em;color:#fff6e4;background:transparent;border:1.5px solid rgba(255,246,228,.55);border-radius:26px;padding:10px 20px;text-decoration:none;width:max-content}
#ov #go{margin-top:18px;padding:15px 46px;font-size:17px;letter-spacing:.2em;background:#ffd27a;color:#2a1c10;border:0}`;
document.head.appendChild(style);
const mk = (id: string, cls = 'h', tag = 'div') => { const d = document.createElement(tag); d.id = id; d.className = cls; document.body.appendChild(d); return d; };
const eScore = mk('hs'), eInfo = mk('hv'), ePop = mk('hp'), eFlash = mk('hf', ''), eMenu = mk('hm', '', 'button'), eOver = mk('ov', '');
eMenu.textContent = 'MENU';
let popT = 0; const popQ: string[] = [];
const pop = (t: string) => { popQ.push(t); if (popQ.length > 2) popQ.shift(); };

type Mode = 'title' | 'fly' | 'crash' | 'pause';
let mode: Mode = AUTO ? 'fly' : 'title';
let f = W.newFlyer(0), px = f.x, py = f.y, pz = f.z;
let score = 0, streak = 0, crashes = 0, crashT = 0, crashD = 0, lastD = 0, nearMin = 999, wasTube = false, orbRun = 0, orbT = 0, dark = 0, shake = 0, started = false;
let best = Number(localStorage.getItem('descent.fly.best') || 0), bestKm = Number(localStorage.getItem('descent.fly.km') || 0);
const mult = () => Math.min(5, 1 + Math.floor(streak / 3));
const add = (n: number) => { score += n * mult(); };
function paintOver() {
  const title = mode === 'title';
  eOver.style.display = mode === 'title' || mode === 'pause' ? 'flex' : 'none'; eMenu.style.display = mode === 'fly' || mode === 'crash' ? 'block' : 'none';
  if (eOver.style.display === 'none') return;
  eOver.innerHTML = `<div><h1>DESCENT</h1>
  <p>${title ? 'Fly the mountain. Turn into the caves. Thread the spikes.' : `Score ${Math.round(score).toLocaleString('en-US')} &middot; ${(-f.z / 1000).toFixed(1)} km &middot; ${crashes} crash${crashes === 1 ? '' : 'es'}`}</p>
  <button id="go">${title ? 'FLY' : 'KEEP FLYING'}</button>
  ${title ? '' : '<button id="re">Start again from the top</button>'}
  <p style="margin-top:16px;font-size:13px;opacity:.8">${PHONE ? '<b>Right thumb</b> steers: left and right bank.' : 'Drag, or use WASD / the arrow keys: left and right bank.'} ${invert ? 'Push up to climb, pull down to dive.' : 'Pull down to climb, push up to dive.'}<br>${PHONE ? '<b>Left thumb</b> closes the wings: hold to go faster and dive steeper, slide down to close them all the way, let go to spread them.' : '<b>Space or Shift</b> closes the wings: faster, and a steeper dive.'} Some drops and gates need it. Follow the lights.</p>
  <button id="inv">Swap up and down</button>
  ${best ? `<p style="font-size:12px;opacity:.7">Best ${Math.round(best).toLocaleString('en-US')} &middot; furthest ${bestKm.toFixed(1)} km</p>` : ''}
  <a href="/skimdeck">Skimdeck (the skimboard game) &rsaquo;</a>
  <p style="font-size:11px;opacity:.5;margin-top:14px">v${__VERSION__}</p></div>`;
  eOver.querySelector<HTMLElement>('#go')!.onclick = primary;
  eOver.querySelector<HTMLElement>('#inv')!.onclick = () => { invert = !invert; try { localStorage.setItem('descent.fly.invert', invert ? '1' : '0'); } catch { /* */ } paintOver(); };
  const re = eOver.querySelector<HTMLElement>('#re'); if (re) re.onclick = () => { restart(); };
}
function restart() {
  save(); f = W.newFlyer(0); px = f.x; py = f.y; pz = f.z; score = 0; streak = 0; crashes = 0; lastD = 0; nearMin = 999; wasTube = false; got.clear(); builtFor = -999;
  camera.position.set(f.x, f.y + 6, f.z + 16); mode = 'fly'; started = true; paintOver();
}
function primary() { wake(); if (mode === 'title') restart(); else if (mode === 'pause') { mode = 'fly'; paintOver(); } }
function save() {
  if (!started) return;
  best = Math.max(best, score); bestKm = Math.max(bestKm, -f.z / 1000);
  try { localStorage.setItem('descent.fly.best', String(Math.round(best))); localStorage.setItem('descent.fly.km', bestKm.toFixed(2)); } catch { /* */ }
}
eMenu.onclick = () => { if (mode === 'fly') { mode = 'pause'; save(); paintOver(); } };
addEventListener('keydown', (e) => { if (e.code === 'Escape' && mode === 'fly') { mode = 'pause'; save(); paintOver(); } });
addEventListener('visibilitychange', () => { if (document.hidden && mode === 'fly' && !AUTO) { mode = 'pause'; save(); paintOver(); } });
paintOver();

function crash(what: string) {
  if (mode === 'title' || AUTO) { f = W.newFlyer(Math.max(0, -f.z - 200)); px = f.x; py = f.y; pz = f.z; return; }
  mode = 'crash'; crashT = 1.0; crashD = -f.z; crashes++; streak = 0; shake = 1; eFlash.style.transition = 'none'; eFlash.style.opacity = '0.85';
  requestAnimationFrame(() => { eFlash.style.transition = 'opacity .7s'; eFlash.style.opacity = '0'; });
  pop(what === 'spike' ? 'SPIKED' : what === 'wall' ? 'HIT THE WALL' : 'HIT THE MOUNTAIN'); tone(-21, 0.5, 0.12, 'sawtooth'); tone(-28, 0.7, 0.1, 'triangle'); save();
}

function step(dt: number) {
  if (popT > 0) { popT -= dt; if (popT <= 0) ePop.style.opacity = '0'; } else if (popQ.length) { ePop.textContent = popQ.shift()!; ePop.style.opacity = '1'; popT = 1.1; }
  shake = Math.max(0, shake - dt * 2.2);
  if (mode === 'pause') return;
  if (mode === 'crash') {
    crashT -= dt;
    if (crashT <= 0) { f = W.newFlyer(Math.max(0, crashD - 280)); px = f.x; py = f.y; pz = f.z; lastD = -f.z; nearMin = 999; wasTube = false; mode = 'fly'; }
    return;
  }
  px = f.x; py = f.y; pz = f.z;
  const before = W.probe(f.x, f.y, f.z);
  const inp = mode === 'title' || AUTO ? W.autopilot(f) : readStick();
  W.stepFlyer(f, inp.pitch, inp.roll, dt, before.inTube ? 0 : before.agl, inp.tuck);
  const q = W.probe(f.x, f.y, f.z), d = -f.z, k = W.sectionOf(d), u = d - k * W.SEC;
  if (q.hit) { crash(q.hit); return; }
  if (mode !== 'fly') { lastD = d; return; }
  // the score: distance, lights, gates threaded, caves cleared; three clean ones in a row raise the multiplier
  add(f.speed * dt * 0.05); nearMin = Math.min(nearMin, q.near);
  const lu = lastD - k * W.SEC;
  for (const g of W.gatesOf(k)) if (lu < g.u + 8 && u >= g.u + 8) {
    streak++; const tight = nearMin < 6;
    add(tight ? 250 : 100); pop(tight ? `NEEDLE THREADED +${250 * mult()}` : `THREADED +${100 * mult()}`); tone(7, 0.5, 0.07); tone(tight ? 19 : 12, 0.7, 0.05); nearMin = 999;
  }
  if (q.inTube && !wasTube) pop('INTO THE CAVE');
  if (W.caveOf(k) && lu < 330 && u >= 330) pop('THE FLOOR DROPS: CLOSE YOUR WINGS');
  for (const g of W.gatesOf(k)) if (g.kind === 'bar' && lu < g.u - 150 && u >= g.u - 150) pop('DUCK UNDER');
  if (W.caveOf(k) && lu < W.TUBE_B && u >= W.TUBE_B && wasTube) { streak += 2; add(500); pop(`CAVE CLEARED +${500 * mult()}`); tone(0, 0.6, 0.08); tone(7, 0.7, 0.06); tone(12, 0.9, 0.06); nearMin = 999; }
  if (u > W.TUBE_A + 20 && u < W.TUBE_B - 5) wasTube = wasTube || q.inTube; else if (u < W.TUBE_A) wasTube = false;
  orbT += dt; if (orbT > 2.5) orbRun = 0;
  for (let j = orbs.length - 1; j >= 0; j--) {
    const o = orbs[j];
    if (o.z < f.z - 80 || o.z > f.z + 30) continue;
    if ((o.x - f.x) ** 2 + (o.y - f.y) ** 2 + (o.z - f.z) ** 2 < 13 * 13) { got.add(o.i); orbs.splice(j, 1); paintOrbs(); add(10); tone(SCALE[Math.min(SCALE.length - 1, orbRun)] + 3, 0.4, 0.05); orbRun++; orbT = 0; }
  }
  lastD = d;
}

const _d: W.V3 = [0, 0, 0], camPos = new THREE.Vector3(f.x, f.y + 6, f.z + 16), look = new THREE.Vector3();
let lastT = performance.now(), hudT = 0;
function render(alpha: number) {
  const now = performance.now(), dt = Math.min(0.05, (now - lastT) / 1000); lastT = now;
  const live = mode === 'fly' || mode === 'title';
  const x = live ? px + (f.x - px) * alpha : f.x, y = live ? py + (f.y - py) * alpha : f.y, z = live ? pz + (f.z - pz) * alpha : f.z;
  const d = -z, k = W.sectionOf(d);
  refreshChunks(d, chunks.size ? 1 : 99); refreshSection(k);
  W.dirOf(f, _d);
  figure.position.set(x, y, z); figure.rotation.set(f.gamma + 0.06, -f.yaw, -f.roll * 1.05 + Math.sin(now / 90) * 0.012);
  figure.visible = mode !== 'crash'; figure.scale.set(2.1 * (1 - 0.55 * f.tuck), 2.1, 2.1);
  gaugeFill.style.height = `${Math.round(f.tuck * 100)}%`; gauge.style.display = gaugeLabel.style.display = PHONE && (mode === 'fly' || mode === 'crash') ? 'block' : 'none';
  // the camera rides behind and a little above, banks with the turn, and stays inside a tunnel and out of the ground
  const back = mode === 'title' ? 17 : 10.5, rx = Math.cos(f.yaw), rz = Math.sin(f.yaw);
  _v.set(x - _d[0] * back, y - _d[1] * back + 3.6, z - _d[2] * back);
  camPos.lerp(_v, 1 - Math.exp(-14 * dt));
  const c = W.caveOf(W.sectionOf(-camPos.z)), q = W.probe(x, y, z);
  let inside = false;
  if (c) { const n = W.tubeNearest(c, camPos.x, camPos.y, camPos.z), R = W.tubeR(c, n.u) - 5; if (q.inTube && n.dist > R) { const p = W.tubeP(c, n.u); _a.set(p[0], p[1], p[2]); camPos.sub(_a).multiplyScalar(R / n.dist).add(_a); } inside = q.inTube; }
  if (!inside) camPos.y = Math.max(camPos.y, W.heightAt(camPos.x, camPos.z) + 3);
  camera.position.copy(camPos);
  if (shake > 0) camera.position.add(_a.set(Math.sin(now / 13), Math.cos(now / 17), 0).multiplyScalar(shake * 1.5));
  const bank = f.roll * 0.42; camera.up.set(rx * Math.sin(bank), Math.cos(bank), rz * Math.sin(bank));
  camera.lookAt(look.set(x + _d[0] * 28, y + _d[1] * 28 + 1.5, z + _d[2] * 28));
  const fov = Math.min(100, 74 + Math.max(0, f.speed - 100) * 0.13); if (Math.abs(camera.fov - fov) > 0.05) { camera.fov += (fov - camera.fov) * Math.min(1, 4 * dt); camera.updateProjectionMatrix(); }
  // inside the rock it is dark; daylight grows as a mouth comes near
  const want = q.inTube ? Math.min(1, Math.max(0, (q.u - W.FACE_IN + 15) / 110), Math.max(0, (W.FACE_OUT + 25 - q.u) / 170)) : 0;
  dark += (want - dark) * Math.min(1, 5 * dt);
  fog.color.copy(DAY).lerp(DARK, dark); (scene.background as THREE.Color).copy(fog.color); fog.near = 250 - 190 * dark; fog.far = 3300 - 2400 * dark;
  sun.intensity = 2.7 - 2.45 * dark; hemi.intensity = 1.15 - 0.5 * dark; lamp.intensity = 2600 * dark; lamp.position.set(x + _d[0] * 34, y + _d[1] * 34 + 7, z + _d[2] * 34);
  sun.position.set(x + SUN.x * 400, y + SUN.y * 400, z + SUN.z * 400); sun.target.position.set(x, y, z);
  sky.position.copy(camera.position);
  if (windGain && windFilter && ac) { const on = mode === 'fly' || mode === 'title' ? 1 : 0; windGain.gain.setTargetAtTime(on * Math.min(0.2, 0.03 + (f.speed / 200) ** 2 * 0.13), ac.currentTime, 0.15); windFilter.frequency.setTargetAtTime(280 + f.speed * 5, ac.currentTime, 0.2); }
  hudT -= dt;
  if (hudT <= 0) {
    hudT = 0.1; const show = mode === 'fly' || mode === 'crash';
    eScore.style.display = eInfo.style.display = show ? 'block' : 'none';
    if (show) {
      eScore.innerHTML = `<b>${Math.round(score).toLocaleString('en-US')}</b>${mult() > 1 ? `x${mult()} FLOW` : ''}`;
      eInfo.textContent = `${Math.round(f.speed * 3.6)} km/h   ${(d / 1000).toFixed(1)} km`;
    }
  }
  (window as unknown as { __descent: object }).__descent = { d, speed: f.speed, mode, dark, section: k, kind: W.kindOf(k), inTube: q.inTube, spikes: spikeMesh.count, chunks: chunks.size, crashes };
  renderer.render(scene, camera);
}

if (import.meta.env.DEV) Object.assign(window, { __dbg: { scene, camera, renderer, figure, groundMat, sky, W, get f() { return f; }, jump(d: number) { f = W.newFlyer(d); const a = W.lineAt(d + 20); f.gamma = Math.atan2(a.y - f.y, 20); px = f.x; py = f.y; pz = f.z; const v = W.dirOf(f); camPos.set(f.x - v[0] * 11.5, f.y - v[1] * 11.5 + 3.6, f.z - v[2] * 11.5); dark = W.probe(f.x, f.y, f.z).inTube ? 1 : 0; mode = 'pause'; eOver.style.display = 'none'; } } });
await renderer.init();
if (import.meta.env.DEV) { const errs: string[] = []; (window as unknown as { __errs: string[] }).__errs = errs; (renderer.backend as unknown as { device?: GPUDeviceLike }).device?.addEventListener('uncapturederror', (e: Event) => { if (errs.length < 3) errs.push((e as unknown as { error: { message: string } }).error.message); }); }
renderer.setAnimationLoop(createLoop(step, render));

// ---- new version check: a phone keeps an open tab on the copy it loaded, so when a newer build is live, say so and reload on a tap
if (import.meta.env.PROD) {
  const scripts = (html: string) => [...html.matchAll(/<script[^>]+src="([^"]+)"/g)].map((m) => m[1]).join('|');
  const mine = Array.from(document.querySelectorAll<HTMLScriptElement>('script[src]')).map((s) => new URL(s.src).pathname).join('|');
  const banner = css(document.createElement('div'), 'position:fixed;left:50%;transform:translateX(-50%);top:calc(64px + env(safe-area-inset-top));z-index:9;display:none;padding:10px 16px;border-radius:12px;background:#10222a;color:#f2f5f4;font:800 13px system-ui;letter-spacing:.04em;cursor:pointer');
  banner.textContent = 'New version ready: tap to reload';
  banner.addEventListener('pointerdown', (e) => { e.preventDefault(); location.reload(); });
  document.body.appendChild(banner);
  const check = async () => {
    try { const live = scripts(await (await fetch(`${location.pathname}?v=${Date.now()}`, { cache: 'no-store' })).text()); if (live && mine && live !== mine) banner.style.display = 'block'; } catch { /* offline */ }
  };
  addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') check(); });
  setInterval(check, 60000);
}
