# Descent: Claude Code handoff

Repo: https://github.com/mikeideas/descent (public). Live: https://descent.mikeluisdiaz.workers.dev (Cloudflare, Michael's own account). Never Vercel, never New General's accounts.

Deploy (2026-12-18): LIVE at https://descent.michaelluisdiaz.com and https://descent.mikeluisdiaz.workers.dev, both behind the password gate. Pushes to `main` do NOT auto-deploy to Cloudflare; deploy by hand from the MacBook Pro, where wrangler is logged in to mikeluisdiaz@gmail.com: `CLOUDFLARE_ACCOUNT_ID=dbcb2f5ead5020c5310e172f7dc34bee npm run deploy` (the login can see two accounts, so pin the ID). A Vercel project (mikeideas-projects/descent) is still connected to the repo and builds every push without the gate; Michael has not decided whether to disconnect it.

## Paste this into Claude Code

```
Clone https://github.com/mikeideas/descent and read CLAUDE-CODE-HANDOFF.md, then continue Descent (v0.7.0). Stack: TypeScript, Vite, Three.js (WebGPU + WebGL2 fallback). Run: npm i && npm run dev (npm test = vitest, npm run build:single = one-file build). Work autonomously, commit small, push to main.

Next tasks, in order:
0. REALISM, first pass DONE in v0.5.0 (see State). Still open: true mocap clips (CMU / Rokoko free, retargeted to the rider rig), a closer-to-life face/hands under the hood, scanned rock LODs, grass, better sky/atmosphere. Original brief (Michael, 2026-12-18): everything is too low poly. Replace the primitive rider with a hyper-realistic skinned humanoid in a real army sniper ghillie suit (dense layered jute/burlap strands in olive, brown and tan, hooded, with the strands on arms, legs, back and hood). Use a rigged glTF/GLB character (CC0 or properly licensed: Mixamo/Adobe-free rigs, Sketchfab CC0, Quaternius UAL2 for animation retargeting; check each licence, do not commit paid packs to the public repo) with mocap clips (idle, jog, sprint, jump, fall, land-roll, glide/prone) driven by AnimationMixer and blended by foot.ts state. Ghillie strands: instanced or skinned strand cards with wind and motion sway; keep the stardust tips lit by charge (see being.ts tufts/dust). Also raise world fidelity: higher-res terrain mesh and normal-mapped rock/ground textures, real tree models, PBR materials, soft shadows, better sky and atmosphere. Keep 60 fps on a mid phone by using quality tiers (src/core/quality.ts).
1. Make the on-foot movement feel like the STORROR Parkour Pro game: weight, momentum, vault/mantle on rocks, wall-run, roll on landing, slide. Reference open-source three.js controllers for ideas only (pmndrs/ecctrl, hh-hang/three-player-controller, swift502/sketchbook); write our own code.
2. Tune foot jump + hold-to-glide with the stardust meter (src/foot.ts, main.ts foot block). Orbs refill dust.
3. Improve limb animation in src/being.ts (two-segment limbs on pivots, run cycle, tuck, glide pose). Ghillie tufts carry stardust tips: lit tips = charge, boosting flutters them.
4. Then: tricks/flips for combos, weather and day-night, daily seed.
Rules: no snow biomes; silent game; steering already halved; test with npx tsc --noEmit and npx vitest run before every push.
```

## State (v0.7.0, 2026-12-18)
- v0.7.0: feature sections every 760 m (300 m long, src/terrain.ts sectionAt): a sand wave on alternating sides (concave face to a crest 56 out, 17 high) with a curling lip mesh (src/ground.ts createWaveLips/lipPoint) and sand pouring off it; ride under the lip for BARREL points (main.ts updateBarrel). Moguls in the middle of each section (~35 m apart, 2.6 high). Landing on the back of a bump gives a small speed kick (BACKSIDE LANDING). Controls: the whole right half of the screen is the hop/fly control (tap hop, hold wings); double tap it (or Space) for the squirrel suit, which stays open without stardust lift until you land or double tap again. Ground tiles now 120 units at 2.5 (3.75 low) grid. Camera tilt limited on steep faces. Test hook #still freezes the rider. Research: docs/SKATE-RESEARCH.md (next step: foot IK on the board, CMU subject 134 skate mocap).
- v0.6.0 (Michael: more hills, fewer rocks, cruising, boost, all-terrain skateboard, dirt): long rollers (~330 m apart, 9 m swing) and broad mounds down the channel (src/terrain.ts; short ripples were tried and dropped, too much air); boulders 1,300/600 and spires 180/90 (medium/low), kept 90+ units off the line, cairns 60; rolling drag lowered (src/carve.ts). BOOST: touch button left of HOP, a quick tap on the stick, B key, or pad B; costs 0.3 stardust, 1.1 s surge (42 u/s²); stardust recharges +0.07/s while rolling. Board is a mountainboard built in code (src/board.ts: kicked deck, straps, trucks, four treaded tyres that spin). Dirt clods off the back wheels (more on hard carves) and a dust plume, coloured by region.

- Password gate: worker/index.js runs before the static assets (wrangler.jsonc). Password is the one Michael chose; only salted hashes are in the code. A correct entry sets a ~400-day HttpOnly cookie, so each browser logs in once. Light gate: move the hash to a Worker secret for a stronger one.
- Rider (src/being.ts): Quaternius UAL mannequin (CC0, src/assets/rider.glb) driven by AnimationMixer: idle/jog/sprint blended by speed, jump start/loop/land, roll on fast landings, crouch on the board, A/T pose turned prone for the glide. Clips are hand-keyed, not mocap.
- Ghillie: 2,400 / 4,000 / 6,000 jute strand cards (low/medium/high) generated over the skin in the bind pose and skinned to the same skeleton; shader sways them with the airflow, gravity and flutter. 12% of strands carry stardust tips (lit = dust charge, blaze when boosting). Spectrum scarf kept, pinned at the neck bone.
- World (src/ground.ts): PBR terrain with Poly Haven CC0 ground + cliff textures (two-scale ground, triplanar cliffs on steep faces, normal detail), streamed fine tiles (240 units, 2 m grid) around the rider over a coarse far mesh that sinks under them; smooth sculpted boulders and jagged spires with triplanar rock; conifers from painted needle cards, kept 70 units off the riding line. ACES tone mapping, soft PCF sun shadow that follows the rider.
- Phone budget: low tier ~640k triangles, 34 draw calls per frame, lite terrain shader, 1024 shadow map (measured in the desktop pane; not yet timed on a real phone). Medium ~1.6M. Test hook #tier=low forces a tier.
- Assets and licences: src/assets/CREDITS.md. All CC0.
- Riding: surf carve + hop + hold-to-wingsuit (src/carve.ts, src/flight.ts).
- E: hop off the board and run (src/foot.ts). E again from anywhere: the board comes back.
- On foot: W/S, A/D turn, Shift sprint, Space jump; hold Space in the air to wingsuit-glide, stardust boost lifts while dust > 0; dust refills on ground (+0.35/s) and orbs (+0.3).
- Biomes: src/biomes.ts. Game layer (score, flow, goals): src/game.ts.
- Renderer caches scene.background and fog: assign new Color/FogExp2 objects when changing them.
