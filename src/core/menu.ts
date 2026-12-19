// The pause menu: stance (Regular / Goofy) and, on touch screens, steering (Tilt / Turn pads), plus the controls at a glance.
// Opens from the MENU button (top centre), Esc or M on a keyboard, Start on a pad.
import { settings, saveSettings, onSettings } from './settings';

export function createMenu(touch: boolean) {
  const css = (el: HTMLElement, st: string) => { el.style.cssText = st; return el; };
  const btn = css(document.createElement('div'),
    'position:fixed;left:calc(50% + 64px);top:calc(10px + env(safe-area-inset-top));padding:7px 12px;border-radius:14px;z-index:6;' +
    'background:rgba(20,16,12,0.35);border:1.5px solid rgba(244,239,224,0.45);color:rgba(244,239,224,0.95);' +
    'font:700 11px system-ui;letter-spacing:.1em;cursor:pointer;touch-action:none;-webkit-user-select:none;user-select:none');
  btn.textContent = 'MENU';
  const panel = css(document.createElement('div'),
    'position:fixed;inset:0;display:none;align-items:center;justify-content:center;z-index:7;background:rgba(10,8,6,0.62);' +
    'font:500 14px system-ui;color:#f4efe0;touch-action:none');
  const card = css(document.createElement('div'),
    'width:min(440px,88vw);max-height:86vh;overflow:auto;padding:22px 22px 18px;border-radius:18px;background:rgba(32,26,20,0.94);' +
    'border:1px solid rgba(244,239,224,0.25)');
  panel.appendChild(card); document.body.append(btn, panel);

  const row = (label: string, opts: Array<[string, () => boolean, () => void]>) => {
    const r = css(document.createElement('div'), 'margin:0 0 16px');
    const l = css(document.createElement('div'), 'font:700 11px system-ui;letter-spacing:.12em;opacity:.7;margin-bottom:8px'); l.textContent = label;
    const g = css(document.createElement('div'), 'display:flex;gap:8px');
    const bs = opts.map(([t, on, go]) => {
      const b = css(document.createElement('button'),
        'flex:1;padding:12px 0;border-radius:12px;font:700 14px system-ui;cursor:pointer;border:1.5px solid rgba(244,239,224,0.4)');
      b.textContent = t; b.onclick = () => { go(); paint(); }; g.appendChild(b); return [b, on] as const;
    });
    const paint = () => { for (const [b, on] of bs) { b.style.background = on() ? '#f4efe0' : 'transparent'; b.style.color = on() ? '#1f1a14' : '#f4efe0'; } };
    paint(); r.append(l, g); card.appendChild(r); return paint;
  };
  const title = css(document.createElement('div'), 'font:800 18px system-ui;margin-bottom:16px'); title.textContent = 'Settings';
  card.appendChild(title);
  row('STANCE', [['Regular', () => !settings.goofy, () => saveSettings({ goofy: false })], ['Goofy', () => settings.goofy, () => saveSettings({ goofy: true })]]);
  row('WHERE', [['Flat ground', () => settings.world === 'flat', () => { if (settings.world !== 'flat') { saveSettings({ world: 'flat' }); location.reload(); } }],
    ['Mountain', () => settings.world === 'mountain', () => { if (settings.world !== 'mountain') { saveSettings({ world: 'mountain' }); location.reload(); } }]]);
  if (touch) row('STEERING', [['Both sticks', () => settings.steer === 'sticks', () => saveSettings({ steer: 'sticks' })], ['+ Tilt phone', () => settings.steer === 'tilt', () => {
    saveSettings({ steer: 'tilt' });
    const DOE = (window as unknown as { DeviceOrientationEvent?: { requestPermission?: () => Promise<string> } }).DeviceOrientationEvent;
    DOE?.requestPermission?.().catch(() => saveSettings({ steer: 'sticks' }));   // iOS asks once, from this tap
  }]]);
  const help = css(document.createElement('div'), 'font:13px/1.55 system-ui;opacity:.85;margin:4px 0 16px');
  card.appendChild(help);
  const close = css(document.createElement('button'),
    'width:100%;padding:13px 0;border-radius:12px;border:0;background:#e8b566;color:#1f1a14;font:800 14px system-ui;cursor:pointer');
  close.textContent = 'Back to riding'; card.appendChild(close);

  const writeHelp = () => {
    const front = settings.goofy ? 'Right' : 'Left', back = settings.goofy ? 'Left' : 'Right';
    help.innerHTML = `<b>Each stick is the foot on its side</b> (as in Skater XL): ${front.toLowerCase()} stick = front foot, ${back.toLowerCase()} stick = back foot.<br>` +
      `<b>Ollie</b>: ${back} stick down, then release or flick it up. <b>Nollie</b>: ${front} stick up, then release.<br>` +
      `<b>Kickflip / heelflip</b>: as you pop, flick the ${front.toLowerCase()} stick out ${settings.goofy ? 'right / left' : 'left / right'}. <b>Shove-it</b>: scoop the ${back.toLowerCase()} stick sideways.<br>` +
      `<b>High ollie</b>: both sticks down. <b>Manual</b>: ${back} stick gently down. <b>Powerslide</b>: sticks toward or away from each other.<br>` +
      `<b>Turn and spin</b>: push both sticks the same way sideways${touch ? (settings.steer === 'tilt' ? ', or tilt the phone' : '') : ' (or LT / RT, keys Q / R)'}. One stick alone just slides that foot.<br>` +
      (settings.world === 'flat' ? `<b>Push</b>: the PUSH button${touch ? '' : ' (B, pad B)'} to pick up speed on flat ground.<br>` : '') +
      `<b>Catch</b> is automatic once the flip finishes. In the air the sticks tilt the board; <b>grab</b> with the top-corner buttons.`;
  };
  writeHelp(); onSettings(writeHelp);
  let open = false;
  const set = (o: boolean) => { open = o; panel.style.display = o ? 'flex' : 'none'; writeHelp(); };
  btn.addEventListener('pointerdown', (e) => { e.preventDefault(); e.stopPropagation(); set(!open); });
  close.onclick = () => set(false);
  panel.addEventListener('pointerdown', (e) => { if (e.target === panel) set(false); e.stopPropagation(); });
  addEventListener('keydown', (e) => { if ((e.code === 'Escape' || e.code === 'KeyM') && !e.repeat) set(!open); });
  let padStart = false;
  return {
    get open() { return open; },
    poll() { const gp = navigator.getGamepads?.()[0], s = !!gp?.buttons[9]?.pressed; if (s && !padStart) set(!open); padStart = s; },
  };
}
