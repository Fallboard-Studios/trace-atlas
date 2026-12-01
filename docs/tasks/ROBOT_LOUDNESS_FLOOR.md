# Implementation Plan: A Loudness Floor for Every Robot — a hidden lift for the quiet ones, and a singer louder than the rest

Source spec: [docs/specs/ROBOT_LOUDNESS_FLOOR.md](../specs/ROBOT_LOUDNESS_FLOOR.md). Source intent:
[docs/intent/robot-loudness-floor.md](../intent/robot-loudness-floor.md). Backlog
[96](../todo/backlog.md#96-audio-robots-are-wildly-uneven-in-loudness-and-bass-robots-vanish-on-small-speakers), open
point 2.

**Status:** written 2026-11-30. **Phase 1 built 2026-11-30** on `feature/robot-loudness-floor` (Tasks 1–4, one
commit each); Checkpoint A's checks pass and its review box is Crawford's. **Phase 3 built 2026-11-30** (Tasks 9–11)
on Crawford's prompt, **ahead of Task 7, Gate A and Task 8**, on the first-cut constants (see Results, Phase 3);
Checkpoint B's checks pass, its look-and-listen is not done and its review box is his. **Phase 4 built 2026-11-30**
(Tasks 12–13) on Crawford's prompt, before his Checkpoint B review and still ahead of Task 7 and Gate A; Checkpoint
C's checks pass, its listen is not done and its review box is his. **Phase 5 built 2026-11-30 – 12-01** (Tasks
14–15) on Crawford's prompt, still ahead of Task 7 and Gate A; Checkpoint D's checks pass and its review box is his.
**Phase 6 built 2026-12-01** (Tasks 16–18) on Crawford's prompt, before his Checkpoint D review and still ahead of
Task 7 and Gate A: `?floor=off` is in, and the listening list is in Results, "Phase 6". **Gate B passed
2026-12-01** ("everything sounds good"): it moved nothing, so Task 19 is ticked with no change. **Task 7 run 2026-12-01**, last of the build tasks: the
offsets moved by +0.04 and −0.02 dB, every §5.5 probe criterion met (Results, "Task 7"). **Gate A passed 2026-12-01** ("keep them all"): it
moved nothing, so Task 8 is ticked with no change. **Phase 7 done 2026-12-01** (Tasks 20–22, docs; CLAUDE.md's
clause picked by Crawford from the wording shown); the spec has its §8, "As built". **Checkpoint Complete passed
2026-12-01**, and Crawford called Checkpoints A to D checked the same day, their listens and review boxes included
("call the checkpoints checked. i listened."). Next: Crawford's PR. **The spec is not approved in words.** Crawford asked for this plan on
2026-11-30 without answering the spec's §7.2, so the plan takes each of its six defaults as standing. "Open
Questions", at the end, names the tasks a different answer would move. The build branch is
`feature/robot-loudness-floor`, from `main` once the intent, the spec and this plan are on it (spec §6).

## Overview

Every robot's bus gets a lift worked out from one estimate of how loud its voice is: a floor lift for a quiet robot,
and a larger one for a robot singing the world's tune. The seed stops dealing the one kind of robot no lift can reach.
Twenty-two tasks in seven phases:

1. **The pure reads** (Tasks 1–4). The voice level in `src/engine/voiceLevel.ts`, the two lifts in
   `src/engine/loudnessFloor.ts`. Nothing calls them.
2. **The numbers** (Tasks 5–8). The probe prints the estimate against the render and what the lifts do, then
   **Gate A**. What he moves is pinned.
3. **The floor in the engine** (Tasks 9–11). **The live world changes at Task 9.**
4. **The singer** (Tasks 12–13). `takeTuneDip` takes the new lift; `tuneLift` is deleted.
5. **The seed rule, and the second run** (Tasks 14–15).
6. **The comparison switch, and his ear** (Tasks 16–19). `?floor=off`, then **Gate B**.
7. **Docs** (Tasks 20–22).

Two gates stop for Crawford: **Gate A** after Task 7 and **Gate B** at Task 18.

## Architecture Decisions

- **Takes spec Q1–Q6 at their defaults** (not ruled; see Status): the filter gives way in the seed rule; the rule is
  not widened to every band-pass robot at bass; the singer's lift counts Volume on both sides; a sparse robot is not
  lifted; `?floor=off` on the dev server; AUDIO_SYSTEM.md's line in CLAUDE.md names the floor, wording shown before
  its commit (Task 22).
- **Two modules, both pure.** `voiceLevel.ts` knows sound (harmonics, the biquad, the K curve, the envelope).
  `loudnessFloor.ts` knows levels (the floor, the cap, the margin). The engine and the probe both import them, so the
  probe measures the code the engine runs.
