// Descent: the skate game. Flat, empty ground, one skater, a street board, two sticks for two feet.
// sim.ts runs the board at a fixed 60 Hz; this file draws it, poses the rider, follows with the camera and shows the trick names.
import * as THREE from 'three/webgpu';
import { createLoop } from '../core/loop';
import { settings, saveSettings, onSettings } from '../core/settings';
import { createWorld } from './world';
import { makeSkateBoard, DECK } from './board';
import { createRider, type Pose } from './rider';
import { createSkateInput } from './input';
import { newSkater, stepSkater, speedOf, alongSpeed, P, type SkateInput } from './sim';

const renderer = new THREE.WebGPURenderer({ antialias: true });
renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
renderer.setSize(innerWidth, innerHeight);
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
document.body.appendChild(renderer.domElement);
const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(60, innerWidth / innerHeight, 0.05, 600);
addEventListener('resize', () => { renderer.setSize(innerWidth, innerHeight); camera.aspect = innerWidth / innerHeight; camera.updateProjectionMatrix(); });
const world = createWorld(scene, true);

// rig = the board's flat frame (position, heading, body spin); pivot = deck top, carries flip / shove-it / pitch / roll
const rig = new THREE.Group(); rig.rotation.order = 'YXZ'; scene.add(rig);
const pivot = new THREE.Group(); pivot.rotation.order = 'YXZ'; pivot.position.y = DECK.TOP; rig.add(pivot);
const board = makeSkateBoard(); pivot.add(board.group);
const rider = createRider(rig, pivot);
const input = createSkateInput();

const s = newSkater(settings.goofy);
onSettings(() => { s.goofy = settings.goofy; });

// ---- HUD: the trick name, score, speed ----
const css = (el: HTMLElement, st: string) => { el.style.cssText = st; return el; };
const hud = css(document.createElement('div'), 'position:fixed;left:0;right:0;top:calc(22% + env(safe-area-inset-top));text-align:center;pointer-events:none;z-index:5;' +
  'font:800 26px system-ui;color:#15171a;letter-spacing:.02em;transition:opacity .25s;text-shadow:0 1px 0 rgba(255,255,255,0.5)');
const sub = css(document.createElement('div'), 'font:700 14px system-ui;opacity:.7;margin-top:4px');
const trickEl = document.createElement('div'); hud.append(trickEl, sub);
const stat = css(document.createElement('div'), 'position:fixed;left:50%;transform:translateX(-50%);top:calc(14px + env(safe-area-inset-top));pointer-events:none;z-index:5;' +
  'font:700 12px ui-monospace,Menlo,monospace;color:#15171a;opacity:.75');
document.body.append(hud, stat);

// ---- menu: stance and the controls ----
const menuBtn = css(document.createElement('div'), 'position:fixed;left:50%;transform:translateX(-50%);top:calc(34px + env(safe-area-inset-top));padding:6px 12px;' +
  'border-radius:12px;z-index:6;background:rgba(255,255,255,0.4);border:1.5px solid rgba(20,22,26,0.4);font:800 11px system-ui;letter-spacing:.1em;color:#15171a;cursor:pointer;touch-action:none');
