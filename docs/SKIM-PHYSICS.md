# Skim physics (v0.26, Endless Barrel becomes a skimboarding game)

What the skim mode is built on. Facts are from the research pass on 2026-12-20; values marked **derived** are estimates from standard planing equations (Savitsky), because no source measured them.

## The ride
Run down the beach with the board → drop it flat on the wet sand about a stride ahead → step on (one-step drop) → skim across the flats → ride up the face of the endless shorebreak barrel and down the line → wipe out or ride back in → run again.

## Numbers in `src/surf/sim.ts` (SP)
| What | Value | Source |
|---|---|---|
| Run-on speed | 7.4 m/s max sprint | riders step on at 90-100% of a sprint (huntingwaterfalls); 6-8 m/s is a recreational sprint (derived) |
| Drop | board 0.9 m ahead, 0.36 s to stand on it, 93% of speed kept | one-step drop beats two steps and a hop (Reilly, Substack); about one stride ahead |
| Wet sheet friction | 0.9 m/s^2 | about 1.0-1.5 m/s^2 on a 6 mm film (derived); ideal film is 1/4" (Victoria tips) |
| Flats friction | 0.75 → 1.0 m/s^2 toward the wave | deeper water roughly doubles the drag (derived); trimmed so a clean drop reaches the wave at ~5 m/s |
| Backwash draw | 2.4 m/s^2 within 7 m of the trough | the previous wave's backwash helps skimmers out (Victoria tips) |
| Planing lost | under 2.0 m/s on the flats | thin-film planing threshold about half the deep-water 3.5-5 m/s (derived) |
| Dry sand | 8 m/s^2: the board stops dead | |
| Stance | front foot -0.12 m, back foot +0.34 m (about 0.46 m); wide adds 0.21 m | back foot "as far back as possible" on the tail (Victoria); shoulder width 45-55 cm (derived) |
| Pump | 0.85 m/s per clean swing; ideal 0.42 s per swing (about 1.2 full pumps/s) | about 1-1.5 Hz, +3-5% speed per pump (derived) |
| Sideways | flats: friction x up to 2.2 and drag x2 (scrubs speed); face: +2.6 m/s^2 falling down it; +0.9 m/s kick when you straighten | a yawed planing plate makes 3-5x the drag (NACA TN 4187); "when you turn the board, you lose speed" (Victoria) |

## Honest about the slide
Michael asked for the sideways hydroplane to go faster. Real physics says a sideways board scrubs speed. The game splits it: on flat water a slide slows you, as it really does. On the wave face, a board turned sideways stops gripping and drops down the face, which turns height into speed. Swinging it back straight gives a kick. So you go faster on the wave and slower on the flats, which matches what skimmers do: slide down the face, not across the flats.

## Controls (each stick is a foot)
- Both sticks the same way sideways: carve (the rails are the fins; a skimboard has none)
- Sticks apart up and down (front foot up, back foot down; either way round counts): wide stance. Steadier, slightly slower to turn, less drag, and lets the board go fully sideways
- Sticks apart sideways (pushed away from each other, or toward each other for the other way): swing the board sideways. Capped at 54 degrees with a normal stance and 90 with a wide one. Held fully round with a wide stance, it comes all the way to 180 and you ride on backwards (a 180 slide)
- Both sticks swung left and right together in time: pump. Each swing that reaches the far side and turns back scores a quality from its size, its timing (0.42 s ideal, 0.26-0.58 s still good) and whether both sticks swung (one stick alone scores at most 20%). Without pumping the curl catches you after a few seconds in the barrel; pumping keeps you in it (tested)
- The spread and the slide are taken out of the sticks before the skate trick reader sees them, so holding a wide or sideways stance never sets up a pop or a flip
- Beach: RUN (or step each stick up in turn) sprints; DROP or a pop throws the board. Dry sand: "Ate sand". Too late: "Ran into the water"

## Board (`src/surf/skimboard.ts`)
1.333 m x 0.52 m (52.5" x 20.5"), 16 mm (5/8"), teardrop outline with a rounded pintail, 57 mm (2.25") of nose rocker, 3 mm of tail rocker, flat middle, thin soft rails, no fins. Carbon twill under a clear coat, a pearl centre panel with our own DESCENT wordmark and stripe. EVA traction: a front pad and a rear pad with an arch bar and a kicker. The dimensions match pro double-carbon boards (Exile Double Carbon Pro 53.1" x 20.25"; Exile guide rocker 2-2.5" nose, 1/8" tail). No brand graphics were copied.

