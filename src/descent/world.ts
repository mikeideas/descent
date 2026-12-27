// Descent: the mountain. Pure maths (no three.js), so the same functions build the meshes, steer the guide line and decide a crash.
// The run is an endless gully falling away toward -z. It is cut into 1 km sections: spike sections (fences of jagged spires with one
// gap to thread) and cave sections (a rock rib walls off the whole gully; the only way on is a tunnel whose mouth sits off to one
// side, so you turn into it, follow it through a cavern and burst out of the cliff on the far side).
// Free space = above the ground, or inside a tunnel. Everything else is rock.

export const SEC = 1000;          // section length, metres along the run
export const SLOPE = 0.5;         // the gully falls 1 m for every 2 m forward (about 27 degrees)
export const RIB = 340;           // height of the rock rib over a cave
export const TUBE_A = 250, TUBE_B = 880;      // a tunnel spans these distances inside its section
export const FACE_IN = 300, FACE_OUT = 820;   // the rib's front and back cliffs
export const LINE_H = 40;         // the guide line's height over the gully floor
export const BODY = 1.6;          // the flyer's collision radius

const clamp01 = (x: number) => Math.min(1, Math.max(0, x));
const clamp = (x: number, a: number, b: number) => Math.min(b, Math.max(a, x));
export const smooth = (a: number, b: number, x: number) => { const t = clamp01((x - a) / (b - a)); return t * t * (3 - 2 * t); };
const lerp = (a: number, b: number, t: number) => a + (b - a) * t;

function hash(ix: number, iz: number): number { const s = Math.sin(ix * 127.1 + iz * 311.7) * 43758.5453; return s - Math.floor(s); }
function vnoise(x: number, z: number): number {
  const ix = Math.floor(x), iz = Math.floor(z), fx = x - ix, fz = z - iz;
  const ux = fx * fx * (3 - 2 * fx), uz = fz * fz * (3 - 2 * fz);
  const a = hash(ix, iz), b = hash(ix + 1, iz), c = hash(ix, iz + 1), d = hash(ix + 1, iz + 1);
  return a + (b - a) * ux + (c - a) * uz + (a - b - c + d) * ux * uz;
}
/** 0..~0.94 */
export function fbm(x: number, z: number): number { let v = 0, amp = 0.5, f = 1; for (let i = 0; i < 4; i++) { v += amp * vnoise(x * f, z * f); amp *= 0.5; f *= 2.03; } return v; }
/** A repeatable random number in 0..1 for item i of section k. */
export const rnd = (k: number, i: number) => hash(k * 17.31 + i * 3.17 + 0.5, k * 7.73 - i * 11.9 + 0.25);

// ---- the gully ----
export const centreX = (d: number) => smooth(0, 500, d) * (220 * Math.sin(d / 1700) + 90 * Math.sin(d / 610 + 1));
export const floorY = (d: number) => -SLOPE * d + 30 * Math.sin(d / 400);

export type Kind = 'open' | 'cave' | 'spikes';
export const sectionOf = (d: number) => Math.floor(d / SEC);
export const kindOf = (k: number): Kind => (k <= 0 ? 'open' : k % 2 ? 'cave' : 'spikes');
/** 0 on the first sections, 1 from about 13 km: gaps narrow, tunnels tighten, more fangs. */
export const levelOf = (k: number) => clamp01((k - 1) / 12);

