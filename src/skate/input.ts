// Controls -> SkateInput, mapped like Skater XL's pad layout (docs/SKATE-PHYSICS.md, v0.19 control map).
// Pad: sticks = feet, LT/RT turn and spin, A right-foot push, X left-foot push, B brake, LB/RB grabs, Y camera view,
// D-pad left/right camera shoulder, D-pad down set the respawn pin, D-pad up respawn, Back swap stance (and respawn), Start menu.
// Keys: WASD + IJKL feet, Q/E turn, Space push, Shift left-foot push, X brake, U/O grabs, V view, [ ] shoulder, P pin, Backspace respawn.
// Two foot sticks (touch: one floating stick in each half of the screen; pad: both sticks; keys: WASD + IJKL),
// turn (pad LT / RT, keys Q / E), push (touch PUSH, pad A, Space), brake (touch BRAKE, pad B, X), grabs (touch GRAB, pad LB / RB, U / O).
import type { SkateInput } from './sim';

const SIZE = 140, KNOB = 60, R = 46; // px: ring, knob, full deflection

/** Which way each foot points on its stick, as you see your own feet looking down with the board's nose up the screen: goofy you
 *  face left, so the toes point left; regular you face right. The back foot sits nearly straight across the board, the front foot
 *  opens a little toward the nose. Degrees clockwise from toes-up. */
export const footAngle = (side: 'left' | 'right', goofy: boolean) => (goofy ? -1 : 1) * ((side === 'right') === goofy ? 65 : 85);

// a bare foot from above, drawn as a RIGHT foot: big toe and arch on its left (the inside). The left foot is its mirror image, so
// the two big toes are always on the sides that face each other. The letter stays upright however the foot is turned.
const FOOT = (side: 'left' | 'right', deg: number) => `url("data:image/svg+xml,${encodeURIComponent(`<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 64 64'><g transform='rotate(${deg} 32 32)'><g fill='#fff' fill-opacity='.94'${side === 'left' ? " transform='translate(64,0) scale(-1,1)'" : ''}><path d='M15 25C15 20 20 19 26 18C34 16.5 46 21 47.5 29C48.5 36 43 42 41 50C40 57 36 61 31 61C25 61 22 57 22.5 51C23 44 25 41 22 36C19.5 32 15 30 15 25Z'/><ellipse cx='19.5' cy='10.5' rx='5.6' ry='7'/><ellipse cx='28.8' cy='8.8' rx='3.3' ry='4.6'/><ellipse cx='35.6' cy='10.6' rx='3' ry='4.1'/><ellipse cx='41.6' cy='14.2' rx='2.7' ry='3.6'/><ellipse cx='46.4' cy='19' rx='2.4' ry='3'/></g></g><text x='32' y='37' text-anchor='middle' font-family='system-ui,sans-serif' font-weight='900' font-size='14' fill='#14303a'>${side === 'left' ? 'L' : 'R'}</text></svg>`)}")`;

