// Keyboard, gamepad and on-screen touch controls to two analog axes (pitch, roll) and a flare/hop button.
// Touch: a fixed stick at bottom left (drag up = nose up, left/right = steer), a big button at bottom right
// (tap = hop from the surface, hold = flare in the air). Controls are shown only on touch devices.
export interface Controls { pitch: number; roll: number; flare: boolean }

const SIZE = 150, KNOB = 64, R = 48; // px

export function createInput() {
  const keys = new Set<string>();
  addEventListener('keydown', (e) => keys.add(e.code));
  addEventListener('keyup', (e) => keys.delete(e.code));

  let sx = 0, sy = 0;           // stick deflection -1..1 (y: up is negative)
  let flareHeld = false;

  const touch = matchMedia('(pointer: coarse)').matches || 'ontouchstart' in window;
  if (touch) {
    const css = (el: HTMLElement, s: string) => { el.style.cssText = s; return el; };
    const pad = 'calc(22px + env(safe-area-inset-bottom))', side = 'calc(22px + env(safe-area-inset-left))';
    const base = css(document.createElement('div'),
      `position:fixed;left:${side};bottom:${pad};width:${SIZE}px;height:${SIZE}px;border-radius:50%;` +
      'background:rgba(244,239,224,0.12);border:2px solid rgba(244,239,224,0.35);touch-action:none;z-index:3');
    const knob = css(document.createElement('div'),
      `position:absolute;left:${(SIZE - KNOB) / 2}px;top:${(SIZE - KNOB) / 2}px;width:${KNOB}px;height:${KNOB}px;border-radius:50%;` +
      'background:rgba(244,239,224,0.55);pointer-events:none');
    base.appendChild(knob);
    document.body.appendChild(base);

    let stickId = -1;
    const move = (e: PointerEvent) => {
      const r = base.getBoundingClientRect();
      let dx = e.clientX - (r.left + r.width / 2), dy = e.clientY - (r.top + r.height / 2);
      const m = Math.hypot(dx, dy);
      if (m > R) { dx = (dx / m) * R; dy = (dy / m) * R; }
      sx = dx / R; sy = dy / R;
      knob.style.transform = `translate(${dx}px,${dy}px)`;
    };
    const release = () => { stickId = -1; sx = sy = 0; knob.style.transform = ''; };
    base.addEventListener('pointerdown', (e) => { stickId = e.pointerId; base.setPointerCapture(e.pointerId); move(e); e.preventDefault(); });
    base.addEventListener('pointermove', (e) => { if (e.pointerId === stickId) move(e); });
    base.addEventListener('pointerup', release);
    base.addEventListener('pointercancel', release);

    const btn = css(document.createElement('div'),
      `position:fixed;right:calc(22px + env(safe-area-inset-right));bottom:${pad};width:${SIZE - 20}px;height:${SIZE - 20}px;border-radius:50%;` +
      'background:rgba(244,239,224,0.12);border:2px solid rgba(244,239,224,0.35);touch-action:none;z-index:3;' +
      'display:flex;align-items:center;justify-content:center;font:600 13px system-ui;letter-spacing:.08em;color:rgba(244,239,224,0.8);' +
      '-webkit-user-select:none;user-select:none');
    btn.textContent = 'HOP · HOLD WINGS';
    document.body.appendChild(btn);
    const on = (e: PointerEvent) => { flareHeld = true; btn.setPointerCapture(e.pointerId); btn.style.background = 'rgba(244,239,224,0.35)'; e.preventDefault(); };
    const off = () => { flareHeld = false; btn.style.background = 'rgba(244,239,224,0.12)'; };
    btn.addEventListener('pointerdown', on);
    btn.addEventListener('pointerup', off);
    btn.addEventListener('pointercancel', off);
  }

  return (): Controls => {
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
    return { pitch, roll, flare };
  };
}