// ---- caves ----
export interface Cave { k: number; d0: number; side: number; amp: number; wig: number; r0: number; cav: number; drop: number }
const caveCache = new Map<number, Cave>();
export function caveOf(k: number): Cave | null {
  if (kindOf(k) !== 'cave') return null;
  let c = caveCache.get(k);
  if (!c) {
    const lv = levelOf(k);
    c = { k, d0: k * SEC, side: rnd(k, 1) > 0.5 ? 1 : -1, amp: 75 + 25 * rnd(k, 2), wig: 40 * lv * rnd(k, 3), r0: 40 - 9 * lv, cav: 60 + 25 * rnd(k, 4), drop: 60 + 30 * rnd(k, 5) };
    caveCache.set(k, c);
    if (caveCache.size > 40) caveCache.delete(caveCache.keys().next().value as number);
  }
  return c;
}
/** Sideways offset of the tunnel's centre line from the gully's centre line, at distance u into the section. */
export function tubeOx(c: Cave, u: number): number {
  const t = clamp01((u - FACE_IN) / (FACE_OUT - FACE_IN));
  return c.side * c.amp * Math.cos(Math.PI * t) + c.wig * Math.sin((2 * Math.PI * (u - FACE_IN)) / 260) * smooth(FACE_IN, FACE_IN + 90, u) * (1 - smooth(FACE_OUT - 90, FACE_OUT, u));
}
/** Height of the tunnel's centre line over the gully floor. */
export function tubeOy(c: Cave, u: number): number {
  // the plunge: past the mouth the tunnel drops away steeper than open wings can follow (close them), then eases back up to the exit
  return 58 - 30 * Math.sin(Math.PI * clamp01((u - FACE_IN) / (FACE_OUT - FACE_IN))) + 20 * smooth(600, FACE_OUT, u) - c.drop * smooth(400, 500, u) * (1 - smooth(550, 800, u));
}
/** Tunnel radius: a passage that swells into a cavern in the middle. */
export const tubeR = (c: Cave, u: number) => c.r0 + c.cav * Math.exp(-(((u - 560) / 95) ** 2));
export type V3 = [number, number, number];
export function tubeP(c: Cave, u: number, out: V3 = [0, 0, 0]): V3 {
  const d = c.d0 + u;
  out[0] = centreX(d) + tubeOx(c, u); out[1] = floorY(d) + tubeOy(c, u); out[2] = -d;
  return out;
}
const _p: V3 = [0, 0, 0], _q: V3 = [0, 0, 0];
/** Nearest point of the tunnel's centre line: its distance u along the section, and how far away it is. */
export function tubeNearest(c: Cave, x: number, y: number, z: number): { u: number; dist: number } {
  let u = clamp(-z - c.d0, TUBE_A, TUBE_B);
  for (let i = 0; i < 3; i++) {
    tubeP(c, u, _p); tubeP(c, u + 1, _q);
    const tx = _q[0] - _p[0], ty = _q[1] - _p[1], tz = _q[2] - _p[2];
    u = clamp(u + ((x - _p[0]) * tx + (y - _p[1]) * ty + (z - _p[2]) * tz) / (tx * tx + ty * ty + tz * tz), TUBE_A, TUBE_B);
  }
  tubeP(c, u, _p);
  return { u, dist: Math.hypot(x - _p[0], y - _p[1], z - _p[2]) };
}
/** The tunnel's frame at u: t along it, s to the right, n up. */
export function tubeFrame(c: Cave, u: number): { p: V3; t: V3; s: V3; n: V3 } {
  const p = tubeP(c, u), q = tubeP(c, u + 1);
  let tx = q[0] - p[0], ty = q[1] - p[1], tz = q[2] - p[2]; const tl = Math.hypot(tx, ty, tz); tx /= tl; ty /= tl; tz /= tl;
  let sx = -tz, sz = tx; const sl = Math.hypot(sx, sz); sx /= sl; sz /= sl;       // t x up
  const n: V3 = [-sz * ty, sz * tx - sx * tz, sx * ty];                           // s x t
  return { p, t: [tx, ty, tz], s: [sx, 0, sz], n };
}

// ---- the ground ----
export function heightAt(x: number, z: number): number {
  const d = -z, off = x - centreX(d), ao = Math.abs(off);
  let h = floorY(d) + 520 * smooth(140, 450, ao) + 0.25 * Math.max(0, ao - 450);
  const n1 = fbm(x / 140, z / 140) - 0.47, wallF = smooth(60, 300, ao);
  h += n1 * (14 + 90 * wallF) + (fbm(x / 33 + 7, z / 33) - 0.47) * 8 * (0.4 + wallF);
  const k = sectionOf(d), c = caveOf(k);
  if (c) {
    const u = d - c.d0;
    if (u > FACE_IN - 40 && u < FACE_OUT + 40) {
      // the cliffs are ragged, except around the two mouths, where they stand square to the tunnel
      const rag = (fbm(x / 70 + k * 13.7, 3.3) - 0.47) * 44;
      const s1 = rag * smooth(60, 170, Math.abs(off - c.side * c.amp)), s2 = rag * smooth(60, 170, Math.abs(off + c.side * c.amp));
      h += smooth(FACE_IN - 15 + s1, FACE_IN + 15 + s1, u) * (1 - smooth(FACE_OUT - 15 + s2, FACE_OUT + 15 + s2, u)) * (RIB + 70 * n1);
    }
  }
  return h;
}

