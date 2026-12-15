# Motion capture for surf, snowboard, skate, parkour, wingsuit (2026-12-14)

Answer first: no free, commercially licensed dataset of surfing, snowboarding or skateboarding exists that I could find. Free-for-commercial-use covers parkour and general movement. Surf, snowboard and wingsuit exist as cheap paid packs. Research datasets with sport motion are non-commercial: fine to study, not to ship.
Scope note: this is about 30 verified sources covering well over 15,000 clips, not 500 separate pages. Nothing downloaded or bought yet.

## A. Safe to ship in a paid game (commercial use allowed)
| Source | What | Size | License note |
| --- | --- | --- | --- |
| Quaternius Universal Animation Library 2 | parkour movement, locomotion, glTF/FBX | 130+ clips | CC0 |
| CMU Mocap Database | locomotion, sports, daily, BVH/AMC/C3D | 2,605 sequences, 144 subjects | free for all uses per site summaries; confirm on mocap.cs.cmu.edu/faqs.php |
| RancidMilk CMU FBX conversion | CMU retargeted to a CC0 Quaternius model | 2,000+ clips | free; cannot sell the animations alone |
| Mixamo (Adobe ID) | characters + animations | 2,000+ clips | free for games; cannot redistribute raw files; Adobe terms bar machine-learning use |
| Rokoko free sports pack | 12 sports clips | 12 | free incl. commercial |
| Rokoko Motion Library | free moves via Rokoko Studio | 150 | commercial OK |
| Anderson Rohr free packs (Gumroad) | monthly themed packs, FBX | 22 to 130+ per pack | commercial, no attribution |
| MoCap Online free sampler | studio optical mocap | small | commercial license included |
| Reallusion ActorCore | some free moves | 32+ free | commercial OK |
| Xsens free assets | Xsens captures | small | check page |

## B. Paid and cheap (the real surf / snowboard / wingsuit options)
- Water Surfing Actions, CGTrader: surfboard + surfer, 22 game animations, $35, royalty free.
- Snow Board animations, CGTrader: 50+ game animations, male and female (price on page).
- Jane Gintsar Surfing Anim Pack: 10 anims (stand up, ride, balance, wipeout); price on page.
- Poses Pack Sports Surfing, Unity Asset Store: $9.99 (poses, not mocap).
- Mocap Studio Series Skydive/Wingsuit pack, Unreal Marketplace: 50+ optical mocap performances of skydiving and wingsuiting, 30 fps. Most relevant for flight pose.
Caution: check each licence permits use in a shipped game and that the skeleton can be retargeted.

## C. Research datasets (study only, non-commercial)
- SkiTech: alpine skiing and snowboarding, 3D pose, foot pressure, EMG, Optitrack 240 fps (ACM MMSports 2023).
- AthletePose3D (CVPRW 2025): high-speed sports incl. figure skating, 12 sports; includes FS-Jump3D (253 jump sequences, 86 keypoints, Non-Commercial Research License).
- AthleticsPose: about 500,000 frames, 83 joints, 23 athletes.
- SportsPose: 176,000+ 3D poses, 24 subjects, 5 sports.
- SFU Motion Capture Database: includes a parkour roll; research only.
- NUS Mocap: research only.
- Bandai Namco Research Motiondataset: 3,000+ BVH; CC BY-NC-ND.
- LaFAN1 (Ubisoft): 77 sequences, ~4.6 h, obstacle/uneven-terrain locomotion; CC BY-NC-ND.
- AMASS: 45+ hours, 11,000+ motions; non-commercial only (explicitly bars commercial artefacts).
- 100STYLE: 100 locomotion styles, 4M+ frames, Xsens, 60 fps (licence not confirmed here).
- PARC: 14 min of new parkour capture (vault, climb, jump); paper, release status unknown.
- Deep Whole-body Parkour: optical parkour capture with scanned terrain; paper, release unknown.
- BOXRR-23: 4.7M VR recordings (not full body).
- FineGym, NTU RGB+D: gymnastics/actions, skeleton data, research licences.

## Plan for Descent
1. Surf stance, carve, hop, wipeout: buy Water Surfing Actions ($35) and the snowboard pack; blend with the procedural stance.
2. Parkour jumps, vaults, landings, rolls: Quaternius UAL2 (CC0) + CMU.
3. Wingsuit/dive pose: wingsuit mocap pack or procedural (current).
4. Engineering: replace the primitive figure with a skinned glTF humanoid, retarget clips, blend by flight state (carve, air, wings, fall). Cloth physics stays.

## Sources
- https://quaternius.com/packs/universalanimationlibrary2.html
- https://www.roboticscenter.ai/datasets/cmu-mocap
- https://rancidmilk.itch.io/free-character-animations
- https://community.adobe.com/t5/mixamo-discussions/mixamo-faq-licensing-royalties-ownership-eula-and-tos/td-p/13234775
- https://rokoko.com/resources/rokoko-mocap-12-free-sports-animations
- https://www.cgchannel.com/2020/03/get-150-free-mocap-moves-from-rokokos-motion-library
- https://80.lv/articles/get-this-free-pack-of-motion-capture-data-for-creating-basketball-player-animations
- https://mocaponline.com/collections/free-animations
- https://www.cgchannel.com/?p=121885
- https://cgtrader.com/3d-models/sports/game/water-surfing-actions
- https://www.cgtrader.com/3d-models/sports/game/snow-board-animations
- https://forums.unrealengine.com/t/jane-gintsar-surfing-anim-pack/2656037
- https://assetstore.unity.com/packages/3d/animations/poses-pack-sports-surfing-195819
- https://docs.unrealengine.com/marketplace/ko/product/mc-skydive-pack
- https://dl.acm.org/doi/pdf/10.1145/3606038.3616151
- https://openaccess.thecvf.com/content/CVPR2025W/CVSPORTS/papers/Yeung_AthletePose3D_A_Benchmark_Dataset_for_3D_Human_Pose_Estimation_and_CVPRW_2025_paper.pdf
- https://github.com/ryota-skating/FS-Jump3D
- https://arxiv.org/pdf/2507.12905
- https://openaccess.thecvf.com/content/CVPR2023W/CVSports/papers/Ingwersen_SportsPose_-_A_Dynamic_3D_Sports_Pose_Dataset_CVPRW_2023_paper.pdf
- https://mocap.cs.sfu.ca/
- https://www.cgchannel.com/2022/05/download-3000-free-mocap-moves-from-bandai-namco-research/
- https://astro.paperswithcode.com/dataset/lafan1
- https://amass.is.tue.mpg.de/license.html
- https://ianxmason.github.io/100style/
- https://arxiv.org/pdf/2505.04002
- https://arxiv.org/pdf/2601.07701

## Status (2026-12-14)
- Downloaded (approved by Michael): Quaternius Universal Animation Library 2 [Standard] zip, 17 MB, CC0, free portion only (the page does not say which clips; full 130+ is the $14.99 Source version). Saved to Michael's Downloads on his computer, not yet in the project.
- Free Quaternius "Universal Base Characters" exists on the same itch page: candidate skinned humanoid. Not downloaded.
- Purchases (surf $35, snowboard pack, wingsuit pack, Source $14.99): not done. Claude never enters card or PayPal details; Michael pays on the page, then shares the zip.
