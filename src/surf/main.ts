// Descent: Endless Barrel. One wave-pool wave that peels forever; stay in the pocket, get barrelled, and throw the same
// two-stick flick tricks as the skate game off the lip. ./sim.ts rides the wave at a fixed 60 Hz; this file draws the wave,
// poses the rider on the board, follows with the camera and shows the scores.
import * as THREE from 'three/webgpu';
import { createLoop } from '../core/loop';
import { settings, saveSettings, onSettings } from '../core/settings';
import { createRider, type Pose } from '../skate/rider';
import { DECK } from '../skate/board';
import { createSkateInput } from '../skate/input';
import { newMotion, stepMotion, type MotionEvent } from '../skate/motion';
import { createSound } from '../skate/sound';
import type { SkateInput } from '../skate/sim';
import { newSurfer, stepSurfer, respawn, SP } from './sim';
import { createWave } from './waveMesh';
import { makeSurfboard } from './surfboard';
import { facePoint, sTop, barrelK, radiusAt } from './wave';

const renderer = new THREE.WebGPURenderer({ antialias: true });
renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
renderer.setSize(innerWidth, innerHeight);
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
document.body.appendChild(renderer.domElement);
for (const ev of ['gesturestart', 'gesturechange', 'gestureend', 'dblclick']) document.addEventListener(ev, (e) => e.preventDefault(), { passive: false });
{ let lastTap = 0; document.addEventListener('touchend', (e) => {
  const now = performance.now(), onButton = (e.target as HTMLElement).closest?.('button,a');
  if (now - lastTap < 350 && !onButton) e.preventDefault(); lastTap = now; }, { passive: false }); }
document.addEventListener('touchmove', (e) => { if (e.touches.length > 1) e.preventDefault(); }, { passive: false });

const scene = new THREE.Scene();
const SKY = 0xa9d6e8;
scene.background = new THREE.Color(SKY);
scene.fog = new THREE.Fog(SKY, 60, 260);
const camera = new THREE.PerspectiveCamera(72, innerWidth / innerHeight, 0.05, 800);
addEventListener('resize', () => { renderer.setSize(innerWidth, innerHeight); camera.aspect = innerWidth / innerHeight; camera.updateProjectionMatrix(); });
scene.add(new THREE.HemisphereLight(0xe8f6ff, 0x2a6f80, 1.5));
const sun = new THREE.DirectionalLight(0xfff1dc, 2.4);
const SUN = new THREE.Vector3(0.35, 1, 0.55).normalize();   // behind the shore side, so the lip glows and the face is lit
sun.castShadow = true; sun.shadow.mapSize.set(2048, 2048);
Object.assign(sun.shadow.camera, { left: -6, right: 6, top: 6, bottom: -6, near: 0.5, far: 50 });
sun.shadow.bias = -0.0004; sun.shadow.normalBias = 0.03;
scene.add(sun, sun.target);
// the pool's far edge: a pale sand beach and a low wall, so the endless wave has a horizon to run along
const beach = new THREE.Mesh(new THREE.PlaneGeometry(1600, 40), new THREE.MeshStandardMaterial({ color: 0xe9dcc0, roughness: 0.95 }));
beach.rotation.x = -Math.PI / 2; beach.position.set(0, 0.05, 95); scene.add(beach);
const wall = new THREE.Mesh(new THREE.BoxGeometry(1600, 2.2, 1), new THREE.MeshStandardMaterial({ color: 0xd8cfc0, roughness: 0.9 }));
wall.position.set(0, 1.1, 116); scene.add(wall);

const wave = createWave(scene);

// rig = the board's frame on the face (normal up, nose along the board); pivot = deck top, carries flip / shove-it / roll
const rig = new THREE.Group(); scene.add(rig);
const pivot = new THREE.Group(); pivot.rotation.order = 'YXZ'; pivot.position.y = DECK.TOP; rig.add(pivot);
const boardMesh = makeSurfboard(); pivot.add(boardMesh);
const rider = createRider(rig, pivot);
const input = createSkateInput({ push: 'PUMP', brake: 'STALL', shoulder: false });
const sound = createSound();

