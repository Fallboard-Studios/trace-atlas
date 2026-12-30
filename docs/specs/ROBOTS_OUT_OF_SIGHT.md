# Phase Spec: Robots out of sight — the charging stations go; a robot leaves behind cover or by the edge

> **Execution Commands**
>
> - Type check: `npm run build:types` (`tsc --noEmit`)
> - Lint: `npm run lint`
> - Focused tests: `npx vitest run src/systems/cover.test.ts src/systems/workLoop.test.ts src/systems/workLoop.integration.test.ts src/systems/stageCues.test.ts src/systems/spawnSystem.test.ts src/utils/robotAudibility.test.ts src/systems/audioBudgetSystem.test.ts src/engine/AudioEngine.test.ts src/animation/deckCamera.test.ts src/systems/lifecycleSim.test.ts src/board/boardWorld.test.ts`
> - Unit tests: `npm test`
> - The sim's report: `npm run sketch:out-of-sight` (new, §5.3)
> - Build check: `npm run build`
> - Dev server: `npm run dev`

**Status:** spec written 2026-12-24 from the confirmed intent
[docs/intent/robots-out-of-sight.md](../intent/robots-out-of-sight.md) (`interview-me`, 2026-12-24, eight questions
and the restate; its five open questions ruled the same day) and [the idea file](../ideas/robots-out-of-sight.md).
Roadmap [107](../todo/roadmap.md#107-robots-out-of-sight-the-charging-stations-go-a-robot-leaves-behind-cover-or-by-the-edge),
ahead of the audio overhaul's Stage 10 in [plan.md](../todo/plan.md). **Approved by Crawford 2026-12-24, with every
recommendation of §7.2 taken ("Approved, go with your recommendations") and the §7.1 defaults standing.**
**Built 2026-12-24 to 2026-12-29** by [the plan](../tasks/ROBOTS_OUT_OF_SIGHT.md); all its gates passed, the last slice
not yet merged. [§8, "As built"](#8-as-built) records the gates' answers, the numbers and every departure.
**Amended 2026-12-26 at Checkpoint B (§1.13, Crawford's rulings): a robot leaves after the music, not on its last bar.**
It sings its last note, finishes its job, powers down and swims behind cover or past the edge. §1.13 replaces the
leaving half of §1.2, §1.4, §1.5 steps 1 and 2, the dock's silence in §1.7, and §1.8's moment; each says so at its top.
**Amended 2026-12-26 before Checkpoint B2 (§1.14, Crawford's rulings): spread out.** A group's slides out start at
seeded moments of the Undocking bar and end at seeded distances toward their first sites, still heard together on the
bar line; a leaving robot sometimes takes the cover the other way from the nearest.

**Where the facts come from.** Everything marked **(code)** was read in the repo on 2026-12-24 at `main` = PR #716
(`de4ee2bf`) while writing this spec. The idea file's figures (121 worlds, swim times, overlaps) were measured in a
scratch harness that was not kept; they are quoted, not re-run. §5.3's sim re-measures them on the shipped code.

---

## 0. Scope check

One capability: a robot comes and goes out of sight, with no station. Leaving, coming back and the measure of what
hides a robot cannot be judged apart (a slide needs cover, cover is only used by a slide), and the stations' removal
and the words are what the capability leaves behind. So no capability map. The plan builds it in four slices, each
ending green:

1. **Cover** — the solid shape each robot row hides behind, and the spot search (§1.3). Pure, no behaviour change.
2. **Leaving** — keep working until it's time, the trip, the slide behind cover on the last bar, the renamed fade
   system and audibility (§1.4, §1.5, §1.7).
3. **Coming back** — the silent slide out in the Undocking bar, the world's first bar, the camera (§1.6, §1.8).
4. **What goes, the words, the sim, the docs** — the stations, the halo waves, the placeholders, the sim re-run, the
   docs and CLAUDE.md lines (§1.9–§1.12).

---

## 1. Overview & Claude Explanation

### 1.1 Today (code)

**The station**
- `deriveStations` / `getStations` (`src/systems/stations.ts`) derive 2 or 3 stations (`STATION_COUNT_MIN`/`MAX`) of
  `STATION_CAPACITY` (6) slots per world from its noise map, cached per placed `actors` array. Never saved or linked:
  no session code reads `stationId` (`src/utils/sessionDiff.ts` never inspects docking or activity either). Every
  station draw is a named `getUniformSeededVal` key (`station.*`, `src/utils/getSeededVal.ts`), so removing them moves
  no other draw.
- `spawnInitialRoster` → `placeRosterAtStations` (`src/systems/spawnSystem.ts`) puts every robot at its station's port
  (`assignStationsAtLoad`, roster index modulo station count): Docked `'charging'`, Active `'exiting'`.
- `stationArc` (`src/systems/workLoop.ts`): `'spawn'` scales the body `STATION_PORT_SCALE` (0.15) → 1 and fades
  `autoAlpha` 0 → 1 over `STATION_ARC_SECONDS` (1 s); `'despawn'` the reverse over the fade's seconds. Each arc calls
  the robot's arc decorator (`getArcDecorator`, `src/animation/robotMotionRegistry.ts`; `useHaloMotion`'s
  `decorateArc`, which plays `playHaloWaves`, `src/components/robot/gem/haloWavesMotion.ts`) and
  `playStationRipple` (`src/animation/stationRipple.ts`, which shares `haloRipple.ts`'s envelope). Under reduced motion
  the exit is a `STATION_REDUCED_ARC_SECONDS` (0.3 s) fade and the entry a fade over the fade's seconds (backlog 84's
  A4; the intent's "0.3 s fade" is the exit's only).
- The halo waves play nowhere else: `decorateArc` is called only from `stationArc`, and `RobotGem` renders the halo
  layer (`HaloLayer`, `src/components/robot/gem/RobotGem.tsx`) only for it (`RobotBody.tsx`'s comment: "the halo's
  waves show only as a robot exits or enters a station").
- Readers of the station: `workLoop.ts`, `spawnSystem.ts`, `OceanScene.tsx` (L4 plates in `back`, the `stations`
  sheet, front fragments in `front`, via `ChargingStation`), `sceneStack.ts`'s `'stations'` slot, `lifecycleSim.ts`,
  `src/components/stations/*`, the perf harness (`scripts/perf/idle-paint.mjs`'s `no-stations` variant and stack count,
  `scripts/perf/scene-markup-lib.mjs`'s slot list), and `Box`, a type `midgroundSilhouettes.ts` and the loop import
  from `stations.ts`.

**Going home**
- `stepSongDocking` (`src/systems/robotSystems.ts`) recalls an Active robot `recallLeadBars(bpm)` before its exit
  (`RECALL_LEAD_SECONDS` = 24 in bars, rounded up), with `dockingHoldUntilMeasure = max(exit + 1, measure + 1)`.
  `SPELL_EDGE_SECONDS = RECALL_LEAD_SECONDS` (`src/constants/index.ts`), so the 24 seconds shape songs. A robot whose
  exit the form writes sooner than the lead gets less warning (`writeSongMoves`'s "an exit it has that is sooner").
- `beginRecall` calls `onLifecycleChange(…, 'recalled')`: in `'transit'` or `'waiting'` the leg drops and the robot
  goes home at once (`returnToStation`); `'working'` and `'exiting'` finish first, then `next()` sends it home.
- `returnToStation` reserves the nearest station with a free slot (`nearestFreeStation`), forces the front row and
  swims to the port, `'returning'`; `enter` writes `'entering'`, and the robot holds there, visible and playing.
- `stationFadeSystem.ts`'s `'16n'` tick (`onTick`): for each `'entering'` robot not started (`hasStationFade` /
  `arcRunning`), with `left = 16 − (step − 1)` sixteenths to the bar line: a Recalled robot before its hold's last bar
  (`measure < dockingHoldUntilMeasure − 1`) waits; otherwise with `left ≥ STATION_FADE_MIN_STEPS` (8) it starts
  `AudioEngine.scheduleStationFade(id, time, left × tick)` (none for a soloed robot) and `enterOnBar(id, seconds +
  AudioEngine.secondsUntilHeard(time))`; with fewer it holds and the bar-line tick starts it over a whole bar. A Solo
  mid-fade cancels it (`cancelStationFade`). The arc's end (`finishEntry`) writes `'charging'`.
- `isDockMuted(docking, activity)` (`src/utils/robotAudibility.ts`) = Docked or Undocking **and** `'charging'`. Its
  readers: `isRobotAudible` (`AudioEngine.triggerWithCap`, `audioDiagnostics.ts`, `audioBudgetSystem.ts`'s eligible
  list, `useRobotMeta`'s `lit`, `MetaBox`'s count via `isRobotEmitting`), `audioBudgetSystem.ts`'s `mutedIds`,
  `companySeats.ts`, `boardWorld.ts`'s report. The budget's key (`signature()`) carries one bit, `activity ===
  'charging'`.
- Turn-back: `'active'` during `'returning'` drops the leg and resumes; during `'entering'` `turnBackAtPort` resumes at
  once in the hold, or reverses the arc; `landOnActive` calls `AudioEngine.cancelStationFade`, which ramps back over
  `STATION_FADE_RECOVER_SECONDS` (0.5).

**Coming out**
- Docked turns Undocking on the measure before the entrance with `dockingHoldUntilMeasure = max(entersAt, measure +
  1)` (`stepSongDocking`); since it turns only once `measure ≥ entersAt − 1`, the hold is always the next measure: the
  Undocking bar is exactly one bar. `beginUndocking` has no seam call (`LifecycleChange` is `'recalled' | 'active' |
  'docked'`). The robot stays `'charging'`, hidden and dock-muted, through it. `landOnActive` → `'active'` →
  `exitStation`: back row, `'exiting'`, the 1 s spawn arc, then `next()`. It is heard from the landing.
- `subscribeToMeasure` listeners run inside BeatClock's own `'16n'` repeat on the bar's tick (`initBeatClock`,
  `src/engine/beatClock.ts`), so a measure listener runs about a lookahead before its bar is heard, on the same grid
  time as the other `'16n'` repeats (`scheduleRepeat` starts them one interval in, on the same grid). Their order
  within one tick was not checked, and nothing here relies on it.

**The world's first bar**
- `onRobotMounted` with no loop (a cold world, `src/systems/workLoop.ts`) hides Docked robots at their station and
  `'exiting'` / `'charging'` ones in place, so on a fresh page the still world under the off screen's veil shows no
  robot. At power-on `startWorkLoop` adopts each robot and Active ones play the spawn arc at their port.

**The scene**
- `SCENE_SLOTS` (`src/components/panels/screen/worldView/sceneStack.ts`), back to front: `back`, `robots-back`, `mid`,
  `bubbles`, `stations`, `robots`, `dissolve`, `front`, `marker`. `mid` holds tint B, the midground actors and pipe
  bridges, tint C and the ground line (`TerrainLayer part="ground"`); `front` holds the station fronts, tint D, the
  foreground actors and pipe bridges (`OceanScene.tsx`). So a front-row robot passes behind foreground actors and
  bridges only; a back-row robot behind those and the midground actors, bridges and ground.
- `.ocean-scene` clips the stage at its own box (`OceanScene.css`), so a robot past the world's left or right edge is
  never drawn and never widens the deck's scroll.
- `midgroundSilhouettes` (`src/systems/midgroundSilhouettes.ts`) measures boxes from the renderers' own output
  (`svgElementExtent`, `src/utils/svgElementExtent.ts`: rect, circle, ellipse, polygon, line, M/L/A/Z paths, `rotate`
  groups; light and water skipped by `SILHOUETTE_DECORATION`; anything else throws) and the factory body from
  `factoryGeometry(actor).box`, which `Factory.tsx` draws as a solid scaled rect. Bounding boxes, not solid shape.
- `robotBoxAt(gem, bodyScale)` (`src/animation/layerSwitch.ts`) is a robot's drawn box relative to its position; the
  back row draws it `BACK_LAYER_SCALE` (0.75) smaller about the gem canvas centre (`rowOrigin`, `workLoop.ts`).
- `createSwimTimeline` (`src/animation/swimAnimation.ts`): `distance / SWIM_SPEED` (120) seconds, `sine.inOut`, a
  tilt; no reduced-motion path.
- The deck camera (`src/animation/deckCamera.ts`) picks from `undockedRobotIds` (Active or Recalled) and lets go in
  `followSubject` when its subject is Docked. The marker (`FollowedRobotMarker`) is drawn in front of every building.

**The words** (`src/content/copy/probe.ts`)
- `probe.status.docking`: field "Docked Status" / "DOCKING STATE"; options Docked / DOCKED, Undocking / UNDOCKING,
  Active, Recalled. `probe.status.activity`: Charging / CELL REPLENISHMENT, Exiting / BERTH DEPARTURE, In transit,
  Working, Waiting, Returning / RETURNING TO BERTH, Entering / BERTH ARRIVAL. Read through `optionsRecord`
  (`src/data/robotSelectionConfig.ts`'s `DOCKING_STATE_LABELS`, `ACTIVITY_LABELS`, keyed by the `DockingState` and
  `RobotActivity` values). The status line: `{status} · {job} · {dockingState} · {activity} · {battery}`.

**The listening board** (`src/board/boardWorld.ts`) builds a world with `initializeLocale(…, { startSystems: false })`,
then `startLocaleSystems`, so the work loop and the station fade system run, with no scene. Its own `'16n'` tick
`fadeHome` fades a Recalled robot over its hold's last sixteenth with `scheduleStationFade`, and its report reads
`isDockMuted` and `hasStationFade`. By reading (not run): a robot with no body takes the loop's timed legs (`timed`,
`swimTo`'s fallback) once a seam reaches it (a spawn-Docked robot's first `'active'` → `exitStation`), so a board
robot can reach `'entering'`, which `fadeHome`'s comment ("with no scene nobody reaches 'entering'") reads otherwise.
This spec keeps whatever the board does today and only renames what it calls (§7.1 A17).

### 1.2 What a viewer meets (the behaviour)

> **Leaving replaced 2026-12-26 by §1.13** (what a viewer meets there). Coming back and the world's first bar stand,
> with the slide out powered down (§1.13 step 5).

A robot sent home keeps working while there is time. When no job fits, it bobs where it is. Late enough to arrive just
before its last bar begins, it swims to a spot just beside something in its own row that can hide all of it, or to the
world's left or right edge. Over its last bar, as its sound fades, it slides behind the cover (or past the edge) and
is fully hidden as the volume reaches zero on the bar line. Then it is gone: hidden, silent, not clickable. In the bar
before it is next heard it slides silently out from behind a cover near its first job, and is in full view when its
first note sounds. A world opens with the robots that are out already at their first jobs. Nothing shrinks, fades,
ripples or flashes.

### 1.3 Cover (new, `src/systems/cover.ts`)

**The solid shape of a row.** Per world and per robot row, a mask of the world at `COVER_CELL` (4) scene units a cell
(480 × 270 cells). A cell is solid when its centre lies inside an opaque filled shape drawn in front of that row:

| Row | Drawn in front of it (OceanScene's order) |
|---|---|
| front (`'foreground'`) | the foreground actors and the foreground pipe bridges (`front`) |
| back (`'background'`) | the midground actors, the midground pipe bridges and the ground line (`mid`), and everything the front row has |

- Measured from what is drawn, as `midgroundSilhouettes.ts` measures, by solid shape: a factory body from
  `factoryGeometry(actor).box` (a solid rect as drawn), its rooftop greeble and every scenery family from the
  renderer's own JSX, the bridges from `pipeBridgeLayout`, the ground from `getTerrainProfile`'s steps. A new pure
  walker beside `svgElementExtent` (`src/utils/svgElementSolid.ts`) fills cells from the same elements it measures
  (rect, circle, ellipse, polygon, M/L/A/Z paths through `rotate` groups), and throws on what it cannot fill, as
  `svgElementExtent` does.
- Not solid: `SILHOUETTE_DECORATION` (plumes, beams, pools), `defs`, an element with no fill or `fill="none"` (a
  stroke-only lattice, so a crane's box is mostly air), and an element drawn with `opacity` or `fill-opacity` under 1.
  The depth tints are not actors and never count.
- Built once per world and row, cached per placed `actors` array (as `getStations` caches today), with a summed-area
  table so "is this box all solid" is four reads.

**A robot's box** at a position: `robotBoxAt(getRobotGem(gemSeed), bodyScaleOf(robot))`, scaled by the row's scale
about the gem canvas centre, as drawn. Read once when the spot is chosen (§7.1 A11).

**The spot search** — `findHideSpot(robot, row, from, taken)`, pure:
1. **Cover.** The nearest position `H` (its box's centre to `from`, the robot's centre) at which the robot's box is
   all solid in its row's mask and overlaps no box in `taken`. Candidates on a `COVER_STEP` (8-unit) grid, searched in
   rings outward from `from`, stopping at the first ring past the nearest hit; a box must lie inside the world.
2. **Edge.** The left or right edge, whichever is nearer: `H` is the box wholly past it (its near side on `x = 0` or
   `x = WORLD_WIDTH`) at the robot's own height; its distance is that horizontal run from `from`. The edge is never
   taken.
3. **The choice.** The edge when there is no cover, or when the edge's distance is under `EDGE_PREFERENCE` (0.5) times
   the cover's (the intent's Q8: one named constant, tuned at the gate). The ring search stops at the edge's distance divided by
   `EDGE_PREFERENCE`, since nothing farther can win, which bounds its cost.
4. **Just short.** `S`, where the robot stops: the first position on the line from `H` toward `from` at which its box
   overlaps no solid cell; for the edge, the box just inside the edge. If the line reaches `from` first, `S = from`.
   The slide is `S → H`: fully in view at `S`, fully hidden at `H`.

Returns `{ kind: 'cover' | 'edge', hidden: H, short: S }` as robot positions (`positionForCentre`). `taken` is the
boxes the loop holds for other robots in the same row (§1.4).

### 1.4 Leaving (`workLoop.ts`)

> **Replaced 2026-12-26 by §1.13.** Built in Tasks 12 to 17d and removed by Phase 7c; kept here as the record of what
> was built. Nothing below is the rule any more.

**The last bar's time reaches the loop from the music.** The stage cue tick (§1.5) calls `workLoop.lastBarIn(robotId,
seconds)` every sixteenth for each Recalled robot with a hold: the seconds from now until the cue tick before its hold's
last bar (measure `dockingHoldUntilMeasure − 1`) runs, so a robot at `S` by then is `'hiding'` when that bar's own tick
starts its fade over the whole bar (§7.1 A4, ruled 2026-12-24). The loop keeps `lastBarAt` per robot in its own clock
(`loop.now() + seconds`), runtime only, overwritten each tick (so a tempo change reaches it on the next sixteenth)
and dropped at `'active'`, at `'offstage'` and on stop. The loop never reads the transport; both clocks pause together on power-off.

**The decisions** (`next()` / `resume()`), for a robot that is not Active:
- **Recalled, `lastBarAt` known, still before it.** `left = lastBarAt − now`.
  - A job, if one fits: `chooseNextSite` is offered the ready, reachable sites where `swim to the park +
    jobDuration(bpm)` is at most `left`. The chosen site alone is searched from its park, in its row, with the spots
    the other robots hold taken (`findHideSpot`, at `SWIM_SPEED`): if `swim + job + that trip` is at most `left`, the
    robot takes the job and holds that spot, its **planned spot**, through the swim and the job. If not, that site is
    dropped and `chooseNextSite` chooses again among the rest, until one fits or none is left (no job this decision).
    So a decision searches only the sites it chooses, one per choice (ruled 2026-12-25, after Task 17c timed the first
    decision's search of every fitting site at a mean of 113 ms at 4× CPU throttle, past Tone's 100 ms lookahead).
  - Else, if `trip from here < left`: a bob in place (`wait`), lasting `min(WAIT_RETRY_SECONDS, left − trip)`, then
    decide again, holding the spot that search found as its planned spot. So the last bob ends when it is time to go.
  - A robot's plan never counts on a spot another robot takes later: each plan is searched with the others' held
    spots taken, and holds its own (ruled 2026-12-24, after Task 17 found a robot that planned on a near spot reach it
    taken, its real trip seven times the planned one, a second late at 60 BPM and missing its fade at 200).
  - Else: **leave now.**
- **Recalled with no `lastBarAt` yet** (between the recall and the next sixteenth): one bob, then decide.
- **Recalled past `lastBarAt`, or Docked or Undocking and still in view** (a late robot): leave now.

**At recall** (`onLifecycleChange(…, 'recalled')`) nothing changes on the spot: a robot in transit swims on, one
working finishes, one waiting finishes its bob. A robot that reaches its site not Active checks the fit again before
the job starts (`work`), on one search from the park with the others' spots taken: a job that still fits holds that
spot as its planned spot; one that no longer fits (or a robot not yet told its deadline, or Docked or Undocking)
releases the site with no cooldown and the robot decides again. A planned spot is let go at `'active'`.

**Leave now** (`leave`, replacing `returnToStation`): `findHideSpot` in the robot's own row from its body's centre,
`taken` = the spots held by the other robots (its own planned spot, if any, is not taken: the search may find it
again or a nearer one freed since); the spot is held from here until `'offstage'`; `'leaving'`; one swim to
`S` in the robot's row (no row switch, no station, no forced front row). On arrival, `'hiding'`: it stays at `S`,
visible and playing, until the cue tick slides it (§1.5).

**The slide in** (`hideOnBar(robotId, seconds)`, replacing `enterOnBar`): a no-op unless the loop is live for the
robot, which is `'hiding'` with no slide running. It plays `S → H` over `seconds` on `sine.in` (it starts from rest)
as a `'world'` timeline keyed `slide-${robotId}`; no `autoAlpha`, no scale, no decorator, no ripple. At its end the
body is fully hidden: `autoAlpha: 0` (so it can't be clicked or seen through a gap), the spot is let go, and the
robot is `'offstage'`, or slides back out if it is Active by then (the guard `finishEntry` is today).

**Turn-back.** `'active'` during `'leaving'`: the swim drops and the robot resumes, as `'returning'` does today.
During `'hiding'` with no slide running: it resumes at once. Mid-slide: the slide reverses from where it is
(`tl.reverse()`, as `turnBackAtPort` reverses the arc today) and the robot resumes at the reverse's end; the volume
ramps back over `EXIT_FADE_RECOVER_SECONDS` (`landOnActive` → `cancelExitFade`). The spot is let go at the resume.

**Reduced motion** (the intent's Q7): the same slide. No fade in place, no shorter path.

### 1.5 The stage cue tick (`stageCues.ts`, renamed from `stationFadeSystem.ts`)

> **Steps 1 and 2 replaced 2026-12-26 by §1.13** (step 1, the exit's roll; step 3, going home's cue). Step 3, the
> slide out, stands, with its called-back branch (§1.13 step 6).

The same `'16n'` transport repeat, started and stopped where it is today (`startLocaleSystems`,
`tearDownPausedWorld`, `src/systems/worldTransition.ts`). A transport callback, so it may call the engine and the loop;
the loop still never calls the engine. Per tick, with `at = positionAt(time)` and `tick = getTickSeconds(time)`:

1. **The last bar's time.** For each Recalled robot with a hold: `lastBarIn(id, ((hold − 1) × 16 − 1 − at.sixteenth) ×
   tick)`: the seconds until the tick before the last bar runs. No `secondsUntilHeard`: the ticks run that far ahead of
   their audio, so a deadline set to the bar as heard falls after the bar's own tick has run, and the fade then starts
   a tick or two into the bar (found building Task 16; ruled 2026-12-24: aim a tick earlier, keep the whole-bar fade).
2. **The slide in and the fade** — today's rule unchanged, for `'hiding'` in place of `'entering'`: a Recalled robot
   before its hold's last bar waits; with `left ≥ EXIT_FADE_MIN_STEPS` (8) the fade (`scheduleExitFade`, not for a
   soloed robot) and the slide (`hideOnBar(id, seconds + secondsUntilHeard)`) start now and end on the bar line; with
   fewer the robot holds at full volume and both take the next whole bar. A Solo mid-fade cancels the fade; the slide
   goes on.
3. **The slide out** (§1.6). For each Undocking robot that is `'offstage'` and not yet emerging:
   `emergeOnBar(id, (hold × 16 − at.sixteenth) × tick + secondsUntilHeard(time))` — the seconds until its entrance is
   heard. It is seen on the Undocking bar's own tick or the one after (§1.1); the seconds are counted from the tick
   that sees it, so the slide ends when the entrance is heard either way.

### 1.6 Coming back (`workLoop.ts`)

> **Amended 2026-12-26 by §1.13:** the slide out and the missed cue power the body up (step 5); a robot called back
> while still in view (step 6); adopt of a robot going home (step 9).

**The slide out** (`emergeOnBar(robotId, seconds)`), a no-op unless the loop is live for the robot, which is
Undocking, `'offstage'` and not emerging:
1. Its first site, now: `chooseNextSite` from its hidden position, held (`siteState`) and its job written, as `transit`
   does. No ready site: it emerges toward the nearest site's park instead and decides on arrival, as a robot with no
   ready site does. From the slide's start its job counts among the jobs the others hold (`heldJobs` counts an
   Undocking `'emerging'` robot as it does an Active one out at work), so a group cued on one tick spreads its jobs as
   the world's first bar does (amended 2026-12-26, Task 24e). The held jobs also count a Recalled robot's job, since it
   works on as an Active one, and a Docked robot's while it finishes it (§1.13 step 3): a Recalled or Docked robot
   holds its job while `'emerging'`, `'transit'`, `'working'` or `'waiting'`, as an Active one does, and nothing from
   its `'powering-down'` on (amended 2026-12-26, Task 24t).
2. Its spot: `findHideSpot` from that site's park, in the site's row, `taken` as in §1.4; held until the slide ends.
3. Placed at `H` in that row (its `layer` written, its row's scale set), shown (`autoAlpha: 1`, behind cover or past
   the edge), `'emerging'`; `H → S` over `seconds` on `sine.out` (it ends at rest in view), keyed `slide-${robotId}`.
4. At the end the spot is let go. Active by then: it swims to its site (`transit`). Still Undocking: it waits at `S`
   for the `'active'` seam, which sends it.

It is silent all the way (§1.7) and in full view when its first note is heard, since the slide ends when the entrance
is heard.

**Missed cue** (a real re-mount mid-bar, or an Undocking bar shorter than the slide could use): `'active'` finds the
robot `'offstage'`. It emerges at once over half a bar (`EXIT_FADE_MIN_STEPS` sixteenths at the live tempo), heard as
it comes out, then goes to work. Rare; the sim counts it (§5.3, "late entrances").

**The world's first bar** (the intent's Q5). `placeRosterAtStations` becomes `placeRosterAtStart` (`spawnSystem.ts`): in roster
order, each Active robot takes a first site with `chooseNextSite` (the world's eligible sites, as `eligibleSites` lists
them with `BACK_HOSTS_ENABLED`; sites already taken left out; the jobs robots earlier in roster order took as its held
jobs, so the variety rule spreads the first bar's jobs; a seeded `rand`, `Alea(\`${localeId}:first-sites\`)`; its
centre a seeded point), and is placed at that site's park, in that site's row, with its job, `'transit'`. Each Docked
robot is `'offstage'` at its seeded spawn point below the world (`generateSpawnPosition`, as today for a lone spawn).
`onRobotMounted` with no loop shows Active robots where they stand and hides only `'offstage'` ones, so the still
world under the veil already has them; `adopt` at power-on finds each at its park and it keeps its job there
(`chooseNextSite` keeps a job at the nearest ready site hosting it, here distance 0) and works. No slide, no lead-in
bar.

**Adopt** (a power-on or a real re-mount): `'offstage'` and Docked, Undocking or Recalled (between its slide's end and
its dock) → hidden where it is; shown, it would come out from behind cover only to hide again (amended 2026-12-25,
Crawford's ruling). `'offstage'` and Active → the missed cue. Active or Recalled → shown and decides from where its
body is. `'emerging'` and `'hiding'` → treated as their nearest settled state (`'emerging'` and still Undocking: shown
at its position and waits there for the `'active'` seam, as at the end of a slide out, which then decides from where
it is (amended 2026-12-25, Crawford's ruling: held in view, not sent back toward cover); `'emerging'` otherwise: shown
at its position and decides; `'hiding'`: decides, which for a Recalled robot is a fresh leave). `hideAtStation`,
`exitStation` and the forced front row go.

### 1.7 The sound (`robotAudibility.ts`, `AudioEngine.ts`, `audioBudgetSystem.ts`)

> **Amended 2026-12-26 by §1.13:** the fade is rolled per exit (step 1); the dock's silence begins at the dock,
> whatever the activity (step 2), replacing the second bullet.

- **Leaving: unchanged.** The fade is today's station fade, renamed: `scheduleStationFade` → `scheduleExitFade`,
  `cancelStationFade` → `cancelExitFade`, `hasStationFade` → `hasExitFade`, `STATION_FADE_MIN_STEPS` →
  `EXIT_FADE_MIN_STEPS`, `STATION_FADE_RECOVER_SECONDS` → `EXIT_FADE_RECOVER_SECONDS`. Same arithmetic, same
  values. No seed's sound changes.
- **The dock's silence covers the slide out.** `isDockMuted(docking, activity)` = Docked or Undocking **and**
  `activity` is `'offstage'` or `'emerging'`. A Docked robot still `'leaving'` or `'hiding'` (a late robot) is heard, as
  a Docked `'returning'` or `'entering'` one is today. The budget key's bit becomes "`activity` is `'offstage'` or
  `'emerging'`", so the move between the two recomputes nothing.
- **Solo keeps playing, hidden** (ruled 2026-12-24): Solo beats the dock as today; a soloed robot out of sight is
  heard; a Solo mid-fade cancels the fade and the body keeps sliding. The body never shows for a Solo.
- Nothing else: `RECALL_LEAD_SECONDS`, the song form, the docking machine and its holds, the battery gauge, the replay,
  the melody, `audioMode`.

### 1.8 The camera (`deckCamera.ts`)

> **Amended 2026-12-26 by §1.13 step 8:** the follow ends at `'powering-down'`, in place of `'hiding'`.

- **Lets go as the robot starts to slip behind:** `followSubject` ends the follow when its subject is `'hiding'` or
  `'offstage'` (or gone), in place of "Docked". A late robot still swimming while Docked stays followed.
- **The pool:** `undockedRobotIds` keeps Active or Recalled robots that are not `'hiding'`, `'offstage'` or
  `'emerging'`.

### 1.9 What goes

- `src/systems/stations.ts` (the `Box` type moves to `src/types/Box.ts`; `midgroundSilhouettes.ts`, the loop and
  `cover.ts` import it from there), `src/components/stations/` (all four modules and their tests),
  `src/animation/stationRipple.ts`.
- `OceanScene.tsx`'s three station groups and the `stations` sheet; `'stations'` from `SCENE_SLOTS` and its
  `z-index` in `OceanScene.css`; `idle-paint.mjs`'s `no-stations` variant and station count, and `'stations'` from
  `scene-markup-lib.mjs`'s slot list.
- The constants `STATION_COUNT_MIN`, `STATION_COUNT_MAX`, `STATION_CAPACITY`, `STATION_MIN_SPACING`,
  `STATION_X_RANGE`, `STATION_Y_RANGE`, `STATION_BOX_W`, `STATION_BOX_H`, `STATION_SHAPE_BUDGET`,
  `STATION_HALO_RADIUS`, `STATION_ARC_SECONDS`, `STATION_REDUCED_ARC_SECONDS`, `STATION_PORT_SCALE`.
- `Robot.stationId`.
- The halo waves, which play only on station arcs (the intent's "What goes"): `haloWaves.ts`, `haloWavesMotion.ts`,
  `useHaloMotion.ts`, `haloRipple.ts`, `RobotGem`'s `HaloLayer` and `halo` prop, `RobotBody`'s halo, the arc
  decorator in `robotMotionRegistry.ts`, and their tests.
- In the loop: `stationArc`, `exitStation`, `returnToStation`, `enter`, `enterOnBar`, `arcRunning` (replaced by the
  slide's own "running" read), `hideAtStation`, `occupancy`, `portPosition`, `sqrtEase`, the `station-` key prefix.

### 1.10 The words (the intent's Q6; placeholders until UI Phase B)

> **Amended 2026-12-26 by §1.13 step 10:** `hiding` goes; `powering-down` is added.

Every word that speaks of a station or a dock changes, so nothing on screen claims a station that isn't there. The
battery word and number stay. The `DockingState` values (`docked`, `undocking`, …) stay as code; only their words
change. The `RobotActivity` values are renamed with their meaning (§7.1 A1), and the option keys follow them.

| Key | Today | Placeholder (human / lore) |
|---|---|---|
| `probe.status.docking` (field) | Docked Status / DOCKING STATE | Shift / SHIFT STATE |
| `docked` | Docked / DOCKED | Off shift / OFF SHIFT |
| `undocking` | Undocking / UNDOCKING | Clocking on / SHIFT START |
| `active`, `recalled` | Active, Recalled | unchanged |
| activity `offstage` (was `charging`) | Charging / CELL REPLENISHMENT | Out of sight / OUT OF SIGHT |
| activity `emerging` (was `exiting`) | Exiting / BERTH DEPARTURE | Heading out / ENTERING SECTOR |
| activity `leaving` (was `returning`) | Returning / RETURNING TO BERTH | Heading off / LEAVING SECTOR |
| activity `hiding` (was `entering`) | Entering / BERTH ARRIVAL | Heading off / CLEARING SECTOR |
| `transit`, `working`, `waiting` | unchanged | unchanged |

The interview's examples were Docked → "Off shift", Charging → "Off shift", Exiting → "Heading out", Returning and
Entering → "Heading off". This table keeps them except Charging: with both at "Off shift" a hidden robot's status line
reads "… · Off shift · Off shift · 85%" (§7.2 Q1). `probe.band.statusLine`'s example comment follows.

### 1.11 The sim (`lifecycleSim.ts`)

> **Replaced 2026-12-26 by §1.13 step 11:** the sim leaves by going home, and its report measures the time in view
> after the music, not late members.

`runLoopSim` moves to the new trips: `buildLoopWorld` returns the sites and each row's cover (from the same
`cover.ts`, pure over the actors), the loop's decisions of §1.4 (fit, bob to the slack, leave), the spot search with
spots held, the slide in on the last bar by today's door rule, and the slide out in the Undocking bar. `deriveStations`,
`assignStationsAtLoad`, the station occupancy and `STATION_ARC_SECONDS` go. Its result adds, beside `lateMembers` and
the door wait (now the seconds a robot stands at `S` before its slide): every leave's trip seconds, the edge share, the
missed cues ("late entrances") and the most robots hidden on one spot. `chargingWhileVisible` becomes
`offstageWhileVisible`, still pinned at 0.

### 1.12 Docs and CLAUDE.md (ruled 2026-12-24: "update CLAUDE.md")

Reworded with the docs they point at, in the build's docs slice, never ahead of the code. Claude's proposal; Crawford
approves the wording at the docs task:

| CLAUDE.md reference line | Today | Proposed |
|---|---|---|
| `docs/ANIMATION_SYSTEM.md` | "the robots' swim, job, station-arc and layer-switch timelines (Phase 43)" | "the robots' swim, job, slide and layer-switch timelines (Phase 43, roadmap 107)" |
| `docs/BUILDING_DESIGN.md` | "the robot-job hosts, work sites, coverage guarantee, station placement and midground silhouettes (Phase 43)" | "the robot-job hosts, work sites, coverage guarantee and midground silhouettes (Phase 43), and the cover a robot hides behind (roadmap 107)" |
| `docs/ROBOT_LIFECYCLE.md` | "activity (the work loop on wall-clock time: work sites, charging stations, recall, the wait at the port and turn-back)" | "activity (the work loop on wall-clock time: work sites, going home after the music (the job finished, a pause, the power-down and the swim behind cover or past the edge), the silent slide out in the Undocking bar, powering up on the entrance, and a robot called back mid-leave)" (amended 2026-12-26, §1.13) |

`docs/ROBOT_DESIGN.md`'s CLAUDE.md line names no station and stays; its halo section goes. The docs that describe
stations follow: ROBOT_LIFECYCLE (Charging Stations, Recall, Turn-back, Roster Creation, Audibility, Mounts, Headless
Sims), BUILDING_DESIGN, ANIMATION_SYSTEM, ROBOT_DESIGN, AUDIO_SYSTEM (the budget paragraph and the fade), and every
other doc that names a station (LISTENING_BOARD, MELODY_SYSTEM, PERFORMANCE, POLYPHONY_GUIDE, PROCEDURAL_GENERATION,
SESSION_STORAGE, SONG_SYSTEM, CONSOLE_THEMING: the plan lists each line).

**Amended 2026-12-26 (§1.13 step 4):** CLAUDE.md's Visual Mapping guardrail names the power-down as the battery
dimming overlay's deepest look, driven by the leave as well as the battery. Proposed: "Day/night lightness and battery
dimming remain the first two overlay exceptions; a robot powering down on its way out of sight, and powering up as it
comes back, wears the battery dim's deepest look, tweened, never a pop." Crawford approves the wording at the docs
task, with the three lines above.

### 1.13 Leaving after the music (amended 2026-12-26)

**Why.** At Checkpoint B Crawford watched a large company leave at once: every robot got in position beside cover and
slid behind on the same bar line, which looked unnatural. His ruling (2026-12-26): a robot sings its last note,
finishes its job if it is doing one, powers down its lights, then swims behind the nearest building or past the
nearest screen edge. The music no longer times the leave; the leave follows the music. His answers the same day:
the power-down is the battery dim at its deepest; the last bar sometimes fades and sometimes plays to the end, by a
seeded roll per exit; a small seeded pause spreads a group out; coming back mirrors it. The defaults stated with the
questions stood: one swim straight into cover, no stop beside it; a robot on its way to a job does not start it; it
is silent from its last note; a robot called back mid-leave goes back to work from where it is; a robot may still be
swimming off when the next song starts.

**What a viewer meets** (replaces §1.2's leaving). A robot sent home works and plays as before until its part ends on
its hold's bar line: Recalled changes nothing the loop does. Some exits fade over the last bar; some play to the end,
the last note ringing out on its own release. From the bar line the robot is silent. One at work finishes its job.
Then, after a short pause of its own, it powers down over about a second (its lights and its facets' shading drop to
the battery dim's deepest look) and swims, dark, straight in behind the nearest cover in its row or past the nearer
edge, and is gone. Robots that were not working leave one by one, each after its own pause. Coming back is the
mirror: a robot slides out dark in its Undocking bar, and its lights are full as its first note is heard.

1. **The exit's roll** (`stageCues.ts`; replaces §1.5 step 2). On the first tick the cue sees of a Recalled robot's
   last bar (`at.measure = hold − 1`) with at least `EXIT_FADE_MIN_STEPS` left, the exit is rolled:
   `Alea(\`${localeId}:exit-fade:${hold}\`)() < EXIT_FADE_ODDS` (0.5) fades: `scheduleExitFade(id, time, left ×
   tick)`, not for a soloed robot, ending on the bar line as before. Otherwise there is no fade, and the robot plays to
   the end. Every robot whose hold ends on the same bar line shares the roll, so robots leaving together fade or play
   out together. A thinning fade's groups leave on different bar lines and roll apart. A robot first seen with fewer
   than `EXIT_FADE_MIN_STEPS` left plays to the end. A master fade sinks every robot to nothing on its last bar line
   whatever the roll, through the song's share. The fade is the sound's alone: no `'hiding'` gate, no slide. A Solo
   mid-fade cancels it, as before.
2. **The dock's silence begins at the dock** (`robotAudibility.ts`, `audioBudgetSystem.ts`; replaces §1.7's second
   bullet). `isDockMuted(docking)` is Docked or Undocking, whatever the activity. A robot finishing its job, pausing,
   powering down, swimming off or sliding out is silent. An Active robot is heard wherever it is, such as a missed
   cue's half-bar emergence. Solo beats the dock as before. The dock stops new notes (`mayRobotTrigger`), so a note
   sounding at the bar line rings out its release; the plan's task checks that the budget, on dropping a docked robot
   from its eligible list, does not cut that release. The budget key's activity bit goes.
3. **Going home** (`workLoop.goHome(robotId, seconds, pause)`, called by the cue tick; replaces §1.4 and §1.5 step
   1). The first tick that sees a Docked robot in view (not `'offstage'`, not already going home) calls it.
   `seconds` is the time until its hold's bar line is heard: `(hold × 16 − at.sixteenth) × tick +
   secondsUntilHeard(time)`, at least 0. `pause` is `Alea(\`${localeId}:go-home:${robotId}:${hold}\`)() ×
   GO_HOME_PAUSE_MAX_SECONDS` (2). The loop then:
   - **Stops taking work.** A robot working finishes its job (its orbiters fly home as ever). One in transit or
     bobbing drops the swim or the bob at once and stands where it is; its site is released with no cooldown.
   - **Pauses.** It waits, lit, until the later of `seconds` and its job's end, then `pause` more. Its activity is
     `'powering-down'` from the moment it stops working or moving.
   - **Powers down** over `POWER_DOWN_SECONDS` (1), through the body's power handle (step 4).
   - **Swims off.** `findHideSpot` in its own row from its body's centre, `taken` = the spots the others hold; the
     spot is held until `'offstage'`. Activity `'leaving'`; one swim at `SWIM_SPEED` straight to `hidden`, eased as
     every swim (`createSwimTimeline`), with no stop at `short` and no row switch. At its end: `autoAlpha: 0`, the spot
     let go, `'offstage'`.

   Headless (no body), each step is a `timed` stand-in, as before. The loop reads no transport: the music's time
   reaches it only through `seconds`, as the slide out's does.
4. **Power** (the body; the battery dim's deepest look, reached by a tween). The world body registers a power handle
   with `robotMotionRegistry.ts`, as `useOrbiterMotion` registers its lock: `down(seconds)`, `up(seconds)` and
   `set(level)`. Its tween, a `'world'` timeline keyed `power-${robotId}`, takes the lights' opacity to the battery
   dim's floor (0.1 of their level) and the facets' contrast to `GEM_BATTERY_CONTRAST_FLOOR`, and back. It writes
   nothing to the store: the battery level and its tiers are untouched, and the deeper of the two dims shows. With no
   world body (headless, a card, the avatar) there is no handle and nothing happens. Reduced motion: the same tween,
   since it moves nothing. The Visual Mapping guardrail is amended to name it (§1.12).
5. **Coming back, mirrored** (amends §1.6). The slide out places the body powered down (`set` to the floor) at
   `hidden`, then powers it up over the slide's last `POWER_UP_SECONDS` (1), or over the whole slide if it is shorter,
   so its lights are full as its first note is heard. The missed cue powers up over its half bar.
6. **Called back mid-leave** (the cue's slide-out branch widened). An Undocking robot still in view:
   - **Before it powers down** (finishing its job, or in its pause): it stops going home, stays lit and silent, and at
     its job's end stands where it is. At `'active'` it decides from there.
   - **Powering down or swimming off:** it stops where it is (the swim killed, its spot let go), is `'emerging'` in
     place with no slide, and powers up to end on its entrance as heard. At `'active'` it decides from there.
   - **`'active'` on a robot still dark** (the cue missed): it powers up over half a bar, heard, and decides.
7. **What goes** (adds to §1.9):
   - `lastBarIn` and the loop's `lastBarAt`.
   - The Recalled decisions: the fit, the lazy search, the bob to the slack, the planned spots and the check on
     arrival (`recallDecision.ts`'s `goOrWait` and `planOnArrival`, and whatever only they use).
   - `leave`'s stop at `short`, `hideOnBar`, the reverse at cover (`turnBackAtCover`, `slideBack`), the `'hiding'`
     activity and its word.
   - The cue's step 1 and its `'hiding'` gate.
   - The late robot's path: a Docked robot in view is now the ordinary leave.

   `findHideSpot`'s `short` stays for the slide out. The fade (`scheduleExitFade`, `cancelExitFade`,
   `EXIT_FADE_MIN_STEPS`) stays, called by the roll.
8. **The camera** (amends §1.8). The follow ends when its subject is `'powering-down'`, `'leaving'` or `'offstage'`,
   or gone. The pool keeps Active or Recalled robots that are none of those and not `'emerging'`.
9. **Adopt** (amends §1.6's adopt). A Docked robot that was going home (the loop had it going home, or it is
   `'powering-down'` or `'leaving'`) is shown powered down where it is and goes home at once, with `seconds` and
   `pause` 0. A Docked robot in view that the cue has not yet sent home decides as any other, and the cue sends it
   (ruled 2026-12-26 at Task 24m). An Undocking robot that was going home: step 6, standing `'emerging'` where it is.
10. **The words** (amends §1.10). Activity `powering-down`: Powering down / POWERING DOWN (a placeholder until UI
    Phase B). `hiding` and its word go.
11. **The sim** (replaces §1.11 and amends §5.3). `runLoopSim` leaves by step 3 and comes back by §1.6. Late members
    are zero by construction, since nothing races the bar line, so the door report's baseline is no longer the bar.
    Per tempo it reports: the seconds from silence to hidden (median, p90, longest); the robots still in view when
    the next song's first note is heard; the robots called back mid-leave; the missed cues; the edge share; and the
    most robots hidden on one spot. `offstageWhileVisible` stays pinned at 0.

**Constants** (each one name, tuned at the gate): `EXIT_FADE_ODDS` 0.5, `GO_HOME_PAUSE_MAX_SECONDS` 2,
`POWER_DOWN_SECONDS` 1, `POWER_UP_SECONDS` 1.

**Boundaries** (add to §3). The leave's and the power's timelines call no engine (Strict Separation): the roll and the
fade are the cue tick's, a transport callback. The power level is runtime only, in the tween, never in Zustand.
Seeded draws use `Alea` keys of their own, so no other draw moves.

**The gate** (amends §5.4). A large company leaving at once reads as a shift ending, one by one, with no line-up; the
power-down reads at 40 and 160 BPM; the mix of faded and played-out exits sounds right (`EXIT_FADE_ODDS` tuned); the
slide out's lights are full on the first note; nothing pops.

### 1.14 Spread out: entrances staggered, distances varied (amended 2026-12-26)

**Why.** Before Checkpoint B2 Crawford asked whether entrances and exits could be staggered when several robots move
at once. Exits already were (§1.13's pause). Entrances were not: every robot of a group got its cue on one tick of its
Undocking bar, slid out over the whole bar and stopped just clear of its cover, so a group started together, arrived
together and lined up along the buildings' edges. His rulings the same day: stagger the entrances **in the picture
only**, every robot still first heard on the entrance's bar line ("A"); and vary the distances between the robots and
their destinations, **coming back and leaving**.

**What a viewer meets.** A group coming back starts to slide out at different moments of its Undocking bar, and each
robot slides out its own distance: some stop just clear of their building, some come most of the way to their first
job site. Each is lit on its first note, as before, and that note is still on the group's bar line. A group leaving
powers down one by one as §1.13 built it; now some of them swim to a building the other way from the nearest one, so
they do not all make for the same cover.

1. **The slide out's draws** (`stageCues.ts`). The cue that sends an `'offstage'` Undocking robot its slide out also
   draws two fractions, in order, from `Alea(\`${localeId}:slide-out:${robotId}:${hold}\`)`: `wait`, then `reach`,
   each in [0, 1). It passes them to `emergeOnBar(robotId, seconds, spread)`, `spread = { wait, reach }`. The loop
   draws nothing. A robot called back mid-leave (§1.13 step 6), the missed cue and adopt have no slide and take no
   spread.
2. **The slide's start** (`workLoop.ts`'s `slideOut`). The body is set dark and shown at `hidden` at once, as now
   (behind cover or past the edge, so nothing shows). The slide waits `wait × SLIDE_OUT_WAIT_SHARE × seconds`
   (`SLIDE_OUT_WAIT_SHARE` 0.5), then runs over what is left of `seconds`. The power-up still ends on the entrance as
   heard: over the slide's last `POWER_UP_SECONDS`, or over the whole of the slide's run if that is shorter. A share of
   the bar, not a number of seconds, so a 200 BPM bar (1.2 s) keeps a slide. The robot is `'emerging'` from the cue
   on, as now.
3. **The slide's length** (`siteAndSpot.ts`, a pure function the loop and the sim share). The slide ends at `rest` in
   place of `short`: the point on the line from `short` toward the site's park (`planFromPark`'s `from`) at
   `reach × SLIDE_OUT_REACH_MAX` of the way (`SLIDE_OUT_REACH_MAX` 0.6). It is pulled back along that line so the slide
   is never faster than a swim: the run past `short` is at most `max(0, run seconds × SWIM_SPEED − |short − hidden|)`,
   so a slide that today already outpaces a swim (a short bar) keeps `short`. When `short` is the park, `rest` is
   `short`. The nearest site's park when no site is ready (§7.2 Q4), the same. The held spot is the `hidden` box, as
   now, let go at the slide's end. At `rest` the robot goes on as from `short` today: Active, it sets off to its site;
   still Undocking, it waits there, `'emerging'`. The line is not checked against cover past `short`, as no swim is.
4. **The leave's other way** (`cover.ts`'s `findHideSpot`, an optional `otherWay` flag; `siteAndSpot.ts`'s
   `searchFrom` passes it). The cue draws `Alea(\`${localeId}:leave-way:${robotId}:${hold}\`)() <
   LEAVE_OTHER_WAY_ODDS` (0.3) beside the pause and passes it as `goHome(robotId, seconds, pause, otherWay)`; the loop
   hands it to the swim off's search. The edge and the nearest cover are chosen between as today (§1.3). When cover
   wins and `otherWay` is set, the search goes on to `LEAVE_OTHER_WAY_REACH` (2) times the nearest cover's distance and
   takes the nearest hit clear of `taken` whose offset from `from` points the other way from the nearest's (their dot
   product under 0), with its own `short`. With none in reach, or the nearest at distance 0 (no direction), it takes
   the nearest, as today. "The other way" keeps the swim from passing behind the nearest building on its way. The edge
   is never the other way, and the slide out's search (`planFromPark`) never passes the flag. Adopt's going home at
   once (§1.13 step 9) passes no flag.
5. **The cost.** The other way's search walks up to `LEAVE_OTHER_WAY_REACH`² times today's rings and keeps two
   bests in one walk. It runs in the power-down's GSAP callback, one robot at a time (the pauses spread them), not in
   the cue's transport callback. The plan times it at 4× CPU throttle, as Task 17c did, before it is wired.

**Constants** (each one name, tuned at the gate): `SLIDE_OUT_WAIT_SHARE` 0.5, `SLIDE_OUT_REACH_MAX` 0.6,
`LEAVE_OTHER_WAY_ODDS` 0.3, `LEAVE_OTHER_WAY_REACH` 2.

**Boundaries.** The draws are the cue's, with `Alea` keys of their own, so no other draw moves; the loop stays free of
seeds. The slide is still one `'world'` timeline keyed `slide-${robotId}`, its wait inside it, so stop, adopt and
`standStill` kill it as before. An Undocking robot adopted during its wait stands at `hidden`, behind its cover, and
decides from there at `'active'` (§1.6's adopt, Task 23a, unchanged).

**The gate** (adds to §1.13's). A group coming back does not start together, and does not line up along the
buildings; at 160 BPM no slide darts; every robot is lit on its first note; a group leaving does not all make for
one building.

### 1.15 The glow (amended 2026-12-27)

**Why.** At Gate 2 Crawford asked for "a little glow behind the robot matching its company color", flickering a few
times as the robot powers up and down. His answers the same day: built now, as a phase of this plan before the
stations are deleted; a freelancer glows in its own identity colour; only the glow flickers (the body's power-down
stays the smooth tween of §1.13 step 4); the world body only, not the avatar or the cards.

**What a viewer meets.** Every robot in the world wears a soft light around its body's edge, in its company's colour, or in
its own identity colour if it is a freelancer. When a robot going home powers down, the light flickers a few times
and goes out as the body goes dark; when a robot sliding out powers up, the light flickers a few times and comes on
full as the body lights. A robot joining or leaving a company, or a company's colour changing, re-colours the light
over a moment, never at once. The light is steady; the robot's own two lights, in the top of its body, flash with
the notes it plays, left and right taking turns (step 4, amended 2026-12-27).

1. **The light** (`RobotGem.tsx`, `RobotBody.tsx`). **Amended 2026-12-27 (Crawford, at Task 27a, after looking at a
   radial gradient (a circle, then ellipses) and at the contour as stacked strokes (4, then 10 layers): "bright
   immediately around the robot and very quickly fade to nothing", "the glow matches the contour of the robot"; exact
   contour, fixed body only; the strokes "look like an outline", then "still banded"; "try the blur"):** the glow is
   the body's own outline, blurred. A world body (`power` on) draws, as the first child of `g.gem` (behind the
   backing), `g.gem__glow`: one path of the outlines of the four fixed parts (the backing, both Mids and the Top, in
   canvas coordinates; never an orbiter, which flies), filled and stroked `2 × GLOW_SPREAD` wide with round joins at
   opacity `GLOW_OPACITY`, and blurred by its own `<filter>` (an id per robot) holding one `feGaussianBlur` of
   standard deviation `GLOW_BLUR`. The body hides the shape's inside, so what shows is a soft light that follows every
   bump of the contour, brightest at the edge and falling off smoothly. The filter's region is the whole gem canvas in
   user space; the body plus the spread and three blur widths fit inside it at every width factor, so the blur is
   never clipped. **The gem's one filter**, by this ruling: the gem's no-filter rule stands for everything else, and
   the blur's raster cost on moving robots (`docs/PERFORMANCE.md`) is what Gate 2a's `perf:trace` A/B measures; if it
   costs too much, the gate decides. No gradient. It sits inside `g.gem`, so it takes the body's scale dial with the
   body. Its reach may grow the mover's compositor layer (roadmap 53); the look checks the cost.
   Its group's opacity is the battery dim (`dimOpacity`, as the lights) times the power level
   `var(--gem-glow-power, 1)`. Day/night lightness does not reach it: it is a light, as the gem's lights are. Cards
   and the avatar draw no glow.
2. **Its colour** (`RobotBody.tsx`). The company's colour (`Company.color`, the selector RobotBody already reads for
   the note cloud), else the robot's `identityColor`, else the fallback identity. The glow's group takes the colour as
   its `fill` and `stroke` styles with a CSS transition of `GLOW_RECOLOUR_SECONDS`, and its path inherits them, so a
   change eases. The outline is seeded geometry and never changes; a company change moves only the colour.
3. **The flicker** (`usePowerMotion.ts`). The power handle writes a third level, `--gem-glow-power`, on the same root
   and in the same `power-${robotId}` timeline as the other two. `down(seconds)` takes it to 0 and `up(seconds)` to 1,
   both ending at `seconds`, as the body's tween does, through a flicker: a pure `glowFlicker(robotId, direction,
   seconds)` gives the keyframes, `n` quick dips (each to a seeded low under `GLOW_FLICKER_LOW`, and back) spread over
   the window, then the last step to the target. `n` is `GLOW_FLICKERS` (3), fewer when the window is short: never more
   than three dips in any one second (WCAG 2.3.1's three flashes) and never one shorter than `GLOW_FLICKER_MIN_SECONDS`;
   none in a window too short for one, a plain tween then. The dips' places and depths are drawn from
   `Alea(\`${robotId}:glow-flicker:${direction}\`)`, so each robot has its own flicker and the same robot flickers the
   same way each time; nothing else's draw moves. Under reduced motion there is no flicker: the glow tweens with the
   body. `set(level)` (adopt) sets the glow at once, no flicker. A new tween over an old one starts from where the old
   one stands, as the body's does.
4. **The note lights** (`useNoteLights.ts`, new; amended 2026-12-27, Crawford at Task 27c's look: "the flash is too
   slow, so on faster notes we lose it"; ruled "use the robot's own lights, and make the glow steady"). This replaces
   the glow's pulse that Task 27c built (`useGlowPulse.ts`, `--gem-glow-pulse`): one light rising over 0.08 s and
   falling over 0.9 s could not show notes 0.09 s apart (sixteenths at 160 BPM), and a per-note swell redrew the blur
   every frame. **The glow is steady:** its group's opacity is the battery dim × `var(--gem-glow-power, 1)` again
   (steps 1 and 3), and no note reaches it.

   The world body listens to its own robot's notes (`onRobotNote`, as the avatar's note cloud does; the engine then
   builds that robot's note events, which it skips for a robot nobody listens to). The Top's two lights (the robot's
   own, seeded at two non-adjacent inner vertices of the Top by `polygon.ts`) flash with them, **taking turns**: the
   first note told of flashes the left light (the one with the smaller x), the next the right, and so on. Taking turns
   gives each light every other note, so each light has twice the time between its notes (about 0.19 s for sixteenths
   at 160 BPM), room for a full flash. A flash: at the note's `lead` (when it leaves the speakers) the light's level rises from
   where it stands to 1 over `NOTE_LIGHT_RISE_SECONDS`, then eases back to `NOTE_LIGHT_FLOOR` over
   `NOTE_LIGHT_FALL_SECONDS`. A note that lands mid-flash on its light rises from where that light's level stands,
   never from the floor (no pop); a note told of before its light's last note lands takes over when it lands, not
   when it is told of (notes are told of before they sound, and a busy part has several told of and not yet sounding).

   **How it reaches the lights.** On the world body (`power` on) each light's circles sit in an inner group marked
   with its side (`data-note-light`, `left` or `right`), and the hook writes the light's level as that group's own
   opacity (amended 2026-12-28, Task 27h: it was a custom property on the root, which inherits, so every flash frame
   restyled the whole body; Gate 2a's A/B measured it at about 12 % of the main thread at 160 BPM). The group has no
   opacity of its own, so it reads 1 until written; the light's own group keeps its dial opacity (`lightOpacity`), and
   the lights group keeps the power level. Group opacities multiply, so **the flash multiplies the lights' dial and
   never sets it**: the dial still decides how bright a light is at its peak, the battery dim reaches it as before, and
   a robot powered down stays dark whatever it plays. Cards and the avatar draw no inner group: their lights are as
   they were. On the world body each note-light group is a compositor layer of its own (amended 2026-12-28, Task 27i:
   `.gem__note-light { will-change: opacity }` in `OceanScene.css`), so a flash is a compositor opacity: it does not
   re-raster the robot's mover layer, and the blurred glow in it, on every frame. The markup is the rule's scope: only
   the world body draws the group. Unscoped (Task 27k), it also reaches a layer switch's dissolve copy, whose `<use>`
   clones the group into a shadow tree. The rule needs the group the hook writes; a change to the lights' markup keeps
   both.
   The motion is one GSAP timeline a robot, `note-lights-${robotId}` in `timelineMap`'s `'world'` scope (it pauses with
   the world on power-off); nothing reaches React or the store. On mount the hook writes the floor on both; with no
   notes the lights rest there. Under reduced motion it writes 1 on both and does not listen. Unmount unsubscribes and
   kills the timeline.

   **The note's colour, and twice the size** (amended 2026-12-29, Crawford after Checkpoint C: "can we have the color
   of the light match the note being played, and make the light twice as large"; ruled the colour wheel by fifths).
   Each light takes the colour of the note it flashes for, from the note's pitch class (`noteLightColour`, the octave
   stripped, a sharp and its flat the same): the twelve pitch classes are laid round the colour wheel in fifths, C at
   hue 0, G at 30, D at 60, and on round (hue = (pitch class × 7 mod 12) × 30), at `NOTE_LIGHT_SATURATION` and
   `NOTE_LIGHT_LIGHTNESS`. One key's notes sit together on one stretch of the wheel, so a song keeps a family of
   colours. The colour changes when the note lands (its `lead`), with the flash's rise, never when it is told of: the
   hook writes it as the light's inner group's `fill` style, which its two circles inherit (they carry no fill of
   their own on the world body), and the group eases a change over the rise (the group's own `fill`
   transition in `RobotGem.tsx`, `NOTE_LIGHT_RISE_SECONDS` long), so a colour never pops. At rest a light keeps its last note's
   colour; before its first note, and under reduced motion (nothing listens), it wears the palette's light colour as
   before (the group's `fill` attribute). A note whose pitch cannot be read leaves the colour as it stands. On the world
   body the two lights are drawn `NOTE_LIGHT_SCALE` (2) times the size of the lights on cards and the avatar, halo and
   core both; those keep their size and colour.

   **Four lights, in ping-pong** (amended 2026-12-29, Crawford at Gate 3: "let's increase the number of lights on the
   robots to four"; ruled ping-pong for the order and the 2× size kept, to be tuned at the look). The Top is seeded
   with `NOTE_LIGHT_COUNT` (4) lights, where it had two: four inner vertices of the Top, no two of them neighbours
   round the outline, each pulled `LIGHT_PULL` toward the vertex mean as before (`genLights` in `polygon.ts` lists
   every such set of four and draws one, so a Top of 8 to 12 vertices always has one; the Top is the last part drawn,
   so no other part's draw moves, though a Top whose four lights do not fit is drawn again, and `gem.fixture.json` is
   re-pinned). It is one geometry, so cards and the avatar draw four lights too, at their plain size, unflashing. On the
   world body the four are numbered from the left (`data-note-light` `0` to `3`, by x, the smaller y first on a tie,
   then the order in the list), where they were `left` and `right`, and the notes go to them in **ping-pong**: 0, 1, 2,
   3, 2, 1, 0, 1, and on, one light a note, the turn running across the Top and back with no jump. A middle light has
   two notes in every six and an end light one; the nearest two notes on one light are two notes apart, as with two
   lights taking turns, so sixteenths at 160 BPM still leave about 0.19 s between a light's notes, room for a full
   flash. Everything else in this step holds for each of the four: the flash, the takeover from where a light stands,
   the colour by fifths, the size, its own group and compositor layer (four a robot now, where there were two; the
   look's `perf:trace` checks the cost), the floor on mount, 1 under reduced motion.

**Boundaries.** The glow's colour and shape are identity (its company's colour or its own, its seeded contour): no
audio or composition setting reaches them, and no note does (step 4: the glow is steady). The note lights' flash
follows the robot's own notes only, through the engine's note events, so audio flows to the picture and never back;
no setting (volume, envelope, a dial) reaches the flash, and the flash never changes the lights' dial, the body's
geometry or its colour; the lights' own colour is the note's (step 4, amended 2026-12-29), and no setting reaches it. The flicker is GSAP, in the power handle's timeline, and the flash is GSAP, in its own;
neither calls the engine, schedules a note or reads the transport (Strict Separation). Nothing reaches React or the
store per frame. The selection glow (`--halo` on `Robot.tsx`) is a different thing and stays. The halo waves (Task 30)
go as planned; the glow is not drawn by them.

**CLAUDE.md.** The Visual Mapping guardrail names the glow and the note lights, with §1.12's power-down wording, at the
docs task. Proposed, added after the power-down sentence (amended 2026-12-27 for the note lights, step 4): "The glow
is a soft, steady light round the world body's contour, in its company's colour or its own identity colour for a
freelancer: identity, not audio. It goes out and comes on with the power-down and the power-up, flickering,
re-colours by a tween, and never changes the body's geometry, colour or dials. The note lights are the fourth overlay:
in the world, the Top's four lights flash with the robot's own notes, taking turns across the Top and back, each in
its note's colour (the pitch classes round the colour wheel by fifths), fed only by the engine's note events, so audio
flows to the picture and never back. A flash multiplies the lights' dial and never sets it, and rises, fades and
changes colour without a pop." (Amended 2026-12-29 for the note's colour, and again for the four lights.) The guardrail's own sentence on the note cloud ("It never changes the body's geometry,
colour or dials") stays as written for the cloud. Crawford approves the wording there.

**First cuts, tuned at the glow's look:** `GLOW_BLUR` 3, `GLOW_SPREAD` 1.5 (canvas units), `GLOW_OPACITY` 0.8 (the blur of
2026-12-27 replaced `GLOW_RADIUS_SHARE` and the strokes' layers, reach and layer opacity), `GLOW_RECOLOUR_SECONDS` 0.6,
`GLOW_FLICKERS` 3, `GLOW_FLICKER_LOW` 0.3, `GLOW_FLICKER_MIN_SECONDS` 0.12, `NOTE_LIGHT_FLOOR` 0.5,
`NOTE_LIGHT_RISE_SECONDS` 0.03, `NOTE_LIGHT_FALL_SECONDS` 0.15 (they replace Task 27c's `GLOW_PULSE_FLOOR`,
`GLOW_PULSE_RISE_SECONDS` and `GLOW_PULSE_FALL_SECONDS`). Amended 2026-12-29 (step 4's note colour, tuned at Gate 3):
`NOTE_LIGHT_SCALE` 2, `NOTE_LIGHT_SATURATION` 100, `NOTE_LIGHT_LIGHTNESS` 70. Amended again 2026-12-29 (step 4's
four lights): `NOTE_LIGHT_COUNT` 4.

**The look** (stop, Crawford's eye). In a dense world on desktop at about 40 and 160 BPM: is the glow little, steady
and in the company's colour; does the flicker read as a light catching and dying, not a strobe; do the body's
power-down and the glow's flicker sit together; does a selected company's halo over the glow read as too much; does a
robot moved to another company re-colour without a pop; do the note lights show every note at both tempos, the two
taking turns, without reading as a strobe, and do the lights at rest look right at the floor. The ten constants are
tuned here. Claude runs `npm run perf:trace` on a dense world with the glow and without it, and with the note lights
and without them, with busy parts playing (every world robot now listens, so the engine builds note events for the
whole fleet), and reports the raster times beside the look.

### 1.16 Somewhere to go: the stop-off (amended 2026-12-28)

> **Amended 2026-12-29 (Checkpoint C's review, Task 33a):** the stop-off is drawn near the robot's site, within
> `SLIDE_OUT_STOP_REACH` of its park, in place of anywhere in the world (step 2). Measured over the grid, the spot
> anywhere had a robot coming back swim about 9.5 s (median; longest 28 to 39 s) before its first job, where it worked
> within about half a second, its site held all the way. Crawford's ruling: "near the job".

**Why.** Ahead of Gate 2a's look Crawford saw robots coming back from the sides gather in a column along the edge of
the screen before they found a place to go, since an edge's `short` is just inside the edge at the robot's own height
and §1.14's reach, capped at a swim over the bar, moves it little. His ruling: each picks a seeded spot on screen and
heads there first, so there is no column; and "that should happen with buildings as well, don't just sit right where
you came from, go somewhere."

**What a viewer meets.** A robot coming back slides out from behind its cover or past the edge toward a spot of its
own near its first job, swims on to that spot, and only then goes to work. A group coming back on one bar line fans
out around the buildings it works at in place of lining up along an edge or a building.

1. **The draw** (`stageCues.ts`). The cue that sends an `'offstage'` Undocking robot its slide out also draws two
   fractions, `x` then `y`, each in [0, 1), from `Alea(\`${localeId}:slide-to:${robotId}:${hold}\`)`, a key of its
   own, so §1.14's `wait` and `reach` do not move. They join the spread: `spread = { wait, reach, to: { x, y } }`.
   The loop draws nothing. The missed cue, a robot called back mid-leave and adopt have no `to` and no stop-off.
2. **The spot** (`siteAndSpot.ts`'s `stopOff(robot, site, sites, to)`, pure, shared by the loop and the sim). A centre
   in the site's row, near the site's park (its centre, `site.park`): `x` from `park.x − SLIDE_OUT_STOP_REACH` to
   `park.x + SLIDE_OUT_STOP_REACH`, kept between `SLIDE_OUT_STOP_MARGIN` and `WORLD_WIDTH − SLIDE_OUT_STOP_MARGIN`;
   `y` from `park.y − SLIDE_OUT_STOP_REACH` to `park.y + SLIDE_OUT_STOP_REACH`, kept at least
   `SLIDE_OUT_STOP_MARGIN` from the top and no lower than the lowest park among the world's sites in that row (the
   robot's own site's park among them), so the spot is never lower than where work happens. `to.x` and `to.y` are how
   far along each range. Returned as a robot position (`positionForCentre`). It is not checked against cover: a robot
   may pass behind a building on its way, as a swim does. *(Amended 2026-12-29: it was the whole world between the
   margins.)*
3. **The slide** (`workLoop.ts`'s `slideOut`). The slide's line runs toward the stop-off in place of the site's park:
   `rest = slideRest(spot, stopOff, reach, run)` (§1.14 step 3, its cap unchanged). With no `to`, the park, as before.
4. **On from the slide** (`setOff`). Active at the slide's end, or at the `'active'` seam after it, the robot swims
   from `rest` to the stop-off, `'transit'`, in the site's row (no row switch: the stop-off is in the site's row), its
   job held all the way if it came out to a ready site; at the stop-off it goes on as from `rest` before: to its held
   site (`transit`), or headed for the nearest park (`toPark`). No stop and no bob at the stop-off. It is kept in the
   loop's run state beside `headedFor`, taken as the swim to it starts (its arrival carries the site on), and dropped
   by `standStill` (going home), by adopt and by stop.
5. **The sim** (`lifecycleSim.ts`) does the same, so its numbers (late jobs, stints) count the swim to the stop-off.

**Constants** (tuned at the gate): `SLIDE_OUT_STOP_MARGIN` 100 (scene units); `SLIDE_OUT_STOP_REACH` 300 (scene units,
added 2026-12-29: a swim of at most about 3.5 s from the stop-off back to its park at `SWIM_SPEED`; tuned at Gate 3).

**Boundaries.** The slide's timing, wait, power-up and silence are §1.14's, unchanged; only its line's far end and the
leg after it change. The stop-off's swim is an ordinary `swim-${robotId}` leg in the `'world'` scope.

**The gate** (adds to §1.14's, at Gate 2a's look). A group coming back from one side does not form a column at the
edge, and one coming out of buildings does not sit beside them; each robot heads somewhere of its own and then to work.

### 1.17 A way out of its own: the leave's band spot (amended 2026-12-28)

**Why.** Ahead of Gate 2a's look Crawford saw robots leaving by the edge gather in a column at the side of the screen,
since the edge's `hidden` is just past the nearer side at the robot's own height, so a group leaving from one part of
the world makes for one strip of the edge. His ruling: a robot leaving by the edge first swims to a seeded spot in the
outer 200 units of the world, then leaves by the edge nearest that spot. His answers the same day: the edge's leaves
only (a robot hiding behind a building still does); it may leave by the left, right or top edge, never the bottom; the
band is 200 scene units, the same on every screen ("if the outer 200px means the entire world such as on phones so be
it").

**What a viewer meets.** A robot going home powers down as before. When the nearer edge beats the nearest building, it
swims, dark, to a spot of its own near the left, right or top of the world, anywhere along the band, and from there out
past the edge nearest that spot. A group leaving by the edge spreads out over the band and leaves by different places,
some up and out of the water, in place of lining up along one side.

1. **The draw** (`stageCues.ts`). The cue that sends a Docked robot home also draws two fractions, `along` then `depth`,
   each in [0, 1), from `Alea(\`${localeId}:leave-to:${robotId}:${hold}\`)`, a key of its own, so the pause and the
   other way do not move. It passes them as `goHome(robotId, seconds, pause, otherWay, to)`, `to = { along, depth }`.
   The loop draws nothing. Adopt's going home at once (§1.13 step 9) has no `to`, and leaves by the edge as before.
2. **The spot** (`siteAndSpot.ts`'s `bandSpot(robot, row, sites, to)`, pure, shared by the loop and the sim). The band
   is three strips `LEAVE_BAND` deep: the left (`x` from 0 to `LEAVE_BAND`), the top (`y` from 0 to `LEAVE_BAND`,
   between the two side strips) and the right. The side strips run from the top down to `bottom`, the lowest park
   among the world's sites in the robot's row, as the stop-off's do (§1.16 step 2), so the spot is never lower than
   where work happens; there is no bottom strip. `along` walks the band's length, `2 × bottom + WORLD_WIDTH − 2 ×
   LEAVE_BAND`, up the left strip from `bottom`, across the top, and down the right; `depth` is how far in from that
   strip's edge, `depth × LEAVE_BAND`. The point is the robot's centre, returned as a robot position
   (`positionForCentre`). It is not checked against cover, as no swim is. On a phone the band covers what the screen
   shows of the world, or all of it; so be it.
3. **The way out** (`cover.ts`'s `nearestExit(box, from)`, pure). The nearest of the left, right and top edges from
   `from`: the left and right as `nearestEdge`'s `hidden` (the box wholly past the side at `from`'s height), the top
   the box wholly above `y = 0` at `from`'s `x`; the run to each is the straight distance from `from`. Ties go left,
   then right, then top. `.ocean-scene` clips the stage at its own box, so a robot past the top is gone as one past a
   side is. `findHideSpot` is unchanged: its edge is still the nearer side, and it is that edge's run that cover is
   weighed against (§1.3).
4. **The swim off** (`workLoop.ts`'s `swimOff`). The search is as before. When it gives cover, as before. When it gives
   the edge and the robot's going home has a `to`, the robot swims from where it is to its band spot, then on from it
   to `nearestExit(box, spot)`, both `'leaving'`, in its own row (no row switch), with no stop and no bob at the spot;
   at the second swim's end, `endHome` at that `hidden`. The edge is never held, as before. With no `to`, straight to
   the edge's `hidden`, as before. A robot called back during either swim stops where it is (§1.13 step 6, unchanged).
5. **The sim** (`lifecycleSim.ts`) does the same, so its numbers (seconds from silence to hidden, robots in view at the
   next song) count both swims; its most-on-one-spot counts the way out's `hidden`.

**Constant** (one name, tuned at the gate): `LEAVE_BAND` 200 (scene units).

**Boundaries.** The leave's pause, power-down and silence are §1.13's, unchanged; only the edge's swim changes. Both
swims are ordinary `swim-${robotId}` legs in the `'world'` scope. Cover's leaves, the other way and the slide out do not
change.

**The cost to watch.** The spot is anywhere along the band, so a robot near one side may cross the world to the other:
about 1,700 units, some 14 seconds at `SWIM_SPEED` (120), where the edge's leave was a few seconds. The sim's
seconds from silence to hidden and its robots still in view at the next song (Gate 2's numbers) grow; the task that
builds the sim re-runs `npm run sketch:out-of-sight` and reports them beside Gate 2's.

**The gate** (adds to §1.16's, at Gate 2a's look). A group leaving by the edge does not form a column at the side; each
swims to a spot of its own along the band and leaves by the edge nearest it, some by the top. `LEAVE_BAND` is tuned
here.

---

## 2. Target File Structure

```text
src/systems/
├── cover.ts                      # NEW (§1.3): each row's solid mask, the summed-area table, findHideSpot
├── cover.test.ts                 # NEW
├── stageCues.ts                  # RENAMED from stationFadeSystem.ts (§1.5): lastBarIn, the slide in + fade, the slide out
├── stageCues.test.ts             # RENAMED from stationFadeSystem.test.ts
├── workLoop.ts                   # §1.4, §1.6: lastBarIn, the fit, the bob to the slack, leave, hideOnBar, emergeOnBar,
│                                 #   the held spots, turn-back on the slide, adopt/onRobotMounted; the station code goes
├── workLoop.test.ts / workLoop.integration.test.ts
├── spawnSystem.ts                # placeRosterAtStart (§1.6): Active at their first sites, Docked offstage
├── spawnSystem.test.ts
├── siteChoice.ts                 # HOLDING_ACTIVITIES: 'emerging' in place of 'exiting'
├── audioBudgetSystem.ts          # the key's bit (§1.7)
├── midgroundSilhouettes.ts       # Box from src/types/Box.ts
├── lifecycleSim.ts               # §1.11
├── worldTransition.ts            # start/stop the renamed tick
└── stations.ts                   # DELETED
src/utils/
├── svgElementSolid.ts            # NEW (§1.3): fills cells from renderer JSX, beside svgElementExtent
├── svgElementSolid.test.ts       # NEW
└── robotAudibility.ts            # isDockMuted: 'offstage' or 'emerging' (§1.7)
src/engine/AudioEngine.ts         # the fade's renames (§1.7)
src/animation/
├── deckCamera.ts                 # §1.8
├── robotMotionRegistry.ts        # the arc decorator goes
└── stationRipple.ts              # DELETED
src/components/
├── stations/                     # DELETED
├── robot/RobotBody.tsx, robot/Robot.tsx, robot/gem/RobotGem.tsx   # the halo goes; the glow (§1.15); comments
├── robot/gem/usePowerMotion.ts   # §1.13 step 4; the glow's flicker (§1.15 step 3)
├── robot/gem/useNoteLights.ts    # NEW (§1.15 step 4): the Top's four lights flash with the robot's notes, in ping-pong
│                                 #   (replaces Task 27c's useGlowPulse.ts, DELETED; the glow is steady)
├── robot/gem/haloWaves.ts, haloWavesMotion.ts, useHaloMotion.ts, haloRipple.ts   # DELETED
└── panels/screen/worldView/OceanScene.tsx, OceanScene.css, sceneStack.ts      # the stations' layers and slot go
src/board/boardWorld.ts           # the fade's renames only
src/types/Robot.ts                # RobotActivity renamed (§7.1 A1), stationId gone
src/types/Box.ts                  # NEW: Box, moved from stations.ts
src/constants/index.ts            # COVER_CELL, COVER_STEP, EDGE_PREFERENCE new; EXIT_FADE_* renamed; STATION_* gone
src/content/copy/probe.ts         # §1.10
scripts/perf/idle-paint.mjs, scripts/perf/scene-markup-lib.mjs   # the stations go
scripts/sketch/outOfSight.harness.ts   # NEW (§5.3): the sim's report
package.json                      # "sketch:out-of-sight"

CLAUDE.md                         # three reference lines (§1.12)
docs/ROBOT_LIFECYCLE.md, BUILDING_DESIGN.md, ANIMATION_SYSTEM.md, ROBOT_DESIGN.md, AUDIO_SYSTEM.md, and the other
docs naming a station (§1.12)
docs/todo/roadmap.md, docs/todo/plan.md   # 107's status; archive after the merge
docs/specs/ROBOTS_OUT_OF_SIGHT.md         # an "As built" section
```

---

## 3. Implementation Boundaries & Constraints

**Always**

- RED first for every behaviour, one commit per task, the suite green at each (Crawford's TDD rule). Each rule in §1.3
  to §1.8 a test can reach is a test that fails on today's code.
- The slide is a GSAP timeline in `timelineMap`'s `'world'` scope. The fade is the engine's, scheduled from the cue
  tick's `time`. The loop never calls `AudioEngine` (its "never touches the engine through a full cycle" test keeps
  pinning that, with a leave, a hide, a slide out and a turn-back in the cycle).
- The loop learns the music's time only from `lastBarIn` and the cue's `seconds`; it never reads the transport.
- Cover is measured from the renderers' own output or their own layout functions, never a copy of their maths.
- The docking machine, `RECALL_LEAD_SECONDS`, `SPELL_EDGE_SECONDS` and the replay are untouched.
- Run the focused tests per task, then the full suite, `build:types`, `lint` and `build` at each checkpoint.

**Ask first**

- A new drawn layer, a new piece of art, or a robot moving to the other row to hide.
- Any change to the fade's rule, its length or its half-bar boundary. (Crawford changed the rule on 2026-12-26: a seeded
  roll per exit, §1.13 step 1.)
- A slack in the fit or a trip estimate other than §1.4's.
- Keeping any piece of the station or the halo.
- Renaming a `DockingState` value.

**Never**

- `setTimeout`, `setInterval`, `requestAnimationFrame` or `queueMicrotask` for any of this.
- Audio scheduling from a GSAP callback (the slide's end writes `'offstage'`; the budget reacts to the store).
- An opacity fade or a scale on a body that is in view. `autoAlpha: 0` only once fully hidden.
- A sound heard from a robot sliding out in its Undocking bar (barring Solo).
- A spot, a deadline or a cover mask in Zustand: runtime only, in the loop and the cover cache.
- A file-text test. The look of the slide, the trips and the words are the gate's, named on each task's Proof line.
- A "keep existing sound" or compatibility clause in any doc (pre-v1 rule).

---

## 4. Code Style & Architecture Conventions

The spot search's shape, as it would read in `cover.ts` (names provisional; the plan pins them):

```typescript
/** Where a robot hides, as robot positions: fully hidden at `hidden`, fully in view at `short` (spec §1.3). */
export interface HideSpot {
  kind: 'cover' | 'edge';
  hidden: Vec2;
  short: Vec2;
}

/**
 * The nearest spot in `row` that hides all of `box` from `from` (the robot's centre), clear of `taken`; the edge when
 * there is no cover or the edge is under EDGE_PREFERENCE times as far (spec §1.3, intent Q8). Pure.
 */
export function findHideSpot(cover: RowCover, box: Box, from: Vec2, taken: readonly Box[]): HideSpot {
  const edge = nearestEdge(box, from);
  const hit = nearestCover(cover, box, from, taken, edge.distance / EDGE_PREFERENCE);
  return hit && edge.distance >= EDGE_PREFERENCE * hit.distance ? spotFor(cover, box, from, hit) : edge.spot;
}
```

The slide, as it would read in the loop:

```typescript
/** Behind cover or past the edge over `seconds` (spec §1.4): no fade, no scale; hidden and switched off at the end. */
function slideIn(loop: LoopRun, robot: Robot, spot: HideSpot, seconds: number, onDone: () => void): void {
  const el = bodyOf(robot.id);
  const tl = el
    ? gsap.timeline({ paused: true, onComplete: live(loop, onDone) })
        .to(el, { x: spot.hidden.x, y: spot.hidden.y, duration: seconds, ease: 'sine.in' }, 0)
        .set(el, { autoAlpha: 0 })
    : timed(seconds, live(loop, onDone));
  setTimeline(`slide-${robot.id}`, tl, 'world');
  tl.play();
}
```

- Names follow the neighbours': `stageCues.ts` with `startStageCues` / `stopStageCues` in place of the station fade
  pair; `hideOnBar` and `emergeOnBar` beside `onLifecycleChange` in the loop's exports; `scheduleExitFade` beside
  `setHighlightedRobots`.
- Each new function's doc comment names the spec section it implements.
- Headless-safe: with no body every leg is the loop's `timed` stand-in, as today; with no transport the cue tick
  registers nothing.

---

## 5. Testing & Verification Requirements

### 5.1 Unit tests (RED first; Vitest, the existing mocks)

**`svgElementSolid.test.ts`** — a rect, a polygon, a circle, a rotated group and an M/L/A/Z path fill exactly the cells
whose centres they contain; `fill="none"`, `opacity < 1`, `fill-opacity < 1`, `SILHOUETTE_DECORATION` and `defs` fill
nothing; an unsupported transform throws. Mutants: bounding box in place of shape; a stroke-only element counted.

**`cover.test.ts`** — on a hand-built mask: the nearest all-solid box is found; a box overlapping `taken` is skipped
for the next; no cover gives the edge; the edge wins at a distance under `EDGE_PREFERENCE` × the cover's and loses at
or over it; `short` is fully clear and `hidden` fully solid, and `short` falls back to `from`; the edge's `hidden` is
wholly past the edge at the robot's height. On real worlds (the 121-seed grid, as `midgroundSilhouettes.test.tsx`
runs): the back row's mask holds the ground (every cell under the ground line is solid), a crane-family scenery's box
is not all solid, and a factory body's box is. Mutants: the ratio inverted; `taken` ignored; the ring search stopping
before the nearest hit.

**`stageCues.test.ts`** — today's fade cases, renamed (`'hiding'` for `'entering'`): steps 1, 5, 9 and 10, the Recalled
wait before the hold's last bar, Solo, started-once. New: a Recalled robot gets `lastBarIn(id, s)` every tick with `s`
from its hold, the step and the tick, to the tick before the last bar and with no lead to the speakers; an Undocking
`'offstage'` robot gets one `emergeOnBar(id, s)` with `s` to its entrance heard, and none once it is `'emerging'`; a
Docked `'offstage'` robot gets nothing. Mutants: the last bar taken as the hold; the slide out timed to the Undocking
bar's end not the entrance.

**`workLoop.test.ts`** — with a fake clock and a fake `lastBarIn`:
- Leaving: a Recalled robot takes a job that fits and not one that doesn't; with none, it bobs for `min(2, slack)`;
  with no slack it leaves; with no `lastBarIn` yet it bobs once; a late (Docked, in view) robot leaves at once; at
  recall a transit leg swims on, and a job that no longer fits on arrival releases the site with no cooldown; a bob
  and a job hold their planned spot, which no other robot's search is given, and `'active'` lets it go.
- The trip: `leave` swims to `findHideSpot`'s `short` in its own row (no row change); the spot is held until
  `'offstage'`, so a second leaver gets another; `'hiding'` on arrival.
- The slide in: `hideOnBar(id, s)` tweens `x`/`y` to `hidden` over `s` with no `autoAlpha` or `scale` tween before
  the end; the end sets `autoAlpha: 0`, lets the spot go and writes `'offstage'`; a no-op unless `'hiding'` with no
  slide running. Reduced motion: the same slide.
- Turn-back: `'active'` during `'leaving'` drops the swim and resumes; during `'hiding'` resumes at once; mid-slide
  reverses and resumes at the reverse's end, the spot let go.
- Coming back: `emergeOnBar(id, s)` holds a first site, writes its job and row, places the body at `hidden` shown,
  tweens to `short` over `s`, then at `'active'` swims to the site; at `'active'` with the slide done first it goes at
  once; `'active'` on an `'offstage'` robot emerges over half a bar.
- Adopt and mount: an `'offstage'` robot is hidden where it is (Active: the missed cue); an Active `'transit'` robot
  at a park is shown and keeps its job there; an Undocking `'emerging'` robot is shown where it is and holds there
  until `'active'`, then decides; no station code runs.
- The "never touches AudioEngine through a full cycle" pin passes with all of the above in the cycle; `stopWorkLoop`
  kills `slide-*` and clears the held spots and deadlines.

Mutants: the old recall (leaving at once); the bob at full length past the slack; an `autoAlpha` tween in the slide;
the spot never let go; the reverse replaced by finishing the slide.

**`spawnSystem.test.ts`** — a fresh roster: every Active robot at the park of a distinct eligible site, in that site's
row, with its job, `'transit'`; every Docked robot `'offstage'` below the world; no `stationId`; the same world gives
the same placement. Mutant: two Active robots on one site.

**`robotAudibility.test.ts`** — `isDockMuted` true for Docked or Undocking with `'offstage'` or `'emerging'`, false
for `'leaving'`, `'hiding'` and every Active or Recalled robot; Mute and Solo as today. Mutant: `'emerging'` left out
(an Undocking slide heard).

**`audioBudgetSystem.test.ts`** — an Undocking `'emerging'` robot is in `mutedIds`; the move `'offstage'` →
`'emerging'` does not change the key; `'hiding'` → `'offstage'` does.

**`AudioEngine.test.ts`** — the fade's existing cases under the new names, values unchanged.

**`deckCamera.test.ts`** — the follow ends when the subject turns `'hiding'` and not when a `'leaving'` subject lands
Docked; the pool leaves out `'hiding'`, `'offstage'` and `'emerging'` robots.

**`lifecycleSim.test.ts`** — the loop sim on a few worlds: nobody `'offstage'` while visible, every leave's trip
recorded, the edge share and the late counts in the result, deterministic and store-free.

**`boardWorld.test.ts`** — green after the renames, unchanged otherwise.

### 5.2 Checks

`npm run build:types`, `npm run lint` (the content rule: no literal string), `npm run build`, `npm test` green at each
checkpoint.

### 5.3 Runs (the proof; not tests)

- **The sim, re-run** (`npm run sketch:out-of-sight`, a `scripts/sketch` harness like `sketch:songs`): the 121-seed
  grid at 20, 110 and 200 BPM, the song form stepping. Reported per tempo: late members and their share, missed cues,
  the door wait at `S` (median, p90, longest), trip seconds (median, p90, longest), the edge share, the most robots
  hidden on one spot. **Before the build**, the same report on `main`'s door model (today's `formatDoorReport` rows)
  is the baseline. The intent's bar: late robots stay at or near zero (§7.2 Q3).
- **In the browser**, `?debug` on: a song ending and a song start watched in the console's robot lines (each robot's
  `docking/activity`); no robot visible while `'offstage'`; an Undocking robot silent (the Deck's "n of m" and its mode
  light dark) until its entrance.

### 5.4 Gate: Crawford's eye (stop)

> **Amended 2026-12-26:** the leaving bullets below are §1.13's gate.

From the intent: he watches a song ending and a song start in a dense world, a habitat world and a construction world,
at about 40 and 160 BPM, on desktop and on a portrait phone. He judges:

- the slide behind cover and past the edge: does it read as "went somewhere", at both tempos; is the body hidden as
  the sound ends;
- twelve robots leaving at a song's end: a shift ending, not a scramble; robots diving to the bottom third;
- the edge's share: `EDGE_PREFERENCE` tuned here;
- the slide out: in view when first heard; nothing pops;
- the words (§1.10) read as placeholders, not as a station.

### 5.5 Done when

- §5.1 green, §5.2 clean, §5.3 run and recorded, §5.4 passed with its answers recorded in an "As built" section.
- Docs of §1.12 updated with Crawford's approved CLAUDE.md wording; roadmap 107 archived with its plan.md line.

---

## 6. Git & Workflow Context

- Branch `feature/robots-out-of-sight` from `main` once this spec and its plan merge (they sit on `docs/archive-106`
  with the intent, unpushed: Crawford's PR).
- Commit per task, the RED test in the same commit as its GREEN, in the repo's voice (`feat(107): a recalled robot
  works until its trip fits the time left (Task 9)`), ending with the session's attribution line.
- Crawford opens and merges the PR; its body links this spec's sections.
- The plan goes to `docs/tasks/ROBOTS_OUT_OF_SIGHT.md` from `docs/tasks/TASK_TEMPLATE.md`.

---

## 7. Assumptions and Open Questions

### 7.1 Assumptions (defaults the plan builds on; each Crawford's to veto)

> **Amended 2026-12-26 (§1.13):** A2, A3, A4, A5 and A9 went with §1.4's deadline. A13's planned spot goes; spots are
> held while `'leaving'` and `'emerging'`.

- **A1. The activity values are renamed, the docking values are not.** `'charging'` → `'offstage'`, `'exiting'` →
  `'emerging'`, `'returning'` → `'leaving'`, `'entering'` → `'hiding'`: each now means something else (no charging,
  an exit in the Undocking bar), and a code name that says "charging" for a hidden robot would mislead the next
  reader. `activity` is live only and saved nowhere, so the rename touches no save. `DockingState` stays as it is:
  it is the lifecycle's, read by the replay and the form, and its meaning (out, called home, home, coming out) has not
  changed; only its words do.
- **A2. The last bar's time comes from the cue tick every sixteenth** (§1.4), not from the loop's own arithmetic. The
  tick already owns the bar line for the fade; refreshing every sixteenth follows a tempo change; the loop stays on
  wall-clock time and reads no transport.
- **A3. A recall seen before its first `lastBarIn` bobs once.** The measure listener (the recall) and the cue tick
  run on the same grid time (§1.1), so the gap is one tick at most whatever their order; a bob is the safe default.
- **A4. The aim is to arrive by the cue tick before the last bar** (ruled 2026-12-24, in place of "as the last bar
  begins"), so the last bar's own tick sees it `'hiding'` and starts its fade and slide over the whole bar, as today's
  door does. The last bob is cut to the slack, so a robot waits at `S` about a sixteenth, not up to
  `WAIT_RETRY_SECONDS`. An early arrival (a job that ended sooner than planned) waits at `S` under today's door rule.
- **A5. No slack in the fit.** A trip estimated short by the spot search's reservations makes the robot late by that
  much, and today's hold absorbs anything under half a bar. The sim (§5.3) shows whether a slack is needed; adding one
  is "ask first".
- **A6. Spot geometry.** Distances from the robot's centre to the hidden box's centre; candidates every 8 units on a
  4-unit mask; the edge at the robot's own height; `S` on the straight line from `H` back toward the robot. A slide
  is then about one body width or height (79 to 169 units in the front row, by the idea's sizes): about 1.5 s at
  160 BPM and 6 s at 40 BPM over a whole bar.
- **A7. The slides ease.** In: `sine.in` (from rest, gathering pace into cover; the stop is unseen). Out: `sine.out`
  (unseen start, coming to rest in view, then the swim starts from rest). The gate may ask for `'none'`.
- **A8. Fully hidden means switched off.** At the slide's end `autoAlpha: 0`, so a hidden robot can't be clicked
  through a gap or seen past a sliver; the slide out shows the body only at `H`, where it is covered.
- **A9. The camera lets go at `'hiding'`,** the arrival at `S`, which by A4 is about a sixteenth before the slide
  starts; the slide itself keeps no store state to read.
- **A10. The world's first bar is placed at spawn,** not by the loop at power-on, because a fresh page shows the still
  world under the off screen's veil before power-on, and robots appearing after the veil lifts would pop. The first
  sites come from `chooseNextSite` with a seeded `rand`, so a world opens the same way every time.
- **A11. The robot's size is read when the spot is chosen.** A body-scale edit (an audio dial) during the slide can
  leave an edge of a grown body showing until it is switched off at the end. Rare, and only while the user edits.
- **A12. Solid means opaque and filled,** sampled at cell centres. A thin stroke never fills a cell, so a lattice is
  not cover; a 4-unit cell can call a sliver solid at a shape's very edge, a fraction of a robot's 40-unit height.
- **A13. Spots are held while `'leaving'`, `'hiding'` and `'emerging'`, and a Recalled robot holds its planned spot
  (§1.4) while it bobs, swims to a job and works it;** a hidden robot holds none, and the edge is never held. Hidden
  robots may therefore sit on one spot; nobody sees them. (The planned spot ruled 2026-12-24 from Task 17's
  integration run.)
- **A14. A missed slide-out cue emerges over half a bar, heard** (§1.6). Silent would leave a robot playing nothing
  through part of its first bar; heard behind cover is the smaller fault. The sim counts it.
- **A15. The first site is held from the slide out's start,** so no other robot takes it during the Undocking bar.
- **A16. Reduced motion has no path of its own** (the intent's Q7). `STATION_REDUCED_ARC_SECONDS` goes with the arcs.
- **A17. The listening board is untouched beyond the renames.** Whether its headless robots reach `'hiding'` (§1.1) is
  today's behaviour carried over; the plan's first leaving task runs `boardWorld.test.ts` and states what it saw.
- **A18. The `'recalled'` seam does nothing on the spot** (§1.4). Whether the value stays in `LifecycleChange` as a
  no-op or goes is the plan's to pin.

### 7.2 Open questions (Crawford's)

**All four ruled 2026-12-24: the recommendation in each, as written below.**

- **Q1. The words.** §1.10's table. Recommended as written: "Out of sight" for the hidden robot's activity instead of
  the interview's "Off shift", so the status line never reads "Off shift · Off shift"; and the field label "Docked
  Status" becomes "Shift". All placeholders until UI Phase B.
- **Q2. The edge in the back row.** The intent's rule ("the edge when there is no cover, or when it is less than half
  as far") is written for a robot's own row, either row; its out-of-scope line says every back row has cover.
  Recommended: the rule in both rows as written, so a back-row robot near the edge may leave by it. The alternative is
  cover only in the back row.
- **Q3. The proof's number.** "Late robots at or near zero" (intent). Recommended: no worse than §5.3's baseline on
  `main` at each tempo, read at the gate, and no number pinned in a test.
- **Q4. Undocking with nowhere to go.** A robot whose first site is not ready at its cue emerges toward the nearest
  site's park and decides there (§1.6). Recommended as written; the alternative, emerging next to where it hid, would
  send it back across the world in view.

---

## 8. As built

Written 2026-12-29 (Task 38), at `b8df9429`. Built in three slices, one commit a task: cover (PR #719), the moves (PR
#720), and what goes, the words, the sim and the docs (`feature/robots-out-of-sight-cleanup`, not yet merged). Every
run, mutant and review is in [the plan](../tasks/ROBOTS_OUT_OF_SIGHT.md); this section is the summary. The system docs
describe the code as built: [ROBOT_LIFECYCLE.md](../ROBOT_LIFECYCLE.md#out-of-sight-roadmap-107),
[ANIMATION_SYSTEM.md](../ANIMATION_SYSTEM.md#out-of-sight-and-back), [BUILDING_DESIGN.md](../BUILDING_DESIGN.md),
[ROBOT_DESIGN.md](../ROBOT_DESIGN.md) and [AUDIO_SYSTEM.md](../AUDIO_SYSTEM.md).

### 8.1 What the gates answered

- **Checkpoint B** (2026-12-26). Watching a large company leave at once, Crawford found the slide on the last bar "too
  unnatural". The leave was ruled again as §1.13, and spread out by §1.14.
- **Gate 1, a first look** (2026-12-27, at `d64962af`): "I'm happy with everything I'm seeing so far". Nothing moved.
  Whether a company leaving together fades or plays out left this work for the Mix stage of
  [plan.md](../todo/plan.md) ("a better place to work on company unison fades than here"); until then it is §1.13's
  seeded coin per bar line. The Mix stage's own line for it is on `docs/mix-unison-fades`, not yet merged.
- **Gate 2, the numbers** (2026-12-27, at `f9695f50`): "I'll accept it." Nothing moved. He then asked for the glow
  (§1.15).
- **Gate 2a, the glow's look** (2026-12-28, at `cca8f112`): "ok i'm giving my visual approval for the current gate."
  Ahead of it he had the glow made larger and darker, its pulse replaced by the note lights (§1.15 step 4), and the
  stop-off and the band spot added (§1.16, §1.17).
- **Checkpoint C** (2026-12-29): the stop-off drawn "near the job", not anywhere in the world (§1.16, Task 33d).
- **Gate 3, his eye** (2026-12-29, at `31a1a58f`): "Gate 3 passed, I'm happy with the look." Two changes were asked for
  and built before the pass: the desk avatar's note cloud in its notes' colours (Task 33f) and four note lights in
  ping-pong (Task 33g). `EDGE_PREFERENCE` stays 0.5. The record does not say which worlds, tempos or screens he watched
  (§5.4 asks for three kinds of world, about 40 and 160 BPM, desktop and a portrait phone).

### 8.2 The constants as shipped

All in `src/constants/index.ts`.

| What | Constants |
|---|---|
| Cover (§1.3) | `COVER_CELL` 4, `COVER_STEP` 8, **`EDGE_PREFERENCE` 0.5** |
| The exit's fade (§1.13) | `EXIT_FADE_ODDS` 0.5, `EXIT_FADE_MIN_STEPS` 8, `EXIT_FADE_RECOVER_SECONDS` 0.5 |
| Going home and power (§1.13) | `GO_HOME_PAUSE_MAX_SECONDS` 2, `POWER_DOWN_SECONDS` 1, `POWER_UP_SECONDS` 1 |
| The spread (§1.14) | `SLIDE_OUT_WAIT_SHARE` 0.5, `SLIDE_OUT_REACH_MAX` 0.6, `LEAVE_OTHER_WAY_ODDS` 0.3, `LEAVE_OTHER_WAY_REACH` 2 |
| The stop-off and the band (§1.16, §1.17) | `SLIDE_OUT_STOP_MARGIN` 100, `SLIDE_OUT_STOP_REACH` 300, `LEAVE_BAND` 200 |
| The glow (§1.15) | `GLOW_BLUR` 4.5, `GLOW_SPREAD` 2.5, `GLOW_OPACITY` 0.64, `GLOW_RECOLOUR_SECONDS` 0.6, `GLOW_FLICKERS` 3, `GLOW_FLICKER_LOW` 0.3, `GLOW_FLICKER_MIN_SECONDS` 0.12 |
| The note lights (§1.15 step 4) | `NOTE_LIGHT_COUNT` 4, `NOTE_LIGHT_SCALE` 2, `NOTE_LIGHT_FLOOR` 0.5, `NOTE_LIGHT_RISE_SECONDS` 0.03, `NOTE_LIGHT_FALL_SECONDS` 0.15, `NOTE_LIGHT_SATURATION` 100, `NOTE_LIGHT_LIGHTNESS` 70 |

Only three moved from the first cuts written above: the glow's blur (3), spread (1.5) and opacity (0.8), tuned by his
eye ahead of Gate 2a. Blur 4.5 with spread 2.5 is the most the gem canvas's sides hold without clipping.

### 8.3 The sim beside the baseline

`npm run sketch:out-of-sight`: 121 placed worlds, ten minutes each. The baseline is `main` with the stations (Task 1).
The shipped rows are Task 33d's, re-run unchanged at Checkpoint C.

| BPM | Baseline: exits, late, wait at the door (median, p90, longest) | Shipped: leaves, silence to hidden (median, p90, longest) | In view at next song | Called back mid-leave | Missed cues | Edge share | Most on one spot |
|---|---|---|---|---|---|---|---|
| 20 | 548, 0, 16.8 / 21.1 / 23.2 s | 694, 8.8 / 15.5 / 26.9 s | 0 | 16 | 0 | 14.7 % | 1 |
| 110 | 2250, 0, 17.7 / 21.2 / 23.5 s | 2380, 7.7 / 13.7 / 26.1 s | 1035 | 927 | 0 | 12.4 % | 1 |
| 200 | 1965, 0, 18.8 / 21.4 / 23.5 s | 2183, 6.5 / 12.4 / 23.9 s | 777 | 676 | 0 | 12.2 % | 1 |

The two sets of seconds count different things: a robot's wait at the station's door before its exit, and a silent
robot's time in view after its music. Late robots are zero by construction (§1.13), so §7.2 Q3's bar no longer
measures anything. The robots in view at the next song are ones that song does not need, silent and on their way out.
Gate 2 read the rows before the stop-off and the band spot (medians 8.3, 7.4 and 6.1 s; longest 21.3, 18.3 and 17.3 s);
the band spot is what lengthened the longest.

### 8.4 Where the build departs from this spec

Changes Crawford ruled are written into §1 where they apply, each with its date: leaving after the music (§1.13, Tasks
24g to 24n), the spread (§1.14, Tasks 24o to 24r), the glow and the note lights (§1.15, Tasks 27a to 27k, 33e and 33g),
the stop-off (§1.16, Tasks 27l to 27n and 33d) and the band spot (§1.17, Tasks 27o to 27q). The deadline that §1.4 and
§1.5 describe was built (Tasks 12 to 17d) and deleted (Task 24n). What follows is not in §1.

**Where the code lives** (§2)
- `src/systems/siteAndSpot.ts` (new) holds the site choice, the spot search and the points a robot swims by
  (`slideRest`, Task 24p; `stopOff`, Task 27l; `bandSpot`, Task 27o), shared by the loop and the sim (Task 25). It was
  split out of `workLoop.ts` as `recallDecision.ts` (Task 24a) and renamed when the deadline went (Task 24n).
- The seeded draws of the leave, the slide out and the exit's fade are all in `stageCues.ts`: `goHomePause`,
  `leavesOtherWay`, `leaveTo`, `slideOutSpread` and the exit's roll (Tasks 24j, 24o, 24r, 27l, 27o). The first sites'
  draw is spawn's, the site choice's is the loop's and the flicker's is `usePowerMotion.ts`'s.
- `workSites.ts` holds `eligibleWorkSites`, `parkOf` and the robot rows, shared with spawn (Tasks 22, 24d).
- `rowCovers` builds both rows' masks at once (Task 7b).

**Leaving and coming back**
- A robot landing Docked keeps its `dockingHoldUntilMeasure` until its Undocking turn; it used to be cleared. The cue
  needs the bar line to time the leave and key its draws (Task 24j1). §3 said the docking machine was untouched.
- The exit is rolled once, on the first tick that sees the last bar. A Solo lifted later in that bar starts no fade
  (Task 24j).
- The stage cues cancel a recorded fade for any soloed robot, whatever its docking. Before, a robot soloed at home after
  an exit that faded played on a bus held at 0. `cancelExitFade` writes no ramp to a target of 0 (`96f3e8d8`,
  outside the plan).
- An Undocking robot adopted dark powers up at once, not timed to end on its entrance (Task 24m).
- A lone spawn's Active robot starts `'waiting'`; only a whole roster is placed at first sites (Task 22).
- A row with no work site takes `LEAVE_BAND` as the bottom of its band (Task 27o).

**The glow and the note lights**
- A power-down flickers the glow at the level it stands at, so a robot already dark is not lit up to flicker (Task
  27b).
- To let the facets darken without a render, a world body draws a flat underlay in the face colour under each bevelled
  part (Task 24h).
- The desk avatar's note cloud wears each note's colour, by the lights' wheel; `noteColor` and its complement
  constants are deleted (Task 33f). §1.15 gives note colours to the lights alone.

**What went besides §1.9's list:** `gemMidLitFace`, whose one caller was a station (found in Task 32,
`b265387b`).

**CLAUDE.md** differs from §1.12's and §1.15's proposals in three places, by his approval: a robot powers down *to* the
battery dim's deepest look and up *from* it; it is "powered up by the entrance"; and the note cloud is named before the
note lights. The ROBOT_DESIGN line also names the glow and the note lights (Task 37).

**Tests.** `svgElementSolid.test.tsx`, not `.ts`, and it tests points, not cells (Task 3). §5.1's leaving cases went
with §1.4; §1.13 to §1.17 have their own.

### 8.5 §5.5, line by line

- [x] **§5.1 green.** The thirteen test files for §5.1 and `siteAndSpot.ts`, run at `b8df9429`: 1,794 passed, 1
  skipped (the report behind `LIFECYCLE_SIM_REPORT`).
- [ ] **§5.2 clean.** Type check and lint are clean with this task. The full suite and the build were last clean at
  Checkpoint C (`3aac32f6`: 407 files, 17,786 passed, 1 skipped, and the known `onTaskUpdate` worker timeout, backlog
  66). Both are run again at the plan's last checkpoint, since code has changed since.
- [x] **§5.3 run and recorded.** The sim: §8.3. In the browser: Crawford's look with `?debug`, all five points passed
  (Checkpoint B2, 2026-12-27, at `00a660a0`), before the stations were deleted and before §1.15 to §1.17.
- [x] **§5.4 passed, its answers recorded.** §8.1.
- [x] **The docs of §1.12 updated, with his approved CLAUDE.md wording.** Tasks 34 to 37.
- [ ] **Roadmap 107 archived with its plan.md line.** After the merge, at his word. Both are marked built.

### 8.6 Found and left as it is

- **Looks with no answer of their own on record,** each waiting on him or taken as covered by Gate 3: a dense world
  without its stations (Task 28), the avatar, a card and a selected robot at rest (Task 30), and the words on a robot's
  screen and a roster tile (Task 33).
- **Not measured:** a trace of a whole group's entrance (the searches alone are timed: worst 69 ms at 4× CPU
  throttle, Task 24b), and the underlays' cost on their own (Task 24h). Every trace was headless desktop Chrome, none
  on a phone.
- **The costs that were measured** at 160 BPM, in a 10 s trace: the glow took about 0.7 s of GPU raster (Gate 2a,
  before Task 27i stopped the flashes redrawing it, so it may cost less now). The first two note lights' style recalc
  fell from 1.42 to 0.42 s (Task 27h) and the GPU's share from 3.39 to about 2.9 s (Task 27i). The third and fourth
  lights take about 0.14 s of the main thread (Gate 3).
- **Note lights often overlap.** At twice the size, 67 % of bodies have at least two note lights whose halos overlap
  (64 to 79 % by body width), and in 5 % two bright cores do; the closest pair found is 2.3 canvas units apart, which
  reads as one light (60,000 seeded bodies, measured at the last checkpoint's review, 2026-12-29). He passed the look
  with it. A least distance in `genLights`, or a smaller `NOTE_LIGHT_SCALE`, would part them.
