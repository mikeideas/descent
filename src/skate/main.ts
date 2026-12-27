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
import { newMotion, stepMotion, type MotionEvent } from './motion';
import { createSound } from './sound';

const renderer = new THREE.WebGPURenderer({ antialias: true });
renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
renderer.setSize(innerWidth, innerHeight);
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
document.body.appendChild(renderer.domElement);
// no zooming on phones: block pinch (iOS gesture events) and double-tap zoom (a second quick tap off the buttons)
for (const ev of ['gesturestart', 'gesturechange', 'gestureend', 'dblclick']) document.addEventListener(ev, (e) => e.preventDefault(), { passive: false });
{ let lastTap = 0, lastRev = false; document.addEventListener('touchend', (e) => {
  const now = performance.now(), onButton = (e.target as HTMLElement).closest?.('button,a');
  if (now - lastTap < 350 && !onButton) e.preventDefault(); lastTap = now; }, { passive: false }); }
document.addEventListener('touchmove', (e) => { if (e.touches.length > 1) e.preventDefault(); }, { passive: false });
const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(70, innerWidth / innerHeight, 0.05, 600);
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
let menuOpen = false, menuPin = false, menuRespawn = false;
const paintMenu = () => {
  const fr = settings.goofy ? 'right' : 'left', bk = settings.goofy ? 'left' : 'right';
  const b = (on: boolean) => `flex:1;padding:11px 0;border-radius:10px;font:800 14px system-ui;border:1.5px solid #15171a;background:${on ? '#15171a' : 'transparent'};color:${on ? '#f3f2ee' : '#15171a'}`;
  card.innerHTML = `<div style="font:800 18px system-ui;margin-bottom:12px">Settings</div>
  <div style="font:800 11px system-ui;letter-spacing:.12em;opacity:.6;margin-bottom:6px">STANCE</div>
  <div style="display:flex;gap:8px;margin-bottom:14px"><button id="st-r" style="${b(!settings.goofy)}">Regular</button><button id="st-g" style="${b(settings.goofy)}">Goofy</button></div>
  <div><b>Each stick is a foot</b> (Skater XL). ${cap(fr)} stick = front foot, ${bk} stick = back foot.</div>
  <div><b>Push</b>: PUSH, hold to keep pushing (pad A = right foot, X = left foot: the front foot is a mongo push; keys Space / Shift). <b>Brake</b>: BRAKE (pad B, key X).</div>
  <div><b>Turn</b>: both sticks the same way sideways${input.touch ? '' : ' or LT / RT (Q / E)'}. Slow down and turn to <b>kickturn</b>.</div>
  <div><b>Ollie</b>: ${bk} stick down, let it snap back. <b>Nollie</b>: ${fr} stick up, let go. Both sticks down first for a higher pop.</div>
  <div><b>Flips</b>: flick the ${fr} stick out as you pop (${settings.goofy ? 'right = kickflip, left = heelflip' : 'left = kickflip, right = heelflip'}). <b>Shove-it</b>: swing the ${bk} stick sideways. Both: varials, 360 flips.</div>
  <div><b>Manual</b>: ${bk} stick part way down and hold. <b>Nose manual</b>: ${fr} stick part way up.</div>
  <div><b>Powerslide</b>: push the sticks toward or away from each other. <b>Revert</b>: hold a turn as you land and the board swings round under you; you roll away fakie (+50 on the trick). On flat ground, push the sticks all the way apart and let go past halfway.</div>
  <div><b>Kickturn</b>: slow down (walking pace) and turn: the nose lifts and you pivot on the back wheels. Alternate left and right quickly to tic-tac forward.</div>
  <div><b>Air</b>: both sticks sideways (or LT / RT) spin; the catch is automatic; GRAB (LB / RB) grabs.</div>
  <div><b>Camera</b>: VIEW cycles low / follow / first person / board cam (pad Y, key V); ◀▶ swaps the shoulder (D-pad left / right, [ ]).</div>
  <div style="margin-bottom:14px"><b>Respawn</b>: pad D-pad down sets the spot, up goes back (keys P / Backspace). Pad Back swaps stance.</div>
  <div style="display:flex;gap:8px;margin-bottom:14px"><button id="pin" style="${b(false)}">Set respawn here</button><button id="resp" style="${b(false)}">Respawn</button></div>
  <div style="font:12px system-ui;opacity:.6;margin:-6px 0 12px">Descent (the wingsuit game) is at <a href="/">the front page</a>; the old skate-and-fly mountain is at <a href="/legacy.html">/legacy.html</a>.</div>
  <button id="close" style="width:100%;padding:12px 0;border-radius:10px;border:0;background:#15171a;color:#f3f2ee;font:800 14px system-ui">Back to skating</button>`;
  card.querySelector<HTMLButtonElement>('#st-r')!.onclick = () => { saveSettings({ goofy: false }); paintMenu(); };
  card.querySelector<HTMLButtonElement>('#st-g')!.onclick = () => { saveSettings({ goofy: true }); paintMenu(); };
  card.querySelector<HTMLButtonElement>('#close')!.onclick = () => setMenu(false);
  card.querySelector<HTMLButtonElement>('#pin')!.onclick = () => { menuPin = true; setMenu(false); };
  card.querySelector<HTMLButtonElement>('#resp')!.onclick = () => { menuRespawn = true; setMenu(false); };
};
const cap = (t: string) => t[0].toUpperCase() + t.slice(1);
const setMenu = (o: boolean) => { menuOpen = o; panel.style.display = o ? 'flex' : 'none'; if (o) paintMenu(); };
menuBtn.addEventListener('pointerdown', (e) => { e.preventDefault(); e.stopPropagation(); setMenu(!menuOpen); });
panel.addEventListener('pointerdown', (e) => { if (e.target === panel) setMenu(false); e.stopPropagation(); });
addEventListener('keydown', (e) => { if ((e.code === 'Escape' || e.code === 'KeyM') && !e.repeat) setMenu(!menuOpen); });
let padStart = false;

