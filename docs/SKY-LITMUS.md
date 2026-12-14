# Sky litmus test for Descent (2026-12-14)

Michael confirmed 2026-12-14: he means Sky: Children of the Light, the iOS app (thatgamecompany). "Sky 2" is not a real title. Sky: The Two Embers is an animated feature, not the game.

## Facts found
- Free-to-play, iOS July 2019, Android April 2020, later Switch, PS4, PC. Custom engine (Wikipedia). The studio calls it "Beyond Engine" in an 80.lv interview.
- Development took seven years against a three-year plan (PocketGamer.biz, GDC coverage). The studio had under 200 staff (Wikipedia).
- Early on the team built a fully working flight simulator, then landed on a simple set of familiar controls (Apple "Behind the Design").
- Download size about 2.7 to 2.8 GB (App Store, TouchArcade, April 2026). Reviews mention re-downloading realm content on demand.
- Requires iOS 15 or later (App Store listing).
- GDC 2020 art talk (Yuichiro Tanabe): light is both a visual tool and a theme; level themes are sequenced to build an emotional arc. The page gives no technical numbers and the slides are members-only.
- GDC 2026 rewind on dynamic environment lighting: a cube map centered on the player, ray-traced on the CPU, so lighting changes without costing GPU time (secondary summary only; the full transcript was not readable).
- 160 million downloads reported (PocketGamer.biz). Monetized by cosmetic in-app purchases.
- Apple iPhone Game of the Year 2019; Apple Design Award 2020.

## What it tests in Descent's plan
1. Experience bar, not stack. Sky proves a quiet, light-driven flight game can reach a mass audience on phones. It is a native custom engine, so it does not prove the webview path survives iOS memory limits.
2. Scope. Seven years and a studio. Descent must stay one continuous descent: one environment family, one lighting system, one controller. No multiplayer, no live service.
3. Controls. Sky dropped a flight sim for simple controls. Keep Descent's glide to pitch, roll and one flare input.
4. Lighting. Borrow the idea: update environment lighting (sky, sun, lake reflection, spectrum glow) on the CPU at a low rate from the sun clock, and keep the GPU for terrain and forest. Test this in the week-1 spike.
5. Size. Sky ships about 2.8 GB with on-demand realms. Descent should aim far below that and generate terrain and audio procedurally.
6. Emotional arc by theme sequence: map to Descent's ranges, forests, plateaus, valley, sunset.

## Next
- Confirm the title with Michael.
- Optionally watch the GDC 2020 and 2026 talks (GDC Vault is members-only) for numbers.