const s = newSurfer(settings.goofy);
onSettings(() => { s.goofy = settings.goofy; });

// ---- HUD ----
const css = (el: HTMLElement, st: string) => { el.style.cssText = st; return el; };
const hud = css(document.createElement('div'), 'position:fixed;left:0;right:0;top:calc(20% + env(safe-area-inset-top));text-align:center;pointer-events:none;z-index:5;' +
  'font:800 28px system-ui;color:#fff;letter-spacing:.02em;transition:opacity .25s;text-shadow:0 2px 6px rgba(0,40,60,0.5)');
const sub = css(document.createElement('div'), 'font:700 15px system-ui;opacity:.85;margin-top:4px');
const trickEl = document.createElement('div'); hud.append(trickEl, sub);
const tubeEl = css(document.createElement('div'), 'position:fixed;left:0;right:0;top:calc(32% + env(safe-area-inset-top));text-align:center;pointer-events:none;z-index:5;' +
  'font:900 22px system-ui;color:#eafffb;letter-spacing:.14em;text-shadow:0 2px 8px rgba(0,40,60,0.6);opacity:0;transition:opacity .2s');
const stat = css(document.createElement('div'), 'position:fixed;left:50%;transform:translateX(-50%);top:calc(14px + env(safe-area-inset-top));pointer-events:none;z-index:5;' +
  'font:700 12px ui-monospace,Menlo,monospace;color:#fff;opacity:.9;text-shadow:0 1px 3px rgba(0,30,50,0.6);white-space:nowrap');
document.body.append(hud, tubeEl, stat);

// ---- menu ----
const menuBtn = css(document.createElement('div'), 'position:fixed;left:50%;transform:translateX(-50%);top:calc(34px + env(safe-area-inset-top));padding:6px 12px;' +
  'border-radius:12px;z-index:6;background:rgba(255,255,255,0.35);border:1.5px solid rgba(255,255,255,0.7);font:800 11px system-ui;letter-spacing:.1em;color:#fff;cursor:pointer;touch-action:none');
