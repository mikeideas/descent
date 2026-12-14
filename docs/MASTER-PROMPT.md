> **Platform status (December 14, 2026):** a working starter already exists in the owner's repo folder `Business/Projects/Descent Game`. Build on it, do not restart. It has a WebGPU renderer with WebGL 2 fallback, a fixed 60 Hz loop, input, an event bus, quality tiers, a greybox glide model with inertia, the spectral-light system with event targets and spring easing (7 passing tests), an asset budget check (20,000 files, 25 MiB per file) and a CI deploy template. Art is placeholder. It has not been run in a real WebGPU browser yet: confirm that first. Notes from Journey and STORROR are in `docs/REFERENCES.md`.

# Descent: master build prompt for Claude Astra

Dec 14, 2026 · @Michael

## Read this first

You are the lead engineer and technical art director for **Descent** (working title): a silent, single-player browser game about gliding down a vast mountain range toward a distant valley. Build it in stages, ship each stage to a free host, and never write code before you have finished the research tasks in section 9.

**Operating rules**

1. Research before code. Section 9 lists what to collect. Store the reference board and a manifest in the repo before the first commit of game code.
2. Everything shipped must be original. Journey, Evangelion, Shadow of the Colossus and the paintings of Tomás Sánchez and Sylvain Lefebvre are references for feeling, proportion and composition. Copy none of their assets, characters, silhouettes or compositions.
3. Ask the owner only for decisions listed in section 11. Make every other call yourself, write it down in `docs/DECISIONS.md`, and keep going.
4. Deliver a playable vertical slice first (one range, one dam puzzle, one precipice puzzle, the valley visible on the horizon), deployed to a public URL, before widening.
5. Free hosting is a hard constraint. Do not add a paid service. If something would cost money, stop and propose a free alternative.
6. Performance is part of the art. Target 60 fps on a mid-range laptop with integrated graphics at 1080p, with quality tiers that degrade gracefully.

**Your first message back** should be a one-page plan: the engine decision (section 7), the host decision (section 8), the reference board plan (section 9), and the vertical-slice milestone list (section 10).

## Vision and pillars

**One sentence:** a being of light in sheer, flowing cloth dives and glides down an endless mountain range toward a valley far below, and every obstacle on the way is solved by reading the terrain and touching it just right.

**The destination.** Journey keeps a mountain peak on the horizon as its goal. Descent inverts that: the goal is a valley, a low basin of light that sits far below you from the first minute and slowly grows as you descend. It is never a peak. The valley holds a circular lake and the being's home; see The valley and the ending.

**Design pillars**

1. **Scale and solitude.** The player is the tiny hidden figure in the painting. Trees, cliffs and boulders are monumental. Camera and level design keep the being small in frame.
2. **Descent is the only direction.** You can never climb. Height is the resource. Losing it forces slow walking, so every puzzle is about regaining a launch.
3. **Terrain is the machine.** Rocks, dams, rivers, forests and ledges are the puzzle pieces. No keys, no inventory, no weapons. The only living things that matter are the plateau colossi.
4. **Calm legibility.** No HUD, no text, no death. Light, color and sound teach everything. A failed run costs time, not progress.
5. **Distance as reward.** The valley getting larger is the progress bar. Never show a number.

## Art direction

