// The game layer: light orbs, combo multiplier, scoring, goals, chime audio, HUD and the end-of-run card.
import * as THREE from 'three/webgpu';

export interface Stats { orbs: number; gates: number; air: number; maxSpeed: number; maxCombo: number; near: number; perfect: number; score: number; bestAir: number; biomes: number }
interface GoalDef { id: string; text: string; test: (s: Stats) => boolean }
const GOALS: GoalDef[] = [
  { id: 'o25', text: 'Collect 25 light orbs in one run', test: (s) => s.orbs >= 25 },
  { id: 'g3', text: 'Thread 3 gates in one run', test: (s) => s.gates >= 3 },
  { id: 'a3', text: 'Stay in the air for 3 s', test: (s) => s.bestAir >= 3 },
  { id: 'c4', text: 'Reach a x4 multiplier', test: (s) => s.maxCombo >= 4 },
  { id: 'v70', text: 'Hit 70 m/s', test: (s) => s.maxSpeed >= 70 },
  { id: 'n5', text: 'Near-miss 5 rocks', test: (s) => s.near >= 5 },
  { id: 'o100', text: 'Collect 100 light orbs in one run', test: (s) => s.orbs >= 100 },
  { id: 'p3', text: 'Land 3 perfect landings', test: (s) => s.perfect >= 3 },
  { id: 'b3', text: 'Pass through 3 regions', test: (s) => s.biomes >= 3 },
  { id: 'sc5', text: 'Score 5,000 points', test: (s) => s.score >= 5000 },
  { id: 'a6', text: 'Stay in the air for 6 s', test: (s) => s.bestAir >= 6 },
  { id: 'v110', text: 'Hit 110 m/s', test: (s) => s.maxSpeed >= 110 },
  { id: 'c8', text: 'Reach a x8 multiplier', test: (s) => s.maxCombo >= 8 },
  { id: 'o250', text: 'Collect 250 light orbs in one run', test: (s) => s.orbs >= 250 },
  { id: 'b6', text: 'Pass through 6 regions', test: (s) => s.biomes >= 6 },
  { id: 'sc20', text: 'Score 20,000 points', test: (s) => s.score >= 20000 },
];
const SCALE = [0, 2, 4, 5, 7, 9, 12, 14, 16, 17, 19, 21]; // pentatonic-ish ladder for orb chimes