// ---- spikes ----
/** A jagged cone: base a (radius ra) to tip b (a point). deco = scenery only, never a crash. */
export interface Spike { ax: number; ay: number; az: number; bx: number; by: number; bz: number; ra: number; deco: boolean; tint: number }
export interface Gate { u: number; off: number; gap: number; kind: 'fence' | 'aframe' | 'bar' }
export const BAR_H = 50, BAR_DIP = 21;     // a bar gate: a grate of beams from this height up; the line ducks to LINE_H - BAR_DIP under it
const gateCache = new Map<number, Gate[]>();
export function gatesOf(k: number): Gate[] {
  let g = gateCache.get(k);
  if (g) return g;
  g = [];
  const kind = kindOf(k), lv = levelOf(k);
  if (kind === 'open' && k === 0) g.push({ u: 400, off: 0, gap: 90, kind: 'fence' }, { u: 700, off: 25, gap: 80, kind: 'fence' });
  else if (kind === 'spikes') {
    let prev = 0;
    for (let i = 0; i < 7; i++) {
      prev = clamp(prev + (rnd(k, 20 + i) * 2 - 1) * (30 + 30 * lv), -80, 80);
      g.push({ u: 180 + i * 110, off: prev, gap: lerp(58, 32, lv), kind: i % 3 === 2 ? 'bar' : i % 3 === 1 ? 'aframe' : 'fence' });
    }
  }
  gateCache.set(k, g);
  if (gateCache.size > 40) gateCache.delete(gateCache.keys().next().value as number);
  return g;
}
const spikeCache = new Map<number, Spike[]>();
export function spikesOf(k: number): Spike[] {
  let out = spikeCache.get(k);
  if (out) return out;
  out = [];
  const d0 = k * SEC, lv = levelOf(k);
  let seed = 100;
  const r = () => rnd(k, seed++);
  // a spire standing on the ground at (distance u, offset off), its tip leaning by (lx, lz)
  const spire = (u: number, off: number, ra: number, len: number, lx: number, lz: number) => {
    const d = d0 + u, x = centreX(d) + off, z = -d, y = heightAt(x, z) - 5;
    out!.push({ ax: x, ay: y, az: z, bx: x + lx, by: y + len, bz: z + lz, ra, deco: false, tint: r() });
  };
  for (const g of gatesOf(k)) {
    let inner = g.gap / 2;
    if (g.kind === 'aframe') {
      // two great spires lean across each other: fly under the crossing, or through the V above it
      spire(g.u - 7, g.off + 46, 9, 165, -74, 0); spire(g.u + 7, g.off - 46, 9, 165, 74, 0);
      inner = 46;
    }
    if (g.kind === 'bar') {
      // a grate across the gap: beams from both sides at four heights, so the only way through is low, under the bottom one
      const d = d0 + g.u, cx = centreX(d) + g.off, fy = floorY(d), w = inner + 14;
      for (let h = 0; h < 4; h++) for (const s of [-1, 1]) out.push({ ax: cx + s * w, ay: fy + BAR_H + 6 + h * 24, az: -d + s * 3, bx: cx - s * w, by: fy + BAR_H + 6 + h * 24 + (r() - 0.5) * 8, bz: -d + s * 3, ra: 7, deco: false, tint: r() });
    }
    for (const s of [-1, 1]) {
      let ra = 8 + 5 * r(), o = g.off + s * (inner + ra), j = 0;
      while (Math.abs(o) < 270) {
        const edge = j === 0 && g.kind === 'fence';
        spire(g.u + (edge ? 0 : (r() - 0.5) * 16), o, ra, 140 + 90 * r(), edge ? -s * 3 : (r() - 0.5) * 26, (r() - 0.5) * 30);
        const nr = 8 + 5 * r(); o += s * (ra + nr) * 0.82; ra = nr; j++;
      }
    }
  }
  // between the fences and outside the caves: lone spires standing beside the line, and lances jutting from the gully walls
  // toward it (never closer than 24 m to the guide line, so the lights always mark a way through)
  if (k >= 0) {
    const gates = gatesOf(k), cv = caveOf(k);
    for (let u = 70, i = 0; u < SEC - 30; u += 55, i++) {
      if (cv && u > FACE_IN - 70 && u < FACE_OUT + 70) continue;
      if (gates.some((g) => Math.abs(g.u - u) < 32)) continue;
      const d = d0 + u, lo = lineAt(d).x - centreX(d), side = i % 2 ? 1 : -1;
      spire(u, lo + side * (24 + 10 + 70 * r()), 7 + 4 * r(), 90 + 110 * r(), (r() - 0.5) * 30, (r() - 0.5) * 30);
      if (r() < 0.6) spire(u + 20, lo - side * (30 + 10 + 80 * r()), 6 + 4 * r(), 70 + 90 * r(), (r() - 0.5) * 30, (r() - 0.5) * 30);
      if (i % 2 === 0) {
        const ws = r() < 0.5 ? 1 : -1, wx = centreX(d + 28) + ws * 190, wz = -(d + 28), wy = heightAt(wx, wz) - 6, ly = lineAt(d + 28).y;
        out.push({ ax: wx, ay: wy, az: wz, bx: centreX(d + 28) + lo + ws * (26 + 30 * r()), by: ly + 6 + 40 * r(), bz: wz + (r() - 0.5) * 20, ra: 9 + 4 * r(), deco: false, tint: r() });
      }
    }
  }
  const c = caveOf(k);
  if (c) {
    const at = (f: ReturnType<typeof tubeFrame>, a: number, rad: number, along = 0): V3 =>
      [f.p[0] + rad * (Math.cos(a) * f.s[0] + Math.sin(a) * f.n[0]) + along * f.t[0], f.p[1] + rad * (Math.cos(a) * f.s[1] + Math.sin(a) * f.n[1]) + along * f.t[1], f.p[2] + rad * (Math.cos(a) * f.s[2] + Math.sin(a) * f.n[2]) + along * f.t[2]];
    const fang = (u: number, a: number, len: number, ra: number, deco = false, outward = false, along = 0) => {
      const f = tubeFrame(c, u), R = tubeR(c, u), A = at(f, a, outward ? R * 1.08 : R * 1.04), B = at(f, a, outward ? R * 1.08 + len * 0.55 : R - len, along);
      out!.push({ ax: A[0], ay: A[1], az: A[2], bx: B[0], by: B[1], bz: B[2], ra, deco, tint: r() });
    };
    // rings of fangs in the passages: they close in from every side and leave the middle to thread
    const stations = [375, 430, 485, 655, 710, 765].slice(0, 4 + Math.floor(lv * 2.6));
    const clear = lerp(18, 12, lv);
    for (const u of stations) {
      const m = 4 + Math.floor(lv * 3.2), a0 = r() * 6.283, R = tubeR(c, u);
      for (let i = 0; i < m; i++) fang(u + (r() - 0.5) * 12, a0 + (i * 6.283) / m + (r() - 0.5) * 0.5, (R - clear) * (0.62 + 0.38 * r()), 4 + 3 * r(), false, false, (r() - 0.5) * 14);
    }
    // pillars in the cavern: a stalagmite and a stalactite that pass each other, standing off the centre line
    const np = 5 + Math.floor(lv * 3);
    for (let i = 0; i < np; i++) {
      const u = 505 + (i * 120) / np + r() * 10, f = tubeFrame(c, u), R = tubeR(c, u);
      const lo = (i % 2 ? 1 : -1) * (30 + r() * 46), hh = Math.sqrt(Math.max(1, R * R - lo * lo)) * 1.03, ra = 7 + 4 * r();
      const base = (sgn: number): V3 => [f.p[0] + lo * f.s[0] + sgn * hh * f.n[0], f.p[1] + lo * f.s[1] + sgn * hh * f.n[1], f.p[2] + lo * f.s[2] + sgn * hh * f.n[2]];
      const A = base(-1), B = base(1), mix = (t: number): V3 => [lerp(A[0], B[0], t), lerp(A[1], B[1], t), lerp(A[2], B[2], t)];
      const up = mix(0.72), dn = mix(0.28);
      out.push({ ax: A[0], ay: A[1], az: A[2], bx: up[0], by: up[1], bz: up[2], ra, deco: false, tint: r() });
      out.push({ ax: B[0], ay: B[1], az: B[2], bx: dn[0], by: dn[1], bz: dn[2], ra, deco: false, tint: r() });
    }
    // short teeth hanging from the cavern roof (scenery), and a jagged crown of rock around each mouth (scenery)
    for (let i = 0; i < 14; i++) { const u = 470 + r() * 180; fang(u, 0.5 + r() * 2.1, tubeR(c, u) * (0.12 + 0.2 * r()), 3 + 4 * r(), true); }
    for (let i = 0; i < 11; i++) {
      fang(FACE_IN - 4, (i * 6.283) / 11 + r() * 0.3, 26 + 30 * r(), 6 + 5 * r(), true, true, -(14 + 18 * r()));
      fang(FACE_OUT + 4, (i * 6.283) / 11 + r() * 0.3, 26 + 30 * r(), 6 + 5 * r(), true, true, 14 + 18 * r());
    }
  }
  spikeCache.set(k, out);
  if (spikeCache.size > 12) spikeCache.delete(spikeCache.keys().next().value as number);
  return out;
}
/** Gap between a ball of radius 0 at (x,y,z) and the spike's surface (negative = inside it). */
export function spikeGap(s: Spike, x: number, y: number, z: number): number {
  const ex = s.bx - s.ax, ey = s.by - s.ay, ez = s.bz - s.az;
  const t = clamp01(((x - s.ax) * ex + (y - s.ay) * ey + (z - s.az) * ez) / (ex * ex + ey * ey + ez * ez));
  return Math.hypot(x - s.ax - ex * t, y - s.ay - ey * t, z - s.az - ez * t) - s.ra * (1 - t);
}