menuBtn.textContent = 'MENU';
const panel = css(document.createElement('div'), 'position:fixed;inset:0;display:none;align-items:center;justify-content:center;z-index:7;background:rgba(5,25,35,0.55);touch-action:none');
const card = css(document.createElement('div'), 'width:min(460px,90vw);max-height:88vh;overflow:auto;padding:20px;border-radius:16px;background:#f2f5f4;color:#10222a;font:14px/1.5 system-ui');
panel.appendChild(card); document.body.append(menuBtn, panel);
let menuOpen = false;
const paintMenu = () => {
  const fr = settings.goofy ? 'right' : 'left', bk = settings.goofy ? 'left' : 'right';
  const b = (on: boolean) => `flex:1;padding:11px 0;border-radius:10px;font:800 14px system-ui;border:1.5px solid #10222a;background:${on ? '#10222a' : 'transparent'};color:${on ? '#f2f5f4' : '#10222a'}`;
  card.innerHTML = `<div style="font:800 18px system-ui;margin-bottom:4px">Endless Barrel</div>
  <div style="opacity:.7;margin-bottom:12px">One wave that never ends. Stay just ahead of the curl and the lip pitches over you.</div>
  <div style="font:800 11px system-ui;letter-spacing:.12em;opacity:.6;margin-bottom:6px">STANCE</div>
  <div style="display:flex;gap:8px;margin-bottom:14px"><button id="st-r" style="${b(!settings.goofy)}">Regular</button><button id="st-g" style="${b(settings.goofy)}">Goofy</button></div>
  <div><b>Each stick is a foot</b>, like the skate game. ${fr[0].toUpperCase() + fr.slice(1)} stick = front foot, ${bk} stick = back foot.</div>
  <div><b>Carve</b>: both sticks the same way sideways${input.touch ? '' : ' (or LT / RT, Q / E)'}. Toward the wave climbs the face, away drops down it.</div>
  <div><b>Pump</b>: PUMP (pad A, Space) for speed when the curl is catching you. <b>Stall</b>: STALL (pad B, X) drags a hand in the face to slow down and sit deeper in the barrel.</div>
  <div><b>Barrel</b>: ride the lower face just ahead of the curl, where the lip throws over. Deeper = more points. Climb into the lip and it takes you.</div>
  <div><b>Air</b>: race up the open face out past the barrel and you fly off the top. Or pop like an ollie (${bk} stick down, let it snap back) for a bigger launch.</div>
  <div><b>Tricks</b>: in the air, both sticks sideways spin; flick the ${fr} stick for a flip; GRAB (LB / RB) grabs. Land it facing down the wave.</div>
  <div style="margin-bottom:14px"><b>Score</b>: barrels, snaps (up the face then hard back down), cutbacks (turn back toward the curl and round again), airs.</div>
  <div style="font:12px system-ui;opacity:.6;margin:-6px 0 12px">The skate game is at <a href="/skate">/skate</a>.</div>
  <button id="close" style="width:100%;padding:12px 0;border-radius:10px;border:0;background:#10222a;color:#f2f5f4;font:800 14px system-ui">Back to the wave</button>`;
  card.querySelector<HTMLButtonElement>('#st-r')!.onclick = () => { saveSettings({ goofy: false }); paintMenu(); };
  card.querySelector<HTMLButtonElement>('#st-g')!.onclick = () => { saveSettings({ goofy: true }); paintMenu(); };
  card.querySelector<HTMLButtonElement>('#close')!.onclick = () => setMenu(false);
};
const setMenu = (o: boolean) => { menuOpen = o; panel.style.display = o ? 'flex' : 'none'; if (o) paintMenu(); };
menuBtn.addEventListener('pointerdown', (e) => { e.preventDefault(); e.stopPropagation(); setMenu(!menuOpen); });
panel.addEventListener('pointerdown', (e) => { if (e.target === panel) setMenu(false); e.stopPropagation(); });
addEventListener('keydown', (e) => { if ((e.code === 'Escape' || e.code === 'KeyM') && !e.repeat) setMenu(!menuOpen); });
let padStart = false;

// ---- test hooks ----
let override: SkateInput | null = null, paused = false;
(window as unknown as { __surf: unknown }).__surf = { s, SP, camera, set: (i: SkateInput | null) => { override = i; }, pause: (p: boolean) => { paused = p; } };

const motion = newMotion();
const pose: Pose = { goofy: false, front: new THREE.Vector3(), back: new THREE.Vector3(), frontFree: false, backFree: false, lean: 0, m: motion, push: 0, pushPhase: 0 };
type View = 'behind' | 'wide';
let view: View = localStorage.getItem('descent.surfview') === 'wide' ? 'wide' : 'behind';

