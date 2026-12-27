// Skimdeck, a skimboarding game (it was 'Descent: Endless Barrel' until v0.41; Descent is now the wingsuit game, ../descent). Run down the beach with the board, drop it on the wet sand and step on, skim out
// to one endless shorebreak barrel and ride it with the skate game's two sticks (each stick a foot). ./sim.ts rides at a fixed
// 60 Hz; this file draws the wave and the beach, poses the rider (the rig's own run and jump clips on the beach), follows with
// the camera (kept inside the tube and out of the water) and shows the scores.
import * as THREE from 'three/webgpu';
import { createLoop } from '../core/loop';
import { settings, saveSettings, onSettings } from '../core/settings';
import { createRider, type Pose } from '../skate/rider';
import { DECK } from '../skate/board';
import { createSkateInput } from '../skate/input';
import { newMotion, stepMotion, type MotionEvent } from '../skate/motion';
import { createSound } from '../skate/sound';
import type { SkateInput } from '../skate/sim';
import { newSurfer, stepSurfer, startRun, place, loaded, chainMult, SP } from './sim';
import { createWave, createBeach, loadPhotoWater, drawnWater } from './waveMesh';
import { createProps } from './props';
import { newChase, stepChase, type V3 } from './chaseCam';
import { Room, riderOf, roomCode, validRoom } from './net';
import { createFriends } from './friends';
import { makeSkimboard, SKIM } from './skimboard';
import { facePoint, sTop, barrelK, radiusAt, faceR, spanAt, shoreY, peelAt } from './wave';

// phones: a lower pixel-ratio cap, a smaller shadow map, and the resolution steps down (and back up) with the frame time
const PHONE = matchMedia('(pointer: coarse)').matches || 'ontouchstart' in window;
const renderer = new THREE.WebGPURenderer({ antialias: true });
let pixelRatio = Math.min(devicePixelRatio, PHONE ? 1.5 : 2);
renderer.setPixelRatio(pixelRatio);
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
scene.fog = new THREE.Fog(0xdcebf1, 90, 340);   // a pale sea haze toward the horizon (the sky dome paints the rest)
const camera = new THREE.PerspectiveCamera(72, innerWidth / innerHeight, 0.05, 800);
addEventListener('resize', () => { renderer.setSize(innerWidth, innerHeight); camera.aspect = innerWidth / innerHeight; camera.updateProjectionMatrix(); });
scene.add(new THREE.HemisphereLight(0xe2f0fb, 0x8a7a5e, 1.35));   // sky above, warm sand bounce below
const sun = new THREE.DirectionalLight(0xfff0d8, 2.9);
// a low afternoon sun out over the sea: the lip glows backlit, the wet sand flares, shadows fall toward the beach (as in the clips)
const SUN = new THREE.Vector3(0.22, 0.42, -0.88).normalize();
sun.castShadow = true; sun.shadow.mapSize.set(PHONE ? 1024 : 2048, PHONE ? 1024 : 2048);
Object.assign(sun.shadow.camera, { left: -6, right: 6, top: 6, bottom: -6, near: 0.5, far: 50 });
sun.shadow.bias = -0.0004; sun.shadow.normalBias = 0.03;
scene.add(sun, sun.target);

// the water's foam: drawn at start-up (live); #photo on the dev server streams the Pexels photographs instead, to compare; #plain = the old water
const photoWater = /plain/.test(location.hash) ? undefined : !(import.meta.env.DEV && /photo/.test(location.hash)) ? drawnWater() : loadPhotoWater('https://images.pexels.com/photos/16962476/pexels-photo-16962476.jpeg?auto=compress&w=1024', 'https://images.pexels.com/photos/18051278/pexels-photo-18051278.jpeg?auto=compress&w=1024');
const wave = createWave(scene, SUN, photoWater);
const beach = createBeach(scene, SUN);
const props = createProps(scene, SUN);

// rig = the board's frame (normal up, nose along the board); pivot = deck top, carries flip / shove-it / roll
const rig = new THREE.Group(); scene.add(rig);
const pivot = new THREE.Group(); pivot.rotation.order = 'YXZ'; pivot.position.y = DECK.TOP; rig.add(pivot);
const boardMesh = makeSkimboard(); pivot.add(boardMesh);
const looseBoard = makeSkimboard(); scene.add(looseBoard);   // the board when it is not under the feet: carried, dropped, washed off
const rider = createRider(rig, pivot, { outfit: 'skim' });
// the wake: two white foam lines peeling off the rails behind the board, spreading and fading over a couple of seconds
const WAKE = 70;
const wakePts: { a: THREE.Vector3; b: THREE.Vector3; t: number }[] = [];
const wakeGeo = new THREE.BufferGeometry();
const wakePos = new Float32Array(WAKE * 4 * 3), wakeCol = new Float32Array(WAKE * 4 * 3);
wakeGeo.setAttribute('position', new THREE.BufferAttribute(wakePos, 3)); wakeGeo.setAttribute('color', new THREE.BufferAttribute(wakeCol, 3));
{ const idx: number[] = []; for (const side of [0, 1]) for (let k = 0; k < WAKE - 1; k++) { const a = (side * WAKE + k) * 2; idx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2); } wakeGeo.setIndex(idx); }
const wakeMesh = new THREE.Mesh(wakeGeo, new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide }));
wakeMesh.frustumCulled = false; scene.add(wakeMesh);
let wakeAcc = 0;
const input = createSkateInput({ push: 'RUN', brake: 'DROP', shoulder: false, feet: true, view: false });
const sound = createSound();

const s = newSurfer(settings.goofy);
input.setStance(settings.goofy);
onSettings(() => { s.goofy = settings.goofy; input.setStance(settings.goofy); });

// ---- HUD ----
const css = (el: HTMLElement, st: string) => { el.style.cssText = st; return el; };
// the callout: big italic words for a moment (PERFECT DROP!, CRITICAL WRAP!, red when it goes wrong)
const hud = css(document.createElement('div'), 'position:fixed;left:0;right:0;top:calc(17% + env(safe-area-inset-top));text-align:center;pointer-events:none;z-index:5;' +
  'font:italic 900 24px system-ui;color:#fff;letter-spacing:.03em;transition:opacity .25s;text-shadow:0 2px 0 rgba(0,40,50,0.35),0 3px 10px rgba(0,30,50,0.45)');
const sub = css(document.createElement('div'), 'font:700 15px system-ui;opacity:.85;margin-top:4px');
const trickEl = document.createElement('div'); hud.append(trickEl, sub);
const tubeEl = css(document.createElement('div'), 'position:fixed;left:0;right:0;top:calc(37% + env(safe-area-inset-top));text-align:center;pointer-events:none;z-index:5;' +
  'font:900 22px system-ui;color:#eafffb;letter-spacing:.14em;text-shadow:0 2px 8px rgba(0,40,60,0.6);opacity:0;transition:opacity .2s');
const stat = css(document.createElement('div'), 'position:fixed;left:50%;transform:translateX(-50%);top:calc(14px + env(safe-area-inset-top));pointer-events:none;z-index:5;' +
  'font:700 12px ui-monospace,Menlo,monospace;color:#fff;opacity:.9;text-shadow:0 1px 3px rgba(0,30,50,0.6);white-space:nowrap');
const hintEl = css(document.createElement('div'), 'position:fixed;left:50%;transform:translateX(-50%);top:calc(72px + env(safe-area-inset-top));max-width:88vw;text-align:center;pointer-events:none;z-index:5;' +
  'font:700 14px system-ui;color:#fff;text-shadow:0 1px 4px rgba(0,30,50,0.7);transition:opacity .3s');
