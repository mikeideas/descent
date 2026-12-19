// Player settings, kept in localStorage: stance (regular = left foot forward, goofy = right foot forward) and, on touch screens,
// how to steer (the triggers of a pad): tilt the phone like a wheel, or hold the on-screen turn pads.
export interface Settings { goofy: boolean; steer: 'tilt' | 'pads' }
const KEY = 'descent.settings.v1';
const load = (): Settings => {
  try { const s = JSON.parse(localStorage.getItem(KEY) ?? '{}'); return { goofy: !!s.goofy, steer: s.steer === 'tilt' ? 'tilt' : 'pads' }; }
  catch { return { goofy: false, steer: 'pads' }; }
};
export const settings: Settings = load();
const subs: Array<() => void> = [];
export function saveSettings(patch: Partial<Settings>) {
  Object.assign(settings, patch);
  try { localStorage.setItem(KEY, JSON.stringify(settings)); } catch { /* private mode: keep for this visit */ }
  for (const f of subs) f();
}
export const onSettings = (f: () => void) => { subs.push(f); };