function step(dt: number) {
  const gp = navigator.getGamepads?.().find((g) => g), st = !!gp?.buttons[9]?.pressed; if (st && !padStart) setMenu(!menuOpen); padStart = st;
  const e = input.takeEdges();
  if (e.view) { view = view === 'behind' ? 'wide' : 'behind'; try { localStorage.setItem('descent.surfview', view); } catch { /* */ } s.last = { name: view === 'wide' ? 'Wide view' : 'Behind view', points: 0, t: 0.4 }; }
  if (e.swap) saveSettings({ goofy: !settings.goofy });
  if (e.respawn) respawn(s, s.curlX);
  if (menuOpen || paused) return;
  const inp = override ?? input.read();
  const wasGround = s.grounded, wasBail = s.bailT > 0;
  const ev = stepSurfer(s, inp, dt);
  const mev: MotionEvent[] = [];
  for (const k of ev) {
    if (k.kind === 'pop') { mev.push({ kind: 'pop', power: k.power }); sound.pop(k.power * 0.5); }
    if (k.kind === 'land') { mev.push({ kind: 'land', vy: s.landVy, sketch: 0 }); sound.land(Math.abs(s.landVy) * 0.6); }
  }
  if (s.bailT > 0 && !wasBail) mev.push({ kind: 'bail' });
  if (!wasGround && s.grounded && !ev.some((k) => k.kind === 'land' || k.kind === 'bail') && s.bailT <= 0) mev.push({ kind: 'land', vy: s.landVy, sketch: 0 });
  stepMotion(motion, s, mev, dt);
  // water noise: the rush of the board (the skate roll, lower and softer), the hiss of spray off the rail in a hard carve
  sound.roll(s.bailT > 0 ? 0 : s.V * 0.55, Math.min(1, Math.abs(s.yawVel) * 0.25 + (s.stall ? 0.4 : 0)), false);
  // feet: a wide surf stance, the back foot over the fins
  const t = s.tricks, free = !s.grounded && !t.caught;
  pose.goofy = s.goofy;
  pose.front.set(t.last.nose.x * 0.03, 0, -0.22 + Math.min(0, t.last.nose.y) * 0.03);
  pose.back.set(t.last.tail.x * 0.03, 0, 0.36 + Math.max(0, t.last.tail.y) * 0.02);
  if (free) { pose.front.y = 0.08; pose.back.y = 0.1; }
  pose.frontFree = pose.backFree = free;
  pose.push = 0; pose.pushPhase = 0;   // pumping is the knees, not a foot off the board
  pose.fakie = s.fakie; pose.bailT = s.bailT > 0 ? SP.WIPE_T - s.bailT : undefined;
}