export function createSkateInput(labels: { push?: string; brake?: string; shoulder?: boolean; feet?: boolean; reset?: boolean; view?: boolean } = {}) {
  const keys = new Set<string>();
  addEventListener('keydown', (e) => { keys.add(e.code); if (['Space', 'ArrowUp', 'ArrowDown'].includes(e.code)) e.preventDefault(); });
  addEventListener('keyup', (e) => keys.delete(e.code));
  addEventListener('blur', () => keys.clear());
  const touch = matchMedia('(pointer: coarse)').matches || 'ontouchstart' in window;
  let L = { x: 0, y: 0 }, Rr = { x: 0, y: 0 };
  const edges = { view: false, shoulder: 0, pin: false, respawn: false, swap: false };
  addEventListener('keydown', (e) => { if (e.repeat) return;
    if (e.code === 'KeyV') edges.view = true; if (e.code === 'BracketLeft') edges.shoulder = -1; if (e.code === 'BracketRight') edges.shoulder = 1;
    if (e.code === 'KeyP') edges.pin = true; if (e.code === 'Backspace') edges.respawn = true; });
  let padPrev: boolean[] = [];
  let pushHeld = false, brakeHeld = false, grabLHeld = false, grabRHeld = false;
  let pushBtn: HTMLElement | null = null, brakeBtn: HTMLElement | null = null;

  const paintFeet: ((goofy: boolean) => void)[] = [];
  /** Turn the foot icons to the rider's stance. */
  const setStance = (goofy: boolean) => { for (const f of paintFeet) f(goofy); };

  if (touch) {
    const css = (el: HTMLElement, st: string) => { el.style.cssText = st; return el; };
    const mkStick = (side: 'left' | 'right') => {
      const ring = css(document.createElement('div'),
        `position:fixed;width:${SIZE}px;height:${SIZE}px;border-radius:50%;pointer-events:none;z-index:3;` +
        'background:rgba(20,22,26,0.10);border:2px solid rgba(20,22,26,0.35)');
      const knob = css(document.createElement('div'),
        `position:absolute;left:${(SIZE - KNOB) / 2}px;top:${(SIZE - KNOB) / 2}px;width:${KNOB}px;height:${KNOB}px;border-radius:50%;` +
        'background:rgba(20,22,26,0.45);pointer-events:none');
      if (labels.feet) {   // each stick is a foot: the knob is that foot's print (left stick = left foot)
        const paint = (goofy: boolean) => { knob.style.background = `${FOOT(side, footAngle(side, goofy))} center / 96% no-repeat, rgba(20,22,26,0.5)`; };
        paint(false); paintFeet.push(paint);
        knob.style.boxShadow = 'inset 0 0 0 2px rgba(255,255,255,0.5)';
      }
      ring.appendChild(knob);
      const zone = css(document.createElement('div'),
        `position:fixed;${side}:0;top:0;width:50vw;height:100vh;touch-action:none;z-index:2;-webkit-user-select:none;user-select:none`);
      document.body.append(zone, ring);
      const home = () => {
        const x = side === 'left' ? 34 : innerWidth - 34 - SIZE, y = innerHeight - 30 - SIZE;
        ring.style.left = `${x}px`; ring.style.top = `${y}px`; ring.style.opacity = '0.7';
      };
      home(); addEventListener('resize', home);
      const st = { x: 0, y: 0, id: -1, ox: 0, oy: 0 };
      const FOLLOW = R * 1.3;   // past this the stick's centre slides after the thumb, so it never falls behind
      const mv = (e: PointerEvent) => {
        let dx = e.clientX - st.ox, dy = e.clientY - st.oy; let m = Math.hypot(dx, dy);
        if (m > FOLLOW) {   // the thumb ran off the ring: drag the ring along under it
          st.ox += dx / m * (m - FOLLOW); st.oy += dy / m * (m - FOLLOW);
          ring.style.left = `${st.ox - SIZE / 2}px`; ring.style.top = `${st.oy - SIZE / 2}px`;
          dx = e.clientX - st.ox; dy = e.clientY - st.oy; m = FOLLOW;
        }
        if (m > R) { dx = dx / m * R; dy = dy / m * R; }
        st.x = dx / R; st.y = dy / R; knob.style.transform = `translate(${dx}px,${dy}px)`;
      };
      const release = () => { st.id = -1; st.x = st.y = 0; knob.style.transform = ''; home(); };
      zone.addEventListener('pointerdown', (e) => {
        // one thumb per stick: a new touch on this side always takes the stick, even if the phone never told us the
        // last thumb lifted (iOS can drop that), so the stick can never get stuck holding a finger that is gone
        if (st.id !== -1 && st.id !== e.pointerId) { try { zone.releasePointerCapture(st.id); } catch { /* already gone */ } }
        st.id = e.pointerId; try { zone.setPointerCapture(e.pointerId); } catch { /* synthetic */ }
        st.ox = e.clientX; st.oy = e.clientY;   // the stick centres under the thumb wherever it lands
        ring.style.left = `${st.ox - SIZE / 2}px`; ring.style.top = `${st.oy - SIZE / 2}px`; ring.style.opacity = '1'; mv(e); e.preventDefault();
      });
      zone.addEventListener('pointermove', (e) => { if (e.pointerId === st.id) mv(e); });
      const up = (e: PointerEvent) => { if (e.pointerId === st.id) release(); };
      zone.addEventListener('pointerup', up); zone.addEventListener('pointercancel', up); zone.addEventListener('lostpointercapture', up);
      addEventListener('blur', release); document.addEventListener('visibilitychange', release);
      return st;
    };
    const sl = mkStick('left'), sr = mkStick('right');
    L = sl; Rr = sr;
    const btn = (label: string, pos: string, w: number, h: number, onDown: () => void, onUp: () => void): HTMLElement => {
      const b = css(document.createElement('div'),
        `position:fixed;${pos};width:${w}px;height:${h}px;border-radius:${h / 2}px;background:rgba(20,22,26,0.14);border:2px solid rgba(20,22,26,0.45);` +
        'touch-action:none;z-index:4;display:flex;align-items:center;justify-content:center;' +
        'font:800 12px system-ui;letter-spacing:.1em;color:rgba(20,22,26,0.85);-webkit-user-select:none;user-select:none');
      b.textContent = label; document.body.appendChild(b);
      b.addEventListener('pointerdown', (e) => { b.setPointerCapture(e.pointerId); b.style.background = 'rgba(20,22,26,0.4)'; onDown(); e.preventDefault(); e.stopPropagation(); });
      const off = () => { b.style.background = 'rgba(20,22,26,0.14)'; onUp(); };
      b.addEventListener('pointerup', off); b.addEventListener('pointercancel', off);
      return b;
    };
    const top = 'calc(12px + env(safe-area-inset-top))';
    btn('GRAB', `left:calc(14px + env(safe-area-inset-left));top:${top}`, 84, 52, () => { grabLHeld = true; }, () => { grabLHeld = false; });
    btn('GRAB', `right:calc(14px + env(safe-area-inset-right));top:${top}`, 84, 52, () => { grabRHeld = true; }, () => { grabRHeld = false; });
    // push and brake sit in the middle, low, between the thumbs: slide a thumb over without lifting the other off its stick
    pushBtn = btn(labels.push ?? 'PUSH', 'left:calc(50% - 96px);bottom:calc(18px + env(safe-area-inset-bottom))', 92, 56, () => { pushHeld = true; }, () => { pushHeld = false; });
    brakeBtn = btn(labels.brake ?? 'BRAKE', 'left:calc(50% + 4px);bottom:calc(18px + env(safe-area-inset-bottom))', 92, 56, () => { brakeHeld = true; }, () => { brakeHeld = false; });
    const small = (b: HTMLElement) => { b.style.fontSize = '10px'; b.style.letterSpacing = '.04em'; };
    if (labels.view !== false) small(btn('VIEW', 'left:max(calc(50% - 128px), calc(102px + env(safe-area-inset-left)));top:calc(34px + env(safe-area-inset-top))', 50, 34, () => { edges.view = true; }, () => {}));
    if (labels.shoulder !== false) btn('◀▶', 'left:calc(50% + 58px);top:calc(34px + env(safe-area-inset-top))', 70, 34, () => { edges.shoulder = 2; }, () => {});
    if (labels.reset) small(btn('RESET', 'right:max(calc(50% - 128px), calc(102px + env(safe-area-inset-right)));top:calc(34px + env(safe-area-inset-top))', 50, 34, () => { edges.respawn = true; }, () => {}));
  }

  // keys ramp to full over ~3 steps so a key press reads as a flick with a real speed
  const kb = { lx: 0, ly: 0, rx: 0, ry: 0 };
  const ramp = (cur: number, want: number) => cur + Math.max(-0.34, Math.min(0.34, want - cur));
  const k = (c: string) => keys.has(c) ? 1 : 0;
  const dz = (v: number) => Math.abs(v) < 0.12 ? 0 : v;

  const read = (): SkateInput => {
    kb.ly = ramp(kb.ly, k('KeyS') - k('KeyW')); kb.lx = ramp(kb.lx, k('KeyD') - k('KeyA'));
    kb.ry = ramp(kb.ry, k('KeyK') - k('KeyI')); kb.rx = ramp(kb.rx, k('KeyL') - k('KeyJ'));
    const left = { x: kb.lx, y: kb.ly }, right = { x: kb.rx, y: kb.ry };
    if (Math.abs(L.x) > 0.02 || Math.abs(L.y) > 0.02) { left.x = L.x; left.y = L.y; }
    if (Math.abs(Rr.x) > 0.02 || Math.abs(Rr.y) > 0.02) { right.x = Rr.x; right.y = Rr.y; }
    const gp = navigator.getGamepads?.().find((g) => g);
    let turn = k('KeyE') - k('KeyQ');
    let pushL = keys.has('ShiftLeft') || keys.has('ShiftRight');
    let push = pushHeld || keys.has('Space'), brake = brakeHeld || keys.has('KeyX');
    let gL = grabLHeld || keys.has('KeyU'), gR = grabRHeld || keys.has('KeyO');
    if (gp) {
      const a = gp.axes;
      if (Math.abs(a[0]) > 0.12 || Math.abs(a[1]) > 0.12) { left.x = dz(a[0]); left.y = dz(a[1]); }
      if (Math.abs(a[2] ?? 0) > 0.12 || Math.abs(a[3] ?? 0) > 0.12) { right.x = dz(a[2]); right.y = dz(a[3]); }
      turn += (gp.buttons[7]?.value ?? 0) - (gp.buttons[6]?.value ?? 0);
      push = push || !!gp.buttons[0]?.pressed; pushL = pushL || !!gp.buttons[2]?.pressed; brake = brake || !!gp.buttons[1]?.pressed;
      const b = gp.buttons.map((x) => !!x?.pressed), rise = (i: number) => b[i] && !padPrev[i];
      if (rise(3)) edges.view = true; if (rise(14)) edges.shoulder = -1; if (rise(15)) edges.shoulder = 1;
      if (rise(13)) edges.pin = true; if (rise(12)) edges.respawn = true; if (rise(8)) edges.swap = true;
      padPrev = b;
      gL = gL || !!gp.buttons[4]?.pressed; gR = gR || !!gp.buttons[5]?.pressed;
    }
    return { left, right, turn: Math.max(-1, Math.min(1, turn)), push, pushL, brake, grabL: gL, grabR: gR };
  };
  /** Button presses since the last call (camera view, shoulder, pin, respawn, stance swap). */
  const takeEdges = () => { const e = { ...edges }; edges.view = false; edges.shoulder = 0; edges.pin = false; edges.respawn = false; edges.swap = false; return e; };
  /** Relabel the middle buttons (the skim game: RUN / DROP on the beach, STALL on the board). */
  const setLabels = (push?: string, brake?: string) => {
    if (pushBtn && push !== undefined && pushBtn.textContent !== push) { pushBtn.textContent = push; pushBtn.style.visibility = push ? 'visible' : 'hidden'; }
    if (brakeBtn && brake !== undefined && brakeBtn.textContent !== brake) brakeBtn.textContent = brake;
  };
  /** Pulse the push button (the skim PUMP beat): k 0..1, 1 = the beat. On a keyboard / pad there is nothing to pulse. */
  const pulse = (k: number) => {
    if (!pushBtn) return;
    pushBtn.style.boxShadow = k > 0.01 ? `0 0 0 ${Math.round(3 + 9 * k)}px rgba(127,240,224,${(0.75 * k).toFixed(2)})` : '';
    pushBtn.style.transform = k > 0.01 ? `scale(${(1 + 0.08 * k).toFixed(3)})` : '';
  };
  return { read, touch, takeEdges, setLabels, pulse, setStance };
}
