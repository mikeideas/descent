# Descent: ship-path research (architecture, iOS, free hosting)

December 14, 2026. Gemini Deep Research failed twice, so this was done with about 30 targeted searches plus two official pages read in full. Each claim is tagged: **Verified** (official doc read today), **Reported** (forum, bug tracker or one developer's account), **Estimate** (my inference or planning number, test it).

## The answer in six lines

1. **The biggest threat is iOS memory, not WebGPU.** A WebKit content process on recent iPhones is killed around a 2 GB cap, and that cap applies inside app webviews too. Treat 1 GB total as the working ceiling. (Reported, Estimate)
2. **A Three.js game in a Capacitor WKWebView has already passed App Review.** One developer went from first commit to approved in 17 days with zero network calls. Bundle everything inside the app. (Reported)
3. **Run a two-path spike in week 1:** Capacitor (webview) versus Expo with react-native-webgpu (native Metal and Vulkan, no webview memory cap). Pick the one that survives a 30-minute soak test. (Estimate)
4. **Free hosting: Cloudflare Workers static assets.** Static requests are free and unlimited, with a 25 MiB per-file cap and 20,000 files. R2 holds anything bigger. (Verified)
5. **Do not use Vercel Hobby** for this: it is restricted to non-commercial personal use. Netlify Free has a hard 300-credit monthly cap, about 15 GB of traffic at most. (Verified, Reported)
6. **Budgets below are rules of thumb from third parties, not measurements.** No source I found gives authoritative per-device numbers, so the soak test is the real answer.

## 1. Foundational architecture

**Frame and draw budget (Reported, rules of thumb)**

- 60 fps leaves 16.67 ms a frame; 30 fps leaves 33 ms. Plan for 30 fps sustained with 60 as a bonus.
- Draw calls: PlayCanvas suggests 100 to 200 for low-end mobile. [PlayCanvas guidelines](https://developer.playcanvas.com/user-manual/optimization/guidelines/). A Three.js forum answer cites Quest guidance of 50 to 100 draw calls and 50k to 100k triangles per frame. [Three.js forum](https://discourse.threejs.org/t/three-scene-optimization-texture-size-calculation-in-gpu-compression-merge-meshes-what-the-limits/23972)
- Descent's forests and terrain will exceed triangle numbers like those, so the answer is instancing, impostors and LOD, not bigger budgets. The earlier research library covers those techniques.
- Half-resolution post-processing is described as the single biggest mobile win in one 2026 guide. [Digital Strategy Force](https://digitalstrategyforce.com/journal/how-do-you-optimize-threejs-performance-for-mobile-devices/index.md)

**Memory (Reported)**

- Apple engineers say the webview memory limit is not a fixed number, depends on device and load, and cannot be raised. [Apple forum](https://developer.apple.com/forums/thread/133449)
- On iOS 26.3 and later, an iPhone 17 Pro with 12 GB of RAM still had its WebContent process killed at an ActiveHard limit of 2048 MB, in both Safari and WKWebView; iPad did not hit it. [Apple forum](https://developer.apple.com/forums/thread/823061)
- A Three.js app that worked on iOS 18 crashed on iOS 26 when swapping large models, logged as a per-process jetsam limit near 2 GB. [Three.js forum](https://discourse.threejs.org/t/memory-limit-crash-on-ios-26/86978)
- Heavy WebGL pages can enter a reload loop under memory pressure with no JavaScript error. [WebKit 300782](https://bugs.webkit.org/show_bug.cgi?id=300782)
- WASM compile can spike memory at startup (seen in games on iOS 18.4). Rapier WASM loads early, so measure it. [WebKit 291677](https://bugs.webkit.org/show_bug.cgi?id=291677)
- **Estimate:** target 1 GB total across JavaScript, GPU textures and WASM, leaving headroom under the 2 GB kill line.

**Heat (Reported)**

- One game-dev guide says sustained thermal throttling can drop frame rates 30 to 50 percent over long play. [abratabia](https://abratabia.com/mobile-browser-performance/battery-and-thermal.php)
- Netmarble's Android case study found resolution scaling cut GPU load and heat the most, and held a 30 fps floor. [Android Developers](https://developer.android.com/stories/games/netmarble-got-adpf)
- **Estimate:** keep the existing adaptive quality tiers, add dynamic resolution, and set a 30 fps floor. A glide game has no menu pauses, so test a continuous 10-minute run.

**Android WebGPU (Verified for Chrome, Estimate for webviews):** Chrome 121 enabled WebGPU by default on Android 12 and up with Qualcomm and ARM GPUs. [Chrome blog](https://developer.chrome.com/blog/new-in-webgpu-121). Whether a Capacitor Android WebView behaves the same needs a real-device test.

## 2. Fastest path to a shippable iOS app

| Path | What it is | Upside | Risk |
| --- | --- | --- | --- |
| Capacitor | Your web build inside a WKWebView | One codebase, fastest, precedent exists | Webview memory cap and GPU-process kills |
| Expo + react-native-webgpu | Native WebGPU (Metal on iOS, Vulkan on Android) running Three.js | No webview, no WebContent cap (Estimate) | Less proven for a large 3D world; no Expo Go; needs prebuild |
| PWA only | Safari home-screen install | No review at all | No App Store presence; same Safari memory cap |

- **Precedent (Reported):** a Three.js game in a Capacitor WKWebView went from first commit to approved in 17 days across 247 commits, making no network calls. Its four near-failures: an ANGLE renderer flag, the GPU process dying (world goes black while code runs), a StoreKit 2 race, and a world-wrap bug. [raxxo write-up](https://raxxo.shop/blogs/lab/shipping-a-three-js-game-to-the-ios-app-store)
- **Native WebGPU path (Reported):** react-native-webgpu runs Three.js examples on Metal and Vulkan, and Three.js works with it since r168 with a metro config tweak. [Shopify Engineering](https://shopify.engineering/webgpu-skia-web-graphics), [package page](https://www.npmjs.com/package/react-native-webgpu). A WebGPU puzzle game shipped on Expo in three days, but it is a small game. [Expo blog](https://expo.dev/blog/purrkour-webgpu-typegpu-game-expo-three-days)
- **WebGPU in WKWebView:** an Apple engineer said the feature works in WKWebView once enabled by default, and pointed to iOS 26. [Apple forum](https://developer.apple.com/forums/thread/770862). Known bugs: canvas flicker in a WebGPU game, filed as a duplicate of an instancing bug [WebKit 301627](https://bugs.webkit.org/show_bug.cgi?id=301627), and a WebContent/GPU crash on iPhone 15 at iOS 26.4 that did not occur on iPad [Apple forum](https://developer.apple.com/forums/thread/822200). **Re-test on every iOS point release.**
- **App Review guideline 4.2 (Reported):** rejections say the app is not sufficiently different from browsing the web, and a long thread shows a webview app rejected ten times. [Apple forum](https://developer.apple.com/forums/thread/806726). Community advice for games: bundle the game so it works offline, because live website wrappers are usually rejected. [Ionic forum](https://forum.ionicframework.com/t/can-i-release-a-mobile-optimized-version-of-my-online-game-on-ios-using-capacitor/223116). Another thread shows a game rejected under 4.2 and answers suggesting Game Center and other native features. [Apple forum](https://developer.apple.com/forums/thread/704430)
- **Guideline 4.7 (Reported):** this covers apps that host other people's HTML5 games and bars real-money gaming in non-embedded code. A single bundled game is not what it targets, but shipping the game inside the binary keeps you clear. [Apple news](https://developer.apple.com/news/?id=09062019b)
- **Estimate, what to add so it is clearly an app:** bundled offline assets, Game Center or save state, haptics, gamepad support, and a real onboarding. Apple also tightened language on low-quality apps in June 2026. [MacRumors](https://www.macrumors.com/roundup/app-store-review-guidelines/)

**TestFlight steps (Verified):** upload a build to App Store Connect, then invite up to 100 internal testers (App Store Connect users) or up to 10,000 external testers. The first build for external testers goes to Beta App Review, builds last 90 days, and you answer the encryption-export question on upload. [Apple TestFlight](https://developer.apple.com/TestFlight/), [Apple Help: overview](https://www.developer.apple.com/help/app-store-connect/test-a-beta-version/testflight-overview), [external testers](https://www.developer.apple.com/help/app-store-connect/test-a-beta-version/invite-external-testers)

**Android:** a Trusted Web Activity opens your live PWA in Chrome without browser UI, verified through Digital Asset Links, and falls back to a Custom Tab if verification fails. [Android docs](https://developer.android.com/develop/ui/views/layout/webapps/guide-trusted-web-activities-version2). It needs your site online and PWA-quality offline behavior, so a bundled Capacitor build is the better fit for an offline game. Fees: $99 a year Apple, $25 once Google (see the first research library).

**Realistic timeline for one person (Estimate, anchored on the 17-day precedent for a smaller game)**

- Week 1: device soak test on both paths (below). Pick one.
- Week 2: Capacitor or Expo shell, bundled assets, WebGL 2 switch, internal TestFlight build.
- Weeks 3 to 4: budgets, dynamic resolution, native touches, crash handling for lost GPU context.
- Week 5: external TestFlight with 10 to 20 people (triggers Beta App Review).
- Week 6: App Store submission; Google Play in parallel.

## 3. Free hosting as of December 2026

| Host | Free limits | Fit for Descent |
| --- | --- | --- |
| **Cloudflare Workers static assets** | Static requests free and unlimited; 20,000 files per version; 25 MiB per file; no extra cost to store assets; 100,000 Worker requests a day only if code runs (Verified) [limits](https://developers.cloudflare.com/workers/platform/limits/), [billing](https://developers.cloudflare.com/workers/static-assets/billing-and-limitations) | **Best.** Keep every file under 25 MiB |
| **Cloudflare R2** | 10 GB-month storage, 1M Class A, 10M Class B ops a month, free egress, Standard storage only (Verified) [pricing](https://developers.cloudflare.com/r2/pricing). The page does not say whether a payment method is needed | Use for oversize files and later updates |
| **GitHub Pages** | 1 GB published site, 100 GB a month soft bandwidth, 10 builds an hour soft; not for running an online business or commercial transactions (Verified) [limits](https://docs.github.com/pages/getting-started-with-github-pages/github-pages-limits) | OK for a free demo, tight for large assets |
| **itch.io HTML5** | 1,000 files, 500 MB extracted, 200 MB per file, raisable on request; mobile always click-to-launch fullscreen; large games load worse than downloads (Verified) [itch.io docs](https://itch.io/docs/creators/html5) | Good for a web demo and discovery, not the main host |
| **Firebase Hosting (Spark)** | 10 GB storage; 360 MB a day of data transfer (Reported from the pricing page) [Firebase pricing](https://firebase.google.com/pricing?hl=pt-BR) | About 10 GB a month of traffic, too small |
| **Netlify Free** | 300 credits a month, a hard cap; bandwidth 20 credits per GB, so roughly 15 GB before deploys (Reported) [Netlify docs](https://docs.netlify.com/manage/billing/billing-for-credit-based-plans/credit-based-pricing-plans/), [analysis](https://netli.fyi/blog/netlify-free-plan-limits-2026) | Too small; sites pause when credits run out |
| **Vercel Hobby** | Restricted to non-commercial personal use (Verified) [fair use](https://vercel.com/docs/limits/fair-use-guidelines.md) | Avoid if the game will ever have ads or sales |

**For the mobile apps, hosting is not needed:** bundle the assets inside the binary, which is also what helps with App Review. I did not research App Store or Play size limits, so check the current binary and download caps before you plan several hundred MB of assets. **Not verified:** whether Cloudflare's free terms allow a commercial game.

## 4. Top risks and the cheapest test for each

1. **iOS memory kill (WebContent about 2 GB).** Test: soak scene with terrain, forest, Rapier WASM and cloth, 30 minutes on a real iPhone, watching memory in Xcode Instruments.
2. **WebGPU instability in WKWebView.** Test: same scene on an iPhone 15-class device at the newest iOS; keep a one-line switch to WebGL 2.
3. **App Review 4.2 rejection.** Test: get an internal TestFlight build early, then external, which runs Beta App Review on the first build.
4. **Heat and battery.** Test: a continuous 10-minute run, logging frame time; add dynamic resolution.
5. **Free-host file caps.** Test: the existing check-assets script already fails any file over 25 MiB.
6. **Compute cloth on phones.** Test: run the cloth on its own at the target frame rate; fall back to a small CPU verlet cape.
7. **Expo path viability.** Test: render the current placeholder scene under react-native-webgpu and compare memory with the Capacitor build.

## 5. Ranked: the 10 highest-value things to build or test first

1. A memory soak scene on a real iPhone (risk 1).
2. A Capacitor shell with bundled assets and an internal TestFlight build.
3. The same scene under Expo and react-native-webgpu, to compare.
4. A WebGL 2 switch and lost-context recovery.
5. Dynamic resolution plus a 30 fps floor.
6. Terrain chunk streaming with a hard memory cap.
7. Octahedral-impostor forest beyond a near ring of real trees.
8. Cloudflare Workers static assets deploy with the check-assets gate in CI.
9. Native touches for review: save state, Game Center, haptics, gamepad.
10. An Android real-device pass on a mid-range phone, using Capacitor.