menuBtn.textContent = 'MENU';
const panel = css(document.createElement('div'), 'position:fixed;inset:0;display:none;align-items:center;justify-content:center;z-index:7;background:rgba(10,12,14,0.55);touch-action:none');
const card = css(document.createElement('div'), 'width:min(460px,90vw);max-height:88vh;overflow:auto;padding:20px;border-radius:16px;background:#f3f2ee;color:#15171a;font:14px/1.5 system-ui');
panel.appendChild(card); document.body.append(menuBtn, panel);
let menuOpen = false;
const paintMenu = () => {
  const fr = settings.goofy ? 'right' : 'left', bk = settings.goofy ? 'left' : 'right';
  const b = (on: boolean) => `flex:1;padding:11px 0;border-radius:10px;font:800 14px system-ui;border:1.5px solid #15171a;background:${on ? '#15171a' : 'transparent'};color:${on ? '#f3f2ee' : '#15171a'}`;
  card.innerHTML = `<div style="font:800 18px system-ui;margin-bottom:12px">Settings</div>
  <div style="font:800 11px system-ui;letter-spacing:.12em;opacity:.6;margin-bottom:6px">STANCE</div>
  <div style="display:flex;gap:8px;margin-bottom:14px"><button id="st-r" style="${b(!settings.goofy)}">Regular</button><button id="st-g" style="${b(settings.goofy)}">Goofy</button></div>
  <div><b>Each stick is a foot.</b> ${cap(fr)} stick = front foot, ${bk} stick = back foot.</div>
  <div><b>Push</b>: PUSH (hold to keep pushing). <b>Brake</b>: BRAKE.</div>
  <div><b>Turn</b>: both sticks the same way sideways${input.touch ? '' : ' (or LT / RT, keys Q / E)'}. Slow down to pivot on the spot.</div>
  <div><b>Ollie</b>: pull the ${bk} stick down, then let it snap back. <b>Nollie</b>: ${fr} stick up, then let go.</div>
  <div><b>Kickflip / heelflip</b>: as you pop, flick the ${fr} stick out to the ${settings.goofy ? 'right / left' : 'left / right'}.</div>
  <div><b>Shove-it</b>: swing the ${bk} stick sideways as you pop. Both at once: varial, 360 flip.</div>
  <div><b>Higher ollie</b>: both sticks down before the pop. <b>Manual</b>: ${bk} stick gently down while rolling.</div>
  <div><b>Powerslide</b>: sticks pushed toward (or away from) each other. <b>Spin</b>: both sticks sideways in the air.</div>
  <div style="margin-bottom:14px"><b>Catch</b> is automatic. <b>Grab</b>: the GRAB buttons in the air.</div>
  <div style="font:12px system-ui;opacity:.6;margin:-6px 0 12px">The old Descent (mountain, wingsuit) is at <a href="/legacy.html">/legacy.html</a>.</div>
  <button id="close" style="width:100%;padding:12px 0;border-radius:10px;border:0;background:#15171a;color:#f3f2ee;font:800 14px system-ui">Back to skating</button>`;
  card.querySelector<HTMLButtonElement>('#st-r')!.onclick = () => { saveSettings({ goofy: false }); paintMenu(); };
  card.querySelector<HTMLButtonElement>('#st-g')!.onclick = () => { saveSettings({ goofy: true }); paintMenu(); };
  card.querySelector<HTMLButtonElement>('#close')!.onclick = () => setMenu(false);
};
const cap = (t: string) => t[0].toUpperCase() + t.slice(1);
const setMenu = (o: boolean) => { menuOpen = o; panel.style.display = o ? 'flex' : 'none'; if (o) paintMenu(); };
menuBtn.addEventListener('pointerdown', (e) => { e.preventDefault(); e.stopPropagation(); setMenu(!menuOpen); });
panel.addEventListener('pointerdown', (e) => { if (e.target === panel) setMenu(false); e.stopPropagation(); });
addEventListener('keydown', (e) => { if ((e.code === 'Escape' || e.code === 'KeyM') && !e.repeat) setMenu(!menuOpen); });
let padStart = false;

// ---- test hooks: window.__skate (state, and an input override for scripted checks) ----
let override: SkateInput | null = null;
(window as unknown as { __skate: unknown }).__skate = { s, P, set: (i: SkateInput | null) => { override = i; } };

// ---- pose state (eased) ----
let crouch = 0, lift = 0, airK = 0, impact = 0, wasGround = true, rolled = 0;
const pose: Pose = { goofy: false, front: new THREE.Vector3(), back: new THREE.Vector3(), frontFree: false, backFree: false, crouch: 0, lean: 0, air: 0, push: 0, pushPhase: 0 };
const camPos = new THREE.Vector3(0, 1.4, 3), camLook = new THREE.Vector3(), camYaw = { v: 0 };

function step(dt: number) {
  const gp = navigator.getGamepads?.().find((g) => g), st = !!gp?.buttons[9]?.pressed; if (st && !padStart) setMenu(!menuOpen); padStart = st;
  if (menuOpen) return;
  const inp = override ?? input.read();
  const ev = stepSkater(s, inp, dt);
  for (const e of ev) if (e.kind === 'land' || e.kind === 'bail') impact = e.kind === 'land' ? 1 : 0.4;
  // board wheels roll
  if (s.grounded) { const v = alongSpeed(s); rolled += v * dt; board.roll(v * dt); }
  // ---- feet and body from the trick state ----
  const t = s.tricks, sg = s.goofy ? -1 : 1, nose = t.last.nose, tail = t.last.tail;
  const air = !s.grounded, free = air && !t.caught;
  // front foot just behind the front bolts, back foot over the back bolts; on the tail when setting up an ollie
  const setupTail = t.phase === 'setup' && t.popStick === 'tail', setupNose = t.phase === 'setup' && t.popStick === 'nose';
  const fz = setupNose ? -0.3 : -0.15, bz = setupTail ? 0.3 : 0.18;
  pose.goofy = s.goofy;
  pose.front.set(nose.x * 0.035, 0, fz + Math.min(0, nose.y) * 0.03);
  pose.back.set(tail.x * 0.035, 0, bz + Math.max(0, tail.y) * 0.02);
  if (free) {   // feet off the deck: the flick foot kicks off its edge, the pop foot lifts
    pose.front.set(nose.x * 0.2 * sg * sg, 0.12, -0.2); pose.back.set(tail.x * 0.12, 0.14, 0.2);
  }
  pose.frontFree = pose.backFree = free;
  const wantCrouch = s.bailT > 0 ? 0.35 : t.phase === 'setup' ? 0.2 + 0.12 * t.strength : air ? 0.22 : s.manual ? 0.06 : 0.04 + Math.abs(s.lean) * 0.3;
  impact *= Math.max(0, 1 - 7 * dt);
  crouch += (wantCrouch + impact * 0.12 - crouch) * Math.min(1, 12 * dt);
  // knees up in the air: the board comes up under the feet (lift) as the hips drop relative to it
  const wantLift = air ? Math.min(0.24, 0.12 + s.y * 0.25) : 0;
  lift += (wantLift - lift) * Math.min(1, (air ? 14 : 20) * dt);
  airK += ((air ? 1 : 0) - airK) * Math.min(1, 6 * dt);
  pose.crouch = crouch - lift * 0.9; pose.air = airK;
  pose.push = s.pushT > 0 ? Math.min(1, Math.sin(Math.PI * (1 - s.pushT / P.PUSH_T)) * 1.6) : 0;
  pose.pushPhase = s.pushT > 0 ? 1 - s.pushT / P.PUSH_T : 0;
  wasGround = s.grounded;
}

