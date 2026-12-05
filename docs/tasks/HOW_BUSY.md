# Implementation Plan: How Busy — a song's intensity map sets who is out and how developed they play

Source spec: [docs/specs/HOW_BUSY.md](../specs/HOW_BUSY.md) (written 2026-12-04, awaiting Crawford's approval).
Source intent: [docs/intent/how-busy.md](../intent/how-busy.md). Roadmap
[100](../todo/roadmap.md#100-how-busy-a-songs-intensity-map-sets-who-is-out-and-how-developed-they-play); Stage 3 of
[plan.md](../todo/plan.md); step 3 of [songs and sections](../ideas/songs-and-sections.md#scope-in-order).

**Status:** plan written 2026-12-04 on the spec's defaults, then **revised the same day to Crawford's answers to its
§7.4** ("1) A 2) A 3) B 4) A 5) B 6) A 7) B, how's 25? 8) A"). Five are the defaults (Q1 one branch, Q2 join
ratings, Q4 the fade as written, Q6 all thirteen theme rows, Q8 three CLAUDE.md reference lines). Three are not:
**Q3** the level behind is his Volume at three quarters (Tasks 28 and 29), **Q5** the group in front is admitted
first on a low Robot Load (new Tasks 18b and 30b), **Q7** "as written" is a fullness of 25, not 50 (Tasks 18, 20 and
24). §7.1's ten were put to him in plain terms and none was struck; §7.3's numbers stand as first cuts for Gate A.
Every code claim was read on `docs/how-busy-intent` (on `main` at d8a9940b) the same day.

**Built:** Phases 1 to 7 on `feature/how-busy`. Phases 1 to 5 on 2026-12-04: Tasks 1 to 21 with 18b,
and 23 to 30 with 30b. Phase 6 on 2026-12-05: Tasks 31 to 40. Tasks 22 and 41 recorded on 2026-12-05: Gates A and B
moved nothing. Phase 7, the docs, on 2026-12-05: Tasks 42 to 45, then Checkpoint Complete. `feature/how-busy` merged
as PR #679 (2026-12-05), and Task 46 archived roadmap 100 the same day.
- Checkpoint A's checks ran clean.
- Checkpoint B's ran too, but the full suite exits 1 on backlog 66's worker timeout with no test failing (see the
  checkpoint).
- Checkpoint C's checks ran clean. Its Look is left for Crawford, because it cannot be seen on Kryndara (see the
  checkpoint).
- Checkpoint D's checks ran clean on the second full run (see the checkpoint).
- The busy run is in Results under "Gate A", and every §5.5 number is MET.
- Checkpoint E's checks ran clean on the first full run, and the headless look on Kryndara met its three points (see
  the checkpoint).
- Checkpoint F's checks ran clean on the second full run (see the checkpoint). Task 40's cost, busy run, looks and
  listen links are in Results under "Task 40".

Phases 5 and 6 were built at his word before Gate A. On 2026-12-05, after Phase 6, his word on Gate A, Checkpoint
E's review and Gate B was **"all sounds good"**: nothing moved (Results, "Gate A decisions" and "Gate B"). The
five-axis review followed on 2026-12-05. He answered its one question A, "keep it", and asked for its test and its
three nits: four commits, recorded in Results under "The five-axis review". **Merged as PR #679; Task 46 archived
roadmap 100.** The items below were his to look at, each under its task's "As built" or its
checkpoint, and none moved. The spec's §8.5 gathers them.
- From Phase 1:
  - Anchor's column names two song keys, not three (Task 2).
  - "Within 2 of the song map" holds for 99.9 % of songs, not all: it fails where a point is held at 0 or 100
    (Task 4).
  - A small section that closes a song ends on the song map's last point (Task 4).
- From Phase 2:
  - Task 8's RED was proved after its code, by stashing the source.
  - `fadeBarsFor` is exported, because the fade's cap at half the spell never binds with the first cuts (Task 9).
  - Freelancer groups are rolled `own` too, so Tasks 20 and 31 count and mark `own` on companies alone (Task 9).
- From Phase 3:
  - Kryndara at 60 BPM starts with every robot out: its intro has all three groups out (Task 13).
  - Task 14's cases all passed on their first run, so each is proven by a hand-run mutant.
  - At 20 and 25 BPM, far more robots land a bar late on a song's first bar after a one-bar gap (Task 16's harness
    row).
  - No spell partway on any grid world at 66 to 79 or 159 BPM, so Kryndara at 66 BPM never shows the count rise; the
    Look is pointed at (4, 18) at 80 BPM (Checkpoint C). Kryndara's own tempo is 89 BPM, not 66, and it lays none
    there either (Task 40).
- From Phase 4 (Results, "Gate A", under "Worth his eye"):
  - Joins partway are rare: none in a song at the median, at most 4 at 25 BPM.
  - A join's fall in points before the fade spreads it.
  - Back-to-verse peaks on its outro in 65 of 141 songs.
  - Four themes (float, trench, floe, openWater) have one to three songs never at as written.
  - The full suite's first run timed out 7 tests (backlog 66). They pass alone, and the second run is clean.
- From Phase 5:
  - Task 25's thirteenth case (200 BPM) came after its code; its mutant proves it.
  - Task 29's `writeBusLifts` skips a robot with a station fade, a guard the plan did not name, so a fade in's
    first write cannot cut the station's ramp.
  - Task 30's cases all passed on their first run, so each is proven by a hand-run mutant.
  - Around a bar line the engine's seats and `useIsChair`'s can differ for a moment, as the seats always could
    (Task 27).
  - On the look, Kryndara's company 1 never got busier: its attack moved slow while it played, and the floor that
    gives held its bar as written (Checkpoint E).
  - The look on Kryndara had 2,742 underruns in three minutes, headless and not measured against `main`
    (Checkpoint E).
- From Phase 6:
  - The seats line now reads `ownIds`, as the engine does. Since Task 27 it had seated a company on its own melodies
    (Task 31, beyond the plan).
  - One more case went than Task 33 named: Task 23's parity check against the walk.
  - At 1440 px Max Intensity now fills its row alone; an empty cell would keep it at half width. At 390 px the row
    and its panel are shorter by the radio's height (Task 34; its "row holds its size" box is left unticked).
  - `docs/reference/ROBOT_DATA_GRID.md` still has a Journey row, and no task names the file (Task 36).
  - The lore label "Drift Reach" still suggests the journey (Task 39).
  - In Results under "Task 40":
    - after a leave partway, the groups left rise about 10 points on one bar, with no fade;
    - the borrower's risk showed after a drag, on a four-chord outro;
    - a link cannot carry a deleted company, so the fourth listen is by hand or by an emptied-companies link;
    - a tempo set before Power on does not reach the opener's first section, which was laid when the world was
      built.

## Overview

One branch, `feature/how-busy`, from `main` once the intent, the spec and this plan are on it (Q1). Forty-eight
tasks in seven phases: 1 to 46, and 18b and 30b, added for Q5's answer and lettered so the others keep their
numbers. Two phases end in a stop for Crawford.

1. **The bands and the maps** (Tasks 1 to 5): the three band keys, Classic's and the thirteen themes', then
   `songMap.ts`: the song map, the section maps, the rating on a bar. Pure. Nothing calls them.
2. **The groups, pure** (Tasks 6 to 11): a song's place and its groups, then `sectionGroups.ts`: the table as
   arithmetic, a section's spells, the two rolls of a spell, who is out on a bar, a robot's part. Nothing calls them.
3. **The laid section and the lifecycle** (Tasks 12 to 16): `layOut` lays the map, the take and the groups; the step
   and the start write a robot's two moves from spells; the sims' rows; `cast` deleted. From Task 13 the live world
   has groups behind coming out, each still on its journey's walk.
4. **The numbers** (Tasks 17 to 21, with 18b): the worlds sweep, fullness as a position, the admission's new rank
   as a pure function, the busy run's tallies and its harness. Then **Gate A: the numbers** (stop), and Task 22
   pins his picks.
5. **Fullness in the engine** (Tasks 23 to 30, with 30b): the registry reads a robot's part, `stepNotes` reads the
   measure's laid section, the seats leave out a company on its own melodies, the level behind and the fade in on
   the bus, the Audio Load budget told who is in front. The live world plays by fullness from Task 25.
6. **The overlay, Journey's removal and the runs** (Tasks 31 to 40): the `?debug` busy line, the walk and the
   Journey setting taken out, the cost run and the browser runs. Then **Gate B: the listen** (stop), and Task 41
   pins what he moved.
7. **The docs** (Tasks 42 to 46): eight docs, the theme sheets, CLAUDE.md's three lines, the spec's "As built", and
   the archive after the merge.

Three places stop for Crawford: **Gate A** after Task 21, **Gate B** after Task 40, and the merge (his PR).

## Architecture Decisions

Where a decision departs from the spec's §2 or §4 (whose names are "provisional; the plan pins them"), it says so.

- **One branch (Q1, his answer).** The Journey control only stops meaning something once fullness exists, so its
  removal is Phase 6 of the same branch and nothing merges before Gate B.