## Sources
- huntingwaterfalls.com/how-to-skimboard
- wrylyreilly.substack.com/p/barely-skimming-the-surface
- ocean.victoriaskimboards.com/tips
- exileskimboards.com/pages/board-buyers-guide
- NACA TN 4187 (planing surfaces in yaw)
- COMSOL paper: Barnett and Gutierrez-Miravete, skimboard hydrodynamics
- en.wikipedia.org/wiki/Skimboarding

## Rendering fixes in v0.26
- The diagonal line across the screen: the back of the wave was drawn from the lip's far side (1.5 pi round the profile) instead of the crest (pi), so it cut through the inside of the tube. It now starts at the crest and stays outside the face's circle.
- Every column uses the same angle per row, so neighbouring columns line up and no long stretched triangles form where the span changes.
- The barrel closes into whitewater over 3.5-5 m behind the curl instead of switching in one column (that left a hard seam).
- The camera is kept inside the tube's circle, out of the lip's curtain, and above the water and the sand.
- The board planes on top of the water (ripples cut to 2 cm), and the old sea plane that fought the trough moved under and behind the wave.

## v0.27: pumping that moves you, and mobile
Research pass 2026-12-21 (about 45 sources): skateboard and swing pumping studies (Kogelbauer et al. 2024, arXiv 2312.17671; VU swing study; Wirkus/Rand/Ruina), surf speed measurements (Farley 2012: pros average 33 km/h top speed, peak 45; surfer speed = wave speed / sin(peel angle), 1.06-2x the wave), surf games (Kelly Slater's Pro Surfer, TransWorld Surf, Barton Lynch Pro Surfing, True Surf, the Skate series, The Ramp).
- **Bug found:** pumping made you slower (5.4 m/s against 7.9 gliding after 2 s in the pocket). The face slip moved you down without turning the drop into speed, and each pump swing was a full carve that walked you off the face. Fixed: the slip's drop is now speed, and in a pumping rhythm the fast part of the swing steers at half strength.
- **Pump model:** each good swing multiplies speed by up to 13% plus 0.5 m/s, worth most low on the face or heading down it, half while climbing, a little on flat water. It fades out between 0.95x and 1.35x the wave's peel speed. Result: in the pocket, 3 s of pumping goes from 6 to 11.8 m/s against 8.5 gliding.
- **Grip:** above 8 m/s the carve rate eases off as (8/V)^0.75, so a carve at speed is a drawn line. In the 30 practice rides, lip wipeouts fell from 7 to 1.
- **Wave push:** THRUST is 2.7 (was 3.4), so gliding settles just under the curl's speed and pumping is what keeps you in the barrel.
- **Feedback:** knees compress on each pump, a whoosh sound, the view kicks wider, a spray burst off both rails, a phone buzz where supported (Android; iPhone Safari has no vibration), and a PACE readout (speed against the wave).
- **Mobile:** the wave rebuild went from 6.6 to 2.2 ms a frame. Normals now come from the profile instead of being recomputed from the triangles, and columns are 3 m apart far from the rider (1 m near). Phones cap the pixel ratio at 1.5 and use a 1024 shadow map. The resolution steps down to 1.0 when frames run under 50 fps and back up when they run fast.
- **Not done (next):** move the wave shape into a vertex shader (research: per-frame buffer uploads are the biggest mobile cost); a WebGL2 fallback for iOS WebGPU bugs; a backlit-lip glow after Sea of Thieves. Open resources with licences: Catlike Coding Gerstner waves (MIT-0), GPU Gems ch. 1, jbouny/fft-ocean (MIT). Thürey's breaking-wave method is covered by an active NVIDIA patent (US8204725, to 2030), so it is not used.

## v0.28: the wave carries you
Michael (2026-12-21): "riding on a wave moves you forward but the interaction with the wave is not registering well".
- The wave's push now has a sweet spot (wave.ts pushK): strongest about 7 m ahead of the curl, where the face is steepest just in front of the falling lip; weaker under the lip as it lands, fading fast out on the shoulder, with a little push left there. THRUST 4.0 m/s^2 at the sweet spot on a steep face (was 2.7 everywhere in the pocket, decaying slowly).
- It steadies itself: ride ahead of the sweet spot and the push drops, so the curl comes back to you; a rider on a good line is carried in the barrel for as long as they hold it (tested 25 s, no pumping).
- Pumping is now for getting deep: within about 4 m of the curl the push is weaker, so without pumping you drift back and get caught (about 10 s); pumping holds the deep barrel (tested 19 s).
- The catch: skimming up onto the face in the sweet spot adds 2.2 m/s x the push there ("Caught the wave" / "In the pocket"), with a rush sound, a buzz, a spray burst and the view kicking wide.
- Felt all the time: a WAVE bar (how hard the wave drives you, teal in the sweet spot), a fan of water off the tail that thickens with the push, the board's hiss rising with it, the camera trailing a little further and the view widening.
- 30 practice rides: no accidental tricks, no wipeouts, 836 s in the barrel. That is generous for a sloppy-thumb bot that holds its line; humans will find it harder.

## v0.29: speed you can actually get
Michael (2026-12-21): "I still can't manage to get speed".
- Why: once the wave carries you, you settle at the curl's speed (the sweet spot holds you level with it), and that was 9.5 m/s (34 km/h). The wave now peels at 11 +/- 1.4 m/s (40 km/h, about a contest pro's top speed; PEEL in wave.ts), with THRUST 5.0 to match.
- PUMP button on the board (the RUN button becomes PUMP once you are on): tap it in rhythm, about two taps a second, one tap per weight shift. The first tap after a pause counts; mashing (taps under 0.16 s apart) does nothing. This is how mobile surf games do it (True Surf, The Ramp).
- Stick pumping is forgiving: a swing from a third of the way out counts, 0.2-0.7 s a swing still scores well, one thumb alone gets a little over half. Swings faster than 0.2 s score nothing.
- Feel: a big km/h readout (teal when you are faster than the wave), and the view widens up to 16 degrees with speed.
- Measured (bot, full ride from the beach): gliding averages 32 km/h on the face (top 43); tapping PUMP averages 39 km/h (top 56). Tapping fast enough outruns the barrel, so stall to sit back in.

