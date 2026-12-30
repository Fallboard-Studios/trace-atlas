# Intent: Robots out of sight — the charging stations go; a robot leaves behind cover or by the edge

Confirmed via `interview-me` on 2026-12-24 (eight questions, then the restate: "yes, write the intent"), ahead of a
`spec-driven-development` pass. From [the idea file](../ideas/robots-out-of-sight.md) (direction agreed 2026-12-22).
It goes ahead of the audio overhaul's Stage 10 ([plan.md](../todo/plan.md), Crawford, 2026-12-24) and takes roadmap
number [107](../todo/roadmap.md#107-robots-out-of-sight-the-charging-stations-go-a-robot-leaves-behind-cover-or-by-the-edge)
(his ruling on the intent's open questions, 2026-12-24).

**Shipped and archived, 2026-12-29** (PRs #719, #720 and #721). Where the build moved from this intent, the spec's
[§8, "As built"](../specs/ROBOTS_OUT_OF_SIGHT.md#8-as-built), says so.

Where a line is Claude's and not something Crawford ruled on, it says so. Claims about today's behaviour were read
against `main` at PR #716 on 2026-12-24. The idea file's measured figures (121 worlds, swim times, overlaps) are quoted
from it and were not re-run.

## Outcome

The charging stations are removed: `src/systems/stations.ts`, `src/components/stations/`,
`src/animation/stationRipple.ts`, their three drawn layers in `OceanScene.tsx`, the station constants and
`Robot.stationId`. A robot going home swims to something nearby that hides it (a structure in its own row, or the
left or right edge of the world). It slides fully out of sight over its last bar as its sound fades, and later comes
back out the same way. Nothing warps: no shrink, no opacity fade, no ripple.

## Why now

Crawford, 2026-12-22: robots are "warping in and out", and "there isn't magic". A transit stop was rejected because "it
requires multiple robots to be in the same spot at once". "Companies tend to come and go all at once and there might
not be any buildings in the world at a given moment." On 2026-12-24 he put this ahead of the overhaul's next stage,
and the idea file argues for landing it before Stage 12 (the band): the bass seat changes who is out, which is easier
to judge without the station in the way.

## What the code says today (checked 2026-12-24)

**The station**
- Each world derives 2 or 3 stations (`STATION_COUNT_MIN`/`MAX`) of 6 slots (`STATION_CAPACITY`) from its noise map
  (`deriveStations`, cached per placed actors array by `getStations`). Stations are never saved or linked:
  `stationId` appears in no session code.
- At load, `placeRosterAtStations` (`spawnSystem.ts`) puts every robot at its station's port (roster index modulo
  station count). Docked robots start `'charging'`, Active ones `'exiting'`.
- The entry and exit "arc" (`stationArc`, `workLoop.ts`) scales the body between 1 and `STATION_PORT_SCALE` (0.15)
  and fades its `autoAlpha` between 1 and 0. The robot's halo waves ride on it (`useHaloMotion`'s `decorateArc`: the
  halo is invisible except during this arc), and the station's ripple plays beside it.
- Readers: the work loop, the roster placement, `OceanScene.tsx` (the stations' L4 plates in `back`, L3 in the
  `stations` sheet, front fragments in `front`), `sceneStack.ts`'s `stations` slot, `lifecycleSim.ts`, and the robot
  screen's words (`probe.ts`). No song code reads stations. The song code reads `RECALL_LEAD_SECONDS` only through
  `SPELL_EDGE_SECONDS` (`sectionGroups.ts`, `busyRun.ts`).

**Going home**
- The song form recalls a robot `RECALL_LEAD_SECONDS` (24) before its exit, in bars by the tempo
  (`robotSystems.ts`). `SPELL_EDGE_SECONDS = RECALL_LEAD_SECONDS`, so changing the 24 seconds would change songs.
- On recall, a robot in transit or waiting drops its leg at once. One that is working finishes its job (6 to 10 s,
  `JOB_BASE_MIN/MAX_SECONDS`). Then it swims to the nearest station with a free slot and holds at the port,
  `'entering'`, visible and playing.
- `stationFadeSystem.ts`, a `'16n'` transport tick, starts the fade. A Recalled robot waits at its port until its
  hold's last bar (measure `dockingHoldUntilMeasure − 1`). With half a bar or more left (`STATION_FADE_MIN_STEPS` = 8
  sixteenths) the volume ramp (`AudioEngine.scheduleStationFade`) and the entry arc (`enterOnBar`) both run to the bar
  line. With less left, the robot holds at full volume and both take the whole next bar: it plays one bar past its
  exit (the November "hold").
- The dock's silence begins only at `'charging'` (`isDockMuted`, `robotAudibility.ts`): Docked or Undocking **and**
  `'charging'`. A soloed robot is heard in its station, and a Solo mid-fade cancels the fade.
- Turn-back: a robot made Active again mid-entry has the arc reversed (`turnBackAtPort`), and the engine ramps its
  volume back over `STATION_FADE_RECOVER_SECONDS` (0.5).

**Coming out**
- Docked moves to Undocking on the measure before the entrance and lands on Active on the entrance
  (`stepSongDocking`), so there is always one Undocking bar. Today the robot stays hidden and silent through it. On
  Active it is heard at once, and the 1-second exit arc fades it in at the port.

**The scene**
- The world is 1920 × 1080 (`WORLD_WIDTH`), fitted to the screen `xMidYMax slice` (`OceanScene.tsx`). On a portrait
  phone, part of the width shows and the deck pans.
- Draw order, back to front: `back`, the back robot row (drawn at `BACK_LAYER_SCALE` 0.75), `mid`, bubbles,
  `stations`, the front robot row, the dissolve copies, `front`, then the camera's `marker` layer, in front of every
  building. So the front row passes behind foreground structures only, and the back row behind midground and
  foreground.
- `midgroundSilhouettes.ts` measures boxes from the renderers' own output, but as bounding boxes, not solid shape.
- The deck camera follows only `Active` or `Recalled` robots, and lets go when its subject lands on Docked
  (`deckCamera.ts`). The followed-robot marker is drawn in front of every building.
- Under reduce motion the station arc becomes a 0.3 s fade in place (`STATION_REDUCED_ARC_SECONDS`). Swims have no
  reduce-motion path (`swimAnimation.ts`), so robots swim either way.
- Swim speed is `SWIM_SPEED` (120 units a second).

**The words**
- The robot screen's status line (`probe.band.statusLine`) reads e.g. "Auto · Salvage · Docked · Charging · 85%".
  Docking words: Docked / Undocking / Active / Recalled. Activity words: Charging / Exiting / In transit / Working /
  Waiting / Returning / Entering, with lore lines such as "CELL REPLENISHMENT", "BERTH DEPARTURE", "RETURNING TO
  BERTH" and "BERTH ARRIVAL".

## Behavior

**Leaving**
- **It keeps working until it's time** (Q3). After recall a robot goes on taking jobs that finish in time. It leaves
  for its cover late enough to arrive just before its last bar. When no job fits the time left, it bobs in place
  until it must go. It never hovers beside its cover waiting, as robots wait at the port today.
- **The spot.** The nearest place in the robot's own row whose solid shape covers the robot's whole body, and that no
  other leaving robot has taken. The edge is used when there is no such place, or when the edge is less than half as
  far (Q8). That ratio is one named constant Crawford tunes at the gate. The idea measured about 7% of trips using the
  edge and a longest trip of 10.5 s under this rule. "Edge" means the left or right side of the 1920-wide world.
- **The sound fades as today** (Q1). The station fade's rule is unchanged: over the robot's last bar, or over what
  is left of it when the robot arrives with half a bar or more to go. It ends on the bar line. No seed's sound
  changes.
- **The body is hidden only by cover** (Q1, Crawford's correction: "don't let it visually fade out until it's fully
  hidden"). The robot stops just short of its cover. Over the same seconds as the fade, it slides behind the cover
  (or past the edge) and is fully hidden as the volume reaches zero. No opacity fade, no shrink, no ripple, no halo
  waves. Once fully hidden it may be switched off unseen.
- **A late robot keeps today's hold** (Q2). If it is not where it can make the whole slide inside its last bar, it
  plays on at full volume and slides and fades over the next whole bar. It is never silent while in view.
- **Then it is gone.** Hidden, silent, not clickable, holding no spot.
- **Solo keeps playing, hidden** (ruled 2026-12-24 on the open questions). As today, Solo beats the dock: a soloed
  robot that has gone out of sight is still heard, and a Solo mid-fade cancels the fade. Its body stays hidden.
- **Turn-back** (the idea's lean, confirmed in the restate). A robot made Active again mid-slide slides back out from
  where it is, and its volume ramps back up as November ruled.
- **The camera's marker lets go** as the robot starts to slip behind, since the marker is drawn in front of buildings.

**Coming back**
- **It slides out silently in its Undocking bar** (Q4). From a hidden spot near its first job, it slides out during
  the bar before its entrance, silent, and is fully in view when it is first heard, on its first bar.
- **A world's first bar** (Q5). Robots that are out from bar 1 are already in view, at or beside their first jobs,
  when the world appears. No slide and no lead-in bar. Only robots that enter later slide out.

**Reduce motion** (Q7): the same slide. Under the system's reduce-motion setting a robot still swims behind its cover
and slides out from it. No fade in place.

**The words** (Q6, and the open questions, 2026-12-24): placeholders now, final wording at UI Phase B (copy). Every
word that speaks of a station or a dock changes, so nothing on screen claims a station that isn't there: the docking
words Docked and Undocking, the activity words Charging, Exiting, Returning and Entering, and their lore lines ("DOCKED",
"UNDOCKING", "CELL REPLENISHMENT", "BERTH DEPARTURE", "RETURNING TO BERTH", "BERTH ARRIVAL"). Claude's examples from
the interview: Docked → "Off shift", Charging → "Off shift", Exiting → "Heading out", Returning and Entering →
"Heading off"; the spec proposes the rest. The battery word and number stay: the gauge already just follows the song.

**The phone's edge** (ruled 2026-12-24): on a portrait phone a robot leaving by the world's edge may leave the picture
before it reaches the edge. That is accepted as it stands.

**Unchanged**: the song form, `RECALL_LEAD_SECONDS`, the docking states and holds, the battery gauge, deterministic
replay, saves, links and every seed's sound. "A robot keeps playing until it is gone, and its sound and body leave
together on the bar line" ([the November intent](play-until-in-the-station.md)) still stands.

## How it is proved

- **Crawford's gate** (from the idea file, confirmed in the restate): he watches a song ending and a song start in a
  dense world, a habitat world and a construction world, at about 40 and 160 BPM, on desktop and on a portrait phone.
  The edge ratio (Q8) is tuned there.
- **The late-robot sim, re-run** with the new trips (`lifecycleSim.ts`). Late robots stay at or near zero on the song
  form.

## Style / constraint

- **No new art.** No hatches, doors or vehicles. Cover is what is already drawn.
- **Cover is solid shape, not a box.** It is measured from what is drawn, as `midgroundSilhouettes.ts` measures from
  the renderers' own output, but by solid shape, so a crane's mostly-empty box doesn't count. Checked per robot and
  per row.
- **Strict Separation stays.** The volume ramp and the slide start from a transport callback, as
  `stationFadeSystem.ts` does today. The work loop and its GSAP timelines never call `AudioEngine`.
- **No new drawn layer.** The front row hides behind `front`, the back row behind `mid` and `front`.
- **Timelines live in `timelineMap`** under the `'world'` scope, as the work loop's do today, so a power-off pauses
  them.

## Out of scope

- New art (hatches, doors, vehicles).
- Moving to the other row to find cover. Every back row has cover, and the front row has the edge.
- Changing the 24-second recall lead (it would change songs), or any sound.
- Going far away in depth, shutting down in place, a transit stop (Crawford, 2026-12-22).
- Fading the sound early and letting the robot finish its walk silently. Dropped in the idea file: the longest trip
  fits the 24 seconds, and it would break the November rule.
- Structures that come and go mid-world. They don't exist today, but the rule already handles a bare world.
- How robots leave when the later transport skips to another song (no 24 seconds of warning). That item decides it.
- The final wording of the robot screen's words (UI Phase B).

## Open questions (Crawford's; not guessed)

None left. The five raised with the intent were ruled on 2026-12-24: roadmap 107; Solo keeps playing while hidden;
the plainer words for every station and dock word, lore lines included; CLAUDE.md updated; the phone's edge accepted.

## Docs and CLAUDE.md (ruled 2026-12-24: "update CLAUDE.md")

CLAUDE.md's reference lines that name stations are reworded with the docs they point at, in the build's docs work, so
they never describe stations that are gone or a hiding rule not yet built: `docs/ANIMATION_SYSTEM.md` ("station-arc"),
`docs/BUILDING_DESIGN.md` ("station placement"), `docs/ROBOT_LIFECYCLE.md` ("charging stations", "the wait at the
port", "turn-back"). `docs/ROBOT_DESIGN.md`'s CLAUDE.md line names no station, so it stays. Claude proposes the
wording; Crawford approves it.

## Known implementation note (not yet spec'd)

- **The slide's speed.** A slide over a bar lasts about 1.5 s at 160 BPM and 6 s at 40 BPM, over roughly a body width
  (about 79 to 169 units in the front row). That is slower than `SWIM_SPEED` (120) at slow tempos. The spec picks
  where "just short" is, and whether the slide eases.
- **The silent slide-out.** `isDockMuted` silences only `'charging'`. A robot sliding out in its Undocking bar needs
  the dock's silence to cover that new activity, or it is heard.
- **"Near its first job".** The first job is chosen by `chooseNextSite` after the robot comes out. The spec decides
  whether the site is chosen at the Undocking landing, or the hidden spot is picked another way.
- **"Arrive just before the last bar"** needs the trip's seconds against the bar line's time. The tick and the loop
  run on two clocks (the music's and wall-clock), so the spec says how the loop learns when the last bar starts.
- **Spot taking.** Leaving robots avoid spots already taken. The idea measured 1 robot per spot typical and 4 at
  worst, against 3 typical and 8 at worst for "nearest spot" alone.
- **What goes.** `stations.ts`, `components/stations/`, `stationRipple.ts`, the station constants, `Robot.stationId`,
  the station sheet in `sceneStack.ts`, and the halo waves (`haloWaves.ts`, `haloWavesMotion.ts`, `useHaloMotion`'s
  `decorateArc`), which only play on station arcs. The station fade stays and is renamed. `lifecycleSim.ts` moves to
  the new trips. The docs that describe stations (ROBOT_LIFECYCLE, BUILDING_DESIGN, ANIMATION_SYSTEM, ROBOT_DESIGN's
  halo) follow.