- **Names, pinned here** (the spec's were provisional): `voiceSpectrumDb(voice)`; `estimateVoiceLevel(voice,
  noteSeconds)`; `ownVoiceLevel(voice)` (1 s, plus `OWN_LEVEL_OFFSET_DB`) and `sungVoiceLevel(voice)` (2 s, plus
  `SUNG_LEVEL_OFFSET_DB`), both in the probe's units; `floorLiftDb(level)`; `singerLiftDb(singerLevel, restLevels,
  floorLift)`. Constants in `audioEngine/headroom.ts`: `LOUDNESS_FLOOR_LKFS` (−26), `LOUDNESS_LIFT_MAX_DB` (12),
  `TUNE_SINGER_MARGIN_DB` (3), `FLOOR_NOTE_SECONDS` (1), `TUNE_NOTE_SECONDS` (2), and the two offsets (first cuts
  −14.4 and −16.1, set by Task 7's run).
- **The engine reads the store's roster on the step, as `singerLifts` does today.** One function beside
  `takeTuneDip` in `processMelodyStep` refreshes the floor lifts from the step's own store read. No call is added to
  `robotOptionsActions.ts`, `aspectDeal.ts` or `sessionDiff.ts`: an edit path that writes the store is followed
  whether or not anyone remembered it.
- **A robot whose layers the store does not hold gets no lift,** as it gets no `tuneLift` today. This is also what
  keeps the engine's existing tests where they are: their fixtures hold no layers.
- **The lifts are engine module state,** one kept gain a robot id, read by `busGainTarget`. They outlive a rebuilt
  voice and go at `killAll`, as `tuneDip` does. Nothing reaches Zustand.
- **The floor's engine tests get their own file,** `src/engine/AudioEngine.floor.test.ts`, with a harness after
  `AudioEngine.tune.test.ts`'s (its store robots carry layers, a filter and an octave range). `AudioEngine.test.ts`
  is left for Crawford's re-org, as feature B left it. The singer's cases stay in `AudioEngine.tune.test.ts`, where
  the `tuneLift` cases they replace are.
- **The probe keeps `tuneLift`'s column until Task 13.** Gate A's singer table sets the new lift beside the old one,
  so the old one is still computed then. Task 13 deletes both together.
- **`deriveVoiceFields` takes the register as a required argument.** TypeScript then names every caller. The spawn
  hands in the range it just drew; the deal hands in `robot.audioAttributes.octaveRange`, the register as seeded
  under the loaded theme.
- **Spec F17 is settled, not a task.** Read in Tone's installed source on 2026-11-30: `PulseOscillator` is a triangle
  through a threshold with a default width of 0.2, so its duty is (1 + width) / 2; `Envelope`'s attack is a straight
  ramp by default, and its decay is `exponentialApproachValueAtTime`, time constant `ln(decay + 1) / ln(200)`, ending
  on a short straight ramp.
- **Ordering.** The estimate is the risk, so it and its numbers come first and Gate A reads them before the engine
  does. The seed rule depends on nothing in the engine and is placed after it only so the second run measures the
  finished fleet.

## Dependency Graph

```
Task 1 (spectrum) ── Task 2 (envelope, the two levels) ── Task 3 (floorLiftDb) ── Task 4 (singerLiftDb)
                                          │
                 Task 5 (probe tables) ── Task 6 (probe columns) ── Task 7 (the run) ── Gate A ── Task 8 (picks pinned)
                                          │
                 Task 9 (the floor on the step) ── Task 10 (follows an edit) ── Task 11 (with the dips and the fade)
                                          │
                 Task 12 (the singer's lift) ── Task 13 (tuneLift deleted)
                                          │
Task 14 (the seed rule; needs only Gate A) ── Task 15 (second run, output level, cost)
                                          │
                 Task 16 (switch parser) ── Task 17 (engine reads it) ── Task 18 (listening list = Gate B) ── Task 19
                                          │
                 Tasks 20, 21, 22 (docs)
```

## Task List

Every task names its **Proof**: **RED test** for behaviour, **Run** for a measurement written into Results, **Read**
for docs and deletions. Only a RED-test task lists a `*.test.*` file. Before each commit that touches a module tests
mock (`headroom`, `debugParams`, `tuneLift`), find the mocks (`vi.mock(` naming the module) and run those files too.

### Phase 1: The pure reads (nothing calls them)

- [x] **Task 1: `voiceLevel.ts` — the spectrum**

  **Description:** Spec §1.3, F1. `VoiceSettings` and `voiceSpectrumDb(voice)`: for the middle of each octave in the
  range, the power of every harmonic of every sounding layer, weighed by the bus biquad and the K curve, averaged
  over the octaves, in dB. The filter's cutoff, Q and type go through `busFilter.ts`'s resolvers. No caller yet.

  **Proof:** RED test — `src/engine/voiceLevel.test.ts`.

  **Acceptance criteria:**
  - [x] A sine an octave under a band-pass's centre reads far under the same sine at the centre; a sawtooth under the
        same band loses less than the sine does.
  - [x] A low-pass cutoff under the fundamental lowers the level and one far over it does not; a cutoff of 0 reads as
        open; a high-pass over the range lowers it.
  - [x] Doubling every layer's gain adds 6 dB; a muted layer adds nothing; a second sounding layer adds its power; a
        pulse width near 1 reads under one at Tone's default.
  - [x] No sounding layer, and NaN fields, give a finite low value, never NaN or `-Infinity`.
  - [x] Mutants killed: Q read as plain for a low-pass; the mean taken over the top octave only; a layer's gain
        unsquared.

  **Verification:**
  - [x] `npx vitest run src/engine/voiceLevel.test.ts` passes.
  - [x] `npm run build:types`, `npm run lint` clean.

  **Dependencies:** None.

  **Files:** `src/engine/voiceLevel.ts`, `src/engine/voiceLevel.test.ts`

  **Estimated scope:** M (one new module; the arithmetic is the work)

- [x] **Task 2: `voiceLevel.ts` — the envelope's share, and the two levels**

  **Description:** Spec §1.3, F2, F3. The envelope's mean square over a note's first `noteSeconds`;
  `estimateVoiceLevel(voice, noteSeconds)` is the spectrum plus it. `ownVoiceLevel` and `sungVoiceLevel` add their
  note length and offset. The four constants go into `audioEngine/headroom.ts`, the offsets as first cuts.

  **Proof:** RED test — `src/engine/voiceLevel.test.ts`.

  **Acceptance criteria:**
  - [x] An attack longer than the note lowers the level, and a longer note recovers it.
  - [x] A lower sustain lowers a long note, and does not move a note shorter than the attack.
  - [x] An attack of 0 and a sustain of 1 add 0 dB at any note length.
  - [x] `ownVoiceLevel` and `sungVoiceLevel` are `estimateVoiceLevel` at 1 s and 2 s plus their offsets.
  - [x] Mutant killed: the envelope's share dropped.

  **Verification:**
  - [x] `npx vitest run src/engine/voiceLevel.test.ts src/engine/audioEngine/headroom.test.ts` passes.
  - [x] `npm run build:types`, `npm run lint` clean.

  **Dependencies:** Task 1.

  **Files:** `src/engine/voiceLevel.ts`, `src/engine/voiceLevel.test.ts`, `src/engine/audioEngine/headroom.ts`

  **Estimated scope:** S

- [x] **Task 3: `loudnessFloor.ts` — `floorLiftDb`**

  **Description:** Spec §1.4. `clamp(LOUDNESS_FLOOR_LKFS − level, 0, LOUDNESS_LIFT_MAX_DB)`. The two constants join
  `headroom.ts`. `TUNE_LIFT_*` stay until Task 13.

  **Proof:** RED test — `src/engine/loudnessFloor.test.ts`.

  **Acceptance criteria:**
  - [x] 0 at the floor and over it; the difference under it; the cap past it.
  - [x] 0 for a NaN level.
  - [x] Mutant killed: the cap not applied.

  **Verification:**
  - [x] `npx vitest run src/engine/loudnessFloor.test.ts` passes.
  - [x] `npm run build:types`, `npm run lint` clean.

  **Dependencies:** Task 2 (the constants' file).

  **Files:** `src/engine/loudnessFloor.ts`, `src/engine/loudnessFloor.test.ts`, `src/engine/audioEngine/headroom.ts`

  **Estimated scope:** XS

- [x] **Task 4: `loudnessFloor.ts` — `singerLiftDb`**

  **Description:** Spec §1.5, F9. `singerLiftDb(singerLevel, restLevels, floorLift)`: the mark is the loudest of
  `restLevels`; the lift is `clamp(max(floorLift, mark + TUNE_SINGER_MARGIN_DB − singerLevel), 0, cap)`. The caller
  has already put Volume, the floor lift and the dip into the levels.

  **Proof:** RED test — `src/engine/loudnessFloor.test.ts`.

  **Acceptance criteria:**
  - [x] The floor lift when the singer is over the mark by the margin; the shortfall when it is under; the cap.
  - [x] The floor lift when `restLevels` is empty.
  - [x] A rest level 4 dB lower lowers the lift by 4 dB; the lift is never under the floor lift.
  - [x] Mutants killed: the margin's sign; the mark taken as the quietest.

  **Verification:**
  - [x] `npx vitest run src/engine/loudnessFloor.test.ts` passes.
  - [x] `npm run build:types`, `npm run lint` clean.

  **Dependencies:** Task 3.

  **Files:** `src/engine/loudnessFloor.ts`, `src/engine/loudnessFloor.test.ts`, `src/engine/audioEngine/headroom.ts`

  **Estimated scope:** XS

### Checkpoint A: the pure reads
- [x] `npm run build:types`, `npm run lint`, `npm test` clean.
- [x] Nothing in `src/` imports `voiceLevel.ts` or `loudnessFloor.ts` but their tests: no note and no bus target has
      moved.
- [x] Reviewed with Crawford before Phase 2. *(His box; ticked on his word, 2026-12-01: "call the checkpoints checked.")*

---

### Phase 2: The numbers (nothing is heard yet)

- [x] **Task 5: `robot-loudness-lib.mjs` — the estimate's tables**

  **Description:** Spec §5.3. `summarizeLoudness` reads four new fields off a row (`level.own`, `level.sung`,
  `floorLiftDb`, `singerLiftDb`) and adds three tables: `estimate` (for each programme, the reading less the Volume
  taper against the level: the offset, the error's sd, its 5th and 95th percentiles); `floor` (the share lifted, the
  median lift, the share at the cap, the tail at 6, 10, 15 and 20 LU with the lift added, each world's summed level
  before and after); `singer` (each robot as its world's one singer against the rest under the floor and the dip:
  the share as loud as every other, as three in four, as the median, with no lift, with `tuneLiftDb` and with
  `singerLiftDb`). The cap and the dip are arguments. Rows without the new fields summarise as today.

  **Proof:** RED test — `scripts/perf/robot-loudness-lib.test.mjs`, from made-up rows.

  **Acceptance criteria:**
  - [x] `estimate` reads an offset of 0 and an sd of 0 for rows whose levels equal their readings less the taper, and
        the known offset and sd for rows written to have them.
  - [x] `floor`: a made-up world with one robot 16 LU under its median and a lift of 8 moves that robot out of the
        15 LU row and leaves it in the 6 LU row; the world's sum rises by the amount the arithmetic gives.
  - [x] `singer`: a made-up world gives the three shares by hand for each of the three lifts; a robot the dip does
        not reach is not dipped.
  - [x] A saved run from before this task still summarises, the new tables null.

  **Verification:**
  - [x] `npx vitest run scripts/perf/robot-loudness-lib.test.mjs` passes.
  - [x] `npm run lint` clean.

  **Dependencies:** Task 4 (the fields' meaning).

  **Files:** `scripts/perf/robot-loudness-lib.mjs`, `scripts/perf/robot-loudness-lib.test.mjs`

  **Estimated scope:** M

- [x] **Task 6: `robot-loudness.mjs` — each robot's level and lifts**

  **Description:** The page-side code loads `engine/voiceLevel.ts` and `engine/loudnessFloor.ts` and writes the four
  fields on each row: the two levels from the robot's settings, `floorLiftDb`, and, once a world's twelve are read,
  `singerLiftDb` for each robot as that world's one singer (the rest at own level, plus floor lift, plus taper, plus
  `TUNE_DIP_DB`). The report prints Task 5's tables. `tuneLiftDb` stays.

  **Proof:** Run — `npm run perf:loudness -- --worlds 2` against the dev server: both self-checks pass, 24 rows carry
  the four fields, the three tables print. Into Results.

  **Acceptance criteria:**
  - [x] The two-world run prints the three tables and exits 0.
  - [x] A row's `floorLiftDb` is `floorLiftDb(level.own)` and its levels are the app's functions' (checked on three
        rows by hand from the JSON).
  - [x] `--summarize` over the 2026-11-30 saved run, if it is still on disk, prints as before.

  **Verification:**
  - [x] The run above, its output in Results.
  - [x] `npm run lint` clean.

  **Dependencies:** Task 5.

  **Files:** `scripts/perf/robot-loudness.mjs`

  **Estimated scope:** S

- [x] **Task 7: The run, and the two offsets** *(2026-12-01, after Phase 6; see Results, "Task 7".)*

  **Description:** `npm run perf:loudness -- --json <path>` over the 121 sim worlds (about half an hour: start it in
  the background and wait for it; nothing else heavy on the dev server meanwhile). Set `OWN_LEVEL_OFFSET_DB` and
  `SUNG_LEVEL_OFFSET_DB` so the `estimate` table's offsets read 0, re-run `--summarize`, and write the three tables
  into Results beside the spec's (§1.3, §1.4, §1.5) and §5.5's criteria. A criterion that misses is reported as a
  miss with options, never re-tuned to pass.

  **Proof:** Run — the full run's tables in Results.

  **Acceptance criteria:**
  - [x] Results holds the estimate's error for each programme, the floor's table and the singer's table, from the
        built code, each beside the spec's number.
  - [x] The two offsets are the run's, each with its date in its comment, and the `estimate` table reads within
        0.05 dB of 0 for the own melody and the tune. *(By a second full run, not `--summarize`: see Results.)*
  - [x] Each of spec §5.5's probe criteria is marked met or missed.

  **Verification:**
  - [x] `npx vitest run src/engine/voiceLevel.test.ts src/engine/audioEngine/headroom.test.ts` passes after the
        offsets move.
  - [x] `npm run build:types`, `npm run lint` clean.

  **Dependencies:** Task 6.

  **Files:** `src/engine/audioEngine/headroom.ts`, `docs/tasks/ROBOT_LOUDNESS_FLOOR.md` (Results)

  **Estimated scope:** S

### Checkpoint = Gate A: the numbers (stop)
- [x] `npm run build:types`, `npm run lint`, `npm test` clean. *(2026-12-01, after Task 7: 15,476 passed, 0 failed,
      2 skipped.)*
- [x] Crawford has read Results' three tables and kept or moved the floor, the cap, the margin and the seed rule's
      registers, or sent the estimate back. *(His box. Nothing is heard yet. Ticked on his word, 2026-12-01: "keep
      them all".)*

- [x] **Task 8: The picks, pinned** *(2026-12-01: nothing moved; see Results, "Task 8".)*

  **Description:** Whatever Gate A moved is changed in `headroom.ts` and the spec, and `--summarize` is run again
  over Task 7's file for the tables it touches. If he moved nothing, this task is ticked with that written in Results.

  **Proof:** RED test where a moved pick changes a pinned behaviour (`loudnessFloor.test.ts` reads the constants, so
  most moves need none); otherwise Read.

  **Acceptance criteria:**
  - [x] The constants are Gate A's, each moved one with his date in its comment. *(None moved; each kept one's
        comment now says so, dated.)*
  - [x] The spec's §1.4 and §1.5 say what he chose, and Results has the tables at his picks.

  **Verification:**
  - [x] `npx vitest run src/engine/loudnessFloor.test.ts src/engine/voiceLevel.test.ts` passes.
  - [x] `npm run build:types`, `npm run lint` clean.

  **Dependencies:** Gate A.

  **Files:** `src/engine/audioEngine/headroom.ts`, `docs/specs/ROBOT_LOUDNESS_FLOOR.md`,
  `docs/tasks/ROBOT_LOUDNESS_FLOOR.md`

  **Estimated scope:** XS

---

### Phase 3: The floor in the engine (the live world changes at Task 9)

- [x] **Task 9: `AudioEngine.ts` — the floor lift, taken on the step**

  **Description:** Spec §1.4, §1.7. A kept lift for each robot id (module state), a factor in `busGainTarget`. On
  every `processMelodyStep`, before `takeTuneDip`, each robot with a voice and no station fade has its lift worked
  out from the step's store read (`ownVoiceLevel` through `floorLiftDb`), and a bus whose target moved ramps to it
  from the tick's time. A robot's first lift is written as a point at the tick. A robot the roster does not hold, or
  whose layers it does not hold, gets none. `killAll` drops the lifts. Builds the new test file's harness.

  **Proof:** RED test — `src/engine/AudioEngine.floor.test.ts`.

  **Acceptance criteria:**
  - [x] After one step, a robot under the floor has a bus target of `robotBusGain(volume)` times its lift, and a
        voice rebuilt for it is built there.
  - [x] A robot at or over the floor, and one whose layers the store does not hold, get no write and keep
        `robotBusGain(volume)`.
  - [x] A Volume of 0 is a target of 0 whatever the lift; a Volume edit keeps the lift.
  - [x] After `killAll` a rebuilt voice is at `robotBusGain(volume)`.
  - [x] Every existing case in `AudioEngine.test.ts` and `AudioEngine.tune.test.ts` passes unchanged.

  **Verification:**
  - [x] `npx vitest run src/engine/AudioEngine.floor.test.ts src/engine/AudioEngine.tune.test.ts src/engine/AudioEngine.test.ts` passes.
  - [x] `npm run build:types`, `npm run lint` clean.

  **Dependencies:** Task 8.

  **Files:** `src/engine/AudioEngine.ts`, `src/engine/AudioEngine.floor.test.ts`

  **Estimated scope:** M

- [x] **Task 10: `AudioEngine.ts` — the lift follows an edit, and a quiet step costs nothing**

  **Description:** Spec §1.7, F14, F15. The engine keeps, beside each lift, what the level was read from (the layers
  and the envelope by identity, the filter's three values, the octave range's two) and works the level out again only
  when one of them has changed. A moved lift ramps over one tick from the tick's time.

  **Proof:** RED test — `src/engine/AudioEngine.floor.test.ts`.

  **Acceptance criteria:**
  - [x] A store edit of the cutoff, of a layer's gain, of the attack, and of the octave range each moves the bus
        target on the next step, by a ramp from the tick's time.
  - [x] A step with no setting changed calls the estimate for no robot and writes no bus.
  - [x] An edit of a setting the level does not read (a send, the density, the pan) calls the estimate for no robot.
  - [x] Mutant killed: the refresh skipped when only the octave range moved.

  **Verification:**
  - [x] `npx vitest run src/engine/AudioEngine.floor.test.ts` passes.
  - [x] `npm run build:types`, `npm run lint` clean.

  **Dependencies:** Task 9.

  **Files:** `src/engine/AudioEngine.ts`, `src/engine/AudioEngine.floor.test.ts`

  **Estimated scope:** S

- [x] **Task 11: `AudioEngine.ts` — the lift with the dips and the station fade**

  **Description:** Spec §1.7, F16. The floor lift multiplies a Highlight's dip and the tune's dip. When the measure's
  dip moves on the same step as a lift, the bus gets one ramp, the dip's (`TUNE_DIP_RAMP_SECONDS`). A robot with a
  station fade recorded is not written, and a cancelled fade ramps back to a target that holds the lift.

  **Proof:** RED test — `src/engine/AudioEngine.floor.test.ts`.

  **Acceptance criteria:**
  - [x] A lifted robot under a live Highlight of another robot sits at `robotBusGain × HIGHLIGHT_DIP_GAIN × lift`.
  - [x] A lifted robot with no part in the measure's cast sits at `robotBusGain × the tune's level × lift`, written by
        one ramp on the measure's first step.
  - [x] A lifted robot under a station fade gets no write on the step; `cancelStationFade` ramps it to its Volume
        times its lift.

  **Verification:**
  - [x] `npx vitest run src/engine/AudioEngine.floor.test.ts src/engine/AudioEngine.tune.test.ts src/engine/AudioEngine.test.ts` passes.
  - [x] `npm run build:types`, `npm run lint` clean.

  **Dependencies:** Task 10.

  **Files:** `src/engine/AudioEngine.ts`, `src/engine/AudioEngine.floor.test.ts`

  **Estimated scope:** S

### Checkpoint B: the floor
- [x] `npm run build:types`, `npm run lint`, `npm test`, `npm run build` clean.
- [x] In the dev server, a world plays with no console warning from the lift, and a quiet robot is heard to rise when
      its filter is closed over its notes (a look and a listen, recorded in Results, or flagged if not done).
      *(Crawford's listen; ticked on his word, 2026-12-01: "call the checkpoints checked. i listened.")*
      *(Not done in session: flagged in Results, Phase 3.)*
- [x] Reviewed with Crawford before Phase 4. *(His box; ticked on his word, 2026-12-01.)*

---

### Phase 4: The singer

- [x] **Task 12: `AudioEngine.ts` — the singer's lift**

  **Description:** Spec §1.5, F9, F10. `singerLifts` is rewritten: for each robot singing this measure, the rest's
  levels (every other robot with a voice that is not singing and has no station fade: `ownVoiceLevel`, plus its floor
  lift, plus its Volume's taper, plus the measure's dip where it is not exempt), the singer's level
  (`sungVoiceLevel` plus its taper), and `singerLiftDb`. `busGainTarget` gives a singer the larger of its two lifts,
  and its floor lift alone under a Highlight's dip. The engine stops importing `tuneLift`. The "singer lift" cases of
  `AudioEngine.tune.test.ts` are rewritten on the new rule in this commit, as a moved rule's tests are.

  **Proof:** RED test — `src/engine/AudioEngine.tune.test.ts`.

  **Acceptance criteria:**
  - [x] A quiet singer is lifted to the loudest other robot as dipped, plus the margin, on its tune bars, and is back
        at its floor lift on its own bars.
  - [x] A singer already over the mark by the margin has its floor lift only; a singer at the cap stays at the cap.
  - [x] Turning the loudest other robot's Volume down lowers the singer's lift; turning the singer's down raises it.
  - [x] A duet's second singer, a robot with no voice and a robot under a station fade are not in the rest.
  - [x] A singer a Highlight dips keeps its floor lift and loses the rest; `killAll` drops it.
  - [x] Mutants killed: the rest's dip left out; the singer's own Volume left out.

  **Verification:**
  - [x] `npx vitest run src/engine/AudioEngine.tune.test.ts src/engine/AudioEngine.floor.test.ts src/engine/AudioEngine.test.ts` passes.
  - [x] `npm run build:types`, `npm run lint` clean.

  **Dependencies:** Task 11.

  **Files:** `src/engine/AudioEngine.ts`, `src/engine/AudioEngine.tune.test.ts`

  **Estimated scope:** M

- [x] **Task 13: `tuneLift` deleted**

  **Description:** Spec §1.5 (the intent retires it). Delete `src/engine/tuneLift.ts`, its test, and
  `TUNE_LIFT_REFERENCE`, `TUNE_LIFT_MAX_DB` and `TUNE_LIFT_MAX_GAIN`. The probe stops loading it: `tuneLiftDb`, the
  old `lift` table and the singer table's middle column go, with the lib cases that read them.

  **Proof:** Read — a deletion. Nothing in `src/` or `scripts/` names `tuneLift` or `TUNE_LIFT_` afterwards (a search,
  stated in the commit), and a two-world probe run exits 0.

  **Acceptance criteria:**
  - [x] The four names are gone from the code, and the suite is green without them.
  - [x] `npm run perf:loudness -- --worlds 2` prints the estimate, floor and singer tables and exits 0.

  **Verification:**
  - [x] `npm test` passes (the full suite: a deletion's reach is wider than its files).
  - [x] `npm run build:types`, `npm run lint` clean.

  **Dependencies:** Task 12.

  **Files:** `src/engine/tuneLift.ts` and `src/engine/tuneLift.test.ts` (deleted), `src/engine/audioEngine/headroom.ts`,
  `scripts/perf/robot-loudness.mjs`, `scripts/perf/robot-loudness-lib.mjs`, `scripts/perf/robot-loudness-lib.test.mjs`

  **Estimated scope:** S

### Checkpoint C: the singer
- [x] `npm run build:types`, `npm run lint`, `npm test`, `npm run build` clean.
- [x] With `?tune=always` on the dev server the red ring's robot is heard over the rest in one world (a listen,
      recorded in Results, or flagged if not done). *(Not done in session: flagged in Results, Phase 4. Crawford's
      listen; ticked on his word, 2026-12-01.)*
- [x] Reviewed with Crawford before Phase 5. *(His box; ticked on his word, 2026-12-01.)*

---

### Phase 5: The seed rule, and the second run

- [x] **Task 14: `robotFieldDerivation.ts` — the seed rule**

  **Description:** Spec §1.6, F11–F13. `deriveVoiceFields(noiseMap, offset, bands, octaveRange)`: the layers are
  drawn first, and where the type coin lands band-pass on a robot whose every sounding layer is a sine or a triangle
  and whose register is bass, low or mid, the type is the low-pass, at the cutoff and Q it drew. Every draw keeps its
  dataId and offset. `generateAudioAttributes` hands in the range it drew; the deal's Voice case hands in
  `robot.audioAttributes.octaveRange`. The existing share cases that count band-pass robots are re-read at RED: the
  coin's share is still 0.4, the dealt share is a little under it.

  **Proof:** RED test — `src/systems/robotFieldDerivation.test.ts`.

  **Acceptance criteria:**
  - [x] A pure robot at bass, low or mid whose coin lands band-pass is a low-pass at the cutoff and Q it drew; the
        same draws at high or treble stay band-pass.
  - [x] A robot with one sawtooth layer sounding stays band-pass at bass; a muted pure layer beside a sounding
        sawtooth does not make it pure.
  - [x] Over the 121 sim worlds under Classic and under Trench, no dealt robot has all three, and every robot's
        voice equals the one drawn for a register the rule never touches, but for the filter type of the robots it
        changes.
  - [x] The roster baseline and the live deal still agree field for field (the existing parity cases pass).
  - [x] Mutants killed: mid left out; the muted layers counted; the rule applied to a low-pass accent.

  **Verification:**
  - [x] `npx vitest run src/systems/robotFieldDerivation.test.ts src/systems/spawnSystem.evenDraws.test.ts src/systems/spawnSystem.test.ts` and the deal's and the session diff's test files pass.
  - [x] `npm run build:types`, `npm run lint` clean.

  **Dependencies:** Gate A (which may move the registers). Nothing in Phases 3 or 4.

  **Files:** `src/systems/robotFieldDerivation.ts`, `src/systems/robotFieldDerivation.test.ts`,
  `src/systems/spawnSystem.ts`, `src/systems/aspectDeal.ts`, `src/systems/spawnSystem.evenDraws.test.ts`

  **Estimated scope:** M

- [x] **Task 15: The second run, the output level, and the cost**

  **Description:** Spec §5.3. The full probe again, for the fleet the rule leaves; `npm run perf:level` on the
  roadmap-54 worlds with the floor on; and one throwaway script timing `ownVoiceLevel` for a bass robot of three
  sawtooth layers, 10,000 calls. All three into Results beside Task 7's and §5.5's criteria. A miss is reported, not
  re-tuned.

  **Proof:** Run — the three results in Results.

  **Acceptance criteria:**
  - [x] Results holds the floor's and the singer's tables after the rule, beside Task 7's. *(Beside the spec's
        numbers: Task 7's run has not been made. See Results, Phase 5.)*
  - [x] Results holds `perf:level`'s master peak for each world, each under full scale or reported as a miss. *(H1
        and H2 without their robot Volumes pushed: the probe's push is broken. See Results.)*
  - [x] Results holds the time of one estimate, and what twelve at once would cost a step.

  **Verification:**
  - [x] The three runs above.
  - [x] No file under `src/` changes in this task.

  **Dependencies:** Tasks 13 and 14.

  **Files:** `docs/tasks/ROBOT_LOUDNESS_FLOOR.md` (Results)

  **Estimated scope:** S

### Checkpoint D: the fleet as it will ship
- [x] `npm run build:types`, `npm run lint`, `npm test`, `npm run build` clean. *(At 073492f3; Task 15 changes no
      source.)*
- [x] Each of spec §5.5's probe criteria is marked met or missed in Results, with the number.
- [x] Reviewed with Crawford before Phase 6. *(His box; ticked on his word, 2026-12-01.)*

---

### Phase 6: The comparison switch, and his ear

- [x] **Task 16: `debugParams.ts` — `?floor=off`**

  **Description:** Spec Q5. `parseFloorParam(raw)` and `isFloorOff()`, read only on the dev server (`DEV_TUNING`),
  after `?tune=`'s shape. Never stored, saved or linked.

  **Proof:** RED test — `src/utils/debugParams.test.ts`.

  **Acceptance criteria:**
  - [x] `?floor=off` (any case) reads as off on the dev server; absent, bare, and any other value read as on.
  - [x] Outside the dev server `?floor=off` reads as on.

  **Verification:**
  - [x] `npx vitest run src/utils/debugParams.test.ts` passes.
  - [x] `npm run build:types`, `npm run lint` clean.

  **Dependencies:** None.

  **Files:** `src/utils/debugParams.ts`, `src/utils/debugParams.test.ts`

  **Estimated scope:** XS

- [x] **Task 17: `AudioEngine.ts` — the engine reads the switch**

  **Description:** With the switch off, every floor lift and every singer's lift is 0 dB: the world sounds as it did
  before Task 9, the dips included.

  **Proof:** RED test — `src/engine/AudioEngine.floor.test.ts`.

  **Acceptance criteria:**
  - [x] With `isFloorOff()` true, a robot under the floor and a quiet singer both sit at their Volume times the
        measure's dip, and no estimate is called.
  - [x] With it false, Tasks 9 and 12's cases hold.

  **Verification:**
  - [x] `npx vitest run src/engine/AudioEngine.floor.test.ts src/engine/AudioEngine.tune.test.ts` passes.
  - [x] `npm run build:types`, `npm run lint` clean.

  **Dependencies:** Tasks 12 and 16.

  **Files:** `src/engine/AudioEngine.ts`, `src/engine/AudioEngine.floor.test.ts`

  **Estimated scope:** XS

- [x] **Task 18: The listening list = Gate B (stop)**

  **Description:** Spec §5.4. From Task 15's saved run, pick three worlds: one with a band-pass robot lifted to the
  cap, one with a low-pass robot the floor lifts, one the floor leaves alone. Write into Results, for each, its link
  with and without `?floor=off`, which robot to listen for and what its lift is, and the same with `?tune=always`.
  Then his four questions: is there a robot he has to hunt for; is the tune always clear; does a lifted robot sound
  like itself; does the lift breathe when he drags a filter or a layer gain.

  **Proof:** Read — the list in Results; then his ear, on desktop. A phone is not part of this gate.

  **Acceptance criteria:**
  - [x] Results names three worlds, each with its two links, its robot and its lift, checked to load on the dev
        server.
  - [x] Crawford's answers to the four questions are in Results. *(His.)*

  **Verification:**
  - [x] Each link opened once on the dev server; the named robot is in the roster.

  **Dependencies:** Tasks 15 and 17.

  **Files:** `docs/tasks/ROBOT_LOUDNESS_FLOOR.md` (Results)

  **Estimated scope:** XS

### Checkpoint = Gate B: his ear (stop)
- [x] Crawford has listened on desktop and answered. *(His box; ticked on his word, 2026-12-01: "everything sounds
      good.")*

- [x] **Task 19: What Gate B moved** *(2026-12-01: nothing moved; see Results, Phase 6.)*

  **Description:** Whatever he moved (the floor, the cap, the margin, the ramp, a rule) is changed, with its tests
  where it changes behaviour, and `--summarize` is run again for the tables a moved constant touches. If he moved
  nothing, this task is ticked with that written in Results.

  **Proof:** RED test for a moved behaviour; Read for a moved constant the tests read by name.

  **Acceptance criteria:**
  - [ ] Each thing he moved is in the code with his date in its comment, and in the spec.
  - [ ] Results has the tables at his picks.

  **Verification:**
  - [ ] The focused tests of each file touched, then `npm test`.
  - [ ] `npm run build:types`, `npm run lint` clean.

  **Dependencies:** Gate B.

  **Files:** as he moves them

  **Estimated scope:** XS to S

---

### Phase 7: Docs

- [x] **Task 20: `AUDIO_SYSTEM.md` and `MELODY_SYSTEM.md` — the lifts**

  **Description:** AUDIO_SYSTEM.md's Note Resolution Pipeline step 3 and its Headroom section: `busGainTarget`'s
  factors as shipped, the floor lift, the singer's lift, where each is taken and how it ramps, what the level reads
  and does not; the `tuneLift` paragraph replaced. MELODY_SYSTEM.md's "How it sounds" line. Every name checked against
  the shipped source, not this plan.

  **Proof:** Read — human review. No test file.

  **Acceptance criteria:**
  - [x] Both docs describe the shipped behaviour, and neither names `tuneLift` or a `TUNE_LIFT_` constant.
  - [x] Every function, constant and number named is spot-checked against the source.

  **Verification:**
  - [x] The spot-check, stated in the commit. `npm run lint` clean.

  **Dependencies:** Task 19.

  **Files:** `docs/AUDIO_SYSTEM.md`, `docs/MELODY_SYSTEM.md`

  **Estimated scope:** S (docs only)

- [x] **Task 21: `PERFORMANCE.md`, `PROCEDURAL_GENERATION.md`, `COMPANIES.md` — the probe and the seed**

  **Description:** PERFORMANCE.md's "Robot loudness" section: the new columns and tables, what is added by
  arithmetic, and a dated run (Task 15's, and Task 19's if it differs). PROCEDURAL_GENERATION.md's accent-filter line
  (it names `ACCENT_BANDPASS_SHARE`): the seed rule. COMPANIES.md's two mentions of `deriveVoiceFields`: its new
  argument, if either describes its inputs.

  **Proof:** Read — human review. No test file.

  **Acceptance criteria:**
  - [x] PERFORMANCE.md's flags, tables and run match the shipped probe and Results.
  - [x] The seed rule is written where the accent filter's draw is.

  **Verification:**
  - [x] The spot-check, stated in the commit. `npm run lint` clean.

  **Dependencies:** Task 19.

  **Files:** `docs/PERFORMANCE.md`, `docs/PROCEDURAL_GENERATION.md`, `docs/COMPANIES.md`

  **Estimated scope:** S (docs only)

- [x] **Task 22: The backlog, the spec's "As built", and CLAUDE.md's line**

  **Description:** Backlog 96: open point 2 answered, with the run's numbers and what is still open (point 3, and the
  band-pass robots at bass the rule does not cover). The spec gains §8 "As built": the constants as shipped, what
  each gate moved, §5.5 criterion by criterion, where the build left the spec. CLAUDE.md's AUDIO_SYSTEM.md reference
  line gains one clause naming the loudness floor: **the wording is shown to Crawford before its commit** (Q6).

  **Proof:** Read — human review. No test file.

  **Acceptance criteria:**
  - [x] Backlog 96 says what shipped and what is open; no doc carries a "keep the existing sound" clause.
  - [x] The spec's §8 gives each §5.5 criterion as met or missed, with its number.
  - [x] CLAUDE.md's clause is his wording, or the line is left alone on his word.

  **Verification:**
  - [x] Links and anchors checked. `npm run lint` clean.

  **Dependencies:** Tasks 20 and 21.

  **Files:** `docs/todo/backlog.md`, `docs/specs/ROBOT_LOUDNESS_FLOOR.md`, `CLAUDE.md`

  **Estimated scope:** S (docs only)

### Checkpoint: Complete
- [x] `npm run build:types`, `npm run lint`, `npm test`, `npm run build` all clean. *(2026-12-01, at 8240db41.)*
- [x] Every acceptance criterion above is met, or its miss is written in Results with what was decided. *(Task 19's
      four boxes stay empty: Gate B moved nothing, so there was nothing to change or test; Results, "Phase 6".)*
- [x] Docs name only what the source has. *(Each docs task's commit lists its spot-check.)*
- [x] Any listen or look not done in session is flagged here, never silently skipped. *(Not done in session:
      Checkpoint B's dev-server look for console warnings and its listen; Checkpoint C's `?tune=always` listen; a
      phone; a theme other than Classic in the probe. Crawford listened, and on 2026-12-01 called Checkpoints A to D
      checked, their listens and review boxes included: "call the checkpoints checked. i listened." Still not done:
      a phone, and a theme other than Classic in the probe.)*
- [x] Ready for Crawford's PR.

## Risks and Mitigations

| Risk | Impact | Mitigation |
|---|---|---|
| The built estimate does not reproduce the spec's numbers, which came from throwaway scripts over a saved run. | High | Gate A reads the built probe's tables before the engine uses the estimate (Task 7). A missed criterion stops with options; it is not re-tuned. |
| The step's refresh moves bus targets under existing engine tests. | High | A robot whose layers the store does not hold gets no lift, and the fixtures hold none. Task 9 runs `AudioEngine.test.ts` and `AudioEngine.tune.test.ts` whole and requires them unchanged. |
| A new required argument on `deriveVoiceFields` and a changed band-pass share break pinned share cases, or the baseline and the live deal drift apart. | Medium | TypeScript names every caller. Task 14 re-reads the share cases at RED and runs the deal's and the session diff's parity files. |
| Two ramps land on one bus in one step (the lift's and the dip's). | Medium | Task 11's criterion: one ramp a bus a step, the dip's when both move. |
| The estimate costs too much on a swell's ticks, when a swelling robot's level is worked out every sixteenth. | Medium | The level is recomputed only on a change (Task 10). Task 15 times one call and reports what twelve cost a step. |
| A lifted robot drives its sends and the chain harder. | Medium | The loudest world's summed level did not move in the spec's arithmetic; Task 15 runs `perf:level` and reports the master's peak. |
| The half-hour probe run reads a dev server on the wrong branch, or one busy with another run. | Low | Task 7 names the branch in Results and runs nothing else against the server. Every run self-checks before it reads. |
| A saved world's robot changes filter type, because the seed it is diffed against changed. | Low | The rule moves 12 of 1,452 robots under Classic. Known, and not guarded: pre-v1. |

## Open Questions

1. **Q1, which side gives way in the seed rule.** **Taken at its default** (the filter). If Crawford rules for the
   register, Task 14 is re-planned: the register pick is redrawn over high and treble, Trench needs a second rule,
   and a Voice deal must also write the octave range, the melody and the seeded Volume.
2. **Q2, widen the rule to every band-pass robot at bass.** **Taken at its default** (no). A yes changes Task 14's
   rule and its counts, nothing else.
3. **Q3, the singer's lift counts Volume.** **Taken at its default** (yes). A no changes what Task 12 hands
   `singerLiftDb`, and Gate A's singer table is read again without the tapers.
4. **Q4, a sparse robot is not lifted.** **Taken at its default.** A yes adds a term to Task 2 and re-opens Gate A.
5. **Q5, `?floor=off`.** **Taken at its default** (yes, dev only). A no drops Tasks 16 and 17, and Gate B loses its
   comparison.
6. **Q6, CLAUDE.md's line.** **Answered at Task 22** (Crawford, 2026-12-01): one clause, picked from the wording
   shown to him before the commit (spec §8).
7. **Does the first lift need to be a point at the tick** (Task 9), or may it ramp like every later one? **Settled at
   Task 9: a point**, unless the measure's dip ramps the same bus on that step (Task 11). See Results, Phase 3.

## Results

The spec's §1.3, §1.4 and §1.5 hold the 2026-11-30 arithmetic that Task 7 is read against.

### Phase 1 (2026-11-30): the pure reads

Four commits on `feature/robot-loudness-floor`: 8692f77f (Task 1), 28d46acc (Task 2), 1b166d2b (Task 3), 1ef21f4a
(Task 4). `voiceLevel.test.ts` 30 cases, `loudnessFloor.test.ts` 12. Mutants, each distinct and every one killed: 13
on Task 1 (one survivor, the muted-layer filter, killed after a new case), 15 on Task 2 (two survivors, the NaN
sustain and the note-length guard, killed after new cases; Task 2's commit message says 17, a miscount), 4 on Task 3,
7 on Task 4. Checkpoint A: `npm run build:types` clean, `npm run lint` 0 errors (the 4 warnings are
in files this branch does not touch), `npm test` 15,403 passed, 0 failed, 2 skipped.

What the build settled that the spec and the plan did not say:

- **The spectrum is the throwaway script's "power, all octaves" variant**, ported: the same biquad (the cutoff held
  to 10 Hz – Nyquist, a band-pass Q to at least 0.0001), the same K coefficients, C4 at 261.6256 Hz (the spec's
  text rounds it to 261.63). So the offsets' first cuts still apply to it.
- **The envelope follows Tone exactly, its closing straight ramp included** (the last tenth of the decay). Checked in
  `Envelope.triggerAttack`: Tone decays only for `decay && sustain < 1`, so a decay of 0, or a NaN sustain, holds the
  peak. The estimate does the same. A NaN or negative attack or decay reads as 0.
- **A note length that is not a positive finite number reads the spectrum alone** (no envelope share). Only the
  constants are ever passed; this pins what an odd caller gets.
- **Nothing to sound reads −120 dB**, never `-Infinity` or NaN; a NaN layer gain is a muted layer.
- **`singerLiftDb` with silent or NaN levels:** a rest level of `-Infinity` (a Volume of 0) sets no mark, a NaN one is
  skipped, a silent singer is lifted to the cap (a multiplier on zero, so still silence), a NaN singer gets its floor
  lift, and a NaN or negative floor lift reads as 0.
- **One case of mine was wrong at GREEN** (Task 2): it expected a 2 s note to read louder than a 1 s note at a
  sustain of 0.5, which decays further over 2 s. The case was removed; the code did not change.

### Phase 2 (2026-11-30): the numbers

**Task 5** (96d172c5). `summarizeLoudness(rows, { capDb, dipDb, trimDb })`; 20 new cases, 50 in the file. 24 mutants,
all killed after one more case (the tail read against the world's median before the lifts survived the first pass).
What the build settled: the held note is read against the sung level (2 s, as spec §1.3's table has it); the
estimate's 5th and 95th percentiles are of the error about its mean, so they read the same before and after Task 7
moves the offsets; the floor's median lift is over the robots lifted, its share at the cap over them all; the tail
"with the floor" takes each world's median with the lifts added; a singer whose world has nobody else read is left out.

**Task 6.** The page side imports `engine/voiceLevel.ts` and `engine/loudnessFloor.ts`; `context()` hands the summary
the cap, the dip and the trim from `headroom.ts` (saved in the JSON, so `--summarize` reads them back).
`npm run perf:loudness -- --worlds 2` on the dev server (this branch, 96d172c5 plus the change): both self-checks pass
(−3.01 LKFS, 220 Hz), 24 of 24 robots read, the three tables print, exit 0. Two worlds only, so these are not Gate A's
numbers: offsets +0.40 (held), +0.68 (own), +1.93 (tune); error sd 2.69, 5.90, 3.54; 50 % lifted at a median 4.3 dB;
the singer as loud as every other 8.3 % with no lift, 25.0 % with `tuneLift`, 54.2 % with `singerLiftDb`.
Three rows checked by hand (rows 0, 5 and 17 of the JSON, a scratch `vite-node` script calling the app's functions on
each row's saved settings): `level.own`, `level.sung`, `floorLiftDb` = `floorLiftDb(level.own)`, and `singerLiftDb`
all match to the hundredth. `--summarize` over the 2026-11-30 saved run prints as before, with one line saying its
rows carry no voice levels.

**Noticed, not touched:** the engine hands every layer the first layer's pulse width (`reserveVoice` and the live
patch read `layers[0].pulseWidth`), and so does the probe's render; `voiceLevel.ts` reads each layer's own. The two
differ only for a pulse layer whose own width is not the first layer's. Task 7 counts the seeded robots it touches.

### Phase 3 (2026-11-30): the floor in the engine

**Built out of the plan's order.** Crawford's prompt for this session asked for Phase 3. Task 7 (the full run and the
two offsets), Gate A and Task 8 have not happened, so the engine reads the first-cut constants: `OWN_LEVEL_OFFSET_DB`
−14.4, `LOUDNESS_FLOOR_LKFS` −26, `LOUDNESS_LIFT_MAX_DB` 12. The engine's tests read every constant by name, so a
pick Gate A moves changes what is heard and no test. **From Task 9 on, the live world on this branch lifts quiet
robots by those first cuts**, before anyone has read the built estimate's numbers.

Three commits: 2427016b (Task 9), fd735f0b (Task 10), ac73f6c0 (Task 11). `AudioEngine.floor.test.ts` 33 cases.
Mutants, each distinct and every one killed: 10 on Task 9 (two survivors: a redundant `kept === lift` check,
deleted; a gainless layer read as muted, killed after a new case), 12 on Task 10 (one survivor, `===` for
`Object.is`, killed after a NaN case), 6 on Task 11. Checkpoint B: `npm run build:types` clean, `npm run lint` 0
errors (the same 4 warnings), `npm test` 15,456 passed, 0 failed, 2 skipped, `npm run build` clean.

What the build settled that the spec and the plan did not say:

- **Q7: a robot's first lift is a point at the tick** (`setValueAtTime`), so a lifted robot's first note on that tick
  starts lifted; every later move ramps over one tick (`writeBusGain`, `VOLUME_RAMP_SECONDS` with no tick length).
  When the measure's dip ramps the same bus on that step, the dip's ramp carries the first lift too.
- **A step with no melody registered takes no lift and reads nothing**, as `stepNotes` does. The plan did not say
  so; without it, `AudioEngine.test.ts`'s "reads nothing for the dip while the dial is at 0" case (a step with voices
  and no melody reads the store 0 times) failed.
- **The plan's risk table was wrong about the fixtures.** It said the engine tests' store robots hold no layers. The
  tune file's six "singer lift" cases do (`voiced`). They pass unchanged only because the tune harness registers no
  melody, so the floor never runs there. Task 12 rewrites those cases; a harness that registers melodies will see
  the floor.
- **One write a bus a step** is done by order, not by a second pass: `takeFloorLifts` takes the lifts first and
  hands back the moved ones, `takeTuneDip` (whose before and after both include the new lifts) hands back the buses
  it ramped, and `writeFloorLifts` writes the rest.
- **The level reads `robot.octaveRange`**, the stored register (as the probe does), not the journey's live range,
  and a layer with no gain as gain 1 (as `reserveVoice` sounds it; `voiceLevel.ts` alone reads it as muted).
- **What a level reads is compared by identity** (`Object.is`, so a stored NaN does not recompute every step): the
  layers array, the envelope object, the cutoff, Q, type, and the octave range's two ends.
- **One case of mine was wrong at RED** (Task 11): a quiet singer whose point it expected was also moved by
  `tuneLift` on that step, so the dip's ramp rightly carried it. The case now gives its singers a gain sum over
  `TUNE_LIFT_REFERENCE` through a band-pass. It leans on `tuneLift`, so Task 12 reads it again.
- **One full-suite failure, once:** after Task 9, `aspectDeal.widened.test.ts`'s "tuneAmount: a theme band moves the
  dial" failed on `halfMoves`' own output (before the engine), passed alone, and passed in Checkpoint B's full run.
  Not chased.

**Not done in session (Checkpoint B's second box):** no dev-server look for console warnings and no listen. The
engine changed under any open dev page, so a hard reload (Ctrl+Shift+R) comes before a listen.

### Phase 4 (2026-11-30): the singer

**Built before Checkpoint B's review** (his box, unticked) and, like Phase 3, ahead of Task 7 and Gate A, on
Crawford's prompt for this session. The singer's lift reads the first-cut constants too: `SUNG_LEVEL_OFFSET_DB`
−16.1, `TUNE_SINGER_MARGIN_DB` 3, the cap 12. **From Task 12 on, the live world on this branch lifts a singer by the
new rule**, before anyone has read the built estimate's numbers.

Two commits: 47ee9855 (Task 12), and Task 13's. The tune file's singer-lift describe is 15 cases (it was 7). Task 12's
mutants: 13 distinct, 12 killed (two after a new case each: the rest's floor lift left out, and the clear level read
as the plain dip), one equivalent (the singer's floor lift handed to `singerLiftDb` as 0: `busGainTarget` takes the
larger of it and the same step's kept floor lift, so nothing moves). Task 12's commit message miscounts them (says 15
and 14). Task 13: a search of `src/` and `scripts/` finds no `tuneLift`, `TUNE_LIFT_` or `tuneLifted`; the lib's
`lift` summary and `levels.tuneLifted` went with the singer table's middle column, and with them four lib cases
(50 to 46) and the lines of four others that read them. Checkpoint C: `npm run build:types` clean, `npm run lint` 0 errors (the same 4 warnings),
`npm test` 15,454 passed, 0 failed, 2 skipped, `npm run build` clean. `npm run perf:loudness -- --worlds 2` (this
branch, Task 13's tree, the dev server already running): both self-checks pass, 24 of 24 robots read, the three
tables print, exit 0; its numbers are Phase 2's two-world run's (offsets +0.40, +0.68, +1.93; the singer as loud as
every other 8.3 % with no lift, 54.2 % with `singerLiftDb`), as they should be: the probe works the lifts out from
the same functions and renders without them.

What the build settled that the spec and the plan did not say:

- **The rest's Volume and the singer's are the voices' own** (`masterVolume` on the engine's entry, as
  `busGainTarget` reads it), not the store's. A Volume edit reaches the singer's lift at the next bar line.
- **A singer with no voice gets no lift.** A cast singer always has one (`canSing` asks `mayRobotTrigger`, which
  needs a voice), so this only says what an odd caller gets; the first draft's fallback to the stored Volume was dead
  code and was dropped.
- **A part that is exempt from the dip but not singing** (a duet's second part on its rest bar, a lead on its own
  bar) is in the rest, undipped, as spec §1.5 reads.
- **The rest's floor lift is worked out again in `singerLifts`** from the store, not read from the kept floor lifts,
  so the tune harness (which registers no melody, so takes no floor lift) still sees it. It costs one estimate a rest
  robot on a measure whose dip is taken with a singer; Task 15 times the estimate.
- **The Highlight case reads the floor lift as kept**: the tune file's new describe registers a melody for each robot,
  so the floor's own lift is taken on the step there, as in the app.

**Not done in session (Checkpoint C's second box):** no listen with `?tune=always`. The engine changed under any open
dev page, so a hard reload comes before it.

### Phase 5 (2026-11-30): the seed rule, and the second run

**Built before Checkpoint C's review** (his box, unticked) and still ahead of Task 7 and Gate A, on Crawford's prompt
for this session. Task 14 depends on Gate A only through the registers, which Gate A has not moved: it uses the
spec's bass, low and mid.

**Task 14.** `deriveVoiceFields(noiseMap, offset, bands, octaveRange)`. The seed rule's describe in
`robotFieldDerivation.test.ts` is 8 cases; `spawnSystem.evenDraws.test.ts` gains 6 (the grid under Classic and under
Trench, every Voice aspect through `applyDealToBaselines` over the Classic grid, and the dealt share). 16 mutants,
every one killed after one change and one new case: "the rule widened to every accent" survived as an equivalent (the
rule can only turn low-pass into low-pass), so the redundant `coinType === 'bandpass'` check was deleted; "the
register's top ignored" survived, killed by a new case (a range that is none of the five registers, `[1, 7]` or
`[3, 4]`, keeps the coin). Verification files 803 passed; `npm run build:types` clean; `npm run lint` 0 errors (the
same 4 warnings); the full suite 15,468 passed, 0 failed, 2 skipped.

Over the 121 sim worlds (a scratch `vite-node` count): **Classic** 90 coins land band-pass, the rule moves 12 (spec
§1.6's 12 of 1,452), 78 are dealt. **Trench** 90 coins land band-pass and the rule moves all 90: every Trench robot is
a sine or a triangle at bass or low, so **Trench now deals no band-pass robot at all.** The spec foresaw it (§1.6,
reason 1); it is said here because it is a theme losing a filter type outright, his to keep or rule on.

What the build settled that the spec and the plan did not say:

- **The rule reads the register by its range:** one of `OCTAVE_REGISTERS`' bass, low or mid, both ends. A range that
  is none of the five (only a hand edit makes one, and the deal never reads a hand edit) keeps the coin.
- **`undefined` is a register not known, and keeps the coin.** The deal hands in `robot.audioAttributes.octaveRange`,
  which is optional in the type; the seeded register is always set there, and a hand edit writes the top-level
  `octaveRange`, never this one, so the deal reads what the spawn read.
- **A voice with no layer sounding is not pure**, so it keeps the coin. No Classic robot is one (layer 0 always
  sounds); a theme whose layer gain reaches 0 could deal one.
- **One existing case moved with the rule:** `spawnSystem.test.ts`'s "noise −1, every draw at its min" robot is a sine
  at bass whose coin lands band-pass, so it is now the rule's low-pass; the case says so and checks the register and
  the sounding layer that make it so. The other existing callers hand in `undefined` where only the waveform or the
  accent band is read, and the robot's own register where a dealt voice is compared.
- **The dealt band-pass share** over 24,000 Classic robots reads between 0.33 and 0.38 of the accents (the coin's 0.4
  is still pinned at `high`, where the rule never moves it).

**Task 15.** Three runs on `feature/robot-loudness-floor` at 073492f3 (Task 14's commit), one at a time, orphaned
probe Chrome 0 before and after. **Task 7's run has never been made**, so there is no Task 7 column to set these
beside: each number below stands beside the spec's (its 2026-11-30 arithmetic over the saved pre-floor census) and
§5.5's criterion. The engine reads the first-cut constants throughout (Phase 3's note).

*The probe after the seed rule* (`npm run perf:loudness -- --json …`, dev server, all 121 worlds at 70 BPM, 2,323 s;
self-checks −3.01 LKFS and 220 Hz; 1,452 of 1,452 robots read in every programme; 78 band-pass robots, the rule's 12
gone):

| Read | This run | Spec (pre-rule census) | §5.5 criterion | |
|---|---|---|---|---|
| Estimate error sd, own melody | 4.29 LU (offset +0.04) | 4.3 | ≤ 4.5 | met |
| Estimate error sd, the tune | 2.31 LU (offset −0.02) | 2.3 | ≤ 2.5 | met |
| Estimate error sd, a held note | 2.30 LU (offset −1.77) | — | — | |
| Lifted / median lift / at the cap | 27.4 % / 3.8 dB / 2.6 % | — | — | |
| Under the world's median by 10 LU, with the floor | 4.2 % (8.1 % as seeded) | 4.6 % (8.6 %) | ≤ 5 % | met |
| … by 15 LU | 1.4 % (3.7 %) | 1.7 % (4.1 %) | ≤ 2 % | met |
| … by 20 LU | 0.3 % (1.2 %) | 0.3 % (1.5 %) | ≤ 0.5 % | met |
| … by 6 LU | 12.7 % (16.0 %) | — | — | |
| A singer as loud as three in four, as dipped | 89.4 % (45.4 % no lift) | — | ≥ 85 % | met |
| A singer as loud as every other | 65.5 % (20.5 % no lift) | — | ≥ 60 % | met |
| Singer: median lift / at the cap | 6.7 dB / 21.4 % | — | — | |
| The loudest world's summed level | −11.0 → −11.0 dB | did not move | rises ≤ 0.5 dB | met |

Two things to read at Gate A. **The first-cut offsets already read within 0.05 of 0** for the own melody (+0.04) and
the tune (−0.02) on this fleet, Task 7's own criterion, though Task 7 is to set them on the fleet before the rule.
**One world's summed level rose 5.64 dB** with the floor (the median world 0.4, the p90 world 0.3, the loudest 0): a
quiet world whose quiet robots were lifted. The criterion reads the loudest world only, so it is met; the jump is
said here because it is the largest change any one world hears.

*The output level, the floor on* (`npm run perf:level`, the seven roadmap-54 links, a production build of 073492f3
served by `vite preview` on :4173, headless Chrome, 8 s warm-up, 120 s, 239 readings each; D1–D3 in one call, D4–D5
in the next, H1–H2 in a third). Every `fin` ok:

| Run | `out` peak max | `out` peak mean | `out` RMS mean | `out` ≥ 0 dBFS | `pre` peak max | `pre` peak mean |
|---|---|---|---|---|---|---|
| D1 `56c2t2t8` | −7.3 | −17.0 | −28.4 | 0 of 239 | −8.2 | −22.4 |
| D2 `charlie` | −12.1 | −16.9 | −27.4 | 0 of 239 | −10.1 | −20.8 |
| D3 `alpha` | −3.8 | −8.2 | −18.4 | 0 of 239 | −1.6 | −9.1 |
| D4 `delta` | −8.7 | −14.8 | −25.1 | 0 of 239, 2 silent | −5.1 | −16.2 |
| D5 `bravo` | −8.3 | −16.7 | −26.3 | 0 of 239 | −6.6 | −21.7 |
| H1 `56c2t2t8`, the link's push only | −6.4 | −14.6 | −24.8 | 0 of 239 | −5.1 | −17.2 |
| H2 `bravo`, the link's push only | −7.3 | −13.3 | −22.3 | 0 of 239 | −4.1 | −14.0 |

**The master stays under full scale on all seven: met.** Two limits on what that proves. (1) **H1 and H2 ran without
their robot Volumes at 100 %.** `--robot-volume-full` stopped with "The All Probes form's "Volume" slider never
appeared": the probe's click path (Probes → All Probes → Levels → Volume, `scripts/perf/output-level.mjs`'s `LABEL_*`
and its `.company-screen` query) no longer finds the slider, likely since Levels gained its Mix and Sends sub-tabs
(roadmap 91). Not fixed here (no tangent on this branch); a follow-up for the probe. (2) **Every world reads far
quieter than at roadmap 54's gate** (D1's `out` peak max −7.3 against −1.8 to −2.3 then, H1's `pre` −5.1 against
+11.1), from whatever has changed in the mix since 2026-10-23, so these worlds no longer press on the ceiling. What
the floor adds to the master is not isolated by this run: that needs a same-session A/B with the floor off, which is
`?floor=off` (Tasks 16–17), not built yet.

*The estimate's cost* (a throwaway `vite-node` script, not committed: `ownVoiceLevel` for a bass robot of three
sawtooth layers, a low-pass at 1.2 kHz, 2,000 calls of warm-up then five runs of 10,000, on this desktop under Node):
**32.1 µs a call** (median of the five; 31.6 to 32.3), so **0.39 ms for twelve at once**. A sixteenth at 100 BPM is
150 ms. The step only works a level out again when a setting it reads has changed (Task 10), and the singer's rest
on a measure whose dip is taken with a singer (Phase 4's note). A phone was not timed.

### Phase 6 (2026-12-01): the comparison switch, and the listening list

**Built before Checkpoint D's review** (his box, unticked) and still ahead of Task 7 and Gate A, on Crawford's prompt
for this session. The engine still reads the first-cut constants (Phase 3's note).

**Task 16** (bc26326b). `parseFloorParam(raw)` is true (the floor off) for `off` alone, in any case;
`readFloorOff(search, dev)` is the pure boot read with the dev flag handed in, as `readTuneSwitch` is; `isFloorOff()`
reads it once at boot under `DEV_TUNING`. 5 new cases, 29 in `debugParams.test.ts`. 9 mutants, all killed.

**Task 17** (60fb9edf). Under `isFloorOff()`, `takeFloorLifts` takes nothing and `singerLifts` lifts nobody, so no
level is worked out and every bus sits at its Volume times the Highlight's and the measure's dips, as before Task 9.
3 new cases, 36 in `AudioEngine.floor.test.ts`: off, a quiet fleet's singer at its Volume and a dipped robot at its
Volume times the dip, with no `ownVoiceLevel` or `sungVoiceLevel` call; on, the same fleet lifted; off, a buried robot
unlifted through an edit and under a Highlight. 4 mutants (each guard removed, each inverted), all killed. The floor
and tune files 87 passed; the four files that mock `debugParams` 386 passed; `npm test` 15,476 passed, 0 failed, 2
skipped; `npm run build:types` clean; `npm run lint` 0 errors (the same 4 warnings).

What the build settled that the spec and the plan did not say:

- **`?floor=off` reads `off` alone.** `0`, `false`, `no` and a bare `?floor` leave the floor on (`?notes=` reads `0`
  and `false` as off too; the plan's criterion says "any other value read as on", so this one does not).
- **The switch is read once, at boot,** so a page opened without it and then edited to add it does nothing until a
  reload, and no kept lift ever needs clearing.
- **One case of mine was wrong at GREEN** (Task 17): it read a bus after `builtAt` had rebuilt that robot's voice, so
  it read the disposed bus, and its "no write" check was empty. The case now reads the bus before rebuilding. The
  code did not change.

**Task 18: the listening list.** Three worlds from Task 15's saved run (`loudness-t15.json`), each the nearest to 0:0
of its kind. Every link below was opened once on a fresh dev server of this branch at 60fb9edf (headless, a scratch
CDP script, not committed): each loaded its twelve robots, and every robot's name, filter type, Volume and floor lift
matched the saved run's row; `isFloorOff()` read true on each `&floor=off` link and false on the others, and
`isTuneAlways()` and the lead read as written. The name "Kryndara" sets the tempo (96 BPM as loaded, 2.50 s a
measure; the run rendered at 70) and the seeded dial; the robots come from the coordinates alone. The lifts are the app's own (`ownVoiceLevel`,
`floorLiftDb`) on the loaded robots; a singer's lift is the run's, worked out with the other eleven all sounding
under the dip, so live it can differ when some are docked.

**How to listen.**

1. `npm run dev` on this branch (60fb9edf or later), then open a link under the dev server's address, for example
   `http://localhost:5173/trace-atlas/?seed=Kryndara&x=-40&y=0`.
2. **Hard-reload first** (Ctrl+Shift+R). This branch edited the engine; a page left open across an edit has its audio
   graph split.
3. Power on. Each world has a plain link and the same with `&floor=off`: the A/B. `&floor=off` turns off both the
   floor lift and the singer's lift; the dips stay.
4. `&tune=always&lead=<n>` makes every span carry the tune from measure 0 with robot n first in the order of singers.
   The red ring marks who is singing: a lead that is docked at the start cannot sing until it is out, and the next in
   the order sings instead.
5. Hard-reload between an A and its B: the switch is read at boot only.

**World −40:0: band-pass robots lifted to the cap.** Six of twelve lifted (#3, #11, #12 by 0.8 dB; #7 by 5.9; #5 and #10
by 12).

- A: `?seed=Kryndara&x=-40&y=0` B: `?seed=Kryndara&x=-40&y=0&floor=off`
- **Listen for robot 10, Rust Nomad**: band-pass at 1,369 Hz, Q 7.2, two pulse layers, octaves 2–4, Volume 0.86.
  Floor lift **+12 dB** (the cap; its own level reads −41.95 against the floor's −26). Rendered, its own melody read
  −39.3 LKFS.
- Also robot 5, Rust Courier (band-pass at 2,368 Hz, Q 8, one pulse layer at 0.25, +12 dB): rendered at −54.5 LKFS,
  15 LU under Rust Nomad, and both get the same cap, so it is the robot to ask "do I still have to hunt for it?" about.
- As the singer: `?seed=Kryndara&x=-40&y=0&tune=always&lead=10`, and the same with `&floor=off`. Singer lift **+12 dB**
  (the cap).

**World 40:−40: a low-pass robot the floor lifts, nobody at the cap.** Three of twelve lifted (#2 by 4.2 dB, #3 by 7.7,
#9 by 4.7), no band-pass robot in the world.

- A: `?seed=Kryndara&x=40&y=-40` B: `?seed=Kryndara&x=40&y=-40&floor=off`
- **Listen for robot 9, Iron Seeker**: low-pass at 2,197 Hz, one triangle at 0.81, octaves 2–4, Volume 0.91. Floor
  lift **+4.67 dB**. Rendered, its own melody read −33.2 LKFS, near its estimate of −30.7.
- As the singer: `?seed=Kryndara&x=40&y=-40&tune=always&lead=9`, and the same with `&floor=off`. Singer lift **+12 dB**
  (the cap): a quiet triangle at the bottom of the register singing over eleven others.

**World 0:80: the floor leaves it alone** (the coordinates of feature A's second listening world, under another
name). Nobody lifted; every robot is low-pass.

- A: `?seed=Kryndara&x=0&y=80` B: `?seed=Kryndara&x=0&y=80&floor=off`: **the two should sound the same.**
- **Listen for robot 1, Iron Wisp** (two pulse layers, low-pass at 2,823 Hz, octaves 1–3, Volume 0.9): floor lift
  **0 dB**.
- As the singer: `?seed=Kryndara&x=0&y=80&tune=always&lead=1`, and the same with `&floor=off`. Singer lift **+2.61 dB**:
  the only thing the switch moves in this world.

**His four questions (Gate B, desktop):**

1. Is there a robot he has to hunt for?
2. Is the tune always clear?
3. Does a lifted robot sound like itself?
4. Does the lift breathe when he drags a filter or a layer gain?

**His answer (2026-12-01), one for all four:** "everything sounds good." Gate B passes and moves nothing. He heard
the first-cut constants (Task 7 and Gate A have not run).

**Task 19: what Gate B moved.** Nothing: no constant, ramp or rule changed, so no code, test or spec edit, and the
tables at his picks are Task 15's above, unchanged (no `--summarize` re-run, since no constant moved). Gate A can
still move the constants; if it does, that is Task 8's to change.

**Not done in session:** no listen (Gate B is his ear), and no look for console warnings on a powered-on world.

### Task 7 (2026-12-01): the run, and the two offsets

**Run out of the plan's order, last of the build tasks.** Phases 3 to 6 were built first, so this run reads the fleet
after the seed rule (Task 14), not the census before it the plan meant Task 7 to set the offsets on. That fleet is
the one that ships.

**Two full runs**, both on `feature/robot-loudness-floor` at 760ce3e9 (the second with the offsets moved), on a fresh
dev server of this branch on :5190 started for them, nothing else run against it, one at a time: `npm run
perf:loudness -- --url http://localhost:5190/trace-atlas/ --json …`, all 121 sim worlds at 70 BPM, 1,950 s and
1,946 s. Both self-checks pass (−3.01 LKFS, 220 Hz); 1,452 of 1,452 robots read above the gate in every programme; 78
band-pass robots.

- **Run 1, at the first cuts** (−14.4, −16.1), **reads Task 15's run to the last printed digit**: the same fleet and
  the same render, and nothing Phase 6 changed is read by the probe. Its offsets, unrounded from the JSON: **own
  +0.0409, tune −0.0198** (held −1.7704).
- **The offsets moved by those amounts:** `OWN_LEVEL_OFFSET_DB` −14.4 → **−14.36**, `SUNG_LEVEL_OFFSET_DB` −16.1 →
  **−16.12**, dated in `headroom.ts`'s comment.
- **Run 2, at the moved offsets:** **own +0.0009, tune +0.0002** (held −1.7504). Within 0.05 of 0: met.
- **Why a second full run, not `--summarize`.** The plan said to re-run `--summarize` after the move. `--summarize`
  reads the levels and lifts the run saved in the JSON, worked out at the offsets of that run, so it cannot show a
  moved offset. The tables below are run 2's: the code at the constants it ships with.

**The estimate against the render** (each reading less its Volume taper, less the level; run 2):

| Programme | Against | Offset | Error sd | 5th to 95th percentile | Spec §1.3 | §5.5 criterion | |
|---|---|---|---|---|---|---|---|
| Its own melody | 1 s (`own`) | +0.00 | 4.29 LU | −7.2 to +6.4 | 4.3 (−7.4 to +6.4) | ≤ 4.5 | met |
| The world's tune | 2 s (`sung`) | +0.00 | 2.31 LU | −3.4 to +4.1 | 2.3 (−3.5 to +4.1) | ≤ 2.5 | met |
| A held note | 2 s (`sung`) | −1.75 | 2.30 LU | −3.5 to +4.0 | 2.3 | — | |

The held note reads 1.75 LU under the sung level: it is not one of the two programmes an offset is set for (spec
§1.3 lists its error only), so it is left there.

**The floor** (own melody, the lift added by arithmetic; floor −26, cap +12; run 2):

| | As seeded | With the floor | Spec §1.4 (pre-rule census) | §5.5 criterion | |
|---|---|---|---|---|---|
| Robots lifted | none | 26.7 % (median 3.8 dB; 2.6 % at the cap) | 27.6 % (3.8 dB; 3.2 %) | — | |
| 6 LU or more under their world's median | 16.0 % | 12.7 % | 16.4 → 12.8 % | — | |
| 10 LU or more under | 8.1 % | 4.3 % | 8.6 → 4.6 % | ≤ 5 % | met |
| 15 LU or more under | 3.7 % | 1.4 % | 4.1 → 1.7 % | ≤ 2 % | met |
| 20 LU or more under | 1.2 % | 0.3 % | 1.5 → 0.3 % | ≤ 0.5 % | met |
| A world's summed level: median, p90, loudest | −18.2, −14.8, −11.0 | −17.8, −14.5, −11.0 | −18.3, −14.8, −11.0 → −17.8, −14.5, −11.0 | loudest rises ≤ 0.5 dB | met (0.0) |

The most any one world rose is 5.64 dB, as in Task 15 (a quiet world whose quiet robots were lifted; the criterion
reads the loudest world). Against run 1 the move took the share lifted from 27.4 % to 26.7 % and the 10 LU tail from
4.2 % to 4.3 %: the own level rose 0.04 dB, so the robots that sat within 0.04 dB under the floor are no longer
lifted. Every other figure above is run 1's.

**The singer** (each robot as its world's one singer, the rest on their own melodies under the floor and the dip,
−4 dB; run 2):

| The singer is as loud as, or louder than | No lift | `singerLiftDb` | Spec §1.5 (no lift / this spec) | §5.5 criterion | |
|---|---|---|---|---|---|
| every other robot | 20.5 % | 66.0 % | 20.6 / 65.6 % | ≥ 60 % | met |
| three in four of the others | 45.4 % | 89.6 % | 45.1 / 89.0 % | ≥ 85 % | met |
| the others' median | 64.1 % | 95.2 % | 63.8 / 94.8 % | — | |
| median lift / at the cap | — | 6.7 dB / 21.6 % | 6.7 dB / 22 % | — | |

Run 1 read 65.5 / 89.4 / 95.2 % and 21.4 % at the cap; the move lowered every sung level by 0.02 dB against the rest's
0.04 rise (where the loudest of the rest is not lifted), so a singer is lifted a touch more.

**Spec §5.5's probe criteria: all met** (the five rows marked above). The rest of §5.5 is not this task's: the
master under full scale is Task 15's (met, with its two limits); Gate B's ear passed; the tests' criteria are
Phases 3 to 5's.

**What the live world hears now.** A floor lift under the cap is 0.04 dB lower, and a singer's lift that is set by
the mark and under the cap 0.02 to 0.06 dB higher (0.06 where the mark is a robot the floor does not lift), than at
Gate B, where he heard the first cuts. No test moved: they read the offsets by name.

**Phase 2's count, made here.** No seeded robot meets the engine's first-layer pulse width (Phase 2's "Noticed, not
touched"): no row of the run carries a `pulseWidth` on any layer, and `robotFieldDerivation.ts` draws none, so every
seeded pulse layer is at Tone's default in the engine, the render and the estimate alike. Only a hand edit of a
pulse layer other than the first can reach it.

Verification: `npx vitest run` over `voiceLevel.test.ts`, `headroom.test.ts`, `loudnessFloor.test.ts`,
`AudioEngine.floor.test.ts` and `AudioEngine.tune.test.ts` 152 passed after the move (no test file mocks
`headroom`); `npm run build:types` clean; `npm run lint` 0 errors (the same 4 warnings); `npm test` 15,476 passed,
0 failed, 2 skipped. The two JSON files
(`loudness-t7.json`, `loudness-t7b.json`) are in this session's scratchpad only.

### Task 8 (2026-12-01): the picks, pinned

**Gate A passed and moved nothing.** Crawford's answer, 2026-12-01: "keep them all": the floor −26 LKFS, the cap
+12 dB, the singer's margin 3 dB, the seed rule's registers bass, low and mid, and the estimate as built. No value
changed, so no test and no `--summarize` re-run: the tables at his picks are Task 7's run 2 above. `headroom.ts`'s
comments on the floor, the cap and the margin said "First cut; Gate A reads it"; they now say each was kept, dated.
The spec's §1.4, §1.5 and §1.6 each gain a "Kept at Gate A" line, §1.4's and §1.5's with run 2's numbers, and §5.5
says the probe criteria were met. Proof: Read (no behaviour changed).

### Phase 7 (2026-12-01): docs, and Checkpoint Complete

Three commits, docs only, each with its spot-check against the source in its message: 4df3b2d6 (Task 20,
AUDIO_SYSTEM.md and MELODY_SYSTEM.md), e6ceb2d4 (Task 21, PERFORMANCE.md and PROCEDURAL_GENERATION.md), 8240db41 (Task
22, backlog 96, the spec's §8, CLAUDE.md). Proof: Read for each; `npm run lint` 0 errors (the same 4 warnings) at each.

What the docs tasks settled that the plan did not say:

- **COMPANIES.md is unchanged.** Its two mentions of `deriveVoiceFields` list the derive functions by name and describe
  none of their inputs, so Task 21's "if either describes its inputs" did not apply.
- **PROCEDURAL_GENERATION.md's accent-filter row named `spawnSystem.ts`** for `ACCENT_BANDPASS_SHARE`, stale since the
  derive functions moved to `robotFieldDerivation.ts`; Task 21 corrected it with the seed rule.
- **PERFORMANCE.md's dated run is Task 7's run 2**, not Task 15's: it is the fleet at the shipped constants, Task 15 and
  Task 7's run 1 read the same to the last digit, and Task 19 ran nothing.
- **CLAUDE.md (Q6):** two wordings and "leave it alone" were shown to Crawford before the commit; he picked the
  one-clause wording, "the loudness floor (a hidden lift on a quiet robot's bus, and on a world-tune singer's, worked
  out from its voice settings; backlog 96)".
- **Spec §5.5's "no robot's stored setting is written (tests)"** has no test asserting it: §8.3 marks it met by the
  code (the lift paths read `world().roster` and write no store), not by a test.
- **Tasks 5 and 6's header boxes** were left unticked by the session that built them (every criterion under each was
  ticked, the commits are 96d172c5 and 663ebdae); ticked here.

Checkpoint Complete at 8240db41: `npm run build:types` clean; `npm run lint` 0 errors (the same 4 warnings); `npm
test` 15,476 passed, 0 failed, 2 skipped; `npm run build` clean (the usual chunk-size and dynamic-import notes).