// the pump meter: lights on each swing, fuller for a better one; the stance and slide read-outs beside it
const meter = css(document.createElement('div'), 'position:fixed;left:50%;transform:translateX(-50%);bottom:calc(150px + env(safe-area-inset-bottom));pointer-events:none;z-index:5;' +
  'display:flex;gap:10px;align-items:center;font:800 11px system-ui;letter-spacing:.12em;color:#fff;text-shadow:0 1px 3px rgba(0,30,50,0.7)');
const pumpBox = css(document.createElement('div'), 'display:flex;align-items:center;gap:6px');
const pumpBar = css(document.createElement('div'), 'width:90px;height:8px;border-radius:4px;background:rgba(255,255,255,0.25);overflow:hidden');
const pumpFill = css(document.createElement('div'), 'height:100%;width:0;background:#7ff0e0;border-radius:4px');
pumpBar.appendChild(pumpFill); pumpBox.append('PUMP', pumpBar);
// the WAVE bar: how hard the wave is driving you right now (full in its sweet spot, about 7 m ahead of the curl, high on the face)
const waveBox = css(document.createElement('div'), 'display:flex;align-items:center;gap:6px');
const waveBar = css(document.createElement('div'), 'width:90px;height:8px;border-radius:4px;background:rgba(255,255,255,0.25);overflow:hidden');
const waveFill = css(document.createElement('div'), 'height:100%;width:0;background:#ffffff;border-radius:4px;transition:width .1s');
waveBar.appendChild(waveFill); waveBox.append('WAVE', waveBar);
const stanceEl = document.createElement('span'), slideEl = document.createElement('span'), paceEl = document.createElement('span');
// how the last PUMP tap landed, over the PUMP bar
const rateEl = css(document.createElement('div'), 'position:fixed;left:50%;transform:translateX(-50%);bottom:calc(210px + env(safe-area-inset-bottom));pointer-events:none;z-index:5;font:900 16px system-ui;letter-spacing:.08em;text-shadow:0 1px 4px rgba(0,30,50,0.7);transition:opacity .25s;opacity:0');
document.body.appendChild(rateEl);
let pumpTips = Number(localStorage.getItem('descent.pumptips') ?? '0'), tipT = 99, wasOnFace = false;
meter.append(stanceEl, waveBox, pumpBox, paceEl, slideEl);
// a big speedometer over the meters
const speedEl = css(document.createElement('div'), `position:fixed;right:calc(18px + env(safe-area-inset-right));bottom:calc(${PHONE ? 186 : 16}px + env(safe-area-inset-bottom));pointer-events:none;z-index:5;` +
  'font:italic 900 22px system-ui;color:#fff;letter-spacing:.02em;text-shadow:0 2px 6px rgba(0,30,50,0.6);transition:color .2s');
// panels: the session score (top left), the wave you are on (top right); the move chain (under the callout); the controls for
// what you are doing right now (bottom left on a computer, under the menu on a phone)
const panelCss = 'position:fixed;pointer-events:none;z-index:5;background:rgba(20,45,55,0.38);-webkit-backdrop-filter:blur(6px);backdrop-filter:blur(6px);border-radius:10px;padding:6px 11px;color:#fff;';
const scoreEl = css(document.createElement('div'), panelCss + `left:calc(12px + env(safe-area-inset-left));top:calc(${PHONE ? 74 : 12}px + env(safe-area-inset-top));font:800 11px system-ui;letter-spacing:.08em`);
const waveEl = css(document.createElement('div'), panelCss + `right:calc(12px + env(safe-area-inset-right));top:calc(${PHONE ? 74 : 12}px + env(safe-area-inset-top));font:700 11px system-ui;text-align:right;max-width:46vw`);
const chainEl = css(document.createElement('div'), 'position:fixed;left:6%;right:6%;top:calc(17% + 34px + env(safe-area-inset-top));text-align:center;pointer-events:none;z-index:5;transition:opacity .3s;' +
  'font:italic 900 15px system-ui;color:#fff;letter-spacing:.04em;text-shadow:0 2px 6px rgba(0,30,50,0.6)');
const ctxEl = css(document.createElement('div'), PHONE
  ? 'position:fixed;left:50%;transform:translateX(-50%);top:calc(70px + env(safe-area-inset-top));max-width:60vw;text-align:center;pointer-events:none;z-index:5;font:700 12px system-ui;color:#fff;text-shadow:0 1px 4px rgba(0,30,50,0.8)'
  : panelCss + 'left:calc(12px + env(safe-area-inset-left));bottom:calc(12px + env(safe-area-inset-bottom));font:600 12px system-ui;max-width:52vw');
document.body.append(hud, stat, hintEl, speedEl, chainEl);   // a clean screen (Michael): score, wave, hints and meters live in MENU or nowhere
if (!/debug/.test(location.hash)) stat.style.display = 'none';

// ---- menu ----
const menuBtn = css(document.createElement('div'), 'position:fixed;left:50%;transform:translateX(-50%);top:calc(34px + env(safe-area-inset-top));padding:6px 12px;' +
  'border-radius:12px;z-index:6;background:rgba(255,255,255,0.35);border:1.5px solid rgba(255,255,255,0.7);font:800 11px system-ui;letter-spacing:.1em;color:#fff;cursor:pointer;touch-action:none');
