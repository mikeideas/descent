# Descent skate build

## v0.20.0 (2026-12-19): what Skater XL cloners share for free
Michael: "Dig more into how people clone Skater XL and use what they have online free." A 39-source study covered devlogs (GRAIL,
SPOOKJUMP, KevKev), the decompiled Skater XL rider code, active-ragdoll libraries, free asset libraries (Mixamo, Sketchfab, Fab,
Unity, Rokoko, ActorCore, BlendSwap, OpenGameArt, Kenney, Quaternius, Mesh2Motion) and video-mocap tools.

**Finding:** nobody shares free, openly licensed skate trick animation. Skater XL itself is mocap, then stick-driven foot IK (Final IK), then a PuppetMaster physics puppet.

**Usable free assets (CC0, verified downloads):**
- Quaternius UAL 1 and UAL 2. UAL 1 is our rider's own rig.
- Mesh2Motion (UE-style rig, balance/jump/fall/get-up clips).
- Kenney Mini Skate (skatepark kit, if we ever add a park).

**Usable free code:** three.js IK, Spring-It-On (MIT), and the active-ragdoll patterns in ragdom (MIT) and sendell-motion (Apache-2.0).

**Not usable:**
- Sketchfab skaters: account needed, and some are rips.
- Mixamo: Adobe login needed, and raw redistribution is banned.
- Bandai Namco mocap: non-commercial.
- GVHMR and SMPL-based video mocap: no licence for this use.

**Used now:** a bail plays the rig's own CC0 Roll clip. The rider faces the way they were rolling, tumbles forward and comes up on their feet, then steps back on the board.

**Next if resumed:** a hand-keyed CC0 pose library on this rig (stance, crouch, pop, tuck, catch, absorb, leans, push, manuals) blended under the IK and springs, then a light ragdoll for bails (recommended plan in the session transcript).

## v0.19.0 (2026-12-19): the full Skater XL control map (reverts, kicks, camera views)
Michael: "Reverts, views and kick are still bad. Look for ALL the controls of Skater XL and copy them; then Session, but prioritise
Skater XL." Research: 18 Skater XL sources (decompiled early-access code, XXLMod3's reimplementation of the 1.x states,
BabboSettings camera code, XLShredLoader, walking and fro mods, Steam patch notes 0.0.5 to 2024, Steam threads, reviews) and 8 Session sources.