const fwd = new THREE.Vector3(), up = new THREE.Vector3(), right = new THREE.Vector3(), basis = new THREE.Matrix4(), q = new THREE.Quaternion();
const camPos = new THREE.Vector3(-4, 2, 2), camLook = new THREE.Vector3();
let lastFrame = performance.now(), clock = 0, railK = 0;
function render() {
  const n = performance.now(), fdt = Math.max(1 / 240, Math.min(0.1, (n - lastFrame) / 1000)); lastFrame = n; clock += fdt;
  wave.update(s.x, s.curlX, clock, fdt);
  // the board's frame: up = the face normal (or straight up in a launch), nose along the board's angle on the face
  const R = s.R, top = sTop(R), f = facePoint(Math.min(s.sx, top), R);
  const sg = s.goofy ? -1 : 1, t = s.tricks;
  if (s.mode === 'launch') {
    up.set(0, 1, 0);
    fwd.set(Math.cos(s.th) >= 0 ? 1 : -1, 0, 0);
  } else {
    // the body stands between the face's normal and straight up (a surfer leans into a steep face, not out at right angles);
    // the board stays flat on the face: the difference is drawn as rail on the pivot below
    up.set(0, f.ny + 1.1, f.nz).normalize();
    fwd.set(Math.cos(s.th), Math.sin(s.th) * f.ty, Math.sin(s.th) * f.tz);
  }
  // body spin in the air turns rider and board about the up axis
  if (!s.grounded) fwd.applyAxisAngle(up, t.spin * sg);
  if (s.fakie) fwd.negate();
  right.crossVectors(fwd, up).normalize(); fwd.crossVectors(up, right).normalize();
  basis.makeBasis(right, up, fwd.clone().negate()); q.setFromRotationMatrix(basis);
  rig.quaternion.slerp(q, s.grounded ? 1 - Math.exp(-25 * fdt) : 1 - Math.exp(-12 * fdt));
  rig.position.set(s.x, s.y - 0.07, s.z).addScaledVector(up, -DECK.TOP + 0.04);   // the board floats with its rails just in the water
  let rail = 0;
  if (s.mode !== 'launch') {   // roll from the body's up to the face normal, about the board's long axis
    const n = new THREE.Vector3(0, f.ny, f.nz), fl = new THREE.Vector3().crossVectors(up, n);
    rail = Math.asin(Math.max(-1, Math.min(1, fl.dot(fwd.clone().negate())))) * (s.fakie ? 1 : 1);
  }
  railK += (rail - railK) * Math.min(1, 20 * fdt);
  pivot.rotation.set(t.tweak.pitch * 0.5, sg * (t.shuv * Math.PI + t.tweak.shifty * 0.6), -s.lean + railK + sg * (t.flip * Math.PI * 2 + t.tweak.roll));
  pivot.position.y = DECK.TOP + motion.tuck;
  boardMesh.visible = s.bailT <= 0;
  pose.lean = -s.lean * (s.grounded ? 1 : 0);
  rig.updateMatrixWorld(true);
  rider.update(pose);
  rider.clothStep(fdt);
  sun.target.position.set(s.x, s.y, s.z); sun.position.set(s.x + SUN.x * 25, SUN.y * 25, s.z + SUN.z * 25);
  // spray off the rail when carving hard or stalling
  if (s.grounded && s.bailT <= 0 && (Math.abs(s.yawVel) > 1 || s.stall) && Math.random() < 0.9) {
    for (let k = 0; k < 3; k++) wave.emit(s.x - 0.3, s.y + 0.05, s.z, -1 - Math.random() * 2, 1 + Math.random() * 2.5, (Math.random() - 0.5) * 2 + f.nz * 2, 0.5);
  }
  // ---- camera: behind the rider looking down the line (into the barrel), or wide from the channel ----
  const dir = Math.cos(s.th) >= -0.2 || s.mode === 'launch' ? 1 : -1;
  let want: THREE.Vector3, look: THREE.Vector3;
  if (view === 'behind') {
    want = new THREE.Vector3(s.x - dir * 3.6, s.y + 0.9, s.z + 1.3);
    look = new THREE.Vector3(s.x + dir * 4, s.y + 0.55, s.z - 0.2);
    // inside a barrel keep the camera inside the tube (within 85% of the radius from its axis)
    const cR = radiusAt(want.x), ck = barrelK(want.x - s.curlX);
    if (ck > 0.4) {
      const dz = want.z, dy = want.y - cR, dist = Math.hypot(dz, dy), lim = cR * 0.8;
      if (dist > lim) { want.z = dz / dist * lim; want.y = cR + dy / dist * lim; }
    }
  } else {
    // from the channel, ahead and out toward the shore, looking back into the mouth of the tube
    want = new THREE.Vector3(s.x + 8.5, R * 0.7, R * 0.6);
    look = new THREE.Vector3(s.x, s.y + 0.7, s.z);
  }
  camPos.lerp(want, 1 - Math.exp(-6 * fdt));
  camLook.lerp(look, 1 - Math.exp(-9 * fdt));
  camera.position.copy(camPos); camera.lookAt(camLook);
  const fov = 72 + Math.min(10, Math.max(0, s.V - 8) * 1.2); if (Math.abs(camera.fov - fov) > 0.05) { camera.fov += (fov - camera.fov) * Math.min(1, 3 * fdt); camera.updateProjectionMatrix(); }
  // ---- HUD ----
  const last = s.last;
  if (last && last.t < 2.4) { trickEl.textContent = last.name; sub.textContent = last.points ? `+${last.points}` : s.bailT > 0 ? 'Back on the wave in a moment' : ''; hud.style.opacity = last.t < 2 ? '1' : '0'; }
  else hud.style.opacity = '0';
  tubeEl.style.opacity = s.inTube && s.tubeT > 0.3 ? '1' : '0';
  tubeEl.textContent = `IN THE BARREL ${s.tubeT.toFixed(1)}`;
  const behind = s.d;
  stat.textContent = `${(s.V * 3.6).toFixed(0)} km/h   ${s.score} pts   best barrel ${s.bestTube.toFixed(1)} s${/debug/.test(location.hash) ? `   d ${behind.toFixed(1)} s ${s.sx.toFixed(2)} th ${s.th.toFixed(2)} ${s.mode}` : ''}`;
  renderer.render(scene, camera);
}

const tick = createLoop(step, render);
renderer.setAnimationLoop(tick);
