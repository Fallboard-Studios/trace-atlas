# Implementation Plan: The World Melody, feature B (first slice) — four presentations, and slow robots kept off the first hearing

Source spec: [docs/specs/WORLD_MELODY_B.md](../specs/WORLD_MELODY_B.md) (approved by Crawford, 2026-11-29, with
every default of its seven open questions: "this all sounds fine"). Source intent:
[docs/intent/world-melody-b.md](../intent/world-melody-b.md). Roadmap
[95](../todo/roadmap.md#95-the-world-melody-a-tune-each-world-keeps-sung-by-its-robots), the first slice of its
second feature. Feature A's plan, [WORLD_MELODY.md](WORLD_MELODY.md), is the model and the record of what this stands
on.

**Status:** written 2026-11-29; nothing built. The build branch is `feature/world-melody-b`, from `main` once this
plan and the spec are on it (spec §6).

## Overview

A carrying span draws one of four presentations (alternating, duet, wandering, sparse); the engine casts robots to
its parts, quick robots first for every first hearing, and falls back to alternating when the draw cannot be cast
(spec §1.2). Twenty-two tasks in six phases:

1. **The pure reads** (Tasks 1–5). `tiesAway` in `worldTune.ts`; the draw, `barOfSpan`, `afterSilence` and
   `tunePartsAt` in `tunePresentation.ts`. Nothing calls them yet.
2. **The numbers** (Tasks 6–8). The runs over the 121 sim worlds, then **Gate A**. What he moves is pinned.
3. **The cast, with nothing heard differently** (Tasks 9–10). The registry plays parts; the engine builds a measure's
   cast from `tunePartsAt` for alternating only, and the dip exempts the cast's set. Feature A's tests pass unchanged.
4. **The presentations heard** (Tasks 11–15). Quick first (**the live world changes at Task 11**), then duet,
   wandering and sparse, each honouring its own draws from its commit; a draw not built yet still plays as
   alternating. The cost is measured at the end.
5. **The listening switch, and his ear** (Tasks 16–19). `?tune=<presentation>`, then **Gate B**.
6. **Docs** (Tasks 20–22).

Two gates stop for Crawford: **Gate A** after Task 7 and **Gate B** at Task 18.

## Architecture Decisions

- **Resolves spec Q1–Q7 with their defaults** (Crawford, 2026-11-29, "this all sounds fine"): weights 4:3:2:1;
  wandering as a rotation (B9); two freelancers may duet (B7); duet's second part and wandering's later bars use the
  order as it is (B6); a note crossing its bar rings (B2); `?tune=<presentation>` on the dev server, and the
  MELODY_SYSTEM.md line in CLAUDE.md names the presentations (wording shown before its commit, Task 22); the engine's
  new tests in a new `src/engine/AudioEngine.tune.test.ts`.
- **`tuneLeadAt` stays, as a view of the cast.** It is read in 132 places of `AudioEngine.test.ts`. Rewriting them
  would edit the file Crawford asked to leave for his re-org, and those cases are the proof that Task 10 changes
  nothing. So `tuneLeadAt(measure)` becomes the cast's first part as a `TuneLead` (`sings` 0 or 1 as `bar`, `own` as
  null), which for an alternating span is exactly today's. Whether to retire it later is his call; it is listed under
  Open Questions, not removed.
- **A draw not yet built plays as alternating.** From Task 10 the engine reads each span's drawn presentation through
  one switch; until duet, wandering and sparse each have their task, their spans are cast as alternating. So every
  commit leaves a working world, and each presentation is heard from its own commit.
- **The live world changes at Task 11** (quick first), after Gate A. Tasks 1 to 10 change no note and no bus target.
- **Task 11 moves feature A's rule tests.** Task 34a pinned "the first of the order that can sing leads, however slow"
  in `AudioEngine.test.ts`. Quick first changes that when a quick robot is out, so those cases move in Task 11's
  commit, as a moved rule's tests do (A's Task 18). The spec's rule is the reason; no other case in that file moves.
