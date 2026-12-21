// The follow camera (Michael, 2026-12-21): ALWAYS behind the rider, and the whole board always in the picture. Pure math, no three.js.
// It rides the same surface the board does: a point some metres back along your line, lifted off the water. When the wave leaves no
// room it slides in close and low behind you; it never goes round, through the water, or out in front. The aim keeps you centred,
// then tips down (and, if it has to, widens) until every corner of the board is inside the frame and above the thumb controls.
import { facePoint, sTop, faceR, spanAt, shoreY, profilePoint } from './wave';

export interface V3 { x: number; y: number; z: number }
const clamp = (v: number, a = 0, b = 1) => Math.max(a, Math.min(b, v));
const lerp = (a: number, b: number, k: number) => a + (b - a) * k;
const wrap = (a: number) => Math.atan2(Math.sin(a), Math.cos(a));

/** True where a camera would be in (or within `pad` m of) the water, the sand or the foam. */
export function inWater(x: number, y: number, z: number, curlX: number, pad = 0.28): boolean {
  if (y < (z > 0 ? shoreY(z) : 0) + pad) return true;
  const d = x - curlX, R0 = faceR(x, d), R = d < -1.5 ? R0 * (0.5 + 0.5 * Math.exp((d + 1.5) / 4)) : R0;   // the broken wave slumps
  const dy = y - R, r = Math.hypot(z, dy), sweep = ((-Math.PI / 2 - Math.atan2(dy, z)) % (2 * Math.PI) + 2 * Math.PI) % (2 * Math.PI);
  const span = spanAt(d);
  if (span < Math.PI && (sweep > span || r > R - pad)) {   // the rolling part: water only under its rounded top and the back falling away behind it
    if (sweep <= span && r <= R - pad) return false;
    const [tz, ty] = profilePoint(-Math.PI / 2 - span, R, span);
    if (z > tz && sweep > span) return false;
    const u = Math.min(1, Math.max(0, (tz - z) / (3.4 * R))), sm = u * u * (3 - 2 * u);
    return y < ty * (1 - sm) + pad;
  }
  if (sweep <= Math.PI) return r > R - pad && y < 2 * R + 0.4;                         // the face, up to the crest
  if (sweep > span + 0.08) return false;                                                // past the lip's edge: open air
  return Math.abs(r - R * (1 + 0.32 * clamp((sweep - Math.PI) / (Math.PI / 2), 0, 1.2) ** 1.3)) < pad;   // the falling lip
}

export interface Subject { x: number; y: number; z: number; sx: number; th: number; curlX: number; V: number; foot: boolean; launch: boolean; close: boolean }
export interface ChaseCam {
  on: boolean; air: number; yaw: number; k: number; back: number; h: number; ly: number; lz: number; aim: number; fov: number; px: number; psx: number;
  pos: V3; look: V3;
}
export const newChase = (): ChaseCam => ({ on: false, air: 0, yaw: 0, k: 1, back: 4, h: 1, ly: 0, lz: 0, aim: 0, fov: 72, px: 0, psx: 0, pos: { x: 0, y: 4, z: 40 }, look: { x: 0, y: 0, z: 0 } });

export const CAM = { FAR: 3.9, CLOSE: 2.8, FOOT: 4.4, MIN: 1.25, LOW: 0.5, BOTTOM: -0.55, SIDE: 0.92, TOP: 0.94 };

/** The spot `k` (0..1) of the way out behind the rider: closer in is also lower. */
function spot(c: ChaseCam, s: Subject, k: number): V3 {
  const back = lerp(Math.min(CAM.MIN, c.back), c.back, k), h = lerp(CAM.LOW, c.h, k);
  const x = s.x - Math.cos(c.yaw) * back, R = faceR(x, x - s.curlX), f = facePoint(Math.min(Math.min(s.sx, sTop(faceR(s.x, s.x - s.curlX))) - Math.sin(c.yaw) * back, sTop(R) * 0.97), R);
  const ny = f.ny + 0.6, nz = f.nz, n = Math.hypot(ny, nz);                              // off the water, leaning toward straight up
  const p = { x, y: f.y + ny / n * h + c.ly, z: f.z + nz / n * h + c.lz };
  // in an air off the top (and a rollover over it) the camera eases out into the open air behind you, a little toward the beach
  if (c.air > 0) { p.y += (s.y + 0.35 + 0.8 * h - p.y) * c.air; p.z += (s.z + 0.55 + 0.4 * k - p.z) * c.air; }
  return p;
}