function render() {
  const sg = s.goofy ? -1 : 1, t = s.tricks;
  const slideYaw = s.slideK * 1.35 * (s.fakie ? -1 : 1) * sg;
  rig.position.set(s.x, s.y, s.z);
  rig.rotation.set(0, s.heading + slideYaw, 0);
  // board: flip about its long axis, shove-it about the vertical, pop and manual pitch, carve roll, tweaks
  const travel = s.fakie ? -1 : 1;
  let pitch = 0;
  if (!s.grounded && s.airT < 0.3) pitch = 0.55 * Math.sin(Math.PI * Math.min(1, s.airT / 0.3)) * (t.nollie ? -1 : 1);
  if (t.phase === 'setup') pitch = 0.06 * (t.popStick === 'tail' ? 1 : -1);
  pitch += s.manual * 0.2 + t.tweak.pitch * 0.6;
  pivot.position.y = DECK.TOP + lift;
  pivot.rotation.set(pitch, sg * (t.shuv * Math.PI + t.tweak.shifty * 0.8), -s.lean * travel + sg * (t.flip * Math.PI * 2 + t.tweak.roll));
  pose.lean = pivot.rotation.z * (s.grounded ? 1 : 0);
  rig.updateMatrixWorld(true);
  rider.update(pose);
  world.follow(s.x, s.z);
  // ---- camera: behind and above, looking along the way you are rolling ----
  const v = speedOf(s);
  const travelYaw = v > 0.6 ? Math.atan2(-s.vx, -s.vz) : s.heading + (s.fakie ? Math.PI : 0);
  let d = travelYaw - camYaw.v; d = Math.atan2(Math.sin(d), Math.cos(d));
  camYaw.v += d * Math.min(1, (s.grounded ? 4.5 : 1.2) / 60);
  const dist = 2.25 + Math.min(0.6, v * 0.06), hgt = 1.05;
  const fov = 60 + Math.min(6, Math.max(0, v - 4) * 0.5); if (Math.abs(camera.fov - fov) > 0.05) { camera.fov += (fov - camera.fov) * 0.05; camera.updateProjectionMatrix(); }
  const bx = Math.sin(camYaw.v), bz = Math.cos(camYaw.v);   // behind = opposite of travel
  const want = new THREE.Vector3(s.x + bx * dist, Math.max(0.35, s.y * 0.42 + hgt), s.z + bz * dist);
  camPos.lerp(want, 0.18);
  camLook.lerp(new THREE.Vector3(s.x - bx * 0.9, s.y * 0.7 + 0.55, s.z - bz * 0.9), 0.25);
  camera.position.copy(camPos); camera.lookAt(camLook);
  if (/side/.test(location.hash)) {   // test hook: a side-on close-up of the rider (toe side)
    const [nx, nz] = [-Math.sin(s.heading), -Math.cos(s.heading)], sx = -nz * sg, sz = nx * sg;
    camera.position.set(s.x + sx * 2.6, s.y + 1.0, s.z + sz * 2.6); camera.lookAt(s.x, s.y + 0.8, s.z);
  }
  // ---- HUD ----
  const last = s.last;
  if (last && last.t < 2.2) { trickEl.textContent = last.name; sub.textContent = last.points ? `+${last.points}` : 'Press on'; hud.style.opacity = last.t < 1.8 ? '1' : '0'; }
  else hud.style.opacity = '0';
  stat.textContent = `${(v * 3.6).toFixed(0)} km/h   ${s.score} pts${/debug/.test(location.hash) ? `   ${t.phase} ${s.grounded ? 'G' : 'A'} lean ${s.lean.toFixed(2)}` : ''}`;
  renderer.render(scene, camera);
}

const tick = createLoop(step, render);
renderer.setAnimationLoop(tick);
