# Descent and Skimdeck

Two browser games played on an iPhone, one repo, one deploy. TypeScript, Vite, Three.js r171 (three/webgpu, TSL).
- **Descent** (the front page, `index.html`): wingsuit flight down an endless mountainside; turn into caves, thread spike fences.
  Code: `src/descent/` (`world.ts` = the mountain, the collisions and the flight, pure and tested; `main.ts` = drawing, stick, score).
- **Skimdeck** (`/skimdeck`, also `/surf.html`): the skimboarding game, called "Descent: Endless Barrel" until v0.41 (Michael renamed
  both on 2026-12-26). Code: `src/surf/`; the rider, input and clothes it shares: `src/skate/`. Read `docs/SKIM-PHYSICS.md` before
  changing its physics, `docs/PHONE-ONLY.md` for the target look and how this ships without a Mac.

## Every change
- `npm ci`, then `npx tsc --noEmit`, `npx vitest run`, `npm run build && npm run check-assets`. All must pass.
- Raise the version in package.json, then get it onto `main`. If the session can only push a branch, open a pull request and say so.
- Say plainly what could not be checked on a real phone.

## Michael's decisions (do not undo)
- Descent is the wingsuit only (no board, no landing): a mountainside with caves and caverns to turn into and fly through, and jagged spikes to thread. Skimdeck is the skimboard game.
- Skimdeck rules:
- Both sticks left / right = turn. Tricks only from loading both sticks (down or forward) and then flicking.
- The camera is always behind the rider with the whole board in frame (`src/surf/chaseCam.ts`; its tests enforce it).
- The foot icons turn with the stance.
- Original game: no names, characters, logos, music or copied levels from an existing game.
- Free assets only, CC0 (Poly Haven, ambientCG). This repo is public: no paid assets, passwords or keys in it.
- Phone first: aim for 60 frames a second on an iPhone; keep the download under about 15 MB.