## v0.29.1: a PUMP button that teaches itself
Michael (2026-12-21): "I'm not sure how to pump" (on the PUMP button).
- Hold PUMP: you pump on every beat automatically (medium strength). Nothing to learn, and you get speed.
- Tap PUMP when it glows: the button swells and glows on a beat every 0.42 s. Within 0.08 s of the beat = PERFECT (strongest), within 0.16 s = GOOD, else EARLY / LATE (a little); taps under 0.16 s apart = TOO FAST (nothing). The rating flashes over the speedometer.
- The first 4 times you reach the wave a tip says "HOLD PUMP for speed. Tap it with the glow for more." (keyboard: Space / pad A).
- Tested: holding beats gliding, tapping on the beat beats holding, off-beat taps give little.

## v0.30: realism pass (the barrel, the carry, the rider)
Michael (2026-12-21): the barrel drops to a flat plane instead of being fully curved; the run carry looks dumb for goofy or regular; a t-shirt and board shorts, long blond hair; better shorts, body and hair physics; "more realism x3".
- **Barrel:** a hard crease ran along the trough where the curved face met one flat, even colour of water, so the bottom of the tube read as a flat plane, and the falling lip was one uniform pale colour. Now the flats darken into the trough over 4 m (the face rises out of it in one curve) and carry slow colour variation. Up the face the water goes deep to clear to a backlit turquoise near the crest. The curtain is thin and bright leaving the crest, darker and thicker as it falls, with streaks running down it and broken foam where it lands. Emissive glow is cut from 0.4 to 0.3 so the curvature shades.
- **Carry:** flat at the waist in both hands, a hand on each rail, just in front of the hips and a little to the back-hand side (goofy left, regular right), nose forward and tipped up a touch, bobbing with the stride (two-arm IK over the rig's Sprint clip).
- **Rider (skim outfit; the skate game keeps its own):** light t-shirt, navy board shorts to just above the knee, tan skin, bare feet (skimmers ride barefoot), long blond hair.
- **Hair (src/skate/hair.ts):** 96 strands of 8 segments, 0.42 m long, rendered as ribbons. Verlet with gravity, damping and the wind of your speed; segment lengths held; the head, shoulders and upper back push it out. A shape pull toward the combed rest (strong at the root, freer at the tips) keeps it "sorta steady". It is placed from the posed head mesh on the first frame (the rig's bind pose gave the wrong head position).
- **Cloth wind (src/skate/cloth.ts):** the tee and shorts now feel the air past the rider (minus your velocity): the hems stream back and flutter faster with speed, still held within their max distance so they never balloon. The shorts are wide-legged loose tubes from the hip to above the knee (hem free about 5 cm).

## v0.31: carve for speed, the snake pump, rail grab, footprint sticks, real water
Michael (2026-12-21): going left and right up and down the incline should gain enough speed to get out of the barrel and in front of the wave; the pump should be like real life, the snake (turn the right stick right, the left follows); foot icons on the sticks; GRAB should do something; make the water real (search 20+ open-source wave simulations and free surf games).
- **Carve pump:** each turn at the bottom of the face after a real drop (at least 18% of the face) multiplies speed by up to 14%; the turn at the top adds 40% of that (unweighting); runs to 1.5x the wave's speed. The wave's push depends less on your angle (0.3 cos th + 0.7), so S-turns are not punished. Tested: big S-turns take a rider from 6 m to over 15 m ahead of the curl in 12 s with no pumping (gliding: about 10 m).
- **Snake pump:** each foot's own turning points are timed; when both feet swing and one leads the other by 0.05-0.3 s, the swing scores x1.25 (it can beat a plain perfect swing). Tested against both sticks swinging together.
- **Rail grab (GRAB on the wave):** the back hand reaches for the wave-side rail (two-bone arm IK onto the board), you crouch low; it cuts the face slip by 55%, adds 30% bite to the carve and drags 1.1 m/s^2; a barrel ridden holding it more than half the time scores x1.4 ("Rail-grab barrel").
- **Footprint sticks:** each touch stick's knob is a bare footprint (left stick = left foot, right = right foot).
- **Water (research: 28 open resources with licences checked):** a TSL material after three.js's MIT ocean examples (WaterMesh, raging sea): Schlick Fresnel (F0 0.02, capped at 0.85) reflecting a horizon-to-zenith sky; six travelling ripple waves in 3D (so they run up the curved face), broken up by a slow gust pattern and faded out by 28 m (analytic normals, no textures, cheap on a phone); a sharp sun glint (pow 420); sunlight glowing through the thin lip (a per-vertex thinness attribute: thin near the crest and leaving the lip). Sources and licences: three.js examples (MIT), evanw/webgl-water (MIT), jeantimex/threejs-water (MIT), Storm Breakers (CC0), Crest (MIT, ideas), GarrettGunnell/Water (MIT, SSS term), tuxalin/water-shader (MIT), Celeris (MIT, breaking criterion), Riot 2XKO rolling-shore talk (technique only). Not copied: Seascape and Babylon oceanPostProcess (non-commercial), Boat Attack (Unity-only licence), anything without a licence.
- **Next from the research:** a local ripple sim around the board (evanw/webgl-water style) for real interaction ripples, a foam-strip wake ribbon, AgX tone mapping and light bloom.

## v0.31.1: the hip carry
Michael (2026-12-21): skimboarders carry on the left hip as goofy and the right hip as regular. Now: one hand (goofy left, regular right) hangs at the hip holding the board's inside rail; the board is tucked flat against that hip and sticks out to the side, nose forward and up a touch, outer rail tipped down a little, bobbing with the stride (one-arm IK over the Sprint clip). Checked from the front, side and behind in both stances. The hair now takes its "front" from the running pose (the body faces the rider frame's nose in a clip), so the fringe is swept to the sides instead of guessed from the mesh.
Michael also asked to look more like a skimboard game posted on r/skimboarding (post 1x6729f); Reddit is blocked for both my browser and my fetcher, so it is not matched yet.

## v0.32: board-view sticks (the default)
Michael (2026-12-21): the sticks should be the feet as you see them looking down at the board, not up = forward. On the board each stick is now its foot seen from above: the nose is off to the screen's left (regular) or right (goofy), toes point up the screen, heels down. So: both sticks up = lean on your toes (carve toe side), both down = heels; sticks apart left and right = feet spread toward the nose and tail; sticks apart up and down = board swung sideways (hydroplane); pump = swing both sticks up and down, rail to rail (the snake: one leads, the other follows); pop = back stick toward the tail, let go. On the beach the sticks stay plain (you are on foot facing forward). MENU > STICKS switches back to Classic (up = toward the nose, the skate game's layout). Implemented as a rotation of each stick before the sim reads it (sim.ts boardView), so every move, tuning and test is unchanged; a test checks board view carves exactly like classic in both stances.

