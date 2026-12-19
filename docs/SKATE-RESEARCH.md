# Skate game look and motion: what to learn (2026-12-18)

Studied: Skater XL, Session: Skate Sim, skate. (EA). "Reskate" is not a game: ReSkate is a GPLv3 launcher/mod tool for EA's skate., nothing to reuse. None of the three studios publish their animation pipeline; what follows is from interviews, wikis and devlogs (sources below). Unverified points are marked.

## How they look
- **Session:** a fish-eye "mini-DV" filmer lens is the signature look; replay editor and filmer mode. Its motion blur comes from Unreal TAA and players dislike it.
- **skate.:** stylised, not photoreal; ships on iOS and Android. Motion blur and depth of field are optional settings, often turned off.
- **Skater XL:** photogrammetry characters and gear with the baked lighting removed, so they respond to dynamic light.
- **Cheap on phones:** low close chase camera, wide FOV (80 to 100) with a slight fish-eye or vignette, one sun plus sky light, a tight shadow box round the rider, tone mapping and a colour grade, spinning wheels, instanced dust and sparks, speed lines only while boosting. Skip TAA and depth of field.

## How they move
- **Skater XL:** the player drives a physics board; the body comes from pro mocap (Walker Ryan, Alexis Ramirez) cleaned and sliced into fragments that a runtime system recombines. Foot IK not documented (unverified).
- **Session:** physics on trucks and all four wheels; ragdoll bails; Unreal 4.
- **skate.:** animation-led; tricks are authored with body and board keys together; ragdoll bails.

## Open source worth reading (licence)
- swift502/Sketchbook (MIT): three.js third-person controller, camera and state machine.
- 3deric/godot-skateboarding-game (MIT): skate controller with grind and ledge colliders set by naming in glTF.
- three.js examples/jsm/animation/CCDIKSolver.js (MIT): IK to pin feet to the deck.
- Grail devlog on itch.io (no licence, study only): FABRIK legs from hips to feet on the board, knee pole targets, verlet torso, spring pelvis.
- TeleHuman/humanoid_skateboarding (CC BY-NC, study only): push and steer data.

## Motion capture we can ship
- **CMU Graphics Lab subject 134 "Skateboard Motions"**: 15 cruising takes at 120 fps (push, pump jump, lean turns, stop and go, duck under). Free for all uses including commercial; may be redistributed; may not be resold as data. http://mocap.cs.cmu.edu/search.php?subjectnumber=134
- Quaternius UAL (CC0): base locomotion (already in the game).
- Not for this public repo: Mixamo and ActorCore raw files (redistribution barred); Rokoko terms unconfirmed.
- No CC0 skate-trick (flip) mocap found.

## Next steps, ranked
1. Procedural rider on the board: two-bone IK pins both feet to the deck, knee and elbow pole targets, spring pelvis that crouches on landing and pop, lean into turns.
2. Retarget CMU 134 (push, pump, lean turns) onto the rider rig and blend under the IK layer; credit CMU.
3. Hand-key a few tricks as paired body and board clips (ollie, shove-it, kickflip).
4. Camera: the Session-style wide lens with a light fish-eye/vignette pass, spring follow, FOV kick on boost; motion blur off.
5. Board contact shadow, sparks on landings, a colour grade.

## Sources
gameinformer.com/preview/2019/08/06/making-it-all-flow · worthplaying.com (Skater XL early access, 2020) · cascadeur.com/blog/view/indie-spotlight-freerun-ar · gamedeveloper.com (Session design) · pcgamer.com (Session physics overhaul) · en.wikipedia.org/wiki/Session:_Skate_Sim · en.wikipedia.org/wiki/Skate_(2025_video_game) · gdcvault.com/play/1025210 · upakai.itch.io/grail/devlog/734501 · mocap.cs.cmu.edu (search, FAQ, home) · quaternius.com · GitHub READMEs of the repos above.
