# Descent: reference notes (viewed 2026-12-14, nothing stored)

Images of licensed games and the owner's paintings are copyrighted, so no image files live in this repo. These are written observations from official store galleries and trailers viewed in Chrome. Astra repeats the viewing with the screenshot protocol in the master prompt.

## Journey (Steam gallery, thatgamecompany)
- **Scale by contrast:** a tiny cloaked figure against ruined columns and a raised road. The figure is under 10% of frame height; the world carries the awe.
- **Palette discipline:** one dominant hue per chapter (warm sand and orange, then cold blue-grey and mauve in the ruins). Haze compresses far shapes into flat silhouettes.
- **Goal as light:** in the dark ruins a pale shaft of light rises from the far mountain. The destination is always visible and always glowing. Descent copies this with the valley and the sun in the gorge.
- **Cloth is the character:** the scarf glows and carries state (charge). Descent's cloth and spectrum do the same job.
- **Readable path:** glowing glyph roads and low-contrast side ruins tell the player where to go with no UI.

## Steep (Steam page)
- The gallery on the Steam page opened an unrelated awards-show video, so no Steep stills were captured. Observations come from reviews and design write-ups already in the doc: freedom of lines and proximity flying are the draw; weightless, twitchy flight is the complaint. Descent answers with inertia and lag in attitude (`src/flight.ts`).

## STORROR Parkour Pro (Steam gallery)
- Photoreal London rooftops: a lone athlete seen from behind on a ledge, city to the horizon. Vista framing, figure small and central, big sky. Good model for the "pause on a precipice" moments.
- Close shot: a tree trunk, wet concrete, flowering ground cover, shrubs at the edge of frame. This is the density and ground clutter Descent needs under the giant trees at ground level (phase 2 vegetation).
- Reception: mostly positive overall, mixed recently, early access since 2025. The pitch is physics-driven movement plus motion-captured animation. Takeaway: flow comes from forgiving physics, not from move count.

## Evangelion
- Not captured (no official gallery fetched). Use only for proportion study: very long limbs and neck, small head, narrow torso. Never copy a design, name or palette. See "The being" in the master prompt.

## Spectral figure (third owner reference)
- Painter identified via Gemini reverse search as José Gamarra (title unconfirmed). Independent sources agree the painter's work is dreamlike jungle with light through the canopy. Take: single shaft of light, dark-to-glow contrast, enclosing foliage, spectral body head-to-feet.

## What this means for the build
1. Figure under 1% of frame at the largest scenes; grow only when the camera drops close.
2. One dominant hue per chapter, haze for depth, silhouettes for far ranges.
3. The goal is lit and always in view.
4. Cloth and spectrum carry all state; no HUD.
5. Inertia in flight, forgiveness in contact.
