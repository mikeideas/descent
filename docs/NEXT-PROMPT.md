# Prompt to hand to Claude Code (written 2026-12-19, refreshed at v0.19.0 when Descent was shelved)

Copy everything inside the box into a new Claude Code session.

```
Continue Descent, my browser skateboarding game. It is a skate-only game now (v0.19.0, live). I shelved it on 2026-12-19; this picks it back up.

WHERE THINGS ARE
- Code: GitHub mikeideas/descent (public). TypeScript, Vite, Three.js r171 (three/webgpu). The skate game is src/skate/
  (sim.ts physics, tricks.ts stick reader, motion.ts body motion, rider.ts body + IK, cloth.ts clothes, board.ts, world.ts,
  input.ts, sound.ts, main.ts). The old mountain/wingsuit game is untouched at /legacy.html (src/main.ts).
- Read first: CLAUDE-CODE-HANDOFF.md and docs/SKATE-PHYSICS.md (the 130-source research and every constant).
- Brain copy: "Business/Projects/Descent Game" in my Mike Dockabase repo (rsync from the game repo, excluding node_modules,
  dist, .git, .wrangler, .claude, *.glb, *.jpg, skate-clips.json, README.md). Update the Descent line in root MEMORY.md.
- Live: https://descent.michaelluisdiaz.com (behind a password; Michael has it). Pushing does NOT deploy. Deploy by hand:
  npm run build && npm run check-assets && CLOUDFLARE_ACCOUNT_ID=dbcb2f5ead5020c5310e172f7dc34bee npx wrangler deploy
  Check the live main-*.js matches dist/index.html. Cloudflare in my own account only. Never Vercel, never New General's accounts.
- Tests: npx tsc --noEmit and npx vitest run (73 pass now). Browser hooks: #debug, #side, #nose cameras, window.__skate
  (.set(input), .pause(true/false), .s state, .m motion).

WHAT I SAID (my last six messages, in order)
1. "You're still not understanding the mechanics of the joystick. Also, allow me in a menu to switch from goofy to regular.
   And fix the mocap of the body. It's totally off. Study more Skater XL stuff, please."
2. "The controls don't work. Try and find an alternate way. I need to be able to turn when I put both of the joysticks versus
   having to use those little central arrows. Also, let's try something on flat ground. This is too intense going downhill."
3. "Make it all flat, no ghillie suit, no environment, and recreate Skater XL essentially from scratch. Study 100+ materials
   and open source clones."
4. "Mechanics seem fine but you need to refine them extensively and adjust the mocap of the body and flowy clothing in up and
   down jumping etc."
5. "No, make it look like Skater XL and Skate 4. This guy doesn't move like that. You need a body joint rig from GitHub
   for the best skating animations."
6. "Save progress and my last six prompts and put them in a prompt for me to hand to Claude Code."

WHAT IS DONE
Since this prompt was first written: v0.17 joint-spring body layer, v0.18 low close camera (a foot off the ground), no phone zoom,
clothes rebuilt as skinned max-distance cloth (41-source cloth-rigging study), v0.19 the full Skater XL control map (powerslide
reverts, kickturns, A/X right/left-foot pushes, camera views low/follow/first person/board cam with shoulder swap, respawn pin).
All of it is written up in docs/SKATE-PHYSICS.md.
Flat empty concrete, plain rider, loose tee and baggy trousers (Verlet cloth), real-size board. Controls follow Skater XL:
each stick is a foot, both sticks the same way turn and spin, Skater XL turn rate (3 rad/s at any speed), PUSH and BRAKE,
ollie/nollie on stick release, flicks for flips, scoops for shove-its, automatic catch, grabs, manuals, powerslides, combos,
sketchy landings, bails, sound. The body is posed procedurally (motion.ts beats + two-bone IK). Michael says it still does
NOT move like a real skater.

THE JOB NOW
My last notes before shelving were that reverts, camera views and kicks felt bad (v0.19 rebuilt them; I had not tried it yet),
and that the rider still does not move like a real skater. Start by asking me what I saw on my phone, then:
Make the skater move like Skater XL and skate. (Skate 4): real human motion, not procedural poses.
1. Research GitHub and other open sources for the best freely licensed skateboarding animation, mocap and rig material.
   Look for rigged characters with skate clips (push, ride stance, carve lean, ollie, kickflip, land, manual, powerslide,
   bail), skateboarding mocap datasets, and open-source active-ragdoll / physics-driven character controllers (the way
   Skater XL blends physics with mocap fragments, PuppetMaster style). Only use assets whose licence allows use in my game
   (CC0, CC-BY, MIT and similar), record each in src/assets/CREDITS.md, and never rip assets from Skater XL, skate. or
   other commercial games. Earlier attempt to avoid repeating: a CMU subject-134 skate mocap retarget looked "totally off".
2. Build a body that blends those clips by state and speed, driven by the sim (stance, lean, pop strength, flip, catch,
   landing force), with foot IK keeping the feet on the deck and a ragdoll for bails. Keep the cloth clothes working on it.
3. Keep the controls and physics as they are unless a change is needed for the animation to match.
4. Verify by stepping frames in the browser (side and nose cameras) for ride, push, carve, ollie, kickflip, landing, bail,
   and compare against reference footage of real skating. Add tests. Then deploy, check live, sync the brain, commit and push
   both repos, and tell me what to try on my phone.
```
