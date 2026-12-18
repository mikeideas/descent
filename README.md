# Descent (working title)

A silent wingsuit descent through a vast mountain range toward a distant valley. Built as a free, static browser game. Started 2026-12-14; Michael overruled the revenue gate out loud that day (no payer yet).

## What is here

- `docs/MASTER-PROMPT.md`: the full build prompt for Claude Astra (portable copy of the live doc, exported 2026-12-14). Live doc: https://claude.ai/artifact/FgpAk9DjacBpcAVCVnz9XX
- `src/`: the platform. `main.ts` (WebGPU renderer, WebGL 2 fallback, placeholder scene), `core/` (fixed-step loop, input, event bus, quality tiers), `flight.ts` (greybox glide with inertia), `spectrum.ts` (spectral lobes, event targets, spring easing). Placeholder art; typechecks, 10 tests pass; `src/sun.ts` is the sunset clock, builds.
- `docs/SKY-LITMUS.md`: Sky: Children of the Light as litmus test (facts and lessons)
- `docs/SHIP-PATH.md`: ranked ship plan (architecture, iOS, free hosting), 2026-12-14. Live doc: https://claude.ai/artifact/SWCKhTGbkvbe3ca4txmaLn
- `docs/RESEARCH.md`: the build research library (about 140 links, free path to an app). Live doc: https://claude.ai/artifact/PjNeRcnU9NEZ7s3Qhgo7s4
- `docs/MOVEMENT-RESEARCH.md` (carve, surf, rapids; Steep, Pro Surfer), `docs/REFERENCES.md`: notes from Journey, STORROR and the painter lookup. No images stored.
- `scripts/check-assets.mjs`: fails the build over 20,000 files or 25 MiB per file. `ci/deploy.yml`: copy to `.github/workflows/` in the game's own repo.
- `wrangler.jsonc`: Cloudflare Workers static assets config. Not deployed yet.

## Run

```
npm install
npm run dev
npm run typecheck
npm test
npm run build
```

## Deploy (free, Cloudflare Workers static assets)

1. Push this folder as its own GitHub repository (it is a standalone project; do not leave game code only inside the brain).
2. In Cloudflare, create a Worker from the repository and set the build command to `npm run build`.
3. Large assets go in R2 once its free allowance and sign-up requirements are confirmed in the dashboard.
4. Limits: 20,000 files per version and 25 MiB per file on the free plan.

## Assets

All third-party files are CC0 and listed in `src/assets/CREDITS.md`. Never commit paid packs or files whose licence bars redistribution (this repo is public).

## Rules

- Original assets only. Journey, Evangelion, Shadow of the Colossus, Steep, STORROR Parkour Pro and the paintings are references, never sources of assets.
- Reference images stay in a private folder; only `docs/REFERENCES.md` (notes) is committed. Not yet run in a real WebGPU browser: first job for whoever opens it.
- Open decisions are in the last section of the master prompt.

## Phone testing (v0.0.3, 2026-12-14)

- `npm run build:single` makes one self-contained `dist-single/index.html` (gitignored). Published as a private Claude artifact for iPhone testing; republish after each change.
- Touch: drag on the left 65% to steer (drag up = nose up), hold the right 35% to flare. Keyboard WASD/Space and gamepad still work.
- HUD (top): fps, WebGPU or WebGL2, quality tier, speed, altitude. Button (bottom left) starts the memory soak: +64 MB every 2 s. After the page dies, reload: the banner shows where the last run was killed. That number is the iOS webview ceiling to record in `docs/SHIP-PATH.md`.
- Artifact frame may differ from Capacitor and Safari. Test in both.

## Composition rules (Michael, 2026-12-14)

Start on the summit of an unimaginably massive mountain, travelling forward down the precipice. Far below, near top centre of the frame, the lake is a tiny shining speck that grows slowly and always shines. The sun beside it is big relative to the lake but never huge until the end. Progress is distance to the lake (`src/terrain.ts`, `src/main.ts`), not altitude. Known greybox gaps: terrain is nearly flat white, sun disc clipped by cliffs, no colossus, no spectrum body detail.

- `docs/CONTROLS-RESEARCH.md`: Sky and Steep controls on phone, PC and gamepad; camera findings; proposed scheme (2026-12-14).