// ---- where you are ----
export interface Probe { hit: '' | 'ground' | 'wall' | 'spike'; inTube: boolean; u: number; agl: number; near: number }
/** What a body of radius r at (x,y,z) is touching. near = the gap to the closest spike (for near misses). */
export function probe(x: number, y: number, z: number, r = BODY): Probe {
  const d = -z, k = sectionOf(d), c = caveOf(k), agl = y - heightAt(x, z);
  const out: Probe = { hit: '', inTube: false, u: d - k * SEC, agl, near: 999 };
  const above = agl >= r;
  if (c) {
    const n = tubeNearest(c, x, y, z), R = tubeR(c, n.u), span = n.u > TUBE_A && n.u < TUBE_B;
    out.inTube = span && n.dist < R && agl < 10;          // under the rock, held up only by the tunnel
    if (!above && !(span && n.dist < R - r)) out.hit = span && n.dist < R + 8 ? 'wall' : 'ground';
  } else if (!above) out.hit = 'ground';
  for (const s of spikesOf(k)) {
    if (s.deco) continue;
    const g = spikeGap(s, x, y, z);
    if (g < out.near) out.near = g;
    if (g < r && !out.hit) out.hit = 'spike';
  }
  return out;
}

// ---- the guide line (the string of lights, and the autopilot's path) ----
/** The safe line at run distance d: world x and y. It threads every gate and follows every tunnel's centre line. */
export function lineAt(d: number): { x: number; y: number } {
  const k = sectionOf(d), u = d - k * SEC, c = caveOf(k);
  let off = 0, y = LINE_H;
  if (c) {
    if (u < TUBE_A) { const t = smooth(30, TUBE_A, u); off = tubeOx(c, TUBE_A) * t; y = lerp(LINE_H, tubeOy(c, TUBE_A), t); }
    else if (u <= TUBE_B) { off = tubeOx(c, u); y = tubeOy(c, u); }
    else { const t = smooth(TUBE_B, SEC - 10, u); off = tubeOx(c, TUBE_B) * (1 - t); y = lerp(tubeOy(c, TUBE_B), LINE_H, t); }
  } else {
    let pu = 0, po = 0;
    const gs = gatesOf(k);
    for (const g of gs) if (g.kind === 'bar') y -= BAR_DIP * (1 - smooth(8, 75, Math.abs(u - g.u)));
    for (const g of gs) { if (u <= g.u) { off = lerp(po, g.off, smooth(pu, g.u, u)); pu = -1; break; } pu = g.u; po = g.off; }
    if (pu >= 0) off = po * (1 - smooth(pu, SEC, u));
  }
  return { x: centreX(d) + off, y: floorY(d) + y };
}

