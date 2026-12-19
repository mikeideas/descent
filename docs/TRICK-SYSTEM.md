# Dual-stick trick system (v0.14.0, 2026-12-19)

Each thumb stick is one foot on the board, the scheme Skater XL made standard and that other skate games copy. This is original code (`src/tricks.ts`, tests in `src/tricks.test.ts`), built from a public study of how that game plays. Below: the spec as implemented, the controls on each device, and what is not in yet.

## Controls

**v0.14.0 (Michael's test: the turn pads did not work for him):**
- **Turning is both sticks pushed the same way sideways**, on the ground and in the air (spin). The triggers and tilt also still work. One stick alone just slides that foot, and sticks pushed opposite ways are the powerslide. The turn pads are gone.
- **Flat ground is the default world:** a level plain with the kickers, gates and rails, and ranges far off. PUSH (the old BOOST button, B, pad B) kicks you toward about 12 m/s. MENU > Where switches to the mountain (it reloads the page). Hash `#flat` / `#mountain` overrides for testing.

The v0.13.0 notes below are kept for history; where they differ, the v0.14.0 notes above win.

**v0.13.0 brought the controls to Skater XL's actual rules.** The changes:
- **Each stick is the foot on its side.** The left stick is the left foot and the right stick is the right foot. It is not a fixed front/back mapping.
  - Regular: the left foot is on the nose, so the left stick is the front foot.
  - Goofy (set in MENU): the right stick is the front foot and the left stick pops. Sideways is mirrored, so flicking the front stick outward is a kickflip in either stance.
- **The sticks never steer or spin.** Turning on the ground and spinning in the air are on the triggers only, LT/RT. On a phone, the triggers are two turn pads between the sticks, or tilting the phone (chosen in MENU).
- **The catch is automatic** once the flip and scoop finish. Landing while the board is still turning is a bail.
- **Board tilt in the air:**
  - Sticks up/down tilt the nose and tail.
  - Both sticks the same way sideways roll the board onto an edge.
  - Both sticks outward or inward give a shifty (outward turns the toes toward the line).

| Action | Phone | Keyboard | Gamepad |
| --- | --- | --- | --- |
| Left foot (front in regular, back in goofy) | left thumb stick, resting low in the bottom-left corner (follows your thumb in the left half) | W A S D | left stick |
| Right foot (back in regular, front in goofy) | right thumb stick, low in the bottom-right corner | I J K L | right stick |
| Turn / spin (the triggers) | the two turn pads between the sticks, or tilt the phone | Q / R | LT / RT |
| Grab, left / right hand | GRAB, top-left / top-right | U / O (or hold Space in the air) | LB / RB |
| Easy ollie | tap either stick | Space | A |
| Squirrel suit | double tap a stick | double tap Space, or hold Shift | double tap A |
| Boost (stardust) | BOOST, beside the right grab | B | B |
| Off board / call the board back | OFF BOARD, beside the left grab | E | X |
| Menu (stance, steering, controls) | MENU, top centre | Esc / M | Start |

## Camera

The skate camera follows Skater XL's gameplay camera, as seen in its gameplay screenshots. It sits close behind the line of travel at about knee-to-hip height with a wide lens, so the skater fills most of the frame and the board sits near the bottom. It holds its heading in the air and turns after the landing. Flying (wings or the foot glide) eases out to the high chase view.

## Body (being.ts skatePose)

The CMU mocap is no longer used on the board (v0.13.0). Retargeted, it stood the rider upright with straight legs and both feet bunched on the tail. The stance is now posed procedurally on the standing base animation:
- **Stance:** side-on, chest to the toe edge (regular faces +x, goofy -x), hips opened 10 degrees toward the nose.
- **Legs:** knees always bent at least 0.42 units and pushed out over the toes (the leg IK aims them that way). Each foot is turned flat along the deck, toes to the toe edge, with the front foot angled about 17 degrees toward the nose.
- **Upper body:** the back bends over the toes as the rider crouches. The chest and head turn to look down the line over the front shoulder.
- **Arms:** loose, with soft elbows. They are thrown out for balance in the air; a grabbing hand still reaches for the board.
- **Test hooks:** `#still&pose=...&bare` hides the suit strands; `&side&toeside` views from the front. Use a full reload (a changed `?query`) because a hash change alone does not reload the page.

## Feet (each stick moves its foot) - being.ts footTargets

Studied from how Skater XL moves the feet: parameters read from the XXLMod3 mod source and from a decompile of an early-access build posted on GitHub (behaviour and numbers only; no code used).
- **Rolling and setting up:** each foot is planted on its spot and its stick slides it about 5 cm (0.13 units) across the board and along it. The foot setting up the pop does not slide along. The feet ease toward their targets at about 10/s.
- **Popped and released:** the sideways range jumps to about 50 cm (1.27 units). The flicking foot kicks off the toe or heel edge, following its stick, and lifts; the front foot drags toward the nose; the scooping foot sweeps with its stick. Both stay free until that foot catches.
- **Catch:** each foot plants again on its spot as its stick returns to the middle.
- **Caught in the air:** the feet are locked across and only slide a little along; the sticks tweak the board under them.
- **Crouch (centre-of-mass height, metres):** riding 1.042; setup 0.79, sinking to 0.684 with pop strength (both sticks down); manual 0.95; grind 0.89; powerslide 0.94; a landing absorbs down to about 0.86.
- **Manual angle:** 15 degrees, plus (stick past half) x 15, plus the other foot's stick x 10.
- **Test hook:** `#still&pose=setup|flick|catch|grab` freezes a pose; add `&side` for a side view.

## Grinds and slides (src/rails.ts)

Rails on posts and concrete ledges sit along the run, about every 260 m, on stretches where the ground runs straight under them. As in Skater XL there is no grind button: come down onto one and the trick is read from the board's angle to it and the sticks:
- **Board along the rail:** 50-50; tail stick down = 5-0; nose stick up = nosegrind.
- **Board 12 to 55 degrees off:** nose stick up = crooked; tail stick down = smith; otherwise feeble.
- **Board across it (spin about 90 degrees in the air first):** boardslide on a rail, lipslide on a ledge.
- **Front or backside:** the side the board is turned to.
- **Points:** they grow with the time on the rail.
- **Getting off:** pop out with the usual ollie gesture, or roll off the end. A flip or shove-it into the rail scores as it locks on; landing on a rail uncaught is a bail.

## How each move works

- **Turn:** the triggers only (turn pads or tilt on a phone). Sideways on a stick just slides that foot.
- **Powerslide (brake):** sticks pushed opposite ways sideways (toward or away from each other).
- **Ollie:** pull the tail stick (right) all the way down, then let it go or flick it back up. The snap back is the pop.
- **Nollie:** push the nose stick (left) all the way UP, then let it go.
- **High pop:** while set up, pull the other stick the opposite way (for an ollie: both sticks down). Strength rises instantly and fades at 5 per second.
- **Kickflip / heelflip:** after the pop (or during the setup, kept 0.3 s), flick the flip foot sideways. Toward the heel side (left) = kickflip; toe side (right) = heelflip. The flick must be faster than 8 stick-units per second and angled 15 to 150 degrees from straight up (a straight up or down flick is not a flip). Window: 0.12 s after the pop, plus 0.08 s once a flip is seen. A whip all the way across in one frame (over 45 units/s, near sideways) = double flip.
- **Shove-it:** sweep the pop foot sideways while set up (or in the window). Heel side = backside, toe side = frontside. A sweep past 0.85 = 360.
- **Combos:** kickflip + backside = varial kickflip; + big backside = 360 flip; kickflip + frontside = hardflip; heelflip + frontside = varial heelflip; + big frontside = laser flip; heelflip + backside = inward heelflip.
- **Body spin:** in the air, the triggers; up to 7 rad/s. **Pre-wind:** both sticks set up for over 0.2 s, then the flip stick sideways charges a spin that starts at the pop.
- **Catch:** automatic, as in Skater XL. Once the flick window is over and the board has finished its flip and scoop, the feet catch it. Flip speed is 3 turns/s and scoop speed is 3.4 half turns/s, so a 360 flip finishes within a high pop.
- **Tilt:** once caught, the sticks tilt the board: up/down = nose and tail, same way sideways = roll onto an edge, outward or inward = shifty.
- **Grab:** hold the grab control while caught. Nose tweaked down = Nosegrab, tail down = Tailgrab, shifty = Stalefish, otherwise Indy.
- **Land:** if the board is still flipping, the board more than about 89 degrees off flat, or the body more than 60 degrees off the line, you bail: the combo is lost and you slow right down. Odd half spins land fakie.
- **Manual / nose manual:** tail stick gently down (0.15 to 0.75), or nose stick gently up. Score comes after 0.8 s.
- **Pump:** tail stick up or nose stick down, then release on the back side of a hill: the drop turns into speed.
- **Scoring:** 100 + 150 per flip + 100 per half shuv + 120 per half spin + grab (80 + 140 per second held) + 60 for a nollie, times the flow multiplier.

## Not in yet (next)

- Grind balance and lean, stalls, and pop-out direction (the triggers in Skater XL).
- Revert out of a powerslide (Skater XL: rotate past halfway and release), forward flips, flick angle tilting the flip axis.
- Late flips, primo, foot-off and no-comply (stick clicks).
- Proper board-flip animation on the body (the rider's legs tuck and the feet hover over the spinning board; there is no hand-authored flick).

## Research notes (what the study found)

- Setup: tail stick past 0.8 down, or nose stick past 0.8 up, or magnitude over 0.8 with setup over 0.325. Easing back slowly cancels.
- Pop force is about 3, with a high-pop multiplier of 0.5, so a full high ollie is about 1.15 times a plain one. Descent uses a wider range (7.5 to 13 units/s) because the world is bigger.
- Flip speed follows the flick speed and keeps rising if the stick keeps accelerating.
- In the air the board yaw follows the body. The camera stops turning in the air and waits for the landing.
- Grinds are picked from the board's angle at contact (50-50, 5-0, nosegrind, crooked, boardslide, lipslide, smith, feeble, nose and tail slides, blunts), with no grind button. Pop-out is a stick flick faster than 15 units/s.
- Mod-default numbers: gravity -9.8, pop 3, max spin 7 rad/s, push 8.

Sources: Skater XL official patch notes (Steam news API, app 962730); DawgVinciSXL/XXLMod3 and froquede/skaterxl-fro-experimental-mod (GitHub, read for parameters only, no code used); Screen Rant flip and grind guides; Engadget review; PlayStation Blog; skatebit.app stats.