**Pad map (Skater XL):**
| Input | Action |
|---|---|
| Sticks | Feet |
| LT / RT | Turn, spin, pre-wind, rotate in a slide |
| A | Right-foot push |
| X | Left-foot push (mongo when it's the front foot) |
| B | Brake |
| LB / RB | Grabs |
| Y | Camera view (SXL used Y for its pin mover) |
| D-pad left / right | Camera shoulder |
| D-pad down | Set respawn |
| D-pad up | Respawn |
| Back | Swap stance and respawn |
| Start | Menu |

**Keys:** WASD and IJKL feet, Q / E turn, Space and Shift push, X brake, U / O grabs, V view, [ ] shoulder, P pin, Backspace respawn.
**Touch:** VIEW and ◀▶ next to MENU; respawn buttons in the menu.

**Reverts:**
- Push the sticks opposite ways (past 0.3) above 0.7 m/s, or above 0.3 m/s within 0.15 s of landing.
- The board yaws toward (front x − back x) × 112° at 6/s, and the triggers add 5.2 rad/s of rotation.
- Let go past 90° and the board completes the revert: you ride fakie (or back to regular), "Revert" scores +25, or +50 on the trick you just landed.
- Short of 90° it swings back.
- Turning is locked 0.15 s after a revert; the camera follows slowly through slides and reverts.

**Kicks:**
- Under 0.5 m/s a turn is a kickturn: the weight moves 7 cm toward the back truck, the nose lifts about 6°, and you pivot at the turn rate.
- Pushes: A is the right foot and X the left. The front foot is a mongo push and is drawn stepping with the front leg.
- Held past 0.2 s, pushes chain a quarter quicker. The first push from a standstill is x1.4.

**Camera views:**
| View | Setup |
|---|---|
| Low filmer (default) | 0.3 m up, 1.55 m back, FOV 70 |
| Follow (SXL normal) | 1.25 m up, 2.6 m back, FOV 60, 10/s follow |
| First person | From the head |
| Board cam | Low behind the tail |

- Shoulder offset 0.18-0.26 m. Regular starts on the right shoulder, goofy on the left; the swap lerps at 4/s.
- The camera does not turn in the air, and height follows 42% of the jump.

**Manual:** starts after the stick is held in the band for 0.27 s (Skater XL's 16 frames).

## v0.18.0 (2026-12-19): low camera, no zoom, clothes rebuilt on game-engine cloth rigging
Michael: closer and lower, a camera a foot off the ground; fix the clothes again; keep doing deep dives on open-source clothing
rigging; no double-tap zoom.

- **Camera:** 0.3 m up, 1.55 m behind (+ up to 0.35 m with speed), FOV 70 (+6 with speed). It aims about 0.75 m up the rider, and the smoothing doesn't depend on frame rate.
- **No zooming:** the viewport is set to user-scalable=no, iOS pinch gestures are blocked, and a quick second tap that isn't on a button is blocked.
- **Clothes (cloth.ts):** a 41-source study of cloth rigging, covering NvCloth source, PhysX/APEX, Unreal Chaos, Magica Cloth 2, Obi, Unity, the XPBD and small-steps papers, Long Range Attachments, Ten Minute Physics, the three.js compute cloth, and Ubisoft and Alan Wake talks. What came out of it:
  - Each particle follows an animated target carried by bone rings (chest, waist and hips for the shirt; thigh, knee and ankle for the trousers).
  - A hard max distance limits how far a particle may leave its target: 0 on the top two rows, up to 6.5 cm at the shirt hem, 1 cm through the knee and 5 cm at the ankle.
  - A backstop stops cloth sinking toward the body. Colliders are 5 mm thinner than the body.
  - Rest lengths follow the skinned shape (70% per frame), so a crunch or a bent knee shortens the garment instead of pleating it.
  - Hoops are one-sided: stiff when stretched, soft when squeezed.
  - 4 substeps per frame, with targets gliding across them.
  - The cloth feels 28% of the character's world motion (40% vertical), with a 5 m/s relative speed clamp and a teleport reset.
  - Denser rings: 22 around the shirt, 14 around each trouser leg.

## v0.17.0 (2026-12-19): joint-spring body layer
Michael: "make it look like Skater XL and skate 4, this guy doesn't move like that, use a body joint rig from GitHub for the best
skating animations." I searched GitHub and the open mocap sources again and found no freely licensed set of skate trick
animations. The only open skate mocap is CMU subject 134 (cruising only), which was tried in v0.8 and looked wrong.
Paid or account-gated options: Mixamo (free with an Adobe login, has skateboarding clips) and Reallusion ActorCore "Skateboard" (paid).

What was built instead is the physics layer Skater XL runs on top of its mocap (`motion.ts`, joint springs):
- The torso tips with inertia against braking, pushing and turns (spring k 80, damping ratio 0.42).
- Landings and pops fold the back and throw the arms down.
- The head counter-rotates to keep the eyes steady.
- Arms rest asymmetrically (front arm forward, back arm behind) with relaxed forearms.
- Deeper knee bend and a wider stance.

## v0.16.0 (2026-12-19): body motion, loose clothes, mechanics pass
Michael: "Mechanics seem fine but refine them extensively and adjust the mocap of the body and flowy clothing in up and down jumping."

**Body motion** (`src/skate/motion.ts`, tested in `motion.test.ts`): the hips are a spring-damper (stiffness 260, damping ratio 0.55), so moves carry weight. A trick plays in six beats:
- **Wind-up:** hips sink 0.20-0.33 m, the back rounds, arms draw back, eyes go to the board.
- **Pop:** legs extend sharply and the arms swing up and forward, about to shoulder height.
- **Tuck:** 0.08 s later the knees come up 0.16-0.26 m (the board rises with the feet) and the arms go out for balance.
- **Spot:** in the last 0.18 s before touchdown the legs reach for the ground.
- **Absorb:** the knees take the impact, sinking deeper the harder the landing.
- **Recover:** back to the riding stance in about 0.4 s.

The arms also sway against carves, the shoulders lead spins, and the board wobbles after a sketchy landing.

**Clothes** (`src/skate/cloth.ts`): a loose tee (chest to below the hips, 18 x 8 particles) and two baggy trouser legs (mid-thigh to ankle, 12 x 9, tied loosely at the cuff). They use Verlet cloth in world space with still-air drag and capsule colliders on the torso and legs. Hems lag on the pop, flare on the drop and stream back with speed. `#noclothes` turns them off.

**Mechanics:**
- The pop now leaves the ground 0.06 s after the release (Skater XL), with the tail snap shown.
- Deck roll follows the real lateral acceleration (tan = v x yaw rate / g).
- The first push from a standstill is stronger (1.35x).
- When slow, pivots lift the nose.
- Crooked landings count as "Sketchy" for half points and break the combo.
- Clean landings build a combo bonus (+10% per trick, up to +100%).
- Flips are capped at the real 2.4-3.6 rev/s.
- Feet ease between spots (catch about 50 ms).
- On a bail the board shoots off and the rider stands on the ground.
- Hard landings dip the camera.

**Sound** (`src/skate/sound.ts`, synthesised): wheel roll rising with speed, slide and brake scrape, pop crack, landing slap.

# v0.15: the skate rebuild

v0.15.0 (2026-12-19) replaces the game with a skate-only build written from scratch in `src/skate/`. It has flat, empty concrete, a plain rider (no ghillie suit, wingsuit or mountain), a real-size street board, and controls modelled on how Skater XL plays: one stick per foot. The look, name, levels and art are our own; only the control ideas follow the genre. The old game is still served at `/legacy.html` (source `src/main.ts`, untouched).

## Research behind it: 130 sources read
Three parallel studies on 2026-12-19:
- **Skater XL mechanics, 46 sources.** Official pages, reviews, Steam discussions, mod docs, and decompiled early-access player code (github VanSkateren/Board-Horde, `Skate4/`).
- **Open-source clones, 38 repos read in code.** Includes nklunder/skate-sim (Godot, Session-style), iamtew/Noisses (browser, Three.js), WalterAHulsebos/Board-Hore_Unchained (decompiled Skater XL era), XXLMod/XXLMod3, XLShredLoader, BabboSettings, SessionOpenMP, and skate.-style gesture engines.
- **Real skateboard physics, 46 sources.** Varszegi/Takacs/Stepan truck and stability papers, Kremnev & Kuleshov, Frederick 2006 ollie forces, a Vicon ollie kinematics study, WPI brake data, truck and wheel specs, and skate./THPS dev interviews.

YouTube transcripts were rate-limited (429), so video tutorials barely count above. The full lists of what was read live in the session transcript; the decompiled code is in the session scratchpad.

## Constants (src/skate/sim.ts `P`) and where they come from
| What | Value | Source |
|---|---|---|
| Board | 0.808 x 0.203 m deck, 0.362 m wheelbase, 53 mm wheels, deck top 0.105 m | industry specs (M) |
| Ground turn | yaw rate eases to 3 rad/s x input at 16 rad/s², same at any speed | Skater XL BoardController.AddTurnTorque (code) |
| Turn cap | v x yaw rate <= 1.3 g | arcade choice above real urethane grip (~0.75 g) |
| Crouched turn | x0.3 while setting up a pop; x0.8 in a manual | SXL 0.5, Session clone 0.2 |
| Rolling | Crr 0.009 + drag 0.0045 v² | assumed Crr (no measurement exists); CdA ~0.6 m², 75 kg |
| Push | +1.8 m/s per stroke at low speed, fading to 0 at 7 m/s; 0.62 s stroke; hold to chain | SXL topSpeed 7 m/s; clones 2.0-2.4 m/s per push |
| Brake | 2.6 m/s² | measured foot braking 1.6-3.1 m/s² |
| Powerslide | mu 0.55 x 0.55 g | urethane sliding 0.3-0.6 |
| Ollie | 3.0 m/s take-off (0.46 m, 0.61 s); high pop +0.8 m/s (0.72 m) | v0 = sqrt(2gh), g = 9.81 |
| Tail strike | about 31° nose-up at the pop | derived 30-38° from kick and truck height |
| Flip | 2.4-4.6 turns/s, faster with a faster flick | SXL flip speed = stick speed x multiplier; real kickflip 3-4 rev/s |
| Double flip | needs a straight sideways flick faster than 70 stick units/s | raised from 45 because phone thumbs flick fast |
| Manual band | 25-78% of a stick's pull | widened for thumbs on glass (SXL 40-95% on a pad) |
| Landing | clean within 0.45 rad of the travel line (forward or fakie), bail past 1.45 rad | SXL corrects up to about 90° |
| Camera | 2.25 m behind (+ up to 0.6 m with speed), 1.05 m up, FOV 60 widening 6° with speed, height follows 42% of the jump | SXL follow cam, BabboSettings, clone chase booms |

## Controls (regular; goofy mirrors, set in MENU)
- **Feet:** left stick = front foot, right stick = back foot.
- **Push and brake:** PUSH (hold to keep pushing; pad A, Space). BRAKE (pad B, X).
- **Turn:** both sticks the same way sideways, or LT / RT, or keys Q / E. When slow, the same input pivots the board on the spot.
- **Ollie:** back stick down past 80%, then let it snap back (on a phone, lift the thumb).
- **Nollie:** front stick up, then let go. Pull the other stick down too for a higher pop.
- **Flips:** flick the front stick out as you pop, heel side = kickflip, toe side = heelflip. Swinging the back stick sideways during the pop is a shove-it; combine them for varials, hardflips and 360 flips.
- **Manual:** back stick gently down while rolling.
- **Powerslide:** sticks toward or away from each other.
- **Air:** both sticks sideways spin the body; the catch is automatic; GRAB buttons (LB / RB) grab.

## Files
- `src/skate/sim.ts`: board physics and landing (pure, tested in `sim.test.ts`).
- `src/skate/tricks.ts`: the stick reader (pop, flick, scoop, catch, grabs, trick names), carried over from v0.14 with flick-speed flip rates.
- `src/skate/rider.ts`: plain-clothes mannequin, procedural stance, two-bone IK feet onto the deck.
- `src/skate/board.ts`: the street board.
- `src/skate/world.ts`: flat concrete, grid, sky, sun.
- `src/skate/input.ts`: touch sticks and buttons, pad, keys.
- `src/skate/main.ts`: loop, render, camera, HUD, menu.

## Not done yet (next candidates)
- Catch on stick re-centre as an option (SXL's real model; auto-catch stays the default).
- Per-foot pivot tweaks in the air.
- Ragdoll bails.
- Directional pop.
- Reverts.
- Obstacles (Michael asked for nothing in the world for now).

## v0.24 (2026-12-20): kickturns and reverts reworked, asset hunt

Michael: make the kicking and reverts work better; dig for assets before building.

**Asset hunt (one research pass, ~30 sources).** No free kickturn, revert or powerslide clip exists under a usable licence. Checked:
- CMU 134: no kick, revert, slide or 180 trial.
- Kenney Mini Skate: CC0 but low-poly.
- Quaternius UAL2: CC0, no skate clips.
- Rokoko free sports pack: sign-up needed, clips unnamed.
- Mixamo: no raw redistribution.
- HUSKY, Bandai Namco: CC BY-NC.
- AMASS: no redistribution.

Free CC0 sounds exist on Freesound (powerslide 581378, tail kick 540777). They are not downloaded: Freesound needs a login. Both moves are therefore built in code, with numbers from Dj-Shortcut/rust-skate-mod (Apache-2.0; numbers only, no code copied).

**Kickturn.**
- Under 1.0 m/s, asking for a turn shifts the weight to the tail: 0.2 s in, 0.16 s out, drawn through a smootherstep.
- The nose lifts 15 degrees. The board pivots on the back truck (the centre swings round the rear axle) at 5 rad/s.
- The nose slaps down with a tap sound.
- Alternating sides within 0.6 s (tic-tac) adds 0.28 m/s at walking pace.

**Revert.**
- Hold a turn at touchdown, or within 0.2 s of landing a trick, above 1 m/s.
- The board commits to a 180 at 10.5 rad/s (600 deg/s, 0.3 s), with a scrape at the start and the shoulders leading.
- You roll away fakie; +50 on the trick.
- The flat-ground powerslide revert (opposite sticks, release past 90 degrees) still works.

**Board on the ground.** Any pitch (kickturn, manual) lifts the board's middle so the loaded truck's wheels stay on the concrete.