// ---- flight ----
// An arcade wingsuit: the stick sets the glide angle directly (so a tunnel can be flown by eye), gravity and drag set the speed.
const DEG = Math.PI / 180;
export const TRIM = -Math.atan(SLOPE);          // hands off, wings spread: glide parallel to the mountain
export const OPEN_DIVE = -44 * (Math.PI / 180);
const G_UP = 12 * DEG, GA = 16;
const G_DN_OPEN = -44 * DEG, G_DN_SHUT = -78 * DEG;   // the steepest dive with the wings spread, and with them closed
export interface Flyer { x: number; y: number; z: number; yaw: number; gamma: number; roll: number; speed: number; tuck: number }   // tuck: 0 wings spread .. 1 wings closed
export const cruise = (k: number) => 120 + 28 * levelOf(k);   // doubled in v0.42 (Michael: "double the speed")
export function newFlyer(d = 0): Flyer {
  const a = lineAt(d), b = lineAt(d + 20);
  return { x: a.x, y: a.y, z: -d, yaw: Math.atan2(b.x - a.x, 20), gamma: TRIM, roll: 0, speed: cruise(sectionOf(d)), tuck: 0 };
}
/** Unit vector of travel. Heading 0 looks down the gully (-z); positive yaw turns right (+x). */
export function dirOf(f: Flyer, out: V3 = [0, 0, 0]): V3 {
  const cg = Math.cos(f.gamma); out[0] = Math.sin(f.yaw) * cg; out[1] = Math.sin(f.gamma); out[2] = -Math.cos(f.yaw) * cg; return out;
}
/** The glide angles the stick can reach at a given tuck: hands-off, full pull, full push. */
function reach(tuck: number) { return { trim: TRIM - 20 * DEG * tuck, up: lerp(G_UP, -10 * DEG, tuck), dn: lerp(G_DN_OPEN, G_DN_SHUT, tuck) }; }
/** pitchIn, rollIn in -1..1; positive pitchIn pulls up. agl = height over the ground (pass 0 inside a tunnel).
 *  tuckIn 0..1 closes the wings: less lift (the glide steepens and the dive limit deepens), half the drag (faster), slower turns. */