menuBtn.textContent = 'MENU';
const panel = css(document.createElement('div'), 'position:fixed;inset:0;display:none;align-items:center;justify-content:center;z-index:7;background:rgba(5,25,35,0.55);touch-action:none');
const card = css(document.createElement('div'), 'width:min(480px,92vw);max-height:88vh;overflow:auto;padding:20px;border-radius:16px;background:#f2f5f4;color:#10222a;font:14px/1.5 system-ui');
panel.appendChild(card); document.body.append(menuBtn, panel);
let menuOpen = false;
// ---- riding with friends: a private room behind a link (./net.ts) ----
const roomEl = css(document.createElement('div'), 'position:fixed;left:50%;transform:translateX(-50%);bottom:calc(6px + env(safe-area-inset-bottom));pointer-events:none;z-index:5;font:800 11px system-ui;letter-spacing:.06em;color:#fff;text-shadow:0 1px 4px rgba(0,30,50,0.8)');
document.body.appendChild(roomEl);
let shareNote = '';
const room = new Room(() => {
  const n = room.riders.size + 1;
  roomEl.textContent = room.state === 'on' ? (n > 1 ? `${n} RIDING` : 'WAITING FOR FRIENDS') : room.state === 'joining' ? 'JOINING…' : room.state === 'lost' ? 'RECONNECTING…' : room.state === 'full' ? 'THAT ROOM IS FULL' : '';
  if (room.note) { s.last = { name: room.note, points: 0, t: 0 }; room.note = ''; }
  if (menuOpen) paintMenu();
});
const friends = createFriends(scene, room);
const roomLink = () => `${location.origin}${location.pathname}?room=${room.code}`;
const setRoom = (code: string) => { if (code) room.join(code); else room.leave(); history.replaceState(null, '', `${location.pathname}${code ? `?room=${code}` : ''}${location.hash}`); };
const shareRoom = async () => {
  if (!room.code) setRoom(roomCode());
  try { if (navigator.share && input.touch) await navigator.share({ title: 'Skimdeck', text: 'Come ride with me', url: roomLink() }); else { await navigator.clipboard.writeText(roomLink()); shareNote = 'Link copied. Send it to a friend.'; } } catch { shareNote = 'Send this link to a friend:'; }
  paintMenu();
};
{ const c = new URLSearchParams(location.search).get('room'); if (validRoom(c)) setTimeout(() => room.join(c)); }
// every view is behind the rider; first person is only a choice in the menu, never on a button you can brush by accident
type View = 'behind' | 'close' | 'pov';
const savedView = localStorage.getItem('descent.cam');
let view: View = savedView === 'close' || savedView === 'pov' ? savedView : 'behind';
const setView = (v: View) => { view = v; try { localStorage.setItem('descent.cam', v); } catch { /* */ } };
const paintMenu = () => {
  const fr = settings.goofy ? 'right' : 'left', bk = settings.goofy ? 'left' : 'right';
  const b = (on: boolean) => `flex:1;padding:11px 0;border-radius:10px;font:800 13px system-ui;border:1.5px solid #10222a;background:${on ? '#10222a' : 'transparent'};color:${on ? '#f2f5f4' : '#10222a'}`;
  card.innerHTML = `<div style="font:800 18px system-ui;margin-bottom:4px">Skimdeck</div>
  <div style="display:flex;gap:18px;margin:6px 0 12px;font:800 12px system-ui;letter-spacing:.06em"><div>SESSION<div style="font:900 22px system-ui">${s.score.toLocaleString('en-US')}</div></div><div>BEST RIDE<div style="font:900 22px system-ui">${Math.max(s.bestRide, s.rideScore).toLocaleString('en-US')}</div></div><div>BEST BARREL<div style="font:900 22px system-ui">${s.bestTube.toFixed(1)} s</div></div></div>
  <button id="restart" style="width:100%;padding:11px 0;border-radius:10px;border:1.5px solid #10222a;background:transparent;color:#10222a;font:800 13px system-ui;margin-bottom:14px">Restart the run</button>
  <div style="opacity:.7;margin-bottom:12px">Run down the beach, drop the board on the wet sand, skim out and get barrelled by a shorebreak that never ends.</div>
  <div style="font:800 11px system-ui;letter-spacing:.12em;opacity:.6;margin-bottom:6px">STANCE</div>
  <div style="display:flex;gap:8px;margin-bottom:14px"><button id="st-r" style="${b(!settings.goofy)}">Regular (left foot forward)</button><button id="st-g" style="${b(settings.goofy)}">Goofy (right foot forward)</button></div>
  <div style="font:800 11px system-ui;letter-spacing:.12em;opacity:.6;margin-bottom:6px">CAMERA</div>
  <div style="display:flex;gap:8px;margin-bottom:14px"><button id="cv-b" style="${b(view === 'behind')}">Behind</button><button id="cv-c" style="${b(view === 'close')}">Close behind</button><button id="cv-p" style="${b(view === 'pov')}">First person</button></div>
  <div style="font:800 11px system-ui;letter-spacing:.12em;opacity:.6;margin-bottom:6px">RIDE WITH FRIENDS</div>
  <div style="display:flex;gap:8px;margin-bottom:6px"><button id="rm-s" style="${b(!!room.code)}">${room.code ? 'Share the link again' : 'Start a room and share it'}</button>${room.code ? `<button id="rm-l" style="${b(false)}">Leave</button>` : ''}</div>
  <div style="opacity:.75;margin-bottom:14px;overflow-wrap:anywhere">${room.code ? `${shareNote} <b>${roomLink()}</b><br>${room.riders.size ? `${room.riders.size + 1} riding.` : 'Waiting for friends.'}` : 'Up to 8 of you on the same wave. Friends need the game password too.'}</div>
  <div><b>Each stick is a foot.</b> ${fr[0].toUpperCase() + fr.slice(1)} stick = front foot, ${bk} stick = back foot. Up = toward the nose, down = toward the tail. The feet on the sticks point the way yours do: toes to the ${settings.goofy ? 'left' : 'right'}.</div>
  <div><b>Turn</b>: both sticks left = turn left, both sticks right = turn right${input.touch ? '' : ' (or LT / RT, Q / E)'}. A turn is never a trick.</div>
  <div><b>Tricks</b>: load both feet, then flick. <b>Load</b>: both sticks down (weight on the tail) or both forward (nose), hold a beat until it says LOADED. <b>Flick</b>: both straight across = pop; ${fr} stick out to the side = flip; ${bk} stick out to the side = shove-it; both, opposite ways = flip and shove-it together. Loaded forward the feet swap jobs. It works in the air off the lip too. One stick alone, or lifting your thumbs, does nothing.</div>
  <div><b>Run</b>: hold RUN (pad A, Space) for a steady run; <b>tap RUN fast to sprint</b> (each tap is a harder stride: that is how you catch the wave). Or step each stick up in turn. Either stick sideways steers.</div>
  <div><b>Drop</b>: on the dark wet sand, DROP (pad B, X), or load both sticks down and flick them up. Dry sand stops the board dead; too late and you are wading.</div>
  <div><b>Weight</b>: both sticks <b>forward</b> = nose down, you run a little faster; both <b>back</b> = nose up, you slow down. (Flick out of it and it is a trick.)</div>
  <div><b>Pump with your feet</b>: both sticks forward then both back, in rhythm (hop, hop, hop), or side to side; one foot leading the other a touch (the snake) is the best.</div>
  <div><b>Build speed on the face</b> (goofy backside: left is up the face): carve right down the face, and right at the arch of the bottom turn <b>flick both sticks left</b>, front foot a touch before the back. You shoot back up the face with extra speed (you stay on the water). Carve down again a little slower, and repeat.</div>
  <div><b>Wide stance</b>: sticks apart up and down (front foot up, back foot down). Steadier, and the board can go fully sideways.</div>
  <div><b>Hydroplane sideways</b>: push the sticks apart sideways (${fr} stick ${fr}, ${bk} stick ${bk}), or toward each other for the other way. On the wave face the board lets go and runs down it fast; on flat water it scrubs speed. Hold it fully round with a wide stance for a 180 slide. Swing it back straight for a kick.</div>
  <div><b>Ride the wave</b>: the wave carries you. Its push is strongest in the pocket, about 7 m ahead of where it breaks and high on the face; the WAVE bar shows how hard it is driving you (teal = the sweet spot). Skim up onto the face there and it picks you up and throws you along. Drift out onto the shoulder and it lets you go.</div>
  <div><b>Pump</b>: <b>hold PUMP</b> and you pump on every beat for you. For more speed, <b>tap PUMP when it glows</b> (about twice a second): PERFECT and GOOD taps beat holding; mashing does nothing. Or swing the sticks left and right together, about two swings a second, in time (both thumbs together count most). Each good pump adds up to 13% speed, most when you are low on the face or heading down it (pumping while you climb is worth half). The PUMP bar lights and the phone buzzes on each one. PACE shows your speed against the wave: under 1.0x the curl is catching you. Pumping tops out at about 1.35x, so stall to sit back in the barrel.</div>
  <div><b>Stall</b>: STALL drags your back hand: slow down and sit deeper. <b>Rail grab</b>: hold GRAB on the wave and your back hand grabs the rail: it holds you tight to the face (you slide less, turn sharper) and a barrel ridden holding it scores 40% more.</div>
  <div><b>Carve for speed</b>: S-turns up and down the face pump too. Each turn at the bottom after a real drop presses speed out of the wave (CARVE PUMP); big turns can carry you out of the barrel and ahead of the wave. <b>Snake pump</b>: swing one stick and let the other follow a beat later, like your weight rolling from the front foot to the back: the best pump there is.</div>
  <div style="margin-bottom:14px"><b>Rollover</b>: out on the rolling part of the wave (no lip), race straight up the face: you go up over the top, past the crest, and drop back onto the face. <b>Air</b>: both sticks the same way spins you; load and flick for a flip; GRAB grabs. <b>Score</b>: barrels (deeper is more), wraps, slides, cutbacks, airs.</div>
  <div style="font:12px system-ui;opacity:.6;margin:-6px 0 12px">The skate game is at <a href="/skate">/skate</a>.</div>
  <div style="font:12px system-ui;opacity:.7;margin:0 0 12px"><a href="/" style="color:inherit">Descent (the wingsuit game) &rsaquo;</a></div>
  <button id="close" style="width:100%;padding:12px 0;border-radius:10px;border:0;background:#10222a;color:#f2f5f4;font:800 14px system-ui">Back to the beach</button>`;
  card.querySelector<HTMLButtonElement>('#st-r')!.onclick = () => { saveSettings({ goofy: false }); paintMenu(); };
  card.querySelector<HTMLButtonElement>('#st-g')!.onclick = () => { saveSettings({ goofy: true }); paintMenu(); };
  card.querySelector<HTMLButtonElement>('#restart')!.onclick = () => { startRun(s, s.curlX); setMenu(false); };
  card.querySelector<HTMLButtonElement>('#rm-s')!.onclick = () => { void shareRoom(); };
  const lv = card.querySelector<HTMLButtonElement>('#rm-l'); if (lv) lv.onclick = () => { shareNote = ''; setRoom(''); paintMenu(); };
  for (const [id, v] of [['#cv-b', 'behind'], ['#cv-c', 'close'], ['#cv-p', 'pov']] as const) card.querySelector<HTMLButtonElement>(id)!.onclick = () => { setView(v); paintMenu(); };
  card.querySelector<HTMLButtonElement>('#close')!.onclick = () => setMenu(false);
};
const setMenu = (o: boolean) => { menuOpen = o; panel.style.display = o ? 'flex' : 'none'; if (o) paintMenu(); };
menuBtn.addEventListener('pointerdown', (e) => { e.preventDefault(); e.stopPropagation(); setMenu(!menuOpen); });
panel.addEventListener('pointerdown', (e) => { if (e.target === panel) setMenu(false); e.stopPropagation(); });
addEventListener('keydown', (e) => { if ((e.code === 'Escape' || e.code === 'KeyM') && !e.repeat) setMenu(!menuOpen); });
let padStart = false;

