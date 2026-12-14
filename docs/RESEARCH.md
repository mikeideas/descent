# Descent: build research library (free path to an app)

Compiled December 14, 2026 from about 20 parallel searches (roughly 200 results read, about 110 kept below). Every link was returned by a search in this session. Notes are paraphrased. Anything marked UNVERIFIED needs a check before you rely on it.

## The short answer

1. **Build once for the web, ship three ways.** Web (free) first, then desktop (Steam/itch via Tauri or Electron), then phones (Capacitor, App Store and Google Play).
2. **Keep a WebGL 2 fallback forever.** WebGPU is in Chrome, Edge, Firefox and Safari 26, but iOS webviews have had flicker, crash and memory-kill bugs through iOS 26.4. Treat iOS as the riskiest target.
3. **Cost to play on the web: $0** (Cloudflare Workers static assets plus R2 for big files). **Cost to ship both app stores: about $124 in year one** ($99 a year Apple, $25 once Google), then $99 a year.
4. **Biggest technical risks:** forest density on phones, iOS GPU memory, cloth cost, and terrain streaming at colossus scale. Each has a proven path below.
5. **UNVERIFIED:** whether R2 needs a payment method on signup; itch.io's current HTML5 file limits (sources conflict).

## 1. Rendering core (Three.js, WebGPU, TSL)

