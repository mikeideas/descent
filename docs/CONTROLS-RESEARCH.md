# Descent: controls research (Sky, Steep, phone and desktop)

Filed 2026-12-14. Trigger: Michael found the camera circling around the figure when turning, and asked for deep research on how Sky and Steep are controlled and adapted for PC and mobile. Labels: Verified (primary source), Reported (one outlet, forum or fan page), Estimate (my inference). Steep's exact PC key map was not found in a reliable source; do not treat it as known.

## What Sky does (touch, controller, PC)

- One verb, one button. Tap the right side to jump, hold to fly (Reported, Gamezebo). On a controller: left stick moves, right stick is camera, A taps to jump and holds to boost, D-pad up and down zoom the camera (Verified, thatgamecompany help centre).
- Touch is configurable: one-handed or two-handed play, inverted flight controls and inverted camera (Reported, AppGamer). Two-handed mode puts the d-pad on the left and camera on the right; a "Flip Sides" setting swaps them (Verified, thatgamecompany help centre).
- Touch is also its weak spot. Reviewers called the floaty movement hard to handle on a touch screen and the camera not fluid (Reported, Destructoid), said they fought the controls to aim the camera (Reported, MobileSyrup), and called it a technical marvel with unfortunate controls (Reported, 148Apps).
- PC: reached Steam early access on April 10, 2024, with cross-play and cross-progression (Verified, press release via Gematsu and Games Press). Keyboard and mouse or gamepad are supported, with a gamepad recommended by one reviewer (Reported, PC Gamer). Players on the Steam forum called the port a lazy copy of mobile and said holding Shift shows the mouse cursor (Reported, Steam community); on Mac, a two-finger trackpad swipe moves the camera (Reported, fan wiki).
- Lesson (Estimate): Sky's flight is a single hold button plus steering. The pain is the camera, not the verb. Descent should have no camera control on touch at all.

## What Steep and Riders Republic do (same Ubisoft Annecy team)

- Steep: wingsuit is steered with the left stick, and reviewers rated it among the simplest sports (Reported, Game Informer). Reviews called the snowboard and ski controls clunky, imprecise and sluggish (Reported, PC Gamer, bit-tech).
- A web guide says Steep supports keyboard and mouse with customizable controls (low quality source, unverified key list).
- Riders Republic ships controller presets named Racer, Steep and Trickster (Reported, Magic Game World guide), which shows the team kept Steep's scheme as an option. Its PC defaults: A and D steer, W accelerates, Space brakes, Left Shift changes stance, Q takes off in the wingsuit (Reported, same guide).
- Lesson (Estimate): even Ubisoft's PC default is WASD plus Space plus Shift plus one key. Descent needs fewer keys than that.

## Mobile and cross-platform control guidance

- Apple: virtual controls suit games with many actions or movement; reduce on-screen overlap by using in-game gestures; place buttons within easy reach and inside safe areas (Verified, Apple Human Interface Guidelines).
- Android: do not reuse touch-stick logic for physical analog sticks (Verified, Android developers). Lifting a thumb snaps a touch stick to the edge, which reads differently from a physical stick releasing (same page).
- Fixed vs floating stick: fixed is predictable, floating is more ergonomic with less clutter (Reported, Cursa). Design for thumbs, not fingers (Reported, Abratabia).
- Unity's advice: plan for two setups, touch and keyboard plus mouse, with a controller as an optional extra; keep the key list short (Verified, Unity blog).
- Common failure: dropping a console precision scheme onto a touch screen (Reported, Game Developer). Playtest alternatives early (Reported, Game Developer).

## Camera

- The camera is the real cause of what Michael saw. It was locked to the figure's heading, so every turn swung the whole view around him.
- Journey uses slow camera movement and automated rules to keep the experience calm and avoid motion sickness (Reported, third-party analysis). Unreal's third-person camera guidance describes camera lag and rotation lag as a "rubber band" follow (Verified, Unreal Engine tech blog).
- Fix shipped in v0.0.8 (Estimate on feel): the camera yaw follows the heading with a slow lag and is clamped so the figure never leaves view. Turning now swings the figure across the frame.

