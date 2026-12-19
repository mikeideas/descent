// Keyboard, gamepad and on-screen touch controls to two analog axes (pitch, roll) and a flare/hop button.
// Touch: a floating stick anywhere in the left half (appears under the thumb) (drag up = nose up, left/right = steer), a big button at bottom right
// (tap = hop from the surface, hold = flare in the air). Controls are shown only on touch devices.
export interface Controls { pitch: number; roll: number; flare: boolean; space: boolean; shift: boolean; interact: boolean; boost: boolean; flareDouble: boolean }

const SIZE = 150, KNOB = 64, R = 48; // px

export function createInput() {
  const keys = new Set<string>();
  let interactP = false, interactLabel: HTMLElement | null = null, boostP = false;
  addEventListener('keydown', (e) => { keys.add(e.code); if (e.code === 'KeyE' && !e.repeat) interactP = true; if (e.code === 'KeyB' && !e.repeat) boostP = true; });
  addEventListener('keyup', (e) => keys.delete(e.code));

  let sx = 0, sy = 0;           // stick deflection -1..1 (y: up is negative)
  let flareHeld = false;

  const touch = matchMedia('(pointer: coarse)').matches || 'ontouchstart' in window;
  if (touch) {
    const css = (el: HTMLElement, s: string) => { el.style.cssText = s; return el; };
    const pad = 'calc(22px + env(safe-area-inset-bottom))';
    // Floating stick (Sky style): the whole left half of the screen is the move zone. The stick appears where the thumb lands.
    const ring = css(document.createElement('div'),
      `position:fixed;left:0;top:0;width:${SIZE}px;height:${SIZE}px;border-radius:50%;display:none;` +
      'background:rgba(244,239,224,0.12);border:2px solid rgba(244,239,224,0.35);pointer-events:none;z-index:3');
    const knob = css(document.createElement('div'),
      `position:absolute;left:${(SIZE - KNOB) / 2}px;top:${(SIZE - KNOB) / 2}px;width:${KNOB}px;height:${KNOB}px;border-radius:50%;` +
      'background:rgba(244,239,224,0.55);pointer-events:none');
    ring.appendChild(knob);
    const zone = css(document.createElement('div'),
      'position:fixed;left:0;top:0;width:50vw;height:100vh;touch-action:none;z-index:2;-webkit-user-select:none;user-select:none');
    document.body.append(zone, ring);

    let stickId = -1, ox = 0, oy = 0, downT = 0, maxM = 0;
    const move = (e: PointerEvent) => {
      let dx = e.clientX - ox, dy = e.clientY - oy;
      const m = Math.hypot(dx, dy); maxM = Math.max(maxM, m);
      if (m > R) { dx = (dx / m) * R; dy = (dy / m) * R; }
      sx = dx / R; sy = dy / R;
      knob.style.transform = `translate(${dx}px,${dy}px)`;
    };
    const release = (e: PointerEvent) => {
      if (e.pointerId !== stickId) return;
      if (performance.now() - downT < 220 && maxM < 14) boostP = true;   // a quick tap on the stick (no drag) is a boost
      stickId = -1; sx = sy = 0; knob.style.transform = ''; ring.style.display = 'none';
    };
    zone.addEventListener('pointerdown', (e) => {
      if (stickId !== -1) return;
      stickId = e.pointerId; zone.setPointerCapture(e.pointerId);
      ox = e.clientX; oy = e.clientY; downT = performance.now(); maxM = 0;
      ring.style.left = `${ox - SIZE / 2}px`; ring.style.top = `${oy - SIZE / 2}px`; ring.style.display = 'block';
      move(e); e.preventDefault();
    });
    zone.addEventListener('pointermove', (e) => { if (e.pointerId === stickId) move(e); });
    zone.addEventListener('pointerup', release);
    zone.addEventListener('pointercancel', release);

    // The whole right half is the hop / fly control too (tap to hop, hold for wings, double tap for the squirrel suit);
    // the buttons sit on top of it.
    const rzone = css(document.createElement('div'),
      'position:fixed;right:0;top:0;width:50vw;height:100vh;touch-action:none;z-index:2;-webkit-user-select:none;user-select:none');
    document.body.appendChild(rzone);
    let rzId = -1;
    rzone.addEventListener('pointerdown', (e) => { if (rzId !== -1) return; rzId = e.pointerId; rzone.setPointerCapture(e.pointerId); flareHeld = true; e.preventDefault(); });
    const rzUp = (e: PointerEvent) => { if (e.pointerId !== rzId) return; rzId = -1; flareHeld = false; };
    rzone.addEventListener('pointerup', rzUp); rzone.addEventListener('pointercancel', rzUp);
    const btn = css(document.createElement('div'),
      `position:fixed;right:calc(22px + env(safe-area-inset-right));bottom:${pad};width:${SIZE - 20}px;height:${SIZE - 20}px;border-radius:50%;` +
      'background:rgba(244,239,224,0.12);border:2px solid rgba(244,239,224,0.35);touch-action:none;z-index:3;' +
      'display:flex;align-items:center;justify-content:center;font:600 13px system-ui;letter-spacing:.08em;color:rgba(244,239,224,0.8);' +
      '-webkit-user-select:none;user-select:none;text-align:center;padding:0 14px;box-sizing:border-box');
    btn.textContent = 'HOP · 2× SUIT';
    document.body.appendChild(btn);
    const ib = css(document.createElement('div'),
      `position:fixed;right:calc(30px + env(safe-area-inset-right));bottom:calc(${SIZE + 16}px + env(safe-area-inset-bottom));width:84px;height:44px;border-radius:22px;` +
      'background:rgba(244,239,224,0.12);border:2px solid rgba(244,239,224,0.35);touch-action:none;z-index:3;display:flex;align-items:center;justify-content:center;' +
      'font:600 11px system-ui;letter-spacing:.08em;color:rgba(244,239,224,0.85);-webkit-user-select:none;user-select:none');
    const bb = css(document.createElement('div'),
      `position:fixed;right:calc(${SIZE + 24}px + env(safe-area-inset-right));bottom:calc(30px + env(safe-area-inset-bottom));width:84px;height:84px;border-radius:50%;` +
      'background:rgba(255,206,120,0.18);border:2px solid rgba(255,214,140,0.6);touch-action:none;z-index:3;display:flex;align-items:center;justify-content:center;' +
      'font:700 12px system-ui;letter-spacing:.1em;color:rgba(255,228,180,0.95);-webkit-user-select:none;user-select:none');
    bb.textContent = 'BOOST'; document.body.appendChild(bb);
    bb.addEventListener('pointerdown', (e) => { boostP = true; bb.style.background = 'rgba(255,206,120,0.45)'; e.preventDefault(); e.stopPropagation(); });
    const bbOff = () => { bb.style.background = 'rgba(255,206,120,0.18)'; };
    bb.addEventListener('pointerup', bbOff); bb.addEventListener('pointercancel', bbOff);
    ib.textContent = 'GET OFF'; interactLabel = ib; document.body.appendChild(ib);
    ib.addEventListener('pointerdown', (e) => { interactP = true; e.preventDefault(); e.stopPropagation(); });
    const on = (e: PointerEvent) => { flareHeld = true; btn.setPointerCapture(e.pointerId); btn.style.background = 'rgba(244,239,224,0.35)'; e.preventDefault(); };
    const off = () => { flareHeld = false; btn.style.background = 'rgba(244,239,224,0.12)'; };
    btn.addEventListener('pointerdown', on);
    btn.addEventListener('pointerup', off);
    btn.addEventListener('pointercancel', off);
  }

  const read = (): Controls => {
    let pitch = (keys.has('KeyS') || keys.has('ArrowDown') ? 1 : 0) - (keys.has('KeyW') || keys.has('ArrowUp') ? 1 : 0);
    let roll = (keys.has('KeyD') || keys.has('ArrowRight') ? 1 : 0) - (keys.has('KeyA') || keys.has('ArrowLeft') ? 1 : 0);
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
    const boost = boostP || !!gp?.buttons[1]?.pressed && !wasPadB; wasPadB = !!gp?.buttons[1]?.pressed; boostP = false;
    return { pitch, roll, flare, space: keys.has('Space') || flareHeld || !!gp?.buttons[0]?.pressed, shift: keys.has('ShiftLeft') || keys.has('ShiftRight') || (!!gp && Math.hypot(gp.axes[0], gp.axes[1]) > 0.85), interact, boost, flareDouble };
  };
  let wasPad = false, wasPadB = false, prevFlare = false, lastRise = 0;
  return Object.assign(read, { setLabel(t: string) { if (interactLabel && interactLabel.textContent !== t) interactLabel.textContent = t; } });
}
