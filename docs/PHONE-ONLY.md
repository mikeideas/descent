# Building this from a phone, no Mac, no extra cost (2026-12-21)

## The loop
1. Claude app on the iPhone > Code tab > repo `mikeideas/descent` > describe the change. It runs on Anthropic's cloud machine.
   Needs a paid Claude plan (Pro and up); it uses that plan's normal limits, with no separate charge.
2. It changes the code, runs the tests and pushes. If it made a pull request, merge it in the GitHub app.
3. Cloudflare builds and publishes the push (after the one-time setup below). Free plan: 3,000 build minutes a month.
4. Play it in Safari. Share > Add to Home Screen makes it open full screen like an app.

Without a paid Claude plan: Google Jules (jules.google) does step 1 free, 15 tasks a day, on the same repo.

## One-time setup (Michael, in the phone's browser, his own Cloudflare account)
Workers & Pages > `descent` > Settings > Builds > Connect > GitHub > `mikeideas/descent`, branch `main`.
Build command: `npm run build && npm run check-assets`. Deploy command: `npx wrangler deploy`.

## The App Store is the one part that is not free
Apple charges $99 a year. A home-screen web app is free.

## The look to aim for
Reference: an AI-generated (Runway) concept video of a surfer on a huge wave, not a real game. A phone cannot draw that video live;
these get closest to it, in the order that changes the picture most:
1. Scale: a wave three to four times taller than the rider's current one, the rider small in the frame, camera higher and further back.
2. Light: dark navy water in the trough, turquoise only where the sun shines through the lip, low sun behind the wave, soft haze.
3. Water: long streaks drawn up the face, fine chop on top, a white cut line and spray off the board.
4. White water: a thick exploding curtain of spray off the lip and textured foam behind it, instead of flat white.
5. Backdrop: dark headland and beach close behind the wave; later an original flooded future city with a bridge.
6. Lens: water drops on the glass, slight blur at the edges, a cool film grade.
Each is one session. Check the frame rate on the phone after each one.

## The realism workaround (tested 2026-12-21)
- Live AI restyling of the game picture (Decart Lucy) is the only way to get the reel's exact look, and it costs about $0.01-0.02 a
  second, roughly $36-72 an hour per player. Not free, so out.
- What works free: real photographs laid on the 3D wave and carried by its flow, seen only from behind (the camera never leaves there).
  Built as a trial: run `npx vite`, open `/#photo`. Code: `loadPhotoWater` and `createBillows` in src/surf/waveMesh.ts.
- Pictures used in the trial, streamed from Pexels (free, commercial use, no credit needed): 16962476 (churning foam), 18051278 (foam lace).
  To ship, both need saving into src/assets (about 1024 px wide each), with Michael's yes.
- Still fake from the front: the outside of the lip. Next: photo spray sheets there, then a taller wave and the dark backdrop.
