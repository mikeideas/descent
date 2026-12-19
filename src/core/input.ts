// Keyboard, gamepad and on-screen touch controls to two analog axes (pitch, roll) and a flare/hop button.
// Touch: a floating stick anywhere in the left half (appears under the thumb) (drag up = nose up, left/right = steer), a big button at bottom right
// (tap = hop from the surface, hold = flare in the air). Controls are shown only on touch devices.
export interface Controls {
  pitch: number; roll: number; flare: boolean; space: boolean; shift: boolean; interact: boolean; boost: boolean; flareDouble: boolean;
  /** The two foot sticks (y down positive). Left = left foot, right = right foot. Touch: floating sticks in each half; keys: WASD and IJKL; pad: both sticks. */
  left: { x: number; y: number }; right: { x: number; y: number };
  /** A quick tap on the right stick (no drag): an easy ollie. */
  tapHop: boolean;
  /** Hand grabs (touch: the top-corner GRAB buttons; keys U / O; pad LB / RB) and the trigger turn (pad RT - LT; keys Q / R). */
  grabL: boolean; grabR: boolean; turn: number;
}

import { settings, onSettings } from './settings';

const SIZE = 150, KNOB = 64, R = 48; // px

export function createInput() {
  const keys = new Set<string>();
  let interactP = false, interactLabel: HTMLElement | null = null, boostP = false;
  addEventListener('keydown', (e) => { keys.add(e.code); if (e.code === 'KeyE' && !e.repeat) interactP = true; if (e.code === 'KeyB' && !e.repeat) boostP = true; });
  addEventListener('keyup', (e) => keys.delete(e.code));

  let sx = 0, sy = 0;           // left stick deflection -1..1 (y: down positive)
  let rx = 0, ry = 0, tapHopP = false, tapDoubleP = false, lastTapR = 0;   // right stick
  let flareHeld = false, grabLHeld = false, grabRHeld = false, padHeld = 0, padTurn = 0, tiltTurn = 0;
  let stickRead = () => {};

  const touch = matchMedia('(pointer: coarse)').matches || 'ontouchstart' in window;
  if (touch) {
    // Skater XL style layout: two thumb sticks resting low in the bottom corners (left = left foot, right = right foot),
    // a grab button in each top corner (left hand / right hand), BOOST next to the right grab, OFF BOARD next to the left grab.
    // A stick follows the thumb wherever it lands in its half (so a pull never starts off-centre), then returns to its low home.
    const css = (el: HTMLElement, st: string) => { el.style.cssText = st; return el; };
    const mkStick = (side: 'left' | 'right') => {
      const ring = css(document.createElement('div'),
        `position:fixed;width:${SIZE}px;height:${SIZE}px;border-radius:50%;pointer-events:none;z-index:3;` +
        'background:rgba(244,239,224,0.10);border:2px solid rgba(244,239,224,0.32);transition:opacity .2s');
      const knob = css(document.createElement('div'),
        `position:absolute;left:${(SIZE - KNOB) / 2}px;top:${(SIZE - KNOB) / 2}px;width:${KNOB}px;height:${KNOB}px;border-radius:50%;` +
        'background:rgba(244,239,224,0.5);pointer-events:none');
      ring.appendChild(knob);
      const zone = css(document.createElement('div'),
        `position:fixed;${side}:0;top:0;width:50vw;height:100vh;touch-action:none;z-index:2;-webkit-user-select:none;user-select:none`);
      document.body.append(zone, ring);
      const home = () => {
        const x = side === 'left' ? 28 : innerWidth - 28 - SIZE, y = innerHeight - 28 - SIZE;
        ring.style.left = `calc(${x}px ${side === 'left' ? '+ env(safe-area-inset-left)' : '- env(safe-area-inset-right)'})`;
        ring.style.top = `calc(${y}px - env(safe-area-inset-bottom))`; ring.style.opacity = '0.75';
      };
      home(); addEventListener('resize', home);
      const st = { x: 0, y: 0, id: -1, ox: 0, oy: 0, down: 0, max: 0 };
      const mv = (e: PointerEvent) => {
        let dx = e.clientX - st.ox, dy = e.clientY - st.oy; const m = Math.hypot(dx, dy); st.max = Math.max(st.max, m);
        if (m > R) { dx = dx / m * R; dy = dy / m * R; }
        st.x = dx / R; st.y = dy / R; knob.style.transform = `translate(${dx}px,${dy}px)`;
      };
      zone.addEventListener('pointerdown', (e) => {
        if (st.id !== -1) return; st.id = e.pointerId; zone.setPointerCapture(e.pointerId);
        st.ox = e.clientX; st.oy = e.clientY; st.down = performance.now(); st.max = 0;
        ring.style.left = `${st.ox - SIZE / 2}px`; ring.style.top = `${st.oy - SIZE / 2}px`; ring.style.opacity = '1'; mv(e); e.preventDefault();
      });
      zone.addEventListener('pointermove', (e) => { if (e.pointerId === st.id) mv(e); });
      const up = (e: PointerEvent) => {
        if (e.pointerId !== st.id) return; st.id = -1;
        const tap = performance.now() - st.down < 220 && st.max < 14;
        st.x = st.y = 0; knob.style.transform = ''; home();
        if (tap) { const now = performance.now(); if (now - lastTapR < 350) { tapDoubleP = true; lastTapR = 0; } else { tapHopP = true; lastTapR = now; } }
      };
      zone.addEventListener('pointerup', up); zone.addEventListener('pointercancel', up);
      return st;
    };
    const L = mkStick('left'), Rr = mkStick('right');
    stickRead = () => { sx = L.x; sy = L.y; rx = Rr.x; ry = Rr.y; };
    const btn = (label: string, pos: string, size: number, tint: string, onDown: () => void, onUp?: () => void) => {
      const b = css(document.createElement('div'),
        `position:fixed;${pos};width:${size}px;height:${size}px;border-radius:50%;background:rgba(${tint},0.16);border:2px solid rgba(${tint},0.5);` +
        'touch-action:none;z-index:4;display:flex;align-items:center;justify-content:center;text-align:center;' +
        `font:700 ${size > 70 ? 12 : 10}px system-ui;letter-spacing:.08em;color:rgba(${tint},0.95);-webkit-user-select:none;user-select:none`);
      b.textContent = label; document.body.appendChild(b);
      b.addEventListener('pointerdown', (e) => { b.setPointerCapture(e.pointerId); b.style.background = `rgba(${tint},0.42)`; onDown(); e.preventDefault(); e.stopPropagation(); });
      const off = () => { b.style.background = `rgba(${tint},0.16)`; onUp?.(); };
      b.addEventListener('pointerup', off); b.addEventListener('pointercancel', off);
      return b;
    };
    const top = 'calc(46px + env(safe-area-inset-top))';
    btn('GRAB', `left:calc(16px + env(safe-area-inset-left));top:${top}`, 78, '244,239,224', () => { grabLHeld = true; }, () => { grabLHeld = false; });
    btn('GRAB', `right:calc(16px + env(safe-area-inset-right));top:${top}`, 78, '244,239,224', () => { grabRHeld = true; }, () => { grabRHeld = false; });
    btn('BOOST', `right:calc(104px + env(safe-area-inset-right));top:calc(56px + env(safe-area-inset-top))`, 58, '255,214,140', () => { boostP = true; });
    interactLabel = btn('OFF BOARD', `left:calc(104px + env(safe-area-inset-left));top:calc(56px + env(safe-area-inset-top))`, 58, '244,239,224', () => { interactP = true; });
    interactLabel.style.fontSize = '9px';
    // Turning (a pad's triggers): two TURN pads between the sticks, or tilting the phone like a wheel (picked in the menu).
    const padL = btn('◀', 'left:calc(50% - 96px);bottom:calc(22px + env(safe-area-inset-bottom))', 84, '232,181,102', () => { padHeld = -1; }, () => { if (padHeld < 0) padHeld = 0; });
    const padR = btn('▶', 'left:calc(50% + 12px);bottom:calc(22px + env(safe-area-inset-bottom))', 84, '232,181,102', () => { padHeld = 1; }, () => { if (padHeld > 0) padHeld = 0; });
    padL.style.fontSize = padR.style.fontSize = '26px';
    const showPads = () => { const on = settings.steer === 'pads'; padL.style.display = padR.style.display = on ? 'flex' : 'none'; if (!on) padHeld = 0; };
    showPads(); onSettings(showPads);
    addEventListener('deviceorientation', (e) => {
      // Landscape: the wheel tilt is the device's beta (portrait front-back axis); its sign flips with the side the phone is turned to.
      const ang = (screen.orientation?.angle ?? (window as unknown as { orientation?: number }).orientation ?? 0) as number;
      const a = ang === 90 ? (e.beta ?? 0) : ang === 270 || ang === -90 ? -(e.beta ?? 0) : (e.gamma ?? 0);
      const dz = 4, full = 24, m = Math.max(0, Math.abs(a) - dz) / (full - dz);
      tiltTurn = Math.sign(a) * Math.min(1, m);
    });
  }

  const touchTurn = () => {
    if (!touch) return 0;
    if (settings.steer === 'tilt') return tiltTurn;
    padTurn += Math.max(-0.12, Math.min(0.12, padHeld - padTurn));   // ramps to full in about 8 steps, like a trigger squeezed
    return padTurn;
  };
  const read = (): Controls => {
    stickRead();
    // Keys ramp to full over ~3 steps (about 50 ms) so a key press reads as a flick with a real speed, not an instant jump.
    const ramp = (cur: number, want: number) => cur + Math.max(-0.34, Math.min(0.34, want - cur));
    kb.ly = ramp(kb.ly, (keys.has('KeyS') || keys.has('ArrowDown') ? 1 : 0) - (keys.has('KeyW') || keys.has('ArrowUp') ? 1 : 0));
    kb.lx = ramp(kb.lx, (keys.has('KeyD') || keys.has('ArrowRight') ? 1 : 0) - (keys.has('KeyA') || keys.has('ArrowLeft') ? 1 : 0));
    kb.ry = ramp(kb.ry, (keys.has('KeyK') ? 1 : 0) - (keys.has('KeyI') ? 1 : 0));
    kb.rx = ramp(kb.rx, (keys.has('KeyL') ? 1 : 0) - (keys.has('KeyJ') ? 1 : 0));
    let pitch = kb.ly, roll = kb.lx;
    let flare = keys.has('Space') || keys.has('ShiftLeft') || keys.has('ShiftRight') || flareHeld;
    if (Math.abs(sx) > 0.08 || Math.abs(sy) > 0.08) { roll = sx; pitch = sy; }
    const gp = navigator.getGamepads?.()[0];
    if (gp) {
      if (Math.abs(gp.axes[1]) > 0.12) pitch = gp.axes[1];
      if (Math.abs(gp.axes[0]) > 0.12) roll = gp.axes[0];
      flare = flare || !!gp.buttons[0]?.pressed;
    }
    const interact = interactP || !!gp?.buttons[2]?.pressed && !wasPad; wasPad = !!gp?.buttons[2]?.pressed; interactP = false;
    // double tap of the fly control (button, right half, Space, pad A) within 0.35 s
    let flareDouble = false;
    if (flare && !prevFlare) { const now = performance.now(); if (now - lastRise < 350) { flareDouble = true; lastRise = 0; } else lastRise = now; }
    prevFlare = flare;
    // foot sticks
    const left = { x: roll, y: pitch };
    const right = { x: kb.rx, y: kb.ry };
    if (Math.abs(rx) > 0.08 || Math.abs(ry) > 0.08) { right.x = rx; right.y = ry; }
    if (gp && (Math.abs(gp.axes[2] ?? 0) > 0.12 || Math.abs(gp.axes[3] ?? 0) > 0.12)) { right.x = gp.axes[2]; right.y = gp.axes[3]; }
    const tapHop = tapHopP; tapHopP = false;
    if (tapDoubleP) { flareDouble = true; tapDoubleP = false; }
    const boost = boostP || !!gp?.buttons[1]?.pressed && !wasPadB; wasPadB = !!gp?.buttons[1]?.pressed; boostP = false;
    return { pitch, roll, flare, space: keys.has('Space') || flareHeld || !!gp?.buttons[0]?.pressed, shift: keys.has('ShiftLeft') || keys.has('ShiftRight') || (!!gp && Math.hypot(gp.axes[0], gp.axes[1]) > 0.85), interact, boost, flareDouble, left, right, tapHop,
      grabL: grabLHeld || keys.has('KeyU') || !!gp?.buttons[4]?.pressed, grabR: grabRHeld || keys.has('KeyO') || !!gp?.buttons[5]?.pressed,
      turn: Math.max(-1, Math.min(1, (gp ? (gp.buttons[7]?.value ?? 0) - (gp.buttons[6]?.value ?? 0) : 0) + (keys.has('KeyR') ? 1 : 0) - (keys.has('KeyQ') ? 1 : 0) + touchTurn())) };
  };
  let wasPad = false, wasPadB = false, prevFlare = false, lastRise = 0;
  const kb = { lx: 0, ly: 0, rx: 0, ry: 0 };
  return Object.assign(read, { setLabel(t: string) { if (interactLabel && interactLabel.textContent !== t) interactLabel.textContent = t; } });
}
