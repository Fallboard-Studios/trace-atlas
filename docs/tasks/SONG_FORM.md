# Implementation Plan: The Song Form — a world plays songs built from sections, on today's notes

Source spec: [docs/specs/SONG_FORM.md](../specs/SONG_FORM.md) (approved by Crawford, 2026-12-02, with his answers to
its seven questions). Source intent: [docs/intent/song-form.md](../intent/song-form.md). Roadmap
[97](../todo/roadmap.md#97-the-song-form-a-world-plays-songs-built-from-sections); Stage 1 of
[plan.md](../todo/plan.md).

**Status:** plan written 2026-12-02. Crawford read it the same day, changed one decision (Open Question 8) and
answered the other five as planned (Open Questions 9 to 13). No question is open. Part 1 (Tasks 1 to 13) merged as
PR #670; this plan merged as PR #671. Tasks 14 to 36 are built on `feature/song-form`; at Gate A Crawford moved the
hold's thresholds to 80 and 160 (Task 29). Phase 7 (the wiring) is done. Phase 8 (the removals, Tasks 37 to 40)
is done too, built in the order 39, 38, 37, 40 (see Phase 8). Task 41's runs are in Results, and **Gate B passed**
(Crawford, 2026-12-03). Phase 9's docs (Tasks 42 to 44) are done and Checkpoint Complete's checks are run.
`feature/song-form` merged as PRs #672 and #673 (2026-12-03), and Task 45 archived roadmap 95 and 97 the same day.
Every box is ticked, the review boxes on Crawford's word (2026-12-03).

## Overview

Two parts on two branches (spec §0; Q4, his yes).

**Part 1, `world-tune-removal`** (Tasks 1 to 13, branch `feature/world-tune-removal` from `main`, its own PR). The
world tune (roadmap 95) and its dial come off `main`. It is a deletion, taken from the outside in:

1. **The dial** (Tasks 1–5): the Fleet screen's slider, the link, the save, the store and its seeded draw, the band,
   the schema and the copy.
2. **The engine** (Tasks 6–11): the dev ring, the loudness probe's tune half, the dip and the singer's lift, the cast
   and the registry's parts, what they leave with no caller, then the tune's own files.
3. **Its docs** (Tasks 12–13).

**Part 2, `song-form`** (Tasks 14 to 45, branch `feature/song-form` from `main` once Part 1 has merged). The form and
its two readers:

4. **The tables and the form** (Tasks 14–20): the chord table read by row, the types and tables, and the pure
   `songForm.ts`. Nothing calls them yet.
5. **The step, beside today's** (Tasks 21–24): a new pure docking step in `robotSystems.ts` that reads the form. The
   live tick is untouched.
6. **The start, the sim and the run** (Tasks 25–28). Then **Gate A: the numbers**, and Task 29 pins his picks.
7. **Wiring** (Tasks 30–36): the tick, the spawn, the prove-it, the engine's chord read, the `?debug` line, the
   integration test, the loop sim.
8. **What the form replaces** (Tasks 37–40): the old step and `shiftPlan.ts`, the old start, the cover sim,
   `batterySize`.
9. **Gate B and the docs** (Tasks 41–45): the browser runs, then **Gate B: Crawford's ear, the stop point**, then
   the docs and the archive.

Three places stop for Crawford: the end of Part 1 (his PR), **Gate A** after Task 28 and **Gate B** at Task 41.

## Architecture Decisions

**Part 1**

- **Outside in, so every commit compiles.** A reader goes before what it reads: the screen, then the link and the
  save, then the store, then the band and the schema, then the engine, then the files. From Task 4 nothing pushes the
  dial to the engine, so the engine's own value stays 0, which is "no tune": no world sings it from that commit on,
  and Tasks 6 to 11 delete code that no longer runs.
- **The removal is wider than spec §1.13 first listed.** The caller check on 2026-12-02 found the dev server's red
  ring, the singer's lift maths and levels, the loudness probe's tune half, and `journeyTripAt`. The spec's §1.13 now
  names them, and Tasks 6, 7, 10 and 11 remove them.
- **One behaviour is tested: old saves and old links still load.** Tasks 2 and 3 each start with a test that fails
  today (a payload or a blob that carries the dial has it read) and passes once the reader is gone. Every other task
  of Part 1 only deletes, so it has no test and names a Read, a Look or a Run (CLAUDE.md).
- **CLAUDE.md is edited in two steps, both on his "do it" (Q6).** Task 13 takes the world tune's sentence out of the
  Melody Logic guardrail, on the branch that takes the tune out of the code. Task 44 writes the two new sentences, on
  the branch that builds what they describe. Between the two merges the guardrail says nothing about the form.

**Part 2**

- **New beside old until the switch.** The new step (`stepSongLifecycle`), the new start (`generateSongStart`) and
  the song sim are new functions. `stepShiftLifecycle`, `generateRosterStart` and the shift cover sim stay as they
  are until the tick has moved (Task 30) and are removed in Tasks 37 to 39. The suite is green at every commit and
  the live world does not change until Task 30.
- **The removals come before Gate B,** unlike roadmap 94, where they waited on a yes. Q5 is already answered, and
  this way what Crawford hears at Gate B is what merges. A failed gate leaves the whole branch unmerged either way.
- **The names, pinned** (spec §4 left them provisional): `chordRow` and `CHORD_ROW_COUNT` in `harmonySystem.ts`;
  `holdFor`, `passChoices`, `sectionBars`, `songOf`, `castGroups`, `castOf`, `openSong`, `stepSong`, `forecast` and
  `chordRowAt` in `songForm.ts`; `stepSongLifecycle` and `SongLifecycleSnapshot` in `robotSystems.ts`;
  `generateSongStart` in `spawnSystem.ts`; `buildSongSimRoster`, `runSongSim` and `formatSongReport` in
  `lifecycleSim.ts`. Two types join §4's: `SongSection { type, progressionId, passes }` and
  `Song { shapeId, sections, gapSeconds }`.
- **The step carries the song.** `stepSongLifecycle(roster, song, measure, env)` returns `{ roster, song }`. It moves
  the song on first (`stepSong`), reads the forecast once, writes each robot's two moves, then runs today's four
  transitions and the gauge. `stepSong` hands back the same object inside a section, so the tick knows a section
  changed by comparing the two references and writes `Locale.song` on that measure only.
- **The moves are written again every measure** from the section playing and the forecast (spec §1.9). No aim, no
  tempo stamp and no rescale are kept: a tempo change or a company edit is read on the next tick.
- **The cast's order and its turn** (Q3, "turn it"; spec §1.7). `castGroups(roster, songIndex)` lists the companies
  in roster order, turns the list `songIndex` places, and hands out the four groups by place. Which company starts is
  not a rule (Crawford, 2026-12-02: "just make sure they change"). With one company or none nothing turns.
- **A borrower reads its neighbour's groups fresh** on its own first bar (spec §7.1 A19), so every section follows
  the one rule of §1.12.
- **The draws** follow `journeyShares`: `alea` streams keyed on the world's key (one for the setlist's size and
  shape order, one a slot, one for the opener), a fixed number of draws a slot taken whether used or not, memoised
  per key.
- **The start casts by roster index.** `generateSongStart` is pure, from the noise map, with placeholder ids
  (`roster-0` to `roster-11`), as `generateRosterStart` is today. `spawnInitialRoster` swaps the cast's placeholders
  for the real ids by index and writes `Locale.song`. `spawnInitialCompanies` then makes the same companies from the
  same membership, so the cast matches the store by construction, and Task 31 tests it.
- **The tick opens a missing song.** A locale with no `song` (one a test builds by hand) has the opener opened on
  its `createdAtMeasure` and caught up to the measure.
- **The engine reads the song in its one store read a step.** `activeWorld()` gains `song`; `stepNotes` asks
  `chordRow(chordRowAt(song, at.measure, env))`. `chordRowAt` needs no roster: a section's bars never depend on its
  cast.
- **The prove-it is in two halves.** Purity is tested with the step (Task 24). The live tick against one replay is
  Task 32, after the tick exists. Spec §6 listed the prove-it before Gate A; a real tick does not exist until
  Task 30.
- **The song run is a harness, not a test** (`scripts/sketch/songRun.harness.ts`, run by `npm run sketch:songs`), as
  `sketch:bands` is. A plain command with no environment prefix; `npm test` never runs it. It prints its report, and
  the numbers go into Results below.
- **Gate A also gets the loop sim's numbers** on the new step (late members, turn-backs, door waits), from the same
  harness. Spec §6 listed the loop sim after the wiring. It is pure, so the numbers can be read before anything is
  heard. The always-on loop rows are re-pointed after the wiring (Task 36).
- **The always-on additions are one grid pass at 60 BPM** (Task 26), to keep the suite's run time.
- **A pin moves in the commit that moves it,** and the commit names it, old to new.
- **`songForm.ts` reaches no store.** It imports `alea`, the constants, `songTables.ts` and types. `AudioEngine.ts`
  and `robotSystems.ts` both import it, so Task 16 confirms what it reaches before either does.
- **A task's named tests are not its blast radius.** Tasks 4, 6, 8, 9, 10 and 33 change a module that tests mock
  with a fixed method list (`audioStore`, `AudioEngine`, `debugParams`, `harmonySystem`). Each runs every test file
  that mocks the module before it commits.

## Dependency Graph

```
PART 1  feature/world-tune-removal
Task 1 (Fleet slider)   Task 2 (link)   Task 3 (save)
        └───────────────────┬───────────────┘
              Task 4 (store + seed)
                            │
              Task 5 (band, schema, copy)
                            │
                      Checkpoint A
                            │
Task 6 (dev ring)     Task 7 (probe)
        └───────────┬───────────┘
        Task 8 (dip + singer lift) ── Task 9 (cast + registry parts)
                            │
        Task 10 (leftovers) ── Task 11 (the tune's files)
                            │
                      Checkpoint B
                            │
        Task 12 (docs)   Task 13 (CLAUDE.md, roadmap 95)
                            │
            Checkpoint: Part 1 complete ── his PR ── merged

PART 2  feature/song-form (from main, after the merge)
Task 14 (chordRow)     Task 15 (types, tables, constants)
        └───────────┬───────────┘
Task 16 (hold, passes, bars) ── Task 17 (songOf) ── Task 18 (cast)
                            │
        Task 19 (openSong, stepSong) ── Task 20 (forecast, chordRowAt)
                            │
                      Checkpoint C
                            │
Task 21 (the step: moves + transitions)
                            │
Task 22 (runs, ending, gap)   Task 23 (company edit, tempo jump)   Task 24 (gauge, purity)
                            │
                      Checkpoint D
                            │
Task 25 (the start, pure) ── Task 26 (song sim) ── Task 27 (run rows) ── Task 28 (harness, run)
                            │
            Checkpoint E = Gate A (stop) ── Task 29 (the picks, pinned)
                            │
Task 30 (the tick switches) ── Task 31 (spawn starts the opener) ── Task 32 (replay + prove-it)
                            │
Task 33 (the engine's chord read)   Task 34 (?debug line)
                            │
Task 35 (integration: one bar line) ── Task 36 (loop sim by the form)
                            │
                      Checkpoint F
                            │
Task 37 (old step, shiftPlan.ts) ── Task 38 (old start, fields, constants)
                            │
Task 39 (cover sim, journeyTurns)   Task 40 (batterySize)
                            │
            Checkpoint G ── Task 41 (browser runs, then Gate B: stop)
                            │
Task 42 (SONG_SYSTEM.md)   Task 43 (other docs)   Task 44 (CLAUDE.md, spec, roadmap)
                            │
            Checkpoint: Complete ── Task 45 (archive, after the merge)
```

Independent of each other: Tasks 1, 2 and 3; Tasks 6 and 7; Tasks 14 and 15; Tasks 22, 23 and 24 once 21 is in;
Tasks 33 and 34; Tasks 39 and 40; Tasks 42 and 43.

## Task List

Every task names its **Proof**: **RED test** for behaviour (a test that imports or renders the code and fails
first), **Look** for something seen in the browser, **Read** for a deletion or docs, **Run** for a measurement,
**Ear** for Crawford's gate. Only a RED-test task lists a `*.test.ts` it adds to; a deletion lists the test files it
cuts cases from. No file-text tests (CLAUDE.md). Where the spec names a mutant (§5.1), its task runs it by hand and
names it in the commit. One commit per task.

## Part 1: `world-tune-removal`

### Phase 1: The dial

- [x] **Task 1: `FleetParamsScreen.tsx` — the Tune slider leaves the Fleet screen**

  **Description:** Removes the slider's cell, its setter wrapper, the `tuneAmount` selector and the `SliderLinear`
  row from `FleetParamsScreen.tsx`, and the slider's cases from its test. The store's field, the schema and the
  content entry stay until Tasks 4 and 5.

  **Proof:** Look — dev server, the Fleet screen's pacing rows: tempo and humanize as before, no Tune row, and no
  empty cell where it was, at phone width and desktop.

  **Acceptance criteria:**
  - [x] The Fleet screen renders no control for the dial, and its other rows keep their order.
  - [x] The file's remaining tests pass with only the slider's cases removed.

  **Verification:**
  - [x] The Look above, recorded in the commit.
  - [x] `npx vitest run src/components/panels/screen/screens/FleetParamsScreen.test.tsx` passes.
  - [x] `npm run build:types`, `npm run lint` clean.

  **Dependencies:** None.

  **Files:** `src/components/panels/screen/screens/FleetParamsScreen.tsx`,
  `src/components/panels/screen/screens/FleetParamsScreen.test.tsx`

  **Estimated scope:** S (one component, deletion)

