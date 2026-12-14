# Descent: scale plan (decided 2026-12-14)

Michael's call: reaching the sun should take about two days of real play, across many sessions, with progress saved. Not two minutes.

## What that does to the design

The arithmetic matters more than the code. One steep descent like v0.0.11 (8000 drop, 14 km run) takes about 2 minutes at wingsuit speed. Two days of play, even if that means about 12 hours in total (two long days or several short ones), is roughly 360 of those descents. One long slope cannot be the game, and a wingsuit alone cannot carry it. The game has to be a sequence of different things, which matches Michael's earlier brief (mountain ranges, plateaus with a colossus each, surfable rapids, the valley at the end).

## Direction correction (2026-12-14, later)

Michael: this is a surfing-down-a-mountain game with jumps and wingsuit when the terrain allows, not a flying game. So the ground is the default state and flight is an exception earned by terrain (lips, gaps, cliffs). The 'climb back up' row below (thermals) is flight-first and is dropped unless Michael wants it; the descent should simply continue down through varied ground (snow, scree, forest, rapids, benches with colossi).

## Proposed structure (12 ranges, about 1 hour each, adjustable)

| Beat | Time | What it is |
|---|---|---|
| Descent run | 8 to 12 min | the current wingsuit and carve game, steep, speed 100 to 220 |
| Climb back up | 10 to 15 min | Sky-style updrafts: thermals over dark rock, wind columns, birds and clouds that recharge lift; the player reads weather to gain height |
| Rapids | 8 to 10 min | surfable river on the mountain (flow field), slower, rhythmic |
| Plateau and colossus | 15 to 20 min | on foot and short glides; one living colossus; the figure's light changes |
| Camp | 2 to 3 min | save point at a lit place; the sun clock and day count advance |

Over 12 ranges that is about 12 hours of play, and the sun crosses the sky about twice per day of play, so the sun clock tracks real play days, not distance alone. The lake grows only on the last range (so the early "speck of lake" needs a distant, always-visible sign: a faint shining line on the far horizon, not the lake itself). All of these numbers are constants to tune with Michael.

## Technical work this forces (in build order)

1. Floating origin: rebase the world around the player every few kilometres so float32 stays precise (at 3 million units from the origin, float32 jitters by about a quarter unit).
2. Streamed terrain: `heightAt` is already a pure function, so chunks can be generated on demand in rings around the player (near high detail, far coarse), and the range layout (summit, plateau, valley positions) comes from a seeded range table instead of one profile.
3. Distant imagery: far ranges as cheap silhouettes or impostors, since fog already layers them.
4. Save system: position, range, day count, spectrum state in localStorage now (works on phone and Mac), cloud save when there is an account; autosave at camps and every few minutes.
5. Pacing controls: a "rest" that fast-forwards the sun clock, and a way to resume exactly where the last session ended.
6. Multiplayer later: friends sharing a world needs the same seeded layout and a relay (Durable Objects or similar); only after the single-player journey works.

## Open choices (defaults in brackets)

- Total play length: 12 hours over two days [12 h; change if Michael means all-day play].
- Climb-back mechanic: thermals and updrafts [yes; needs Michael's yes before building].
- First build: floating origin plus a two-range prototype (descent, thermal climb, descent) to see whether the loop holds before building all 12.