export function stepFlyer(f: Flyer, pitchIn: number, rollIn: number, dt: number, agl: number, tuckIn = 0): void {
  f.tuck += (clamp01(tuckIn) - f.tuck) * Math.min(1, 8 * dt);
  const R = reach(f.tuck);
  let gt = pitchIn >= 0 ? R.trim + pitchIn * (R.up - R.trim) : R.trim + pitchIn * (R.trim - R.dn);
  if (f.speed < 84) gt = Math.min(gt, lerp(TRIM - 8 * DEG, G_UP, clamp01((f.speed - 56) / 28)));   // too slow: the nose drops
  gt = Math.min(gt, lerp(G_UP, TRIM - 5 * DEG, smooth(85, 125, agl)));                              // the air thins high over the slope
  f.gamma += (gt - f.gamma) * Math.min(1, 6 * dt);
  f.roll += (clamp(rollIn, -1, 1) * 1.15 - f.roll) * Math.min(1, 8 * dt);
  f.yaw += Math.sin(f.roll) * 1.7 * (1 - 0.3 * f.tuck) * dt;
  { const d = -f.z, h = Math.atan2(centreX(d + 10) - centreX(d - 10), 20); f.yaw = clamp(f.yaw, h - 1.2, h + 1.2); }   // no turning back up the mountain
  const vt = cruise(sectionOf(-f.z)), drag = ((GA * Math.sin(-TRIM)) / (vt * vt)) * (1 - 0.6 * f.tuck);
  f.speed = clamp(f.speed + (-GA * Math.sin(f.gamma) - drag * f.speed * f.speed * (1 + 0.25 * Math.abs(Math.sin(f.roll)))) * dt, 44, 300);
  const cg = Math.cos(f.gamma);
  f.x += Math.sin(f.yaw) * cg * f.speed * dt; f.y += Math.sin(f.gamma) * f.speed * dt; f.z -= Math.cos(f.yaw) * cg * f.speed * dt;
}
/** Stick inputs that follow the guide line (the title screen's demo flight, and the tests' proof that the course can be flown). */
export function autopilot(f: Flyer): { pitch: number; roll: number; tuck: number } {
  const d = -f.z, look = Math.max(40, f.speed * 0.4), a = lineAt(d + look);
  let dyaw = Math.atan2(a.x - f.x, look) - f.yaw;
  while (dyaw > Math.PI) dyaw -= 2 * Math.PI; while (dyaw < -Math.PI) dyaw += 2 * Math.PI;
  const g = Math.atan2(a.y - f.y, look);
  const tuck = clamp01((G_DN_OPEN + 12 * DEG - g) / (14 * DEG)), R = reach(f.tuck);      // closes the wings when the line falls away steeper than they can follow
  return { roll: clamp(dyaw * 3.2, -1, 1), pitch: clamp(g >= R.trim ? (g - R.trim) / (R.up - R.trim) : (g - R.trim) / (R.trim - R.dn), -1, 1), tuck };
}