- [x] **Task 2: the world link — the dial leaves the diff and the codec, and an old link still opens**

  **Description:** `WorldSeedBaseline` and `WorldDiff` lose `tuneAmount` (`seedBaseline.ts`: the two fields, the key
  list, the baseline draw, the fill). `worldDiffCodec.ts` stops writing and reading `ta`, and the shape check stops
  looking at it. `worldLinkFixtures.ts` drops the field. A link made before this still opens: its `ta` is a key
  nobody reads.

  **Proof:** RED test — `src/utils/worldDiffCodec.test.ts`: a blob that carries `ta: 80` beside a tempo decodes to a
  diff with the tempo and no `tuneAmount` key (today it decodes the dial), and a blob whose `ta` is a string still
  decodes (today the shape check rejects it).

  **Acceptance criteria:**
  - [x] `toCompactWorldDiff` writes no `ta`; `fromCompactWorldDiff` ignores a `ta` of any kind and decodes the rest.
  - [x] No baseline or diff carries `tuneAmount`; every other baseline row passes its test unmodified.
  - [x] A link round trip (`worldLink.test.ts`) passes with the dial's rows removed and nothing else changed.

  **Verification:**
  - [x] `npx vitest run src/utils/worldDiffCodec.test.ts src/utils/seedBaseline.test.ts src/utils/worldLink.test.ts`
        passes.
  - [x] `npm run build:types`, `npm run lint` clean.

  **Dependencies:** None.

  **Files:** `src/utils/seedBaseline.ts`, `src/utils/worldDiffCodec.ts`, `src/testUtils/worldLinkFixtures.ts`,
  `src/utils/worldDiffCodec.test.ts`, `src/utils/seedBaseline.test.ts`, `src/utils/worldLink.test.ts`

  **Estimated scope:** M (three source files, three test files; deletion and one new case)

- [x] **Task 3: the save — the dial leaves the session payload, and an old save still loads**

  **Description:** `SessionPayload` loses `tuneAmount` (`types/session.ts`); `sessionDiff.ts` stops writing it in
  `buildSessionPayload` and stops applying it. A save made before this still loads: its `tuneAmount` is a key nobody
  reads.

  **Proof:** RED test — `src/utils/sessionDiff.test.ts`: a payload that carries `tuneAmount: 80` applies with
  everything else restored and the store's dial left as the world change drew it (today it becomes 80), and
  `buildSessionPayload()` has no `tuneAmount` key.

  **Acceptance criteria:**
  - [x] An old payload's dial is ignored whole, whatever its value, and the rest of the payload applies.
  - [x] A built payload carries no dial.
  - [x] The file's other cases pass unmodified apart from the dial's own, which are removed.

  **Verification:**
  - [x] `npx vitest run src/utils/sessionDiff.test.ts` passes.
  - [x] `npm run build:types`, `npm run lint` clean.

  **Dependencies:** None.

  **Files:** `src/types/session.ts`, `src/utils/sessionDiff.ts`, `src/utils/sessionDiff.test.ts`

  **Estimated scope:** S (two source files, one test file)

- [x] **Task 4: the store and the seed — `tuneAmount` leaves `audioStore`, the world change and `globalAudioSeed`**

  **Description:** Removes from `audioStore.ts` the state field, `setTuneAmount`, `regenerateTuneAmountFromSeed`, the
  dial's entries in the loading moves and the module-load sync call; from `worldTransition.ts` its call; from
  `globalAudioSeed.ts` `generateTuneAmount`. From this commit nothing calls `AudioEngine.setTuneAmount`, so the
  engine's value stays 0 and no world sings the tune.

  **Proof:** Read — a deletion. The seeded pins that stay are the check that no other draw moved.

  **Acceptance criteria:**
  - [x] The store has no `tuneAmount`, `setTuneAmount` or `regenerateTuneAmountFromSeed`, and no code draws the dial.
  - [x] Every other seeded global value passes its pinned test unmodified (the dial was drawn at a dataId of its
        own).
  - [x] Every test file that mocks `audioStore` or `AudioEngine` with a fixed method list still loads.

  **Verification:**
  - [x] `npx vitest run src/stores/audioStore.test.ts src/stores/audioStore.tempoSync.test.ts src/systems/worldTransition.test.ts src/utils/globalAudioSeed.test.ts`
        passes.
  - [x] Each test file that mocks `audioStore` or `AudioEngine` is found with Grep and run.
  - [x] `npm run build:types`, `npm run lint` clean.

  **Dependencies:** Tasks 1, 2, 3.

  **Files:** `src/stores/audioStore.ts`, `src/systems/worldTransition.ts`, `src/utils/globalAudioSeed.ts`,
  `src/stores/audioStore.test.ts`, `src/stores/audioStore.tempoSync.test.ts`,
  `src/systems/worldTransition.test.ts`, `src/utils/globalAudioSeed.test.ts`

  **Estimated scope:** M (three source files, four test files; deletion)

- [x] **Task 5: the band, the schema and the copy — the last of the dial outside the engine**

  **Description:** Removes Classic's `tuneAmount` band (`classic.ts`), the key from `WORLD_RANGE_KEYS`
  (`bandKeys.ts`), `TUNE_AMOUNT_SCHEMA` (`audioRigConfig.ts`) and the content entry `fleet.pacing.tuneAmount`
  (`content/copy/fleet.ts`). `TUNE_AMOUNT_MIN` and `TUNE_AMOUNT_MAX` stay until Task 9: the engine still reads them.

  **Proof:** Read — a deletion.

  **Acceptance criteria:**
  - [x] `WORLD_RANGE_KEYS` is `['humanize']`, and no band table, theme or aspect names the dial.
  - [x] No schema and no content entry names the dial; `src/content/content.test.ts` passes.
  - [x] The band and deal tests pass with the dial's rows removed and nothing else changed.

  **Verification:**
  - [x] `npx vitest run src/data/bands/resolveBands.test.ts src/data/audioRigConfig.test.ts src/systems/aspectDeal.widened.test.ts src/content/content.test.ts`
        passes.
  - [x] `npm run build:types`, `npm run lint` clean.

  **Dependencies:** Task 4.

  **Files:** `src/data/bands/classic.ts`, `src/data/bands/bandKeys.ts`, `src/data/audioRigConfig.ts`,
  `src/content/copy/fleet.ts`, `src/data/bands/resolveBands.test.ts`, `src/data/audioRigConfig.test.ts`,
  `src/systems/aspectDeal.widened.test.ts`

  **Estimated scope:** M (four source files, three test files; deletion)

### Checkpoint A: the dial is gone
- [x] `npm run build:types`, `npm run lint`, `npm test` clean (any failure that was there before is named).
- [x] No screen, save, link, store, band or content entry holds the dial; an old save and an old link load (Tasks 2
      and 3's tests).
- [x] Reviewed with Crawford before Phase 2.

---

### Phase 2: The engine

- [x] **Task 6: the dev ring leaves the robot**

  **Description:** The red ring the dev server drew on the robot singing the tune. Removes the hook's use from
  `RobotBody.tsx`, the `tuneRing` prop, its three constants and the ring's ellipse from `RobotGem.tsx`,
  `isTuneRingEnabled` from `debugParams.ts`, and deletes `useTuneSingerRing.ts` with its test.
  `tuneSingerEvents.ts` keeps its emitter until Task 8.

  **Proof:** Look — dev server, world view: every robot draws as before and none carries a red ring; the avatar and
  the cards are unchanged.

  **Acceptance criteria:**
  - [x] `RobotGem` takes no `tuneRing` and renders no ring; `RobotBody` calls no ring hook.
  - [x] `RobotGem`'s and `RobotBody`'s other render tests pass unmodified.
  - [x] Every test file that mocks `debugParams` still loads.

  **Verification:**
  - [x] The Look above, recorded in the commit.
  - [x] `npx vitest run src/components/robot/RobotBody.test.tsx src/components/robot/gem/RobotGem.test.tsx src/utils/debugParams.test.ts`
        passes.
  - [x] `npm run build:types`, `npm run lint` clean.

  **Dependencies:** Checkpoint A.

  **Files:** `src/components/robot/RobotBody.tsx`, `src/components/robot/gem/RobotGem.tsx`,
  `src/components/robot/gem/useTuneSingerRing.ts` (deleted),
  `src/components/robot/gem/useTuneSingerRing.test.tsx` (deleted), `src/utils/debugParams.ts`,
  `src/components/robot/RobotBody.test.tsx`, `src/components/robot/gem/RobotGem.test.tsx`,
  `src/utils/debugParams.test.ts`

  **Estimated scope:** M (three source files edited, two files deleted, three test files cut)

- [x] **Task 7: the loudness probe reads the own melody only**

  **Description:** `npm run perf:loudness` renders each robot's own melody and the world tune as it would sing it,
  and reports the singer's margin and the dip. The tune's render, the sung level and the dip and margin columns go
  from `robot-loudness.mjs`, its lib and the lib's test. The own-melody reading, the floor and the cap stay. It goes
  before Task 10, which removes what the tune's half reads.

  **Proof:** Run — `npm run perf:loudness` before the edit and after it (the dev server and Chrome, as
  [PERFORMANCE.md](../PERFORMANCE.md) describes): the own-melody rows are the same in both.

  **Acceptance criteria:**
  - [x] The probe loads no `worldTune.ts` and reads no `sungVoiceLevel`, dip level or singer margin.
  - [x] Its own-melody rows match the run made before the edit.
  - [x] The lib's remaining tests pass unmodified.

  **Verification:**
  - [x] The two runs, their own-melody rows compared, recorded in the commit; flagged at Checkpoint B if the probe
        could not be run this session.
  - [x] `npx vitest run scripts/perf/robot-loudness-lib.test.mjs` passes.
  - [x] `npm run lint` clean.

  **Dependencies:** Checkpoint A.

  **Files:** `scripts/perf/robot-loudness.mjs`, `scripts/perf/robot-loudness-lib.mjs`,
  `scripts/perf/robot-loudness-lib.test.mjs`

  **Estimated scope:** M (two scripts and a test file; deletion)

- [x] **Task 8: `AudioEngine.ts` — the dip and the singer's lift go**

  **Description:** Removes the tune's dip (`tuneDip`, `takeTuneDip`, `tuneDipOf`, its ramp constant and its call in
  the melody tick), the singer's lift (`singerLifts`), the two terms they add to a robot's bus gain, and the
  singing events, deleting `tuneSingerEvents.ts`. A robot's bus gain is then its Volume, the Highlight dip, the
  quiet robot's floor lift and the station fade. The cast still exists and still feeds `stepNotes` until Task 9.

  **Proof:** Read — a deletion. The floor's own cases, kept unmodified, are the check that the quiet robot's lift
  stays.

  **Acceptance criteria:**
  - [x] No bus is dipped or lifted for the tune, and nothing emits a singing event.
  - [x] The quiet robot's floor lift, the Highlight dip and the station fade pass their tests unmodified.
  - [x] Every test file that mocks `AudioEngine` still loads.

  **Verification:**
  - [x] `npx vitest run src/engine/AudioEngine.test.ts src/engine/AudioEngine.floor.test.ts src/engine/AudioEngine.tune.test.ts`
        passes, with the dip's and the lift's cases removed.
  - [x] Each test file that mocks `AudioEngine` is found with Grep and run.
  - [x] `npm run build:types`, `npm run lint` clean.

  **Dependencies:** Tasks 6, 7.

  **Files:** `src/engine/AudioEngine.ts`, `src/engine/tuneSingerEvents.ts` (deleted),
  `src/engine/AudioEngine.test.ts`, `src/engine/AudioEngine.floor.test.ts`, `src/engine/AudioEngine.tune.test.ts`

  **Estimated scope:** M (one module, one file deleted, three test files cut)

- [x] **Task 9: `AudioEngine.ts`, `melodyRegistry.ts` — the cast goes, and every robot plays its own melody**

  **Description:** Removes the engine's dial (`tuneAmount`, `setTuneAmount`), the cast and its memos (`tuneCastAt`,
  `tuneLeadAt` and everything only they call), the tune's branch of `stepNotes` and the reset lines in `killAll`.
  In `melodyRegistry.ts`: the tune's types, `tuneOnStep`, the kept `tune` map and the last parameter of
  `entriesForStep`. Deletes `AudioEngine.tune.test.ts`. `TUNE_AMOUNT_MIN` and `TUNE_AMOUNT_MAX` go with their last
  reader.

  **Proof:** Read — a deletion. The own-melody cases of `stepNotes` and the registry, kept unmodified, are the check
  of what stays.

  **Acceptance criteria:**
  - [x] `stepNotes` hands back each robot's own entries on every measure, and the registry holds nothing of the
        tune.
  - [x] No export of the engine or the registry names the tune.
  - [x] The own-melody cases of both test files pass unmodified; every test file that mocks `AudioEngine` loads.

  **Verification:**
  - [x] `npx vitest run src/engine/AudioEngine.test.ts src/engine/audioEngine/melodyRegistry.test.ts` passes.
  - [x] Each test file that mocks `AudioEngine` is found with Grep and run.
  - [x] `npm run build:types`, `npm run lint` clean.

  **Dependencies:** Task 8.

  **Files:** `src/engine/AudioEngine.ts`, `src/engine/audioEngine/melodyRegistry.ts`,
  `src/engine/AudioEngine.tune.test.ts` (deleted), `src/engine/AudioEngine.test.ts`,
  `src/engine/audioEngine/melodyRegistry.test.ts`, `src/constants/index.ts`

  **Estimated scope:** M (two modules and a constant pair; about 400 lines out of `AudioEngine.ts`)