- [Three.js Grassworks: WebGPU grass system](https://discourse.threejs.org/t/high-performance-grass-rendering-in-three-js-webgpu/94175): GPU-driven deformation, wind, LOD; model for ground clutter.
- [Infinite 3D engine on WebGPU, a builder's journey](https://discourse.threejs.org/t/from-three-js-to-webgpu-my-insane-journey-building-an-infinite-3d-engine/90779): what streaming worlds cost in practice.
- [Eternal Ride: infinite terrain, no LOD stitching](https://discourse.threejs.org/t/eternal-ride-infinite-terrain-in-three-js-with-no-lod-no-seams/91868): single-file technique that avoids seams.
- [Virtually Geometric thread](https://discourse.threejs.org/t/virtually-geometric/28420.md?page=4): LOD plus simplification in Three.js.
- [Three.js WebGPU virtual geometry system](https://discourse.threejs.org/t/three-js-webgpu-virtual-geometry-system/89924): cluster LOD for huge meshes.
- [three-virtual-geometry package](https://app.unpkg.com/three-virtual-geometry@0.1.3/files/dist/core/runtime/VirtualGeometry.d.ts): GPU-driven culling library.
- [Shade: streaming WebGPU engine thread](https://discourse.threejs.org/t/shade-webgpu-graphics/66969/167): meshlet shading and occlusion culling for large terrain.
- [Chunk quadtree LOD (ocean/planet) discussion](https://discourse.threejs.org/t/good-progress-in-developing-a-real-ocean/55834): CDLOD-style chunks; PlanetTechJS pointer.
- [Mountains at scale with LOD](https://discourse.threejs.org/t/can-we-create-massive-and-high-quality-detailed-mountains-in-threejs-with-lagging/56836/10): entry-level terrain LOD thread.
- [Procedural landscapes skill (WebGPU compute, WebGL2 fallback)](https://skills.cat/skills/ck42bb/procedural-landscapes-threejs): terrain chunks and renderer setup pattern.
- [Highvale: WebGPU-only game in TSL](https://discourse.threejs.org/t/highvale-a-voxel-survival-game-on-three-js-webgpu-playable-in-the-browser/95701): proof a full game ships on WebGPURenderer.
- [The power of three.webgpu.js](https://discourse.threejs.org/t/the-power-of-three-webgpu-js/75298): buffer size limits to plan around.
- [A node-system and WebGPU primer](https://discourse.threejs.org/t/a-little-advertising-for-the-three-js-node-system-and-webgpu/67804): how TSL fits in.
- [Advanced TSL and WebGPU optimization patterns](https://github.com/Makio64/advanced-threejs-tsl-webgpu-rendering): caching and expression tricks.
- [WebGPU Three.js TSL skill for coding agents](https://github.com/dgreenheck/webgpu-claude-skill): give Astra this; it documents r183+ API changes.
- [Same skill, README mirror](https://cdn.jsdelivr.net/gh/dgreenheck/webgpu-claude-skill@main/README.md): confirms PostProcessing was replaced by RenderPipeline in r183.
- [TSL compute shaders reference](https://cdn.jsdelivr.net/npm/claude-code-skills@0.5.0/data/skills/webgpu-threejs-tsl/docs/compute-shaders.md): the main gotcha is node assignment versus JS reassignment.
- [Learning compute shaders in TSL](https://discourse.threejs.org/t/learning-compute-shaders-in-tsl/90013.md?page=2): community learning thread.
- [Interactive 3D scene in WebGPU and TSL](https://discourse.threejs.org/t/interactive-3d-scene-built-with-three-js-webgpu-and-tsl/90492.md): glow and emission in TSL, useful for the being's light.
- [Utsubo WebGPU experiment](https://discourse.threejs.org/t/utsubo-2024-webgpu-experiment/60492.md): studio-level TSL reference.
- [iOS texture size limits and progressive loading](https://discourse.threejs.org/t/ios-large-textures-and-level-of-detail-lod-progressive-loading/80463): 4096 limit on iOS textures.

## 2. Giant trees and forests

- [Procedural instanced forest, real tree geometry](https://discourse.threejs.org/t/procedural-instanced-forest-high-performance-real-trees/88610): InstancedMesh, vertex-shader LOD, per-tree culling for mobile.
- [A forest of octahedral impostors](https://discourse.threejs.org/t/a-forest-of-octahedral-impostors/85735): 200,000 trees on a 3072 terrain, claims to work on mobile.
- [Dynamic impostors thread](https://discourse.threejs.org/t/about-dynamic-imposters/27330): popping problems and fixes at forest scale.
- [Impostors for shadows](https://discourse.threejs.org/t/using-a-different-low-poly-mesh-for-shadows/13163/9): cheap distant shadows.
- [LOD plus instancing](https://discourse.threejs.org/t/lod-instancing/20524): one instance group per LOD level.
- [LOD with instancing and multi-material meshes](https://discourse.threejs.org/t/lod-with-instancing-and-multi-material-meshes/6620): older, same problem.
- [Rendering a complex woods](https://discourse.threejs.org/t/how-to-render-complex-scene-in-threejs/54222): draw-call basics.
- [Trees in glTF scenes](https://discourse.threejs.org/t/trees/14559): spatial index plus auto-impostors.
- [Optimizing 3M instanced grass](https://discourse.threejs.org/t/performance-optimizing-3m-instanced-grass-in-three-js/81286/4): numbers for ground cover.
- [Codrops: instancing in R3F](https://tympanus.net/codrops/?p=96795): draw-call explanation for beginners.
- [Codrops instancing mirror on Discourse](https://discourse.threejs.org/t/three-js-instances-rendering-multiple-objects-simultaneously/86843): same article, discussion.

## 3. Cloth and the being's body

- [Three.js webgpu\_compute\_cloth adaptation](https://gist.github.com/bandinopla/0ff5e437fb1a6a3dce5d355b93e22b68): extends the official cloth example.
- [WebGPU spring mesh in TSL (Vite, TS)](https://raw.githubusercontent.com/erik2810/webgpu-spring-mesh/main/README.md): compute spring system, WebGL2 fallback.
- [Real-time cloth with WebGPU, resolution limits (paper)](https://arxiv.org/html/2507.11794v1): how far cloth resolution can go.
- [Cloth Simulation WebGPU source](https://github.com/nakjun/cloth-simulation-webgpu): reference implementation.
- [Verlet cloth demo: GPU compute, Rapier on CPU](https://webgpu.dudoxx.com/en/physics/cloth): split of GPU cloth and CPU rigid bodies, which is our plan.
- [Cloth simulation with collisions (SimuNet)](https://github.com/sagescherrytree/SimuNet): roadmap for collision.
- [WebGPU demo: deferred, cloth, particles](https://www.github.com/Yuu6883/WebGPUDemo): older compute cloth.
- [Compute cloth async, Packt chapter](https://subscription.packtpub.com/book/game_development/9781803244792/6/ch06lvl1sec34/implementing-cloth-simulation-using-async-compute): async compute concept.
- [Compute shader videos index (cloth, tearing)](https://trade.zatu.com/threejs-webgpu-compute-shaders-physics.html): list of tutorials to watch.
- [Journey: custom simulations drove the scarves](https://digital.copcomm.com/i/77744/43): the original game also simulated cloth by hand.

## 4. Physics (Rapier, collisions, flight model)

- [Three.js RapierPhysics addon docs](https://threejs.org/docs/pages/RapierPhysics.html): addHeightfield and addMesh.
- [Rapier colliders guide](https://rapier.rs/docs/user_guides/javascript/colliders): trimesh and heightfield shapes.
- [Rapier getting started (JS)](https://rapier.rs/docs/user_guides/rust/getting_started_js/): world and step loop.
- [Rapier.js package notes (compat, SIMD, deterministic)](https://classic.yarnpkg.com/en/package/@dimforge/rapier3d): large voxel maps fixed in 0.30, reserveMemory for spikes.
- [rapier.js repo, -compat bundles](https://docsearch.algolia.com/mcp/docs/repo/dimforge/rapier.js): embed WASM when bundlers fight it.
- [Rapier repo overview, kinematic controller](https://docsearch.algolia.com/mcp/docs/repo/dimforge/rapier): controller for walking.
- [Rapier + Three.js demo app](https://discourse.threejs.org/t/new-version-of-rapier-physics-three-js-demo-app/48755): loading WASM, heightfield.
- [Rapier with Three.js, WASM loading pains](https://discourse.threejs.org/t/physics-rapier3d-js-three-js/25610): why to start with rapier-compat.
- [react-three-rapier](https://github.com/pmndrs/react-three-rapier): wrapper if you ever use R3F.
- [Physics with Rapier for web games (2026 guide)](https://www.abratabia.com/game-physics/rapier.php): init and SIMD support.
- [Knight's Waltz: Three.js + Rapier, no engine](https://discourse.threejs.org/t/knights-waltz-a-top-down-physics-sword-dueling-game-three-js-rapier-no-game-engine/93523.md): small shipped example of our stack.
- [Rapier character controller notes](https://itch.io/post/10293355): common-mistakes links.
- [Wingsuit flying overview](https://en.wikipedia.org/wiki/Wingsuit_flying): angle of attack, posture and glide ratio drive control.
- [Wingsuit CFD paper](https://core.ac.uk/download/233235686.pdf): lift and drag coefficients context.
- [Wingsuit physics on Steam: lift, drag, per-cell parachute](https://store.steampowered.com/app/4536670): a competing realistic sim to study and differentiate from.
- [Fluid Flight: segment-based aero model](https://store.steampowered.com/app/3341370): wing-segment forces fed to a physics engine.
- [Physics for Game Developers, aircraft chapter](https://oreilly.com/library/view/physics-for-game/9781449361037/ch15.html): the four-forces flight model.
- [Wingsuit gliding implementation thread](https://devforum.roblox.com/t/whats-the-best-way-to-implement-wingsuit-gliding/2940030): two approaches compared.
- [Gliding with lift and drag via dot products](https://devforum.roblox.com/t/gliding-system-help/1682700): simple angle-of-attack code idea.
- [Wingsuit physics forum modeling](https://www.physicsforums.com/threads/modeling-a-wingsuit-base-jumpers-speed.984141/): basic equations.
- [Ansys wingsuit lift course](https://courses.ansys.com/index.php/courses/aerodynamics-discovery-day/lessons/explore-lift-through-simulations-lesson-3/topic/wingsuit/): intuition for lift.

## 5. Water, lake, river and ocean

- [three.js WaterMesh (WebGPU only)](https://threejs.org/docs/pages/WaterMesh.html.md): official water for WebGPURenderer.
- [three.js Water (WebGL)](https://threejs.org/docs/pages/Water.html): the WebGL equivalent for the fallback path.
- [Ultra-realistic ocean: Gerstner, planar reflection, sun glitter](https://www.ui-skills.com/skills/mengto/3d-ultra-realistic-water): exactly the sun glitter path we need.
- [Water shader with Fresnel, refraction, sun glints](https://gitee.com/theyn/WaterThreeJS): architecture reference.
- [Planar reflection water walkthrough (Chinese)](https://juejin.cn/post/7528394768016867374): reflection, refraction, depth, foam steps.
- [Planar reflections in R3F](https://discourse.threejs.org/t/gadget-w-planar-reflections-full-code/22667.md): planar versus screen-space.
- [Ocean water for curved surfaces](https://discourse.threejs.org/t/ocean-water-for-curved-surfaces/42166.md): reflector limits.
- [Water tag on Discourse](https://discourse.threejs.org/tag/water): index of water threads.
- [Original flat-mirror water material](https://www.github.com/jbouny/ocean/blob/master/water-material.js): old but readable.
- [Procedural terrain with realistic water (repo)](https://raw.githubusercontent.com/ZyFou/ProceduralTerrains/main/src/engine/water/RealisticWaterMaterial.js): terrain-integrated water.
- [Rivers inscribed into terrain with animated water (paper)](https://www.cs.purdue.edu/homes/bbenes/papers/Peytavie19CGF.pdf): procedural riverscapes.
- [Procedural hydrology for lakes and rivers (paper)](https://dltest.gi.de/bitstreams/47f49a25-ebb8-4afb-a8db-94646203d005/download): lakes and rivers on a heightmap.
- [Landscapes with river networks and lakes (paper)](https://cgvr.cs.uni-bremen.de/papers/cgi22/CGI22.pdf): drainage basins.
- [Terrain from hydrology models (paper)](https://www.cs.purdue.edu/homes/bbenes/papers/Genevaux13ToG.pdf): river-first terrain.
- [Procedural riverbeds (thesis)](https://is.muni.cz/th/dss2n/thesis.pdf): stable river channels.
- [Terrain from tectonic uplift and fluvial erosion (paper)](https://www.cs.purdue.edu/homes/bbenes/papers/Cordonier16CGF.pdf): large-scale believable ranges.
- [Real-time hydraulic erosion, multi-layer heightmaps (paper)](https://diglib.eg.org/bitstream/handle/10.2312/vmv20241211/vmv20241211.pdf): overhangs and arches.
- [Interactive terrain modeling with erosion (paper)](https://www.cs.purdue.edu/homes/bbenes/papers/Stava08SCA.pdf): GPU erosion basis.
- [Same paper, alternate copy](https://www.cs.purdue.edu/cgvlab/www/resources/papers/Stava-2008-Interactive_Terrain_Modeling_Using_Hydraulic_Erosion.pdf): mirror.
- [Improved erosion algorithm with carved gorges (paper)](https://www.arxiv.org/pdf/2210.14496): gorge carving, relevant to our valley.

## 6. Sky, sunset and the giant sun

- [Three.js Sky (Preetham) source](https://unpkg.com/browse/three@0.166.1/examples/jsm/objects/Sky.js): includes the solar disc term to enlarge.
- [@takram/three-atmosphere](https://npmjs.com/package/%40takram%2Fthree-atmosphere): precomputed atmospheric scattering for Three.js.
- [takram docs, usage and lighting modes](https://unpkg.com/@takram/three-atmosphere@0.11.1/README.md): aerial perspective setup.
- [takram, larger-scale scenes note](https://unpkg.com/@takram/three-atmosphere@0.13.2/README.md): irradiance limits.
- [On rendering skies, sunsets and planets](https://blog.maximeheckel.com/posts/on-rendering-the-sky-sunsets-and-planets/): Rayleigh, Mie and ozone, step by step.
- [Complete sky system for Three.js](https://discourse.threejs.org/t/complete-sky-system-for-three-js-skybox-sun-moon-day-night-cycle-clouds-stars-lensflares/88311): day-night driver we can drive by progress.
- [Sun halo and horizon haze trick](https://discussions.unity.com/t/sun-halo-effect/591075): multiply a horizon band by a sun-centered gaussian for sunset haze.
- [Atmospheric scattering artifacts at scale](https://discourse.threejs.org/t/artifacts-in-atmospheric-scattering-shader-on-large-scales-and-distances/61778.md): precision pitfalls at large distances.
- [Unreal Sky Atmosphere component](https://dev.epicgames.com/documentation/unreal-engine/sky-atmosphere-component-in-unreal-engine?lang=en-US): conceptual reference for Mie halos.
- [Sky shader in ChuGL, with Sanglard sunset links](https://chuck.cs.princeton.edu/chugl/examples/deep/skybox-shader.ck): pointers to simple sky shaders.

## 7. Scale, art and game-design references

- [Shadow of the Colossus and scale](https://justindevelopment.beehiiv.com/p/shadow-colossus-scale): big map, almost nothing on it, on purpose.
- [The art of ma in Shadow of the Colossus](https://www.yahoo.com/entertainment/shadow-colossus-art-ma-140056786.html): colossi take a small share of the land; silence is design.
- [Design by subtraction (PSU)](https://www.psu.com/news/the-true-brilliance-behind-shadow-of-the-colossus-part-1): Ueda's stated philosophy.
- [PSU part 1, alternate](https://www.psu.com/The-true-brilliance-behind-Shadow-of-the-Colossus--Part-1--a014044-p0.php): same series.
- [BFI: 20 years on](https://www.bfi.org.uk/features/shadow-colossus-playstation): scale as Ueda's fixation, compact design.
- [NME: alienation, not immersion](https://www.nme.com/features/shadow-of-the-colossus-true-masterstroke-is-alienation-not-immersion-3067962): why emptiness works.
- [The Outline: the wonderfully empty world](https://theoutline.com/post/3371/shadow-of-the-colossus-open-world-innovation): critique of open-world excess.
- [Siliconera: designers on building the world](https://www.siliconera.com/?p=209991): colossus and arena designed together.
- [Monumental cosmology notes](https://publish.obsidian.md/worldmaking/-+Log/2025/2025-09-26+-+Shadow+of+the+Colossus+-+Monumental+Cosmology): sacred-landscape principles.
- [GameLab wiki analysis](https://wiki.uni-konstanz.de/gamelab/index.php/Shadow_of_the_Colossus): no progression systems, barren fields.
- [Sand Rendering in Journey (GDC 2013)](https://gdcvault.com/play/1017742/Sand-Rendering-in): the talk itself; partly free.
- [Journey's sand shader, part 1](https://www.alanzucconi.com/2019/10/08/journey-sand-shader-1/): triplanar-like blending of four textures.
- [Journey sand shader, part 3](https://www.alanzucconi.com/2019/10/08/journey-sand-shader-3/): gaussian-distributed glitter texture.
- [Journey sand shader, part 4: specular](https://www.alanzucconi.com/2019/10/08/journey-sand-shader-4/): dunes shine like an ocean; surfing feel.
- [Journey sand shader overview](https://www.alanzucconi.com/?p=10050): series index.
- [Polycount: technical art behind Journey](https://polycount.com/discussion/125544/the-technical-art-behind-journey): six-part sand breakdown.
- [Dynamic sand dunes talk](https://polycount.com/discussion/comment/2621156): simulation of dunes.
- [Matt Nava on Journey's art](https://gamedeveloper.com/art/video-deconstructing-the-art-design-of-i-journey-i-): gentle slopes, clean lines, flowing capes.
- [CGW: Mysterious Journey](https://www.cgw.com/Publications/CGW/2012/Volume-35-Issue-4-June-July-2012/Mysterious-Journey.aspx): no text, everything told by image and sound.
- [Journey dev on learning sand at the dunes](https://escapistmagazine.com/?p=92149): connection through a barren desert.
- [Journey-inspired sand rendering (student)](https://timvolp.blogspot.com/2015/04/journey-inspired-sand-rendering.html): practical adaptation.
- [STORROR Parkour Pro on Steam](https://store.steampowered.com/app/3125250/STORROR_Parkour_Pro/): physics-driven movement with mocap; mixed reviews.

## 8. Assets, compression and audio

- [Khronos KTX 2.0 announcement](https://www.khronos.org/news/permalink/khronos-ktx-2.0-textures-enable-compact-visually-rich-gltf-3d-assets): Basis Universal textures for glTF.
- [KTX artist guide](https://github.com/KhronosGroup/3D-Formats-Guidelines/blob/main/KTXArtistGuide.md): stays compressed in GPU memory.
- [KTX-Software tools wiki](https://www.github.com/KhronosGroup/KTX-Software/wiki): encoders and three.js loader pointer.
- [Basis Universal WebGL samples](https://skia.googlesource.com/external/github.com/BinomialLLC/basis_universal/+/refs/heads/webgl-build-clean-slow/webgl): transcoder usage.
- [glTF with Draco, meshopt and KTX2 in Vite](https://github.com/klich3/threejs-gltf-with-compressions-sample): working sample plus gltf-transform commands.
- [Procedural audio textures with Web Audio](https://dev.to/hexshift/how-to-generate-procedural-audio-textures-in-the-browser-no-samples-needed-332l): wind and noise with no samples, so zero audio files.
- [AUD.js: procedural music for web games](https://digitalcommons.calpoly.edu/theses/1202): thesis on game-state-driven music.
- [Adaptive game scoring with ambient music](https://unipress.hud.ac.uk/plugins/books/19/format/29/download): ambient suits interaction.
- [Generative music framework for games](https://gamasutra.com/audio/deep-dive-generative-music-in-video-games): adaptive versus generative.
- [Procedural music in games (AES paper)](https://arxiv.org/pdf/2512.12834v1): current survey.
- [Affective adaptive generative music (thesis)](https://summit.sfu.ca/_flysystem/fedora/2022-11/etd21917.pdf): evaluation against a linear score.
- [Adaptive music systems with FMOD (thesis)](https://medienarchiv.zhdk.ch/files/d5e87123-d2c9-45a4-bd5b-f7a06cc58f0a?lang=en): vocabulary of dynamic audio.
- [Procedural audio for adaptable game music (dissertation)](https://escholarship.org/content/qt5wj1q3j2/qt5wj1q3j2.pdf?t=r1ff0j): procedural audio methods.

## 9. Hosting (free)

- [Cloudflare R2 pricing](https://developers.cloudflare.com/r2/pricing): 10 GB, 1M writes and 10M reads a month free; egress free.
- [R2 forever-free tier announcement](https://blog.cloudflare.com/r2-open-beta/): the original promise.
- [R2 GA post](https://blog.cloudflare.com/r2-ga): egress never charged.
- [R2 pricing calculator](https://r2-calculator.cloudflare.com/): estimate your own traffic.
- [Cloudflare plans, Workers free tier](https://www.cloudflare.com/plans.md): 100k requests a day, 10 ms CPU per request.
- [R2 free tier explainer (dev.to)](https://dev.to/0012303/cloudflare-r2-has-a-free-tier-s3-compatible-object-storage-with-zero-egress-fees-54a2): custom domains OK.
- [itch.io HTML5 upload docs](https://itch.io/docs/creators/html5): zip-based HTML5 hosting.
- [itch.io limit discussion](https://itch.io/post/10535238): users cite a 1,000-file cap, 500 MB zip and 200 MB per file. UNVERIFIED and sources conflict; read the official page before planning.
- [itch.io: limits exist for browser experience](https://itch.io/post/2824755): staff recommend a download for big games.
- [Pack many files into one](https://itch.io/post/10351461): the single-PAK workaround.

## 10. Packaging as an app

- [Capacitor for web games](https://abratabia.com/native-wrappers/capacitor-games.php): WebView wrapper to iOS and Android.
- [Tauri vs Capacitor vs Electron for games](https://abratabia.com/native-wrappers/tauri-vs-capacitor.php): Capacitor adds a few MB; Electron is the mature desktop option.
- [Native wrappers overview](https://abratabia.com/native-wrappers/): system WebView versus bundled Chromium.
- [Wrapper performance](https://abratabia.com/native-wrappers/wrapper-performance.php): frame rate depends on the WebView engine, not the wrapper.
- [Tauri vs Electron vs others, sizes](https://betterstack.com/community/guides/scaling-nodejs/tauri-vs-electron-vs-deno-vs-electrobun/): Tauri about 57 MB, Electron about 323 MB (their test).
- [Tauri vs Electron trade-offs](https://dev.to/gethopp/tauri-vs-electron-performance-bundle-size-and-the-real-trade-offs-1el4): performance and size.
- [Desktop apps from web tech, for Steam](https://jslegenddev.substack.com/p/exploring-the-various-ways-to-make): NW.js versus Electron versus Tauri.
- [Struggle packaging a JS game for PC](https://jslegenddev.substack.com/p/the-struggle-of-wrapping-a-javascript): Steam SDK integration worries.
- [Steam achievements with Tauri](https://forum.gdevelop.io/t/implementing-steam-achievements-with-tauri/73202): doable but manual.
- [Tauri and steamworks.js proposal](https://www.github.com/ceifa/steamworks.js/issues/71): integration status.
- [Electron for web games thread](https://discourse.threejs.org/t/electron-js-the-best-choice-for-converting-a-web-based-game-into-a-desktop-application/92710): community consensus.
- [Shipping a web game to the App Store: pitfalls](https://raxxo.shop/blogs/lab/shipping-a-three-js-game-to-the-ios-app-store): GPU process death shows a black world while code runs; ANGLE flag; StoreKit race.
- [Expo: WebGPU 3D game to the App Store](https://expo.dev/blog/purrkour-webgpu-typegpu-game-expo-three-days): react-native-webgpu route, one codebase for web and iOS.
- [Put a web app on both stores with Capacitor](https://capgo.app/de/blog/how-to-put-a-web-app-on-the-app-store/): Node 22, Xcode 26, signing steps.
- [Publish a Three.js game on Steam (thread)](https://redlib.hackliberty.org/r/threejs/comments/1kx9bpc/publish_a_threejs_game_on_steam/munxyx8/?context=3): what others did.

## 11. iOS and mobile WebGPU risk

- [WebGPU now in major browsers (web.dev)](https://web.dev/blog/webgpu-supported-major-browsers): support table and Render Bundles.
- [Apple forum: WebGPU in WebView](https://developer.apple.com/forums/thread/781602): early developer request, pre-iOS 26.
- [Apple forum: WKWebView GPU access](https://developer.apple.com/forums/thread/770862): enabled by default on iOS 26.
- [WebKit: iOS 26 flicker bug](https://bugs.webkit.org/show_bug.cgi?id=301627): Construct disabled WebGPU on iOS because of it.
- [Construct WebGPU status thread](https://www.construct.net/en/forum/construct-3/general-discussion-7/construct-webgpu-status-thread-177456): glitchy 26.0 to 26.3, fine from 26.4; Android stutter reports.
- [WebKit: command-buffer throttling on iOS](https://bugs.webkit.org/show_bug.cgi?id=311598): wait after each submission to stay stable.
- [WebKit: instancing crash on iOS](https://bugs.webkit.org/show_bug.cgi?id=302711): time-varying instance buffers crashed iPhones; storage buffers were fine.
- [WebKit: GPU process memory leak](https://bugs.webkit.org/show_bug.cgi?id=303203): iPadOS 26 kills the GPU process.
- [Apple forum: iPhone jetsam in WKWebView](https://developer.apple.com/forums/thread/823061): stricter limits on iPhone than iPad.
- [Apple forum: WebContent crash on iPhone 15, iOS 26.4](https://developer.apple.com/forums/thread/822200): works on iPad.
- [WebGPU in iOS 26 overview](https://appdevelopermagazine.com/webgpu-in-ios-26/): what shipped.
- [WebKit: WebGPU view regressions in 26.4](https://bugs.webkit.org/show_bug.cgi?id=315186): re-test every iOS point release.

## 12. Store costs and policy

- [Cost to publish an app](https://www.choicely.com/tutorials/how-much-does-it-cost-to-publish-an-app): $99 a year Apple, $25 once Google.
- [Cost to publish, 2026 breakdown](https://axonbuild.com/blog/cost-to-publish-an-app-to-the-app-stores/): $124 year one, $99 after; Google fee depends on region and install date from June 30, 2026.
- [Apple fee explainer (Magora, Aug 2026)](https://magora-systems.com/apple-developer-fee/): $99, enterprise $299.
- [Google Play service fees](https://support.google.com/googleplay/android-developer/answer/112622?hl=en): official; most developers qualify for 15% or less.
- [Google fees for free apps](https://splitmetrics.com/blog/google-play-apple-app-store-fees/): free apps pay no service fee.
- [Epic v. Apple v. Google 2026](https://blog.2checkout.com/?p=35370): fee structure shifting by region and billing model.
- [itch.io: Google Play versus App Store costs](https://itch.io/blog/926966/the-real-cost-of-publishing-on-google-play-vs-the-app-store): indie view.
- [Small business program (RevenueCat)](https://www.revenuecat.com/blog/engineering/small-business-program): reduced Apple commission program.
- [App store cost guides](https://capgo.app/cost/cost-to-publish-app-on-app-store/): review times and fee table.

## 13. Comfort and accessibility for a flight game

- [Xbox Accessibility Guideline 117](https://learn.microsoft.com/en-us/gaming/accessibility/xbox-accessibility-guidelines/117): motion and visual-distraction settings.
- [Meta locomotion comfort](https://developers.meta.com/vr/design/locomotion-comfort-usability/): continuous motion as a deliberate choice.
- [Meta: constant velocity tends to be comfortable](https://developers.meta.com/horizon/design/locomotion-comfort-usability/): changes in motion cause the mismatch.
- [Game Accessibility Guidelines entry](https://gameaccessibilityguidelines.com/?p=3281): vision and motion.
- [WoW skyriding comfort options](https://us.forums.blizzard.com/en/wow/t/skyriding-and-motion-sickness/1897324): which toggles flying players use.
- [WoW dragonriding motion settings](https://us.forums.blizzard.com/en/wow/t/dragonriding-tips-and-settings-for-reducing-motion-sickness/1427636): keep character centered, reduce camera motion.
- [Reducing sickness in flight sims](https://flyawaysimulation.com/ask/answers/reduce-motion-sickness-flight-simulators/): disable camera shake, keep frames smooth.
- [VR comfort checklist](https://roadtovr.com/?p=99801): preset-based comfort.
- [Comfort presets example](https://ubisoft.com/en-ca/game/assassins-creed/news/4Yb9RvSj2ouXX2ZvSiebie/assassins-creed-nexus-accessibility-comfort-feature-manual): immersive, moderate, max-comfort presets.
- [First-launch questionnaire idea](https://itch.io/post/14094261): set camera by flight experience.

## What this changes in the plan

1. Add a comfort settings screen (reduce camera motion, no screen shake, fixed horizon option) to Phase 1, not the end.
2. Plan trees as octahedral impostors beyond a near ring of real geometry; benchmark on a mid phone first.
3. Cloth: compute on WebGPU, small CPU verlet on WebGL 2 and iOS; keep the cloth count to the being plus family.
4. Keep audio fully procedural (zero audio files) to stay under file caps and match the silent, no-HUD pillar.
5. iOS gate: do not promise an App Store build until it passes a long-session test on a real iPhone at iOS 26.4 or later.
6. Put big meshes and textures in R2 behind the game, keep the Worker bundle tiny.