/** Move the camera for this frame. `board` = the corners of the board and `head` = the top of the rider, in the world. */
export function stepChase(c: ChaseCam, s: Subject, board: V3[], head: V3, aspect: number, dt: number, kick = 0) {
  const snap = !c.on || Math.abs(s.x - c.px) > 4 || Math.abs(s.sx - c.psx) > 4;          // a fresh run: be there already
  c.on = true; c.px = s.x; c.psx = s.sx;
  c.air += ((s.launch ? 1 : 0) - c.air) * (snap ? 1 : 1 - Math.exp(-6 * dt));
  const e = (rate: number) => snap ? 1 : 1 - Math.exp(-rate * dt);
  // which way is "behind": your line, with small turns softened on the face so you can see yourself carve; it always turns the
  // short way round and it is quick, so a full cutback brings it round behind you as you turn
  const onFace = s.foot ? 0 : clamp((s.sx + 5) / 5), th = s.launch ? (Math.cos(s.th) >= 0 ? 0 : Math.PI) : s.th;
  c.yaw += wrap(th - 0.45 * onFace * Math.sin(th) - c.yaw) * e(7);
  c.back = lerp(c.back, s.foot ? CAM.FOOT : s.close ? CAM.CLOSE : CAM.FAR + Math.max(0, s.V - 8) * 0.06, e(4));
  c.h = lerp(c.h, s.foot ? 2.1 : s.close ? 0.85 : 1.05, e(4));
  // in a hop or an air it lifts with you
  const Rs = faceR(s.x, s.x - s.curlX), f = facePoint(Math.min(s.sx, sTop(Rs)), Rs);
  c.ly = lerp(c.ly, s.y - f.y, e(12)); c.lz = lerp(c.lz, s.z - f.z, e(12));
  // the furthest spot behind you with nothing but air between it and you
  const cx = s.x, cy = lerp(s.y, head.y, 0.5), cz = lerp(s.z, head.z, 0.5);
  let want = 0;
  for (let k = 1; k > 0; k -= 0.08) {
    const p = spot(c, s, k); let clear = true, seen = false;
    for (let i = 1; i <= 14 && clear; i++) { const u = i / 14, wet = inWater(lerp(cx, p.x, u), lerp(cy, p.y, u), lerp(cz, p.z, u), s.curlX); if (!wet) seen = true; else if (seen || i === 14) clear = false; }
    if (clear) { want = k; break; }
  }
  c.k = lerp(c.k, want, e(want < c.k ? 16 : 3));                                          // in fast, back out gently
  const p = c.pos = spot(c, s, c.k);

  // ---- the aim: you in the middle, looking down the line, then whatever it takes to hold the board ----
  const dx = cx - p.x, dz = cz - p.z, dh = Math.max(0.2, Math.hypot(dx, dz)), ax = dx / dh, az = dz / dh;
  const see = (v: V3, pitch: number) => {
    const rx = v.x - p.x, ry = v.y - p.y, rz = v.z - p.z, fwd = rx * ax + rz * az, C = Math.cos(pitch), S = Math.sin(pitch);
    const depth = Math.max(0.12, fwd * C + ry * S);
    return { u: (-rx * az + rz * ax) / depth, v: (ry * C - fwd * S) / depth };
  };
  c.aim = lerp(c.aim, Math.atan2(s.y + 0.75 - p.y, dh + 3), e(9));
  let fov = lerp(c.fov, 70 + clamp((s.V - 7) * 1.3, 0, 8) + kick * 2, e(3)), pitch = c.aim;
  for (let i = 0; i < 8; i++) {
    let T = Math.tan(fov * Math.PI / 360), low = 9, wide = 0;
    for (const b of board) { const q = see(b, pitch); low = Math.min(low, q.v); wide = Math.max(wide, Math.abs(q.u)); }
    T = Math.max(T, wide / (CAM.SIDE * aspect));
    if (low < CAM.BOTTOM * T) pitch -= Math.atan(CAM.BOTTOM * T) - Math.atan(low) + 0.002;   // tip down until the board is above the controls
    T = Math.max(T, Math.min(1.35, see(head, pitch).v / CAM.TOP));
    fov = Math.min(112, Math.atan(T) * 360 / Math.PI);
  }
  c.fov = fov;
  c.look = { x: p.x + ax * Math.cos(pitch), y: p.y + Math.sin(pitch), z: p.z + az * Math.cos(pitch) };
}