## v0.33: from the reference video (a skim game clip Michael sent), and his foot notes
Studied 24 frames of the clip (21 s, 1280x720). Built the same kind of systems with our own words and art:
- **Combo chain:** every scored move joins the chain and raises the multiplier (one per move, up to x10). Three seconds with nothing new banks it (base x multiplier); a wipeout loses the bonus ("BAIL" in red). It shows under the callout as "PERFECT DROP + SKIM 11 M + DEEP CATCH 8 M ...  645 x 3".
- **New chain items:** Skim N m (distance across the flats, 6 pts/m), Wave N m (distance ridden on the face since the last bank, 4 pts/m), Perfect drop / Late drop, Deep catch N m (catching the wave in its sweet spot).
- **Callouts:** big italic words in green when it goes well (PERFECT DROP!, DEEP CATCH!, CRITICAL WRAP!, MADE IT OUT!), red when it goes wrong, white for news (BOARD RECOVERED).
- **Board fetch:** after a wipeout in the water you wade out to the board, which drifts in toward the beach. You walk on your own; hold RUN to hurry. Then "BOARD RECOVERED" and back up the beach.
- **HUD:** session score and best ride (top left), the wave you are on and how far behind you it is breaking (top right), the controls for what you are doing right now (bottom left; under the menu on a phone), speed in the corner.
- **Michael's foot notes:** board view is the default again. You turn by twisting your feet: right stick up + left down turns left (up the face going backside), the reverse turns right, in either stance. Both sticks toward the nose = weight forward, nose down, faster; toward the tail = nose up, slower (and that is weight, never a pop). Pump by twisting in rhythm, or both sticks to the nose and back (hop, hop, hop). A quick flick up the face right at the arch of the bottom turn hops you back up with extra speed (FLICK HOP; front foot a touch before the back is best).
- **Not done yet:** the reference's visual fidelity (low sun with glare on wet sand, a rippled open sea, rocks, palms, dune grass, clouds). Started in src/surf/props.ts, not wired in. Michael then asked to move the game to Unity or Unreal (pending his decision).

