// Player settings, kept in localStorage: stance (regular = left foot forward, goofy = right foot forward) and, on touch screens,
// how to steer on a touch screen (both sticks the same way, or also tilting the phone), and the world (flat ground or the mountain).
export interface Settings { goofy: boolean; steer: 'tilt' | 'sticks'; world: 'flat' | 'mountain' }
const KEY = 'descent.settings.v1';
const load = (): Settings => {
  try { const s = JSON.parse(localStorage.getItem(KEY) ?? '{}'); return { goofy: !!s.goofy, steer: s.steer === 'tilt' ? 'tilt' : 'sticks', world: s.world === 'mountain' ? 'mountain' : 'flat' }; }
  catch { return { goofy: false, steer: 'sticks', world: 'flat' }; }
};
export const settings: Settings = load();
const subs: Array<() => void> = [];
export function saveSettings(patch: Partial<Settings>) {
  Object.assign(settings, patch);
  try { localStorage.setItem(KEY, JSON.stringify(settings)); } catch { /* private mode: keep for this visit */ }
  for (const f of subs) f();
}
export const onSettings = (f: () => void) => { subs.push(f); };
