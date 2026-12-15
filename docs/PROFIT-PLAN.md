# Descent: profit plan (2026-12-14)

Status: plan only. No paying client or replied lead exists yet, so the sales steps come before more building.

## Recommendation
Premium, not free-to-play. One price, no ads, no energy timers, no loot. Free first range as a demo, full game unlocks once (target $4.99 to $6.99). Pitch Apple Arcade in parallel; Arcade is the only route with a guaranteed payment.

Why:
- Free-to-play is 96% of downloads and about 99% of mobile game revenue, and the money sits in a few top games; the median monetizing game earns hundreds of dollars a month. A one-person F2P game with no ad budget will not get there.
- Premium is the less crowded lane: about 750 premium mobile titles launched in 2025 (up 77%), and Apple is curating for paid games.
- Descent's strengths (silent, painterly, no pressure, 12-hour journey) fit a paid, ad-free game and fit Apple Arcade's no-ads, no-IAP rule. They do not fit F2P loops.
- Apple takes 15% instead of 30% while proceeds stay under $1M a year (Small Business Program; apply once). Developer Program fee is $99 a year (confirm at enrolment).

## Honest odds
Most premium indies earn little. A realistic good outcome from a first game is low five figures; a hit is not plannable. The plan is built to spend little (hosting free, no ad spend) and learn fast.

## Sales steps first (nothing below is built until step 1 and 2 show interest)
1. Landing page + email list on Cloudflare (his own account): one screenshot or 20 s capture, "play the first range free in your browser", email box. Goal: 200 signups. Under 5 signups after real posting = stop or rethink.
2. Playable web demo link posted where the audience is: r/WebGames, r/IndieGaming, TikTok/Reels capture of the descent, Sky and Journey fan spaces. Track plays and signups.
3. TestFlight build to 20 people from the list after the wrapper test works (Capacitor; needs the Xcode test and the soak number first).
4. Apple Arcade pitch via Apple's contact form once there is a 2-minute video and a playable build (Apple asks for unreleased, distinctive games).
5. Launch paid on the App Store with the free first range, wishlist list emailed on day one.

## Build items that serve sales (in order)
1. Art pass: ground, sun disc, one colossus. A game that screenshots well sells; this is the biggest gap today.
2. iPhone test: framerate, thermal, memory soak (Xcode + Capacitor).
3. Save system + one more range (floating origin) so there is a real first chapter.
4. Floating stick, surfboard, human figure: done (v0.0.14).

## Decisions needed from Michael
- Price: $4.99 vs $6.99 (default $4.99, test later).
- Own Cloudflare account/email for the landing page.
- Who posts and films the capture (default: Michael films phone screen, Claude writes copy).

## Sources
- GamesIndustry.biz via PocketTactics, "Premium mobile games are on the rise": https://www.pockettactics.com/premium-mobile-games-increase
- Sensor Tower State of Gaming via Outlook Respawn: https://respawn.outlookindia.com/gaming/gaming-news/mobile-games-82-billion-revenue-2025-sensor-tower-report
- MWM mobile game monetization stats: https://mwm.ai/glossary/mobile-game-monetization
- Apple Small Business Program: https://developer.apple.com/app-store/small-business-program/
- Apple Arcade "concept to catalog": https://developer.apple.com/videos/play/meet-with-apple/244
- Apple Arcade contact form (per developer forum): https://developer.apple.com/contact/apple-arcade/