## Proposed Descent scheme (not yet decided)

| | Phone (landscape) | Desktop | Gamepad |
|---|---|---|---|
| Steer | left stick, left/right | A / D or arrow left / right | left stick |
| Pitch (nose up, down) | left stick, up/down | W / S or arrow up / down | left stick |
| Hop (on surface) and flare (in air) | big right button: tap hop, hold flare | Space or Shift | A button |
| Camera | automatic, lagged chase; no camera input | automatic; optional mouse look offset later | automatic; right stick look offset later |
| Settings to add | invert pitch, left-handed (flip sides), stick size, fixed or floating stick | invert pitch, mouse steer option | invert pitch |

Principles: one stick plus one button on every device (Sky's lesson); the camera never needs input; touch is not a copy of the keyboard; everything remappable later.

## Open questions and next steps

1. Does the touch stick feel right at its current size and the new turn rates? Needs a real phone test.
2. Tilt (gyro) steering as an option: not researched yet, and iOS needs a permission prompt. Research before building.
3. Floating versus fixed stick: build a toggle and let Michael pick.
4. Mouse: pointer-lock steering versus keyboard only. Defer until desktop playtest.

## Round 2: Sky flight mechanics (2026-12-14)

What the sources say (third-party guides and the developer FAQ; none give numeric speeds):
- Two air modes. Hover (flight) mode is for climbing, descending and precise landings, with weaker forward motion. Glide mode is for distance: airplane-like, faster, harder for tight turns. Glide holds altitude well and can climb on wind.
- In glide, pushing down dives and pushing up leaves the dive; in the mobile guide, slide up gains lift and slide down descends. Left/right steers. You always move forward.
- Entering glide: a quick forward flick at near top speed, or the flight toggle. Exiting: a quick backward flick, except inside updraft zones that force hover.
- Energy: each flap spends a cape wedge; recharge by touching light, creatures, clouds or friends. Tilting down then up gives a burst of glide speed, and flapping at that moment adds a boost.
- Landing from a jump: switching to glide just before touchdown keeps vertical speed as horizontal speed. On slopes the avatar slides, so ground travel feels like surfing.
- PC: Space jump, right mouse toggles flight/glide, W and S tilt in hover; PC players report that advanced tricks do not help there, and no in-game key remapping at the Steam launch.
- Touch: the left half of the screen is the move zone (thumb slide is the direction), right thumb is the camera; settings include one or two hands, invert flight, flip sides.

What it means for Descent:
1. Keep one stick for pitch and bank, and make pitch real: up gains lift and slows, down dives and speeds up (done in v0.0.11 with the wingsuit model below).
2. Carry slope speed through landings (done: tryLand keeps the along-slope speed and has no loss).
3. Sky's touch zone is the whole left half with the origin where the thumb lands: build a floating stick next.
4. A tap flap or burst on the right button is Sky's core air input; Descent has no energy, so add it only with a cooldown, and only if Michael wants it.

## Wingsuit calculations (v0.0.11 flight model)

Published studies of wingsuit aerodynamics: best lift-to-drag about 2.5 (up to about 3 in modern suits) at roughly 8 to 10 degrees angle of attack; stall somewhere between about 27 and 47 degrees depending on the study, with drag rising sharply toward stall; a flare trades airspeed for lift and can gain a little height, only briefly, and high-performance suits get a forward speed slingshot. A zoom climb is the same trade: kinetic energy into height with no thrust.

Model (point mass, `src/flight.ts`): the stick sets angle of attack (neutral 3.5 degrees = steep, fast glide; pull to 27; push to about minus 7), lagged. Lift coefficient is linear (0.06 per degree) to a 32 degree stall, then falls. Drag coefficient is 0.12 plus 0.10 CL squared plus 0.6 sin squared of alpha. Lift acts perpendicular to the flight path. Gravity is 1.6x real for arcade speed, with the dynamic-pressure constant scaled to match. Near stall speed (under about 45 to 75 units/s) the wing unloads and the nose drops, so a pull-up can never turn into a hover. Banking turns the heading at up to 2.6 rad/s and costs a little speed.

Measured in the headless sim: hands-off glide cruises at about 150 units/s on the steeper mountain; a held dive reaches 220; a pull from cruise zooms up then falls away; the whole centre-line descent takes about 2 minutes.

## Sources (round 2)

- Sky: huhulog.net Sky flying guide; gameplay.tips Sky controls FAQ; appgamer.com Sky how to play; steamcommunity.com guide 3645023517 (Move-Tech); thatgamecompany.helpshift.com FAQ 494 and 375; re-actor.net Sky tips; gameranx.com Sky beginner tips; steamcommunity.com Sky PC threads
- Wingsuit: Ferguson, Washington University in St. Louis, CFD analysis of an idealized modern wingsuit (stall 12 degrees 2D, 47 degrees 3D, max CL 2.73); Sepahvand et al., An aerodynamic investigation of a Wingsuit (stall about 34 degrees, best L/D near 10 degrees); wind tunnel testing of a novel wingsuit design (CL max 2.4, L/D about 2.5); skydivemag.com wingsuit flare and speed-to-fly articles; base-book.com speed to fly; wikipedia.org Wingsuit flying and Zoom climb

## Sources (round 1)

- Sky: thatgamecompany.helpshift.com FAQ 494 (controller bindings) and 375 (two-handed mode, Flip Sides); gamezebo.com Sky review; appgamer.com Sky guide; destructoid.com Sky review; mobilesyrup.com Sky game of the week; 148apps.com Sky review; gematsu.com Sky PC early access; gamespress.com Sky PC press release; pcgamer.com Sky Steam demo; steamcommunity.com/app/2325290 PSA thread; sky-children-of-the-light.fandom.com iOS and macOS information
- Steep and Riders Republic: gameinformer.com Steep preview (2016/06/19); pcgamer.com/steep-review; bit-tech.net Steep review; magicgameworld.com Riders Republic controls guide; ora.it.com can you play Steep on the keyboard (low quality)
- Mobile guidance: developer.apple.com/design/human-interface-guidelines/game-controls; developer.android.com/games/sdk/game-controller/common-pitfalls; unity.com/blog/video-game-controls-phone-or-computer; cursa.app touch controls for mobile games; abratabia.com best mobile controls; gamedeveloper.com virtual dual stick controls usability and mikey shorts case study
- Camera: unrealengine.com tech blog six ingredients for a dynamic third person camera; psalms77.github.io Journey camera analysis (third party)

## Motion capture sources (2026-12-14)
Free, commercial use OK, no attribution unless noted. Nothing downloaded yet.
- Quaternius Universal Animation Library 2: CC0, 130+ clips incl. parkour, glTF/FBX (fits Three.js directly). https://quaternius.com/packs/universalanimationlibrary2.html
- Mixamo (Adobe ID needed): free for commercial games if the animation files are not redistributed on their own. https://www.mixamo.com
- CMU Mocap Database (2,000+ clips, free incl. commercial; RancidMilk FBX conversion): https://rancidmilk.itch.io/free-character-animations
- Rokoko free sports pack (12 clips) and Motion Library (150 free moves): https://rokoko.com/resources/rokoko-mocap-12-free-sports-animations
- Reallusion ActorCore (some free), MoCap Online free sampler.
- Surf/snowboard: only a paid pack found (CGTrader snow board animations, 50+). No free surf mocap found; plan is a procedural surf stance blended with mocap jumps, vaults, landings and falls.
