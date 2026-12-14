# Descent: movement research (carving, surfing, rapids)

Filed 2026-12-14. Trigger: Michael said that apart from the plateaus the player is squirrel-suit flying or hyper-modern surfing and carving down the mountain, with flowing rapids to surf, and asked for research on Steep, Kelly Slater's Pro Surfer and similar. Labels: Verified (read at source), Reported (one outlet or review), Estimate (my inference).

## Direction (Michael's words, paraphrased)

- Most of the game is flight or surf-carving down the mountain. Plateaus are the exception.
- Rapids run down the mountain and can be surfed.
- The ending looks like a film still he shared: a lone figure seen from behind on a rise, a wide green valley, a winding stream through a yellow-green meadow, dark conifers, bare peaks. Film not identified. Keep it as the arrival reference for the valley (the lake, meadow, stream and sun live there).

## What each reference teaches

**Steep (Ubisoft Annecy, 2016)**
- Four sports on one mountain, switched from a radial menu on the fly (Reported, PC Gamer). Left stick steers the wingsuit; reviewers liked it as the simplest sport (Reported, Game Informer).
- The recurring complaint is consistency: "clunky, imprecise" controls (PC Gamer), inconsistent physics (Windows Central, PlayStation LifeStyle), sluggish character (bit-tech). Others found the movement good (God Is A Geek). Lesson (Estimate): one contact model, deterministic, tuned before content.
- The trick system was inspired by SKATE and the team admitted pushing physics limits for fun (Reported, Red Bull). Lesson: believable first, then bend it toward fun.
- A restrictive safety mode blocked tricks below a set height (Reported, bit-tech). Lesson: no hidden restrictions on the core verb.

**Kelly Slater's Pro Surfer (Treyarch, 2002)**
- Took the Tony Hawk formula (objective runs, trick combos, special meter) and adapted it to surfing (Reported, GameSpot). Controls were toned down compared with other extreme-sport games (Reported, Nintendo World Report).
- Each wave had a fixed design: a barrel that closes on one side and an easier swell on the other (Reported, Nintendo World Report). Lesson: a rider needs one good side and one risky side; readable choice.
- Its rival TransWorld Surf used a procedural wave system where designers set wave parameters, and board angle, rail engagement, gravity, momentum, pumping and acceleration down the face all drove movement (Reported, SurferToday). It felt more simulation than Pro Surfer's arcade feel. Descent wants the pumping and speed-from-the-face idea with arcade inputs.

**Riders Republic (Ubisoft Annecy, 2021)**
- World built so one mountain supports skis, snowboard, bike and wingsuit routes; terrain features such as glaciers suggest wingsuit lines (Reported, Ubisoft news). A fan design write-up stresses readability at speed and never losing momentum (Reported, third-party portfolio, treat lightly).
- Movement feel in a comparable game came from camera effects, sound and VFX layered on simple code (Reported, Game Developer deep dive on Echo Point Nova). Lesson: budget feel work on FOV, wind sound, particles and camera, not only physics.

**Real river surfing**
- A standing wave is a hydraulic jump: water meets an obstacle and the wave stays still while the water runs through it; the surfer faces upstream and travels fast over the water while not moving over the ground (Verified, Wikipedia).
- The sweet spot is where gravity pulling the board down the wave face balances the water pushing it back up; lean forward to go faster if sliding off the back, weight back if the nose dives (Reported, Paddling Magazine).
- Design use (Estimate): a rapid is a speed machine with a sweet spot. Stay in the pocket and you gain or hold speed; drift off and you wash out into plain water.

## Design implications for Descent (proposals, not decisions)

1. **One body, two states.** Glide (air) and carve (surface contact) share the same two axes and one extra button. Touching terrain or water switches state; leaving a lip switches back. Same rule as Sky's lesson: simple controls.
2. **Carve model.** Edge angle from roll input, speed from slope and pumping (tap pitch in rhythm with the face), terrain normal from `heightAt`. Fixed-step, deterministic, tested like flight.
3. **Rapids.** A flow field along the water gives a push vector. The same field drives the visuals and the gameplay (sample at the rider's position). Standing waves are bumps in the field where the sweet spot adds speed.
4. **Launch.** Lips, wave crests and colossus structures convert carve speed into flight. Landing into water or snow converts it back.
5. **Feel budget.** Camera FOV rise with speed, wind sound tied to airspeed, spray and snow particles, subtle camera lag. All cheap on mobile.
6. **Plateaus stay the exception.** Slow, vast, silent; the colossus lives there.

## Water technology (browser and phone)

- Cheap and proven: flow maps. Red and green channels store a 2D flow; scroll the normal map by it, with two copies offset in time to hide the reset (Verified, flow-mapping guides; GameDev.net demo). Foam comes from masks on top of the flow (same demo).
- Uncharted's water: normal maps scrolled by a vector field, depth-based refraction and colour, foam from thresholding a gradient field, all artist-controlled (Reported, Naughty Dog GDC 2012 slides). Uncharted 4 rapids used wave particles plus stacking (Reported, secondary summaries of Gonzalez-Ochoa, SIGGRAPH 2016). Portal 2 flow is the other classic (Vlachos, SIGGRAPH 2010).
- Heavier, optional: real-time rivers with generated flow maps (Grenier river editor, 80.lv); NVIDIA's 2011 Raging Rapids demo shows what particle foam can reach on desktop.
- Estimate for mobile: flow-map shader plus analytic wave heights sampled in gameplay; no per-particle fluid. Test cost in the week-1 spike.

## Next (proposed, one at a time)

1. Carve prototype on the current terrain: ground contact state, edge angle, pumping, launch back to glide. Test on phone.
2. One rapid strip down the mountain with a flow field, standing wave sweet spot and flow-map shader.
3. Camera and sound feel pass.

## Sources

- Steep: pcgamer.com/steep-review; windowscentral.com/steep-review; gameinformer.com Steep preview (2016/06/19); bit-tech.net Steep review; redbull.com/ca-en/why-we-want-steep; godisageek.com/reviews/steep-review
- Kelly Slater's Pro Surfer: gamespot.com Pro Surfer review; nintendoworldreport.com review 3969; surfertoday.com TransWorld Surf story
- Riders Republic: news.ubisoft.com "The Wild World of Riders Republic"; gamedeveloper.com Echo Point Nova deep dive; trinhux.pages.dev/projects/riders-republic
- River surfing: en.wikipedia.org/wiki/River_surfing; paddlingmag.com (standing wave surfing)
- Water: gamedev.net/shaderlab foam with flow mapping; 80.lv river editor article; slideshare "Water Technology of Uncharted" (GDC 2012); github.com/ACskyline/Wave-Particles-with-Interactive-Vortices; history.siggraph.org Raging Rapids Rides
