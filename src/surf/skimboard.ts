// A pro wave skimboard built in code, to the shape of a high-end carbon board (docs/SKIM-PHYSICS.md): 1.33 m x 0.52 m
// (52.5" x 20.5"), 16 mm thick (5/8"), a teardrop outline widest ahead of the middle with a rounded pintail, 57 mm of nose
// rocker (2.25"), 3 mm of tail rocker and a flat middle, thin soft rails, no fins. Carbon weave through a clear gloss coat, a
// pearl centre panel with our own wordmark and stripe, EVA traction: a front pad and a rear pad with an arch bar and a kicker.
// Its deck top sits at y = 0 of the group at the middle, nose toward -z (the rider's frame).
import * as THREE from 'three/webgpu';

export const SKIM = { L: 1.333, W: 0.52, T: 0.016, NOSE: 0.057, TAIL: 0.003 };

/** Half width (m) at u along the board: 0 = nose tip .. 1 = tail tip. */
export function skimHalf(u: number): number {
  const W = SKIM.W / 2;
  let w: number;
  if (u < 0.4) w = Math.sin(Math.min(1, u / 0.4) * Math.PI / 2) ** 0.5;           // a full, round nose
  else w = 1 - 0.52 * ((u - 0.4) / 0.6) ** 1.7;                                      // tapering to the pintail
  if (u > 0.93) w *= Math.sqrt(Math.max(0, 1 - ((u - 0.93) / 0.07) ** 2));           // round the tail off
  return W * w;
}
/** Rocker (m above the flat) at u. */
export const skimRocker = (u: number) => SKIM.NOSE * Math.max(0, 1 - u / 0.34) ** 2.2 + SKIM.TAIL * Math.max(0, (u - 0.85) / 0.15) ** 2;

function canvasTex(w: number, h: number, draw: (c: CanvasRenderingContext2D) => void) {
  const cv = document.createElement('canvas'); cv.width = w; cv.height = h;
  draw(cv.getContext('2d')!);
  const t = new THREE.CanvasTexture(cv); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; return t;
}
/** 2x2 twill carbon weave. */
function weave(c: CanvasRenderingContext2D, w: number, h: number, cell: number, a: string, b: string) {
  for (let y = 0; y < h; y += cell) for (let x = 0; x < w; x += cell) {
    const k = (Math.floor(x / cell) + Math.floor(y / cell)) % 2;
    const g = k ? c.createLinearGradient(x, y, x + cell, y) : c.createLinearGradient(x, y, x, y + cell);
    g.addColorStop(0, a); g.addColorStop(0.5, b); g.addColorStop(1, a);
    c.fillStyle = g; c.fillRect(x, y, cell, cell);
  }
}