// ---- test hooks: window.__skate (state, and an input override for scripted checks) ----
let override: SkateInput | null = null;
let paused = false;
(window as unknown as { __skate: unknown }).__skate = { s, P, camera, get m() { return motion; }, set: (i: SkateInput | null) => { override = i; }, pause: (p: boolean) => { paused = p; } };

// ---- body motion and pose ----
const motion = newMotion();
const sound = createSound();
const pose: Pose = { goofy: false, front: new THREE.Vector3(), back: new THREE.Vector3(), frontFree: false, backFree: false, lean: 0, m: motion, push: 0, pushPhase: 0 };
let rolled = 0;
const bailBoard = { x: 0, z: 0, vx: 0, vz: 0, yaw: 0, spin: 0, roll: 0, on: false };
// ---- camera views (VIEW button, V key, pad Y) and shoulder (the ◀▶ button, [ ], pad D-pad left / right) ----
type View = 'low' | 'follow' | 'pov' | 'board';
const VIEWS: Record<View, { fov: number; dist: number; h: number; look: number; side: number; label: string }> = {
  low: { fov: 70, dist: 1.55, h: 0.3, look: 0.74, side: 0.18, label: 'Low (filmer)' },
  follow: { fov: 60, dist: 2.6, h: 1.25, look: 0.9, side: 0.26, label: 'Follow' },
  pov: { fov: 75, dist: 0, h: 0, look: 0, side: 0, label: 'First person' },
  board: { fov: 74, dist: 0, h: 0, look: 0, side: 0, label: 'Board cam' },
};
const ORDER: View[] = ['low', 'follow', 'pov', 'board'];
let view: View = (localStorage.getItem('descent.view') as View) in VIEWS ? localStorage.getItem('descent.view') as View : 'low';
let shoulder = settings.goofy ? -1 : 1, shoulderK = shoulder;   // regular starts on the right shoulder, goofy on the left
let pin = { x: 0, z: 0, heading: 0 };
const tmpV = new THREE.Vector3();
const toast = (t: string) => { s.last = { name: t, points: 0, t: 0.4 }; };
function handleEdges() {
  const e = input.takeEdges();
  if (menuPin) { e.pin = true; menuPin = false; } if (menuRespawn) { e.respawn = true; menuRespawn = false; }
  if (e.view) { view = ORDER[(ORDER.indexOf(view) + 1) % ORDER.length]; try { localStorage.setItem('descent.view', view); } catch { /* */ } toast(VIEWS[view].label); }
  if (e.shoulder) shoulder = e.shoulder === 2 ? -shoulder : e.shoulder;
  if (e.pin) { pin = { x: s.x, z: s.z, heading: s.heading }; toast('Respawn set'); }
  if (e.swap) { saveSettings({ goofy: !settings.goofy }); e.respawn = true; }
  if (e.respawn) { Object.assign(s, { x: pin.x, z: pin.z, y: 0, vx: 0, vy: 0, vz: 0, heading: pin.heading, grounded: true, bailT: 0, slideYaw: 0, fakie: false }); toast('Respawn'); }
}
const camPos = new THREE.Vector3(0, 1.4, 3), camLook = new THREE.Vector3(), camYaw = { v: 0 };

