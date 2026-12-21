// Riding with friends. Each phone runs its own game with no delay and tells the others only where its rider is on the wave: 32 bytes,
// ten times a second. The wave never changes shape as seen from its breaking point, so "9 m ahead of the curl, 1.4 m up the face"
// puts a friend in the right place on everyone's wave, with nothing else to keep in step. Pure (no three.js); worker/room.js relays.
import type { Mode, Surfer } from './sim';

export const PACKET = 32, HZ = 10, DELAY = 0.16, MAX_RIDERS = 8;
const MODES: Mode[] = ['run', 'drop', 'face', 'hop', 'launch', 'out', 'swim'];
const wrap = (a: number) => Math.atan2(Math.sin(a), Math.cos(a));

/** What a friend's phone needs to draw you. */
export interface Rider {
  mode: Mode; goofy: boolean; fakie: boolean; caught: boolean; bail: boolean;
  d: number; sx: number; th: number; slide: number; lean: number; V: number;
  h: number; ya: number; flip: number; shuv: number; spin: number; phase: number; crouch: number;
}
export const riderOf = (s: Surfer, crouch: number): Rider => ({ mode: s.mode, goofy: s.goofy, fakie: s.fakie, caught: s.tricks.caught, bail: s.bailT > 0, d: s.x - s.curlX, sx: s.sx, th: s.th,
  slide: s.slideA, lean: s.lean, V: s.V, h: s.h, ya: s.ya, flip: s.tricks.flip, shuv: s.tricks.shuv, spin: s.tricks.spin, phase: s.runPhase, crouch });

const i16 = (v: number) => Math.max(-32767, Math.min(32767, Math.round(v)));
const u8 = (v: number) => Math.max(0, Math.min(255, Math.round(v)));
/** ms = the sender's clock (only its low 16 bits travel). */
export function encode(r: Rider, ms: number): ArrayBuffer {
  const b = new ArrayBuffer(PACKET), v = new DataView(b);
  v.setUint8(0, 1); v.setUint8(1, MODES.indexOf(r.mode)); v.setUint8(2, +r.goofy | +r.fakie << 1 | +r.caught << 2 | +r.bail << 3); v.setUint8(3, u8(r.V * 10));
  v.setFloat32(4, r.d); v.setFloat32(8, r.sx);
  v.setInt16(12, i16(wrap(r.th) * 1e4)); v.setInt16(14, i16(r.slide * 1e4)); v.setInt16(16, i16(r.lean * 1e4));
  v.setInt16(18, i16(r.h * 1e3)); v.setInt16(20, i16(r.ya * 1e3)); v.setInt16(22, i16(r.flip * 1e3)); v.setInt16(24, i16(r.shuv * 1e3)); v.setInt16(26, i16(r.spin * 1e3));
  v.setUint8(28, u8(r.phase * 255)); v.setUint8(29, u8(r.crouch * 255)); v.setUint16(30, Math.floor(ms) & 0xffff);
  return b;
}
/** Null for anything that is not a sane packet: friends' phones are not trusted. */
export function decode(b: ArrayBuffer, at = 0): { r: Rider; ms: number } | null {
  if (b.byteLength - at !== PACKET) return null;
  const v = new DataView(b, at), mode = MODES[v.getUint8(1)], d = v.getFloat32(4), sx = v.getFloat32(8), f = v.getUint8(2);
  if (v.getUint8(0) !== 1 || !mode || !(Math.abs(d) < 500) || !(Math.abs(sx) < 80)) return null;
  return { ms: v.getUint16(30), r: { mode, goofy: !!(f & 1), fakie: !!(f & 2), caught: !!(f & 4), bail: !!(f & 8), V: v.getUint8(3) / 10, d, sx, th: v.getInt16(12) / 1e4, slide: v.getInt16(14) / 1e4, lean: v.getInt16(16) / 1e4,
    h: v.getInt16(18) / 1e3, ya: v.getInt16(20) / 1e3, flip: v.getInt16(22) / 1e3, shuv: v.getInt16(24) / 1e3, spin: v.getInt16(26) / 1e3, phase: v.getUint8(28) / 255, crouch: v.getUint8(29) / 255 } };
}