## v0.34: slower wave, quick reset, first person, a more real beach
Michael (2026-12-21), with a second reference clip (a multiplayer skim game) and RESSAC on TikTok (an indie skim game: photo-real cove, clear turquoise shallows, a camera low behind the board):
- **Slower wave:** the curl peels at 8 m/s (was 11) so you can learn to carve, get out in front of it and air off the open face back into it. The wave's push is now derived from that speed (THRUST = (0.019 x (1.08 x PEEL)^2 + 0.35) / 0.82), so a glide on a good line still settles just faster than the curl, whatever speed it peels at.
- **Quick reset:** the wipeout tumble is 1.0 s (was 1.6), wading for the board times out after 1.4 s, and a RESET button (Backspace, pad D-pad up) restarts the run any time.
- **Turning in board view (his final call):** both sticks up turns left (up the face), both down turns right; twisting them (one up, one down) swings the board sideways.
- **First-person view:** VIEW cycles behind, first person (just ahead of your face, looking down the line over the nose), wide.
- **Beach and light:** a low afternoon sun out over the sea (backlit lips, glare on the wet sand, shadows toward the beach); a sky dome with a deep blue zenith, a pale horizon haze, soft clouds and the sun's glow; the open sea uses the wave's water material; the wet sand turns glassy (low roughness, sky reflection, sun flare); dry sand has wind ripples about 20 cm apart and scattered pebbles up close; the sea floor runs under the shallows, which are clear and turquoise (you see the sand through them); white wake trails peel off both rails behind the board; rocky outcrops up the beach in Poly Haven's CC0 photo-scanned "Cliff Side" texture, palms along the dunes, dune grass, hazy green hills behind.
- **Not yet (and why):** photo-real terrain and water at RESSAC's level needs real scanned textures (CC0 sand, rock, foam from Poly Haven / ambientCG) and an engine; Michael asked for Unity or Unreal for the whole game.

