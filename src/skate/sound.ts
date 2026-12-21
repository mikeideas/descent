// Board sounds, synthesised (no files): urethane rolling on concrete (filtered noise that rises with speed), the scrape of a
// powerslide or a heel brake, the pop (tail crack plus a low thump) and the landing (the deck slapping down, harder = louder).
// Audio starts on the first touch or key press (browsers require a gesture).
export function createSound() {
  let ctx: AudioContext | null = null, rollG: GainNode | null = null, rollF: BiquadFilterNode | null = null, slideG: GainNode | null = null;
  let noise: AudioBuffer | null = null;
  const start = () => {
    if (ctx) { if (ctx.state === 'suspended') ctx.resume(); return; }
    const AC = window.AudioContext ?? (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    if (!AC) return;
    ctx = new AC();
    noise = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate);
    const d = noise.getChannelData(0); let b = 0;
    for (let i = 0; i < d.length; i++) { b = 0.97 * b + 0.03 * (Math.random() * 2 - 1); d[i] = b * 4 + (Math.random() * 2 - 1) * 0.15; }   // brown-ish rumble with grit
    const loop = (f: BiquadFilterNode, g: GainNode) => { const s = ctx!.createBufferSource(); s.buffer = noise; s.loop = true; s.connect(f).connect(g).connect(ctx!.destination); s.start(); };
    rollF = ctx.createBiquadFilter(); rollF.type = 'bandpass'; rollF.Q.value = 0.8; rollG = ctx.createGain(); rollG.gain.value = 0; loop(rollF, rollG);
    const sf = ctx.createBiquadFilter(); sf.type = 'highpass'; sf.frequency.value = 1800; slideG = ctx.createGain(); slideG.gain.value = 0; loop(sf, slideG);
  };
  addEventListener('pointerdown', start); addEventListener('keydown', start);
  const hit = (freq: number, dur: number, vol: number, noiseAmt: number) => {
    if (!ctx || !noise) return;
    const t = ctx.currentTime, g = ctx.createGain();
    g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.0001, t + dur); g.connect(ctx.destination);
    const o = ctx.createOscillator(); o.type = 'triangle'; o.frequency.setValueAtTime(freq, t); o.frequency.exponentialRampToValueAtTime(freq * 0.45, t + dur);
    o.connect(g); o.start(t); o.stop(t + dur);
    const n = ctx.createBufferSource(); n.buffer = noise; const f = ctx.createBiquadFilter(); f.type = 'highpass'; f.frequency.value = 900;
    const ng = ctx.createGain(); ng.gain.setValueAtTime(vol * noiseAmt, t); ng.gain.exponentialRampToValueAtTime(0.0001, t + dur * 0.5);
    n.connect(f).connect(ng).connect(ctx.destination); n.start(t, Math.random()); n.stop(t + dur);
  };
  return {
    roll(speed: number, slide: number, brake: boolean) {
      if (!ctx || !rollG || !rollF || !slideG) return;
      const t = ctx.currentTime, k = Math.min(1, speed / 7);
      rollG.gain.setTargetAtTime(speed > 0.1 ? 0.05 + 0.22 * k : 0, t, 0.05);
      rollF.frequency.setTargetAtTime(180 + 520 * k, t, 0.05);
      slideG.gain.setTargetAtTime(Math.min(1, slide + (brake ? 0.5 : 0)) * 0.18 * Math.min(1, speed / 3), t, 0.04);
    },
    pop(power: number) { hit(180, 0.12, 0.5 + 0.2 * power, 1.2); },
    scrape() { hit(520, 0.22, 0.22, 2.2); },   // revert start: wheels breaking traction
    tap() { hit(240, 0.07, 0.3, 1.4); },
    whoosh(q: number) { hit(380 + 160 * q, 0.16, 0.12 + 0.18 * q, 3.2); },   // a pump: water rushing off the rail   // kickturn: the nose wheels slapping back down
    land(impact: number) { hit(110, 0.18, Math.min(0.9, 0.25 + impact * 0.15), 0.8); },
  };
}
