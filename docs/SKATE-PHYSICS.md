# Descent v0.15: the skate rebuild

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