function step(dt: number) {
  const gp = navigator.getGamepads?.().find((g) => g), st = !!gp?.buttons[9]?.pressed; if (st && !padStart) setMenu(!menuOpen); padStart = st;
  handleEdges();
  if (menuOpen || paused) return;
  const inp = override ?? input.read();
  const wasGround = s.grounded, wasBail = s.bailT > 0;
  const ev = stepSkater(s, inp, dt);
  const mev: MotionEvent[] = [];
  for (const e of ev) {
    if (e.kind === 'pop') { mev.push({ kind: 'pop', power: e.power }); sound.pop(e.power); }
    if (e.kind === 'land') { mev.push({ kind: 'land', vy: s.landVy, sketch: s.landSketch }); sound.land(Math.abs(s.landVy)); }
    if (e.kind === 'bail') { mev.push({ kind: 'bail' }); sound.land(4); }
  }
  if (s.kickTap !== lastTap) { lastTap = s.kickTap; sound.tap(); }
  if (s.revDir !== 0 && !lastRev) sound.scrape();   // one-shot scrape as the revert starts
  lastRev = s.revDir !== 0;
  if (!wasGround && s.grounded && !ev.some((e) => e.kind === 'land' || e.kind === 'bail')) mev.push({ kind: 'land', vy: s.landVy, sketch: 0 });
  stepMotion(motion, s, mev, dt);
  // the board shoots off on a bail and tumbles to a stop
  if (s.bailT > 0 && !wasBail) {
    const [nx, nz] = [-Math.sin(s.heading), -Math.cos(s.heading)], v = speedOf(s) + 1.5;
    Object.assign(bailBoard, { x: 0, z: 0, vx: nx * v * (s.fakie ? -1 : 1), vz: nz * v * (s.fakie ? -1 : 1), yaw: 0, spin: (Math.random() - 0.5) * 8, roll: 0, on: true });
  }
  if (bailBoard.on) {
    bailBoard.x += bailBoard.vx * dt; bailBoard.z += bailBoard.vz * dt; bailBoard.vx *= 1 - 1.6 * dt; bailBoard.vz *= 1 - 1.6 * dt;
    bailBoard.yaw += bailBoard.spin * dt; bailBoard.spin *= 1 - 2 * dt;
    if (s.bailT <= 0) bailBoard.on = false;
  }
  // board wheels roll
  if (s.grounded) { const v = alongSpeed(s); rolled += v * dt; board.roll(v * dt); }
  sound.roll(s.grounded && s.bailT <= 0 ? speedOf(s) : 0, s.slideK, s.braking);
  // ---- feet from the trick state ----
  const t = s.tricks, nose = t.last.nose, tail = t.last.tail;
  const air = !s.grounded || s.popDelay > 0, free = !s.grounded && !t.caught;
  const setupTail = t.phase === 'setup' && t.popStick === 'tail', setupNose = t.phase === 'setup' && t.popStick === 'nose';
  const fz = setupNose ? -0.3 : -0.17, bz = setupTail ? 0.3 : 0.2;
  pose.goofy = s.goofy;
  const prevF = pose.front.clone(), prevB = pose.back.clone();
  pose.front.set(nose.x * 0.035, 0, fz + Math.min(0, nose.y) * 0.03);
  pose.back.set(tail.x * 0.035, 0, bz + Math.max(0, tail.y) * 0.02);
  if (air && !free && !s.grounded && motion.popT < 0.25) {
    // ollie: the front foot drags up the grip toward the nose to level the board, the back foot rises off the tail
    const k = Math.sin(Math.PI * Math.min(1, motion.popT / 0.25));
    pose.front.z += (t.nollie ? 0.12 : -0.1) * k; pose.back.y += 0.0;
  }
  if (free) {   // flipping: the flick foot kicks off its edge then tucks up, the pop foot lifts away; both hover over the board
    const k = Math.min(1, s.airT / 0.12), out = Math.max(0, 1 - Math.max(0, s.airT - 0.12) / 0.2);
    const flickSide = Math.sign(t.flipTarget) * -1;   // kickflip (+) kicks off the heel side (-x)
    pose.front.set(flickSide * 0.22 * k * out, 0.1 + 0.05 * k, -0.2);
    pose.back.set(tail.x * 0.08, 0.13, 0.22);
  }
  pose.frontFree = pose.backFree = free;
  pose.fakie = s.fakie; pose.bailT = s.bailT > 0 ? P.BAIL_T - s.bailT : undefined;
  if (s.bailT > 0) { pose.front.set(0.05, -0.1, -0.22); pose.back.set(-0.05, -0.1, 0.24); pose.frontFree = pose.backFree = true; }   // off the board, feet on the ground
  // feet move like feet: quick but not instant (a catch is a stamp of about 50 ms, a slide along the grip about 80 ms)
  const fk = Math.min(1, (free ? 30 : 20) * dt);
  pose.front.copy(prevF.lerp(pose.front, fk)); pose.back.copy(prevB.lerp(pose.back, fk));
  const stroke = s.pushHeld > 0.2 ? P.PUSH_T / 1.25 : P.PUSH_T;
  pose.push = s.pushT > 0 ? Math.min(1, Math.sin(Math.PI * (1 - s.pushT / stroke)) * 1.6) : 0;
  pose.pushPhase = s.pushT > 0 ? 1 - s.pushT / stroke : 0;
  pose.mongo = s.mongo;
  pose.shiftZ = s.kickK * 0.1 * (s.fakie ? -1 : 1);   // kickturn: weight over the back truck (the front one riding fakie)
}