export function createGame() {
  let done: string[] = []; let best = 0; let total = 0;
  try { done = JSON.parse(localStorage.getItem('descent-goals') || '[]'); best = Number(localStorage.getItem('descent-best') || 0); total = Number(localStorage.getItem('descent-orbs') || 0); } catch { /* storage may be blocked */ }
  const st: Stats = { orbs: 0, gates: 0, air: 0, maxSpeed: 0, maxCombo: 0, near: 0, perfect: 0, score: 0, bestAir: 0, biomes: 1 };
  let combo = 0, comboT = 0, mult = 1, scoreF = 0, airT = 0, wasGround = true, lastBiome = '', ended = false;
  const active = () => GOALS.filter((g) => !done.includes(g.id)).slice(0, 3);

  // ---- audio ----
  let ac: AudioContext | null = null;
  const wake = () => { try { ac = ac || new (window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext)(); if (ac.state === 'suspended') void ac.resume(); } catch { /* no audio */ } };
  addEventListener('pointerdown', wake); addEventListener('keydown', wake);
  const tone = (semi: number, dur = 0.5, vol = 0.07, type: OscillatorType = 'sine') => {
    if (!ac || ac.state !== 'running') return;
    const o = ac.createOscillator(), g = ac.createGain(), t = ac.currentTime;
    o.type = type; o.frequency.value = 440 * Math.pow(2, (semi - 9) / 12);
    g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(vol, t + 0.01); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(g).connect(ac.destination); o.start(t); o.stop(t + dur + 0.05);
  };
  const chime = (level: number) => { const n = SCALE[Math.min(SCALE.length - 1, level)]; tone(n + 12, 0.45, 0.06); tone(n + 19, 0.7, 0.025); };

  // ---- DOM ----
  const css = document.createElement('style');
  css.textContent = `.g{position:fixed;z-index:6;pointer-events:none;color:#fff6e4;font:600 13px/1.3 system-ui,sans-serif;text-shadow:0 1px 3px rgba(0,0,0,.55);letter-spacing:.04em}
  #gscore{top:max(10px,env(safe-area-inset-top));left:50%;transform:translateX(-50%);text-align:center}
  #gscore b{display:block;font-size:30px;font-weight:800;letter-spacing:.06em;line-height:1}
  #gmult{display:inline-block;margin-top:3px;font-size:15px;font-weight:800;color:#ffd27a}
  #gbar{width:110px;height:4px;background:rgba(255,255,255,.2);border-radius:2px;margin:4px auto 0;overflow:hidden}
  #gbar i{display:block;height:100%;background:#ffd27a;width:0}
  #ggoals{bottom:calc(10px + env(safe-area-inset-bottom));left:50%;transform:translateX(-50%);font-size:10px;opacity:.75;max-width:230px;text-align:center}
  #ggoals div{margin-bottom:2px}
  #gpop{top:27%;left:50%;transform:translateX(-50%);font-size:17px;font-weight:800;letter-spacing:.12em;text-align:center;opacity:0;transition:opacity .3s}
  #gbiome{top:13%;left:50%;transform:translateX(-50%);text-align:center;opacity:0;transition:opacity 1.2s;font-size:13px;letter-spacing:.35em}
  #gbiome b{display:block;font-size:26px;letter-spacing:.3em;margin-top:4px}
  #gend{position:fixed;inset:0;z-index:20;display:none;align-items:center;justify-content:center;background:rgba(14,12,20,.6);backdrop-filter:blur(5px);color:#fff6e4;font-family:system-ui,sans-serif;text-align:center}
  #gend .b{display:inline-block;margin-top:18px;padding:12px 30px;border-radius:30px;background:#ffd27a;color:#2a1c10;font-weight:800;letter-spacing:.1em;cursor:pointer;pointer-events:auto}`;
  document.head.appendChild(css);
  const mk = (id: string) => { const d = document.createElement('div'); d.id = id; d.className = 'g'; document.body.appendChild(d); return d; };
  const eScore = mk('gscore'), eGoals = mk('ggoals'), ePop = mk('gpop'), eBiome = mk('gbiome');
  const eEnd = document.createElement('div'); eEnd.id = 'gend'; document.body.appendChild(eEnd);
  let popTimer = 0, biomeTimer = 0, popQueue: string[] = [];
  const pop = (t: string) => { popQueue.push(t); if (popQueue.length > 3) popQueue.shift(); };
  const showPop = () => { const t = popQueue.shift(); if (!t) return; ePop.textContent = t; ePop.style.opacity = '1'; popTimer = 0.9; };

  const addScore = (n: number) => { scoreF += n * mult; st.score = Math.round(scoreF); };
  const bump = (n = 1) => { combo += n; comboT = 3.2; const m = Math.min(8, 1 + Math.floor(combo / 4)); if (m > mult) { mult = m; pop(`x${m} FLOW`); return true; } mult = m; st.maxCombo = Math.max(st.maxCombo, mult); return false; };
  const goalsHtml = () => active().map((g) => `<div>◇ ${g.text}</div>`).join('');
  eGoals.innerHTML = goalsHtml();

  function checkGoals() {
    let changed = false;
    for (const g of active()) if (g.test(st)) { done.push(g.id); pop('GOAL COMPLETE'); addScore(250 / mult); tone(12, 0.6, 0.07); tone(19, 0.8, 0.05); changed = true; }
    if (changed) { eGoals.innerHTML = goalsHtml(); try { localStorage.setItem('descent-goals', JSON.stringify(done)); } catch { /* ignore */ } }
  }
  return {
    stats: st, get mult() { return mult; },
    orb() { st.orbs++; total++; const up = bump(); st.maxCombo = Math.max(st.maxCombo, mult); addScore(10); chime(Math.min(11, combo % 12)); return up; },
    gate() { st.gates++; bump(3); st.maxCombo = Math.max(st.maxCombo, mult); addScore(100); pop('GATE +' + 100 * mult); tone(0, 0.6, 0.08); tone(7, 0.7, 0.06); tone(12, 0.9, 0.05); },
    near() { st.near++; bump(1); addScore(50); pop('NEAR MISS'); tone(24, 0.15, 0.05, 'triangle'); },
    /** A bail: the combo is lost. */
    bail(why: string) { combo = 0; comboT = 0; mult = 1; pop('BAIL · ' + why.toUpperCase()); tone(-12, 0.4, 0.06, 'triangle'); },
    /** A named move (barrel, mogul landing): combo, points and a popup. */
    trick(name: string, points: number, combo = 1) { bump(combo); addScore(points); pop(`${name} +${Math.round(points * mult)}`); tone(14, 0.35, 0.06); tone(21, 0.5, 0.04); },
    /** Call every sim step. */
    update(dt: number, grounded: boolean, speed: number, vy: number, wings: boolean, progress: number, biome: string, biomeCount: number) {
      st.maxSpeed = Math.max(st.maxSpeed, speed);
      if (comboT > 0) { comboT -= dt; if (comboT <= 0) { combo = 0; mult = 1; } }
      if (!grounded) { airT += dt; st.air = airT; st.bestAir = Math.max(st.bestAir, airT); if (airT > 1.2) addScore(dt * 30); }
      if (grounded && !wasGround) {
        if (airT > 1.4) { const perfect = vy > -16; if (perfect) { st.perfect++; bump(2); addScore(150); pop('PERFECT LANDING'); tone(5, 0.5, 0.07); tone(12, 0.6, 0.05); } else addScore(40); }
        airT = 0;
      }
      wasGround = grounded;
      addScore(speed * dt * 0.05);
      st.biomes = Math.max(st.biomes, biomeCount);
      if (biome !== lastBiome) { lastBiome = biome; eBiome.innerHTML = `ENTERING<b>${biome}</b>`; eBiome.style.opacity = '1'; biomeTimer = 4.5; }
      if (biomeTimer > 0) { biomeTimer -= dt; if (biomeTimer <= 0) eBiome.style.opacity = '0'; }
      if (popTimer > 0) { popTimer -= dt; if (popTimer <= 0) { ePop.style.opacity = '0'; } } else if (popQueue.length) showPop();
      checkGoals();
      if (progress > 0.985 && !ended) this.finish();
    },
    renderHud() {
      eScore.innerHTML = `<b>${st.score.toLocaleString()}</b>${mult > 1 ? `<span id="gmult">x${mult} FLOW</span>` : '<span style="opacity:.55;font-size:11px">orbs ' + st.orbs + '</span>'}<div id="gbar"><i style="width:${Math.max(0, comboT / 3.2 * 100).toFixed(0)}%"></i></div>`;
    },
    finish() {
      ended = true; const nb = st.score > best; if (nb) best = st.score;
      try { localStorage.setItem('descent-best', String(best)); localStorage.setItem('descent-orbs', String(total)); } catch { /* ignore */ }
      eEnd.style.display = 'flex';
      eEnd.innerHTML = `<div><div style="letter-spacing:.4em;font-size:12px;opacity:.7">YOU REACHED THE LAKE</div><div style="font-size:52px;font-weight:800;margin:8px 0">${st.score.toLocaleString()}</div><div style="opacity:.85">${nb ? 'NEW BEST · ' : ''}best ${best.toLocaleString()}</div>
      <div style="margin-top:14px;line-height:1.7;opacity:.9">${st.orbs} orbs · ${st.gates} gates · ${st.near} near misses · ${st.perfect} perfect landings<br>top speed ${Math.round(st.maxSpeed)} m/s · longest air ${st.bestAir.toFixed(1)} s · best flow x${st.maxCombo}</div>
      <div style="margin-top:12px;font-size:12px;opacity:.7">NEXT GOALS<br>${active().map((g) => g.text).join('<br>') || 'All goals done: beat your best.'}</div>
      <div class="b" id="again">DESCEND AGAIN</div></div>`;
      eEnd.querySelector('#again')!.addEventListener('pointerdown', () => location.reload());
    },
  };
}