**The painter: Tomás Sánchez (confirmed by the owner, December 14, 2026).** The Cuban painter is [Tomás Sánchez](https://www.thisiscolossal.com/2020/03/tomas-sanchez-landscape-paintings/), born in 1948 and known for serene landscapes of calm water and towering forest. [Colossal](https://www.thisiscolossal.com/2020/03/tomas-sanchez-landscape-paintings/) describes works that set massive waterfalls and endless treetops against a nondescript figure, often seated or standing among the scenery. His landscapes are imagined, not painted from a place; he says they come from the interior spaces he experiences in meditation. The two paintings the owner supplied show exactly this: a tiny figure framed in a clearing of very tall trunks, doubled by a mirror-still lake, in a cool blue-green version and a warm amber dusk version with shafts of low light.

The earlier candidate, [Sylvain Lefebvre](https://www.thisiscolossal.com/2026/11/sylvain-lefebvre-oil-paintings-marbled-paper/) (oil, acrylic and ink over hand-marbled paper, tiny figures at the base of giant trunks), is now a secondary reference only. Keep his marbled-paper idea as an optional surface texture.

**A third reference supplied by the owner (December 14, 2026): painter identified as José Gamarra.** A dark green oil painting of a deep forest: heavy shrub walls, a single shaft of pale light through the canopy, a small archer at lower left, green water in the foreground, and, standing in the light, a tiny figure whose body is a vertical spectrum, orange at the head fading through yellow and green to blue at the feet. Gemini's reverse image search, run by Claude in the owner's browser, names the painter as **José Gamarra** (born 1934 in Tacuarembó, Uruguay; settled near Paris in 1963). Independent web sources agree that his work is dreamlike jungle landscape with mystical light glowing through the canopy ([Xippas](https://www.xippas.com/artists/jose-gamarra/), [Shiva Gallery](https://shivagallery.org/jose-gamarra/), [Mariane Ibrahim](https://marianeibrahim.com/artists/128-jose-gamarra/)). The title is **unconfirmed**: Gemini suggested *Untitled* (1984, 139 x 139 cm) at moderate confidence. Ask the Xippas gallery or check the catalog before quoting a title.

Take from Gamarra: the shaft of light as a destination cue, the extreme dark-to-glow contrast, a dense jungle that encloses the figure, and the spectral figure as the model for the being (section 4). Keep the image in the private reference board.

**What to take from the paintings (as rendering goals, not copies)**

- Giant trunks that run off the top of the frame, so the visible scene feels like part of a taller world.
- Layered depth: warm, detailed foreground; cooler, flatter, darker silhouettes behind.
- A visible painted surface: marbled-paper veining under thin paint. Implement as a screen-space or material-space noise layer driven by a hand-authored marbling texture, subtle enough to read as paper, not as a filter.
- Very small figures placed at scale-defining points. In Descent, every range hides one tiny second being near a giant tree. Finding them is optional and unrewarded except by a sound.

**What to take from Journey (design principles only)**

- Gentle slopes, clean lines and flowing capes, with near-monochrome palettes per environment ([Game Developer on Matt Nava's GDC talk](https://gamedeveloper.com/art/video-deconstructing-the-art-design-of-i-journey-i-)).
- The downhill sand-surfing sequence is the feel reference for the glide: weight, banking and a trailing cloth. Custom simulations drove the scarves and sand.
- Minimal instruction. The goal is legible from the world itself.

**Palette plan.** One dominant hue family per range, with the valley in a distinct warm light that appears in every range's distance. Start with six ranges: ember ochre, slate blue, moss green, ash violet, salt white, deep teal. Astra proposes final values after the reference board.

## Scale: Shadow of the Colossus level

The owner wants the grandness of scale of Tomás Sánchez's paintings and of *Shadow of the Colossus*. The being must always feel like the tiny figure in the clearing.

**What those references do**

- **Sánchez:** the figure is a few pixels of the frame, set against trunks that run off the top and a canopy that forms a roof, doubled by a reflection that makes everything look twice as tall. Light falls in shafts that tell you where to look.
- **Shadow of the Colossus:** Fumito Ueda's [design by subtraction](https://blakecrosley.com/blog/design-philosophy-fumito-ueda) strips out towns, side quests and enemies and leaves vast empty land. The sixteen colossi take up a surprisingly small share of it ([Variety on Ma](https://www.yahoo.com/entertainment/shadow-colossus-art-ma-140056786.html)). A Game Developer series on its visual design names the effect a "horizontal vertigo" from the size of landscapes and monuments ([Game Developer](https://gamedeveloper.com/design/the-art-of-shadow-of-the-colossus-4-6-visual-design)). The team made larger colossi move in slow motion and also had to express their size, not only their slowness ([Siliconera](https://www.siliconera.com/how-shadow-of-the-colossus-colossi-came-to-life/)).

**Scale ladder (proposed, tunable; ratios are to the being's own height)**

| Thing | Ratio to being | Purpose |
| --- | --- | --- |
| Loose boulder (graze target) | 2 to 6 times | Readable, movable |
| Dam wall or rock face | 20 to 60 times | Obstacle you must solve, not fly over |
| Ordinary tree | 40 to 100 times | Canopy overhead even in the open |
| Giant tree (Last Wood) | 300 to 800 times | Trunk like a cliff; the being passes between roots |
| Ridge line | 500 to 2,000 times | Horizon layers |
| Valley, at the start | Beyond the far ridges | Tiny and luminous; grows with progress |

**Techniques**

1. Keep the being small on screen: at the default camera it fills no more than about 2 percent of frame height; in establishing shots, about 0.5 percent.
2. Long sight lines. Every few minutes, a notch in the terrain frames a vista with at least four distinct depth layers.
3. Slow giants. Anything very large moves slowly: drifting mist, slow cloud shadows, swaying treetops, tumbling boulders, with heavy audio to match.
4. Subtraction. No UI, no text, no clutter. Empty space is the instrument.
5. Scale cues: tiny birds, the hidden second being, a reflection that doubles trunk height, shafts of light.
6. Sound: wide, low reverb on impacts; wind as the constant; silence between events.

**Acceptance check:** put a one-frame capture of the first minute next to each of the supplied paintings. If the being does not read as the tiny figure in the clearing, scale is not done.

## The being

**Proportion reference.** Evangelion's units read as lanky and fragile rather than bulky: lean, stretched limbs and a stooped posture, with proportions exaggerated further in the finished show than in the early mecha sketches ([SoraNews24](https://soranews24.com/2013/05/21/original-evangelion-design-portfolio-gives-us-ripped-robots-smiling-shinji-and-one-unbelievable-plot-divergence/), [EvaGeeks](https://wiki.evageeks.org/FGC:OP_Cut_025)). Use this as a study of *elongation*, not of character design: no armor, no mecha shapes, no faces.

**Starting proportions (tunable; these are design proposals, not sourced figures)**

| Part | Human baseline | Descent target |
| --- | --- | --- |
| Height in heads | about 7.5 | 11 to 12 |
| Neck | short | about 2.5 times human, visibly long |
| Arm length | fingertips at mid-thigh | fingertips at the knee, forearms longer than upper arms |
| Arm span, wings open | about 1 times height | 1.6 to 1.8 times height |
| Torso | broad | narrow, almost a stem |
| Face | features | none; a soft glow where a face would be |

Expose every one of these as a parameter in a debug panel so the owner can tune them live.

**Being of light: a living spectrum, not a rainbow.** The being is made of spectral light, as in the owner's reference painting (section 3), where a tiny figure standing in a shaft of light grades from warm orange at the head to green and blue at the feet. It is not a rainbow, and no colors cycle through it on a loop. Its spectrum is a state that changes only when something happens to it.

**How it works**

- The being's light is a small spectral distribution, not a hue. Model it as up to four soft lobes (center wavelength, width, amplitude) plus optional notches, and convert to screen color with a wavelength-to-RGB function so that mixing is additive and physically plausible.
- Light varies along the body: one slice of the spectrum at the head grading to another at the feet. At rest it shows a narrow band with a gentle vertical gradient. The whole spectrum appears only at rare, earned moments.
- Every change eases in and out with a spring and then settles. With no input and no events for ten seconds, the dominant wavelength drifts by less than 5 percent. Hue rotation, color cycling and looping shaders are banned.
- The cloth shows the same spectrum with a short delay, so color trails behind the body. Light spills onto nearby rock, water and trees using the same lobes.

**Interactions change the spectrum**

| Event | Spectral response |
| --- | --- |
| Steady glide | Narrow band near gold-green, soft vertical gradient, low saturation |
| Dive and speed | Dominant wavelength moves toward blue and violet as speed rises; band narrows and sharpens |
| Updraft or lift gain | Moves toward amber and red; band broadens; brightness rises |
| Graze | The rock's dominant color is notched out of the spectrum for about 1.5 seconds, then heals |
| Successful dislodge | One brief full-spectrum flash, the only time every color shows together |
| Near or over flowing water | Cool teal-cyan lobe fades in with proximity |
| Under forest canopy | Dims and shifts toward deep amber; saturation drops |
| Crevice squeeze | Spectrum compresses into a thin bright vertical line |
| Stumble or low lift | Collapses toward dim, desaturated white, then recovers |
| Near the hidden tiny figure | The two spectra blend where they overlap |
| Descent toward the valley | Slowly drifts to the valley's warm light and locks to it on arrival |

Chapter palettes tint the world, not the being: the being's spectrum is the one color source that responds to the player.

**Acceptance check:** record a 30 second capture of idle, glide, dive, graze and water, plot dominant wavelength over time, and confirm each row above produces its change and that nothing moves without a cause.

**The sheer cloth.** A single translucent membrane runs from the extended fingertips along the arms to the hips and legs. It must be sheer enough that rock and sky show through, and drape, ripple and trail like silk in wind.

- Simulate with verlet strips or a coarse cloth grid. Use a WebGPU compute path when available and a lighter CPU path otherwise.
- Render with order-independent transparency or a stable sort, plus a soft fresnel edge so the cloth reads as thin.
- Wing shape is the control surface: the pose changes the membrane's angle of attack, which changes lift and drag (section 5).

## Core loop and mechanics

**The loop.** Descend with momentum, hit an obstacle that blocks the line, read the terrain, touch the right rock the right way, watch the world change, continue. When the slope runs out, solve a plateau puzzle that builds a launch, then jump and descend again.

| Verb | Behavior | Notes |
| --- | --- | --- |
| Glide | Wings open, steady descent along the slope | Default state; lift is proportional to speed and wing angle |
| Dive | Wings folded, steep fall, speed rises fast | Trades height for speed; needed to clear long gaps |
| Bank and steer | Lean left or right | Smooth, heavy, never twitchy; Journey's surf is the feel target |
| Flare | Brief wings-wide brake | Slows before a delicate graze |
| Squeeze | Fold wings to pass a narrow crevice | Auto-assist near walls so it feels skilled, not fiddly |
| Graze | Brush a rock at the right speed and angle | The key interaction; see below |
| Land and walk | Slow ground travel | Deliberately tedious: this is the cost of losing height |
| Launch | Jump from a precipice | Launch height and facing decide how far the next glide goes |

**Graze mechanic.** Rocks marked as loose have a break threshold. A graze imparts an impulse; if the contact angle and speed fall inside a narrow window, the rock dislodges and tumbles. Too hard bounces the being off with a small stumble; too soft does nothing. Give visual and audio feedback on every near miss so the window is learnable.

**Dam puzzle chain (the signature beat).** Dislodged rocks roll or slide into authored paths. A correctly placed hit breaks a dam. Water released follows an authored flow path across a heightfield, flattens or washes away a forest, and opens a corridor sized for one being. Author the flood as a baked, scripted animation driven by trigger events, not as a free fluid simulation: it must look great and be cheap.

**Precipice puzzles (plateaus and steppes).** Where the slope flattens, the being must walk. Stone slabs, stacked boulders, ramps and tilting ledges can be pushed into place to build an edge high enough to catch wind and launch. Wind is a visible, authored field (grass, cloth and dust show it). The puzzle is always: *what shape of ledge, at what height, facing which way, gets me over the next gap?*

**Plateau colossi (owner's decision, December 14, 2026).** Each plateau holds one living colossal being. Defeating it rewrites the world in one of two ways, and each colossus can be used only once:

1. **It reshapes the topography.** Its fall or release breaks a dam, splits a crevice field into a corridor, floods a basin, flattens a forest or raises a new slope.
2. **Its body becomes the launch.** The fallen body settles into a ramp, arch or precipice at the right height and facing for the next long glide.

**How a colossus is defeated.** The being carries no weapon and does not fight. Each colossus has three to five luminous nodes on its body, marked by a glow that stands out against the stone, bark or ice. Gliding close enough to graze a node at the right speed and angle loosens it, using the same graze rules as above. The order and direction of the grazes decide which way the body falls, which is the puzzle: *where do I want this giant to land?*

- The colossus is slow and ancient. It reacts to the being as weather does, shrugging and turning, never chasing or striking. Scale and slowness carry the menace (see the scale ladder in the Scale section: these are the largest living things in the game, hundreds of times the being's height).
- Defeat is solemn, not triumphant: a long fall, a pause, silence, then wind. Its light is released into the sky and gives the valley a little more of its warmth.
- **No softlocks.** A misjudged fall leaves a longer or harder route (the slow walk, a smaller launch), so a mistake costs time, never progress.

**Proposed colossi (Astra may refine after research)**

| Range | Colossus | What its defeat does |
| --- | --- | --- |
| 1. Rust Ridges | A slumped stone elder with one node (tutorial) | Falls across a gorge and becomes a bridge and ramp |
| 2. Slate Folds | A slab giant standing as the dam | Its collapse breaks the river free and clears the forest |
| 3. Moss Steps | A tree-bodied giant rooted in the terraces | Its long trunk lies down as a high launch ramp |
| 4. Ash Teeth | A giant of fused rock teeth | Splits the crevice field into one clean corridor |
| 5. Salt Basin | A wind-carved pillar giant | Raises a tall precipice edge at the wind line |
| 6. The Last Wood | The largest living grove-giant | Its body forms the final arch over the forest toward the valley |

**No fail state.** If the being hits the ground too hard, it stumbles and rises. Never restart a level.

## World structure and the growing valley

**Structure.** Six mountain ranges form six chapters, one palette each. Each range has a forest barrier, one dam chain, one plateau with a colossus, one plateau puzzle and one hidden tiny figure. The whole route is one continuous downhill line, stitched from authored chunks, so the player always feels the single long descent.

**The valley grows slowly.** Let progress p run from 0 at the start to 1 at the valley's edge, measured by altitude lost. The valley's apparent size on screen follows:

```latex
s(p) = s_0 + (s_1 - s_0) \cdot p^{\gamma}
```

Start with s0 about 0.5 degrees of visual angle, s1 about 25 degrees, gamma about 1.6, so growth is almost imperceptible early and unmistakable late. Never let the valley leave the frame for long: terrain should open in gaps and notches that frame it, so the player keeps re-seeing it.

**Distance rendering.** The valley and far ranges are cheap: baked impostors and gradient fog, swapped for real geometry as the player approaches. Fog color shifts toward the valley's warm light with progress.

## The valley and the ending (owner's decision, December 14, 2026)

**The place.** The valley holds a circular lake of still water. On its far side, a narrow gorge cuts through the ridge. The lake reflects the sun through that gorge.

**The sun is the clock of the journey, and the journey ends at sunset.** Time of day is driven by progress p, never by real time. At the start the sun is high, behind and overhead, at the being's back. As the being descends, the sun travels forward and down. From about p = 0.75 it is a setting sun: it sinks between the walls of the gorge on the far side of the lake, and as it sinks it **swells to a huge disc** (see The setting sun). On arrival it is half-sunk in the gorge and throws one column of light across the lake and down the river to the sea.

| Progress | Sun | Lake and valley |
| --- | --- | --- |
| 0 (start) | High, behind the player | A small bright glint far below; the gorge is a dark notch |
| 0.25 to 0.5 | Past overhead, ahead and falling | The lake reads as a circle; the gorge begins to glow |
| 0.75 | Low, framed by the far ridges | Long reflections; mist lifts off the water |
| 1 (arrival) | Huge, half-sunk between the gorge walls | A column of light runs across the lake, down the river and out to the sea |

The distant goal, then, is a bright circle and a glowing notch, never a peak. Let the sun's elevation fall from about 70 degrees to below the horizon line of the gorge and its direction swing from behind the player to dead ahead; tune both by eye.

**The setting sun (owner's decision, December 14, 2026).** The sun does not set behind a mountain. It sets *down the gorge*, behind the lake's far side, and it gets massive as it descends: a vast, slow, banded disc that fills the gap and spills over the top of the cliffs.

- **Size.** Apparent diameter grows with progress: about 0.5 degrees at p = 0, about 3 degrees at p = 0.75, and 10 to 14 degrees at arrival, far larger than a real sun. At that size the disc is wider than the gorge, so the cliff walls cut it into a tall silhouetted notch. Tune by eye so it feels enormous but still sits inside the frame when the being lands.
- **Look.** The owner supplied a reference of a giant dusk sun printed in grainy rose, near-black and pale peach: horizontal bands of dark cloud stretched across the disc, a ragged speckled edge where band meets sky, a pale rim, a tiny bright speck or two. Treat it as a look to interpret, not an image to copy. Build it in the sky shader: a soft disc, stacked horizontal cloud strata with noise-torn edges that thicken toward the horizon, film-grain stipple in the shadows, and a bloom that lifts the pale bands. Palette sweeps from white-gold (high sun) through peach to rose and deep wine as p rises.
- **Light on the world.** As the disc grows, key light drops to a long, low, rose-gold angle; shadows lengthen toward the player; the far ridges go to flat violet silhouettes; mist rises off the lake. The being's spectrum warms toward red-orange and is lit from the front.
- **Hold.** At the end, hold on the half-sunk disc in the gorge with the light column in the water. No text.

**The river and the sea.** A small river leaves the lake through the gorge, between the cliffs, and runs out to the ocean. It is tiny next to the lake: about one fortieth of the lake's diameter, a thread that meanders between high walls. The sun sets over the ocean at its end, so the river is the line that carries the sun's light from the lake to the sea.

- Build the river as a spline ribbon mesh from the lake outlet through the gorge, with gentle meanders and a few white-water steps, ending in a wide estuary that opens onto a thin, bright ocean horizon directly under the sun.
- It reflects the sun like the lake does: same planar or analytic reflection, plus a glitter path (a bright, rippling streak of sun glints) that runs unbroken from the sun down the river and across the lake to the shore. At distance it reads as a single glowing thread; close up it shows ripples and the cliff walls mirrored.
- The river and ocean are visible from the first range as a faint thread of light in the gorge notch, and brighten as p rises. The player cannot swim or travel down it; it is scenery and a promise of more world beyond the home.

**The reflection.** Render the lake as a near-perfect mirror of trunks, sky and sun, doubling every tall thing, as in Sánchez's lake paintings. A cheap planar reflection is enough. The being's spectrum shows faintly in the water.

**The home.** On the shore stands a small wooden cabin. The being's family is there. The cabin is first seen as a single warm point of light beside the lake, around the fourth range, and becomes readable only in the last range. The family are beings of light like the player, each with a different spectrum.

**The family and the cabin (Claude's default while the owner delegated the choice, December 14, 2026; change freely).** Three beings wait at the cabin: a partner and one small child. The partner is tall like the player, with a broad warm spectrum (amber to rose) around a steady narrow green core that never moves. The child is half the player's height, bright and wide-spectrum, with violet and blue lobes that flicker as it moves. The cabin is a low single-room timber house with a moss roof, a stone chimney and one lit window, a short jetty into the lake, and a line of sheer cloth drying in the wind (the same cloth as the being's, a quiet echo). No other buildings. The player is never shown the family's faces in detail; they are readable as light and silhouette against the setting sun.

**The arrival.** No text. The being lands and walks the last stretch. Its spectrum blends with the family's: the one sustained moment when the full spectrum shows. The released light of every defeated colossus has warmed the lake a little, and the player notices only now. Hold on the column of light across the water.

**Acceptance check:** a time-lapse capture from p = 0 to p = 1 shows the sun's disc growing to at least 10 degrees across and reaching the gorge exactly at arrival, half-sunk between the walls with banded, grainy dusk cloud across it; a continuous glitter path from the sun down the river and across the lake; the river visible as a thread from the first range; the lake glint visible in the first minute; and the cabin's light first seen in the fourth range.

**Chapters (proposal; Astra may refine after research)**

| # | Range | Palette | Barrier | Signature puzzle |
| --- | --- | --- | --- | --- |
| 1 | The Rust Ridges | Ember ochre | Thorn scrub | Tutorial dam: one rock, one river |
| 2 | The Slate Folds | Slate blue | Giant-tree wall | Two-stage dam, forest cleared by flood |
| 3 | The Moss Steps | Moss green | Dense shrub terraces | Plateau: build a ramp from slabs |
| 4 | The Ash Teeth | Ash violet | Rock teeth and crevices | Crevice squeeze chain plus graze |
| 5 | The Salt Basin | Salt white | Wind shear | Plateau: aim a launch into a wind field |
| 6 | The Last Wood | Deep teal | The largest trees | Combined dam, forest and launch, then the valley opens |

## Technical architecture

**Recommendation (Astra validates in the first spike, then records the decision).** Build on **Three.js with its WebGPU renderer, falling back to WebGL 2**, written in TypeScript and bundled with Vite. Per a May 2026 report, Three.js lets you swap the WebGL renderer for the WebGPU one with a one-line change and falls back to WebGL 2 automatically ([VR.org](https://vr.org/articles/webgpu-baseline-2026-three-js-webxr-default)). WebGPU shipped in Chrome and Edge 113, Firefox 141 on Windows and Safari 26 ([web.dev](https://web.dev/blog/webgpu-supported-major-browsers)); Linux, Android and Intel Macs were still catching up on some browsers, so the fallback path is not optional. Babylon.js is the alternative if the spike shows Three.js cloth and transparency cost too much to build by hand.

| Layer | Choice | Why |
| --- | --- | --- |
| Rendering | Three.js WebGPURenderer, WebGL 2 fallback | Widest reach, large ecosystem, free |
| Language and build | TypeScript, Vite | Fast iteration, static output |
| Physics | Rapier (WASM) | Small, deterministic, good rigid bodies for rocks and slabs |
| Terrain | Heightfield chunks, streamed, 3 LOD levels | The route is one long line, so stream along it |
| Trees and shrubs | GPU instancing, impostors at distance | Hundreds of thousands of plants on integrated graphics |
| Cloth | WebGPU compute, CPU verlet fallback | Sheer cloth is the visual signature |
| Water | Authored flow paths with a shader, baked flood timelines | Cheap and art-directable |
| Look | Marbled-paper overlay, tone-mapped fog, soft bloom | The painted feel |
| Audio | Web Audio, layered stems, wind and cloth driven by speed | Silence plus wind is the soundtrack |
| Input | Pointer, keyboard, gamepad; touch later | Desktop first |
| Assets | glTF with Meshopt or Draco, KTX2 textures | Small files that fit the host's limits |

**Rules of the codebase**

- Every file under 25 MiB and the total under 20,000 files (section 8). Prefer a few packed chunk files over thousands of tiny ones.
- Three quality tiers (Low, Medium, High) chosen by a short startup benchmark, switchable in a hidden menu.
- A debug overlay (frame time, draw calls, memory) behind a key, off by default.
- Deterministic fixed-step physics so a run can be replayed for testing.

## Free hosting and infrastructure

**Pick: Cloudflare Workers with Static Assets, plus R2 for any large files.** A game like this is a static site: the browser downloads files and runs everything locally, so the host only has to serve bytes fast. On Cloudflare, [requests to static assets are free and unlimited](https://developers.cloudflare.com/workers/static-assets/billing-and-limitations), with no egress or bandwidth charges ([pricing](https://developers.cloudflare.com/workers/platform/pricing/)). Cloudflare now steers new static projects to Workers rather than Pages ([Pages docs](https://developers.cloudflare.com/pages/)), so start there.

|  | Cloudflare Workers Static Assets | GitHub Pages | Vercel Hobby | Netlify Free |
| --- | --- | --- | --- | --- |
| Bandwidth | Unlimited for static assets | About 100 GB a month, soft | 100 GB a month | 100 GB a month, paid overage |
| Files | 20,000 per version, 25 MiB each | About 1 GB site, recommended | Platform limits apply | Platform limits apply |
| Large assets | R2 object storage, no egress fee | Not suited | Not suited | Not suited |
| Fit for this game | Best | Fallback for a prototype | Free tier is non-commercial | Overage is costly |

Bandwidth and plan figures for GitHub Pages, Vercel and Netlify come from third-party comparison articles ([dev.to](https://dev.to/build996/7-best-free-web-hosting-for-developers-cloudflare-pages-vercel-netlify-and-more-3ji), [Puter](https://developer.puter.com/blog/cloudflare-pages-alternatives/)) and should be rechecked on each vendor's own pricing page before anyone relies on them.

**Limits to design around (Cloudflare Free plan)**

- 20,000 static files per Worker version and 25 MiB per file ([limits](https://developers.cloudflare.com/workers/platform/limits/)). Pack chunks; split any larger asset.
- Worker code (not static asset) invocations are capped at 100,000 requests a day on the free plan ([pricing](https://developers.cloudflare.com/workers/platform/pricing/)). Keep dynamic code to saves and optional features.
- R2 free tier and any card requirement: a secondary source lists 10 GB free storage with zero egress fees ([Easton](https://eastondev.com/blog/en/posts/dev/20260526-cloudflare-free-limits/)). Verify R2's current free allowance and sign-up requirements in the Cloudflare dashboard before depending on it. Cloudflare's connector tools in this workspace can create buckets once the owner approves.

**The pipeline**

1. GitHub repository holds source and a small `public/` folder for packed assets.
2. Push to `main` triggers a Workers build; the build output (`dist/`) deploys as static assets.
3. Large chunks live in R2 behind a public bucket URL, loaded on demand.
4. The free `workers.dev` address is the public URL; a custom domain is optional and is the only cost.
5. A `wrangler.jsonc` and a deploy README live in the repo, so any session can redeploy.
6. Saves live in the browser (IndexedDB). Add Cloudflare D1 or KV later only if shared features are wanted.

## Research tasks for Astra

The owner wants research to lean on screenshots. Astra builds a **private reference board**, not a public one: Journey, Evangelion and gallery images are copyrighted, so keep the images in a private folder or a private design file and commit only a manifest of links, notes and licenses to the repo.

**Tasks, in order**

1. **Confirm the painter.** Start from the owner's supplied forest painting (section 3): run a reverse image search to name its painter. Then collect five to ten images of Tomás Sánchez's work (Marlborough Gallery and Colossal pages) and a few of Sylvain Lefebvre's for comparison. Show the owner and record the answer. Note how the mirror-still water, the tall trunks, the shafts of light and the tiny figure are composed.
2. **Journey study.** Screenshot and annotate, from your own play or official material: the sand-surfing sequence, how the scarf trails and glows, the palette of each environment, how the distant mountain is kept legible, and how little UI there is. Watch Matt Nava's GDC talk *Deconstructing the Art Design of Journey* (free on the GDC Vault channel) and Jenova Chen's *Designing Journey*; write one page of design principles, in your own words.
3. **Elongation study.** Collect Evangelion proportion sheets (the *Concept Design Works* book is the cited source) and two or three real-world references for long-limbed figures (dancers, heron and crane anatomy). Produce a one-page proportion sheet for the being with the table in section 4 as the starting point.
4. **Terrain and light references.** Aerial photography of long mountain descents, river-cleared valleys and forest edges. Pick one lighting reference per chapter.
5. **Technical spikes (each one page of findings plus a tiny demo):** cloth on WebGPU compute; 200,000 instanced trees on integrated graphics; marbled-paper overlay cost at 1080p; one graze-to-dislodge rock in Rapier; a baked flood on a heightfield.
6. **Hosting dry run.** Deploy a hello-world Three.js page to Cloudflare Workers Static Assets, add a 20 MiB test file, confirm it serves, and record the URLs and settings in `docs/DEPLOY.md`.

**Output of this phase:** `docs/REFERENCES.md` (manifest and annotated notes), `docs/DESIGN-PRINCIPLES.md`, `docs/PROPORTIONS.md`, `docs/SPIKES.md`, `docs/DEPLOY.md`, and the one-page plan promised in section 1.

## Reference research: what the other games teach

Findings below come from reviews and store pages (search excerpts, December 14, 2026). Astra must replace them with first-hand play notes and annotated screenshots.

| Reference | What to learn | What to avoid | Screenshots to capture |
| --- | --- | --- | --- |
| **Journey** | Movement is the whole game. Its director has said walking was frustrating, so the team tried surfing instead ([PlayStation Blog](https://blog.playstation.com/?p=43269)). Slopes slide effortlessly and a distant mountain with a light at the peak is the goal ([Vice](https://www.vice.com/en/article/journey-0000197-v19n4)). Forests were swapped for desert because trees blocked players' view of each other ([Apple](https://apps.apple.com/us/story/id1461521896)). | A goal that is always a peak. Descent uses a valley instead. | Sand-surf run from three camera angles; the scarf at full and empty charge; the far mountain at start, midpoint and end; the title-screen moment; palette of each level |
| **Steep** (wingsuit mode) | Open mountains, proximity flying past rocks and trees, checkpoints in rock gaps, updrafts to stay aloft ([New Game Network](https://www.newgamenetwork.com/article/1586/steep-review)). Mountains slightly exaggerated in size to make vistas bigger ([Best Buy Canada](https://blog.bestbuy.ca/?p=126136)). | Weightless, twitchy flight with clunky, imprecise controls ([PC Gamer](https://www.pcgamer.com/steep-review/)); wingsuit feeling like a tug-of-war with gravity and lacking inertia ([Gaming Trend](https://gamingtrend.com/feature/reviews/steep-review-fast-and-flurrious), [New Game Network](https://www.newgamenetwork.com/article/1586/steep-review)). Descent needs heavy, smooth, inertial flight. | Wingsuit flight at speed; proximity-flying moments; first-person and third-person views; the scale of ridgelines; HUD, to learn what to leave out |
| **STORROR Parkour Pro** | Physics-driven movement built around flow ([Steam](https://store.steampowered.com/app/3125250)); an on-screen input display, a damage tracker, and skate-like mouse flicks, per an early tester ([Steam discussion](https://steamcommunity.com/app/3125250/discussions/0/501693760287077515)). Useful for the slow ground traversal on plateaus and for stumbles. | Control complexity and menu friction; the developers themselves say many of its moves break convention. Steam reviews were mixed to mostly positive in the snapshots found. | Vault, wall-run and landing animations; the input overlay; stumble and recovery frames; how the camera reacts to speed |
| **Evangelion** (proportion study only) | Lanky, stretched limbs and stooped posture; the stretching was exaggerated between early designs and the finished show ([EvaGeeks](https://wiki.evageeks.org/FGC:OP_Cut_025)). | Armor, mecha forms, faces | Full-body turnarounds showing limb-to-torso ratios; silhouettes against backgrounds |
| **The spectral figure** (owner's painting) | A tiny figure whose body is a vertical gradient of light inside a shaft of light (section 3). | A looping rainbow | The painting at full size and at three crop levels; swatches sampled from head, torso and feet |

**Screenshot protocol (do this before any art is made)**

1. Use official sources only: store page screenshot galleries, official press kits, and your own captures from play. Do not scrape fan sites.
2. Store the images in a **private** folder or private design file, never in the public repository. Commit only `docs/REFERENCES.md`: for each image, the source URL, the date captured, and a two-line note on what it shows.
3. Annotate each image with one of: *scale cue*, *motion and weight*, *color and light*, *silhouette*, *UI to avoid*.
4. Aim for at least 25 images per reference game, 15 per painting, and 10 proportion studies for Evangelion, grouped on one board per topic: scale, flight feel, light and spectrum, proportion, terrain.
5. End with a one-page summary per board: the three rules Descent takes from it and the one thing it rejects.

The research in this document could not capture the screenshots itself: image search is not available for these licensed games and characters, and their images are copyrighted. Capturing them is Astra's first job.

## Build phases and acceptance tests

| Phase | Deliverable | Acceptance test |
| --- | --- | --- |
| 0. Foundations | Repo, Vite and TypeScript, Cloudflare deploy of a hello-world page, reference board, plan | Public URL loads; a 20 MiB test file serves; `docs/` files exist |
| 1. Glide feel | Greybox slope, flight model, camera, input | Ten testers can steer, dive and flare within one minute without instruction |
| 2. The being | Proportions, spectral light, sheer cloth | Spectrum plot matches the table in section 4; cloth reads as translucent at 60 fps |
| 3. One range, art pass | Terrain chunks, giant trees, fog, marbled or painted look, valley on the horizon | Capture beside the Sánchez references reads as the same scale |
| 4. Dam chain | Graze, dislodge, dam break, flood, cleared forest | A new player solves it in under 10 minutes, unaided |
| 5. Precipice puzzle | Plateau, movable slabs, wind field, launch | The long walk is felt; the launch feels earned |
| 6. Valley and audio | Valley growth curve, wind, cloth and impact stems | Valley is visible from every vista and visibly larger by the end of the slice |
| 7. Polish and performance | Quality tiers, loading, accessibility, bug pass | 60 fps on a mid-range laptop at 1080p on Medium; first frame in under 5 seconds on a fast connection |

The vertical slice is phases 0 to 4 plus a first pass of 6. Build the first plateau colossus (section 5) as phase 5b, after the plateau puzzle. Deploy at the end of every phase and keep the previous build reachable at its own URL.

## Open questions and sources

**For the owner (Astra asks these in its first reply)**

1. Does the owner want Gamarra's jungle (dense, enclosing, political) in the art as well as his spectral figure, or only the figure and the light? (Painter identified as José Gamarra; title unconfirmed.)
2. Who is the family: how many, and what do their spectra look like?
3. How many nodes should the largest colossus have, and should the owner see a first colossus design before the others?
4. The game's real name.
5. Who plays it and where does it go: a free art piece, a portfolio showpiece, or a paid release? (This decides whether the free-hosting plan is enough.)
6. Desktop only for the first release, or phones as well?

**Sources.** Only the Lefebvre article was opened in full; everything else comes from search result excerpts, so recheck figures and quotes against the pages before relying on them.

- Tomás Sánchez: [Colossal, 2020](https://www.thisiscolossal.com/2020/03/tomas-sanchez-landscape-paintings/), [Colossal, 2021](https://www.thisiscolossal.com/2021/11/tomas-sanchez-landscapes/), [Phillips](https://phillips.com/detail/tomas-sanchez/NY010420/142)
- Sylvain Lefebvre: [Colossal, November 2026](https://www.thisiscolossal.com/2026/11/sylvain-lefebvre-oil-paintings-marbled-paper/)
- Journey: [Game Developer, art design talk](https://gamedeveloper.com/art/video-deconstructing-the-art-design-of-i-journey-i-), [GDC Vault, Designing Journey](https://gdcvault.com/play/1017700/Designing), [Wikipedia](<https://en.wikipedia.org/wiki/Journey_(2012_video_game)>)
- Evangelion proportions: [SoraNews24](https://soranews24.com/2013/05/21/original-evangelion-design-portfolio-gives-us-ripped-robots-smiling-shinji-and-one-unbelievable-plot-divergence/), [EvaGeeks](https://wiki.evageeks.org/FGC:OP_Cut_025)
- Shadow of the Colossus: [Game Developer visual design](https://gamedeveloper.com/design/the-art-of-shadow-of-the-colossus-4-6-visual-design), [Siliconera](https://www.siliconera.com/how-shadow-of-the-colossus-colossi-came-to-life/), [Blake Crosley on Ueda](https://blakecrosley.com/blog/design-philosophy-fumito-ueda)
- Hosting: [Cloudflare Workers pricing](https://developers.cloudflare.com/workers/platform/pricing/), [limits](https://developers.cloudflare.com/workers/platform/limits/), [static assets billing](https://developers.cloudflare.com/workers/static-assets/billing-and-limitations), [Pages overview](https://developers.cloudflare.com/pages/)
- Rendering: [web.dev WebGPU support](https://web.dev/blog/webgpu-supported-major-browsers), [VR.org on Three.js and WebGPU](https://vr.org/articles/webgpu-baseline-2026-three-js-webxr-default)