- **"As written" is one constant,** `FULLNESS_AS_WRITTEN` (25) in `constants/index.ts`, marked his (Q7: "how's
  25?"). `positionAtFullness` and `levelAtFullness` are the only readers; the table's arithmetic (`groupFullness`)
  does not know it. Moving it again is one number and Task 18's pins.
- **The group in front is a rank in the admission (Q5, his answer; spec A22).** `reconcileSounding`'s
  `AdmissionRanks` gains an optional `frontIds`, ranked under a Highlight and over everyone else: a robot in it
  takes a free slot, else the slot of the newest robot of the lowest rank, which stands by as one a Solo puts out
  does today. Absent or empty, the order is today's, so Task 18b lands with no caller changed. `frontIds(section)`
  in `sectionGroups.ts` gives the playing section's group in front, and `audioBudgetSystem.ts` hands it in and adds
  it to its signature, so a section's first bar reconciles even when no robot docks (Task 30b). The budget's caps,
  its tiers and its polyphony ceiling are untouched.
- **Three pure modules in one direction: `songForm.ts` → `sectionGroups.ts` → `songMap.ts`.** The spec's signatures
  have `songMap.ts` and `sectionGroups.ts` read a song by `songIndex`, which needs `songOf` and `castGroups` from
  `songForm.ts`, while `songForm.ts`'s `layOut` needs both modules: an import cycle. So the two new modules take
  what they need as data and `songForm.ts` assembles:
  - `songMap.ts`: `songMapOf(worldKey, place, bands)`, `sectionMapsOf(worldKey, place, sections, bands)` (every
    section's map of one song at once, since A3's centring is over the whole song; `sections` is each section's
    type and chords), `sectionDraws(worldKey, place, index)` and `ratingAt(section, measure)`.
  - `sectionGroups.ts`: `groupFullness`, `barsFor`, `typeRollOf`, `layGroups`, `groupsOutOn`, `outOn`,
    `borrowGroups`, `partsAt`, `ownIds`. It is handed the song's groups as lists of ids.
  - `songForm.ts` gains `songPlace` and `songGroups` (the spec had `songGroups` in `sectionGroups.ts`; it reads
    `castGroups`, so it lives beside it) and `layOut` calls the rest.
- **A song's place is a number.** `songPlace(worldKey, songIndex)`: 0 for the opener, 1 + the slot for songs 1 and
  on (`1 + (songIndex − 1) % slots`). The streams are named from it (`opener`, `slot:${place − 1}`), so a song keeps
  its map, its type rolls and its groups' paths when it comes round again (A2).
- **The band types.** `SongDirection` (`'climb' | 'level' | 'fall'`) in `types/song.ts`; `SongBands`, `SONG_PICK_KEYS`
  (`'song.direction'`) and `SONG_RANGE_KEYS` (`'song.low'`, `'song.high'`) in `bandKeys.ts`, with `BandFor` giving
  the pick `PickBand<SongDirection>`; `songBandsOf(table)` in `resolveBands.ts`; `currentSongBands()` in
  `loadingContext.ts`. The spec had `SongBands` in `songMap.ts`; `bandKeys.ts` is where the band kinds live.
- **`SongEnv.bands` is optional, and absent reads as Classic's.** The loading context itself is Classic until a
  world installs its theme, so the default means the same thing. `chordRowAt` and every test that reads only bars
  and chords pass none. The three live callers that lay a section a robot or a note reads (the lifecycle's tick, the
  engine's read, the start) each hand `currentSongBands()` in, and each has a RED case under a theme (Tasks 12 and
  25). The pure modules never read the loading context.
- **The themes' columns come before Gate A,** not after Journey's removal as spec §6's rough order has it. The busy
  run is "under Classic and then each theme" (§5.3) and Q6's default judges the themes by the run's numbers, so the
  thirteen rows are Task 2. His answer to Q6 is the whole table, so Task 2 stands.
- **`cast` gives way to `groups` by expand and contract.** Task 12 adds `map`, `take` and `groups` to a laid
  section and keeps `cast` as it is today (the group in front's robots), so the lifecycle is unchanged in that
  commit. Tasks 13 to 15 move the step, the start and the sims to spells. Task 16 moves the last two readers (the
  `?debug` song line and the song-run harness) and deletes the field. The suite is green at each.
- **The step and the start move to spells in one task (Task 13).** `runEnd` and `entranceOf` are shared by
  `writeSongMoves` and `generateSongStart`, and `spawnSystem.songStart.test.ts` holds the start's moves to the
  step's, so neither can move alone.
- **A borrower takes its neighbour's groups, re-derived on its own first bar.** A small section or an outro lays
  nothing of its own (A8). `layOut` works its neighbour's groups out at the tempo and the companies now (the
  recursion `castOf` has today, and the "read fresh" Crawford chose for the song form's borrowers), takes the groups
  out on the neighbour's edge bar (`groupsOutOn`), and gives each its whole length with the neighbour's order,
  weights, take and `own`, and no fade (`borrowGroups`). With a steady tempo and no company edit it is exactly who
  was out. The spec does not say where a borrower's weights and take come from; the neighbour's keep every group's
  fullness continuous across the bar line.
- **A run of small sections is one line.** `back-to-verse` has a chorus outro followed by a verse intro. Spec §1.4
  runs each small section's map from the section before it to the section after it, which is circular for two in a
  row. So a run of small sections shares one line, from the last point of the drawn section before the run to the
  first point of the drawn section after it, each taking its share by chords. A spec gap, filled here (Open
  Question 9).
- **Seconds to bars is one function,** `barsFor(seconds, bpm)` in `sectionGroups.ts`: rounded up, as
  `recallLeadBars` rounds. `robotSystems.ts` cannot be imported there (the import cycle `songForm.ts`'s comment
  names), so Task 8 tests that `barsFor(SPELL_EDGE_SECONDS, bpm)` equals `recallLeadBars(bpm)` at every whole tempo
  from 20 to 200. A fade's bars are the one exception: `JOIN_FADE_SECONDS` rounded to the nearest bar, at least one,
  at most half the spell (the spec's example prints `fade 1/3` at 100 BPM).
- **Crawford's numbers are constants too.** `RATING_BRACKETS` (33, 50, 66, 75), `ALLOWANCE_AT_66` (0.5),
  `ALLOWANCE_AT_75` (0.75) and `GROUP_WEIGHT_MAX` (2) in `constants/index.ts`, marked his. Changing one is "ask
  first" (spec §3).
- **"No step at 50, 66 or 75" is under 4 points.** Spec §5.1 says "a few". Worked through the table at a take of 1
  and the most uneven weights, a rating one higher moves a group by 3.4 points at most, so the test's bound is 4.
- **A group's path in a song.** `developMelody`'s variation keeps its shape. `groupPath(worldKey, companyId, place)`
  gives `{ key: '${worldKey}:${companyId ?? 'fleet'}', trip: place }`, read from the robot's company as the store
  has it. The kept-bar key carries the position, the path and the options, as today's carries the trip.
- **What is left of `robotJourney`** is `developmentOptionsOf(robot, bpmTop)` in `melodyDevelopment.ts`: the floor,
  the seed, the octave range and Max Intensity. `worldKeyOf` moves to `src/utils/worldKey.ts`, which the engine,
  the systems and the overlay can all import (as they import `utils/robotAudibility.ts`).
- **The measure's read in the engine.** `seatsForMeasure` becomes `readsForMeasure`: for each of the last two
  measures read, the seats, the parts and the song's place (`MeasureRead`). `sectionOn(measure, world)` gives the
  laid section: the locale's own while the measure is inside it, else `stepSong` at the engine's tempo with the
  roster and `currentSongBands()`, so a measure one ahead of the lifecycle's tick is laid as the tick will lay it.
  With no song there are no parts and every robot plays as written (A14).
- **`entriesForStep` gains the parts and the place** and loses nothing: `entriesForStep(robotOf, worldKey, bpmTop,
  at, palette, seats, parts, place)`. Task 24 changes the signature and `stepNotes` passes an empty map, so between
  Tasks 24 and 25 the branch plays every melody as written. The registry still reads no store.
- **Own melodies are a fact of the laid section, not of the bar.** A group's `own` holds for its whole spell and
  it has one spell a section, so `ownIds(section)` needs no measure. The engine and `useIsChair` both read
  `seatsAt(roster, ownIds(section))`.
- **The fade is written step by step, not as one ramp a bar.** Spec §1.10 ramps the bus across each bar from the
  bar line. Every other bus write (a Volume edit, a Volume swell, Highlight, a rebuilt voice) goes through
  `busGainTarget` and would cut a bar-long ramp short. So `takeGroupLevels(at, parts)` runs each step and keeps a
  robot's level by id in `busLifts.ts` as two numbers: its **volume** (`BEHIND_VOLUME` if its group is behind, else
  1) and its **share** (the fade's, at the step's end: `start + (end − start) × step ÷ 16`). `busGainTarget` reads
  both (`groupLevelOf`): the volume multiplies the Volume position before the taper (Q3: the slider at three
  quarters), the share multiplies the gain. The moved buses are written with the lifts' one-tick ramp, so the fade
  is sixteen short ramps a bar. It is still read from the laid
  section, the measure and the step and nothing else, and the spec's mutant (the fade read from the clock) still
  fails. A fade's first write lands as a point at the tick's time, as a first floor lift does, so the bus is at the
  fade's floor before the first note.
- **Outside its spell a robot's fade share is 1.** A14 reads the nearer end of the spell for fullness. For the fade
  that would hold a robot at 0 before its spell, and a robot soloed in its station would be silent. So the fade's
  share applies on the fade's own bars only.
- **A fading group's weight counts by its share at the bar's end** (A12): on bar k of N it weighs k ÷ N of its
  weight, and its full weight from the fade's last bar.
- **The busy run's tallies are a module of their own,** `src/systems/busyRun.ts` with its test file, not more rows
  in `lifecycleSim.ts` (988 lines today). The harness is `scripts/sketch/howBusy.harness.ts`, `npm run sketch:busy`,
  a plain command as `sketch:songs` is. The cost timing is a second `it` in it, run after the registry is wired
  (Task 40).
- **Journey comes out in the order the world tune did:** the walk first (nothing reads it after Task 24), then the
  control, the company option, the link, the save, and last the field with the store's branch and spawn's writes.
  The save stops diffing `journey` (Task 37) before spawn and the baseline stop writing it (Task 38), so an
  untouched world diffs to `{}` at every commit.
- **A pin moves in the commit that moves it,** named old to new: `resolveBands.test.ts`'s 84 bands and each theme's
  sheet keys (Tasks 1, 2), the laid-section fixtures (Task 12), the moves table and the sims' rows (Tasks 13 to 15).
- **A task's named tests are not its blast radius.** Tasks 24, 25 and 29 change `melodyRegistry.ts` and
  `AudioEngine.ts`, which other tests mock with a fixed method list; Task 34 changes `CompositionSections`, which
  `RobotScreen.test.tsx` mocks. Each runs every test file that mocks the module before it commits.
- **Names, pinned:** `SongDirection`, `LaidGroup` in `types/song.ts`; `SongBands`, `SONG_PICK_KEYS`,
  `SONG_RANGE_KEYS` in `bandKeys.ts`; `songBandsOf`, `currentSongBands`; `MAP_ROWS`, `MapRow` in `songTables.ts`;
  `placeName`, `songMapOf`, `MapSection`, `sectionMapsOf`, `sectionDraws`, `ratingAt` in `songMap.ts`; `songPlace`,
  `songGroups` in `songForm.ts`; `groupFullness`, `barsFor`, `TypeRoll`, `typeRollOf`, `layGroups`, `groupsOutOn`,
  `outOn`, `borrowGroups`, `Part`, `partsAt`, `ownIds`, `frontIds` in `sectionGroups.ts`; `spellOf` in
  `songForm.ts`; `positionAtFullness`, `levelAtFullness`, `developmentOptionsOf`, `groupPath` in
  `melodyDevelopment.ts`; `MeasureRead`, `readsForMeasure`, `sectionOn` in `AudioEngine.ts`; `takeGroupLevels`,
  `groupLevelOf`, `dropGroupLevels` in `busLifts.ts`; `BEHIND_VOLUME` in `headroom.ts`; `AdmissionRanks.frontIds`
  in `audioBudget.ts`; `tallyBusyRun`, `formatBusyReport` in `busyRun.ts`; `FULLNESS_AS_WRITTEN` and the first-cut
  constants of spec §7.3 under the names it gives.

## Dependency Graph

```
PHASE 1  the bands and the maps
Task 1 (band keys, Classic's, SongBands)
        │
Task 2 (the thirteen themes' columns)        Task 3 (songMapOf — needs 1)
                                                     │
                                             Task 4 (sectionMapsOf, MAP_ROWS)
                                                     │
                                             Task 5 (ratingAt)
  Checkpoint A

PHASE 2  the groups, pure
Task 6 (songPlace, songGroups)      Task 7 (groupFullness)      Task 8 (layGroups: spells — needs 5)
                                            │                           │
                                            │                   Task 9 (own and fade — needs 4's sectionDraws)
                                            │                           │
                                            │                   Task 10 (groupsOutOn, outOn, borrowGroups)
                                            └─────────────┬─────────────┘
                                                  Task 11 (partsAt, ownIds — needs 7, 10)
  Checkpoint B

PHASE 3  the laid section and the lifecycle
Task 12 (layOut lays map, take, groups; SongEnv.bands — needs 4, 6, 9, 10)
        │
Task 13 (the two moves on spells: step + start)
        │
Task 14 (lifecycle integration) ── Task 15 (the sims' rows) ── Task 16 (cast's last readers; cast deleted)
  Checkpoint C

PHASE 4  the numbers
Task 17 (worlds sweep — needs 11, 12)      Task 18 (positionAtFullness, levelAtFullness)
Task 18b (the admission's rank for the group in front: pure, no caller)
Task 19 (busy tallies: maps, who is out, joins — needs 15)
        │
Task 20 (busy tallies: fullness, notes, own, the phone — needs 11, 18, 18b, 19)
        │
Task 21 (the harness and the runs — needs 2, 17, 20)
  Checkpoint D = Gate A (stop) ── Task 22 (his picks, pinned)

PHASE 5  fullness in the engine
Task 23 (developmentOptionsOf, groupPath)      Task 26 (seatsAt onOwn)      Task 28 (BEHIND_VOLUME, group levels)
        │                                              │                            │
Task 24 (registry reads a part — needs 18, 23)         │                            │
        │                                              │                            │
Task 25 (engine: the measure's read — needs 11, 12, 24)│                            │
        ├──────────────────────────────────────────────┘                            │
Task 27 (engine + useIsChair: own groups — needs 25, 26)                            │
        ├───────────────────────────────────────────────────────────────────────────┘
Task 29 (engine: the level behind and the fade — needs 25, 28)
        │
Task 30 (integration: a join, a leave, a boundary)
Task 30b (the budget reads the group in front — needs 12, 18b)
  Checkpoint E

PHASE 6  the overlay, Journey's removal, the runs
Task 31 (?debug busy line — needs 11, 16)
Task 32 (worldKeyOf moved) ── Task 33 (the walk deleted — needs 24)
Task 34 (the control off the screens — needs 25) ── Task 35 (the company option, applyJourney)
Task 36 (the link's jy) ── Task 37 (the save's journey) ── Task 38 (the field, the store, spawn — needs 33, 35, 37)
Task 39 (Max Intensity's help copy — needs 34)
Task 40 (the cost run, the browser runs — needs all of the above)
  Checkpoint F = Gate B (stop) ── Task 41 (what he moved, pinned)

PHASE 7  the docs
Task 42 (SONG_SYSTEM, ROBOT_LIFECYCLE)   Task 43 (MELODY, AUDIO, COMPANIES)   Task 44 (SESSION_STORAGE,
                                                                               PROCEDURAL_GENERATION, theme sheets)
        └──────────────────────┬────────────────────────────┘
              Task 45 (CLAUDE.md's lines, the spec's As built, roadmap and plan.md)
                               │
  Checkpoint: Complete ── his PR ── Task 46 (archive, after the merge)
```

Independent of each other: Tasks 2 and 3; Tasks 6, 7 and 8; Tasks 17, 18 and 18b; Tasks 23, 26, 28 and 30b; Tasks
31, 32, 34 and 36; Tasks 42, 43 and 44.

## Task List

Every task names its **Proof**: **RED test** for behaviour (a test that imports or renders the code and fails
first), **Look** for something seen in the browser, **Read** for docs, copy and deletions, **Run** for a
measurement, **Ear** for Crawford's gate. Only a RED-test task lists a `*.test.ts` it adds to. No file-text tests
(CLAUDE.md). Where the spec names a mutant (§5.1), its task runs it by hand and names it in the commit. One commit
per task, in the repo's voice, ending with the session's attribution line. Every task's verification ends with
`npm run build:types` and `npm run lint` clean; it is not repeated below.

## Phase 1: The bands and the maps

- [x] **Task 1: `bandKeys.ts`, `classic.ts`, `resolveBands.ts`, `loadingContext.ts` — the three song bands**

  **Description:** `SongDirection` in `types/song.ts`. In `bandKeys.ts`: `SONG_PICK_KEYS` (`'song.direction'`),
  `SONG_RANGE_KEYS` (`'song.low'`, `'song.high'`), both in `BandKey`, `BandFor<'song.direction'>` a
  `PickBand<SongDirection>`, and `SongBands` (`direction`, `low`, `high`). Classic's three in `classic.ts`: 7 to 2
  to 1, 20 to 40, 70 to 100 (spec §7.3). `songBandsOf(table)` in `resolveBands.ts` and `currentSongBands()` in
  `loadingContext.ts`. No reader yet.

  **Proof:** RED test — `src/data/bands/classic.test.ts`, `resolveBands.test.ts`, `loadingContext.test.ts`: Classic
  holds the three keys at the first cuts; every theme's resolved table has all three (Classic's, until Task 2);
  `currentSongBands()` is Classic's before a theme is installed, the theme's after `setLoading`, and restored by
  `withLoading`.

  **Acceptance criteria:**
  - [x] `CLASSIC` holds 87 bands (the pin moves 84 to 87, named in the commit).
  - [x] For each of the fourteen themes, `songBandsOf(resolveBands(theme, {}))` has weights none negative and not
        all 0, `low` and `high` inside 0 to 100 with `min` under `max`, and `low.max` under `high.min`.
  - [x] A theme column may name a song key and it compiles; no aspect family lists one.

  **Verification:**
  - [x] `npx vitest run src/data/bands` passes.

  **Dependencies:** None.

  **Files:** `src/types/song.ts`, `src/data/bands/bandKeys.ts`, `src/data/bands/classic.ts`,
  `src/data/bands/resolveBands.ts`, `src/data/bands/loadingContext.ts`, and the three test files

  **Estimated scope:** M (five source files, a few lines each)

  **As built (2026-12-04):** as planned, with `SongPickKey`, `SongRangeKey` and `SongBandKey` beside the two key
  lists. The fourteen themes' field check reads each real column over Classic (`overlayBands`), since the test file
  mocks three columns. One file beyond the list: `scripts/sketch/measureBands.harness.ts`, whose world reader would
  have looked a song key up in the Audio Rig and thrown; a song key seeds no field, so it reads nothing there
  (type-checked here, run at Task 2). Four mutants by hand, each killed: `songBandsOf` handing the low band back as
  the high end; `currentSongBands` reading Classic, not the installed table; Classic's weights swapped; Classic's
  low band reaching into the high.

- [x] **Task 2: `themes.ts` — the thirteen themes' three keys (Q6, his answer)**

  **Description:** Each theme's column gains `'song.direction'`, `'song.low'` and `'song.high'` from spec §7.3's
  table, row for row as it stands when the build starts (he strikes rows on paper first). `resolveBands.test.ts`'s
  sheet-key pins gain the three keys for each theme, in this commit. The reference sheet is Task 44's, after Gate A
  may have moved a row.

  **Proof:** RED test — `src/data/bands/resolveBands.test.ts`: each theme "names exactly the keys its sheet owns"
  with the three song keys added to its sheet, each band of its kind and inside its field.

  **Acceptance criteria:**
  - [x] All thirteen themes resolve to their own row of §7.3's table.
  - [x] Task 1's field checks pass on every theme's own bands (Beacon's 35 to 50 under 55 to 70 the tightest).
  - [x] No other key of any theme moves.

  **Verification:**
  - [x] `npx vitest run src/data/bands` passes.

  **Dependencies:** Task 1.

  **Files:** `src/data/bands/themes.ts`, `src/data/bands/resolveBands.test.ts`

  **Estimated scope:** S (one data file, one test file's pins)

  **As built (2026-12-04):** twelve columns name all three keys; **Anchor names two**. Its direction in §7.3 is 7 to
  2 to 1, Classic's own, and the standing rule on every column is that it names no band equal to Classic's (a key
  moved for nothing), so Anchor's column holds its two ends and Classic's direction shows through. It still
  resolves to its row: the test types §7.3's fourteen rows in and reads each theme's resolved table against its
  own. Built on the table as it stood, no row struck. `npm run sketch:bands` ran clean over all fourteen themes
  with the song keys in (the run Task 1's harness line waited for); its data files were put back, not committed,
  the sheets being Task 44's. Five mutants by hand, each killed: Beacon's high band starting on its low band's
  top; Polar Low allowed to hold level; Anchor naming Classic's direction; Wreck's direction left out; Trench's low
  end under 0.

- [x] **Task 3: `src/engine/songMap.ts` — `songMapOf`, the song map**

  **Description:** A new pure module. `placeName(place)` (`opener`, `slot:${place − 1}`) and `songMapOf(worldKey,
  place, bands)`: six draws from `` `${worldKey}:busy:${placeName}:map` `` whatever is used (direction, point count,
  low end, high end, two bends), spec §1.3. Two to four ratings, evenly spaced. Memoised on the key, the place and
  the bands' values. `SONG_MAP_POINT_ODDS` and `SONG_MAP_BEND` join `constants/index.ts`. No caller yet.

  **Proof:** RED test — `src/engine/songMap.test.ts`: the same key, place and bands give the same map whichever
  place is asked first (two fresh copies of the module); two, three and four points in the odds' shares over many
  keys; a climb's first point is in the low band and its last in the high, a fall the other way, a level song's
  ends are one number (the midpoint of the two draws); a middle point is within the bend of the straight line and
  inside 0 to 100; another theme's bands give another map from the same draws.

  **Acceptance criteria:**
  - [x] Every rating is from 0 to 100 and a map has two, three or four points.
  - [x] The direction's shares over the grid follow the band's weights; a weight of 0 is never drawn.
  - [x] The memo holds one entry per key, place and bands: changing a band's value gives a new map, not a stale one.

  **Verification:**
  - [x] `npx vitest run src/engine/songMap.test.ts` passes.
  - [x] Mutant by hand: the high band read for the low end (fails).

  **Dependencies:** Task 1.

  **Files:** `src/engine/songMap.ts`, `src/engine/songMap.test.ts`, `src/constants/index.ts`

  **Estimated scope:** S (one new module, its test, two constants)

  **As built (2026-12-04):** as planned, 26 cases. Three choices the plan left open, each Claude's. **A map's
  points are not rounded**: a rating is made whole where it is read on a bar (`ratingAt`, Task 5), so a line
  between two points is not bent by rounding its ends first. **Only a middle point is held inside 0 to 100**: an
  end is an even draw in its band, and the bands are inside 0 to 100 by Task 1's field check. **The list handed
  back is frozen**, so a caller cannot write into the memo. A place under 1 reads as the opener. The test works
  each map out a second way from the stream's six draws and holds every theme to it. Twelve mutants by hand, each
  killed: the plan's (the high band read for the low end, 13 cases); a middle point not held inside 0 to 100; the
  memo keyed without the bands' values; the stream without the song's place; the directions out of the pick's
  order; two points on the odds of three; a level song holding its low end; a bend only ever upward; a four-point
  map's two middles on one bend; the low and high draws taken the other way round; the list handed out unfrozen;
  a place under 1 named a slot.

- [x] **Task 4: `songMap.ts`, `songTables.ts` — `sectionMapsOf`, the section maps**

  **Description:** `MAP_ROWS` in `songTables.ts`: the lean and the tilt band of `intro`, `verse`, `chorus`, `bridge`
  and `outro` (spec §1.4's table); a type with no row is a small section. `sectionDraws(worldKey, place, index)`:
  the nine draws of `` `${worldKey}:busy:${placeName}:section:${index}` `` (drift, tilt, bend, then three fade
  rolls and three own rolls for Task 9), memoised. `sectionMapsOf(worldKey, place, sections, bands)`: each
  section's map, `sections` being every section's type and chords in order. A centre is the song map's average
  over the section's share of the song's chords, plus its lean, plus its drift; the leans and drifts are shifted by
  their chord-weighted average (A3); the tilt sets the two ends; a section of `SECTION_LONG_CHORDS` or more takes a
  third point bent by up to `SECTION_BEND`; a run of small sections is one line between its neighbours
  (Architecture Decisions). `SECTION_DRIFT`, `SECTION_LONG_CHORDS`, `SECTION_BEND` join the constants.

  **Proof:** RED test — `src/engine/songMap.test.ts`: two points, three at 14 chords or more and never under; a
  centre within the lean and the drift of the song map's average there; the drawn sections' centres average to the
  song map's, weighted by chords, within 2; each type's tilt inside its band; a small section runs from the section
  before's last point to the section after's first, from the song map's first point when it opens a song, and two
  small sections in a row share one line.

  **Acceptance criteria:**
  - [x] Every point of every map is from 0 to 100.
  - [x] A small section reads no draw: its map is the same whatever its own stream would give.
  - [x] Both choruses of a song have their own maps (a section's draws are its own) and one chorus is read the same
        whichever section is asked first.

  **Verification:**
  - [x] `npx vitest run src/engine/songMap.test.ts` passes.
  - [x] Mutants by hand: the centring left out; a small section drawing its own (each fails).

  **Dependencies:** Task 3.

  **Files:** `src/engine/songMap.ts`, `src/engine/songMap.test.ts`, `src/data/songTables.ts`,
  `src/constants/index.ts`

  **Estimated scope:** M (one module's main function, a table, three constants)

  **As built (2026-12-04):** as planned, 29 cases, with one line of the Proof **not true as written**.

  **"Within 2" holds for 99.9 % of songs, not all.** With no point held at 0 or 100, a song's drawn sections
  average to the song map over their own chords exactly (worst 0.000000 over the 25,401 such songs of the run
  below). A point held at an edge moves its section's centre inward and nothing gives it back, so a song that
  reaches an edge sits further off. Measured over 2,000 songs a theme (500 keys, the opener and three slots):
  2,599 of 28,000 have a point held at an edge (Classic 137, Polar Low 510, Trench 369, Open Water 368, Beacon
  none), and 22 are more than 2 off, every one of them held. Classic 1 (worst 2.12), Anchor 5 (2.61), Shatter 6 (3.45), Thicket 4 (2.50),
  Vent Field 4 (2.43), Polar Low 2 (2.05), and none under the other eight. Against the whole song's average (the
  small sections' chords counted too) it is 2 of 2,000 under Classic (worst 2.53) and 8 under Shatter (4.21). The
  test holds three things: exact when nothing is held; a song held at 100 alone sits no higher than its song map
  and one held at 0 alone no lower; and no theme has more than 1 song in 100 over 2. Whether a song at an edge
  should be re-centred is Crawford's to say; nothing here does it.

  Choices the plan left open, each Claude's. `sectionDraws` hands back the nine as one frozen list (0 the drift, 1
  the tilt, 2 the bend, 3 to 8 Task 9's). `sectionMapsOf` is not memoised (a song's maps are a few sums) and hands
  back new lists. A long section's third point is the middle of its two ends as held, moved by its bend and held
  inside 0 to 100. A small section has two points whatever its chords. **A small section that closes a song ends on
  the song map's last point** (the spec gives only the one that opens a song), and a song of small sections alone
  runs the song map from end to end; no shape has either today. A section's chords are 1 or more: 0 is not guarded.

  24 mutants by hand, each killed: the plan's two (the centring left out, 11 cases; a small section drawing its
  own, 9); the shift not weighted by chords; a section placed by its count, not its chords; the song map read at a
  section's middle, not averaged over it; a third point from 15 chords; a first, a last and a third point not held
  inside 0 to 100; the tilt read off the drift's draw; the lean left out; the drift at half its reach; a bend only
  ever upward; a run of small sections shared by count; a small section opening a song from 0; one closing a song
  on the song map's first point; a small section run to the last point of the section after it, and from the first
  point of the section before it; every section of a song on one stream; a section's stream without the song's
  place; eight draws, not nine; the nine handed out unfrozen; a chorus's lean halved in the table; an outro's tilt
  band turned upward.

- [x] **Task 5: `songMap.ts` — `ratingAt`, the rating on a bar**

  **Description:** `ratingAt(section, measure)` reads `start`, `bars` and `map`: the first bar plays the first
  point, the last bar the last, a third point falls halfway, the bars between are on the straight lines, rounded to
  a whole number (spec §1.4). A one-bar section plays its first point. A measure outside the section reads the
  nearer end. An empty map (a gap) has no rating: it returns `undefined`.

  **Proof:** RED test — `src/engine/songMap.test.ts`: the spec's chorus (32 bars, map 44 · 60 · 70) reads 44 on
  bar 1, 57 on bar 14, 58 on bar 15 and 70 on bar 32; the one-bar, outside and gap cases.

  **Acceptance criteria:**
  - [x] Every rating is a whole number from 0 to 100.
  - [x] A two-point map is one straight line; a three-point map turns on the middle bar.
  - [x] A gap gives no rating.

  **Verification:**
  - [x] `npx vitest run src/engine/songMap.test.ts` passes.

  **Dependencies:** Task 4.

  **Files:** `src/engine/songMap.ts`, `src/engine/songMap.test.ts`

  **Estimated scope:** XS (one function)

  **As built (2026-12-04):** as planned, 11 cases, the spec's chorus pinned on all 32 bars. `LaidSection` has no
  `map` until Task 12, so `ratingAt` takes any object with a `start`, `bars` and `map`; a laid section fits it
  as it is. Three things the plan did not say, each Claude's. A half rounds up (`Math.round`). With an even number
  of bars a third point falls between the two middle bars and no bar sits on it (the spec's 32-bar chorus reads
  59.5 and 60.3 either side of its 60, so 59 on bar 16 and 60 on bar 17). A one-point map plays its point on every
  bar. A rating is not held inside 0 to 100 here: a map's points already are (Tasks 3 and 4). Twelve
  mutants by hand, each killed: a rating rounded down, rounded up, not rounded; the last bar short of the last
  point; a measure past the end read on along the line, and one before the start read back; the measure read
  without the section's start; a gap rated 0; a one-bar section playing its last point; a one-bar section and a
  one-point map not set apart; the first line read on past the third point.

### Checkpoint A: the bands and the maps
- [x] `npm run build:types`, `npm run lint`, `npm test` clean (full suite; any pre-existing unrelated failure named).
      Run 2026-12-04 at f549ee15: types clean; lint 0 errors (the 4 old react-refresh warnings in `Scenery.tsx` and
      `gemShape.tsx`); 15,398 tests passed in 2,931 suites, none failed, 1 skipped (the lifecycle sim's door
      report, which runs only with `LIFECYCLE_SIM_REPORT` set).
- [x] A world's song maps and section maps are worked out from its key, the song's place and the theme's bands, and
      nothing calls them yet. `songMap.ts` is imported by its test file alone, and `currentSongBands` has no caller.
- [ ] Reviewed with Crawford before Phase 2 (a read, not a listen: nothing new is heard).

---

## Phase 2: The groups, pure

- [x] **Task 6: `songForm.ts` — `songPlace` and `songGroups`**

  **Description:** `songPlace(worldKey, songIndex)`: 0 for the opener, `1 + (songIndex − 1) % slots` after it.
  `songGroups(roster, songIndex)`: the distinct lists `castGroups` hands out, each once, in the order chorus,
  verse, bridge, elsewhere, two roles with the same robots counted once (A5). A second form gives the same lists
  with a section's own group first: the list its type's `CAST_ROWS` row names, a borrower's being its neighbour's,
  as `castOf` reads it. Pure. No caller yet.

  **Proof:** RED test — `src/engine/songForm.test.ts`: four groups with three companies and freelancers; three with
  two companies; three with one company and freelancers; three with none; two with two companies and no freelancers
  (the fill is not counted twice); song 5 of a four-slot setlist has song 1's place, and the opener's is never a
  slot's; `songMapOf` at that place gives song 5 song 1's map (A2).

  **Acceptance criteria:**
  - [x] Every robot of the roster is in exactly one group, in roster order inside it.
  - [x] The group in front of a verse, a chorus, a bridge and an intro is the list `castOf` gives today.
  - [x] `castGroups` and `castOf` are unchanged: their cases pass unmodified.

  **Verification:**
  - [x] `npx vitest run src/engine/songForm.test.ts` passes.
  - [x] Mutant by hand: the place keyed on the song's number (the song-5 case fails).

  **Dependencies:** None (the A2 case needs Task 3).

  **Files:** `src/engine/songForm.ts`, `src/engine/songForm.test.ts`

  **Estimated scope:** S (two functions)

  **As built (2026-12-04):** as planned, 43 cases. The second form is a third argument, `{ song, index }`: the song
  as `songOf` gives it and the section's place in it, which is what `castOf` reads. Two things the plan did not say,
  each Claude's. **A list with nobody in it is no group**, so an empty roster has none (only an empty roster has an
  empty list: `castGroups` fills every other from the verse). **Past the song's last section nothing moves**: the
  gap has no group of its own, and the plain order comes back. Nine mutants by hand, eight killed: the plan's (the
  place keyed on the song's number, 2 cases); the slots counted one too many; an empty list kept; two roles with the
  same robots kept twice; lists alike by length alone; the section's own group not moved first; the rest reversed
  behind it; the verse listed before the chorus. The ninth, song 0 sent through the slot sum, is equivalent: `1 +
  (−1 % slots)` is 0.

- [x] **Task 7: `src/engine/sectionGroups.ts` — `groupFullness`, the table as arithmetic**

  **Description:** A new pure module. `groupFullness(rating, weights, take)`: the fullness of each group out, in
  the order of `weights` (spec §1.6). One group plays the rating. Up to 50 the total is the rating. From 50 to 75
  the total is the rating times one plus the allowance times the take, the allowance growing in a straight line from
  0 at 50 to `ALLOWANCE_AT_66` at 66 and to `ALLOWANCE_AT_75` at 75. The total is shared by weight. Over 75 each
  group climbs in a straight line from where it stands at 75 to 100. No group is over 100. Unrounded. The four
  constants that are Crawford's (`RATING_BRACKETS`, the two allowances, `GROUP_WEIGHT_MAX`) join
  `constants/index.ts`.

  **Proof:** RED test — `src/engine/sectionGroups.test.ts`: one group is the rating at every rating; two groups at
  34 to 50 add up to the rating; the total at 66 and at 75 is the rating times 1.5 and 1.75 at a take of 1, and
  halfway there at a take of 0.5; a rating one higher moves no group by more than 4 points, at every rating and
  across 50, 66 and 75; no group over double another for weights from 1 to 2; every group at 100 at a rating of
  100; none over 100. The spec's worked rows (44, 57, 58, 70 with weights 1.9, 1.2, 1.6 and a take of 0.8) come
  out at 27 and 17; 41 and 26; 28, 18 and 24; 42, 27 and 35, rounded.

  **Acceptance criteria:**
  - [x] The four worked rows of spec §1.6 match.
  - [x] The limits hold for one to four groups at every whole rating from 0 to 100.
  - [x] A weight of 0 (a group not yet faded in) takes nothing and leaves the others the whole total.

  **Verification:**
  - [x] `npx vitest run src/engine/sectionGroups.test.ts` passes.
  - [x] Mutants by hand: the allowance stepped at 51; the climb started from 76's own share (each fails).

  **Dependencies:** None.

  **Files:** `src/engine/sectionGroups.ts`, `src/engine/sectionGroups.test.ts`, `src/constants/index.ts`

  **Estimated scope:** S (one function, four constants)

  **As built (2026-12-04):** as planned, 15 cases. The largest move for a rating one higher, over 780 sets of
  weights from 1 to 2 (one to four groups) and takes from 0.5 to 1, is 3.41 points: the lightest of four groups at a
  take of 0.5, anywhere on the climb over 75 (the plan's 3.4). Two readings, each Claude's. **A weight of 0 is no
  group**: the groups out are those with a weight over 0, so `[w, 0]` is one group and plays the rating, and any
  set with a 0 added shares exactly what it shares without it. **The hold at 100 is for a group barely faded in**:
  with weights from 1 to 2 no group passes 87.5 (two groups at 2 to 1, a rating of 75, a take of 1), but a fading
  group's small weight leaves the others nearly the whole total (`[2, 0.1]` at 75 would put the first at 125). Ten
  mutants by hand, each killed: the plan's two (the allowance stepped at 51, 3 cases; the climb started from 76's
  own share, 1); the second bracket's line started from 0; the take not read; one group not set apart; a weight of
  0 counted as a group out; no hold at 100 under 75; a weight of 0 climbing over 75; the climb aimed one short of
  100; the total shared evenly, not by weight.

- [x] **Task 8: `sectionGroups.ts`, `types/song.ts` — `layGroups`, a section's groups and their spells**

  **Description:** `LaidGroup` in `types/song.ts` (`ids`, `from`, `to`, `weight`, and the optional `own` and
  `fadeBars` Task 9 writes). `barsFor(seconds, bpm)`, rounded up. `typeRollOf(worldKey, place, type)`: the eleven
  draws of `` `${worldKey}:busy:${placeName}:type:${type}` `` (the order of the groups behind, three join ratings
  inside 34 to 50, 51 to 66 and 67 to 75, four weights from 1 to `GROUP_WEIGHT_MAX`, the take from `TAKE_MIN` to
  1), memoised. `layGroups(input)` for a section with a group of its own: the group in front first, out for the
  whole section with the largest weight (A11); each group behind wanted on every bar at or over its join rating
  (`ratingAt` on the section's map), one spell from the first wanted bar to the last, squared to the section's ends
  inside `SPELL_EDGE_SECONDS`, dropped when an edge is partway and it is shorter than `SPELL_MIN_SECONDS` (spec
  §1.5). It hands back the groups and the take. `TAKE_MIN`, `SPELL_EDGE_SECONDS`, `SPELL_MIN_SECONDS` join the
  constants.

  **Proof:** RED test — `src/engine/sectionGroups.test.ts`: the spec's chorus (32 bars at 100 BPM, join ratings
  41, 58, 70) lays the group in front and the first behind for all 32 bars, the second from bar 15 to 32, and drops
  the third; one spell is played through a dip; a spell starting inside the lead of the first bar starts on it, and
  one ending inside the lead of the last ends on it; a spell covering the section is kept however short the
  section; the order, join ratings, weights and take are the same for two sections of one type in a song and differ
  between places; a song of three groups never lays a fourth; `barsFor(SPELL_EDGE_SECONDS, bpm)` equals
  `recallLeadBars(bpm)` at every whole tempo from 20 to 200.

  **Acceptance criteria:**
  - [x] The group in front is first, spans the section, and no weight is over double another's or over its own.
  - [x] No spell with an edge partway is shorter than the least, and no edge partway is inside the lead of an end.
  - [x] Eleven draws are taken whatever the song's group count.

  **Verification:**
  - [x] `npx vitest run src/engine/sectionGroups.test.ts` passes.
  - [x] Mutants by hand: the edge rule on one end only; the least spell applied to a whole-section spell; the order
        keyed on the section, not its type (each fails).

  **Dependencies:** Task 5.

  **Files:** `src/engine/sectionGroups.ts`, `src/engine/sectionGroups.test.ts`, `src/types/song.ts`,
  `src/constants/index.ts`

  **Estimated scope:** M (the module's main function, a type, three constants)

  **As built (2026-12-04):** as planned, 20 cases. `layGroups` takes a `GroupsInput` (the key, the place, the
  type, the section's start, bars and map, the tempo on its first bar, and the song's groups with its own first)
  and hands back `{ groups, take }`. `TypeRoll` holds `order`, `joins`, `front`, `behind` and `take`. Choices the
  plan left open, each Claude's. **The order**: each of the three groups behind takes one of the first three draws
  and the lowest comes out first; with two behind, the two keep their draws' order. **The weights**: the group in
  front takes the largest of all four drawn, whatever the song's group count, and the groups behind the other three
  in the order drawn, by their place in the order of coming out. **"Within the lead" is fewer bars than the lead**:
  at 100 BPM a spell 9 bars in starts on the first bar and one 10 bars in starts partway (the spec's "10 bars or
  more in"). **`SPELL_EDGE_SECONDS` is defined as `RECALL_LEAD_SECONDS`**, so the two cannot drift apart. The spec's
  chorus is world key `busy-chorus:9500` at place 1, found by a search of the stream for joins 41, 58, 70. Found
  while testing, and held by the sweep: the groups behind that are laid are always the first of the order, each
  spell inside the one before (a higher join is wanted on fewer bars, and squaring and dropping keep that).
  The RED was proved after the code was written: the source was stashed and the 20 new cases run against Task 7's
  module (each failed on a missing export). 24 mutants by hand, 23 killed: the plan's three (the edge rule on one
  end only, 2 cases; the least spell applied to a whole-section spell, 1; the order keyed on the section, 11); the
  start's edge rule dropped; a start, and an end, on the lead counted inside it; a spell of the least dropped; a dip
  ending the spell; wanted only over the join rating; a join and a weight read by the group's place in the song,
  not the order; the front's weight the first drawn; the weights behind the last three drawn; each join bracket one
  lower; the order reversed; the take from 0; the front's robots not copied; the roll not memoised; bars rounded,
  not up; the stream keyed on the place's number; ten draws; the walk back a bar short. The last of those first
  HUNG the suite (a walk with no floor ran past a one-bar section's start), so the walk now stops on the first
  wanted bar; that floor is the survivor, equivalent, since the first wanted bar stops the walk anyway.

- [x] **Task 9: `sectionGroups.ts` — a spell's two rolls: own melodies and the fade in**

  **Description:** `layGroups` reads draws 3 to 8 of the section's own stream (`sectionDraws`, Task 4): for each of
  the three groups behind, a fade roll and an own roll, taken whether used or not. A group behind is `own` when its
  roll is under the odds at the rating on its spell's first bar: `OWN_ODDS_MIN` at the floor of the bracket that
  rating is in, `OWN_ODDS_MAX` at its top, a straight line between (spec §1.8). A group that joins partway fades in
  when its roll is under `JOIN_FADE_ODDS`: `fadeBars` is `JOIN_FADE_SECONDS` at the section's tempo to the nearest
  bar, at least one, at most half the spell (§1.10). A group out from the section's first bar, and the group in
  front, never fade. The four constants join `constants/index.ts`.

  **Proof:** RED test — `src/engine/sectionGroups.test.ts`: over many keys, the share of spells on their own
  melodies is near 0.1 for a spell starting at a bracket's floor and near 0.9 at its top; the group in front is
  never `own`; about half of partway joins fade and no first-bar join does; a fade at 100 BPM is 3 bars, at 20 BPM
  1 bar, and never over half its spell.

  **Acceptance criteria:**
  - [x] `own` and `fadeBars` are absent, not `false` or 0, when they do not apply (the laid section stays small).
  - [x] The two rolls of a group are the same draws whichever groups the song has.
  - [x] Task 8's cases pass unmodified.

  **Verification:**
  - [x] `npx vitest run src/engine/sectionGroups.test.ts` passes.
  - [x] Mutant by hand: the own odds read at the spell's last bar (fails on a tilted section).

  **Dependencies:** Tasks 4, 8.

  **Files:** `src/engine/sectionGroups.ts`, `src/engine/sectionGroups.test.ts`, `src/constants/index.ts`

  **Estimated scope:** S (two rolls in one function, four constants)

  **As built (2026-12-04):** as planned, 13 cases. `GroupsInput` gains `index`, the section's place in its song
  (its own stream); Task 8's cases pass with their bodies unmodified, their input helper gaining `index`. The k-th
  group to come out reads draw 3 + k for its fade and 6 + k for its own melodies (Task 4's "three fade rolls and
  three own rolls"). One export beyond the plan's names: **`fadeBarsFor(bpm, spellBars)`**, so the cap at half the
  spell can be tested at all. **With the first cuts that cap never binds**: a fade is 8 seconds and a spell with an
  edge partway is 36 seconds or more, so half of it is 18 or more. Readings, each Claude's. **The brackets for the
  odds are 0 to 33, 34 to 50, 51 to 66, 67 to 75 and 76 to 100**, each floor one over the last top (ratings are
  whole), so the odds are 0.1 at 34 and 0.9 at 50. **A spell squared to the first bar reads the rating there**, which
  can sit in a lower bracket than its join rating, even 0 to 33. **Every group behind is rolled, freelancers too**:
  `layGroups` knows robots, not companies, and a freelancer group's `own` changes nothing (freelancers have no
  seats); the busy run (Task 20) should count `own` on companies alone. 18 mutants by hand, 17 killed: the plan's
  (the own odds read at the spell's last bar, 1 case); own rolled on the fade's draw; the fade on the own draw; each
  rolled by the group's place in the song, not the order; a first-bar join fading; the group in front rolling own;
  own written `false`; `fadeBars` written 0; the fade odds 0.4; a bracket's floor its last one's top; no bracket
  over 75; the odds the wrong way across a bracket; a fade's bars rounded up; not held to half the spell; allowed
  under one bar; every section on the first section's stream. The survivor, a fade held to half the section rather
  than the spell, is equivalent while the cap never binds.

- [x] **Task 10: `sectionGroups.ts` — who is out on a bar, and a borrower's groups**

  **Description:** `groupsOutOn(section, measure)`: the laid groups whose spell holds the measure, the group in
  front first. `outOn(section, measure)`: their robots, each once. `borrowGroups(neighbour, edge, start, bars)`: the
  neighbour's groups out on `edge` (its last bar for a `'before'` borrower, its first for a `'next'`), each given
  the borrower's whole length with its order, weight and `own` kept and no fade (A8; Architecture Decisions). All
  read `groups`, `start` and `bars` only.

  **Proof:** RED test — `src/engine/sectionGroups.test.ts`: on the spec's chorus two groups are out on bar 14 and
  three on bar 15; a `'before'` borrower of it has the three groups of bar 32 for its whole length and a `'next'`
  borrower the two of bar 1; a group that left partway is not borrowed; a fading group is borrowed with no fade; a
  gap has nobody out.

  **Acceptance criteria:**
  - [x] The group in front is out on every bar of its section and first in every answer.
  - [x] A borrower's groups all span it, and its group in front is its neighbour's.
  - [x] Nothing here reads a tempo, a roster or a stream.

  **Verification:**
  - [x] `npx vitest run src/engine/sectionGroups.test.ts` passes.

  **Dependencies:** Task 8.

  **Files:** `src/engine/sectionGroups.ts`, `src/engine/sectionGroups.test.ts`

  **Estimated scope:** S (three small functions)

  **As built (2026-12-04):** as planned, 12 cases. `borrowGroups`'s second argument is `borrows` (`'before'` or
  `'next'`, as `CAST_ROWS` writes it), not a measure: the neighbour's edge bar comes from its own start and bars.
  The borrower's take is not here; Task 12 copies the neighbour's. `outOn` lists a robot once even if two groups
  held it (they never do: `songGroups` is a partition). A test proxy throws on reading anything of a section but
  its groups, start and bars. Ten mutants by hand, each killed: a spell's first bar left out of it; its last bar;
  the borrowers' edges swapped; a `'before'` borrower reading the bar after its neighbour; every group of the
  neighbour borrowed; a borrowed group keeping its fade; losing `own`; its robots not copied; a borrower a bar too
  long; a robot in two groups listed twice.

- [x] **Task 11: `sectionGroups.ts` — `partsAt` and `ownIds`, a robot's part on a bar**

  **Description:** `Part` (`fullness`, `behind`, `own`, `fade`). `partsAt(section, measure)`: every robot the
  section has a spell for, with its part (spec §1.6 to §1.10, A12, A14). The rating is `ratingAt`; the groups out
  share the total by `groupFullness`, a fading group's weight counted by its share at the bar's end; every robot of
  a group has its group's fullness; the group in front is not behind and every other group is; `own` as laid;
  `fade` is the share at the bar's start and end on the fade's bars and `[1, 1]` on every other bar. A robot
  outside its spell reads its group's fullness on the nearer end of the spell, and its fade share is 1. A robot
  the section has no spell for is not in the map. `ownIds(section)`: the robots of the groups laid `own`.

  **Proof:** RED test — `src/engine/sectionGroups.test.ts`: on the spec's chorus the three groups read 28, 18 and
  24 on bar 15 with the join in at full; with a three-bar fade the joining group's two shares rise 0 to 1/3, 1/3
  to 2/3, 2/3 to 1 and the groups already out thin bar by bar as it arrives, not a bar ahead; before bar 15 the
  joining group's robots read bar 15's fullness and a fade of `[1, 1]`; a robot of no group is absent; a gap gives
  an empty map.

  **Acceptance criteria:**
  - [x] Every fullness is from 0 to 100, and on a bar with no fade none is over double another's.
  - [x] Every robot of one group has the same part.
  - [x] `partsAt` is a function of the laid section and the measure alone: frozen inputs, the same answer twice.

  **Verification:**
  - [x] `npx vitest run src/engine/sectionGroups.test.ts` passes.
  - [x] Mutant by hand: the fade's share applied to the level only, the weight left whole (the thinning case fails).

  **Dependencies:** Tasks 7, 10.

  **Files:** `src/engine/sectionGroups.ts`, `src/engine/sectionGroups.test.ts`

  **Estimated scope:** S (two functions, one type)

  **As built (2026-12-04):** as planned, 11 cases, 71 in the file; RED first (11 failed on the two missing
  functions). `partsAt` reads a section's groups, start, bars, map and take, a structural type the laid section of
  Task 12 will fit; `ownIds` reads its groups alone. The spec's chorus works out to 27 and 17 on bar 1, 41 and 26 on
  bar 14, 28, 18 and 24 on bar 15, 42, 27 and 35 on bar 32. The robots of one group share one `Part` object. A
  robot outside its spell reads its group's fullness on the nearer end of the spell, with the groups out there, and
  a fade of `[1, 1]`. A sweep over many keys and maps holds the first acceptance line. Three checks the mutants
  showed could never fire were taken out: an early return for an empty map (a gap has no groups, so the loop gives
  an empty map anyway), a guard against a robot already in the map (`songGroups` is a partition), and a fade read
  before its first bar (every caller clamps the bar into the spell). Eleven mutants by hand, each killed: the
  plan's (the fade's share applied to the level only, the weight left whole); a fading weight counted at the bar's
  start; a robot outside its spell read on the measure; a robot after its spell read on its first bar; a robot
  outside its spell keeping the fade of its nearer end; the group in front behind; `own` never read; a fade's start
  share a bar ahead; a fade a bar longer; the take not handed on; every group's robots on their own melodies.

### Checkpoint B: the groups, pure
- [ ] `npm run build:types`, `npm run lint`, `npm test` clean (full suite).
- [x] `songMap.ts` and `sectionGroups.ts` import no store, no clock, no Tone, no GSAP and not `songForm.ts`.
- [ ] Reviewed with Crawford before Phase 3 (a read; nothing calls the new modules yet).

**Ran (2026-12-04), at `ba45c19f`:** the types are clean, and lint has 0 errors (4 warnings, in `Scenery.tsx` and
`gemShape.tsx`, which this branch does not touch). The full suite ran twice: 377 files, 15,512 pass, 0 fail, 1
skipped. **Both runs exit 1** on one unhandled `[vitest-worker]: Timeout calling "onTaskUpdate"`. That is backlog
66's error, back under its eight-worker pin: the suite had 13,615 tests when the pin was set and has 15,513 now.
No test fails with it, and this branch changes neither the config nor a slow file (its new tests run in under a
second). It was not run on `main`. So the first box is left open for Crawford. The two modules import `alea`,
`songMap.ts` (from `sectionGroups.ts`), the constants, `songTables.ts` and types, and none of those import a module
in turn (`constants/time.ts` imports nothing).

---

## Phase 3: The laid section and the lifecycle

- [x] **Task 12: `types/song.ts`, `songForm.ts` — a laid section holds its map, its take and its groups**

  **Description:** `SongEnv` gains `bands?: SongBands` (absent reads as Classic's). `LaidSection` gains `map`,
  `take` and `groups`; `cast` stays as it is today until Task 16. `layOut` writes them on the section's first bar:
  the map from `sectionMapsOf` at the song's place; the groups and the take from `layGroups` for a section with a
  group of its own (the song's groups from `songGroups`, the section's own first), and from `borrowGroups` over its
  neighbour's groups, laid at the tempo and the companies now, for a borrower. The gap has an empty map and no
  groups. The three callers that lay a section for the world hand the theme's bands in: `tickRobotLifecycle` and
  `spawnInitialRoster` pass `currentSongBands()`, `generateSongStart` and `runSongSim` take `bands` in their
  options. Hand-written laid sections in other test files gain the three fields, named in the commit.

  **Proof:** RED test — `src/engine/songForm.test.ts`: a laid section holds the map `sectionMapsOf` gives and the
  groups `layGroups` gives; a tempo drag or a company edit inside it changes nothing of it, and the next section is
  laid from the tempo, the companies and the bands then; a verse outro has the groups out on its verse's last bar
  and a chorus intro those on its chorus's first; the gap has neither; `forecast` equals what `stepSong` then lays,
  groups and all. `src/systems/robotSystems.test.ts`: under an installed theme the tick writes a `Locale.song` whose
  section map is that theme's.

  **Acceptance criteria:**
  - [x] `cast` is what it is today on every section, so every lifecycle case passes with its fixture's shape alone
        changed.
  - [x] A laid section is plain JSON: it round-trips through `JSON.stringify`.
  - [x] `chordRowAt` gives the rows it gives today (its cases pass unmodified).
  - [x] An env with no bands lays Classic's map.

  **Verification:**
  - [x] `npx vitest run src/engine/songForm.test.ts src/systems/robotSystems.test.ts
        src/systems/spawnSystem.songStart.test.ts src/systems/lifecycleSim.test.ts
        src/systems/workLoop.integration.test.ts src/components/debug src/engine/AudioEngine.test.ts` passes.

  **Dependencies:** Tasks 4, 6, 9, 10.

  **Files:** `src/types/song.ts`, `src/engine/songForm.ts`, `src/systems/robotSystems.ts`,
  `src/systems/spawnSystem.ts`, `src/systems/lifecycleSim.ts`, `src/engine/songForm.test.ts`,
  `src/systems/robotSystems.test.ts`, and the test files whose fixtures gain the fields

  **Estimated scope:** M (two source files of substance, three one-line callers, fixtures)

  **As built (2026-12-04):** as planned, RED first (14 songForm cases failed on the missing fields, the tick's theme
  case on Classic's maps, six start cases on the start's own ids and the bands not handed through). 9 new cases in
  `songForm.test.ts`, 1 in `robotSystems.test.ts`, 2 in `spawnSystem.songStart.test.ts`; the songForm oracle
  (`expectedSection`) lays the three fields from the pure modules, so every walk and forecast case checks them. Four
  things beyond the plan's words, each Claude's:
  - **The gap's take is 0** ("none taken": it has no groups). The type's comment says so.
  - **The start names its groups by roster index now, not at Task 13.** `StartSection` gains `groups` of
    `StartGroup` (ids as indices) and `songStartState` names them, or spawn would have written the start's own
    `start-i` ids into the locale's song from this commit.
  - **A memo on the laid section.** The forecast lays every section to the next song's first each measure, and the
    maps and groups made that about 70 µs a measure (the readiness sim went from 9.5 s to 39.6 s). `layOut` now
    remembers a section by everything it reads (the key, the tempo, the bands, each robot's id and company, the song,
    the section and its first bar), at most 1,024, emptied when full, and hands out a copy: 11 to 15 µs a measure,
    the readiness sim 10.5 s.
  - **Fixtures laid by the form.** `robotSystems.test.ts`'s `SONG_INTRO`, `SONG_CHORUS`, `INTRO`, `CHORUS`,
    `LAST_CHORUS` and the 1240 chorus are `openSong`/`stepSong`'s own, each pinned on its old five fields with
    `toMatchObject`, so they hold real groups for Task 13. Hand-laid ones (the 20 BPM outro there, `laid` in
    `songForm.test.ts` and `lifecycleSim.test.ts`, `sectionCasting` and the last chorus in
    `workLoop.integration.test.ts`, the two in `AudioDebugHud.test.tsx`, `hudLines.test.ts`'s chorus) give their cast
    as one group out for the whole section, a map of `[50, 50]` and a take of 1; a hand gap, or an intro casting
    nobody (`AudioEngine.test.ts`'s two), has no groups. Three pins of a laid section in `robotSystems.test.ts`, one
    in the start's tests, moved from `toEqual` to `toMatchObject`; the sim's parity pin compares groups by roster
    index too.

  Twenty-two mutants by hand, twenty-one killed: the bands ignored; the map keyed on the song's number; a
  borrower's take 0; a borrower reading the other edge; the section's own group not first; the gap's take 1; the
  memo key without the bands, the roster, the tempo, the companies, the first bar, the song (killed only after a case
  was added that lays two songs' sections, and two sections of one song, on one bar), the section, the world; the
  memo's own object handed out (killed by a case added for it); a copy sharing its groups' robots; the tick, spawn and
  the start each dropping the bands; the start keeping its own ids; `songStartState` sharing the map. The survivor, a
  `'before'` borrower's neighbour laid a bar later, is equivalent: spells, ratings and rolls are all read from a
  section's own first bar, so where the neighbour is laid never changes what is borrowed. It is laid in its real
  place anyway, so it is a memo hit on the section the forecast laid.

- [x] **Task 13: `songForm.ts`, `robotSystems.ts`, `spawnSystem.ts` — a robot's two moves from spells**

  **Description:** `spellOf(section, id)`: the spell of the robot's group in a laid section, or none. `runEnd`:
  the spell's last bar, and on through the next section's spell when this one ends on its section's last bar and
  that one starts on its section's first. `entranceOf(sections, id, measure)`: the first bar of the robot's first
  spell not yet over, later in the section playing before any in the sections to come. `writeSongMoves` reads
  spells where it read the cast, row for row of spec §1.11's table. `generateSongStart` starts Active the robots
  out on the opener's first bar (`outOn`), and `StartSection` carries each group's ids as roster indices. The step
  and the start move together because the start's moves are held to the step's. From this commit the live world
  has groups behind coming out.

  **Proof:** RED test — `src/systems/robotSystems.test.ts`: the moves table on spells, a row a case; a group that
  joins partway begins `Undocking` one bar before its spell and lands `Active` on its first bar, whole; a group
  that leaves partway is recalled the lead before its last bar and lands `Docked` on the bar line after it, as the
  others play on. `src/engine/songForm.test.ts`: `runEnd` runs through a spell that ends on a section's last bar
  into one that starts on the next's first, and stops at a spell that ends partway; `entranceOf` finds a spell
  later in the section playing first. `src/systems/spawnSystem.songStart.test.ts`: the start's `Active` robots are
  the opener's first bar's, and the start's moves equal the step's.

  **Acceptance criteria:**
  - [x] An `Active` robot outside any spell on the measure leaves on the sooner of the exit it has and the lead from
        now (today's rule).
  - [x] `Undocking` and `Recalled` keep their hold and their moves; the docking machine's four transitions and the
        gauge are untouched (`stepSongDocking` and `gaugeLevel` are not edited).
  - [x] Every pinned row that moves is re-pinned here and named in the commit.

  **Verification:**
  - [x] `npx vitest run src/engine/songForm.test.ts src/systems/robotSystems.test.ts
        src/systems/spawnSystem.songStart.test.ts src/systems/spawnSystem.test.ts
        src/systems/workLoop.integration.test.ts src/systems/lifecycleSim.test.ts` passes.
  - [x] Mutant by hand: a run carried into a next spell that starts partway (fails).

  **Dependencies:** Task 12.

  **Files:** `src/engine/songForm.ts`, `src/systems/robotSystems.ts`, `src/systems/spawnSystem.ts`, and the three
  test files named

  **Estimated scope:** M (three source files, one rule, three test files)

  **As built (2026-12-04):** as planned, RED first (15 cases failed: `spellOf` missing, `runEnd` and `entranceOf`
  bounded by the cast, the step's three spell rows and its join and leave walks, the start's `Active` set, its moves
  and spawn's `Active` set). The new cases ride a second world, 4:18 at 80 BPM from bar 100 on the same seven robots:
  its chorus has the freelancers join on 120 and leave on 135, its verse has company A join on 155, and world 0:0
  lays no spell that starts or ends partway. Four things beyond the plan's words, each Claude's:
  - **`spellOf` hands back a `Spell`** (`{ from, to }`), not the group; **`runEnd`'s first section holds the robot's
    spell**, a stated precondition (the step and the start ask only for a robot out in it). Since the five-axis
    review, `runEnd` answers none where it does not (Results, "The five-axis review").
  - **A spell is "not yet over" through its last bar,** as `outOn` reads it: on that bar a home robot inside it is sent
    out on the next measure (today's rule at a section's last bar), and `entranceOf` hands back the first bar of a spell
    the robot is inside of; the step asks it only when the robot is outside every spell.
  - **The pins that moved,** each named in the commit. World 0:0's sections now have their groups behind out whole
    (the freelancers' run is 100-191, company B's 136-191, company C's 160-191), so the cases that watched the
    freelancers go home on 112 watch company A on the chorus's bar line, and Task 23's three cases move from the
    intro's bar line to the verse's. Outside the verification list: `spawnSystem.test.ts` (three cases) and
    `ChargingStation.test.tsx` (one) spawn at 100 BPM, because at 60 the default locale, Kryndara, starts every robot
    out (its 24-second intro has all three groups out); `aspectDeal.test.ts`'s comparison drops the start's
    lifecycle fields, because a fresh build under a new theme starts the robots its own opener has out in that
    theme's bands while a live world keeps where it stands (§1.12); `workLoop.integration.test.ts`'s boundary case
    moves to the verse's bar line with the chorus hand-laid with the company alone out, and its ending's last chorus
    is hand-laid with both groups out, as the form lays it. Task 14 re-drives these on the form's own sections.
  - **Kryndara at 60 BPM starts with everyone out** (a flag for Checkpoint C's Look, not a change): its opener's
    intro is 6 bars with a map of 45 · 65 and three groups, each out for all of it.

  Nineteen mutants by hand, all killed: the plan's (a run carried into a spell that starts partway); a run carried on
  from a spell that ends partway; a carried run ending on its section's last bar; the run starting from the first
  section's end; `spellOf` reading the first group; `entranceOf` with a spell over on its last bar, with only spells
  not begun, with any spell, and with the sections to come only; the step's inside with no range, without the first
  bar, without the last, off by one at the end; a Docked robot inside its spell given its entrance; the step's
  entrance from the sections to come only; an Active robot inside keeping an earlier exit; the start's `Active` set by
  the cast and by every group of the section; the start's entrance from the sections to come only.

- [x] **Task 14: the lifecycle on spells, end to end**

  **Description:** Tests only. The prove-it (the live tick against one `replayLifecycle`) through a join partway,
  a section boundary and a song's ending; a group out in two sections in a row stays out across the bar line; a
  group behind that stays out through a two-chord section; the ending and the gap as today (everyone home on the
  bar line after the outro, nobody out in the gap); a jump of many measures lands every robot where stepping would.
  `workLoop.integration.test.ts`'s cases are re-driven where a group behind now comes out.

  **Proof:** RED test where the case finds a gap in Task 13. A case that passes on its first run is proven by a
  hand-run mutant instead, named in the commit (the song form's Tasks 22 and 23 did the same).

  **Acceptance criteria:**
  - [x] Live and replayed rosters and songs are equal on every measure of the three stretches.
  - [x] A group comes out and goes home whole on one bar line: a section's, or its spell's.
  - [x] No robot is out in a gap, and no bar of a section has nobody out.

  **Verification:**
  - [x] `npx vitest run src/systems/robotSystems.test.ts src/systems/workLoop.integration.test.ts` passes.
  - [x] Mutants by hand: the entrance read from the sections to come only; the exit of a leave partway moved to the
        section's end (each fails).

  **Dependencies:** Task 13.

  **Files:** `src/systems/robotSystems.test.ts`, `src/systems/workLoop.integration.test.ts`

  **Estimated scope:** S (two test files)

  **As built (2026-12-04):** every case passed on its first run (Task 13 left no gap), so each is proven by a hand-run
  mutant. In `robotSystems.test.ts`, on world 4:18 from bar 100 (Task 13's fixture, its helpers lifted to the describe
  that both share) and world 0:0:
  - **The prove-it** ticks the live locale from 100 to 220 and, on every measure, compares the store's roster and song
    with one `replayLifecycle` from the start. Each replay is a jump of as many measures, so this is also the plan's
    "a jump of many measures lands every robot where stepping would": the tick catches nothing up itself, and replay
    is the one path a jump takes. It runs through the freelancers' join and leave partway, the verse's bar line, the
    ending, the gap and song 1's first bars.
  - **Two sections in a row:** company B (verse and last chorus whole) and company A (joins the verse partway) stay out
    across the bar line to the outro's end; world 0:0's freelancers stay out across four.
  - **A two-chord section:** world 0:0's second song, a chorus outro of two chords between its chorus and a verse
    intro. Company C is out behind through it, on one run to 297; company A, out behind in the chorus and its outro
    only, goes home on the verse intro's bar line, not the chorus outro's.
  - **Whole, on one bar line:** every robot of a group is in one state on every measure, every `Active` landing is on
    a spell's first bar and every `Docked` landing on the bar after a spell's last, and the landings are pinned.
  - **The ending and the gap:** everyone home on 208, nobody out in 208-213, somebody out on every other bar.

  In `workLoop.integration.test.ts`, on the form's own sections: a new case where the freelancer plays on behind the
  company across the intro's bar line (no fade, never in its station, the company out on the first sixteenth), and the
  ending re-driven on the form's own last chorus, laid from a shifted start so it ends the lead and 8 bars after
  measure 1 (Task 13 laid it by hand). Task 13's hand-laid boundary case stays: in this world no bar line has one group
  go in as another comes out.

  Seven mutants by hand, run against these nine cases alone, all killed: the plan's two (the entrance read from the
  sections to come only; a leave partway's exit moved to its section's end), a run never carried into the next
  section, a borrower laying only the group in front, a borrower's spells one bar past its end, the tick never writing
  the song, the tick writing the entrance the robot had. Each case fails under at least one; the work loop's
  group-behind case under the run not carried.

- [x] **Task 15: `lifecycleSim.ts` — the sims' rows on groups**

  **Description:** `tallySongRun` reads groups where it read the cast: a section's players are the robots it has a
  spell for, the chorus-against-verse row compares those, and "never cast" is a robot no section of the setlist has
  a spell for. `runSongSim` and `buildSongSimRoster` hand the env's bands through, so a sim can run under a theme.
  The always-on rows are re-stated on the new step.

  **Proof:** RED test — `src/systems/lifecycleSim.test.ts`: over the grid at 60 and 120 BPM no bar of any section
  has nobody out and nobody is out in a gap; the casts row counts a section's spelled robots; a sim under Trench's
  bands lays other maps than Classic's from the same worlds.

  **Acceptance criteria:**
  - [x] The always-on rows hold on every world of the grid.
  - [x] The loop sim and the readiness sim run on the new step with no change to their own code.
  - [x] Every pinned sim row that moves is re-pinned and named in the commit.

  **Verification:**
  - [x] `npx vitest run src/systems/lifecycleSim.test.ts` passes.

  **Dependencies:** Task 13.

  **Files:** `src/systems/lifecycleSim.ts`, `src/systems/lifecycleSim.test.ts`

  **Estimated scope:** S (one source file, one test file)

  **As built (2026-12-04):** a section's players are `spelledIn`, the ids of its groups (a spell partway counts);
  the casts row, the chorus against the verse and "never cast" read them, and the rows' names stay. The hand-built
  trace now lays each section with its groups and leaves its cast as the first group alone: song 1's verse has r2 and,
  from its third bar, r3; its chorus and outro have r0 and r1, r3, and r5 and r6. That RED was the plan's: the casts
  row, the chorus against the verse and "never cast" (4 where 1 was right) all failed on the cast. The one pin that
  moved is the hand trace's own verse, now 2 where it was 1, because the trace changed. No row the sims work out was
  pinned. The bands needed no change: Task 12 already gave `runSongSim` its `bands`, and `buildSongSimRoster` hands
  its env to `generateSongStart` as it stands, so the Trench case (other maps than Classic's on four worlds, the
  start's included) passed on its first run and is proven by mutants. The always-on rows are re-stated at 60 and 120 BPM over the grid: every bar of a section has a group out
  on it (`outOn`) and a robot out, a gap lays no groups and has nobody out. They passed on their first run (Task 13
  holds them). The loop sim and the readiness sim pass with no change to their code.

  Eleven mutants by hand, all killed: the casts row, the chorus's and the verse's sides of the comparison and "never
  cast" each read from the cast; the players as the first group only, and with a spell partway left out;
  `runSongSim`, and `buildSongSimRoster`'s start, dropping the bands; and for the always-on rows a run ending a bar
  late, a start that sends nobody out, and a borrower's spells beginning a bar in.

- [x] **Task 16: `hudLines.ts`, `songRun.harness.ts`, `types/song.ts` — `cast`'s last readers, and the field goes**

  **Description:** The `?debug` song line prints `out 7`, the robots the section has out on the bar (`outOn`), where
  it printed `cast 4` (spec §1.14). The song-run harness's first-bar rows read the robots out on a section's first
  bar. Then `LaidSection.cast` is deleted, with `layOut`'s write of it and `StartSection`'s copy. `castOf` stays:
  it is how a section's own group is found.

  **Proof:** RED test — `src/components/debug/hudLines.test.ts`: the song line reads `out 4` on the bar before a
  join and `out 7` on the bar of it; the gap's line is unchanged.

  **Acceptance criteria:**
  - [x] No source or test reads a laid section's `cast` (it no longer compiles).
  - [x] `npm run sketch:songs` still runs and prints its tables.
  - [x] The song line stays inside the overlay's 52 columns.

  **Verification:**
  - [x] `npx vitest run src/components/debug src/engine/songForm.test.ts src/systems` passes.
  - [x] `npm run sketch:songs` runs to the end.

  **Dependencies:** Tasks 14, 15.

  **Files:** `src/components/debug/hudLines.ts`, `src/components/debug/hudLines.test.ts`,
  `scripts/sketch/songRun.harness.ts`, `src/types/song.ts`, `src/engine/songForm.ts`, `src/systems/spawnSystem.ts`,
  and the test fixtures that still write `cast`

  **Estimated scope:** M (one behaviour, one deletion across four source files)

  **As built (2026-12-04):** the song line's last token is `out N`, `outOn(section, measure)`; the gap's line is
  unchanged. RED in `hudLines.test.ts`: a chorus with company `a b c d` in front for all of it and `e f g` joining on
  208 reads `out 4` on 207 and `out 7` on 208 and on its last bar. `AudioDebugHud.test.tsx`'s two song-line pins move
  from `cast 2` to `out 2`. **The 52 columns:** the widest line the grid's sims show, at 25 to 200 BPM through the
  opener and one whole setlist, is exactly 52 (`song 1 · chorusIntro 3/8 · bar 1/8 · hold 4 · out 12`), and a new case
  pins that width. A song numbered 10 or more adds a column, as it did with `cast`. The harness's first-bar row reads
  the robots out on a song's first bar (its column is now "Robots out on them"). `LaidSection.cast` is gone, with
  `layOut`'s writes, `copyOfLaid`'s copy, `StartSection`'s and `songStartState`'s; `castOf` stays and is how the
  section's own group is found (`songGroups`). The fixtures that wrote `cast` no longer do. The pins that read it now
  read the group in front, `groups[0].ids` (an `inFront` helper in `robotSystems.test.ts` and `songForm.test.ts`), and
  Task 12's "the group in front is the cast" case now reads "the group in front is `castOf`'s".

  **The harness's first-bar row moved** (a measurement, not a gate; for Checkpoint C). At 20 and 25 BPM, the tempos
  with one-bar gaps, a song's first bar after its gap has many more robots not yet Active: 345 thin first bars of 540,
  1,639 of 2,569 robots out on them, at 20 BPM (SONG_FORM's Results: 78, and 280 of 1,968); 223 bars, 1,071 of 2,621
  at 25 (49, and 178). The groups behind now play the outro out, so most of the roster is out on both sides of a
  one-bar gap and lands a bar late on the song's first bar (SONG_FORM Task 22's one-bar-gap rule). From 40 BPM up there
  are no one-bar gaps and none late. Spec §5.5's measured criteria are all met.

  Four mutants by hand, all killed: `out` read on the section's first bar, counting every group (spell or not),
  counting the group in front only, and `out` printed on the gap's line.

### Checkpoint C: the laid section and the lifecycle
- [x] `npm run build:types`, `npm run lint`, `npm test` clean (full suite; pins moved named).
- [ ] Look, `?debug` on, Kryndara (12, 68): the song line's `out` count rises partway through a long chorus or
      verse and the robots are seen to swim out for it; nobody is out in a gap. Development is still the journeys'.
- [ ] Reviewed with Crawford before Phase 4.

**Ran (2026-12-04), at `93ea408e`:** the types are clean, and lint has 0 errors (the same 4 warnings, in files this
branch does not touch). The full suite's first run died part way, on a worker's channel closing
(`ERR_IPC_CHANNEL_CLOSED`), while three sim scripts ran beside it. It reported no results. Run again alone: 377 files,
15,551 pass, 0 fail, 1 skipped, exit 0 (backlog 66's worker timeout did not come back this time). Each task's moved
pins are named in its commit and its "As built".

**The Look is left for Crawford**: it needs eyes on the robots. The sims say where to look, and that the first half
of it **cannot be seen on Kryndara**:
- **Kryndara (12, 68) lays no spell partway at 66 BPM**, the audio store's starting tempo, nor at any of the other
  tempos tried from 40 to 200 (40, 50, 60, 70, 80, 90, 100, 120, 160, 200). Its one join partway is at 20, 25 and 30
  BPM, in song 3's verse (bar 4 of 10). Through the opener and one whole
  setlist at 60, 66 and 100 BPM its `out` count never moves inside a section, and nobody is out on any bar of a gap
  (19 gap bars at 66 BPM, 31 at 100).
- **Spells partway vanish at the top of each hold band.** On the 121 grid worlds, through the opener and one
  setlist, worlds with any spell partway: 107 at 25 BPM, 80 at 40, 32 at 60, **0 at 66 and at 79**, 71 at 80, 42 at
  100, 27 at 120, **0 at 159**, 67 at 160, 44 at 200. A section's bars are fixed inside a hold band, while the edge
  lead and the least spell (`SPELL_EDGE_SECONDS`, `SPELL_MIN_SECONDS` in bars at the tempo, `sectionGroups.ts`) grow
  with it, so near the band's top no edge partway fits the rule. This is a first-cut
  number for Phase 4 and Gate A, not a change made here.
- **Where the Look can see it:** world (4, 18) at 80 BPM, from a fresh start. The opener's chorus goes from `out 8`
  to `out 12` on bar 9 of 32 (1:00 in) and back to `out 8` on bar 25 (1:48); the verse rises on bar 12 of 24
  (2:45). In the sim the robots' dockings change on those same bars. Nobody is out in its 17 gap bars.

---

## Phase 4: The numbers

- [x] **Task 17: `src/engine/sectionGroups.worlds.test.ts` — the worlds sweep**

  **Description:** Every section of the opener and one whole setlist of the 121 sim worlds, at 25, 60, 100 and 160
  BPM, laid with `openSong` and `stepSong` over the sim's roster (no docking sim, so the file stays quick). On
  every bar: the group in front is out; the rating is a whole number from 0 to 100; no group behind is out under
  its join rating except inside a dip or a borrowed section; no spell with an edge partway is under the least, and
  no edge partway is inside the lead of a section's end; every fullness is from 0 to 100 and, on a bar with no
  fade, none more than double another's; every robot of a group has the same fullness (spec §5.1).

  **Proof:** RED test where the sweep finds something. Where it passes on its first run, hand-run mutants, named in
  the commit: the edge rule on one end only; the drop left out; a weight drawn to 2.5.

  **Acceptance criteria:**
  - [x] All 121 worlds at all four tempos pass every row above.
  - [x] The file runs in under 10 seconds alone.

  **Verification:**
  - [x] `npx vitest run src/engine/sectionGroups.worlds.test.ts` passes.

  **Dependencies:** Tasks 11, 12.

  **Files:** `src/engine/sectionGroups.worlds.test.ts`

  **Estimated scope:** S (one test file)

  **As built (2026-12-04):** 28 cases (seven rows at each of the four tempos), every one passed on its first run, so
  the proof is hand-run mutants, all killed: the edge rule on the start only, and on the end only (each fails the
  edge row at every tempo); the drop left out (the same row); a weight drawn to 2.5 (the "no more than double" row
  at every tempo). Two more, beyond the plan, to show the other rows can fail: a group behind wanted 5 under its
  join rating (the join row) and the group in front out one bar short (the front row). The file takes 4 s alone,
  1.4 s of it tests. Where the plan's rows needed reading:
  - **"Except inside a dip"** also lets through the bars a squared edge adds: a spell squared to a section's first or
    last bar is out under its join rating there. The row allows a bar under it when a wanted bar is on each side, or
    when the spell starts (ends) on the section's first (last) bar and the bar is inside the lead of it.
  - **The join rating** is read from `typeRollOf` by the group's place among `songGroups`' groups behind, and each
    group behind must be wanted on a bar of its spell. The group in front is checked against `castOf`, not
    `layGroups`.
  - **The lead and the least** are checked in seconds at the section's tempo (24 and 36), not through `barsFor`.
  - Two rows the plan does not list, cheap to add: a gap has no groups and nobody out on its bars; no section lays
    more groups than its song has, and no robot is in two.
  - Each tempo asserts it laid all 121 worlds and found spells partway to check, so the edge row is never empty.

- [x] **Task 18: `melodyDevelopment.ts` — `positionAtFullness` and `levelAtFullness`**

  **Description:** `FULLNESS_AS_WRITTEN` (25, his: Q7) in `constants/index.ts`. `positionAtFullness(fullness,
  maxIntensity, calmLimit)`: 0 at 25; under it, `−round((25 − fullness) ÷ 25 × calmLimit)`; over it,
  `round((fullness − 25) ÷ 75 × maxIntensity)` (spec §1.7). `levelAtFullness(fullness)`: `(fullness − 25) ÷ 25`
  under 25 and `(fullness − 25) ÷ 75` over it, so −1 at 0, 0 at as written and 1 at 100. Both read the constant,
  not the number. Pure. No caller yet; Task 20's notes row and Task 24 read them.

  **Proof:** RED test — `src/engine/melodyDevelopment.test.ts`: 0 at 25, minus the calm limit at 0, Max Intensity
  at 100, whole and never turning back between; a Max Intensity of 0 gives a negative position under 25 and 0 from
  25 up; a one-note melody (a calm limit of 0) stays at 0 below 25; the level is −1, 0 and 1 at 0, 25 and 100 and
  never turns back between.

  **Acceptance criteria:**
  - [x] The position is a whole number, never `−0`, rounded alike on both sides of as written.
  - [x] The calm side is not capped by Max Intensity.
  - [x] The cases name `FULLNESS_AS_WRITTEN` where they mean it, so a moved number re-pins in one place.

  **Verification:**
  - [x] `npx vitest run src/engine/melodyDevelopment.test.ts` passes.
  - [x] Mutant by hand: the calm side capped at the smaller of Max Intensity and the calm limit (fails).

  **Dependencies:** None.

  **Files:** `src/engine/melodyDevelopment.ts`, `src/engine/melodyDevelopment.test.ts`, `src/constants/index.ts`

  **Estimated scope:** XS (one constant, two functions)

  **As built (2026-12-04):** as planned, RED first (26 cases failed on the missing exports and constant), 26 cases.
  "Rounded alike on both sides" is read as **a half rounds away from as written**: the calm side is
  `0 − round(…)`, so −2.5 is −3 as 2.5 is 3, and a 0 there is never −0. One case pins `FULLNESS_AS_WRITTEN` at 25;
  every other case reads the constant, so moving it re-pins that case alone. Mutants by hand, 5, all killed: the
  plan's (the calm side capped by Max Intensity), the calm side rounded toward plus infinity, the calm side negated
  (−0), the level's calm side over 75, and the busy side over 100.

- [x] **Task 18b: `audioBudget.ts` — the group in front is admitted before the rest (Q5)**

  **Description:** `AdmissionRanks` gains an optional `frontIds`, and `reconcileSounding` a rank for it between a
  Highlight and an Auto robot (spec §1.12, A22). A robot of the group in front that is not sounding takes a free
  slot, else the slot of the newest Auto robot; one that finds only the group in front, Highlights and Solos waits,
  first come first served. A Highlight may now put out a robot of the group in front once no Auto robot is left,
  and a Solo either. A falling cap puts out the newest of the lowest rank first, as today. An id in two lists takes
  its highest rank; one that is not eligible is ignored. Pure. No caller hands `frontIds` in until Task 30b, so
  the live order is unchanged by this commit.

  **Proof:** RED test — `src/utils/audioBudget.test.ts`: at a cap of 4 with four Auto robots sounding, three
  robots of the group in front arriving put out the three newest and sound; with the four slots held by the group
  in front, a fifth of it waits; a Highlight and a Solo still outrank it; a falling cap puts out Auto, then the
  group in front, then Highlight, then Solo; the same input twice returns `previous` itself.

  **Acceptance criteria:**
  - [x] With no `frontIds`, or an empty list, every existing case passes unmodified.
  - [x] The doc comment's numbered steps are brought up to the four ranks.

  **Verification:**
  - [x] `npx vitest run src/utils/audioBudget.test.ts src/systems/audioBudgetSystem.test.ts` passes.
  - [x] Mutant by hand: the group in front ranked with the Auto robots (the first case fails).

  **Dependencies:** None.

  **Files:** `src/utils/audioBudget.ts`, `src/utils/audioBudget.test.ts`

  **Estimated scope:** S (one function's ranks, its test)

  **As built (2026-12-04):** as planned, RED first (6 of the 14 new cases failed: the group in front read as Auto; the
  other 8 hold today too, such as a front robot taking a free slot). The ranks are now 0 to 3 (Auto, the group in
  front, Highlight, Solo), and `admit` runs a third time for the group in front after Solo and Highlight, so the one
  loop gives every rank its "evicts only the ranks below it". Beyond the plan's cases: a front robot never puts out a
  Highlight or a Solo; a later Auto arrival never puts out a front robot; a front id that is not eligible is
  ignored; `frontIds: []` and `frontIds: undefined` each give what no `frontIds` gives on four of today's inputs; and
  a fourth random property check beside the three-way one (a waiting Solo means all Solos, a waiting Highlight all
  Solos and Highlights, a waiting front robot no Auto; never over the cap; work-conserving; a fixed point). Mutants
  by hand, 4, all killed: the plan's (the group in front ranked with Auto), `admit(FRONT)` left out, the group in
  front ranked over a Highlight, and a Highlight still putting out Auto robots only. Nothing mocks `audioBudget`,
  and no caller hands `frontIds` in yet (Task 30b).

- [x] **Task 19: `src/systems/busyRun.ts` — the busy run's tallies: the maps, who is out, the joins**

  **Description:** A new module beside `lifecycleSim.ts`. `tallyBusyRun(worlds, bands)` over `runSongSim`'s worlds
  at one tempo, the first half of spec §5.3's rows: the song maps (the share that climb, hold level and fall; the
  share with two, three and four points; the first and last rating, median and range); the done-when in numbers
  (of songs with two choruses, the share whose last chorus has a higher average rating than its first, and a higher
  total fullness; the place in each shape that holds the song's highest rating, as a spread); who is out (the share
  of bars with one, two, three and four groups out; robots out on a bar, median and most; the share of bars over 4,
  8 and 12); joins and leaves partway (how many a song; the share of verses and choruses long enough to have one;
  the shortest spell in seconds; fades against in at full).

  **Proof:** RED test — `src/systems/busyRun.test.ts`: on two small hand-checked worlds each row equals the count
  worked by hand from their laid sections; a tally over worlds at two tempos throws, as `tallySongRun` does.

  **Acceptance criteria:**
  - [x] Every share is from 0 to 1 and each set of shares adds to 1.
  - [x] The tally reads the frames' laid sections and the songs only: no store, no clock.

  **Verification:**
  - [x] `npx vitest run src/systems/busyRun.test.ts` passes.

  **Dependencies:** Tasks 11, 15.

  **Files:** `src/systems/busyRun.ts`, `src/systems/busyRun.test.ts`

  **Estimated scope:** M (one new module, its test)

  **As built (2026-12-04):** RED first (the module missing), 19 cases. `tallyBusyRun(worlds, bands)` returns one
  `BusyRunRow` at the worlds' tempo: `songs`; `maps` (`direction`, `points`, `first`, `last`); `chorusesRise`;
  `peaks`; `out` (`bars`, `groups`, `robots`, `overCaps`); `partway` (`joins`, `leaves`, `longEnough`,
  `shortestSeconds`, `fades`, `inAtFull`). Spreads are lifecycleSim's `SongRunSpread`. Readings the plan left open,
  each Claude's:
  - **Whole songs only,** the opener among them, as `tallySongRun` reads them; gaps out of every bar count.
  - **"The share that climb, hold level and fall"** is read off the song map's ends (`songMapOf` again, with the
    bands handed in), not the drawn direction, which `songMapOf` does not hand back. No theme's low band reaches its
    high band, so the two are the same.
  - **"A higher total fullness"** is the last chorus's average over its bars of the groups out added together, each
    group once, against the first's. "Two choruses" is two or more, the first against the last.
  - **The place of the highest rating** is the section whose bars hold the song's highest rating, the first such
    section on a tie, counted by its index in the shape.
  - **"Over 4, 8 and 12"** is more robots out than each Robot Load preset's cap sounds (Light 4, Standard 8, Full 12,
    read from `AUDIO_LOAD_PRESETS`). With twelve robots, over 12 is always 0.
  - **Joins and leaves a song** are two spreads: spells that start partway and spells that end partway. "Long enough
    to have one" is a verse or chorus of the lead plus the least spell in bars or more (15 at 60 BPM). The shortest
    spell is over spells with an edge partway, `null` with none.
  The test's worlds are three hand-laid ones on keys 2:7, 3:7 and 1:7, under bands whose maps have exact ends (a climb
  30 to 80, a fall 80 to 30, a level song 55); a precondition case pins the four maps they read. Mutants by hand, 12,
  all killed (two only after World C was added for them): climb and fall swapped; the song after the setlist counted
  whole; fullness added by robot; "fuller" read off the rating; the second chorus for the last; the last place on a
  tie; over a cap read as at or over; long enough read as more than the bars; the longest spell for the shortest;
  fades and in at full swapped; a leave counted as a join; robots out counted by group.

- [x] **Task 20: `busyRun.ts` — the tallies: how thin, the notes, own melodies, the phone**

  **Description:** The second half of spec §5.3's rows, and `formatBusyReport(rows)` as markdown tables for
  Results. How thin it is: each group's fullness as a spread; the share of group-bars at as written
  (`FULLNESS_AS_WRITTEN`) or over, by song and over all; the share of songs in which no group ever reaches it; the
  fullness on a song's first bar, as a spread (§1.6's price, Q7). Notes a bar, by bracket:
  each robot out plays its home melody (composed as `melodyDevelopment.worlds.test.ts` composes it) developed at
  `positionAtFullness` of its group's fullness, its own Max Intensity and calm limit. A join's thinning: on the bar
  a group joins, how far the fullness of the groups already out falls. By seat or own: the share of spells of a
  company behind on its own melodies, by where in the bracket it joined. The phone (Q5): at a cap of 4 and of 8,
  `reconcileSounding` run bar by bar over who is out with the section's group in front handed in: how often a robot
  of a group behind is put out for the group in front (a song, and as a share of section starts), and how often a
  robot of the group in front still waits.

  **Proof:** RED test — `src/systems/busyRun.test.ts`: on the two hand-checked worlds each row equals the count
  worked by hand; the notes row rises with the bracket on a hand-built section; the report has a table a row group
  and a line for every tempo handed in.

  **Acceptance criteria:**
  - [x] The notes row reads no engine module but `melodyDevelopment.ts` and the melody composer.
  - [x] The phone row is the real admission (`orderByArrival`, then `reconcileSounding` with `frontIds`), not a
        count worked beside it.
  - [x] `formatBusyReport` prints nothing but what the rows hold: no number is worked out in the harness.

  **Verification:**
  - [x] `npx vitest run src/systems/busyRun.test.ts` passes.

  **Dependencies:** Tasks 18, 18b, 19.

  **Files:** `src/systems/busyRun.ts`, `src/systems/busyRun.test.ts`

  **Estimated scope:** M (five rows and a formatter)

  **As built (2026-12-04):** RED first (the suite failed on the missing exports), 18 new cases (37 in the file).
  `BusyRunRow` gains `thin` (`fullness`, `asWritten` with its `at`, `overAll` and `bySong`, `neverAsWritten`,
  `firstBar`), `notes` (one spread a bracket, 0–33 to 76–100), `joinThinning` (`fades`, `inAtFull`), `own`
  (`spells`, `share`, `byPlace` in thirds) and `phone` (one a cap: `putOut`, `startsPuttingOut`, `frontWaits`).
  `formatBusyReport(rows)` prints ten tables: the song maps, the choruses, the peaks (a line a tempo and shape, places
  by section index from 0), who is out, the spells partway, how thin, notes a bar, a join's thinning, by seat or own,
  the phone (a line a tempo and cap); every other table has a line a tempo. Decisions the plan left open, each Claude's:
  - **`tallyBusyRun` takes a third argument,** `playersOf` (`BusyPlayersOf`): each world's robots as the notes row
    plays them, so a hand-laid world hands in its own. `simPlayersOf(world)` is runSongSim's: the roster baseline at
    each roster index (a member's fields its founder's), `generateCompositionSeed` (exported, so used rather than
    mirrored), `composeRobotMelody` on the world's key, its Max Intensity, and the floor at the loaded theme's bpm top,
    its seed and its octave range, as the engine hands them in. No `variation`: the counts do not read it. The players
    are the loading context's, Classic in the harness, so under a theme the notes row is Classic's melodies on that
    theme's songs. A robot out with no player throws.
  - **How thin:** a group-bar is a group on a bar it is out; "at as written or over" is 25 itself and up. "By song" is
    each whole song's share, as a spread. "The fullness of a song's first bar" is every group out on it, not the group
    in front alone and not their total.
  - **Notes a bar** is the count of the developed events (a home melody is one bar), summed over every robot out,
    filed by the bracket of the bar's rating.
  - **A join's thinning** is in points: each group out on the bar before a join partway and on the join's bar, the
    first less the second, fades and joins in at full apart.
  - **By seat or own** counts a group behind with any company's robot in it (castGroups' "elsewhere" can be a company
    with freelancers; a freelancers' group is left out, Phase 2's flag), in a section that lays its own groups (a
    borrower's are copies of its neighbour's roll). Its place is the rating on the spell's own first bar, from the
    bracket's floor (0) to its top (1), the line `ownOddsAt` runs on; that bracket arithmetic was repeated in
    `busyRun.ts`, since `sectionGroups.ts` did not export it. Since the five-axis review it does, and the busy run
    imports it (Results, "The five-axis review").
  - **The phone** runs on who is out by the laid section (`outOn`), in roster order, not on the sim's docking: a late
    member or a robot swimming home holds no slot here (the readiness rows count those). The caps are the Light and
    Standard presets' (4 and 8). A robot put out was sounding before the bar, is still out on it, and is not sounding
    after; with the cap held and no Solo or Highlight, only the group in front puts one out. "A song" is a spread of
    each whole song's count; "a share of section starts" is the starts on which one is put out; "still waits" is the
    share of bars on which a robot of the group in front is not sounding.
  The test's worlds grow companies (a, c, q, r1) and `own` on four groups behind; four more small worlds take one row
  each: D (a mixed group, a freelancers' group and a borrower; a song never at as written), F (a bar in each bracket;
  the notes rise 3, 5, 9, 14, 21), G (the phone: four put out, 2 of 3 starts, a front of six waiting 4 bars at a cap
  of 4), H (a join's own place read on its own bar), K (a freed slot goes to the robot that waited longest). Mutants
  by hand, 25: 24 killed; the 25th (a bracket's top read as the next bracket's) broke the suite on a crash in the own
  row rather than failing a case, and its notes-only twin is killed.

- [x] **Task 21: `scripts/sketch/howBusy.harness.ts`, `package.json` — the busy run, and the song run again**

  **Description:** The harness: `runSongSim` over the 121 worlds at 25, 60, 100 and 160 BPM under Classic, then
  under each of the thirteen themes, each tallied and printed by `formatBusyReport`. `"sketch:busy"` in
  `package.json`, in `sketch:songs`'s form. Run it, and run `npm run sketch:songs` again for the song lengths, the
  players and the readiness rows on the new step (late members and turn-backs at 20, 110 and 200 BPM). The tables
  go into Results under "Gate A", beside the success criteria of spec §5.5 each marked met or missed.

  **Proof:** Run — `npm run sketch:busy` and `npm run sketch:songs`, their output in Results. No test: a harness
  prints, it asserts nothing.

  **Acceptance criteria:**
  - [x] Results holds every row of spec §5.3's busy run under Classic, and the map and thinness rows for each
        theme.
  - [x] Each §5.5 number is stated beside its bar: 70 % of two-chorus songs with a fuller last chorus; three places
        or more for the highest rating in each shape; notes a bar rising bracket to bracket at the median; 0 late
        members and 0 turn-backs, or the difference flagged.
  - [x] The share of group-bars at as written or over, the fullness of a song's first bar, and the phone's counts
        at 4 and 8 are called out: they are what his answers to Q7 and Q5 are read against.

  **Verification:**
  - [x] Both commands run to the end with no error.
  - [x] `npm test` does not run either harness.

  **Dependencies:** Tasks 2, 17, 20.

  **Files:** `scripts/sketch/howBusy.harness.ts`, `package.json`, `docs/tasks/HOW_BUSY.md` (Results)

  **Estimated scope:** S (one harness, one script line, the tables)

  **As built (2026-12-04):** No test, as the Proof says; the run's tables are in Results under "Gate A", every
  §5.5 measured number MET. `npm run sketch:busy` runs the harness alone through `vitest.sketch.config.ts`, as
  `sketch:songs` does; `npm test` runs neither harness, since `vitest.config.ts`'s two projects include only `src/**`
  tests and `scripts/**/*.{test,spec}.mjs`. Decisions the plan left open, each Claude's:
  - **One case for Classic, then one a theme.** Classic's case prints `formatBusyReport`'s ten tables and spec
    §5.5's three measured criteria, each MET or MISSED by comparing the rows' numbers with the spec's bars (70 %, 3
    places, a rising median); nothing else is worked out in the harness. Each of the thirteen themes (`it.each`)
    prints the maps and thin tables, the two the acceptance names. The players are composed once a world
    (`simPlayersOf`, kept by world key) and reused at every tempo and under every theme: they read the loading
    context, which is Classic in the run, and only the notes row reads them.
  - **A turn of the event loop after each case.** The first run, one long case, printed every table but exited 1
    on two "Timeout calling onTaskUpdate" errors (backlog 66's): two minutes of synchronous work never let the worker
    read the runner's replies. One case a theme alone did not stop it; `afterEach` waiting on a `setTimeout(0)` did,
    and the run exits 0. It is a harness's wait, not musical timing.
  - **The theme tables in Results are a line a theme for the maps.** A scratch script checked each theme's four map
    rows were the same before folding them; the thin rows are copied a line a tempo. Classic's ten tables are copied
    as printed.
  - **The song run** is copied for the rows the task names (the song lengths, the players, the first bars after a
    gap, the loop sim's readiness) and its own criteria; its cast-by-section and time-out-before-turning tables are
    left in its output.

### Checkpoint D = Gate A: the numbers (stop)
- [x] `npm run build:types`, `npm run lint`, `npm test` clean (full suite).
- [x] Results holds Gate A's tables and each §5.5 number against its bar.
- [x] **Crawford reads the run** and keeps or moves the first cuts of spec §7.3: the theme rows, the point odds
      and bends, the leans and tilts, the join brackets' use, the take, the two spell lengths, the fade's odds, the
      own odds. With it he reads his two changed answers against the numbers: Q7 ("as written" at 25: how often a
      group is at it or over, and how full a song's first bar is; the theme's low band is the lever if openings
      should be thin) and Q5 (how often the new rank puts a robot out). Nothing is heard as intended yet. **Stop
      here.** *(2026-12-05, after Phase 6: "all sounds good". Every first cut kept; see Results, "Gate A
      decisions".)*

**Ran (2026-12-04), at `b277b634`:** the types are clean, and lint has 0 errors (the same 4 warnings, in files this
branch does not touch). The full suite's first run, alone, took 380 s, against about 250 s usually. It failed 7 tests,
every one on a timeout, and caught 6 of backlog 66's "Timeout calling onTaskUpdate" errors:
- `AudioEngine.test.ts`, an `afterEach` hook at 10 s;
- `spawnSystem.evenDraws.test.ts`, at 30 s;
- `workSites.test.ts`, `EnvelopeSections.test.tsx`, `fluidDecor.test.ts`, `jobDecor.test.tsx` and
  `WorldView.test.tsx`, each at 5 s.

None of the seven files is one this phase touched. Run alone, the seven pass: 757 tests, exit 0. The full suite run
again is clean: 379 files, 15,656 pass, 0 fail, 1 skipped, no errors, exit 0, 269 s. Results holds the busy run's
tables and the song run's under "Gate A", with each §5.5 number beside its bar, every one MET.

**What Crawford reads** is in Results, under "Gate A": first "What Q7 and Q5 are read against", then "Worth his
eye". §7.3's first cuts are unchanged, and Task 22 waits on his word.

- [x] **Task 22: his picks, pinned**

  **Description:** Each number Gate A moved is changed where it lives (`constants/index.ts`, `songTables.ts`,
  `classic.ts`, `themes.ts`), the tests that pin it are re-pinned old to new, and both runs are made again. His
  words and the new tables go into Results under "Gate A decisions" and "Task 22", and into spec §7.3. If he moves
  nothing, this task records that and re-runs nothing. A change to the brackets, the two allowances or the "no
  more than double" limit is his alone to make (spec §3).

  **Proof:** RED test for each moved number that a test pins (the test is moved first and fails on the old number).
  Run for the rest.

  **Acceptance criteria:**
  - [x] Every number in Results' "Gate A decisions" is the number in the code.
  - [x] The worlds sweep and the always-on sim rows hold on the moved numbers.

  **Verification:**
  - [ ] `npx vitest run src/engine src/systems src/data/bands` passes.
  - [ ] `npm run sketch:busy` run again, its tables in Results.

  **As built (2026-12-05):** He moved nothing, so by the task's own rule it records that and re-runs nothing; the
  two Verification boxes stay unticked because neither was run for it. The numbers in the code are Gate A's, and
  the busy run was made again anyway by Task 40 on Tasks 1 to 39, matching Gate A row for row (Results, "Task 40").
  Spec §7.3 says the first cuts were kept.

  **Dependencies:** Gate A.

  **Files:** whichever of `src/constants/index.ts`, `src/data/songTables.ts`, `src/data/bands/classic.ts`,
  `src/data/bands/themes.ts` and their tests his picks touch; `docs/specs/HOW_BUSY.md`, `docs/tasks/HOW_BUSY.md`

  **Estimated scope:** S (numbers and their pins)

---

## Phase 5: Fullness in the engine

- [x] **Task 23: `melodyDevelopment.ts` — `developmentOptionsOf` and `groupPath`**

  **Description:** `developmentOptionsOf(robot, bpmTop)`: what is left of `robotJourney` (spec §1.13): the floor
  from the robot's attack at `bpmTop`, its composition seed, its octave range (absent when it has none) and its Max
  Intensity (absent reads as `DEFAULT_JOURNEY_MAX_INTENSITY`). `groupPath(worldKey, companyId, place)`: the
  variation `developMelody` reads, keyed on the robot's company in this world (the fleet's for a freelancer) with
  the song's place as its trip (§1.7). `DevelopmentVariation` keeps its shape; its doc comment says what the two
  fields now mean. No caller yet.

  **Proof:** RED test — `src/engine/melodyDevelopment.test.ts`: the four options from a stored robot, each default
  included; two robots of one company with one rhythm, developed at one position on one place, make the same
  changes; another place gives another order; a freelancer's path is the fleet's, and two companies' paths differ.

  **Acceptance criteria:**
  - [x] `developMelody`'s own cases pass unmodified: no change, split, fill, jump, shift or tie is touched.
  - [x] `developmentOptionsOf` gives the floor, seed and range `robotJourney` gives today for the same robot.

  **Verification:**
  - [x] `npx vitest run src/engine/melodyDevelopment.test.ts src/engine/melodyDevelopment.worlds.test.ts` passes.

  **Dependencies:** None.

  **Files:** `src/engine/melodyDevelopment.ts`, `src/engine/melodyDevelopment.test.ts`

  **Estimated scope:** S (two functions)

  **As built (2026-12-04):** Eleven cases, RED on the two missing exports, then green; six hand-run mutants killed
  (the path keyed without the place, the company or the world; Max Intensity's default moved; the octave range
  always handed on; the floor read at a fixed bpm top). Decisions the plan left open, each Claude's:
  - **`developmentOptionsOf` hands back `RobotDevelopment`,** the development options plus `maxIntensity`, with no
    `variation`: the path is handed in apart (`groupPath`), as the part is. Its input type is `DevelopmentInputs`,
    `robotJourney`'s less the Journey setting and the company.
  - **"The same changes" is the same rhythm.** The orders come from the path alone, so two members of one company
    split, fill and tie the same notes; the shifts' directions stay each robot's own (`${seed}:development:${trip}`,
    unchanged), so their pitch steps may differ, as on a shared journey today.
  - **The parity case reads `robotJourney`,** so Task 33 deletes it with the walk (its title says so).

- [x] **Task 24: `melodyRegistry.ts` — a robot's bar from its part**

  **Description:** `entriesForStep` gains `parts` (the measure's parts by robot id) and `place`. `barOnMeasure`
  reads the robot's part where it read `journeyAt`: the position from `positionAtFullness` (the part's fullness,
  the robot's Max Intensity, its melody's calm limit), the level from `levelAtFullness`, the path from `groupPath`.
  A robot with no part, a Click Track robot and a robot the store does not hold play what is registered at level 0
  (A14). The developed bar is kept under the position, the options and the path, as today's is under the trip. A
  chair's bar is its lead's bar at the lead's part, with the chair's own floor. The registry imports nothing from
  `melodyJourney.ts` after this. `stepNotes` passes an empty map and place 0, so until Task 25 the branch plays
  every melody as written; `AudioEngine.test.ts`'s cases that drove a journey are removed or re-driven here, named
  in the commit, and the leads harness's cost `it` takes the new arguments.

  **Proof:** RED test — `src/engine/audioEngine/melodyRegistry.test.ts`: a robot's bar is its home melody at a
  fullness of 25 (`FULLNESS_AS_WRITTEN`), thinned below it and developed above it to its Max Intensity; a robot at
  Max Intensity 0 thins under it and plays as written from it up; two members of a seeded company at one fullness make the same rhythm
  changes; the entries carry the fullness's level and the robot's floor, whatever its Max Intensity (A13); a chair
  follows its lead's bar at the company's fullness; a robot with no part plays its home bar at level 0; a developed
  bar is rebuilt when the fullness moves the position and is the same object when it does not.

  **Acceptance criteria:**
  - [x] The registry reads no store and no clock, and the engine hands it everything.
  - [x] An edit to Max Intensity is heard on the robot's next bar (the kept key holds the position).
  - [x] Roadmap 99's seat cases pass with the new arguments and no other change. (Four of them found a developed
        bar on a journey's measure; those four now find it at a fullness, which is the change this task makes.)

  **Verification:**
  - [x] `npx vitest run src/engine/audioEngine/melodyRegistry.test.ts src/engine/AudioEngine.test.ts
        src/engine/AudioEngine.floor.test.ts` passes, and every test file that mocks `melodyRegistry.ts` is run.
  - [x] Mutant by hand: the calm side capped by Max Intensity (fails).

  **Dependencies:** Tasks 18, 23.

  **Files:** `src/engine/audioEngine/melodyRegistry.ts`, `src/engine/audioEngine/melodyRegistry.test.ts`,
  `src/engine/AudioEngine.ts`, `src/engine/AudioEngine.test.ts`, `scripts/sketch/companyLeads.harness.ts`

  **Estimated scope:** M (one module's read, its test, the engine's call)

  **As built (2026-12-04):** RED first: the registry file's new describe (thirteen cases), one new chair case (it
  follows its lead's part, not its own) and its five cases moved from a journey to a part failed, 19 of 41, each on
  the part being ignored, then passed. Eight hand-run mutants
  killed: the plan's (the calm side capped by Max Intensity), the level held at 0, a chair reading its own part, the
  kept key without the path or the floor, the path without the company, a seated robot's floor from its lead, the
  octave range left off the changes. No other test file mocks the registry. What moved, each Claude's:
  - **The registry's test file mocks `developMelody`** (a wrapper, as it already wraps `chairEvents`), so its cases
    count the builds: once while the position holds, again when the fullness moves it, and the four kept positions.
  - **A chair whose lead has no part sings the lead's home bar,** whatever its own part, since a chair's bar is its
    lead's at the lead's part.
  - **`AudioEngine.test.ts` loses the journey's contract in the engine,** 19 cases of its 22 that found a measure
    on a journey: every measure plays its own position; the five store edits (Max Intensity, Journey, the company, the
    attack, the octave range); two robots on one key; the max time; a company at two depths; reading m, m+1, m; the
    four kept positions; the calm limit; the accents, rests and marks on both sides; the performance's calm, three
    busy and ramp cases. The store edits, the kept positions and the one-build read are re-driven by parts in the
    registry's file (Journey's edit has no part to play: Task 33 takes the setting out); the calm limit is
    `positionAtFullness`'s own (Task 18); the accents, marks and the performance are re-driven through the measure's
    read in Task 25. The block keeps three cases: the click track as it was, and two rewritten for no parts (every
    robot plays as written at any Max Intensity, with no build; the performance left as written at Max Intensity 0
    and 16). Its four `JOURNEY_*` imports went with the cases.
  - **The engine's `NO_PARTS` and place 0** live beside `seatsOn` until Task 25 replaces them with the measure's read.
  - **The leads harness's cost `it`** passes no parts and place 0, so it times the registry as it read before.

- [x] **Task 25: `AudioEngine.ts` — `stepNotes` reads the measure's laid section**

  **Description:** `sectionOn(measure, world)`: the locale's own section while the measure is inside it, else
  `stepSong` from it at the engine's tempo with the roster and `currentSongBands()`; none with no song.
  `readsForMeasure` takes `seatsForMeasure`'s place: for the last two measures read, the seats, `partsAt` of the
  section and the song's place (`MeasureRead`), worked out on the measure's first read and cleared by `killAll`.
  `stepNotes` hands the parts and the place to `entriesForStep`; `takeBusLifts` reads the same seats. The level the
  performance follows is now the fullness's (the three `JOURNEY_*` performance constants are read as before). From
  this commit the live world plays by fullness.

  **Proof:** RED test — `src/engine/AudioEngine.test.ts`: `stepNotes` on a measure inside the locale's section
  plays each robot at its group's fullness; on a measure one ahead of the lifecycle's tick it lays the next section
  itself, and that section equals the one the tick then writes; under an installed theme it lays that theme's map;
  a robot outside every group plays as written; with no song every robot plays as written; a busy group's notes
  are shorter and its accents deeper, a sparse group's notes quieter.

  **Acceptance criteria:**
  - [x] One store read a step, as today; the section is laid at most once a measure.
  - [x] The trigger and the note cloud's early announcement read the same parts for a measure.
  - [x] The notes go through `scheduleNote` with `MIN_LEAD`; no timer and no new node.

  **Verification:**
  - [x] `npx vitest run src/engine/AudioEngine.test.ts src/engine/AudioEngine.floor.test.ts
        src/engine/noteEvents.test.ts` passes, and every test file that mocks `AudioEngine.ts` is run.
  - [x] Mutant by hand: `readsForMeasure` keeping one measure (the early-read case fails).

  **Dependencies:** Tasks 11, 12, 24.

  **Files:** `src/engine/AudioEngine.ts`, `src/engine/AudioEngine.test.ts`

  **Estimated scope:** M (one source file, the engine's read and its memo)

  **As built (2026-12-04):** RED first: a new describe in `AudioEngine.test.ts`, twelve cases, all failed on the
  robot playing as written where its part says otherwise, then passed. A thirteenth, at 200 BPM (the section laid
  ahead at the engine's own tempo), was added after the code and is proven by its mutant. Nine hand-run mutants killed:
  the plan's (`readsForMeasure` keeping one measure: this task's early-read case and roadmap 99's both fail), the
  section laid ahead with an empty roster, with Classic's bands, at 120 BPM, never laid ahead (the locale's own
  section only), the place held at 0, no memo, `killAll` keeping the reads, and no parts handed in. Run: the engine,
  floor, note-event and registry files, the eight files that mock `AudioEngine.ts`, and `spawnSystem.test.ts` and
  `worldTransition.test.ts`, which drive the real step. What moved, each Claude's:
  - **The oracle is the real modules,** read from the graph the engine reads: `partsAt` for the part, then
    `developmentOptionsOf`, `positionAtFullness`, `groupPath` and `developMelody` for the bar, at
    `levelAtFullness`. The cases cover the proof line and bring back what Task 24 took out: the accents, rests and marks
    on both sides (each searches for a company of one whose path takes the changes in the written order, as the
    journey's searched for a measure), and the performance's calm, busy, accent, floor and ramp cases, each at a
    fullness. The busy cases use Max Intensity 0, so the bar stays as written and only the group's level moves (A13).
  - **"With no song every robot plays as written"** is the Task 24 block's first case, retitled: its locale has no
    song. A `killAll` case for the reads sits beside roadmap 99's for the seats.
  - **Two roadmap 97 chord fixtures were partial laid sections** (no `map`, `take` or `groups`, passed as `unknown`),
    so `partsAt` threw on them. Completed to the full shape: the chorus with no groups, the gap as a gap is laid.
  - **`worldTransition.test.ts`'s R5 case** (a melody registered in a rebuild keeps its motif accents) read measure 0
    of a real world, where the opener now gives some robots a part. It takes the song off the locale before the read,
    so it reads the registration and not the song.
  - **The chord's own read is unchanged:** `chordRowAt` still steps the song itself each step. Inside the locale's
    section that lays nothing; one ahead of the tick it hits the song form's memo.

- [x] **Task 26: `companySeats.ts` — `seatsAt(roster, onOwn)`**

  **Description:** `seatsAt` takes an optional set of robot ids and gives none of them a seat (spec §1.8). The
  members of a company that are not in the set are seated among themselves, in roster order, as today. With no set
  the seats are today's exactly.

  **Proof:** RED test — `src/engine/companySeats.test.ts`: a company wholly in the set has no seats; with no set,
  today's seats; a member moved in mid-section (not in the set) is a lead alone and names itself.

  **Acceptance criteria:**
  - [x] Every existing `seatsAt` case passes unmodified.
  - [x] A robot in the set is absent from the map, not seated with a role of its own.

  **Verification:**
  - [x] `npx vitest run src/engine/companySeats.test.ts src/engine/companySeats.worlds.test.ts` passes.

  **Dependencies:** None.

  **Files:** `src/engine/companySeats.ts`, `src/engine/companySeats.test.ts`

  **Estimated scope:** XS (one parameter)

  **As built (2026-12-04):** RED first: a new describe of six cases, the proof's three plus three more: the members
  not in the set sit among themselves in roster order, the set reaches no other company, and a robot in the set is
  absent whether it is out, docked or a freelancer. Five failed on the set being ignored; the sixth (no set or an empty
  one gives today's seats) passed before and after, as it should. Then all 60 of the two files passed. Three hand-run
  mutants killed: a robot in the set seated as a lead of its own, one still counted in its company's round, and the
  set ignored. No caller hands a set in until Task 27.

- [x] **Task 27: `AudioEngine.ts`, `useIsChair.ts` — a company on its own melodies has no seats**

  **Description:** The measure's read seats the roster with `seatsAt(roster, ownIds(section))`, so a company behind
  that rolled its own melodies plays each member's own bar and its lead is not lifted. `useIsChair` reads the same:
  `seatsAt` over the active locale's roster with `ownIds` of the locale's playing section. The group in front, when
  it is a company, sings by seat every time (roadmap 99's rule, now the group in front's alone).

  **Proof:** RED test — `src/engine/AudioEngine.test.ts`: a company behind laid `own` plays its members' own notes,
  none of them its lead's, and its lead's bus carries no lead lift; a company behind not laid `own` sings by seat
  with its lead lifted; the company in front sings by seat. `src/hooks/useIsChair.test.ts` (new): a member of a
  company on its own melodies is no chair, a second member of the company in front is, and the answer flips on the
  section's first bar.

  **Acceptance criteria:**
  - [x] The screen's dim and the sound read one function with one set.
  - [x] A robot moved into a company on its own melodies mid-section plays its own melody too.
  - [x] `useIsChair` still hands back one boolean and re-renders only on a flip.

  **Verification:**
  - [x] `npx vitest run src/engine/AudioEngine.test.ts src/engine/AudioEngine.floor.test.ts
        src/hooks/useIsChair.test.ts src/components/panels/screen/screens/RobotScreen.test.tsx` passes.

  **Dependencies:** Tasks 25, 26.

  **Files:** `src/engine/AudioEngine.ts`, `src/hooks/useIsChair.ts`, `src/engine/AudioEngine.test.ts`,
  `src/hooks/useIsChair.test.ts`

  **Estimated scope:** S (two source files, a line each)

  **As built (2026-12-04):** RED first, in both files.
  - `AudioEngine.test.ts`: four cases. They sit inside roadmap 99's integration describe, whose voices record their
    bus writes, so the lead's lift is read there (the proof line's file). Two cases failed on the set being ignored:
    a company behind laid `own` (its second member sang as a chair), and a robot moved into that company
    mid-section (a third chair). Two passed before and after, as they should: a company behind not laid `own` sings
    by seat with its lead lifted, and the company in front sings by seat with its lead lifted. Each case is on
    TEST_INTRO's bars with two groups of one weight at a rating of 50, so each group is at a fullness of 25 and every
    bar is as written; only the seating moves.
  - `useIsChair.test.ts` (new): seven cases against the real locale store, with the active locale id stubbed. Three
    failed: a member of a company on its own melodies is no chair, a robot moved in mid-section is no chair, and the
    answer flips on a section's first bar both ways, rendering once a flip. Four passed before and after: a company
    behind by seat, the company in front, no song, and no re-render on a section that flips nothing or on a battery
    tick.

  Four hand-run mutants killed: each reader with no set, and each reading every group's robots as on their own
  melodies. Claude's: the engine's set is `ownIds` of the measure's section (the one it plays, laid ahead on a bar
  line); the hook's is the locale's playing section. So around a bar line, between the engine's early read of the
  next bar and the tick's write, the two can differ for a moment, as the seats always could.

- [x] **Task 28: `headroom.ts`, `busLifts.ts` — `BEHIND_VOLUME` and the group levels**

  **Description:** `BEHIND_VOLUME` (0.75, his: Q3) in `headroom.ts`: how much of its Volume a robot behind is read
  at. In `busLifts.ts`, beside the two lifts: `takeGroupLevels(at, parts)` works each robot's level out for the
  step as two numbers, its **volume** (`BEHIND_VOLUME` when its group is behind, else 1) and its **share** (the
  fade's at the step's end, 1 with no fade), keeps them by robot id, and hands back the robots whose level moved,
  each flagged when the write is a fade's first (the measure's first step with a start share of 0). A robot in no
  part goes back to 1 and 1. `groupLevelOf(robotId)` reads the pair. `dropGroupLevels()` puts every robot at 1 and
  1 (`?floor=off`, A17). `clearBusLifts` clears them with the world. Nothing reads the clock.

  **Proof:** RED test — `src/engine/audioEngine/busLifts.test.ts` (new): a robot behind has a volume of 0.75 and
  one in front 1; across the sixteen steps of each bar of a three-bar fade the share rises from 0 to 1 in 48 even
  steps and holds there after, the volume unchanged throughout; a level that did not move is not handed back; a
  robot that leaves the parts is handed back at 1 and 1; `dropGroupLevels` and `clearBusLifts` leave every robot
  there. `src/engine/audioEngine/headroom.test.ts`: `robotBusGain(position × BEHIND_VOLUME)` is 10 dB under
  `robotBusGain(position)` at full Volume, 8.5 dB at 85 % and 6.5 dB at 65 %.

  **Acceptance criteria:**
  - [x] The level is a function of the parts, the measure and the step alone.
  - [x] The floor's and the lead's lifts are untouched: their cases pass unmodified.

  **Verification:**
  - [x] `npx vitest run src/engine/audioEngine/busLifts.test.ts src/engine/audioEngine/headroom.test.ts
        src/engine/AudioEngine.floor.test.ts` passes.

  **Dependencies:** Task 11.

  **Files:** `src/engine/audioEngine/busLifts.ts`, `src/engine/audioEngine/headroom.ts`,
  `src/engine/audioEngine/busLifts.test.ts`, `src/engine/audioEngine/headroom.test.ts`

  **Estimated scope:** S (one constant, three functions, a new test file)

  **As built (2026-12-04):** RED first: `busLifts.test.ts` (new, eleven cases) and three `BEHIND_VOLUME` cases in
  `headroom.test.ts` failed, the functions and the constant not there, then passed. On the taper, three quarters of
  a Volume position `p` is exactly `−10 × p` dB, so the 10, 8.5 and 6.5 dB are exact, not rounded. Seven hand-run
  mutants killed: `BEHIND_VOLUME` at 0.8, the share at the step's start, the level behind given the group in front,
  every bar's first step flagged, a robot leaving the parts not handed back, `dropGroupLevels` handing back nobody,
  and `clearBusLifts` keeping the levels. No test file mocks `busLifts.ts` or `headroom.ts`. Claude's:
  - **The level is a `GroupLevel` of `{ volume, share }`,** and a robot at 1 and 1 is not kept, so
    `groupLevelOf` reads 1 and 1 for any robot with no level, never taken or dropped.
  - **`takeGroupLevels` reads the step alone** (`Pick<MusicPosition, 'step'>`): the measure is already in the parts
    handed in. It counts a bar's steps as `BEATS_PER_MEASURE × 4`, as `beatClock.ts` does.
  - **A fade's first write is flagged on the first step of a bar whose start share is 0,** the fade's first bar.
    A level that first moves on any other step (a voice or a section met mid-bar) is a plain move.
  - **`dropGroupLevels` hands back the robots that moved,** as `dropSeatLifts` does, so the engine writes them.

- [x] **Task 29: `AudioEngine.ts` — the level behind and the fade in on the bus**

  **Description:** `busGainTarget` reads `groupLevelOf(robotId)`: the level's volume multiplies the Volume
  position before the taper (`robotBusGain(masterVolume × volume)`, the slider at three quarters for a robot
  behind; Q3), and its share multiplies the gain, beside the lifts. The robot's stored Volume and its slider do not
  move. `takeBusLifts` takes the group levels each step from the measure's parts, and `writeBusLifts` writes the
  moved buses: a fade's first write as a point at the tick's time, every other with the lifts' one-tick ramp. Under
  `?floor=off` the levels are dropped with the lead's lifts, so every robot sits at its Volume. A robot with a
  station fade recorded is left to it, as today. No timer, no GSAP, no new node.

  **Proof:** RED test — `src/engine/AudioEngine.floor.test.ts`: a group behind's bus target is its Volume at
  three quarters (10 dB down at full Volume, 6.5 dB at 65 %) and the group in front's is its own; a company behind
  that sings by seat keeps its lead's lift under it; a group behind that becomes the group in front comes up on
  that section's first bar; a fading group's bus rises across each bar of its fade and holds at its level after; a
  Volume edit in mid-fade lands on the fade's share at three quarters of the new Volume, and the next step carries
  on from it; a voice built in mid-fade starts where the fade is; `?floor=off` leaves every robot at its Volume.

  **Acceptance criteria:**
  - [x] Every bus write still goes through `busGainTarget`, one write a bus a step.
  - [x] A robot going home is ended by its station fade and nothing else.
  - [x] Highlight's dip and the two lifts multiply with the level behind as they multiply with each other.
  - [x] No store write: `Robot.masterVolume` is the same before and after a spell behind.

  **Verification:**
  - [x] `npx vitest run src/engine/AudioEngine.floor.test.ts src/engine/AudioEngine.test.ts
        src/systems/stationFadeSystem.test.ts src/systems/audioBudgetSystem.test.ts` passes.
  - [x] Mutants by hand: the level behind applied to the group in front; the fade read from the clock (each fails).

  **Dependencies:** Tasks 25, 28.

  **Files:** `src/engine/AudioEngine.ts`, `src/engine/AudioEngine.floor.test.ts`

  **Estimated scope:** S (one source file, three small edits)

  **As built (2026-12-04):** RED first: eight cases in a new describe in `AudioEngine.floor.test.ts` failed (the
  level behind and the group in front, 10 and 6.5 dB, the store's Volume unmoved; the lead's lift under it in one
  write; Highlight's dip; behind to front on the next section's first bar; a three-bar fade a point on its first
  step, then 47 one-tick ramps at k/48, then holding; a Volume edit at 24/48 and the next step at 25/48; a voice
  built mid-fade; `?floor=off`), then passed. A ninth case, a robot with a station fade recorded before its fade in
  begins, came with the guard below and is proven by its mutant. Two of Task 27's engine cases (a company behind
  with no seats) now expect its bus at the level behind, their notes unchanged. Eight hand-run mutants killed: the
  plan's two, the share left off the bus, the level behind applied after the taper, `?floor=off` keeping the
  levels, a fade's first write as a ramp, a station-faded robot written anyway, and the levels never taken. The
  Task 29 set, the eight files that mock `AudioEngine.ts`, `noteEvents`, `spawnSystem`, `worldTransition` and
  `busLifts`: 1726 pass. Types, lint clean. Claude's:
  - **`writeBusLifts` now skips a robot with a station fade recorded,** as `writeBusGain` already did. Before,
    its only point was a first floor lift, and the floor lifts skip a faded robot; a fade in's first write is a
    point too, and the group levels skip no one, so without the guard it would cut the station fade's ramp.
  - **The level is taken in `takeBusLifts` from the same measure read as the notes** (`readOn`), and a robot's
    write is a point if either its first floor lift or its fade's first step asks for one in the step.

- [x] **Task 30: integration — a join, a leave and a boundary**

  **Description:** Tests only, the live tick and the engine together on a store world. Through a long chorus with a
  join partway that fades, a leave partway and the bar line into the next section: on every bar the robots the
  engine gives a part are the robots the lifecycle has out or on their way; the joining group lands `Active` on
  the bar its fade begins; the leaving group plays its way home at its last fullness; the groups already out thin
  as the join arrives. One case moves a robot between companies mid-section: it keeps its laid group's fullness
  to the section's end and takes its new seat on the next bar line (A19). One drags the tempo across a join: the
  section keeps its bars and its spells.

  **Proof:** RED test where a case finds a gap; a case that passes on its first run is proven by a hand-run mutant,
  named in the commit.

  **Acceptance criteria:**
  - [x] The engine's parts and the lifecycle's moves agree on every bar of the stretch.
  - [x] Nothing the stretch reads is counted as the music plays: a jump to its middle gives the same parts and
        levels as playing to it.

  **Verification:**
  - [x] `npx vitest run src/engine/AudioEngine.test.ts src/systems/workLoop.integration.test.ts` passes.
  - [x] Mutant by hand: the engine's read laid with an empty roster (fails).

  **Dependencies:** Tasks 27, 29.

  **Files:** `src/engine/AudioEngine.test.ts`, `src/systems/workLoop.integration.test.ts`

  **Estimated scope:** S (two test files)

  **As built (2026-12-04):** No case found a gap: every one passed on its first run, so each is proven by its own
  hand-run mutant, all seven killed. `AudioEngine.test.ts`, a new describe: the real lifecycle tick on the real store,
  on world 4:18's opener at 80 BPM from measure 100 (the world `robotSystems.test.ts` pins), with the engine's parts
  for a bar read off its one `partsAt` call a measure through a call-through spy.
  - **The stretch, 100 to 160:** the chorus's freelancers join on 120 with a three-bar fade and leave after 135, and the
    bar lines on 112 and 144, where company A joins the verse on 155 with a fade. On every bar: the engine's parts are
    the parts of the section the tick laid; a robot is out exactly when the bar is in its group's spell; its level
    after the bar is its part's. Each join lands Active on its fade's first bar and rises in 48 even steps at three
    quarters; the groups out thin on each bar of it; the freelancers are recalled the lead before 135, Docked on
    136, their part then holding 135's. Mutant: the plan's (the read laid with an empty roster).
  - **A19:** a2 moved from company A to B partway through bar 125 keeps A's part to 143 and is out in front with B on
    144; a1 is lifted over it as its chair to the end of 125 and is at its own level from 126. Mutants: the seats kept
    for the section; a robot's part read from its company's group now, not the laid ids.
  - **A tempo drag** from 80 to 140 on bar 116: the chorus stands as laid, the join and the leave on their bars, and the
    verse laid at 140 by both. Mutant: the engine keeping the first tempo it read.
  - **A jump** to bar 121, mid-fade, on a fresh engine and store: bars 121 to 126 read the same parts and the same
    levels on every step as playing to them. Mutant: the fade's share counted from the steps played.

  `workLoop.integration.test.ts`, at 60 and 200 BPM: a section laid by hand with the freelancer in front and the
  company behind it from bar 3 to the lead and four bars on, fading in. The company lands Active on 3 and leaves its
  stations on its first sixteenth; it is recalled the lead before its last bar, fades from that bar's line to the next,
  and is Docked on it; the freelancer is never recalled. Mutants: a spell's entrance at its section's first bar; a run
  that ends at its section's last bar.

  The two files: 583 pass. Types, lint clean. Claude's:
  - **"The robots the engine gives a part are the robots the lifecycle has out or on their way"** is read as two
    checks on every bar: the engine's parts are `partsAt` of the section the tick laid (a robot outside its spell
    still has a part, its spell's nearer end), and a robot is out (Active or Recalled) exactly when the bar is in its
    group's spell. Before it a robot is home or undocking, after it home.
  - **A bar's first step is read before the tick,** the engine a bar ahead, the stricter of the two orders.
  - **The work loop case asserts 'charging' inside the last bar, not on its line:** the entry's arc writes it as it
    ends, on the bar line after the fade, which in the stepped time lands on the bar's last sixteenth.
  - **A19's seat is read off a1's bus** (its lead's lift there to 125, gone from 126): the seats are the engine's own.

- [x] **Task 30b: `sectionGroups.ts`, `audioBudgetSystem.ts` — the budget reads the group in front (Q5)**

  **Description:** `frontIds(section)` in `sectionGroups.ts`: the robots of the laid section's first group, none
  in a gap. `audioBudgetSystem.ts`'s `reconcile` reads the active locale's `song`, hands `frontIds` of its section
  to `reconcileSounding`, and its signature gains them, so the measure tick that lays a new section reconciles
  even when no robot's docking changes. With no song it hands in none and the order is today's. Nothing else in
  the system moves: the standing-by list, the Highlight set, the polyphony cap and the tiers are pushed as now. From
  this commit a robot of a group behind gives its slot to an arriving robot of the group in front.

  **Proof:** RED test — `src/engine/sectionGroups.test.ts`: `frontIds` is the first group's ids and empty for a
  gap. `src/systems/audioBudgetSystem.test.ts`: at a Robot Load whose cap is 4, with a group of four sounding that
  stays out behind and a group in front of three arriving on the section's first bar, the three sound and three of
  the four stand by; a new section with the same robots out and a new group in front reconciles with no docking
  change; a soloed and a highlighted robot keep their slots over the group in front; with no song the sounding set
  is the one today's rule gives.

  **Acceptance criteria:**
  - [x] The system reads the store's laid section and nothing of the engine's read; no new subscription.
  - [x] A battery tick or a swell write that changes no front id does not reconcile (the signature's point).
  - [x] A robot put out stands by with no voice and is rebuilt and primed when readmitted, as today's path does.

  **Verification:**
  - [x] `npx vitest run src/systems/audioBudgetSystem.test.ts src/engine/sectionGroups.test.ts
        src/utils/audioBudget.test.ts` passes.
  - [x] Mutant by hand: the front ids left out of the signature (the no-docking-change case fails).

  **Dependencies:** Tasks 12, 18b.

  **Files:** `src/engine/sectionGroups.ts`, `src/engine/sectionGroups.test.ts`,
  `src/systems/audioBudgetSystem.ts`, `src/systems/audioBudgetSystem.test.ts`

  **Estimated scope:** S (one small function, the system's read and signature)

  **As built (2026-12-04):** RED first: two `frontIds` cases in `sectionGroups.test.ts` (`frontIds` not there) and
  three of five in a new describe in `audioBudgetSystem.test.ts` failed, then passed. The three: at four slots a group
  in front of three arriving on a section's first bar sounds beside one of the four behind, the other three standing
  by; a new section with a new group in front reconciles with no docking change; a Highlight keeps its slot over the
  group in front, and a Solo still silences it. The other two passed before and after, as guards: with no song, or in a
  gap, the order is today's; a battery tick, or a new section with the same group in front, does not reconcile. Five
  hand-run mutants killed: the plan's (the front ids left out of the signature: the no-docking-change case fails); no
  front ids handed to the admission; the section's start in the signature too (the guard fails); `frontIds` giving
  every group's robots; and giving the last group's. The plan's set, with `AudioLoadPanel`, `robotSystems` and
  `AudioEngine`: 999 pass; no test file mocks either module. Types, lint clean. Claude's:
  - **`activeFrontIds()` reads the active locale's `song` from the store** in both `reconcile` and the signature: the
    section the lifecycle's tick wrote, never the engine's read. The existing locale subscription carries it; no new
    one.
  - **The front ids go last in the signature,** after the robots, joined in their laid order: a section laid with the
    same group in front changes nothing.
  - **The standing-by robot's voice is today's path, unchanged** (`applyStandingBy`, then `primeRebuilt` on
    readmission): the new cases check the standing-by list the engine is handed, not the voices.

### Checkpoint E: fullness in the engine
- [x] `npm run build:types`, `npm run lint`, `npm test`, `npm run build` clean (full suite, production bundle).
- [x] Look and a first listen of Claude's own, headless, on Kryndara (12, 68): every robot out reaches
      `scheduleNote`, a group behind's notes are fewer than the group in front's in a low bracket, no console
      error. Flagged if not done this session. The judging listen is Gate B's, not this.
- [x] Reviewed with Crawford before Phase 6. *(Phase 6 was built at his word first; on 2026-12-05, after it, his
      word was "all sounds good".)*

**Ran (2026-12-04), at `9bd6b458`:** the types are clean, and lint has 0 errors (the same 4 warnings, in
`Scenery.tsx` and `gemShape.tsx`, which this branch does not touch). The full suite's first run, alone: 381 files,
15,728 pass, 0 fail, 1 skipped (`lifecycleSim.test.ts`'s door report, skipped before this branch), exit 0, 254 s.
The production build: exit 0.

**The look** (headless Chrome on the dev server, `?debug&seed=kr1nd4ra&x=12&y=68`, three minutes from power on;
every note the engine handed `AudioEngine.scheduleNote` counted by robot and bar, the laid section, each robot's part
and docking sampled once a second; a scratch probe, not committed):
- **What played:** bars 0 to 60 of song 0, the intro (12 bars, two groups, the one behind on its own melodies) and
  three 24-bar sections. Every spell ran its section whole, so no join or leave partway showed, as Checkpoint C
  found.
- **Every robot out reached `scheduleNote`:** all 12 were out at some point, and none was out (Active or Recalled)
  for a bar without notes in it.
- **No console error** and no exception.
- **The low bracket:** 16 bars rated under 50 with a group behind out. The group in front played 6.1 notes a robot a
  bar, the group behind 5.2. On bars 36 to 59 (rated 46 to 52) that is fullness at work. The freelancers behind,
  at 18 to 22, play under their bars as written: Solar Tide 12 to 14 of 16, Tidal Pilot 4 of 5, Drift Tide 3 or 4 of
  4. Company 0 in front, at 28 to 33, plays its seats at 6 or 7. On bars 1 and 2 the difference is the melodies':
  company 1 behind is at 21.5 and 22.4, which rounds to its bar as written.

**Worth his eye:**
- **Company 1 never got busier.** On bars 6 to 35 its parts put it at positions 1 to 3 (fullness 29 to 44), yet its
  four robots played their 4-note bar as written on every bar. Its stored attack moves while the world plays: 0.55 s
  on bar 1, 1.15 s on bar 9. That raises its floor from 2 sixteenths to 4 (`developmentOptionsOf`, at the theme's bpm
  top of 100). At 4 its bar (lengths `2 4 4 1`) has nothing busier to make: no note splits to the floor or over,
  and no gap fits a fill. At a floor of 2 the same bar takes 5, 6 and 7 notes at positions 1 to 3. No LFO link
  reaches the attack. A swell, which writes a robot's ADSR to the store, is the likely mover, but that is not
  confirmed. The floor is §1.13's, read from the stored attack as the journey read it; this phase did not change it.
- **Elsewhere the busy side is the robots' settings:** three of the four freelancers have Max Intensity 0, and
  Solar Tide (14) already plays all sixteen sixteenths. Company 0 (Max Intensity 7) is the one group seen busier:
  7 notes at position 1, against 6 as written.
- **Underruns:** 2,742 in the three minutes (33 s of them), with the HUD's clock at x0.67 at the end. The first look
  used the coordinates without the seed (`t4zq1zmh`), which laid the same roster and song. It had 8 underruns, with 7
  of 16 voices in use against 13 on Kryndara. These are one headless run each, muted, and not measured against
  `main`.

---

## Phase 6: The overlay, Journey's removal and the runs

- [x] **Task 31: `hudLines.ts` — the `?debug` busy line**

  **Description:** One line after the song line (spec §1.14, A18), from the locale's song, the measure and the
  roster the overlay already holds: the rating, then each group out on the bar by its first robot's name, the
  group in front first, with its fullness rounded; `own` after a company on its members' own melodies; `fade 1/3`
  on the bars of a fade in. `busy -` in a gap, with no song or with no measure.

  **Proof:** RED test — `src/components/debug/hudLines.test.ts`: the line for one group, for three groups, for a
  group on its own melodies, on each bar of a fade, and in a gap; it sits between the song line and the seats line.

  **Acceptance criteria:**
  - [x] The numbers are `ratingAt` and `partsAt` of the same laid section the engine reads.
  - [x] A freelancer group is never marked `own`.
  - [x] It is a dev overlay line only: nothing on the Deck reads it.

  **Verification:**
  - [x] `npx vitest run src/components/debug` passes.

  **Dependencies:** Tasks 11, 16.

  **Files:** `src/components/debug/hudLines.ts`, `src/components/debug/hudLines.test.ts`

  **Estimated scope:** S (one function, one test file)

  **As built (2026-12-05):** RED first: 15 cases failed, 13 new and two placement pins that moved. The song line's
  case now expects the busy line after it, and leaves the busy line out of the lines it compares. The seats line's
  case expects the busy line before it.
  - **The fullness in the cases is worked by hand** from §1.6, not read from `sectionGroups.ts`. For example, a fade
    of 3 bars at a rating of 48 with weights 1 and 1 reads 36 and 12, then 29 and 19, then 24 and 24.
  - **Claude's:** `own` is marked on a group laid `own` that holds a company member, so a group of the fourth company
    and the freelancers is marked. A group of freelancers alone never is. With no roster, a group is named by its
    first robot's id and nothing is marked `own`. The fade's `k/N` is from the group's `fadeBars` and the bar of its
    spell.
  - **Beyond the plan: the seats line now reads `ownIds`.** It called `seatsAt(robots)`, so since Task 27 it seated a
    company the section laid on its own melodies, which the engine does not seat. It now reads
    `seatsAt(robots, ownIds(song.section))`, as the engine and `useIsChair` do. This came with its own RED case.
  - Twelve hand-run mutants, all killed: among them no busy line, `own` on freelancers, the fade on every bar, the fade
    counted from 0, no rounding, every group laid rather than out on the bar, the seats line ignoring `own`, and the
    busy line after the seats line.

- [x] **Task 32: `src/utils/worldKey.ts` — `worldKeyOf` moves out of `melodyJourney.ts`**

  **Description:** `worldKeyOf(coordinates)` moves, unchanged, to a module of its own. Its five source importers
  (`AudioEngine.ts`, `regenerateMelody.ts`, `robotSystems.ts`, `spawnSystem.ts`, `hudLines.ts`) and two test
  importers (`songForm.test.ts`, `workLoop.integration.test.ts`) read it from there, and its one case moves with it
  from `melodyJourney.test.ts` to `src/utils/worldKey.test.ts`. `melodyJourney.ts` does not re-export it.

  **Proof:** Read — a move with no behaviour. The compiler and the suite are the check; the moved case is the
  function's own and no test is added.

  **Acceptance criteria:**
  - [x] Nothing imports `worldKeyOf` from `melodyJourney.ts`, which no longer exports it.
  - [x] The suite passes with no test changed beyond an import line and the one moved case.

  **Verification:**
  - [x] `npm test` passes.

  **Dependencies:** None.

  **Files:** `src/utils/worldKey.ts`, `src/utils/worldKey.test.ts`, `src/engine/melodyJourney.ts`,
  `src/engine/melodyJourney.test.ts`, the five source importers and the two test importers

  **Estimated scope:** S (one function and one case moved, import lines)

  **As built (2026-12-05):** Moved as written. The function's body is unchanged. Its doc comment now says a world
  keys "its rhythms, its setlist and its songs", where it said "its rhythms and journeys". Types and lint are clean.
  The full suite ran clean: 382 files, 15,741 pass, 1 skipped, exit 0.

- [x] **Task 33: `melodyJourney.ts` — the walk goes**

  **Description:** `melodyJourney.ts` and `melodyJourney.test.ts` are deleted: `journeyKey`, `journeyShares`,
  `robotPairs`, `positionInPairs`, `journeyAt`, `robotJourney` and their types. The six constants only the walk
  reads go from `constants/index.ts` (`JOURNEY_HOME_ODDS`, `JOURNEY_MIN_MOVE`, `JOURNEY_TIME_LEAN`,
  `JOURNEY_DROP_ODDS`, `JOURNEY_DROP_MIN_MOVE`, `JOURNEY_TIME_MAX`). The three performance constants,
  `JOURNEY_INTENSITY_MAX` and `DEFAULT_JOURNEY_MAX_INTENSITY` stay (A21). The one case outside those files that
  still drives a walk goes, named in the commit: `spawnSystem.families.test.ts`'s "the members of a company share
  one journey key ... at every measure of a 100-measure run", with its `rhythmByMeasure` helper. What it held is
  held by Task 24's "two members of a seeded company at one fullness make the same rhythm changes" and by the case
  beside it, "a member's max intensity is its founder's", which stays. Source comments that cite `journeyAt` or
  `robotJourney` are brought up to date.

  **Proof:** Read — a deletion. No test is added.

  **Acceptance criteria:**
  - [x] No source, test or script names a deleted function or constant.
  - [x] The suite passes; the count of cases removed is stated in the commit.

  **Verification:**
  - [x] `npm test` passes.
  - [x] `npm run sketch:leads` and `npm run sketch:busy` still run.

  **Dependencies:** Tasks 24, 32.

  **Files:** `src/engine/melodyJourney.ts` (deleted), `src/engine/melodyJourney.test.ts` (deleted),
  `src/constants/index.ts`, `src/systems/spawnSystem.families.test.ts`, and the files whose comments name the walk

  **Estimated scope:** M (two files deleted, constants, a handful of comments and cases)

  **As built (2026-12-05):** 69 cases removed: 67 in `melodyJourney.test.ts`, the families case the task names, and
  one more the task did not name. That one is `melodyDevelopment.test.ts`'s "gives the floor, the seed and the range
  robotJourney gives for the same robot". It was Task 23's parity check against the walk, and its title said Task 33
  deletes it.
  - **The comments brought up to date:** `JOURNEY_INTENSITY_MAX`'s and the performance constants' in
    `constants/index.ts`, `robotOptionsActions.ts`'s note on the two settings, and `Robot.journeyMaxIntensity`'s. Each
    now names `developmentOptionsOf` or `levelAtFullness`.
  - **Left for Task 38:** `DEFAULT_JOURNEY` and the section heading above it. Also the families describe's title, "the
    melody journey over the grid": its other cases still read `journey`.
  - **The checks:** types and lint are clean. The full suite: 381 files, 15,672 pass, 1 skipped, exit 0.
    `npm run sketch:leads` (4 cases) and `npm run sketch:busy` (28 cases, 128 s) both ran to the end with exit 0, and
    neither left a file changed.

- [x] **Task 34: `CompositionSections.tsx`, `robotOptionsConfig.ts`, `content/copy/probe.ts` — the Journey control goes**

  **Description:** The Journey radio leaves the Composition section, with `journey` in its value, its
  `onJourneyChange` prop and the rule that dimmed it at a Max Intensity of 0. `JOURNEY_SCHEMA` leaves
  `robotOptionsConfig.ts` and the `probe.composition.journey` entry leaves the content. The robot screen and the
  company section stop passing the two props. `useCompanyOptions` still hands back `onJourneyChange` until Task 35.
  Max Intensity keeps its place in the row, and a chair still dims it.

  **Proof:** RED test — `src/components/robot/CompositionSections.test.tsx`,
  `src/components/panels/screen/screens/RobotScreen.test.tsx`, `src/components/company/CompanyOptionsSection.test.tsx`:
  no Journey control renders on the robot, company or All Probes screens; Max Intensity renders live at 0.

  **Acceptance criteria:**
  - [x] No control or label of Journey is in the rendered Composition tab at any Max Intensity.
  - [ ] The row holds its size with Max Intensity alone (a Look at 390 px and 1440 px, recorded in the commit).
        Partly: it holds at 1440 px but not at 390 px. Flagged below.
  - [x] `src/content/content.test.ts` passes: no entry is left without a reader.

  **Verification:**
  - [x] `npx vitest run src/components/robot src/components/company src/components/panels/screen/screens
        src/content` passes.
  - [x] The Look above, or flagged at the checkpoint if not done this session.

  **Dependencies:** Task 25.

  **Files:** `src/components/robot/CompositionSections.tsx`, `src/data/robotOptionsConfig.ts`,
  `src/content/copy/probe.ts`, `src/components/panels/screen/screens/RobotScreen.tsx`,
  `src/components/company/CompanyOptionsSection.tsx`, and the three test files

  **Estimated scope:** M (five source files, each a few lines out)

  **As built (2026-12-05):**
  - **One file more than the plan named:** `useCompanyOptions.ts`, for the types. Its disabled value and its
    `pingControlsValue` lose `journey`, and with them the resolved journey and its import of `DEFAULT_JOURNEY`. It
    still hands back `onJourneyChange`, which goes in Task 35. Its test changed four reads of
    `pingControlsValue.journey` into checks that the key is absent.
  - **What went from `CompositionSections.tsx`:**
    - `JOURNEY_SCHEMA` and `JourneySetting`
    - `journey` from the value, `onJourneyChange` from the props
    - the rule that dimmed the radio at a Max Intensity of 0, and the handler
    - the `RadioButton` and `useCallback` imports

    Max Intensity stays first in the row. Only the section and a chair dim it.
  - **The robot screen** loses `applyJourney`, the value's `journey`, the handler and the prop. The company section
    loses the prop.
  - **The tests:**
    - The section's Journey describe is now "the Max Intensity row":
      - Max Intensity is alone in its row.
      - At 0, 1, 8 and 16 there is no radio and no Journey group or text.
      - It shows its value, takes a step up and a step down, is live at 0 and is dimmed with its section.
    - The chair describe loses its Journey loops.
    - The robot screen and company section stubs now record whether a journey value or handler is passed in. The
      robot screen's Fleet case and its `applyJourney` spy went.
  - **RED:** with the new fixture, most of the section's cases crashed inside the radio, which read the missing
    `journey`. For one run I put `journey: 'own'` back in the fixture. Exactly the five new layout and absence cases
    failed, each because it found three radios. "Live at 0" already passed before the change.
  - **Mutants:** 7 of 7 killed. Each mutant did one of these:
    - made the robot screen hand in a journey handler
    - made the robot screen's value carry `journey`
    - made the company section hand in a handler
    - made the company value carry `journey`
    - dimmed Max Intensity at 0
    - put a second control in the row
    - made a chair stop dimming Max Intensity
  - **Checks:** the four directories in the Verification ran: 420 files, 2,306 cases passed. The run covered every
    file that mocks the section: the company section, the company screen and the robot screen. Types and lint are
    clean.
  - **The Look** was on Kryndara (12, 68), the Solar Seeker's Composition tab, at Max Intensity 0 and 8. The dev
    server was restarted before the after run.

    | | Before | After |
    |---|---|---|
    | 1440 px, Max Intensity's row | 728 × 121, two cells of 360 | 728 × 121, Max Intensity alone at 728 wide |
    | 1440 px, Max Intensity's slider | 5 boxes | 12 boxes |
    | 390 px, Max Intensity's row | 290 × 256 | 290 × 105 |
    | 390 px, Rhythm & Melody panel | 760 tall | 609 tall |

    After the change the tab has no radio and no Journey text, and the console shows 0 errors.
  - **Flag, his call:**
    - At 1440 px the row keeps its size, but Max Intensity now fills the whole row. `DirectionalPanel.css` gives
      every child of a row `flex: 1 1 0`, so a lone child takes the full width.
    - At 390 px the radio sat below the slider, so the row and the panel are shorter by the radio's height.
    - Volume already spans its panel alone in Mix, so I left it.
    - The alternative is an empty cell beside Max Intensity to keep it at half width.

- [x] **Task 35: `useCompanyOptions.ts`, `companyOptions.ts`, `Company.ts`, `robotOptionsActions.ts` — the company option goes**

  **Description:** The company's Journey option goes: `journey` from `CompanyOptionsSnapshot`, from the snapshot
  `companyOptions.ts` builds and from `useCompanyOptions`'s defaults, resolved value and `onJourneyChange`.
  `applyJourney` goes from `robotOptionsActions.ts`. Max Intensity's broadcast is untouched.

  **Proof:** Read — a deletion. The cases of `applyJourney` and of the option's broadcast are removed, named in the
  commit; the Max Intensity cases beside them are the check that nothing else moved.

  **Acceptance criteria:**
  - [x] No source reads or writes a company's `journey`.
  - [x] `useCompanyOptions.test.ts`'s Max Intensity cases pass unmodified. Five cases that also exercised Journey
        were edited, see As built.

  **Verification:**
  - [x] `npx vitest run src/components/company src/systems/companyOptions.test.ts
        src/systems/robotOptionsActions.test.ts` passes.

  **Dependencies:** Task 34.

  **Files:** `src/components/company/useCompanyOptions.ts`, `src/systems/companyOptions.ts`, `src/types/Company.ts`,
  `src/systems/robotOptionsActions.ts`, and their test files

  **Estimated scope:** S (four source files, lines out)

  **As built (2026-12-05):** Removed as written. What went:
  - `useCompanyOptions`: `onJourneyChange`, from the interface, the hook, its return and the memo's dependencies.
    Task 34 had already taken its defaults and its resolved value.
  - `companyOptions.ts`: the snapshot's `journey`.
  - `Company.ts`: `CompanyOptionsSnapshot.journey`.
  - `robotOptionsActions.ts`: `applyJourney`.

  The comments on Max Intensity there now cite HOW_BUSY §1.13. No save carries a company's snapshot, so no old data
  can feed it a `journey`.
  - **Cases removed (three):**
    - `useCompanyOptions.test.ts`: "a Journey edit writes every member journey and records { journey } alone"
    - `robotOptionsActions.test.ts`: "applyJourney writes each of the three settings"
    - the `applyJourney` row of that file's it.each
  - **Cases edited (five):** each kept every Max Intensity line and lost only its Journey lines.
    - "each edit goes through its apply once per member", now "an edit ..."
    - "a robot outside the company is untouched"
    - "broadcast, not link"
    - "All Probes"
    - "the two handlers keep their identity", now "the handler keeps its identity"
  - **Unmodified:** the Max Intensity cases about the value, "a Max Intensity edit writes every member max
    intensity" and "a Max Intensity edit of 0".
  - **Checks:** types and lint are clean. The Verification's run, with the screens added: 15 files, 1,461 pass. Also
    run: `audioSwells`, `sessionDiff` and `src/stores`, which import the actions but do not mock them: 10 files,
    1,123 pass.

- [x] **Task 36: `worldDiffCodec.ts` — the link's `jy` is retired**

  **Description:** The link's `jy` code is retired as `ta` was (spec §1.13): ignored whatever it holds, never
  written, never reused. `ji` (Max Intensity) is untouched.

  **Proof:** RED test — `src/utils/worldDiffCodec.test.ts`: a link that carries `jy` loads and its diff has no
  `journey`; a diff is never encoded with a `jy`; `ji` round-trips, a 0 included.

  **Acceptance criteria:**
  - [x] A link made before this change loads every other field it carries.
  - [x] The codec's doc comment lists `jy` as retired, beside `ta`.

  **Verification:**
  - [x] `npx vitest run src/utils/worldDiffCodec.test.ts` passes.

  **Dependencies:** None.

  **Files:** `src/utils/worldDiffCodec.ts`, `src/utils/worldDiffCodec.test.ts`

  **Estimated scope:** XS (one code out of two functions)

  **As built (2026-12-05):**
  - **The codec:** `jy` left `CompactRobotOverrideDiff`, the encoder and the decoder. `isJourneySetting` and the
    imports of `JOURNEY_SETTINGS` and `JourneySetting` went with it. The doc comment on `CompactWorldDiff` now names two
    retired codes, `ta` and `jy`, and the comment on `ji` says an old `dv` and `jy` are dropped.
    `RobotAudioOverrideDiff.journey` is still in the types until Task 37, so the encoder now drops a diff's
    `journey`.
  - **The tests:** the describe is now "Max Intensity on the wire, and the retired jy".
    - `ji` round-trips, at 11, 0 and 16. At 0 and 16 the wire is checked as well.
    - A `jy` that is ignored, an it.each of eight values: the three settings and five values that are not settings.
    - An entry that carries `jy` alone decodes to an empty entry, as an old `dv` alone does.
    - The encoder writes no `jy` for an entry with a stray `journey`, beside `ji` and beside `rd`.
    - Beside the `ta` cases: the full fixture's wire with a `jy` added is still valid and decodes to the fixture.
  - **Pins moved:** `journey: 'fleet'` left the every-field fixture, and `jy` left the list of codes it writes.
  - **Cases removed:**
    - "both round-trip, abbreviated as ji and jy on the wire", now `ji` alone
    - "round-trips a max intensity of 0 ... with every journey", now 0 and 16 alone
    - "absent keys stay absent"
    - "drops a jy that is not a journey setting"
    - "drops each on its own"

    The last two are held by the it.each.
  - **RED:** 6 failures. They were the three listed settings being read back, the entry of `jy` alone, the old full
    link and the encoder writing `jy`. The five values that are not settings already passed, since the old decoder
    dropped them.
  - **Mutants:** 6 of 6 killed. Each mutant did one of these:
    - the decoder reads a listed `jy`
    - the decoder reads any `jy`
    - the encoder writes `jy`
    - the encoder drops a `ji` of 0
    - the decoder drops `ji`
    - an entry with `jy` decodes to nothing
  - **Checks:** the codec, `sessionDiff` and `worldLink` tests: 3 files, 642 pass. Types and lint are clean.
  - **Flag:** `docs/reference/ROBOT_DATA_GRID.md` still has a Journey row, saved as `jy`, and Max Intensity's row
    puts it "beside Journey". Task 44 covers `SESSION_STORAGE.md` but no task names this file. It needs a line in
    Task 43 or 44.

- [x] **Task 37: `sessionDiff.ts`, `types/session.ts` — the save's `journey` is ignored**

  **Description:** The robot override no longer has a `journey` key: the diff does not compare it and the apply
  does not read it, so a save that carries it loads with the key ignored, as `tuneAmount` is. This lands before
  spawn stops writing the field (Task 38), so an untouched world diffs to `{}` at both commits.

  **Proof:** RED test — `src/utils/sessionDiff.test.ts`: a payload whose override carries `journey` is applied and
  the robot's `journey` is left as it was; a robot whose `journey` differs from its baseline's writes no override
  for it; an untouched world diffs to `{}`; Max Intensity still round-trips.

  **Acceptance criteria:**
  - [x] A save made before this change loads every other field it carries.
  - [x] No save written after it holds a `journey` key.

  **Verification:**
  - [x] `npx vitest run src/utils/sessionDiff.test.ts src/utils/worldDiffCodec.test.ts` passes.

  **Dependencies:** Task 36.

  **Files:** `src/utils/sessionDiff.ts`, `src/types/session.ts`, `src/utils/sessionDiff.test.ts`

  **Estimated scope:** S (two source files, one test file)

  **As built (2026-12-05):**
  - **The code:**
    - `RobotAudioOverrideDiff` loses `journey`. Its doc comment says an older save may carry the key and nothing reads
      it, as `tuneAmount`'s does.
    - `computeRobotAudioOverrideDiff` no longer compares it.
    - The apply no longer reads it.
    - Both comments now cite HOW_BUSY §1.13.
  - **New cases in the unit describe:** a journey of Company or Fleet that differs from an Own baseline writes `{}`.
    A differing journey beside a differing Max Intensity writes the Max Intensity alone.
  - **New cases in the restore describe:**
    - An untouched seeded world, companies and all, diffs to `{}`. This is a guard: it already passed, since spawn
      and the baseline wrote the same journey.
    - An edit of Max Intensity and journey together saves the Max Intensity alone and restores the seeded journey.
    - A robot whose only edit is its journey writes no entry.
    - A payload whose entry carries `journey`, for each of the three settings, is applied: the robot keeps the
      journey it had, and its Max Intensity and density load.
  - **Cases edited:**
    - "diffs journey alone" became the Company/Fleet it.each.
    - "save, edit, wipe and load brings back both settings" became "brings back max intensity; a journey edit
      beside it is not saved".
    - The company-wide case now edits Max Intensity alone.
    - "drops ... a journey that is not a setting" now reads "ignores a journey whatever it holds". Its body is
      unchanged.
  - **RED:** 7 failures, each a `journey` diffed or applied. The Company row of the payload it.each passed before
    the change, since `robots[0]` is seeded on Company.
  - **Mutants:** 5 of 5 killed. Each mutant did one of these:
    - the diff writes `journey`
    - the apply reads `journey`
    - the diff drops Max Intensity
    - the apply drops Max Intensity
    - the diff drops a Max Intensity of 0
  - **Checks:** `src/utils` and `src/stores`: 54 files, 2,360 pass. Types and lint are clean.

- [x] **Task 38: `Robot.ts`, `localeStore.ts`, `spawnSystem.ts` — the Journey field goes**

  **Description:** `Robot.journey`, `JourneySetting`, `JOURNEY_SETTINGS` and `DEFAULT_JOURNEY` go, with the store's
  normaliser branch and spawn's four writes, in one commit: `generateRobotAudioBaseline`'s `'fleet'`,
  `generateRobotRosterBaseline`'s `'company'`, `spawnRobot`'s `'fleet'` and `spawnInitialCompanies`'s `'company'`,
  and `RobotAudioBaseline.journey`. Spawn and the baseline stop writing it together (spec §3). The loudness probe's
  read of `robot.journey` goes with it. `Robot.journeyMaxIntensity` and its normaliser branch stay.

  **Proof:** RED test — `src/systems/spawnSystem.test.ts`: no spawned robot and no baseline carries a `journey`
  field, a seeded company's members included. `src/utils/sessionDiff.test.ts`: a save that carries `journey` loads
  and the robot has no such field; an untouched world diffs to `{}`. Removed or re-pinned, each named in the
  commit: the store's "journey normalisation" cases; `spawnSystem.families.test.ts`'s "every robot of a seeded
  company ... is on Company; every freelancer on Fleet" (removed) and "a spawned roster equals its baseline in both
  settings" (now Max Intensity alone). Test fixtures that set the field lose it; the compiler lists them.

  **Acceptance criteria:**
  - [x] No source names `journey` as a robot's field; `journeyMaxIntensity` is untouched everywhere.
  - [x] A spawned roster still equals its baseline field for field (the existing case).
  - [x] An untouched world still shares as a link with no overrides.

  **Verification:**
  - [x] `npx vitest run src/systems src/stores src/utils/sessionDiff.test.ts src/utils/worldDiffCodec.test.ts`
        passes.

  **Dependencies:** Tasks 33, 35, 37.

  **Files:** `src/types/Robot.ts`, `src/stores/localeStore.ts`, `src/systems/spawnSystem.ts`,
  `src/constants/index.ts`, `scripts/perf/robot-loudness.mjs`, the four test files named
  (`spawnSystem.test.ts`, `spawnSystem.families.test.ts`, `localeStore.test.ts`, `sessionDiff.test.ts`), and the
  fixtures the compiler lists

  **Estimated scope:** M (four source files, one script, four test files; fixture lines beyond them)

  **As built (2026-12-05):**
  - **The source:**
    - `Robot.ts` loses `JourneySetting`, `JOURNEY_SETTINGS` and `Robot.journey`.
    - `constants/index.ts` loses `DEFAULT_JOURNEY`. Its section heading is now "Max Intensity and the performance".
    - `localeStore.ts` loses its normaliser branch, and its comment on Max Intensity now cites HOW_BUSY §1.13.
    - `spawnSystem.ts` loses `RobotAudioBaseline.journey` and the four writes: the audio baseline's `'fleet'`, the
      roster baseline's `'company'` loop, `spawnRobot`'s `'fleet'` and `spawnInitialCompanies`' `'company'`. The
      last write is back to `{ companyId: company.id }`, as before roadmap 92 Task 19.
    - `robot-loudness.mjs` stops reporting `journey`.

    Task 33 left two things here, both done: `DEFAULT_JOURNEY` with its heading, and the families describe's title.
  - **RED:** 10 failures, every one a robot or a baseline that still carried `journey`.
    - `spawnSystem.test.ts`, five cases now check "no journey":
      - an original
      - a member
      - the no-locale fallback
      - `spawnInitialCompanies` over founders, members and freelancers
      - `generateRobotRosterBaseline`
    - `sessionDiff.test.ts`, five more:
      - the save-and-load of Max Intensity: the robot has no `journey`
      - an old payload carrying each of the three settings: it loads and the robot has no such field
      - the bad-value case
  - **Cases removed (eight):**
    - `localeStore.test.ts`, the three "journey normalisation" cases
    - `spawnSystem.families.test.ts`, "every robot of a seeded company, founder included, is on Company; every
      freelancer on Fleet"
    - `sessionDiff.test.ts`, the four journey-edit cases Task 37 added, which have no field to edit now: the
      Company/Fleet it.each (two rows), "a journey that differs beside a max intensity", and "a robot whose only edit is
      its journey"
  - **Re-pinned:**
    - The families case "a spawned roster equals its baseline in both settings" is now "in max intensity".
    - In `sessionDiff.test.ts`:
      - the seeded-value and bare-robot unit cases, now Max Intensity alone
      - `settingsOf`, now Max Intensity alone
      - the company-wide restore
    - Two describe titles name Tasks 37 and 38.
  - **Fixtures:**
    - The compiler listed eight lines of `spawnSystem.test.ts`'s Classic parity roster, plus one line each in
      `useCompanyOptions.test.ts` and `RobotScreen.test.tsx`.
    - Two more set the field behind a cast, where the compiler could not see them: `melodyRegistry.test.ts`'s
      `robot()` and an `AudioEngine.test.ts` fixture. Both went too.
    - The save test's `makeBaseline` and `makeLiveRobot` lost the field.
  - **Mutants:** 6 of 6 killed. Each mutant did one of these:
    - `spawnRobot` writes `'fleet'`
    - `spawnInitialCompanies` writes `'company'`
    - the audio baseline writes `'fleet'`
    - the roster baseline writes `'company'`
    - the apply writes a payload's `journey`
    - the baseline loses Max Intensity

    The first mutant was skipped on its first run, because its `from` text matched twice. It was rerun with more
    context and killed.
  - **Checks:**
    - The Verification's run: 48 files, 3,883 pass, 1 skipped.
    - The engine, company, screen, robot and `src/utils` tests: 89 files, 4,542 pass.
    - `node --check` on the loudness probe is clean.
    - Types and lint are clean.

- [x] **Task 39: `content/copy/probe.ts` — Max Intensity's help, a stand-in**

  **Description:** The help of `probe.composition.journeyMaxIntensity` is rewritten for what the control now does:
  how busy this probe gets when the song is at its fullest, with 0 meaning it never plays busier than written and
  still thins out in a quiet section. A stand-in; the final words are Stage 8's. The entry's key and label stay.

  **Proof:** Read — copy only, by Crawford. No test.

  **Acceptance criteria:**
  - [x] The help names no journey, trip or wandering, and follows `docs/reference/copy-tone-guide.md`.
  - [x] `src/content/content.test.ts` passes.

  **Verification:**
  - [x] `npx vitest run src/content` passes.

  **Dependencies:** Task 34.

  **Files:** `src/content/copy/probe.ts`

  **Estimated scope:** XS (one string)

  **As built (2026-12-05):** The help now reads:

  > How busy this probe's melody gets when the song is at its fullest. As the song builds, the probe adds to its
  > melody: notes split, gaps fill in and some notes leap an octave. The number is how many of these changes it can
  > make at the peak; at 0 it never plays more than its own melody. In a quiet section it still thins out, whatever
  > the number.

  The key, `Max Intensity` and the lore label `Drift Reach` are unchanged. The comment above the entry now cites
  HOW_BUSY §1.13 and Stage 8. I wrote it in the guide's Human voice, for someone who does not know music terms.
  - **What it leaves out:** notes playing shorter and accents deepening as the song fills. That happens whatever the
    number (A13), so it does not describe this control.
  - **For Crawford's read:** "Drift Reach" still suggests the journey; the lore label is Stage 8's too.
  - **Checks:** `npx vitest run src/content`: 2 files, 154 pass.

- [x] **Task 40: the cost run and the browser runs**

  **Description:** Three measurements and a set of looks, written into Results under "Task 40".
  - **The cost:** a second `it` in `howBusy.harness.ts` times `entriesForStep` a step with twelve robots registered
    and a rating that moves every bar, beside the same read with every robot held at as written. Reported in µs and as a
    share of a step at 200 BPM. No bar is set (A20). One run at a time, in the foreground, both in one session.
  - **The busy run again,** on the build as it now stands.
  - **In the browser,** `?debug` on, on Kryndara (12, 68): a song watched end to end with the busy line; a join
    partway with a fade and one without; a leave partway; a robot moved out of a group behind mid-section; a tempo
    drag across a join, and one across a section's end into a two-chord section (the borrower's risk, below). Then
    with `?load=` at a cap of 4: a section whose own group arrives while another stays out behind, watched on the
    seats and busy lines and the sounding count, for who is put out and when against the bar line.
  - **The listen links** for Gate B: the three presets, and one of them with its companies deleted by hand.

  **Proof:** Run and Look. No test.

  **Acceptance criteria:**
  - [x] Results holds the cost in µs and as a share, and the busy run's tables.
  - [x] Each browser run is recorded as seen or not seen, with what was found. Anything found is recorded, not
        fixed, unless it is a bug in a task above.
  - [x] No console error in any run.

  **Verification:**
  - [x] `npm run sketch:busy` runs to the end.
  - [x] The dev server is stopped and its port freed after the runs.

  **Dependencies:** Tasks 30, 30b, 31, 38, 39.

  **Files:** `scripts/sketch/howBusy.harness.ts`, `docs/tasks/HOW_BUSY.md` (Results)

  **Estimated scope:** S (one harness `it`, the runs)

  **As built (2026-12-05):** The cost is a second `describe` in `howBusy.harness.ts`, "the cost (Task 40, A20)". It
  runs on Kryndara's twelve robots built as spawn builds them, each with its seeded company and its home melody
  registered. `entriesForStep` is timed call by call. The parts, the seats and the chord are built before the clock
  starts, so only the step's read is timed. The two reads take turns, round by round, in one session, and it prints
  one table. The numbers, the busy run and the looks are in Results under "Task 40".
  - **The busy run's tables are not copied again.** Every row matches Gate A's: the 56 under Classic and the 65
    under the themes. Results says so instead.
  - **The looks ran headless,** each from a scratch script that powers a world on the dev server with `?debug` and
    reads the HUD's lines, the sounding robots and each robot's docking every 200 ms.
  - **Kryndara has no join or leave partway at its own tempo** (89 BPM), so those looks ran on (160, −160) at
    160 BPM (Results says why).
  - **For Crawford's read** (each under "Found" in Results):
    - after a leave partway, the groups left rise about 10 points on one bar;
    - the borrower's risk showed, on a four-chord outro;
    - a link cannot carry a deleted company.
  - **Checks:** `npx vitest run --config vitest.sketch.config.ts scripts/sketch/howBusy.harness.ts --project node -t
    "the cost"`: 1 pass, 14 skipped. Types and lint are clean.

### Checkpoint F = Gate B: the listen (stop)
- [x] `npm run build:types`, `npm run lint`, `npm test`, `npm run build` clean (full suite, production bundle).
- [x] Results holds Task 40's numbers and runs.
- [x] **Crawford listens,** on `feature/how-busy` before the merge: numbers first, then his ear, then his phone. On
      Kryndara (12, 68), Vessport Null (−84, 131), Halcyon Drift (143, −57), and one of them with its companies
      deleted by hand. **It passes if a last chorus is usually fuller than a first, songs differ in where they fill
      out, a quiet section sounds quiet, and a group joining never sounds like a mistake.** With it: the level
      behind by ear (Q3: his Volume at three quarters, 6.5 to 8.5 dB on seeded robots); the fade's length (Q4); a
      join's thinning; a melody thinned to half still read as its company's tune; a song's opening with "as
      written" at 25 (Q7); the phone on a low Robot Load, where a robot of a group behind put out for the group in
      front must not sound like a mistake either (Q5). **Stop here.** Record only what he names. *(2026-12-05:
      "all sounds good". Nothing moved; see Results, "Gate B".)*

**Ran (2026-12-05), at `a65c2dc8`:**
- **Types** are clean.
- **Lint** has 0 errors. The same 4 warnings remain, in `Scenery.tsx` and `gemShape.tsx`, which this branch does not
  touch.
- **The full suite, first run, alone:** 381 files, 15,676 pass, 0 fail, 1 skipped. It exited 1 on backlog 66's worker
  timeout ("Timeout calling onTaskUpdate"), with no test failing.
- **The second run, alone:** the same counts, exit 0, 272 s.
- **The production build:** exit 0, with the usual warning about chunks over 500 kB.

The numbers, the busy run, the looks and the listen links are in Results under "Task 40".

- [x] **Task 41: what he moved, pinned**

  **Description:** Each thing Gate B moved is changed where it lives, RED first where a test pins it, and his words
  go into Results under "Gate B". A change to the admission beyond Task 18b's rank (a reserve of slots, a softer
  way out for a robot put out) is "ask first" and a new task with its own tests, written here before it is built.
  If he moves nothing, this task records that.

  **Proof:** RED test for each moved behaviour; Run for a moved number no test pins.

  **Acceptance criteria:**
  - [x] Every item in Results' "Gate B" is in the code or recorded as left.
  - [x] The full suite passes on what he moved.

  **Verification:**
  - [x] `npm test` passes.

  **As built (2026-12-05):** He moved nothing, so this task records that. Every item put to him is in Results'
  "Gate B", recorded as left. No code has changed since Checkpoint F's full run at `a65c2dc8` (`05e3015f` and
  Task 22's commit are docs only), so that run, clean on its second pass, is the suite on what he moved. It was not
  run again.

  **Dependencies:** Gate B.

  **Files:** whichever his answers touch; `docs/tasks/HOW_BUSY.md` (Results)

  **Estimated scope:** S, unless the admission turns again

---

## Phase 7: The docs

Every doc task spot-checks each name it writes against the shipped source, not against this plan. No doc gains a
"keep the existing sound" clause.

- [x] **Task 42: `SONG_SYSTEM.md`, `ROBOT_LIFECYCLE.md` — the maps, the groups and the moves**

  **Description:** `SONG_SYSTEM.md`: the song map, the section maps and the rating; a song's place and the three
  new streams; the groups a section has out, the join ratings, a spell and its two edges, a borrower's groups;
  the table as arithmetic; what is remembered (`Locale.song`'s laid section as it now is); the `?debug` lines; Gate
  A's numbers. `ROBOT_LIFECYCLE.md`: the moves table on spells, a join and a leave partway, what the start starts.

  **Proof:** Read — human review. No test.

  **Acceptance criteria:**
  - [x] Every function, constant and field named exists in the source under that name.
  - [x] The cast's dealing and turning are described as unchanged, and `cast` as a laid field is gone from both.
  - [x] Anchors that other docs link to still resolve.

  **Verification:**
  - [x] Manual review against the shipped code.

  **As built (2026-12-05):** `SONG_SYSTEM.md` gains a section "How busy (roadmap 100)" after "The cast": the song map,
  the section maps and the rating, the groups a section has out (with spec §1.5's worked chorus), fullness, a robot's
  part, and who sings. The setlist section gains the three streams and their draw counts, and the runs section the
  busy run and Gate A's numbers. Beyond the task's list:
  - "Adding a row" gains a map row and a theme's song bands.
  - The song form's own numbers there (the players, the loop sim) are now the run again on roadmap 100's groups, from
    this plan's Results.
  - `ROBOT_LIFECYCLE.md`'s other mentions of the walk and the cast are brought up to date too: the power-off pause,
    "No melody changes at a docking", the replay, the turn-back argument, the admission's order and the testing
    notes.

  Checked: a scratch script found every backticked name added to either doc in `src/` or `scripts/` (179 of 179).
  The link check found no broken link into either doc from the docs that link to them. Four links to
  `MELODY_SYSTEM.md#fullness-roadmap-100` land with Task 43, which adds that heading. Crawford's read is the proof.

  **Dependencies:** Task 41.

  **Files:** `docs/SONG_SYSTEM.md`, `docs/ROBOT_LIFECYCLE.md`

  **Estimated scope:** S (docs only)

- [x] **Task 43: `MELODY_SYSTEM.md`, `AUDIO_SYSTEM.md`, `COMPANIES.md` — fullness, the bus and who sings**

  **Description:** `MELODY_SYSTEM.md`: "The melody journey" becomes fullness (a short stub stays under the old
  heading so the intent's and the archived specs' anchors land); fullness to a position; a group's path in a song;
  the two settings become one. `AUDIO_SYSTEM.md`: the level behind (a Volume reading, not a gain) and the fade in
  beside the two lifts, how the fade is written, the level the performance follows, `?floor=off`; and in the Audio
  Load Budget's admission, the group in front's rank and where the budget reads it. `COMPANIES.md`: the Journey option gone; the
  group in front sings by seat, a company behind by its roll.

  **Proof:** Read — human review. No test.

  **Acceptance criteria:**
  - [x] Every name matches the shipped source.
  - [x] "Nobody is dipped" (roadmap 99) is corrected wherever it stands.

  **Verification:**
  - [x] Manual review against the shipped code.

  **As built (2026-12-05):** `MELODY_SYSTEM.md`'s "The melody journey (roadmap 92)" becomes "Fullness (roadmap 100)":
  a robot's part, fullness to a position (with the level), a group's path in a song, the changes (kept, a path per song
  where there was one per trip), Max Intensity (was "The two settings") and who sings. A short stub stays under the old
  heading. The company melody's seats (`onOwn`), its read once a measure (`readOn`), a chair at its lead's part, the
  constants and the testing notes are brought up to date, and the user's-edit table gains a robot moved into a company
  on its own melodies. `AUDIO_SYSTEM.md`: the Note Resolution Pipeline reads the measure's read and fullness; beside the
  two lifts, the level behind (a Volume reading at `BEHIND_VOLUME`) and the fade in, how the fade is written (step by
  step, sixteen short ramps a bar, and why), the level the performance follows apart from the bus, and `?floor=off`
  dropping the group levels; the admission gains the group in front's rank and where the budget reads it (the store's
  laid section, in the signature). `COMPANIES.md`: the Journey option gone, a company develops as a section on its
  fullness and its path, the group in front sings by seat and a company behind by its roll. Beyond the task's list:
  - `AUDIO_SYSTEM.md`'s band table: 84 keys become 87 with the three song keys, `song.direction` the third pick, and
    `currentSongBands()` among the readers.
  - `COMPANIES.md`'s "What a company is to the song" moves from the cast to the group in front, the groups behind and
    their spells.
  - "Nobody is dipped" stood as a present fact in `AUDIO_SYSTEM.md`'s lead's lift and in
    `docs/ideas/songs-and-sections.md`; both now say it ended with roadmap 100. The specs, the intents and roadmap
    99's archived entry keep it as their record.
  - Four links in three intents pointed at the journey: the retired heading
    `MELODY_SYSTEM.md#the-journey-srcenginemelodyjourneyts` now lands on the stub, and three links to the deleted
    `src/engine/melodyJourney.ts` are plain text, "removed by roadmap 100".

  Checked: the name check found 280 backticked names added, each in `src/` or `scripts/` but the nine the docs name
  as gone (the walk's six constants, `JOURNEY_SETTINGS`, `melodyJourney`, `robotJourney`). The link check found no new
  break in the three docs (the nine it reports are in lines this task did not touch) and none into them; the eight
  links to `MELODY_SYSTEM.md#fullness-roadmap-100` land. Task 36's flag (`ROBOT_DATA_GRID.md`'s Journey row) is Task
  44's. Crawford's read is the proof.

  **Dependencies:** Task 41.

  **Files:** `docs/MELODY_SYSTEM.md`, `docs/AUDIO_SYSTEM.md`, `docs/COMPANIES.md`

  **Estimated scope:** S (docs only)

- [x] **Task 44: `SESSION_STORAGE.md`, `PROCEDURAL_GENERATION.md`, the theme sheets — what is retired, what is seeded**

  **Description:** `SESSION_STORAGE.md`: `journey` and the link's `jy` in the retired rows, beside `tuneAmount` and
  `ta`. `PROCEDURAL_GENERATION.md`: the three streams, their fixed draw counts and the three band keys.
  `docs/reference/THEME_AND_ASPECT_SHEETS.md`: each theme's three song keys, as they stand after Gate A.

  **Proof:** Read — human review. No test.

  **Acceptance criteria:**
  - [x] Each theme's row in the sheet equals its column in `themes.ts`.
  - [x] The draw counts match the code's.

  **Verification:**
  - [x] Manual review against the shipped code.

  **As built (2026-12-05):** `SESSION_STORAGE.md`: the section on the Journey setting becomes "Max Intensity across a
  save and a share link (roadmap 92; Journey retired by roadmap 100)": the diff, the restore, `ji`, the retired keys,
  and a company's path from `groupPath`. "The world tune's dial, retired" becomes "The world tune's dial and the
  Journey setting, retired (roadmaps 97 and 100)", with a table of the two (in a save, on a link, removed by): the
  dial's `tuneAmount` and `ta`, and a robot's `journey` and `jy`. An old save loads and an old link opens with either
  ignored. `PROCEDURAL_GENERATION.md` gains "How busy: the three `:busy:` streams and the song keys (roadmap 100)", a
  table of the three streams and what each draw is, and a row in the call-site table. `THEME_AND_ASPECT_SHEETS.md`
  gains "The song bands (roadmap 100)" before the survivor table: fourteen rows, each with the sentence from its
  theme's sheet it leans on. Anchor's direction is shown as Classic's, because its column does not name it. Beyond the
  task's list:
  - `ROBOT_DATA_GRID.md`, Task 36's flag: the Journey row is gone, the Max Intensity row reads it as fullness 100, and
    the note under the band grid says Journey was never banded and is retired.
  - `GLOBAL_CHAIN_GRID.md`: one sentence beside its two world keys points at the song keys' rows in the sheet.
  - `MELODY_SYSTEM.md`: its link to the renamed retired-dial heading now lands.

  Checked: each of the sheet's fourteen rows was compared by script with its column in `themes.ts` over
  `classic.ts`, and none differs. The draw counts were read off the code: `songMapOf` takes six, `sectionDraws` nine
  and `typeRollOf` eleven, in the order the table gives, and the join brackets (34 to 75) agree with `RATING_BRACKETS`.
  All 76 backticked names added are in the source. The link check found no new break: the four it reports are in
  lines this task did not touch. Crawford's read is the proof.

  **Dependencies:** Task 41.

  **Files:** `docs/SESSION_STORAGE.md`, `docs/PROCEDURAL_GENERATION.md`, `docs/reference/THEME_AND_ASPECT_SHEETS.md`

  **Estimated scope:** S (docs only)

- [x] **Task 45: `CLAUDE.md`'s three lines, the spec's "As built", roadmap 100 and plan.md**

  **Description:** CLAUDE.md's reference lines for `ROBOT_LIFECYCLE.md`, `SONG_SYSTEM.md` and `MELODY_SYSTEM.md`
  take spec Q8's drafts, **shown to Crawford and approved before the commit** (ask first). If the
  `AUDIO_SYSTEM.md` line needs a word for the admission's new rank, it is shown with them. No guardrail changes.
  The spec gains an "As built" section: where the build departed from it (this plan's Architecture Decisions), what
  the two gates moved, whether backlog 98 was seen. Roadmap 100 gains Shipped and Open; plan.md's Stage 3 says
  built.

  **Proof:** Read — Crawford's, of CLAUDE.md's three lines first.

  **Acceptance criteria:**
  - [x] CLAUDE.md changes in those three lines and nowhere else. *(Four: the `AUDIO_SYSTEM.md` line too, which the
        description allows when shown with them. He chose it.)*
  - [x] "As built" names every departure and every moved number.
  - [x] Links in the four files resolve.

  **Verification:**
  - [x] Manual review; his approval of the CLAUDE.md lines recorded in the commit.

  **As built (2026-12-05):** **CLAUDE.md, approved by Crawford before the commit.** Shown the drafts, he chose "Commit
  as drafted" for the three lines and "The rank only" for the `AUDIO_SYSTEM.md` line. The other two choices for that
  line were the rank and the bus, or no change.
  - `ROBOT_LIFECYCLE.md`'s line now has a section's own group out for all of it and the groups behind for their
    spell, each coming out and going home whole on a bar line.
  - `SONG_SYSTEM.md`'s line gains the song map, the section maps and the rating, and the groups with their spells and
    fullness.
  - `MELODY_SYSTEM.md`'s line gains fullness.
  - `AUDIO_SYSTEM.md`'s budget "admits the section's group in front first".

  The spec gains "§8. As built": the two gates (nothing moved), the cost, every departure in the plan's Architecture
  Decisions and the tasks' "As built" notes, what was found and left as it is, and backlog 98 (not seen). Its status
  says built. Its one link to the deleted `melodyJourney.ts` is now plain text. Roadmap 100's status says built, and it
  gains Shipped and Open. plan.md's Stage 3 says built.

  Checked: 237 links in `CLAUDE.md`, the spec, `roadmap.md`, `plan.md` and this plan, none broken. Of the names added,
  four are not in the source, and each appears only where the doc says it is gone (`journeyAt`, `melodyJourney`,
  `robotJourney`, `seatsForMeasure`).

  **Dependencies:** Tasks 42, 43, 44.

  **Files:** `CLAUDE.md`, `docs/specs/HOW_BUSY.md`, `docs/todo/roadmap.md`, `docs/todo/plan.md`

  **Estimated scope:** S (docs only)

### Checkpoint: Complete
- [x] `npm run build:types`, `npm run lint`, `npm test`, `npm run build` all clean.
- [x] Every automated acceptance criterion above is met; every pin that moved is named in its commit.
- [x] Docs reflect the shipped code, each name spot-checked against source.
- [x] Any Look or Run not done in its session is flagged here, never silently skipped.
- [x] Ready for Crawford's PR.

**Record (2026-12-05, at `b34b8cba`).** Since Checkpoint F's run at `a65c2dc8` only docs have changed.
- `npm run build:types`: clean.
- `npm run lint`: 0 errors. It printed 4 warnings (`react-refresh/only-export-components`), in `Scenery.tsx` and
  `gemShape.tsx`, which this branch does not touch.
- `npm test`: the full suite, alone, on its first run: 15,677 tests, 15,676 passed, 0 failed, 0 failed files, exit 0.
- `npm run build`: built. Its warnings are the usual ones: the dynamic-import notes and the chunk over 500 kB.

**Left unticked above, each on purpose:**
- **Checkpoint B's full-suite box.** That run exited 1 on backlog 66's worker timeout with no test failing. Every
  later checkpoint's run, and this one, is clean.
- **Checkpoint C's Look,** a count rising partway. It cannot be seen on Kryndara and is pointed at (4, 18) at 80
  BPM. It is his.
- **Task 22's two verification boxes.** Gate A moved nothing, so by the task's own rule nothing was re-run.
- **Task 34's 390 px box.** The row is shorter there by the radio's height, and he kept it at Gate B.
- **The "Reviewed with Crawford" boxes** of Checkpoints A to C are his.

- [x] **Task 46: the archive, after the merge**

  **Description:** On a docs branch from `main` after `feature/how-busy` merges: roadmap 100 moves whole to the
  roadmap archive with a stub left behind, plan.md's Stage 3 section goes and its intro names 100 in the archive,
  and this plan's Status says merged. Links are rebased on the move.

  **Proof:** Read — the link check on the moved entry and the files that point at it.

  **Acceptance criteria:**
  - [x] No link to roadmap 100 is broken by the move.
  - [x] The next free number is unchanged by this task.

  **Verification:**
  - [x] The link check run on the touched files, its counts in the commit.

  **Dependencies:** The merge.

  **Files:** `docs/todo/roadmap.md`, `docs/todo/archive/roadmap-archive.md`, `docs/todo/plan.md`,
  `docs/tasks/HOW_BUSY.md`

  **Estimated scope:** XS (docs only)

  **As built (2026-12-05):** on `docs/archive-100` from `main` at the merge (PR #679). Roadmap 100 moved whole to the
  archive, links rebased. Its stub keeps the heading and the Open list, as roadmap 97's did, since every item on it is
  still open. plan.md does as it did for Stages 1 and 2: Stage 3's section is gone, and the intro names roadmap 100 in
  the archive and says Stage 4 is next, the stage numbers kept. The next free number stays 101.

## Results

Filled in as the build goes. Empty until then.

### Gate A: the busy run (Task 21)

Run 2026-12-04 on `feature/how-busy`: `npm run sketch:busy` (about two minutes a project, exit 0) and
`npm run sketch:songs` (19 s, exit 0). The sketch config runs each harness in both Vitest projects (node and jsdom),
so each prints twice; the copies agree, and one is copied here. The busy run is the song sim over the 121 grid worlds,
the opener and one whole setlist each (540 songs a tempo), at 25, 60, 100 and 160 BPM. The robots play their Classic
melodies under every theme (the players read the loading context), but only the notes row reads a melody, and it is
printed under Classic alone.

#### Spec §5.5, each measured number against its bar

| Criterion | Bar | Measured | |
|---|---|---|---|
| The last chorus's average rating over the first's, under Classic | 70 % of songs with two choruses | 81.2 % of 399 at every tempo (the last chorus fuller in 81.0–81.2 %) | MET |
| Places in a shape holding a song's highest rating, under Classic | 3 or more in each shape | opener 5, bridge 7, back-to-verse 6, two-verses 7, at every tempo | MET |
| Notes a bar at the median, bracket to bracket (0–33, 34–50, 51–66, 67–75, 76–100) | rising | 22, 43, 68, 90, 107 at 25, 100 and 160 BPM; 23, 44, 68, 91, 107 at 60 | MET |
| Late members in the loop sim at 20, 110 and 200 BPM | 0, as today | 0 of 952, 0 of 2,666, 0 of 2,495 | MET |
| Turn-backs in the loop sim at 20, 110 and 200 BPM | 0, as today | 0, 0, 0 | MET |
| The shortest spell with an edge partway | 36 s | 38 s at 25 BPM, 36 s at 60, 100 and 160 | MET |

The song run's own criteria, carried from roadmap 97, are met too: the opener's chorus inside 70 s at every seeded
tempo (longest 58 s, at 25 BPM), and every shape's length inside spec §1.5's worked table at all ten tempos.

#### What Q7 and Q5 are read against

**Q7, "as written" at 25.** Under Classic:
- 71.3–72.5 % of group-bars are at 25 or over (the median group fullness is 30.7–31.0).
- A song's own share runs from about 24 % to 100 % (median 73–74 %).
- No song is never at it.
- On a song's first bar, every group out on it reads least 0, median 21–23 and most 100. At the median, a group on
  a song's first bar is under as written, so it plays thinned.

Under the thirteen themes:
- The share at 25 or over runs from 46.6 % (trench, 60 BPM) to 80.2 % (shatter, 25 and 160 BPM).
- The first bar's median runs from 17.0 (trench and openWater, 60 BPM) to 31.6 (polarLow, 25 BPM).
- About half (46.6–51.2 %) holds for four themes: float, trench, floe and openWater. Their first ratings run 10–15
  to 60–70, and they are the only themes with songs in which no group ever reaches 25. That is one to three songs of
  540 (0.2–0.6 %).

**Q5, the group in front admitted first.** The phone is the real admission, run bar by bar over who is out, with no
Solo or Highlight.
- **At a cap of 4 (Light):**
  - a song puts out 6 robots at the median for the group in front (0 to 16);
  - 29.5–30.7 % of section starts put one out;
  - on 4.1 % of bars a robot of the group in front still waits, because its group has more robots out than the cap.
- **At a cap of 8 (Standard):**
  - 1 robot at the median (0 to 12);
  - 10.6–11.3 % of section starts put one out;
  - a robot of the group in front never waits.
- **For scale:**
  - more than 4 robots are out on 81.4–81.9 % of bars;
  - more than 8 are out on 54.4–55.0 % of bars;
  - never more than 12.

#### Worth his eye

- **Joins partway are rare.** A song has none at the median at every tempo, and at most 4 (25 BPM) or 1 to 2
  (60 to 160 BPM). At 60 and 100 BPM only 50.2 % of verses and choruses are long enough for one; at 25 and 160 all are.
  This goes with Checkpoint C's flag: none at 66 to 79 or 159 BPM.
- **A join's thinning.** When the joiner comes in at full, the groups already out fall 9.2–9.9 points at the median,
  at every tempo. A fade spreads the fall: 9.3 at 25 BPM, 4.6 at 60, 3.3 at 100, 1.8 at 160.
- **The peaks.** In three shapes the highest rating sits on the last chorus in most songs: the opener 80–81 of 121,
  bridge 74–75 of 139, two-verses 78 of 139. Back-to-verse's sits on its outro in 65 of 141 songs, and on its chorus in
  42.
- **By seat or own.**
  - 50.5–50.6 % of the spells of a company behind play their own melodies.
  - By third up the bracket, the share is about 20 %, 53 % and 76 %.
  - That is near the odds' line at the thirds' middles (23 %, 50 %, 77 %).
- **The maps do not move with tempo.** Under every theme, the four tempos' map rows are the same.
- **Thin first bars after a one-bar gap** at 20 and 25 BPM are as Checkpoint C left them (345 and 223 of 540).

#### The busy run under Classic

**The song maps.**

| BPM | Songs | Climb, level, fall | Two, three, four points | First rating (least, median, most) | Last rating (least, median, most) |
|---|---|---|---|---|---|
| 25 | 540 | 72.2 %, 20.2 %, 7.6 % | 70.2 %, 18.5 %, 11.3 % | 20.0, 34.2, 100.0 | 21.6, 79.3, 99.9 |
| 60 | 540 | 72.2 %, 20.2 %, 7.6 % | 70.2 %, 18.5 %, 11.3 % | 20.0, 34.2, 100.0 | 21.6, 79.3, 99.9 |
| 100 | 540 | 72.2 %, 20.2 %, 7.6 % | 70.2 %, 18.5 %, 11.3 % | 20.0, 34.2, 100.0 | 21.6, 79.3, 99.9 |
| 160 | 540 | 72.2 %, 20.2 %, 7.6 % | 70.2 %, 18.5 %, 11.3 % | 20.0, 34.2, 100.0 | 21.6, 79.3, 99.9 |

**Two choruses.**

| BPM | Songs with two choruses | Last chorus higher | Last chorus fuller |
|---|---|---|---|
| 25 | 399 | 81.2 % | 81.2 % |
| 60 | 399 | 81.2 % | 81.2 % |
| 100 | 399 | 81.2 % | 81.0 % |
| 160 | 399 | 81.2 % | 81.0 % |

**Where a song's highest rating is**, by section index from 0.

| BPM | Shape | Songs | Where the highest rating is (section index: songs) |
|---|---|---|---|
| 25 | opener | 121 | #0 intro: 1, #1 chorus: 24, #2 verse: 1, #3 chorus: 80, #4 outro: 15 |
| 25 | bridge | 139 | #0 intro: 5, #1 verse: 3, #2 chorusIntro: 6, #3 chorus: 12, #5 chorusIntro: 25, #6 chorus: 74, #7 outro: 14 |
| 25 | back-to-verse | 141 | #0 verseIntro: 5, #1 verse: 2, #2 chorus: 42, #4 verseIntro: 4, #5 verse: 23, #6 outro: 65 |
| 25 | two-verses | 139 | #0 intro: 4, #1 verse: 3, #2 verseOutro: 2, #3 chorus: 14, #5 verseOutro: 27, #6 chorus: 78, #7 outro: 11 |
| 60 | opener | 121 | #0 intro: 1, #1 chorus: 24, #2 verse: 1, #3 chorus: 80, #4 outro: 15 |
| 60 | bridge | 139 | #0 intro: 5, #1 verse: 3, #2 chorusIntro: 6, #3 chorus: 12, #5 chorusIntro: 25, #6 chorus: 74, #7 outro: 14 |
| 60 | back-to-verse | 141 | #0 verseIntro: 5, #1 verse: 2, #2 chorus: 42, #4 verseIntro: 4, #5 verse: 23, #6 outro: 65 |
| 60 | two-verses | 139 | #0 intro: 4, #1 verse: 3, #2 verseOutro: 2, #3 chorus: 14, #5 verseOutro: 27, #6 chorus: 78, #7 outro: 11 |
| 100 | opener | 121 | #0 intro: 1, #1 chorus: 24, #2 verse: 1, #3 chorus: 81, #4 outro: 14 |
| 100 | bridge | 139 | #0 intro: 5, #1 verse: 3, #2 chorusIntro: 6, #3 chorus: 12, #5 chorusIntro: 25, #6 chorus: 75, #7 outro: 13 |
| 100 | back-to-verse | 141 | #0 verseIntro: 5, #1 verse: 2, #2 chorus: 42, #4 verseIntro: 4, #5 verse: 23, #6 outro: 65 |
| 100 | two-verses | 139 | #0 intro: 4, #1 verse: 3, #2 verseOutro: 2, #3 chorus: 14, #5 verseOutro: 27, #6 chorus: 78, #7 outro: 11 |
| 160 | opener | 121 | #0 intro: 1, #1 chorus: 24, #2 verse: 1, #3 chorus: 81, #4 outro: 14 |
| 160 | bridge | 139 | #0 intro: 5, #1 verse: 3, #2 chorusIntro: 6, #3 chorus: 12, #5 chorusIntro: 25, #6 chorus: 75, #7 outro: 13 |
| 160 | back-to-verse | 141 | #0 verseIntro: 5, #1 verse: 2, #2 chorus: 42, #4 verseIntro: 4, #5 verse: 23, #6 outro: 65 |
| 160 | two-verses | 139 | #0 intro: 4, #1 verse: 3, #2 verseOutro: 2, #3 chorus: 14, #5 verseOutro: 27, #6 chorus: 78, #7 outro: 11 |

**Who is out,** a bar.

| BPM | Bars | One, two, three, four groups | Robots out (least, median, most) | Over 4 | Over 8 | Over 12 |
|---|---|---|---|---|---|---|
| 25 | 31627 | 20.9 %, 26.7 %, 42.3 %, 10.1 % | 2, 9, 12 | 81.4 % | 54.4 % | 0.0 % |
| 60 | 31627 | 20.1 %, 26.9 %, 42.7 %, 10.2 % | 2, 9, 12 | 81.9 % | 55.0 % | 0.0 % |
| 100 | 63254 | 20.6 %, 26.7 %, 42.6 %, 10.1 % | 2, 9, 12 | 81.7 % | 54.7 % | 0.0 % |
| 160 | 126508 | 20.7 %, 27.0 %, 42.4 %, 9.9 % | 2, 9, 12 | 81.6 % | 54.4 % | 0.0 % |

**Joins and leaves partway,** a song.

| BPM | Joins a song (least, median, most) | Leaves a song | Verses and choruses long enough | Shortest spell partway, s | Fades, in at full |
|---|---|---|---|---|---|
| 25 | 0, 0, 4 | 0, 0, 2 | 1759: 100.0 % | 38 | 122, 117 |
| 60 | 0, 0, 1 | 0, 0, 1 | 1759: 50.2 % | 36 | 15, 17 |
| 100 | 0, 0, 2 | 0, 0, 1 | 1759: 50.2 % | 36 | 23, 28 |
| 160 | 0, 0, 2 | 0, 0, 1 | 1759: 100.0 % | 36 | 49, 51 |

**How thin.**

| BPM | Group fullness (least, median, most) | At 25 or over | A song (least, median, most) | Songs never at it | First bar (least, median, most) |
|---|---|---|---|---|---|
| 25 | 0.0, 31.0, 100.0 | 72.5 % | 24.2 %, 73.8 %, 100.0 % | 0.0 % | 0.0, 23.0, 100.0 |
| 60 | 0.0, 30.7, 100.0 | 71.3 % | 24.2 %, 72.9 %, 100.0 % | 0.0 % | 0.0, 21.0, 100.0 |
| 100 | 0.0, 30.8, 100.0 | 71.8 % | 23.9 %, 73.4 %, 100.0 % | 0.0 % | 0.0, 22.0, 100.0 |
| 160 | 0.0, 31.0, 100.0 | 72.5 % | 23.6 %, 73.9 %, 100.0 % | 0.0 % | 0.0, 22.0, 100.0 |

**Notes a bar,** by the bracket of the bar's rating (bars: least, median, most).

| BPM | 0–33 | 34–50 | 51–66 | 67–75 | 76–100 |
|---|---|---|---|---|---|
| 25 | 4078: 2, 22, 84 | 6843: 3, 43, 124 | 10357: 6, 68, 158 | 4760: 9, 90, 165 | 5589: 18, 107, 183 |
| 60 | 4078: 2, 23, 84 | 6843: 5, 44, 116 | 10357: 6, 68, 158 | 4760: 9, 91, 165 | 5589: 17, 107, 183 |
| 100 | 8120: 2, 22, 84 | 13685: 3, 43, 124 | 20764: 6, 68, 158 | 9573: 9, 90, 165 | 11112: 17, 107, 183 |
| 160 | 16217: 2, 22, 84 | 27364: 3, 43, 124 | 41561: 6, 68, 164 | 19166: 9, 90, 165 | 22200: 17, 107, 183 |

**A join's thinning,** in points, each group already out (groups: least, median, most).

| BPM | Fading in: falls (least, median, most) | In at full: falls |
|---|---|---|
| 25 | 210: 3.6, 9.3, 22.9 | 207: 3.1, 9.2, 23.2 |
| 60 | 28: 1.1, 4.6, 13.5 | 32: 4.5, 9.6, 19.7 |
| 100 | 40: 1.0, 3.3, 9.9 | 49: 4.8, 9.6, 20.6 |
| 160 | 82: 0.3, 1.8, 6.9 | 88: 4.8, 9.9, 22.9 |

**By seat or own,** by where the rating on the spell's first bar sits in its bracket (spells: the share on their own).

| BPM | Spells | On their own melodies | 0–33 % up the bracket | 33–67 % | 67–100 % |
|---|---|---|---|---|---|
| 25 | 1822 | 50.5 % | 603: 20.2 % | 554: 52.9 % | 665: 75.9 % |
| 60 | 1822 | 50.6 % | 600: 20.3 % | 564: 53.5 % | 658: 75.7 % |
| 100 | 1800 | 50.5 % | 596: 20.5 % | 552: 53.3 % | 652: 75.6 % |
| 160 | 1785 | 50.5 % | 591: 20.3 % | 551: 53.0 % | 643: 76.0 % |

**The phone,** no Solo or Highlight.

| BPM | Cap | Put out for the group in front, a song (least, median, most) | Section starts putting one out | Bars a robot in front waits |
|---|---|---|---|---|
| 25 | 4 | 0, 6, 16 | 29.5 % | 4.1 % |
| 25 | 8 | 0, 1, 12 | 10.6 % | 0.0 % |
| 60 | 4 | 0, 6, 16 | 30.7 % | 4.1 % |
| 60 | 8 | 0, 1, 12 | 11.3 % | 0.0 % |
| 100 | 4 | 0, 6, 16 | 30.4 % | 4.1 % |
| 100 | 8 | 0, 1, 12 | 11.2 % | 0.0 % |
| 160 | 4 | 0, 6, 16 | 29.9 % | 4.1 % |
| 160 | 8 | 0, 1, 12 | 11.0 % | 0.0 % |

#### The map and thinness rows under each theme

Classic first, for comparison. Each theme's map rows are the same at all four tempos (checked on the output, not by
eye), so they take a line a theme here; the harness prints them a line a tempo.

| Theme | Songs | Climb, level, fall | Two, three, four points | First rating (least, median, most) | Last rating (least, median, most) |
|---|---|---|---|---|---|
| classic | 540 | 72.2 %, 20.2 %, 7.6 % | 70.2 %, 18.5 %, 11.3 % | 20.0, 34.2, 100.0 | 21.6, 79.3, 99.9 |
| float | 540 | 33.3 %, 50.2 %, 16.5 % | 70.2 %, 18.5 %, 11.3 % | 15.0, 37.1, 65.0 | 15.8, 40.2, 64.9 |
| anchor | 540 | 72.2 %, 20.2 %, 7.6 % | 70.2 %, 18.5 %, 11.3 % | 30.0, 40.6, 100.0 | 31.2, 86.2, 99.9 |
| shatter | 540 | 61.1 %, 11.1 %, 27.8 % | 70.2 %, 18.5 %, 11.3 % | 30.0, 46.7, 100.0 | 30.2, 87.6, 99.9 |
| undertow | 540 | 51.9 %, 31.7 %, 16.5 % | 70.2 %, 18.5 %, 11.3 % | 20.0, 34.4, 85.0 | 20.8, 60.6, 84.9 |
| trench | 540 | 33.3 %, 50.2 %, 16.5 % | 70.2 %, 18.5 %, 11.3 % | 10.0, 32.1, 60.0 | 10.8, 35.2, 59.9 |
| tidepool | 540 | 61.1 %, 31.3 %, 7.6 % | 70.2 %, 18.5 %, 11.3 % | 25.0, 37.5, 85.0 | 26.2, 68.5, 84.9 |
| floe | 540 | 23.0 %, 60.6 %, 16.5 % | 70.2 %, 18.5 %, 11.3 % | 15.0, 35.6, 60.0 | 15.8, 36.5, 59.5 |
| thicket | 540 | 61.1 %, 31.3 %, 7.6 % | 70.2 %, 18.5 %, 11.3 % | 30.0, 42.5, 100.0 | 31.2, 79.3, 99.9 |
| wreck | 540 | 33.3 %, 27.8 %, 38.9 % | 70.2 %, 18.5 %, 11.3 % | 20.0, 51.6, 85.0 | 20.1, 48.9, 84.9 |
| openWater | 540 | 43.7 %, 39.8 %, 16.5 % | 70.2 %, 18.5 %, 11.3 % | 10.0, 33.3, 70.0 | 10.8, 42.8, 69.9 |
| ventField | 540 | 72.2 %, 11.3 %, 16.5 % | 70.2 %, 18.5 %, 11.3 % | 25.0, 35.6, 100.0 | 25.8, 86.2, 99.9 |
| beacon | 540 | 23.0 %, 69.4 %, 7.6 % | 70.2 %, 18.5 %, 11.3 % | 35.0, 51.4, 70.0 | 36.2, 53.1, 69.7 |
| polarLow | 540 | 51.9 %, 0.0 %, 48.1 % | 70.2 %, 18.5 %, 11.3 % | 10.1, 29.2, 100.0 | 10.0, 85.4, 99.9 |

| Theme | BPM | Group fullness (least, median, most) | At 25 or over | A song (least, median, most) | Songs never at it | First bar (least, median, most) |
|---|---|---|---|---|---|---|
| classic | 25 | 0.0, 31.0, 100.0 | 72.5 % | 24.2 %, 73.8 %, 100.0 % | 0.0 % | 0.0, 23.0, 100.0 |
| classic | 60 | 0.0, 30.7, 100.0 | 71.3 % | 24.2 %, 72.9 %, 100.0 % | 0.0 % | 0.0, 21.0, 100.0 |
| classic | 100 | 0.0, 30.8, 100.0 | 71.8 % | 23.9 %, 73.4 %, 100.0 % | 0.0 % | 0.0, 22.0, 100.0 |
| classic | 160 | 0.0, 31.0, 100.0 | 72.5 % | 23.6 %, 73.9 %, 100.0 % | 0.0 % | 0.0, 22.0, 100.0 |
| float | 25 | 0.0, 25.0, 79.0 | 51.2 % | 0.0 %, 52.6 %, 100.0 % | 0.2 % | 0.0, 22.0, 62.0 |
| float | 60 | 0.0, 25.0, 79.0 | 49.8 % | 0.0 %, 51.0 %, 100.0 % | 0.2 % | 0.0, 20.0, 62.0 |
| float | 100 | 0.0, 25.0, 79.0 | 50.7 % | 0.0 %, 51.8 %, 100.0 % | 0.2 % | 0.0, 20.9, 62.0 |
| float | 160 | 0.0, 25.0, 79.0 | 51.2 % | 0.0 %, 52.7 %, 100.0 % | 0.2 % | 0.0, 21.0, 62.0 |
| anchor | 25 | 1.0, 33.7, 100.0 | 77.8 % | 20.7 %, 79.2 %, 100.0 % | 0.0 % | 1.0, 25.2, 100.0 |
| anchor | 60 | 1.0, 33.4, 100.0 | 76.2 % | 19.3 %, 78.5 %, 100.0 % | 0.0 % | 1.0, 22.7, 100.0 |
| anchor | 100 | 1.0, 33.6, 100.0 | 77.0 % | 19.1 %, 78.9 %, 100.0 % | 0.0 % | 1.0, 23.5, 100.0 |
| anchor | 160 | 1.0, 33.7, 100.0 | 77.6 % | 19.9 %, 79.3 %, 100.0 % | 0.0 % | 1.0, 24.0, 100.0 |
| shatter | 25 | 1.0, 36.0, 100.0 | 80.2 % | 40.6 %, 81.9 %, 100.0 % | 0.0 % | 1.0, 30.0, 100.0 |
| shatter | 60 | 1.0, 35.7, 100.0 | 79.0 % | 40.0 %, 80.9 %, 100.0 % | 0.0 % | 1.0, 26.4, 100.0 |
| shatter | 100 | 1.0, 35.9, 100.0 | 79.7 % | 40.6 %, 81.4 %, 100.0 % | 0.0 % | 1.0, 27.1, 100.0 |
| shatter | 160 | 1.0, 36.0, 100.0 | 80.2 % | 40.6 %, 82.0 %, 100.0 % | 0.0 % | 1.0, 28.0, 100.0 |
| undertow | 25 | 0.0, 27.3, 97.9 | 60.8 % | 8.3 %, 61.4 %, 99.2 % | 0.0 % | 0.0, 23.7, 76.6 |
| undertow | 60 | 0.0, 27.0, 97.9 | 59.1 % | 4.0 %, 59.8 %, 98.6 % | 0.0 % | 0.0, 21.0, 67.0 |
| undertow | 100 | 0.0, 27.1, 97.9 | 59.9 % | 3.2 %, 60.7 %, 99.2 % | 0.0 % | 0.0, 22.0, 76.6 |
| undertow | 160 | 0.0, 27.3, 97.9 | 60.5 % | 3.4 %, 60.8 %, 99.8 % | 0.0 % | 0.0, 23.0, 76.6 |
| trench | 25 | 0.0, 24.2, 74.0 | 47.7 % | 0.0 %, 49.4 %, 100.0 % | 0.2 % | 0.0, 18.0, 58.0 |
| trench | 60 | 0.0, 24.0, 74.0 | 46.6 % | 0.0 %, 49.3 %, 100.0 % | 0.6 % | 0.0, 17.0, 58.0 |
| trench | 100 | 0.0, 24.1, 74.0 | 47.5 % | 0.0 %, 50.7 %, 100.0 % | 0.2 % | 0.0, 17.7, 58.0 |
| trench | 160 | 0.0, 24.3, 74.0 | 47.8 % | 0.0 %, 50.3 %, 100.0 % | 0.2 % | 0.0, 18.0, 58.0 |
| tidepool | 25 | 0.0, 28.3, 100.0 | 65.0 % | 13.3 %, 66.2 %, 100.0 % | 0.0 % | 0.0, 24.0, 69.1 |
| tidepool | 60 | 0.0, 28.0, 100.0 | 63.5 % | 11.8 %, 65.3 %, 100.0 % | 0.0 % | 0.0, 21.3, 69.1 |
| tidepool | 100 | 0.0, 28.1, 100.0 | 64.2 % | 11.3 %, 65.5 %, 100.0 % | 0.0 % | 0.0, 22.2, 69.1 |
| tidepool | 160 | 0.0, 28.2, 100.0 | 64.7 % | 10.8 %, 65.8 %, 100.0 % | 0.0 % | 0.0, 23.0, 69.1 |
| floe | 25 | 0.0, 25.0, 77.0 | 50.0 % | 1.1 %, 51.3 %, 100.0 % | 0.0 % | 0.0, 22.0, 58.0 |
| floe | 60 | 0.0, 24.5, 77.0 | 48.4 % | 0.0 %, 50.0 %, 100.0 % | 0.4 % | 0.0, 20.0, 58.0 |
| floe | 100 | 0.0, 24.9, 77.0 | 49.7 % | 0.0 %, 51.1 %, 100.0 % | 0.4 % | 0.0, 21.0, 58.0 |
| floe | 160 | 0.0, 25.0, 77.0 | 50.1 % | 0.0 %, 51.3 %, 100.0 % | 0.2 % | 0.0, 21.0, 58.0 |
| thicket | 25 | 1.0, 32.2, 100.0 | 75.4 % | 17.8 %, 77.5 %, 100.0 % | 0.0 % | 1.0, 25.6, 100.0 |
| thicket | 60 | 1.0, 31.8, 100.0 | 73.4 % | 17.8 %, 75.7 %, 100.0 % | 0.0 % | 1.0, 22.1, 100.0 |
| thicket | 100 | 1.0, 32.0, 100.0 | 74.4 % | 17.4 %, 76.9 %, 100.0 % | 0.0 % | 1.0, 23.2, 100.0 |
| thicket | 160 | 1.0, 32.2, 100.0 | 75.2 % | 17.6 %, 77.5 %, 100.0 % | 0.0 % | 1.0, 24.2, 100.0 |
| wreck | 25 | 0.0, 27.0, 87.1 | 59.6 % | 18.6 %, 60.0 %, 100.0 % | 0.0 % | 0.0, 24.7, 76.6 |
| wreck | 60 | 0.0, 26.6, 91.0 | 57.6 % | 9.9 %, 57.8 %, 100.0 % | 0.0 % | 0.0, 22.5, 67.0 |
| wreck | 100 | 0.0, 26.9, 87.1 | 58.7 % | 8.6 %, 58.8 %, 100.0 % | 0.0 % | 0.0, 23.3, 76.6 |
| wreck | 160 | 0.0, 27.0, 87.1 | 59.3 % | 15.7 %, 59.7 %, 100.0 % | 0.0 % | 0.0, 24.0, 76.6 |
| openWater | 25 | 0.0, 25.0, 79.0 | 49.9 % | 1.6 %, 50.5 %, 100.0 % | 0.0 % | 0.0, 19.1, 66.0 |
| openWater | 60 | 0.0, 24.6, 79.0 | 48.4 % | 0.0 %, 50.0 %, 100.0 % | 0.2 % | 0.0, 17.0, 59.1 |
| openWater | 100 | 0.0, 24.9, 79.0 | 49.6 % | 0.0 %, 51.8 %, 100.0 % | 0.2 % | 0.0, 18.0, 59.1 |
| openWater | 160 | 0.0, 25.0, 79.0 | 50.1 % | 0.0 %, 51.6 %, 100.0 % | 0.2 % | 0.0, 18.6, 59.1 |
| ventField | 25 | 0.0, 33.2, 100.0 | 76.8 % | 28.8 %, 77.9 %, 100.0 % | 0.0 % | 0.0, 26.9, 100.0 |
| ventField | 60 | 0.0, 33.0, 100.0 | 75.5 % | 28.8 %, 77.0 %, 100.0 % | 0.0 % | 0.0, 25.0, 100.0 |
| ventField | 100 | 0.0, 33.2, 100.0 | 76.2 % | 28.4 %, 77.7 %, 100.0 % | 0.0 % | 0.0, 25.2, 100.0 |
| ventField | 160 | 0.0, 33.4, 100.0 | 76.8 % | 28.2 %, 78.2 %, 100.0 % | 0.0 % | 0.0, 26.0, 100.0 |
| beacon | 25 | 4.4, 26.7, 90.0 | 58.7 % | 8.3 %, 60.5 %, 100.0 % | 0.0 % | 5.0, 25.5, 56.0 |
| beacon | 60 | 4.4, 26.3, 90.0 | 56.4 % | 8.0 %, 57.4 %, 100.0 % | 0.0 % | 5.0, 21.9, 56.0 |
| beacon | 100 | 4.4, 26.5, 90.0 | 57.7 % | 6.7 %, 59.2 %, 100.0 % | 0.0 % | 5.0, 23.1, 56.0 |
| beacon | 160 | 3.6, 26.7, 90.0 | 58.4 % | 6.7 %, 60.1 %, 100.0 % | 0.0 % | 5.0, 24.0, 56.0 |
| polarLow | 25 | 0.0, 33.1, 100.0 | 75.2 % | 35.0 %, 75.9 %, 99.1 % | 0.0 % | 0.0, 31.6, 100.0 |
| polarLow | 60 | 0.0, 33.0, 100.0 | 74.4 % | 28.7 %, 75.3 %, 100.0 % | 0.0 % | 0.0, 30.8, 100.0 |
| polarLow | 100 | 0.0, 33.1, 100.0 | 75.0 % | 28.2 %, 76.3 %, 100.0 % | 0.0 % | 0.0, 30.8, 100.0 |
| polarLow | 160 | 0.0, 33.3, 100.0 | 75.4 % | 33.3 %, 76.4 %, 100.0 % | 0.0 % | 0.0, 31.1, 100.0 |

#### The song run again (`npm run sketch:songs`)

On the song step as Phase 3 left it, over the same 121 worlds at ten tempos. The cast by section and the time out
before turning are in the run's output and not copied here; the rows Task 21 names are.

**Song lengths** (songs: shortest, median, longest).

| BPM | opener | two-verses | bridge | back-to-verse | 2–7 min | Opener to its chorus |
|---|---|---|---|---|---|---|
| 20 | 121: 8:48, 10:00, 11:36 | 139: 11:36, 13:36, 15:36 | 139: 11:12, 12:24, 14:00 | 141: 8:24, 10:12, 11:36 | 0.0 % | 1:12, 1:12, 1:12 |
| 25 | 121: 7:02, 8:00, 9:17 | 139: 9:17, 10:53, 12:29 | 139: 8:58, 9:55, 11:12 | 141: 6:43, 8:10, 9:17 | 2.0 % | 0:58, 0:58, 0:58 |
| 40 | 121: 4:24, 5:00, 5:48 | 139: 5:48, 6:48, 7:48 | 139: 5:36, 6:12, 7:00 | 141: 4:12, 5:06, 5:48 | 91.3 % | 0:36, 0:36, 0:36 |
| 60 | 121: 2:56, 3:20, 3:52 | 139: 3:52, 4:32, 5:12 | 139: 3:44, 4:08, 4:40 | 141: 2:48, 3:24, 3:52 | 100.0 % | 0:24, 0:24, 0:24 |
| 79 | 121: 2:14, 2:32, 2:56 | 139: 2:56, 3:27, 3:57 | 139: 2:50, 3:08, 3:33 | 141: 2:08, 2:35, 2:56 | 100.0 % | 0:18, 0:18, 0:18 |
| 80 | 121: 4:24, 5:00, 5:48 | 139: 5:48, 6:48, 7:48 | 139: 5:36, 6:12, 7:00 | 141: 4:12, 5:06, 5:48 | 91.3 % | 0:36, 0:36, 0:36 |
| 120 | 121: 2:56, 3:20, 3:52 | 139: 3:52, 4:32, 5:12 | 139: 3:44, 4:08, 4:40 | 141: 2:48, 3:24, 3:52 | 100.0 % | 0:24, 0:24, 0:24 |
| 159 | 121: 2:13, 2:31, 2:55 | 139: 2:55, 3:25, 3:55 | 139: 2:49, 3:07, 3:31 | 141: 2:07, 2:34, 2:55 | 100.0 % | 0:18, 0:18, 0:18 |
| 160 | 121: 4:24, 5:00, 5:48 | 139: 5:48, 6:48, 7:48 | 139: 5:36, 6:12, 7:00 | 141: 4:12, 5:06, 5:48 | 91.3 % | 0:36, 0:36, 0:36 |
| 200 | 121: 3:31, 4:00, 4:38 | 139: 4:38, 5:26, 6:14 | 139: 4:29, 4:58, 5:36 | 141: 3:22, 4:05, 4:38 | 100.0 % | 0:29, 0:29, 0:29 |

Beside spec §1.5's worked table, every shape's shortest and longest equal the worked fewest and most at all ten
tempos (40 of 40 inside).

**The players.**

| BPM | Chorus against verse | Bars out: companies (lowest, median, highest) | Freelancers | Robots | Robots never cast |
|---|---|---|---|---|---|
| 20 | 421 larger, 88 equal, 31 smaller | 38.1 %, 72.3 %, 94.5 % | 24.7 %, 67.0 %, 91.1 % | 24.7 %, 71.9 %, 94.5 % | 0 |
| 25 | 421 larger, 85 equal, 34 smaller | 37.9 %, 72.1 %, 94.0 % | 24.6 %, 67.0 %, 91.1 % | 24.6 %, 71.6 %, 94.0 % | 0 |
| 40 | 425 larger, 77 equal, 38 smaller | 35.2 %, 71.0 %, 93.1 % | 24.6 %, 66.3 %, 90.2 % | 24.6 %, 70.4 %, 93.1 % | 0 |
| 60 | 427 larger, 76 equal, 37 smaller | 34.5 %, 69.8 %, 92.0 % | 24.0 %, 65.3 %, 88.4 % | 24.0 %, 69.4 %, 92.0 % | 0 |
| 79 | 422 larger, 82 equal, 36 smaller | 39.4 %, 69.7 %, 90.6 % | 23.7 %, 65.5 %, 86.7 % | 23.7 %, 68.9 %, 90.6 % | 0 |
| 80 | 425 larger, 78 equal, 37 smaller | 35.3 %, 71.1 %, 93.4 % | 24.7 %, 66.5 %, 90.0 % | 24.7 %, 70.4 %, 93.4 % | 0 |
| 120 | 428 larger, 75 equal, 37 smaller | 40.1 %, 70.1 %, 91.8 % | 24.1 %, 65.6 %, 87.9 % | 24.1 %, 69.6 %, 91.8 % | 0 |
| 159 | 421 larger, 83 equal, 36 smaller | 39.6 %, 69.7 %, 90.4 % | 23.6 %, 65.5 %, 86.5 % | 23.6 %, 68.8 %, 90.4 % | 0 |
| 160 | 425 larger, 78 equal, 37 smaller | 35.3 %, 71.1 %, 93.1 % | 24.6 %, 66.5 %, 89.9 % | 24.6 %, 70.4 %, 93.1 % | 0 |
| 200 | 429 larger, 74 equal, 37 smaller | 35.0 %, 70.6 %, 92.7 % | 24.4 %, 65.9 %, 88.9 % | 24.4 %, 70.2 %, 92.7 % | 0 |

**A song's first bar after its gap** (songs 1 and on).

| BPM | Gaps | One-bar gaps | Songs' first bars | Thin first bars | Robots out on them | Not yet Active |
|---|---|---|---|---|---|---|
| 20 | 540 | 380 | 540 | 345 | 2569 | 1639 |
| 25 | 540 | 244 | 540 | 223 | 2621 | 1071 |
| 40 | 540 | 0 | 540 | 0 | 2691 | 0 |
| 60 | 540 | 0 | 540 | 0 | 2821 | 0 |
| 79 | 540 | 0 | 540 | 0 | 2870 | 0 |
| 80 | 540 | 0 | 540 | 0 | 2702 | 0 |
| 120 | 540 | 0 | 540 | 0 | 2821 | 0 |
| 159 | 540 | 0 | 540 | 0 | 2873 | 0 |
| 160 | 540 | 0 | 540 | 0 | 2712 | 0 |
| 200 | 540 | 0 | 540 | 0 | 2761 | 0 |

**The loop sim on the song step** (121 placed worlds, 10 minutes, the door on).

| BPM | Member exits | Late members | Door wait (median, p90, longest) | Turn-backs | Charging visible | Longest Docked visible |
|---|---|---|---|---|---|---|
| 20 | 952 | 0 (0.0 %) | 17.0 s, 21.1 s, 23.6 s | 0 | 0 | 0.0 s |
| 110 | 2666 | 0 (0.0 %) | 18.6 s, 21.0 s, 23.4 s | 0 | 0 | 0.0 s |
| 200 | 2495 | 0 (0.0 %) | 18.8 s, 21.4 s, 23.5 s | 0 | 0 | 0.0 s |

### Gate A decisions (Crawford)

2026-12-05, after Phase 6 was built and reported: **"all sounds good."** Read as Gate A kept whole: every first cut
of spec §7.3 stands as the busy run measured it, and so do his two changed answers, Q7 ("as written" at 25) and Q5
(the group in front admitted first). The items under "Worth his eye" above are left as they are. Nothing moved.

### Task 22: the run after his picks

Nothing moved, so nothing was re-pinned or run again for this task. Gate A's tables above are the run on the
numbers in the code; Task 40's busy run, on Tasks 1 to 39, matched them row for row.

### Task 40: the cost run and the browser runs

Run 2026-12-05 on `feature/how-busy`, on Tasks 1 to 39 with the cost `it` added.

#### The cost (A20: reported, no bar)

`entriesForStep` was timed one call at a time, on Kryndara's twelve robots as spawn builds them: two companies
seated, eight seats. Each read is 36,864 steps: 9 rounds of 256 bars, the two reads taking turns after a warm-up. The
run was the node project alone, in the foreground, with nothing else running.

| Read | Mean | Median | p99 | Most | Mean as a share of a step at 200 BPM (75 ms) | Most as a share |
|---|---|---|---|---|---|---|
| A rating that moves every bar | 18.7 µs | 15.0 µs | 104.9 µs | 1,723.6 µs | 0.025 % | 2.3 % |
| Every robot held at as written | 8.8 µs | 7.9 µs | 15.1 µs | 2,574.7 µs | 0.012 % | 3.4 % |

- **A moving rating costs about 10 µs more a step.** Its median is twice the held read's, and its p99 seven times,
  so the extra cost sits in a few steps rather than spread over all of them.
- **"Most" is over 1.7 ms in both reads,** the held one included, so it does not come from the moving rating. It is
  most likely a pause in the runtime, such as garbage collection.
- **The other runs agree:**
  - the same command before a tidy: 18.9 and 8.6 µs;
  - `npm run sketch:busy`'s two copies, both projects at once: 21.5 and 19.3 µs moving, 9.3 and 8.7 µs held.

#### The busy run again

`npm run sketch:busy` ran to the end: 2 files, 30 pass, 127 s, exit 0. Every table matches Gate A's, row for row: the
56 rows under Classic and the 65 map and thinness rows under the thirteen themes. Spec §5.5 is MET as Gate A records
it, and the tables are not copied again.

#### In the browser

Four runs on the dev server, in headless Chrome with `?debug` on. A script read these every 200 ms:
- the HUD's song, busy and seats lines;
- the robots the budget lets sound;
- each robot's docking;
- the measure.

**No console error in any run,** nor in the two link runs below. The dev server was stopped after the runs and its
port freed.

**Why another world.** Kryndara lays no join and no leave partway at its own tempo, 89 BPM. The page sets that from
the seed before Power on; the 66 BPM the status block calls its own is the audio store's starting tempo. In the song
sim its whole setlist has one join partway, with no fade, in its fourth song, and only at 20 to 30 BPM. It has no leave
partway at any tempo from 20 to 200. So those looks ran on (160, −160) at 160 BPM, where the sim lays a join without
a fade, one with a fade and a leave in the opener.
- The tempo was set to 160 before Power on.
- The opener's first section had already been laid when the world was built, at the world's own tempo: 12 bars at a
  hold of 2.
- So from bar 12 the run was laid 12 bars ahead of the sim. The looks below give the bars the run laid.

1. **A song end to end, Kryndara at 89 BPM: seen.**
   - **The sections match the sim.** Song 0's five sections and its gap were laid exactly as the song sim lays them
     at 89 BPM: the starts, lengths, holds, maps and groups.
   - **The busy line followed the maps:**
     - it climbed from 45 to 65 through the intro;
     - 69 to 70 in the first chorus;
     - 46 to 52 in the verse;
     - it held 75 in the last chorus;
     - it fell from 60 to 38 over the outro, which borrowed the last chorus's three groups;
     - a dash in the gap;
     - song 1 opened at 14, with the freelancers alone.
   - **The seats line** showed a company with no seats wherever the busy line marked it `own`.
   - **Timing.** The song took 249 s and the gap 19 s.
   - **Found:** on the verse's first bar and the gap's, the seats line showed the company going home still seated for
     one sample, then cleared. This is the moment around a bar line that Task 27 records.
2. **A join partway without a fade: seen,** on (160, −160), the first chorus (bars 12 to 75).
   - The freelancers join on their own melodies at bar 38.
   - They were called one bar ahead (Undocking on bar 37), and were out and sounding on bar 38.
   - On that bar the two groups out fell 11 and 10 points (37 to 26, 34 to 24), and the joiners came in at 24. Gate A's
     median fall is 9.2 to 9.9.
3. **A join partway with a fade: seen,** on the last chorus (bars 116 to 179).
   - The same group joins at bar 135 with a fade of 5.
   - The busy line read `fade 1/5` to `fade 5/5`, with the joiners at 6, 12, 16, 21 and 24. Then it read 24, with no
     fade.
   - The two groups out came down 2 to 3 points a bar (37 to 26, 34 to 24), not all at once.
4. **A leave partway: seen,** the same group leaving after bar 161.
   - It was recalled on bar 145, 16 bars ahead.
   - It was out and sounding to bar 161 and docked on bar 162: the out count went from 12 to 8 on the bar.
   - **Found:** on that bar the two groups left rose 11 and 10 points (26 to 37, 24 to 34). A join can fade in, but
     a leave has no fade, so the rise is a step. For Crawford's ear at Gate B.
5. **A robot moved out of a group behind, mid-section: seen,** in the first chorus at bar 20, in a separate run.
   - Drift Tide, the lead of company 0 (the group behind, seated), was moved to Freelance.
   - On the next sample the seats line re-seated the three left: Azure Warden L, Tidal Drifter 2, Glass Nomad 3.
   - The busy line, the out count and the sounding robots did not change. Drift Tide stayed out with its group's
     fullness (A19).
   - Its level was not read, because the HUD shows no bus level.
6. **A tempo drag across a join: seen,** in the same run as 5.
   - The tempo went from 160 to 90 BPM over 2 s, from bar 37, the bar the joiners were called on.
   - They were out and sounding on bar 38, at 90 BPM, with the same busy line as without the drag:
     `61 · 26 · 24 · 24`.
7. **A tempo drag across a section's end into a borrower: seen, and the borrower's risk happened.**
   - **The drag** went from 160 to 110 BPM over 2.5 s, from bar 168. That is inside the last chorus, after its
     freelancers had left on bar 161.
   - **The outro** (bars 180 to 187) re-derived the chorus at 110 BPM and borrowed three groups. Without the drag it
     would have borrowed two.
   - **The freelancers were called back out for it.** They undocked on bar 179 and were out on bar 180, on time, at
     15 on the busy line. All twelve went home together at the gap. This is the risk table's row: "a group can be
     called out" for a borrower after a drag inside the section before it.
   - **Not quite the look named.** That outro has four chords, not two: an outro plays once, so 4 chords at a hold of
     2 make 8 bars. Song 1's verse intro after it has two chords and borrowed the three groups of the verse's first
     bar, but the drag had settled by then. So no two-chord borrower was entered right after a drag inside its
     neighbour.
8. **The cap of 4 (`?load=light`): seen,** on Kryndara at 89 BPM, bars 0 to 62.
   - **The intro:** eight are out. The four freelancers, the group in front, sound; company 1, on its own melodies
     behind, stands by.
   - **Bar 12, the first chorus.** Company 1 is in front, the freelancers stay out behind, and company 0 arrives on
     its own melodies. On the bar, the sounding four became company 1's. The freelancers were put out, and company 0
     stood by with them (8 standing by).
   - **Bar 36, the verse.** Company 0 is in front, company 1 goes home, and company 0 sounds from the bar.
   - **Bar 60, the last chorus.** Company 1 is in front again, and company 0 is put out for it on the bar.
   - **When they are put out.** Nobody sounding was put out partway through a section. Each change showed on the
     first sample read on the new bar (a measure of exactly 12.00, 36.00 and 60.00). So a robot is put out with the
     bar's tick.
   - **What the HUD cannot show** is how far ahead of the bar line that is: the tick runs ahead by the lookahead.
     Q5's "a little before the bar line" is for his phone at Gate B.

**Found: a link cannot carry a deleted company.**
- With both of Kryndara's companies removed (`removeCompany`, as the company screen's Delete does), Share's encoder
  (`encodeWorldLinkParams(buildSessionPayload())`) gives the bare link, and it loads both companies back.
- The cause: the payload diffs only the companies still live (`companyDiffs`), so a deleted spawn company leaves no
  trace. A save builds the same payload and has the same gap.
- It is the session diff's (roadmap Phases 20 and 21), not this plan's. Recorded, not fixed.
- What a link does carry is a company emptied, with every member moved to Freelance. That link loads two companies
  with no members and twelve freelancers, and the song lays groups of freelancers alone.

#### The listen links for Gate B

Each goes after the dev server's `/trace-atlas/`; `debug&` puts the busy line on the HUD.
- Kryndara (12, 68): `?debug&seed=kr1nd4ra&x=12&y=68`
- Vessport Null (−84, 131): `?debug&seed=qb9mezm3&x=-84&y=131`
- Halcyon Drift (143, −57): `?debug&seed=h4lcy0n&x=143&y=-57`
- Kryndara with its companies deleted by hand: open Kryndara's link, then Probes, each company, Delete. Or the link
  with both companies emptied (above). It lays groups of freelancers alone from its second section; that it sounds
  the same as a deletion was not checked:
  `?debug&seed=kr1nd4ra&x=12&y=68&s=1.q1ZKUbKqVkrOzy1IzKvUNdBNTUtOM0pLLQKJAono2FoduKyhbpJ5pWFeRhlYD0S2thYA`

### Gate B (Crawford)

2026-12-05, after Phase 6 was built and reported with the listen links above: **"all sounds good."** Read as Gate B
passed with nothing moved: the level behind (`BEHIND_VOLUME`), the fade's odds and length, a join's thinning and
"as written" at 25 stay as built, and the admission stays Task 18b's rank. Which worlds and which devices he heard
is not recorded; he did not name them.

Left as they are, each put to him with the report:
- After a leave partway, the groups left rise about 10 points on one bar, with no fade (Task 40, look 4).
- The borrower's risk, seen after a drag on a four-chord outro (Task 40, look 7).
- A link or a save cannot carry a deleted company. It is the session diff's, not this plan's (Task 40, "Found").
- A tempo set before Power on does not reach the opener's first section (Task 40).
- Max Intensity fills its row alone at 1440 px; at 390 px the row is shorter by the radio's height (Task 34).
- `docs/reference/ROBOT_DATA_GRID.md` still has a Journey row (Task 36); the lore label "Drift Reach" still suggests
  the journey (Task 39).

### Task 41: what he moved

Nothing, so nothing was changed or re-pinned. The suite on the code as it stands is Checkpoint F's run at
`a65c2dc8`; no code has changed since.

### The five-axis review (2026-12-05)

`code-review-and-quality` on Tasks 1 to 45 at `35e85d50`; the verdict was approve. 43 conditions were flipped one at
a time: 41 failed a test, one changes nothing (a borrower's neighbour on the wrong side gives the same groups), and
one was a gap: with `takeBusLifts`'s `first || (moved.get(robotId) ?? false)` cut to `first`, the full suite still
passed. Spec §8.7 holds the rule his answer made.

**His answer to its question: A, "keep it".** Solo plays a robot as it sits in the mix. A soloed robot (no station
fade) follows its group's level across bar lines, and a late robot with no fade yet comes back to its full Volume on
the next section's first bar. B would have played both at their own Volume.

**What he asked for: "add the test and fix the nits".** Four commits:
- `25b30254` **test:** a quiet robot behind keeps its first floor lift as a point, though its group level moves on
  the same step. It fails under the gap's flip (1 failed, 61 passed in `AudioEngine.floor.test.ts`).
- `616ca631` **refactor:** the rating brackets are written once, in `sectionGroups.ts` (`BRACKET_TOPS`, `bracketOf`,
  `bracketFloor`, `placeInBracket`), and the busy run imports them. No test for it: nothing moves. Its proof is
  sectionGroups, its worlds sweep, busyRun and songForm's tests passing as they were (326), the own picks against the
  test's own oracle among them.
- `75eb813f` **perf:** `partsAt` works out a bar's shares once a call, not once a group. No test for it: nothing
  moves. Its proof is the tests of every `partsAt` caller passing as they were (862).
- `65d986d1` **fix:** `runEnd` is none for a robot with no spell in the first section. RED first: the new case threw
  on the `!`.

**The checks at `65d986d1`:** `npm run build:types` clean, and ESLint clean on every file touched. The full suite
ran once: 381 files, 15,679 tests, 15,678 passed, 1 skipped, 0 failed. It exited 1 on backlog 66's `onTaskUpdate`
worker timeout, as Checkpoint B's did. A second run, for a clean exit, was cut off when the machine crashed and was
not run again.

**Left, not asked for:** the measure read's move out of `AudioEngine.ts`, `busyRun.ts`'s "no Tone" header, and the
PR's size.

## Risks and Mitigations

| Risk | Impact | Mitigation |
|---|---|---|
| With "as written" at 25 (Q7) a song's quiet opening is no longer thin: one group alone at 25 or 30 plays its melody whole, where he had confirmed half of it | Medium | Task 20 prints the fullness of a song's first bar and the share of group-bars at as written or over; Gate A reads them before anything is wired. The lever is the theme's low band; the number itself is one constant |
| Just after a join every group out sits under as written (about 17), so the bar a group joins on is thinner per robot than the bar before | Medium | It is his table; the group in front takes the largest weight (A11) and a fade spreads it (A12). Task 20 prints the fall; Gate B's ear |
| A robot of a group behind is put out on a low Robot Load when the group in front arrives (Q5), and is heard to drop out mid-phrase, a little before the bar line | Medium | It leaves as a robot a Solo puts out does today, a path already in use. Task 20 counts how often; Task 40 watches one against the bar line; the phone at Gate B. A softer way out is a new task (Task 41) |
| The level behind as a Volume reading (Q3) turns a louder robot down further, so a company with Volumes set apart narrows while it is behind; a robot at full Volume is 10 dB down | Low | Seeded members share their founder's Volume and move together. Tested at three Volumes (Task 28); Gate B's ear moves `BEHIND_VOLUME` |
| Spec §7.2's choices (A1 to A22) and §7.3's first-cut numbers are Claude's and were not gone through one by one | Medium | Each is listed for him to strike; the numbers are what Gate A measures; a struck choice names its task in Open Questions |
| More robots are out at once (up to twelve), so the audio load and the phone's cap are reached more often | Medium | Task 19's share of bars over 4, 8 and 12; Task 20's phone row; the budget's caps are untouched; the phone at Gate B; Task 40's cost |
| The admission's new rank changes who sounds in every world on a low Robot Load, not only at a section's start | Medium | `frontIds` is optional and empty with no song (Task 18b's unmodified cases); Solo and Highlight still outrank it (Tasks 18b, 30b); the signature gains only the front ids, so battery ticks do not reconcile |
| `SongEnv.bands` is optional, so a live caller that forgets it plays Classic's maps in a themed world | Medium | Three live callers only; each has a RED case under a theme (Tasks 12, 25). The pure modules cannot read the loading context |
| An untouched world stops diffing to `{}` partway through Journey's removal | High | The save stops reading `journey` (Task 37) before spawn and the baseline stop writing it, together, in Task 38; the untouched-world case runs in both |
| The engine lays a section one bar ahead of the tick, from a roster or a tempo that then changes before the bar line | Low | Task 25's case holds the two equal; the engine reads the locale's own section from the next measure on. The same half-second window roadmap 99's seats have |
| A borrower's groups are re-derived on its first bar, so after a tempo drag across a spell's threshold a group can be called out for a two-chord section | Low | Only after a drag inside the section before it; the robot leaves by today's "the bar line proved the forecast wrong" rule. Task 40 drags the tempo there and records what happens |
| The fade as sixteen short ramps a bar is heard as steps, or its first write clicks | Low | Each ramp is one tick long, as the lifts' are; the first write is a point before the first note. Task 40 watches a faded join; Gate B's ear. The fallback is one ramp a bar, at the cost named in Architecture Decisions |
| The laid section's shape changes under five source files and eight test files | Medium | Expand and contract over Tasks 12 to 16, the suite green at each; every moved pin and fixture named in its commit |
| The worlds sweep and the tallies slow the suite | Low | The sweep lays sections and runs no docking sim (under 10 s alone); the harness is not part of `npm test` |
| Backlog [98](../todo/backlog.md#98-songs-a-tempo-drag-up-can-empty-an-outro-for-two-bars) is still there | Low | Not aimed at (spec §1.12). An outro with more than one group out is harder to empty; "As built" says whether it was seen |

## Open Questions

Spec §7.4's eight, **answered by Crawford on 2026-12-04** ("1) A 2) A 3) B 4) A 5) B 6) A 7) B, how's 25? 8) A").

1. **One branch or two? (Q1)** **Answered: one,** `feature/how-busy`.
2. **The count inside "up to" (Q2).** **Answered: join ratings** (Task 8).
3. **The 75 % (Q3).** **Answered: his Volume slider at three quarters,** not a fixed gain. Tasks 28 and 29 are
   written on it (`BEHIND_VOLUME`); 6.5 to 8.5 dB down on a seeded robot, his to move by ear at Gate B.
4. **The fade in (Q4).** **Answered: as written,** one join in two, over 8 seconds, no fade on a leave (Task 9).
5. **The phone (Q5).** **Answered: put the group in front ahead.** New Tasks 18b (the rank, pure) and 30b (the
   budget told who is in front); Task 20's phone row counts what it puts out.
6. **The themes (Q6).** **Answered: all thirteen rows now** (Task 2).
7. **How thin it is (Q7).** **Answered: change it now, "how's 25?"** Worked through his table, 25 is the number it
   shares out around, so it is `FULLNESS_AS_WRITTEN` (Tasks 18, 20, 24). The price, a song's opening no longer thin,
   is the first risk above and is read at Gate A.
8. **CLAUDE.md (Q8).** **Answered: the three reference lines,** shown to him before Task 45's commit.

Spec §7.1's eight assumptions and two readings were put to him in plain terms with the questions; he struck none.
Still his to strike before Task 1: §7.2's choices (A1 to A22) and §7.3's numbers and theme table. Every task builds
on them as they stand.

What this plan filled in beyond the spec. Each is Claude's, and each is in "As built" when the spec gains it.

9. **Two small sections in a row share one line** on the section map, since each would otherwise run to the other
   (`back-to-verse`'s chorus outro and verse intro). **Planned**; a spec gap.
10. **A borrower takes its neighbour's order, weights, take and `own`,** worked out again on its own first bar from
    the tempo and the companies then. **Planned.** The other choice hands the neighbour's laid groups down as they
    were, which holds through a tempo drag and keeps old robot ids through a company edit.
11. **The fade is written each sixteenth,** not as one ramp a bar, so a Volume edit or swell in mid-fade does not
    cut it short. **Planned.**
12. **Outside its spell a robot's fade share is 1,** so a robot soloed in its station is heard before its group
    fades in. **Planned.**
13. **`SongEnv.bands` is optional and absent means Classic's.** **Planned.** Required bands would catch a missed
    caller at compile time, at the cost of some 25 test environments.
14. **The themes' columns are built before Gate A,** so the run can print every theme. **Planned.**
15. **"A few points" is 4** in the no-step test. **Planned.**
16. **A robot's path follows its company as the store has it now.** A robot moved between companies mid-section
    keeps its laid group's fullness (A19) and takes its new company's path on its next bar. **Planned.**
17. **Where things live:** `songGroups` in `songForm.ts`, the tallies in `busyRun.ts`, `worldKeyOf` in
    `utils/worldKey.ts`, `SongBands` in `bandKeys.ts`. **Planned.**
18. **Journey's removal is before Gate B,** as the song form's removals were, so the listen is on what merges.
    **Planned.**
19. **"Put the group in front ahead" is a rank, not a reserve** (spec A22): under a Highlight, over everyone else,
    and a robot it puts out stands by at once, as one a Solo puts out does. **Planned,** from his answer to Q5. The
    other reading keeps slots empty for a group in front that has not arrived.
20. **Two tasks carry a letter** (18b, 30b) so the 46 written before his answers keep their numbers. **Planned.**

Numbers 10, 12 and 16 were shown to him in plain terms on 2026-12-04 with the questions ("three of the plan's own
choices you could notice"); he struck none.
