// Fixed-step accumulator: deterministic physics at 60 Hz, rendering at display rate.
export const STEP = 1 / 60;
const MAX_FRAME = 0.25; // clamp after tab switches

export function createLoop(step: (dt: number) => void, render: (alpha: number) => void) {
  let acc = 0;
  let last = performance.now();
  return () => {
    const now = performance.now();
    acc += Math.min((now - last) / 1000, MAX_FRAME);
    last = now;
    while (acc >= STEP) { step(STEP); acc -= STEP; }
    render(acc / STEP);
  };
}