- [x] **Task 10: what the engine left with no caller — the singer's lift maths and the listening switch**

  **Description:** Removes `singerLiftDb` (`loudnessFloor.ts`), `sungVoiceLevel` (`voiceLevel.ts`), and from
  `headroom.ts` the two dip levels with their gains, `TUNE_NOTE_SECONDS`, `SUNG_LEVEL_OFFSET_DB` and
  `TUNE_SINGER_MARGIN_DB`. Removes the `?tune=` and `?lead=` switch from `debugParams.ts` (its parsers, its type and
  its three reads).

  **Proof:** Read — a deletion.

  **Acceptance criteria:**
  - [x] `floorLiftDb` and `ownVoiceLevel` are untouched and their tests pass unmodified.
  - [x] `?debug`, `?latency=` and `?floor=off` still parse, their tests unmodified; nothing parses `?tune=` or
        `?lead=`.
  - [x] Every test file that mocks `debugParams` still loads.

  **Verification:**
  - [x] `npx vitest run src/engine/loudnessFloor.test.ts src/engine/voiceLevel.test.ts src/utils/debugParams.test.ts`
        passes.
  - [x] `npm run build:types`, `npm run lint` clean.

  **Dependencies:** Task 9.

  **Files:** `src/engine/loudnessFloor.ts`, `src/engine/voiceLevel.ts`, `src/engine/audioEngine/headroom.ts`,
  `src/utils/debugParams.ts`, `src/engine/loudnessFloor.test.ts`, `src/engine/voiceLevel.test.ts`,
  `src/utils/debugParams.test.ts`

  **Estimated scope:** M (four source files, three test files; deletion)

- [x] **Task 11: the tune's own files go — `worldTune.ts`, `tunePresentation.ts`, the chord helpers, `journeyTripAt`**

  **Description:** Deletes `worldTune.ts` and `tunePresentation.ts` with their three test files. Removes from
  `harmonySystem.ts` `nextChordStart`, `commonNotes`, `commonLadder`, `noteOnChord` and `ChordSlot`; from
  `melodyJourney.ts` `journeyTripAt` and `JourneyTrip`; the one comment in `melodyGenerator.ts` that points at the
  tune; and every remaining `TUNE_*` constant.

  **Proof:** Read — a deletion. Nothing reads these after Task 10; types and lint are the check.

  **Acceptance criteria:**
  - [x] `harmonySystem.ts` exports the table's reads (`paletteForMeasure`, `stepInPalette` and their types) and
        nothing of the tune's; their tests pass unmodified.
  - [x] `journeyTurns`, `journeyAt` and `robotJourney` pass their tests unmodified.
  - [x] No `TUNE_` constant is left in `src/constants/index.ts`.

  **Verification:**
  - [x] `npx vitest run src/engine/harmonySystem.test.ts src/engine/melodyJourney.test.ts` passes.
  - [x] `npm run build:types`, `npm run lint` clean.

  **Dependencies:** Task 10.

  **Files:** `src/engine/worldTune.ts`, `src/engine/worldTune.test.ts`, `src/engine/worldTune.worlds.test.ts`,
  `src/engine/tunePresentation.ts`, `src/engine/tunePresentation.test.ts` (all deleted);
  `src/engine/harmonySystem.ts`, `src/engine/melodyJourney.ts`, `src/engine/melodyGenerator.ts`,
  `src/constants/index.ts`, `src/engine/harmonySystem.test.ts`, `src/engine/melodyJourney.test.ts`

  **Estimated scope:** M (five files deleted, four source files and two test files cut; nothing added)

### Checkpoint B: the tune is out of the code
- [x] `npm run build:types`, `npm run lint`, `npm test`, `npm run build` clean.
- [x] Nothing in `src/` or `scripts/` reads the world tune: types and lint pass with its files gone.
- [x] A world plays in the browser with every robot on its own melody, no dip and no ring; flagged here if not
      looked at this session.
- [x] Task 7's probe run is recorded, or flagged here.
- [x] Reviewed with Crawford before the docs.

---

### Phase 3: The removal's docs

