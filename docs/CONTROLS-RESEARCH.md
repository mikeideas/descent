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

## Sources

- Sky: thatgamecompany.helpshift.com FAQ 494 (controller bindings) and 375 (two-handed mode, Flip Sides); gamezebo.com Sky review; appgamer.com Sky guide; destructoid.com Sky review; mobilesyrup.com Sky game of the week; 148apps.com Sky review; gematsu.com Sky PC early access; gamespress.com Sky PC press release; pcgamer.com Sky Steam demo; steamcommunity.com/app/2325290 PSA thread; sky-children-of-the-light.fandom.com iOS and macOS information
- Steep and Riders Republic: gameinformer.com Steep preview (2016/06/19); pcgamer.com/steep-review; bit-tech.net Steep review; magicgameworld.com Riders Republic controls guide; ora.it.com can you play Steep on the keyboard (low quality)
- Mobile guidance: developer.apple.com/design/human-interface-guidelines/game-controls; developer.android.com/games/sdk/game-controller/common-pitfalls; unity.com/blog/video-game-controls-phone-or-computer; cursa.app touch controls for mobile games; abratabia.com best mobile controls; gamedeveloper.com virtual dual stick controls usability and mikey shorts case study
- Camera: unrealengine.com tech blog six ingredients for a dynamic third person camera; psalms77.github.io Journey camera analysis (third party)