export function makeSkimboard() {
  const g = new THREE.Group();
  const NU = 56, NV = 14;
  const deckTex = canvasTex(256, 640, (c) => {
    weave(c, 256, 640, 8, '#1b1d20', '#3a3e44');
    // pearl centre panel, then the stripe and the wordmark (our own art)
    c.fillStyle = 'rgba(238,240,236,0.94)'; c.beginPath(); c.ellipse(128, 300, 92, 260, 0, 0, Math.PI * 2); c.fill();
    const gr = c.createLinearGradient(0, 120, 256, 520); gr.addColorStop(0, '#16b5c4'); gr.addColorStop(1, '#ff7a3c');
    c.fillStyle = gr; c.save(); c.translate(128, 330); c.rotate(-0.42); c.fillRect(-160, -22, 320, 44); c.restore();
    c.fillStyle = '#10222a'; c.font = '900 30px system-ui'; c.textAlign = 'center';
    c.save(); c.translate(128, 210); c.rotate(-Math.PI / 2); c.fillText('SKIMDECK', 0, 11); c.restore();
  });
  const bottomTex = canvasTex(256, 640, (c) => {
    weave(c, 256, 640, 8, '#141518', '#30343a');
    c.fillStyle = 'rgba(22,181,196,0.9)'; c.fillRect(0, 560, 256, 14);
    c.fillStyle = '#e9ece8'; c.font = '800 22px system-ui'; c.textAlign = 'center';
    c.save(); c.translate(128, 330); c.rotate(-Math.PI / 2); c.fillText('DOUBLE CARBON  /  52.5', 0, 8); c.restore();
  });
  // two skins on a (u along, v across) grid; the thickness thins to a soft rail at the edge
  const skin = (top: boolean) => {
    const pos: number[] = [], uv: number[] = [], idx: number[] = [];
    for (let i = 0; i <= NU; i++) {
      const u = i / NU, z = (u - 0.5) * SKIM.L, hw = skimHalf(u), r = skimRocker(u);
      for (let j = 0; j <= NV; j++) {
        const v = j / NV * 2 - 1, edge = Math.abs(v) ** 4;
        const t = SKIM.T * (1 - 0.7 * edge);
        const y = r + (top ? 0 : -t) + (top ? -0.002 * edge : 0.004 * edge);
        pos.push(v * hw, y, z); uv.push((v + 1) / 2, 1 - u);
      }
    }
    for (let i = 0; i < NU; i++) for (let j = 0; j < NV; j++) {
      const a = i * (NV + 1) + j, b = a + NV + 1;
      if (top) idx.push(a, a + 1, b, b, a + 1, b + 1); else idx.push(a, b, a + 1, b, b + 1, a + 1);
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
    geo.setIndex(idx); geo.computeVertexNormals();
    return geo;
  };
  const gloss = (map: THREE.Texture) => new THREE.MeshPhysicalMaterial({ map, roughness: 0.32, metalness: 0.1, clearcoat: 1, clearcoatRoughness: 0.08 });
  const deck = new THREE.Mesh(skin(true), gloss(deckTex)), bottom = new THREE.Mesh(skin(false), gloss(bottomTex));
  // the rail: a strip joining the two skins' edges all the way round
  const railPos: number[] = [], railIdx: number[] = [];
  const ring: [number, number][] = [];
  for (let i = 0; i <= NU; i++) ring.push([i, NV]);
  for (let i = NU; i >= 0; i--) ring.push([i, 0]);
  for (const [i, j] of ring) {
    const u = i / NU, v = j / NV * 2 - 1, z = (u - 0.5) * SKIM.L, x = v * skimHalf(u), r = skimRocker(u), t = SKIM.T * 0.3;
    railPos.push(x, r - 0.002, z, x, r - t + 0.004, z);
  }
  for (let k = 0; k < ring.length - 1; k++) { const a = k * 2; railIdx.push(a, a + 2, a + 1, a + 1, a + 2, a + 3); }
  const railGeo = new THREE.BufferGeometry(); railGeo.setAttribute('position', new THREE.Float32BufferAttribute(railPos, 3)); railGeo.setIndex(railIdx); railGeo.computeVertexNormals();
  const rail = new THREE.Mesh(railGeo, new THREE.MeshStandardMaterial({ color: 0x24272b, roughness: 0.3, metalness: 0.1, side: THREE.DoubleSide }));
  // EVA traction: diamond-grooved foam
  const padTex = canvasTex(128, 128, (c) => {
    c.fillStyle = '#2b2f33'; c.fillRect(0, 0, 128, 128);
    c.strokeStyle = '#1a1c1f'; c.lineWidth = 3;
    for (let k = -128; k < 256; k += 14) { c.beginPath(); c.moveTo(k, 0); c.lineTo(k + 128, 128); c.stroke(); c.beginPath(); c.moveTo(k + 128, 0); c.lineTo(k, 128); c.stroke(); }
  });
  padTex.wrapS = padTex.wrapT = THREE.RepeatWrapping; padTex.repeat.set(3, 3);
  const padMat = new THREE.MeshStandardMaterial({ map: padTex, roughness: 0.95 });
  const accent = new THREE.MeshStandardMaterial({ color: 0x16b5c4, roughness: 0.9 });
  const pad = (w: number, l: number, z: number, h = 0.005) => {
    const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, l), padMat); m.position.set(0, h / 2 + skimRocker(0.5 + z / SKIM.L), z); return m;
  };
  const front = pad(0.3, 0.34, -0.12), rear = pad(0.3, 0.3, 0.36);
  const arch = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.012, 0.22), accent); arch.position.set(0, 0.009, 0.35);
  const kick = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.02, 0.04), accent); kick.position.set(0, 0.012, 0.52); kick.rotation.x = -0.35;
  for (const m of [deck, bottom, rail, front, rear, arch, kick]) { m.castShadow = true; g.add(m); }
  g.position.y = 0;
  // the deck's middle top at y = 0
  for (const m of g.children) m.position.y -= skimRocker(0.5) - 0;
  return g;
}
