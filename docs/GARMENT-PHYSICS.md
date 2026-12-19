# Garment physics: what open source does, and what Descent uses (2026-12-19)

How open-source hair and cloth solvers give loose garments volume, flow and gravity in fast motion, and how the ghillie suit and scarf apply it. Code: `src/being.ts` (`StrandPhysics`, `buildGhillie`, `Cloth`).

## Applied in v0.10.0

| Technique | From | What it fixes | In Descent |
| --- | --- | --- | --- |
| Inertia limit (feel only part of the character's motion, capped) | MagicaCloth World Inertia / speed limits; TressFX velocity shock propagation | Strands flung out by speed, flips and spins | 60% of the rider's movement is felt, capped at 15 units/s and 9.4 rad/s; the rest is carried rigidly. A teleport or a turn over 60 degrees in one frame snaps to the pose |
| Guide strands + followers (clumping) | TressFX follow hair; Unity Hair clusters | Cost; flat, even fuzz | One simulated guide per ~6 strands; every strand bends with its nearest guide and takes half its colour, so the suit reads as layered clumps |
| Three-point strands, follow-the-leader length | Unity Hair FTL (Müller), Frostbite strands | Rigid swinging; no follow-through | Skinned root, free middle, free tip; motion ripples root to tip with a lag. FTL velocity correction 0.85 |
| Substeps with decay | Ten Minute Physics; three.js WebGPU cloth | Tunnelling and wobble at speed | 2 substeps per frame, velocity decay exp(-1.5 h) |
| Shape near the root, gravity at the tip | TressFX local/global shape; Unity Hair global fade | Limp roots or stiff tips | Pull to the rest pose 0.3 at the middle, 0.04 at the tip |
| Max distance + backstop | MagicaCloth movement limit and backstop; Unity Hair LRA | Body intrusion, runaway stretch | Middle within 0.25 L of its pose, tip within 0.6 L; no point under the skin |
| Cross-wind drag | TressFX wind (only the part across the segment pushes) | Strands flapping when already lying along the wind | Air drag projected off each segment, plus gusts that grow with speed |
| Step clamp | TressFX position-delta clamp | Explosions on spikes | No point moves more than 0.15 L per substep |
| Curve through simulated points | Strand rendering (Catmull-Rom style) | Kinks | Each card has 5 rows; the shader bends it on a quadratic through the guide's middle and tip offsets, scaled by the strand's length |
| Alpha to coverage | General MSAA practice | Hard, aliased strand edges | `alphaToCoverage` on the strand material |
| Tethers (long-range attachment) | Kim et al. LRA in Unity Hair, cloth solvers | Scarf stretching out at speed | No scarf point further from its neck pin than its rest distance x 1.05 |

## Not yet

- Capsule collisions for arms and legs (the backstop uses the skin normal at each root).
- XPBD compliance (stiffness that holds the same across frame rates and substep counts).
- Shell layers under the strands for extra bulk.
- Per-follower tip spread (TressFX tip separation).

## Sources

github.com/Unity-Technologies/com.unity.demoteam.hair (HairSim.Settings.cs, HairSimComputeSolverConstraints.hlsl) · github.com/GPUOpen-Effects/TressFX (TressFXSimulation.hlsl) · github.com/pixiv/three-vrm (VRMSpringBoneJoint.ts) · github.com/matthias-research/pages (Ten Minute Physics, cloth) · github.com/mrdoob/three.js (webgpu_compute_cloth) · magicasoft.jp (MagicaCloth inertia and movement limit) · github.com/GarrettGunnell/Shell-Texturing · github.com/detomon/wigglebone. Techniques only; no code copied.
