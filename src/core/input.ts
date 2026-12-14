// Keyboard, gamepad and touch to two analog axes (pitch, roll) and a flare button.
// Touch: drag anywhere on the left 65% of the screen like a floating stick; hold the right 35% to flare.
export interface Controls { pitch: number; roll: number; flare: boolean }

export function createInput() {
  const keys = new Set<string>();
  addEventListener('keydown', (e) => keys.add(e.code));
  addEventListener('keyup', (e) => keys.delete(e.code));

  let stickId = -1, sx = 0, sy = 0, tx = 0, ty = 0;
  const flareIds = new Set<number>();
  const R = 70; // px of drag for full deflection
  addEventListener('pointerdown', (e) => {
    if ((e.target as HTMLElement).closest?.('button')) return;
    if (e.pointerType === 'mouse') return;
    if (e.clientX > innerWidth * 0.65) { flareIds.add(e.pointerId); return; }
    if (stickId < 0) { stickId = e.pointerId; sx = tx = e.clientX; sy = ty = e.clientY; }
  });
  addEventListener('pointermove', (e) => { if (e.pointerId === stickId) { tx = e.clientX; ty = e.clientY; } });
  const up = (e: PointerEvent) => {
    flareIds.delete(e.pointerId);
    if (e.pointerId === stickId) stickId = -1;
  };
  addEventListener('pointerup', up);
  addEventListener('pointercancel', up);

  return (): Controls => {
    let pitch = (keys.has('KeyS') || keys.has('ArrowDown') ? 1 : 0) - (keys.has('KeyW') || keys.has('ArrowUp') ? 1 : 0);
    let roll = (keys.has('KeyD') || keys.has('ArrowRight') ? 1 : 0) - (keys.has('KeyA') || keys.has('ArrowLeft') ? 1 : 0);
    let flare = keys.has('Space') || flareIds.size > 0;
    if (stickId >= 0) {
      roll = Math.max(-1, Math.min(1, (tx - sx) / R));
      pitch = Math.max(-1, Math.min(1, (ty - sy) / R)); // drag up = nose up (pitch negative = up, as with W)
    }
    const pad = navigator.getGamepads?.()[0];
    if (pad) {
      if (Math.abs(pad.axes[1]) > 0.12) pitch = pad.axes[1];
      if (Math.abs(pad.axes[0]) > 0.12) roll = pad.axes[0];
      flare = flare || !!pad.buttons[0]?.pressed;
    }
    return { pitch, roll, flare };
  };
}