// ---- test hooks ----
let override: SkateInput | null = null, paused = false, camOverride: { pos: THREE.Vector3; look: THREE.Vector3 } | null = null;
(window as unknown as { __surf: unknown }).__surf = { s, room, SP, camera, scene, place: () => place(s), cam: (c: typeof camOverride) => { camOverride = c; }, set: (i: SkateInput | null) => { override = i; }, pause: (p: boolean) => { paused = p; } };

const motion = newMotion();
const pose: Pose = { goofy: false, front: new THREE.Vector3(), back: new THREE.Vector3(), frontFree: false, backFree: false, lean: 0, m: motion, push: 0, pushPhase: 0 };
const chase = newChase();
const headP = new THREE.Vector3();
let lastSlide = false, pumpKick = 0, pumpSpray = 0, carveFlash = 99, flickFlash = 99;

function step(dt: number) {
  const gp = navigator.getGamepads?.().find((g) => g), st = !!gp?.buttons[9]?.pressed; if (st && !padStart) setMenu(!menuOpen); padStart = st;
  const e = input.takeEdges();
  if (e.view) { setView(view === 'behind' ? 'close' : 'behind'); s.last = { name: view === 'close' ? 'Close view' : 'Behind view', points: 0, t: 0.4 }; }
  if (e.swap) saveSettings({ goofy: !settings.goofy });
  if (e.respawn) startRun(s, s.curlX);
  if (menuOpen || paused) return;
  const raw = override ?? input.read();
  const inp = raw;
  const wasGround = s.grounded, wasBail = s.bailT > 0, wasMode = s.mode;
  const ev = stepSurfer(s, inp, dt);
  const mev: MotionEvent[] = [];
  for (const k of ev) {
    if (k.kind === 'pop') { mev.push({ kind: 'pop', power: k.power }); sound.pop(k.power * 0.5); }
    if (k.kind === 'land') { mev.push({ kind: 'land', vy: s.landVy, sketch: 0 }); sound.land(Math.abs(s.landVy) * 0.6); }
  }
  if (wasMode === 'drop' && s.mode === 'face') { mev.push({ kind: 'land', vy: -1.6, sketch: 0 }); sound.land(0.7); }   // feet slap onto the board
  if (s.bailT > 0 && !wasBail) mev.push({ kind: 'bail' });
  if (!wasGround && s.grounded && !ev.some((k) => k.kind === 'land' || k.kind === 'bail') && s.bailT <= 0 && wasMode !== 'drop') mev.push({ kind: 'land', vy: s.landVy, sketch: 0 });
  const sliding = Math.abs(s.slideA) > 0.6;
  if (sliding && !lastSlide) sound.scrape(); lastSlide = sliding;
  // a pump you can feel: the knees compress into it and spring back, a rush of water, and the view kicks wider (render)
  if (s.pump.glow === 1 && s.pump.q > 0.15 && s.mode === 'face') { motion.crouchV += 0.5 + 0.9 * s.pump.q; sound.whoosh(s.pump.q); pumpKick = Math.max(pumpKick, s.pump.q); pumpSpray = 6 + Math.round(10 * s.pump.q); try { navigator.vibrate?.(8 + Math.round(14 * s.pump.q)); } catch { /* no haptics */ } }
  stepMotion(motion, s, mev, dt);
  if (s.railGrab) motion.crouch += (0.27 - motion.crouch) * Math.min(1, 6 * dt);   // low over the board, hand on the rail
  // a carve pump at the bottom (or top) of a turn: a rush of water and a flash
  if (s.flickHop) { s.flickHop = 0; sound.whoosh(0.9); flickFlash = 0; }
  flickFlash += dt;
  if (s.carveT === 0) { sound.whoosh(0.8); pumpKick = Math.max(pumpKick, 0.8); pumpSpray = 12; carveFlash = 0; }
  carveFlash += dt;
  const onBoard = s.mode === 'face' || s.mode === 'hop' || s.mode === 'launch';
  // water noise: the hiss of the board, louder in a slide or a hard carve
  sound.roll(s.bailT > 0 || !onBoard ? 0 : s.V * 0.55 + s.push * 0.6, Math.min(1, Math.abs(s.yawVel) * 0.25 + Math.abs(Math.sin(s.slideA)) * 0.8 + (s.stall ? 0.4 : 0) + s.push * 0.08), false);
  // the wave picking you up: a rush, a buzz, a burst of spray and the view kicking wide (render)
  if (s.catchT === 0) { sound.whoosh(1); sound.land(0.5); pumpKick = 1.4; pumpSpray = 22; try { navigator.vibrate?.(30); } catch { /* */ } }
  // feet on the traction pads: about shoulder width, spread wider with the sticks apart
  const t = s.tricks, free = !s.grounded && !t.caught;
  pose.goofy = s.goofy;
  pose.front.set(t.last.nose.x * 0.03, 0, -0.12 - 0.13 * s.spread + Math.min(0, t.last.nose.y) * 0.03);
  pose.back.set(t.last.tail.x * 0.03, 0, 0.34 + 0.08 * s.spread + Math.max(0, t.last.tail.y) * 0.02);
  if (free) { pose.front.y = 0.08; pose.back.y = 0.1; }
  pose.frontFree = pose.backFree = free;
  pose.push = 0; pose.pushPhase = 0;
  pose.fakie = s.fakie; pose.bailT = s.bailT > 0 ? SP.WIPE_T - s.bailT : undefined;
  pose.clip = s.mode === 'run' ? { name: s.V > 3.2 ? 'Sprint_Loop' : s.V > 0.4 ? 'Jog_Fwd_Loop' : 'Idle_Loop', phase: s.V > 0.4 ? s.runPhase : (performance.now() / 4000) % 1 }
    : s.mode === 'drop' ? { name: 'Jump_Start', phase: Math.min(1, s.dropT / SP.DROP_T) * 0.9 }
    : s.mode === 'out' ? { name: 'Idle_Loop', phase: Math.min(0.99, s.outT / 3) } : undefined;
  const beachMode = s.mode === 'run' || s.mode === 'drop';
  input.setLabels(beachMode ? 'RUN' : 'PUMP', beachMode ? 'DROP' : 'STALL');
}