/** One friend's recent packets, played back a moment late so a late or lost one never shows as a jump. */
export class Track {
  private q: { t: number; r: Rider }[] = [];
  private lastMs = -1; private clock = 0; private off = Infinity;
  seen = 0;
  push(p: { r: Rider; ms: number }, now: number) {
    // unroll the 16-bit clock, then learn the sender's clock against ours from the quickest packets (creeping, for drift)
    const step = this.lastMs < 0 ? 0 : (p.ms - this.lastMs) & 0xffff;
    if (step > 0x7fff) return;                                    // out of order: too old to matter
    this.lastMs = p.ms; this.clock += step / 1000; this.seen = now;
    this.off = Math.min(this.off + 0.002, now - this.clock);
    this.q.push({ t: this.clock, r: p.r }); if (this.q.length > 20) this.q.shift();
  }
  at(now: number): Rider | null {
    const q = this.q; if (!q.length) return null;
    const t = now - this.off - DELAY; let i = q.length - 1; while (i > 0 && q[i].t > t) i--;
    const a = q[i], b = q[i + 1];
    if (!b) {   // nothing newer yet: carry on along the line for a moment, then hold
      const r = { ...a.r }, prev = q[i - 1], k = Math.min(0.25, Math.max(0, t - a.t));
      if (prev && prev.r.mode === a.r.mode && a.t - prev.t > 0.02 && Math.abs(a.r.d - prev.r.d) < 4) { const g = k / (a.t - prev.t); r.d += (a.r.d - prev.r.d) * g; r.sx += (a.r.sx - prev.r.sx) * g; }
      return r;
    }
    if (Math.abs(b.r.d - a.r.d) > 8 || Math.abs(b.r.sx - a.r.sx) > 8) return { ...(t - a.t > (b.t - a.t) / 2 ? b.r : a.r) };   // a restart: cut, do not slide across the beach
    const k = Math.max(0, Math.min(1, (t - a.t) / Math.max(1e-3, b.t - a.t))), L = (x: number, y: number) => x + (y - x) * k, A = (x: number, y: number) => x + wrap(y - x) * k;
    const n = k < 0.5 ? a.r : b.r, landed = Math.abs(b.r.flip - a.r.flip) > 0.8 || Math.abs(b.r.shuv - a.r.shuv) > 0.9;
    let dp = b.r.phase - a.r.phase; if (dp < -0.5) dp += 1;
    return { ...n, d: L(a.r.d, b.r.d), sx: L(a.r.sx, b.r.sx), th: A(a.r.th, b.r.th), slide: A(a.r.slide, b.r.slide), lean: L(a.r.lean, b.r.lean), V: L(a.r.V, b.r.V), h: L(a.r.h, b.r.h), ya: L(a.r.ya, b.r.ya),
      flip: landed ? n.flip : L(a.r.flip, b.r.flip), shuv: landed ? n.shuv : L(a.r.shuv, b.r.shuv), spin: A(a.r.spin, b.r.spin), phase: (a.r.phase + dp * k + 1) % 1, crouch: L(a.r.crouch, b.r.crouch) };
  }
}

export const roomCode = (rnd: (n: number) => Uint8Array = (n) => crypto.getRandomValues(new Uint8Array(n))) => [...rnd(8)].map((x) => 'abcdefghjkmnpqrstuvwxyz23456789'[x % 31]).join('');
export const validRoom = (c: string | null): c is string => !!c && /^[a-z0-9]{4,12}$/.test(c);

export type NetState = 'off' | 'joining' | 'on' | 'full' | 'lost';
/** The live connection to a room. Sends nothing while you are alone, and reconnects by itself. */
export class Room {
  state: NetState = 'off'; code = ''; id = 0; readonly riders = new Map<number, Track>(); note = '';
  private ws: WebSocket | null = null; private tries = 0; private last = 0; private timer = 0;
  constructor(private changed: () => void = () => {}) {}
  join(code: string) { this.leave(); this.code = code; this.open(); }
  leave() { clearTimeout(this.timer); this.code = ''; const w = this.ws; this.ws = null; w?.close(); this.riders.clear(); this.tries = 0; this.state = 'off'; this.changed(); }
  private open() {
    if (!this.code) return;
    this.state = 'joining'; this.changed();
    const w = new WebSocket(`${location.protocol === 'https:' ? 'wss' : 'ws'}://${location.host}/room/${this.code}`); w.binaryType = 'arraybuffer'; this.ws = w;
    w.onmessage = (e) => {
      if (this.ws !== w) return;
      if (typeof e.data === 'string') {
        let m: { t?: string; id?: number; ids?: number[] }; try { m = JSON.parse(e.data); } catch { return; }
        if (m.t === 'hi') { this.id = m.id ?? 0; this.state = 'on'; this.tries = 0; this.riders.clear(); for (const i of m.ids ?? []) this.riders.set(i, new Track()); this.note = ''; }
        else if (m.t === 'in' && m.id) { this.riders.set(m.id, new Track()); this.note = `Rider ${m.id} joined`; }
        else if (m.t === 'bye' && m.id) { this.riders.delete(m.id); this.note = `Rider ${m.id} left`; }
        else if (m.t === 'full') { this.state = 'full'; this.code = ''; }
        this.changed();
      } else if (e.data.byteLength === PACKET + 1) { const id = new Uint8Array(e.data, 0, 1)[0], p = decode(e.data, 1); if (p) this.riders.get(id)?.push(p, performance.now() / 1000); }
    };
    w.onclose = () => { if (this.ws !== w) return; this.ws = null; this.riders.clear(); if (!this.code) { this.changed(); return; } this.state = 'lost'; this.changed(); this.timer = window.setTimeout(() => this.open(), Math.min(15000, 800 * 2 ** this.tries++)); };
  }
  send(r: Rider) {
    const now = performance.now();
    if (!this.riders.size || this.ws?.readyState !== 1 || now - this.last < 1000 / HZ || this.ws.bufferedAmount > 400) return;   // a clogged line: skip, never queue
    this.last = now; this.ws.send(encode(r, now));
  }
}
