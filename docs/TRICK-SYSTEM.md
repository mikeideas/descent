# Dual-stick trick system (v0.9.0, 2026-12-19)

Each thumb stick is one foot on the board, the scheme Skater XL made standard and that other skate games copy. This is original code (`src/tricks.ts`, tests in `src/tricks.test.ts`), built from a public study of how that game plays. Below: the spec as implemented, the controls on each device, and what is not in yet.

## Controls

| Action | Phone | Keyboard | Gamepad |
| --- | --- | --- | --- |
| Left foot (nose, regular stance) | left stick (anywhere in the left half) | W A S D | left stick |
| Right foot (tail) | right stick (anywhere in the right half) | I J K L | right stick |
| Easy ollie | tap the right stick, or the OLLIE button | Space | A |
| Grab (in the air) | hold the OLLIE button | hold Space | hold A |
| Squirrel suit | double tap the right stick or OLLIE button | double tap Space, or hold Shift | double tap A |
| Boost (stardust) | BOOST button, or a quick tap on the left stick | B | B |
| Get off / back on the board | GET OFF button | E | X |

## How each move works

- **Carve:** both sticks the same way sideways (turn rate follows the smaller one). One stick alone also steers, at 70%.
- **Powerslide (brake):** sticks pushed opposite ways sideways (toward or away from each other).
- **Ollie:** pull the tail stick (right) all the way down, then let it go or flick it back up. The snap back is the pop.
- **Nollie:** push the nose stick (left) all the way UP, then let it go.
- **High pop:** while set up, pull the other stick the opposite way (for an ollie: both sticks down). Strength rises instantly and fades at 5 per second.
- **Kickflip / heelflip:** after the pop (or during the setup, kept 0.3 s), flick the flip foot sideways. Toward the heel side (left) = kickflip; toe side (right) = heelflip. The flick must be faster than 8 stick-units per second and angled 15 to 150 degrees from straight up (a straight up or down flick is not a flip). Window: 0.12 s after the pop, plus 0.08 s once a flip is seen. A whip all the way across in one frame (over 45 units/s, near sideways) = double flip.
- **Shove-it:** sweep the pop foot sideways while set up (or in the window). Heel side = backside, toe side = frontside. A sweep past 0.85 = 360.
- **Combos:** kickflip + backside = varial kickflip; + big backside = 360 flip; kickflip + frontside = hardflip; heelflip + frontside = varial heelflip; + big frontside = laser flip; heelflip + backside = inward heelflip.
- **Body spin:** in the air, both sticks the same way sideways; up to 7 rad/s. **Pre-wind:** both sticks set up for over 0.2 s, then the flip stick sideways charges a spin that starts at the pop.
- **Catch:** after the window and 0.15 s, each stick back near centre catches with that foot. Both feet caught and the board within 35 degrees of flat = caught; it then settles flat.
- **Tweak:** once caught, both sticks tilt the board: up/down = nose and tail tweak, apart = roll, together = shifty.
- **Grab:** hold the grab control while caught. Nose tweaked down = Nosegrab, tail down = Tailgrab, shifty = Stalefish, otherwise Indy.
- **Land:** if not caught, the board more than about 89 degrees off flat, or the body more than 60 degrees off the line, you bail: the combo is lost and you slow right down. Odd half spins land fakie.
- **Manual / nose manual:** tail stick gently down (0.15 to 0.75), or nose stick gently up. Score comes after 0.8 s.
- **Pump:** tail stick up or nose stick down, then release on the back side of a hill: the drop turns into speed.
- **Scoring:** 100 + 150 per flip + 100 per half shuv + 120 per half spin + grab (80 + 140 per second held) + 60 for a nollie, times the flow multiplier.

## Not in yet (next)

- Grinds and slides: there are no rails or ledges in the world yet. The research for them is below.
- Goofy stance switch and switch riding. The mocap is regular; fakie is drawn by turning the rider.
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