const fwd = new THREE.Vector3(), up = new THREE.Vector3(), right = new THREE.Vector3(), basis = new THREE.Matrix4(), q = new THREE.Quaternion();
const camPos = new THREE.Vector3(0, 4, 40), camLook = new THREE.Vector3();

let lastFrame = performance.now(), clock = 0, railK = 0;

/** Keep the camera out of the water: inside the tube's circle on the seaward side (and out of the curtain of a barrel's lip),
 *  and above the surface over the flats and the beach. */
function keepDry(c: THREE.Vector3) {
  const d = c.x - s.curlX, R = faceR(c.x, d), bk = barrelK(d), broken = d < 0;
  const dz = c.z, dy = c.y - R, dist = Math.hypot(dz, dy), inner = R - 0.3;
  if (!broken && dist > inner) {
    if (c.z < 0 && c.y < 2 * R + 0.3) { c.z = dz / dist * inner; c.y = R + dy / dist * inner; }
    else if (c.z >= 0 && bk > 0.25 && spanAt(d) > 1.45 * Math.PI && dist < 1.75 * R && c.y > -0.2) {
      // in the lip's curtain: go to whichever side of it is nearer
      const k = dist - inner < 1.75 * R - dist ? inner : 1.75 * R; c.z = dz / dist * k; c.y = R + dy / dist * k;
    }
  }
  if (c.z > 0) c.y = Math.max(c.y, shoreY(c.z) + 0.35);
  else c.y = Math.max(c.y, 0.3);
}

let slowT = 0, fastT = 0;
/** Dynamic resolution: if frames run slower than ~50 fps for a second, drop the pixel ratio a step (down to 1); if they run
 *  comfortably fast for a few seconds, raise it back toward the cap. Keeps a phone smooth and cooler. */
function adaptResolution(fdt: number) {
  if (document.visibilityState !== 'visible') return;
  const cap = Math.min(devicePixelRatio, PHONE ? 1.5 : 2);
  if (fdt > 1 / 50) { slowT += fdt; fastT = 0; } else if (fdt < 1 / 58) { fastT += fdt; slowT = Math.max(0, slowT - fdt * 0.5); }
  if (slowT > 1 && pixelRatio > 1) { pixelRatio = Math.max(1, pixelRatio - 0.25); renderer.setPixelRatio(pixelRatio); slowT = 0; }
  else if (fastT > 4 && pixelRatio < cap) { pixelRatio = Math.min(cap, pixelRatio + 0.25); renderer.setPixelRatio(pixelRatio); fastT = 0; }
}

/** Big callout words for a scored move or a mishap: green for the good ones, red when it goes wrong, white for news. Chain
 *  items that just count distance (Skim, Wave) get no callout. */
function callout(name: string): { text: string; col: string } | null {
  const G = '#a6f5c1', Rd = '#ff8f86', W = '#ffffff';
  if (/^(Skim|Wave) /.test(name) || /view$/.test(name)) return null;
  if (name === 'Perfect drop') return { text: 'PERFECT DROP!', col: G };
  if (name === 'Late drop') return { text: 'LATE DROP', col: W };
  if (/^Deep catch/.test(name)) return { text: 'DEEP CATCH!', col: G };
  if (name === 'Caught the wave') return { text: "THE WAVE'S GOT YOU!", col: G };
  if (name === 'Wrap') return { text: s.V > 10 ? 'CRITICAL WRAP!' : 'WRAP!', col: G };
  if (/barrel/i.test(name) && !/Closed/.test(name)) return { text: /deep/i.test(name) ? 'MADE IT OUT OF THE DEEP!' : 'MADE IT OUT!', col: G };
  if (name === 'Board recovered') return { text: 'BOARD RECOVERED', col: W };
  if (/^Rode it in|^Ran into/.test(name)) return { text: name.toUpperCase(), col: W };
  if (s.bailT > 0 || /^(Caught inside|Closed out|Hit the lip|Bogged|Sank|Washed|Wiped out|Ate sand)/.test(name)) return { text: name.split(':')[0].toUpperCase() + '!', col: Rd };
  return { text: name.toUpperCase() + '!', col: G };
}

/** The controls for what you are doing right now. */
function contextHint(): string {
  const t = input.touch;
  const RUN = t ? 'RUN' : 'Space', DROP = t ? 'DROP' : 'X', PUMP = t ? 'PUMP' : 'Space', STALL = t ? 'STALL' : 'X', GRAB = t ? 'GRAB' : 'U / O';
  if (s.mode === 'run') return `${RUN}: tap fast to sprint · either stick steers · ${DROP} on the wet sand`;
  if (s.mode === 'swim') return `Wading out to your board · hold ${RUN} to hurry`;
  if (s.mode === 'out' || s.mode === 'drop' || s.bailT > 0) return '';
  if (s.mode === 'hop' || s.mode === 'launch') return `Spin: both sticks sideways · flip: both down, flick one out · ${GRAB}: grab`;
  const lean = 'both sticks left / right = turn';
  if (s.sx < 0) return `${lean} · aim for the face just ahead of the curl · ${PUMP} keeps your speed`;
  return `${lean} · trick: both sticks down, then flick · ${PUMP} for speed · ${STALL} slows · ${GRAB}: rail grab`;
}