/** Orb field: instanced glowing spheres, sorted by z so pickup only scans a small window around the rider. */
export interface Orb { x: number; y: number; z: number; got: boolean }
export function createOrbs(scene: THREE.Scene, positions: [number, number, number][]) {
  const orbs: Orb[] = positions.map(([x, y, z]) => ({ x, y, z, got: false })).sort((a, b) => b.z - a.z);
  const mesh = new THREE.InstancedMesh(new THREE.IcosahedronGeometry(0.62, 1),
    new THREE.MeshBasicMaterial({ color: 0xffe9a8, transparent: true, opacity: 0.9, blending: THREE.AdditiveBlending, depthWrite: false, fog: false }), orbs.length);
  mesh.frustumCulled = false; scene.add(mesh);
  const m = new THREE.Matrix4(), q = new THREE.Quaternion(), s = new THREE.Vector3(), p = new THREE.Vector3();
  const place = (i: number, k: number) => { const o = orbs[i]; p.set(o.x, o.y, o.z); s.setScalar(k); m.compose(p, q, s); mesh.setMatrixAt(i, m); };
  for (let i = 0; i < orbs.length; i++) place(i, 1);
  let lo = 0, t = 0;
  const bursts: { i: number; life: number }[] = [];
  return {
    count: orbs.length,
    update(dt: number, x: number, y: number, z: number, radius: number, onPick: () => void) {
      t += dt;
      while (lo < orbs.length - 1 && orbs[lo].z > z + 60) lo++;
      for (let i = Math.max(0, lo - 2); i < orbs.length && orbs[i].z > z - 260; i++) {
        const o = orbs[i]; if (o.got) continue;
        const dx = o.x - x, dy = o.y - y, dz = o.z - z;
        if (dx * dx + dy * dy + dz * dz < radius * radius) { o.got = true; bursts.push({ i, life: 1 }); onPick(); }
        else if (dz > -150 && dz < 40) place(i, 1 + 0.12 * Math.sin(t * 4 + i));   // gentle pulse near the rider
      }
      for (let b = bursts.length - 1; b >= 0; b--) { const u = bursts[b]; u.life -= dt * 4; place(u.i, u.life > 0 ? 1 + (1 - u.life) * 2.2 : 0.0001); if (u.life <= 0) bursts.splice(b, 1); }
      mesh.instanceMatrix.needsUpdate = true;
    },
  };
}
