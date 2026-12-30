# Implementation Plan: Robots out of sight — the charging stations go; a robot leaves behind cover or by the edge (roadmap 107)

Source spec: [docs/specs/ROBOTS_OUT_OF_SIGHT.md](../specs/ROBOTS_OUT_OF_SIGHT.md) (approved 2026-12-24, its four
questions ruled as recommended, §7.2; the §7.1 defaults stand). Source intent:
[docs/intent/robots-out-of-sight.md](../intent/robots-out-of-sight.md). Roadmap slot:
[107](../todo/roadmap.md#107-robots-out-of-sight-the-charging-stations-go-a-robot-leaves-behind-cover-or-by-the-edge),
ahead of the audio overhaul's Stage 10 in [plan.md](../todo/plan.md).

**Status: shipped and archived, 2026-12-29.** Written and approved by Crawford on 2026-12-24 ("Approved, commit the
plan"); all tasks are built and merged (PRs #719, #720 and #721) and every gate passed. Roadmap
[107](../todo/archive/roadmap-archive.md#107-robots-out-of-sight-the-charging-stations-go-a-robot-leaves-behind-cover-or-by-the-edge)
is archived; what is left stands on its stub.

## Overview

A robot comes and goes out of sight, with no station. 38 tasks in three slices, each ending in Crawford's PR.
**Slice A (cover)** is pure and changes nothing a viewer meets: the `Box` type moves, a walker fills cells from the
renderers' own JSX (`svgElementSolid.ts`), each robot row gets a solid mask (`cover.ts`) and the spot search
(`findHideSpot`). **Slice B (the moves)** is the behaviour: the mechanical renames first (the activity values, the
fade, `stageCues.ts`), then the dock's silence, the last bar's time, leaving (the trip, the slide in, turn-back,
working until it's time), coming back (the slide out, its cue, the missed cue), the world's first bar, adopt and
mount, and the camera. It ends at a first look. **Slice C (what goes)** moves the sim to the new trips and reads its
numbers against `main`'s, then removes the stations from the scene, deletes the station and halo-wave code, changes
the words, stops for Crawford's eye (spec §5.4), and writes the docs.

The spec's four slices (§0) map to three PRs: its slices 2 and 3 (leaving, coming back) share Slice B, because `main`
between them would show a robot slide behind cover and then bloom out of a station.

A task that leaves a function without a caller deletes it in the same commit (the loop's station code goes this way,
task by task, through Slice B). Slice C deletes only whole modules and what the scene draws.

## Architecture Decisions

- **Three PRs, not four.** Above. Inside Slice B the commits between Task 13 and Task 22 are green but mixed on
  screen (a robot hides by the new slide and, until Task 20, comes out by the old arc where it hid). Nobody merges
  there.
- **The renames come first in Slice B and change no behaviour (spec §7.1 A1).** `RobotActivity`'s four values and the
  content option keys that `optionsRecord` keys on them are renamed with the words unchanged; the words change in
  Slice C (Task 33). Two tasks, two values each, so each diff is one find-and-replace pair. They touch about thirty
  files each: over the M file count, kept whole because a type rename cannot land in halves and stay type-clean. No
  logic changes in either.
- **Resolves spec §7.1 A18: `'recalled'` stays in `LifecycleChange` as a no-op.** `robotSystems.ts`'s `beginRecall`
  keeps its seam call, so the docking machine and its tests are untouched (spec §3 "Always"). The loop's handler
  returns at once for it.
- **`findHideSpot`'s arguments (spec §4, pinned).** `findHideSpot(cover: RowCover, box: Box, from: Vec2, taken:
  readonly Box[]): HideSpot`. `box` is the robot's drawn box relative to its position, already at its row's scale:
  `robotBoxAt(gem, bodyScale × rowScale)`, which is the row's scale about the gem canvas centre, since `robotBoxAt`
  scales about that centre. `from` is the robot's position (not its centre); distances are between box centres, which
  is the same number. `taken` is boxes in scene units. `hidden` and `short` are robot positions.
- **The cover's API (pinned).** `cover.ts` exports `RowCover`, `coverFromShapes(shapes, ground)`, `rowCovers(actors,
  ground)` (both rows from one reading of each depth; Task 7b, in place of Task 5's `rowCover(actors, ground, row)`),
  `getRowCover(localeId, row)` (a `WeakMap` on the placed `actors` array, as `getStations` caches today),
  `isAllSolid(cover, box)`, `anySolid(cover, box)`, `HideSpot` and `findHideSpot`. `svgElementSolid.ts`
  exports `svgElementSolid(node): SolidShape[]`, each `{ extent, contains(x, y) }`; the mask samples `contains` at
  cell centres. It reuses `svgElementExtent.ts`'s transform and path readers, which that file exports for it (never a
  copy: spec §3).
- **The cover reads the renderers through `midgroundSilhouettes.ts`.** That module already calls each rooftop and
  scenery renderer with the right context. Task 5 exports those two calls (`rooftopElement(actor)`,
  `sceneryElement(actor)`) and `depthOf`, and `cover.ts` walks the same elements. `midgroundSilhouettes.test.tsx`
  passing unmodified is the parity proof. Task 7a adds `drawnAtDepth(actors, depth)` and `placedWorld(localeId)`, so
  which actors and bridges a depth draws, and a locale's actors and ground, are read in one place by both modules.
- **The loop's new runtime state (pinned, never Zustand).** On `LoopRun`: `cover: Record<RobotLayer, RowCover>`
  (read once at start, as `midground` is), `lastBarAt: Map<string, number>` (the loop's clock), `spots: Map<string,
  { spot: HideSpot; box: Box }>` (held while `'leaving'`, `'hiding'` and `'emerging'`, and a Recalled robot's planned
  spot while it bobs, swims to a job and works it: Task 17; each entry carries the row its spot is in, which a robot
  swimming to a site in the other row is not yet in; the edge is never added),
  `parkTrips: Map<string, { box: Box; seconds: number }>` (keyed `${robotId}:${siteId}`; Task 17; goes with Task 17d).
  Test readers beside `getSiteState`: `getLastBarAt(robotId)`, `getHeldSpot(robotId)`.
- **The slide's key and its "running" read.** One key, `slide-${robotId}`, for the slide in and the slide out, in
  `LOOP_KEY_PREFIXES` and `LEG_KEY_PREFIXES`. `slideRunning(robotId)` (set and `progress() < 1`) replaces
  `arcRunning` for the cue tick.
- **The trip estimates (spec §1.4).** `trip from the park`: `findHideSpot` from the park in the site's row with no
  spots taken, its `short`'s distance over `SWIM_SPEED` (Task 17's filter; since Task 17d the only trip from a park is
  the chosen site's, searched with the spots the others hold). `trip from here`: the same search from the body with the
  spots the others hold, since it is the search `leave` is about to make. Neither includes the slide, which is the
  last bar's.
- **What the trip estimates cost (Checkpoint A's review, 2026-12-24).** One `findHideSpot` takes up to 6 ms on desktop
  (jsdom) in a row with no cover, where a robot in the middle has the edge's bound reach the whole world (about 58,000
  positions); a phone is likely 4 to 5 times slower, so one search per site per decision could pass Tone's 100 ms
  lookahead. `trip from the park` uses no held spots, so it depends only on the world, the site and the robot's box:
  the loop keeps it in `parkTrips`, searched the first time a robot weighs a site and again only when the robot's box
  has moved a mask cell or more on a side from the box it was searched for (a body-scale edit, or a swell on attack:
  Task 17a), and only for a site whose swim and job already fit (Task 17). `trip from here`
  moves with the robot and the held spots, so it is searched at each decision, once: when the decision is to leave
  now, `leave` takes that search's spot and does not search again (Task 16). **Superseded by Task 17d (ruled
  2026-12-25):** the cache's first decision still searched every fitting site, a mean of 113 ms at 4× CPU throttle
  (Task 17c), so the search is lazy: only the site `chooseNextSite` picks is searched, a miss is dropped and the choice
  made again, and `parkTrips` goes.
- **The first sites at spawn read the same site list as the loop.** `eligibleSites` moves out of `workLoop.ts` to
  `workSites.ts` as `eligibleWorkSites(actors, { backHosts })` (pure over the actors; `workSites.ts` already imports
  `jobHosts.ts`), so `spawnSystem.ts` does not import the loop.
- **A lone spawn's activity.** `spawnRobot`'s default becomes Active → `'waiting'`, Docked → `'offstage'`;
  `placeRosterAtStart` overwrites both for the roster. `'waiting'` holds no site, and `adopt` decides from there.
- **The sim's numbers are read before anything is deleted (fail fast).** Spec §7.1 A5 (no slack in the fit) is the
  design's open risk. The sim moves to the new trips at the start of Slice C and stops at Gate 2; a slack, if the
  numbers ask for one, is "ask first" (spec §3) and a new task.
- **Tests.** Every behaviour task is RED first. The renames, the deletions, the words, the harness run and the docs
  have no new test (CLAUDE.md, "No RED test for a task with no behaviour"); existing tests that pin a renamed name or
  a changed word are updated in the same commit. No file-text test anywhere.

## Dependency Graph

```
Task 1 (baseline run, docs branch)

Slice A  Task 2 (Box) ─┐
         Task 3 (svgElementSolid) ─ Task 4 (mask) ─ Task 5 (a world's rows) ─ Task 6 (nearest cover) ─ Task 7 (findHideSpot)
                                                                                                          │
Slice B  Tasks 8, 9 (activity renames) ─ Task 10 (fade renames, stageCues)                                │
              │                              │                                                            │
         Task 11 (dock silence)         Task 12 (lastBarIn) ─ Task 15a (a tick earlier, ruled 2026-12-24)  │
              │                                                           │                               │
              │            Task 13 (leave) ◄──────────────────────────────┼───────────────────────────────┘
              │                 │                                         │
              │            Task 14 (hideOnBar) ─ Task 15 (turn-back)      │
              │                 │                                         │
              │            Task 16 (bob to the slack, late) ◄─────────────┘
              │                 │
              │            Task 17 (a job that fits)
              │                 │
              └──────────► Task 18 (emergeOnBar) ─ Task 19 (no ready site) ─ Task 20 (the cue) ─ Task 21 (missed cue)
                                                                                   │
                           Task 22 (placeRosterAtStart) ─ Task 23 (adopt and mount) ┘
                           Task 24 (camera, needs 8 + 9 only)
                                │
                           GATE 1 (first look) ─ PR

Slice C  Task 25 (sim: leaving) ─ Task 26 (sim: coming back, the result) ─ Task 27 (harness + run) ─ GATE 2 (numbers)
              │
         Task 27a (the glow drawn) ─ Task 27b (the flicker) ─ Task 27c (the pulse) ─ Task 27d (the note lights)
              ─ GATE 2a (the glow's look)   (§1.15)
              │
         Task 28 (scene) ─ Task 29 (stations deleted) ─ Task 30 (halo waves deleted) ─ Task 31 (perf scripts)
              │
         Task 32 (lone-spawn + comments sweep) ─ Task 33 (words) ─ GATE 3 (his eye, §5.4)
              │
         Tasks 34–37 (docs, CLAUDE.md) ─ Task 38 (As built, roadmap) ─ PR
```

## Task List

Every task names its **Proof**. Each RED-test task lists the **Mutants** that must fail a test once it is green. The
checks at every task: its Verification command, then `npm run build:types` and `npm run lint` clean. The full suite
(`npm test`) and `npm run build` run at each checkpoint.

### Phase 0: The baseline (on `docs/archive-106`, before any code)

- [x] **Task 1: the baseline — `main`'s door report at 20, 110 and 200 BPM**

  **Description:** Run `npm run sketch:songs` on today's code (the docs branch carries `main`'s source) and copy
  `formatDoorReport`'s table (member exits, late members and share, the door wait's median, p90 and longest,
  turn-backs, charging while visible) into a **Results: baseline** section at the foot of this file. This is the
  number Gate 2 reads the new sim against (spec §5.3, §7.2 Q3). No code.

  **Proof:** Read — the table in this file matches the run's output (`scripts/sketch/out/song-run.md`).

  **Acceptance criteria:**
  - [x] The three tempo rows are in Results, with the date and the commit they were run on (spec §5.3).

  **Verification:** `npm run sketch:songs` completes; the rows are copied.

  **Dependencies:** None.

  **Files:** `docs/tasks/ROBOTS_OUT_OF_SIGHT.md`

  **Estimated scope:** XS

  **Done (2026-12-24), on `docs/archive-106`:** `npm run sketch:songs` run once at 27a54fdb (2 harness files, both
  passed, 32 s); its source is `main`'s at de4ee2bf. The door report's three rows are in "Results: baseline": no late
  members, no turn-backs, nothing charging in view, at every tempo; the door wait's median 16.8 s to 18.8 s and its
  longest 23.5 s. Gate 2 reads the new sim's late members against these zeros.

---

## Slice A: Cover (`feature/robots-out-of-sight-cover`, from `main` once the spec and this plan merge)

### Phase 1: The solid shape

- [x] **Task 2: `src/types/Box.ts` — `Box` moves out of `stations.ts`**

  **Description:** `Box` (`x0`, `y0`, `x1`, `y1`) moves to `src/types/Box.ts`. `stations.ts` imports it from there
  and stops exporting it; `layerSwitch.ts`, `layerSwitch.test.ts`, `midgroundSilhouettes.ts`,
  `midgroundSilhouettes.test.tsx` and `workLoop.ts` import it from the new file (spec §1.9).

  **Proof:** Read — a type-only move; `npm run build:types` is the check. No test file.

  **Acceptance criteria:**
  - [x] No file imports `Box` from `stations.ts` (spec §1.9, §2).
  - [x] Every existing test passes unmodified but for the two import lines.

  **Verification:** `npm run build:types`; `npx vitest run src/animation/layerSwitch.test.ts
  src/systems/midgroundSilhouettes.test.tsx`.

  **Dependencies:** None.

  **Files:** `src/types/Box.ts` (new), `src/systems/stations.ts`, `src/animation/layerSwitch.ts`,
  `src/animation/layerSwitch.test.ts`, `src/systems/midgroundSilhouettes.ts`,
  `src/systems/midgroundSilhouettes.test.tsx`, `src/systems/workLoop.ts`

  **Estimated scope:** S (seven import lines and one type)

  **Done (2026-12-24), on `feature/robots-out-of-sight-cover` (from `main` at f73cf205):** `Box` lives in
  `src/types/Box.ts`; `stations.ts` imports it from there and no longer exports it. One file more than the Files line:
  `stations.test.ts` imported `Box` from `./stations` too, so its import moves (a third test import line; without it
  `build:types` fails; the file goes in Task 29). `build:types` and lint clean; `layerSwitch`, `midgroundSilhouettes`
  and `stations` tests pass (3 files, 98 tests). Reviewer: APPROVE, the one nit is this Files-line gap.

- [x] **Task 3: `svgElementSolid.ts` — the solid shapes of a renderer's JSX**

  **Description:** `svgElementSolid(node: ReactNode): SolidShape[]`, beside `svgElementExtent`. It expands the same
  element tree and returns, for each opaque filled shape, its `extent` and a `contains(x, y)` test: rect, circle,
  ellipse, polygon, and M/L/A/Z paths, through `rotate` groups. It skips `SILHOUETTE_DECORATION`, `defs`, an element
  with no fill or `fill="none"`, and one with `opacity` or `fill-opacity` under 1 (its own or an ancestor group's).
  A stroke adds nothing. It throws on what `svgElementExtent` throws on. `svgElementExtent.ts` exports the transform
  and path readers this needs; its own behaviour is unchanged. No caller yet.

  **Proof:** RED test — `src/utils/svgElementSolid.test.tsx`: each shape kind contains exactly the points inside it
  (a point in a polygon's bounding box but outside the polygon is not contained); the skipped kinds return nothing;
  an unsupported transform throws.

  **Acceptance criteria:**
  - [x] A rect, a circle, an ellipse, a polygon, a rotated group's rect and an M/L/A/Z path each contain the points
        inside the drawn shape and no others (spec §1.3, §5.1).
  - [x] `fill="none"`, no fill, `opacity < 1`, `fill-opacity < 1`, a `SILHOUETTE_DECORATION` element and `defs`
        yield no shape (spec §1.3 "Not solid", §7.1 A12).
  - [x] An unsupported transform or path command throws.
  - [x] `svgElementExtent.test.tsx` passes unmodified.

  **Mutants:** bounding box in place of shape (`contains` true anywhere in the extent); a stroke-only element
  counted; an ancestor group's `opacity` ignored; the rotation dropped.

  **Verification:** `npx vitest run src/utils/svgElementSolid.test.tsx src/utils/svgElementExtent.test.tsx`

  **Dependencies:** None.

  **Files:** `src/utils/svgElementSolid.ts` (new), `src/utils/svgElementSolid.test.tsx` (new),
  `src/utils/svgElementExtent.ts` (exports only)

  **Estimated scope:** M

  **Done (2026-12-24), on `feature/robots-out-of-sight-cover`:** `svgElementSolid` walks the same tree as
  `svgElementExtent` and returns each opaque filled shape's extent (from the shared `shapeExtent`, so it throws exactly
  where the extent does, even on an element that would not be solid) and a `contains` test, read in the shape's own
  coordinates through the inverse of its rotations; polygons and paths by the nonzero winding rule, an arc cut into
  half-degree chords. A fill is inherited from a group as SVG does; a line has no inside; a shape of no size draws
  nothing. One change beyond exports in `svgElementExtent.ts`: `arcPoints` splits into `arcCentre` (the F.6.5
  conversion, exported) and `arcPoints`, so the arc maths is not copied; the path token pattern becomes the exported
  `PATH_TOKEN`. Behaviour unchanged: `svgElementExtent.test.tsx` passes unmodified. The test also runs every rooftop
  greeble and scenery family (8 seeds each): none throws, each yields solids, each inside its measured box. All four
  mutants caught. 74 tests pass in the two files; lint and `build:types` clean. Reviewer: APPROVE, four nits (the
  `arcCentre` split above; the shared readers' error prefix reads "svgElementExtent:"; spec §5.1 names
  `svgElementSolid.test.ts` and cells where the task, rightly, names `.tsx` and points; the renderer runs are smoke
  checks, real worlds come in Task 5).

- [x] **Task 4: `cover.ts` — the mask and its summed-area table**

  **Description:** `COVER_CELL` (4) in `src/constants/index.ts`. `coverFromShapes(shapes: readonly SolidShape[],
  groundY?: (x: number) => number): RowCover` builds a mask of the world at `COVER_CELL` units a cell (480 × 270): a
  cell is solid when its centre is inside any shape, or at or under `groundY` at its x when one is given. `RowCover`
  holds the summed-area table. `isAllSolid(cover, box)` and `anySolid(cover, box)` answer in four reads each, for a
  box in scene units; a box partly outside the world is not all solid. No caller yet.

  **Proof:** RED test — `src/systems/cover.test.ts`: on hand-built shapes, a box inside a solid rect is all solid, a
  box crossing its edge is not, a box touching only air has no solid cell; the ground makes every cell under it
  solid; a box outside the world is not all solid.

  **Acceptance criteria:**
  - [x] A cell is solid exactly when its centre is inside a shape or under the ground (spec §1.3, §7.1 A12).
  - [x] `isAllSolid` and `anySolid` agree with a cell-by-cell count on random boxes over a hand-built mask.
  - [x] A box that leaves the world is never all solid (spec §1.3 "a box must lie inside the world").

  **Mutants:** `isAllSolid` true when any cell is solid; the cell's corner sampled in place of its centre; an
  off-by-one in the table's reads (the box's last row or column left out).

  **Verification:** `npx vitest run src/systems/cover.test.ts`

  **Dependencies:** Task 2, Task 3.

  **Files:** `src/systems/cover.ts` (new), `src/systems/cover.test.ts` (new), `src/constants/index.ts`

  **Estimated scope:** S

  **Done (2026-12-24), on `feature/robots-out-of-sight-cover`:** `coverFromShapes` tests each cell centre against a
  shape's `contains` only within the cells its extent reaches, then marks every centre at or under `groundY`; the
  summed-area table is an `Int32Array` of 481 × 271. A box's cells are those it overlaps (far edges exclusive, so a box
  ending on a cell line stops short of the next cell); `isAllSolid` is false for a box that leaves the world or covers
  no cell, and `anySolid` counts only the part inside the world. `RowCover` holds `cols`, `rows` and `table`; it is
  runtime-only, never state. The test checks 600 seeded random boxes against a cell-by-cell count of the rule, and pins
  a centre exactly on the ground line as under it. All three mutants caught (the off-by-one both in the table's reads
  and in the box's cell span). 15 tests pass; lint and `build:types` clean. Reviewer: APPROVE twice. First nit: the
  test's own count called a box of no cells all solid, so the test now matches the code and pins that case. Second
  nit: `COVER_CELL` must divide the world's size, now said on the constant.

- [x] **Task 5: `cover.ts`, `midgroundSilhouettes.ts` — a world's two rows**

  **Description:** `rowCover(actors, ground, row)`: the front row (`'foreground'`) is the foreground actors and the
  foreground pipe bridges; the back row (`'background'`) adds the midground actors, the midground bridges and the
  ground line (spec §1.3's table, `OceanScene.tsx`'s order). A factory body is its `factoryGeometry(actor).box` as a
  solid rect; its rooftop greeble and every scenery family come from the renderer's own JSX through
  `svgElementSolid`; bridges are `pipeBridgeLayout`'s bar and post rects; the ground is `groundYAt` over
  `getTerrainProfile`'s steps. `midgroundSilhouettes.ts` exports `rooftopElement(actor)`, `sceneryElement(actor)` and
  `depthOf`, and uses them itself. `getRowCover(localeId, row)` caches both rows per placed `actors` array. No
  caller yet.

  **Proof:** RED test — `src/systems/cover.test.ts`, on the 121-seed grid as `midgroundSilhouettes.test.tsx` runs
  it: in the back row every cell whose centre is under the ground line is solid, and the same cell is not solid in
  the front row unless a foreground actor covers it; a factory body's box is all solid in the row it stands in front
  of; a crane-family scenery's box is not all solid; a midground actor is solid in the back row and not in the front.

  **Acceptance criteria:**
  - [x] Each row's mask holds exactly what `OceanScene` draws in front of that row (spec §1.3).
  - [x] No family throws over the 121-seed grid, at either depth.
  - [x] `getRowCover` returns the same object for the same placed world, and a new one after the actors change.
  - [x] `midgroundSilhouettes.test.tsx` passes unmodified (the exports are a refactor).

  **Mutants:** the midground counted for the front row; the ground left out of the back row; a scenery's bounding
  box used for its shape (the crane's box all solid); the cache keyed on the locale id (a re-placed world keeps the
  old mask).

  **Verification:** `npx vitest run src/systems/cover.test.ts src/systems/midgroundSilhouettes.test.tsx`

  **Dependencies:** Task 4.

  **Files:** `src/systems/cover.ts`, `src/systems/cover.test.ts`, `src/systems/midgroundSilhouettes.ts`

  **Estimated scope:** M

  **Done (2026-12-24), on `feature/robots-out-of-sight-cover`:** `rowCover(actors, ground, row)` takes `row` as
  `CoverRow` (`NonNullable<Robot['layer']>`). A factory body is its `factoryGeometry` box as a solid rect, inside on its
  edges as `svgElementSolid` reads a `<rect>`; its greeble's solids are moved into the body's frame; a bridge is its bar
  and post rects with no hairline, since a stroke is air. The back row reads the ground through `groundYAt`.
  `getRowCover` keeps each row in a `WeakMap` on `locale.actors`, built on first ask; an unknown locale gets a shared
  mask with nothing solid. `midgroundSilhouettes.ts` now exports `depthOf`, `rooftopElement` (null for none or a
  derelict antenna) and `sceneryElement`, and its own boxes read through them; `midgroundSilhouettes.test.tsx` passes
  unmodified. One file beyond the Files line: `terrainProfile.ts`'s `yAt` and `groundYAt` now take `readonly Step[]`
  (type only, for `rowCover`'s readonly `ground`). On the 121-seed grid the test checks each half of the task: every
  cell under the ground is in the back row, and the top one is not in the front row unless a foreground box holds it;
  factory bodies are all solid where drawn. A midground factory or midground scenery is not in the front row, and a
  background factory is in neither. A crane is not all solid, unless the other foreground boxes cover it whole: one
  stands behind two foreground factories. Each scenery actor's and greeble's shapes and each bridge fill their cells.
  All four named mutants caught, and the reviewer's five more (scenery left out, the greeble left out or left
  unshifted, the bridges dropped, background actors in the front row). The grid's hook and its three slowest tests (up
  to 3.5 s alone) have a 60 s timeout for the full run. 25 tests in `cover.test.ts`, 56 in the two files; lint and
  `build:types` clean. Reviewer: first CHANGES NEEDED, because nothing proved scenery, greebles or bridges reach the
  mask; the positive checks above were added. Second: APPROVE, nits: the `terrainProfile.ts` line above; the hook's
  time (the timeouts above); `CoverRow` repeats `workLoop.ts`'s local `RobotLayer`, so Task 13 should use one; the
  test's `movedSolid` copies `shiftedSolid`.

### Phase 2: The spot search

- [x] **Task 6: `cover.ts` — the nearest cover**

  **Description:** `COVER_STEP` (8) in constants. `nearestCover(cover, box, from, taken, maxDistance)`: the nearest
  position at which `box` is all solid and overlaps no box in `taken`, searched on a `COVER_STEP` grid in rings
  outward from `from`, stopping at the first ring past the nearest hit or at `maxDistance`. Returns the position and
  its distance, or null. Exported for its test and for Task 7.

  **Proof:** RED test — `src/systems/cover.test.ts`, on a hand-built mask with two solid blocks: the nearer block's
  position is returned; with the nearer in `taken` the farther is; a hit in a later ring that is nearer than the
  first ring's hit wins (a diagonal first hit against a straight one); nothing inside `maxDistance` returns null.

  **Acceptance criteria:**
  - [x] The result is the nearest all-solid position clear of `taken` (spec §1.3 step 1).
  - [x] The search never reads past `maxDistance` (spec §1.3 step 3's bound).
  - [x] Null when there is no cover.

  **Mutants:** `taken` ignored; the ring search stopping at the first hit; the first ring's hit returned when a
  nearer one lies in the next; `maxDistance` ignored.

  **Verification:** `npx vitest run src/systems/cover.test.ts`

  **Dependencies:** Task 4.

  **Files:** `src/systems/cover.ts`, `src/systems/cover.test.ts`, `src/constants/index.ts`

  **Estimated scope:** S

  **Done (2026-12-24), on `feature/robots-out-of-sight-cover`:** `COVER_STEP` (8) in constants. `nearestCover` returns
  a `CoverHit` (`{ position, distance }`) or null. Rings are squares on the `COVER_STEP` grid about `from`; a ring's
  corners lie √2 times farther than its sides, so the search goes on until a ring starts past the nearest hit, and
  keeps the nearest in each ring (equal distances keep the first found). The rings stop at `maxDistance` and at the
  last ring with a box inside the world, so `Infinity` ends; each candidate past `maxDistance` is skipped before the
  mask is read. A taken box blocks a candidate only when the two share area; touching is clear. On hand-built masks
  the test checks: the nearer block; the farther block with the nearer taken; a part-taken block's first clear
  position; a touching taken box; a straight hit in ring 6 over a diagonal one in ring 5; a hit at exactly
  `maxDistance` and none past it, including a ring's corner past the bound; null with no cover at a bound and at
  `Infinity`; `from` itself when it stands in cover; no box past the world's edge. All four named mutants caught, and
  a fifth (only the ring bound kept, the per-candidate check dropped). 34 tests in `cover.test.ts`; lint and
  `build:types` clean. Reviewer: first APPROVE, nit: the `COVER_STEP` comment claimed too much for a fractional box
  (reworded). Second: APPROVE, nits left: the tie order is not tested (the spec sets none) and a `from` outside the
  world is not tested (no caller has one).

- [x] **Task 7: `cover.ts` — `findHideSpot`: the edge, the choice, just short**

  **Description:** `EDGE_PREFERENCE` (0.5) in constants. `findHideSpot(cover, box, from, taken): HideSpot` (the
  Architecture Decisions' signature). The edge: the nearer of left and right, `hidden` the box wholly past it at the
  robot's own height, its distance that horizontal run. The choice: the edge with no cover, or when the edge's
  distance is under `EDGE_PREFERENCE` times the cover's; `nearestCover` is bounded by the edge's distance over
  `EDGE_PREFERENCE`. `short`: the first position on the line from `hidden` toward `from` at which the box overlaps
  no solid cell (stepped at `COVER_CELL`); for the edge, the box just inside it; `from` if the line reaches it first.

  **Proof:** RED test — `src/systems/cover.test.ts`: no cover gives the edge; the edge wins at a distance just under
  half the cover's and loses at exactly half and over; `hidden` is all solid and `short` has no solid cell; `short`
  falls back to `from` for a robot standing in front of solid; the edge's `hidden` is wholly outside `0..WORLD_WIDTH`
  at the same y, and its `short` wholly inside; the nearer edge is chosen.

  **Acceptance criteria:**
  - [x] The edge's rule in either row (spec §1.3 steps 2 and 3; §7.2 Q2).
  - [x] `short` fully in view, `hidden` fully hidden (spec §1.3 step 4).
  - [x] Pure: two calls are deep-equal; nothing is read but the arguments and constants.

  **Mutants:** the ratio inverted (the edge when over twice as far); the edge chosen at exactly the ratio; the far
  edge chosen; `short` set to `hidden`; the edge's `hidden` left half in view.

  **Verification:** `npx vitest run src/systems/cover.test.ts`

  **Dependencies:** Task 5, Task 6.

  **Files:** `src/systems/cover.ts`, `src/systems/cover.test.ts`, `src/constants/index.ts`

  **Estimated scope:** M

  **Done (2026-12-24), on `feature/robots-out-of-sight-cover`:** `EDGE_PREFERENCE` (0.5) in constants. `HideSpot` and
  `findHideSpot` in `cover.ts`, as the spec's §4 sketch has them. The edge (`nearestEdge`): the nearer of left and
  right, the left on a tie; `hidden` the box's near side on the edge at `from.y`, its distance the horizontal run;
  `short` the box's far side on the edge, or `from` when `from` lies between the two. The cover's `short` (`shortOf`)
  steps back from `hidden` toward `from` a `COVER_CELL` at a time to the first position whose box touches no solid
  cell, else `from`. The bound alone keeps out cover the edge beats, so the comparison only guards against rounding
  if the constant is tuned (a comment says so). The test uses a box lopsided about its position, so a mix-up of its
  sides shows. It checks: the left edge with no cover, and the right edge nearer the right; either side of the
  middle; the same rule with and without ground, with ground as cover just above it; `short` at `from` for a robot
  partly past the edge; a box held at the edge leaves it the spot; the edge when the only cover is taken; the edge
  just under the ratio, cover at exactly and over it, and cover nearer than the edge; `short` exact on a straight
  run, on the line and the first clear cell back on a diagonal, and `from` for a robot in front of solid or already
  in cover; purity with frozen arguments. All five named mutants caught. 50 tests in `cover.test.ts`; lint and
  `build:types` clean. Reviewer: both runs APPROVE. Nits: the "just under" test passes through the search bound (now
  in its title); the edge's `short` is never checked against solid, as spec §1.3 step 4 defines it, so a foreground
  shape at x 0 can cover it (Crawford's ruling, 2026-12-24: leave it as written, since the robot is not seen as it
  goes); a `from` wholly past the edge is unhandled (no caller has one).

### Phase 2a: The review's follow-ups (Checkpoint A's review of Tasks 2 to 7, 2026-12-24: APPROVE)

The review's first Consider, the search's cost, is written into Tasks 16 and 17 (the park-trip cache, one search per
decision) and the Architecture Decisions. The other two Considers and three of its nits are below. Two nits stay as
they are: `cover.test.ts`'s own `depthOf`, since every test file keeps its own as a check independent of the code
(`midgroundSilhouettes.test.tsx` and `workSites.test.ts` do the same), and `movedSolid` (Task 5's Done note).

- [x] **Task 7a: `midgroundSilhouettes.ts`, `cover.ts` — one reading of what a depth draws**

  **Description:** `cover.ts`'s `depthSolids` and `midgroundSilhouettes()` each filter the actors to a depth and lay
  out its pipe bridges, and `getRowCover` and `getMidgroundSilhouettes` each look up a locale's actors and ground. A
  change to OceanScene's depths would have to be made in both. `midgroundSilhouettes.ts` exports
  `drawnAtDepth(actors, depth)` (`{ actors, bridges }`: the actors OceanScene draws at that depth, and its bridges'
  bar and post rects in one list) and `placedWorld(localeId)` (`{ actors, ground }`, null for an unknown locale), and
  both modules read through them. No behaviour changes.

  **Proof:** Read — a refactor; `cover.test.ts` and `midgroundSilhouettes.test.tsx` pass unmodified. No new test.

  **Acceptance criteria:**
  - [x] Neither module's other functions filter by depth, call `pipeBridgeLayout` or look up a locale's ground.
  - [x] `cover.test.ts`, `midgroundSilhouettes.test.tsx` and the loop's tests pass unmodified.

  **Verification:** `npx vitest run src/systems/cover.test.ts src/systems/midgroundSilhouettes.test.tsx
  src/systems/workLoop.test.ts src/systems/workLoop.integration.test.ts`

  **Dependencies:** Task 7.

  **Files:** `src/systems/midgroundSilhouettes.ts`, `src/systems/cover.ts`

  **Estimated scope:** S

  **Done (2026-12-24), on `feature/robots-out-of-sight-cover`:** `drawnAtDepth` and `placedWorld` are exported from
  `midgroundSilhouettes.ts`. `midgroundSilhouettes()`, `getMidgroundSilhouettes`, `cover.ts`'s `depthSolids` and
  `getRowCover` read through them, and `cover.ts` no longer imports `pipeBridgeLayout`, the locale store, the noise
  maps or `getTerrainProfile`. The bridges keep their order (each bridge's bar, then its post). `getRowCover` now
  looks the ground up on a cache hit too: `getTerrainProfile` is cached per locale, so that is two map reads. No test
  changed: the four files named, plus `layerSwitch.test.ts` and `stations.test.ts` (the module's other importers), 6
  files and 333 tests, pass; `build:types` and lint clean.

- [x] **Task 7b: `cover.ts` — both rows built at once**

  **Description:** The back row's mask holds everything the front row's does, yet `rowCover(…, 'background')` walks
  the foreground's renderers again after `rowCover(…, 'foreground')` has. `rowCovers(actors, ground):
  Record<CoverRow, RowCover>` replaces `rowCover`: it reads each depth's solid shapes once and builds both masks from
  them. `getRowCover` builds both on first ask and caches the pair (the loop reads both at start: Task 13).
  `rowCover`, whose only caller is its test, goes. No mask changes.

  **Proof:** Read and a timing — `cover.test.ts` passes with only its build call changed (one `rowCovers` for two
  `rowCover`s), so the masks are Task 5's; the two-row build is timed before and after on the first 30 grid worlds
  and the numbers written in the Done note. No new test.

  **Acceptance criteria:**
  - [x] A world's renderers are walked once for both rows.
  - [x] `cover.test.ts` passes, its only change the build call.

  **Verification:** `npx vitest run src/systems/cover.test.ts`

  **Dependencies:** Task 7a.

  **Files:** `src/systems/cover.ts`, `src/systems/cover.test.ts`

  **Estimated scope:** S

  **Done (2026-12-24), on `feature/robots-out-of-sight-cover`:** `rowCovers(actors, ground)` builds both masks from
  one reading of the foreground and one of the midground; `getRowCover` builds the pair on the first ask for either
  row and caches it per `actors` array, and `rowCover` is gone. `cover.test.ts` changes only its build call, its
  import and its describe title (`rowCovers`); its 50 tests pass. The build, timed on the first 30 grid worlds from a
  scratch test outside the repo (desktop, jsdom, after a warm-up, three passes): before, a mean of 7.7 to 12.3 ms a
  world (worst 12.5 to 21.8 ms); after, 6.3 to 10.5 ms (worst 9.1 to 21.3 ms), about a sixth less once warm. The
  review's 33.8 ms was a cold first build. The back row still fills the foreground's cells again from its shapes;
  starting it from the front row's mask would save more, at the cost of a second build path, and was not done. Task
  25's line now names `rowCovers`. `build:types` and lint clean.

- [x] **Task 7c: `cover.ts`, `midgroundSilhouettes.ts`, `cover.test.ts` — the review's nits**

  **Description:** Three small fixes. `cover.ts` gains the file header its neighbours have (roadmap 107, spec §1.3,
  what it holds). A factory's geometry is derived once per actor: `rooftopElement(actor, geometry)` takes the
  caller's `factoryGeometry` result (`factorySilhouettes` and `cover.ts`'s `actorSolids` already hold it). The purity
  test checks the table is unchanged without a deep `toEqual` over its 130,000 entries, which took 380 to 840 ms.

  **Proof:** Read — no behaviour; the tests pass. No new test.

  **Acceptance criteria:**
  - [x] `factoryGeometry` runs once per factory in `actorSilhouettes` and in the cover's build.
  - [x] `cover.test.ts` and `midgroundSilhouettes.test.tsx` pass.

  **Verification:** `npx vitest run src/systems/cover.test.ts src/systems/midgroundSilhouettes.test.tsx`

  **Dependencies:** Task 7b.

  **Files:** `src/systems/cover.ts`, `src/systems/midgroundSilhouettes.ts`, `src/systems/cover.test.ts`

  **Estimated scope:** XS

  **Done (2026-12-24), on `feature/robots-out-of-sight-cover`:** `cover.ts` opens with a header naming roadmap 107,
  spec §1.3, what the module holds and that its masks are runtime only. `rooftopElement(actor, geometry)` takes the
  caller's `FactoryGeometry` as a required argument, so `factorySilhouettes`, `actorSolids` and the greeble test each
  derive it once. The purity test compares the table entry by entry: 2 ms, from 380 to 840 ms. The tests of 7a's six
  files, 333 tests, pass; `build:types` and lint clean.

### Checkpoint A: cover — STOP, his PR
- [x] `npm run build:types`, `npm run lint`, `npm test`, `npm run build` clean. **Done (2026-12-24), at
      `7dbaafda`:** `build:types` clean; lint 0 errors, 4 warnings, all `react-refresh/only-export-components` in
      `Scenery.tsx` and `gemShape.tsx`, which this branch does not touch; `build` clean (the standing chunk-size
      note). `npm test`: 412 files, 17,719 passed, 1 skipped, 0 failed, in 322 s; exit 1 from one unhandled error,
      the known `onTaskUpdate` worker timeout (backlog 66), the same in a JSON-reporter run and a default-reporter
      run.
- [x] `cover.ts` and `svgElementSolid.ts` have no caller outside their tests; nothing a viewer meets has changed.
      **Done:** `cover.ts` is imported only by `cover.test.ts`; `svgElementSolid.ts` only by its test and
      `cover.ts`. The branch's other changes are Task 2's `Box` move and Tasks 3, 7a and 7c's refactors of
      `svgElementExtent.ts` and `midgroundSilhouettes.ts`, whose tests pass unmodified.
- [x] The time to build one world's two rows and to run one search on a dense world, measured once in the test run
      and written here (the loop will build at start and search at every Recalled decision: see Risks). Measured
      after Task 7b, which changes the build. **Done:** from a scratch test outside the commit (desktop, jsdom, run
      alone; the 121 grid worlds, 13 of them dense). The two-row build: a world's first build a mean of 7.2 ms,
      worst 19.7 ms (the very first, with the code cold, 25.1 ms); warm, a mean of 5.9 ms over all worlds and
      8.0 ms over the dense ones, worst 10.6 ms. One `findHideSpot`, a gem robot from nine starting points a world
      (a quarter, half and three quarters across, a fifth, two fifths and three fifths down) with nothing held:
      on the dense worlds a mean of 1.3 ms in the front row and 1.0 ms in the back, worst 3.8 ms; over all
      worlds a mean of 2.2 ms front and 1.3 ms back, worst 6.6 ms; from the middle of a row with no cover, 5.3 ms
      (worst 5.8 ms). A phone at 4 to 5 times slower puts the worst build near 50 ms and the worst search near
      30 ms: one search per decision fits Tone's 100 ms lookahead, a search per site per decision would not
      (the park-trip cache, Tasks 16 and 17).
- [x] `/checkpoint-review` of Tasks 2 to 7 in a fresh session. **Done (2026-12-24):** APPROVE, nothing required.
      Its first Consider is written into Tasks 16 and 17; the rest are Tasks 7a to 7c. Its figures, from a scratch
      test outside the repo (desktop, jsdom, the first 30 grid worlds): a two-row build up to 33.8 ms; one search up
      to 5.9 ms in a row with no cover, and up to 4.6 ms in a real front row.
- [x] Crawford opens and merges the PR. **Done:** merged as #719 (`9f6d12fa`).

---

## Slice B: The moves (`feature/robots-out-of-sight`)

### Phase 3: The renames (no behaviour)

- [x] **Task 8: `Robot.ts` and its readers — `'charging'` → `'offstage'`, `'exiting'` → `'emerging'`**

  **Description:** The two `RobotActivity` values are renamed everywhere they are written or read (spec §7.1 A1):
  `src/types/Robot.ts`, `workLoop.ts`, `spawnSystem.ts`, `siteChoice.ts` (`HOLDING_ACTIVITIES`),
  `robotAudibility.ts`, `audioBudgetSystem.ts`, `lifecycleSim.ts`, `boardWorld.ts`, `stationOccupancy.ts`,
  `AudioEngine.ts`'s comments, `Robot.tsx`'s comment, and the option keys of `probe.status.activity` in
  `src/content/copy/probe.ts` (the words stay "Charging" and "Exiting" until Task 33). Every test fixture that
  names either value follows. No logic changes.

  **Proof:** Read — a rename; `npm run build:types` finds every reader (`ACTIVITY_LABELS` is a `Record<RobotActivity,
  …>`), and the suite passes with only the two names changed in its fixtures. No new test.

  **Acceptance criteria:**
  - [x] Neither old value is left in `src/` as an activity (spec §7.1 A1).
  - [x] No test's expectation changes other than the value's name.

  **Verification:** `npm run build:types`; `npm test` (the rename reaches about thirty files).

  **Dependencies:** Checkpoint A merged.

  **Files:** `src/types/Robot.ts`, `src/content/copy/probe.ts`, the readers named above, and the test files that
  name the values (`src/systems/*.test.ts`, `src/engine/*.test.ts`, `src/board/boardWorld.test.ts`,
  `src/components/**/*.test.tsx`, `src/data/robotSelectionConfig.test.ts`, `src/stores/localeStore.test.ts`,
  `src/utils/robotAudibility.test.ts`)

  **Estimated scope:** M (mechanical; many files, one change in kind: see Architecture Decisions)

  **Done (2026-12-24), on `feature/robots-out-of-sight` (from `main` at `9f6d12fa`):** 38 files, every quoted
  `'charging'` and `'exiting'` that names an activity, the two `probe.status.activity` option keys (words unchanged),
  the board's report strings that print the value (`docked/offstage`, `recalled/emerging`), and the comments that
  list the values by name. Left: `robotSystems.test.ts`'s robot id `'exiting'`, test titles in prose, and names such as
  `chargingWhileVisible` (Task 32). The reach was wider than the Files line: `hudLines.test.ts` and
  `useRobotMeta.test.ts` are `.test.ts`, and `stationFadeSystem.ts` had comments; Task 9 meets the same files.
  `boardWorld.ts` holds neither value. `build:types` clean; lint 0 errors, the 4 standing warnings; `npm test` 412
  files, 17,717 passed, 1 skipped, and 2 failed in `boardWorld.test.ts`, whose expected strings printed the old value
  without quotes. Both strings were renamed and the file passes (36); exit 1 is the known `onTaskUpdate` timeout
  (backlog 66). Reviewed twice, APPROVE; the nits were acted on.

- [x] **Task 9: `Robot.ts` and its readers — `'returning'` → `'leaving'`, `'entering'` → `'hiding'`**

  **Description:** As Task 8, for the other two values; the words stay "Returning" and "Entering" until Task 33.

  **Proof:** Read — as Task 8. No new test.

  **Acceptance criteria:**
  - [x] Neither old value is left in `src/` as an activity.
  - [x] No test's expectation changes other than the value's name.

  **Verification:** `npm run build:types`; `npm test`.

  **Dependencies:** Task 8.

  **Files:** as Task 8.

  **Estimated scope:** M (mechanical)

  **Done (2026-12-24), on `feature/robots-out-of-sight`:** 26 files, 172 quoted values (a scratchpad script swapped
  only the exact strings `'returning'` and `'entering'`, line endings kept), the two `probe.status.activity` option keys
  (words unchanged), `RobotScreen.test.tsx`'s `ACTIVITY_LABELS.entering` read (found by `build:types`), and the comments
  in `workLoop.ts`, `siteChoice.ts` and `lifecycleSim.ts` that list the values by their bare names; `workLoop.ts`'s
  `next` comment also had Task 8's "Charging:", now "Offstage:". Left, as Task 8 left them: local names (`entering`,
  `enteringAt`, `RETURNING`), test titles in prose, and `workLoop.ts`'s "heading in, entering or charging" (Task 32).
  `boardWorld.ts` changes only in comments; its report prints the value, and no expected string held either one.
  `build:types` clean; lint 0 errors, the 4 standing warnings; `npm test` 412 files, 17,719 passed, 1 skipped, the one
  error the known `onTaskUpdate` timeout (backlog 66). Reviewed twice, APPROVE; the first review's "an 'hiding'"
  articles (four places) were fixed.

- [x] **Task 10: `AudioEngine.ts`, `stageCues.ts` — the fade's names**

  **Description:** `scheduleStationFade` → `scheduleExitFade`, `cancelStationFade` → `cancelExitFade`,
  `hasStationFade` → `hasExitFade` (and the engine's private `continueStationFade`); `STATION_FADE_MIN_STEPS` →
  `EXIT_FADE_MIN_STEPS`, `STATION_FADE_RECOVER_SECONDS` → `EXIT_FADE_RECOVER_SECONDS`, values unchanged.
  `stationFadeSystem.ts` becomes `stageCues.ts` (`git mv`, with its test), `startStationFades` / `stopStationFades`
  become `startStageCues` / `stopStageCues`. Callers follow: `worldTransition.ts`, `robotSystems.ts`,
  `boardWorld.ts` (spec §1.7; §7.1 A17: the board is renamed and nothing else). The tick's rule is untouched.

  **Proof:** Read — a rename; the fade's existing cases pass under the new names with no value changed. No new test.

  **Acceptance criteria:**
  - [x] The engine's fade tests pass with only names changed (spec §5.1 `AudioEngine.test.ts`).
  - [x] `boardWorld.test.ts` is green, unchanged but for names (spec §5.1).
  - [x] No `StationFade` or `STATION_FADE_` name is left in `src/`.

  **Verification:** `npx vitest run src/engine/AudioEngine.test.ts src/engine/AudioEngine.floor.test.ts
  src/systems/stageCues.test.ts src/systems/worldTransition.test.ts src/systems/robotSystems.test.ts
  src/board/boardWorld.test.ts`

  **Dependencies:** Task 9.

  **Files:** `src/engine/AudioEngine.ts`, `src/engine/AudioEngine.test.ts`, `src/engine/AudioEngine.floor.test.ts`,
  `src/constants/index.ts`, `src/systems/stageCues.ts`, `src/systems/stageCues.test.ts`,
  `src/systems/worldTransition.ts`, `src/systems/worldTransition.test.ts`, `src/systems/robotSystems.ts`,
  `src/systems/robotSystems.test.ts`, `src/board/boardWorld.ts`, `src/board/boardWorld.test.ts`

  **Estimated scope:** M (mechanical)

  **Done (2026-12-24), on `feature/robots-out-of-sight`:** `git mv` of `stationFadeSystem.ts` and its test to
  `stageCues.ts` / `stageCues.test.ts`; a scratchpad script swapped the named identifiers across 15 files in `src/`
  (whole words, line endings kept), plus the engine's private `stationFades` map and `stationFadeFactor` (now
  `exitFades`, `exitFadeFactor`), the tests' local `stationFade(s)Module` (now `stageCuesModule`), the integration
  test's mock repeat id `'station-fades'` (now `'stage-cues'`) and `stageCues.ts`'s banner. Callers outside the Files
  line followed: `workLoop.integration.test.ts` (import, calls, spies), `workLoop.ts` and `workLoop.test.ts` (one call
  and comments naming the file). Values unchanged (`EXIT_FADE_MIN_STEPS` 8, `EXIT_FADE_RECOVER_SECONDS` 0.5). Prose
  saying "station fade" (comments, test titles) left for Task 32. Verification set plus both `workLoop` test files:
  8 files, 1,147 passed; `build:types` clean; lint 0 errors, the 4 standing warnings. Reviewed once, APPROVE, two nits
  (the Files line; the prose), neither a change.

### Phase 4: The sound's rule and the last bar's time

- [x] **Task 11: `robotAudibility.ts`, `audioBudgetSystem.ts` — the dock's silence covers the slide out**

  **Description:** `isDockMuted(docking, activity)` is Docked or Undocking **and** `activity` is `'offstage'` or
  `'emerging'`. `audioBudgetSystem.ts`'s `signature()` bit becomes "`activity` is `'offstage'` or `'emerging'`".
  Nothing writes an Undocking `'emerging'` robot until Task 18; an Active `'emerging'` one is heard as today.

  **Proof:** RED test — `src/utils/robotAudibility.test.ts`: `isDockMuted` is true for Undocking `'emerging'` (false
  today). `src/systems/audioBudgetSystem.test.ts`: an Undocking `'emerging'` robot is in the muted set; the move
  `'offstage'` → `'emerging'` does not recompute; `'hiding'` → `'offstage'` does.

  **Acceptance criteria:**
  - [x] True for Docked or Undocking with `'offstage'` or `'emerging'`; false for `'leaving'`, `'hiding'` and every
        Active or Recalled robot (spec §1.7, §5.1).
  - [x] Mute and Solo as today: a soloed robot out of sight is audible (spec §1.7).
  - [x] The budget's key does not change between `'offstage'` and `'emerging'`.

  **Mutants:** `'emerging'` left out of `isDockMuted`; the key's bit left on `'offstage'` alone; `'hiding'` counted
  as dock-muted.

  **Verification:** `npx vitest run src/utils/robotAudibility.test.ts src/systems/audioBudgetSystem.test.ts
  src/engine/companySeats.test.ts`

  **Dependencies:** Task 9.

  **Files:** `src/utils/robotAudibility.ts`, `src/utils/robotAudibility.test.ts`,
  `src/systems/audioBudgetSystem.ts`, `src/systems/audioBudgetSystem.test.ts`

  **Estimated scope:** S

  **Done (2026-12-24), on `feature/robots-out-of-sight`:** a new export `isOutOfSight(activity)` (`'offstage'` or
  `'emerging'`) is the one rule both readers share: `isDockMuted` is Docked or Undocking and `isOutOfSight`, and
  `signature()`'s bit is `isOutOfSight`. RED first: a new describe in each test file (Undocking and Docked
  `'emerging'` muted; `'leaving'`/`'hiding'` heard; Active and Recalled `'emerging'` heard; Solo heard, Mute silent;
  the budget stands an Undocking `'emerging'` robot by, a soloed one sounds alone, `'offstage'` → `'emerging'` does not
  re-evaluate, `'hiding'` → `'offstage'` does). Existing cases that changed: the "only charging mutes" loop now leaves
  `'emerging'` out; "leaving charging recomputes too" became `'emerging'` → `'transit'`; "at Full, docking a robot"
  starts r4 on `'transit'` (the fixture's default `'emerging'` is now inside the dock's silence). All three mutants
  killed. Verification set: 3 files, 232 passed; every test related to the two changed files: 138 files, 9,438
  passed, 1 skipped; `build:types` clean; lint 0 errors, the 4 standing warnings. Reviewed twice, APPROVE both times;
  fixed the fixture's activity and a stale `mutedIds` comment. Older test titles and `Robot.ts`'s comment that still
  say "charging" or "in its station" are left for Task 32.

- [x] **Task 12: `stageCues.ts`, `workLoop.ts` — the last bar's time reaches the loop**

  **Description:** `workLoop.ts` exports `lastBarIn(robotId, seconds)`: with the loop live it stores `loop.now() +
  seconds` in `lastBarAt`, overwriting; `getLastBarAt(robotId)` reads it for tests. The record is dropped when the
  robot goes Active (`onLifecycleChange 'active'`), when it reaches `'offstage'`, and on `stopWorkLoop`. The cue
  tick calls it every sixteenth for each Recalled robot with a hold: `((hold − 1) × 16 − at.sixteenth) × tick +
  AudioEngine.secondsUntilHeard(time)` (spec §1.5 step 1). Nothing reads `lastBarAt` yet.

  **Proof:** RED test — `src/systems/stageCues.test.ts`: a Recalled robot with a hold gets `lastBarIn(id, s)` on
  every tick with `s` from its hold, the step and the tick; a Recalled robot with no hold, and an Active one, get
  none. `src/systems/workLoop.test.ts`: `lastBarIn` stores against the loop's clock, a second call overwrites, and
  the record is gone after `'active'`, after `'offstage'` and after stop; a no-op with no loop.

  **Acceptance criteria:**
  - [x] The seconds are to the start of measure `dockingHoldUntilMeasure − 1` as heard (spec §1.4, §1.5).
  - [x] A tempo change reaches the loop on the next sixteenth (the value is overwritten each tick; §7.1 A2).
  - [x] The loop reads no transport and calls no engine function.

  **Mutants:** the last bar taken as the hold (one bar late); `secondsUntilHeard` left out; the record kept past
  `'active'`; the deadline stored on the wall clock, not the loop's (wrong after a pause).

  **Verification:** `npx vitest run src/systems/stageCues.test.ts src/systems/workLoop.test.ts`

  **Dependencies:** Task 10.

  **Files:** `src/systems/stageCues.ts`, `src/systems/stageCues.test.ts`, `src/systems/workLoop.ts`,
  `src/systems/workLoop.test.ts`

  **Estimated scope:** S

  **Done (2026-12-24), on `feature/robots-out-of-sight`:** `LoopRun` gains `lastBarAt` (a map by robot id), so stop
  drops every record with the run. `lastBarIn` sets `run.now() + seconds`; `getLastBarAt` reads it. Dropped in
  `onLifecycleChange 'active'` and at both `'offstage'` writes (`finishEntry`, `hideAtStation`). The cue tick reads
  `secondsUntilHeard(time)` once per tick (`lead`, now shared with `enterOnBar`'s call) and tells every Recalled robot
  with a hold, whatever its activity, before the `'hiding'` filter; the value goes below zero once the last bar has
  begun. RED first: a new describe in each test file (the stageCues one: the exact seconds, counting down, a tempo
  change, the lead, below zero, every activity, no hold / Active / Docked / Undocking told nothing, two robots, no
  position or tick; the workLoop one: the loop's clock, overwrite, a pause's span not counted, two robots, dropped at
  `'active'` from transit and hiding, kept through a recall and a dock, dropped at the entry's `'offstage'` and at a
  mount's, gone after stop, a no-op with no loop, no engine call). All four mutants killed, and each `'offstage'` drop
  removed is caught too. Verification: 2 files, 226 passed; the 9 other files that mock the loop or start the cue
  tick: 370 passed; `build:types` clean; lint 0 errors, the 4 standing warnings. Reviewed once, APPROVE, two nits
  left as they are (the no-loop test's last assertion adds little; `secondsUntilHeard` is now read every tick, no side
  effect).

### Phase 5: Leaving

- [x] **Task 13: `workLoop.ts` — `leave`: the trip to a spot just short of cover**

  **Description:** `LoopRun` gains `cover` (both rows, `getRowCover`) and `spots`. `leave(loop, robot)` replaces
  `returnToStation`: `findHideSpot` in the robot's own row from its body, `taken` the boxes the other robots hold;
  a cover spot is held in `spots`; `'leaving'`; one swim to `short` in the robot's own row (no row switch, no
  station, no `stationId` write); `'hiding'` on arrival. `'active'` during `'leaving'` drops the swim, lets the spot
  go and resumes (today's `'returning'` path). In this task a robot that is not Active still leaves at once, as it
  goes home at once today; the cue tick's `enterOnBar` still plays the old arc at `short`. `returnToStation`,
  `enter`, `occupancy`, `portPosition` and `nearestFreeStation`'s import go with their last caller.

  **Proof:** RED test — `src/systems/workLoop.test.ts`: a Recalled front-row robot swims to `findHideSpot`'s `short`
  and stays in the front row; a back-row robot stays in the back row; the spot is in `getHeldSpot` from the decision;
  a second leaver beside the first gets another spot; `'hiding'` is written on arrival; `'active'` mid-swim drops the
  leg, clears the spot and resumes.

  **Acceptance criteria:**
  - [x] One swim, own row, to `short` (spec §1.4 "Leave now").
  - [x] A held cover spot is never given to a second robot in the same row; the edge is never held (spec §7.1 A13).
  - [x] `boardWorld.test.ts` run and what a board robot does now written in this task's Done note (spec §7.1 A17).
  - [x] The loop calls no engine function (the existing Strict Separation pins, moved to the new names, pass).

  **Mutants:** the front row forced; the spot not held (two robots on one spot); the swim to `hidden`; the spot
  kept after a turn-back.

  **Verification:** `npx vitest run src/systems/workLoop.test.ts src/systems/workLoop.integration.test.ts
  src/board/boardWorld.test.ts`

  **Dependencies:** Task 7, Task 9.

  **Files:** `src/systems/workLoop.ts`, `src/systems/workLoop.test.ts`, `src/systems/workLoop.integration.test.ts`

  **Estimated scope:** M

  **Done (2026-12-24), on `feature/robots-out-of-sight`:** `LoopRun` gains `cover` (both rows from `getRowCover` at
  start) and `spots` (by robot id, `{ spot, box }`, the robot's box at `hidden` in scene units). `leave` replaces
  `returnToStation` and `enter`: `findHideSpot` in the robot's row from its position with `robotBoxAt(gem, bodyScale ×
  rowScale)`, `taken` the held boxes of the other robots in that row (`takenIn`); a cover spot held, the edge never;
  `'leaving'` with `siteId` cleared and no `stationId` write; one `swimTo` `short` at its own row's scale; `'hiding'` on
  arrival. The spot is let go at `'active'` while leaving, at both turn-back paths in `turnBackAtPort`, in
  `finishEntry` (both ends) and in `adopt`; stop drops it with the run. `getHeldSpot` reads it for tests.
  `occupancy`, `portPosition` and `nearestFreeStation` stay: `hideAtStation` still calls them. RED first: a new
  describe of 17 (front row to `short`, own row; back row at its scale; held from the decision; a second leaver
  beside the first; a spot in the other row not counted; the edge never held; a recall in transit from the settled
  body; `'active'` mid-swim; let go at the hold's turn-back, at the reverse's end, at `'offstage'`, at a Docked remount;
  a remount mid-leave; stop; no engine call). All four mutants killed, plus the row filter in `takenIn` dropped and each
  let-go removed. Old tests that pinned the station trip were moved to the new trip (site `a`'s park is already just
  short of its cover, so a leave from it is a zero-length swim and a turn-back to `a` lands `'working'`); three that
  pinned only the station choice went (the nearest free station, every station full, a station leg with no switch
  point) and the leave half of "robots use the port". **The board (A17):** `boardWorld.test.ts` 36 passed, unchanged.
  By reading, a board robot has no body, so the loop reaches it only through the seams, as before; a recalled one
  now takes a timed swim (`distance / SWIM_SPEED`) to its spot's `short` in its own row and reaches `'hiding'` on
  landing, where before it reached `'hiding'` at a port after a front-row trip. `fadeHome`'s comment ("nobody reaches
  'hiding'") stays as wrong as §1.1 found it. Verification: 3 files, 244 passed; the 17 other files that start the
  loop: 1,261 passed; `build:types` clean; lint 0 errors, the 4 standing warnings. Reviewed: a robot that came out of
  a station keeps its `stationId` through a leave (no write, as the task says), so a station can still show it lit
  until Slice C; `legTo`'s last fallback (no switch point found) is now reached by no leg, left for Crawford's call.

- [x] **Task 14: `workLoop.ts`, `stageCues.ts` — `hideOnBar`: the slide behind cover**

  **Description:** `hideOnBar(robotId, seconds)` replaces `enterOnBar`: a no-op unless the loop is live for the
  robot, which is `'hiding'` with no slide running. It tweens the body's `x` and `y` from `short` to `hidden` over
  `seconds` on `sine.in`, keyed `slide-${robotId}` in the `'world'` scope; no `autoAlpha` or scale tween, no
  decorator, no ripple; the same under reduced motion. At its end: `autoAlpha: 0`, the position written, the spot
  let go, `'offstage'` — or, if the robot is Active by then, the slide reverses and the robot resumes at the
  reverse's end. With no body, the loop's `timed` stand-in. `slideRunning(robotId)` replaces `arcRunning`;
  `stageCues.ts` calls both. `slide-` joins `LOOP_KEY_PREFIXES` and `LEG_KEY_PREFIXES`, so `stopWorkLoop` kills it;
  stop also clears `spots` and `lastBarAt`. `enterOnBar`, `arcRunning` and `finishEntry` go.

  **Proof:** RED test — `src/systems/workLoop.test.ts`: `hideOnBar(id, s)` builds a timeline of duration `s` that
  tweens only `x` and `y` to `hidden`; before its end the body's `autoAlpha` and scale are untouched; at its end
  `autoAlpha` is 0, `getHeldSpot` is empty and the activity is `'offstage'`; a second call mid-slide and a call for
  a `'leaving'` robot do nothing; with reduced motion preferred, the same timeline; Active at the end reverses.
  `src/systems/stageCues.test.ts`: today's cases (steps 1, 5, 9, 10, the Recalled wait, Solo, started-once) with
  `hideOnBar` and `slideRunning`.

  **Acceptance criteria:**
  - [x] The body is never faded or scaled while in view; `autoAlpha: 0` only once at `hidden` (spec §1.4, §3
        "Never").
  - [x] The slide ends when the fade is heard to end: the tick passes `seconds + secondsUntilHeard` (spec §1.5).
  - [x] Reduced motion plays the same slide (spec §1.4, §7.1 A16).
  - [x] The slide's end calls no engine function (Strict Separation pin with a hide in the cycle).

  **Mutants:** an `autoAlpha` tween in the slide; the spot never let go; `'offstage'` written at the slide's start;
  a shorter fade under reduced motion; the guard dropped (an Active robot left `'offstage'`).

  **Verification:** `npx vitest run src/systems/workLoop.test.ts src/systems/stageCues.test.ts
  src/systems/workLoop.integration.test.ts`

  **Dependencies:** Task 13, Task 10.

  **Files:** `src/systems/workLoop.ts`, `src/systems/workLoop.test.ts`, `src/systems/stageCues.ts`,
  `src/systems/stageCues.test.ts`, `src/systems/workLoop.integration.test.ts`

  **Estimated scope:** M

  **Done (2026-12-24), on `feature/robots-out-of-sight`:** `hideOnBar` replaces `enterOnBar`, `slideRunning` replaces
  `arcRunning` (running = registered and part-way, or reversed: a reversed slide is killed at its reverse's end, so the
  cues never start a fresh one over a reverse), `endSlide` and `slideBack` replace `finishEntry`. The slide is one
  `fromTo` on the body's `x` and `y`, `short` → `hidden`, `sine.in`, `slide-${id}` in `'world'`; no decorator, no
  ripple, no reduced-motion branch; with no body, `timed`. Its end: `autoAlpha: 0` and the position placed at `hidden`,
  the spot and `lastBarAt` dropped, `'offstage'` with `position: hidden`; Active by then, `slideBack` (end unhooked,
  reverse, at its end killed, spot let go, `resume` from the settled body). `slide-` is in both prefix lists. `spots`
  now keeps every leaver's spot (the slide needs the edge's `hidden` too), `box` only on a cover one: `takenIn` and
  `getHeldSpot` skip an entry with none, so the edge is still never held. A robot written `'hiding'` from outside the
  loop, with no kept spot, slides to the spot `findHideSpot` gives from where it holds (not held). `stationArc` lost its
  `seconds` parameter (only the exit plays it). RED first: a new describe of 19 (the one tween moves only `x`/`y` to
  `hidden`, its keys and `startAt` free of alpha and scale; `sine.in` at 0.25/0.5/0.999, shown at full size and
  `'hiding'` throughout; the end; the edge; reduced motion; no body; a second call; `'leaving'` and five other
  activities; no loop, unknown, other locale; `slideRunning`; the guard; stop; a remount; no engine call). All five
  mutants killed, plus `slide-` dropped from each prefix list. Old tests moved from the arc to the slide (the entry, the
  hold, the turn-backs, the back row, the reduced-motion exit, the last-bar and spot drops, the cycle pins); the
  `enterOnBar` describe went but for the hold and its pin, its other cases now the new describe's; the back-row guard
  test now pins a slide back out in its own row, not an exit arc. `stageCues.test.ts` renamed through, unchanged cases.
  The integration cycle's decorator sees `['spawn', 'spawn']` (no `'despawn'`). **For Task 15:** `arcRunning` went, so
  `turnBackAtPort` already reads the slide and reverses it through `slideBack` (left on the `station-` key, a turn-back
  mid-slide would have resumed under a moving body); its rename and its tests are left, and they may pass on first run.
  Verification: 3 files, 269 passed; `build:types` clean; lint 0 errors, the 4 standing warnings. Reviewed twice, APPROVE
  both; nits left for Crawford's call: `worldTransition.ts:169`'s comment still names `enterOnBar` (out of Files);
  `stationArc`'s `'despawn'` path has no caller now (Slice C); the outside-write fallback spot is not held.

- [x] **Task 15: `workLoop.ts` — turn-back at the cover**

  **Description:** `turnBackAtPort` becomes `turnBackAtCover`. `'active'` during `'hiding'` with no slide running:
  the spot is let go and the robot resumes at once. Mid-slide: the slide's end is unhooked, it reverses from where
  it is (`tl.reverse()`), and the robot resumes at the reverse's end, the spot let go and the timeline killed so a
  later hide starts a fresh one. Already reversing: the same again. The volume's return stays the engine's
  (`landOnActive` → `cancelExitFade`).

  **Proof:** RED test — `src/systems/workLoop.test.ts`: `'active'` in the hold resumes at once with the spot gone;
  mid-slide the timeline is reversed, nothing resumes until the reverse completes, then the robot decides from
  `short` and `getHeldSpot` is empty; a second `'active'` mid-reverse changes nothing; a later `hideOnBar` plays a
  fresh slide.

  **Acceptance criteria:**
  - [x] The three cases of spec §1.4 "Turn-back".
  - [x] The loop calls no engine function through a turn-back in the hold or in the slide.

  **Mutants:** the reverse replaced by finishing the slide; the resume at the reverse's start; the spot kept; the
  reversed timeline left registered (the next `hideOnBar` a no-op).

  **Verification:** `npx vitest run src/systems/workLoop.test.ts`

  **Dependencies:** Task 14.

  **Files:** `src/systems/workLoop.ts`, `src/systems/workLoop.test.ts`

  **Estimated scope:** S

  **Done (2026-12-24), on `feature/robots-out-of-sight`:** the behaviour came with Task 14 (`slideBack`), as its Done line
  said; this task is the rename `turnBackAtPort` → `turnBackAtCover` (the call site and two comments) and the tests that
  pin it. They passed on first run, so the mutants are the proof. A new describe on the whole placed world, where the spot
  is cover and `getHeldSpot` shows it (the older turn-back describe's fixture leaves by the edge, so it holds none): the
  hold resumes at once from `short` with the spot gone and no slide; mid-slide, the same timeline reversed at the same
  progress with the body where it was, `'hiding'` and the spot held through the reverse, nothing written until its end,
  then killed, the spot gone, the robot deciding from `short` (store and body), never `'offstage'`; a second `'active'`
  mid-reverse keeps the reverse, its progress and the spot, and one resume follows; a later `hideOnBar` after a turn-back
  plays a fresh slide; no engine call through a turn-back in the hold and in the slide. The older describe gained a
  mid-slide case with no ready site (it waits at `short`) and a fuller second-`'active'` case. All four mutants killed:
  the reverse replaced by finishing the slide, the resume at the reverse's start, the spot kept (in the hold and at the
  reverse's end, each killed alone), the reversed timeline left registered. Verification: 196 passed; `build:types`
  clean; lint 0 errors, the 4 standing warnings. Reviewed once, APPROVE, nothing required; nits left: the two
  older-describe cases overlap the new describe (kept: they run in the edge world and pin the wait); the Strict Separation
  pins restore their spies only on a pass (the file's pattern throughout); the docs that name `turnBackAtPort`
  (ANIMATION_SYSTEM, ROBOT_LIFECYCLE) wait for Tasks 34-36.

### Phase 5a: The deadline a tick earlier (found building Task 16, ruled 2026-12-24)

Task 16, built, made the robots arrive at `short` as their last bar is heard to begin (Task 12's deadline). The cue
tick that starts a whole-bar fade runs ahead of its audio (`secondsUntilHeard`, about 0.1 s on a device), so it has run
before the robot arrives; the next tick sees it and the fade and slide start a sixteenth or two into the bar, ending on
the bar line. Ten integration cases (roadmaps 94 and 97) pin a fade from the bar line and failed. Crawford's ruling:
aim a tick earlier, so the bar's own tick starts a whole-bar fade as today. Spec §1.4, §1.5 step 1, §5.1, A4 and A9
amended. Task 16's code waits in `git stash` ("roadmap 107 Task 16 (waits for Task 15a)") until this lands.

- [x] **Task 15a: `stageCues.ts` — the deadline is the tick before the last bar, as the tick runs**

  **Description:** `lastBarIn`'s seconds become `((hold − 1) × 16 − 1 − at.sixteenth) × tick`: to the tick before the
  hold's last bar, with no `secondsUntilHeard` (spec §1.5 step 1, as amended). A robot at `short` by then is
  `'hiding'` when the last bar's own tick runs, which starts its fade and slide over the whole bar; the tick of margin
  covers a frame's jitter between the loop's clock and the transport's. Nothing reads `lastBarAt` until Task 16, so no
  behaviour a viewer meets changes here. The names stay (`lastBarIn`, `lastBarAt`); their comments in `stageCues.ts`
  and `workLoop.ts` say what the deadline now is.

  **Proof:** RED test — `src/systems/stageCues.test.ts`: Task 12's `lastBarIn` cases re-pinned to the tick before the
  last bar (one tick fewer); the "as heard" case inverted: with `secondsUntilHeard` mocked to a non-zero lead, the
  seconds do not include it; at the tick before the last bar the seconds are zero, and at the last bar's own tick one
  tick below zero.

  **Acceptance criteria:**
  - [x] Spec §1.5 step 1 as amended, at every tick, for every Recalled robot with a hold.
  - [x] `workLoop.integration.test.ts` passes unchanged (with Task 16 not yet built, nothing reads the deadline).

  **Mutants:** the lead added back; the `− 1` dropped (the deadline at the last bar's own tick).

  **Verification:** `npx vitest run src/systems/stageCues.test.ts src/systems/workLoop.integration.test.ts`

  **Dependencies:** Task 12.

  **Files:** `src/systems/stageCues.ts`, `src/systems/stageCues.test.ts`, `src/systems/workLoop.ts` (the comment on
  `lastBarIn` and `lastBarAt` only)

  **Estimated scope:** XS

  **Done (2026-12-24), on `feature/robots-out-of-sight`:** `lastBarIn`'s seconds are now `((hold − 1) × 16 − 1 −
  at.sixteenth) × tick`, the lead dropped from the deadline (the slide's `hideOnBar(seconds + lead)` keeps it). Task 12's
  cases re-pinned one tick fewer (148 → 27 ticks, 160 → 15, hold 14 → 47); the countdown gains the tick before the last
  bar (0) and the last bar's own tick (−1 tick); the "as heard" case inverted (a 0.09 s lead, exactly `15 × TICK`).
  RED: 11 failed before the formula changed. Both mutants killed: the lead added back (the inverted case alone), the
  `− 1` dropped (all 11). Comments on `lastBarIn`, `lastBarAt` and the `stageCues.ts` header say what the deadline is.
  Verification: 79 passed, `workLoop.integration.test.ts` unchanged; `build:types` clean; lint 0 errors, the 4 standing
  warnings. Reviewed once, APPROVE, nothing required; nit left: the inverted case no longer checks `secondsUntilHeard`'s
  argument (the slide cases do). Next: `git stash pop` for Task 16.

- [x] **Task 16: `workLoop.ts` — a recalled robot waits until it's time, then leaves**

  **Description:** `onLifecycleChange(…, 'recalled')` does nothing on the spot (it stays in `LifecycleChange`: §7.1
  A18, Architecture Decisions): a transit swims on, a job finishes, a bob finishes. `resume` for a robot that is not
  Active: Recalled with no `lastBarAt` → one bob, then decide; Recalled before `lastBarAt` → `left = lastBarAt −
  now`; if `trip from here < left`, a bob of `min(WAIT_RETRY_SECONDS, left − trip)`, then decide; else leave now.
  Recalled past `lastBarAt`, or Docked or Undocking and still in view → leave now. `wait` takes its duration. No
  job is offered to a Recalled robot yet (Task 17). `trip from here` is one `findHideSpot` per decision (Architecture
  Decisions, "What the trip estimates cost"): when the decision is to leave now, `leave(loop, robot, found)` takes
  that search's spot and box and does not search again (Task 13's `leave` gains the optional argument; a leave with
  no decision before it, a late Docked robot, still searches).

  **Proof:** RED test — `src/systems/workLoop.test.ts`, with a fake clock and `lastBarIn`: at recall a transit leg
  keeps its swim and its site; a Recalled robot with slack bobs for `min(2, slack)` and with none leaves; with no
  `lastBarIn` yet it bobs once at full length and decides again; a Docked robot in view leaves at once; a Recalled
  robot past its deadline leaves at once. With `./cover` mocked through `vi.mock` to the real module
  (`importOriginal`) and `findHideSpot` wrapped in a `vi.fn`: a decision that leaves calls it once, and a decision
  that bobs calls it once.

  **Acceptance criteria:**
  - [x] The decisions of spec §1.4 but the job (Task 17).
  - [x] The last bob ends when it is time to go, so the robot reaches `short` by the tick before its last bar (§7.1
        A4, as amended for Task 15a), and the last bar's own tick starts its whole-bar fade.
  - [x] A tempo change between two decisions is read (the next decision uses the overwritten `lastBarAt`).
  - [x] One search per decision: a leave after a decision takes the decision's spot.

  **Mutants:** the old recall (leaving at once); the bob at full length past the slack; the trip left out of the
  slack; a robot with no deadline leaving at once; a late Docked robot bobbing; `leave` searching again after the
  decision searched.

  **Verification:** `npx vitest run src/systems/workLoop.test.ts src/systems/workLoop.integration.test.ts
  src/systems/robotSystems.test.ts`

  **Dependencies:** Task 12, Task 13, Task 15a.

  **Files:** `src/systems/workLoop.ts`, `src/systems/workLoop.test.ts`, `src/systems/workLoop.integration.test.ts`

  **Estimated scope:** M

  **Done (2026-12-24), on `feature/robots-out-of-sight`:** built before Task 15a, parked in `git stash`, popped on top of
  it cleanly. `goOrWait` is `resume`'s branch for a robot that isn't Active: not Recalled → `leave`; no `lastBarAt` →
  one `wait` at full length; `left ≤ 0` → `leave`; else one `searchFrom` (the spot and box), the trip its `short` over
  `SWIM_SPEED`, a `wait` of `min(WAIT_RETRY_SECONDS, left − trip)` while the slack is over `SLACK_EPSILON` (1 ms), else
  `leave(loop, robot, found)` on that search. `wait` takes its seconds; `leave` takes an optional `Found`, else searches
  (a late robot). The `'recalled'` branch of `onLifecycleChange` is gone. `SLACK_EPSILON` is not in the spec: a bob cut
  to the slack left a rounding hair (about 1e-14 s) that GSAP finished inside `play()`, deciding again on an unmoved
  clock without end; a slack under 1 ms leaves at once (at most that early), pinned at 1e-12 and 0.0005 s. Spec A4
  could name it (his call). Tests: 20 new in a Task 16 describe (the trips, slack under and over 2 s, no deadline, late
  Docked and Undocking, past the deadline, the last bob landing on the deadline, the epsilon, a tempo change, one search
  per decision with `findHideSpot` spied through `importOriginal`, Strict Separation); six older tests that pinned the
  old recall rewritten to the leg going on (transit, waiting, the dissolve legs, Task 13's recall in transit, its
  conditional made an assert); older timing tests take `lastBarIn(id, 0)` (`recall()`; `world()` tells each Recalled
  robot so by default); 196 → 216. Integration re-pins (two): the company's three arrive within the two sixteenths
  before the last bar (probe: 60 BPM all on 111 of 112; 200 BPM 366, 367, 367 of 368, the sim's frames against 75 ms
  sixteenths), replacing "at different times", and the fades still start on the bar line; the ending's `'offstage'` on
  `gapStart × 16 − 1`, the slide's true end, as the chorus-to-verse case. All six mutants killed: the old recall (10
  tests), the bob at full length (2), the trip left out (8), no deadline leaving at once (1), a late Docked robot
  bobbing (3), `leave` searching again (1). Verification: 344 passed; `build:types` clean; lint 0 errors, the 4
  standing warnings. Reviewed twice, APPROVE both; first pass's nits fixed (stale `dropLeg` and `next()` comments, the
  conditional in Task 13's test); left: `robotSystems.ts`'s "sends it home" comment (Task 32), the two new "at recall"
  tests overlapping the rewritten older ones, a recalled transit still working a job that overruns its deadline (Task
  17's arrival check).

- [x] **Task 17: `workLoop.ts` — a recalled robot takes a job that fits**

  **Description:** Before the bob, a Recalled robot with time left is offered `chooseNextSite` over only the sites
  where `swim to the park + jobDuration(bpm) + trip from the park ≤ left` (the trip: Architecture Decisions). A
  robot that reaches its site Recalled checks the fit again in `work`: a job that no longer fits releases the site
  with no cooldown (`abandonSites`) and the robot decides again.

  The park trip is cached (Architecture Decisions, "What the trip estimates cost"). The swim and the job are weighed
  first, and a site they already overrun is out with no search. Otherwise `parkTrips` gives the trip for the robot and
  the site; it is searched, and stored with the box it was searched for, when there is no entry or the robot's box now
  differs from the stored one (a body-scale edit). `stopWorkLoop` clears `parkTrips` with `spots` and `lastBarAt`.

  **The planned spot (ruled 2026-12-24, found building this task):** the first build's integration run had r3 plan on
  a back-row spot 0.44 s from its park, r4 take that spot on leaving while r3 worked, and r3's real trip come to
  3.40 s: a second late at 60 BPM, its fade missed at 200 (and Task 16's bob has the same hole). Ruled: hold the
  planned spot. The cached trip, with nothing taken, is a filter only (it is never longer than the trip with spots
  taken); the site `chooseNextSite` picks is searched once more from its park with the other robots' held spots taken,
  and the robot takes the job only if that trip fits, holding that spot through the swim and the job; else it goes on
  to the bob. A bob holds the spot its decision's search from here found. On arrival the fit is checked on one search
  from the park with the others' spots taken, and a job that fits holds that spot. Every held entry records its row;
  `'active'` lets a planned spot go (spec §1.4, §7.1 A13 amended). A robot that is not Active and not yet told its
  deadline, or Docked or Undocking, gives up the site on arrival and decides again (it bobs once, or leaves). The
  integration case "a hidden tab on the swim home" is re-pinned, since a recalled robot now works on and leaves from
  where its last job was.

  **Proof:** RED test — `src/systems/workLoop.test.ts`: with `left` set between two sites' totals, the robot takes
  the one that fits and never the other; with none fitting it bobs (Task 16); a robot arriving at a site with too
  little left does not start the job, the site's `readyAt` is now, and it decides again; an Active robot's choice is
  unchanged. With Task 16's `findHideSpot` spy: a second decision weighs the same sites with no park search (but the
  chosen site's one, with spots taken); a changed body scale searches that robot's sites again; a site whose swim and
  job alone overrun `left` is never searched; `stopWorkLoop` empties the cache. The planned spot: a bob and a taken
  job hold theirs, and a second robot's search is never given it; a chosen site whose trip with spots taken overruns
  `left` is not taken; on arrival the fit reads the trip with spots taken; `'active'` lets the planned spot go; a
  robot swimming to a site in the other row holds its spot in that row.

  **Acceptance criteria:**
  - [x] The fit of spec §1.4, with no slack (§7.1 A5).
  - [x] A job abandoned on arrival puts no cooldown on its site.
  - [x] The variety rule and the keep-your-job rule still apply among the sites that fit.
  - [x] A robot and site are searched once while the robot's box holds; the time of a robot's first Recalled decision
        on a dense world, every site weighed, is written in the Done note.
  - [x] A robot's plan never counts on a spot another robot takes later (spec §1.4, §7.1 A13 as amended): the
        integration ending cases at 60 and 200 BPM have every robot at its spot by its deadline.

  **Mutants:** the trip from the park left out of the fit; the job's seconds left out; the re-check on arrival
  dropped; a cooldown put on the abandoned site; the cache never read (a park search at every decision); the box
  left out of the cache's check (a body-scale edit keeps the old trip); the search made before the swim and the job
  are weighed; the bob's spot not held; the job's spot not held; the chosen site's check with spots taken dropped;
  the arrival read from the cache; the planned spot kept past `'active'`; a held spot's row read from where the robot
  is.

  **Verification:** `npx vitest run src/systems/workLoop.test.ts src/systems/siteChoice.test.ts
  src/systems/workLoop.integration.test.ts`

  **Dependencies:** Task 16.

  **Files:** `src/systems/workLoop.ts`, `src/systems/workLoop.test.ts`, `src/systems/workLoop.integration.test.ts`

  **Estimated scope:** M

  **Done (2026-12-24), on `feature/robots-out-of-sight`:** the first build (the cached fit only) failed three
  integration cases; the ruling and the plan's amendment are 46e6a748. `goOrWait` offers `takeJobThatFits` before the
  bob: `chooseSite` (the `chooseNextSite` call, shared with the Active path, which weighs no fit) over the ready,
  reachable sites that `mayFit` (the swim, through the switch point for the other row, plus `jobDuration` first; then
  the cached `parkTrip`; no slack), then `planFromPark` with the others' spots taken confirms the chosen site and the
  robot `hold`s that spot before `transit`; a confirm that overruns goes on to the bob. The bob holds its search's spot.
  In `work`, a robot that isn't Active runs `planOnArrival` (one search from the park, spots taken): a fit holds the
  spot, else `abandonSites` (no cooldown) and `next`. A robot not yet told its deadline, or Docked or Undocking, gives
  up the site on arrival (it bobs once, or leaves), as the amended spec says. `spots` entries carry `row`; `takenIn`
  reads it, and still skips a robot gone from the roster (the review's nit). `'active'` lets a planned spot go for
  `waiting`, `transit` and `working` only (an `'emerging'` hold is Task 18's). `parkTrips` goes with the run. Timing
  (scratch test, not committed; desktop, jsdom, run alone): the 13 densest grid worlds (61-62 sites), three starts
  each, every site's swim and job fitting: a robot's first Recalled decision a mean of 31.9 ms, worst 48.8 ms (the
  first, cold); the next, cached, 1.1 ms (worst 2.8). A phone at 4 to 5 times slower puts the first near 130-240 ms,
  past Tone's 100 ms lookahead, once per robot per body scale: flagged for the checkpoint. Tests: 27 new (the fit's
  three parts, nothing to spare, none fitting, keep-your-job and variety among the fitting, the Active path, four
  arrivals, four cache cases, nine planned-spot cases including the other row and a robot gone from the roster);
  re-pins: Task 16's bob now holds its spot, its tempo test's slack 10 → 5 s (short of any job), six older "a recalled
  transit works the job" tests (two given time for the job, four now leave on arrival), and the integration hidden-tab
  case (a recalled robot leaves from its last job's park, 0.26 s from cover: the swim must be over six frames, and the
  throttle scales to it). The 60 and 200 BPM ending cases pass unchanged. All 13 mutants killed (the fit's trip 9
  tests, its job 22, the arrival check 8, the cooldown 1, the cache never read 1, the box 1, search first 3, the bob's
  spot 3, the job's spot 3, the confirm 3, the arrival from the cache 1, kept past `'active'` 2, the row 1); the ending
  cases pass without the bob's hold or the job's (the arrival's hold covers them there), so the unit tests are those
  mutants' proof. Verification: 401 passed; `build:types` clean; lint 0 errors, the 4 standing warnings. Reviewed
  twice; the first review's must fix was this note, its two nits fixed (the roster guard, the variety test).

### Phase 5b: The review's follow-ups (the leaving checkpoint's review of Tasks 8 to 17, 2026-12-25: CHANGES NEEDED)

The review's one Required is the first Recalled decision's cost: every site whose swim and job fit has its park trip
searched cold, about 32 ms a decision on desktop (Task 17), so likely past Tone's 100 ms lookahead on a phone. Crawford:
"handle the considers, then measure the first decision at 4x CPU throttle". The first two Considers are Tasks 17a and
17b; the third (the searches a bob decision makes) is measured in Task 17c with the first decision; the fourth (the
recalled robot's decision in a module of its own) waits for the code it would move to settle, and is written after
Task 24 as Task 24a. What the measurement asks for, if anything, is Crawford's call and a new task. The review's nits
are not taken up here.

- [x] **Task 17a: `workLoop.ts` — a park trip holds while the robot's box moves under a cell**

  **Description:** `parkTrip` searches again whenever the robot's box differs from the one its trip was searched for
  (`sameBox`, exact). An audio swell on `adsr.attack` moves the body scale (`bodyShapeFromAdsr`) on every write, so
  through a swell each of a Recalled robot's decisions misses the cache and searches every site again. The trip from
  the park is a filter (Architecture Decisions): the chosen site is searched again from its park with the robot's box
  as it is now (`planFromPark`), and so is the job's site on arrival (`planOnArrival`). The kept trip may therefore be
  read for a box that has moved less than a mask cell (`COVER_CELL`) on every side from the one it was searched for;
  a move of a cell or more on any side searches again, and the new box is kept with the new trip. The comparison is
  always against the box the trip was searched for, so a slow drift searches again once it has added up to a cell.

  **Proof:** RED test — `src/systems/workLoop.test.ts`, in Task 17's cache describe: an attack change that moves every
  side of the box by more than nothing and less than `COVER_CELL` (read from `robotBoxAt` in the test) weighs the site
  with no second park search; a second such change that, added to the first, moves a side by a cell or more searches
  again; Task 17's body-scale case (a change of over a cell) still searches again.

  **Acceptance criteria:**
  - [x] A box within a cell on every side of the kept box reads the kept trip; a cell or more on any side searches.
  - [x] The chosen site's confirm and the arrival's check still search with the box as it is now (Task 17's cases
        pass unchanged).

  **Mutants:** the exact comparison kept (the small change searches again); the box ignored (the big change reads the
  old trip); the tolerance on the horizontal sides only; the new box not stored on a re-search (the drift case).

  **Verification:** `npx vitest run src/systems/workLoop.test.ts`

  **Dependencies:** Task 17.

  **Files:** `src/systems/workLoop.ts`, `src/systems/workLoop.test.ts`

  **Estimated scope:** XS

  **Done (2026-12-25), on `feature/robots-out-of-sight`:** `sameBox` became `withinACell` (every side under
  `COVER_CELL` from the kept box), read against the box the trip was searched for; a re-search stores the new box
  with its trip, as before. RED first: one new case in Task 17's cache describe walks a swell's attack writes in steps
  of 0.00025 and finds, from `robotBoxAt` in the test, a first write a quarter of a cell or more from the base box
  (no second park search; it failed with 2 before the change), a second a whole cell from it on a side though under a
  cell from the first (searches again), and the next step past that, under a cell from the second's box but over a
  cell from the base (no third search). Task 17's four cache cases pass unchanged. Mutants: the exact comparison
  (1 test), the box ignored (2), the new box not stored (1) and the vertical sides only (1) killed; **the horizontal
  sides only lives, and is equivalent today**: the hide box is the gem canvas (80 high and at least as wide, 0 of 200
  seeds taller than wide in a scratch probe) scaled about its centre, so its left and right sides always move at least
  as far as its top and bottom and a vertical side never crosses a cell first. The four-side check stays, as the
  general form for a box that is ever taller than wide. Verification: `workLoop.test.ts` and
  `workLoop.integration.test.ts`, 268 passed; `build:types` clean; lint clean on both files.

- [x] **Task 17b: `workLoop.ts` — the swim to a front-row site waits for the dissolve**

  **Description:** A leg from the back row to the front ends only when its second swim and the copy's fade
  (`LAYER_DISSOLVE_SECONDS`) are both done (`intoFrontRow`), but `swimSeconds` counts the distance alone. With a second
  swim under a second, a Recalled robot arrives up to a second later than its fit planned; the arrival's check then
  gives the job up, so it is never late, but it has swum to a job it does not do. `swimSeconds` counts the second
  swim of a back-to-front leg as the longer of its distance over `SWIM_SPEED` and `LAYER_DISSOLVE_SECONDS`, when the
  leg will wait for the fade: the robot has a body and the dissolve layer is mounted, as `dissolve` reads them (with
  neither, the fade ends at once and the leg waits for nothing). A front-to-back leg never waits for its fade, and a
  leg in the robot's own row has none.

  **Proof:** RED test — `src/systems/workLoop.test.ts`, in the back → front describe: a Recalled back-row robot whose
  front site's switch point is less than `LAYER_DISSOLVE_SECONDS × SWIM_SPEED` from the park is not given the job when
  the time left covers the distance, the job and the trip but not the fade's wait, and is given it when the time left
  covers the wait too; with no dissolve layer mounted, the first time left is enough.

  **Acceptance criteria:**
  - [x] The fit's swim for a back-to-front leg is the time the leg takes to end (spec §1.4, "swim to the park").
  - [x] A front-to-back leg and a leg in the robot's own row are weighed as before.

  **Mutants:** the fade's wait left out; the wait added to a front-to-back leg; the wait counted with no dissolve
  layer; the fade added to the second swim rather than taken as the longer of the two.

  **Verification:** `npx vitest run src/systems/workLoop.test.ts`

  **Dependencies:** Task 17.

  **Files:** `src/systems/workLoop.ts`, `src/systems/workLoop.test.ts`

  **Estimated scope:** XS

  **Done (2026-12-25), on `feature/robots-out-of-sight`:** `swimSeconds` counts the two swims apart and, when
  `waitsForFade` (back row to front, a body and the dissolve layer: what `intoFrontRow` and `dissolve` read), takes the
  second as the longer of its distance over `SWIM_SPEED` and `LAYER_DISSOLVE_SECONDS`. It serves both the fit's filter
  (`mayFit`) and the chosen site's confirm. RED first: a new describe of five in the back → front describe, a Recalled
  back-row robot whose front site's switch point is 30 units short of the park (a quarter-second second swim): time
  for the swims, the job and the trip and 0.4 s more is not enough (it bobs; it took the job before the change), time
  for the fade's wait and 0.1 s more is; with no dissolve layer, and with no body, the first time left is enough; a
  front-row robot's leg to a back site is weighed on its distance (0.1 s to spare). The last four passed on the old
  code, as branch pins; the mutants are their proof. Mutants, all killed: the wait left out, the wait on a
  front-to-back leg, the wait with no dissolve layer, the wait with no body, the fade added to the second swim in
  place of the longer of the two. Verification: `workLoop.test.ts`, `workLoop.integration.test.ts` and
  `boardWorld.test.ts`, 309 passed; `build:types` clean; lint clean on both files.

- [x] **Task 17c: the first Recalled decision and a bob decision, timed at 4× CPU throttle**

  **Description:** A scratch probe outside the repo (as Task 17's timing was) drives headless Chrome over
  `scripts/perf/cdp-lib.mjs` against the dev server, and in the page times `next(robotId)` on the app's own modules:
  on the 13 densest grid worlds (`SIM_SEED_COORDS`, placed by `placeDistrict`, the sites counted as the loop counts
  them), a Recalled robot told a deadline every site's swim and job fit (the first decision, cold, then the second,
  cached), and one told a deadline short of any job (a bob decision: the search from here alone). Each case from
  three starts a world, and once more as a roster of twelve robots recalled together, each one's first decision in
  turn. Run at `Emulation.setCPUThrottlingRate` 1 and 4, back to back in one session (absolute numbers drift between
  sessions: docs/PERFORMANCE.md), with no body mounted (a leg's timeline is the loop's stand-in; the searches are the
  cost). Reported: mean and worst per case and rate, and how many decisions passed 100 ms.

  **Proof:** The run, recorded in this task's Done note and under Results; the probe is described there so it can be
  rebuilt. No test.

  **Acceptance criteria:**
  - [x] Both rates measured in one session, after Tasks 17a and 17b.
  - [x] The numbers written down whatever they say; no threshold moved. Anything they ask for is Crawford's call.

  **Dependencies:** Tasks 17a, 17b.

  **Files:** none in the repo (`docs/tasks/ROBOTS_OUT_OF_SIGHT.md` for the record)

  **Estimated scope:** S

  **Done (2026-12-25), at `616d8d13`:** the table is under Results. **At 4× the first Recalled decision passes Tone's
  100 ms lookahead about three times in four** (a mean of 113 ms, worst 215 ms, 60 of 78 over 100 ms in two runs); in
  a roster of twelve recalled together, about one decision in five does (a mean of 87 ms, 64 of 312 over). The
  review's Required stands. The cached second decision (a mean of 4.5 ms, worst 13 ms) and a bob decision (a mean of
  8 ms, worst 14 ms) are well under it, so the review's third Consider asks for nothing. A deadline of 20 s in place
  of a far one (a recall's 24 s lead, `RECALL_LEAD_SECONDS`, with a leg's few seconds spent) is barely cheaper (a mean
  of 105 ms, 25 of 39 over): with jobs of 6 to 10 s, 14 s or more is left to swim, about the world's width, so nearly
  every site is weighed at a real recall too. Seen beside it: the loop's start passes 100 ms at 4× on 5 of 39 starts
  in each run (worst 172 ms). A world's first start builds its two cover masks and the later ones read the cache, so
  these are likely the builds, at power-on or a world change; the probe kept no per-start times to show which.

  **The probe** (`decision-probe.mjs`, the session scratchpad, not kept): `npx vite --port 5199 --strictPort`, then
  headless Chrome over `scripts/perf/cdp-lib.mjs`'s `withChrome`, a fresh browser per run. In the page, at rate 1, the
  app's own modules imported from `/trace-atlas/src/…`; the 121 `SIM_SEED_COORDS` worlds added with `addLocale` and
  placed with `placeDistrict`; the 13 with the most eligible sites kept (61 each, `isWorkSiteEligible` with
  `BACK_HOSTS_ENABLED`). Then `Emulation.setCPUThrottlingRate` and, per world, `performance.now()` around: three
  starts (a quarter, half and three quarters across, two fifths down), a lone Recalled `'waiting'` robot each, gem
  seeds 20261004 to 20261006: `startWorkLoop` (fake clock), `lastBarIn(id, 1000)`, `next(id)` (the first decision,
  always a job taken), then the robot written back to `'waiting'` at its start and `next(id)` again (the second, the
  cache warm); in a fresh run, `lastBarIn(id, 3)` and `next(id)` (a bob decision: 25 bobbed, 14 left at once, one
  search either way); and twelve robots on a 4 × 3 grid, each told 1000 s and decided in turn. No body mounted, so a
  leg's timeline is the loop's stand-in; the app at its default 74 BPM, never powered on. Runs one at a time in the
  foreground, rate 1 then 4, twice, then the 20 s pair; no orphaned Chrome after any. Crawford's dev server was
  running on 5173 through the runs, so the machine was not confirmed idle; the pairs agree within a few percent.

  **For Crawford (not built):** the options the review named. A, lazy: choose among the sites whose swim and job fit,
  search only the chosen one's park (with spots taken, as the confirm does now), and on a miss drop it and choose
  again: one to a few searches in place of about 60, but `chooseNextSite` is then offered sites that may not fit and
  draws again on a miss, a change to spec §1.4's wording. B, warm: fill a few of the robot's `parkTrips` entries at
  each of its Active decisions, so the cache is mostly warm at the recall: no spec change, more work on the Active
  path, and a body-scale change still empties it. The loop start's cover build is the Risks table's second row, which
  already names its remedy (build at the world's placement).

- [x] **Task 17d: `workLoop.ts` — the lazy search: only the chosen site is searched (ruled 2026-12-25)**

  **Description:** Crawford chose option A from Task 17c ("write the lazy search as a new task"); spec §1.4 is amended
  to match. A Recalled robot's job (`takeJobThatFits`) works out its candidates once per decision: the ready sites it
  can reach (`reachable`, whose switch points are found here and only here) whose swim (`swimSeconds`, Task 17b's wait
  included) and job (`jobDuration`) fit in `left`, with no search. Then `chooseNextSite` chooses among them; the chosen
  site alone is searched from its park with the others' spots taken (`planFromPark`); if the swim, the job and that
  trip fit, the robot holds that spot and swims to the site (`transit`), as today. If not, that site is marked not
  ready and `chooseNextSite` chooses again among the rest. At most one pass per candidate, so a decision never makes
  more park searches than it has candidates, never searches one site twice, and always ends; with none left it goes
  on to the bob (Task 16). The keep-your-job and variety rules apply to each choice among the candidates still in, and
  `chooseNextSite` draws its `rand` once per choice that switches job (its own rule). The Active path's choice is
  unchanged: no fit, no search.

  The park-trip cache has nothing left to filter, so it goes with its last caller (the plan's rule): `parkTrips` on
  `LoopRun`, `parkTrip`, `mayFit`, `withinACell` (Task 17a) and the `COVER_CELL` import. Task 17's four cache cases
  and Task 17a's case go with it, replaced by this task's search counts. The bob, the leave, the arrival's check
  (`planOnArrival`) and the planned spot are untouched. The plan's "What the trip estimates cost" and `LoopRun` lines
  already say so.

  **Proof:** RED test — `src/systems/workLoop.test.ts`, a new describe with `findHideSpot`'s spy counting the searches
  made from a park:
  - With a far deadline on a world of several sites, the first decision makes exactly one park search, for the site
    it takes (today: one per fitting site).
  - The chosen site's trip with the others' spots taken overruns `left` and another candidate's fits: the robot takes
    the other (today: it bobs). Its search count is two.
  - No candidate fits on its trip: the robot bobs (Task 16's length), each candidate searched once and none twice.
  - A site whose swim and job alone overrun `left` is never searched (kept from Task 17's cache describe).
  - A candidate in the other row has its switch point found once in the decision, however many choices it takes.
  - Task 17's fit cases (the three parts, nothing to spare, keep-your-job and variety among the fitting) pass, re-read
    against the lazy search where a title names the cache.

  **Acceptance criteria:**
  - [x] Spec §1.4 as amended 2026-12-25: only chosen sites are searched, one per choice, a miss dropped and the choice
        made again, no slack (§7.1 A5).
  - [x] A decision ends after at most one pass per candidate.
  - [x] Nothing named `parkTrip`, `parkTrips`, `mayFit` or `withinACell` is left in `src/`.
  - [x] Task 17c's probe re-run at 1× and 4× in one session, with a sweep of deadlines added (from a job's length to
        the job and the world's widest swim, so some decisions miss several sites before one fits or none does); the
        numbers in the Done note and under Results, whatever they say. The aim is no decision over 100 ms at 4×; one
        over is reported, not tuned away (Crawford's call).

  **Mutants:** the confirm dropped (a site whose trip with spots taken overruns is taken); the miss not dropped (the
  same site chosen again, so the bound ends the decision with no job where another fits); a park search for a site not
  chosen; the switch points found on every pass; the pass bound removed (checked by reading: with the miss not dropped
  as well it would not end, which no test may wait on).

  **Verification:** `npx vitest run src/systems/workLoop.test.ts src/systems/workLoop.integration.test.ts
  src/systems/siteChoice.test.ts src/board/boardWorld.test.ts`

  **Dependencies:** Tasks 17a, 17b, 17c.

  **Files:** `src/systems/workLoop.ts`, `src/systems/workLoop.test.ts`

  **Estimated scope:** M

  **Done (2026-12-25), on `feature/robots-out-of-sight`:** `takeJobThatFits` works out its candidates once (ready,
  `reachable`, whose switch points are found there alone, and `swimSeconds + jobDuration ≤ left`, no search), then
  chooses among them with `chooseAmong` (the `chooseNextSite` call `chooseSite`, the Active path's, now shares, with no
  `fit` argument) and searches the chosen site alone (`planFromPark`); a miss goes in a `dropped` set and the choice is
  made again, at most `candidates.length` passes. `parkTrips`, `parkTrip`, `mayFit`, `withinACell` and the
  `COVER_CELL` import are gone. RED first: a new describe of five replaces Task 17's cache describe (its four cases and
  Task 17a's): a far deadline on the fixture world's sites makes one search in all, for the site taken (16 before); the
  kept job's site, whose trip with another robot's held spot taken overruns while its trip with nothing taken fits, is
  dropped and the other site taken, two searches (it bobbed before); with every park out of reach (the search spy
  answering a far spot from a park), each of five candidates is searched once and the robot bobs; a site whose swim and
  job overrun is never searched (kept); a back-row candidate's switch point is found once though the decision takes two
  choices. The last three passed on the old code, as pins for the mutants. Task 17's fit cases pass unchanged; one title
  that named "the cached trip" now says "its trip with nothing taken". Mutants, all killed: the confirm dropped (9
  tests), the miss not dropped (3), a park search for every candidate (4), the switch points found on every pass (1);
  the pass bound checked by reading. Verification: the four files, 340 passed; `build:types` clean; lint 0 errors, the
  4 known warnings. **The probe, re-run: no decision passed 100 ms at 4× in either run** (Results): the first Recalled
  decision a mean of about 4.3 ms, worst 10.5 ms (113 ms and 215 ms before); a roster of twelve a mean of about 3 ms,
  worst 13.5 ms. The sweep's dearest decisions are where the time left is close to the swim and the job, where misses
  are likeliest (job + 2.4 s: 17 of 39 bob, 22 take a job), a worst of 68 ms; with more time a decision costs about
  4 ms. The probe counts no misses, so how many choices a decision took is not recorded. The loop's start at 4× passed
  100 ms in neither run (worst 68 ms; 5 of 39 in Task 17c's runs); this change never touches the start, and the
  difference is not explained here.

  **The probe** (`decision-probe.mjs`, the session scratchpad, not kept), rebuilt from Task 17c's description: `npx
  vite --port 5199 --strictPort`; `withChrome` (port 9333, `--mute-audio`), the page loaded and left 6 s, then at rate
  1 the app's modules imported from `/trace-atlas/src/…`, the 121 `SIM_SEED_COORDS` worlds added (`addLocale`,
  `placeDistrict`, `setLocaleData`) and the 13 with the most eligible sites kept (`isWorkSiteEligible` with
  `BACK_HOSTS_ENABLED`). Per rate, one `Runtime.evaluate` per world, `performance.now()` around each call, on a fake
  clock: per start (a quarter, half and three quarters across, two fifths down; gem seeds 20261004 to 20261006) a fresh
  `startWorkLoop` (timed, the start case), `lastBarIn(id, 1000)` and `next` (first), the robot written back and `next`
  again (second), a fresh run told 3 s (bob), and 21 fresh runs told the job plus twentieths of 16 s (sweep); then
  twelve robots on a 4 × 3 grid, each told 1000 s and decided in turn. No body mounted. Rates 1 then 4 in one browser,
  twice, one run at a time in the foreground; no orphaned `trace-atlas-perf-` Chrome before or after. Crawford's dev
  server was running on 5173, so the machine was not confirmed idle; the two runs' means at 4× agree within 20%.

### Checkpoint: leaving
- [x] `npm run build:types`, `npm run lint`, `npm test` clean. **Done (2026-12-24), at `f7d8bfce`:**
      `build:types` clean; lint 0 errors, 4 warnings, the same `react-refresh/only-export-components` in
      `Scenery.tsx` and `gemShape.tsx` as Checkpoint A. `npm test`: 412 files, 17,822 passed, 1 skipped, 0 failed, in
      344 s; exit 1 from one unhandled error, the known `onTaskUpdate` worker timeout (backlog 66).
- [x] In the dev server, one song ending watched once: robots work on, swim to cover or the edge, slide in on the
      last bar and are gone. They still come out by the old arc: expected until Task 21. **Done (2026-12-25):**
      Crawford watched a song ending in the dev server: "the song ending looks right".
- [x] `/checkpoint-review` of Tasks 8 to 17 in a fresh session. **Done (2026-12-25):** CHANGES NEEDED. Required: the
      first Recalled decision's cost on a phone (measured in Task 17c). Considers: Tasks 17a, 17b, 17c (a bob's
      searches) and 24a. Nits left: "a 'offstage'" in `workLoop.integration.test.ts`'s `ChargingSeen` comment,
      `Robot.ts`'s two comments that say audio reads `'offstage'` alone (`isOutOfSight` since Task 11),
      `worldTransition.ts`'s comment naming `enterOnBar`, and `hiddenOf`'s fallback search, which runs inside the cue
      tick and which nothing in the app reaches. `build:types` and lint clean; the twelve test files the tasks name,
      1,505 passed.
- [x] Task 17c's numbers read by Crawford; any task they ask for written before Task 18. **Measured (2026-12-25):**
      the first Recalled decision passes 100 ms at 4× about three times in four (Results). **Ruled (2026-12-25):**
      option A, the lazy search, written as Task 17d; spec §1.4 amended. **Done (2026-12-25):** Task 17d built
      (`aa45a09b`), no decision over 100 ms at 4×; Crawford read the numbers and ticked the box ("tick it").

### Phase 6: Coming back

- [x] **Task 18: `workLoop.ts` — `emergeOnBar`: the slide out to a first site**

  **Description:** `emergeOnBar(robotId, seconds)`: a no-op unless the loop is live for the robot, which is
  Undocking, `'offstage'` and not emerging. It chooses a first site with `chooseNextSite` from the hidden position,
  holds it (`siteState`) and writes its job and `siteId`; finds a spot with `findHideSpot` from that site's park in
  the site's row, `taken` as in Task 13, held until the slide ends; writes the row (`layer`), sets the row's scale,
  places the body at `hidden`, shows it (`autoAlpha: 1`), writes `'emerging'`; and tweens `hidden` → `short` over
  `seconds` on `sine.out`, keyed `slide-${robotId}`. At the end the spot is let go: Active by then, the robot swims
  to its site (`transit`'s leg, the site already held); still Undocking, it waits at `short`, and the `'active'`
  seam sends it. `'active'` during the slide lets it finish, then goes. No caller yet but the tests.

  **Proof:** RED test — `src/systems/workLoop.test.ts`: `emergeOnBar(id, s)` on an Undocking `'offstage'` robot
  holds a site, writes its job and row, puts the body at `hidden` with `autoAlpha: 1` and tweens to `short` over
  `s`; `'active'` after the slide starts the swim to the park at once; `'active'` mid-slide starts it at the slide's
  end; the spot is gone at the end; a second call, a Docked robot and an Active robot do nothing.

  **Acceptance criteria:**
  - [x] The four steps of spec §1.6 "The slide out", with a ready site.
  - [x] The first site is held from the slide's start (§7.1 A15).
  - [x] The body is shown only at `hidden` (§7.1 A8).
  - [x] No engine call in the slide out (Strict Separation pin with an emerge in the cycle).

  **Mutants:** the spot searched from where the robot hid, not from the park; the site not held until `'active'`;
  the body shown at `short`; the swim started before the slide ends; the row left as it was.

  **Verification:** `npx vitest run src/systems/workLoop.test.ts`

  **Dependencies:** Task 14, Task 11.

  **Files:** `src/systems/workLoop.ts`, `src/systems/workLoop.test.ts`

  **Estimated scope:** M

  **Done (2026-12-25), on `feature/robots-out-of-sight`:** `emergeOnBar` (exported, no caller but the tests) guards on
  a live loop and a robot of its locale that is Undocking and `'offstage'`, then `slideOut`: the first site from
  `chooseAmong` over the ready sites (no `reachable`: the robot comes out in the site's row, so no switch point is
  asked), held in `siteState`; the spot from `planFromPark` (the site's row, the others' spots taken), held; one write
  of `'emerging'`, `siteId`, `job`, `layer` and `position: hidden`; `placeRow` at the row's scale; the body placed at
  `hidden` with `autoAlpha: 1`; `hidden` → `short` on `sine.out` over the seconds, `slide-${id}` in `'world'` (a
  stand-in with no body). `endSlideOut` lets the spot go, writes `short`, and Active by then calls `transit` (the site
  re-held as it was). The `'active'` seam's new `'emerging'` branch (`sendOut`) does nothing mid-slide or for a robot
  whose held site the loop does not hold (the station arc's exit, until Task 23), else `transit` from `short`. With no
  ready site, nothing yet (Task 19). RED first: a describe of 17 (all failing on the missing export): the site, job,
  `siteId`, `'emerging'` and the park's spot held at once; the timeline (scope, seconds), the body shown at `hidden`
  before any progress and on `sine.out` after, never faded or scaled, the spot held through it; still Undocking at the
  end, it waits at `short` with the spot let go and the site held, and `'active'` then starts the swim at once and the
  job on arrival; `'active'` mid-slide lets the slide finish, the swim from `short` at its end; a spot held at the
  park's spot sends it to another (added from the review); no other robot takes the site mid-slide; back row → front
  site and front row → back site, each row written and scaled, the second asking for no switch point; no body; a
  second call mid-slide and once at `short`; a Docked, an Active and an in-view Undocking robot; no loop, an unknown
  robot, another locale; stop; Strict Separation. Mutants, all killed: the spot searched from where it hid (8 tests),
  the site not held until `'active'` (4), the body shown at `short` (1), the swim started before the slide ends (1),
  the row left as it was (2), and two more: the layer written with the row's scale left unset (2), the search with
  nothing taken (1). Verification: `workLoop.test.ts` 265 passed; `build:types` clean; lint 0 errors, the 4 known
  warnings. Reviewer: APPROVE twice; the second pass's nit (an assertion after stop that always passed) removed. For
  Crawford, not acted on (outside this task's files): `heldJobs` (`siteChoice.ts`) counts only Active robots, so a
  robot coming out with its job held does not count toward the others' variety through the Undocking bar.

- [x] **Task 19: `workLoop.ts` — the slide out with no ready site**

  **Description:** With no ready site at its cue, the robot emerges toward the nearest site's park (ready or not):
  the spot is found from that park in that site's row, nothing is held and no job is written; at `'active'` it swims
  to the park and decides on arrival, as a robot with no ready site does (spec §1.6 step 1; §7.2 Q4).

  **Proof:** RED test — `src/systems/workLoop.test.ts`: with every site held, `emergeOnBar` slides the robot out
  beside the nearest site's park with no site held and no job; at `'active'` it swims to that park and then waits
  or takes a site that has come ready.

  **Acceptance criteria:**
  - [x] The robot never emerges next to where it hid when its sites are elsewhere (§7.2 Q4).
  - [x] No site is held by a robot that was given none.

  **Mutants:** the robot left `'offstage'` when nothing is ready; the nearest ready-or-not site held; the spot
  searched from the hidden position.

  **Verification:** `npx vitest run src/systems/workLoop.test.ts`

  **Dependencies:** Task 18.

  **Files:** `src/systems/workLoop.ts`, `src/systems/workLoop.test.ts`

  **Estimated scope:** S

  **Done (2026-12-25), on `feature/robots-out-of-sight`:** `slideOut` with no ready site falls back to `nearestSite`
  (the site whose park is nearest the robot's centre, ready or not, ties to the earlier; null in a world with no site,
  when nothing happens and the robot stays `'offstage'`). The spot is `planFromPark` from that site, in its row, held
  until the slide ends as in Task 18; no `siteState`, no `siteId`, no job; the site goes in the loop's new `headedFor`
  map. `setOff` (the slide's end when Active, and `sendOut` at `'active'` once it waits at `short`): headed, the entry is
  dropped and it swims to the park in the site's row, `'transit'` with no site, then `next` (a site come ready, else a
  wait); else `transit` to its held site as before. `adopt` drops the entry with the spot. RED first: a nested describe
  of 9 (7 failing on nothing happening; the no-site world passing, as pinned): beside the park in its row, `'emerging'`,
  nothing held, no job; a front-row robot toward a resting back-row site comes out in the back row at its scale; at
  short, `'active'` swims it to the park holding nothing and it waits there; the site come ready by its arrival is
  taken; `'active'` mid-slide; of several held sites the nearest, not the first; re-mounted mid-slide, the next slide
  out to the ready site works it (added from the review); no site at all; Strict Separation. Mutants, all killed: left
  `'offstage'` (7 tests), the nearest site held (4), the spot searched from where it hid (5), and two more: the first
  site, not the nearest (1), `setOff` ignoring `headedFor` (4). Verification: `workLoop.test.ts` 274 passed;
  `build:types` clean; lint 0 errors, the 4 known warnings. Reviewer, first pass CHANGES NEEDED: a must fix (a re-mount
  left `headedFor` behind, so a later slide out to a ready site swam on the headed path and the site stayed held by the
  robot), RED then fixed in `adopt`; a local `work` that shadowed `work()` renamed. Second pass CHANGES NEEDED: its must
  fix (the back-row fixture would throw) did not hold, the test ran green, but the fixture leaned on the switch point's
  place, so r2 now starts in the site's row (Crawford's call); the `adopt` comment reflowed. For Crawford, not acted on:
  a robot waiting at `short` that goes back to Docked without turning Active keeps its `headedFor` entry, as Task 18's
  keeps its held site.

- [x] **Task 20: `stageCues.ts` — the slide out's cue**

  **Description:** Per tick, for each Undocking robot that is `'offstage'`: `emergeOnBar(id, (hold × 16 −
  at.sixteenth) × tick + AudioEngine.secondsUntilHeard(time))`, the seconds until its entrance is heard (spec §1.5
  step 3). Once the robot is `'emerging'` it gets none.

  **Proof:** RED test — `src/systems/stageCues.test.ts`: an Undocking `'offstage'` robot gets one
  `emergeOnBar(id, s)` with `s` to its entrance heard, on the bar's own tick and (when first seen a tick late) with
  one tick less; an `'emerging'` robot gets none; a Docked `'offstage'` robot gets none.

  **Acceptance criteria:**
  - [x] The slide ends when the entrance is heard, whichever tick sees the robot (spec §1.5, §1.1).
  - [x] The robot is silent throughout: nothing here schedules a sound for it (spec §3 "Never").

  **Mutants:** the slide out timed to the Undocking bar's end as scheduled, not the entrance as heard
  (`secondsUntilHeard` dropped); the cue sent every tick; the cue sent to a Docked robot.

  **Verification:** `npx vitest run src/systems/stageCues.test.ts`

  **Dependencies:** Task 18.

  **Files:** `src/systems/stageCues.ts`, `src/systems/stageCues.test.ts`

  **Estimated scope:** S

  **Done (2026-12-25), on `feature/robots-out-of-sight`:** each tick, an Undocking robot that is `'offstage'` with a
  hold gets `emergeOnBar(id, (hold × 16 − at.sixteenth) × tick + lead)`, the lead the tick's `secondsUntilHeard` already
  read for the hide. Once, because the loop writes `'emerging'` as the slide starts; no record of its own, so a robot the
  loop leaves `'offstage'` (no site in the world) is told again next tick. Nothing for it sounds here. RED first: a
  describe of 21 (8 failing on no cue; the 13 told-nothing guards passing, as pinned): the Undocking bar's own tick, the
  whole bar plus the lead; a tick late, one tick less; a hold a bar further on; once only; `'emerging'` told nothing; the
  tick's own length at another tempo; Docked, Active and Recalled `'offstage'` told nothing; Undocking but `'leaving'`,
  `'hiding'`, `'transit'`, `'working'` or `'waiting'` told nothing; no hold told nothing; each its own; told again when
  left `'offstage'`; silent (no fade, cancel or slide in, soloed too); no position or tick length. Mutants, all killed:
  `secondsUntilHeard` dropped (6 tests), the cue every tick (8), the cue to a Docked robot (1; the each-its-own test's
  Docked robot then given a hold so it catches it too). Verification: `stageCues.test.ts` 73 passed; `build:types`
  clean; lint 0 errors, the 4 known warnings. Reviewer, first pass APPROVE; its one nit (a long line) is the file's
  existing Prettier state, which failed before the change too, so not acted on.

- [x] **Task 21: `workLoop.ts` — the missed cue**

  **Description:** `'active'` on a robot that is still `'offstage'` (and `next()` on one that is Active and
  `'offstage'`): it emerges at once over half a bar, `EXIT_FADE_MIN_STEPS` sixteenths at the live tempo (`bpm` from
  `useAudioStore`, as `work` reads it), by Task 18's steps, then goes to work. It is heard as it comes out: it is
  Active, so the dock's silence does not cover it (§7.1 A14). `exitStation` loses its last seam caller here.

  **Proof:** RED test — `src/systems/workLoop.test.ts`: `'active'` on an `'offstage'` robot plays a slide of
  `8 × 60 / bpm / 4` seconds from `hidden` to `short` and then swims to its site; at another tempo the seconds
  follow.

  **Acceptance criteria:**
  - [x] The missed cue of spec §1.6: half a bar, then to work.
  - [x] No station arc plays on any `'active'` seam.

  **Mutants:** the robot shown at once with no slide; a fixed second count in place of the tempo's; the robot left
  hidden.

  **Verification:** `npx vitest run src/systems/workLoop.test.ts src/systems/workLoop.integration.test.ts`

  **Dependencies:** Task 19.

  **Files:** `src/systems/workLoop.ts`, `src/systems/workLoop.test.ts`, `src/systems/workLoop.integration.test.ts`

  **Estimated scope:** S

  **Done (2026-12-25), on `feature/robots-out-of-sight`:** `missedCue`: `'active'` on an `'offstage'` robot, and `next()`
  on an Active `'offstage'` one, run Task 18's `slideOut` over `EXIT_FADE_MIN_STEPS × 60 / bpm / 4` seconds, `bpm` read
  from `useAudioStore` at the seam; Active at the slide's end, it sets off for its site. `exitStation` is left only in
  `adopt` (Task 23). Heard as it comes out: `isDockMuted` mutes only Docked and Undocking robots, nothing for the loop to
  do. A world with no site leaves it hidden, as `slideOut` does (a fixture only; commented). RED first: a describe of 9
  (7 failing; the two guards, `next()` on an Undocking robot and an `'active'` mid-cue slide keeping its seconds,
  passing): shown at `hidden`, its site held, half a bar `hidden` → `short` on sine.out, then the swim and work, no arc
  or halo ripple; half a bar at 60, 73 and 200 BPM set after the loop's start; `next()` the same; no ready site toward
  the nearest park; Strict Separation. Four older unit tests that pinned the station arc on these seams rewritten to the
  missed cue (charging, no body, the recall's Strict Separation, the back-row exit with no body). **Found:** nine
  integration runs were red from Task 20 (1c0bd06f), whose Verification ran only `stageCues.test.ts`: they still pinned
  the robot leaving its station on the Active bar and a second `'spawn'` arc; re-pinned to the slide out starting on the
  Undocking bar's first sixteenth (spec §1.5 step 3) and one `'spawn'` (adopt's). Mutants, all killed: no slide (9
  tests), a fixed 110 BPM count (3), left hidden (1). Verification: `workLoop.test.ts` + `workLoop.integration.test.ts`
  308 passed; `build:types` clean; lint 0 errors, the 4 known warnings. Reviewer, two passes APPROVE: from the first, a
  loose `transit`/`working` assertion pinned and the no-site comment added; from the second, the no-body test finishes
  its swim (it had passed by the fixture's `short` lying at the park), `emergeOnBar`'s stale "no caller" doc and a
  wrap fixed.

### Phase 7: The world's first bar, mounts and the camera

- [x] **Task 22: `spawnSystem.ts`, `workSites.ts` — `placeRosterAtStart`**

  **Description:** `eligibleSites` moves from `workLoop.ts` to `workSites.ts` as `eligibleWorkSites(actors,
  { backHosts })`; the loop calls it. `placeRosterAtStations` becomes `placeRosterAtStart`: in roster order each
  Active robot takes a first site with `chooseNextSite` (the world's eligible sites with `BACK_HOSTS_ENABLED`, sites
  already taken marked not ready, `rand` = `Alea(\`${localeId}:first-sites\`)`, its centre its seeded spawn point)
  and is written at that site's park (`positionForCentre`), in that site's row (`layer`), with its job and `siteId`,
  `'transit'`. Each Docked robot is `'offstage'` at its seeded spawn point (`generateSpawnPosition`). No `stationId`
  is written. The song start's two moves are written as today. `spawnRobot`'s default activity becomes Active →
  `'waiting'`, Docked → `'offstage'`.

  **Proof:** RED test — `src/systems/spawnSystem.test.ts`: a fresh roster has every Active robot at the park of a
  distinct eligible site, in that site's row, with a job that site hosts, `'transit'`; every Docked robot
  `'offstage'` below the world; no robot has a `stationId`; the same world gives the same placement twice; more
  Active robots than sites leaves the extra `'waiting'` at its spawn point.

  **Acceptance criteria:**
  - [x] The placement of spec §1.6 "The world's first bar" (intent Q5; §7.1 A10).
  - [x] Deterministic per world.
  - [x] `spawnSystem.songStart.test.ts` passes with only the activity names and positions changed.

  **Mutants:** two Active robots on one site; an unseeded `rand`; a back-row site's robot left in the front row; a
  Docked robot placed at a site.

  **Verification:** `npx vitest run src/systems/spawnSystem.test.ts src/systems/spawnSystem.songStart.test.ts
  src/systems/workLoop.test.ts`

  **Dependencies:** Task 9.

  **Files:** `src/systems/spawnSystem.ts`, `src/systems/spawnSystem.test.ts`,
  `src/systems/spawnSystem.songStart.test.ts`, `src/systems/workSites.ts`, `src/systems/workLoop.ts`

  **Estimated scope:** M

  **Done (2026-12-25), on `feature/robots-out-of-sight`:** `eligibleWorkSites(actors, { backHosts })` and `layerOf`
  moved from `workLoop.ts` to `workSites.ts`; the loop calls both. `placeRosterAtStart`: in roster order each Active
  robot runs `chooseNextSite` from its centre at its seeded spawn point (`robotCentre`) over the world's eligible sites
  (`BACK_HOSTS_ENABLED`), those already taken not ready, `rand` = `alea(\`${localeId}:first-sites\`)`, and as
  `heldJobs` the jobs earlier robots took (not named in the task or spec; they hold them as `'transit'`, and it stays
  seeded); written at the site's park, `layer` its row, its job and `siteId`, `'transit'`. No site free: `'waiting'`
  where it spawned. Docked: `'offstage'` at its spawn point. No `stationId`; `stations.ts` is no longer imported.
  `spawnRobot` defaults Active → `'waiting'`. RED first: a describe of 9, replacing the station describe (8 failing,
  plus the lone-spawn assertion; the one-write and unknown-locale tests kept): each Active robot at a distinct
  eligible site's park, in its row, with a job it hosts, `'transit'`, over 8 grid worlds (some in the back row);
  Docked `'offstage'` at `generateSpawnPosition(noiseMap, i)` below the world, no site or job; no `stationId`; two
  sites kept, so the later Active robots in roster order wait at their spawn points; the same three worlds placed the
  same twice across `vi.resetModules`; the JSON round trip; a lone spawn `'waiting'` / `'offstage'`.
  `spawnSystem.songStart.test.ts`: `'emerging'` → `'waiting'` and the title (those worlds have no actors). **Beyond the
  Files line**, forced by the change: `worldTransition.test.ts`'s "assigns no job at load" re-pinned to a job only with
  a first site, and `ChargingStation.test.tsx`'s fresh-roster test re-pinned to no station lit and no robot given one
  (that file goes in Task 29). Mutants, all killed: two robots on one site (2 tests), `Math.random` for `rand` (1), a
  back-row site's robot in the front row (1), a Docked robot placed at a site (2). Verification: 621 passed; the 15
  other roster-spawning test files plus `workLoop.integration` and `stageCues` green; `build:types` clean; lint 0
  errors, the 4 known warnings. Reviewer, APPROVE; its two nits (the two files beyond the Files line, the `heldJobs`
  input) recorded here. For Task 23: until then `onRobotMounted` with no loop still runs `hideAtStation` on a Docked
  robot, which writes a `stationId` and moves it to a port.

- [x] **Task 23: `workLoop.ts` — adopt and mount with no station**

  **Description:** `onRobotMounted` with no loop hides only `'offstage'` robots and leaves the rest shown where they
  stand. `adopt`: Docked or Undocking and `'offstage'` → hidden where it is (`autoAlpha: 0`); Active or Recalled →
  its row's scale set, shown, and it decides from where its body is (an Active `'transit'` robot at its park keeps
  its job there: `chooseNextSite` keeps a job at the nearest ready site hosting it, distance 0); `'emerging'` → shown
  at its position and decides; `'hiding'` → decides (a fresh leave for a Recalled robot). `hideAtStation`,
  `exitStation`, `stationArc`, `sqrtEase`, the `station-` key prefix, `loop.stations` and the imports of
  `stations.ts`, `stationRipple.ts` and `getArcDecorator` go. The file's header comment is rewritten to the new
  cycle.

  **Proof:** RED test — `src/systems/workLoop.test.ts`: mounted with no loop, an `'offstage'` robot is hidden and an
  Active `'transit'` robot is visible at its park; at `startWorkLoop` that robot holds its site and starts its job
  with no swim; a Docked `'offstage'` robot stays hidden where it is; an adopted `'hiding'` Recalled robot leaves
  afresh. The full-cycle Strict Separation pin runs spawn at a site, work, recall, a fitting job, a bob, leave, hide,
  `'offstage'`, the slide out, `'active'`, and a turn-back, with no `AudioEngine` function called.

  **Acceptance criteria:**
  - [x] The mounts and adoptions of spec §1.6 "The world's first bar" and "Adopt".
  - [x] `workLoop.ts` imports nothing from `stations.ts`, `stationRipple.ts` or the arc decorator.
  - [x] The loop never touches `AudioEngine` through a full cycle (spec §3 "Always").

  **Mutants:** an Active robot hidden at mount (the still world empty); an `'offstage'` robot shown at adopt; the
  adopted robot at its park swimming away to another site; an `AudioEngine` call added to the slide's end.

  **Verification:** `npx vitest run src/systems/workLoop.test.ts src/systems/workLoop.integration.test.ts
  src/systems/worldTransition.test.ts`

  **Dependencies:** Task 21, Task 22.

  **Files:** `src/systems/workLoop.ts`, `src/systems/workLoop.test.ts`, `src/systems/workLoop.integration.test.ts`,
  `src/components/robot/Robot.tsx` (comment)

  **Estimated scope:** M

  **Done (2026-12-25), on `feature/robots-out-of-sight`:** `onRobotMounted` with no loop hides only an `'offstage'`
  robot, where it is (`hideWhereItIs`: `autoAlpha` 0 at its store position, nothing written); the rest stay shown.
  `adopt`: legs, site, spot and `headedFor` dropped as before; `'offstage'` and Active → the missed cue (as `next()`
  does); `'offstage'` otherwise → hidden where it is, its deadline dropped; any other activity → its row's scale set,
  `autoAlpha` 1, and `resume(settle(...))` (an Active `'transit'` robot at its park keeps its job there through
  `chooseNextSite`, a zero-length swim, and works). `hideAtStation`, `exitStation`, `stationArc`, `sqrtEase`,
  `occupancy`/`OCCUPYING`, `portPosition`, `isDockedOrUndocking`, `loop.stations`, the `station-` key prefix, the forced
  front row, the body's `scale: 1` reset (only the arc scaled the body) and the imports of `stations.ts`,
  `stationRipple.ts`, `getArcDecorator`, `ArcKind` and the three `STATION_*` constants are gone; `writeTo` folded into
  `write`; the header rewritten to the new cycle; Robot.tsx's two comments. **Departs from the Description's wording**
  (the reviewer's nit; Crawford's to veto): a Recalled `'offstage'` robot (between its slide's end and its dock) is
  hidden, not shown and decided (shown, it would come out from behind cover only to hide again), pinned by its own test;
  an Active `'offstage'` one takes the missed cue rather than being shown in place. RED first: a describe of 10 replacing
  the station `onRobotMounted` describe (the first bar mounted with no loop; `startWorkLoop` keeps r1's job at its park
  with no swim, r2 hidden and unwritten; a Docked/Undocking `'offstage'` re-mount hidden where it is; an adopted Active
  `'emerging'` robot shown and to a site, no halo ripple; an adopted `'hiding'` Recalled robot leaves afresh; a late
  Docked robot leaves in its own row; the restart and other-locale tests kept, station-free), edges re-pinned (a Docked
  re-mount mid-transit leaves late; Active `'offstage'` takes the missed cue; a stale `siteId` dropped; a Docked robot in
  view mounted before the loop left as it stands; a Recalled `'offstage'` adopt stays hidden), and the full-cycle Strict
  Separation pin rewritten to the Proof line's cycle; 11 failing before the change. Removed with the behaviour they
  pinned: the exit arc, its ripple, its reduced-motion fade, `stop` killing station arcs, "recalled while exiting", the
  port-not-centre and nearest-free-station tests, the station-exit copy test (the plain back → front one kept), and
  Task 34b's back-row exits (its two station-free tests kept, the describe renamed). Re-pinned: a Docked back-row robot
  in view leaves in the back row (plus one `'offstage'` hidden in it); the last-bar record and the held spot dropped by
  a mount that hides a Docked `'offstage'` robot; Task 19's re-mount mid-slide out (now shown, leaves late, turns back at
  `'active'` and works the rested site). `workLoop.integration.test.ts`: the trace starts `'transit'` and the decorator
  is never called. Mutants, all killed: an Active robot hidden at mount (2 tests), an `'offstage'` robot shown at adopt
  (4), the robot at its park swimming off (1, once r3 was given the same job so a robot that lost its own draws b's), an
  `AudioEngine` call at the slide out's end (1), plus a Recalled `'offstage'` robot sent to decide (1). Verification:
  414 passed; the loop-adjacent files (Robot ×4, OceanScene.clicks, boardWorld, powerController.world, ChargingStation,
  stageCues, spawnSystem) green, 996 in all; `build:types` clean; lint 0 errors, the 4 known warnings. Reviewer, APPROVE
  twice; first-pass nits acted on (the Recalled test; the vacuous checks in the new tests removed). Left: the
  `station-r1` / `stationId` checks in earlier tasks' tests (Task 29), the integration fixture's `stationId` (Slice C).
  **Open for Crawford:** an Undocking robot re-mounted mid-slide out is `'emerging'`, so adopt shows it and it decides
  — late, it swims back toward cover, then turns round at `'active'`; the spec's slide out instead has a still-Undocking
  robot wait in view for `'active'`. Built to the literal "decides"; hold in view instead?
  **Ruled 2026-12-25:** the Recalled `'offstage'` adopt stays hidden ("keep it hidden"; spec §1.6 Adopt amended to
  match); the Undocking re-mount mid-slide out holds in view ("hold in view": Task 23a).

- [x] **Task 23a: `workLoop.ts` — an Undocking robot adopted mid-slide out holds in view (ruled 2026-12-25)**

  **Description:** Crawford's ruling on Task 23's second open ask; spec §1.6 "Adopt" is amended to match. `adopt` takes
  an `'emerging'` robot that is still Undocking as the slide out's end would leave it: its legs dropped and its site,
  spot and `headedFor` given up (as today), its row's scale set, shown where its body is, its position written
  (`settle`), `'emerging'` kept, and no decision: it waits in view for the `'active'` seam. Re-mounted partway through
  the slide it holds wherever the slide was cut, partly behind cover or not; it stays silent until its entrance either
  way (§1.7). At `'active'`, `sendOut` finds no slide running, nothing headed for and no site held (adopt gave them
  up), and decides from where it is (`resume(loop, settle(loop, robot))`): a ready site, a swim to the nearest site's
  park, or a wait, as any Active decision. An `'emerging'` robot that is Docked or Recalled at adopt (its Undocking cut
  short) still decides, which for it is a fresh leave, as today. The slide out's own end (`endSlideOut`) and `sendOut`
  after a slide that ran to its end are unchanged.

  **Proof:** RED test — `src/systems/workLoop.test.ts`:
  - An Undocking robot re-mounted mid-slide out is shown where its body is, `'emerging'`, with no leg started and no
    site or spot held; nothing moves it on later ticks, however long it waits.
  - Then `'active'`: it decides from where it is and swims to a ready site (`'transit'`, its site held).
  - The same with no ready site: at `'active'` it heads for the nearest site's park (`headedFor`), as Task 19's robot
    does.
  - A Docked `'emerging'` robot at adopt still leaves, from where it is.
  - Task 23's "re-mounted mid-slide toward a resting site" test (`workLoop.test.ts:4547`) re-pinned: Undocking, it holds
    in view (not "it leaves, late"); Active, unchanged.

  **Acceptance criteria:**
  - [x] Spec §1.6 "Adopt" as amended 2026-12-25: an Undocking `'emerging'` robot is shown where it is and waits for
        `'active'`, which decides from where it is.
  - [x] An adopted Active `'emerging'` robot still decides at once (Task 23's test passes unmodified).
  - [x] A slide out that ran to its end still sends its robot to the site it held at `'active'` (Tasks 18 and 19's
        tests pass unmodified).

  **Mutants:** the held robot decides at adopt (it swims off before `'active'`); `sendOut` returns with nothing held
  (the robot stands in view for ever after `'active'`); a Docked `'emerging'` robot held in view.

  **Verification:** `npx vitest run src/systems/workLoop.test.ts src/systems/workLoop.integration.test.ts`

  **Dependencies:** Task 23.

  **Files:** `src/systems/workLoop.ts`, `src/systems/workLoop.test.ts`

  **Estimated scope:** S

  **Done (2026-12-25), on `feature/robots-out-of-sight`:** `adopt` drops the legs, site, spot and `headedFor` as
  before, sets the row's scale, shows the body and settles it; an `'emerging'` robot still Undocking then returns with
  no decision, so it holds where the slide was cut. `sendOut` settles first, keeps its `headedFor` and held-site
  branches (Tasks 18, 19), and with nothing held decides from where the robot is: a ready site (`transit`), else a swim
  to the nearest site's park, else (a world with no site) a wait. `setOff`'s headed branch moved into `toPark`, which
  the new branch calls too. **Departs from the Description's wording** (the reviewer's nit; Crawford's to veto): the
  Description names `resume`, but `resume` with no ready site bobs in place and never swims to a park, so `sendOut` has a
  branch of its own that gives the three outcomes the Description lists and Proof bullet 3 asks for. It calls `toPark`
  directly rather than setting `headedFor` (the same swim: `setOff` drops `headedFor` before `toPark` on Task 19's path).
  RED first: a describe of 3 in the emergeOnBar suite (re-mounted halfway: shown where the slide was cut, its position
  written there, `'emerging'`, no leg, no site, spot or site hold, and still so after a minute and a later cue; then
  `'active'` swims from there to the ready site, held, and works; a Docked `'emerging'` robot at adopt leaves from where
  it is), plus Task 19's describe: Task 23's "re-mounted mid-slide toward a resting site" re-pinned (Undocking, it holds
  in view; `'active'` after the rest works the site), and the same with the site still resting (`'active'` swims it to
  the park, nothing held, and it waits there). 3 failing before the change; the ready-site `'active'` test and the
  Docked test passed before too, since they pin behaviour that stays. Mutants, all killed: the held robot decides at
  adopt (3 tests), `sendOut` returns with nothing held (3), a Docked `'emerging'` robot held in view (2), plus the swim
  to the park replaced by a wait (1). Verification: 301 passed; `build:types` clean; lint 0 errors, the 4 known
  warnings. Reviewer, APPROVE; nits: the two wording points above (recorded here); the fallback also covers a full slide
  that ends holding nothing, which no path produces (left). Not checked by the reviewer: an Undocking robot turning
  Docked while it holds would stand in view, `'emerging'` (the `'docked'` seam does nothing). A robot waiting at `short`
  after a full slide (Task 18) has the same exposure.
  **Ruled 2026-12-25:** "keep the swim to the nearest park": at `'active'`, a held robot with no ready site swims to
  the nearest site's park, as built; the Description's `resume` is read as the three outcomes it lists.

- [x] **Task 24: `deckCamera.ts` — the camera lets go as the robot slips behind**

  **Description:** `followSubject` ends the follow when its subject is `'hiding'` or `'offstage'` (or gone), in
  place of "Docked". `undockedRobotIds` keeps Active or Recalled robots that are not `'hiding'`, `'offstage'` or
  `'emerging'` (spec §1.8).

  **Proof:** RED test — `src/animation/deckCamera.test.ts`: the follow ends on the tick after its subject turns
  `'hiding'`; a `'leaving'` subject that lands Docked stays followed; the pool leaves out `'hiding'`, `'offstage'`
  and `'emerging'` robots and keeps a Recalled `'leaving'` one.

  **Acceptance criteria:**
  - [x] The two rules of spec §1.8 (§7.1 A9).
  - [x] The follow's time limit, the touch and the edit-return overrides are unchanged.

  **Mutants:** the follow ended at Docked; an `'emerging'` robot in the pool; a `'leaving'` robot dropped from the
  pool.

  **Verification:** `npx vitest run src/animation/deckCamera.test.ts`

  **Dependencies:** Task 9.

  **Files:** `src/animation/deckCamera.ts`, `src/animation/deckCamera.test.ts`

  **Estimated scope:** S

  **Done:** `followSubject` ends the follow when its subject is `'hiding'` or `'offstage'` (or gone), in place of
  Docked, through a small `isOutOfSight`; `undockedRobotIds` keeps Active or Recalled robots that are neither out of
  sight nor `'emerging'`. The header and both docblocks say "slips behind cover" for "docks". RED first: the test
  fixture's robots carry an `activity` (`'transit'` unless given) and a `setActivity` helper; the follow ends on the
  tick after its subject turns `'hiding'` or `'offstage'` (an `it.each`, re-pinning the old "subject docks" test); a
  `'leaving'` subject that lands Docked stays followed; the pool leaves out `'hiding'`, `'offstage'` and `'emerging'`
  and keeps a Recalled `'leaving'` one; the indicator's "clears when the subject docks" re-pinned to `'hiding'`; 5
  failing before the change. The time limit, touch and edit-return tests pass untouched. Mutants, all killed: the follow
  ended at Docked (1), an `'emerging'` robot in the pool (1), a `'leaving'` robot dropped from the pool (1).
  Verification: 144 passed; `build:types` clean; lint 0 errors, the 4 known warnings. Reviewer, APPROVE; two nits,
  left: edit-return's narrower pool (a selected robot that is `'hiding'` or `'emerging'` gets no float) is right by
  §1.8 but unpinned, and the indicator's hiding test overlaps the follow's `it.each` (kept as the indicator's own pin).
  `docs/ANIMATION_SYSTEM.md`'s "until it docks" is Task 35's.

- [x] **Task 24a: `workLoop.ts` — the recalled robot's decision in a module of its own (ruled 2026-12-25: "split the file")**

  **Description:** The leaving checkpoint's review (Consider 4): `workLoop.ts` passed 1,200 lines with Task 17, and the
  recalled robot's decision is a block of its own (`swimSeconds`, `takenIn`, `searchAt`, `planFromPark`, `hold`,
  `planOnArrival`, `takeJobThatFits`, `goOrWait`; Task 17d takes the park-trip cache out). Once Tasks 18 to 23 have
  changed the loop around it, weigh moving it to a module of its own beside `siteChoice.ts`, pure over what the loop
  hands it (the run's cover, spots, clock and sites), with the loop keeping the legs it starts. Crawford said so
  2026-12-25 ("split the file"), before Checkpoint B, so the checkpoint's review reads the split; built after Task 23a,
  so the split moves the loop as it stands.

  **Proof:** Read — a refactor; the loop's tests pass unmodified. No new test.

  **Acceptance criteria:**
  - [x] `workLoop.test.ts` and `workLoop.integration.test.ts` pass unmodified.
  - [x] The new module imports nothing from `workLoop.ts`.

  **Verification:** `npx vitest run src/systems/workLoop.test.ts src/systems/workLoop.integration.test.ts`

  **Dependencies:** Task 23a; Crawford's word (given 2026-12-25).

  **Files:** `src/systems/workLoop.ts`, a new module in `src/systems/`

  **Estimated scope:** M

  **Done:** `src/systems/recallDecision.ts` (300 lines) takes the decision: `goOrWait` returns a `Decision` (`job`,
  `wait` with its seconds and the spot to hold, or `leave` with its search), and `takeJobThatFits` returns the fitting
  job and its planned spot in place of holding and swimming. With it go what it shares with the loop's other choices:
  `swimSeconds`, `takenIn`, `searchAt`/`searchFrom`, `tripTo`, `planFromPark`, `planOnArrival`, `heldSpot` (the box
  `hold` computed), `isReady`, `reachable`, `switchPointFor`, `chooseAmong`, `chooseSite`, the row and box helpers
  (`rowOfRobot`, `rowScale`, `bodyScaleOf`, `hideBoxOf`) and the types `SiteSlot` (still exported from the loop),
  `HeldSpot`, `Found`, `Choice`. It reads only a `Ground` the loop hands it (`groundOf`: the run's sites, site state,
  midground, cover, spots, deadlines, clock and `rand`, with the roster, the live tempo and a `canDissolve` query read at
  the decision), and draws from `rand`; no store, ref or GSAP. The loop (1,241 → 1,092 lines) keeps the legs: `hold`
  is one `spots.set`, `act` carries out a `Decision` in the old order (hold then transit, hold then wait, leave),
  `leave` takes its search from the decision, and `hiddenOf` uses `searchFrom`. No new test (Proof: Read). Verification:
  301 passed, the two files unmodified; `stageCues` and `robotSystems` 176 passed; `build:types` clean; lint 0 errors,
  the 4 known warnings. Reviewer, APPROVE twice; nits: "pure" overstated with `rand` drawn (headers reworded),
  `isReady` undocumented (documented); left: `hiddenOf` builds a whole Ground for its rare search, the `SiteSlot`
  re-export (`getSiteState`'s type), `takenIn`'s roster `some` (12 robots).

### Phase 7a: The review's follow-ups (Checkpoint B's review of Tasks 18 to 24a, 2026-12-25: APPROVE)

The review found nothing required. Its five Considers and three of its nits are taken up here, before the rest of
Checkpoint B. The first Consider is a cost nobody has timed: every slide out searches cover inside the stage cue's
transport callback, and a group's robots are cued on the same tick. Task 24b measures it, as Task 17c measured the
first decision, and anything the numbers ask for is Crawford's call and a new task. The unpinned held jobs at spawn are
Task 24c. The names and the duplicates are Task 24d. The second Consider, that the sim should read `recallDecision.ts`
rather than a copy of spec §1.4, changes tasks not yet built, so Tasks 25 and 26 are amended in place (marked
"Amended 2026-12-25"). Nits left: `hiddenOf`'s fallback search, which nothing in the app reaches (removing it is
Crawford's call), and the per-task Strict Separation pins, which overlap Task 23's full-cycle pin but each walk a
branch of their own.

- [x] **Task 24b: the slide out's cue tick, timed at 4× CPU throttle**

  **Description:** The stage cue tick (`stageCues.ts`'s `onTick`, a transport callback) calls `emergeOnBar` for every
  Undocking robot still `'offstage'`, and each slide out searches cover once (`slideOut`'s `planFromPark`). A group
  comes out whole on one bar line, so its robots are cued on the same tick and their searches run back to back, in the
  callback that schedules the notes. Task 17d's probe timed `next()` alone. By its numbers (one search, a mean of
  4.3 ms and worst 10.5 ms at 4×), four robots cost about 17 ms (worst ~42 ms) and eight about 35 ms (worst ~84 ms),
  against Tone's 100 ms lookahead. A scratch probe outside the repo, rebuilt from Task 17d's (`decision-probe.mjs`;
  method in its Done note), times it on the 13 densest grid worlds:
  - The loop is started on a fake clock with no body mounted.
  - N robots, Undocking and `'offstage'`, are placed below the world at seeded x. N is 1, 4, 8 and 12.
  - `performance.now()` is taken around N `emergeOnBar` calls in a row, which is what one tick does. The tick's own
    store reads are left out: one read per robot.
  - Each N runs twice: with the sites free (each robot gets a ready site), and with every site held (each gets the
    nearest park).
  - Rates 1 and 4, in one session, twice over.

  **Proof:** The run, recorded in this task's Done note and under Results; the probe is described there so it can be
  rebuilt. No test.

  **Acceptance criteria:**
  - [x] Both rates and every N measured in one session, in two runs.
  - [x] The numbers written down whatever they say; no threshold moved. Anything they ask for is Crawford's call.

  **For Crawford, if a tick passes 100 ms (not built):**
  - **A:** set the slide out up off the transport callback. The cue hands the loop its seconds, and the loop starts the
    slide on the next GSAP tick, with the seconds cut by the time passed on its own clock (a `'world'` delayedCall keyed
    `slide-`; visual timing only, it schedules no sound). The searches still share one frame.
  - **B:** one slide out per tick. The rest are cued on the following ticks, each counting from the tick that sees it,
    as §1.5 already allows for a robot seen a tick late. Each later slide is a tick shorter.

  **Dependencies:** Task 24a.

  **Files:** none in the repo (`docs/tasks/ROBOTS_OUT_OF_SIGHT.md` for the record)

  **Estimated scope:** S

  **Done (2026-12-25), at `3884d030` (`src/` as at `919f061a`):** the table is under Results. **No tick passed 100 ms
  at 4× in either run.** The dearest was twelve robots cued together with every site held: a mean of 25 ms, worst
  69 ms. With the sites free, twelve took a mean of about 13.5 ms, worst 25 ms. A slide out's search costs about 1 ms a
  robot at 4× (0.2 ms at 1×), well under the 4.3 ms estimate the Description took from Task 17d. That estimate was a
  whole Recalled decision, with its candidates' swims and switch points; a slide out weighs no fit and asks for no
  switch point. With the sites free the cost grows with N in a straight line, about 1.1 ms a robot. With every site held
  it grows faster than N, from 0.5 ms a robot at N = 1 to 2.1 ms at N = 12. Each of those robots takes the nearest
  site's park, so several likely search one park, each with the earlier robots' spots taken; the probe did not record
  which park each robot searched. In the app twelve robots cannot hold every site of these worlds (61 or 62 sites); a
  robot takes the nearest park when the sites it might take are held or resting (`isReady`'s `readyAt`). The held case
  is the most that path cost on the densest worlds. Sparser worlds were not timed: fewer sites put more robots on each
  nearest park, and robots holding a site hold a spot at its park too, so a group's last robots there could cost more
  each. Neither option above is asked for. At 4× the two runs' means agree within 20% (six of eight within 5%); at 1×
  they differ by 0.1 ms at most.

  **The probe** (`cue-probe.mjs` and `cue-stats.mjs`, the session scratchpad, not kept). It was rebuilt from Task 17d's,
  with the same server, browser, worlds and throttle:
  - **Setup.** `npx vite --port 5199 --strictPort`; `withChrome` (port 9333, `--mute-audio`), a fresh browser per run.
    The page was loaded and left 6 s. Then, at rate 1, the app's modules were imported from `/trace-atlas/src/…`, the
    121 `SIM_SEED_COORDS` worlds added (`addLocale`, `placeDistrict`) and the 13 with the most eligible sites kept
    (`isWorkSiteEligible` with `BACK_HOSTS_ENABLED`; five of 62 sites, eight of 61). Each world's loop was started once
    and stopped, untimed, so its cover masks were built before any timing.
  - **A tick.** A fresh `startWorkLoop` on a fake clock (`now` = 0), with no body mounted, so a slide's timeline is the
    loop's stand-in. The robots were minimal `Robot` objects (as `workLoop.test.ts`'s `robot()` builds them), each
    Undocking and `'offstage'`, its centre 120 px below the world at a seeded x between 100 and 1820. Gem seeds were
    20261004 onward, a different run of them for each start.
  - **What was timed.** `performance.now()` around N `emergeOnBar(id, 2)` calls in a row. The tick's own store reads
    were left out, and so, with no body mounted, was each slide's body work: its `place` (`gsap.set`) and its
    `fromTo` tween in place of the stand-in.
  - **Sites held.** Before the timing, one holder robot per site was cued (`emergeOnBar`) and its `slide-` timeline run
    to its end (`progress(1)`). So every site was held, the holder at rest with its spot let go, as a robot at work holds
    nothing. The timed robots then each took the nearest park.
  - **Checks, every tick of both runs.** Every holder held a site. Every timed robot was `'emerging'`. With the sites
    free each timed robot had a site; with them held none had.
  - **The order.** N = 1, 4, 8 and 12, free then held, each from three starts per world (39 ticks a cell). One
    discarded warm-up tick at each rate. Rate 1 then rate 4 in one browser, then the same again in a fresh one, one run
    at a time in the foreground. No orphaned `trace-atlas-perf-` Chrome before or after.
  - **The tempo.** The page's audio store held 53 BPM in run 1 and 68 in run 2, never powered on. A slide out reads no
    tempo, so this cannot change the numbers.
  - **The machine.** Crawford's dev server was running on 5173 through the runs, so the machine was not confirmed idle.

- [x] **Task 24c: `spawnSystem.test.ts` — the first bar's held jobs pinned**

  **Description:** `placeRosterAtStart` hands `chooseNextSite` the jobs that robots earlier in roster order took
  (`heldJobs`), so the variety rule spreads the first bar's jobs. Task 22 added this beyond the task's and the spec's
  text, and no test pins it: with `heldJobs.add(choice.job)` removed, `spawnSystem.test.ts`,
  `spawnSystem.songStart.test.ts` and `worldTransition.test.ts` still pass (455; the review's mutant). Pin it, and name
  it in spec §1.6 "The world's first bar". Crawford's to veto: drop it instead and leave the spec as it is.

  **Proof:** Test, a pin (it passes on today's code; the mutant failing is its proof). `src/systems/spawnSystem.test.ts`,
  in the `placeRosterAtStart` describe, over the grid worlds the describe already uses: while a job with a free site
  remains that no earlier Active robot holds, each Active robot's job is one that no earlier robot holds. Before relying
  on it, check that the mutant fails the test on at least one of those worlds. If none does, add a world where it does.

  **Acceptance criteria:**
  - [x] The mutant (`heldJobs.add` removed) fails the new test.
  - [x] Spec §1.6 "The world's first bar" names the jobs earlier robots took as `chooseNextSite`'s held jobs.

  **Mutants:** `heldJobs.add` removed; the held jobs filled from every robot's job, Docked ones included.

  **Verification:** `npx vitest run src/systems/spawnSystem.test.ts src/systems/spawnSystem.songStart.test.ts`

  **Dependencies:** Task 22.

  **Files:** `src/systems/spawnSystem.test.ts`, `docs/specs/ROBOTS_OUT_OF_SIGHT.md`

  **Estimated scope:** XS

  **Done (2026-12-26):** "gives each Active robot a job no earlier Active robot holds, while a job with a free site
  remains unheld", in the first bar's describe over its eight grid worlds. It walks the Active robots in roster order,
  tracking the sites and jobs earlier ones took, and checks each robot that still had an unheld job with a free site
  (more than 16 across the worlds, so not vacuous). It passes on today's code. With `heldJobs.add` removed it fails on
  the first world (-200,-200: a robot took `structuralInspection`, already held). The second mutant, the held jobs
  filled from every robot's job, also fails, but only because it is the first mutant again: at spawn no robot in the
  roster carries a job (`spawnRobot` writes none), so the fill leaves the set empty. Added alongside `heldJobs.add` it
  would change nothing, so it is equivalent at spawn, not a separate kill. Spec §1.6 names the held jobs. Verification:
  339 passed; lint 0 errors (the 4 known warnings); `build:types` clean. Review: APPROVE; two nits, the second mutant's
  equivalence (recorded here) and the boxes (ticked here).

- [x] **Task 24d: `deckCamera.ts`, `recallDecision.ts`, `workSites.ts`, `siteChoice.ts`, `workLoop.ts` — the names and
  the duplicates**

  **Description:** No behaviour.
  1. **One `isOutOfSight`.** `deckCamera.ts`'s `isOutOfSight` (`'hiding'` or `'offstage'`; Task 24) becomes
     `isSlippingBehind`. `robotAudibility.ts`'s `isOutOfSight` (`'offstage'` or `'emerging'`; Task 11), which the
     budget's key reads too, keeps its name.
  2. **The robot's row in one place.** `RobotLayer`, `rowOfRobot` and `rowScale` move from `recallDecision.ts` to
     `workSites.ts`, beside `layerOf`, whose return type becomes `RobotLayer`. `recallDecision.ts`'s header then says
     what it holds besides the recall decision: the loop's site choice (`chooseSite`, `chooseAmong`, `isReady`), a
     site's reach (`switchPointFor`) and the spot search.
  3. **One park.** `parkOf(robot, site)` moves from `recallDecision.ts`, where it is private, to `workSites.ts`. It is
     exported and read by `transit` and `toPark` (`workLoop.ts`), by `recallDecision.ts`, and by `placeRosterAtStart`'s
     `firstPlace` (`spawnSystem.ts`), each of which works out `positionForCentre(site.park, gem)` today.
  4. **One nearest park.** `siteChoice.ts`'s `nearest` is exported, typed over anything with a `park`.
     `workLoop.ts`'s `nearestSite` calls it in place of its own loop, with the same tie rule.
  5. **A test title.** "a Docked 'emerging' robot at adopt (its Undocking cut short)" (`workLoop.test.ts`) gives a
     reason that cannot happen: Undocking only ever steps to Active (`robotSystems.ts`'s `stepSongDocking`). The title
     says instead that it pins adopt's branch for an `'emerging'` robot that is not Undocking. Only the title changes.

  **Proof:** Read: a refactor. The tests pass unmodified but for the one title. No new test.

  **Acceptance criteria:**
  - [x] The test files below pass unmodified but for that title.
  - [x] One function named `isOutOfSight` in `src/`.
  - [x] One place works out a robot's park at a site (`parkOf`), and one loop finds the nearest park (`nearest`).
  - [x] `recallDecision.ts` still imports nothing from `workLoop.ts`, and `workSites.ts` imports nothing from either.

  **Verification:** `npx vitest run src/systems/workLoop.test.ts src/systems/workLoop.integration.test.ts
  src/animation/deckCamera.test.ts src/systems/spawnSystem.test.ts src/systems/siteChoice.test.ts
  src/systems/stageCues.test.ts src/systems/workSites.test.ts`. Before committing, grep for `vi.mock` of `workSites`
  and `siteChoice` (none at the review) and run any file that mocks them.

  **Dependencies:** Task 24a.

  **Files:** `src/animation/deckCamera.ts`, `src/systems/recallDecision.ts`, `src/systems/workSites.ts`,
  `src/systems/siteChoice.ts`, `src/systems/workLoop.ts`, `src/systems/spawnSystem.ts`,
  `src/systems/workLoop.test.ts` (the title)

  **Estimated scope:** S

  **Done (2026-12-26):** `deckCamera.ts`'s set is `isSlippingBehind`; `robotAudibility.ts`'s `isOutOfSight` is the one
  left in `src/`. `RobotLayer`, `rowOfRobot`, `rowScale` and an exported `parkOf` sit in `workSites.ts` beside `layerOf`
  (now typed `RobotLayer`). `workSites.ts`'s two new imports, `gem/polygon` and `sceneToOrbiterLocal`, are leaf modules,
  so it reaches neither `workLoop.ts` nor `recallDecision.ts`. `parkOf` is read by `transit`, `toPark`,
  `recallDecision.ts` and `firstPlace`, and no `positionForCentre(site.park, …)` is left outside the tests' own helpers.
  `siteChoice.ts`'s `nearest` is exported over any iterable of things with a `park`. Its strict `<` keeps the tie rule,
  and `nearestSite` passes it `loop.sites.values()` in insertion order. `sendOut`'s local `nearest` became `closest`, so it
  no longer shadows the import. `recallDecision.ts`'s header names the site choice, a site's reach and the spot search,
  and points to `workSites.ts` for the row and the park. The test title is the only test change. No `vi.mock` of
  `workSites`, `siteChoice`, `recallDecision`, `gem/polygon` or `sceneToOrbiterLocal` in `src/`. Verification: 891
  passed; lint 0 errors (the 4 known warnings); `build:types` clean. Review: APPROVE, no findings.

### Phase 7b: The second review's follow-ups (Checkpoint B's review of Tasks 18 to 24d, 2026-12-26: APPROVE)

The second review read Tasks 18 to 24d as one diff and found nothing required. Crawford asked for its Consider and the
nits worth fixing (2026-12-26: "take care of the consider item and any nits you deem worthy of fixing"): Tasks 24e and
24f. The other nit, splitting `workLoop.test.ts` (4,769 lines) as Task 24a split the source, is left: it is churn in a
file Slice C rewrites in part.

- [x] **Task 24e: `siteChoice.ts` — a robot coming out holds its job**

  **Description:** `heldJobs` counts the jobs of other Active robots that are `'emerging'`, `'transit'`, `'working'` or
  `'waiting'`. `'emerging'` stood for the station arc, which ran once the robot was Active. The slide out runs in the
  Undocking bar (spec §1.6), so a robot coming out is Undocking and its job counts for nobody. A group comes out whole on
  one bar line, its robots cued on one tick in roster order (Task 20), so each slide out's `chooseNextSite` reads none of
  the jobs the robots cued before it took: a group of robots with no job can all draw one job while another job has a
  free site. The world's first bar spreads its jobs (Task 24c); the slide out should too. `heldJobs` also counts an
  Undocking robot that is `'emerging'`: it holds its first site and job from the slide's start (§7.1 A15). Docked and
  Recalled robots, and an Undocking robot in any other activity, still hold nothing. A robot coming out toward the
  nearest park with nothing held (Task 19), or held in view after a re-mount (Task 23a), keeps the job it last worked,
  and that job counts, as it does for an Active robot that waits or swims to a park holding no site. The sim never has a
  robot `'emerging'` while Undocking (its station arc runs on the Active bar), so its numbers do not move. Spec §1.6
  step 1 names the held jobs.

  **Proof:** RED test —
  - `src/systems/siteChoice.test.ts`: `heldJobs` collects the job of an Undocking `'emerging'` robot; an Undocking
    `'offstage'`, `'leaving'` or `'hiding'` robot holds nothing; a Docked or Recalled `'emerging'` robot holds nothing
    (the "not Active" test re-pinned, its Undocking `'emerging'` case moved to the new test).
  - `src/systems/workLoop.test.ts`, in the emergeOnBar suite: two Undocking `'offstage'` robots with no job, cued one
    after the other as one tick cues them, in a world of two sites with one job and a third with another, `rand` 0: the
    first takes the shared job, the second the other job, though the shared job still has a free site.

  **Acceptance criteria:**
  - [x] A group cued on one tick spreads its jobs while a job with a free site is unheld.
  - [x] Spec §1.6 step 1 names an Undocking `'emerging'` robot's job among the held jobs.
  - [x] `lifecycleSim.test.ts` passes unmodified.

  **Mutants:** the Undocking branch removed; every Undocking robot counted, whatever its activity; `'emerging'` counted
  whatever the docking.

  **Verification:** `npx vitest run src/systems/siteChoice.test.ts src/systems/workLoop.test.ts
  src/systems/workLoop.integration.test.ts src/systems/stageCues.test.ts src/systems/lifecycleSim.test.ts`

  **Dependencies:** Task 24d.

  **Files:** `src/systems/siteChoice.ts`, `src/systems/siteChoice.test.ts`, `src/systems/workLoop.test.ts`,
  `docs/specs/ROBOTS_OUT_OF_SIGHT.md`

  **Estimated scope:** XS

  **Done (2026-12-26):** `heldJobs` reads a private `holdsJob`: Active in a holding activity as before, or Undocking and
  `'emerging'`. RED first: the "not Active" test re-pinned to Docked and Recalled (two `'emerging'` cases added, its
  Undocking `'emerging'` case moved out); "collects the job of an Undocking robot coming out" (failing); "ignores an
  Undocking robot in any other activity", `'offstage'`, `'leaving'`, `'hiding'`, and the late `'transit'`, `'working'` and
  `'waiting'` (added from the review); and in the emergeOnBar suite "a group cued on one tick spreads its jobs" (failing:
  r2 took r1's `structuralInspection` though `salvage` had a free site). With two jobs and r1 holding one, r2's unheld
  list is the other whatever the site order or `rand`, so the test cannot pass by coincidence. The sim sets `'emerging'`
  only on Active robots (`exitStation`), so it never meets the new branch. Mutants, all killed: the Undocking branch
  removed (2 tests), every Undocking robot counted (1), `'emerging'` counted whatever the docking (1), and the review's
  Undocking in any holding activity (1, once the late cases were added). Verification: the five files 471 passed;
  `npx vitest related src/systems/siteChoice.ts --run` 72 files, 4,837 passed; no `vi.mock` of `siteChoice`;
  `build:types` clean; lint 0 errors, the 4 known warnings. Reviewer, APPROVE; nits acted on: the late cases pinned,
  `holdsJob`'s comment names the job it last worked for a robot coming out with no ready site. Left for Task 32:
  `siteChoice.test.ts`'s "charging, returning and entering" title and `Robot.ts`'s "stale while charging".

- [x] **Task 24f: `workLoop.ts` — `nearestSite`'s comment**

  **Description:** No behaviour. Since Task 24d `nearestSite` is `siteChoice.ts`'s `nearest` over the run's sites, so its
  docblock's "(ties to the earlier, as chooseNextSite's nearest)" describes a copy that is gone. It says what it calls.

  **Proof:** Read: a comment. No test.

  **Acceptance criteria:**
  - [x] Only the comment changes.

  **Verification:** `npm run build:types`, `npm run lint`.

  **Dependencies:** Task 24d.

  **Files:** `src/systems/workLoop.ts`

  **Estimated scope:** XS

  **Done (2026-12-26):** the docblock says the site is siteChoice.ts's `nearest` over the run's sites, the tie rule
  left to that function's own comment. Proof: read; the diff is the comment's first line. `build:types` clean; lint 0
  errors, the 4 known warnings.

### Checkpoint B: the moves
- [x] `npm run build:types`, `npm run lint`, `npm test`, `npm run build` clean. **Done (2026-12-26), at
      `bc5644a4`:** `build:types` clean; lint 0 errors, the same 4 `react-refresh/only-export-components` warnings in
      `Scenery.tsx` and `gemShape.tsx`; `build` clean (the standing chunk-size and dynamic-import notes). `npm test`:
      412 files, 17,880 passed, 1 skipped, 0 failed, in 326 s; exit 1 from one unhandled error, the known
      `onTaskUpdate` worker timeout (backlog 66), the same in a JSON-reporter run and a default-reporter run.
- **Moved to Checkpoint B2 (2026-12-26).** The dev-server look waits for Phase 7c, since the leave it would watch
  changed: Crawford, watching a large company leave at once, found it "too unnatural" (spec §1.13).
- [x] `/checkpoint-review` of Tasks 18 to 24a (23a included) in a fresh session. **Done (2026-12-25), at `919f061a`
      (`81f6b4d6..919f061a`):** APPROVE, nothing required.
      - Considers: the slide out's cover search runs in the cue tick's transport callback, once per robot cued, a
        group on one tick, and is untimed (Task 24b); the sim should read `recallDecision.ts`, not a copy of §1.4
        (Tasks 25 and 26 amended); two functions named `isOutOfSight` mean different sets, and `recallDecision.ts` holds
        more than its name says (Task 24d); spawn's held jobs are unpinned, the mutant passing 455 tests (Task 24c).
      - Nits taken up in Task 24d: `nearestSite` repeats `siteChoice.ts`'s `nearest`; a robot's park is worked out in
        three places; a test title gives a reason that cannot happen. Nits left: `hiddenOf`'s fallback search (now
        building a whole `Ground`; nothing in the app reaches it), and the per-task Strict Separation pins overlapping
        Task 23's.
      - Closed: Undocking only ever steps to Active (`robotSystems.ts`'s `stepSongDocking`), so Task 19's and Task
        23a's notes about an Undocking robot going back to Docked cannot happen through the tick.
      - Seen, left for Gate 1 and the sim: a late robot that hides on its Undocking bar's last tick is cued with about
        the audio lead, so it slides out in about a tenth of a second, with no half-bar floor as the missed cue has.
      - Ran: `build:types` clean; lint 0 errors, the 4 known warnings; the eight test files the tasks name, 984 passed.
      - **A second review, of Tasks 18 to 24d, 2026-12-26, at `364f811b` (`81f6b4d6..364f811b`):** APPROVE, nothing
        required. Consider: a group cued on one tick does not spread its jobs, since `heldJobs` counts only Active
        robots (raised in Task 18's Done note; Task 24e). Nits: `nearestSite`'s docblock (Task 24f); `workLoop.test.ts`
        not split as the source was (left). FYI: Task 24b's numbers time the searches, not the whole tick (no body
        work, no React render of the writes, sparser worlds untimed); a `perf:trace` of a group entrance at Gate 1
        would close it. Three mutants run, all killed. Ran: `build:types` clean; lint 0 errors, the 4 known warnings;
        the nine test files the tasks name, 1,039 passed.
- [x] Task 24b's numbers read by Crawford; any task they ask for written before Gate 1. **Done (2026-12-26):**
      Crawford: "I accept the numbers." No task asked for; neither option (A, B) is built, the sparser worlds stay
      untimed, and the whole-tick `perf:trace` stays the second review's suggestion for Gate 1, not a written step.

### Phase 7c: Leaving after the music (ruled 2026-12-26, spec §1.13)

Crawford watched a large company leave at once and found it "too unnatural": every robot got in position beside
cover and slid behind on the same bar line. His ruling: a robot sings its last note, finishes its job if it is doing
one, powers down its lights, then swims behind the nearest building or past the nearest screen edge. His answers:
the power-down is the battery dim at its deepest; each exit's bar line rolls fade or play to the end from the seed; a
seeded pause of 0 to 2 s spreads a group; coming back mirrors it. Spec §1.13 is the rule. These tasks replace the
deadline Tasks 12 to 17d built (§1.4) with the leave after the music. The order keeps the suite green at each step:
first the silence, then the power handle, then `goHome` on its own, then the switch that uses them, then the way back,
the camera and adopt. The old code is deleted last, once nothing reaches it.

- [x] **Task 24g: `robotAudibility.ts`, `audioBudgetSystem.ts` — the dock's silence begins at the dock**

  **Description:** `isDockMuted(docking)` is Docked or Undocking, whatever the activity (spec §1.13 step 2). Its
  `activity` parameter goes, and so does `isOutOfSight`'s use in the budget's key, which reads the docking alone.
  Every caller is updated: `isRobotAudible`, `isRobotEmitting`, `companySeats.ts`, `boardWorld.ts`,
  `audioBudgetSystem.ts`. If `activity` is left unused in `isRobotAudible`'s signature, it goes too, with its callers.
  Today's late robot (Docked, still `'leaving'` or `'hiding'`) becomes silent at the dock. Run `boardWorld.test.ts`
  and say in the Done note what the board's report now shows for a Docked robot in view.

  **Proof:** RED test —
  - `src/utils/robotAudibility.test.ts`: `isDockMuted` is true for Docked and Undocking in every activity, and false
    for Active and Recalled in every activity; Mute and Solo as before; an Active `'emerging'` robot (a missed cue) is
    heard.
  - `src/systems/audioBudgetSystem.test.ts`: a Docked `'leaving'` robot is in `mutedIds`; the key does not change on
    an activity move alone.

  **Acceptance criteria:**
  - [x] Nothing reads an activity to decide the dock's silence.
  - [x] `boardWorld.test.ts` passes, and the Done note says what its report shows now.

  **Mutants:** Undocking left out; the old `isOutOfSight` gate kept for Docked; the key still carrying the activity
  bit.

  **Verification:** `npx vitest run src/utils/robotAudibility.test.ts src/systems/audioBudgetSystem.test.ts
  src/engine/companySeats.test.ts src/board/boardWorld.test.ts src/systems/stageCues.test.ts
  src/systems/workLoop.test.ts`

  **Dependencies:** Task 24f.

  **Files:** `src/utils/robotAudibility.ts`, `src/utils/robotAudibility.test.ts`, `src/systems/audioBudgetSystem.ts`,
  `src/systems/audioBudgetSystem.test.ts`, `src/engine/companySeats.ts`, `src/board/boardWorld.ts`, and the callers
  `build:types` names

  **Estimated scope:** S

  **Done (2026-12-26):** `isDockMuted(docking)` is Docked or Undocking; `isOutOfSight` is gone from
  `robotAudibility.ts` (deckCamera.ts's own stays, for Task 24m), and so is `activity` from `isRobotAudible` and
  `isRobotEmitting`. Their callers pass the docking alone: AudioEngine.ts, audioDiagnostics.ts, useRobotMeta.ts,
  MetaBox.tsx, companySeats.ts (`SeatRobot` drops `activity`), boardWorld.ts and the budget, whose key is
  `id:audioMode:docking`. The board's report now marks every Docked or Undocking robot `muted`, whatever it is doing:
  a Docked robot in view reads `docked/leaving muted` from its Docked landing, where it read `faded` (its exit faded)
  or nothing before. `boardWorld.test.ts` passes; its own expected `muted` now reads the docking alone (its spawned
  roster has no Docked robot in view, so it does not tell the two rules apart; the unit and budget tests do). Tests
  that pinned backlog 84's rule (a homebound Docked robot heard) are rewritten to §1.13 in `useRobotMeta`, `MetaBox`,
  `audioDiagnostics`, `AudioEngine` and `companySeats`; the companySeats case for an undefined activity went with the
  input, its every-activity case covering it. Robot.ts's two docblocks no longer say audio reads `'offstage'`.
  Mutants: Undocking left out (8 tests fail), the gate kept for a Docked robot in the budget's `mutedIds` (3 fail), the
  key's activity bit kept (1 fails), each put back. Ran: the Verification files plus `workLoop.integration.test.ts`
  and `songSingers.test.ts`, 831 passed; the 21 files that touch audibility, 3,011 passed; `build:types` clean; lint 0
  errors, the 4 known warnings. Review: APPROVE, nits only (a test repeating a case the Proof names, kept).

- [x] **Task 24h: `robotMotionRegistry.ts`, the world body — the power handle**

  **Description:** The world body registers a power handle with the motion registry, as `useOrbiterMotion` registers
  its lock (spec §1.13 step 4): `down(seconds)`, `up(seconds)` and `set(level)`, level 1 lit and 0 at the floor. Its
  tween is a `'world'` timeline keyed `power-${robotId}`, killed on unmount. It takes the lights' opacity to 0.1 of
  their level and the facets' contrast to `GEM_BATTERY_CONTRAST_FLOOR`, and back, with no React render per frame and
  nothing written to the store. The battery tiers still apply, and the deeper of the two dims shows. Cards and the
  avatar register nothing. Reduced motion uses the same tween. This task's first finding goes in its Done note: how
  the facets' contrast is tweened (for example a facet-shading layer's opacity, or a CSS variable the palette reads).
  If neither works without a per-frame render, stop and ask. `POWER_DOWN_SECONDS` and `POWER_UP_SECONDS` (1 each)
  join `constants/index.ts`.

  **Proof:** RED test —
  - `src/animation/robotMotionRegistry.test.ts`: a power handle registered for a robot is returned for it, and
    unregistered on unmount.
  - The body's hook test, real GSAP (the `useGSAP` recipe: `gsap.registerPlugin(useGSAP)`): `down(1)` brings the
    lights' opacity to 0.1 of their level after 1 s and the facets to the floor; `up(1)` brings them back; `set(0)` is
    immediate; a card or avatar registers nothing; unmount kills `power-${id}`.

  **Acceptance criteria:**
  - [x] No Zustand write and no per-frame React render from the tween.
  - [x] The battery dim and the power dim combine as the deeper of the two.
  - [x] The way the facets are tweened is in the Done note.

  **Mutants:** the tween writing the store; `set` tweening; the handle registered for a card.

  **Verification:** `npx vitest run src/animation/robotMotionRegistry.test.ts` and the hook's test;
  `src/components/robot/RobotBody.test.tsx` if it exists.

  **Dependencies:** Task 24g.

  **Files:** `src/animation/robotMotionRegistry.ts` and its test, a hook beside `useOrbiterMotion` and its test,
  `src/components/robot/RobotBody.tsx`, `src/constants/index.ts`

  **Estimated scope:** M

  **Done (2026-12-26):** `usePowerMotion.ts` beside `useOrbiterMotion`. In the world context it registers a
  `PowerHandle` (`down`, `up`, `set`) in a layout effect, so it is there by the parent Robot's mount, as the orbiter
  lock is. `robotMotionRegistry.ts` gains its third map. The tween is a `'world'` timeline keyed `power-${id}` that
  moves a plain level in a ref (1 lit, 0 at the floor) and is killed on unmount. **How the facets are tweened:** the
  tween's `onUpdate` writes two numbers on the root `g.gem` as CSS custom properties, `--gem-light-power` and
  `--gem-facet-power`. RobotGem (outside the Files line, needed for this) gives a power body one flat underlay per
  bevelled part: the outline in the face colour, beneath the facets. Its facet paths read `--gem-facet-power` as their
  opacity, so each facet blends toward the face and its lightness offset (the contrast) scales with it. Its lights sit
  in one `g.gem__lights` that reads `--gem-light-power`. No render and no store write happen per frame. `powerDim`
  divides the battery's own dim back out (lights against `dimOpacity`, facets against `max(dim, floor)`, as
  `batteryFacetContrast` draws them), so the deeper of the two shows. A battery tier change while dark re-applies it.
  The lights' floor is `computeBatteryDimOpacity(0)`. Cards and the avatar get no handle, no underlay and no vars.
  `POWER_DOWN_SECONDS` and `POWER_UP_SECONDS` (1) are in `constants/index.ts`. Mutants: the tween writing the store
  (1 test fails), `set` tweening (3 fail), the handle registered for a card through RobotBody (1 fails), and from the
  review the timeline scope `'ui'` (1 fails); each was put back. Ran: the Verification files plus `RobotGem.test.tsx`,
  139 passed; `src/components/robot` and `src/animation`, 1,764 passed; the screens and world view, 597 passed;
  `build:types` clean; lint 0 errors, the 4 known warnings. Review: APPROVE twice. The first review's nits were taken
  up: the `'world'` scope is now pinned, and the test harness uses a stable `useRef`. Left for Gate 1:
  - Each world body now draws 7 underlay polygons and one group even when lit. The moving layer's cost tracks element
    count, so a perf look is due before Gate 1.
  - While dark, the outer half of each facet's stroke fades to the backdrop, not to the face, and seams between facet
    paths blend twice. This is a faint rim, for his eye.
  - `down(0)` and `up(0)` show on the next GSAP tick, not at once. `set` is the immediate path, which Task 24j should
    note.

- [x] **Task 24i: `workLoop.ts` — `goHome`: finish, pause, power down, swim off**

  **Description:** A new export, `goHome(robotId, seconds, pause)` (spec §1.13 step 3). It is a no-op unless the loop
  is live for the robot, which must be Docked, in view and not already going home. A working robot finishes its job.
  One in transit or bobbing stops where it is, its site released with no cooldown. It waits, lit, until the later of
  `seconds` and its job's end, then `pause` more, as `'powering-down'`. It powers down over `POWER_DOWN_SECONDS`
  (`getPowerHandle(id)?.down`). Then it searches `findHideSpot` in its own row from its body's centre, with the others'
  spots taken, holds the spot, and is `'leaving'` for one swim straight to `hidden`. At the swim's end: `autoAlpha: 0`,
  the spot let go, `'offstage'`. Headless, each step is `timed`. The new activity `'powering-down'` joins
  `RobotActivity`, with a placeholder word in `probe.ts` (Powering down / POWERING DOWN) and its `ACTIVITY_LABELS`
  entry. Nothing calls `goHome` yet: Task 24j wires it.

  **Proof:** RED test — `src/systems/workLoop.test.ts`, a `goHome` suite on a fake clock:
  - A working robot is `'working'` until its job ends, then `'powering-down'`.
  - A robot in transit stops and releases its site with no cooldown.
  - The pause runs from the later of `seconds` and the job's end.
  - The power handle's `down` is called once, before the swim.
  - The swim goes to `hidden` in the robot's own row with no stop at `short`; the spot is held until `'offstage'`, so
    a second robot going home gets another.
  - The end sets `autoAlpha: 0` and writes `'offstage'`.
  - A no-op for a robot that is Active, Recalled, `'offstage'` or already going home.
  - The "never touches AudioEngine through a full cycle" pin passes with `goHome` in the cycle; `stopWorkLoop` kills
    the leg and clears the spot.

  **Acceptance criteria:**
  - [x] `goHome` reads no transport; its timelines call no engine.
  - [x] `content.test.ts` passes with the new word.

  **Mutants:** the pause counted from `seconds` alone, ignoring the job; the swim stopping at `short`; the spot not
  held; a transit robot starting its job.

  **Verification:** `npx vitest run src/systems/workLoop.test.ts src/systems/workLoop.integration.test.ts
  src/content/content.test.ts src/systems/siteChoice.test.ts`

  **Dependencies:** Task 24h.

  **Files:** `src/systems/workLoop.ts`, `src/systems/workLoop.test.ts`, `src/types/Robot.ts`,
  `src/content/copy/probe.ts`, `src/data/robotSelectionConfig.ts`, `src/constants/index.ts`
  (`GO_HOME_PAUSE_MAX_SECONDS`)

  **Estimated scope:** M

  **Done (2026-12-26):** `goHome(robotId, seconds, pause)` is exported. The loop keeps a runtime `homeward` map (the
  heard bar line on the loop's clock, and the pause), because a robot finishing its job is still `'working'`, so its
  activity can't say it is going home. A working robot keeps its job: the job's end releases the site with its usual
  cooldown and calls `next()`, which sees `homeward` and starts the pause. Any other robot stands still at once
  (`standStill`: its legs killed, its site given up with no cooldown, written where its body is). The pause is
  `'powering-down'`, `max(0, at − now) + pause` long. A wait of 0 powers down at once, not on a zero-length step, since
  GSAP completes one the moment it plays. The power-down calls `getPowerHandle(id)?.down(POWER_DOWN_SECONDS)` and waits
  as long. Both steps are `home-${id}` (a `'world'` `timed`, with a body or without), in the loop's and the legs' key
  prefixes, so stop and adopt kill them. The swim off is `searchFrom` in its own row, the spot held, `'leaving'`, one
  `swimTo` to `hidden`. At its end: `autoAlpha` 0, the spot and `homeward` let go, `'offstage'`. Adopt drops `homeward`.
  `'powering-down'` joins `RobotActivity`, with Powering down / POWERING DOWN in `probe.ts`.
  `GO_HOME_PAUSE_MAX_SECONDS` (2) is in the constants, unused until 24j. `robotSelectionConfig.test.ts` (not on the
  Files line) now pins eight activities. The full-cycle Strict Separation pin ends with a going home. Mutants: the pause
  counted from `seconds` alone (2 tests fail), and the job ignored altogether (6 fail); the swim stopping at `short`
  (7 fail); the spot not held (2 fail); a transit robot let swim on to its job (7 fail). Each was put back. Ran: the
  Verification files plus `robotSelectionConfig.test.ts`, 504 passed; RobotScreen, RosterTile, lifecycleSim,
  deckCamera and stageCues, 639 passed; `build:types` clean; lint 0 errors, the 4 known warnings. Review: APPROVE
  twice, nits only. The first review's stale `stopWorkLoop` docblock is fixed. Left for later tasks:
  - An `'active'` landing on a robot going home leaves its `homeward` entry, so it would pause at its job's end. Task
    24k (called back mid-leave) must clear it.
  - Adopting a `'powering-down'` robot still decides by the old `goOrWait`. That is Task 24m's.
  - `endHome` does not drop `lastBarAt`, which `lastBarIn`'s docblock says goes at `'offstage'`. Nothing reaches this
    before 24j, and 24n deletes `lastBarAt`.

- [x] **Task 24j: `stageCues.ts`, `workLoop.ts` — the switch: the exit's roll and going home**

  **Description:** The cue tick stops calling `lastBarIn` and `hideOnBar` (spec §1.13 steps 1 and 3):
  - **The roll.** On the first tick it sees of a Recalled robot's last bar with at least `EXIT_FADE_MIN_STEPS` left,
    `Alea(\`${localeId}:exit-fade:${hold}\`)() < EXIT_FADE_ODDS` (0.5) starts `scheduleExitFade` to the bar line (not
    for a soloed robot); otherwise there is no fade. A Solo mid-fade cancels it.
  - **Going home.** The first tick that sees a Docked robot in view calls `goHome(id, seconds, pause)`, with `seconds`
    to its hold's bar line as heard and `pause` its seeded draw over `GO_HOME_PAUSE_MAX_SECONDS`.

  In the loop, a Recalled robot is decided as an Active one: `next()` and the arrival check take no Recalled branch.
  The old code is unreachable from here and goes in Task 24n. One check for the play-out: a note sounding at the bar
  line rings out its release when the budget drops the docked robot. Read `audioBudgetSystem.ts`'s path for a robot
  leaving its eligible list. If it cuts the voice, stop and ask before changing the budget.

  **Proof:** RED test —
  - `src/systems/stageCues.test.ts`: robots with one hold share one roll; two holds can differ; a roll under the odds
    fades over the last bar and one over plays out (no `scheduleExitFade`); fewer than `EXIT_FADE_MIN_STEPS` left
    means no fade; a soloed robot gets no fade; a Docked robot in view gets one `goHome` with `seconds` to the bar
    line as heard and its seeded `pause`, and none once it is going home or `'offstage'`; no `lastBarIn` and no
    `hideOnBar` is called.
  - `src/systems/workLoop.test.ts`: a Recalled robot takes a job as an Active one does, with no fit to a deadline.

  **Acceptance criteria:**
  - [x] What the budget does to a docked robot's release is in the Done note.
  - [x] `workLoop.integration.test.ts` runs a song ending through to `'offstage'` by the new path.

  **Mutants:** the roll keyed per robot (a group splits); the fade kept for every exit; `goHome` called before the
  dock; the pause left out.

  **Verification:** `npx vitest run src/systems/stageCues.test.ts src/systems/workLoop.test.ts
  src/systems/workLoop.integration.test.ts src/systems/audioBudgetSystem.test.ts src/engine/AudioEngine.test.ts`

  **Dependencies:** Task 24i.

  **Files:** `src/systems/stageCues.ts`, `src/systems/stageCues.test.ts`, `src/systems/workLoop.ts`,
  `src/systems/workLoop.test.ts`, `src/systems/workLoop.integration.test.ts`, `src/constants/index.ts`
  (`EXIT_FADE_ODDS`)

  **Estimated scope:** M

  **Done (2026-12-26):** The cue tick no longer calls `lastBarIn` or `hideOnBar`. **The roll:** on the first tick it
  sees of a Recalled robot's last bar (`hold − 1`) with `left ≥ EXIT_FADE_MIN_STEPS`, the exit is rolled with
  `Alea(\`${localeId}:exit-fade:${hold}\`)() < EXIT_FADE_ODDS` (0.5, new in the constants). A robot not soloed fades
  over the `left` sixteenths. A runtime `rolled` map (robot id → hold, cleared on start and stop) holds the roll to that
  first tick, so a Solo that comes off later in the bar, or after cancelling the fade, starts none. A Solo mid-fade
  still cancels, timed at the tick. **Going home:** a Docked robot in view (not `'offstage'`, not `goingHome`, a new
  workLoop export reading `homeward`) gets one `goHome`. The lifecycle clears `dockingHoldUntilMeasure` on the Docked
  landing (`robotSystems.ts`), so "its hold's bar line" is read as the bar line the tick's measure began on:
  `seconds = max(0, (at.measure × 16 − at.sixteenth) × tick + lead)`, and `pause` is keyed
  `${localeId}:go-home:${id}:${at.measure}`. This is the spec exactly for a robot first seen in its docking bar. One seen
  later gets `seconds` 0 and the later measure's pause. This is for his eye; the spec still writes `hold`.
  **The loop:** `work()` always writes `'working'`, and `resume()` is `chooseSite` → transit, else wait, for any
  docking. `act()`, `leave()` and the `goOrWait`/`planOnArrival` imports went, because `noUnusedLocals` refused them
  once unreached. `hideOnBar`, `slideIn`, `turnBackAtCover`, `lastBarIn`, `lastBarAt` and `PLANNING` stay, unreached,
  for 24n. **The budget:** a Docked robot is dock-muted, so `audioBudgetSystem.reconcile` puts it in `mutedIds` →
  `setStandingByRobots`. `standingBy.ts`'s `scheduleStandDown` releases the voice only after the robot's last note end
  + its release + `STAND_DOWN_MARGIN_SECONDS` (0.05 s), with the context lookahead added back. So a note sounding at
  the bar line rings out its release, and the budget is unchanged. **Tests of dead code:** per his ruling ("delete them
  in 24j and rewrite the live ones"), brought forward from 24n. From `workLoop.test.ts`, deleted: the leave,
  `hideOnBar`, `turnBackAtCover`, Task 16 and Task 17 suites (fit, lazy search, planned spot, arrival check), the
  turn-back and slide-in cases, the station ripple, the hold at `short`, the layer-aware recall (17b), and the edges'
  turn-back and mid-leave remount. Rewritten to the new path: the job ending while not Active, the adopted Recalled and
  Docked robots in view, the three recall tests, `next()` leaving a robot going home alone, the full-cycle Strict
  Separation pin (now two going homes, one from a job and one from a swim), the remounts, the back-row cases and
  emergeOnBar's spot taken. New: a suite pinning a Recalled robot decided as an Active one. From the integration suite,
  deleted: the 200 BPM hidden-tab turn-back. Rewritten: the full cycle (`powering-down`, `leaving`, `offstage`, no
  `'hiding'`, at 20/110/200 BPM), the company (each member home one by one after the dock), and the boundary, ending,
  join/leave and thinning cases. Each now runs to `'offstage'` with `wentHomeAfter` and checks the fades by the roll.
  The seed rolls both ways across them. `stageCues.test.ts` was rewritten around `tickIn` and drops its `slideRunning`
  mock. The Task 20 slide-out suite is kept verbatim. Mutants: the roll keyed per robot (18 tests fail); a fade for
  every exit (4 fail); `goHome` for Recalled as well as Docked (2 fail); the pause left out (4 fail). From the review:
  the roll record keyed by robot alone (1 fails), and the record never cleared (14 fail). Each was put back. Ran: the
  Verification files, 1,011 passed; boardWorld, worldTransition, powerController, robotSystems, `src/components/robot`,
  OceanScene.clicks, lifecycleSim, deckCamera and recallDecision, 1,461 passed; `build:types` clean; lint 0 errors,
  the 4 known warnings. Review: CHANGES NEEDED (this note was missing), then APPROVE. The first review's nits were
  taken up: the roll held to its first tick (above), and the hold reading and his ruling recorded here. From the
  second: `wait()`'s docblock and a stale test comment fixed. The other stale deadline docblocks (`LoopRun`'s fields,
  `adopt`) and the `lastBarIn` suite (passing, on code still there) go with that code in 24n. 24h's `down(0)` note does
  not arise: `goHome` calls `down(POWER_DOWN_SECONDS)`. Left for later tasks:
  - An `'active'` landing on a robot going home still leaves its `homeward` entry (24k).
  - Undocking robots in view, and adopting a `'powering-down'` or `'leaving'` robot, are 24k's and 24m's.

- [x] **Task 24j1: `robotSystems.ts`, `stageCues.ts` — a Docked robot keeps its hold, so going home follows the spec
  (ruled 2026-12-26)**

  **Description:** Crawford's ruling on Task 24j's open ask: "keep the hold after docking so the code follows the
  spec". Today the lifecycle clears `dockingHoldUntilMeasure` on the Docked landing (`stepSongDocking`'s Recalled case
  and `landOnDocked`), so 24j timed going home from the bar line of the tick's measure. From here a Docked robot keeps
  its hold: the bar line it docked on. The Docked → Undocking turn overwrites it with the entrance, as today. The
  Undocking → Active landing still clears it. Every other reader of the hold checks for Recalled or Undocking first
  (`boardWorld.ts`, `lifecycleSim.ts`, the cue's roll and slide out), so none changes. The cue then computes spec §1.13
  step 3 as written: `seconds = max(0, (hold × 16 − at.sixteenth) × tick + lead)`, and `pause` keyed
  `${localeId}:go-home:${id}:${hold}`. A Docked robot with no hold (one built by hand, or placed Docked at the start and
  shown) is timed from the tick's measure, as 24j does, so it is never left standing in view.

  **Proof:** RED test —
  - `src/systems/robotSystems.test.ts`: a Recalled robot landing Docked on its hold keeps that hold, by the tick and
    by `landOnDocked`. The multi-measure cycle's Docked landing on 144 keeps 144. The next Undocking writes the
    entrance over it. The Active landing still clears it (unchanged).
  - `src/systems/stageCues.test.ts`: a Docked robot first seen a bar or more after its hold gets `seconds` 0 and the
    pause keyed by its hold, not by the later measure. One seen on its docking bar is unchanged. One with no hold is
    timed from the tick's measure.

  **Acceptance criteria:**
  - [x] No reader of `dockingHoldUntilMeasure` treats a Docked robot's hold as a deadline: the blast-radius files pass
        unmodified except the tests that pinned the clearing.
  - [x] `docs/ROBOT_LIFECYCLE.md`'s `landOnDocked` step and `Robot.ts`'s docblock say the hold is kept.

  **Mutants:** the tick's Docked landing still clearing the hold; `landOnDocked` still clearing it; the cue's pause
  keyed by the tick's measure; the no-hold fallback dropped (the robot never sent home).

  **Verification:** `npx vitest run src/systems/robotSystems.test.ts src/systems/stageCues.test.ts
  src/systems/workLoop.integration.test.ts src/systems/lifecycleSim.test.ts src/board/boardWorld.test.ts`

  **Dependencies:** Task 24j.

  **Files:** `src/systems/robotSystems.ts`, `src/systems/robotSystems.test.ts`, `src/systems/stageCues.ts`,
  `src/systems/stageCues.test.ts`, `src/types/Robot.ts` (docblock), `docs/ROBOT_LIFECYCLE.md` (the `landOnDocked`
  step)

  **Estimated scope:** S

  **Done (2026-12-26):** `stepSongDocking`'s Recalled → Docked landing and `landOnDocked` no longer clear
  `dockingHoldUntilMeasure`. A Docked robot keeps its hold, the bar line it was due to dock on, even when it lands
  late. The Undocking turn
  writes the entrance over it, and the Active landing still clears it. The tick's store and the pure step agree, so
  the live-vs-replay proofs hold. The cue reads `barLine = hold ?? at.measure`. `seconds` and the pause key are spec
  §1.13 step 3 as written, and a robot first seen a bar or more late goes at once with its docking bar's pause. A
  Docked robot with no hold is timed from the tick's measure, as 24j did. The readers of the hold (`boardWorld.ts`,
  `lifecycleSim.ts`, the cue's roll and slide out) all check Recalled or Undocking first, and none changed. The tests
  re-pinned from "cleared" to "kept" are the hold-elapsed landing, the multi-measure cycle (now run on to its Undocking
  turn: hold 144 kept through 170, then 172) and `landOnDocked`'s. Added: a late landing, the pure step's landing and
  the cue's late and no-hold cases. `ROBOT_LIFECYCLE.md`'s field block (line 85, not named on the Files line) said the
  same, so it was fixed too. Mutants: the step's landing clearing the hold (5 tests fail, the replay proofs among
  them); `landOnDocked` clearing it (8 fail); the pause keyed by the tick's measure (2 fail); the no-hold robot never
  sent (3 fail). Each was put back. Ran: the Verification files, 311 passed and 1 skipped (the env-gated door report,
  skipped the same on the last commit); `src/systems`, `src/board`, `src/stores`, `src/utils` and `src/engine`, 9,640
  passed and 1 skipped, with the known `onTaskUpdate` worker timeout; `build:types` clean; lint 0 errors, the 4 known
  warnings. Review: APPROVE, nits only. Its wording nit was taken up: after a late landing the hold is the bar line the
  robot was due to dock on, so the comments and docs now say that, not "the bar line it docked on". Saves never read
  docking (`sessionDiff.ts`), so a kept hold is not saved.

- [x] **Task 24k: `workLoop.ts`, `stageCues.ts` — coming back powered down, and called back mid-leave**

  **Description:** Spec §1.13 steps 5 and 6.
  - The slide out sets the body to the floor at `hidden` and powers it up over the slide's last `POWER_UP_SECONDS`, or
    over the whole slide if it is shorter, ending on the entrance as heard.
  - The missed cue powers up over its half bar.
  - The cue's slide-out branch widens to an Undocking robot still in view. Before it powers down, it stops going home
    and stands, lit, where its job or pause ends. Powering down or swimming off, it stops where it is (swim killed,
    spot let go), is `'emerging'` in place with no slide, and powers up to end on its entrance.
  - At `'active'`, either decides from where it is.

  **Proof:** RED test — `src/systems/workLoop.test.ts` and `src/systems/stageCues.test.ts`:
  - The slide out calls `set(0)` before it shows the body, and `up` with the right seconds and start.
  - A slide shorter than `POWER_UP_SECONDS` powers up over its whole length.
  - The missed cue's `up` runs over half a bar.
  - Each called-back case behaves as described, with its spot let go.
  - The cue sends an Undocking robot in view one cue.

  **Acceptance criteria:**
  - [x] The power-up ends on the entrance as heard in every path.

  **Mutants:** the power-up starting at the slide's start; a called-back robot swimming on into cover; the spot kept.

  **Verification:** `npx vitest run src/systems/workLoop.test.ts src/systems/stageCues.test.ts
  src/systems/workLoop.integration.test.ts`

  **Dependencies:** Task 24j1.

  **Files:** `src/systems/workLoop.ts`, `src/systems/workLoop.test.ts`, `src/systems/stageCues.ts`,
  `src/systems/stageCues.test.ts`

  **Estimated scope:** M

  **Done (2026-12-26):** **Coming back:** the slide out calls the power handle's `set(0)` before it shows the body at
  `hidden`, then `wake`s it. `wake(until, over)` calls `up(over)` so that it ends `until` seconds on. When that starts
  later than now, a target-less `'world'` wait keyed `wake-${id}` comes first. It is in the loop's and the legs' key
  prefixes, so adopt, `standStill` and stop kill it. It is not `power-`, the body's own tween. A slide gets its last
  `POWER_UP_SECONDS`, or all of it if shorter. The missed cue gets its whole half bar (a new `halfBar()` helper).
  **Called back:** the cue's slide-out branch now also sends an Undocking robot that is `goingHome`. `emergeOnBar`
  then calls `callBack`, and since that clears `homeward`, the cue is sent once. `Homeward` gains `dark`, set as
  `powerDown` starts. `giveUpHome` drops `homeward`. A robot finishing its job keeps it. Otherwise it stands still
  (legs killed, written where its body is) with its spot let go, and `dark` says whether it was powering down or
  swimming off. In its pause the robot is `'emerging'` at once, lit, with no power call. Dark, it is `'emerging'` in
  place and `wake`s to end on the entrance. `next()` stands any Undocking robot in view `'emerging'` at its leg's end:
  a called-back robot at its job's end, or one the cue never sent home. **`'active'` on a robot still going home** (the
  cue missed it, spec §1.13 step 6, third bullet): `backToWork` gives up going home. If the robot was dark it powers up
  over half a bar from where it stands. Then it decides from there. A robot finishing its job decides at the job's end,
  so Tasks 24i's and 24j's left-over (the `homeward` entry an `'active'` landing left) is closed.
  `workLoop.integration.test.ts` (not on the Files line) had to change. The ending case ran on into the next song,
  whose cue now calls back the robots still in view (r1 and r4), so "every robot `'offstage'`" no longer holds. It now
  runs until no robot is going home. Each robot must have been sent home (sampled every step). Each is either home
  (`wentHomeAfter`) or called back (never `'offstage'` after its dock, no longer Docked), and at least one is home.
  Mutants: the power-up from the slide's start (2 tests fail), a called-back robot swimming on into cover (1 fails),
  the spot kept (3 fail). Also: the cue not widened (3 fail), `next()`'s Undocking stand dropped (2 fail), and the cue
  skipping `goHome` for one robot in the integration ending (2 fail). Each was put back. Ran: the Verification files,
  330 passed; lifecycleSim, deckCamera, recallDecision, robotSystems and boardWorld, 464 passed and 1 skipped;
  `build:types` clean; lint 0 errors, the 4 known warnings. Review: APPROVE twice, nits only. Taken up: `next()`'s
  docblock widened, with a test for a robot never sent home; the integration check made to require each robot was sent
  home. Left: a `stageCues.test.ts` mock implementation that `clearAllMocks` keeps. Its describe's `beforeEach` sets it
  again before every test, and it is the file's last describe. Left for later tasks:
  - Adopting a robot mid-`wake` (a re-mount) kills the wait. The re-mounted body's level is 24m's to set.
  - `up(0)` (a cue with no seconds left) shows on the next GSAP tick, as 24h noted. The cue's seconds include the
    lead, so this does not arise in practice.

- [x] **Task 24l: `deckCamera.ts` — the camera lets go as the robot powers down**

  **Description:** Spec §1.13 step 8. `followSubject` ends the follow when its subject is `'powering-down'`,
  `'leaving'` or `'offstage'`, or gone, in place of `'hiding'`. The pool keeps Active or Recalled robots that are none
  of those and not `'emerging'`.

  **Proof:** RED test — `src/animation/deckCamera.test.ts`: the follow ends at `'powering-down'`; a Docked robot still
  `'working'` (finishing its job) stays followed; the pool leaves out the four activities.

  **Acceptance criteria:**
  - [x] `isOutOfSight` in `deckCamera.ts` names the new set.

  **Mutants:** `'powering-down'` left out of the follow's end; `'leaving'` left in the pool.

  **Verification:** `npx vitest run src/animation/deckCamera.test.ts`

  **Dependencies:** Task 24i.

  **Files:** `src/animation/deckCamera.ts`, `src/animation/deckCamera.test.ts`

  **Estimated scope:** XS

  **Done (2026-12-26):** `isSlippingBehind` is renamed `isOutOfSight`. It names `'powering-down'`, `'leaving'` and
  `'offstage'`, in place of `'hiding'` and `'offstage'`. The follow ends at any of the three, or when the robot is gone.
  The pool leaves them out, and `'emerging'`. The tests change to match. The follow's end is an `it.each` over the three. The
  clear on the indicator is now at `'powering-down'`. The late-robot test becomes a Docked robot still `'working'` (its
  job's end), which stays followed. The pool test now covers the new set in both docking states, `'leaving'` Recalled and
  Active, plus a Recalled robot still working, which is kept. Mutants: `'powering-down'` left out of the follow's end
  (3 tests fail, the pool's too, as the two share the check); `'leaving'` left in the pool (1 fails). Each was put
  back. Ran: the Verification file, 145 passed; `build:types` clean; lint 0 errors, the 4 known warnings. Both files
  were off Prettier at HEAD already, so only the new line is wrapped. Review: APPROVE, no findings.

- [x] **Task 24m: `workLoop.ts` — adopt a robot that was going home**

  **Description:** Spec §1.13 step 9. Adopt (a power-on or a real re-mount) finds a Docked robot that is
  `'powering-down'` or `'leaving'`. It is shown powered down (`set(0)`) where it is and goes home at once, with
  `seconds` and `pause` 0. An Undocking robot in view is handled as in Task 24k.

  **Amended 2026-12-26 (Crawford's ruling at the review, spec §1.13 step 9 reworded to match):** "going home" is the
  loop's own record of it (`homeward`) or the activity `'powering-down'` or `'leaving'`. A Docked robot in view that
  the cue has not yet sent home decides as any other, and the cue sends it home, lit until its power-down.

  **Proof:** RED test — `src/systems/workLoop.test.ts`, the adopt suite: each case above, the robot shown dark and
  `'leaving'` toward a fresh spot; an Undocking `'leaving'` robot stops and waits for its entrance.

  **Acceptance criteria:**
  - [x] No adopt case shows a lit body that then goes dark.

  **Mutants:** an adopted robot going home lit; the pause kept on adopt.

  **Verification:** `npx vitest run src/systems/workLoop.test.ts src/systems/workLoop.integration.test.ts`

  **Dependencies:** Task 24k.

  **Files:** `src/systems/workLoop.ts`, `src/systems/workLoop.test.ts`

  **Estimated scope:** S

  **Done (2026-12-26):** `adopt` reads whether the robot was going home before it clears it (`wasGoingHome`: the loop
  had it `homeward`, or it stands `'powering-down'` or `'leaving'`, which a run's start can only tell by). **Docked:**
  the power handle's `set(0)` runs before the body is shown where it is. Then `homeNow` writes a `Homeward` with `at`
  now, `pause` 0 and `dark` true, and runs `pauseHome`. That skips the pause, runs the power-down step (dark to dark,
  so nothing shows), and swims off to a fresh spot from where it stands. It counts as going home, so the cue sends no
  second `goHome`, and a call back finds it dark and wakes it to its entrance. **Undocking:** it is written
  `'emerging'` where it stands, never set dark, for the `'active'` seam. Its power handle's `up(POWER_UP_SECONDS)`
  lights a body a restart left dark. That is early, not ending on the entrance (adopt has no seconds), and is a no-op
  on a fresh body, which starts at level 1 (`usePowerMotion`). So a body re-mounted mid-`wake` (24k's left-over) shows
  lit. **The ruling:** a Docked robot in view that the cue has not yet sent home decides as any other, as Task 24j
  pinned, and the cue sends it. Spec §1.13 step 9 (not on the Files line) is reworded to record it. Re-pinned: the edge
  test's Docked `'leaving'` robot at the run's start is now `'powering-down'`, and the "restart or adopt starts afresh"
  test keeps only its restart half. Added: 14 tests in the goHome suite's new adopt describe. The Docked cases are the
  pause, the power-down, mid-swim, finishing its job, the back row, the run's start (`'powering-down'` and
  `'leaving'`), the spot let go, and still going home for the cue. The Undocking cases are mid-swim, the pause, the
  power-down and finishing its job. One more checks that a Docked robot never sent home is left to the cue. Mutants:
  going home lit (7 tests fail); the old pause kept (6 fail); the Undocking branch dropped (3 fail). Each was put
  back. Ran: the Verification files, 256 passed; `build:types` clean; lint 0 errors, the 4 known warnings. Review:
  CHANGES NEEDED, because the task and the spec disagreed. Crawford ruled for the build and the spec was reworded.
  The nits were taken up: two comments narrowed to a Docked robot that was going home, the cue-guard test retitled,
  and the Undocking finishing-its-job case added. Second review: APPROVE, nits only. Left: `goesHomeAtOnce` checks the
  held spot only when the fresh spot is cover (the edge is never held), so with these fixtures the edge path may go
  unchecked.

- [x] **Task 24n: the deadline's code — deleted**

  **Description:** Spec §1.13 step 7. Deleted, now that nothing reaches them since Task 24j:
  - `lastBarIn` and `lastBarAt`.
  - `recallDecision.ts`'s `goOrWait`, `planOnArrival` and what only they use: the fit, the lazy search, the bob to
    the slack, the planned spots, `PLANNING`.
  - `leave`'s stop at `short`, `hideOnBar`, `turnBackAtCover`, `slideBack`.
  - The `'hiding'` activity, its word and its label.
  - The cue's `'hiding'` gate.

  What remains of `recallDecision.ts` (the slide out's choice) is renamed for what it holds, or moved back beside its
  caller if it is small. The tests of deleted code go with it.

  **Proof:** No test (it only deletes). The suite green, `build:types` and lint clean, and a search for each deleted
  name finding nothing outside the spec's record.

  **Acceptance criteria:**
  - [x] No caller left of any deleted name.
  - [x] `content.test.ts` passes without the `'hiding'` word.

  **Verification:** `npm run build:types`, `npm run lint`, `npx vitest run src/systems src/animation src/utils
  src/content`

  **Dependencies:** Tasks 24j to 24m.

  **Files:** `src/systems/recallDecision.ts` (renamed or folded) and its test, `src/systems/workLoop.ts` and its
  tests, `src/systems/stageCues.ts`, `src/types/Robot.ts`, `src/content/copy/probe.ts`,
  `src/data/robotSelectionConfig.ts`

  **Estimated scope:** M

  **Done (2026-12-26):** Deleted: `lastBarIn`, `getLastBarAt` and the run's `lastBarAt`; `goOrWait`, `planOnArrival`,
  `takeJobThatFits` and what only they used (`swimSeconds`, `waitsForFade`, `tripTo`, `SLACK_EPSILON`, `FittingJob`,
  `Decision`, and `Ground`'s `lastBarAt`, `bpm` and `canDissolve`); `PLANNING` and the `'active'` seam's branch that
  let a planned spot go; `hideOnBar`, `slideIn`, `endSlide`, `hiddenOf`, `slideBack` and `turnBackAtCover`;
  `'hiding'` from `RobotActivity` and its word in `probe.ts`. The cue's `'hiding'` gate had already gone in Task 24j,
  so `stageCues.ts` is untouched; its test drops the mocks and the "the deadline is gone" case. `slideRunning` now
  reads only the slide out's progress, since nothing reverses a slide, and is no longer exported. What remains of
  `recallDecision.ts` (the site choice and the spot search over a `Ground`, about 150 lines) is renamed
  `siteAndSpot.ts` (`git mv`), as it was too big to fold back into `workLoop.ts`. Deleted tests: the last bar's
  suite, the turn-back at cover, and the deadline cases of the Task 24j suite (now one case). Fixtures and lists that
  named `'hiding'` in eleven test files outside the Files line now use `'powering-down'` or `'leaving'`, or drop it,
  and the config test counts seven activities. Stale comments that named `'hiding'` or the station fade were reworded
  in `boardWorld.ts`, `AudioEngine.ts` and `siteChoice.ts`. **Outside the Files line, forced:** the sim's station arc
  (`lifecycleSim.ts`) still writes `'hiding'`, so it has its own `SimActivity = RobotActivity | 'hiding'`, and a
  `'hiding'` robot is handed to `heldJobs` with no activity (both hold no job, so the result is the same). Its tests
  are unchanged. **Left for Task 25:** that `SimActivity` and the sim's `'hiding'` go with its stations. Tasks 25 and
  26 still name `recallDecision.ts`, `goOrWait` and `planOnArrival`; read them as `siteAndSpot.ts`. Proof: a search
  for each deleted name finds only the sim's, by the above, and English uses of "hiding". Ran: the Verification
  folders with the touched tests' folders, 7,719 passed; 2 failed (the config test's activity count, fixed, then its
  file passed); the known `onTaskUpdate` worker timeout. `build:types` clean; lint 0 errors, the 4 known warnings.
  Review: APPROVE, nits only (the scope notes above, taken into this line).

### Phase 7d: Spread out (ruled 2026-12-26, spec §1.14)

Crawford asked whether entrances and exits could be staggered when several robots move at once. Exits already were
(§1.13's pause); entrances were not: a group slid out over one whole Undocking bar and stopped just clear of its
cover. His rulings: stagger the entrances in the picture only, every robot still first heard on the bar line; and vary
the distances between the robots and their destinations, coming back and leaving. Spec §1.14 is the rule. The order:
the slide's wait, then its length, then the other way's search on its own (pure, timed), then the wire that uses it.

- [x] **Task 24o: `stageCues.ts`, `workLoop.ts` — the slide out waits its turn**

  **Description:** Spec §1.14 steps 1 and 2. The cue draws `wait` then `reach` from
  `Alea(\`${localeId}:slide-out:${robotId}:${hold}\`)` for an `'offstage'` Undocking robot and passes
  `emergeOnBar(robotId, seconds, { wait, reach })`; the called-back branch passes nothing it reads. `slideOut` shows
  the body dark at `hidden` at once, as now, and its `slide-${id}` timeline holds there for `wait ×
  SLIDE_OUT_WAIT_SHARE × seconds` before the slide runs over the rest. The power-up ends on the entrance as heard,
  over the run's last `POWER_UP_SECONDS` or the whole run if shorter. `reach` is carried but unused until Task 24p.
  The draw is one exported function, so the sim (Task 26) calls the same one. `SLIDE_OUT_WAIT_SHARE` (0.5) and
  `SLIDE_OUT_REACH_MAX` (0.6) join `constants/index.ts`.

  **Proof:** RED test —
  - `src/systems/stageCues.test.ts`: the cue passes the spread its key draws; two robots on one hold draw apart; a
    called-back robot and a second tick send nothing new.
  - `src/systems/workLoop.test.ts`: with `wait` 0.5 and a 2 s slide the body stays at `hidden` until 0.5 s, then
    reaches `short` at 2 s; `wait` 0 is today's slide; the power handle's `up` ends at 2 s in both, and over the whole
    run when the run is under `POWER_UP_SECONDS`; `stopWorkLoop` and adopt during the wait kill the slide, and adopt
    leaves the robot at `hidden`.

  **Acceptance criteria:**
  - [x] The entrance is heard on the bar line whatever the wait (the slide's end and the power-up's end both at
        `seconds`).
  - [x] The loop draws nothing.

  **Mutants:** the wait taken in seconds, not a share of the bar; the power-up from the slide's start after the wait;
  the slide's run left at `seconds`, so it ends late.

  **Verification:** `npx vitest run src/systems/stageCues.test.ts src/systems/workLoop.test.ts
  src/systems/workLoop.integration.test.ts`

  **Dependencies:** Task 24n.

  **Files:** `src/systems/stageCues.ts`, `src/systems/stageCues.test.ts`, `src/systems/workLoop.ts`,
  `src/systems/workLoop.test.ts`, `src/constants/index.ts`

  **Estimated scope:** S

  **Done (2026-12-26):** `stageCues.ts` exports `slideOutSpread(localeId, robotId, hold)`, which draws `wait` then
  `reach` from its key. The cue's Undocking branch is split: an `'offstage'` robot gets
  `emergeOnBar(id, seconds, spread)`, and one going home (called back) gets the two-argument call, as before.
  `workLoop.ts` exports the `SlideSpread` type; `emergeOnBar`'s spread defaults to `NO_SPREAD` (`{ wait: 0, reach: 0 }`,
  today's slide). `slideOut` takes the spread: its `fromTo` starts at `wait × SLIDE_OUT_WAIT_SHARE × seconds` and
  lasts the rest, and the power-up is `min(run, POWER_UP_SECONDS)` ending at `seconds`. The body-less stand-in is
  still `timed(seconds)`. The missed cue passes `NO_SPREAD` and powers up over its whole half bar, unchanged. Both
  constants are in `constants/index.ts`; `SLIDE_OUT_REACH_MAX` is unused until Task 24p. The existing cue tests'
  expectations now carry the spread, and the call-back case checks the call has two arguments. New cases: the spread's
  key (written out in the test, not imported), two robots apart, keyed by the locale; the wait at 0 and 0.5, the
  power-up at 2 s for both, a 1.2 s slide whose 0.9 s run powers up whole, a 0.8 s slide with no wait, and stop and
  adopt during the wait. Mutants: the wait in seconds (3 failed), the power-up from the wait's end (2), the run left at
  `seconds` (2), and the call back given the spread (3); each was put back. **For Task 26:** `slideOutSpread` sits in
  `stageCues.ts`, which imports `AudioEngine` and `beatClock`; if the sim must not pull those in, move the draw then.
  Ran: the Verification files, 334 passed; `build:types` clean; lint 0 errors, the 4 known warnings. Review: APPROVE
  twice, nits only (the header comment re-wrapped; the sim's import, noted above).

- [x] **Task 24p: `siteAndSpot.ts`, `workLoop.ts` — the slide out's own length**

  **Description:** Spec §1.14 step 3. A pure `slideRest(spot, park, reach, runSeconds)` in `siteAndSpot.ts`: the point
  `reach × SLIDE_OUT_REACH_MAX` of the way from `short` toward `park`, pulled back so the run past `short` is at most
  `max(0, runSeconds × SWIM_SPEED − |short − hidden|)`. `slideOut` slides `hidden` → `rest` and ends there; its end
  (`endSlideOut`) carries on from `rest` as it did from `short`. No ready site: the same toward the nearest site's
  park.

  **Proof:** RED test —
  - `src/systems/siteAndSpot.test.ts`: `reach` 0 is `short`; `reach` 1 with time to spare is 0.6 of the way to the
    park; a short run caps the distance so the slide's speed is `SWIM_SPEED`; a slide already faster than a swim keeps
    `short`; `short` at the park gives `short`.
  - `src/systems/workLoop.test.ts`: the body ends the slide at `rest`, written there; Active by then it sets off to its
    site from `rest`; the no-ready-site slide ends toward the nearest park.

  **Acceptance criteria:**
  - [x] No slide out is faster than `SWIM_SPEED` unless today's `hidden` → `short` already was.
  - [x] The loop and the sim (Task 26) can call the same function.

  **Mutants:** the cap left out; the line taken toward the site's centre, not its park; `rest` measured from `hidden`.

  **Verification:** `npx vitest run src/systems/siteAndSpot.test.ts src/systems/workLoop.test.ts
  src/systems/workLoop.integration.test.ts`

  **Dependencies:** Task 24o.

  **Files:** `src/systems/siteAndSpot.ts`, `src/systems/siteAndSpot.test.ts`, `src/systems/workLoop.ts`,
  `src/systems/workLoop.test.ts`

  **Estimated scope:** S

  **Done (2026-12-26):** `siteAndSpot.ts` exports a pure `slideRest(spot, park, reach, runSeconds)`: from `short`
  toward `park`, `reach × SLIDE_OUT_REACH_MAX` of the way, the distance past `short` capped at `max(0, runSeconds ×
  SWIM_SPEED − |short − hidden|)`; nothing past `short` (no reach, the cap at 0, or `short` at the park) gives `short`.
  `slideOut` works out `rest` from the spot, `parkOf(robot, site)` (the nearest site's park when none is ready) and the
  run after the wait, tweens `hidden` → `rest`, and `endSlideOut` writes `rest` and sets off from there. The missed cue
  (`NO_SPREAD`) keeps `short`. New `siteAndSpot.test.ts`: reach 0, reach 1 and 0.5 with time to spare (worked out from
  the constant, so it can be tuned), a short run at exactly `SWIM_SPEED`, the cap along the park's line, a slide already
  faster or exactly as fast as a swim, and `short` at the park. New `workLoop.test.ts` cases: the slide ends at `rest`
  on sine.out and writes it; a fast bar whose run after the wait is too short keeps `short`; Active by then, the swim
  sets off from `rest`; the no-ready-site slide ends toward the park. Mutants: the cap left out (4 failed), the line
  toward the site's centre (3), `rest` measured from `hidden` (4; and stepped from `hidden`, 4), and, not named, the
  cap over `seconds` instead of the run (1); each was put back. **For Gate 1:** in the fixture world the park is only
  18 units from its spot's `short` (the site's own building is the cover), so the full reach moves `rest` about 11
  units there; if the spread reads too small at the gate, the reach's line (from `short` to the park) is the thing to
  look at, not the constant. Ran: the Verification files, 262 passed; `build:types` clean; lint 0 errors, the 4 known
  warnings. Review: APPROVE twice, nits only (the constant's pin dropped, an import moved, the no-site case's check
  made a held-site check).

- [x] **Task 24q: `cover.ts` — `findHideSpot`'s other way, and its cost at 4× CPU throttle**

  **Description:** Spec §1.14 steps 4 and 5. `findHideSpot` takes an optional `otherWay` (default false). With it set
  and cover winning over the edge as today, one ring walk goes on to `LEAVE_OTHER_WAY_REACH` × the nearest hit's
  distance, keeping the nearest hit and the nearest hit whose offset from `from` has a negative dot product with the
  nearest's; it returns the second, with its own `short`, when there is one, else the nearest. Unset, the search is
  today's, ring for ring. Then time it, by Task 17c's probe method (page-side import on the dev server, CDP at 4× CPU
  throttle; the method is in Task 17d's Done note): the swim off's search from every work site's park, both rows, on
  the dense and sparse worlds 17c used, with and without the flag. The numbers go under Results. **If any search with
  the flag is over 100 ms at 4×, stop and ask before Task 24r.** `LEAVE_OTHER_WAY_ODDS` (0.3) and
  `LEAVE_OTHER_WAY_REACH` (2) join `constants/index.ts`.

  **Proof:** RED test — `src/systems/cover.test.ts`, on hand-built masks: cover on both sides, the flag takes the far
  side's; the far side beyond the reach, the nearest; nothing the other way, the nearest; the other way's spot taken,
  the next clear one the other way or the nearest; the edge winning, the edge with or without the flag; `from` already
  hidden, the nearest; without the flag, the same result as today on every existing case.

  **Acceptance criteria:**
  - [x] One walk, not two searches.
  - [x] The 4× numbers recorded, with the worst search named.

  **Mutants:** the dot product's sign flipped (the same way, farther); the reach not applied; the flag swapping the
  edge for cover.

  **Verification:** `npx vitest run src/systems/cover.test.ts`, and the probe.

  **Dependencies:** none in Phase 7d (pure); after Task 24p in the order.

  **Files:** `src/systems/cover.ts`, `src/systems/cover.test.ts`, `src/constants/index.ts`, this file's Results

  **Estimated scope:** M

  **Done (2026-12-26):** `findHideSpot` takes `otherWay` (default false). Unset, it calls `nearestCover` as before.
  Set, it calls a private `nearestEitherWay`, one ring walk that does two jobs:
  - It keeps the nearest exactly as `nearestCover` does: the same `maxDistance` bound, the first found on a tie.
  - It goes on to `LEAVE_OTHER_WAY_REACH` × the nearest's distance. Hits met before the nearest is final are held back
    and judged once it is, since a later ring can still hold a nearer hit pointing another way. The nearest hit whose
    offset has a negative dot product with the nearest's is `other`.

  The edge or cover is chosen on the nearest; when cover wins, `other` is taken with its own `short`, else the nearest.
  `LEAVE_OTHER_WAY_ODDS` (unused until Task 24r) and `LEAVE_OTHER_WAY_REACH` are in `constants/index.ts`.

  RED first: a new describe of seven cases, on one-position blocks:
  - cover on both sides, at the reach's last grid step (the far side, as a world of it alone gives it; without the flag,
    the nearest);
  - one step past the reach;
  - only farther the same way, or square to it;
  - the other way's spot taken, then both taken;
  - a nearer straight hit in a later ring than two diagonals met first;
  - the edge winning;
  - `from` already hidden.

  Three failed before the change. The other four passed on the old code and stay as pins. Every existing case passes
  unchanged.

  Mutants:
  - Named: the dot product's sign flipped (3 failed); the reach not applied, passed as `Infinity` (1 failed); the flag
    swapping the edge for cover, with both the bound and the comparison dropped under the flag (1 failed).
  - Not named: judging each hit against the nearest found so far (1 failed).
  - Each was put back.
  - Two forms survive because they change nothing that can be seen:
    - Skipping only the edge comparison under the flag: the walk's `maxDistance` bound already keeps out cover the edge
      beats.
    - Dropping only the judge's reach check: a held-back hit lies in a ring starting inside the nearest's distance `d`,
      so it is at most √2·`d` away. That is inside a reach of 2. The check is kept for a reach tuned under √2 at
      Gate 1.

  Ran: `cover.test.ts`, 57 passed; `build:types` clean; lint 0 errors, the 4 known warnings. **The probe: no search
  passed 100 ms at 4× in either run** (Results). The worst with the flag was 49.3 ms: the sparse world (−40, 120),
  from `scenery-8-5pxpvqlh`'s park, front row (16.1 ms without the flag). At 4× the flag costs about 3.2× the plain
  search on the dense worlds and 1.8× on the sparse ones. It moved 12% of the dense searches and 14% of the sparse
  cover searches to the other way. The rest had nothing the other way within the reach.

  **For Gate 1:**
  - If the leave still reads as all making for one building, that 12–14% is the first thing to look at (the odds and
    the reach multiply it).
  - **Caveat:** every search was timed with nothing taken. In the app the swim off searches with the group's other
    spots taken, which pushes the nearest out. The flag's walk grows with the square of that distance, so a group's
    last robot can cost more than 49 ms. It runs in the power-down's GSAP callback, one robot at a time.
  - The task's text says 17c timed dense and sparse worlds. 17c timed only the 13 densest, so the 13 sparsest were
    added here.

  Review: APPROVE, nits only. One redundant fixture check was dropped; the caveat and the sparse worlds are noted
  above.

  **The probe** (`otherway-probe.mjs` and `otherway-stats.mjs`, the session scratchpad, not kept), rebuilt from Task
  17d's, with the same server, browser and throttle:
  - **Setup.** `npx vite --port 5199 --strictPort`; `withChrome` (port 9333, `--mute-audio`), a fresh browser per
    run, the page loaded and left 6 s. At rate 1, the app's modules were imported from `/trace-atlas/src/…`. The 121
    `SIM_SEED_COORDS` worlds were added (`addLocale`, `placeDistrict`) and their sites counted (`eligibleWorkSites`
    with `BACK_HOSTS_ENABLED`). The 13 with the most sites and the 13 with the fewest were kept, and both rows' cover
    masks built (`getRowCover`), untimed.
  - **What was timed.** One minimal `Robot`, as `workLoop.test.ts`'s `robot()` builds it, with gem seed 20261004. Its
    box was worked out as `hideBoxOf` does (`robotBoxAt` at `bodyScaleOf` × `rowScale`). For each site, from
    `parkOf(robot, site)` in each row, `performance.now()` was taken around `findHideSpot(cover, box, park, [], false)`,
    then the same with `true`. One `Runtime.evaluate` per world.
  - **Rates and runs.** Rates 1 then 4 in one browser, twice, one run at a time in the foreground. No orphaned
    `trace-atlas-perf-` Chrome before or after.
  - **The machine.** Crawford's dev server was running on 5173, so the machine was not confirmed idle. The two runs'
    means agree within 5%.

- [x] **Task 24r: `stageCues.ts`, `workLoop.ts`, `siteAndSpot.ts` — a leaving robot sometimes goes the other way**

  **Description:** Spec §1.14 step 4. The cue draws `Alea(\`${localeId}:leave-way:${robotId}:${hold}\`)() <
  LEAVE_OTHER_WAY_ODDS` beside the pause, from one exported function, and calls `goHome(robotId, seconds, pause,
  otherWay)`. The loop keeps it on the robot's `Homeward` and hands it to `searchFrom` at the swim off, which passes it
  to `findHideSpot`. Adopt's going home at once passes false. `planFromPark` never passes it.

  **Proof:** RED test —
  - `src/systems/stageCues.test.ts`: the cue passes the flag its key draws, once per hold.
  - `src/systems/workLoop.test.ts`: in a world with cover on both sides of a robot, `otherWay` true swims to the far
    side's spot and holds it; false swims to the nearest; adopt's going home swims to the nearest.

  **Acceptance criteria:**
  - [x] The loop draws nothing; the flag reaches the search only through `goHome`.

  **Mutants:** the flag dropped between `goHome` and the search; the slide out's search given the flag.

  **Verification:** `npx vitest run src/systems/stageCues.test.ts src/systems/workLoop.test.ts
  src/systems/workLoop.integration.test.ts src/systems/siteAndSpot.test.ts`

  **Dependencies:** Task 24q, and its numbers under 100 ms (or his word).

  **Files:** `src/systems/stageCues.ts`, `src/systems/stageCues.test.ts`, `src/systems/workLoop.ts`,
  `src/systems/workLoop.test.ts`, `src/systems/siteAndSpot.ts`

  **Estimated scope:** S

  **Done (2026-12-26):** `stageCues.ts` exports `leavesOtherWay(localeId, robotId, hold)`:
  `Alea(\`${localeId}:leave-way:${robotId}:${hold}\`)() < LEAVE_OTHER_WAY_ODDS`, drawn on the same bar line as the
  pause. The cue passes it as `goHome`'s fourth argument. `goHome(robotId, seconds, pause, otherWay = false)` keeps it
  on the robot's `Homeward`. `swimOff` hands it to `searchFrom(ground, robot, otherWay = false)`, which passes it to
  `findHideSpot`. `homeNow` (adopt's going home at once) sets `otherWay: false`. `planFromPark` never passes it. The
  loop draws nothing.

  Tests:
  - The going-home cue tests' expectations now carry the flag.
  - New cue cases: 20 robots each get their own key's flag, and the fixture draws both ways; the flag is keyed by the
    locale; a later hold draws afresh.
  - New `workLoop.test.ts` cases, from a start the fixture world has cover both ways from (searched once and cached,
    since the grid walk with the flag takes about 4 s): `otherWay` swims to the far side's spot and holds it until
    `'offstage'`; without it, the nearest; adopted while going home the other way, it goes home at once to the nearest.
  - **Added beyond the Files line:** `siteAndSpot.test.ts`, on a hand-built mask with cover both ways from a park.
    `searchFrom` with the flag takes the far side; without it, or with no argument, the nearest. `planFromPark` takes
    the nearest. No park in the fixture world has a distinct spot the other way: each park sits beside its own
    building, so the reach is tiny. That makes this the only test that can kill the second named mutant.

  Mutants:
  - Named: the flag dropped in the swim off (1 failed); `planFromPark` given the flag (1 failed, in
    `siteAndSpot.test.ts`; nothing in `workLoop.test.ts` caught it).
  - Not named: `homeNow` given the flag (1 failed); the cue passing `false` (3 failed).
  - Each was put back.

  **For Gate 1:** the fixture world's parks show why the slide out could never take the other way even if it were
  asked. The leave's other way comes from where a robot stands when its job ends, and that is usually its park, so the
  share of leaves that actually change direction may sit below Task 24q's 12–14%.

  Ran: the Verification files, 355 passed; `build:types` clean; lint 0 errors, the 4 known warnings. Review: APPROVE,
  nits only (the test file beyond the Files line, noted above; a repeated no-argument line in that test, kept because it
  pins the default).

### Phase 7e: The review's follow-ups (Checkpoint B2's review of Tasks 24g to 24r, 2026-12-26: CHANGES NEEDED)

The review read Tasks 24g to 24r as one diff (`9868e628..bfd3eace`) and found two things required:
- a Task 24r test that times out when the suite runs in parallel (Task 24s);
- the variety rule, still blind to a Recalled robot's job, though spec §1.13 has the loop treat a Recalled robot as an
  Active one (Task 24t; Crawford ruled a Docked robot finishing its job counts too).

Its two Considers are Task 24u (the swim off's search timed at its worst) and Task 24v (the `'active'` seam's dead
`'leaving'` branch; it only deletes, and Crawford gave his word, 2026-12-26). Two comment nits are Task 24w. The
file-size nit (`workLoop.ts` 1,160 lines, `workLoop.test.ts` 4,039) is left, as at Checkpoint B: Slice C rewrites part
of both.

- [x] **Task 24s: `workLoop.test.ts` — the other way's start found once, outside a test's time**

  **Description:** Task 24r's "the other way" describe finds its start inside its first test: `startFor` with the flag,
  a grid of searches, about 4 s, under Vitest's default 5 s timeout. Alone the test takes 3.8 s. In the review's run of
  the 20 test files Tasks 24g to 24r name, it timed out ("Test timed out in 5000ms"). `npm test` runs more workers
  still, so Checkpoint B2's first box would fail on it. The start is found once, before the describe's tests run (a
  `beforeAll`, the world registered there as `bothWays` registers it now), and each test reads it. If the search cannot
  move out of the tests (a `beforeEach` resetting what it needs), the describe takes an explicit timeout instead, with a
  comment saying why. What each test checks does not change.

  **Proof:** No new test: it moves a test's setup, not what it checks. The 20-file run that failed passes.

  **Acceptance criteria:**
  - [x] The describe's three tests assert what they did.
  - [x] The review's 20-file run (Verification) passes with no timeout.

  **Verification:** `npx vitest run src/utils/robotAudibility.test.ts src/systems/audioBudgetSystem.test.ts
  src/engine/companySeats.test.ts src/board/boardWorld.test.ts src/systems/stageCues.test.ts
  src/systems/workLoop.test.ts src/systems/workLoop.integration.test.ts src/animation/robotMotionRegistry.test.ts
  src/components/robot/gem/usePowerMotion.test.tsx src/components/robot/RobotBody.test.tsx
  src/components/robot/gem/RobotGem.test.tsx src/content/content.test.ts src/systems/siteChoice.test.ts
  src/data/robotSelectionConfig.test.ts src/engine/AudioEngine.test.ts src/systems/robotSystems.test.ts
  src/systems/lifecycleSim.test.ts src/animation/deckCamera.test.ts src/systems/siteAndSpot.test.ts
  src/systems/cover.test.ts`

  **Dependencies:** Task 24r.

  **Files:** `src/systems/workLoop.test.ts`

  **Estimated scope:** XS

  **Done (2026-12-26):** the describe's start and its two spots (`from`, `nearest`, `far`) are found in a `beforeAll`,
  with the world registered there. `bothWays()` returns them, and the three test bodies are unchanged. The first test
  went from about 3.8 s to 122 ms. The 20-file run passes with no timeout: 1,876 tests passed, 1 skipped (a skip
  this task did not add). No explicit timeout was needed.

- [x] **Task 24t: `siteChoice.ts` — a Recalled robot, and a Docked one finishing its job, holds its job (ruled
  2026-12-26)**

  **Description:** Since Task 24j a Recalled robot is decided as an Active one (spec §1.13: "Recalled changes nothing
  the loop does"). It works, takes its next site and holds it until it is Docked. A Docked robot then finishes the job
  it is doing before it pauses and powers down (§1.13 step 3). `heldJobs` still counts only Active robots and an
  Undocking `'emerging'` one (`holdsJob`, Task 24e). That rule dates from Phase 43, when a Recalled or Docked robot was
  already on its way home. So in every recall window, a bar or more for each robot of a leaving group, and while a
  Docked robot finishes its job, the variety rule cannot see the jobs those robots hold. A robot choosing its next site
  may take a job one of them is doing while another job has a free site.

  **Crawford's ruling (2026-12-26, on the review's open ask): "count the Docked robot too".** So the change is:
  - `holdsJob` counts a Recalled or Docked robot as it counts an Active one: in `HOLDING_ACTIVITIES` (`'emerging'`,
    `'transit'`, `'working'`, `'waiting'`).
  - An Undocking robot still holds its job only while `'emerging'`, as Task 24e pinned.
  - For a Docked robot this is a robot finishing its job (`'working'`), or one the cue has not yet sent home, `'transit'`
    or `'waiting'` for the tick before it does (spec §1.13 step 9). `'powering-down'`, `'leaving'` and `'offstage'` are
    outside the set, so a robot going home holds nothing from the moment it stops working.

  `holdsJob`'s and `heldJobs`' docblocks say so, and drop "a Docked or Recalled one" from the robots that hold nothing.
  `holdsJob`'s stale line from before Task 24k goes: "Undocking in any other activity, it is late and leaves at its next
  decision" (since 24k it stands `'emerging'` there). Spec §1.6 step 1 (the held jobs) names a Recalled robot's job and
  a Docked robot's while it finishes it.

  **Proof:** RED test —
  - `src/systems/siteChoice.test.ts`:
    - `heldJobs` collects the job of a Recalled robot and of a Docked robot that is `'transit'`, `'working'` or
      `'waiting'`, and of a Recalled one that is `'emerging'`.
    - A Recalled or Docked robot that is `'powering-down'`, `'leaving'` or `'offstage'` holds nothing.
    - "ignores Docked and Recalled robots, whatever their activity says" (line 244) is rewritten to these cases.
  - `src/systems/workLoop.test.ts`: a Recalled robot works job A; an Active robot chooses between a free site with A and
    a free site with B, with a `rand` that picks A when A is unheld, and takes B. The same with the robot working A
    Docked, going home and finishing its job.

  **Acceptance criteria:**
  - [x] A robot choosing a site sees as held the job of a Recalled robot, and of a Docked robot finishing it.
  - [x] A robot going home holds nothing from its `'powering-down'` on.
  - [x] `lifecycleSim.test.ts` and `spawnSystem.test.ts` pass. If the sim's numbers move (its Recalled robots may work
        before their station arc), the Done note says how.
  - [x] Spec §1.6 step 1 names the two.

  **Mutants:** the Recalled case removed; the Docked case removed; a Recalled or Docked robot counted whatever its
  activity (a `'powering-down'` one holding its job); every Undocking robot counted in a holding activity (Task 24e's
  late cases).

  **Verification:** `npx vitest run src/systems/siteChoice.test.ts src/systems/workLoop.test.ts
  src/systems/workLoop.integration.test.ts src/systems/spawnSystem.test.ts src/systems/lifecycleSim.test.ts`

  **Dependencies:** Task 24s.

  **Files:** `src/systems/siteChoice.ts`, `src/systems/siteChoice.test.ts`, `src/systems/workLoop.test.ts`,
  `docs/specs/ROBOTS_OUT_OF_SIGHT.md`

  **Estimated scope:** XS

  **Done (2026-12-27):** `holdsJob` now holds an Undocking robot's job only while `'emerging'`. Every other robot
  (Active, Recalled or Docked) holds its job in `HOLDING_ACTIVITIES`. Both docblocks say so, and the stale "late"
  line is gone. In `siteChoice.test.ts`, the "ignores Docked and Recalled" test is now eight `it.each` cases (Recalled
  and Docked in each holding activity) plus one test that a Recalled or Docked robot going home holds nothing. In
  `workLoop.test.ts`, two switch tests use the site order `[a, c, b]` at `rand` 0: one has a Recalled robot working
  A, the other a Docked one going home (`goHome`) and finishing A. All four mutants were caught, and the code was put
  back. The Verification files pass: 671 passed, 1 skipped (a skip this task did not add). The sim's readiness report
  over the full grid, run before and after, moves by hundredths only. On the shipped 0.3/2/30 row, switches per stint
  went 1.49 → 1.50 at 20 BPM and 1.45 → 1.44 at 200 BPM, and p95 waiting went 5.3 % → 5.2 % at 200 BPM. Charging
  while visible and turn-backs stay 0. Spec §1.6 step 1 names the two robots.

- [x] **Task 24u: the swim off's search at its worst, timed at 4× CPU throttle**

  **Description:** Task 24q timed `findHideSpot` from every work site's park with nothing taken. Its worst with the
  flag was 49.3 ms at 4×. The app's swim off is worse in two ways:
  - It searches from where the robot stands when it powers down (spec §1.13 step 3). For a robot stopped mid-swim
    (`standStill`), that can be open water far from cover.
  - It searches with the spots the rest of its group holds taken, which pushes the nearest cover out. With the flag,
    the walk grows with the square of that distance.

  The search runs in the power-down's GSAP callback on the main thread, where a task over 100 ms competes with Tone's
  lookahead. Time it by Task 24q's probe method (the same server, browser, throttle, worlds and robot), both rows, with
  the flag and without, from two kinds of start:
  - **Mid-leg:** the midpoint between each park and the park nearest it in the same row.
  - **A group leaving:** from 12 parks in site order, one search after another, each search's spot taken for the next,
    as a whole roster going home at once takes them.

  The numbers go under Results, with the worst search named. **If any search is over 100 ms at 4×, stop and ask before
  Checkpoint B2.** No code changes.

  **Proof:** No test: it measures. The numbers under Results.

  **Acceptance criteria:**
  - [x] The 4× numbers recorded for both starts, with and without the flag, the worst search named.
  - [x] The machine's state noted, as Task 24q noted it.

  **Verification:** the probe.

  **Dependencies:** none (it measures Task 24r's code).

  **Files:** this file's Results

  **Estimated scope:** S

  **Done (2026-12-27):** **no search passed 100 ms at 4× in either run** (Results), so nothing stops before
  Checkpoint B2. The worst was 41.7 ms (37.6 ms in run 2), the same search both times: a group search with the flag in
  the dense world at (0, −40), front row, from `factory-27-wxf7le6u`'s park with 3 spots taken (10.4 ms without the
  flag). Neither start reached Task 24q's 49.3 ms:
  - **Mid-leg.** The midpoint between neighbouring parks lies among the buildings, so cover is near.
  - **A group.** A taken spot pushes cover out, but the search has a bound: the edge's (twice the run to the nearer
    edge). Cover pushed past it sends the search to the edge. Without the flag the walk stops at that bound. With the
    flag it can go on to `LEAVE_OTHER_WAY_REACH` (2) times it, looking for the other way (`nearestEitherWay`). Either
    way it never goes past the world.

  Caveats:
  - The task's two starts are what was timed. A robot stopped in open water far from cover would walk farther. Near
    the world's middle in x, the edge's bound is past every side of the world, so there the world caps the walk: square
    rings out to the farthest side, about 960 to 1,080 units (`lastRingInWorld`). The task's starts did not time
    that, so Crawford ruled it timed too (below).
  - A sparse world has 17 or 18 sites, so it gives one group of 12 per row, its other 5 or 6 sites not searched in a
    group; a dense world's last 1 or 2 are dropped the same way.
  - Mid-leg pairs only sites in the same row. The group, like Task 24q, searches every site's park in each row.

  **The probe** (`swimoff-probe.mjs` and `swimoff-stats.mjs`, the session scratchpad, not kept), rebuilt from Task
  24q's, with the same server, browser and throttle:
  - **Setup.** `npx vite --port 5199 --strictPort`; `withChrome` (port 9333, `--mute-audio`), a fresh browser per
    run, the page loaded and left 6 s. At rate 1, the app's modules were imported from `/trace-atlas/src/…`. The 121
    `SIM_SEED_COORDS` worlds were added (`addLocale`, `placeDistrict`) and their sites counted (`eligibleWorkSites`
    with `BACK_HOSTS_ENABLED`). The 13 with the most sites and the 13 with the fewest were kept, and both rows' cover
    masks built (`getRowCover`), untimed. Each site's park is `parkOf(robot, site)`, and its row is `layerOf(site)`.
  - **What was timed.** Task 24q's minimal `Robot` and box (`robotBoxAt` at `bodyScaleOf` × `rowScale`), with
    `performance.now()` around each `findHideSpot` call.
    - **Mid-leg:** `findHideSpot(cover, box, mid, [], false)`, then the same with `true`.
    - **A group:** 12 calls in turn with `taken` growing. Each cover spot's box is placed at its `hidden`, as
      `heldSpot` places it.
    - One `Runtime.evaluate` per world.
  - **Rates and runs.** Rates 1 then 4 in one browser, twice, one run at a time in the foreground. No orphaned
    `trace-atlas-perf-` Chrome before or after.
  - **The machine.** Crawford's dev server was running on 5173, so the machine was not confirmed idle. At 4× the two
    runs' means agree within 5%, and their worsts within a third.

  **Open water (Crawford's ruling, 2026-12-27: "time open water too"):** **no search passed 100 ms at 4× in either
  run** (Results, "Open water").
  - **The worst.** 51.8 ms, in run 2: a back-row search with the flag in the sparse world at (160, −200), nothing
    taken, cover 698 units off (6.0 ms without the flag). Run 1 timed the same search at 28.1 ms, and its own worst
    was 41.9 ms (an edge 922 units off, 11 held, timed at 16.5 ms in run 2). These are single spikes: the search does
    the same work each run. The 51.8 ms is still the first search in this work past Task 24q's 49.3 ms.
  - **The cost.** With the flag at 4×, run 1, the means are 8.1 to 14.8 ms, against 4.0 to 12.1 ms for the task's two
    starts.
  - **The probe** (`openwater-probe.mjs` and `openwater-stats.mjs`, the session scratchpad, not kept). It is the swim
    off probe's setup with other starts:
    - In each row, a grid 60 units apart over that row's parks' bounding box.
    - Each start searched with nothing taken, then with the spots of the first 11 parks' searches (in site order,
      untimed) held. Each of those passes is timed flag off then on.
    - One `Runtime.evaluate` per world and row. At 4× a run took about 300 s.
    - The same machine state as above. At 4× the two runs' means agree within 3%.

- [x] **Task 24v: `workLoop.ts` — the `'active'` seam's `'leaving'` branch, deleted (Crawford's word, 2026-12-26:
  "delete the dead branch")**

  **Description:** Since Task 24j every `'leaving'` robot has a `homeward` entry:
  - `swimOff` runs only after `powerDown`.
  - `homeward` goes only at `'offstage'` (`endHome`), in `giveUpHome` (whose callers rewrite the activity), or in
    `adopt` (which puts it back with `homeNow`, or rewrites the activity).

  So the `'active'` seam's `homeward` branch (`backToWork`) always comes first, and its `'leaving'` branch (`dropLeg`,
  the spot let go, `resume`) is never reached. Deleted:
  - that branch;
  - `dropLeg`, its only caller gone (its docblock still says "a turn-back");
  - `giveUpHome`'s `|| robot.activity === 'leaving'`, since `dark` is already true by the swim off (`powerDown` sets
    it, `homeNow` writes it).

  `onLifecycleChange`'s docblock drops "leaving, it turns back (its spot let go) and goes to work". It only deletes,
  so it waited for Crawford's word, given 2026-12-26.

  **Proof:** No test (it only deletes). The suites pass unmodified; `build:types` and lint clean; a search for
  `dropLeg` finds nothing.

  **Acceptance criteria:**
  - [x] No behaviour changes: the Verification files pass unmodified.

  **Verification:** `npm run build:types`, `npm run lint`, `npx vitest run src/systems/workLoop.test.ts
  src/systems/workLoop.integration.test.ts src/systems/stageCues.test.ts`

  **Dependencies:** Task 24t.

  **Files:** `src/systems/workLoop.ts`

  **Estimated scope:** XS

  **Done (2026-12-27):** the `'active'` seam's `'leaving'` branch, `dropLeg` and `giveUpHome`'s `'leaving'` check
  deleted, and `onLifecycleChange`'s docblock trimmed. The three Verification files pass unmodified (346 tests).
  `build:types` is clean; lint 0 errors, the 4 known warnings. `src/` names `dropLeg` nowhere. `docs/ANIMATION_SYSTEM.md`
  still names it twice (the interruptions line and the `dissolve-` row), left for Task 35's rewrite. The reviewer
  traced every write of `'leaving'` and every delete of a `homeward` entry and found the branch unreachable: APPROVE,
  no findings.

- [x] **Task 24w: `workLoop.ts` — two comments**

  **Description:** No behaviour.
  - The file header cites §1.4, which §1.13 replaced, as the loop's spec. It cites §1.6, §1.13 and §1.14.
  - `stopWorkLoop`'s docblock lists the timeline prefixes it kills without `wake-` (Task 24k), which
    `LOOP_KEY_PREFIXES` holds. It names it.

  **Proof:** Read: comments. No test.

  **Acceptance criteria:**
  - [x] Only comments change.

  **Verification:** `npm run build:types`, `npm run lint`.

  **Dependencies:** none.

  **Files:** `src/systems/workLoop.ts`

  **Estimated scope:** XS

  **Done (2026-12-27):** the header now cites §1.6, §1.13 and §1.14, and `stopWorkLoop`'s docblock lists `wake-*`, in
  `LOOP_KEY_PREFIXES`'s order. Only those two comment lines changed. `build:types` is clean; lint 0 errors, the 4 known
  warnings. Prettier flags the file, but the file at `052df5e7` fails the same check, so that predates this task. The
  reviewer checked the three sections exist and the list matches `LOOP_KEY_PREFIXES`: APPROVE, no findings.

### Checkpoint B2: leaving after the music
- [x] `npm run build:types`, `npm run lint`, `npm test`, `npm run build` clean. **Done (2026-12-27), at
      `34fdac44`:** `build:types` clean; lint 0 errors, the same 4 `react-refresh/only-export-components` warnings in
      `Scenery.tsx` and `gemShape.tsx`; `build` clean (the standing chunk-size and dynamic-import notes). `npm test`:
      414 files, 17,890 passed, 1 skipped, 0 failed, in 321 s; exit 1 from one unhandled error, the known
      `onTaskUpdate` worker timeout (backlog 66), the same in a JSON-reporter run and a default-reporter run.
- [x] In the dev server with `?debug`: **Done (2026-12-27), at `00a660a0`:** Crawford's look, all five passed.
  - A fresh page shows the robots that are out at their sites under the veil.
  - A song ending and a song start watched in the console's robot lines (`docking/activity`): each robot finishes its
    job, pauses, goes `'powering-down'`, then `'leaving'`, then `'offstage'`.
  - No robot visible while `'offstage'`.
  - A robot silent from its dock and while Undocking (the Deck's "n of m", its mode light dark) until its entrance
    (spec §5.3, §1.13).
  - A group coming back starts its slides apart and stops at different distances from its buildings (spec §1.14).
- [x] `/checkpoint-review` of Tasks 24g to 24r in a fresh session. **Done (2026-12-26), at `bfd3eace`
      (`9868e628..bfd3eace`):** CHANGES NEEDED. Phase 7e's tasks come before this checkpoint's other boxes.
      - Required: a Task 24r test times out in a parallel run (the 20-file run below; 3.8 s alone, under a 5 s
        timeout), so `npm test` would fail on it (Task 24s). `heldJobs` still counts no Recalled robot's job, though
        since Task 24j a Recalled robot works as an Active one (spec §1.13), so the variety rule is blind in every
        recall window (Task 24t). Crawford's ruling on the review's open ask: "count the Docked robot too" (a Docked
        robot finishing its job).
      - Considers: the swim off's search was timed only from parks with nothing taken; from mid-swim with a group's
        spots taken, with the flag, it is untimed (Task 24u). The `'active'` seam's `'leaving'` branch, `dropLeg` and
        `giveUpHome`'s `'leaving'` check are unreachable since Task 24j (Task 24v; his word: "delete the dead
        branch").
      - Nits: the header's §1.4 and `stopWorkLoop`'s prefix list without `wake-` (Task 24w); the file sizes (left).
      - FYI: CLAUDE.md's Visual Mapping guardrail does not name the power dim yet (Task 37). `stopWorkLoop` leaves the
        body's `power-` tween and `adopt` kills `wake-`, so a restart on the same mounted body mid-slide out would leave
        it dark; no path restarts with live bodies today (power is a pause; a world change re-mounts fresh, lit
        bodies). Seams checked and sound: no reader treats Task 24j1's kept hold as a deadline (`boardWorld.ts`,
        `lifecycleSim.ts`, `stageCues.ts`); `slideRest` reads the run after Task 24o's wait; the flag reaches the
        search only through `goHome`; the budget lets a docked robot's last note ring out. The cue tick holds no spot
        search for a robot going home (it runs in the GSAP callback); the slide out's is unchanged since Task 24b.
        Security: nothing on this axis.
      - Ran: `build:types` clean; lint 0 errors, the 4 known warnings; the 20 test files the tasks name, 1,875 passed,
        1 skipped, 1 failed (Task 24s), with the known `onTaskUpdate` worker timeout. Not checked: the full suite, the
        build, the dev-server look, the underlays' cost, own mutation runs, the 4× probe, `nearestEitherWay`'s ties
        against `nearestCover` beyond a read.

### GATE 1: a first look — STOP, Crawford's eye
The stations are still drawn (nobody uses them) and the words are still the old ones; both go in Slice C. He watches
one song ending and one song start on desktop, at about 40 and 160 BPM, and a large company leaving at once. He says
whether the leave reads as a shift ending (one by one, no line-up), whether the power-down reads, whether the mix of
faded and played-out exits sounds right, whether the slide out's lights are full on the first note, and whether
anything pops (spec §1.13's gate). He also watches a group come back and a group leave for the spread (spec §1.14's
gate: no start together, no line-up along the buildings, no slide darting at 160 BPM, not all making for one
building). §1.13's four constants and §1.14's four are tuned here. Anything he asks for is written as a new task
before Slice C. Then his PR.

**Passed (2026-12-27), at `d64962af`:** Crawford: "I'm happy with everything I'm seeing so far, I think we can call my
visual pass of the gate done." No task asked for. The eight constants stay as built (`EXIT_FADE_ODDS` 0.5,
`GO_HOME_PAUSE_MAX_SECONDS` 2, `POWER_DOWN_SECONDS` 1, `POWER_UP_SECONDS` 1, `SLIDE_OUT_WAIT_SHARE` 0.5,
`SLIDE_OUT_REACH_MAX` 0.6, `LEAVE_OTHER_WAY_ODDS` 0.3, `LEAVE_OTHER_WAY_REACH` 2).
- The exit's roll moves out of this gate: whether a company leaving together fades or plays out is mix work, "a better
  place to work on company unison fades than here" (his word). It goes to plan.md's Stage 17 (Mix). The roll stays a
  seeded coin per bar line until then; the fade is checked here only for pops.
- Not run: the whole-tick `perf:trace` of a group entrance (the second review's suggestion, never a written step) and
  a perf look at the underlays' cost (Task 24h's note).

---

## Slice C: What goes, the words, the sim, the docs (`feature/robots-out-of-sight-cleanup`)

### Phase 8: The sim (the numbers, before anything is deleted)

- [x] **Task 25: `lifecycleSim.ts` — the loop sim leaves by the new trips**

  **Description:** `buildLoopWorld` returns the sites and each row's cover (`rowCovers`, pure over the actors) in
  place of the stations. `runLoopSim` starts its roster as `placeRosterAtStart` does (Active at first sites, Docked
  out of sight) and leaves by spec §1.4: the fit, the bob to the slack, the trip to `short` with spots held, the
  slide in on the last bar by today's door rule. Coming out stays a placeholder in this task: an `'offstage'` robot
  appears at its first site's park at `'active'` (Task 26 replaces it). `deriveStations`, `assignStationsAtLoad`,
  the station occupancy, `STATION_ARC_SECONDS` and the events' `stationId` go from the sim.
  `chargingWhileVisible` becomes `offstageWhileVisible`. The door wait is the seconds a robot stands at `short`
  before its slide.

  **Amended 2026-12-26 (spec §1.13 step 11; supersedes the 2026-12-25 amendment below and the leaving in the
  Description):** the sim leaves by going home: at its dock a robot finishes its job, pauses its seeded pause (the
  same draw as the cue's, from one exported function), powers down for `POWER_DOWN_SECONDS`, and swims straight to
  `hidden` with the spots held. A Recalled robot works as an Active one. The decisions and the fit no longer exist
  (Task 24n), so nothing of `recallDecision.ts` is read but the slide out's choice (Task 26). The door wait goes.
  Proof's "a recalled robot with time works a job that fits" becomes "a robot working at its dock finishes its job
  before `'powering-down'`". Mutants: the sim leaving at recall; the spots not held; the pause left out; a robot counted
  `'offstage'` before its swim ends. The first acceptance criterion reads: the sim's leave is §1.13 step 3's, its
  pause from the cue's function, with no copy.

  **Amended 2026-12-26 (spec §1.14, Task 24r):** the sim's swim off takes the other way by the cue's own draw (one
  exported function), as the loop does.

  **Amended 2026-12-25 (Checkpoint B's review, Consider 2):** the decisions are `recallDecision.ts`'s (Task 24a), not a
  copy of spec §1.4.
  - The sim hands `goOrWait` and `planOnArrival` a `Ground` of its own: its sites and their state, each row's cover,
    the held spots, the deadlines, its clock in seconds, `rand`, its roster and its tempo, with `canDissolve` false, as
    for a robot with no body. It carries out each `Decision` in the loop's order (`act`): hold, then swim; hold, then
    bob; or leave.
  - Its robots carry what those functions read: id, docking, job, position, layer, gem seed, and the audio fields the
    body scale reads. If a whole `Robot` is more than the sim holds, the functions take a `Pick<Robot, …>` of what they
    read.
  - The first sites come from `placeRosterAtStart`'s choice (`firstPlace`), moved into an exported pure function that
    spawn and the sim both call.

  **Proof:** RED test — `src/systems/lifecycleSim.test.ts`, on a few placed worlds: every leave's event carries a
  spot of kind `'cover'` or `'edge'`; `offstageWhileVisible` is 0; no two robots hold one cover spot at a time; a
  recalled robot with time works a job that fits (a `'working'` event after its recall); the run is deterministic
  and store-free.

  **Acceptance criteria:**
  - [x] The sim's decisions are spec §1.4's, read from the same `recallDecision.ts` (and through it `cover.ts` and
        `siteChoice.ts`) the loop reads, with no copy of the fit, the lazy search or the bob (spec §1.11; amended
        2026-12-25).
  - [x] The sim's first sites and spawn's come from one function.
  - [x] `lifecycleSim.ts` imports nothing from `stations.ts`.
  - [x] `formatDoorReport` and `runReadinessSim` still run (the `sketch:songs` harness reads them).
  - [x] `workLoop.test.ts`, `workLoop.integration.test.ts` and `spawnSystem.test.ts` pass unmodified.

  **Mutants:** the sim leaving at recall; the spots not held; the trip left out of the fit; a robot counted
  `'offstage'` before its slide ends.

  **Verification:** `npx vitest run src/systems/lifecycleSim.test.ts src/systems/workLoop.test.ts
  src/systems/workLoop.integration.test.ts src/systems/spawnSystem.test.ts`

  **Dependencies:** Checkpoint B merged.

  **Files:** `src/systems/lifecycleSim.ts`, `src/systems/lifecycleSim.test.ts`, `src/systems/recallDecision.ts` (a
  narrower robot type, if needed), `src/systems/spawnSystem.ts` (the first sites' function)

  **Estimated scope:** M

  **Done (2026-12-27):** `runLoopSim` goes home by §1.13 step 3 on the loop's own choices (`siteAndSpot.ts`, which
  took over from `recallDecision.ts` in Task 24n: `chooseSite`, `chooseAmong`, `searchFrom`, `heldSpot`), with no copy.
  The pause and the other way are the cue's own draws (`goHomePause`, now exported, and `leavesOtherWay`). The spot is
  held from `'leaving'` to `'offstage'`, and each `'leaving'` event carries it. `buildLoopWorld` returns
  `eligibleWorkSites`, `rowCovers` and `midgroundSilhouettes`, built on a new cache-free `buildTerrainProfile`.
  `simBodies` gives each robot the gem seed, voice and spawn point spawn gives it (`generateGemSeed`, now exported).
  The first sites come from one function, `firstPlaces` (`spawnSystem.ts`), for spawn and the sim. Coming out is a
  placeholder until Task 26: the robot appears at its first site's park. Removed: the stations, the door (`door`,
  `arrivals`, `memberExits`, `lateMembers`, `doorWaits`) and `STATION_ARC_SECONDS`. `chargingWhileVisible` is now
  `offstageWhileVisible`.
  - The robot type is narrowed to `LoopRobot` in `siteAndSpot.ts` and to `Pick`s in `workSites.ts`'s
    `rowOfRobot`/`parkOf`.
  - `songRun.harness.ts` drops "late members under 5 %" (zero by construction, §1.13 step 11) and keeps 0 turn-backs.
  - `formatDoorReport` now prints turn-backs, robots offstage in view, and the longest Docked in view.
  - Outside the Files line: `siteAndSpot.ts`, `stageCues.ts`, `terrainProfile.ts`, `workSites.ts` and the harness.
  - The amendment's mutants each failed tests: leaving at recall (2), spots not held (5), pause left out (2),
    offstage before the swim ends (3), and the other way not passed (1). Acceptance criterion 1 and the Mutants line
    above predate the 2026-12-26 amendment; the amendment's text is the one built.
  - The sim has no audio lookahead: its bar line is heard as it runs, where the cue adds `secondsUntilHeard`. Task 26's
    seconds in view should say so.
  - The four verification files: 628 passed, 1 skipped. `build:types` is clean; lint 0 errors, the 4 known warnings.
  - Reviewer, twice: APPROVE, nits only. Its two test guards were added (the pause above the test tolerance, and a
    Docked robot's spawn point against spawn).

- [x] **Task 26: `lifecycleSim.ts` — the slide out, the missed cue and the result**

  **Description:** The sim's Undocking bar: the first site held, the spot from its park, the slide out ending at
  the entrance; a robot Active while still `'offstage'` is a missed cue ("late entrance") and emerges over half a
  bar. `LoopSimResult` adds every leave's trip seconds (`tripSeconds`), the edge's count (`edgeLeaves`), the missed
  cues (`lateEntrances`) and the most robots hidden on one spot (`mostOnOneSpot`); `ReadinessRow` carries them, and
  `formatOutOfSightReport(rows)` prints, per tempo: late members and share, missed cues, the wait at `short`
  (median, p90, longest), trip seconds (median, p90, longest), the edge share, the most on one spot (spec §1.11,
  §5.3).

  **Amended 2026-12-26 (spec §1.13 step 11):** `LoopSimResult` adds, in place of the door wait and late members: the
  seconds from silence to hidden for every leave (`inViewAfterSeconds`), the robots still in view when the next song's
  first note is heard (`inViewAtNextSong`), the robots called back mid-leave (`calledBackMidLeave`), the missed cues
  (`lateEntrances`), the edge's count (`edgeLeaves`) and the most robots hidden on one spot (`mostOnOneSpot`).
  `formatOutOfSightReport(rows)` prints per tempo: seconds in view after silence (median, p90, longest), in view at the
  next song, called back mid-leave, missed cues, the edge share, the most on one spot. The trip seconds stay as part
  of the seconds in view. Proof: every leave has its seconds recorded; the counts add up to the events; a world whose
  break is shorter than a leave counts a robot in view at the next song.

  **Amended 2026-12-26 (spec §1.14, Tasks 24o and 24p):** the sim's slide out takes the cue's spread (its `wait` and
  `reach`, from the same exported draw) and ends at `slideRest`'s point, so its robots come out where the loop's do.

  **Amended 2026-12-25 (Checkpoint B's review, Consider 2):** the first site and the spot are chosen as the loop's
  `slideOut` chooses them (a ready site by `chooseAmong`, else the nearest site's park, then `planFromPark`). That
  choice moves out of `workLoop.ts` into `recallDecision.ts` as a pure function over a `Ground`, which `slideOut` and
  the sim both call; the loop keeps the holds, the writes and the slide.

  **Proof:** RED test — `src/systems/lifecycleSim.test.ts`: every leave has a trip recorded; the edge share and the
  late counts are in the result and add up to the events; a world built with an Undocking bar shorter than the tick
  that sees it counts a late entrance; `formatOutOfSightReport` has a row per tempo; two runs are deep-equal.

  **Acceptance criteria:**
  - [x] The result fields of spec §1.11.
  - [x] `offstageWhileVisible` stays 0 with the slide out in the run.
  - [x] The slide out's site and spot are chosen by one function, for the loop and the sim (amended 2026-12-25);
        `workLoop.test.ts` passes unmodified.

  **Mutants:** the edge counted as cover; a missed cue not counted; trips recorded only for cover; the most on one
  spot counting held spots (always 1) in place of hidden robots.

  **Verification:** `npx vitest run src/systems/lifecycleSim.test.ts src/systems/workLoop.test.ts`

  **Dependencies:** Task 25.

  **Files:** `src/systems/lifecycleSim.ts`, `src/systems/lifecycleSim.test.ts`, `src/systems/recallDecision.ts`,
  `src/systems/workLoop.ts` (the slide out's choice moved)

  **Estimated scope:** M

  **Done (2026-12-27):** `runLoopSim` slides out by §1.6 and §1.14: an `'offstage'` robot Undocking with a hold is cued
  on that measure with the seconds to its hold's bar line and the cue's own spread (`slideOutSpread`). It waits its
  share of the bar, then slides from `hidden` to `slideRest`'s point. Its site and spot are `chooseSlideOut`'s, a new
  pure function in `siteAndSpot.ts` (which took over from `recallDecision.ts` in Task 24n) that the loop's `slideOut`
  now calls too: a ready site by `chooseAmong`, else the nearest site's park with nothing held, then `planFromPark`.
  The missed cue (Active while still `'offstage'`) slides out over half a bar with no spread. The placeholder
  `appear` is gone. `LoopSimResult` adds the amendment's fields: `inViewAfterSeconds`, `inViewAtNextSong`,
  `calledBackMidLeave`, `lateEntrances`, `edgeLeaves` and `mostOnOneSpot`. `ReadinessRow` pools them (`inViewAfter` as a
  `Spread`, plus `leaves`), and `formatOutOfSightReport(rows)` prints a row per tempo.
  - Acceptance criterion 1 still names §1.11; what was built is the 2026-12-26 amendment's list (§1.13 step 11): no
    trip seconds and no late members. The trips are part of the seconds in view.
  - `songLoopStep(start, env)` (new, shared by `runReadinessSim` and the tests) carries the song and says which
    measure begins a song, for `inViewAtNextSong`. The robots counted there are still going home and in view.
  - `calledBackMidLeave` counts only the cue's call back (Undocking with a hold, going home). A robot Active again
    while going home, with no Undocking bar seen, is a turn-back but not a call back.
  - The sim mirrors the cue: no hold, no slide out and no call back. A missed cue is counted only when something comes
    out, so a world with no site counts none.
  - The seconds in view are the sim's, with no audio lookahead; the field's comment and the report's say so (Task 25's
    note).
  - The Proof's "an Undocking bar shorter than the tick that sees it" is tested as Docked straight to Active, the bar
    falling between two measure ticks.
  - The longest Docked in view no longer counts a robot `'emerging'` (coming back), so the slide out does not inflate
    it.
  - A slide out's `'emerging'` event carries its held spot, and the test helper `sharedSpots` checks slides too.
  - Outside the Files line: `siteAndSpot.ts` and its test (in place of `recallDecision.ts`).
  - Mutants, each failing a test: edge counted as cover; missed cue not counted; seconds only for cover; most on one
    spot counting held spots. Also tried: the spread ignored, and a robot's hidden spot not cleared when it slides out.
  - The three verification files: 323 passed, 1 skipped. `build:types` is clean; lint 0 errors, the 4 known warnings.
  - Reviewer, twice: APPROVE, nits only. From the first, the site-less missed cue was fixed test-first and two
    comments were fixed. The second's nits are recorded above.

- [x] **Task 27: `outOfSight.harness.ts` — the sim's report, run and recorded**

  **Description:** `scripts/sketch/outOfSight.harness.ts`, shaped as `songRun.harness.ts`: the 121-seed grid at 20,
  110 and 200 BPM with the song form stepping, printing `formatOutOfSightReport` and writing it to
  `scripts/sketch/out/out-of-sight.md`; it also prints the seconds one world's cover took to build. `package.json`
  gains `"sketch:out-of-sight"`. Run it and copy the rows into this file's **Results: the sim**, beside Task 1's
  baseline. It asserts nothing.

  **Proof:** Read — the run's output against the baseline, at Gate 2. A harness measures; it is not a test.

  **Acceptance criteria:**
  - [x] `npm run sketch:out-of-sight` runs to its end and prints three tempo rows (spec §5.3).
  - [x] The rows and the baseline sit side by side in Results, with the commit they were run on.
  - [x] `npm run sketch:songs` still runs.

  **Verification:** `npm run sketch:out-of-sight`; `npm run sketch:songs`.

  **Dependencies:** Task 26, Task 1.

  **Files:** `scripts/sketch/outOfSight.harness.ts` (new), `package.json`, `docs/tasks/ROBOTS_OUT_OF_SIGHT.md`

  **Estimated scope:** S

  **Done (2026-12-27):** `scripts/sketch/outOfSight.harness.ts`, shaped as `songRun.harness.ts`: the 121 placed worlds,
  `runReadinessSim` with the shipped cooldown at 20, 110 and 200 BPM for ten minutes, the song step carried. It prints
  `formatOutOfSightReport` and writes it, less its timings, to `scripts/sketch/out/out-of-sight.md`. `package.json`
  gains `"sketch:out-of-sight"`. The rows are in **Results: the sim**, beside Task 1's baseline.
  - The columns are §1.13 step 11's (the amendment to §5.3), as `formatOutOfSightReport` prints them. There are no
    late members, door wait or trip seconds.
  - The cover's build time is `rowCovers` (both rows, no cache) timed alone for each of the 121 worlds, given as a
    median and a longest, not one world's alone.
  - The sketch config runs the file once per project (node and jsdom). Both runs printed the same rows.
  - `npm run sketch:songs` ran to its end, 2 of 2 passed. Its `formatDoorReport` rows give offstage visible as 0 at
    every tempo. Its turn-backs (12, 927, 660) equal this report's called back mid-leave.
  - For Gate 2: in view at next song is 0 at 20 BPM but 1040 at 110 and 758 at 200, against 2394 and 2202 leaves.
  - `build:types` is clean; lint 0 errors, the 4 known warnings. Reviewer, twice: APPROVE, nits only. The quoted
    table title in Results was corrected. A median read as the upper middle is exact at 121 worlds. Printing
    `offstageWhileVisible` here as well was left out, since `sketch:songs` prints it.

### GATE 2: the numbers — STOP, Crawford's read
**Amended 2026-12-26 (spec §1.13 step 11):** late members are zero by construction, so Task 1's baseline is history,
not the bar. He reads, per tempo, the seconds a robot is in view after its music, the robots still in view when the
next song starts, the robots called back mid-leave, the missed cues and the edge share; no number is pinned in a
test. A change to the pause, the power-down or the edge preference, if he wants one, is a new task here, before
anything is deleted.

*As first written:* late members at each tempo no worse than the baseline (spec §7.2 Q3; no number is pinned in a
test). He also reads the missed cues, the wait at `short`, the trips and the edge share. A slack in the fit, if he
wants one, is a new task here (spec §3 "Ask first"), before anything is deleted.

**Passed (2026-12-27), at `f9695f50`:** Crawford accepted Task 27's numbers as they stand: "I'll accept it." No task
asked for; the pause, the power-down and the edge preference stay as built. What he read against: the robots in view
at the next song (0 at 20 BPM, 1040 at 110, 758 at 200) are robots the new song does not need, silent and still on
their way out. At 110 and 200 BPM the break (`gapBars`: 2 bars, 4.4 s; 4 bars, 4.8 s) is shorter than the median
leave (7.4 s, 6.1 s); at 20 BPM it is 24 s, past the longest leave (21.3 s). Robots the new song needs are called back
in the break (the called back mid-leave column) and are not counted.

### Phase 8a: The glow (ruled 2026-12-27, spec §1.15)

At Gate 2 Crawford asked for a little glow behind each robot in its company's colour, flickering a few times as the
robot powers up and down. His answers: build it now, before the stations go; a freelancer glows in its identity
colour; only the glow flickers; the world body only. Spec §1.15 is the rule. The order: the light drawn and coloured,
then the flicker in the power handle, then the pulse with the robot's own notes (asked for at Task 27a, step 4),
then his look.

- [x] **Task 27a: `RobotGem.tsx`, `RobotBody.tsx` — the glow drawn, in its company's colour**

  **Description:** Spec §1.15 steps 1 and 2. `RobotGem` takes an optional `glow` (`{ color, gradientId }`) and, given
  one, draws `g.gem__glow` as the first child of `g.gem`: a `<radialGradient>` (the colour at `GLOW_OPACITY` at the
  centre to transparent at the edge, its stops' colour as a style with a `GLOW_RECOLOUR_SECONDS` transition) and a
  circle at the canvas centre, radius `GLOW_RADIUS_SHARE × GEM_CANVAS_H`, filled by it. The group's opacity is the
  battery dim times `var(--gem-glow-power, 1)`. `RobotBody` passes `glow` for the world body only (`motion ===
  'world'`): the company's colour, else `identityColor`, else the fallback, and a gradient id per robot. No SVG filter.
  `GLOW_OPACITY`, `GLOW_RADIUS_SHARE` and `GLOW_RECOLOUR_SECONDS` join `constants/index.ts`.

  **Amended 2026-12-27 (Crawford, mid-task, after looking at a circle and three ellipses: "bright immediately around
  the robot and very quickly fade to nothing", following the robot's contour; exact contour, fixed body only; spec
  §1.15 steps 1 and 2):** no gradient. `glow` is `{ color, dim }` (`dim` the battery dim its group multiplies). The
  group holds `GLOW_LAYERS` paths, each the outlines of the backing, both Mids and the Top in canvas coordinates (no
  orbiter), round joins, no fill; layer `i` of `n` is `2 × GLOW_REACH × i / n` wide at stroke opacity
  `GLOW_LAYER_OPACITY`. The group carries the colour as its `stroke` style with a `GLOW_RECOLOUR_SECONDS` transition.
  `GLOW_LAYERS`, `GLOW_REACH` and `GLOW_LAYER_OPACITY` replace `GLOW_OPACITY` and `GLOW_RADIUS_SHARE`.

  **Proof:** RED test —
  - `src/components/robot/gem/RobotGem.test.tsx`: with `glow`, `g.gem__glow` is the first child of `g.gem`, before
    the backing; its layers trace the four fixed parts' outlines and no orbiter's, widening to `2 × GLOW_REACH`;
    the group carries the colour; without `glow`, none; no `filter` and no gradient anywhere in the glow.
  - `src/components/robot/RobotBody.test.tsx`: a company member's
    world body glows in the company's colour; a freelancer's in its `identityColor`; the avatar and a card draw no
    glow; a low battery lowers the glow's opacity; a robot moved to another company re-renders with the new colour.

  **Acceptance criteria:**
  - [x] The glow sits behind the body and only in the world.
  - [x] Nothing about the body's geometry, colour or dials changes (the existing RobotGem and RobotBody tests pass
        unmodified).

  **Mutants:** the glow drawn after the backing; the identity colour used for a company member; the glow drawn in the
  avatar; the battery dim left out of its opacity.

  **Verification:** `npx vitest run src/components/robot`

  **Dependencies:** Task 27 (order only).

  **Files:** `src/components/robot/gem/RobotGem.tsx`, `src/components/robot/gem/RobotGem.test.tsx`,
  `src/components/robot/RobotBody.tsx`, `src/components/robot/RobotBody.test.tsx`, `src/constants/index.ts`,
  `src/components/robot/gem/usePowerMotion.ts` (`POWER_GLOW_VAR`, the name the glow reads, ahead of Task 27b),
  `docs/specs/ROBOTS_OUT_OF_SIGHT.md` (§1.15 steps 1 and 2, the ruling)

  **Estimated scope:** S

  **Done (2026-12-27):** the world body glows around its own contour. `RobotGem`'s `glow` (`{ color, dim }`) draws
  `g.gem__glow` first in `g.gem`: `GLOW_LAYERS` (4) paths, each the outlines of the backing, both Mids and the Top in
  canvas coordinates, round-joined and unfilled, widest first, layer `i` of `n` `2 × GLOW_REACH × i / n` wide
  (`GLOW_REACH` 4 canvas units) at stroke opacity `GLOW_LAYER_OPACITY` (0.3). The group carries the colour as its
  `stroke` style with a `GLOW_RECOLOUR_SECONDS` (0.6) transition, and its opacity is
  `calc(dim * var(--gem-glow-power, 1))`. `RobotBody` passes it for `motion === 'world'` alone: the company's colour,
  else `identityColor`, else the fallback.
  - Ruled mid-task, after Crawford looked at it in the dev server: a radial-gradient circle (radius 0.75 of the
    canvas height) reached far past the body; three ellipses (a car underglow under the body, then around it) were
    too faint or too wide. His words: "bright immediately around the robot and very quickly fade to nothing", "the glow
    matches the contour of the robot"; exact contour, fixed body only. Spec §1.15 steps 1 and 2 and the first cuts say
    so; Gate 2a tunes seven constants.
  - At the edge, where all four layers overlap, the glow stacks to about 0.76; 1, 2 and 3 units out it is about 0.66,
    0.51 and 0.3; at 4 it is gone. One path a layer, so two parts' strokes outside the body never double.
  - No gradient is left, so every existing RobotGem and RobotBody test passes unmodified (the first build's radial
    gradient had needed one narrowed; it went back as it was).
  - `POWER_GLOW_VAR` (`--gem-glow-power`) joins `usePowerMotion.ts` now, the name the group reads; Task 27b writes it.
  - Mutants, each caught: the glow after the backing; the identity colour for a company member; the glow in the avatar;
    the battery dim left out; an orbiter in the outline.
  - **Revised after that commit (2026-12-27, his look):** the strokes "look like an outline, not a glow"; ten layers
    over 8 units were "still banded"; he ruled "try the blur" (spec §1.15 step 1). The glow is now one path of the same
    outline, filled and stroked `2 × GLOW_SPREAD` (1.5) wide at `GLOW_OPACITY` (0.8), blurred by its own `<filter>`
    (`glow-${robot.id}`, `glow.filterId`) holding one `feGaussianBlur` of `GLOW_BLUR` (3), its region the whole canvas
    in user space (a test holds the body plus the spread and three blur widths inside it). The group carries the
    colour as its `fill` and `stroke` styles, both easing. It is the gem's one filter: the no-filter rule stands for
    everything else, and Gate 2a's `perf:trace` A/B decides its raster cost. `GLOW_BLUR`, `GLOW_SPREAD` and
    `GLOW_OPACITY` replace the layer constants. The existing tests still pass unmodified (theirs draw no glow).

- [x] **Task 27b: `usePowerMotion.ts` — the glow flickers out and on**

  **Description:** Spec §1.15 step 3. A pure, exported `glowFlicker(robotId, direction, seconds)` gives the glow's
  keyframes for a power window: up to `GLOW_FLICKERS` dips, each to a seeded low under `GLOW_FLICKER_LOW` and back,
  drawn from `Alea(\`${robotId}:glow-flicker:${direction}\`)`, then the last step to the target at `seconds`; never
  more than three dips in any one second, none shorter than `GLOW_FLICKER_MIN_SECONDS`, none at all in a window too
  short for one. The power handle writes a third level, `--gem-glow-power` (`POWER_GLOW_VAR`), on the root in the same
  `power-${robotId}` timeline: `down` and `up` run the flicker beside the body's tween; under reduced motion the glow
  tweens with the body, no dips; `set` writes it at once. `GLOW_FLICKERS`, `GLOW_FLICKER_LOW` and
  `GLOW_FLICKER_MIN_SECONDS` join `constants/index.ts`.

  **Proof:** RED test —
  - `src/components/robot/gem/usePowerMotion.test.tsx`, `glowFlicker`: three dips in a 1 s window; fewer in a short
    one and none under `GLOW_FLICKER_MIN_SECONDS`; no one-second span holds more than three; it ends on the target at
    exactly `seconds`; every low is under `GLOW_FLICKER_LOW`; the same robot and direction deep-equal, two robots
    apart, down and up apart.
  - The hook, real GSAP: `down(1)` writes `--gem-glow-power` dipping and rising before it ends at 0 at 1 s, while the
    two body levels fall smoothly as before; `up` mirrors it to 1; reduced motion never rises on the way down; `set`
    writes the glow at once; a `down` over an `up` mid-flicker starts from where the glow stands; the avatar and cards
    register nothing, as before.

  **Acceptance criteria:**
  - [x] Only the glow flickers; the body's power-down and power-up are unchanged (the existing cases pass unmodified).
  - [x] Each robot has its own flicker, and the same robot flickers the same way each time.

  **Mutants:** the dips drawn with `Math.random`; the last step left before `seconds`; reduced motion ignored; four
  dips in one second; the flicker written on the body's light level.

  **Verification:** `npx vitest run src/components/robot src/systems/workLoop.test.ts`

  **Dependencies:** Task 27a.

  **Files:** `src/components/robot/gem/usePowerMotion.ts`, `src/components/robot/gem/usePowerMotion.test.tsx`,
  `src/constants/index.ts`

  **Estimated scope:** S

  **Done (2026-12-27):** the glow flickers out and on; the body does not. `glowFlicker(robotId, direction, seconds)`
  cuts the window into n + 1 equal slots, n up to `GLOW_FLICKERS` (3) with each slot at least
  `GLOW_FLICKER_MIN_SECONDS` (0.12) long, and more than three only when the slots are half a second or longer, so no
  second holds more than three; none in a window too short (a plain step to the target). A power-down stands lit
  through the first n slots, one dip in each (lit, a seeded low under `GLOW_FLICKER_LOW` (0.3), lit), and goes out over
  the last; a power-up is its mirror in time, on over the first slot, then the dips. Each dip's length (at most 0.8 of
  its slot), place and depth come from `alea(\`${robotId}:glow-flicker:${direction}\`)`; the window's start is left
  out, so the first step eases from where the glow stands. The handle writes `--gem-glow-power` beside the two body
  levels in the same `power-${robotId}` timeline: the body's tween is as it was, the glow's steps run one after
  another; under reduced motion the glow tweens with the body; `set` writes it at once.
  - Found at review: a power-down over a dark or dim glow lit it to full in a few milliseconds before flickering it.
    A power-down now flickers at the glow's level as it stands (its keyframes scaled by it), so a robot already dark
    stays dark; a lit robot is unchanged. Not in spec §1.15 step 3's words; Gate 2a should know.
  - The first build had `GLOW_FLICKER_LOW` 0.35 and `GLOW_FLICKER_MIN_SECONDS` 0.08; the review held them to the
    spec's first cuts, 0.3 and 0.12.
  - Mutants, each caught: the dips drawn with `Math.random`; the last step before `seconds`; reduced motion ignored;
    four dips in one second; the flicker written on the body's light level.

- [x] **Task 27c: `useGlowPulse.ts` — the glow swells with the robot's own notes**

  **Description:** Spec §1.15 step 4 (ruled 2026-12-27: its own notes, not the song's beat). A new hook
  `useGlowPulse({ root, robotId, enabled })`, called by `RobotBody` for the world body alone, subscribes with
  `onRobotNote(robotId, …)` and, for each note, plays on one GSAP timeline, `glow-pulse-${robotId}` in `timelineMap`'s
  `'world'` scope: at `event.lead` the root's `--gem-glow-pulse` (`GLOW_PULSE_VAR`) rises from where it stands to 1
  over `GLOW_PULSE_RISE_SECONDS`, then eases to `GLOW_PULSE_FLOOR` over `GLOW_PULSE_FALL_SECONDS`. A note mid-swell
  replaces the rest of the last one and rises from the level as it stands. On mount it writes the floor; under reduced
  motion it writes 1 and does not subscribe; unmount unsubscribes and kills the timeline. `RobotGem`'s glow group
  opacity becomes `calc(dim * var(--gem-glow-power, 1) * var(--gem-glow-pulse, 1))`. The hook calls no engine,
  schedules nothing and reads no transport. `GLOW_PULSE_FLOOR`, `GLOW_PULSE_RISE_SECONDS` and `GLOW_PULSE_FALL_SECONDS`
  join `constants/index.ts`.

  **Proof:** RED test —
  - `src/components/robot/gem/useGlowPulse.test.tsx`, real GSAP: mounting writes the floor; a note emitted
    (`emitRobotNote`) with `lead` L leaves the level at the floor until L, at 1 by L + rise, and back at the floor by
    L + rise + fall, never above 1 or below the floor; a second note emitted mid-fall rises from the level it finds
    (no drop to the floor first); another robot's note moves nothing; reduced motion writes 1 and never listens
    (`hasRobotNoteListener` false); disabled does nothing; unmount unsubscribes and leaves no `glow-pulse-` timeline;
    the world's power-off pause holds the level where it is.
  - `src/components/robot/gem/RobotGem.test.tsx`: the glow group's opacity multiplies the dim, the power level and the
    pulse level.
  - `src/components/robot/RobotBody.test.tsx`: the world body listens to its robot's notes; the avatar and a card do
    not.

  **Acceptance criteria:**
  - [x] Only the glow's strength follows the notes; its colour and shape, and the body's geometry, colour and dials,
        are untouched (the existing tests pass unmodified).
  - [x] A swell never pops: each note rises from where the level stands.
  - [x] Audio flows to the picture only: the hook subscribes to note events and nothing else of the engine.

  **Mutants:** the swell started from the floor instead of where it stands; the note's `lead` ignored (the swell at
  the announcement); reduced motion ignored; the avatar listening; the pulse written on the power level; the timeline
  left alive on unmount.

  **Verification:** `npx vitest run src/components/robot src/engine/noteEvents.test.ts`

  **Dependencies:** Task 27b (both write the glow's opacity; the order keeps one edit each).

  **Files:** `src/components/robot/gem/useGlowPulse.ts` (new), `src/components/robot/gem/useGlowPulse.test.tsx` (new),
  `src/components/robot/gem/RobotGem.tsx`, `src/components/robot/gem/RobotGem.test.tsx`,
  `src/components/robot/RobotBody.tsx`, `src/components/robot/RobotBody.test.tsx`, `src/constants/index.ts`

  **Estimated scope:** S

  **Done (2026-12-27):** the world body's glow swells with its robot's own notes. `useGlowPulse({ root, robotId,
  enabled })`, called by `RobotBody` for `motion === 'world'` alone, listens with `onRobotNote` and writes
  `--gem-glow-pulse` (`GLOW_PULSE_VAR`) on `g.gem`: the floor on mount; for each note, from where the level stands at
  the note's `lead` up to 1 over `GLOW_PULSE_RISE_SECONDS` (0.08, sine out), then back to `GLOW_PULSE_FLOOR` (0.6) over
  `GLOW_PULSE_FALL_SECONDS` (0.9, sine in-out). `RobotGem`'s glow opacity is
  `calc(dim * var(--gem-glow-power, 1) * var(--gem-glow-pulse, 1))`. Under reduced motion it writes 1 and does not
  listen; unmount unsubscribes and kills `glow-pulse-${robotId}` (`'world'` scope, so a power-off pauses it).
  - Built differently from the Description's "a note mid-swell replaces the rest of the last one": a note is told of
    before it sounds (by the lead, about 0.15 to 0.25 s, more with the note cloud's preview), and a busy part has
    several told of and not yet sounding, so replacing at the announcement would cut each swell before it began. A
    note takes over when it lands, as spec §1.15 step 4's "a note that lands mid-swell" says: the hook keeps the swell
    under way and the notes still to land (runtime only), a pure `pulseLevelAt` gives the level at any moment, and each
    note rebuilds the one timeline, a clock from now to the last swell's end that writes that level. A test holds a
    note told of before the last one lands from cancelling it.
  - Two existing tests changed: the glow's opacity string (RobotGem, RobotBody), and the note-cloud case "a world body
    draws no cloud" no longer asserts the world body has no note listener (it listens now, for the glow); it still
    places no note.
  - For Gate 2a: every world robot now listens, so the engine builds note events for the whole fleet, and each swell
    writes a CSS variable every frame over a blurred group; the `perf:trace` A/B with and without the pulse should run
    with busy parts. No test checks the level is continuous across a resume after a power-off (the logic rebases from
    the level as it stands).
  - Mutants, each caught: the swell from the floor; the `lead` ignored; reduced motion ignored; the avatar listening;
    the pulse written on the power level; the timeline left alive on unmount.
  - **Superseded by Task 27d (ruled 2026-12-27, his look):** "the flash is too slow, so on faster notes we lose it";
    ruled "use the robot's own lights, and make the glow steady" (spec §1.15 step 4 amended). The pulse's machinery
    (the notes still to land, a note taking over when it lands) moves to the note lights; the glow's pulse goes.

- [x] **Task 27d: `useNoteLights.ts` — the robot's own two lights flash with its notes, taking turns; the glow steady**

  **Description:** Spec §1.15 step 4 as amended 2026-12-27. `useGlowPulse.ts` and its test become `useNoteLights.ts`
  and `useNoteLights.test.tsx` (`git mv`, so the history follows): `useNoteLights({ root, robotId, enabled })`,
  called by `RobotBody` for the world body alone as the pulse was, listens with `onRobotNote` and hands the notes to
  the two lights in turn, the first note told of to the left, the next to the right. Each side keeps its own state
  (its swell under way, its notes still to land) and its level is worked out by the same pure function as the pulse's
  (renamed for a light, `flashLevelAt`), with `NOTE_LIGHT_RISE_SECONDS`, `NOTE_LIGHT_FALL_SECONDS` and
  `NOTE_LIGHT_FLOOR`; each note rebuilds the robot's one timeline, `note-lights-${robotId}` in the `'world'` scope, a
  clock from now to the later side's rest that writes both sides' levels, `--gem-note-light-left` and
  `--gem-note-light-right` (`NOTE_LIGHT_LEFT_VAR`, `NOTE_LIGHT_RIGHT_VAR`), on the root. Mount writes the floor on both;
  reduced motion writes 1 on both and does not listen; unmount unsubscribes and kills the timeline.
  `RobotGem`'s `BevelledPart`, given `power`, wraps each light's circles in an inner `g.gem__note-light` whose opacity
  is its side's property (fallback 1), the side found by x: the light with the smaller x is left (a tie: the first
  in `part.lights` is left). The light's own group keeps `opacity={lightOpacity}`; cards and the avatar draw no inner
  group. The glow's group opacity goes back to `calc(dim * var(--gem-glow-power, 1))`. `GLOW_PULSE_VAR` and the three
  `GLOW_PULSE_*` constants go; `NOTE_LIGHT_FLOOR` (0.5), `NOTE_LIGHT_RISE_SECONDS` (0.03) and `NOTE_LIGHT_FALL_SECONDS`
  (0.15) join `constants/index.ts`.

  **Proof:** RED test —
  - `src/components/robot/gem/useNoteLights.test.tsx`, real GSAP (the pulse's cases carried over to one side, then):
    mounting writes the floor on both sides; notes take turns, left, right, left (three notes told of together, each
    side's level read at each note's lead + rise); a note on one side leaves the other side's level alone; a second
    note on the same side, landing mid-fall, rises from the level it finds; a note told of before its side's last
    note lands does not cancel that flash; two notes 0.09 s apart (sixteenths at 160 BPM) each reach 1 on their own
    light and each light is back under its floor + 0.1 before its next note lands (the fast part shows every note);
    reduced motion writes 1 on both and never listens; disabled writes nothing; unmount unsubscribes and leaves no
    `note-lights-` timeline; the world's pause holds both levels; nothing is written on the glow's power level.
  - `src/components/robot/gem/RobotGem.test.tsx`: a power body's two lights each hold one `g.gem__note-light` reading
    the left or right property, the left being the light with the smaller x; a body without `power` holds none; the
    glow group's opacity is the battery dim times the power level alone.
  - `src/components/robot/RobotBody.test.tsx`: the world body listens and writes the floor on both sides; the avatar
    and a card write neither; the glow's opacity string is back to the dim times the power level.

  **Acceptance criteria:**
  - [x] The glow is steady: no note moves it (spec §1.15 step 4).
  - [x] A flash multiplies the lights' dial and never sets it: the light's own opacity is `lightOpacity` as before,
        and the existing light tests pass unmodified.
  - [x] Each light shows every other note, and a flash never pops: each note rises from where its light stands.
  - [x] Audio flows to the picture only: the hook subscribes to note events and nothing else of the engine.

  **Mutants:** every note on the left light (no turns); the sides found by index, not by x; the flash from the floor
  instead of where it stands; the `lead` ignored; the flash written on the light's own opacity (the dial); reduced
  motion ignored; the glow still pulsing; the timeline left alive on unmount.

  **Verification:** `npx vitest run src/components/robot src/engine/noteEvents.test.ts`

  **Dependencies:** Task 27c.

  **Files:** `src/components/robot/gem/useGlowPulse.ts` → `useNoteLights.ts`, `useGlowPulse.test.tsx` →
  `useNoteLights.test.tsx`, `src/components/robot/gem/RobotGem.tsx`, `src/components/robot/gem/RobotGem.test.tsx`,
  `src/components/robot/RobotBody.tsx`, `src/components/robot/RobotBody.test.tsx`, `src/constants/index.ts`

  **Estimated scope:** S

  **Done (2026-12-27):** the world body's two lights flash with its robot's own notes, taking turns, and the glow is
  steady. `useNoteLights({ root, robotId, enabled })`, called by `RobotBody` for `motion === 'world'` alone, listens
  with `onRobotNote` and hands each note told of to the next light in turn, left first. Each side keeps its own flash
  under way and notes still to land (runtime only); the pure `flashLevelAt` (the pulse's logic, renamed) gives a light's
  level, and each note rebuilds the one `note-lights-${robotId}` timeline (`'world'` scope), a clock from now to the
  later side's rest that writes `--gem-note-light-left` and `--gem-note-light-right` (`NOTE_LIGHT_LEFT_VAR`,
  `NOTE_LIGHT_RIGHT_VAR`). A flash rises from where its light stands to 1 over `NOTE_LIGHT_RISE_SECONDS` (0.03, sine out)
  and eases to `NOTE_LIGHT_FLOOR` (0.5) over `NOTE_LIGHT_FALL_SECONDS` (0.15, sine in-out). Mount writes the floor on
  both; reduced motion writes 1 on both and does not listen; unmount unsubscribes and kills the timeline. `RobotGem`'s
  `BevelledPart`, given `power`, wraps each light's circles in `g.gem__note-light` reading its side's property (the
  smaller x is left, a tie the first in `part.lights`); the light's own group keeps `opacity={lightOpacity}`. The glow's
  opacity is `calc(dim * var(--gem-glow-power, 1))` again; `GLOW_PULSE_VAR` and the `GLOW_PULSE_*` constants are gone.
  - Moved with `git mv`, but git records no rename: both files changed past its default 50% similarity (two sides and
    new names; the test file reads as a rename only at `-M30%`), so `git log --follow` stops at this commit; Task 27c's
    commit, 7208547d, holds their history.
  - Existing tests changed: the glow's opacity string (RobotGem, RobotBody), the RobotBody world-body listener case
    (now the note lights' floor on both sides), and the note-cloud case's title ("listens for its note lights alone").
    The light tests are unmodified.
  - Mutants, each caught: every note on the left; the sides by index; the flash from the floor; the `lead` ignored;
    the flash written on the light's own group (the dial); reduced motion ignored; the glow still pulsing; the timeline
    left alive on unmount.

### Phase 8b: The review's follow-ups (the review of Tasks 25 to 27d, 2026-12-27: CHANGES NEEDED)

The review, done in a fresh session, read Tasks 25, 26, 27, 27a, 27b, 27c and 27d, and the two glow tune commits
(49980293, e2189a05), as one diff: `757b5454..75b79385`, checked out clean at `75b79385`. It ran
`npm run build:types` (clean), `npm run lint` (0 errors, the 4 known `react-refresh` warnings) and the tasks' named
test files:
- `src/systems/lifecycleSim.test.ts`, `workLoop.test.ts`, `workLoop.integration.test.ts`, `spawnSystem.test.ts`,
  `siteAndSpot.test.ts`, `src/components/robot` and `src/engine/noteEvents.test.ts`;
- 36 files: 1,687 passed, 1 skipped, 1 failed, plus the known `onTaskUpdate` worker timeout (backlog 66).

It found one thing required: a sim test that times out when the suite runs in parallel (Task 27e), so Gate 2a's first
box would fail on it. Of its three Considers:
- Two are costs Gate 2a's `perf:trace` box did not measure, and that box is amended below:
  - the note lights' listener runs inside the audio scheduling callback for every note of every world robot;
  - a flash may re-raster the blurred glow over the light.
- The third is `sketch:songs`' turn-back line, which reports a miss on every run now that Gate 2 accepted the call
  backs (Task 27f).

Of the nits:
- `chooseSlideOut`'s copy of `nearestSite` is Task 27g.
- Two nits are left:
  - the "a few worlds" test (line 1519) overlaps the placed-worlds test; its door-report row is the only new check;
  - the file sizes are as at Checkpoint B2 (`lifecycleSim.ts` 1,314 lines, its test 1,578, `workLoop.ts` 1,143).
    Phase 9 deletes from all three.

Recorded, no task:
- With the note cloud's preview on, world robots are told of notes one step early, so a note the voice cap later
  refuses still flashes, as the avatar's cloud already shows it.
- The sim's call back stands a robot `'emerging'` at once (`giveUpHome`), where the app's `emergeOnBar` powers it up
  over its seconds. The seconds in view after a call back may read slightly short.

The seams the review checked hold:
- `chooseSlideOut` is the one choice for the loop and the sim.
- `firstPlaces` is the one function for spawn and the sim.
- `goHomePause`, `leavesOtherWay` and `slideOutSpread` are the cue's own draws.
- The sim's cue mirrors `stageCues.ts`.
- Nothing of the glow's pulse is left.
- Only the Top has lights.
- The measure tick's cost is unchanged.

Security: nothing on this axis. Not checked: the full suite, `npm run build`, the dev server, `perf:trace`, the review's
own mutation runs, `sketch:out-of-sight` and `sketch:songs`.

- [x] **Task 27e: `lifecycleSim.test.ts` — the full-grid test on the shipped cooldown; the five-candidate report
  behind `LIFECYCLE_SIM_REPORT`**

  **Description:** The test "over the full grid at 20, 110 and 200 BPM for 10 minutes: zero robots offstage while
  visible" (line 1512) runs `runReadinessSim` over 121 worlds × 5 cooldown candidates × 3 tempos × 600 s. Since Tasks
  25 and 26 every leave and every slide out searches real cover:
  - Alone, the test takes 117.7 s against its 120 s timeout.
  - In the review's 36-file run it timed out.
  - `npm test` runs more workers still.

  It checks only `offstageWhileVisible === 0`, which the sim holds by construction:
  - every write of `'offstage'` sets `visible = false`;
  - the slide out sets `visible = true` before `'emerging'`;
  - the placed-worlds test (line 1348) checks the same number on real worlds.

  The candidates matter only to the readiness report it prints under `LIFECYCLE_SIM_REPORT`, so the change is:
  - The test runs the shipped cooldown alone (`candidates: COOLDOWN_CANDIDATES.slice(0, 1)`, the
    `COOLDOWN_PER_SITE/MIN/MAX` row), about a fifth of the work. Its title and what it checks stay.
  - The five-candidate readiness report moves into the `it.runIf(!!process.env.LIFECYCLE_SIM_REPORT)` test (line
    1531). That test then runs every candidate and prints the door report from the shipped candidate's rows (filtered
    by its label), then `formatReadinessReport` over all the rows and seeds. Its 600 s timeout holds.

  **Crawford's ruling (2026-12-28): "narrow it, keep the test".** Cutting it was the other choice, since the
  placed-worlds test and `sketch:songs` carry the same number. He chose to keep it as a full-world check, narrowed.

  **Proof:** No new test: it narrows a test's work, not what it checks. The review's 36-file run passes.

  **Acceptance criteria:**
  - [x] The full-grid test asserts what it did, over the shipped cooldown, well inside its timeout in a parallel run.
  - [x] `LIFECYCLE_SIM_REPORT=1` still prints the five-candidate readiness report and the door report.
  - [x] The review's 36-file run (Verification) passes with no timeout.

  **Verification:** `npx vitest run src/systems/lifecycleSim.test.ts src/systems/workLoop.test.ts
  src/systems/workLoop.integration.test.ts src/systems/spawnSystem.test.ts src/systems/siteAndSpot.test.ts
  src/components/robot src/engine/noteEvents.test.ts`, then the report test once with `LIFECYCLE_SIM_REPORT` set.

  **Dependencies:** Task 27d.

  **Files:** `src/systems/lifecycleSim.test.ts`

  **Estimated scope:** XS

  **Done (2026-12-28):** the full-grid test runs `runReadinessSim` over `COOLDOWN_CANDIDATES.slice(0, 1)` and checks
  `offstageWhileVisible === 0` on every row, as before; its title is unchanged and it prints nothing. The
  `LIFECYCLE_SIM_REPORT` test runs every candidate and prints the door report from the shipped candidate's rows
  (filtered by `COOLDOWN_CANDIDATES[0].label`), then `formatReadinessReport` over all the rows and, again, their seeds.
  The 36-file Verification run: 36 files, 1,688 passed, 1 skipped, the full-grid test 31.7 s (it timed out in the
  review's run), plus the known `onTaskUpdate` worker timeout (backlog 66). The report run: 128.9 s inside its 600 s;
  the door report reads 12, 927 and 660 turn-backs at 20, 110 and 200 BPM, the review's numbers, and the readiness
  report has all five candidates' rows and worst-seeds tables. The reviewer's title nit is left: the task keeps the
  title, and the report is still printed with `LIFECYCLE_SIM_REPORT`.

- [x] **Task 27f: `songRun.harness.ts` — turn-backs read, not a criterion**

  **Description:** `sketch:songs` prints "0 turn-backs at each loop tempo (THE_CATALOGUE §5.5)" as MET or MISSED,
  FLAGGED (line 106). Since spec §1.13 a robot going home is called back if the new song needs it. Gate 2 accepted
  those call backs (2026-12-27). So the line reads MISSED, FLAGGED at every run (the review's numbers: 12 at 20 BPM,
  927 at 110, 660 at 200), and a real miss would be lost beside it.

  The change:
  - The line leaves the criteria.
  - Turn-backs stay in the report as a reading, the door table's column. The criteria list keeps the chorus and the
    break.
  - The header comment (lines 14 to 19) says turn-backs are read, not met, since Gate 2 (roadmap 107).
  - No spec text changes.

  **Proof:** No test: a sketch script's printed criteria (CLAUDE.md, no RED test for a task with no behaviour). Its
  proof is a run of `npm run sketch:songs`: no turn-back criterion, and the door table still carries the column.

  **Acceptance criteria:**
  - [x] `sketch:songs` prints no MET or MISSED for turn-backs; the count is still in its door table.
  - [x] The header comment matches what it prints.

  **Verification:** `npm run sketch:songs`; `npm run build:types`; `npm run lint`.

  **Dependencies:** Task 27e.

  **Files:** `scripts/sketch/songRun.harness.ts`

  **Estimated scope:** XS

  **Done (2026-12-28):** the per-tempo "0 turn-backs" line is gone from the criteria; the criteria list keeps the
  opener's chorus and the break's first bars, then the songs over 7 minutes. The header comment says the door table's
  turn-backs are a reading, since a robot going home is called back when the new song needs it (spec §1.13), as Gate 2
  accepted; the "late members under 5 %" clause went with it. The `sketch:songs` run (69 s): the door table reads 12,
  927 and 660 turn-backs at 20, 110 and 200 BPM, the review's numbers, and no criterion names them; the break's
  criterion MET; the opener's chorus MISSED as before (25 BPM 134 s, 40 BPM 84 s, 80 and 160 BPM 84 s), unchanged by
  this task; plus the known `onTaskUpdate` worker timeout (backlog 66). `build:types` clean, lint 0 errors (the 4
  known warnings). The reviewer's blank-lines nit (lines 62-63) is outside the diff and left.

- [x] **Task 27g: `siteAndSpot.ts` — one nearest park, for the slide out and the loop**

  **Description:** `chooseSlideOut` (`siteAndSpot.ts:208`) falls back to the park nearest the robot's centre with
  `nearest(robotCentre(robot, getRobotGem(robot.gemSeed)), ground.sites.values())`. That is `workLoop.ts`'s
  `nearestSite` (line 858) written again, and `nearestSite` still has one caller (line 741).

  The change:
  - One function, exported from `siteAndSpot.ts` beside `chooseSlideOut`, takes the sites and a `LoopRobot` and
    returns the nearest park, or `null` when there are none.
  - `chooseSlideOut` and `workLoop.ts`'s caller use it, and `nearestSite` goes.
  - No behaviour changes.

  **Proof:** No new test: it moves code, not behaviour. The existing slide-out tests (`siteAndSpot.test.ts`,
  `workLoop.test.ts`) and the sim's pass.

  **Acceptance criteria:**
  - [x] One nearest-park function in source; `nearestSite` gone.
  - [x] The Verification files pass unmodified.

  **Verification:** `npx vitest run src/systems/siteAndSpot.test.ts src/systems/workLoop.test.ts
  src/systems/workLoop.integration.test.ts src/systems/lifecycleSim.test.ts`; `npm run build:types`; `npm run lint`.

  **Dependencies:** Task 27f.

  **Files:** `src/systems/siteAndSpot.ts`, `src/systems/workLoop.ts`

  **Estimated scope:** XS

  **Done (2026-12-28):** `nearestPark(sites, robot)` is exported from `siteAndSpot.ts` beside `chooseSlideOut`: `nearest`
  over the sites from the robot's centre, null with no site. `chooseSlideOut`'s fallback and `workLoop.ts`'s `sendOut`
  (with `loop.sites.values()`) call it; `nearestSite` is gone, and with it `workLoop.ts`'s imports of `nearest` and
  `robotCentre`. The four Verification files, unmodified: 347 passed, 1 skipped (the full-grid test 25.0 s).
  `build:types` clean, lint 0 errors (the 4 known warnings). The reviewer approved with no findings.

### GATE 2a: the glow's look — STOP, Crawford's eye
- [x] `npm test` and `npm run build` pass.
  - Run 2026-12-28 at 164c9a12: `npm test` 415 files, 17,952 passed, 1 skipped, exit 0, plus three `onTaskUpdate`
    worker timeouts (backlog 66; a smoke run of the perf script shared the machine for part of it). `npm run build`
    clean (the known chunk-size warning).
- [x] Claude runs `npm run perf:trace` on a dense world with the glow and without it (the glow's group removed for the
      A/B), and with the note lights and without them, with busy parts playing (every world robot now listens, so
      the engine builds note events for the whole fleet), and reports the raster times here.
  - **Amended 2026-12-27 (the review of Tasks 25 to 27d, Considers 1 and 2):**
    - Raster alone would not show the note lights' cost. Their listener runs synchronously inside `triggerWithCap`,
      in Tone's scheduling callback. For each note of each world robot it does two `rebase` calls, a sort, a new GSAP
      timeline and a kill of the old one: about 160 a second for 12 robots at sixteenths at 200 BPM. So the note
      lights' A/B also reports long tasks and audio underruns (the `?debug` HUD's count), against Tone's 100 ms
      lookahead.
    - A flash changes a light's opacity inside the same mover layer as the blurred glow, so it may re-raster the blur
      over the light: the cost spec §1.15 step 4 gave for dropping the pulse. The A/B with and without the note
      lights is read for that, and the result is said here.
  - **Run 2026-12-28 at 164c9a12 (machine idle, his word).** Headless Chrome, 1707 × 890 at 1.5 (his desktop's full
    screen), production builds served side by side; Kryndara (`kr1nd4ra` @ 12,68, its own 89 BPM) linked at 40 and
    160 BPM through `s=` (the bpm minted on the dev server), `?debug`. Each run: power on, 20 s, then a 10 s trace
    (`perf:trace`) and the HUD's underrun count before and after. Glow off = `.gem__glow { display: none }` injected
    into the stock build (all 12 hidden, checked); note lights off = a throwaway build with `useNoteLights`'s
    `enabled` false (reverted, never committed). Scripts and traces in the session scratchpad, not the repo.

    | 10 s window | main busy | of it style recalc | GPU main (raster) | long tasks > 50 ms | underruns in window |
    |---|---|---|---|---|---|
    | 160 stock | 5.88 s | 1.42 s | 3.40 s | one, 134 ms | 0 |
    | 160 stock (again) | 5.83 s | 1.44 s | 3.38 s | one, 131 ms | 0 |
    | 160 glow off | 5.74 s | 1.42 s | 2.68 s | one, 131 ms | 0 |
    | 160 note lights off | 4.69 s | 0.40 s | 2.96 s | one, 141 ms | 1 (21 ms) |
    | 40 stock | 4.34 s | 0.62 s | 2.84 s | none | 2 (43 ms) |
    | 40 stock (again) | 3.45 s | 0.47 s | 2.28 s | none | 0 |
    | 40 glow off | 3.44 s | 0.48 s | 1.86 s | none | 0 |
    | 40 note lights off | 3.25 s | 0.23 s | 2.14 s | none | 0 |

    Read:
    - The 160 control repeats within 1 %; the first 40 stock run was the noisy one (its main and GPU both above
      every other 40 row), so the 40 reads are against the second.
    - **The glow** costs raster, not the main thread: GPU main −0.71 s in 10 s at 160 (−21 %), −0.42 s at 40
      (−18 %). The main thread is unchanged.
    - **The note lights** cost the main thread through style recalc, not their listener's JS: recalc 1.42 → 0.40 s
      at 160 (main −1.2 s, about 12 % of the thread), 0.47 → 0.23 s at 40; `FunctionCall` moves 2.03 → 1.95 s. Each
      flash writes a custom property on the gem's root, which restyles its subtree.
    - **A flash re-rasters the glow**, as the review feared, in part: GPU main −0.43 s at 160 (−13 %), −0.14 s at 40
      (−6 %) with the lights off.
    - **Against Tone's lookahead:** no long task from either. The one long task (131–141 ms, about 22 s after power
      on) is in all four 160 runs, lights and glow or not, so it is not theirs. Underruns 0–2 in every window, the
      lights-off build no better; audio clock ×0.98–1.02, fps 58–63.
    - Caveat: headless Chrome does not reproduce his laptop's full-screen raster load (2026-10-16), so these are
      the variants against each other, not his machine's numbers.
- [x] His look (spec §1.15): in a dense world on desktop at about 40 and 160 BPM, the glow is little, steady and in the
      company's colour; the flicker reads as a light catching and dying, not a strobe; the body's power-down and the
      glow's flicker sit together; a selected company's halo over the glow is not too much; a robot moved to another
      company re-colours without a pop; the note lights show every note at both tempos, the two taking turns,
      without reading as a strobe, and the lights at rest look right at the floor. The ten constants are tuned here.
      Anything he asks for is a new task here, before Phase 9.
  - Added 2026-12-28 (Phase 8d, spec §1.16): a group coming back from a side does not form a column at the edge, and
    one coming out of buildings does not sit beside them; each heads to a stop-off of its own, then to work.
    `SLIDE_OUT_STOP_MARGIN` is tuned here.
  - Added 2026-12-28 (Phase 8e, spec §1.17): a group leaving by the edge does not form a column at the side; each swims
    to a spot of its own along the band and leaves by the edge nearest it, some by the top. `LEAVE_BAND` is tuned here.
  - Tuned 2026-12-27 (ahead of the gate, his look): "make the glow 20% larger and 20% darker": `GLOW_BLUR` 3 → 3.6
    and `GLOW_SPREAD` 1.5 → 1.8 (the reach × 1.2; the spread plus three blur widths, 12.6 units, still fits the
    canvas's spare 16, as the filter-region test holds), `GLOW_OPACITY` 0.8 → 0.64 (the colour kept: it is identity).
  - Then "blur 5 and spread 2.5": 2.5 + 3 × 5 = 17.5 overran the sides on the widest bodies (over 5000 seeds the canvas
    leaves at least 22 above and below but only 16 at the sides; the fit test's two seeds were not among the widest).
    Offered a faint cut-off at the edge (about 2.5% of the blur's peak); he ruled "make the sides fit": `GLOW_BLUR` 4.5,
    `GLOW_SPREAD` 2.5, 16 exactly; the never-clipped rule (spec §1.15 step 1) stands. The fit test now holds seed
    21286285, the least room at the sides (16.003); blur 5 fails it.

**Passed (2026-12-28), at `cca8f112`:** Crawford: "ok i'm giving my visual approval for the current gate." No task
asked for. The constants stay as they stand: `GLOW_BLUR` 4.5, `GLOW_SPREAD` 2.5, `GLOW_OPACITY` 0.64,
`GLOW_RECOLOUR_SECONDS` 0.6, `GLOW_FLICKERS` 3, `GLOW_FLICKER_LOW` 0.3, `GLOW_FLICKER_MIN_SECONDS` 0.12,
`NOTE_LIGHT_FLOOR` 0.5, `NOTE_LIGHT_RISE_SECONDS` 0.03, `NOTE_LIGHT_FALL_SECONDS` 0.15, `SLIDE_OUT_STOP_MARGIN` 100,
`LEAVE_BAND` 200. Next: Phase 9, Task 28.

- [x] **Task 27h: `useNoteLights.ts`, `RobotGem.tsx` — a flash written on its light, not on the root**

  **Description:** Asked for by Crawford 2026-12-28, from Gate 2a's perf A/B. Each flash frame writes
  `--gem-note-light-left` or `--gem-note-light-right` on the gem's root (`g.gem`). A custom property inherits, so the
  write restyles the whole body's subtree. The A/B measured `Document::recalcStyle` at 1.42 s in 10 s at 160 BPM with
  the lights and 0.40 s without, about 12 % of the main thread. The listener's own JS barely moved (`FunctionCall`
  2.03 → 1.95 s).

  The change writes each light's level on its own inner group, as an opacity, which does not inherit:
  - `RobotGem`'s `BevelledPart`, given `power`, draws each light's inner `g.gem__note-light` with a `data-note-light`
    of `left` or `right` (the side found by x, as now). It has no `style` and no opacity of its own, so it reads 1
    until the hook writes it, the same as the property's fallback 1 today. React never writes the group's opacity,
    so a re-render does not undo a write.
  - `useNoteLights` writes each side's level as `style.opacity` on that side's `g.gem__note-light` under the root. It
    finds the group once, and finds it again when the one it holds is no longer connected (a re-render that redraws
    the Top's lights). A side with no group writes nothing. The floor on mount, 1 under reduced motion, the timeline,
    the turns and the flash's shape are unchanged.
  - `NOTE_LIGHT_LEFT_VAR` and `NOTE_LIGHT_RIGHT_VAR` go. The root carries no note-light property.
  - Spec §1.15 step 4's "How it reaches the lights" paragraph is amended in the same commit: each light's level is the
    opacity of its inner group, written by the hook, in place of a property on the root. The rest of the paragraph
    stands: the light's own group keeps its dial opacity (`lightOpacity`), group opacities multiply, so the flash
    multiplies the dial and never sets it, and cards and the avatar draw no inner group.

  Whether the glow's re-raster under a flash also drops (GPU main −13 % at 160 BPM with the lights off) is not
  claimed. The group's opacity still changes inside the mover layer that holds the blurred glow. The re-run says.

  **Proof:** RED test —
  - `src/components/robot/gem/useNoteLights.test.tsx`: its reads move from the root's property to the side's
    group's `style.opacity`, with every case kept (turns, the flash from where it stands, the `lead`, two sixteenths
    at 160 BPM, reduced motion, disabled, unmount, the pause). New cases:
    - the root's style carries no `--gem-note-light-` property after mount and after a flash;
    - the light's own group (`g.gem__light`) keeps the `opacity` attribute it was given, never `style.opacity`;
    - a re-render that replaces the Top's light groups is written on the new groups at the next frame, not the old.
  - `src/components/robot/gem/RobotGem.test.tsx`: a power body's two lights each hold one `g.gem__note-light` with
    `data-note-light` `left` or `right` (the smaller x is left; a tie, the first in `part.lights`). Neither has a
    `style` or an `opacity`. A body without `power` holds none.
  - `src/components/robot/RobotBody.test.tsx`: the world body's two note-light groups read the floor; the avatar and
    a card hold no note-light group.

  **Acceptance criteria:**
  - [x] No flash writes on the root: a flash restyles its own group only.
  - [x] Every behaviour of Task 27d holds: turns, no pop, the `lead`, the floor at rest, reduced motion, the pause,
        the flash multiplying the dial. Its cases pass with their reads moved, and the light tests are unmodified.
  - [x] A re-render that redraws the lights does not strand the flash on detached groups.
  - [x] Gate 2a's note-lights A/B, re-run on Kryndara at 160 BPM against a build with the lights off (the same
        recipe, recorded at the gate), shows the style recalc gap closed or nearly. The GPU reading is reported as
        found.

  **Mutants:** the level still written on the root; written on `g.gem__light` (the dial); the sides swapped; the
  group held after a re-render (no reconnect check); the group drawn with an `opacity` or `style` of its own (React
  overwriting the write on re-render).

  **Verification:** `npx vitest run src/components/robot src/engine/noteEvents.test.ts`; `npm run build:types`;
  `npm run lint`; then the A/B: `npm run build`, a throwaway lights-off build, both served, `perf:trace` on 10 s
  windows at 160 BPM with the stock build run twice, the machine idle.

  **Dependencies:** Task 27g.

  **Files:** `src/components/robot/gem/useNoteLights.ts`, `src/components/robot/gem/useNoteLights.test.tsx`,
  `src/components/robot/gem/RobotGem.tsx`, `src/components/robot/gem/RobotGem.test.tsx`,
  `src/components/robot/RobotBody.test.tsx`, `docs/specs/ROBOTS_OUT_OF_SIGHT.md`

  **Estimated scope:** S

  **Done (2026-12-28):** each flash is written as `style.opacity` on its side's `g.gem__note-light`, which `RobotGem`
  marks `data-note-light` (`NOTE_LIGHT_ATTR`) `left` or `right` (the side by x, as before), with no opacity or style of
  its own. `useNoteLights` finds each side's group once under the root and again when the one it holds is no longer
  connected, then forgets what it last wrote, so a redrawn group is written even at an unchanged level. Reduced
  motion writes 1 on both groups. `NOTE_LIGHT_LEFT_VAR` and `NOTE_LIGHT_RIGHT_VAR` are gone. Spec §1.15 step 4's "How
  it reaches the lights" is amended.
  - Existing tests changed: `useNoteLights.test.tsx`'s reads moved from the root's properties to the side's group
    (every case kept; the harness now draws the two light groups, right first, so a side is found by its mark, not by
    order); `RobotGem.test.tsx`'s two side tests read the mark, not the `var()` string; `RobotBody.test.tsx`'s
    world-body case reads the groups, and the avatar and a card hold none. The light tests are unmodified.
  - New cases: nothing on the root after mount or a flash; the light's own group keeps its `opacity` attribute and is
    never written; a re-render that redraws the lights is written on the new groups, the floor included.
  - Mutants, each caught: still written on the root; written on `g.gem__light`; the sides swapped; no reconnect
    check; the inner group drawn with a style of its own. Plus one of mine: the last value not forgotten on a reconnect
    (the redrawn group left at 1).
  - Verification: `src/components/robot` and `noteEvents.test.ts`, 31 files, 1,036 passed; `build:types` clean; lint
    0 errors (the 4 known warnings).
  - The A/B, re-run on Kryndara at 160 BPM with Gate 2a's recipe, machine idle, the served bundle checked for the new
    mark:

    | 10 s window, 160 BPM | main busy | of it style recalc | GPU main | long tasks > 50 ms | underruns |
    |---|---|---|---|---|---|
    | stock, before (Gate 2a) | 5.88 s, 5.83 s | 1.42 s, 1.44 s | 3.40 s, 3.38 s | one, ~130 ms | 0 |
    | stock, Task 27h | 4.82 s, 4.94 s | 0.42 s, 0.42 s | 3.34 s, 3.48 s | one, 134 / 141 ms | 0 |
    | note lights off | 4.68 s | 0.40 s | 2.99 s | one, 145 ms | 0 |

    The style recalc gap is closed (0.42 s against 0.40 s off), and the main thread is within 0.2 s of the lights-off
    build. The GPU reading is unchanged: a flash still re-rasters in the mover layer with the blurred glow, about
    0.4 s in 10 s (12 %) over the lights-off build, as before. The ~135 ms long task about 22 s after power on is in
    every run, lights or not.
  - Reviewer: APPROVE, no must fix. Two nits: the line wraps in the spec and the hook's header, fixed; a body turning
    `power` on without the hook re-running would show its lights at 1 until a note, which cannot happen since
    `RobotBody` ties `enabled` to the same `powered`.

- [x] **Task 27i: the glow's re-raster under a flash — measured, then fixed if it pays** (verification open: the
      dev-server look, at Gate 2a box 3)

  **Description:** Asked for by Crawford 2026-12-28, from Task 27h's A/B. With the note lights on, GPU main runs
  about 0.4 s in 10 s (12 %) over a build with them off at 160 BPM (3.34 s and 3.48 s against 2.99 s). Task 27h's
  restyle fix did not move it.

  Why it happens:
  - Each robot is one compositor layer, its mover `div` (`will-change: transform`, OceanScene.css `.mover`). It holds
    one `svg`, then the robot's group, `.robot__row` (the back row's scale), `g.gem` (the body-scale dial), and
    inside that the blurred glow (`g.gem__glow`, the gem's one `feGaussianBlur`) and the Top's two note lights.
  - A flash changes a light group's opacity, so Chrome re-rasters the tiles under the light. The glow's blur covers
    those tiles, so the blur runs again on every flash frame.

  This task is a spike first, since nothing yet shows which fix works in Chrome. A layer change is an animation
  architecture question (CLAUDE.md), so it stops for his ruling before any code.

  **Step 1, the spike (no product change).** Measure each candidate by injecting it into the stock build with Gate
  2a's recipe: `measure.mjs`'s CSS argument, or a `Runtime.evaluate` of a DOM rearrangement. Kryndara at 160 BPM, 10 s
  windows, machine idle, stock run twice, a lights-off build as the floor. For each candidate, record GPU main,
  main busy, `Paint`, the compositor layer count (`LayerTree` or `perf:idle`'s raster-by-layer table), underruns, and
  a look at a screenshot that the glow and lights still draw. The candidates, cheapest first:
  - **A. The lights on their own layers:** `.gem__note-light { will-change: opacity }`. If Chrome composites an SVG
    child's opacity, a flash rasters nothing; if it does not, the rule does nothing.
  - **B. The glow on its own layer:** `.gem__glow { will-change: transform }`. If Chrome gives an SVG child a layer of
    its own, the blur is rastered once and a flash re-rasters the body's tiles without it.
  - **C. The glow in an `svg` of its own:** a sibling `svg` under the body's, inside the same mover, with
    `will-change: transform` of its own. The spike builds it with a DOM rearrangement: the glow group moved out, and
    the robot's group transforms copied once. As a product change it is the costly one:
    - the glow `svg` must carry the back row's scale and the body-scale dial, kept in step, with no pop when either
      moves (the Visual Mapping guardrail);
    - a layer switch's dissolve copy (`createCopy`, a `<use>` of the robot's group) would no longer draw the glow;
    - it adds one layer a robot.

  **Step 2: stop.** Record the spike's table in this task and stop at Crawford's ruling. He picks a candidate (or
  none: the cost stays, recorded). Then:
  - **A or B** is a CSS rule in `OceanScene.css`, scoped to `.mover--robot` so only world bodies take it (the gem has
    no stylesheet of its own), with a comment that says why. Proof: no RED test (CSS only,
    CLAUDE.md); the A/B re-run with the rule shipped, and a look in the dev server (the glow, the flicker, the lights
    and the selected company's halo unchanged).
  - **C** is written as its own task, with RED tests, before it is built.

  **Proof:** Step 1 is a measurement, recorded here with its table. No test.

  **Acceptance criteria:**
  - [x] Each candidate measured against the same stock runs and the lights-off floor, its GPU main, main busy, layer
        count and underruns recorded, and its look checked on a screenshot.
  - [x] A candidate that draws wrong (the glow clipped, missing or over the body; a light missing) is recorded as
        failing, whatever it saves.
  - [x] Crawford's ruling recorded; A or B shipped and re-measured, or C written as a task, or the cost recorded as
        kept.

  **Verification:** the spike's runs (Gate 2a's recipe); if A or B ships, `npm run build:types`, `npm run lint`, the
  A/B re-run and the dev-server look.

  **Dependencies:** Task 27h.

  **Files:** the spike: this file only (its scripts are scratch). A or B: `src/components/panels/screen/worldView/
  OceanScene.css` and this file.

  **Estimated scope:** S (the spike); C would be M, as its own task.

  **Spike (2026-12-28, at 6ea21eea):** Gate 2a's recipe. Headless Chrome, 1707 × 890 at 1.5, Kryndara at 160 BPM
  (`s=1.q1ZKUrIyNDOoBQA`), `?debug`, power on, 20 s, the candidate injected, 3 s, the layer count (`LayerTree`), then
  a 10 s trace. The stock build is HEAD's; the floor is Task 27h's lights-off build (it carries the `data-note-light`
  mark, `enabled` false). A and B are `measure.mjs`'s CSS argument, scoped to `.mover--robot`. C is a DOM script:
  each world robot's `g.gem__glow` moved into a new `svg` prepended to its mover (`position: absolute`,
  `z-index: -1`, `will-change: transform`), its group given the glow parent's screen matrix against the new `svg`'s.
  After each window, close-ups at 4× of the three robots nearest the centre. Scripts, traces and shots are in the
  session scratchpad, not the repo.

  | 10 s window, 160 BPM | GPU main | main busy | `Paint` | `PaintArtifactCompositor::Update` | style recalc | layers | underruns in window | look |
  |---|---|---|---|---|---|---|---|---|
  | stock | 3.88 s | 5.32 s | 0.47 s | 0.87 s | 0.45 s | 47 | 18 | — |
  | stock (again) | 3.80 s | 5.18 s | 0.49 s | 0.87 s | 0.43 s | 47 | 35 | — |
  | note lights off (floor) | 3.18 s | 5.03 s | 0.46 s | 0.83 s | 0.43 s | 47 | 10 | — |
  | A, `.gem__note-light { will-change: opacity }` | 3.22 s | 5.11 s | 0.47 s | 0.89 s | 0.40 s | 62 | 21 | as stock |
  | B, `.gem__glow { will-change: transform }` | 3.06 s | 5.36 s | 0.51 s | 0.95 s | 0.42 s | 61 | 30 | as stock |
  | C, the glow in its own `svg` | 3.08 s | 5.37 s | 0.50 s | 0.93 s | 0.41 s | 61 | 38 | **fails** |
  | C (again, the matrix fixed) | 3.00 s | 5.26 s | 0.49 s | 0.90 s | 0.43 s | 61 | 23 | **fails** |

  Read:
  - The stock pair repeats within 2 % (GPU main 3.88 s, 3.80 s) and sits about 0.66 s over the floor: Task 27h's gap
    (0.4 s) again, a little wider on a busier machine.
  - **A** brings GPU main to the floor (3.22 s against 3.18 s) and leaves the main thread as stock (5.11 s, inside the
    stock pair). Chrome does composite an SVG child's `will-change: opacity`: 15 more layers. The close-ups show the
    glow and both lights as stock, a light caught mid-flash at 0.8.
  - **B** goes a little under the floor (3.06 s), but the main thread pays about 0.1 s of compositor update for its
    14 new layers (`PaintArtifactCompositor::Update` 0.95 s against 0.87 s). The look is as stock.
  - **C** fails the look. Its glow draws as a wide haze, several times the stock glow's reach, behind and around the
    body. The geometry is not the cause: a probe read each moved glow path's screen box as identical to stock's on
    every robot sampled. The cause was not found, because C as a product change was the costly one anyway (the
    scale dials kept in step, the dissolve copy, a layer a robot). Its GPU reading (3.00–3.08 s) is about B's.
  - **Underruns do not separate the candidates.** Every window had them, the floor included (10 to 38), with the
    audio clock at ×0.76–0.91 after the window, against Gate 2a's 0–2 and ×0.98–1.02 on 2026-12-28 morning. The
    machine is busier now than then; the main-thread and GPU columns are read against each other, not against
    Gate 2a's.
  - The one ~140 ms long task, about 1.7 s into each trace (about 25 s after power on), is in every run, the floor
    included, as at Gate 2a.
  - **Claude's recommendation: A.** It closes the gap with no main-thread cost, as one CSS rule. The cost is a small
    layer per light. B costs main-thread time to save GPU time below what the lights cost. A does not cover the
    power flicker's re-raster, which is rare (power on and off only).

  **Ruled (Crawford, 2026-12-28):** "Ship the note lights' will-change opacity rule": candidate A.

  **Done (2026-12-28):** `OceanScene.css` gives `.mover--robot .gem__note-light` `will-change: opacity`, with a comment
  that says why, after `.mover__svg`. World bodies only; cards and the avatar draw no note-light group. No test (CSS
  only, CLAUDE.md).
  - Verification: `build:types` clean; lint 0 errors (the 4 known warnings); `npm run build` clean, the served CSS
    checked for the rule.
  - The A/B, re-run on the shipped build with the spike's recipe. The control is the same build with the rule
    cancelled by injected CSS (`will-change: auto !important`); the floor is the lights-off build. The machine was
    quiet this time (underruns 0–1 a window, clock ×0.95–1.01):

    | 10 s window, 160 BPM | GPU main | main busy | `PaintArtifactCompositor::Update` | layers | underruns |
    |---|---|---|---|---|---|
    | shipped (the rule) | 2.88 s | 4.95 s | 0.85 s | 62 | 1 (21 ms) |
    | shipped (again) | 2.91 s | 5.02 s | 0.87 s | 62 | 0 |
    | the rule cancelled | 3.39 s | 4.83 s | 0.79 s | 47 | 0 |
    | note lights off (floor) | 2.98 s | 4.79 s | 0.80 s | 47 | 0 |

    GPU main falls 0.5 s in 10 s (−15 %) to the floor or a little under it. The main thread reads 0.1–0.2 s over the
    cancelled run, about 0.07 s of it compositor update for the 15 new layers, inside the spike's spread between
    stock runs (0.14 s). The ~135 ms long task about 25 s after power on is in every run, as before.
  - The look: the shipped build's 4× close-ups show the glow and both lights as the stock build's, a light caught
    mid-flash. **The dev-server look waits for Gate 2a's box 3** (his look): the flicker and a selected company's
    halo over the glow, which that box names, plus one glance at a layer switch, since the dissolve copy (`createCopy`,
    a `<use>` of the robot's group) may give its copied lights the same layers while it runs.
  - Reviewer, first run: APPROVE, no must fix. Three nits: the dev-server look not yet done (said above); the
    dissolve copy not covered by the re-run (added to the look); `npm test` not run (not asked for a CSS-only task).
  - Reviewer, second run: CHANGES NEEDED, one must fix: the first run's line above read as written before any
    review. It was the first run's real verdict, so it is relabelled, not removed. Two nits, both acted on: the
    open look named at the tick; the CSS comment no longer quotes a measurement (the numbers stay here). Committed
    on Crawford's word, with no third run.

### Phase 8c: The review's follow-ups (the review of Tasks 25 to 27i, 2026-12-28: APPROVE)

The review, done in a fresh session, read Tasks 25 to 27i since Checkpoint B2 (`757b5454..c20f0bc6`), Tasks 25 to 27d
for their seams only (they had their own review, Phase 8b). It ran `npm run build:types` (clean), `npm run lint` (0
errors, the 4 known `react-refresh` warnings) and the tasks' named test files: 36 files, 1,691 passed, 1 skipped, 0
failed, plus the known `onTaskUpdate` worker timeout (backlog 66). Nothing required. Crawford asked for the Considers
and the reasonable nits to be taken care of (2026-12-28):
- Consider 1: the docs task has fallen behind. Task 35's amendment still says the glow has "its gradient" (a blur
  since Task 27a was revised) and names neither the note lights, nor how a flash reaches them (Task 27h), nor the
  layer rule (Task 27i). Spec §1.15 step 4 does not record the rule either, so a later change to the lights' markup
  could lose it with nothing to show it (Task 27j).
- Consider 2: the rule is scoped to `.mover--robot`. A layer switch's dissolve copy is a `.mover--dissolve` drawing
  the robot through a `<use>`, and a descendant selector likely does not reach into the `<use>` shadow tree. If so,
  the copy's lights still flash and re-raster the copy's blurred glow, for the fade, or for a back-to-front copy until
  the swim arrives (Task 27k). The FYI that the rule added 15 layers, not 24 for 12 robots, is read there too.
- Nit: `useNoteLights.ts`'s header line 12 runs past the wrap width (Task 27j).
- Nit left: the full-grid test and the "a few worlds" test check the same number; Phase 9's deletions are the place.

Seams the review checked and found sound: only the Top has lights, so the hook's query never lands on a Mid;
`RobotBody` passes one `powered` flag to `power`, `useNoteLights` and `usePowerMotion`, and `RobotGem` has no key, so
no path redraws the light groups at rest; `nearestPark` behaves exactly as the two copies it replaced; the door table
still prints turn-backs; the audio path's per-note work is unchanged by Task 27h. The power tween still writes three
properties on the root (`usePowerMotion.ts`), a restyle of the whole body on power-down and power-up only, as Task
27i's spike noted. Security: nothing on this axis.

- [x] **Task 27j: the layer rule and the note lights written down — spec §1.15 step 4, Task 35, the hook's header**

  **Description:**
  - Spec §1.15 step 4's "How it reaches the lights" gains the layer rule: on a world body each note-light group is a
    compositor layer of its own (`.mover--robot .gem__note-light { will-change: opacity }`, `OceanScene.css`), so a
    flash is a compositor opacity and does not re-raster the mover's layer and the blurred glow in it (Task 27i). The
    rule depends on the group the hook writes; a change to the lights' markup keeps both.
  - Task 35's amendment for ROBOT_DESIGN: the glow's blur (`GLOW_BLUR`, `GLOW_SPREAD`, `GLOW_OPACITY`, the gem's one
    filter) in place of "its gradient"; the note lights (the Top's two lights taking turns with the robot's own notes,
    the flash written as the opacity of each light's `data-note-light` group, multiplying the dial); and the layer
    rule with why.
  - `useNoteLights.ts`'s header: line 12 rewrapped to the file's width. Comment only.

  **Proof:** No test: docs and a comment (CLAUDE.md). A read of the three against the source.

  **Acceptance criteria:**
  - [x] Spec §1.15 step 4 names the layer rule, its selector and why; every name checks against the source.
  - [x] Task 35's amendment says blur, not gradient, and names the note lights and the layer rule.
  - [x] The hook's header fits its width; nothing else in the file changes.

  **Verification:** a read; `npm run lint`.

  **Dependencies:** Task 27i.

  **Files:** `docs/specs/ROBOTS_OUT_OF_SIGHT.md`, `docs/tasks/ROBOTS_OUT_OF_SIGHT.md`,
  `src/components/robot/gem/useNoteLights.ts`

  **Estimated scope:** XS

  **Done (2026-12-28):** spec §1.15 step 4's "How it reaches the lights" ends with the layer rule, its selector, its
  file and why, and that the rule needs the group the hook writes. Task 35 gains a second amendment under the first:
  the blur (`GLOW_SPREAD`, `GLOW_BLUR`, `GLOW_OPACITY`, the one `feGaussianBlur`, checked against `RobotGem.tsx`), the
  note lights and the layer rule. The first amendment's "gradient" is left as written, since the second corrects it.
  `useNoteLights.ts`'s line 12 is rewrapped, comment only. `npm run lint` 0 errors (the 4 known warnings).

- [x] **Task 27k: the dissolve copy's lights — measured, then fixed if it pays**

  **Description:** A spike first, as Task 27i, since what Chrome does with a rule inside a `<use>` shadow tree is not
  known. A layer change is an animation architecture question (CLAUDE.md), so it stops for his ruling before any code.

  **Step 1, the spike (no product change).** Gate 2a's recipe (Task 27i's `measure.mjs`): Kryndara at 160 BPM, the
  shipped build. A DOM script adds a dissolve copy for several world robots, built as `createCopy` builds one (a
  `.mover--dissolve` in `.ocean-scene__dissolve`, an `svg.mover__svg` holding a `<use href="#world-robot-…">`),
  placed over its robot. Record, against the same build without copies:
  - the compositor layer count, so whether the copies' lights get layers of their own;
  - GPU main and main busy over a 10 s window;
  - and, if the copies' lights get no layers, the same with one candidate rule that might reach them (an unscoped
    `.gem__note-light { will-change: opacity }`, or one scoped to the dissolve layer), with a screenshot that the
    copy, its glow and its lights draw as the robot's.
  - Also why the rule added 15 layers to Kryndara, not 24: which world bodies' lights have none (offstage ones, or
    others), read from the layer tree.

  **Step 2: stop.** Record the table here and stop at Crawford's ruling: a rule shipped and re-measured, or the cost
  recorded as kept (a copy lives for one fade, or until a back-to-front swim arrives).

  **Proof:** Step 1 is a measurement, recorded here. No test. A rule shipped is CSS only (no RED test, CLAUDE.md): the
  re-run and a look are its proof.

  **Acceptance criteria:**
  - [x] The copies' layer count and GPU main recorded against the same build without copies.
  - [x] Why 15 layers, not 24, said.
  - [x] Crawford's ruling recorded, and carried out.

  **Verification:** the spike's runs; if a rule ships, `npm run build:types`, `npm run lint`, `npm run build`, the
  re-run and the dev-server look at Gate 2a box 3.

  **Dependencies:** Task 27j.

  **Files:** the spike: this file only (its scripts are scratch). A rule: `OceanScene.css` and this file.

  **Estimated scope:** S

  **Spike (2026-12-28, at ebcbd121):** Gate 2a's recipe with Task 27i's `measure.mjs`, its layer count extended to name
  each layer's node (`DOM.describeNode`). Headless Chrome, 1707 × 890 at 1.5, Kryndara at 160 BPM
  (`s=1.q1ZKUrIyNDOoBQA`), `?debug`, the shipped build served from the scratchpad; power on, 20 s, the DOM script, 3 s,
  the layer count, then a 10 s trace. The DOM script adds one dissolve copy for each of the 12 world robots, built as
  `createCopy` builds one and placed with its robot's mover transform once (so the copies stay put as the robots
  swim on). 12 copies at once is far more than a layer switch makes (one robot's), so the copies' rows are read
  against each other, not against the no-copies row. Scripts, traces and shots are in the session scratchpad.

  | 10 s window, 160 BPM | layers | note-light layers | GPU main | main busy | underruns in window |
  |---|---|---|---|---|---|
  | shipped, no copies | 62 | 14 | 2.96 s | 5.54 s | 1 |
  | 12 copies | 75 | 14 | 5.08 s | 6.66 s | 14 |
  | 12 copies (again) | 75 | 14 | 5.10 s | 6.66 s | 11 |
  | 12 copies, `.gem__note-light { will-change: opacity }` unscoped | 100 | 14 + 24 in the copies | 4.44 s | 6.85 s | 12 |
  | the same (again) | 100 | 14 + 24 in the copies | 4.50 s | 6.90 s | 24 |

  Read:
  - **The copies' lights get no layers under the shipped rule**, as the review thought: the 12 copies add 12 mover
    layers (and a sheet's) and no light layer. `.mover--robot .gem__note-light` does not reach into a `<use>` shadow
    tree.
  - **An unscoped rule does reach them:** 24 more layers, on nodes DevTools cannot describe (the `<use>` clones), 2 a
    copy. GPU main falls 0.6 s in 10 s with 12 copies (5.08 and 5.10 s to 4.44 and 4.50 s, −12 %); the main thread
    pays 0.2 s, about 0.08 s of it `PaintArtifactCompositor::Update` for 24 more layers. For one copy that is 2 layers.
  - The full screenshot shows each copy drawn as its robot is, glow and lights, with the rule on.
  - **Why 15 layers, not 24 (Task 27i's count):** 5 of Kryndara's 12 robots were offstage, their movers
    `visibility: hidden` and opacity 0, and a hidden element is not composited. The 7 in view have 2 light layers
    each, 14. The 15th of Task 27i's 47 → 62 is not identified: this run's 62 matches, but Task 27i's 47 was never
    broken down by node.
  - **Scope:** only `RobotBody` passes `power` to `RobotGem`, and only for the world body (`motion === 'world'`), and
    only a power body draws a `g.gem__note-light`. So an unscoped rule reaches the world bodies and their copies and
    nothing else: the `.mover--robot` scope adds nothing but the miss.
  - Underruns rose with 12 copies in every run, rule or not (11 to 24), and do not separate the rule.
  - **Claude's recommendation:** drop the scope: `.gem__note-light { will-change: opacity }` in `OceanScene.css`, the
    comment saying the markup is the scope (only the world body draws the group) and that this reaches a layer
    switch's copy. A copy then holds 2 layers more while it lives. The other choice is to keep the cost: a copy lives
    for one fade, or until a back-to-front swim arrives.

  **Ruled (Crawford, 2026-12-28):** "yes, drop the scope and re-measure".

  **Done (2026-12-28):** `OceanScene.css`'s rule is `.gem__note-light { will-change: opacity }`; its comment says the
  markup is the scope (only the world body draws the group) and that unscoped it reaches the dissolve copy's `<use>`
  clones (Task 27k). Spec §1.15 step 4 and Task 35's second amendment name the unscoped selector. No test (CSS only,
  CLAUDE.md).
  - Verification: `build:types` clean; lint 0 errors (the 4 known warnings); the build checked for the unscoped rule
    in the served CSS.
  - The re-measure: the spike's recipe, the new build (port 4378) against the scoped build (4377), served side by
    side, one window at a time. The machine was much busier than at the spike (underruns 66 to 502 a window, against
    1 to 24 then) and got busier through the first five runs, the control last, so a sixth and seventh ran the pair
    the other way round, the control first:

    | 10 s window, 160 BPM, in run order | layers | GPU main | main busy | `PaintArtifactCompositor::Update` |
    |---|---|---|---|---|
    | unscoped, no copies | 62 | 3.49 s | 6.48 s | — |
    | unscoped, 12 copies | 100 | 6.20 s | 8.42 s | 1.61 s |
    | unscoped, 12 copies (again) | 100 | 6.31 s | 8.35 s | 1.61 s |
    | scoped, 12 copies | 75 | 7.35 s | 8.29 s | 1.54 s |
    | scoped, no copies | 62 | 3.89 s | 6.55 s | — |
    | scoped, 12 copies (control first) | 75 | 7.19 s | 8.26 s | 1.54 s |
    | unscoped, 12 copies | 100 | 6.08 s | 8.11 s | 1.57 s |

    Read:
    - With copies, the unscoped rule takes GPU main from 7.19–7.35 s to 6.08–6.31 s in 10 s (about −1.1 s, −15 %),
      in both orders. The main thread is within ±0.15 s of the control; compositor update is +0.03 to +0.07 s for the
      copies' 25 more layers.
    - Without copies the layer count is 62 for both builds: the world bodies' layers are unchanged, so the 0.4 s GPU
      gap between the two no-copies rows is the machine's drift, not the rule.
    - With copies, the 25 more layers are split by DevTools between `circle` nodes and nodes it cannot describe (the
      `<use>` clones) differently from the spike's runs (20 and 19 here, 15 and 24 then); the total, 100, is the same.
    - A close-up of a robot overlapped by its copy shows the glow and the lights on both.
    - Underruns are the busy machine's in every row, not a reading of the rule.
  - The dev-server look stays with Gate 2a's box 3, which already names a glance at a layer switch.

### Phase 8d: Somewhere to go (ruled 2026-12-28, spec §1.16)

Ahead of Gate 2a's look Crawford saw robots coming back from the sides gather in a column along the edge before they
found a place to go. His ruling: each picks a seeded spot on screen and heads there first; and the same for robots
coming out of buildings ("don't just sit right where you came from, go somewhere"). Spec §1.16 is the rule. The order:
the draw and the spot (pure), then the loop, then the sim. Gate 2a's look covers it.

- [x] **Task 27l: `stageCues.ts`, `siteAndSpot.ts` — the stop-off's draw and its spot**

  **Description:** Spec §1.16 steps 1 and 2. `slideOutSpread` gains `to: { x, y }`, two fractions from
  `Alea(\`${localeId}:slide-to:${robotId}:${hold}\`)`; `wait` and `reach` are unchanged. `SlideSpread` gains an optional
  `to`. A pure `stopOff(robot, site, sites, to)` in `siteAndSpot.ts` gives the robot position whose centre is `x` of the
  way across the world between the margins and `y` of the way from the top margin down to the lowest park among
  `sites` in the site's row. `SLIDE_OUT_STOP_MARGIN` (100) joins `constants/index.ts`.

  **Proof:** RED test —
  - `src/systems/stageCues.test.ts`: the spread's `to` is its key's two draws; `wait` and `reach` are unchanged.
  - `src/systems/siteAndSpot.test.ts`: `to` (0, 0) is the top-left margin, (1, 1) the far margin at the lowest park in
    the site's row; a site in the other row is not counted; a lone site's park sets the bottom.

  **Acceptance criteria:**
  - [x] The loop draws nothing; `wait` and `reach` draw as before.
  - [x] The spot is never lower than the lowest park in its row and never inside the margins.

  **Mutants:** the lowest park taken over both rows; the margin left off one side; `to` drawn from the slide-out key.

  **Verification:** `npx vitest run src/systems/stageCues.test.ts src/systems/siteAndSpot.test.ts`

  **Dependencies:** Task 27k.

  **Files:** `src/systems/stageCues.ts`, `src/systems/stageCues.test.ts`, `src/systems/siteAndSpot.ts`,
  `src/systems/siteAndSpot.test.ts`, `src/systems/workLoop.ts` (the type), `src/constants/index.ts`

  **Estimated scope:** S

  **Done (2026-12-28):** `slideOutSpread` draws `to: { x, y }` from `Alea(\`${localeId}:slide-to:${robotId}:${hold}\`)`
  after `wait` and `reach`, whose key is untouched. `SlideSpread` has an optional `to`; nothing in the loop reads it
  yet. `siteAndSpot.ts` exports a pure `stopOff(robot, site, sites, to)`; `SLIDE_OUT_STOP_MARGIN` (100) is in
  `constants/index.ts`. The cue tests' `spreadOf` helper now carries `to` (written out in the test, not imported), and
  a new case pins its key and that `wait` and `reach` draw as before. New `stopOff` cases: (0, 0) at the top-left
  margin, (1, 1) at the far margin and the front row's lowest park with a lower back park left out, a back site
  counting the back row only, a lone site's park as the bottom. Mutants: the lowest park over both rows (1 failed),
  the right margin left off (3), `to` drawn from the slide-out key (10); each was put back. Ran:
  `stageCues.test.ts`, `siteAndSpot.test.ts`, `workLoop.test.ts`, `lifecycleSim.test.ts`, 415 passed, 1 skipped;
  `build:types` clean; lint on the touched files clean.

- [x] **Task 27m: `workLoop.ts` — the slide aims at the stop-off, and the robot swims through it**

  **Description:** Spec §1.16 steps 3 and 4. With a `to`, `slideOut` works out the stop-off and slides toward it
  (`slideRest` toward the stop-off, not the park), keeping it in a `stopOffs` map beside `headedFor`. `setOff` swims to
  the stop-off first (`'transit'`, the site's row), then on as before. `standStill`, adopt and stop drop it. No `to`
  (the missed cue): as before.

  **Proof:** RED test — `src/systems/workLoop.test.ts`: the slide ends on the line toward the stop-off; Active at its
  end, the robot swims to the stop-off and then to its site's park, its job held throughout; with no ready site, the
  stop-off then the nearest park; still Undocking at the slide's end, it waits at `rest` and the `'active'` seam sends
  it via the stop-off; going home during the swim to the stop-off stands it still and drops it; the missed cue has no
  stop-off.

  **Acceptance criteria:**
  - [x] Every slide out with a `to` passes through its stop-off before its first job.
  - [x] The slide's timing and the power-up are unchanged.

  **Mutants:** the slide aimed at the park still; the stop-off skipped when the robot is Active at the slide's end.
  (The stop-off kept after `standStill` was struck: an equivalent mutant, see the Done line.)

  **Verification:** `npx vitest run src/systems/workLoop.test.ts src/systems/workLoop.integration.test.ts
  src/systems/stageCues.test.ts`

  **Dependencies:** Task 27l.

  **Files:** `src/systems/workLoop.ts`, `src/systems/workLoop.test.ts`

  **Estimated scope:** M

  **Done (2026-12-28):** The run keeps `stopOffs` beside `headedFor`. `slideOut` works out the stop-off from the
  cue's `to` (`stopOff` over the run's sites), aims `slideRest` at it in place of the park, and sets or clears the
  entry on every slide out, so the missed cue (no `to`) has none. `setOff`, the one path out of a slide (its end, or
  the `'active'` seam through `sendOut`), swims to the stop-off first (`'transit'`, `legTo` in the site's row, what it
  holds kept), then calls itself again from there and goes on as before. `standStill` and adopt drop the entry. New
  `workLoop.test.ts` cases, in a one-site world with a `to` across the world from the park: the slide ends on the line
  toward the stop-off; Active at its end, a swim to the stop-off with its job held, then to the park, then work; still
  Undocking, it waits at `rest` and `'active'` sends it by the stop-off; with no ready site, the stop-off then the
  park, holding nothing; sent home on the way to the stop-off, it stands and powers down (this one passed before the
  change: it pins that the new leg is an ordinary swim that going home kills). The Task 24p tests, with no `to`, still
  pass unchanged: the slide and the swim aim at the park. Mutants: the slide aimed at the park (3 failed), the
  stop-off dropped at the slide's end when Active (1); each was put back. The plan's third mutant (the stop-off kept
  after `standStill`) cannot fail a test: every slide out sets or clears the entry and only `setOff` reads it, so a
  stale one is never read; the drops in `standStill` and adopt are tidiness. Ran: `workLoop.test.ts`,
  `workLoop.integration.test.ts`, `stageCues.test.ts`, 352 passed; `build:types` clean; lint on the touched files
  clean.

- [x] **Task 27n: `lifecycleSim.ts` — the sim swims through the stop-off**

  **Description:** Spec §1.16 step 5. The sim's `slideOut` reads the spread's `to` (from `slideOutSpread`, as the cue
  does), aims its slide at the stop-off, and its `setOff` swims there first, then on as before.

  **Proof:** RED test — `src/systems/lifecycleSim.test.ts`: a robot coming back passes through its stop-off before its
  first job; the missed cue's has none.

  **Acceptance criteria:**
  - [x] The sim and the loop take the same path out.

  **Mutants:** the sim's slide aimed at the park; the stop-off swim left out.

  **Verification:** `npx vitest run src/systems/lifecycleSim.test.ts`

  **Dependencies:** Task 27m.

  **Files:** `src/systems/lifecycleSim.ts`, `src/systems/lifecycleSim.test.ts`

  **Estimated scope:** S

  **Done (2026-12-28):** The sim's `comingTo` carries `via`. Its `slideOut` works out the stop-off from the spread's
  `to` (`stopOff` over the world's sites), aims `slideRest` at it, and keeps it; `setOff` with a `via` clears it and
  swims there (`'transit'`, `legTo` in the site's row), and the transit's arrival, still `comingTo`, sets off again,
  on as before. The missed cue's spread has no `to`. The slide-out tests now expect the new path, since the trace's
  only events are activity changes and both legs are `'transit'`: the slide comes to rest on the line toward the
  stop-off (checked to differ from the park's), and the first job starts after the swim rest → stop-off → park, for a
  robot Active at the slide's end and one set off later; the missed cue's job starts after the straight swim from
  `short`. Mutants: the slide aimed at the park (2 failed), the stop-off swim left out (2); each was put back. The
  sim's recorded numbers (Task 27's report, Gate 2) predate the stop-off; it lengthens each first trip, which they
  do not show. Ran: `npx vitest run src/systems`, 45 files, 3,355 passed, 1 skipped, plus the known `onTaskUpdate`
  worker timeout (backlog 66); `build:types` clean; `npm run lint` 0 errors, the 4 known warnings.

### Phase 8e: A way out of its own (ruled 2026-12-28, spec §1.17)

Ahead of Gate 2a's look Crawford saw robots leaving by the edge gather in a column at the side of the screen. His
ruling: a robot leaving by the edge first swims to a seeded spot in the outer 200 units of the world, then leaves by
the edge nearest it; the edge's leaves only, by the left, right or top, the band in scene units. Spec §1.17 is the
rule. The order: the draw, the spot and the way out (pure), then the loop, then the sim. Gate 2a's look covers it.

- [x] **Task 27o: `stageCues.ts`, `siteAndSpot.ts`, `cover.ts` — the band spot's draw, the spot and the way out**

  **Description:** Spec §1.17 steps 1 to 3. A `leaveTo(localeId, robotId, hold)` in `stageCues.ts`, exported for the
  sim, draws `{ along, depth }` from `Alea(\`${localeId}:leave-to:${robotId}:${hold}\`)`. A pure
  `bandSpot(robot, row, sites, to)` in `siteAndSpot.ts` walks the band (up the left strip from the lowest park in the
  row, across the top, down the right) and gives the robot position at that centre. A pure `nearestExit(box, from)` in
  `cover.ts` gives the `hidden` of the nearest of the left, right and top edges. `LEAVE_BAND` (200) joins
  `constants/index.ts`. Nothing calls them yet.

  **Proof:** RED test —
  - `src/systems/stageCues.test.ts`: `leaveTo` is its key's two draws, and `goHomePause` and `leavesOtherWay` are
    unchanged.
  - `src/systems/siteAndSpot.test.ts`: `along` 0 is the left strip at the row's lowest park; the walk's turn points
    reach the top-left and top-right corners of the top strip; `along` near 1 is the right strip near the bottom;
    `depth` 0 is on the edge and near 1 nearly `LEAVE_BAND` in; a site in the other row is not counted.
  - `src/systems/cover.test.ts`: a point near the left, the right and the top each leaves by that edge, its `hidden`
    the box wholly past it; a tie goes left, then right, then top.

  **Acceptance criteria:**
  - [x] The spot's centre is never more than `LEAVE_BAND` in from the left, right or top, and never lower than the
        lowest park in its row.
  - [x] The way out is never the bottom.

  **Mutants:** the walk's top strip left out (side strips only); the bottom taken over both rows; the top left out of
  `nearestExit`; `leaveTo` drawn from the leave-way key.

  **Verification:** `npx vitest run src/systems/stageCues.test.ts src/systems/siteAndSpot.test.ts
  src/systems/cover.test.ts`

  **Dependencies:** Task 27n.

  **Files:** `src/systems/stageCues.ts`, `src/systems/stageCues.test.ts`, `src/systems/siteAndSpot.ts`,
  `src/systems/siteAndSpot.test.ts`, `src/systems/cover.ts`, `src/systems/cover.test.ts`, `src/constants/index.ts`

  **Estimated scope:** S

  **Done (2026-12-28):** `stageCues.ts` exports `leaveTo`, `{ along, depth }` from
  `Alea(\`${localeId}:leave-to:${robotId}:${hold}\`)`; the `LeaveTo` type lives in `siteAndSpot.ts`, imported as a type
  only. `siteAndSpot.ts` exports a pure `bandSpot(robot, row, sites, to)`; a row with no site takes `LEAVE_BAND` as its
  bottom (not in the spec's words: nothing else gives one). `cover.ts` exports a pure `nearestExit(box, from)`.
  `LEAVE_BAND` (200) is in `constants/index.ts`. Nothing calls them yet. New cases: the draw's key, two robots and two
  holds apart, the pause and the other way unchanged; the band's start, each strip past its turn, its far end, a back
  row's bottom, 200 draws inside the band; each of the three exits, the bottom never, a corner both ways, the three
  ties. Mutants: the top strip left out (1 failed), the bottom over both rows (6), the top left out of `nearestExit`
  (2), `leaveTo` drawn from the leave-way key (1); each was put back. Ran: `stageCues.test.ts`, `siteAndSpot.test.ts`,
  `cover.test.ts`, `workLoop.test.ts`, `lifecycleSim.test.ts`, 493 passed, 1 skipped; `build:types` clean; lint on the
  touched files clean.

- [x] **Task 27p: `workLoop.ts`, `stageCues.ts` — the edge's leave swims by its band spot**

  **Description:** Spec §1.17 steps 1 and 4. `goHome` takes a fifth argument, `to`, kept on `Homeward`; the cue passes
  `leaveTo`. `swimOff`: when the search gives the edge and there is a `to`, swim to `bandSpot`, then to
  `nearestExit(box, spot)`, both `'leaving'`, then `endHome` at that `hidden`. Cover, and the edge with no `to` (adopt's
  `homeNow`), as before.

  **Proof:** RED test —
  - `src/systems/workLoop.test.ts`: a robot whose search gives the edge swims to its band spot, then out past the edge
    nearest it (a spot in the top strip leaves by the top), ending `'offstage'` there; one whose search gives cover
    swims straight to it as before; with no `to`, straight to the edge's `hidden`; called back during the swim to the
    band spot, it stops where it is.
  - `src/systems/stageCues.test.ts`: the cue's `goHome` call carries `leaveTo`'s draw.

  **Acceptance criteria:**
  - [x] Every edge leave with a `to` passes through its band spot.
  - [x] The pause, power-down and cover's leaves are unchanged.

  **Mutants:** the band spot swum to on a cover leave too; the second swim aimed at the search's edge `hidden` in place
  of `nearestExit`'s; the cue's `to` left off.

  **Verification:** `npx vitest run src/systems/workLoop.test.ts src/systems/workLoop.integration.test.ts
  src/systems/stageCues.test.ts`

  **Dependencies:** Task 27o.

  **Files:** `src/systems/workLoop.ts`, `src/systems/workLoop.test.ts`, `src/systems/stageCues.ts`,
  `src/systems/stageCues.test.ts`

  **Estimated scope:** M

  **Done (2026-12-28):** `goHome(robotId, seconds, pause, otherWay, to)`; `Homeward.to` keeps it; adopt's `homeNow`
  has none. `swimOff`: the search, the hold and `'leaving'` as before; on the edge with a `to`, `swimTo` the band spot
  (`bandSpot` over the run's sites), then from there `swimTo` `nearestExit(found.box, spot)`, then `endHome` at it.
  The cue passes `leaveTo(localeId, robot.id, barLine)`. New `workLoop.test.ts` cases: an edge start swims to its band
  spot (left strip) and then past the left, `'leaving'` and shown between, `'offstage'` and hidden at the end, the edge
  not held; a top-strip spot leaves by the top at its own x; a cover start with a `to` swims straight to cover; no `to`,
  the edge straight; called back on the way to the band spot, it stops where it is (the last three passed before the
  change: they pin what does not move). The cue tests' eight `goHome` assertions carry `toOf`, written out from the key.
  Mutants: the band spot on a cover leave too (1 failed), the second swim at the search's edge `hidden` (2), the cue's
  `to` left off (8); each was put back. Ran: `workLoop.test.ts`, `workLoop.integration.test.ts`, `stageCues.test.ts`,
  `lifecycleSim.test.ts`, 434 passed, 1 skipped; `build:types` clean; lint on the touched files clean.

- [x] **Task 27q: `lifecycleSim.ts` — the sim leaves by the band spot**

  **Description:** Spec §1.17 step 5. The sim's `goHome` takes `leaveTo`'s draw, as the cue does; its `swimOff`, on the
  edge, swims to the band spot and then to `nearestExit`, and `endHome` counts the way out's `hidden` for the
  most-on-one-spot. Then re-run `npm run sketch:out-of-sight` and record its rows beside Gate 2's in Results (the
  seconds from silence to hidden and the robots in view at the next song are expected to grow; spec §1.17's cost).

  **Proof:** RED test — `src/systems/lifecycleSim.test.ts`: a robot leaving by the edge passes through its band spot
  before it is hidden, and is hidden past the edge nearest that spot; a robot leaving by cover is as before.

  **Acceptance criteria:**
  - [x] The sim and the loop take the same way out.
  - [x] The re-run's rows are recorded, Gate 2's beside them, with no number re-tuned to match.

  **Mutants:** the band spot swim left out; the most-on-one-spot counted at the search's edge `hidden`.

  **Verification:** `npx vitest run src/systems/lifecycleSim.test.ts`; `npm run sketch:out-of-sight`

  **Dependencies:** Task 27p.

  **Files:** `src/systems/lifecycleSim.ts`, `src/systems/lifecycleSim.test.ts`, this file's Results

  **Estimated scope:** S

  **Done (2026-12-28):** The sim's `Homeward` carries `to`; the cue passes `leaveTo`. Its `swimOff`, on the edge, swims
  to `bandSpot` (over the world's sites) with the way out (`nearestExit(found.box, spot)`) as the leg's second swim
  (`then`), and the `'leaving'` end lands into it before `endHome`. `endHome` counts the most-on-one-spot where the last
  swim ended, the robot's position, which for cover is its spot's `hidden` as before. The edge test now expects the
  band path (offstage at the way out, after both swims); the cover test also pins its single swim; a new case: two
  robots leaving by the edge from one place hide apart, `mostOnOneSpot` 1. Mutants: the band spot swim left out (2
  failed), the most-on-one-spot at the search's `hidden` (1); each was put back. Ran: `npx vitest run src/systems`,
  45 files, 3,377 passed, 1 skipped, plus the known `onTaskUpdate` worker timeout (backlog 66); `build:types` clean;
  `npm run lint` 0 errors, the 4 known warnings. `npm run sketch:out-of-sight` twice, rows in Results: the sim with the
  band spot (Task 27q).

### Phase 9: What goes

- [x] **Task 28: `OceanScene.tsx`, `sceneStack.ts` — the stations leave the scene**

  **Description:** `OceanScene.tsx` drops its three station groups (`#station-l4-layer`, `#station-l3-layer`,
  `#station-front-layer`), the `stations` sheet and its `getStations` memo; `'stations'` leaves `SCENE_SLOTS`, and
  its `z-index` rule leaves `OceanScene.css` (the slots after it keep their order). `scripts/perf/scene-markup-lib.mjs`
  loses `'stations'` from its slot list in the same commit: its test, which `npm test` runs, holds that list equal
  to `SCENE_SLOTS`. Comments that describe the stack follow.

  **Proof:** RED test — `src/components/panels/screen/worldView/OceanScene.test.tsx`: the rendered scene has no
  `[data-station-id]` element and no `stations` sheet; `sceneStack.test.ts`: the slots are `back`, `robots-back`,
  `mid`, `bubbles`, `robots`, `dissolve`, `front`, `marker`. Then a Look: a dense world in the dev server, no
  station drawn, the robots in front of and behind the same buildings as before.

  **Acceptance criteria:**
  - [x] Nothing of a station is rendered (spec §1.9).
  - [x] `OceanScene.clicks.test.tsx` passes (the rendered pointer-events are unchanged for what is left).

  **Mutants:** one station group left in a sheet; the slot left in `SCENE_SLOTS` (an empty layer).

  **Verification:** `npx vitest run src/components/panels/screen/worldView scripts/perf/scene-markup-lib.test.mjs`

  **Dependencies:** Gate 2 passed.

  **Files:** `src/components/panels/screen/worldView/OceanScene.tsx`, `OceanScene.css`, `OceanScene.test.tsx`,
  `OceanScene.clicks.test.tsx`, `sceneStack.ts`, `sceneStack.test.ts`, `scripts/perf/scene-markup-lib.mjs`,
  `scripts/perf/scene-markup-lib.test.mjs`

  **Estimated scope:** M

  **Done (2026-12-28):** `OceanScene.tsx` draws three sheets (`back`, `mid`, `front`): the three station groups, the
  `stations` sheet, the `getStations` memo and both imports are gone; tint A now closes `back` and tint D opens
  `front`. `SCENE_SLOTS` and `scene-markup-lib.mjs`'s `SCENE_SLOT_NAMES` are the eight slots; `OceanScene.css` drops
  the `stations` rule, the slots after it renumbered 5 to 8. Both scene tests drop the `ChargingStation` mock; a new
  test finds no `[data-station-id]`, no `stations` slot and no station group; the sheet counts read 3, the stack chain
  loses L4, L3 and the front fragment; the L4/L3 interleave and fragment-placement tests went with what they pinned.
  Mutants: a station front group left in `front` (2 failed), `'stations'` left in `SCENE_SLOTS` (2 failed); each was
  put back. Ran: the Verification command, 17 files, 345 passed; `build:types` clean; `npm run lint` 0 errors, the 4
  known warnings. The Look (a dense world, no station, robots by the same buildings) waits for Crawford.

- [x] **Task 29: `stations.ts`, `src/components/stations/`, `stationRipple.ts` — deleted**

  **Description:** Delete `src/systems/stations.ts` and its test, `src/components/stations/` (`ChargingStation`,
  `stationGem`, `stationOccupancy`, `stationPaint` and their tests), `src/animation/stationRipple.ts` and its test,
  `Robot.stationId`, and the constants `STATION_COUNT_MIN`, `STATION_COUNT_MAX`, `STATION_CAPACITY`,
  `STATION_MIN_SPACING`, `STATION_X_RANGE`, `STATION_Y_RANGE`, `STATION_BOX_W`, `STATION_BOX_H`,
  `STATION_SHAPE_BUDGET`, `STATION_HALO_RADIUS`, `STATION_ARC_SECONDS`, `STATION_REDUCED_ARC_SECONDS` and
  `STATION_PORT_SCALE` (spec §1.9). Tests that built a station as a fixture lose that fixture.

  **Proof:** Read — a deletion; `npm run build:types` proves no reader is left. No test.

  **Acceptance criteria:**
  - [x] None of the files, the field or the constants exists; nothing imports them.
  - [x] No other seeded draw moves: a world's actors and robots are the same before and after (every station draw
        was its own named key, spec §1.1) — checked by the existing spawn and placement tests passing unmodified.

  **Verification:** `npm run build:types`; `npm test`.

  **Dependencies:** Task 28, Task 25.

  **Files:** the deleted files; `src/types/Robot.ts`, `src/constants/index.ts`, and the tests that named a station
  fixture (`src/systems/spawnSystem.test.ts`, `src/systems/workLoop.test.ts`,
  `src/systems/workLoop.integration.test.ts`, `src/systems/lifecycleSim.test.ts`)

  **Estimated scope:** M (deletions)

  **Done (2026-12-28):** Deleted `stations.ts`, `src/components/stations/` (four modules, three tests),
  `stationRipple.ts` and the tests of both; `Robot.stationId` and the thirteen constants are gone. The station
  fixtures went: `workLoop.test.ts` puts its offstage robot at `OFFSTAGE` (the old first port; the cases pass at
  another point too), `workLoop.integration.test.ts` writes the two old ports in by hand (logged from `getStations`
  before the delete) and its `charging` record loses `lit`; both lose their "at least two stations" test.
  `spawnSystem.test.ts`'s only edits are its `stationId` checks (one test, one assertion), which no longer type-check;
  no placement or draw assertion changed. `lifecycleSim.test.ts` named no station. Left for later tasks: the halo
  files' comments (Task 30), `idle-paint.mjs`'s selectors (Task 31), `cover.ts`'s "as `getStations` caches"
  (Task 32). Ran: `build:types` clean; `npm run lint` 0 errors, the 4 known warnings; `npm test` 409 of 410 files,
  1 failed among the known `onTaskUpdate` worker timeouts (backlog 66), then a re-run with 0 failed.

- [x] **Task 30: the halo waves — deleted**

  **Description:** Delete `haloWaves.ts`, `haloWavesMotion.ts`, `useHaloMotion.ts`, `haloRipple.ts` and their tests
  (`src/components/robot/gem/`); `RobotGem.tsx`'s `HaloLayer`, its `halo` prop and `RobotGemHalo`; `RobotBody.tsx`'s
  halo object, its `useHaloMotion` call and the decorator's registration (and the company-colour selector if the
  halo was its only reader); `robotMotionRegistry.ts`'s arc decorator (`registerArcDecorator`, `getArcDecorator`,
  `deleteArcDecorator`). Their tests' halo cases go. The selection glow (`--halo` on `Robot.tsx`, `OceanScene.css`)
  is a different thing and stays. The job decor files' "as haloWaves.ts" comments are reworded.

  **Amended 2026-12-27 (spec §1.15):** the glow (Tasks 27a, 27b) stays: `RobotGem`'s `glow` prop and `g.gem__glow`,
  and `RobotBody`'s company-colour selector, which the glow and the note cloud read. Only the halo's own pieces go.

  **Proof:** Read — a deletion. Then a Look: a robot in the world, the avatar and a card look as they did at rest
  (the halo layer drew nothing at rest), and a selected robot still wears its glow.

  **Acceptance criteria:**
  - [x] None of the four modules exists; `RobotGem` takes no `halo` (spec §1.9).
  - [x] The orbiter work registry (`registerOrbiterWork` and its pair) is untouched and its tests pass.
  - [x] The selection glow still shows.

  **Verification:** `npm run build:types`; `npx vitest run src/components/robot src/animation`.

  **Dependencies:** Task 29.

  **Files:** the deleted files; `src/components/robot/gem/RobotGem.tsx`, `RobotGem.test.tsx`,
  `src/components/robot/RobotBody.tsx`, `RobotBody.test.tsx`, `src/animation/robotMotionRegistry.ts`,
  `robotMotionRegistry.test.ts`, `src/components/robot/gem/useOrbiterMotion.ts` (comment),
  `src/animation/timelineMap.ts` (comment), `src/animation/jobMoves/decor/*.ts` (six comments)

  **Estimated scope:** M (deletions)

  **Done (2026-12-28):** Deleted `haloWaves.ts`, `haloWavesMotion.ts`, `useHaloMotion.ts`, `haloRipple.ts` and the
  tests of three; `RobotGem` loses `HaloLayer`, the `halo` prop and `RobotGemHalo`; `RobotBody` loses the halo
  object, the `useHaloMotion` call and the decorator's registration, and keeps the company-colour selector (the glow
  and the note cloud read it). The registry is two maps: its exports test lists seven names, and the independence
  case now deletes a power handle. Tests: `RobotGem.test.tsx`'s halo cases became two (nothing between the backing
  and mid--left, in motion mode and on a card), the DOM order drops `defs` and `waves`, the palette case loses its
  `url(#` exemption; `RobotBody.test.tsx`'s halo colour, markup and decorator cases became one (no context draws
  waves or starts a `halo-` timeline). Files outside the Files line, each forced by the deletion:
  `sceneToOrbiterLocal.test.tsx`, `useOrbiterMotion.test.tsx`, `useOrbiterMotion.size.test.tsx` and
  `usePowerMotion.test.tsx` drop the `halo` prop; `workLoop.test.ts` and `workLoop.integration.test.ts` drop their
  arc-decorator spies and the never-called checks on them; `RobotScreen.test.tsx`'s avatar case read the
  `halo-avatar` id, and now reads the `orbiters-avatar-r1` timeline key (a mutant giving the avatar
  `motion="world"` failed it; put back). `timelineMap.ts` still says "station arcs" (Task 32). Ran: the Verification
  command plus the workLoop and RobotScreen tests, 58 files, 2,269 passed; `build:types` clean; `npm run lint` 0
  errors, the 4 known warnings. The Look (world, avatar and card at rest; a selected robot's glow) waits for Crawford.

- [x] **Task 31: `idle-paint.mjs` — the perf harness drops the stations**

  **Description:** `scripts/perf/idle-paint.mjs` loses its `no-stations` variant and the station counts and layer
  selectors in its stack line (the three station groups no longer exist).

  **Proof:** Read — a script with no test of its own; then one idle-paint run (`npm run perf`, as
  `docs/PERFORMANCE.md` runs it) that completes and prints its stack line with no station count.

  **Acceptance criteria:**
  - [x] The harness names no station (spec §1.9).
  - [x] The idle-paint run completes on the new build.

  **Verification:** One idle-paint run, its stack line copied into the commit message.

  **Dependencies:** Task 28.

  **Files:** `scripts/perf/idle-paint.mjs`

  **Estimated scope:** XS

  **Done (2026-12-28):** `idle-paint.mjs` loses the `no-stations` ablation, the station count and the L4, L3 and
  front station-layer counts; the stack line keeps the two robot rows and the visible count. `scene-markup-lib.mjs`'s
  slot list had already lost `'stations'` (Task 28). Ran: `npm run build`, `vite preview` on :4173, then
  `npm run perf:idle -- --only stock` (the idle harness; `npm run perf` is the tile-switch profiler), exit 0:
  "Robots stack: elements front row 1033; back row 220 (2 robots); 12 robots visible". `build:types` clean;
  `npm run lint` 0 errors, the 4 known warnings. Left: `docs/PERFORMANCE.md`'s station columns (Task 36) and
  ANIMATION_SYSTEM's and BUILDING_DESIGN's station layers (Task 35).

- [x] **Task 32: comments and names that still speak of a station**

  **Description:** A sweep of `src/` and `scripts/` for "station", "port", "berth", "dock" and "charging" in
  comments and test titles that describe behaviour that is gone (`robotSystems.ts`'s seam comments,
  `robotAudibility.ts`'s doc comment, `AudioEngine.ts`'s fade comments, `audioBudgetSystem.ts`, `boardWorld.ts`'s
  `fadeHome` comment, `getSeededVal.ts`, `deckCamera`'s constants). Each is reworded to what the code does now; the
  `DockingState` names and the word "dock" for that machine stay (spec §1.10, §3 "Ask first"). No code changes.

  **Proof:** Read — comments only. No test.

  **Acceptance criteria:**
  - [x] No comment in `src/` describes a station, a port or a charging robot as something that exists.
  - [x] No identifier changes.

  **Verification:** `npm run build:types`, `npm run lint`.

  **Dependencies:** Task 30.

  **Files:** the files named above (comments only)

  **Estimated scope:** S

  **Done (2026-12-28):** 36 files, comments, JSDoc and test titles only; the sweep reached past the Files line (the
  screen tests' titles, `OceanScene.css`, `refs.ts`, `timelineMap.ts`, `cover.ts`, `districts.ts`, `Robot.ts`,
  `worldTransition.ts`, the work loop's tests), as the Description's sweep asks. "Station fade" reads "exit fade"
  throughout; "in the station" reads "docked" or "out of sight"; `EXIT_FADE_MIN_STEPS`'s and
  `EXIT_FADE_RECOVER_SECONDS`'s comments describe the exit's roll and the slide; `secondsUntilHeard`'s names the stage
  cues. `audioBudgetSystem.ts` needed nothing. Left as they are: past-tense notes ("went with the stations"), spec
  file names (`PLAY_UNTIL_IN_THE_STATION.md`), absence checks (`station-r1`, `[data-station-id]`), identifiers
  (`ChargingSeen`, `charging`, the `'station-front-1'` test key) and `probe.ts`'s copy (Task 33). Found: nothing calls
  `gemMidLitFace` now; deleted on Crawford's say-so (2026-12-28), a commit of its own. `build:types` clean; `npm run lint` 0 errors, the 4
  known warnings. Reviewer: APPROVE twice; its nits (a long comment line, the deck camera's let-go wording) fixed.

### Phase 10: The words

- [x] **Task 33: `probe.ts` — the placeholder words**

  **Description:** `src/content/copy/probe.ts` by spec §1.10's table: `probe.status.docking`'s field "Shift" /
  "SHIFT STATE"; `docked` "Off shift" / "OFF SHIFT"; `undocking` "Clocking on" / "SHIFT START"; activity `offstage`
  "Out of sight" / "OUT OF SIGHT"; `emerging` "Heading out" / "ENTERING SECTOR"; `leaving` "Heading off" /
  "LEAVING SECTOR"; `hiding` "Heading off" / "CLEARING SECTOR"; `probe.band.statusLine`'s example comment follows.
  `robotSelectionConfig.test.ts` pins the old words and the activities' human labels as seven distinct ones: its
  expectations move to the new words, and the distinct count for the human labels to six (two read "Heading off").

  **Amended 2026-12-26 (spec §1.13 step 10):** `hiding` and its words are gone (Task 24n), and `powering-down`
  ("Powering down" / "POWERING DOWN") is already in, from Task 24i. The human labels stay seven and distinct.

  **Proof:** Look — a robot's screen and a roster tile in the dev server, through one robot's leaving and coming
  back: no word names a station, a dock, a berth or charging; the battery word and number are as before. Copy only:
  no new test; the existing config test is updated to the new words.

  **Acceptance criteria:**
  - [x] Every row of spec §1.10's table (§7.2 Q1).
  - [x] `active`, `recalled`, `transit`, `working`, `waiting` unchanged.
  - [x] `src/content/content.test.ts` and `npm run lint`'s content rule pass.

  **Verification:** `npx vitest run src/content src/data/robotSelectionConfig.test.ts
  src/components/panels/screen/screens`; the Look.

  **Dependencies:** Task 9.

  **Files:** `src/content/copy/probe.ts`, `src/data/robotSelectionConfig.test.ts`, and screen tests that quote a
  changed word (`RobotScreen.test.tsx`, `RosterTile.test.tsx`, `useRobotMeta.test.ts`, `MetaBox.test.tsx`,
  `hudLines.test.ts`, as each needs)

  **Estimated scope:** S

  **Done (2026-12-28):** `probe.ts` by §1.10's table as amended: the field Shift / SHIFT STATE; `docked` Off shift /
  OFF SHIFT; `undocking` Clocking on / SHIFT START; `offstage` Out of sight / OUT OF SIGHT; `emerging` Heading out /
  ENTERING SECTOR; `leaving` Heading off / LEAVING SECTOR; the band's example comment follows. The config test moved
  first (RED, 2 failed) and now pins the field's words, both words of `docked` and `undocking`, and all seven
  activities' human and lore words in order (seven distinct). No screen test quoted a changed word. Verification: 13
  files, 1,059 passed; the nearby company, debug, console, header, world-view and data tests 46 files, 1,495 passed.
  `build:types` clean; `npm run lint` 0 errors, the 4 known warnings. Reviewer: APPROVE twice; its nit (the field
  label unpinned) fixed; `content.test.ts`'s `fill()` example still passes 'Docked' / 'Charging' as its own inputs,
  left (off the Files line). Its Look waits for him.

### Phase 10a: The review's follow-ups (Checkpoint C's review of Tasks 25 to 33, 2026-12-28: APPROVE)

The review, done in a fresh session at `3c3c0879`, read Tasks 25 to 33 since Checkpoint B2 (`757b5454..3c3c0879`),
Tasks 25 to 27i for their seams only (Phase 8c reviewed them). It ran `npm run build:types` (clean), `npm run lint` (0
errors, the 4 known `react-refresh` warnings) and the tasks' test folders plus `src/engine`: 178 files, 10,308 passed,
1 skipped, 2 failed, both STACK_TRACE_ERROR timeouts under load (`AudioEngine.test.ts`, `songMap.test.ts`), which pass
alone (646 of 646). Nothing required. Crawford asked for the Considers and the nits worth doing to be taken care of
(2026-12-28):
- Consider 1: the stop-off's cost to a robot's first job is unmeasured. `chooseSlideOut` picks the site first and
  finds cover from its park, so a robot comes out near its site; the stop-off is drawn over the whole world (spec
  §1.16 step 2), so it may cross the world and back, its site held, before it works: up to about 2 × 1,700 / 120 ≈
  28 s in the front row. The spec allows it, but Task 27n's Done line says the sim's numbers do not show it, and Task
  27q re-ran only the leaves (Task 33a).
- Consider 2: Checkpoint C's second box said the re-run's rows match Gate 2's, but Tasks 27n and 27q moved them on
  purpose. Fixed with this record: the box now reads against Task 27q's band spot rows.
- Nit: the loop's stop-off tests run in a one-site world, so which sites the loop hands `stopOff` (and `bandSpot`) is
  not pinned in the loop (Task 33b).
- Nit: the full-grid sim test and the "a few worlds" one check the same number (Phase 8c's nit left); the second is
  the only check of `formatDoorReport`'s table (Task 33c).
- FYI left: the sim's most-on-one-spot now keys on the exact end position, so an edge leave's band exit is practically
  never shared; the number is right, it now reads cover only.

Seams the review checked and found sound: the sim's `standStill` clears `comingTo` and the loop's `standStill` and
adopt drop `stopOffs`, so a robot sent home on the way to its stop-off leaves nothing stale; the band leave's second
swim starts in the first's callback, reading the robot afresh, and a call back kills the `swim-` key; `nearestExit`'s
top uses `nearestEdge`'s box offsets; nothing reads `stationId`; Task 32's non-comment lines are test titles, the
deleted field and the deleted slot; the halo deletion left no dead import. The measure tick is untouched, the cue tick
adds one `Alea` a leave and a slide, and the audio path changed in comments only. Security: nothing on this axis.

- [x] **Task 33a: the stop-off's cost to the first job — measured**

  **Description:** A measurement, no product change. A scratch harness runs the loop sim as `runReadinessSim` runs it
  (the 121 placed worlds, the shipped cooldown, 20, 110 and 200 BPM, ten minutes) with `trace`, and reads from the
  activity events, per tempo: the seconds from a robot setting off from its slide (its first activity after
  `'emerging'`) to its first `'working'` (median, p90, longest), the stints that go home before they work, and the share
  of time out on shift spent working. Run on `5d8f70e0` (the sim before the stop-off, Task 27m's loop) and on this
  commit (the stop-off and the band spot), the same harness copied into each. Record the table here and stop for
  Crawford's ruling: kept as built, or the stop-off drawn nearer the site (a spec change, §1.16).

  **Proof:** No test: a measurement, recorded here. Its scripts are scratch.

  **Acceptance criteria:**
  - [x] Both runs recorded per tempo, from the same harness, with no constant changed.
  - [x] Crawford's ruling recorded.

  **Verification:** the two runs.

  **Dependencies:** none.

  **Files:** this file only.

  **Estimated scope:** S

  **Measured (2026-12-28, at `1410dba9`):** the scratch harness (session scratchpad, `zzFirstJob.harness.ts`) copied into
  `scripts/sketch/` of each tree and run with `npx vitest run --config vitest.sketch.config.ts`, one run at a time. A
  third run on `4bb4cfe1` (the sim with the stop-off, not yet the band spot) separates the two. "Set off" is a robot's
  first activity after `'emerging'`; the seconds run to its first `'working'`. No constant changed.

  | BPM | Run | Slide outs | Set off → first work, s (median, p90, longest) | Home before work | Working share of time out |
  |---|---|---|---|---|---|
  | 20 | before the stop-off (`5d8f70e0`) | 1389 | 0.4, 2.6, 8.1 | 0 | 79.4 % |
  | 20 | stop-off (`4bb4cfe1`) | 1389 | 9.6, 19.0, 28.5 | 0 | 77.7 % |
  | 20 | stop-off and band spot (`1410dba9`) | 1389 | 9.4, 18.8, 28.5 | 0 | 77.8 % |
  | 110 | before the stop-off | 3408 | 0.5, 3.3, 14.2 | 0 | 75.6 % |
  | 110 | stop-off | 3422 | 9.5, 21.1, 33.7 | 0 | 72.4 % |
  | 110 | stop-off and band spot | 3433 | 9.6, 20.9, 31.1 | 0 | 72.2 % |
  | 200 | before the stop-off | 3291 | 0.7, 3.7, 14.1 | 0 | 67.4 % |
  | 200 | stop-off | 3285 | 9.9, 21.6, 39.0 | 0 | 64.7 % |
  | 200 | stop-off and band spot | 3290 | 9.9, 21.5, 39.0 | 0 | 64.7 % |

  Read:
  - The stop-off is the whole of it; the band spot moves nothing here (its rows are within 0.2 s and 0.2 points).
  - A robot coming back now swims for about 9.5 s (median) before its first job, where it worked within about half a
    second; one in ten takes 19 to 22 s, the longest 28 to 39 s. The review's estimate of up to about 28 s in the front
    row was short of the longest.
  - Of all time out, working falls 1.6 points at 20 BPM, 3.2 at 110 and 2.7 at 200; the swims take it.
  - No robot was sent home between its slide out and its first job, at any tempo. The harness does see robots sent home
    while not working (155, 897 and 1,015 at the three tempos on `1410dba9`), so the zero is not a harness miss: a
    robot comes out for longer than its longest swim.
  - The cost is what the spec ruled (§1.16 step 4, "its job held all the way"); the numbers say how much.

  **Stop: Crawford's ruling.** Kept as built (the spread across the screen is what §1.16 asked for, and Gate 3 judges
  how it reads), or the stop-off drawn nearer the robot's site (a spec change to §1.16 step 2, then a task).

  **Ruled (Crawford, 2026-12-29):** "near the job". Spec §1.16 step 2 is amended: the stop-off lies within
  `SLIDE_OUT_STOP_REACH` (300 scene units, Claude's starting value, tuned at Gate 3) of its site's park, inside the
  margins and no lower than the row's lowest park. Built as Task 33d.

- [x] **Task 33d: `siteAndSpot.ts` — the stop-off near the job**

  **Description:** Spec §1.16 step 2 as amended 2026-12-29. `stopOff(robot, site, sites, to)` keeps its signature: its
  centre's `x` runs from `park.x − SLIDE_OUT_STOP_REACH` to `park.x + SLIDE_OUT_STOP_REACH` (the site's park centre),
  kept between `SLIDE_OUT_STOP_MARGIN` and `WORLD_WIDTH − SLIDE_OUT_STOP_MARGIN`; its `y` from `park.y −
  SLIDE_OUT_STOP_REACH` to `park.y + SLIDE_OUT_STOP_REACH`, kept at least `SLIDE_OUT_STOP_MARGIN` from the top and no
  lower than the lowest park among `sites` in the site's row. `SLIDE_OUT_STOP_REACH` (300) joins
  `constants/index.ts`. The loop and the sim call `stopOff` as before and change nothing. Then the scratch harness of
  Task 33a re-run on the new commit, its rows recorded here beside Task 33a's.

  **Proof:** RED test — `src/systems/siteAndSpot.test.ts`: `to` (0, 0) and (1, 1) are the park's centre less and plus
  the reach on each axis for a site well inside the world; a site near the left keeps the margin; a site near the top
  keeps the top margin; a lower park in the row lets `y` reach `park.y + reach` and no lower park keeps it at
  `park.y`; a site in the other row is not counted; the spot is never more than the reach from the park on either axis.
  The loop's and the sim's stop-off tests read `stopOff` itself and should pass unchanged.

  **Acceptance criteria:**
  - [x] The stop-off's centre is within `SLIDE_OUT_STOP_REACH` of its site's park on each axis, inside the margins, and
        never lower than the row's lowest park.
  - [x] The loop and the sim are unchanged; their tests pass.
  - [x] The re-run's set off → first work recorded beside Task 33a's rows.

  **Mutants:** the reach left off one side (`park.x` in place of `park.x − reach`); the side margin clamp left off; the
  lowest park left out of `y`'s bottom (`park.y + reach` alone).

  **Verification:** `npx vitest run src/systems/siteAndSpot.test.ts src/systems/workLoop.test.ts
  src/systems/lifecycleSim.test.ts src/systems/stageCues.test.ts`; the harness run.

  **Dependencies:** Task 33a's ruling.

  **Files:** `src/systems/siteAndSpot.ts`, `src/systems/siteAndSpot.test.ts`, `src/constants/index.ts`, this file

  **Estimated scope:** S

  **Done (2026-12-29):** `stopOff` keeps its signature; its centre's ranges are `park.x ± SLIDE_OUT_STOP_REACH` inside
  the side margins and `park.y ± SLIDE_OUT_STOP_REACH` inside the top margin and no lower than the row's lowest park.
  `SLIDE_OUT_STOP_REACH` (300) is in `constants/index.ts`. The `stopOff` describe is rewritten for the new rule (RED, 8
  failed on the missing constant): both corners of the reach, a lone site's own park as the bottom, a lower park
  nearer than the reach as the bottom, the other row left out both ways, both side margins, the top margin, and a
  spread of 100 draws all within the reach of the park. The loop's, the sim's and the cue's tests pass unchanged (434
  passed, 1 skipped, with `workLoop.integration.test.ts`); Task 33b's case still tells the two bottoms apart. One
  comment in `workLoop.test.ts` (off the Files line) said the stop-off lay "across the world from the park"; it now
  says what its `to` does. Mutants: the reach left off the left side (6 failed), the left margin clamp left off (1),
  the row's lowest park left out of the bottom (4); each was put back. `build:types` clean; lint on the four files
  clean. (`prettier --check` flags `siteAndSpot.ts` and its test, as it did before this task; not reformatted.)

  Task 33a's harness on this commit:

  | BPM | Run | Slide outs | Set off → first work, s (median, p90, longest) | Home before work | Working share of time out |
  |---|---|---|---|---|---|
  | 20 | before the stop-off (`5d8f70e0`) | 1389 | 0.4, 2.6, 8.1 | 0 | 79.4 % |
  | 20 | anywhere (`1410dba9`) | 1389 | 9.4, 18.8, 28.5 | 0 | 77.8 % |
  | 20 | near the job (this task) | 1389 | 3.6, 5.7, 13.1 | 0 | 78.8 % |
  | 110 | before the stop-off | 3408 | 0.5, 3.3, 14.2 | 0 | 75.6 % |
  | 110 | anywhere | 3433 | 9.6, 20.9, 31.1 | 0 | 72.2 % |
  | 110 | near the job | 3405 | 3.6, 6.0, 14.9 | 0 | 74.6 % |
  | 200 | before the stop-off | 3291 | 0.7, 3.7, 14.1 | 0 | 67.4 % |
  | 200 | anywhere | 3290 | 9.9, 21.5, 39.0 | 0 | 64.7 % |
  | 200 | near the job | 3280 | 3.9, 6.5, 15.4 | 0 | 66.6 % |

  Near the job, a robot coming back swims about 3.6 to 3.9 s (median) before its first job, a third of the time it
  took with the spot anywhere; the longest is 13 to 15 s, about what it was before the stop-off. Working is within 0.6
  to 1.0 points of before. `npm run sketch:out-of-sight` re-run too, its rows in Results (the sim with the stop-off near
  the job), since the change moves the leaves' numbers that Checkpoint C's sketch box reads against.

- [x] **Task 33b: `workLoop.test.ts` — the loop hands the stop-off and the band spot every site in the row**

  **Description:** Two loop cases in a world with two sites in the front row, the other's park lower than the robot's
  site's: the slide's stop-off comes to rest on the line toward `stopOff` over both sites (its bottom the lower park),
  and an edge leave's first swim ends at `bandSpot` over both sites. Tests only.

  **Proof:** Tests that pass on the code as it is; each is shown to pin the loop by a mutant that hands the one site
  alone (`[site]` for `stopOff`, the robot's site for `bandSpot`), which must fail it.

  **Acceptance criteria:**
  - [x] Both cases fail with the loop handing one site, and pass as built.

  **Mutants:** `stopOff` over `[site]` in `slideOut`; `bandSpot` over the robot's site alone in `swimOff`.

  **Verification:** `npx vitest run src/systems/workLoop.test.ts`

  **Dependencies:** none.

  **Files:** `src/systems/workLoop.test.ts`

  **Estimated scope:** S

  **Done (2026-12-28):** The band spot needed no case: `bandSpot` handed no sites in `swimOff` already fails Task 27p's
  edge case (1 failed), since those cases run in the whole fixture world. The robot going home holds no site, so "its
  site alone" is not a mutant there; no sites is. One new case in the stop-off's describe: a front world of `siteIn`'s
  site and a front site whose park is more than 20 units lower; r2, standing by the lower park, takes that site and is
  left working, so r1 comes out toward the upper one (both guarded); the stop-off for `to` (0.5, 0.95) over both sites
  is checked to differ from the one over r1's site alone, and r1 swims to it. Two tries that left the choice to the
  loop's draw went the other way: from where `offstage` hides r1, near the bottom, the draw took the lower site, so the
  robot is steered. Mutant: `stopOff` over `[site]` (1 failed: the stop-off 54 units higher); put back. Ran:
  `workLoop.test.ts`, 245 passed; `build:types` clean; lint on the file clean.

- [x] **Task 33c: `lifecycleSim.test.ts` — the door report's table on a row, not a second sim run**

  **Description:** The "a few worlds at 110 BPM" test runs the sim again for what the full-grid test already checks
  (nobody offstage in view); its one check of its own is `formatDoorReport`'s table. It becomes a `formatDoorReport`
  case on a written row (`readinessRow`, as `formatOutOfSightReport`'s case does), with no sim run.

  **Proof:** The new case, shown to pin the table by a mutant in `formatDoorReport` (a column dropped), which must fail.

  **Acceptance criteria:**
  - [x] No test runs the sim only to check that nobody is offstage in view twice.
  - [x] `formatDoorReport`'s table is still pinned.

  **Mutants:** `formatDoorReport`'s longest-Docked-visible column dropped.

  **Verification:** `npx vitest run src/systems/lifecycleSim.test.ts`

  **Dependencies:** none.

  **Files:** `src/systems/lifecycleSim.test.ts`

  **Estimated scope:** XS

  **Done (2026-12-28):** The "a few worlds at 110 BPM" test is gone. A `formatDoorReport` describe beside
  `formatOutOfSightReport`'s prints two written rows (`readinessRow`), the first with values off the defaults (3
  turn-backs, 1 offstage visible, 4.26 s shown as 4.3 s) so a column read from the wrong field shows. Mutant: the
  longest-Docked-visible column dropped (1 failed); put back. Ran: `lifecycleSim.test.ts`, 75 passed, 1 skipped (the
  report behind `LIFECYCLE_SIM_REPORT`); `build:types` clean; lint on the file clean.

### Checkpoint C: what goes
- [x] `npm run build:types`, `npm run lint`, `npm test`, `npm run build` clean. **Done (2026-12-29), at `3aac32f6`:**
      `build:types` clean; lint 0 errors, the same 4 `react-refresh/only-export-components` warnings; `build` clean
      (the standing chunk-size and dynamic-import notes). `npm test`: 407 files, 17,786 passed, 1 skipped, 0 failed, in
      334 s; exit 1 from one unhandled error, the known `onTaskUpdate` worker timeout (backlog 66).
- [x] `npm run sketch:out-of-sight` re-run on this commit; the rows match Task 33d's (Results: the sim with the stop-off
      near the job). **Amended 2026-12-28 (Checkpoint C's review, Consider 2):** it said Gate 2's, which Tasks 27n and
      27q moved on purpose. **Amended 2026-12-29:** Task 33d moved them again (the stop-off near the job). **Done
      (2026-12-29), at `3aac32f6`:** every row of the three tempos matches Task 33d's; its two tests passed; a world's
      cover took 0.007 s to build (median), the longest 0.027 to 0.028 s.
- [x] `/checkpoint-review` of Tasks 25 to 33 in a fresh session. **Done (2026-12-28), at `3c3c0879`
      (`757b5454..3c3c0879`):** APPROVE, nothing required. Phase 10a's tasks come before this checkpoint's other boxes.

### Phase 10b: The note lights in the note's colour (ruled 2026-12-29, spec §1.15 step 4)

Crawford, after Checkpoint C: "the lights that now flash in time - can we have the color of the light match the note
being played, and make the light twice as large." Nothing in the app gave a note a colour; he ruled the colour wheel
by fifths (the twelve pitch classes round the wheel in fifths, so one key's notes keep one stretch of it). Spec §1.15
step 4 amended. Gate 3 looks at it with the rest.

- [x] **Task 33e: `useNoteLights.ts`, `RobotGem.tsx` — each light in its note's colour, twice the size**

  **Description:** A pure `noteLightColour(note)` (in `useNoteLights.ts`): the pitch class (`pitchClassOf`, exported
  from `noteCloudModel.ts`, the one parser) laid round the wheel in fifths, hue (pc × 7 mod 12) × 30, as
  `hsl(hue, NOTE_LIGHT_SATURATION%, NOTE_LIGHT_LIGHTNESS%)`; null for a note it cannot read. The hook carries each
  pending note's colour with its start, and its timeline writes a side's colour as that inner group's `style.fill`
  when the note lands (once a change, as the level is written); a light at rest keeps its last colour; a null colour
  leaves it. On a power body `RobotGem` gives each inner group `fill={palette.light}` (the colour before any note) and
  its circles no fill, at `NOTE_LIGHT_SCALE` × the halo and core radii; cards and the avatar are as they were.
  `.gem__note-light` in `OceanScene.css` gains `transition: fill 0.03s` (`NOTE_LIGHT_RISE_SECONDS`).

  **Acceptance criteria:**
  - [x] C, G, D, F sit at hues 0, 30, 60, 330; C♯ and D♭ are one colour; the octave changes nothing; `X9` is null.
  - [x] A note's light takes its colour when the note lands, not when told of; the other light's colour is untouched.
  - [x] At rest a light keeps its last note's colour; an unreadable note leaves the colour as it stands.
  - [x] Before any note the inner groups write no fill; under reduced motion none is written.
  - [x] A power body's note-light circles carry no fill and are twice the plain radii; the group's fill attribute is
        the palette's light; a body without power draws its lights as before.

  **Mutants:** the fifths step 7 → 1; the colour written when told of (at the note's arrival, not its lead); the
  scale dropped on the power body.

  **Verification:** `npx vitest run src/components/robot/gem/useNoteLights.test.tsx src/components/robot/gem/RobotGem.test.tsx src/components/robot/RobotBody.test.tsx src/components/robot/notes`;
  `npm run build:types`; `npm run lint`.

  **Look (Gate 3):** the lights' colours, the size against the Top, the colour change on fast parts.

  **Dependencies:** none.

  **Files:** `src/components/robot/gem/useNoteLights.ts`, `src/components/robot/gem/useNoteLights.test.tsx`,
  `src/components/robot/gem/RobotGem.tsx`, `src/components/robot/gem/RobotGem.test.tsx`,
  `src/components/robot/notes/noteCloudModel.ts`, `src/constants/index.ts`,
  `src/components/panels/screen/worldView/OceanScene.css`

  **Estimated scope:** S

  **Done (2026-12-29):** As described. The hook's state carries a colour beside each level (`PendingNote`,
  `LightFlash.colour`, `NoteLightState.colour`), folded through `flashBy` and `rebase` as the level is; a note with
  no colour keeps the one before. New cases: four on `noteLightColour`, five in the hook (no colour before a note, the
  colour at landing and not before, taking turns, kept at rest and past an unreadable note, none under reduced motion;
  the first and last pass on the code before, as guards), one in `RobotGem.test.tsx`. Mutants: fifths step 7 → 1 (1
  failed), the colour written when told of (1 failed), the scale dropped (1 failed); put back. Ran: the Verification
  files, 281 passed; `src/components/robot` and `worldView`, 1,240 passed; `build:types` clean; lint clean. Reviewer
  APPROVE, nits left: a redrawn group at rest shows the palette light until the next note (as its level already
  does); dropping `?? before` is untested outside a redraw mid-flash; ROBOT_DESIGN.md and CLAUDE.md's Visual Mapping
  guardrail do not name the note lights yet (Tasks 35 and 37); a colour change repaints the light's layer, where a
  flash was compositor-only, and the halo is now 4× the area: Gate 3 watches its cost.

### Phase 10c: The note cloud in the note's colour (ruled 2026-12-29, at Gate 3)

Crawford, at Gate 3, of the note cloud by the desk avatar: "i think its color comes from the company it's in, but
instead i'd rather each note to get the color it would get with the new colored lights." Today every bar wears one
colour (`noteColor`: the company's, else the identity hue's complement), passed to `useNoteCloud` as `color` and read
when a bar is placed. Each bar takes its own note's colour instead, the one the note lights give it (Task 33e).
**Ruled the same day:** the old colour goes with it: `noteColor`, `NOTE_COMPLEMENT_S` and `NOTE_COMPLEMENT_L` are
deleted, and an unreadable note keeps the colour of the bar before it (as a light keeps its colour past one).

- [x] **Task 33f: `useNoteCloud.ts` — each bar in its note's colour; `noteColor` deleted**

  **Description:** When a bar is placed, `useNoteCloud` sets its `backgroundColor` to `noteLightColour(event.note)`
  (imported from `useNoteLights.ts`: the one colour by fifths, `NOTE_LIGHT_SATURATION` and `NOTE_LIGHT_LIGHTNESS`),
  so a bar's colour belongs to its note and never changes once placed. A note `noteLightColour` cannot read (null)
  takes the colour of the last bar placed; before any readable note it takes `NOTE_HOT_COLOR`, the cloud's own colour,
  so no new constant. The hook's `color` option and its ref go; `RobotBody.tsx` stops passing it, and its note-cloud
  comment says the bars take their notes' colours. Deleted: `noteColor` in `noteRows.ts` (with its
  `hexToHsl`/`hslToString` import if nothing else there uses it), its `noteRows.test.ts` describe block (four cases),
  `NOTE_COMPLEMENT_S` and `NOTE_COMPLEMENT_L` in `src/constants/index.ts`. `RobotBody.test.tsx`'s two colour cases (the
  freelancer complement, the company colour) are rewritten to the note's colour: a freelancer's `C4` and a company
  member's `C4` both land in `noteLightColour('C4')`. `useNoteCloud.test.tsx`'s `color` harness prop goes; its cases
  that change `color` to show a placed bar keeps its colour become "a placed bar keeps its note's colour". The hot
  overlay is unchanged.

  **Acceptance criteria:**
  - [x] A `C4` bar and a `G4` bar placed one after the other wear hue 0 and hue 30 (`noteLightColour`'s strings), in
        the order they were placed.
  - [x] A company member's bar and a freelancer's bar for the same note wear the same colour, the note's.
  - [x] A note that does not parse (`X9`) after a `G4` wears the `G4`'s colour; as the first note it wears
        `NOTE_HOT_COLOR`.
  - [x] A placed bar's colour never changes as later notes arrive.
  - [x] `noteColor`, `NOTE_COMPLEMENT_S` and `NOTE_COMPLEMENT_L` no longer exist; `useNoteCloud` takes no `color`.

  **Mutants:** the bar given one fixed colour for every note; the fallback dropped (an unreadable note's bar given no
  colour); the last colour not carried (an unreadable note after a `G4` given `NOTE_HOT_COLOR`).

  **Verification:** `npx vitest run src/components/robot/notes src/components/robot/RobotBody.test.tsx src/components/robot/gem/useNoteLights.test.tsx`;
  `npm run build:types`; `npm run lint`.

  **Look (Gate 3):** the desk avatar's cloud: bars in their notes' colours, matching the world's lights for the same
  robot; readable against the panel; the hot overlay still reads as "now".

  **Dependencies:** Task 33e.

  **Files:** `src/components/robot/notes/useNoteCloud.ts`, `src/components/robot/notes/useNoteCloud.test.tsx`,
  `src/components/robot/notes/noteRows.ts`, `src/components/robot/notes/noteRows.test.ts`,
  `src/components/robot/RobotBody.tsx`, `src/components/robot/RobotBody.test.tsx`, `src/constants/index.ts`

  **Estimated scope:** S

  **Done (2026-12-29):** As described. The hook keeps `lastColour` in its listener's effect, starting at
  `NOTE_HOT_COLOR`, and sets each new bar's `backgroundColor` to `noteLightColour(event.note) ?? lastColour` once; the
  re-size comment's "a colour edit" line is now "any other re-render". New cases: four in `useNoteCloud.test.tsx`
  (C4 then G4 in their own colours, X9 after G4, X9 first, a placed bar unchanged past four more notes); rewritten: the
  Task 13 C4 case (its note's colour), the colour-change case ("a placed bar keeps its note's colour through a
  re-render and later notes"), the Task 24 colour-edit case (a re-render that changes only the pixel starts no fade),
  and `RobotBody.test.tsx`'s two (a freelancer's and a company member's C4 both in `noteLightColour('C4')`); the four
  `noteColor` cases deleted with it. Mutants: one fixed colour (4 failed), the fallback dropped (2 failed), the last
  colour not carried (1 failed); put back. Ran: the Verification files, 231 passed; `build:types` clean; lint clean
  (the four old `react-refresh` warnings in `Scenery.tsx` and `gemShape.tsx`). Reviewer APPROVE twice; nits: a retitle
  taken (the pixel-only re-render); left: the colour resets with the effect (the bars clear with it, so it is "before
  any readable note"), and the Task 13 keep-its-colour case overlaps the new never-changes case. ROBOT_DESIGN.md's
  note-cloud colour line waits for Task 35.

### Phase 10d: Four note lights, in ping-pong (ruled 2026-12-29, at Gate 3)

Crawford, at Gate 3: "let's increase the number of lights on the robots to four". Asked the order and the size, he
ruled ping-pong (0, 1, 2, 3, 2, 1, 0, …, from the left) and the 2× size kept, to be tuned at the look. Spec §1.15
step 4 amended ("Four lights, in ping-pong"), with the CLAUDE.md wording it proposes.

- [x] **Task 33g: `polygon.ts`, `RobotGem.tsx`, `useNoteLights.ts` — four lights on the Top, flashing in ping-pong**

  **Description:** `NOTE_LIGHT_COUNT` (4) in `src/constants/index.ts`. `genLights(R, inner, count)` lists every set
  of `count` inner vertices with no two neighbours round the outline (ring distance 2 or more), draws one with
  `pick`, and pulls each `LIGHT_PULL` toward the vertex mean; the Top's spec asks `lights: NOTE_LIGHT_COUNT`.
  `gem.fixture.json` is re-pinned from the new generator (the Top is drawn last, so only the Top can change).
  `RobotGem`'s `lightSides` becomes `lightOrder`: each light's number from the left (by x, then the smaller y, then
  the list's order), written as `data-note-light` `0` to `count − 1` on a power body. `useNoteLights` keeps one
  slot and one `NoteLightState` per light in arrays of `NOTE_LIGHT_COUNT`, finds each group by its number, and hands
  the k-th note told of to `pingPongLight(k, NOTE_LIGHT_COUNT)`, a pure helper: the place in a 0 … n − 1 … 1 cycle of
  length 2(n − 1) (0 when n is 1). On mount and under reduced motion it writes every light, as it wrote both. The
  header comments in both files and `NOTE_LIGHT_ATTR`'s doc say four and numbered, not left and right.

  **Acceptance criteria:**
  - [x] Every seeded gem's Top has four lights and no other part has any; no two of the four sit on neighbouring
        inner vertices, and each is inside the face.
  - [x] `pingPongLight` gives 0, 1, 2, 3, 2, 1, 0, 1 for k = 0 … 7 at n = 4; 0, 1, 0, 1 at n = 2; 0 at n = 1.
  - [x] A power body's four note-light groups are numbered `0` to `3` in order of x, whatever the list's order; a tie
        in x goes to the smaller y.
  - [x] Eight notes told of in a row land on lights 0, 1, 2, 3, 2, 1, 0, 1 (each its light's flash and colour, the
        others untouched by that note).
  - [x] On mount all four rest at the floor; under reduced motion all four read 1.
  - [x] Cards and the avatar draw four lights at the plain size, with no note-light group.

  **Mutants:** the cycle as a wrap (0, 1, 2, 3, 0, …) in place of ping-pong; the neighbour rule dropped (any four
  vertices); the numbering by list order in place of x.

  **Verification:** `npx vitest run src/components/robot/gem src/components/robot/RobotBody.test.tsx src/components/robot/notes`;
  `npm run build:types`; `npm run lint`.

  **Look (Gate 3):** four lights on the Top, the ping-pong at about 40 and 160 BPM, crowding at 2× (`NOTE_LIGHT_SCALE`
  is tuned here); cards and the avatar with four. Claude runs `npm run perf:trace` at 160 BPM beside it, against the
  build before this task (four compositor layers a robot where there were two).

  **Dependencies:** Task 33e.

  **Files:** `src/components/robot/gem/polygon.ts`, `src/components/robot/gem/robotGem.test.ts`,
  `src/components/robot/gem/gem.fixture.json`, `src/components/robot/gem/RobotGem.tsx`,
  `src/components/robot/gem/RobotGem.test.tsx`, `src/components/robot/gem/useNoteLights.ts`,
  `src/components/robot/gem/useNoteLights.test.tsx`, `src/components/robot/RobotBody.test.tsx`,
  `src/constants/index.ts`

  **Estimated scope:** M

  **Done (2026-12-29):** As described. `genLights` lists the spread sets with `spreadIndexSets` (steps of two, and the
  last and first at least two apart across the join) and `makePart` draws the part again if it gets fewer lights than
  asked; for seed 20261004 only `top.lights` moved in `gem.fixture.json` (+10/−2), the outline and every other part
  the same. `RobotGem`'s `lightOrder` numbers the lights; the hook keeps arrays of `NOTE_LIGHT_COUNT` and a `told`
  counter for `pingPongLight`. Tests: the two geometry cases in `robotGem.test.ts` now check four, pairwise; in
  `RobotGem.test.tsx` the left/right cases became numbering by x over three list orders, a tie in x going to the
  smaller y, and the seeded gem's four numbered once each; `useNoteLights.test.tsx` draws four groups out of order,
  the turns case is the eight-note ping-pong, the same-light and told-before cases use light 2, the sixteenths case
  checks each light's next note in the cycle, and two `pingPongLight` cases are new; `RobotBody.test.tsx` rests all
  four at the floor. Mutants: the wrap (5 failed), the neighbour rule dropped (2 failed; the wrap-join check alone
  dropped, 2 failed), the numbering by list order (2 failed); put back. Ran: the Verification files, 464 passed;
  `src/components/robot` and `worldView`, 1,243 passed; `build:types` clean; lint clean (the four old warnings).
  Reviewer APPROVE twice; nits taken: stale "two lights" comments in `src/constants/index.ts`, `polygon.ts` and
  `RobotBody.tsx` (a comment only, outside the Files line), the pause case's title and names, two rewrapped comments,
  a `NOTE_LIGHT_COUNT` for a literal 4, and the `expect(NOTE_LIGHT_COUNT).toBe(4)` lines dropped (a constant against
  itself). Its Look and `perf:trace` wait for Gate 3; ROBOT_DESIGN.md waits for Task 35.

### GATE 3: Crawford's eye — STOP (spec §5.4)
He watches a song ending and a song start in a dense world, a habitat world and a construction world, at about 40
and 160 BPM, on desktop and on a portrait phone, and judges:
- the slide behind cover and past the edge: does it read as "went somewhere" at both tempos; is the body hidden as
  the sound ends;
- twelve robots leaving at a song's end: a shift ending, not a scramble; robots diving to the bottom third;
- the edge's share: `EDGE_PREFERENCE` is tuned here;
- the slide out: in view when first heard; nothing pops;
- the words read as placeholders, not as a station;
- the note lights (Task 33e): each in its note's colour, by fifths, twice the size; `NOTE_LIGHT_SCALE`,
  `NOTE_LIGHT_SATURATION` and `NOTE_LIGHT_LIGHTNESS` are tuned here. Claude runs `npm run perf:trace` at 160 BPM
  beside the look (a colour change repaints the light's layer, where Task 27i's flash was compositor-only).
  **Run 2026-12-29 at `78fb37c3` (machine quiet, his word):** Gate 2a's method (headless Chrome, 1707 × 890 at 1.5,
  Kryndara at 160 BPM, `s=1.q1ZKUrIyNDOoBQA`, `?debug`; power on, 20 s, then a 10 s trace). Production builds of this
  commit and of the code before Task 33e (its five source files from `36ee3ccb`), served side by side, three runs
  each, taking turns. Seconds of the 10 s window, mean of three (range):

  | build | main busy | style recalc | PaintArtifactCompositor | GPU main (raster) | raster workers | long tasks > 50 ms |
  |---|---|---|---|---|---|---|
  | Task 33e | 4.34 (4.32–4.36) | 0.42 (0.41–0.42) | 0.82 | 2.49 (2.43–2.54) | 1.05 | one, 131–138 ms |
  | before | 4.30 (4.29–4.31) | 0.38 (0.37–0.38) | 0.83 | 2.54 (2.50–2.57) | 1.07 | one, 130–137 ms |

  Read: the colour costs about 0.04 s of style recalc in 10 s (under 1 % of the main thread); raster is unchanged
  (GPU main within the runs' spread, a hair lower), so the 2× halo and the fill change do not show. The one long task,
  about 22 s after power-on, is in every run of both builds (Gate 2a's). Underruns in the windows 0–3, no pattern (new
  1, 0, 0; before 0, 0, 3); fps 59–62. The close-up screenshots show the new build's lights coloured and twice the
  size. Caveat as at Gate 2a: headless, so the builds against each other, not his laptop's numbers.
- the note cloud by the desk avatar (Task 33f, ruled at this gate): each bar in its note's colour, as the lights.
- four note lights in ping-pong (Task 33g, ruled at this gate): crowding at 2×, the turn across and back; Claude runs
  `npm run perf:trace` beside it.
  **Run 2026-12-29 at `8026f841` (machine quiet, his word):** the method of the run above (headless Chrome, 1707 × 890
  at 1.5, Kryndara at 160 BPM, `s=1.q1ZKUrIyNDOoBQA`, `?debug`; power on, 20 s, then a 10 s trace). Production builds
  of this commit and of the code before Task 33g (its six source files from `d85b5d89`), served side by side, three
  runs each, taking turns. The runs show each build: 48 note-light groups (4 × 12) against 24; compositor layers 75
  against 61 (14 more, not 24: the movers out of sight are hidden, as at Task 27k). Seconds of the 10 s window, mean
  of three (range):

  | build | main busy | style recalc | PaintArtifactCompositor | compositor thread | GPU main (raster) | raster workers | long tasks > 50 ms |
  |---|---|---|---|---|---|---|---|
  | Task 33g | 4.40 (4.37–4.43) | 0.42 | 0.84 (0.83–0.85) | 1.33 | 2.50 (2.50) | 1.06 | one, 124–135 ms |
  | before | 4.26 (4.24–4.28) | 0.41 | 0.78 (0.77–0.78) | 1.20 | 2.52 (2.49–2.56) | 1.06 | one, 129–132 ms |

  Read: the four lights cost about 0.14 s of the main thread in 10 s (about 1.4 %), most of it the layer tree
  (PaintArtifactCompositor +0.06 s) with the compositor thread +0.13 s, as two more layers a robot would; style recalc,
  raster and the raster workers are unchanged, and the ranges do not overlap only where the layers are counted. The
  one long task, about 1.6 s into the window, is in every run of both builds (as above). Underruns in the windows: new
  1, 0, 0; before 0, 0, 0; fps 59–61. The close-ups show four lights on the Top; on a narrow Top the lower two sit
  close, their halos near touching at 2× (for the look). Caveat as above: headless, the builds against each other.

His answers are recorded in this file. A changed constant or ease (§7.1 A7) is a new task written here, built and
looked at again before the docs.

**Passed (2026-12-29), at `31a1a58f`:** Crawford: "Gate 3 passed, I'm happy with the look." His answers at this gate
were two changes, each written and built before the pass: the desk avatar's note cloud in its notes' colours (Task
33f) and four note lights in ping-pong (Task 33g). No further task asked for. The constants stay as they stand:
`EDGE_PREFERENCE` 0.5, `NOTE_LIGHT_SCALE` 2, `NOTE_LIGHT_SATURATION` 100, `NOTE_LIGHT_LIGHTNESS` 70,
`NOTE_LIGHT_COUNT` 4. Next: Phase 11, Task 34.

### Phase 11: Docs

- [x] **Task 34: `docs/ROBOT_LIFECYCLE.md` — the activity machine, rewritten**

  **Description:** The sections Charging Stations, Recall, Turn-back, Roster Creation, Audibility, Mounts and
  Headless Sims (spec §1.12) are rewritten to the shipped behaviour: the activity values, working until it's time,
  the trip and the spot, the slide in on the last bar, `'offstage'`, the slide out in the Undocking bar, the missed
  cue, the first bar, adopt, what the cue tick does, and the sim's result. Every name is checked against the final
  source, not this plan. No compatibility or "keep existing sound" clause (pre-v1 rule).

  **Proof:** Read — human review. No test file.

  **Acceptance criteria:**
  - [x] The doc names no station; every function, constant and activity it names exists in the source as written.
  - [x] All 82 of today's "station" lines are gone or reworded.

  **Verification:** Manual review against `workLoop.ts`, `stageCues.ts`, `cover.ts`, `spawnSystem.ts`,
  `robotAudibility.ts`.

  **Dependencies:** Gate 3 passed.

  **Files:** `docs/ROBOT_LIFECYCLE.md`

  **Estimated scope:** M (docs only)

  **Done (2026-12-29):** The Charging Stations and Turn-back sections became "Out of Sight" (the stage cues, cover,
  Recall, going home, coming back, called back); the activity machine, the seam, the work loop, the sims, Roster
  Creation, Audibility, Mounts, Known gaps and Testing Notes follow the source. Where this Description says "working
  until it's time" and "the slide in on the last bar", spec §1.13 replaced both, and the doc follows §1.13. "station"
  is left only in the file names of three links to old specs and plans; names missing from the source are only in
  passages marked as history. The old finding that a robot's last notes are heard in the break after a tempo drag is
  dropped: by the code the dock is silent and a robot recalled late still docks on its bar line (read, not listened
  to). Review: approved with five nits, then one must fix in older text of Mounts (it said nothing calls
  `AudioEngine.killAll()`; `tearDownPausedWorld` does) and a nit; both corrected, with no third review (Crawford's
  yes). Left: `Robot.ts`'s comment on `activity` says an Active robot spawns `'emerging'`; the code writes
  `'waiting'`. No test (docs only). Ran: `build:types` clean; lint clean (the four old warnings).

- [x] **Task 35: `docs/ANIMATION_SYSTEM.md`, `docs/BUILDING_DESIGN.md`, `docs/ROBOT_DESIGN.md`**

  **Description:** ANIMATION_SYSTEM: the station arc and ripple sections become the slide (`slide-${robotId}`, its
  eases, `'world'` scope), the scene stack loses `stations`, the camera's let-go rule. BUILDING_DESIGN: station
  placement goes; a section on the cover a robot hides behind (the two rows' tables, what counts as solid, the
  mask, `findHideSpot`, `COVER_CELL`, `COVER_STEP`, `EDGE_PREFERENCE`). ROBOT_DESIGN: the halo section goes.

  **Amended 2026-12-27 (spec §1.15):** ROBOT_DESIGN gains a section on the glow: the light behind the world body in its
  company's colour (its identity colour for a freelancer), its gradient and opacity, the flicker in the power handle
  (`glowFlicker`, the three-a-second cap, reduced motion), and the constants as tuned at Gate 2a.

  **Amended 2026-12-28 (Task 27j, the review of Tasks 25 to 27i):** the glow is a blur, not a gradient: the body's
  outline filled and stroked `GLOW_SPREAD` past its edge, blurred by `GLOW_BLUR` (the gem's one `feGaussianBlur`), at
  `GLOW_OPACITY`. The section also covers the note lights (spec §1.15 step 4): the Top's two lights flash with the
  robot's own notes, taking turns, each flash written by `useNoteLights` as the opacity of that light's inner
  `g.gem__note-light` group (marked `data-note-light`, `left` or `right`), multiplying the lights' dial and never
  setting it; and the layer rule, `.gem__note-light { will-change: opacity }` in `OceanScene.css`, with why: on its
  own layer a flash does not re-raster the mover's layer and the blurred glow in it (Tasks 27h and 27i), and unscoped
  it reaches a layer switch's dissolve copy too (Task 27k).

  **Amended 2026-12-29 (Task 33f):** ROBOT_DESIGN's note-cloud colour line (`noteColor`, the company's colour or the
  complement at `NOTE_COMPLEMENT_S` / `NOTE_COMPLEMENT_L`) is rewritten: each bar wears its note's colour,
  `noteLightColour`, the note lights' wheel by fifths; an unreadable note keeps the last bar's colour, `NOTE_HOT_COLOR`
  before any.

  **Amended 2026-12-29 (Task 33g):** the Top has four lights (`NOTE_LIGHT_COUNT`), no two on neighbouring inner
  vertices, in every render context; the note lights' section says four, numbered from the left (`data-note-light`
  `0` to `3`), flashing in ping-pong (`pingPongLight`), where it said two taking turns left and right.

  **Proof:** Read — human review. No test file.

  **Acceptance criteria:**
  - [x] None of the three names a station or the halo waves; every name is checked against the source.

  **Verification:** Manual review against `cover.ts`, `svgElementSolid.ts`, `sceneStack.ts`, `deckCamera.ts`,
  `RobotGem.tsx`.

  **Dependencies:** Gate 3 passed.

  **Files:** `docs/ANIMATION_SYSTEM.md`, `docs/BUILDING_DESIGN.md`, `docs/ROBOT_DESIGN.md`

  **Estimated scope:** M (docs only)

  **Done (2026-12-29):** ANIMATION_SYSTEM's station arcs became "Out of sight and back" (the slide out, going home,
  reduced motion); its key table, the power handle, the three sheets and the camera's let-go rule follow the source.
  BUILDING_DESIGN lost its station sections and gained "Cover". ROBOT_DESIGN gained "The glow" and "The note lights",
  and its halo section went. "station" is left only in the file name of a link to an old spec, "halo" only as the note
  light's own circle. Review: approved with four nits, then approved again with three; six corrected, with no third
  review. The seventh is left for Task 36: `docs/AUDIO_SYSTEM.md:297` links to `ANIMATION_SYSTEM.md#station-arcs`, now
  `#out-of-sight-and-back`. Left, all older text or comments: ANIMATION_SYSTEM still says a docs test pins the job
  decorations' numbers (removed 2026-10-23) and that `RobotBody` undims its note cloud through `robotAttention` (only
  `FollowedRobotMarker` uses it); `workLoop.ts`'s header says no leg reaches the switch where the robot is, but
  `toPark` can; `OceanScene.css` still says two note lights. No test (docs only). Ran: `build:types` clean; lint
  clean (the four old warnings).

- [x] **Task 36: `docs/AUDIO_SYSTEM.md` and the eight other docs that name a station**

  **Description:** AUDIO_SYSTEM: the budget paragraph (the key's bit, the dock's silence over `'offstage'` and
  `'emerging'`) and the fade under its new names. Then each "station" line in LISTENING_BOARD (3), MELODY_SYSTEM
  (2), PERFORMANCE (21: the `no-stations` variant and the stack counts; measured tables stay as history, labelled
  as before roadmap 107), POLYPHONY_GUIDE (1), PROCEDURAL_GENERATION (4), SESSION_STORAGE (1), SONG_SYSTEM (9) and
  CONSOLE_THEMING (2) is reworded or removed. The task's Done note lists each line changed.

  **Proof:** Read — human review. No test file.

  **Acceptance criteria:**
  - [x] No live doc in `docs/*.md` describes a station as existing (archived specs and task files are history and
        are not touched).
  - [x] The fade's names in the docs are the shipped ones.

  **Verification:** Manual review; a search of `docs/*.md` for "station" returns only lines that say it is gone.

  **Dependencies:** Gate 3 passed.

  **Files:** `docs/AUDIO_SYSTEM.md`, `docs/LISTENING_BOARD.md`, `docs/MELODY_SYSTEM.md`, `docs/PERFORMANCE.md`,
  `docs/POLYPHONY_GUIDE.md`, `docs/PROCEDURAL_GENERATION.md`, `docs/SESSION_STORAGE.md`, `docs/SONG_SYSTEM.md`,
  `docs/CONSOLE_THEMING.md`; and `docs/COMPANIES.md` (found by the review)

  **Estimated scope:** M (docs only)

  **Done (2026-12-29):** each line changed, by its line now:
  - AUDIO_SYSTEM: 291 (the budget's key has no activity bit; the dock's silence reads the docking alone), 295 (who
    stands by), 297 to 304 ("The station fade" is "The exit fade", rolled by the stage cues, under its shipped names),
    374, 442, 714, 724, 727, 729, 743 to 745.
  - LISTENING_BOARD: 29, and 124 to 135 (what Gate 1 taught, as history, and what the board does now).
  - MELODY_SYSTEM: 364 to 366, 540 to 542. POLYPHONY_GUIDE: 27. SESSION_STORAGE: 23 (`stationId` out).
  - PERFORMANCE: history labels at 1122 (Robot Jobs J2, for J3 and J4 too), 1442, 1628 and 2838, and in lines 1890 and
    2072. No measured number changed.
  - PROCEDURAL_GENERATION: 9, 82 (`stations.ts` retired), 83 (new: `stageCues.ts`'s draws), 229.
  - SONG_SYSTEM: 4, 552, 565 to 568, 582, 583, 768, 769, 781, 904, 909, 916 to 919, 949 to 951, 1148, 1149, 1381, 1407
    to 1409 (the old loop sim numbers labelled history), 1484 to 1487, 1644.
  - COMPANIES: 289 to 291 (it said "ports", so a search for "station" missed it).
  - CONSOLE_THEMING: nothing; its two hits are the word "stationary".

  Left: a robot soloed once it has docked, after an exit that faded, plays on a bus held at 0 until it is next Active,
  since the stage cues cancel a fade only while it is Recalled (read from the code, not listened to; AUDIO_SYSTEM
  records it, and it is older than roadmap 107). **Fixed since (2026-12-29):** the stage cues cancel a recorded fade for
  any soloed robot, whatever its docking, so its bus comes back up on the next sixteenth (AUDIO_SYSTEM and
  ROBOT_LIFECYCLE say so; tests in `stageCues.test.ts` and `AudioEngine.floor.test.ts`). With it,
  `cancelExitFade` writes no ramp to a target of 0, so a robot soloed late in the break after a master fade, or landing
  Active on the next song's first bar, is not pulled back to 0 (the second is older than this fix).
  Links from these docs to specs since archived are still broken, as before. Review: three must fixes and three nits, all corrected, then approved with none. No test (docs only). Ran: `build:types` clean; lint
  clean (the four old warnings).

- [x] **Task 37: `CLAUDE.md` — three reference lines — STOP for his wording**

  **Description:** The three lines of spec §1.12's table (ANIMATION_SYSTEM, BUILDING_DESIGN, ROBOT_LIFECYCLE), as
  proposed there. Crawford approves or changes the wording before the commit (ruled 2026-12-24: "update CLAUDE.md";
  Claude proposes, he approves). The Visual Mapping guardrail names no station and is not touched.

  **Amended 2026-12-26 (spec §1.12, §1.13 step 4):** the Visual Mapping guardrail also changes, to name the power-down
  as the battery dim's deepest look (the wording proposed in spec §1.12). The task title's "three reference lines"
  becomes three lines and the guardrail, and the acceptance criterion counts four. This task stays a STOP for his
  wording. Task 24h builds the power-down first: his ruling ("Battery dim, full", 2026-12-26) allows it, and the
  guardrail's wording follows here.

  **Amended 2026-12-27 (spec §1.15):** the guardrail's change also names the glow, with the wording proposed in spec
  §1.15, after the power-down sentence. Tasks 27a and 27b build it first, at his request; the wording follows here.
  Since Task 27c (the pulse, §1.15 step 4) the glow is the fourth overlay fed by note events, and the proposed wording
  says so; he approves it here. **Amended again 2026-12-27 (Task 27d):** the glow is steady and the fourth overlay is
  the note lights (the Top's two lights flashing with the robot's own notes, a flash multiplying the lights' dial and
  never setting it); spec §1.15's proposed wording says so.

  **Proof:** Read — Crawford's, of the three lines.

  **Acceptance criteria:**
  - [x] The three lines are his approved wording; no other line of CLAUDE.md changes. (Five lines in the end: the
        three, the guardrail as amended, and the ROBOT_DESIGN line at his word.)

  **Verification:** His word on the diff.

  **Dependencies:** Tasks 34 and 35.

  **Files:** `CLAUDE.md`

  **Estimated scope:** XS

  **Done (2026-12-29):** Crawford approved the wording. It departs from the spec's proposals in three places: a robot
  powers down **to** the battery dim's deepest look and powers up **from** it (§1.12 had it wearing that look while
  powering up); it is "powered up by the entrance" (§1.12: "powering up on the entrance"), since it is fully lit as its
  first note is heard; and the note lights come after the note cloud, so the third overlay is named before the fourth.
  At his word the ROBOT_DESIGN reference line, which §1.12 left alone, also names the glow and the note lights. Review:
  approved with three nits, before the ROBOT_DESIGN words were added; not run again after them. No test (docs only).
  Ran: `build:types` clean; lint clean (the four old warnings).

- [x] **Task 38: the spec's "As built", roadmap 107's status**

  **Description:** `docs/specs/ROBOTS_OUT_OF_SIGHT.md` gains an "As built" section: the three gates' answers, the
  sim's rows beside the baseline, each departure from the spec named with its task, the tuned `EDGE_PREFERENCE`.
  `docs/todo/roadmap.md` 107 and `plan.md`'s line are marked built. The archive (the roadmap stub, the plan.md line)
  is after the merge, at his word.

  **Proof:** Read — human review. No test file.

  **Acceptance criteria:**
  - [x] Spec §5.5's "Done when" is met and each line of it is answered in "As built". (Every line is answered; two stay
        open there: §5.2's full suite and build, which Checkpoint: Complete runs, and the archive, after the merge.)

  **Verification:** Manual review.

  **Dependencies:** Task 37.

  **Files:** `docs/specs/ROBOTS_OUT_OF_SIGHT.md`, `docs/todo/roadmap.md`, `docs/todo/plan.md`,
  `docs/tasks/ROBOTS_OUT_OF_SIGHT.md`

  **Estimated scope:** S (docs only)

  **Done (2026-12-29):** the spec gains §8, "As built" (the gates' answers, the constants, the sim beside the baseline,
  the departures by task, §5.5 line by line, what was left), and its status header says built. Roadmap 107 and plan.md
  are marked built, the last slice unmerged; 107's "What it is" now describes what shipped. `EDGE_PREFERENCE` stays 0.5.
  Flagged in §8 for the last checkpoint: Gate 3's record does not say which worlds, tempos or screens were watched, and
  the Looks of Tasks 28, 30 and 33 have no answer of their own. Gate 1's Mix line for plan.md's Stage 17 is on
  `docs/mix-unison-fades`, unmerged, so it is pointed to, not written twice. Review: changes needed (a false line on
  where seeds are drawn; the Mix line), then approved with four nits; all corrected, with no third review. No test (docs
  only). Ran: the thirteen test files for spec §5.1 and `siteAndSpot.ts`, 1,794 passed, 1 skipped; `build:types` clean;
  lint clean (the four old warnings).

### Phase 11a: The review's follow-ups (the last checkpoint's review of Tasks 33a to 38, 2026-12-29: APPROVE)

The review, done in a fresh session at `b76cf8a9`, read Tasks 33a to 38 and the solo-after-fade fix `96f3e8d8`
(`3c3c0879..b76cf8a9`): 33a to 33g too, since Checkpoint C's review stopped at `3c3c0879`. It ran `npm run build:types`
(clean), `npm run lint` (0 errors, the 4 known `react-refresh` warnings) and 62 test files: 2,821 passed, 1 skipped, 0
failed, exit 1 from two `onTaskUpdate` worker timeouts (backlog 66). Nothing required. Crawford asked for the Considers
and the nits to be fixed (2026-12-29):
- Consider 1: CLAUDE.md's ANIMATION_SYSTEM line says four static sheets; three since Task 28 (Task 38a).
- Consider 2: two note lights' halos overlap on 67 % of bodies and their cores on 5 %, where the spec's §8.6 said "near
  touching" on a narrow Top. The figures are recorded there; the lights stay as he passed them (Task 38a).
- Consider 3: stale lines in ANIMATION_SYSTEM.md (a docs test since removed; `RobotBody` undimming its cloud),
  AUDIO_SYSTEM.md (`writeFloorLifts`, now `writeBusLifts`), and comments in `OceanScene.css`, `workLoop.ts` and
  `Robot.ts` (Task 38a).
- Nits: two more stale comments in `Robot.ts` (Task 38a); the colour ease's 0.03 s written by hand in the CSS, each
  light's flash worked out twice a frame, and two note-cloud tests that check nearly the same thing (Task 38b).

Seams the review checked and found sound: `cancelExitFade` writing no ramp to a target of 0, since the next song's rise
writes every bus with no fade recorded; the four lights' numbering, hook and dissolve copy, and no seed in 60,000 failing
to generate; the stop-off's range, which can't invert, since a park keeps the same 100-unit margin; one colour function
for the lights and the cloud; ROBOT_LIFECYCLE.md's adopt, seam and sim tables. The measure tick is untouched; the cue
tick adds one map lookup a soloed robot. Security: nothing on this axis. Not checked: the full suite, the build, the
sketch runs and the traces; anything in a browser or by ear, the Solo fix included; the tasks' mutants.

- [x] **Task 38a: the stale docs and comments**

  **Description:** Considers 1 to 3 and the two `Robot.ts` nits above. Words only.

  **Proof:** Read — human review. No test file.

  **Done (2026-12-29):** each line as listed above; §8.6's list of out-of-date comments is gone, all three fixed.

- [x] **Task 38b: the colour ease reads its constant; one read of a light a frame; one note-cloud test, not two**

  **Description:** The note-light group's `fill` transition moves from `OceanScene.css` to the group's own style in
  `RobotGem.tsx`, from `NOTE_LIGHT_RISE_SECONDS`, as the glow's reads its constant. `useNoteLights`' `lightAt` gives a
  light's level and colour from one read (it replaces `flashLevelAt` and `flashColourAt`, and `rebase` uses it). The
  Task 13 "keeps its note's colour" case goes, its re-render folded into Task 33f's "never changes" case.

  **Proof:** RED test in `RobotGem.test.tsx`: the group's transition is `fill`, `NOTE_LIGHT_RISE_SECONDS` long. The
  `lightAt` change is a refactor, held by `useNoteLights.test.tsx` as it stands.

  **Done (2026-12-29):** as described; spec §1.15 step 4 says where the ease lives. RED first: the new case failed on
  an empty transition. A guard beside it holds that a re-render keeps the level and colour the hook wrote. Two mutants
  killed: the group's style dropped (1 failure in `RobotGem.test.tsx`), and `lightAt` giving the colour from the wrong
  read (3 in `useNoteLights.test.tsx`). `src/components/robot` and `worldView`'s tests: 1,244 passed. Not looked at in
  a browser.

### Checkpoint: Complete
- [x] `npm run build:types`, `npm run lint`, `npm test`, `npm run build` all clean. **Done (2026-12-29), at `a0e3425f`,
      with one exception, `npm test`'s exit code:** 407 test files, 17,816 passed, 1 skipped, 0 failed, but exit 1. A
      rerun in two shards of 4 workers passed every test too: one shard exited 0, the other 1, from one `onTaskUpdate`
      worker timeout (backlog 66). The full run's own error was cut off, so the same cause is likely, not seen.
      `build:types` clean; lint 0 errors (the four old warnings); the build passes, with Vite's chunk-size and
      dynamic-import warnings.
- [x] Spec §5.1's tests green; §5.3's runs recorded; §5.4 passed and recorded. **The spec's §8.5 has each.**
- [x] Docs reflect the shipped code — every documented name spot-checked against source. **Done (2026-12-29, after the
      merge), by a script:** 545 distinct names in the code spans that 107 added to CLAUDE.md, eight system docs and the
      spec's §8, looked for in `src/`, `scripts/` and the file list. 16 were not found: commit ids, branch names, and
      names the text itself says are gone. It checks that a name exists, not that what is said of it is true.
- [x] Any look not done in this session is flagged here, never silently skipped. **Flagged here, then done by
      Crawford after the merge (2026-12-29), no change asked for:** a dense world without its stations (Task 28), the
      avatar, a card and a selected robot at rest (Task 30), and the words (Task 33).
- [x] `/checkpoint-review` of Tasks 34 to 38 in a fresh session; then Crawford's PR. **The review is done (2026-12-29),
      at `b76cf8a9` (`3c3c0879..b76cf8a9`):** APPROVE, nothing required; its follow-ups are Phase 11a, built. Merged as
      PR #721 (2026-12-29).

## Risks and Mitigations

| Risk | Impact | Mitigation |
|---|---|---|
| A recalled robot arrives late because the fit has no slack and the trip is an estimate (§7.1 A5) | High | The sim's late members are read against `main`'s at Gate 2, before anything is deleted; a slack is "ask first" and a new task there |
| Building two 480 × 270 masks at loop start, or a search per site per decision, costs a long task against Tone's 100 ms lookahead | High | Checkpoint A measures the build and one search; the search is bounded by the edge's distance over `EDGE_PREFERENCE` (Task 7); if the build is slow it moves to the world's placement (cached per `actors` array already), a new task |
| A scenery family draws something `svgElementSolid` cannot fill (a curve, a transform) in the foreground, where `midgroundSilhouettes` never measured it | Medium | Task 5's test walks every actor at both depths over the 121-seed grid; the walker throws, it never guesses |
| A world's row with almost no solid cover sends every robot to the edge | Medium | The sim's edge share per tempo (Task 26) and Gate 3's look at three district kinds; `EDGE_PREFERENCE` is tuned there |
| The mixed commits inside Slice B (a slide in, an old arc out) are mistaken for a bug | Low | Named in Architecture Decisions and at the "leaving" checkpoint; no PR between Task 13 and Task 23 |
| The activity renames miss a string compared as plain text (a test title, a HUD line) | Low | `RobotActivity` is a union and `ACTIVITY_LABELS` a `Record` over it, so `tsc` finds typed readers; Tasks 8 and 9 end with a search of `src/` for each old value |
| The measure listener (the recall) and the cue tick run in an unknown order on one grid time (spec §1.1) | Low | Nothing relies on it: a recall seen before its first `lastBarIn` bobs once (Task 16, §7.1 A3) |
| The listening board's headless robots change what they do when the loop's trips change (§7.1 A17) | Low | Task 13 runs `boardWorld.test.ts` and records what a board robot does; the board's own fade (`fadeHome`) is only renamed |
| A body-scale edit during a slide leaves an edge showing (§7.1 A11) | Low | Accepted in the spec; the body is switched off at the slide's end |

## Open Questions

Carried from the spec; none is open.

1. The words (§7.2 Q1). **Resolved:** §1.10's table as written (Task 33).
2. The edge in the back row (§7.2 Q2). **Resolved:** the rule in both rows (Task 7).
3. The proof's number (§7.2 Q3). **Resolved:** no worse than the baseline at each tempo, read at Gate 2, no number
   pinned in a test (Tasks 1 and 27).
4. Undocking with nowhere to go (§7.2 Q4). **Resolved:** toward the nearest site's park (Task 19).
5. `'recalled'` in `LifecycleChange` (§7.1 A18, the plan's to pin). **Resolved** (Architecture Decisions): it stays,
   a no-op.

Three calls this plan makes that the spec did not, each Crawford's to veto: three PRs for the spec's four slices;
the trip "from here" searched with the spots the others hold; a lone spawn's Active activity is `'waiting'`.

## Results

### Results: baseline (Task 1)

Run 2026-12-24 on `docs/archive-106` at 27a54fdb, whose `src/` and `scripts/` are `main`'s at de4ee2bf (no diff
between them). `npm run sketch:songs`, the table "The loop sim on the song step (121 placed worlds, 10 minutes, the
door on)" from `formatDoorReport`, copied from `scripts/sketch/out/song-run.md`:

| BPM | Member exits | Late members | Door wait (median, p90, longest) | Turn-backs | Charging visible | Longest Docked visible |
|---|---|---|---|---|---|---|
| 20 | 548 | 0 (0.0 %) | 16.8 s, 21.1 s, 23.2 s | 0 | 0 | 0.0 s |
| 110 | 2250 | 0 (0.0 %) | 17.7 s, 21.2 s, 23.5 s | 0 | 0 | 0.0 s |
| 200 | 1965 | 0 (0.0 %) | 18.8 s, 21.4 s, 23.5 s | 0 | 0 | 0.0 s |

### Results: the first Recalled decision at 4× CPU throttle (Task 17c)

Run 2026-12-25 at `616d8d13`, headless Chrome, the 13 densest grid worlds (61 sites each), in milliseconds; two runs
at each rate, given as run 1 / run 2. "First" and "second": a lone robot from three starts a world, told 1000 s; "bob":
told 3 s; "roster": twelve robots told 1000 s, each one's first decision in turn; "start": `startWorkLoop`, whose first
call per world builds both cover masks. Method and caveats in Task 17c's Done note.

| Case (n) | Rate | Mean | Median | p90 | Worst | Over 100 ms |
|---|---|---|---|---|---|---|
| First (39) | 1× | 15.9 / 16.1 | 14.8 / 15.1 | 20.9 / 19.2 | 32.1 / 39.9 | 0 / 0 |
| First (39) | 4× | 112.9 / 113.7 | 111.9 / 110.9 | 127.6 / 138.9 | 214.6 / 200.2 | 31 / 29 |
| Second, cached (39) | 1× | 0.6 / 0.6 | 0.5 / 0.5 | 1.1 / 1.2 | 1.8 / 1.8 | 0 / 0 |
| Second, cached (39) | 4× | 4.5 / 4.5 | 3.1 / 4.1 | 9.2 / 9.0 | 13.3 / 11.2 | 0 / 0 |
| Bob (39) | 1× | 1.2 / 1.2 | 1.2 / 1.1 | 1.7 / 1.8 | 2.3 / 2.0 | 0 / 0 |
| Bob (39) | 4× | 8.1 / 8.1 | 8.1 / 7.5 | 11.2 / 11.2 | 14.4 / 13.2 | 0 / 0 |
| Roster (156) | 1× | 12.5 / 12.1 | 12.0 / 11.7 | 16.6 / 16.3 | 24.5 / 34.5 | 0 / 0 |
| Roster (156) | 4× | 87.3 / 86.1 | 88.3 / 85.3 | 113.1 / 111.7 | 141.8 / 150.8 | 32 / 32 |
| Start (39) | 1× | 8.4 / 8.7 | 5.3 / 5.6 | 19.4 / 18.7 | 24.8 / 27.6 | 0 / 0 |
| Start (39) | 4× | 60.6 / 57.6 | 36.6 / 40.4 | 144.6 / 119.5 | 171.8 / 157.7 | 5 / 5 |

With a 20 s deadline in place of 1000 s (one run each): first at 1×, a mean of 15.6, worst 35.8, none over; at 4×, a
mean of 104.5, median 107.0, worst 166.4, 25 of 39 over. Roster at 4×: a mean of 83.2, worst 143.9, 30 of 156 over.

### Results: the lazy search at 4× CPU throttle (Task 17d)

Run 2026-12-25 on Task 17d's change (uncommitted, on `a56b3be8`), Task 17c's probe rebuilt, headless Chrome, the 13
densest grid worlds (61 or 62 sites each), in milliseconds; two runs at each rate, given as run 1 / run 2. The cases
as in Task 17c; "second" is no longer cached (there is no cache): it is the same decision made again with the robot
written back to `'waiting'` at its start. "Sweep": a lone robot from the same three starts a world, told a deadline of
the job (8.49 s at the 88 BPM the page's audio store held, never powered on; Task 17c's note says 74) plus 0 to 1 of
the world's widest swim (1920 / `SWIM_SPEED` = 16 s) in twentieths, a fresh run each. Method and caveats in Task 17d's
Done note.

| Case (n) | Rate | Mean | Median | p90 | Worst | Over 100 ms |
|---|---|---|---|---|---|---|
| First (39) | 1× | 0.7 / 0.9 | 0.5 / 0.7 | 1.1 / 1.3 | 4.7 / 6.9 | 0 / 0 |
| First (39) | 4× | 4.2 / 4.4 | 3.2 / 3.5 | 7.6 / 8.0 | 10.5 / 9.5 | 0 / 0 |
| Second (39) | 1× | 0.5 / 0.6 | 0.4 / 0.4 | 1.0 / 1.3 | 1.7 / 1.8 | 0 / 0 |
| Second (39) | 4× | 3.3 / 3.9 | 2.3 / 2.9 | 6.9 / 7.6 | 8.4 / 10.9 | 0 / 0 |
| Bob (39) | 1× | 1.0 / 1.1 | 0.8 / 1.1 | 1.4 / 1.7 | 2.3 / 2.9 | 0 / 0 |
| Bob (39) | 4× | 6.3 / 6.8 | 5.8 / 6.4 | 9.8 / 9.5 | 10.7 / 11.7 | 0 / 0 |
| Roster (156) | 1× | 0.5 / 0.6 | 0.3 / 0.4 | 1.0 / 1.3 | 2.2 / 3.5 | 0 / 0 |
| Roster (156) | 4× | 3.1 / 3.4 | 2.0 / 2.3 | 7.2 / 6.9 | 13.5 / 11.7 | 0 / 0 |
| Start (39) | 1× | 8.1 / 9.4 | 5.5 / 5.9 | 16.3 / 19.1 | 23.0 / 26.2 | 0 / 0 |
| Start (39) | 4× | 35.7 / 39.2 | 35.3 / 37.2 | 43.2 / 47.8 | 45.9 / 67.9 | 0 / 0 |
| Sweep, all (819) | 1× | 0.8 / 1.0 | 0.5 / 0.6 | 1.5 / 1.7 | 8.9 / 9.0 | 0 / 0 |
| Sweep, all (819) | 4× | 5.7 / 6.1 | 3.9 / 4.1 | 9.6 / 9.7 | 62.8 / 68.0 | 0 / 0 |

The sweep at 4× by deadline (mean / worst, run 1; run 2's means within 10% of these). The outcomes were the same in both runs:

| Deadline: job + | 0 | 0.8 s | 1.6 s | 2.4 s | 3.2 s | 4.0 s | 4.8 s to 16 s |
|---|---|---|---|---|---|---|---|
| Mean / worst | 6.3 / 10.3 | 8.2 / 19.8 | 13.8 / 36.8 | 20.1 / 62.8 | 6.8 / 27.6 | 4.5 / 24.5 | 3.7 to 4.3 / at most 12.5 |
| Outcome (39) | 39 bob | 39 bob | 36 bob, 3 job | 17 bob, 22 job | 39 job | 39 job | 39 job each |

### Results: the slide out's cue tick at 4× CPU throttle (Task 24b)

Run 2026-12-25 at `3884d030` (`src/` as at `919f061a`), headless Chrome, the 13 densest grid worlds (61 or 62 sites
each), in milliseconds; two runs at each rate, given as run 1 / run 2.
- **A tick** is N `emergeOnBar` calls back to back, from three starts per world (39 ticks a cell).
- **Free:** every site ready, so each robot gets a ready site.
- **Held:** every site held, so each robot gets the nearest park.
- **Per robot** is the tick's mean over N.

Method and caveats in Task 24b's Done note.

| Case (n) | Rate | Mean | Median | p90 | Worst | Per robot | Over 100 ms |
|---|---|---|---|---|---|---|---|
| Free, N = 1 (39) | 1× | 0.2 / 0.3 | 0.2 / 0.2 | 0.4 / 0.4 | 0.7 / 0.8 | 0.2 / 0.3 | 0 / 0 |
| Free, N = 1 (39) | 4× | 1.3 / 1.3 | 1.1 / 1.1 | 2.1 / 2.2 | 2.3 / 2.7 | 1.3 / 1.3 | 0 / 0 |
| Free, N = 4 (39) | 1× | 0.9 / 0.9 | 0.7 / 0.7 | 1.4 / 1.4 | 1.7 / 2.5 | 0.2 / 0.2 | 0 / 0 |
| Free, N = 4 (39) | 4× | 3.9 / 4.6 | 3.6 / 4.4 | 5.2 / 6.6 | 6.7 / 7.6 | 1.0 / 1.2 | 0 / 0 |
| Free, N = 8 (39) | 1× | 1.5 / 1.6 | 1.4 / 1.4 | 2.3 / 2.3 | 4.4 / 4.1 | 0.2 / 0.2 | 0 / 0 |
| Free, N = 8 (39) | 4× | 8.2 / 8.3 | 7.9 / 7.6 | 11.4 / 12.1 | 20.6 / 19.6 | 1.0 / 1.0 | 0 / 0 |
| Free, N = 12 (39) | 1× | 2.3 / 2.3 | 2.1 / 2.2 | 3.3 / 3.5 | 5.2 / 4.3 | 0.2 / 0.2 | 0 / 0 |
| Free, N = 12 (39) | 4× | 13.4 / 13.8 | 12.5 / 13.8 | 19.5 / 18.8 | 24.9 / 20.8 | 1.1 / 1.2 | 0 / 0 |
| Held, N = 1 (39) | 1× | 0.1 / 0.1 | 0.1 / 0.1 | 0.2 / 0.2 | 0.3 / 0.3 | 0.1 / 0.1 | 0 / 0 |
| Held, N = 1 (39) | 4× | 0.5 / 0.6 | 0.5 / 0.6 | 1.0 / 1.0 | 1.4 / 2.0 | 0.5 / 0.6 | 0 / 0 |
| Held, N = 4 (39) | 1× | 0.5 / 0.5 | 0.5 / 0.5 | 0.7 / 0.7 | 1.2 / 0.9 | 0.1 / 0.1 | 0 / 0 |
| Held, N = 4 (39) | 4× | 2.7 / 2.8 | 2.8 / 2.7 | 3.7 / 4.2 | 4.6 / 4.9 | 0.7 / 0.7 | 0 / 0 |
| Held, N = 8 (39) | 1× | 1.7 / 1.8 | 1.4 / 1.3 | 3.2 / 3.3 | 7.2 / 7.6 | 0.2 / 0.2 | 0 / 0 |
| Held, N = 8 (39) | 4× | 9.6 / 9.3 | 7.6 / 7.7 | 19.1 / 17.0 | 37.0 / 35.6 | 1.2 / 1.2 | 0 / 0 |
| Held, N = 12 (39) | 1× | 4.7 / 4.8 | 4.4 / 4.0 | 9.6 / 9.6 | 13.8 / 14.2 | 0.4 / 0.4 | 0 / 0 |
| Held, N = 12 (39) | 4× | 25.2 / 25.1 | 22.2 / 23.6 | 50.9 / 48.9 | 69.0 / 69.1 | 2.1 / 2.1 | 0 / 0 |

### Results: the leave's other way at 4× CPU throttle (Task 24q)

Run 2026-12-26 on Task 24q's change (uncommitted, on `d64d71b0`), headless Chrome, in milliseconds; two runs at each
rate, given as run 1 / run 2.
- **The worlds.** The 13 densest grid worlds (61 or 62 sites each) and the 13 sparsest (17 or 18 sites each), by
  eligible sites.
- **A search.** One `findHideSpot` call from a work site's park, in each row, for every site, nothing taken. It is
  timed with the flag off and then on, back to back.
- **The robot.** One robot box (gem seed 20261004, octaves 2 to 4), at each row's scale.

Method and caveats in Task 24q's Done note.

| Case (n) | Rate | Mean | Median | p90 | Worst | Over 100 ms |
|---|---|---|---|---|---|---|
| Dense, flag off (1596) | 1× | 0.4 / 0.4 | 0.2 / 0.2 | 1.1 / 1.1 | 10.0 / 14.9 | 0 / 0 |
| Dense, flag off (1596) | 4× | 2.5 / 2.5 | 1.2 / 1.2 | 7.2 / 7.3 | 21.9 / 23.4 | 0 / 0 |
| Dense, flag on (1596) | 1× | 1.3 / 1.2 | 0.7 / 0.7 | 3.7 / 3.6 | 24.7 / 21.2 | 0 / 0 |
| Dense, flag on (1596) | 4× | 8.2 / 8.1 | 4.8 / 4.7 | 24.4 / 24.0 | 46.0 / 43.1 | 0 / 0 |
| Sparse, flag off (446) | 1× | 1.1 / 1.2 | 0.4 / 0.5 | 3.8 / 4.1 | 7.1 / 6.2 | 0 / 0 |
| Sparse, flag off (446) | 4× | 7.4 / 7.6 | 3.3 / 3.5 | 25.8 / 26.9 | 40.6 / 35.4 | 0 / 0 |
| Sparse, flag on (446) | 1× | 1.9 / 2.1 | 1.3 / 1.4 | 4.9 / 5.4 | 7.2 / 7.8 | 0 / 0 |
| Sparse, flag on (446) | 4× | 13.3 / 13.6 | 9.4 / 9.2 | 33.9 / 34.6 | 49.3 / 42.9 | 0 / 0 |

The worst search with the flag at 4× was 49.3 ms: the sparse world at (−40, 120), from site `scenery-8-5pxpvqlh`'s park
in the front row, cover won (16.1 ms with the flag off). At 4× the flag costs about 3.2 times the plain search on the
dense worlds and 1.8 times on the sparse ones, by total time. What the flag changed, run 1 at 1×:
- **Dense:** all 1596 searches took cover, and the flag moved 191 of them (12%) to the other way.
- **Sparse:** 311 of 446 took cover and 135 the edge; the flag moved 44 of the 311 (14%).

### Results: the swim off's search at its worst at 4× CPU throttle (Task 24u)

Run 2026-12-27 at `d8c19eca`, headless Chrome, in milliseconds; two runs at each rate, given as run 1 / run 2.
- **The worlds and the robot.** Task 24q's: the 13 densest grid worlds (61 or 62 sites each) and the 13 sparsest (17
  or 18), and its robot box (gem seed 20261004, octaves 2 to 4) at each row's scale.
- **Mid-leg.** In each row, one `findHideSpot` call from the midpoint between each site's park and the nearest park of
  another site in that row, nothing taken. It is timed with the flag off and then on, back to back.
- **A group leaving.** In each row, 12 parks in site order, one search after another, each cover spot taken for the
  next. A park is searched in both rows whatever its site's row, as Task 24q searched every park in both rows. The site
  list is cut into full blocks of 12 and the leftover sites dropped: five blocks in a dense world (60 of its 61 or 62
  sites), one in a sparse world (its first 12 sites). Each block runs once with the flag off and once with it on, since
  what is taken differs.

Method and caveats in Task 24u's Done note.

| Case (n) | Rate | Mean | Median | p90 | Worst | Over 100 ms |
|---|---|---|---|---|---|---|
| Mid-leg, dense, flag off (798) | 1× | 0.2 / 0.2 | 0.1 / 0.1 | 0.6 / 0.6 | 2.3 / 2.1 | 0 / 0 |
| Mid-leg, dense, flag off (798) | 4× | 1.1 / 1.1 | 0.6 / 0.6 | 3.1 / 3.3 | 9.6 / 10.4 | 0 / 0 |
| Mid-leg, dense, flag on (798) | 1× | 0.8 / 0.8 | 0.5 / 0.5 | 2.5 / 2.5 | 5.2 / 5.3 | 0 / 0 |
| Mid-leg, dense, flag on (798) | 4× | 4.0 / 4.0 | 2.4 / 2.5 | 12.6 / 12.8 | 22.4 / 21.0 | 0 / 0 |
| Mid-leg, sparse, flag off (223) | 1× | 1.0 / 1.0 | 0.4 / 0.4 | 3.5 / 3.6 | 5.1 / 5.5 | 0 / 0 |
| Mid-leg, sparse, flag off (223) | 4× | 4.7 / 4.8 | 2.0 / 2.0 | 16.0 / 15.9 | 22.5 / 22.7 | 0 / 0 |
| Mid-leg, sparse, flag on (223) | 1× | 1.9 / 1.9 | 1.1 / 1.1 | 4.7 / 4.6 | 10.2 / 7.9 | 0 / 0 |
| Mid-leg, sparse, flag on (223) | 4× | 8.6 / 8.9 | 5.4 / 5.5 | 20.8 / 21.7 | 29.7 / 30.0 | 0 / 0 |
| Group, dense, flag off (1560) | 1× | 0.6 / 0.6 | 0.3 / 0.3 | 1.5 / 1.5 | 4.7 / 4.1 | 0 / 0 |
| Group, dense, flag off (1560) | 4× | 3.0 / 3.1 | 1.4 / 1.4 | 8.0 / 8.0 | 20.8 / 27.1 | 0 / 0 |
| Group, dense, flag on (1560) | 1× | 1.4 / 1.4 | 0.9 / 0.9 | 3.5 / 3.5 | 6.6 / 6.8 | 0 / 0 |
| Group, dense, flag on (1560) | 4× | 7.2 / 7.3 | 4.8 / 4.9 | 17.8 / 18.0 | 41.7 / 37.6 | 0 / 0 |
| Group, sparse, flag off (312) | 1× | 1.8 / 1.8 | 0.9 / 0.8 | 4.3 / 4.2 | 6.7 / 5.9 | 0 / 0 |
| Group, sparse, flag off (312) | 4× | 8.2 / 8.5 | 4.1 / 4.2 | 19.3 / 20.0 | 22.2 / 23.0 | 0 / 0 |
| Group, sparse, flag on (312) | 1× | 2.6 / 2.6 | 2.6 / 2.7 | 5.1 / 5.0 | 6.5 / 6.7 | 0 / 0 |
| Group, sparse, flag on (312) | 4× | 12.1 / 12.2 | 12.7 / 13.1 | 23.0 / 22.9 | 25.7 / 26.9 | 0 / 0 |

**The worst search at 4× was 41.7 ms in run 1 (37.6 ms in run 2), the same search both times.** It was in the dense
world at (0, −40), front row, the third block (sites 25 to 36). It was the block's fourth search, from site
`factory-27-wxf7le6u`'s park, with the flag and 3 spots taken. Cover won; with the flag off the same search took
10.4 ms. Without the flag, the worst was 22.5 ms in run 1 (a sparse mid-leg that went to the edge) and 27.1 ms in run
2 (a dense group's twelfth search, 8 spots taken, the edge).

Both starts came out under Task 24q's worst (49.3 ms, from a park with nothing taken):
- **Mid-leg.** The midpoint between two nearby parks lies among the buildings, not in open water. All 798 dense
  mid-leg searches took cover, and the flag moved 63 of them (8%). Of the 223 sparse ones, 155 took cover and 68 the
  edge; the flag moved 35 of the 155 (23%). Run 1 at 1×.
- **A group.** A taken spot pushes the nearest cover out, but the search has a bound: the edge's
  (`edge.distance / EDGE_PREFERENCE`, twice the run to the nearer edge). When cover is pushed past that bound, the
  search goes to the edge. Without the flag the walk stops at the bound. With the flag it can go on to
  `LEAVE_OTHER_WAY_REACH` (2) times it, looking for the other way. Either way the world caps it. Task 24q's worst
  start (`scenery-8-5pxpvqlh`'s park, front row, the sparse world at (−40, 120)) took the edge here with one spot
  taken: 22.2 ms with the flag, against 49.3 ms with nothing taken in Task 24q. More spots taken send more searches to
  the edge: run 1 at 1×, flag off, 220 of 1560 dense searches and 157 of 312 sparse ones.
- **By place in the group** (4×, run 1, flag on, mean / worst). In a sparse world the mean climbs from 4.3 ms for the
  first search to 18.0 ms for the twelfth, and no place is worse than 25.7 ms. In a dense world it stays between 5.5
  and 8.3 ms. The 41.7 ms search stands alone: no other dense group search with the flag passed 25.8 ms in run 1.

**Open water (Crawford's ruling, 2026-12-27: "time open water too").** Run 2026-12-27 at `e4d6b547`, the same worlds,
robot, server, browser and throttle, two runs at each rate.
- **The starts.** In each row, a grid 60 units apart over the bounding box of that row's parks. The box holds every
  stop on a leg between parks, and open water no leg crosses, which errs on the dear side.
  - It does not hold every stop. A robot called back on its swim off or slide (`giveUpHome` → `standStill`) stops on
    a leg to or from a cover spot or the world's edge, and that can be outside the box.
  - Read from the code, not timed, such a stop is no dearer. Outside the box in x, it is nearer an edge, and the
    search's bound is twice the horizontal run to the nearer edge (`nearestEdge`). Outside it in y, it is on a leg to
    or from cover, so cover is near.
  - A dense world has 145 to 174 front starts and 261 to 319 back ones; a sparse world has 84 to 145 and 54 to 150.
- **Nothing taken.** Each start searched with nothing taken.
- **11 held.** Each start searched again with 11 spots taken, as a whole roster's last robot finds them: the first 11
  parks in site order searched in turn, untimed, each cover spot held (up to 11; fewer where a park went to the edge).
  Those searches ran with the flag off, and the same held set is used for both timed passes. In the app each robot
  holds what its own draw found, so the flag-on rows only approximate that.
- Each start is timed with the flag off and then on, back to back.

| Case (n) | Rate | Mean | Median | p90 | Worst | Over 50 ms | Over 100 ms |
|---|---|---|---|---|---|---|---|
| Nothing taken, dense, flag off (5887) | 1× | 0.4 / 0.4 | 0.3 / 0.3 | 1.1 / 1.1 | 2.9 / 2.6 | 0 / 0 | 0 / 0 |
| Nothing taken, dense, flag off (5887) | 4× | 2.2 / 2.2 | 1.5 / 1.5 | 5.4 / 5.4 | 9.8 / 13.7 | 0 / 0 | 0 / 0 |
| Nothing taken, dense, flag on (5887) | 1× | 1.7 / 1.7 | 1.2 / 1.2 | 3.9 / 3.9 | 9.0 / 8.6 | 0 / 0 | 0 / 0 |
| Nothing taken, dense, flag on (5887) | 4× | 8.1 / 8.1 | 5.8 / 5.7 | 18.6 / 18.6 | 32.1 / 45.8 | 0 / 0 | 0 / 0 |
| Nothing taken, sparse, flag off (2668) | 1× | 1.0 / 1.0 | 0.5 / 0.5 | 3.0 / 3.0 | 5.4 / 5.3 | 0 / 0 | 0 / 0 |
| Nothing taken, sparse, flag off (2668) | 4× | 5.2 / 5.2 | 2.7 / 2.7 | 15.1 / 14.9 | 22.7 / 23.0 | 0 / 0 | 0 / 0 |
| Nothing taken, sparse, flag on (2668) | 1× | 2.1 / 2.1 | 1.8 / 1.7 | 4.2 / 4.1 | 7.0 / 7.9 | 0 / 0 | 0 / 0 |
| Nothing taken, sparse, flag on (2668) | 4× | 10.3 / 10.1 | 8.9 / 8.5 | 20.3 / 19.9 | 35.8 / 51.8 | 0 / 1 | 0 / 0 |
| 11 held, dense, flag off (5887) | 1× | 1.3 / 1.3 | 0.9 / 0.9 | 3.1 / 3.1 | 7.5 / 5.4 | 0 / 0 | 0 / 0 |
| 11 held, dense, flag off (5887) | 4× | 6.5 / 6.5 | 4.7 / 4.7 | 15.6 / 15.8 | 28.7 / 39.5 | 0 / 0 | 0 / 0 |
| 11 held, dense, flag on (5887) | 1× | 2.7 / 2.7 | 2.8 / 2.8 | 4.8 / 4.7 | 8.9 / 8.3 | 0 / 0 | 0 / 0 |
| 11 held, dense, flag on (5887) | 4× | 13.4 / 13.4 | 13.8 / 13.8 | 23.1 / 23.0 | 41.9 / 36.4 | 0 / 0 | 0 / 0 |
| 11 held, sparse, flag off (2668) | 1× | 2.3 / 2.3 | 2.4 / 2.4 | 3.8 / 3.8 | 7.7 / 5.8 | 0 / 0 | 0 / 0 |
| 11 held, sparse, flag off (2668) | 4× | 11.4 / 11.3 | 12.3 / 12.0 | 19.0 / 18.8 | 25.5 / 24.6 | 0 / 0 | 0 / 0 |
| 11 held, sparse, flag on (2668) | 1× | 3.0 / 3.0 | 3.1 / 3.1 | 4.6 / 4.6 | 8.6 / 6.7 | 0 / 0 | 0 / 0 |
| 11 held, sparse, flag on (2668) | 4× | 14.8 / 14.5 | 15.5 / 15.1 | 22.8 / 22.1 | 33.1 / 27.1 | 0 / 0 | 0 / 0 |

**No open-water search passed 100 ms at 4× in either run.** The worst was 51.8 ms in run 2, the only one over 50 ms:
- It was in the sparse world at (160, −200), back row, from (260, 291), nothing taken, with the flag. Cover was 698
  units away, and the same search took 6.0 ms without the flag.
- Run 1 timed the same search at 28.1 ms. The search does the same work in every run, so the gap is the machine.
- Run 1's worst was 41.9 ms: the dense world at (−40, −80), front row, from (740, 630), 11 held, with the flag, going
  to the edge 922 units off (14.1 ms without the flag). Run 2 timed it at 16.5 ms.

What open water changes, run 1 at 1×:
- **Cover or the edge.** The counts are the same with the flag off and on, since the choice rests on the nearest
  cover either way.
- **Nothing taken.** Most starts still found cover: dense 5661 of 5887, sparse 1931 of 2668. The median run to cover
  was 306 units dense and 340 sparse with the flag off, and 322 and 369 with it on. The longest was 1396, with the
  flag. That is past the world cap's 1,080 because the rings are square: a ring's corner is farther than its side.
- **11 held.** The held spots send many more starts to the edge: 2044 of 5887 dense and 2104 of 2668 sparse. The
  median run to cover grew to 480 dense and 594 sparse with the flag off, and 500 and 639 with it on.
- **The cost.** With the flag at 4×, run 1, the means run 8.1 to 14.8 ms, against 4.0 to 12.1 ms for Task 24u's two
  starts (run 2: 8.1 to 14.5, against 4.0 to 12.2).
  Run 1's worst (41.9 ms) is about Task 24u's (41.7 ms). Run 2's 51.8 ms is past Task 24q's 49.3 ms, the first search
  in this work to pass it; run 1 timed that search at 28.1 ms.

### Results: the sim (Task 27)

Run 2026-12-27 on `feature/robots-out-of-sight-cleanup`, `src/` at 238f68f2 (Task 26) with only the harness added.
`npm run sketch:out-of-sight`, the table "The loop sim on the song step: the leaves (121 placed worlds, 10 minutes,
20, 110, 200 BPM)" from `formatOutOfSightReport`, copied from `scripts/sketch/out/out-of-sight.md`. The seconds are
the sim's, with no audio lookahead. The shipped site cooldown, as in the baseline:

| BPM | In view after silence, s (median, p90, longest) | In view at next song | Called back mid-leave | Missed cues | Edge share | Most on one spot |
|---|---|---|---|---|---|---|
| 20 | 8.3, 13.3, 21.3 | 0 | 12 | 0 | 15.8 % (111 of 703) | 1 |
| 110 | 7.4, 12.1, 18.3 | 1040 | 927 | 0 | 13.7 % (327 of 2394) | 2 |
| 200 | 6.1, 10.0, 17.3 | 758 | 660 | 0 | 13.8 % (303 of 2202) | 2 |

A world's cover (`rowCovers`, both rows) took 0.008 to 0.009 s to build, median of the 121; the longest was 0.030 to
0.032 s (two runs, one per sketch project).

Beside Task 1's baseline (the door model, `main` at de4ee2bf), per tempo:

| BPM | Baseline: member exits, late, door wait (median, p90, longest) | Now: leaves, in view after silence (median, p90, longest) |
|---|---|---|
| 20 | 548, 0 late, 16.8 s, 21.1 s, 23.2 s | 703, 8.3 s, 13.3 s, 21.3 s |
| 110 | 2250, 0 late, 17.7 s, 21.2 s, 23.5 s | 2394, 7.4 s, 12.1 s, 18.3 s |
| 200 | 1965, 0 late, 18.8 s, 21.4 s, 23.5 s | 2202, 6.1 s, 10.0 s, 17.3 s |

The two columns count different things: the baseline's door wait was a member's time at the door before its exit; now
a robot leaves after its music, and the seconds are from its silence to hidden. Late members are zero by construction
(spec §1.13), so the baseline is history, not the bar (Gate 2 as amended).

### Results: the sim with the band spot (Task 27q)

Run 2026-12-28 on `feature/robots-out-of-sight-cleanup`, the same `npm run sketch:out-of-sight` table. Two runs, so the
band spot's share shows apart from the stop-off's (Phase 8d, which also came after Gate 2): **stop-off only** is
`src/` at 4bb4cfe1 (Task 27p: the loop has the band spot, the sim does not yet); **band spot** adds Task 27q's sim.
Gate 2's rows (238f68f2) are repeated for reference. No constant was changed.

| BPM | Run | In view after silence, s (median, p90, longest) | In view at next song | Called back mid-leave | Missed cues | Edge share | Most on one spot |
|---|---|---|---|---|---|---|---|
| 20 | Gate 2 | 8.3, 13.3, 21.3 | 0 | 12 | 0 | 15.8 % (111 of 703) | 1 |
| 20 | stop-off only | 8.3, 13.2, 19.6 | 0 | 7 | 0 | 15.1 % (107 of 710) | 1 |
| 20 | band spot | 8.9, 15.6, 28.2 | 1 | 9 | 0 | 13.8 % (96 of 695) | 1 |
| 110 | Gate 2 | 7.4, 12.1, 18.3 | 1040 | 927 | 0 | 13.7 % (327 of 2394) | 2 |
| 110 | stop-off only | 7.2, 11.6, 19.8 | 1010 | 920 | 0 | 12.4 % (298 of 2397) | 2 |
| 110 | band spot | 7.6, 13.4, 26.3 | 1036 | 919 | 0 | 12.2 % (292 of 2391) | 2 |
| 200 | Gate 2 | 6.1, 10.0, 17.3 | 758 | 660 | 0 | 13.8 % (303 of 2202) | 2 |
| 200 | stop-off only | 6.1, 10.3, 16.6 | 725 | 660 | 0 | 12.1 % (268 of 2209) | 2 |
| 200 | band spot | 6.5, 12.1, 24.4 | 754 | 665 | 0 | 12.5 % (274 of 2198) | 2 |

Against stop-off only, the band spot adds 0.4 to 0.6 s to the median, 1.8 to 2.4 s to the p90 and 6.5 to 8.6 s to
the longest (a robot crossing the world to the far side's band, as spec §1.17's cost said), and 1, 26 and 29 more
robots in view at the next song at 20, 110 and 200 BPM. Only the edge's leaves (about one in eight) change; the rest
moves only through the run's draws. Both runs ended with the known `onTaskUpdate` worker timeout (backlog 66), the
harness's two tests passed.

### Results: the sim with the stop-off near the job (Task 33d)

Run 2026-12-29 on `feature/robots-out-of-sight-cleanup` with Task 33d's change, the same `npm run sketch:out-of-sight`
table (one run; its two tests passed). Task 27q's band spot rows repeated for reference. No other constant was changed.

| BPM | Run | In view after silence, s (median, p90, longest) | In view at next song | Called back mid-leave | Missed cues | Edge share | Most on one spot |
|---|---|---|---|---|---|---|---|
| 20 | band spot (Task 27q) | 8.9, 15.6, 28.2 | 1 | 9 | 0 | 13.8 % (96 of 695) | 1 |
| 20 | stop-off near the job | 8.8, 15.5, 26.9 | 0 | 16 | 0 | 14.7 % (102 of 694) | 1 |
| 110 | band spot | 7.6, 13.4, 26.3 | 1036 | 919 | 0 | 12.2 % (292 of 2391) | 2 |
| 110 | stop-off near the job | 7.7, 13.7, 26.1 | 1035 | 927 | 0 | 12.4 % (294 of 2380) | 1 |
| 200 | band spot | 6.5, 12.1, 24.4 | 754 | 665 | 0 | 12.5 % (274 of 2198) | 2 |
| 200 | stop-off near the job | 6.5, 12.4, 23.9 | 777 | 676 | 0 | 12.2 % (267 of 2183) | 1 |

The leaves barely move (medians within 0.1 s, the longest within 1.3 s): the stop-off is on the way out, not the way
home, so it reaches these numbers only through where robots stand when the music sends them home. A world's cover
took 0.011 s to build (median), the longest 0.036 to 0.040 s.