function render() {
  const n = performance.now(), fdt = Math.max(1 / 240, Math.min(0.1, (n - lastFrame) / 1000)); lastFrame = n; clock += fdt;
  adaptResolution(fdt);
  wave.update(s.x, s.curlX, clock, fdt);
  beach.update(s.x, clock);
  props.update(s.x, camera.position);
  const R = s.R, top = sTop(R), f = facePoint(Math.min(s.sx, top), R);
  const sg = s.goofy ? -1 : 1, t = s.tricks;
  const onFoot = s.mode === 'run' || s.mode === 'drop' || s.mode === 'out';
  if (s.mode === 'launch' || onFoot) {
    up.set(0, 1, 0);
    fwd.set(Math.cos(s.th), 0, -Math.sin(s.th));
    if (s.mode === 'launch') {
      fwd.set(Math.cos(s.th) >= 0 ? 1 : -1, 0, 0);
      // a rollover: the board tips over the rounded top with you, toward the back of the wave, and comes back level to land
      if (s.rollover) { const a = 0.7 * (-(s.z + s.R - 0.15)) / (0.75 * s.R); up.set(0, Math.cos(a), -Math.sin(a)); }
    }
  } else {
    // the body stands between the surface's normal and straight up (leaning into a steep face); the board stays flat on the
    // face: the difference is drawn as rail on the pivot below
    up.set(0, f.ny + 1.1, f.nz).normalize();
    fwd.set(Math.cos(s.th), Math.sin(s.th) * f.ty, Math.sin(s.th) * f.tz);
  }
  if (!s.grounded && !onFoot) fwd.applyAxisAngle(up, t.spin * sg);
  if (!onFoot) fwd.applyAxisAngle(up, s.slideA * sg);    // the sideways hydroplane: the board (and you on it) swing across the line
  if (s.fakie && !onFoot) fwd.negate();
  right.crossVectors(fwd, up).normalize(); fwd.crossVectors(up, right).normalize();
  basis.makeBasis(right, up, fwd.clone().negate()); q.setFromRotationMatrix(basis);
  rig.quaternion.slerp(q, s.grounded || onFoot ? 1 - Math.exp(-25 * fdt) : 1 - Math.exp(-12 * fdt));
  // the board planes on top of the water: its bottom just on the surface
  const nrm = new THREE.Vector3(0, f.ny, f.nz);
  if (onFoot) rig.position.set(s.x, s.y, s.z);
  else rig.position.set(s.x, s.y, s.z).addScaledVector(s.mode === 'launch' ? up : nrm, SKIM.T + 0.012).addScaledVector(up, -DECK.TOP);
  let rail = 0;
  if (s.mode !== 'launch' && !onFoot) {   // roll from the body's up to the face normal, about the board's long axis
    const fl = new THREE.Vector3().crossVectors(up, nrm);
    rail = Math.asin(Math.max(-1, Math.min(1, fl.dot(fwd.clone().negate()))));
  }
  railK += (rail - railK) * Math.min(1, 20 * fdt);
  pivot.rotation.set(t.tweak.pitch * 0.5, sg * (t.shuv * Math.PI + t.tweak.shifty * 0.6), -s.lean + railK + sg * (t.flip * Math.PI * 2 + t.tweak.roll));
  pivot.position.y = DECK.TOP + (onFoot ? 0 : motion.tuck);
  boardMesh.visible = !onFoot && s.bailT <= 0;
  // in a slide you sit back against it
  pose.lean = -s.lean * (s.grounded ? 1 : 0) - Math.sin(s.slideA) * 0.25;
  // on the run the board is carried the skimmer's way: flat at the hip on the back-hand side (goofy: left), nose forward, the
  // outer rail tipped down a little, the hand on the near rail; it bobs with the stride
  looseBoard.visible = onFoot || s.bailT > 0;
  pose.hold = undefined;
  if (s.mode === 'run') {
    // carried the skimmer's way: on the hip of the back-hand side (goofy: left hip, regular: right hip). The hand hangs at the
    // hip holding the board's inside rail (fingers under, thumb on the deck); the board is tucked flat against the hip and sticks
    // out to the side, nose forward, its outer rail tipped down a little; it rides with the hip, bobbing with the stride
    const sd = s.goofy ? -1 : 1, out = right.clone().multiplyScalar(sd);
    const bob = 0.018 * Math.sin(s.runPhase * Math.PI * 4) * Math.min(1, s.V / 3);
    const grip = new THREE.Vector3(s.x, s.y, s.z).addScaledVector(up, 0.9 + bob).addScaledVector(out, 0.19).addScaledVector(fwd, 0.02);
    const centre = grip.clone().addScaledVector(out, SKIM.W / 2 - 0.05).addScaledVector(fwd, 0.1);
    // board frame: nose forward, deck up, rolled so the outer rail drops 0.3 rad, nose up 0.07
    const by = up.clone().applyAxisAngle(fwd, -sd * 0.3), bz = fwd.clone().negate();
    by.applyAxisAngle(right, 0.07); bz.applyAxisAngle(right, 0.07);
    const bx = new THREE.Vector3().crossVectors(by, bz).normalize(); bz.crossVectors(bx, by).normalize();
    looseBoard.quaternion.setFromRotationMatrix(new THREE.Matrix4().makeBasis(bx, by, bz));
    looseBoard.position.copy(centre).addScaledVector(out, -0.04 * 0.3);   // the outer rail's drop pivots about the hand
    pose.hold = [{ left: s.goofy, target: grip, pole: out.clone().multiplyScalar(0.5).addScaledVector(fwd, -0.6) }];
  }
  if (s.railGrab && s.bailT <= 0) {
    // the back hand on the wave-side rail (whichever rail sits higher on the face), just behind the middle
    rig.updateMatrixWorld(true);
    const ra = boardMesh.localToWorld(new THREE.Vector3(SKIM.W * 0.47, 0.01, 0.12)), rb = boardMesh.localToWorld(new THREE.Vector3(-SKIM.W * 0.47, 0.01, 0.12));
    const rail = ra.y > rb.y ? ra : rb;
    pose.hold = [{ left: s.goofy, target: rail, pole: up.clone().multiplyScalar(0.4).addScaledVector(right, s.goofy ? -0.6 : 0.6).addScaledVector(fwd, -0.4) }];
  }
  rig.updateMatrixWorld(true);
  rider.update(pose);
  rider.setWind(-s.vx, -s.vy * 0.5, -s.vz);   // the air past you: the tee, the shorts and the hair stream back
  rider.clothStep(fdt);
  if (s.mode === 'run') {
    /* carried: placed above */
  } else if (s.mode === 'drop' || s.mode === 'out' || s.bailT > 0) {
    const bs = s.mode === 'drop' ? s.bS : s.sx, bf = facePoint(Math.min(bs, top), R);
    const bx = s.mode === 'drop' ? s.bX : s.x + (s.mode === 'out' ? 0.5 : 1.5);
    const bfwd = new THREE.Vector3(Math.cos(s.th), 0, -Math.sin(s.th)), bup = new THREE.Vector3(0, bf.ny, bf.nz);
    const br = new THREE.Vector3().crossVectors(bfwd, bup).normalize(); bfwd.crossVectors(bup, br).normalize();
    looseBoard.quaternion.setFromRotationMatrix(new THREE.Matrix4().makeBasis(br, bup, bfwd.negate()));
    looseBoard.position.set(bx, bf.y, bf.z).addScaledVector(bup, SKIM.T + 0.01);
    if (s.mode === 'drop' && s.dropT < 0.12) looseBoard.position.addScaledVector(bup, (0.12 - s.dropT) * 3);   // coming down from the hip
  }
  sun.target.position.set(s.x, s.y, s.z); sun.position.set(s.x + SUN.x * 25, s.y + SUN.y * 25, s.z + SUN.z * 25);
  // spray: a fan off the rail in a slide or a hard carve, and the thin V wake on the flats
  if (s.grounded && !onFoot && s.bailT <= 0 && s.V > 2) {
    const side = Math.abs(Math.sin(s.slideA));
    const tdir = new THREE.Vector3(Math.cos(s.th), Math.sin(s.th) * f.ty, Math.sin(s.th) * f.tz);
    if (side > 0.35 || Math.abs(s.yawVel) > 1.2 || s.stall) {
      for (let k = 0; k < 2 + Math.round(side * 5); k++) {
        const sp = s.V * (0.4 + Math.random() * 0.5), lat = (Math.random() - 0.5) * 1.6;
        wave.emit(s.x, s.y + 0.05, s.z, tdir.x * sp + lat * nrm.x, nrm.y * (1.5 + Math.random() * 2.5 * (0.5 + side)) + tdir.y * sp, tdir.z * sp + nrm.z * 2 + lat, 0.55);
      }
    }
    // the wave driving the board: a fan of water off the tail, thicker the harder it pushes
    if (s.sx > 0 && s.push > 1) for (let k = 0; k < Math.round(s.push * 0.9); k++) { const lat = right.clone().multiplyScalar((Math.random() - 0.5) * 1.4); wave.emit(s.x - tdir.x * 0.5, s.y + 0.04, s.z - tdir.z * 0.5, -tdir.x * (1 + Math.random() * 2) + lat.x, nrm.y * (0.8 + Math.random() * 1.6), -tdir.z * (1 + Math.random() * 2) + lat.z + nrm.z * 1.2, 0.4); }
    if (s.sx < 0 && Math.random() < 0.7) wave.emit(s.x - tdir.x * 0.6, s.y + 0.02, s.z - tdir.z * 0.6, -tdir.x * 0.6 + (Math.random() - 0.5), 0.6 + Math.random() * 0.6, -tdir.z * 0.6 + (Math.random() - 0.5), 0.35);
  }
  // a pump throws a burst of spray off both rails
  if (pumpSpray > 0 && !onFoot) {
    const tdir = new THREE.Vector3(Math.cos(s.th), Math.sin(s.th) * f.ty, Math.sin(s.th) * f.tz);
    for (let k = 0; k < pumpSpray; k++) { const sd = k % 2 ? 1 : -1, lat = right.clone().multiplyScalar(sd * (0.6 + Math.random())); wave.emit(s.x, s.y + 0.05, s.z, tdir.x * s.V * 0.3 + lat.x, 1 + Math.random() * 2, tdir.z * s.V * 0.3 + lat.z + nrm.z, 0.45); }
    pumpSpray = 0;
  }
  // ---- the wake ----
  wakeAcc += fdt;
  const skimming = s.grounded && !onFoot && s.bailT <= 0 && s.V > 1.5 && s.mode === 'face';
  if (wakeAcc > 0.045) {
    wakeAcc = 0;
    if (skimming) {
      const side = new THREE.Vector3().crossVectors(nrm, new THREE.Vector3(Math.cos(s.th), Math.sin(s.th) * f.ty, Math.sin(s.th) * f.tz)).normalize();
      const base = new THREE.Vector3(s.x, s.y, s.z).addScaledVector(nrm, 0.025);
      wakePts.unshift({ a: base.clone().addScaledVector(side, 0.22), b: base.clone().addScaledVector(side, -0.22), t: 0 });
    } else if (wakePts.length) wakePts.unshift({ ...wakePts[0], t: 99 });   // a gap
    if (wakePts.length > WAKE) wakePts.length = WAKE;
  }
  for (const w of wakePts) w.t += fdt;
  for (let side = 0; side < 2; side++) for (let k = 0; k < WAKE; k++) {
    const w = wakePts[k], o = ((side * WAKE + k) * 2) * 3;
    if (!w) { wakePos.fill(0, o, o + 6); wakeCol.fill(0, o, o + 6); continue; }
    const pnt = side ? w.b : w.a, other = side ? w.a : w.b, spread = 1 + w.t * 0.9;
    const out = pnt.clone().sub(other).normalize(), wdt = 0.06 + w.t * 0.05;
    const p0 = pnt.clone().addScaledVector(out, (spread - 1) * 0.3), p1 = p0.clone().addScaledVector(out, wdt);
    wakePos.set([p0.x, p0.y, p0.z, p1.x, p1.y, p1.z], o);
    const k2 = w.t > 50 ? 0 : Math.max(0, 1 - w.t / 2.4) * 0.75;
    wakeCol.set([k2, k2, k2, k2 * 0.6, k2 * 0.6, k2 * 0.6], o);
  }
  wakeGeo.attributes.position.needsUpdate = true; wakeGeo.attributes.color.needsUpdate = true;
  if (s.mode === 'drop' && s.dropT < 0.05) for (let k = 0; k < 14; k++) wave.emit(s.bX, s.bY + 0.02, s.bZ, (Math.random() - 0.5) * 2, 0.5 + Math.random() * 1.5, (Math.random() - 0.5) * 2, 0.4);
  // ---- camera ----
  if (view === 'pov' && !onFoot && s.mode !== 'swim' && s.sx >= 0 && s.bailT <= 0) {
    // first person: just ahead of your face, looking down the line over the nose of the board
    rider.headWorld(headP);
    const tdir = new THREE.Vector3(Math.cos(s.th), Math.sin(s.th) * f.ty, Math.sin(s.th) * f.tz).normalize();
    const want = headP.clone().addScaledVector(tdir, 0.32).addScaledVector(up, 0.06), look = headP.clone().addScaledVector(tdir, 7).addScaledVector(up, -1.1);
    keepDry(want);
    const k = chase.on ? 1 : 1 - Math.exp(-25 * fdt);
    camPos.lerp(want, k); keepDry(camPos); camLook.lerp(look, k); chase.on = false;
    chase.fov += (74 + Math.min(14, Math.max(0, s.V - 7) * 1.6) - chase.fov) * Math.min(1, 3 * fdt);
  } else {
    // always behind you, the whole board always in the picture (./chaseCam.ts)
    const bd = boardMesh.visible ? boardMesh : looseBoard, hl = SKIM.L / 2, hw = SKIM.W / 2;
    bd.updateWorldMatrix(true, false);
    const corners: V3[] = [[0, -hl], [0, hl], [hw, -0.2], [-hw, -0.2], [hw * 0.85, 0.45], [-hw * 0.85, 0.45]].map(([x, z]) => bd.localToWorld(new THREE.Vector3(x, 0, z)));
    const head = new THREE.Vector3(s.x, s.y, s.z).addScaledVector(up, s.mode === 'swim' ? 1.75 : onFoot ? 1.8 : 1.55);
    stepChase(chase, { x: s.x, y: s.y, z: s.z, sx: s.sx, th: s.th, curlX: s.curlX, V: s.V, foot: onFoot, launch: s.mode === 'launch', close: view === 'close' }, corners, head, camera.aspect, fdt, pumpKick);
    camPos.copy(chase.pos as THREE.Vector3); camLook.copy(chase.look as THREE.Vector3);
  }
  camera.position.copy(camPos); camera.lookAt(camLook);
  if (camOverride) { camera.position.copy(camOverride.pos); camera.lookAt(camOverride.look); }   // test hook: a fixed camera
  pumpKick = Math.max(0, pumpKick - fdt * 2.5);
  if (Math.abs(camera.fov - chase.fov) > 0.01) { camera.fov = chase.fov; camera.updateProjectionMatrix(); }
  wave.billows?.(s.curlX, camera, fdt);
  if (room.riders.size) room.send(riderOf(s, motion.crouch));
  friends(s.curlX, fdt);
  // ---- HUD ----
  const last = s.last;
  const call = last ? callout(last.name) : null;
  if (last && call && last.t < 2.2) { trickEl.textContent = call.text; trickEl.style.color = call.col; sub.textContent = ''; hud.style.opacity = last.t < 1.8 ? '1' : '0'; }
  else hud.style.opacity = '0';
  // the chain building, or the one just banked (or lost)
  const fmt = (n: number) => n.toLocaleString('en-US');
  if (s.chain.length) {
    chainEl.innerHTML = `<span style="color:#ffd65c">${fmt(s.chainPts)} × ${chainMult(s)}</span>`;
    chainEl.style.opacity = '1'; chainEl.style.color = '#fff';
  } else if (s.banked && s.banked.t < 2.6) {
    const b = s.banked;
    chainEl.innerHTML = `<span style="color:${b.lost ? '#ff8f86' : '#ffd65c'}">${b.lost ? 'CHAIN LOST' : `+${fmt(b.pts * b.mult)}`}</span>`;
    chainEl.style.opacity = b.t < 2.2 ? '1' : '0'; chainEl.style.color = b.lost ? '#ff8f86' : '#fff';
  } else chainEl.style.opacity = '0';
  scoreEl.innerHTML = `<div style="opacity:.7">SESSION</div><div style="font:900 20px system-ui;letter-spacing:.02em">${fmt(s.score)}</div><div style="opacity:.75">BEST RIDE <span style="color:#ffd65c">${fmt(s.bestRide)}</span></div>`;
  const dist = Math.abs(s.d), breakTxt = s.d >= 0 ? `breaking ${Math.round(dist)} m behind you` : `breaking ${Math.round(dist)} m ahead`;
  waveEl.innerHTML = `<div style="opacity:.7;font-weight:800;letter-spacing:.08em">WAVE</div>Right-hander peeling forever · lip ${(radiusAt(s.x) * 2).toFixed(1)} m${onFoot ? '' : ` · ${breakTxt}`}`;
  ctxEl.textContent = contextHint();
  ctxEl.style.display = ctxEl.textContent ? '' : 'none';
  tubeEl.style.opacity = s.inTube && s.tubeT > 0.3 ? '1' : '0';
  tubeEl.textContent = `IN THE BARREL ${s.tubeT.toFixed(1)}`;
  const wetNow = s.mode === 'run' && s.surface === 'sheet';
  hintEl.textContent = s.mode === 'run' && wetNow ? 'DROP NOW' : '';
  hintEl.style.opacity = hintEl.textContent ? '1' : '0';
  hintEl.style.color = wetNow ? '#7ff0e0' : '#fff';
  meter.style.opacity = onFoot ? '0' : '1';
  speedEl.innerHTML = `${Math.round(s.V * 3.6)}<span style="font:italic 800 12px system-ui;opacity:.85"> km/h</span>`;
  speedEl.style.color = s.V > peelAt(s.curlX) ? '#7ff0e0' : '#fff';
  // the PUMP beat: the button swells and glows on each beat while you are on the wave
  const beatPh = (s.beatT % SP.PUMP_HALF) / SP.PUMP_HALF, beatK = s.sx > 0 && !onFoot ? Math.max(0, 1 - Math.min(beatPh, 1 - beatPh) * 6) : 0;
  input.pulse(beatK);
  const snakeNow = s.pump.snake && s.pump.glow > 0.7, carveNow = carveFlash < 0.45 || flickFlash < 0.5;
  rateEl.textContent = flickFlash < 0.5 ? 'FLICK HOP' : carveNow ? 'CARVE PUMP' : snakeNow ? 'SNAKE PUMP' : s.tapRate === 'Hold' ? 'AUTO PUMP' : s.tapRate.toUpperCase();
  rateEl.style.opacity = '0';
  rateEl.style.color = carveNow || snakeNow ? '#7ff0e0' : s.tapRate === 'Perfect' ? '#7ff0e0' : s.tapRate === 'Good' || s.tapRate === 'Hold' ? '#ffffff' : '#ffb08a';
  if (s.mode === 'face' && loaded(s.load)) { rateEl.textContent = 'LOADED: FLICK'; rateEl.style.opacity = '1'; rateEl.style.color = '#ffd34d'; }
  // the first few rides: say how to pump as you reach the wave
  const onFaceNow = s.mode === 'face' && s.sx > 0;
  if (onFaceNow && !wasOnFace && pumpTips < 4) { tipT = 0; pumpTips++; try { localStorage.setItem('descent.pumptips', String(pumpTips)); } catch { /* */ } }
  wasOnFace = onFaceNow; tipT += fdt;
  pumpFill.style.width = `${Math.round(Math.min(1, s.pump.glow * s.pump.q) * 100)}%`;
  waveFill.style.width = `${Math.round(Math.min(1, s.push / (SP.THRUST * 0.85)) * 100)}%`;
  waveFill.style.background = s.push > SP.THRUST * 0.6 ? '#7ff0e0' : '#ffffff';
  stanceEl.textContent = s.railGrab ? 'RAIL GRAB' : s.spread > 0.45 ? 'WIDE' : '';
  // your speed against the wave's: under 1.0x the curl is catching you, over it you are pulling away
  const pace = s.V / Math.max(1, peelAt(s.curlX));
  paceEl.textContent = s.sx > 0 && !onFoot ? `PACE ${pace.toFixed(1)}x` : '';
  paceEl.style.color = pace >= 1 ? '#7ff0e0' : pace > 0.85 ? '#fff' : '#ffb08a';
  slideEl.textContent = Math.abs(s.slideA) > 0.35 ? `SLIDE ${Math.round(Math.abs(s.slideA) * 57.3)}°` : '';
  const dbg = /debug/.test(location.hash) ? `   ${s.mode} ${s.surface} d ${s.d.toFixed(1)} s ${s.sx.toFixed(2)} th ${s.th.toFixed(2)}` : '';
  stat.textContent = `${(s.V * 3.6).toFixed(0)} km/h   ride ${s.rideScore}   best ${s.bestRide}   total ${s.score}   barrel ${s.bestTube.toFixed(1)} s${dbg}`;
  renderer.render(scene, camera);
}