## v0.35: one stick layout, and tricks only from a load and flick (Michael, 2026-12-21)
- Board view (sticks up / down to turn) is removed: both sticks left = turn left, both right = turn right, in both stances.
- `readLoad` in src/surf/sim.ts is the only way into a trick: BOTH sticks past 0.6 the same way (down = tail, forward = nose), held
  0.12 s, then a flick within 0.2 s. Straight = pop, front foot out = flip, back foot out = shove-it, opposite ways = both; forward
  load = nollie (feet swap jobs). Both feet to the same side is a turn. One stick, a slow return, a pump or a lift does nothing.
- Unlike Skater XL, letting go of a loaded stick does not pop: on glass a thumb lifts all the time.
- 60 ms wait after the first foot flicks, to see what the other one does. Also works in the air, for a flip after the lip.
- Tests: src/surf/flick.test.ts (sloppy thumbs, 60 and 30 updates a second) and "tricks: load both feet, then flick".

## v0.36: the camera stays behind (Michael, 2026-12-21)
- src/surf/chaseCam.ts: always behind the direction of travel; follows the wave's surface; with no room it moves in close and low.
  The aim tips down and the view widens until every corner of the board is in frame and above the thumb controls.
- VIEW switches far / close, both behind. First person moved to MENU > Camera; the wide view (in front of the rider) is gone.
- After a wipeout the board surfaces ahead along your way, so wading to it never turns you toward the camera.
- The speed-widened view had been switched off by a comment that swallowed the code; it works again (70 to 78 degrees).
- src/surf/chaseCam.test.ts checks all of it on every frame of 24 random rides, portrait and landscape.
- Airs arc out past the overhanging crest and drop back in (they used to rise inside it, which filled the view with water).

## v0.37: riding with friends
- MENU > Ride with friends makes a private link (`?room=code`), up to 8 riders. Each phone runs its own game with no added delay and
  sends 32 bytes ten times a second: where it is relative to the curl. The wave looks the same from the curl on every phone, so
  that is all it takes. src/surf/net.ts (packets, smoothing), src/surf/friends.ts (drawing), worker/room.js (relay, a free Cloudflare
  Durable Object behind the password). Friends are drawn 0.16 s late to hide a bad line. Nothing is sent while you are alone.
- Free limits a day: 100,000 requests, 20 messages count as one, so about 55 rider-hours; and about 28 hours of rooms being open.
- Riders pass through each other; scores are not shared yet.

## v0.39: the barrel ends; the front is reachable (Michael, 2026-12-21)
- From 20 m ahead of the curl the wave eases down (wave.ts shoulderK: to 40% of its height by 100 m) and the lip fades
  (spanAt: 0.56 pi by 82 m), so out in front it is a smooth open shoulder, not an endless tube. faceR(x, d) is the size everywhere.
- Pumping now adds speed up to 1.7x the wave (was 1.35x) and carving up to 1.9x (was 1.5x): pumping on the beat gets you 85-90 m
  ahead of the curl in 40 s (test "you can get out in front of the barrel").

## v0.40: a rolling wave with a short barrel, and rollovers (Michael, 2026-12-21)
- The barrel is now only by the curl: full tube to 9 m ahead, the lip shrinking away by 24 m, an open rolling face by 45 m; the wave
  lowers from 10 m ahead to 45% of its height by 70 m (wave.ts spanAt, shoulderK).
- Rollover: on the rolling part (span under 0.8 pi) racing up off the top takes you up and over the rounded top, out above the back of the
  wave, and back down onto the face. You only go over once you are up clear of the top (rollClear), so you never pass through water.
  Scored as "Rollover". The board tips over the top with you. The camera eases into the open air behind you during any air.
