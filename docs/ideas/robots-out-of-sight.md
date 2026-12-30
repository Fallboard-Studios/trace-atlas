# Decision: Robots leave by going out of sight — the charging station goes

**Status: direction agreed with Crawford, 2026-12-22; interviewed 2026-12-24 as roadmap
[107](../todo/roadmap.md#107-robots-out-of-sight-the-charging-stations-go-a-robot-leaves-behind-cover-or-by-the-edge),
[intent](../intent/robots-out-of-sight.md). The intent supersedes this file where they differ (no visual fade, a silent
slide-out, reduce motion keeps the slide). Shipped and archived, 2026-12-29.** Read against `main` at PR #714.

Crawford's decisions, Claude's leans and the open questions are kept apart. A lean is not a decision.

## Problem statement

How might robots come and go in a way that makes sense in a world with no magic, works in a crowded world and a bare
one, never needs several robots in one spot, and leaves the music exactly as it is?

## Crawford's decisions (2026-12-22)

- The station's look is wrong for the story: robots are "warping in and out", and "there isn't magic".
- Not these: going far away in depth, shutting down in place, or a transit stop ("it requires multiple robots to be in
  the same spot at once which is also part of the problem here").
- "Companies tend to come and go all at once and there might not be any buildings in the world at a given moment."
- "Maybe simplifying is the way to go here and we just hide them behind a building or off screen."
- **The rule, agreed:** a robot leaves by going to something nearby that hides it, a structure or the edge of the world,
  and comes back the same way. There is no station.

Still standing from 2026-11-14 ([intent](../intent/play-until-in-the-station.md)): a robot keeps playing until it is gone, and
its sound and body leave together on the bar line.

## What the code says (verified 2026-12-22)

**The station today**
- Each world has 2 or 3 stations holding 6 robots each (`src/systems/stations.ts`). They are derived from the seed and
  never saved or linked.
- The warp is three things: the robot shrinks to 15% (`STATION_PORT_SCALE`), its halo waves run (`haloWaves.ts`), and
  the station ripples (`stationRipple.ts`).
- What depends on it: the work loop, the starting roster (`placeRosterAtStations`), three drawn layers in
  `OceanScene.tsx`, the loop sim, and the words "Docked" and "Charging" on robot screens. No song code reads it.

**Sound and the trip home**
- The song form picks the bar a robot leaves on. It is called home 24 seconds before that
  (`RECALL_LEAD_SECONDS`), plays all the way, waits at the station, then fades over the last bar (`stationFadeSystem.ts`).
- So the music already sets the exit. The one exception is a late robot, which plays on until it is in. The sim that
  counts them found none at 20, 110 or 200 BPM (roadmap 94, before the song form).
- Robots wait a long time at the station: a median of 16 to 18 seconds in the same sim.
- `SPELL_EDGE_SECONDS` equals `RECALL_LEAD_SECONDS`, so **changing the 24 seconds would change songs.**

**What is drawn in front of robots**
- Front-row robots pass behind foreground structures only. Back-row robots (drawn at 0.75) pass behind midground and
  foreground structures. No new layer is needed.
- Structures never appear or disappear while a world is playing. They are placed when it loads.

**The edge**
- The world is always 1920 × 1080 units and the window only crops or scrolls it. A window wider than 16:9 loses the
  top. A portrait phone shows part of the width and pans.
- So the world's left and right edges are the screen's edges on a desktop. On a portrait phone the edge may be out of
  view, and a robot may leave the picture before it reaches it.

## What was measured

All 121 test-grid worlds, 12 robots each, using the real drawn shapes. Only solid pixels count as cover, so light beams
and scaffold gaps don't. A robot counts as hidden when its whole body is covered.

| Question | Answer |
|---|---|
| Worlds with no structures | 0. The barest has 9 in the foreground and 6 in the midground |
| Worlds where the back row can hide every robot | 121 of 121 |
| Worlds where the front row can hide every robot | 105 of 121. In the other 16 the biggest robots need the edge |
| Robot body size, front row | About 79 × 40 units typical, 169 × 69 largest |
| Time to swim to a station today | 3 to 4 s typical, 10.7 s longest |
| Time to swim to the nearest cover or edge | 1.3 s typical, 7.2 s longest |
| Time to swim to the edge, from the worst spot | 8.7 s |
| Times robots are called home that involve 7 or more at once | About 1 in 3 |
| Times that involve all 12 | About 1 in 5 (everyone out goes home when a song ends) |
| Most robots hidden on top of each other, all 12 leaving, each taking the nearest spot | 3 typical, 8 worst |
| The same, when each avoids spots already taken | 1 typical (no overlap), 4 worst |

Barest districts for the front row: habitat and construction, where the edge is nearer than cover more than half the
time.

Not tested: how it looks in motion. The figures come from still shapes and random work sites.

## What changed from the first proposal

| First proposal | Verdict |
|---|---|
| No station; "offstage" means out of sight | **Holds** |
| A hidden robot is gone, not parked, and can come back from anywhere hidden | **Holds.** A building can't come down mid-world today, so this is safety for later |
| Only structures big enough to hide the whole robot count | **Holds,** checked per robot and per row |
| The music sets when a part stops, never the walk | **Already true,** apart from a late robot |
| In an empty world, fade the part and let the robot finish its walk silently | **Dropped.** The longest walk fits the 24 seconds, and it would break the November decision that a robot plays until it's gone |
| Robots fan out because each picks its own spot | **Needs a rule.** Picking the nearest spot alone piles them up |

## Recommended direction (Claude's leans)

### Leaving
1. **Pick a spot.** The nearest place in the robot's own row that covers its whole body and that no other leaving robot
   has taken. Use the edge when there is no such place, or when the edge is less than half as far. With that weighting
   about 7% of trips use the edge, against 15% for "whichever is nearer", and the longest trip is 10.5 s.
2. **Keep working until it's time.** Leave late enough to arrive for the last bar, instead of waiting beside the
   building for 16 seconds. If another job doesn't fit, bob in place. The 24 seconds stays as it is.
3. **Stop just short, then slip behind on the last bar.** The robot is hidden as its fade reaches zero. This is today's
   station timing with a slide in place of the shrink. A robot never sits hidden while still playing.
4. **Then it's gone.** Hidden, silent, not clickable, holding no spot.

### Coming back
5. **Pick a hidden spot near its first job,** one per robot, and slide out on its first bar, sounding at once as today.
   A new world opens the same way.

### What goes and what stays
- **Goes:** `stations.ts`, `components/stations/`, `stationRipple.ts`, the station constants, `Robot.stationId`, and the
  halo waves (they only play on station trips).
- **Stays, renamed:** the station fade (the volume ramp to the bar line) and the rule that an offstage robot is silent.
- **Unchanged:** the song form, docking states and holds, battery gauge, replay, saves, links and every seed's sound.

### Things to get right
- Cover is measured from what is drawn, like `midgroundSilhouettes.ts`, but by solid shape, not bounding box. A crane's
  box is mostly air.
- The deck camera's name marker is drawn in front of buildings. It must let go as the robot starts to slip behind.
- Turn-back: a robot called out again while slipping away slides back out from where it is.
- Reduced motion: fade in place at the spot, no slide.

## Where it fits

- **It changes no sound,** so it needs no listening gate and can run beside the audio overhaul, as UI Phase A does. It
  touches the work loop and the scene; the audio phases touch songs, sections and tunes.
- **Land it before Stage 12, the band** ([`04-band.md`](audio-overhaul/04-band.md)). The bass seat and quotes change who is out, and that is easier to
  judge without the station in the way.
- **Stage 14, the song level** ([`06-song-level.md`](audio-overhaul/06-song-level.md)), fits as it stands. Tempo changes in the break between songs, when
  every robot is already offstage. Its ±10% tempo changes don't affect the trip, which is measured in seconds.
- **Before UI Phase B (copy),** so "Docked" and "Charging" are renamed once.
- **For the later transport:** skipping to another song has no 24 seconds of warning. That item must decide how robots
  leave on a skip.

## Key assumptions to validate

- Slipping behind a building reads as "went somewhere", not as a glitch, at both slow and fast tempos.
- Twelve robots leaving at a song's end looks like a shift ending, not a scramble.
- Most cover is in the bottom third, so robots will mostly dive to leave. Does that look right?
- Late robots stay at zero on the song form with the new trips (re-run the loop sim).

**Gate (Crawford's):** watch a song ending and a song start in a dense world, a habitat world and a construction world,
at about 40 and 160 BPM, on desktop and on a portrait phone.

## Not doing (and why)

- New art such as hatches, doors or vehicles: the rule doesn't need any.
- Moving to the other row to find cover: every back row has cover, and the front row has the edge.
- Changing the 24-second lead: it would change songs.
- Structures that come and go: not in the app today. The rule already handles a bare world if they arrive.

## Open questions

1. **What do "Docked" and "Charging" become?** Claude's lean: "Off shift" for both. The battery gauge can stay, since it
   already just follows the song.
2. **How strongly should robots prefer cover over the edge?** Claude's lean: the edge only when it's less than half as
   far. Tune it at the gate.