const tick = createLoop(step, render);
renderer.setAnimationLoop(tick);

// ---- new version check: a phone keeps an open tab on the copy it loaded (Safari never reloads it), so when a newer build is
// live, say so and reload on a tap. Checked when you come back to the tab and once a minute.
if (import.meta.env.PROD) {
  const scripts = (html: string) => [...html.matchAll(/<script[^>]+src="([^"]+)"/g)].map((m) => m[1]).join('|');
  const mine = Array.from(document.querySelectorAll<HTMLScriptElement>('script[src]')).map((x) => new URL(x.src).pathname).join('|');
  const banner = css(document.createElement('div'), 'position:fixed;left:50%;transform:translateX(-50%);top:calc(64px + env(safe-area-inset-top));z-index:9;display:none;' +
    'padding:10px 16px;border-radius:12px;background:#10222a;color:#f2f5f4;font:800 13px system-ui;letter-spacing:.04em;cursor:pointer;touch-action:none');
  banner.textContent = 'New version ready: tap to reload';
  banner.addEventListener('pointerdown', (e) => { e.preventDefault(); e.stopPropagation(); location.reload(); });
  document.body.appendChild(banner);
  const check = async () => {
    try {
      const html = await (await fetch(`${location.pathname}?v=${Date.now()}`, { cache: 'no-store' })).text();
      const live = scripts(html);
      if (live && mine && live !== mine) banner.style.display = 'block';
    } catch { /* offline: try later */ }
  };
  addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') check(); });
  addEventListener('pageshow', () => check());
  setInterval(check, 60000);
}
