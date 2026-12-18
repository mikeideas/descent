# Descent: Claude Code handoff

Repo: https://github.com/mikeideas/descent (public). Live: https://descent.mikeluisdiaz.workers.dev (Cloudflare, Michael's own account, auto-deploys on push to `main`). Never Vercel, never New General's accounts.

## Paste this into Claude Code

```
Clone https://github.com/mikeideas/descent and read CLAUDE-CODE-HANDOFF.md, then continue Descent (v0.4.0). Stack: TypeScript, Vite, Three.js (WebGPU + WebGL2 fallback). Run: npm i && npm run dev (npm test = vitest, npm run build:single = one-file build). Work autonomously, commit small, push to main.

Next tasks, in order:
1. Make the on-foot movement feel like the STORROR Parkour Pro game: weight, momentum, vault/mantle on rocks, wall-run, roll on landing, slide. Reference open-source three.js controllers for ideas only (pmndrs/ecctrl, hh-hang/three-player-controller, swift502/sketchbook); write our own code.
2. Tune foot jump + hold-to-glide with the stardust meter (src/foot.ts, main.ts foot block). Orbs refill dust.
3. Improve limb animation in src/being.ts (two-segment limbs on pivots, run cycle, tuck, glide pose). Ghillie tufts carry stardust tips: lit tips = charge, boosting flutters them.
4. Then: tricks/flips for combos, weather and day-night, daily seed.
Rules: no snow biomes; silent game; steering already halved; test with npx tsc --noEmit and npx vitest run before every push.
```

## State (2026-12-18)
- Riding: surf carve + hop + hold-to-wingsuit (src/carve.ts, src/flight.ts).
- E: hop off the board and run (src/foot.ts). E again from anywhere: the board comes back.
- On foot: W/S, A/D turn, Shift sprint, Space jump; hold Space in the air to wingsuit-glide, stardust boost lifts while dust > 0; dust refills on ground (+0.35/s) and orbs (+0.3).
- Biomes: src/biomes.ts. Game layer (score, flow, goals): src/game.ts.
- Renderer caches scene.background and fog: assign new Color/FogExp2 objects when changing them.