let lastTap = 0, lastRev = false;
function render() {
  const fdt = frameDt();
  const sg = s.goofy ? -1 : 1, t = s.tricks;
  const slideYaw = s.slideYaw;
  rig.position.set(s.x, s.y, s.z);
  rig.rotation.set(0, s.heading + slideYaw, 0);
  // board: flip about its long axis, shove-it about the vertical, pop and manual pitch, carve roll, tweaks
  const travel = s.fakie ? -1 : 1;
  let pitch = 0;
  if (!s.grounded && s.airT < 0.3) pitch = 0.55 * Math.sin(Math.PI * Math.min(1, s.airT / 0.3)) * (t.nollie ? -1 : 1);
  if (t.phase === 'setup') pitch = 0.06 * (t.popStick === 'tail' ? 1 : -1);
  if (s.popDelay > 0) pitch = 0.5 * (1 - s.popDelay / P.POP_DELAY) * (t.nollie ? -1 : 1);   // the tail snaps down: nose comes up
  pitch += s.manual * 0.2 + t.tweak.pitch * 0.6;
  const kf = s.kickK, ks = kf * kf * kf * (10 - 15 * kf + 6 * kf * kf);   // smootherstep
  pitch += ks * P.KICK_NOSE * travel;   // kickturn: the nose (or tail, fakie) lifts as the weight goes on the back wheels
  // on the ground a pitched board rocks on one truck: lift its middle so those wheels stay on the concrete
  const rock = s.grounded && s.popDelay <= 0 ? Math.abs(Math.sin(pitch)) * P.WHEELBASE / 2 : 0;
  pivot.position.set(0, DECK.TOP + motion.tuck + (s.popDelay > 0 ? 0.02 : 0) + rock, 0);
  pivot.rotation.set(pitch, sg * (t.shuv * Math.PI + t.tweak.shifty * 0.8), -s.lean * travel + motion.wobble + sg * (t.flip * Math.PI * 2 + t.tweak.roll));
  if (bailBoard.on) {   // bailed: the board rolls away on its own
    const c = Math.cos(-s.heading), sn = Math.sin(-s.heading);
    pivot.position.set(bailBoard.x * c - bailBoard.z * sn, DECK.TOP, bailBoard.x * sn + bailBoard.z * c);
    pivot.rotation.set(0, bailBoard.yaw, 0);
  }
  pose.lean = pivot.rotation.z * (s.grounded ? 1 : 0);
  rig.updateMatrixWorld(true);
  rider.update(pose);
  rider.clothStep(fdt);
  world.follow(s.x, s.z);
  // ---- camera: behind and above, looking along the way you are rolling ----
  const v = speedOf(s);
  const travelYaw = v > 0.3 ? Math.atan2(-s.vx, -s.vz) : s.heading + (s.fakie ? Math.PI : 0);
  let d = travelYaw - camYaw.v; d = Math.atan2(Math.sin(d), Math.cos(d));
  // Skater XL follow cam: turns toward the travel at 10/s on the ground, not at all in the air, slowly through slides and reverts
  const camRate = !s.grounded ? 0 : s.slideK > 0.1 || s.revertT > 0 ? 1.5 : view === 'follow' ? 10 : 6;
  camYaw.v += d * (1 - Math.exp(-camRate * fdt));
  shoulderK += (shoulder - shoulderK) * (1 - Math.exp(-4 * fdt));   // shoulder swap lerps at 4/s
  const V = VIEWS[view];
  const fov = V.fov + Math.min(6, Math.max(0, v - 4) * 0.4); if (Math.abs(camera.fov - fov) > 0.05) { camera.fov += (fov - camera.fov) * Math.min(1, 4 * fdt); camera.updateProjectionMatrix(); }
  const bx = Math.sin(camYaw.v), bz = Math.cos(camYaw.v);   // behind = opposite of travel
  const rx = -bz, rz = bx;                                    // the travel's right
  const dist = V.dist + Math.min(0.35, v * 0.04), side = V.side * shoulderK;
  let want: THREE.Vector3, look: THREE.Vector3;
  if (view === 'pov') {
    rider.headWorld(tmpV);
    want = tmpV.clone().addScaledVector(new THREE.Vector3(-bx, 0, -bz), 0.34).add(new THREE.Vector3(0, 0.06, 0)); look = want.clone().add(new THREE.Vector3(-bx * 3, -1.0, -bz * 3));   // just ahead of the face, past the front shoulder
  } else if (view === 'board') {
    const [nx, nz] = [-Math.sin(s.heading), -Math.cos(s.heading)], tr = s.fakie ? -1 : 1;
    want = new THREE.Vector3(s.x - nx * 1.05 * tr, s.y + 0.14, s.z - nz * 1.05 * tr); look = new THREE.Vector3(s.x + nx * 0.4 * tr, s.y + 0.7, s.z + nz * 0.4 * tr);   // skate cam: low, riding along behind the tail
  } else {
    // height follows 42% of the jump (Skater XL)
    want = new THREE.Vector3(s.x + bx * dist + rx * side, Math.max(0.22, s.y * 0.42 + V.h), s.z + bz * dist + rz * side);
    look = new THREE.Vector3(s.x - bx * 1.1 + rx * side * 0.4, s.y * 0.75 + V.look - motion.impact * 0.05, s.z - bz * 1.1 + rz * side * 0.4);
  }
  const snap = view === 'pov' || view === 'board';
  camPos.lerp(want, snap ? 1 : 1 - Math.exp(-12 * fdt));
  camLook.lerp(look, snap ? 1 : 1 - Math.exp(-16 * fdt));
  camera.position.copy(camPos); camera.lookAt(camLook);
  if (/nose/.test(location.hash)) {   // test hook: profile from in front of the nose (shows the back bend and knee drive)
    const [nx, nz] = [-Math.sin(s.heading), -Math.cos(s.heading)];
    camera.position.set(s.x + nx * 2.4 - nz * 0.6 * sg, s.y + 0.95, s.z + nz * 2.4 + nx * 0.6 * sg); camera.lookAt(s.x, s.y + 0.75, s.z);
  } else if (/side/.test(location.hash)) {   // test hook: a side-on close-up of the rider (toe side)
    const [nx, nz] = [-Math.sin(s.heading), -Math.cos(s.heading)], sx = -nz * sg, sz = nx * sg;
    camera.position.set(s.x + sx * 2.6, s.y + 1.0, s.z + sz * 2.6); camera.lookAt(s.x, s.y + 0.8, s.z);
  }
  // ---- HUD ----
  const last = s.last;
  if (last && last.t < 2.2) { trickEl.textContent = last.name; sub.textContent = last.points ? `+${last.points}` : last.name === 'Bail' ? 'Press on' : ''; hud.style.opacity = last.t < 1.8 ? '1' : '0'; }
  else hud.style.opacity = '0';
  stat.textContent = `${(v * 3.6).toFixed(0)} km/h   ${s.score} pts${/debug/.test(location.hash) ? `   ${t.phase} ${s.grounded ? 'G' : 'A'} lean ${s.lean.toFixed(2)}` : ''}`;
  renderer.render(scene, camera);
}

let lastFrame = performance.now();
function frameDt() { const n = performance.now(), d = (n - lastFrame) / 1000; lastFrame = n; return Math.max(1 / 240, Math.min(0.1, d)); }
const tick = createLoop(step, render);
renderer.setAnimationLoop(tick);