- **The new test file brings its own harness.** `AudioEngine.tune.test.ts` mocks what the cast and the dip need
  (Tone's bus gains and `now`, the locale store's roster, `mayRobotTrigger`'s inputs), not a copy of the big file's
  300 lines of mocks. Task 10 builds it.
- **`canSing` takes the part's length** in Task 13, the first task with a part shorter than two bars. Tasks 11 and 12
  use today's two.
- **The cast's memos follow A's** (`keepNewest`, one world key at one dial value): the span's presentation after the
  fallback (B4), and each part's robot per cycle. `killAll` drops them.
- **The runs model the cast in the script** from the pure reads (`tuneOrder`, `tiesAway`, `tunePartsAt`) and the
  shift sim's robots out, as A's Task 17 did; the Light rows put those robots through `reconcileSounding` in arrival
  order, four places (B15).

## Dependency Graph

```
Task 1 (tiesAway)   Task 2 (the draw) ── Task 3 (barOfSpan, afterSilence) ── Task 4 (parts: alternating, duet)
      │                                                                              │
      │                                                                  Task 5 (parts: wandering, sparse)
      └─────────────────────────────┬────────────────────────────────────────────────┘
                     Tasks 6, 7 (runs) ── Gate A ── Task 8 (picks pinned)
                                    │
             Task 9 (registry parts) ── Task 10 (tuneCastAt, alternating; the dip's set)
                                    │
             Task 11 (quick first) ── Task 12 (duet) ── Task 13 (wandering) ── Task 14 (sparse) ── Task 15 (cost)
                                    │
             Task 16 (switch parser) ── Task 17 (engine reads it) ── Task 18 (listening list = Gate B) ── Task 19
                                    │
             Tasks 20, 21, 22 (docs)
```

## Task List

Every task names its **Proof**: **RED test** for behaviour, **Run** for a measurement written into Results, **Read**
for docs. Only a RED-test task lists a `*.test.ts`.

### Phase 1: The pure reads (nothing calls them)

- [x] **Task 1: `worldTune.ts` — `tiesAway(tune, floor)`**

  **Description:** Spec §1.5, B5. A robot is slow in a world when its floor is longer than the tune's shortest note,
  over both bars. A pure read beside `sungNotes`. No caller yet.

  **Proof:** RED test — `src/engine/worldTune.test.ts`: the four cases below; `src/engine/worldTune.worlds.test.ts`:
  agreement with `singersTune` over the 121 sim worlds.

  **Acceptance criteria:**
  - [x] `tiesAway` is false at floor 1, false at a floor equal to the shortest note, true one past it, on tunes written
        for the test (a tune whose shortest note is in bar 1 included).
  - [x] Over the 121 sim worlds and floors 1 to 7, `tiesAway(tune, f)` is true exactly when `singersTune` at floor `f`
        sounds fewer notes than at floor 1.
  - [x] Mutant `>=` for `>` is killed.

  **Verification:**
  - [x] `npx vitest run src/engine/worldTune.test.ts src/engine/worldTune.worlds.test.ts` passes.
  - [x] `npm run build:types`, `npm run lint` clean.

  **Dependencies:** None.

  **Files:** `src/engine/worldTune.ts`, `src/engine/worldTune.test.ts`, `src/engine/worldTune.worlds.test.ts`

  **Estimated scope:** XS

- [x] **Task 2: `tunePresentation.ts` — the presentation draw**

  **Description:** Spec §1.3, B3. `TunePresentation`, `TUNE_PRESENTATIONS`, and `TUNE_PRESENTATION_WEIGHTS` (4, 3, 2,
  1) in `src/constants/index.ts`. A span's presentation is the first draw of
  `` alea(`${worldKey}:tune:presentation:${index}`) `` against the weights' running sums, kept per world as the span
  rolls are; span 0 is alternating. `TunePlace` gains `presentation`. The engine does not read it yet.

  **Proof:** RED test — `src/engine/tunePresentation.test.ts`.

  **Acceptance criteria:**
  - [x] Span 0's `presentation` is alternating at every key; a later span's is its draw, the same whichever measure is
        asked first and at every dial (0 excluded, where there is no place).
  - [x] Over 4,000 keys the four shares sit within two points of 40, 30, 20 and 10 %.
  - [x] Mutant: the running sums off by one weight (killed by a draw written to land on each boundary).

  **Verification:**
  - [x] `npx vitest run src/engine/tunePresentation.test.ts` passes.
  - [x] `npm run build:types`, `npm run lint` clean.

  **Dependencies:** None.

  **Files:** `src/constants/index.ts`, `src/engine/tunePresentation.ts`, `src/engine/tunePresentation.test.ts`

  **Estimated scope:** S

- [x] **Task 3: `tunePresentation.ts` — `barOfSpan` and `afterSilence`**

  **Description:** Spec §4's `TunePlace`. `barOfSpan` is the measure less the span's start; `afterSilence` is true
  when the span before did not carry (span 0 included) and the listening switch is off. `clear` stays as today, for
  alternating.

  **Proof:** RED test — `src/engine/tunePresentation.test.ts`.

  **Acceptance criteria:**
  - [x] `barOfSpan` is 0 on a span's first measure and counts up to its last.
  - [x] `afterSilence` is true on span 0 and on a carrying span after one that did not carry; false after a carrying
        span and everywhere under `always`.
  - [x] Feature A's `tunePresentation.test.ts` cases pass unchanged.

  **Verification:**
  - [x] `npx vitest run src/engine/tunePresentation.test.ts` passes.
  - [x] `npm run build:types`, `npm run lint` clean.

  **Dependencies:** Task 2.

  **Files:** `src/engine/tunePresentation.ts`, `src/engine/tunePresentation.test.ts`

  **Estimated scope:** XS

- [x] **Task 4: `tunePresentation.ts` — `tunePartsAt` for alternating and duet**

  **Description:** Spec §1.4's first two rows. `TuneSings` and `TuneParts`; `tunePartsAt(worldKey, place,
  presentation)` gives what each part sings on the measure and the first measure of its cycle. Alternating: the first
  part 0, 1, `own`, `own` on today's four-bar cycle, `own` where a statement would not finish; no second part. Duet:
  two-bar cycles from the span's start, the first part 0 on every bar, the second `rest` then 1, a cycle cut short by
  the span's end having its first bar only. Pure.

  **Proof:** RED test — `src/engine/tunePresentation.test.ts`, a table a presentation.

  **Acceptance criteria:**
  - [x] Alternating's first part agrees with `place.bar` on every measure of the 8 test worlds' first 400 measures
        (0 or 1 where `bar` is, `own` where it is null), with `cycleStart` equal to `place.cycleStart`.
  - [x] Duet: 0 on every bar; the second part `rest` on even `barOfSpan` and 1 on odd; on a span of odd length the
        last bar has the second part `rest`; `cycleStart` is the cycle's first measure.
  - [x] Mutant: duet's `rest` and 1 swapped.

  **Verification:**
  - [x] `npx vitest run src/engine/tunePresentation.test.ts` passes.
  - [x] `npm run build:types`, `npm run lint` clean.

  **Dependencies:** Task 3.

  **Files:** `src/engine/tunePresentation.ts`, `src/engine/tunePresentation.test.ts`

  **Estimated scope:** S

- [x] **Task 5: `tunePresentation.ts` — `tunePartsAt` for wandering and sparse**

  **Description:** Spec §1.4's last two rows. `TUNE_WANDER_PRIMARY_ODDS` (2/3) in `src/constants/index.ts`.
  Wandering: bar 0 sings 0; a later bar sings 0 when the first draw of
  `` alea(`${worldKey}:tune:wander:${index}:${barOfSpan}`) `` is under the odds, else 1; a one-bar cycle. Sparse: 0 on
  the span's first bar, 1 on its last (`end − 1`), no part (null) between, 0 only on a one-bar span.

  **Proof:** RED test — `src/engine/tunePresentation.test.ts`.

  **Acceptance criteria:**
  - [x] Wandering: bar 0 is 0 at every key; over 4,000 later bars the primary's share is within two points of 66.7 %;
        the same bar the same melody on a second read.
  - [x] Sparse: 0, nulls, 1 on a span of five bars; 0 then 1 on a span of two; 0 alone on a span of one (a span
        written for the test).
  - [x] Mutant: sparse's last bar read as `end` (no bar sings 1).

  **Verification:**
  - [x] `npx vitest run src/engine/tunePresentation.test.ts` passes.
  - [x] `npm run build:types`, `npm run lint` clean.

  **Dependencies:** Task 4.

  **Files:** `src/constants/index.ts`, `src/engine/tunePresentation.ts`, `src/engine/tunePresentation.test.ts`

  **Estimated scope:** S

### Checkpoint A: the pure reads
- [x] `npm run build:types`, `npm run lint`, `npm test` clean.
- [x] Nothing outside the tests calls `tiesAway`, the draw or `tunePartsAt`; the live world is unchanged.
- [x] Mutants of Tasks 1 to 5 listed in Results, each killed or argued equivalent.
- [x] Reviewed with Crawford before proceeding. *(2026-11-29, after the build: "i looked through stuff, so far
      we're good to go i think.")*

---

### Phase 2: The numbers (nothing is heard yet)

- [x] **Task 6: Run — slow robots, duet's clash, the secondary alone**

  **Description:** Spec §5.3's first, third and fourth rows. Over the 121 sim worlds, their robots as
  `melodyDevelopment.worlds.test.ts` builds them, floors at the top of the bpm band: how many of each world's twelve
  are slow (`tiesAway`), and the share across worlds beside A's floor counts; on each of the twelve chords, the share
  of the secondary's sounding sixteenths on which the primary (floor 1, middle octave of `[3, 5]`) sounds a pitch class
  one or two semitones away; how many worlds' secondaries open on silence because a bar-0 note crosses the bar line,
  and for how many sixteenths.

  **Proof:** Run — a throwaway `vite-node` script in the scratchpad, `npx vite-node --root <repo> <script>`.

  **Acceptance criteria:**
  - [x] The three tables are in Results with the date and what the script did.
  - [x] The worlds with the most and the least duet clash are named, for Gate B.

  **Verification:**
  - [x] The run's output pasted into Results as written.

  **Dependencies:** Task 1.

  **Files:** `docs/tasks/WORLD_MELODY_B.md`

  **Estimated scope:** S

- [x] **Task 7: Run — casting at a span's start, Full and Light**

  **Description:** Spec §5.3's second row. The shift sim at 60 BPM (`buildShiftSimRoster` over `SIM_SEED_COORDS`,
  stepped as `runShiftCoverSim` steps them), the dial at 100. At each later span's first measure, with the robots out
  (Full) and those put through `reconcileSounding` in arrival order with four places (Light, B15): the drawn
  presentation, whether it can be cast by spec §1.5's rules (duet: a first part and a robot of another group;
  wandering: two robots; the rest: one), and what it falls back to; the mix heard; how often no quick robot is out at
  a first hearing.

  **Proof:** Run — a throwaway `vite-node` script, as Task 6's.

  **Acceptance criteria:**
  - [x] Both tables (Full, Light) are in Results with the date and what the script did.
  - [x] The mix heard sits beside the drawn 40/30/20/10, so he can move the weights from it.

  **Verification:**
  - [x] The run's output pasted into Results as written.

  **Dependencies:** Tasks 1, 5.

  **Files:** `docs/tasks/WORLD_MELODY_B.md`

  **Estimated scope:** S

### Checkpoint = Gate A: the numbers (stop)
- [x] `npm run build:types`, `npm run lint`, `npm test` clean (Checkpoint A's run stands if nothing under `src/` moved).
- [x] Results holds Task 6's and Task 7's tables.
- [x] **Crawford reads them and keeps or moves** the weights, `TUNE_WANDER_PRIMARY_ODDS` and §7.1's rules (B1 to
      B16). Nothing is wired or heard yet. *(Built past on his "don't wait for me for checkpoints or gates" with
      nothing moved; read afterwards, 2026-11-29: "i looked through stuff, so far we're good to go i think" = kept.
      Results, "Gate A".)*

- [x] **Task 8: The picks, pinned** *(nothing moved: Gate A unread; Results, "Gate A")*

  **Description:** Whatever Gate A moved is changed in `src/constants/index.ts` and the spec, the runs it touches are
  run again into Results, and any test naming a moved value moves in the same commit. A moved rule is a task of its
  own, inserted here with its RED test. With nothing moved, this task is a line in Results saying so.

  **Proof:** RED test where a rule moves; otherwise Run.

  **Acceptance criteria:**
  - [ ] The constants are Gate A's, each moved one with his date in its comment.
  - [ ] Results, spec §4 and spec §7 carry the same numbers and rules.

  **Verification:**
  - [ ] `npx vitest run src/engine/worldTune.test.ts src/engine/tunePresentation.test.ts` passes.
  - [ ] `npm run build:types`, `npm run lint` clean.

  **Dependencies:** Gate A.

  **Files:** `src/constants/index.ts`, the test files whose values move, `docs/specs/WORLD_MELODY_B.md`, this file

  **Estimated scope:** XS to S

---

### Phase 3: The cast, with nothing heard differently

- [x] **Task 9: `melodyRegistry.ts` — the measure's parts**

  **Description:** Spec §1.6. `TunePart { robotId, sings }`; `MeasureTune` becomes `{ parts, palette }`. In
  `entriesOnStep` a robot on 0 or 1 gets `tuneOnStep`'s entries for that bar (its own floor and register), a robot on
  `rest` gets nothing, a robot on `own` or with no part gets today's. `stepNotes` hands the lead in as one part
  (`sings` = its `bar`, or `own`), so nothing heard changes.

  **Proof:** RED test — `src/engine/audioEngine/melodyRegistry.test.ts`.

  **Acceptance criteria:**
  - [x] Two parts on 0 and 1 on the same step each get their bar's entries, each at its own floor and register.
  - [x] A part on `rest` gets no entry on any step; a part on `own` gets exactly what no part gets.
  - [x] Every feature-A case in `melodyRegistry.test.ts` and `AudioEngine.test.ts` passes, the registry's two
        `MeasureTune` sites moved to `parts`.
  - [x] Mutant: `rest` read as `own`.

  **Verification:**
  - [x] `npx vitest run src/engine/audioEngine/melodyRegistry.test.ts src/engine/AudioEngine.test.ts` passes.
  - [x] `npm run build:types`, `npm run lint` clean.

  **Dependencies:** Task 4 (`TuneSings`).

  **Files:** `src/engine/audioEngine/melodyRegistry.ts`, `src/engine/audioEngine/melodyRegistry.test.ts`,
  `src/engine/AudioEngine.ts`

  **Estimated scope:** S

- [x] **Task 10: `AudioEngine.ts` — `tuneCastAt`, alternating only, and the dip's set**

  **Description:** Spec §1.5, §1.7, §4. `tuneCastAt(measure): MeasureCast | null` builds the measure's cast from
  `tunePartsAt` with the presentation read through one switch, every presentation cast as alternating for now; the
  lead is chosen as today. `clear` is spec B11's rule (the span's first `TUNE_BARS` bars on which a robot sings 0 or
  1, after silence), which equals A's on alternating. `tuneDip` keeps an `exempt` set of the cast's robots, and
  `busGainTarget` reads it. `stepNotes` hands the cast's parts to the registry. `tuneLeadAt` becomes the cast's first
  part as a `TuneLead`. Creates `src/engine/AudioEngine.tune.test.ts` with its own harness (Architecture Decisions).

  **Proof:** RED test — `src/engine/AudioEngine.tune.test.ts`: `tuneCastAt` exists and gives alternating's cast; the
  dip reads the set.

  **Acceptance criteria:**
  - [x] On the 8 test worlds' first 400 measures, `tuneCastAt`'s one part, `clear` and the dip's targets equal
        feature A's lead, `clear` and targets, measure by measure.
  - [x] Every exempt robot in the set is at its own level and every other at the dip, on a cast of two written for
        the test through the dip's own path.
  - [x] All 132 `tuneLeadAt` cases in `AudioEngine.test.ts` pass unchanged; with the dial at 0, no cast, no dip.
  - [x] Mutant: the exempt set holding the first part only.

  **Verification:**
  - [x] `npx vitest run src/engine/AudioEngine.tune.test.ts src/engine/AudioEngine.test.ts src/engine/audioEngine/melodyRegistry.test.ts`
        passes.
  - [x] `npm run build:types`, `npm run lint` clean.

  **Dependencies:** Task 9.

  **Files:** `src/engine/AudioEngine.ts`, `src/engine/AudioEngine.tune.test.ts`

  **Estimated scope:** M (one source file, a new test file with its harness)

### Checkpoint B: the cast
- [x] `npm run build:types`, `npm run lint`, `npm test`, `npm run build` clean.
- [x] Nothing heard has changed: Task 10's parity criterion, and feature A's engine cases unchanged.
- [x] Reviewed with Crawford before proceeding (the next commit changes the live world). *(2026-11-29: "good to go
      ... run checkpoint B"; Results, "Checkpoint B".)*

---

### Phase 4: The presentations heard (the live world changes at Task 11)

- [ ] **Task 11: `AudioEngine.ts` — quick first**

  **Description:** Spec §1.5, B6. The quick-first order is `tuneOrder` with every robot that `tiesAway` at its
  `robotJourney` floor moved after every one that does not, each keeping its place. Alternating's lead is the first of
  it that can sing, every cycle. Feature A's Task 34a cases that pinned "however slow" move in this commit to the new
  rule; with no quick robot out, a slow one still leads.

  **Proof:** RED test — `src/engine/AudioEngine.tune.test.ts`.

  **Acceptance criteria:**
  - [ ] A quick robot later in the order leads over a slow one earlier, on every cycle of the span.
  - [ ] With no quick robot able to sing, the first slow robot in the order leads. *(Turned back for the slowest by
        Task 19, Gate B: the first slow robot within the cut leads; only too-slow robots able, no tune; spec B17.)*
  - [ ] A world whose tune has no sixteenths lets a floor-2 robot lead first.
  - [ ] The moved Task 34a cases in `AudioEngine.test.ts` are listed in the commit message, each with what it now pins.
  - [ ] Mutant: the quick-first order not applied.

  **Verification:**
  - [ ] `npx vitest run src/engine/AudioEngine.tune.test.ts src/engine/AudioEngine.test.ts` passes.
  - [ ] `npm run build:types`, `npm run lint` clean.

  **Dependencies:** Tasks 1, 10, Gate A.

  **Files:** `src/engine/AudioEngine.ts`, `src/engine/AudioEngine.tune.test.ts`, `src/engine/AudioEngine.test.ts`

  **Estimated scope:** S

- [ ] **Task 12: `AudioEngine.ts` — duet, and the fallback**

  **Description:** Spec §1.4, §1.5, B4, B7, B8. A span drawn duet is cast as duet: at each two-bar cycle's first
  measure the first part is the first of the quick-first order that can sing, the second the first of the order that
  can sing and is of another group (a different `companyId`; a freelancer its own group); each kept for the cycle while
  it `stillLeads`, replaced from that measure when not; with no second part, the first sings alone. The fallback: at
  the span's first measure read, a duet that cannot be cast is alternating for the whole span, kept per span with the
  memos. Wandering and sparse still play as alternating.

  **Proof:** RED test — `src/engine/AudioEngine.tune.test.ts`.

  **Acceptance criteria:**
  - [ ] On a duet span both robots are exempt from the dip throughout, neither plays its own melody, the second part
        sounds on odd `barOfSpan` only, and they are never of one company (two freelancers allowed).
  - [ ] A duet span with one group out at its first measure is alternating to its end, even when a second group comes
        out mid-span; the presentation is decided at the first measure read.
  - [ ] A second part that can no longer trigger is replaced from that measure; with none to replace it, the first
        part sings alone.
  - [ ] Mutant: the fallback re-read on every measure.

  **Verification:**
  - [ ] `npx vitest run src/engine/AudioEngine.tune.test.ts` passes.
  - [ ] `npm run build:types`, `npm run lint` clean.

  **Dependencies:** Task 11.

  **Files:** `src/engine/AudioEngine.ts`, `src/engine/AudioEngine.tune.test.ts`

  **Estimated scope:** M

- [ ] **Task 13: `AudioEngine.ts` — wandering, and `canSing` by the part's length**

  **Description:** Spec §1.5, B9, B13. A span drawn wandering is cast as a rotation: on a bar, the robots that can
  sing for one bar, in the order, with bar 0's singer (the first of the quick-first order that can sing) moved to the
  front; bar *k* is sung by the list's `k mod length`. Its fallback: fewer than two able at the first measure read.
  `canSing` takes the part's length: 2 bars for alternating and duet, 1 for wandering.

  **Proof:** RED test — `src/engine/AudioEngine.tune.test.ts`.

  **Acceptance criteria:**
  - [ ] Bar 0 is sung by a quick robot; with the same robots out, no robot sings twice before every able robot has
        sung once, and a second read of the same bars gives the same singers.
  - [ ] Each bar exempts its singer alone; the bar's melody is `tunePartsAt`'s.
  - [ ] A wandering span with one robot out at its first measure is alternating to its end.
  - [ ] A robot leaving on the bar after a one-bar part may sing that part; alternating's two-bar exit test is as
        before.
  - [ ] Mutant: the rotation over the whole roster in place of the able list.

  **Verification:**
  - [ ] `npx vitest run src/engine/AudioEngine.tune.test.ts src/engine/AudioEngine.test.ts` passes.
  - [ ] `npm run build:types`, `npm run lint` clean.

  **Dependencies:** Task 12.

  **Files:** `src/engine/AudioEngine.ts`, `src/engine/AudioEngine.tune.test.ts`

  **Estimated scope:** M

- [ ] **Task 14: `AudioEngine.ts` — sparse**

  **Description:** Spec §1.4, §1.5, §1.7, B10, B11. A span drawn sparse is cast on its two edges: the first bar's
  singer the first of the quick-first order that can sing; the last bar's the first of it that can sing and is not
  the first bar's singer as kept, else that singer again. The bars between have no part, so no dip. In the clear on
  its first bar only (both on a span of two).

  **Proof:** RED test — `src/engine/AudioEngine.tune.test.ts`.

  **Acceptance criteria:**
  - [ ] The two edges are sung by two different quick robots when two are out; by the same robot when it is the only
        one.
  - [ ] The middle bars have every robot at its own level and its own melody; the dip ramps down for the first bar,
        up after it, down for the last.
  - [ ] After a silent span, the clear level holds on the first bar alone.
  - [ ] Mutant: clear on the first two bars of the span.

  **Verification:**
  - [ ] `npx vitest run src/engine/AudioEngine.tune.test.ts` passes.
  - [ ] `npm run build:types`, `npm run lint` clean.

  **Dependencies:** Task 13.

  **Files:** `src/engine/AudioEngine.ts`, `src/engine/AudioEngine.tune.test.ts`

  **Estimated scope:** S

- [x] **Task 15: Run — the cost of a step**

  **Description:** Spec §5.3's last row, as A's Task 24: `entriesForStep`'s time a step with twelve robots on a
  duet's second bar and on a wandering bar, six rounds, beside A's 0.61 µs at a dial of 100.

  **Proof:** Run.

  **Acceptance criteria:**
  - [x] The table is in Results; the median is no more than 2 µs a step over A's (spec §5.5), or the miss is flagged.
        *(Duet's second bar misses it, flagged in Results; wandering does not.)*

  **Verification:**
  - [x] The run's output pasted into Results as written.

  **Dependencies:** Task 14.

  **Files:** `docs/tasks/WORLD_MELODY_B.md`

  **Estimated scope:** XS

### Checkpoint C: the presentations
- [x] `npm run build:types`, `npm run lint`, `npm test`, `npm run build` clean. *(After Task 14's commit: 371 files,
      15,287 passed, 2 skipped, 0 failed; types, lint and build clean. Results, "Checkpoint C".)*
- [x] Every later carrying span is heard as its draw or, when it could not be cast, as alternating; span 0 is
      alternating. *(Tasks 11–14's own tests, and the 400-measure parity run excluding the three built
      presentations.)*
- [ ] Reviewed with Crawford before proceeding. *(Built past, as Checkpoints A and B were, on his "don't wait for me
      for checkpoints or gates, just keep going"; unread. Results, "Checkpoint C".)*

---

### Phase 5: The listening switch, and his ear

- [ ] **Task 16: `debugParams.ts` — `?tune=<presentation>`**

  **Description:** Spec §1.8, B14. `readTuneSwitch` reads `?tune=` as off, `always`, or one of the four names; an
  unknown name reads as off; nothing outside dev. A getter beside `isTuneAlways` hands the name on. No caller yet.

  **Proof:** RED test — `src/utils/debugParams.test.ts`.

  **Acceptance criteria:**
  - [ ] Each of the four names reads as always with that presentation; `always` as today; `?tune=solo` as off; every
        value off when `dev` is false.

  **Verification:**
  - [ ] `npx vitest run src/utils/debugParams.test.ts` passes.
  - [ ] `npm run build:types`, `npm run lint` clean.

  **Dependencies:** Task 2 (`TUNE_PRESENTATIONS`).

  **Files:** `src/utils/debugParams.ts`, `src/utils/debugParams.test.ts`

  **Estimated scope:** XS

- [ ] **Task 17: The engine reads the named presentation**

  **Description:** `tunePlaceAt`'s `always` takes a presentation too: every span carries the tune and draws that
  presentation, span 0 included. The engine hands the switch in; the cast and its fallback are as built.

  **Proof:** RED test — `src/engine/tunePresentation.test.ts` (every span's `presentation` the named one) and
  `src/engine/AudioEngine.tune.test.ts` (a duet cast on span 0 under the switch).

  **Acceptance criteria:**
  - [ ] Under a named presentation every span, span 0 included, carries and reads that presentation; nothing is in
        the clear.
  - [ ] Under `always` alone, spans draw as without the switch.

  **Verification:**
  - [ ] `npx vitest run src/engine/tunePresentation.test.ts src/engine/AudioEngine.tune.test.ts` passes.
  - [ ] `npm run build:types`, `npm run lint` clean.

  **Dependencies:** Tasks 14, 16.

  **Files:** `src/engine/tunePresentation.ts`, `src/engine/tunePresentation.test.ts`, `src/engine/AudioEngine.ts`,
  `src/engine/AudioEngine.tune.test.ts`

  **Estimated scope:** S

- [x] **Task 18: The listening list = Gate B (stop)**

  **Description:** Spec §5.4's Gate B. Into Results: the links for the three feature-A worlds
  (`?seed=Kryndara&x=0&y=-40`, `?seed=Pelagos&x=0&y=80`, `?seed=Halcyon+Drift&x=0&y=0`), each with
  `&tune=alternating`, `&tune=duet`, `&tune=wandering`, `&tune=sparse`; Task 6's most and least clashing worlds for
  duet; the phone route (`npx vite --host`); a hard reload first; and the questions: is the tune still one he would
  know again in each; duet's overlap and its clashes; wandering's hand-offs and the ramp on each new singer; sparse's
  edges; whether a slow robot is heard giving a first hearing; the mix without the switch.

  **Proof:** Run (the list); the gate is his ear.

  **Acceptance criteria:**
  - [x] The list and the questions are in Results.
  - [x] **Crawford listens, desktop and phone, and answers;** his answers are recorded in Results. *(Desktop,
        2026-11-30. The phone listen is deferred on his word: "i don't think i need a phone listen yet".)*

  **Verification:**
  - [x] Each link opened once headless or by hand and the presentation confirmed (the cast read at a span's first
        measure), noted in Results. *(Confirmed programmatically, not by ear: see Results.)*

  **Dependencies:** Task 17.

  **Files:** `docs/tasks/WORLD_MELODY_B.md`

  **Estimated scope:** XS

- [x] **Task 19: What Gate B moved**

  **Description:** As Task 8, after the ear: each moved constant or rule changed with its test, in a task of its own
  where a rule moves. With nothing moved, a line in Results.

  **Proof:** RED test where a rule moves; otherwise Read.

  **Acceptance criteria:**
  - [x] Results, the spec and the code agree on every value he moved. *(One rule moved: spec B17,
        `TUNE_OPENER_TIED_AWAY_MAX`; see Results.)*

  **Verification:**
  - [x] Focused tests of the files moved pass; `npm run build:types`, `npm run lint` clean.

  **Dependencies:** Gate B.

  **Files:** as moved; `docs/specs/WORLD_MELODY_B.md`, this file

  **Estimated scope:** XS to S

### Checkpoint D: his ear
- [x] `npm run build:types`, `npm run lint`, `npm test`, `npm run build` clean. *(2026-11-30: 15,328 tests.)*
- [x] Gate B answered and recorded; what moved is built. *(Desktop; the phone listen deferred on his word; Q6, the
      mix, open for a longer listen.)*

---

### Phase 6: Docs

- [x] **Task 20: `docs/MELODY_SYSTEM.md` — the presentations and the cast**

  **Description:** The world tune section gains the primary and secondary, the four presentations bar by bar, the
  draw, the cast (quick first, the two rankings, the fallback, the rotation) and the registry's parts. Every name
  spot-checked against the shipped source.

  **Proof:** Read — human review. No test file.

  **Acceptance criteria:**
  - [x] Every function, constant and stream named matches the shipped code.

  **Verification:**
  - [x] Manual review against the source; `npm run lint` clean.

  **Dependencies:** Checkpoint D.

  **Files:** `docs/MELODY_SYSTEM.md`

  **Estimated scope:** XS

- [x] **Task 21: `docs/AUDIO_SYSTEM.md`, `docs/PROCEDURAL_GENERATION.md`**

  **Description:** `busGainTarget`'s tune factor as an exempt set; the `:tune:presentation:` and `:tune:wander:`
  streams.

  **Proof:** Read — human review.

  **Acceptance criteria:**
  - [x] Both docs match the shipped code.

  **Verification:**
  - [x] Manual review against the source; `npm run lint` clean.

  **Dependencies:** Checkpoint D.

  **Files:** `docs/AUDIO_SYSTEM.md`, `docs/PROCEDURAL_GENERATION.md`

  **Estimated scope:** XS

- [x] **Task 22: CLAUDE.md's line, roadmap 95, the idea doc, the spec's "As built"**

  **Description:** CLAUDE.md's MELODY_SYSTEM.md reference line names the four presentations: **the wording is shown
  to Crawford before this commit** (spec Q6). Roadmap 95 and the idea doc's feature B status point at the build; the
  spec gains §8, "As built": the constants as shipped, what each gate moved, §5.5 criterion by criterion, and where
  the build left the spec.

  **Proof:** Read — human review.

  **Acceptance criteria:**
  - [x] The CLAUDE.md wording is his, committed at his word.
  - [x] "As built" lists every departure recorded in Results.

  **Verification:**
  - [x] Manual review; `npm run lint` clean.

  **Dependencies:** Tasks 20, 21.

  **Files:** `CLAUDE.md`, `docs/todo/roadmap.md`, `docs/ideas/world-melody.md`, `docs/specs/WORLD_MELODY_B.md`

  **Estimated scope:** XS

### Checkpoint: Complete
- [x] `npm run build:types`, `npm run lint`, `npm test`, `npm run build` all clean. *(2026-11-30: 373 files, 15,331
      tests; lint's 4 standing warnings. One of three full runs had an intermittent unhandled worker error, the
      other two none.)*
- [ ] Every automated acceptance criterion met; spec §5.5 ticked in "As built". *(All but one: `entriesForStep`'s
      2 µs bar, missed by duet's second bar at 2.50 µs, Task 15. Flagged, left to Crawford, Open Question 4.)*
- [x] Docs match the shipped code.
- [x] Any check not done this session (the phone listen above all) flagged here, never skipped silently:
  - **The phone listen:** deferred on his word ("i don't think i need a phone listen yet").
  - **Gate B's Q6, the mix of the four without the switch:** "not listened long enough"; the 4:3:2:1 weights stand
    until he has.
  - **The duet step cost:** above.
  - **The singer lift's numbers** (`TUNE_LIFT_REFERENCE` 1.8, +12 dB) are first cuts, not tuned by ear past "it
    sounds good".
- [x] Ready for Crawford's PR.

## Risks and Mitigations

| Risk | Impact | Mitigation |
|---|---|---|
| Duet's two drawn-as-one bars clash on some chords | Medium | Task 6 counts it per world and chord; Gate B listens in the worst and best worlds. The rule is his to move. |
| Falling back too often hides duet and wandering (few groups out early in a world, four voices at Light) | Medium | Task 7's Full and Light mix beside the drawn one, before any engine work; the weights move at Gate A. |
| Wandering's new singer starts each bar under a half-second ramp, so its first note is quiet | Medium | Named in the spec (B12) and in Gate B's questions; a ramp change is a rule he moves at Task 19. |
| Duet's two singers are half of a phone's four voices, so the texture thins | Medium | Task 7's Light rows; the phone listen at Gate B, flagged at Complete if not done. |
| Task 10's refactor changes a sound by accident | High | Its parity criterion over 400 measures of 8 worlds, and all 132 `tuneLeadAt` cases unchanged. |
| The new test file's harness drifts from the big file's mocks | Low | It mocks only what the cast and the dip touch; the big file's cases keep running the real paths. |
| A dial drag resets the kept casts mid-span (feature A's review finding 5) | Low | Carried as is; the memos follow A's. Listed in Open Questions. |
| A slow lead's switch in Task 11 moves feature A's Task 34a cases | Low | Named in Architecture Decisions; the moved cases are listed in the commit. |

## Open Questions

1. Spec Q1 to Q7. **Resolved** (Crawford, 2026-11-29, "this all sounds fine"): every default, as Architecture
   Decisions states.
2. Retire `tuneLeadAt` once the cast has its own tests? **Open**, his call (proposed, not made; it is kept as the
   parity proof).
3. A dial drag resets the kept casts and leads, so a singer can change mid-statement (feature A's review finding 5).
   **Open**, carried; not this slice.
4. Task 15 flagged duet's second bar over the 2 µs bar (median 2.50 µs the six rounds), close to double the cost of
   asking `tuneOnStep` for one robot (Task 24's 0.6 µs), for the two it asks there. **Open**, his call: a cheaper
   path for the second robot (sharing more of the first's cache key work) is possible but not built this slice.

## Results

### Checkpoint A (2026-11-29)

Built on `feature/world-melody-b`, cut from the docs tip 80df889e (not `main`: `docs/world-melody-next` is unpushed
and unmerged, so this branch is "main with the docs on it"; if the docs PR is squash-merged, rebase it). Commits:
117f9492 (Task 1), 7b5c8267 (Task 2), 614e8c23 (Task 3), e7305d8e (Task 4), 20211d46 (Task 5).

- **Suite:** 370 files, 15,262 passed, 2 skipped, 0 failed, 232.0 s. `build:types` clean; `lint` 0 errors (the 4
  standing warnings and the Babel 500 kB note on `AudioEngine.test.ts`).
- **Nothing outside the tests calls** `tiesAway`, `spanPresentation`, `presentationOfDraw` or `tunePartsAt`;
  `TunePlace` gained `presentation`, `barOfSpan` and `afterSilence`, which the engine does not read. The live world is
  unchanged.
- **Mutants, 21, all killed:** Task 1: `>=` for `>`, the one-note guard dropped, max for min. Task 2: a boundary to
  the earlier presentation, the running sums off by one weight, span 0 drawn, the place reading the next span, the
  stream misnamed. Task 3: `afterSilence` ignoring `always`, `afterSilence` on span 0 only, `barOfSpan` from the
  cycle. Task 4: duet's `rest` and 1 swapped, duet's cycle taken from alternating's, alternating's `own` read as
  `rest`, a duet cycle of 4. Task 5: sparse's last bar read as `end`, wandering's bar 0 rolled, the odds flipped, the
  wander stream without the span index, sparse's edges tested in the other order, wandering's cycle from the span.

**Where the build left the plan or the spec (mine, not ruled on):**

- `tiesAway` is false for a tune of one note or none, whatever the floor. Spec B5's "floor > the tune's shortest
  note" would call a singer slow on a one-note tune where `sungNotes` ties nothing away (rule 4 keeps the one note);
  the plan's sweep criterion ("true exactly when `singersTune` sounds fewer notes") is the stronger reading, so the
  guard is there. No sim world's tune has one note today.
- The draw is split in two exports: `presentationOfDraw(draw)` (pure, so a test can land a draw on each boundary)
  and `spanPresentation(worldKey, index)` (span 0's rule, the kept draw).
- Under today's two-measure chords every live span is an even length, so duet's "cycle cut short by the span's end"
  never fires live; the test writes a span of five bars by hand.
- Wandering's roll constructs an `alea` on each read (not kept). Task 15 measures what it costs a step.

### Task 6: slow robots, duet's clash, the secondary alone (2026-11-29)

**What was run.** A throwaway `vite-node` script in the session's scratchpad (`npx vite-node --root <repo>
task6-run.ts`), not committed. For each of `SIM_SEED_COORDS`' 121 worlds: `worldTune(worldKeyOf(coordinates))`; the
twelve robots of `generateRobotRosterBaseline(simNoiseMap(x, y), MAX_ROBOTS)`, each floor
`developmentFloor(attack, getBand('bpm').max)` (100 BPM, as `robotJourney` reads a floor), a freelancer being one
`generateRosterStart` gives no `companyId`; `tiesAway(tune, floor)`. Duet's clash on each of the twelve chords from
`singersTune` at floor 1 in `[3, 5]`. No constant was changed. The tables are as the script wrote them.

#### Slow robots (spec B §1.5): `tiesAway(tune, floor)`, the floor `developmentFloor(attack, 100)`

| Read | Value |
|---|---|
| Robots slow, of all 1452 | 975 (67.1 %) |
| Freelancers slow, of 457 | 332 (72.6 %) |
| Company robots slow, of 995 | 643 (64.6 %) |
| A world's slow robots, of 12 | 8 (5 to 11; least 2, most 12) |
| A world's quick robots, of 12 (A's "sing it whole") | 4 (1 to 7; least 0, most 10) |
| Worlds with every robot slow | 10 |
| Worlds with no robot slow | 0 |
| Worlds with no quick freelancer (every freelancer slow, or none) | 47 |
| A tune's shortest note, sixteenths | 1 (1 to 2; least 1, most 2) |

| Slow robots in a world | Worlds |
|---|---|
| 2 | 4 |
| 3 | 4 |
| 4 | 3 |
| 5 | 6 |
| 6 | 9 |
| 7 | 18 |
| 8 | 26 |
| 9 | 19 |
| 10 | 8 |
| 11 | 14 |
| 12 | 10 |

Beside feature A's Task 16 ("Sing it whole", the robots whose floor is no longer than the tune's shortest note): that
column counted the quick robots of the tunes before the first listen's six rule changes; the tunes now always hold a
note of one or two sixteenths, so two robots in three are slow.

#### Duet's clash (spec B §1.4, §5.3): on a duet's second bar, the share of the secondary's sounding sixteenths on which the primary sounds a pitch class one or two semitones away

Both singers quick (floor 1), the middle octave of `[3, 5]`; the primary as the first part sings it on every bar (bar
0 of `singersTune`, each note cut by its own next, its last note ringing over the bar line until the next bar's
first); the secondary is bar 1, each note cut by its own next, clipped at the bar's end. Pitch classes only (both parts
sit in one octave range).

| Read | Value |
|---|---|
| A world's clash, the mean over the 12 chords | 12.5 % (0.0 % to 32.1 %; least 0.0 %, most 47.6 %) |
| A world's worst chord | 30.8 % (0.0 % to 57.1 %; least 0.0 %, most 75.0 %) |
| Worlds with no clash on any chord | 19 |
| Worlds whose mean is over 25 % | 20 |

| Chord | Mean over the worlds | Most |
|---|---|---|
| C G E D B | 13.0 % | 75.0 % |
| C G F D A | 16.9 % | 70.0 % |
| D A F D A | 8.7 % | 57.1 % |
| F G B D G | 2.9 % | 33.3 % |
| G D B A B | 13.2 % | 71.4 % |
| A D C G E | 20.1 % | 75.0 % |
| Bb D C G F | 12.2 % | 57.1 % |
| Bb Eb C G F | 12.2 % | 57.1 % |
| Ab Eb C G Ab | 20.5 % | 75.0 % |
| Db F C Ab Bb | 13.7 % | 66.7 % |
| B F# D# C# A | 14.1 % | 71.4 % |
| E C G# D Bb | 17.3 % | 75.0 % |

Most clash (for Gate B): `-80:-160` 47.6 % (worst 57.1 % on C G E D B); `200:160` 44.4 % (worst 58.3 % on C G E D B);
`0:-160` 43.3 % (worst 70.0 % on C G F D A). Least clash: `200:40` 0.0 %; `200:-80` 0.0 %; `200:-160` 0.0 %.

#### The secondary alone (spec B §1.6): a bar-0 note that crosses the bar line leaves the secondary, sung by itself, opening on silence

| Read | Value |
|---|---|
| Worlds whose tune has a bar-0 note crossing the bar line | 72 of 121 |
| The silence that leaves at the secondary's start, sixteenths | 2 (1 to 5; least 1, most 7) |
| Worlds whose secondary opens on a written rest, no note crossing | 10 |

| Sixteenths of silence from a crossing note | Worlds |
|---|---|
| 1 | 26 |
| 2 | 16 |
| 3 | 14 |
| 4 | 7 |
| 5 | 3 |
| 6 | 4 |
| 7 | 2 |

### Task 7: casting at a span's start, Full and Light (2026-11-29)

**What was run.** A throwaway `vite-node` script (`task7-run.ts`), not committed. Each world's shift-sim roster
(`buildShiftSimRoster`, ids `sim-<i>` matching the baseline's index) is stepped a measure at a time to 2,000
(`stepShiftLifecycle`, 60 BPM), as `runShiftCoverSim` steps it, the dial at 100. A robot is out when Active or
Recalled. At each later span's first measure (`tuneSpanAt`), the drawn presentation is `spanPresentation`; a robot
can take a part of `n` bars when it is out and its `exitsAtMeasure` is not one of those `n` measures. Castable, by spec
§1.5: alternating, a robot for 2 bars; sparse, one for 1; wandering, two for 1; duet, two robots for 2 bars of
different groups (a `companyId`, a freelancer its own). Not castable falls back to alternating; "nobody" is not even
that. Light: every measure, the out robots go through `orderByArrival` and `reconcileSounding` (no Solo, no
Highlight, four places), and only the sounding set may sing (B15). "No quick robot" is a first hearing (2 bars for
alternating and duet, 1 for wandering and sparse) none of whose able robots is quick by Task 6's `tiesAway`. The sim
knows no Mute, Solo, Click Track or station fade (A25). No constant was changed. The tables are as the script wrote
them.

#### Full (docking only: every robot out)

| Drawn | Spans drawn | Share drawn | Cast as drawn | Fell back to alternating | Nobody could sing |
|---|---|---|---|---|---|
| alternating | 5938 | 39.5 % | 5938 (100.0 %) | 0 (0.0 %) | 0 |
| duet | 4537 | 30.2 % | 3942 (86.9 %) | 595 (13.1 %) | 0 |
| wandering | 3089 | 20.6 % | 2883 (93.3 %) | 206 (6.7 %) | 0 |
| sparse | 1462 | 9.7 % | 1462 (100.0 %) | 0 (0.0 %) | 0 |
| all | 15026 | 100 % | 14225 | 801 | 0 |

| Heard | Spans | Share heard | Share drawn (4:3:2:1) |
|---|---|---|---|
| alternating | 6739 | 44.8 % | 40 % |
| duet | 3942 | 26.2 % | 30 % |
| wandering | 2883 | 19.2 % | 20 % |
| sparse | 1462 | 9.7 % | 10 % |

A first hearing with no quick robot able to give it (so a slow one does): 5901 of 15026 (39.3 %). A world's share of
spans that fell back: median 5.2 % (p10 2.3 % to p90 8.8 %; most 11.7 %).

#### Light (the robots out put through `reconcileSounding` in arrival order, four places; B15)

| Drawn | Spans drawn | Share drawn | Cast as drawn | Fell back to alternating | Nobody could sing |
|---|---|---|---|---|---|
| alternating | 5938 | 39.5 % | 5728 (96.5 %) | 0 (0.0 %) | 210 |
| duet | 4537 | 30.2 % | 2490 (54.9 %) | 1909 (42.1 %) | 138 |
| wandering | 3089 | 20.6 % | 2678 (86.7 %) | 313 (10.1 %) | 98 |
| sparse | 1462 | 9.7 % | 1411 (96.5 %) | 0 (0.0 %) | 51 |
| all | 15026 | 100 % | 12307 | 2222 | 497 |

| Heard | Spans | Share heard | Share drawn (4:3:2:1) |
|---|---|---|---|
| alternating | 7950 | 54.7 % | 40 % |
| duet | 2490 | 17.1 % | 30 % |
| wandering | 2678 | 18.4 % | 20 % |
| sparse | 1411 | 9.7 % | 10 % |

A first hearing with no quick robot able to give it (so a slow one does): 7754 of 14529 (53.4 %). A world's share of
spans that fell back: median 14.7 % (p10 10.1 % to p90 19.5 %; most 23.5 %).

At Light, 497 span starts (3.3 %) have nobody in the sounding four able to sing even alternating: the four sounding
robots all leave inside the next two measures (a company recalled together on one bar line holds all four places).
The engine then has no singer and asks again on the next measure, as feature A does.

### Gate A (2026-11-29): not read by Crawford; built past with nothing moved

Crawford's prompt for this session: "Implement each task in each phase ... i won't be around for quite a while so
don't wait for me for checkpoints or gates, just keep going." So Gate A was not put to him and nothing was moved:
the weights stay 4:3:2:1, `TUNE_WANDER_PRIMARY_ODDS` 2/3, and B1 to B16 as written. My call, his to undo. What the
tables put to him when he reads them:

- **Two robots in three are slow** (67.1 %), because every tune now holds a note of one or two sixteenths, so quick
  first keeps most robots off the first hearing, and 39 % (Full) to 53 % (Light) of first hearings still go to a
  slow robot because no quick one is out. B5's test may be stricter than "slow" means to his ear.
- **Duet clashes** a mean 12.5 % of the secondary's sounding sixteenths (a fifth of worlds over 25 %); worst worlds
  named above for Gate B.
- **The fallback reshapes the mix** at Light: duet heard on 17 % of spans, not 30 %, alternating 55 %. At Full the mix
  is close to the draw (alternating 45 %, duet 26 %).
- **The secondary alone opens on silence** in 72 of 121 worlds, a median two sixteenths.

### Checkpoint B (2026-11-29)

Commits since Checkpoint A: 09bd8c1e (Task 9), 3d2302c9 (Task 10), and this checkpoint's commit.

- **Suite:** 371 files, 15,276 passed, 2 skipped, 0 failed, 265.8 s. `build:types` clean; `lint` 0 errors (the 4
  standing warnings and the Babel note); `npm run build` clean.
- **The first full run failed 3 cases, all in `AudioEngine.tune.test.ts`, one cause:** Task 10's parity case (400
  measures of eight worlds) takes ~4.7 s alone, so it passed at Task 10's own verification but ran past Vitest's
  5 s default in the full run. Its loop went on calling `vi.resetModules()` after the timeout, so the next two cases
  in the file read an undefined `Tone.Gain` mock. Fixed by giving the case its own `30_000` timeout (the repo's
  convention, as in `stationGem.test.ts`); nothing under `src/` but the test moved.
- **Nothing heard has changed:** Task 10's parity case (cast, bar, clear and the dip equal feature A's lead on every
  measure read) passes, and feature A's 132 `tuneLeadAt` cases in `AudioEngine.test.ts` pass unchanged.
- **Gate A read after the build:** Crawford's "i looked through stuff, so far we're good to go i think" keeps the
  weights, `TUNE_WANDER_PRIMARY_ODDS` and B1 to B16 as written.

### Tasks 11–14: the presentations heard (2026-11-29)

Built on `feature/world-melody-b`. Commits: 200cd68e (Task 11, quick first), 2d143be6 (Task 12, duet and the
fallback), 01aa5497 (Task 13, wandering and `canSing` by the part's length), 8757d95c (Task 14, sparse). One commit
a task, as the plan asks; each commit's own message carries what it moved, what it pinned anew, and which cases
outside the moved "however slow" block broke under the live change and why (`spanStart`'s Task 12 guard, `setUpRamps`
needing the same guard at Task 14, the `?tune=always` dial-0 case excepting a sparse span's middle bars).

Each task's suite ran green at its own commit (`AudioEngine.test.ts` and `AudioEngine.tune.test.ts` together, then
the full suite before committing): Task 11, 627 tests; Task 12, 371 files/15,281 tests; Task 13, 371 files/15,285
tests; Task 14, 371 files/15,287 tests (one run's `vitest-worker` IPC timeout was infra noise, confirmed by a clean
rerun). `build:types`, `lint` (the 4 standing warnings) and `build` clean at every commit.

**The live world changed at Task 11,** as the plan names it: quick robots now lead a span's first hearing before
slow ones, and the moved "however slow" cases (plus one case outside that block, the `?lead=3` fallback test) are
re-pinned to the new rule in each commit's message.

### Task 15: the cost of a step (2026-11-29)

**What was run.** A throwaway `vite-node` script in the session's scratchpad (`task15-run.ts`, not committed), in
feature A's Task 24 method: one fixed fleet of twelve robots (six freelancers, two companies of three; melodies from
`generateMelodyForRobot`, every draw seeded), registered with `registerMelody`, read over measures 1 to 1,500, every
step (24,000 steps a run). No `AudioEngine.ts`, no Tone, no store: only `entriesForStep`, `paletteForMeasure` and
`getBand` are touched, as Task 24's script was. Three arms in one process: **A**, no cast (as Task 24's dial-0 arm);
**B**, a duet cast (two parts, the cycle's second bar: the first singing the primary, the second the secondary);
**C**, a wandering cast (one part, singing the primary). A warm-up run then seven timed runs a round, the median
kept; the script was run six times (six rounds, as the task's own count), `npx vite-node --root <repo> task15-run.ts`,
Node v24.19.0.

| Round | A: no cast | B: duet's second bar | C: a wandering bar | B less A | C less A |
|---|---|---|---|---|---|
| 1 | 2.85 µs (2.76–2.97) | 5.42 µs (5.14–6.10) | 4.06 µs (3.97–4.51) | 2.58 µs | 1.22 µs |
| 2 | 2.74 µs (2.71–2.75) | 5.09 µs (5.01–5.24) | 3.88 µs (3.79–4.12) | 2.35 µs | 1.15 µs |
| 3 | 2.74 µs (2.72–2.79) | 5.15 µs (5.07–5.22) | 3.98 µs (3.86–4.27) | 2.41 µs | 1.23 µs |
| 4 | 2.80 µs (2.70–3.06) | 5.19 µs (5.13–5.28) | 4.13 µs (3.89–4.46) | 2.39 µs | 1.34 µs |
| 5 | 2.79 µs (2.67–2.93) | 5.90 µs (4.95–6.90) | 4.11 µs (3.88–4.30) | 3.11 µs | 1.32 µs |
| 6 | 2.92 µs (2.79–3.24) | 5.50 µs (5.04–11.68) | 4.43 µs (3.81–5.20) | 2.58 µs | 1.50 µs |

- **Wandering is under the bar:** the median of the six "C less A" is 1.28 µs (1.19 to 1.41 µs across any two
  adjacent of the sorted six), against spec §5.5's 2 µs over A.
- **Duet's second bar misses the bar:** the median of the six "B less A" is 2.50 µs, over the 2 µs allowance.
  Rounds 5 and 6 are the noisiest (B's own spread 4.95–6.90 and 5.04–11.68, against 0.1–0.3 µs in the other four);
  dropping them still leaves a median of 2.40 µs (rounds 1–4) over the bar, so this is not read as disturbed-round
  noise the way Task 24's round 2 was. The read: a duet cycle's second bar asks `tuneOnStep` for two robots where
  alternating and wandering ask it for one, so it is the add-a-robot cost (close to Task 24's measured 0.6 µs for
  one) doubled and then some, not a cost unique to this slice's code. **Flagged, not fixed** (spec §5.3's acceptance
  allows a flagged miss); a cheaper `tuneOnStep` for the second-robot case is open for Crawford's call, not this
  slice's scope (Open Questions).
- **Absolute levels are not comparable to Task 24's** (11.9–12.7 µs there, 2.7–3.2 µs for arm A here): Node v24.19.0
  here against Task 24's run, a different day's machine state, not a regression.

### Checkpoint C (2026-11-29)

- **Suite:** 371 files, 15,287 passed, 2 skipped, 0 failed (after Task 14's commit). `build:types` clean; `lint` 0
  errors (the 4 standing warnings and the Babel note); `npm run build` clean.
- **Every later carrying span is heard as its draw or, as alternating, when it could not be cast:** Tasks 11–14's own
  describes in `AudioEngine.tune.test.ts` pin each presentation's shape and its fallback; the 400-measure parity run
  (Task 10) now excludes every span drawn duet, wandering or sparse, which are the newer describes' own. Span 0 is
  alternating (Task 10's first case, unchanged).
- **Not reviewed with Crawford:** built past, as Checkpoints A and B were, on his "don't wait for me for checkpoints
  or gates, just keep going." His read is still open, same as Gate A's.

### Tasks 16–17: the listening switch, and the engine reads it (2026-11-29)

Built on `feature/world-melody-b`. Commits: 73110f11 (Task 16, `?tune=<presentation>`), c6f59c33 (Task 17, the engine
reads it). `parseTuneParam` now reads `?tune=` as always with no named presentation, as always with one of the four
names (`TUNE_PRESENTATIONS`, case-insensitive), or off (an unknown name, `?tune=solo`, included); `readTuneSwitch`'s
`TuneSwitch` gains a `presentation` field beside `always` and `lead`, and `getTunePresentationOverride` hands it on,
dev-server-only as the other two are. `tunePlaceAt`'s `always` parameter takes that name in place of `true`: every
span, span 0 included, then draws the named presentation instead of its own roll, carries the tune and sits nowhere
in the clear; plain `true` leaves each span drawing as it is. `AudioEngine.ts`'s `castIn` hands the named
presentation in ahead of the plain flag, so the cast and its fallback run exactly as Tasks 11–14 built them — no
change to either task's logic, only to what `tunePlaceAt` is asked.

Suites: Task 16, 371 files/15,289 tests; Task 17, 371 files/15,294 tests. `build:types`, `lint` (the 4 standing
warnings) and `build` clean at both commits.

### Task 18: the listening list = Gate B (2026-11-29) — answered 2026-11-30 (see "Gate B" below)

**The list is built and confirmed programmatically; Crawford has not listened.** This is the gate the plan itself
calls a stop for his ear (spec §5.4), unlike Checkpoints A–C, which his "don't wait for me for checkpoints or gates"
let Claude build past. There is no human ear to build past here, so Task 19 (what Gate B moves) stays open behind it.

**The list, for him:**

| World | `&tune=alternating` | `&tune=duet` | `&tune=wandering` | `&tune=sparse` |
|---|---|---|---|---|
| Kryndara | `?seed=Kryndara&x=0&y=-40&tune=alternating` | `&tune=duet` | `&tune=wandering` | `&tune=sparse` |
| Pelagos | `?seed=Pelagos&x=0&y=80&tune=alternating` | `&tune=duet` | `&tune=wandering` | `&tune=sparse` |
| Halcyon Drift | `?seed=Halcyon+Drift&x=0&y=0&tune=alternating` | `&tune=duet` | `&tune=wandering` | `&tune=sparse` |

(Each row's later three columns are the first column's URL with `tune=alternating` swapped for the name shown.)

**Task 6's duet-clash worlds** (coordinates alone: `worldTune` reads only `x:y`, so the clash is the same under
whichever seed is loaded there — append `&tune=duet` to whatever link opens that `x`, `y` under his usual seed):
most clash `x=-80&y=-160` (worst chord 57.1 %), `x=200&y=160` (worst 58.3 %), `x=0&y=-160` (worst 70.0 %); least
clash `x=200&y=40`, `x=200&y=-80`, `x=200&y=-160` (0.0 % on every chord).

**The phone route:** `npx vite --host`, then his phone on the LAN address it prints; a hard reload first, on both
desktop and phone, so a stale bundle is never what he hears.

**The questions:**
1. Is the tune still one he would know again, in each of the four?
2. Duet: how does the overlap sound — the secondary over the primary's ringing note — and how much does the clash
   bother him, worst-chord worlds included?
3. Wandering: how do the hand-offs sound, and is the new singer's ramp-in audible as a dip then a rise?
4. Sparse: how do its two edges sound, with the long gap of each robot's own melody between?
5. Does he ever hear a slow robot clearly giving a first hearing (quick first's "no quick robot out" case)?
6. Without the switch (the dial alone), does the mix of the four feel right, or does one dominate?

**Verification (programmatic, not his ear):** a throwaway `vite-node` script (`task18-verify.ts`, scratchpad, not
committed) read `tunePlaceAt(worldKey, 0, 0, presentation)` for all twelve world/presentation pairs above and for
the six clash worlds under `duet`: every one gives back that presentation at span 0's measure, with `clear: false`
(B14's "nothing is in the clear"), confirming each link's query would show what its name promises before any
listening happens.

**What is still open:** everything spec §5.4 calls Gate B — "is the tune still one he would know again", duet's
overlap and clash, wandering's hand-offs and ramp, sparse's edges, whether a slow robot is heard leading, and the
mix without the switch — is unanswered. Task 19 ("what Gate B moved") cannot be built: there is nothing yet to
record as moved or kept.

**First listen (2026-11-30), outside the plan.** Crawford's first try: "its still very hard to tell what the melody
is, even on wandering" — robots differ so much in loudness that the tune was lost in the mix. Three changes followed,
none in the spec:

- A flat ×1.4 velocity lift on a tune note (7c4d8409). It was reverted (60321ebe) because velocity is clamped at 1,
  so the lift topped out near +3 dB.
- A red ring on the robot singing the tune, world view only, fading in and out with its part (7ace05c8;
  `useTuneSingerRing`, `tuneSingerEvents`). It is "for now", and not one of ROBOT_DESIGN.md's overlay exceptions.
- A singer bus lift relative to how quiet the robot is (59bc3897; `tuneLift`, `TUNE_LIFT_REFERENCE` 1.8, cap
  +12 dB): its layer-gain sum times how far its attack climbs on its sung notes.

After those changes: "with the new volume changes and red indicator circle i can now say i hear the melody and it
sounds good." Device not stated. The fleet-wide loudness and the bass-register problem behind this went to backlog 96
(`docs/backlog-96-fleet-loudness`). The six questions above, and the phone half, are still open.

### Gate B (2026-11-30): answered on desktop

Crawford answered the six questions on desktop, after the singer lift and the red ring. The phone listen is deferred
on his word: "i don't think i need a phone listen yet, ftr."

| # | Question | His answer | What it moves |
|---|---|---|---|
| 1 | Is the tune one he would know again, in each of the four? | Yes, in all four | Nothing |
| 2 | Duet: the overlap, and the clash on the worst-chord worlds | Good as is | Nothing (B2's ringing note stays) |
| 3 | Wandering: the hand-offs, and the new singer's ramp-in | Smooth, no dip heard | Nothing |
| 4 | Sparse: its two edges, with the gap between | Works well | Nothing |
| 5 | A slow robot giving a first hearing | Heard it, "too smeared" | One rule: Task 19 below |
| 6 | The mix of the four without the switch | Not listened long enough | Nothing yet: the 4:3:2:1 weights stand, and the question stays open for a longer listen |

### Task 19: what Gate B moved (2026-11-30)

**One rule moved: a span only too-slow robots can open carries no tune** (spec §1.5, B17). Asked what should happen
when a slow robot gives a span's first hearing, he chose "no tune that span". As first built, any slow robot counted,
and the Gate A census (Task 7) showed that would silence 39.3 % of spans with every robot out (53.4 % at Light), against
his Gate A call that fewer tune spans was "way too sparse". Claude stopped before committing it and ran the census
again for a cut on how much of the tune the opener ties away. The script is throwaway (`task19-cut.ts`, scratchpad),
the same sim as Task 7's (shift-sim roster, 60 BPM, 2,000 measures, dial 100, 121 worlds). It reproduces Task 7's
5,901 of 15,026 at the 0 % row. Its Light rows count against every span start, including the 497 where nobody can
sing, so its 0 % row reads 51.6 % where Task 7 gave 53.4 %.

Spans silenced when even the least-slow robot able to open the span ties away more than the cut:

| Cut (share of the tune's notes tied away) | Full | Light |
|---|---|---|
| 0 % (any) | 5901 (39.3 %) | 7754 (51.6 %) |
| 25 % | 3732 (24.8 %) | 5725 (38.1 %) |
| **50 % (his pick)** | **1192 (7.9 %)** | **2286 (15.2 %)** |
| 75 % | 349 (2.3 %) | 784 (5.2 %) |

**As built:**

- `tiedAwayShare(tune, floor)` (`worldTune.ts`): the share of the tune's notes a floor ties away.
- `TUNE_OPENER_TIED_AWAY_MAX = 0.5` (`src/constants/index.ts`).
- `tooSlowToOpen` and a three-way `quickFirstOrder` (quick, then slow within the cut, then too slow) in
  `AudioEngine.ts`, so a slow opener is the least smeared one.
- `spanOpener` decides at the span's first read whether the span can be opened: 'open', 'tooSlow' or 'none'.
  - 'tooSlow' is kept as no tune for the whole span. A quick robot that comes out mid-span waits for the next span.
  - 'none' (nobody able at all) decides nothing, and the next measure asks again, as feature A does.
  - The `?lead=` robot opens a span however slow.

**Tests:**

- RED: `AudioEngine.tune.test.ts`'s Gate B describe (every robot too slow: no cast and no dip on any measure; a slow
  robot within the cut opens ahead of too-slow robots earlier in the order; decided once per span; `?lead=` wins) and
  `worldTune.test.ts`'s `tiedAwayShare` cases.
- Re-pinned to the rule:
  - Task 11's "with no quick robot able to sing, the first slow robot in the order leads" is now "with only robots too
    slow to open it able to sing, the span carries no tune".
  - Task 11's "keeps the cycle's lead though a robot is made quick mid-cycle" now opens with a quick lead, then swaps
    the speeds mid-cycle.
  - The singer-lift slow-attack case and feature A's "a slow lead ties away the short notes" (`AudioEngine.test.ts`)
    name their slow lead with `?lead=`.
- Everything else is unchanged.

Before the rule, Claude also built three changes outside the plan, on Crawford's asks after his first listen (above):
the red singer ring, the singer bus lift, and the reverted velocity lift. The ring is "for now"; the lift's
`TUNE_LIFT_REFERENCE` (1.8) and +12 dB cap are first cuts, untuned by ear.
