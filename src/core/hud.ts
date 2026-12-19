// Debug HUD plus the memory soak. The soak allocates and touches 64 MB chunks every 2 s and writes the running total
// to localStorage BEFORE each step, so after a WebContent kill the next load reports where the last run died.
// That number is the iOS webview ceiling we are measuring (see docs/SHIP-PATH.md).
const KEY = 'descent.soak';
const CHUNK_MB = 64;

export function createHud(info: () => string) {
  const el = document.createElement('div');
  el.style.cssText = 'position:fixed;left:8px;top:8px;right:8px;font:12px/1.4 ui-monospace,Menlo,monospace;color:#f4efe0;' +
    'text-shadow:0 1px 2px #000;pointer-events:none;white-space:pre-wrap;z-index:2';
  document.body.appendChild(el);
  if (!/debug|soak/.test(location.hash)) el.style.opacity = '0';   // the fps/state line shows with #debug

  const btn = document.createElement('button');
  btn.style.cssText = 'position:fixed;right:8px;top:calc(8px + env(safe-area-inset-top));z-index:3;font:13px system-ui;' +
    'padding:10px 14px;border-radius:10px;border:1px solid #f4efe055;background:#0b0f0dcc;color:#f4efe0';
  document.body.appendChild(btn);
  if (!/soak/.test(location.hash)) btn.style.display = 'none';   // dev tool: #soak shows it (the top corners belong to the grab buttons)

  let prev = '';
  try { prev = localStorage.getItem(KEY) ?? ''; } catch { /* storage may be blocked */ }
  const [lastMb, lastState] = prev.split(':');
  const banner = lastMb && lastState === 'running'
    ? `Last soak run was killed or reloaded at about ${lastMb} MB.\n` : '';

  const chunks: Float32Array[] = [];
  let timer = 0;
  const mb = () => chunks.length * CHUNK_MB;
  const save = (s: string) => { try { localStorage.setItem(KEY, `${mb()}:${s}`); } catch { /* ignore */ } };
  const label = () => { btn.textContent = timer ? `Soak running: ${mb()} MB (tap to stop)` : `Start memory soak (${mb()} MB held)`; };
  label();

  function grow() {
    save('running'); // write first: if the next line kills us, the total survives
    const a = new Float32Array((CHUNK_MB * 1024 * 1024) / 4);
    for (let i = 0; i < a.length; i += 1024) a[i] = i; // touch pages so they are really resident
    chunks.push(a);
    save('running');
    label();
  }
  btn.addEventListener('click', () => {
    if (timer) { clearInterval(timer); timer = 0; save('stopped'); } else { grow(); timer = window.setInterval(grow, 2000); }
    label();
  });

  let fpsAcc = 0, fpsN = 0, fps = 0, last = performance.now();
  return () => {
    const n = performance.now();
    fpsAcc += n - last; last = n; fpsN++;
    if (fpsAcc > 500) { fps = Math.round((fpsN * 1000) / fpsAcc); fpsAcc = 0; fpsN = 0; }
    const heap = (performance as unknown as { memory?: { usedJSHeapSize: number } }).memory;
    el.textContent = `${banner}${fps} fps  ${info()}  soak ${mb()} MB` +
      (heap ? `  heap ${Math.round(heap.usedJSHeapSize / 1048576)} MB` : '');
  };
}