- [x] **Task 12: the reference docs — the world tune comes out**

  **Description:** Removes or rewrites what each reference doc says of the tune: `MELODY_SYSTEM.md` (its world tune
  section), `AUDIO_SYSTEM.md` (the dip, the singer's lift, the dial, the singer's half of the loudness floor),
  `SESSION_STORAGE.md` (the dial in the payload and on the link), `PROCEDURAL_GENERATION.md` (the dial's dataId),
  `HARMONY_SYSTEM.md` (the helpers Task 11 removed) and `PERFORMANCE.md` (the probe's tune half). The world melody's
  own specs, intents and task files are history and stay as they are. No doc gains a "keeps the existing sound"
  line.

  **Proof:** Read — human review. No test file.

  **Acceptance criteria:**
  - [x] No top-level doc in `docs/` describes the tune, its dial, its dip or its ring as something the app does.
  - [x] Every name a changed passage still uses is checked against the source after Task 11.

  **Verification:**
  - [x] Manual review, each changed passage against the code.
  - [x] `npm run lint` clean.

  **Dependencies:** Checkpoint B.

  **Files:** `docs/MELODY_SYSTEM.md`, `docs/AUDIO_SYSTEM.md`, `docs/SESSION_STORAGE.md`,
  `docs/PROCEDURAL_GENERATION.md`, `docs/HARMONY_SYSTEM.md`, `docs/PERFORMANCE.md`

  **Estimated scope:** S (docs only)

- [x] **Task 13: `CLAUDE.md` and roadmap 95 — the guardrail's tune sentence and two reference lines**

  **Description:** On Crawford's "do it" (spec Q6). The Melody Logic guardrail loses its sentence about the world
  tune and keeps the rest word for word. The reference list's `AUDIO_SYSTEM.md` line loses the world-tune singer's
  lift, and its `MELODY_SYSTEM.md` line loses the world tune. Roadmap 95's entry gains one line: the tune came off
  `main` with roadmap 97's Part 1. The guardrail's new sentences are Task 44's.

  **Proof:** Read — Crawford's, since the file is his.

  **Acceptance criteria:**
  - [x] The guardrail names no world tune, and no other guardrail or forbidden rule is changed.
  - [x] The two reference lines describe what the docs hold after Task 12.

  **Verification:**
  - [x] Manual review of the diff by Crawford.

  **Dependencies:** Task 12.

  **Files:** `CLAUDE.md`, `docs/todo/roadmap.md`

  **Estimated scope:** XS (docs only)

### Checkpoint: Part 1 complete
- [x] `npm run build:types`, `npm run lint`, `npm test`, `npm run build` clean.
- [x] An old save and an old link load (Tasks 2 and 3's tests).
- [x] Any look or run not done this session is flagged here. Flagged 2026-12-02: no ear listen of the removal (no
      dip and no ring were checked by code and by the Checkpoint B look, not heard); Task 13's read by Crawford is
      still owed.
- [x] Ready for Crawford's PR. **Part 2 starts from `main` after it has merged.**

---

## Part 2: `song-form`

### Phase 4: The tables and the form (pure; nothing calls them)

- [x] **Task 14: `harmonySystem.ts` — the chord table read by row**

  **Description:** `chordRow(row)` hands back a copy of one row of the table, and `CHORD_ROW_COUNT` is its length
  (spec §1.3, §1.10). `paletteForMeasure` stays until Task 33.

  **Proof:** RED test — `src/engine/harmonySystem.test.ts`: `chordRow(0)` is the C row and `chordRow(11)` the E7
  row; changing a returned row does not change the next read.

  **Acceptance criteria:**
  - [x] A row read is a copy of that row's eight note names.
  - [x] A row outside 0 to 11 wraps round the table, so no read is ever undefined.
  - [x] `paletteForMeasure(m)` equals `chordRow(floor(m ÷ 2))` for the first 48 measures; its own tests are
        unmodified.

  **Verification:**
  - [x] `npx vitest run src/engine/harmonySystem.test.ts` passes.
  - [x] `npm run build:types`, `npm run lint` clean.

  **Dependencies:** Part 1 merged.

  **Files:** `src/engine/harmonySystem.ts`, `src/engine/harmonySystem.test.ts`

  **Estimated scope:** XS (one export and a constant)

- [x] **Task 15: `types/song.ts`, `data/songTables.ts`, the constants — the types and the three tables**

  **Description:** Spec §4's types plus `SongSection` and `Song`; `PROGRESSIONS` (§1.3's twelve), `OPENER` and
  `SHAPES` (§1.5), `CAST_ROWS` (§1.7's first table); and §4's eleven constants. The tables hold ids and row numbers
  only. Nothing reads them yet.

  **Proof:** RED test — `src/data/songTables.test.ts`: the tables are whole (below). It fails first on the missing
  module.

  **Acceptance criteria:**
  - [x] Every progression's id is its own, and every row it names is a whole number under `CHORD_ROW_COUNT`.
  - [x] Every section type a shape uses has a progression tagged for it, and verse, chorus and bridge have two each;
        the opener and the three shapes use all nine section types between them.
  - [x] `CAST_ROWS` has a row for each of the nine types; in every shape no `'next'` borrower is last, no `'before'`
        borrower is first, and every chain of borrowers ends on a section with groups of its own.

  **Verification:**
  - [x] `npx vitest run src/data/songTables.test.ts` passes.
  - [x] `npm run build:types`, `npm run lint` clean.

  **Dependencies:** Task 14.

  **Files:** `src/types/song.ts`, `src/data/songTables.ts`, `src/data/songTables.test.ts`, `src/constants/index.ts`

  **Estimated scope:** M (two new files, one test file, the constants)

- [x] **Task 16: `songForm.ts` — the hold, the passes and a section's bars**

  **Description:** The new file's first functions (spec §1.4): `holdFor(bpm)`, `passChoices(type, chordCount)` (the
  pass counts a section may draw from) and `sectionBars(chordCount, hold, passes)`. The task also confirms what the
  file reaches: `alea`, the constants, `songTables.ts` and types, and no store.

  **Proof:** RED test — `src/engine/songForm.test.ts`: spec §1.4's two tables, row by row.

  **Acceptance criteria:**
  - [x] The hold is 1 at 20 and 59 BPM, 2 at 60 and 119, 4 at 120 and 200.
  - [x] A verse and a chorus may draw 2 or 3 passes on five chords and 3 or 4 on two or four chords; a bridge and an
        intro have 2; an outro and the four small sections have 1.
  - [x] A section's bars are its chords times its hold times its passes.

  **Verification:**
  - [x] `npx vitest run src/engine/songForm.test.ts` passes.
  - [x] The file's imports are read: no store, no clock, no Tone, no GSAP.
  - [x] `npm run build:types`, `npm run lint` clean.

  **Dependencies:** Task 15.

  **Files:** `src/engine/songForm.ts`, `src/engine/songForm.test.ts`

  **Estimated scope:** S (one new file, three small functions)

- [x] **Task 17: `songForm.ts` — `songOf`: a world's setlist and each slot's draws**

  **Description:** Spec §1.6. `songOf(worldKey, songIndex)` gives a song: its shape and, for each section, its type,
  its progression and its passes, with the gap's whole seconds. Song 0 is the opener; songs 1 and on cycle the
  setlist's 3 or 4 slots. The draws are `alea` streams on the world's key, a fixed number a slot, memoised.

  **Proof:** RED test — `src/engine/songForm.test.ts`: the setlist's rules below, over the 121 grid worlds.

  **Acceptance criteria:**
  - [x] The same key gives the same songs whichever is asked first; song 0 has the opener's shape and no slot does;
        `songOf(k, n)` equals `songOf(k, n + size)` for every n from 1.
  - [x] A setlist has 3 or 4 slots, both sizes occur on the grid, every shape is in it before one repeats, and no two
        of its songs are alike in every draw.
  - [x] In a song a section type keeps one progression, tagged for it; every chorus has the same passes; two verses
        differ by one pass at most; the gap is a whole number of seconds from 10 to 20.
  - [x] Mutant killed: the chorus's passes drawn for each chorus.

  **Verification:**
  - [x] `npx vitest run src/engine/songForm.test.ts` passes.
  - [x] `npm run build:types`, `npm run lint` clean.

  **Dependencies:** Task 16.

  **Files:** `src/engine/songForm.ts`, `src/engine/songForm.test.ts`

  **Estimated scope:** M (one function, its memo and a full test block)

- [x] **Task 18: `songForm.ts` — the cast: the four groups and a section's players**

  **Description:** Spec §1.7 as his "turn it" left it. `castGroups(roster, songIndex)` hands out the verse, chorus,
  bridge and elsewhere groups from `{ id, companyId }` in roster order. `castOf(song, index, groups)` gives a
  section's players, a borrower taking the groups of the section beside it.

  **Proof:** RED test — `src/engine/songForm.test.ts`: every row of §1.7's second table on a hand-built roster.

  **Acceptance criteria:**
  - [x] Each of the table's five rows casts as written, and so do the rosters it does not name: two and three
        companies with no freelancers, six companies of two, one company of eleven with one freelancer, one company
        of all twelve. No section of any shape has an empty cast on any of them.
  - [x] The order is roster order (by each company's first robot), turned one place a song: three companies are cast
        chorus, verse, bridge on song 0, bridge, chorus, verse on song 1, and on song 3 as on song 0. With two or
        more companies no two songs in a row have the same company on the chorus.
  - [x] A verse outro has the verse's players, a chorus intro the chorus's, and an outro those of the section before
        it, whichever that is; a cast is in roster order and reads nothing of a robot but its id and company.
  - [x] Mutant killed: the turn by song dropped.

  **Verification:**
  - [x] `npx vitest run src/engine/songForm.test.ts` passes.
  - [x] `npm run build:types`, `npm run lint` clean.

  **Dependencies:** Task 17.

  **Files:** `src/engine/songForm.ts`, `src/engine/songForm.test.ts`

  **Estimated scope:** M (two functions, eleven hand-built rosters)

- [x] **Task 19: `songForm.ts` — `openSong` and `stepSong`: a section laid out on its first bar**

  **Description:** Spec §1.8 and §1.11. `openSong(start, env, roster)` lays out the opener's first section.
  `stepSong(song, measure, env, roster)` hands back the same object inside a section, and on the bar line lays out
  what follows: the next section, the gap after the last, the next song after the gap. A laid section keeps its
  first bar, its bars, its hold and its cast.

  **Proof:** RED test — `src/engine/songForm.test.ts`: a song stepped measure by measure from its opener through a
  gap into the next song.

  **Acceptance criteria:**
  - [x] Inside a section the step returns the object it was given. On the section's last bar plus one it returns the
        next, starting there, with the hold of the tempo then and the cast of the roster then. A jump of many
        measures lands on the same section as stepping each one.
  - [x] After a song's last section comes its gap, with no cast and `max(1, round(seconds × bpm ÷ 240))` bars: 1 or
        2 at 25 BPM, 8 to 17 at 200. After the gap comes the next song's first section, and the opener never comes
        back.
  - [x] A tempo change inside a section leaves its bars and hold; a robot moved between companies inside it leaves
        its cast. The next section takes both.
  - [x] Mutants killed: the hold read from the live tempo mid-section; the cast read again mid-section.

  **Verification:**
  - [x] `npx vitest run src/engine/songForm.test.ts` passes.
  - [x] `npm run build:types`, `npm run lint` clean.

  **Dependencies:** Task 18.

  **Files:** `src/engine/songForm.ts`, `src/engine/songForm.test.ts`

  **Estimated scope:** M (two functions and the layout they share)

- [x] **Task 20: `songForm.ts` — `forecast` and `chordRowAt`**

  **Description:** Spec §1.8 and §1.10. `forecast(song, env, roster)` gives the sections after the one playing,
  through the next song's first, laid out as they would be at the tempo and companies handed in. `chordRowAt(song,
  measure, env)` gives the chord table row a measure plays.

  **Proof:** RED test — `src/engine/songForm.test.ts`: the forecast against stepping, and the chord of each bar of
  a hand-laid section.

  **Acceptance criteria:**
  - [x] At a steady tempo and roster the forecast equals what `stepSong` then lays out, section for section, the gap
        included; from inside a gap it is the next song's first section.
  - [x] A section's first bar plays its progression's first row, a row lasts the hold, and a pass starts the
        progression again. A measure past the section playing plays the forecast's row.
  - [x] In the gap the row is the last one the song played; with no song it is row 0; a measure before the section's
        first bar plays its first row.
  - [x] Mutant killed: the chord counted from the measure and not from the section's first bar.

  **Verification:**
  - [x] `npx vitest run src/engine/songForm.test.ts` passes.
  - [x] `npm run build:types`, `npm run lint` clean.

  **Dependencies:** Task 19.

  **Files:** `src/engine/songForm.ts`, `src/engine/songForm.test.ts`

  **Estimated scope:** M (two functions)

### Checkpoint C: the form
- [x] `npm run build:types`, `npm run lint`, `npm test` clean.
- [x] The form is whole and pure: a world's key gives its setlist, a section is laid out on its first bar, and the
      chord of any measure can be read. Nothing in the app calls it yet.
- [x] Reviewed with Crawford before Phase 5.

---

### Phase 5: The step (pure, beside today's)

- [x] **Task 21: `robotSystems.ts` — `stepSongLifecycle`: the song moves on, the moves come from the form, the four transitions**

  **Description:** Spec §1.8 and §1.9. A new pure function beside `stepShiftLifecycle`:
  `stepSongLifecycle(roster, song, measure, env)` returns `{ roster, song }`. It steps the song first, reads the
  forecast, writes each robot's `entersAtMeasure` and `exitsAtMeasure` by §1.9's table, then moves each robot at
  most one state. `SongLifecycleSnapshot` is the id, docking, battery, hold, company and the two moves. It reads
  `recallLeadBars` from `shiftPlan.ts` until Task 37 moves it.

  **Proof:** RED test — `src/systems/robotSystems.test.ts`: §1.9's table on hand-built rosters and a hand-laid song.

  **Acceptance criteria:**
  - [x] Each of the table's five rows writes the move it names: the run's last bar; the exit it has or the lead from
        now; the first section to come that casts it; the next measure; and a hold kept.
  - [x] `Docked` becomes `Undocking` the measure before its entrance and `Active` on it; `Active` becomes `Recalled`
        the lead before its exit and `Docked` on the bar line after it. At a boundary the leavers land `Docked` and
        the arrivals land `Active` on one measure.
  - [x] The song handed back is `stepSong`'s for that measure, and neither input is changed.
  - [x] Mutants killed: the recall without the lead; the entrance read from the playing section only; the exit on
        the next section's first bar; the song stepped after the robots.

  **Verification:**
  - [x] `npx vitest run src/systems/robotSystems.test.ts` passes, today's step's cases unmodified.
  - [x] `npm run build:types`, `npm run lint` clean.

  **Dependencies:** Checkpoint C.

  **Files:** `src/systems/robotSystems.ts`, `src/systems/robotSystems.test.ts`

  **Estimated scope:** M (one new step and its helpers, beside the old)

- [x] **Task 22: the step — a run, the ending, the gap and the next song's first cast**

  **Description:** Spec §1.9 and §1.11, with no new rule expected: these are the cases the table has to get right
  across more than one section. Any code change is a fix to Task 21's step.

  **Proof:** RED test — `src/systems/robotSystems.test.ts`: a hand-laid song stepped through two boundaries, its
  last section, its gap and the next song's first bar.

  **Acceptance criteria:**
  - [x] A robot cast by two sections in a row is not recalled between them, and its exit is the later one's last
        bar.
  - [x] At an ending every robot that is out lands `Docked` on the gap's first bar, and nobody is out on any bar of
        the gap.
  - [x] The next song's first cast begins `Undocking` on the gap's last bar and lands `Active` on the song's first
        bar. In a one-bar gap, a robot that was in the last cast and is in the first lands one bar late, and the
        test says so.

  **Verification:**
  - [x] `npx vitest run src/systems/robotSystems.test.ts` passes.
  - [x] `npm run build:types`, `npm run lint` clean.

  **Dependencies:** Task 21.

  **Files:** `src/systems/robotSystems.ts`, `src/systems/robotSystems.test.ts`

  **Estimated scope:** S (tests, and fixes if they find any)

- [x] **Task 23: the step — a company changed inside the lead, and a tempo jump**

  **Description:** Spec §1.8's last paragraph and §1.9's tempo drag. The forecast can be wrong by the bar line, and
  the machine puts it right with what it has.

  **Proof:** RED test — `src/systems/robotSystems.test.ts`: a roster edited between a recall and its bar line, and a
  tempo raised late in a section.

  **Acceptance criteria:**
  - [x] A robot recalled on the forecast that the bar line's cast includes lands `Docked` on its hold and comes
        straight back out, a state a measure, and is never stuck.
  - [x] A robot left `Active` that the bar line's cast does not include is recalled on that tick, held the lead and
        one bar.
  - [x] A tempo jump that puts a recall in the past recalls on that tick, held to the bar line after its exit and to
        the next measure at least.

  **Verification:**
  - [x] `npx vitest run src/systems/robotSystems.test.ts` passes.
  - [x] `npm run build:types`, `npm run lint` clean.

  **Dependencies:** Task 21.

  **Files:** `src/systems/robotSystems.ts`, `src/systems/robotSystems.test.ts`

  **Estimated scope:** S (tests, and fixes if they find any)

- [x] **Task 24: the step — the gauge on the form's moves, and purity**

  **Description:** Spec §1.11's battery. The step runs today's `gaugeLevel` on the moves the form wrote, as the
  robot stood at the top of the tick. The task also proves the step pure, the first half of the prove-it.

  **Proof:** RED test — `src/systems/robotSystems.test.ts`: the gauge across a run and a rest, and the same start
  stepped twice.

  **Acceptance criteria:**
  - [x] A robot's battery reaches 10 on the bar line after its exit and 100 on its entrance, falls every measure it
        is out and rises every measure it is home.
  - [x] A robot with no move eases, as today.
  - [x] A 12-robot roster stepped 400 measures twice from one start gives two results equal field for field, the
        song included, with the inputs frozen.

  **Verification:**
  - [x] `npx vitest run src/systems/robotSystems.test.ts` passes.
  - [x] `npm run build:types`, `npm run lint` clean.

  **Dependencies:** Task 21.

  **Files:** `src/systems/robotSystems.ts`, `src/systems/robotSystems.test.ts`

  **Estimated scope:** S (one call wired in, two test blocks)

### Checkpoint D: the step
- [x] `npm run build:types`, `npm run lint`, `npm test` clean.
- [x] A pure step moves a roster through a whole song by the form: boundaries on one bar line, an ending, a gap, a
      company edit and a tempo jump. The live tick still runs today's step.
- [x] Reviewed with Crawford before Phase 6.

---

### Phase 6: The start, the sim and the run

- [x] **Task 25: `spawnSystem.ts` — `generateSongStart`: a world starts on its opener (pure)**

  **Description:** Spec §1.11. A new pure function beside `generateRosterStart`: from the noise map, the tempo, the
  world's key and the start measure it gives each roster index its start, and the opener's first section with its
  cast as placeholder ids. The cast starts `Active` at 100; everyone else starts `Docked` at today's
  `'roster.dockedBattery'` draw. Each entry carries the moves the step would write. Spawn adopts it at Task 31.

  **Proof:** RED test — `src/systems/spawnSystem.songStart.test.ts`: the start of the 121 grid worlds.

  **Acceptance criteria:**
  - [x] The opener's first cast is `Active` at 100 and every other robot `Docked` at its seeded level; at least one
        robot starts out in every grid world.
  - [x] The section is the opener's first, on the start measure, with the hold of the tempo handed in.
  - [x] Stepping the start once with `stepSongLifecycle` changes no robot's moves: the start wrote the ones the step
        writes.

  **Verification:**
  - [x] `npx vitest run src/systems/spawnSystem.songStart.test.ts` passes.
  - [x] `npm run build:types`, `npm run lint` clean.

  **Dependencies:** Checkpoint D.

  **Files:** `src/systems/spawnSystem.ts`, `src/systems/spawnSystem.songStart.test.ts`

  **Estimated scope:** M (one function, one new test file)

- [x] **Task 26: `lifecycleSim.ts` — the song sim and its always-on rows**

  **Description:** `buildSongSimRoster(noiseMap, env)` builds a world's roster from `generateSongStart`.
  `runSongSim({ coords, bpm })` steps each world through its opener and one whole setlist and hands back what
  happened on every measure. The always-on test is one pass over the grid at 60 BPM (spec §5.1).

  **Proof:** RED test — `src/systems/lifecycleSim.test.ts`: the three rows below, on the grid.

  **Acceptance criteria:**
  - [x] No section of any song on the grid has an empty cast.
  - [x] No measure inside a song has nobody out, and nobody is out on any bar of a gap.
  - [x] The sim is pure: the same options give the same result, and no store is read.

  **Verification:**
  - [x] `npx vitest run src/systems/lifecycleSim.test.ts` passes; the file's run time before and after is noted in
        the commit.
  - [x] `npm run build:types`, `npm run lint` clean.

  **Dependencies:** Task 25.

  **Files:** `src/systems/lifecycleSim.ts`, `src/systems/lifecycleSim.test.ts`

  **Estimated scope:** M (two functions, one grid pass)

- [x] **Task 27: `lifecycleSim.ts` — the song run's rows**

  **Description:** Spec §5.3's six readings as a tally over `runSongSim`'s output, and `formatSongReport` to print
  them. The Light tier's count is read from the Audio Load budget's own limits, not a number written here.

  **Proof:** RED test — `src/systems/lifecycleSim.test.ts`: a hand-built two-song trace gives the rows worked out
  by hand.

  **Acceptance criteria:**
  - [x] Each song's seconds by shape (shortest, median, longest), the share from 2 to 7 minutes, and the opener's
        seconds to its first chorus.
  - [x] Each section type's cast (fewest, median, most) and how many of it the Light tier sounds; the chorus's cast
        against the verse's (larger, equal, smaller).
  - [x] Each group's and each robot's share of a setlist's bars out, any robot cast in no song, and the seconds a
        robot is out before it turns for home, by section type (median and lowest tenth).

  **Verification:**
  - [x] `npx vitest run src/systems/lifecycleSim.test.ts` passes.
  - [x] `npm run build:types`, `npm run lint` clean.

  **Dependencies:** Task 26.

  **Files:** `src/systems/lifecycleSim.ts`, `src/systems/lifecycleSim.test.ts`

  **Estimated scope:** M (one tally, one formatter)

- [x] **Task 28: the harness and the run — `npm run sketch:songs`**

  **Description:** `scripts/sketch/songRun.harness.ts`, beside the bands harness and run the same way. It runs the
  song sim over the grid at 25, 59, 60, 119, 120 and 160 BPM and at the slider's 20 and 200, and the loop sim on
  the new step at 20, 110 and 200 BPM for ten minutes, and prints both reports. `package.json` gains `sketch:songs`,
  and `sketch:bands` names its own file so neither runs the other. The numbers go into Results below, beside spec
  §1.5's worked table.

  **Proof:** Run — `npm run sketch:songs`.

  **Acceptance criteria:**
  - [x] The plain command completes and prints every row of spec §5.3; `npm test` does not run it, and
        `npm run sketch:bands` still writes only its own file.
  - [x] Results holds the rows, and marks each of §5.5's measured criteria met or missed: the opener's chorus inside
        70 seconds at every seeded tempo, the song lengths against the worked table, late members under 5 % of
        member exits at each loop tempo.
  - [x] A miss is reported as a miss. No constant, table row or criterion is changed to pass.

  **Verification:**
  - [x] The run's output, read; the rows copied into Results.
  - [x] `npm run build:types` (it checks the sketch config), `npm run lint` clean.

  **Dependencies:** Task 27.

  **Files:** `scripts/sketch/songRun.harness.ts`, `package.json`, `docs/tasks/SONG_FORM.md` (Results)

  **Estimated scope:** M (one harness, two script lines, the Results rows)

### Checkpoint E: Gate A, the numbers (stop)
- [x] `npm run build:types`, `npm run lint`, `npm test` clean.
- [x] Results holds the song run and the loop sim, with every miss named.
- [x] **Crawford reads the run** and keeps or moves a shape, a row, a pass count or a threshold (spec §5.4; Q1's
      three levers are his here). Nothing has been heard yet. 2026-12-03: "go with option 2", the thresholds to 80
      and 160 (Results).
- [x] Reviewed with Crawford before Task 29. The build does not go on without his word.

- [x] **Task 29: the picks, pinned**

  **Description:** Crawford's moves at Gate A, applied to `songTables.ts` and the constants, written into the spec's
  tables, and the run made again. With no move this task is one line in Results saying so.

  **Proof:** RED test where a rule changes (its case in `songForm.test.ts` or `songTables.test.ts` is changed first
  and fails); Run — `npm run sketch:songs` again where only a number changes.

  **Acceptance criteria:**
  - [x] Every move he made is in the code, in the spec and in Results, with the date and his words.
  - [x] The run's rows after the moves are in Results beside the rows before.
  - [x] Each pin a move shifts is named in the commit, old to new.

  **Verification:**
  - [x] `npx vitest run src/engine/songForm.test.ts src/data/songTables.test.ts src/systems/lifecycleSim.test.ts`
        passes.
  - [x] `npm run build:types`, `npm run lint` clean.

  **Dependencies:** Gate A.

  **Files:** `src/data/songTables.ts`, `src/constants/index.ts`, their tests, `docs/specs/SONG_FORM.md`,
  `docs/tasks/SONG_FORM.md`

  **Estimated scope:** XS to S (as his moves decide)

---

### Phase 7: Wiring

- [x] **Task 30: `types/locale.ts`, `tickRobotLifecycle` — the tick steps the song, then the robots**

  **Description:** `Locale` gains `song?: SongState` (spec §1.11). The tick calls `stepSongLifecycle` in place of
  `stepShiftLifecycle`, writes each robot's battery and two moves, writes `Locale.song` on the measure the section
  changes, and fires today's landing effects where a robot changed state. A locale with no song has the opener
  opened on its `createdAtMeasure`. **The live world changes here.**

  **Proof:** RED test — `src/systems/robotSystems.test.ts`: the real tick on a real locale across a section change.

  **Acceptance criteria:**
  - [x] The tick writes `Locale.song` on the measure a section begins and on no other measure, and the four landing
        effects fire exactly where a robot changed state.
  - [x] A locale with no song is given its opener on the first tick; the song is plain JSON; a session payload built
        mid-song holds no song.
  - [x] The tick's existing cases pass, each one that pinned the old plan's timing re-pinned and named in the
        commit.

  **Verification:**
  - [x] `npx vitest run src/systems/robotSystems.test.ts src/utils/sessionDiff.test.ts` passes.
  - [x] Each test file that drives `tickRobotLifecycle` is found with Grep and run.
  - [x] `npm run build:types`, `npm run lint` clean.

  **Dependencies:** Task 29.

  **Files:** `src/types/locale.ts`, `src/systems/robotSystems.ts`, `src/systems/robotSystems.test.ts`

  **As built (2026-12-03):** `src/systems/workLoop.integration.test.ts` and `src/utils/sessionDiff.test.ts` changed
  too. The integration file's cases drove the tick with the shift step's exit turns, so they broke when the tick
  moved; they are re-driven here by a song on the locale (one long section that casts every robot, `castOut` and
  `castIn`), so the suite stays green. Task 35 adds the boundary and ending cases on top. The shift step's
  prove-it went (the tick no longer runs that step); Task 32 writes the song step's.

  **Estimated scope:** M (the tick's body and one type)

- [x] **Task 31: `spawnInitialRoster` — a world starts on its opener**

  **Description:** Spawn reads `generateSongStart` in place of `generateRosterStart`, places each robot with its
  start, and writes `Locale.song` with the cast's placeholders swapped for the real ids by roster index (spec
  §1.11). `spawnInitialCompanies` runs after, as today.

  **Proof:** RED test — `src/systems/spawnSystem.songStart.test.ts`: a real locale brought online.

  **Acceptance criteria:**
  - [x] After spawn the locale holds the opener's first section on its `createdAtMeasure`, its cast real robot ids,
        those robots `Active` at 100 and the rest `Docked`.
  - [x] The cast drawn by index is the cast `castGroups` gives from the store once the companies exist.
  - [x] The sim's roster matches the real spawn field for field (`lifecycleSim.test.ts`'s existing check,
        re-pointed).

  **Verification:**
  - [x] `npx vitest run src/systems/spawnSystem.songStart.test.ts src/systems/lifecycleSim.test.ts src/systems/worldTransition.test.ts`
        passes.
  - [x] `npm run build:types`, `npm run lint` clean.

  **Dependencies:** Task 30.

  **Files:** `src/systems/spawnSystem.ts`, `src/systems/spawnSystem.songStart.test.ts`,
  `src/systems/lifecycleSim.test.ts`, `src/systems/worldTransition.ts` (one comment)

  **As built (2026-12-03):** the song is written in the same store update as the roster's placement, so spawn keeps
  its one write after the last spawn (`spawnSystem.test.ts` pins it). `spawnSystem.rosterStart.test.ts` lost its two
  spawn cases (roadmap 94 Task 23): one is superseded by the new spawn cases, the other (companies whole, out
  members 'exiting', home ones 'charging') moved to the song-start file, re-pinned on the opener.

  **Estimated scope:** M (spawn's start and placement, two test files)

- [x] **Task 32: `replayLifecycle` on the song step, and the prove-it**

  **Description:** Q5 keeps `replayLifecycle`. It becomes a loop over `stepSongLifecycle` that carries the song, and
  its test is spec §5.1's prove-it: the live tick against one replay.

  **Proof:** RED test — `src/systems/robotSystems.test.ts`: a real 12-robot roster ticked through two boundaries,
  an ending and a gap, then replayed once from its start.

  **Acceptance criteria:**
  - [x] The ticked roster and the replayed one are equal field for field, the song included.
  - [x] A replay of no measures hands back what it was given.

  **Verification:**
  - [x] `npx vitest run src/systems/robotSystems.test.ts` passes.
  - [x] `npm run build:types`, `npm run lint` clean.

  **Dependencies:** Task 31.

  **Files:** `src/systems/robotSystems.ts`, `src/systems/robotSystems.test.ts`

  **Estimated scope:** S (one function re-pointed, one test)

- [x] **Task 33: `AudioEngine.stepNotes` — a note takes its chord from the section**

  **Description:** Spec §1.10. `activeWorld()` hands on the locale's `song`, and `stepNotes` reads the measure's
  chord as `chordRow(chordRowAt(song, at.measure, env))` with the engine's own tempo. `paletteForMeasure` and its
  2-bar constant then have no caller and go, their tests' fixtures re-pointed at `chordRow`. Scheduling is
  untouched: the same step, the same lead, the same path.

  **Proof:** RED test — `src/engine/AudioEngine.test.ts`: a note pitched inside a section whose chord is not the
  old lap's chord for that measure.

  **Acceptance criteria:**
  - [x] A note is pitched from the playing section's chord, and the first step of a new section from that section's
        first chord, whichever of the engine and the tick runs first.
  - [x] In a gap a soloed robot in its station plays the song's last chord; with no song a note plays row 0.
  - [x] `harmonySystem.ts` exports no `paletteForMeasure`; `stepInPalette`'s tests pass on `chordRow` fixtures.

  **Verification:**
  - [x] `npx vitest run src/engine/AudioEngine.test.ts src/engine/harmonySystem.test.ts` passes.
  - [x] Each test file that mocks `harmonySystem` is found with Grep and run.
  - [x] `npm run build:types`, `npm run lint` clean.

  **Dependencies:** Task 30.

  **Files:** `src/engine/AudioEngine.ts`, `src/engine/AudioEngine.test.ts`, `src/engine/harmonySystem.ts`,
  `src/engine/harmonySystem.test.ts`

  **As built (2026-12-03):** the engine's own tempo is its transport's `bpm` (which `setBPM` writes), or Tone's
  default 120 before there is a reading; it only lays out a section not yet laid. `scripts/perf/robot-loudness.mjs`
  called `paletteForMeasure` too, which the plan did not list: its held note reads row 0 (the same C as before) and
  its own-melody run reads the world opener's chords. The probe was not re-run, so its recorded runs
  (`docs/PERFORMANCE.md`, `docs/tasks/ROBOT_LOUDNESS_FLOOR.md`) predate the change. Only `AudioEngine.test.ts` mocks `harmonySystem`.

  **Estimated scope:** M (one read changed, one export removed, two test files)

- [x] **Task 34: `hudLines.ts` — the `?debug` line**

  **Description:** Spec §7.1 A17. One more line on the dev overlay: the song's number, the section's type and place
  in its shape, the bar in the section, the hold and the cast's size. `AudioDebugHud.tsx` hands it the locale's
  song. It is a dev overlay, so its text stays in `hudLines.ts` with the overlay's other lines.

  **Proof:** RED test — `src/components/debug/hudLines.test.ts`: the line for a chorus mid-song, for a gap and for
  no song.

  **Acceptance criteria:**
  - [x] Mid-section the line reads as `song 2 · chorus 4/8 · bar 5/16 · hold 2 · cast 4`.
  - [x] In a gap it names the gap and its bar; with no song it shows a dash.
  - [x] The overlay's other lines are unchanged.

  **Verification:**
  - [x] `npx vitest run src/components/debug/hudLines.test.ts src/components/debug/AudioDebugHud.test.tsx` passes.
  - [x] Dev server with `?debug`: the line moves on with the music.
  - [x] `npm run build:types`, `npm run lint` clean.

  **Dependencies:** Task 30.

  **Files:** `src/components/debug/hudLines.ts`, `src/components/debug/hudLines.test.ts`,
  `src/components/debug/AudioDebugHud.tsx`

  **As built (2026-12-03):** the song's number is `songIndex` as the code counts it (0 is the opener). The line sits
  after the underruns line, before the event log, so no other line moves. The overlay reads the measure from the
  BeatClock with `useSyncExternalStore` (`subscribeToMeasure`, `getCurrentMeasure`); `AudioDebugHud.test.tsx` gained
  three cases with the clock mocked. The look: Kryndara (12, 68) on the dev server, powered on, read every 3 s for
  45 s: `song 0 · intro 1/5 · bar 1/12 · hold 2 · cast 4` up to `bar 12/12`, then `song 0 · chorus 2/5 · bar 1/24`.

  **Estimated scope:** S (one line builder, one prop)

- [x] **Task 35: `workLoop.integration.test.ts` — one bar line, by the form**

  **Description:** Spec §5.1. The real tick into the real work loop and the real station fade, at 60 and 200 BPM.
  Tests only: a failure here is a fault in Tasks 21 to 31 and is fixed there.

  **Proof:** Test, checked by mutant — each new case is shown to fail with the hold moved by one bar, and the
  commit names it.

  **Acceptance criteria:**
  - [x] At a boundary the leaving group becomes `'charging'` and the arriving group leaves its stations on one bar
        line.
  - [x] At an ending every robot that is out becomes `'charging'` on one bar line.
  - [x] The turn-back cases pass, driven by the form.

  **Verification:**
  - [x] `npx vitest run src/systems/workLoop.integration.test.ts` passes.
  - [x] `npm run build:types`, `npm run lint` clean.

  **Dependencies:** Task 31.

  **Files:** `src/systems/workLoop.integration.test.ts`

  **As built (2026-12-03):** what the run showed, and what the cases pin: a leaving robot becomes `'charging'` on the
  bar line BEFORE the boundary, when its station fade starts (it is inside, still sounding), and its fade ends on the
  boundary's bar line, where it lands Docked. The arriving robots land Active on that same measure and leave their
  stations on its first sixteenth. So the one bar line is the sound's and the docking states'; the `'charging'`
  writes are together one bar earlier. The cases pin both, at 60 and 200 BPM. The turn-back cases were re-driven by
  the form in Task 30 (`castOut`, `castIn`).

  **Estimated scope:** S (one test file)

- [x] **Task 36: the loop sim's always-on rows, driven by the form**

  **Description:** `runReadinessSim` builds its roster with `buildSongSimRoster` and steps it with
  `stepSongLifecycle`. Its always-on row stays what it is: zero robots charging while visible, over the grid at 20,
  110 and 200 BPM. The run is made again and Results updated.

  **Proof:** RED test — `src/systems/lifecycleSim.test.ts`: the readiness rows on the form; each pin that moves is
  changed first and fails.

  **Acceptance criteria:**
  - [x] Zero robots charge while visible at the three tempos.
  - [x] Late members are under 5 % of member exits at each tempo, in the run.
  - [x] Every pin that moved is named in the commit, old to new.

  **Verification:**
  - [x] `npx vitest run src/systems/lifecycleSim.test.ts` passes.
  - [x] `npm run sketch:songs`, its loop rows copied into Results.
  - [x] `npm run build:types`, `npm run lint` clean.

  **Dependencies:** Task 31.

  **Files:** `src/systems/lifecycleSim.ts`, `src/systems/lifecycleSim.test.ts`, `docs/tasks/SONG_FORM.md` (Results)

  **Estimated scope:** M (the sim's roster and step, its pins)

### Checkpoint F: wired
- [x] `npm run build:types`, `npm run lint`, `npm test` clean (any failure that was there before is named).
      2026-12-03: 373 files, 15,199 pass, 0 fail, 2 skipped; types clean; lint 0 errors (the 4 old warnings).
- [x] `npm run build` clean. (The old chunk-size notice only.)
- [x] A world starts on its opener, the tick moves it through its songs, and a note takes its chord from the
      section. Live tick and replay are identical. (Tasks 31, 30, 33 and 32's tests; the `?debug` look in Task 34
      watched Kryndara's opener go from its intro into its chorus.)
- [x] Reviewed with Crawford before Phase 8.

---

### Phase 8: What the form replaces

**Built in the order 39, 38, 37, 40** (2026-12-03). In the plan's order Task 37 could not compile: the shift cover
sim (Task 39) calls `stepShiftLifecycle`, and the cover sim and `generateRosterStart` (Task 38) import `shiftPlan.ts`.
By the plan's own rule (outside in, so every commit compiles) the readers go first. Each piece goes in the first
commit after its last reader has gone, and each task below names what it took or handed on.

- [x] **Task 37: the old step and `shiftPlan.ts` go**

  **Description:** Spec §1.13. Removes `stepShiftLifecycle` and everything only it calls from `robotSystems.ts` (the
  grouping, the stay, the out-of-step rules, the tempo rescale, the two draws), and deletes `shiftPlan.ts` with its
  test. `recallLeadBars` moves into `robotSystems.ts`, and `toLifecycleSnapshot` hands back the song step's
  snapshot.

  **As built (third of the four):** as described, with `ShiftLifecycleSnapshot` and its stepping cases. The shift
  `toLifecycleSnapshot` (it had no caller) went, and the tick's `toSongSnapshot` took its name, exported.
  `isOut`, `stepToward` and `gaugeLevel` stay, since the song step reads them; they sit under a new "recall lead and
  gauge" heading with `recallLeadBars`. It also took what Tasks 38 and 39 handed on, once their last readers had gone:
  `journeyTurns` and `JourneyTurn` from `melodyJourney.ts` with their cases; `shiftBpm`, `entersAim` and `exitsAim`
  from `Robot`, and one tick fixture's `shiftBpm: 60`, which nothing had read since Task 30; and the 12 other
  `SHIFT_*`, `GROUP_EXIT_*` and `ENTRANCE_*` constants. `workLoop.integration.test.ts` imports `recallLeadBars` from
  `robotSystems`. `RobotLifecycleSnapshot` stays: the loop sim's step type reads it. Its `batterySize` goes in Task 40.

  **Proof:** Read — a deletion and one function moved. `recallLeadBars`'s cases move with it, unmodified.

  **Acceptance criteria:**
  - [x] Nothing in `src/` imports `shiftPlan.ts`; `recallLeadBars` gives the same bars at the same tempos.
  - [x] The song step's tests and the tick's pass unmodified.

  **Verification:**
  - [x] `npx vitest run src/systems/robotSystems.test.ts src/systems/lifecycleSim.test.ts src/systems/workLoop.integration.test.ts`
        passes. (With `melodyJourney.test.ts` and the three files that mock `robotSystems`, `powerController` and
        both `OceanScene` files: 315 pass, 1 skipped.)
  - [x] `npm run build:types`, `npm run lint` clean.

  **Dependencies:** Checkpoint F.

  **Files:** `src/systems/robotSystems.ts`, `src/systems/robotSystems.test.ts`, `src/systems/shiftPlan.ts`
  (deleted), `src/systems/shiftPlan.test.ts` (deleted)

  **Estimated scope:** M (two files deleted, about 250 lines out of the step)

- [x] **Task 38: the old start, the rescale fields and the plan's constants go**

  **Description:** Removes `generateRosterStart`, `rosterGroupDraws` and `RosterStartEntry` from `spawnSystem.ts`
  with `spawnSystem.rosterStart.test.ts`; `shiftBpm`, `entersAim` and `exitsAim` from `Robot`; and the `SHIFT_*`,
  `GROUP_EXIT_*` and `ENTRANCE_*` constants. `RECALL_LEAD_SECONDS` stays.

  **As built (second of the four):** `generateRosterStart`, `rosterGroupDraws`, `RosterStartEntry`, `withoutId` and
  `spawnSystem.rosterStart.test.ts` went, and `SHIFT_START_OUT_ODDS` with them (nothing else read it).
  `spawnInitialRoster`'s default tempo is `START_DEFAULT_BPM` (60, local to `spawnSystem.ts`), not
  `SHIFT_REFERENCE_BPM`. `companyIdsByIndex` stays: `generateSongStart` reads it. The rescale fields and the other
  `SHIFT_*`, `GROUP_EXIT_*` and `ENTRANCE_*` constants could not go yet, because the shift step and `shiftPlan.ts`
  still read them. They go in Task 37.

  **Proof:** Read — a deletion.

  **Acceptance criteria:**
  - [x] No robot carries a rescale field (done in Task 37), and nothing draws `'roster.groupStartsOut'` or
        `'roster.groupFirstEntrance'`.
  - [x] `spawnInitialRoster`'s default tempo no longer names a removed constant.
  - [x] Every other spawn test passes unmodified.

  **Verification:**
  - [x] `npx vitest run src/systems/spawnSystem.test.ts src/systems/spawnSystem.songStart.test.ts src/systems/spawnSystem.families.test.ts`
        passes. (With `lifecycleSim.test.ts`, whose parity cases read the default tempo: 375 pass, 1 skipped.)
  - [x] `npm run build:types`, `npm run lint` clean.

  **Dependencies:** Task 37.

  **Files:** `src/systems/spawnSystem.ts`, `src/systems/spawnSystem.rosterStart.test.ts` (deleted),
  `src/types/Robot.ts`, `src/constants/index.ts`

  **Estimated scope:** M (three source files, one test file deleted)

- [x] **Task 39: the shift cover sim and `journeyTurns` go**

  **Description:** Removes from `lifecycleSim.ts` the shift cover sim, its report, its group tally and its roster
  builder, with their tests, and the cover tally too if the song sim does not read it. `journeyTurns` and
  `JourneyTurn` then have no caller and go from `melodyJourney.ts`.

  **As built (first of the four):** the cover sim, its report and row, both tallies (the song sim reads neither),
  `buildShiftSimRoster` and `SIM_MEASURES` (only the cover sim read it) went, with their tests and the shift-roster
  half of the "sim roster against the real spawn" cases. `Spread`, `percentile` and `isOutDocking` stay: the loop
  sim's readiness rows and the song run read them. The loop sim's door now reads a `SongLifecycleSnapshot`.
  `journeyTurns` and `JourneyTurn` could not go yet, because `shiftPlan.ts`, the shift step and `generateRosterStart`
  still call them. They go in Task 37.

  **Proof:** Read — a deletion.

  **Acceptance criteria:**
  - [x] `lifecycleSim.ts` holds the song sim, the loop sim and what they share, and nothing of the shift plan.
  - [x] `journeyAt`, `journeyShares` and `robotJourney` pass their tests unmodified.

  **Verification:**
  - [x] `npx vitest run src/systems/lifecycleSim.test.ts src/engine/melodyJourney.test.ts` passes. (129 pass, 1
        skipped: the door report, which needs `LIFECYCLE_SIM_REPORT`.)
  - [x] `npm run build:types`, `npm run lint` clean. (Lint: the 4 old warnings.)

  **Dependencies:** Task 37.

  **Files:** `src/systems/lifecycleSim.ts`, `src/systems/lifecycleSim.test.ts`, `src/engine/melodyJourney.ts`,
  `src/engine/melodyJourney.test.ts`

  **Estimated scope:** M (two source files, two test files; deletion)

- [x] **Task 40: `batterySize` goes**

  **Description:** Q5, his word. Removes `Robot.batterySize`, `generateBatterySize` and its `'robot.batterySize'`
  draw, the field from the snapshot and the spawn, and `BATTERY_SIZE_MIN`, `BATTERY_SIZE_MAX` and
  `DEFAULT_BATTERY_SIZE`. The battery itself, its gauge and its two thresholds stay.

  **As built (last of the four):** as described, the no-noise-map `alea` fallback for the size too. The cases that
  pinned the size went: `spawnSystem.test.ts`'s `spawnRobot — batterySize` block (six cases), `robotSystems.test.ts`'s
  battery-size band case, and the families file's two size lines (its "keeps its own" case lost "battery size" from
  its title and its field list). `outerTenths` left `spawnSystem.test.ts`'s imports; other files still use it.

  **Proof:** Read — a deletion. The roster's seeded pins are the check that no other draw moved.

  **Acceptance criteria:**
  - [x] No robot, snapshot or constant names a battery size. (Grep over `src/` and `scripts/`: no match.)
  - [x] Every other seeded robot value passes its pinned test unmodified.
  - [x] The gauge's cases pass unmodified. A save never held the field (it is seeded, not an override), so no save
        changes.

  **Verification:**
  - [x] `npx vitest run src/systems/spawnSystem.test.ts src/systems/spawnSystem.evenDraws.test.ts src/systems/spawnSystem.families.test.ts src/systems/robotSystems.test.ts`
        passes. (With `spawnSystem.songStart.test.ts` and `lifecycleSim.test.ts`: 465 pass, 1 skipped.)
  - [x] Each test file that builds a robot with a `batterySize` is found with Grep and run. (Those three; no other
        file set it.)
  - [x] `npm run build:types`, `npm run lint` clean.

  **Dependencies:** Task 38.

  **Files:** `src/types/Robot.ts`, `src/systems/spawnSystem.ts`, `src/systems/robotSystems.ts`,
  `src/constants/index.ts`, and the test fixtures that set the field

  **Estimated scope:** M (four source files, fixtures in several test files; deletion)

### Checkpoint G: what merges
- [x] `npm run build:types`, `npm run lint`, `npm test`, `npm run build` clean.
      2026-12-03: 371 files, 15,056 pass, 0 fail, 1 skipped (Checkpoint F: 373 files, 15,199 pass, 2 skipped; the
      two test files deleted, the shift, start and size cases cut, and the env-gated shift report gone with them);
      types clean; lint 0 errors (the 4 old warnings); build clean (the old chunk-size and dynamic-import notices).
- [x] Nothing of the shift plan, the old start or the battery size is left; the song form is the only thing that
      decides the chords and who is out. (Grep over `src/` and `scripts/` for `shiftPlan`, `stepShiftLifecycle`,
      `generateRosterStart`, `journeyTurns`, the rescale fields and `batterySize`: only history comments name the
      first three. The chord comes from `chordRowAt` since Task 33.)
- [x] Reviewed with Crawford before Gate B.

---

### Phase 9: Gate B, then the docs

- [x] **Task 41: the browser runs, then Gate B (stop)**

  **Description:** Spec §5.3's browser list with `?debug` on, then Crawford's listen (spec §5.4). The runs are mine
  and are recorded in Results. The listen is his: the three preset worlds, Kryndara (12, 68), Vessport Null
  (−84, 131) and Halcyon Drift (143, −57), eyes off the screen.

  **Proof:** Look, then Ear — **it passes if sections sound different from each other and a song has an end.** A
  chorus he cannot pick out is not a fail.

  **Acceptance criteria:**
  - [x] Watched end to end with `?debug`: a boundary, an ending and a gap; a tempo drag across 60 and across 120
        mid-section; a robot moved between companies mid-section. What was seen is in Results.
        (2026-12-03, Kryndara; the drags also crossed 80 and 160, the edges since Gate A. Found: the drag up left
        the outro with nobody out for two bars; in Results, nothing changed.)
  - [x] Crawford's listen, and with it his look at a fast world, a tempo drag, a company edit mid-song and one
        phone. His words are in Results.
  - [x] A fail stops the work: the branch is not merged, and plan.md's Stages 1 to 4 fall back to the launch scope's
        melody and chords. Nothing is retuned to pass. (Not needed: Gate B passed on 2026-12-03, and nothing was
        retuned after the runs. The drag's two empty outro bars went to backlog 98 unchanged.)

  **Verification:**
  - [x] The runs recorded; any not done this session flagged here. (All of §5.3's browser list done, on one world.)
  - [x] Crawford's answer recorded with its date.

  **Dependencies:** Checkpoint G.

  **Files:** `docs/tasks/SONG_FORM.md` (Results)

  **Estimated scope:** S (no code)

- [x] **Task 42: `docs/SONG_SYSTEM.md` — the form's reference doc**

  **Description:** Q7, his answer. A new doc: what a setlist, a song, a section and a cast are; the three tables and
  how to add a row to each; the hold and the passes; what is worked out and what is remembered; the step and the
  forecast; the gates' numbers from Results. Every name is checked against the shipped source, not this plan.

  **Proof:** Read — human review. No test file.

  **Acceptance criteria:**
  - [x] Every function, type, constant and table it names exists in the source as written.
  - [x] A reader can add a progression, a shape or a cast row from the doc alone. (Its "Adding a row" section, with
        a worked entry for each and what `songTables.test.ts` checks; a new section type too.)

  **Verification:**
  - [x] Manual review, each name against the code.
  - [x] `npm run lint` clean. (The 4 old warnings.)

  **Dependencies:** Gate B passed.

  **Files:** `docs/SONG_SYSTEM.md`

  **As built (2026-12-03):** one line was corrected in Task 43's commit: a company edit inside the lead docks a
  robot already recalled and brings it straight back out (Task 23's case), where the first draft said it turns back.

  **Estimated scope:** S (docs only)

- [x] **Task 43: the other reference docs**

  **Description:** `HARMONY_SYSTEM.md` (chords by section, the table read by row), `ROBOT_LIFECYCLE.md` (the form in
  place of the plan, the stay gone, the start, the sims), `COMPANIES.md` (what a company is to the cast),
  `PROCEDURAL_GENERATION.md` (the retired draws and the form's streams), and `MELODY_SYSTEM.md` and
  `AUDIO_SYSTEM.md` where they name the 24-bar lap or the plan. No doc gains a "keeps the existing sound" line.

  **Proof:** Read — human review. No test file.

  **Acceptance criteria:**
  - [x] No reference doc describes the 2-bar lap, the shift plan, the stay or the battery size as something the app
        does. (A grep over `docs/*.md` for the retired names finds only passages marked as history.)
  - [x] Every name a changed passage uses is checked against the shipped source.

  **Verification:**
  - [x] Manual review, each changed passage against the code.
  - [x] `npm run lint` clean. (The 4 old warnings.)

  **Dependencies:** Gate B passed.

  **Files:** `docs/HARMONY_SYSTEM.md`, `docs/ROBOT_LIFECYCLE.md`, `docs/COMPANIES.md`,
  `docs/PROCEDURAL_GENERATION.md`, `docs/MELODY_SYSTEM.md`, `docs/AUDIO_SYSTEM.md`

  **As built (2026-12-03):** `docs/BEAT_CLOCK.md` changed too (it named `paletteForMeasure` and `stepRegistry`, both
  gone). `ROBOT_LIFECYCLE.md` keeps a short history stub under "The plan (roadmap 94)" and "Battery size", so the
  anchors idea and intent docs link to still resolve, and two stale lines there were corrected on the way
  (`types/Robot.test.ts` pins the four docking states and scans no source).

  **Estimated scope:** M (docs only, six files)

- [x] **Task 44: `CLAUDE.md`, the spec's "As built", roadmap 97 and plan.md**

  **Description:** On Crawford's "do it" (Q6) and his "new doc" (Q7). The Melody Logic guardrail gains spec Q6's
  sentence in the place Task 13 emptied, and its last sentence becomes Q6's. The reference list gains a
  `docs/SONG_SYSTEM.md` line, and its `HARMONY_SYSTEM.md` and `ROBOT_LIFECYCLE.md` lines are brought up to date.
  The spec gains an "As built" section: Gate A's moves, Gate B's answers, and where the build left this plan.
  Roadmap 97 and plan.md's Stage 1 say what shipped.

  **Proof:** Read — Crawford's, for his file.

  **Acceptance criteria:**
  - [x] The guardrail's two sentences are Q6's, word for word, and no other guardrail is changed.
  - [x] The three reference lines describe what the docs hold after Tasks 42 and 43.
  - [x] The spec's "As built" names every departure from the spec and from this plan. (Spec §8.)

  **Verification:**
  - [x] Manual review of the diff by Crawford.

  **Dependencies:** Tasks 42, 43.

  **Files:** `CLAUDE.md`, `docs/specs/SONG_FORM.md`, `docs/todo/roadmap.md`, `docs/todo/plan.md`

  **Estimated scope:** S (docs only)

### Checkpoint: Complete
- [x] `npm run build:types`, `npm run lint`, `npm test`, `npm run build` all clean.
      2026-12-03: 371 files, 15,056 pass, 0 fail, 1 skipped (as at Checkpoint G; docs only since); types clean; lint
      0 errors (the 4 old warnings); build clean (the old chunk-size notice). A first full run with the JSON reporter
      exited 1 with every file and test passed in its report; the rerun with the default reporter exited 0. Not
      chased.
- [x] Every automated acceptance criterion across the tasks is met, and spec §5.5's list is checked line by line.
      (Every line met but the last one's archive, which waits for the merge: Task 45.)
- [x] The docs match the shipped source, every name checked.
- [x] Any look, run or listen not done is flagged here, never skipped in silence. Flagged: Gate B's words do not name
      the fast world, the tempo drag or the company edit by hand (Results); the browser runs were one world; the
      loudness probe was not re-run after Task 33; Checkpoint F's review box is his.
- [x] Ready for Crawford's PR. (His to say.)

- [x] **Task 45: the archive, after the merge**

  **Description:** Once `feature/song-form` has merged: roadmap 97 becomes a stub that points at the archive, its
  line leaves plan.md's Stage 1, and links are rebased as the archive conventions say. Roadmap 95's stub is checked
  the same way.

  **Proof:** Read — human review.

  **Acceptance criteria:**
  - [x] Roadmap 97's entry is in the archive with its PR numbers, and its stub and every link to it resolve.
  - [x] plan.md's Stage 1 line is gone and Stage 2 is the next stage.

  **Verification:**
  - [x] Manual review by Crawford. Each moved link was checked by a script (file and heading anchor) on 2026-12-03:
        the archived 95 and 97 (30 links), the stubs, plan.md, backlog.md and this file, none broken.

  **Dependencies:** The merge.

  **Files:** `docs/todo/roadmap.md`, `docs/todo/archive/roadmap-archive.md`, `docs/todo/plan.md`

  **Estimated scope:** XS (docs only)

  **As built (2026-12-03):** Part 2 merged as two PRs, #672 (the form) and #673 (the review's follow-ups), and the
  archive names both. Roadmap 95 moved to the archive in the same commit, as its stub said it would once the removal
  shipped (PR #670). Roadmap 97's stub keeps one open item, backlog 98. plan.md keeps its stage numbers: Stage 1's
  section is gone and the intro says Stage 2 is next.

## Risks and Mitigations

| Risk | Impact | Mitigation |
|---|---|---|
| It does not sound like songs | High | Gate B is the stop point and nothing merges before it. Part 1 merges on its own first, so a fail strands only the form (Q4). |
| The removal breaks a test file that mocks `audioStore`, `AudioEngine` or `debugParams` with a fixed method list | Medium | Tasks 4, 6, 8, 9 and 10 each find and run those files before committing; Checkpoints A and B run the whole suite. |
| Removing the dial's draw or `batterySize`'s moves another seeded value | Medium | Both are drawn at a dataId of their own. Tasks 4 and 40 require every other pinned row to pass unmodified. |
| An old save or link fails to load | Medium | Tasks 2 and 3 open with a failing test for exactly that. |
| The long shapes run past seven minutes (spec §1.5, Q1) | Medium | Kept at his word; Task 28's run puts the real spread in front of him at Gate A, with the three levers. |
| A cast is out for only seconds before it turns for home (intro players, fast worlds) | Medium | Task 27 measures the seconds out by section type; Gate B looks at a fast world. |
| A cast larger than the Light tier's four is heard in part | Medium | Task 27 counts it per section type; Gate B's phone hears it. No rule is added without his word (spec §3). |
| A song's first bar is thin at very slow tempos: in a one-bar gap a robot in both the last cast and the first lands one bar late | Low | Task 22 tests and names it; Task 28's run at 20 and 25 BPM shows how often; Gate A decides if it matters. |
| The forecast is wrong by the bar line (a company edit or a tempo jump in a section's last 24 seconds) | Low | Task 23: the machine puts it right with a turn-back or a late recall; Task 36 holds late members under 5 %. |
| The engine and the tick disagree on a chord at a boundary | Medium | `chordRowAt` reads a measure past the section from the forecast, so both orders give one answer (Task 20), and Task 33 tests the first step of a new section. |
| `songForm.ts` pulls a store into the engine's or the tick's import graph | Medium | Task 16 confirms its imports; the file is pure by Task 24's frozen-input test. |
| The sims' always-on rows slow the suite | Low | One grid pass at 60 BPM only; Task 26 notes the file's time before and after. |
| The probe cannot be run in a session (it needs the dev server and Chrome) | Low | Task 7 flags it at Checkpoint B, never skips it in silence. |

## Open Questions

Spec §7.2's seven, all answered by Crawford on 2026-12-02:

1. The long songs. **Resolved:** keep all four shapes on 60 and 120; Gate A's run decides (Task 28).
2. The opener. **Resolved:** it starts on its intro.
3. Who takes the chorus. **Resolved:** "turn it" (Task 18).
4. The removal's branch. **Resolved:** its own branch and PR first (Part 1).
5. `batterySize` and `replayLifecycle`. **Resolved:** "remove and keep" (Tasks 40 and 32).
6. CLAUDE.md's guardrail. **Resolved:** "do it" (Tasks 13 and 44).
7. A new reference doc. **Resolved:** `docs/SONG_SYSTEM.md` (Task 42).

Decisions this plan made, each in Architecture Decisions, put to him on 2026-12-02:

8. Which company the turn starts on. **Resolved** (Crawford, 2026-12-02: "no need to start specifically on the
   biggest company, just make sure they change"): roster order, turned one place a song, and Task 18 tests that no
   two songs in a row have the same company on the chorus. The turn counts songs begun, so a song that comes back
   may have other players.
9. Who plays a short section after a company edit. **Resolved** (Crawford, 2026-12-02): the companies as they stand.
   A borrower reads its neighbour's groups fresh on its own first bar, not the robots already out (Task 18).
10. When the old code goes. **Resolved** (Crawford, 2026-12-02): before Gate B, so he hears what merges (Tasks 37 to
    40).
11. When CLAUDE.md's guardrail is edited. **Resolved** (Crawford, 2026-12-02): once on each branch (Tasks 13 and 44).
12. The loudness probe. **Resolved** (Crawford, 2026-12-02): it loses its tune half and keeps the rest (Task 7).
13. The loop sim's numbers. **Resolved** (Crawford, 2026-12-02): at Gate A too, and again after the wiring (Tasks 28
    and 36).

## Results

Task 29 writes his moves here, Task 36 the loop rows after wiring, and Task 41 the browser runs and Gate B's answers.

### Gate A: the song run and the loop sim (Task 28, 2026-12-03)

`npm run sketch:songs` on `feature/song-form`, after Task 27: 121 grid worlds, each the opener and one whole setlist
(540 whole songs a tempo), on `stepSongLifecycle` at a steady tempo with the companies as seeded. The run takes 12 s.
(It runs twice, once under each of the base config's two Vitest projects, with the same output: `sketch:bands` does
the same. Not changed here.)

**§5.5's measured criteria: all three met.**

- The opener's chorus inside 70 seconds at every seeded tempo: **met.** Longest: 58 s at 25 BPM, 48 s at 60 and 120,
  36 s at 160, 24 s at 59 and 119. (72 s at the slider's 20, which is not a seeded tempo.)
- The song lengths against §1.5's worked table: **met.** Every shape's shortest and longest equal the worked table's
  ends to the second at all eight tempos.
- Late members under 5 % of member exits at each loop tempo: **met.** 0 at 20, 110 and 200 BPM.

**The songs, in m:ss (count: shortest, median, longest).**

| BPM | opener | two-verses | bridge | back-to-verse | 2–7 min | Opener to its chorus |
|---|---|---|---|---|---|---|
| 20 | 121: 8:48, 10:00, 11:36 | 139: 11:36, 13:36, 15:36 | 139: 11:12, 12:24, 14:00 | 141: 8:24, 10:12, 11:36 | 0.0 % | 1:12, 1:12, 1:12 |
| 25 | 121: 7:02, 8:00, 9:17 | 139: 9:17, 10:53, 12:29 | 139: 8:58, 9:55, 11:12 | 141: 6:43, 8:10, 9:17 | 2.0 % | 0:58, 0:58, 0:58 |
| 59 | 121: 2:59, 3:23, 3:56 | 139: 3:56, 4:37, 5:17 | 139: 3:48, 4:12, 4:45 | 141: 2:51, 3:27, 3:56 | 100.0 % | 0:24, 0:24, 0:24 |
| 60 | 121: 5:52, 6:40, 7:44 | 139: 7:44, 9:04, 10:24 | 139: 7:28, 8:16, 9:20 | 141: 5:36, 6:48, 7:44 | 30.6 % | 0:48, 0:48, 0:48 |
| 119 | 121: 2:57, 3:22, 3:54 | 139: 3:54, 4:34, 5:15 | 139: 3:46, 4:10, 4:42 | 141: 2:49, 3:26, 3:54 | 100.0 % | 0:24, 0:24, 0:24 |
| 120 | 121: 5:52, 6:40, 7:44 | 139: 7:44, 9:04, 10:24 | 139: 7:28, 8:16, 9:20 | 141: 5:36, 6:48, 7:44 | 30.6 % | 0:48, 0:48, 0:48 |
| 160 | 121: 4:24, 5:00, 5:48 | 139: 5:48, 6:48, 7:48 | 139: 5:36, 6:12, 7:00 | 141: 4:12, 5:06, 5:48 | 91.3 % | 0:36, 0:36, 0:36 |
| 200 | 121: 3:31, 4:00, 4:38 | 139: 4:38, 5:26, 6:14 | 139: 4:29, 4:58, 5:36 | 141: 3:22, 4:05, 4:38 | 100.0 % | 0:29, 0:29, 0:29 |

**The casts.** The same at all eight tempos (a cast reads the companies, never the tempo). Robots out, and how many of
them the Light tier sounds (4, the Audio Load budget's own limit at its Light preset):

| Section | Sections | Cast (fewest, median, most) | Light tier sounds (fewest, median, most) |
|---|---|---|---|
| intro | 399 | 2, 4, 6 | 2, 4, 4 |
| verseIntro | 282 | 3, 3, 4 | 3, 3, 4 |
| verse | 820 | 3, 3, 4 | 3, 3, 4 |
| verseOutro | 278 | 3, 4, 4 | 3, 4, 4 |
| chorusIntro | 278 | 3, 3, 4 | 3, 3, 4 |
| chorus | 939 | 3, 3, 4 | 3, 3, 4 |
| chorusOutro | 141 | 3, 4, 4 | 3, 4, 4 |
| bridge | 139 | 3, 4, 6 | 3, 4, 4 |
| outro | 540 | 3, 3, 4 | 3, 3, 4 |

**Who is out.** The chorus's cast against the verse's, of the 540 songs with both (the same at every tempo); then each
company's share of a setlist's bars with a member out, the freelancers', each robot's (lowest, median, highest), and
the robots no section of a setlist casts:

| BPM | Chorus against verse | Companies | Freelancers | Robots | Never cast |
|---|---|---|---|---|---|
| 20 | 129 larger, 283 equal, 128 smaller | 11.0 %, 38.1 %, 56.8 % | 4.8 %, 9.1 %, 13.9 % | 4.8 %, 32.0 %, 56.8 % | 0 |
| 25 | 129 larger, 283 equal, 128 smaller | 11.0 %, 38.0 %, 57.0 % | 4.8 %, 9.1 %, 13.8 % | 4.8 %, 31.9 %, 57.0 % | 0 |
| 59 | 129 larger, 283 equal, 128 smaller | 10.7 %, 36.8 %, 55.2 % | 4.7 %, 8.7 %, 13.3 % | 4.7 %, 30.7 %, 55.2 % | 0 |
| 60 | 129 larger, 283 equal, 128 smaller | 10.9 %, 37.8 %, 56.5 % | 4.8 %, 9.0 %, 13.7 % | 4.8 %, 31.7 %, 56.5 % | 0 |
| 119 | 129 larger, 283 equal, 128 smaller | 10.7 %, 36.8 %, 55.2 % | 4.6 %, 8.8 %, 13.3 % | 4.6 %, 30.9 %, 55.2 % | 0 |
| 120 | 129 larger, 283 equal, 128 smaller | 10.9 %, 37.9 %, 56.6 % | 4.8 %, 9.0 %, 13.7 % | 4.8 %, 31.7 %, 56.6 % | 0 |
| 160 | 129 larger, 283 equal, 128 smaller | 10.9 %, 37.5 %, 56.2 % | 4.7 %, 8.9 %, 13.6 % | 4.7 %, 31.4 %, 56.2 % | 0 |
| 200 | 129 larger, 283 equal, 128 smaller | 10.8 %, 37.1 %, 55.6 % | 4.7 %, 8.8 %, 13.4 % | 4.7 %, 31.0 %, 55.6 % | 0 |

**Seconds out before turning for home,** by the section playing when the robot landed (median, lowest tenth). Nobody
lands on a verse outro, a chorus outro or an outro: their players are already out.

| Section | 20 | 25 | 59 | 60 | 119 | 120 | 160 | 200 |
|---|---|---|---|---|---|---|---|---|
| intro | 36, 36 | 19, 19 | 4, 4 | 20, 20 | 2, 2 | 22, 22 | 11, 11 | 4, 4 |
| verseIntro | 168, 108 | 125, 77 | 41, 20 | 108, 68 | 42, 22 | 110, 70 | 77, 47 | 56, 32 |
| verse | 144, 84 | 106, 58 | 33, 12 | 92, 52 | 34, 14 | 94, 54 | 65, 35 | 47, 23 |
| chorusIntro | 180, 132 | 134, 96 | 45, 28 | 116, 84 | 46, 30 | 118, 86 | 83, 59 | 61, 42 |
| chorus | 156, 108 | 115, 77 | 37, 20 | 100, 68 | 38, 22 | 102, 70 | 71, 47 | 52, 32 |
| bridge | 60, 60 | 38, 38 | 4, 4 | 36, 36 | 6, 6 | 38, 38 | 23, 23 | 13, 13 |

Stints at every tempo: intro 1,498, verse intro 982, verse 1,877, chorus intro 960, chorus 2,306, bridge 584.

**A song's first bar after its gap** (the risk table's one-bar gap, Task 22). Of 540 gaps and 540 first bars a tempo:

| BPM | One-bar gaps | Thin first bars | First casts' robots not yet Active, of 1,968 |
|---|---|---|---|
| 20 | 380 | 78 | 280 |
| 25 | 244 | 49 | 178 |
| 59 to 200 | 0 | 0 | 0 |

**The loop sim on the song step** (121 placed worlds, ten minutes, the door on):

| BPM | Member exits | Late members | Door wait (median, p90, longest) | Turn-backs | Charging visible | Longest Docked visible |
|---|---|---|---|---|---|---|
| 20 | 1101 | 0 (0.0 %) | 16.5 s, 20.8 s, 23.0 s | 0 | 0 | 0.0 s |
| 110 | 3094 | 0 (0.0 %) | 18.5 s, 20.6 s, 23.6 s | 0 | 0 | 0.0 s |
| 200 | 2811 | 0 (0.0 %) | 18.4 s, 21.4 s, 23.4 s | 0 | 0 | 0.0 s |

**What the run shows, for his reading (Claude's, not decisions):**

- **Length.** At the slow end of each hold (60 and 120 BPM) 30.6 % of songs fall from 2 to 7 minutes; Two verses
  runs 7:44 to 10:24 and The bridge 7:28 to 9:20 there, as §1.5 worked out. At 25 BPM 2.0 % do, at 20 none. From
  just under each threshold (59, 119) and at 200 every song does. Q1's three levers are his.
- **The intro and the bridge are short stays.** Intro players turn for home 2 s after landing at 119 BPM and 4 s at
  59 and 200; bridge players 4 s at 59 and 6 s at 119. They are heard for the whole section either way (§1.7).
- **Casts over four.** Only the intro and the bridge reach 5 or 6 (the elsewhere group with many freelancers, or a
  bridge of freelancers); the Light tier sounds 4 of them. Every other section casts 3 or 4.
- **The chorus is no bigger than the verse** in most songs: equal in 283 of 540, larger in 129, smaller in 128.
- **Freelancers are out little**: a median 9 % of a setlist's bars (no world's freelancers above 14 %); every robot
  is cast at least once in every setlist.
- **Thin first bars** happen only at 20 and 25 BPM, where a gap is often one bar: 78 and 49 songs of 540.

### Gate A's move: the hold's thresholds to 80 and 160 (Task 29, 2026-12-03)

**Crawford's read, 2026-12-03:** "go with option 2", of four put to him in plain terms (keep; move the thresholds
from 60 and 120 to 80 and 160; strike the "4" from "3 or 4"; strike a shape). `HOLD_SLOW_BELOW_BPM` 60 → 80 and
`HOLD_FAST_FROM_BPM` 120 → 160. No shape struck, no pass count or cast row changed. Written into spec §1.4, §1.5, §5.1,
§5.3, A2 and Q1.

The run again, `npm run sketch:songs`. Its tempos moved with the edges: 40, 79, 80 and 159 are new; 59 and 119 are
gone; 60 and 120 stay for the before and after.

**The songs after the move, in m:ss (count: shortest, median, longest).**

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

**Before and after, at the tempos in both runs:**

| BPM | Hold before → after | 2–7 min before → after | Longest song before → after | Opener to its chorus before → after |
|---|---|---|---|---|
| 20 | 1 → 1 | 0.0 % → 0.0 % | 15:36 → 15:36 | 1:12 → 1:12 |
| 25 | 1 → 1 | 2.0 % → 2.0 % | 12:29 → 12:29 | 0:58 → 0:58 |
| 60 | 2 → 1 | 30.6 % → 100.0 % | 10:24 → 5:12 | 0:48 → 0:24 |
| 120 | 4 → 2 | 30.6 % → 100.0 % | 10:24 → 5:12 | 0:48 → 0:24 |
| 160 | 4 → 4 | 91.3 % → 91.3 % | 7:48 → 7:48 | 0:36 → 0:36 |
| 200 | 4 → 4 | 100.0 % → 100.0 % | 6:14 → 6:14 | 0:29 → 0:29 |

The slow end of each hold is now 40, 80 and 160 BPM, a chord of 6 s: 91.3 % inside 2 to 7 minutes, the only songs
outside being the longest Two verses (to 7:48). Under 40 BPM nothing changed and nothing can: a chord already holds
one bar.

**Seconds out before turning for home** (median, lowest tenth), the intro and the bridge, at the new tempos (the
other rows at 20, 25, 60, 120, 160 and 200 are as they were at those holds):

| Section | 40 | 79 | 80 | 159 |
|---|---|---|---|---|
| intro | 6, 6 | 3, 3 | 9, 9 | 2, 2 |
| verseIntro | 72, 42 | 24, 9 | 75, 45 | 26, 11 |
| verse | 60, 30 | 18, 3 | 63, 33 | 20, 5 |
| chorusIntro | 78, 54 | 27, 15 | 81, 57 | 29, 17 |
| chorus | 66, 42 | 21, 9 | 69, 45 | 23, 11 |
| bridge | 18, 18 | 3, 3 | 21, 21 | 2, 2 |

Shorter sections mean shorter stays: at 79 and 159 a verse's lowest tenth turn for home 3 and 5 s after landing.

**Unchanged by the move:** the casts by section (the same at every tempo, as before), the chorus against the verse
(129 larger, 283 equal, 128 smaller), robots never cast (0), the first bars after a gap (thin only at 20 and 25 BPM:
78 and 49), and the loop sim at 20, 110 and 200 BPM, row for row (110 BPM holds 2 bars under both thresholds). The
share of bars out moves by a point at most (companies' median 36.0 % to 38.1 % across the tempos). §5.5's three
measured criteria: all met (the opener's chorus at most 58 s, at 25 BPM).

### The loop sim, driven by the form (Task 36, 2026-12-03)

`runReadinessSim` now builds its roster with `buildSongSimRoster` and steps it with `stepSongLifecycle`, the song
carried. Its always-on case (the full grid at 20, 110 and 200 BPM, ten minutes, every cooldown candidate) holds: zero
robots charging while visible. The run again, `npm run sketch:songs`, 121 placed worlds, ten minutes, the door on:

| BPM | Member exits | Late members | Door wait (median, p90, longest) | Turn-backs | Charging visible | Longest Docked visible |
|---|---|---|---|---|---|---|
| 20 | 1101 | 0 (0.0 %) | 16.5 s, 20.8 s, 23.0 s | 0 | 0 | 0.0 s |
| 110 | 3094 | 0 (0.0 %) | 18.5 s, 20.6 s, 23.6 s | 0 | 0 | 0.0 s |
| 200 | 2811 | 0 (0.0 %) | 18.4 s, 21.4 s, 23.4 s | 0 | 0 | 0.0 s |

Row for row as at Gate A: the harness ran its own loop on the song step from Task 28, with the same draws and the
shipped cooldown, so the wiring moved none of its numbers. Late members are 0 % of member exits at all three tempos
(the criterion is under 5 %). The harness's `loopRow` duplicated `runReadinessSim` with the shipped candidate;
folding it in was left for Phase 8, which did not take it. Done after Phase 9 (2026-12-03): the harness calls
`runReadinessSim` with the shipped cooldown alone, and every table it prints, these rows included, is the same.

### The browser runs, `?debug` on (Task 41, 2026-12-03)

Kryndara (12, 68) at its seeded 96 BPM, on the dev server in a muted headless Chrome at 1440 × 900, sampled every
measure from power-on to bar 7 of the second song (4 min 20 s). A scratch script, not committed, read the locale's
song, each robot's docking and the chord row from the page's own modules (`songOf`, `forecast`, `chordRowAt`). The
tempo was dragged through the store's `setBPM`, one BPM a step, and the robot moved with `assignRobotToCompany`, the
calls the slider and the company picker make. No page exception, no console error or warning.

| Measure | What was done | What was seen |
|---|---|---|
| 0 | Power on | The opener's intro: `song 0 · intro 1/5 · bar 1/12 · hold 2 · cast 4`, 4 robots Active |
| 12 | A boundary, intro → chorus | The 4 intro players landed Docked and the 4 chorus players Active on the same bar line |
| 14 | A drag, 96 → 55 BPM (about 2.5 s), across 80 and 60 | The chorus playing kept its first bar, its 24 bars, hold 2 and its cast. The forecast verse went to hold 1 |
| 36 | chorus → verse | The verse on hold 1, 12 bars, with the cast the forecast named; leavers and arrivals on one bar line |
| 37 | A company edit: a verse player moved from company 0 to company 1, the chorus's | The verse playing unchanged (cast 4, the robot still in it). The forecast chorus and outro took it (cast 4 → 5), and its exit moved from 47 to 63 on the next tick |
| 48 | verse → chorus | The chorus cast 5, from the companies as they stood. The moved robot stayed out across the bar line |
| 49 | A drag, 55 → 170 BPM (about 7 s), across 60, 80, 120 and 160 | The chorus playing kept its 12 bars and hold 1. The forecast outro went to hold 4, 16 bars |
| 60 | chorus → outro | The outro on hold 4 as forecast, its 5 players borrowed from the chorus; nobody moved |
| 68–69 | — | **Nobody out, mid-outro** (below) |
| 76 | The ending, outro → gap | All 5 players landed Docked on the outro's last bar line; `song 0 · gap · bar 1/13` |
| 76–88 | The gap | Nobody out on any bar, sounding 0 from its second bar. 18.4 s by the wall clock: 13 bars at 170 BPM, against the song's drawn 19 s |
| 89 | The next song | Song 1, two-verses, on its intro (24 bars, hold 4, cast 4); its 4 players landed Active on its first bar |
| 95 | — | Bar 7 of that intro: its 4 players Recalled, still sounding. Gate A's fast-world intro turn |

Every section began on its progression's first chord, and the chord moved on the section's hold: every 2 bars in the
opener's chorus at 96 BPM, every bar in the verse at 55, every 4 in the outro at 170 (`close`: rows 2, 4, 1, 0).

**Found: the drag up emptied the outro for two bars.** The chorus players were Recalled during the drag (measure
54), while the tempo was in the middle band: the outro was forecast at 8 bars (hold 2), so their exit was 67, inside
the 24-second lead. A Recalled robot keeps its moves (spec §1.9), so the outro growing to 16 bars on its first bar, at
170 BPM, did not reach them. They landed Docked on 68, the step cast them again (Undocking 69, Active 70), and they
turned for home on 71 with exit 75. Sounding was 0 on 69 and 70, about 3 s, mid-outro, then the same five came back
out. It is the forecast wrong by the bar line (Risks), put right with a second trip out rather than a turn-back. Spec
§5.5's "no measure inside a song has nobody out" is at a steady tempo, and this was not. Nothing changed: it goes to
his look at a tempo drag, and is backlog [98](../todo/backlog.md#98-songs-a-tempo-drag-up-can-empty-an-outro-for-two-bars)
(Crawford, 2026-12-03: he gets to it if it persists). The overlay's sounding count trails the docking by about a bar (69–70, 89), as it samples.

The task names drags across 60 and 120, the hold's edges when the plan was written; since Gate A they are 80 and
160, and the two drags crossed all four. Mine were one world; the three presets, the fast world, the company edit by
hand and the phone are his (Gate B).

### Gate B: passed (Task 41, 2026-12-03)

**Crawford, 2026-12-03:** "gate b passed, sections sound different and songs end. phone sounds good too." His listen
on the three preset worlds, Kryndara (12, 68), Vessport Null (−84, 131) and Halcyon Drift (143, −57), and one phone.
His words do not name the fast world, the tempo drag or the company edit by hand. The drag's two empty outro bars are
backlog 98.
