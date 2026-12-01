# Implementation Plan: The World Melody, feature C — the chorus presentations and harmony parts

Source spec: [docs/specs/WORLD_MELODY_C.md](../specs/WORLD_MELODY_C.md) (approved by Crawford, 2026-12-01, with every
default of its ten open questions: "this is all fine"). Source intent:
[docs/intent/world-melody-c.md](../intent/world-melody-c.md). Roadmap
[95](../todo/roadmap.md#95-the-world-melody-a-tune-each-world-keeps-sung-by-its-robots): what is left of its second
feature (the three chorus types) and its third (harmony parts), as one piece of work. Feature B's plan,
[WORLD_MELODY_B.md](WORLD_MELODY_B.md), is the model and the record of what this stands on; its §8 and the loudness
floor's ([ROBOT_LOUDNESS_FLOOR.md](../specs/ROBOT_LOUDNESS_FLOOR.md)) above all.

**Status:** written 2026-12-01; nothing built. Every **(code)** fact below was read on `docs/world-melody-c` (on `main`
at fbde2f66) the day the plan was written. The build branch is `feature/world-melody-c`, from `main` once this plan,
the intent and the spec are on it (spec §6).

## Overview

A company out together sings the tune as one body, in roles: a lead on the melody as written, a second chair two chord
notes away (mostly), a third chair three to five, more members round robin. Three chorus presentations join the span's
draw (static, growing, mixed), wandering rolls one bar in three to a lone second-chair part, and the mix gains a third
tier (the lead lifted, the chairs exempt and at their own level, the fleet dipped). Twenty-six tasks in six phases:

1. **The pure reads** (Tasks 1–10). `chordLadder` in `harmonySystem.ts`; the chair (`tuneChair`, `chairInterval`,
   `chairSlot`) and `singersTune`'s part in `worldTune.ts`; the engine's guard for a drawn name it has no cast for; the
   seven draws and the switch's three new names; the list of parts; wandering's second draw; the growing chorus's
   arithmetic and the deal; `tuneChorusAt`. **The live world's draws change at Task 6** (which spans draw what); every
   cast is still B's, and nothing heard on a cast span changes.
2. **The numbers** (Tasks 11–13). The runs over the 121 sim worlds, then **Gate A**. What he moves is pinned.
3. **The parts in the registry, and the lifted set** (Tasks 14–15). Nothing heard differently: every part cast is
   still a lead, so the registry plays today's bars and the lifted set equals today's singing set.
4. **The choruses heard** (Tasks 16–21). Static (**the live world changes at Task 16**), the deal's keep, growing,
   mixed, wandering's lone part, each honouring its draw from its own commit; a chorus draw not yet built still plays
   as alternating. The cost is measured at the end.
5. **His ear** (Tasks 22–23). The listening list, then **Gate B**.
6. **Docs** (Tasks 24–26).

Two gates stop for Crawford: **Gate A** after Task 12 and **Gate B** at Task 22.

The plan lives here and not in `tasks/plan.md`: the repo keeps a plan beside its spec in `docs/tasks/`, from
`TASK_TEMPLATE.md` (CLAUDE.md), and the skill's default path gives way to that.

## Architecture Decisions

- **Resolves spec Q1–Q10 with their defaults** (Crawford, 2026-12-01, "this is all fine"): weights 4:3:3:2:2:2:1 in
  the order alternating, duet, growing, static, mixed, wandering, sparse (C6); no room falls toward the lead in the
  chair's own direction (C3); the ladder is the chord's distinct notes in pitch order, no wrap (C1); peels spread
  evenly over the span's statements (C9); a leaver's role dealt again from that measure, a mixed company gone leaves
  its bar unsung (C16, C17); the lone part lifted (C19); CLAUDE.md's line names the seven and the parts, wording shown
  before its commit (Q7, Task 26); the chorus's company is the first castable by the quick-first order (C13); mixed
  falls back to alternating (C15); the cost bar is 1.5 µs a step per singing part, a miss flagged as B's was (Q10).
- **The engine's guard lands before the draw grows (Task 5 before Task 6).** Today `presentationFor`'s last branch is
  sparse (code), so a span drawn `growing` would be cast as sparse the moment `TUNE_PRESENTATIONS` grew. Task 5 names
  sparse explicitly and decides alternating for any other name, so from Task 6 a chorus draw plays as alternating until
  its own task, as B's unbuilt presentations did.
- **The live world's draws change at Task 6, before Gate A.** Seven weights redraw every later span (pre-v1: no clause
  keeps the old draws, spec §1.5), so which spans are duet, wandering or sparse moves, and the chorus draws play as
  alternating. No note of any cast span changes, no bus target moves for a given cast, and Gate A's census (Task 12)
  needs the seven-way draw to count the mix. B's Phase 1 changed nothing live; this one changes the draw alone, and
  Checkpoint A says so.
- **The list of parts is its own task (Task 7), with parity.** `TuneParts { first, second }` becomes
  `readonly TunePartOn[]` with a `role`; the four casts read `parts[0]` and `parts[1]` where they read `first` and
  `second`. The 132 `tuneLeadAt` cases and every B case pass unchanged. The casts hand `sings` on and not the role until
  the task that plays it (Task 16 for a chorus, Task 20 for wandering), so no part reaches the registry with a chair
  role before the registry can play one.
- **The lifted set lands before the first chorus (Task 15 before Task 16).** `singerLifts` is handed `liftedIdsOf(cast)`
  in place of `singingIdsOf(cast)`; its rest is already "everyone not in the set handed in" (code), so the chairs fall
  into the rest with no other change. On B's casts every part is a lead, so the lifted set equals the singing set and
  nothing moves. Had the static chorus landed first, one commit would have lifted the chairs.
- **An unpeeled chair is cast on `role: 'lead'` with `lifted: false`.** The registry reads the role to pick the bar
  (an unpeeled chair sings the melody as written, C10), and `liftedIdsOf` reads `lifted !== false`, so a doubled lead
  (four members or more, spec §1.10) is lifted and an unpeeled chair is not. The spec's `TunePart` names `role` alone;
  the second field is **Claude's, not ruled on** (Open Questions), added in Task 15 and read nowhere else.
- **The deal is kept per slot and dealt again whole on a leaver.** `byCycle` keys are
  `` `${company}:${slot}@${cycleStart}` `` (spec §4); when any kept slot's robot no longer `stillLeads`, every slot of
  that company's cycle is dealt again over the members able at that measure (C16), so the lead stays filled and the
  roles stay round robin. The cap becomes `TUNE_CYCLES_KEPT × MAX_ROBOTS` and `TUNE_PARTS_MAX` goes.
- **The span memo keeps a decision, not a name.** `bySpan` holds `{ presentation, companies, chairs } | null`; `castOn`
  reads its `presentation`. `killAll` drops it as today.
- **The chorus logic lives beside the four casts in `AudioEngine.ts`.** Feature A's review proposed moving the lead and
  dip logic into `audioEngine/`; that is Crawford's call and not this feature's. Tasks 16–20 add functions beside
  `castDuet`, no file move.
- **`chairSlot` finds the lead's rung by pitch class.** `tuneOnChord` gives first slots, which the ladder holds, but a
  slot written for a test may be a repeat (chord 0's slot 5 is a second C, code), so the rung is the one whose slot
  shares the lead slot's pitch class (spec §5.1: "a chord written for the test with repeats moves by classes, not
  slots").
- **`tuneChair` is unkept; the registry's keep covers the hot path.** As B's wandering roll constructs its `alea` per
  read, `tuneChair` draws on each call; `tuneOnStep` keeps the built bar per role (C18), so a step reads a kept map.
  Task 21 measures what a chorus costs a step.
- **The switch needs no parser change, and its test is RED in Task 6.** `parseTuneParam` reads any name in
  `TUNE_PRESENTATIONS` (code), `tunePlaceAt` takes the name, `castIn` hands it in. So `?tune=static` works the moment
  the list grows, and the only RED moment for its `debugParams.test.ts` cases is Task 6's commit, where they land.
- **The runs model the cast in the script from the pure reads,** as B's Tasks 6 and 7 did: the shift sim's robots out,
  `canSing` as out-and-not-leaving, too slow by `tiedAwayShare` at the band's top, companies by `companyId`, the Light
  rows through `reconcileSounding` in arrival order, four places (C20).
- **`AudioEngine.tune.test.ts` keeps its harness.** Its `setUp` takes a roster, so a mixed case hands it two companies
  of two or three; its `TOO_SLOW_ATTACK` makes a company too slow. No new mocks but one: Task 5 mocks
  `getTunePresentationOverride` to hand the engine a name it has no cast for.

## Dependency Graph

```
Task 1 (chordLadder) ── Task 2 (tuneChair, chairInterval) ── Task 3 (chairSlot) ── Task 4 (singersTune's part)
                                                                                            │
Task 5 (engine guard) ── Task 6 (seven draws, switch names) ── Task 7 (list of parts) ── Task 8 (wandering's 2nd draw)
                                                                        │
                                                        Task 9 (statements, fits, peels, deal) ── Task 10 (tuneChorusAt)
                                                                        │
            Task 11 (run: intervals, no room; needs 4) ── Task 12 (run: casting, room, lone part; needs 6, 8, 9)
                                                                        │
                                                            Gate A ── Task 13 (picks pinned)
                                                                        │
                      Task 14 (registry roles; needs 2, 4, 7) ── Task 15 (lifted set; needs 7)
                                                                        │
      Task 16 (static cast) ── Task 17 (the keep, the tiers) ── Task 18 (growing) ── Task 19 (mixed) ── Task 20 (lone part) ── Task 21 (cost)
                                                                        │
                                  Task 22 (listening list = Gate B) ── Task 23 (what Gate B moved)
                                                                        │
                                                        Tasks 24, 25, 26 (docs)
```

## Task List

Every task names its **Proof**: **RED test** for behaviour, **Run** for a measurement written into Results, **Read**
for docs. Only a RED-test task lists a `*.test.ts`. Mutants named in a task are run by hand (the scratch harness of
A's and B's builds, rebuilt if gone) and listed in Results, each killed or argued equivalent.

### Phase 1: The pure reads (nothing plays differently)

- [ ] **Task 1: `harmonySystem.ts` — `chordLadder(palette)`**

  **Description:** Spec §1.3, C1. A chord's distinct pitch classes, lowest to highest from C, each as the first slot of
  the palette that holds it: a list of slot indices, four to six long on today's table. No wrap, no octave: a rung past
  either end does not exist. Beside `stepInPalette`, which walks the same classes (code: it sorts `classes` by pitch
  class and keeps the first spelling); `chordLadder` keeps the first slot instead. No caller yet.

  **Proof:** RED test — `src/engine/harmonySystem.test.ts`.

  **Acceptance criteria:**
  - [ ] Each of today's twelve chords gives four to six rungs; every rung's note is a distinct pitch class; the rungs
        rise in pitch class; each rung is the first slot holding its class (the twelve read through `paletteForMeasure`
        so the test holds no copy of the table).
  - [ ] A chord written for the test with a class repeated later in the palette keeps the earlier slot; a chord of one
        class gives one rung.
  - [ ] Mutant: the last slot kept for a repeat.

  **Verification:**
  - [ ] `npx vitest run src/engine/harmonySystem.test.ts` passes.
  - [ ] `npm run build:types`, `npm run lint` clean.

  **Dependencies:** None.

  **Files:** `src/engine/harmonySystem.ts`, `src/engine/harmonySystem.test.ts`

  **Estimated scope:** XS

- [ ] **Task 2: `worldTune.ts` — `TuneRole`, `TuneChair`, `tuneChair`, `chairInterval`**

  **Description:** Spec §1.3, §1.4, C2. `TuneRole = 'lead' | 'second' | 'third'`. `tuneChair(worldKey, robotId,
  noteCount)` makes `` alea(`${worldKey}:tune:chair:${robotId}`) `` and takes `1 + noteCount` draws: the first under
  `TUNE_CHAIR_UP_ODDS` (1/2) says up, then one roll a tune note in start order, used or not. `chairInterval(role, roll)`
  reads a roll against the role's table: second 2 under 0.90, 1 under 0.97, 0 otherwise; third 3 under 0.35, 4 under
  0.60, 5 otherwise, a roll on a boundary going to the later interval (as `presentationOfDraw` reads a boundary).
  `TUNE_CHAIR_UP_ODDS`, `TUNE_SECOND_CHAIR_ODDS = [0.9, 0.07, 0.03]`, `TUNE_THIRD_CHAIR_ODDS = [0.35, 0.25, 0.4]` in
  `src/constants/index.ts` beside the `TUNE_*` constants. No caller yet.

  **Proof:** RED test — `src/engine/worldTune.test.ts`.

  **Acceptance criteria:**
  - [ ] `tuneChair` gives `rolls` of exactly `noteCount` draws; the same key and robot give the same chair twice; two
        robots of one world differ; over 4,000 ids the share of `up` sits within two points of 50 %.
  - [ ] `chairInterval('second', r)` is 2 at 0.89, 1 at 0.90 and 0.96, 0 at 0.97 and 0.99; `chairInterval('third', r)` is
        3 at 0.34, 4 at 0.35 and 0.59, 5 at 0.60 and 0.99; over 4,000 even rolls the shares sit within two points of
        90 / 7 / 3 and 35 / 25 / 40.
  - [ ] Mutants: the direction read from the second draw; a table's running sums off by one share; the two tables
        swapped.

  **Verification:**
  - [ ] `npx vitest run src/engine/worldTune.test.ts` passes.
  - [ ] `npm run build:types`, `npm run lint` clean.

  **Dependencies:** None.

  **Files:** `src/constants/index.ts`, `src/engine/worldTune.ts`, `src/engine/worldTune.test.ts`

  **Estimated scope:** S

- [ ] **Task 3: `worldTune.ts` — `chairSlot(palette, lead, interval, up)`**

  **Description:** Spec §1.3, C3, C4. From the lead's rung (the rung of `chordLadder` whose slot shares the lead slot's
  pitch class, Architecture Decisions), `interval` rungs up or down; where there is no room, the interval falls by one
  in the same direction until it fits, down to the lead's own slot. The result is a `ChordSlot` whose `noteIndex` is the
  rung's slot and whose `octaveShift` is the lead's (a move along the ladder never changes the octave). Pure, in
  `worldTune.ts` beside `tuneOnChord`. No caller yet.

  **Proof:** RED test — `src/engine/worldTune.test.ts`.

  **Acceptance criteria:**
  - [ ] On a five-rung chord, two up from the bottom rung is the third rung's slot; five up from the second rung falls to
        three (the top); any interval up from the top rung, or down from the bottom, gives the lead's own slot; the
        lead's `octaveShift` is kept on every result.
  - [ ] A chord written for the test with repeats moves by classes: a lead on a repeat slot moves from its class's rung,
        and the result is always a first slot.
  - [ ] Mutants: the fall in the other direction; the fall stopping one short of the lead; the shift reset to 0.

  **Verification:**
  - [ ] `npx vitest run src/engine/worldTune.test.ts` passes.
  - [ ] `npm run build:types`, `npm run lint` clean.

  **Dependencies:** Task 1.

  **Files:** `src/engine/worldTune.ts`, `src/engine/worldTune.test.ts`

  **Estimated scope:** XS

- [ ] **Task 4: `worldTune.ts` — `singersTune`'s part**

  **Description:** Spec §1.3, §4. `singersTune(tune, palette, singer, part?)` gains an optional fourth argument
  `{ role: 'second' | 'third'; chair: TuneChair }`. With it, each kept note's slot (`sungNotes` at the singer's floor,
  as today) is `chairSlot(palette, slots[index], chairInterval(part.role, part.chair.rolls[index]), part.chair.up)`,
  indexed by the tune note, not the kept note; the octave is the chair's own middle moved by the returned shift where
  that stays inside its range (A12's rule, code: `moved >= lowest && moved <= highest ? moved : middle`). Without a
  part, today's events, object for object. The 121-world sweep in `worldTune.worlds.test.ts` holds the invariants.

  **Proof:** RED test — `src/engine/worldTune.test.ts`; `src/engine/worldTune.worlds.test.ts`.

  **Acceptance criteria:**
  - [ ] A part's events have the lead's `id`, `startStep` and `sixteenths` at the same floor, bar for bar; each
        `noteIndex` is `chairSlot`'s for that note's roll; a slow chair's kept notes read the kept notes' own rolls
        (a tune and a chair written so the rolls differ by note).
  - [ ] Without a part the events equal today's (the existing `singersTune` cases pass unchanged).
  - [ ] Over the 121 sim worlds, both roles, both directions, every one of the twelve chords: every event's `noteIndex`
        is 0 to 7 and a slot of the chord; at floors 1 to 7 a chair's events have the lead's starts and lengths; a
        chair note's pitch class is the lead's only where the interval was 0 or there was no room.
  - [ ] Mutants: the roll indexed by kept note; the interval read against the other role's table; the chair's octave
        taken from the lead's range.

  **Verification:**
  - [ ] `npx vitest run src/engine/worldTune.test.ts src/engine/worldTune.worlds.test.ts` passes.
  - [ ] `npm run build:types`, `npm run lint` clean.

  **Dependencies:** Tasks 2, 3.

  **Files:** `src/engine/worldTune.ts`, `src/engine/worldTune.test.ts`, `src/engine/worldTune.worlds.test.ts`

  **Estimated scope:** S

- [ ] **Task 5: `AudioEngine.ts` — a drawn name the engine has no cast for plays as alternating**

  **Description:** Architecture Decisions. `presentationFor`'s last branch (code, the `else` that decides sparse)
  becomes an explicit `'sparse'` branch, and any other name decides `'alternating'` for the span. `spanOpener`'s length
  for such a name is already `TUNE_BARS` (code: its `else`). Nothing else moves; this is the guard Task 6 stands on.

  **Proof:** RED test — `src/engine/AudioEngine.tune.test.ts`: `getTunePresentationOverride` mocked to hand the engine
  a name it has no cast for (`'growing' as TunePresentation`, a type the list does not yet hold); the span is cast as
  alternating, not sparse.

  **Acceptance criteria:**
  - [ ] Under the mocked name every span is cast as alternating: `MeasureCast.presentation` is `'alternating'` and the
        cast is `castSingle`'s on every measure of the first span.
  - [ ] Under `?tune=sparse` the span is still cast as sparse (B's cases pass unchanged).

  **Verification:**
  - [ ] `npx vitest run src/engine/AudioEngine.tune.test.ts` passes.
  - [ ] `npm run build:types`, `npm run lint` clean.

  **Dependencies:** None.

  **Files:** `src/engine/AudioEngine.ts`, `src/engine/AudioEngine.tune.test.ts`

  **Estimated scope:** XS

- [ ] **Task 6: `tunePresentation.ts` — seven presentations, and the switch's three new names**

  **Description:** Spec §1.5, §1.11, C6. `TunePresentation` and `TUNE_PRESENTATIONS` grow to seven in the order
  alternating, duet, growing, static, mixed, wandering, sparse; `TuneChorus = 'growing' | 'static' | 'mixed'`;
  `TUNE_PRESENTATION_WEIGHTS` becomes `[4, 3, 3, 2, 2, 2, 1]`. The draw and its stream are B's; span 0 is alternating.
  `parseTuneParam` follows the list with no edit (code), so `?tune=static`, `growing` and `mixed` read as
  always-with-that-presentation from this commit, and their `debugParams.test.ts` cases are RED here. **The live
  world's draws change at this commit;** every chorus draw plays as alternating (Task 5).

  **Proof:** RED test — `src/engine/tunePresentation.test.ts`; `src/utils/debugParams.test.ts`.

  **Acceptance criteria:**
  - [ ] Span 0 is alternating at every key; over 4,000 keys the seven shares sit within two points of 23.5, 17.6, 17.6,
        11.8, 11.8, 11.8 and 5.9 %; the same span draws the same presentation at every dial above 0.
  - [ ] `parseTuneParam` reads each of the three new names, in any case, as always with that presentation; the four
        names and `always` as today; `?tune=solo` as off; `readTuneSwitch` reads every name as off with `dev` false.
  - [ ] B's four-presentation cases in `tunePresentation.test.ts` that pinned shares move to the seven in this commit,
        named in the commit message; every other case passes unchanged.
  - [ ] Mutant: the running sums off by one weight (a draw written to land on each of the six boundaries).

  **Verification:**
  - [ ] `npx vitest run src/engine/tunePresentation.test.ts src/utils/debugParams.test.ts src/engine/AudioEngine.tune.test.ts`
        passes (Task 5's case now reads a real name).
  - [ ] `npm run build:types`, `npm run lint` clean.

  **Dependencies:** Task 5.

  **Files:** `src/constants/index.ts`, `src/engine/tunePresentation.ts`, `src/engine/tunePresentation.test.ts`,
  `src/utils/debugParams.test.ts`

  **Estimated scope:** S

- [ ] **Task 7: `tunePresentation.ts` — `TuneParts` as a list with roles; the engine reads the list**

  **Description:** Spec §4, C5. `TunePartOn` gains `role: TuneRole`; `TuneParts` becomes `readonly TunePartOn[]` in
  casting order (alternating one, duet two, wandering one, sparse none or one), each with role `'lead'`;
  `tunePartsAt`'s `presentation` is `Exclude<TunePresentation, TuneChorus>`. In `AudioEngine.ts` the four casts read
  `parts[0]` and `parts[1]` where they read `first` and `second` (code: `castSingle`, `castDuet`, `castWandering`,
  `castSparse`), and still build `{ robotId, sings }` with no role (Architecture Decisions). A refactor with parity.

  **Proof:** RED test — `src/engine/tunePresentation.test.ts`: `tunePartsAt` gives a list, each part with role lead,
  in B's order and with B's `sings`.

  **Acceptance criteria:**
  - [ ] Alternating gives one part, duet two (first then second), wandering one, sparse none or one, with B's `sings`
        and `cycleStart` on every measure B's tables read, each with `role: 'lead'`.
  - [ ] Every case in `AudioEngine.tune.test.ts` and all 132 `tuneLeadAt` cases in `AudioEngine.test.ts` pass unchanged;
        no `TunePart` handed to the registry carries a role.
  - [ ] Mutant: duet's two parts listed second first.

  **Verification:**
  - [ ] `npx vitest run src/engine/tunePresentation.test.ts src/engine/AudioEngine.tune.test.ts src/engine/AudioEngine.test.ts`
        passes.
  - [ ] `npm run build:types`, `npm run lint` clean.

  **Dependencies:** Tasks 2 (`TuneRole`), 6.

  **Files:** `src/engine/tunePresentation.ts`, `src/engine/tunePresentation.test.ts`, `src/engine/AudioEngine.ts`

  **Estimated scope:** S

- [ ] **Task 8: `tunePresentation.ts` — wandering's second draw**

  **Description:** Spec §1.7, C12. `TUNE_WANDER_PART_ODDS = 1 / 3` in `src/constants/index.ts`. For a bar after the
  span's first, the **second** draw of `` alea(`${worldKey}:tune:wander:${index}:${barOfSpan}`) `` under the odds gives
  the bar's one part `role: 'second'`, else `'lead'`; its `sings` is the first draw's as B's. Bar 0 is always lead. The
  engine's `castWandering` still hands `sings` on and not the role (until Task 20), so nothing heard changes.

  **Proof:** RED test — `src/engine/tunePresentation.test.ts`.

  **Acceptance criteria:**
  - [ ] Bar 0's role is lead at every key; over 4,000 later bars the share of `second` sits within two points of
        33.3 %; the same bar gives the same role on a second read.
  - [ ] Every later bar's `sings` equals B's (the first draw alone decides it): the existing wandering cases pass
        unchanged.
  - [ ] Mutant: the second draw read first (which changes `sings`).

  **Verification:**
  - [ ] `npx vitest run src/engine/tunePresentation.test.ts src/engine/AudioEngine.tune.test.ts` passes.
  - [ ] `npm run build:types`, `npm run lint` clean.

  **Dependencies:** Task 7.

  **Files:** `src/constants/index.ts`, `src/engine/tunePresentation.ts`, `src/engine/tunePresentation.test.ts`

  **Estimated scope:** XS

- [ ] **Task 9: `tunePresentation.ts` — `spanStatements`, `growingFits`, `chairsPeeled`, `dealRoles`**

  **Description:** Spec §1.6, §1.8, C7, C8, C9. `spanStatements(length) = floor((length + CYCLE − TUNE_BARS) / CYCLE)`
  with `CYCLE` the existing `CYCLE_MEASURES` (4). `growingFits(C, K)` is `C >= K + 2`. `chairsPeeled(cycleIndex, C, K)`
  counts the chairs `j` (1 to `K`) whose peel, `round(j × C / (K + 1))`, is at or before `cycleIndex`. `dealRoles(members)`
  deals lead, second, third, lead, … over the ids in order. All pure; no caller yet.

  **Proof:** RED test — `src/engine/tunePresentation.test.ts`.

  **Acceptance criteria:**
  - [ ] `spanStatements`: 1 for 2, 3, 4 and 5 bars; 2 for 6; 4 for 14; 0 for 1. `growingFits`: false at `C = K + 1`, true
        at `K + 2`, for `K` 1 to 4.
  - [ ] `chairsPeeled`: `K = 1, C = 3` is 0, 0, 1 over the cycles; `K = 2, C = 4` is 0, 1, 1, 2; for every `K` 1 to 4 and
        `C` from `K + 2` to 12 the peels are distinct, none at cycle 0, all by cycle `C − 1`.
  - [ ] `dealRoles`: two members lead, second; three lead, second, third; four lead, second, third, lead; six two of
        each; none gives none.
  - [ ] Mutants: `floor` for `round` in the peels; the deal starting on second; `growingFits` at `K + 1`.

  **Verification:**
  - [ ] `npx vitest run src/engine/tunePresentation.test.ts` passes.
  - [ ] `npm run build:types`, `npm run lint` clean.

  **Dependencies:** Task 2 (`TuneRole`).

  **Files:** `src/engine/tunePresentation.ts`, `src/engine/tunePresentation.test.ts`

  **Estimated scope:** S

- [ ] **Task 10: `tunePresentation.ts` — `tuneChorusAt(place, presentation)`**

  **Description:** Spec §1.6, §4. `TuneChorusOn { cycleStart, cycleIndex, companies }` on alternating's four-bar cycle
  from the span's first measure: `cycleIndex` from 0; static and growing one company, `0`, `1`, `own`, `own`; mixed two,
  `[0, own]`, `[own, 1]`, `[own, own]`, `[own, own]`; a statement that would not finish inside the span (`cycleStart +
  TUNE_BARS > span.end`, as `tunePlaceAt` counts it) is `own` for every company. Pure; no caller yet.

  **Proof:** RED test — `src/engine/tunePresentation.test.ts`.

  **Acceptance criteria:**
  - [ ] Static and growing agree with `place.bar` and `place.cycleStart` on every measure of the 8 test worlds' first
        400 measures (0 or 1 where `bar` is, `own` where it is null), one company; `cycleIndex` is `floor(barOfSpan / 4)`.
  - [ ] Mixed on a span written for the test: A 0 / B own, A own / B 1, both own, both own, then again; the last partial
        cycle of a span of five bars is both own.
  - [ ] Mutant: the mixed companies swapped.

  **Verification:**
  - [ ] `npx vitest run src/engine/tunePresentation.test.ts` passes.
  - [ ] `npm run build:types`, `npm run lint` clean.

  **Dependencies:** Task 6 (`TuneChorus`).

  **Files:** `src/engine/tunePresentation.ts`, `src/engine/tunePresentation.test.ts`

  **Estimated scope:** S

### Checkpoint A: the pure reads
- [ ] `npm run build:types`, `npm run lint`, `npm test` clean.
- [ ] Nothing outside the tests calls `chordLadder`, `tuneChair`, `chairInterval`, `chairSlot`, `singersTune`'s part,
      `tuneChorusAt`, `spanStatements`, `growingFits`, `chairsPeeled` or `dealRoles`; no `TunePart` carries a role.
- [ ] The live world's one change is the draw (Task 6): every cast span is cast as B cast it, and a chorus draw plays
      as alternating (Task 5).
- [ ] Mutants of Tasks 1 to 10 listed in Results, each killed or argued equivalent.
- [ ] Reviewed with Crawford before proceeding.

---

### Phase 2: The numbers (nothing is heard yet)

- [ ] **Task 11: Run — the parts' intervals, and no room**

  **Description:** Spec §5.3's first two rows. Over the 121 sim worlds' tunes, each chair role, both directions, on each
  of the twelve chords, the chair at floor 1 in `[3, 5]`: the share of chair notes a third, fourth or fifth from the
  lead's (by pitch class), a second or tritone, the same note, per role, beside the idea doc's 90.2 % for `stepInPalette`
  ±2; and, per chord and per role and direction, the share of chair notes whose rolled interval had no room and what it
  fell to (the next interval down, or the lead's own note).

  **Proof:** Run — a throwaway `vite-node` script in the scratchpad, `npx vite-node --root <repo> <script>`.

  **Acceptance criteria:**
  - [ ] Both tables are in Results with the date and what the script did.
  - [ ] The chords with the most no-room falls are named, for Gate A.

  **Verification:**
  - [ ] The run's output pasted into Results as written.

  **Dependencies:** Task 4.

  **Files:** `docs/tasks/WORLD_MELODY_C.md`

  **Estimated scope:** S

- [ ] **Task 12: Run — casting at a span's start (Full and Light), growing's room, the lone part**

  **Description:** Spec §5.3's third, fourth and fifth rows. B's Task 7 sim (the shift-sim roster over `SIM_SEED_COORDS`,
  `stepShiftLifecycle` at 60 BPM to 2,000 measures, the dial at 100; Light through `reconcileSounding` in arrival order,
  four places, C20). At each later carrying span's first measure: the drawn presentation under seven weights; how many
  companies have two or more members able to sing a statement, and how many of those have a member not too slow to open
  (`tiedAwayShare` at the band's top against `TUNE_OPENER_TIED_AWAY_MAX`); so how often static or growing can be cast,
  how often mixed can, and the mix of the seven heard after the fallback beside the draw. Growing's room: the
  distribution of `spanStatements` over carrying spans, its median, and the share of spans in which a growing chorus of
  one, two, three and four chairs fits (`growingFits`). The lone part: the share of wandering bars after the first whose
  second draw is under the odds, and how many of those fall on a bar whose previous singer's last note is still ringing
  (B's "secondary alone" count, for the part).

  **Proof:** Run — a throwaway `vite-node` script, as Task 11's.

  **Acceptance criteria:**
  - [ ] The casting tables (Full and Light, drawn beside heard), the growing-room table and the lone-part table are in
        Results with the date and what the script did.
  - [ ] The mix heard sits beside the drawn 4:3:3:2:2:2:1, so he can move the weights from it.

  **Verification:**
  - [ ] The run's output pasted into Results as written.

  **Dependencies:** Tasks 6, 8, 9.

  **Files:** `docs/tasks/WORLD_MELODY_C.md`

  **Estimated scope:** S

### Checkpoint = Gate A: the numbers (stop)
- [ ] `npm run build:types`, `npm run lint`, `npm test` clean (Checkpoint A's run stands if nothing under `src/` moved).
- [ ] Results holds Task 11's and Task 12's tables.
- [ ] **Crawford reads them and keeps or moves** the weights, the chair tables, `TUNE_CHAIR_UP_ODDS`,
      `TUNE_WANDER_PART_ODDS`, the no-room rule (C3), the growing schedule (C7–C9) and §7.1's other rules. Nothing is
      wired or heard yet.

- [ ] **Task 13: The picks, pinned**

  **Description:** Whatever Gate A moved is changed in `src/constants/index.ts` and the spec, the runs it touches are run
  again into Results, and any test naming a moved value moves in the same commit. A moved rule is a task of its own,
  inserted here with its RED test. With nothing moved, this task is a line in Results saying so.

  **Proof:** RED test where a rule moves; otherwise Run.

  **Acceptance criteria:**
  - [ ] The constants are Gate A's, each moved one with his date in its comment.
  - [ ] Results, spec §4 and spec §7 carry the same numbers and rules.

  **Verification:**
  - [ ] `npx vitest run src/engine/worldTune.test.ts src/engine/tunePresentation.test.ts` passes.
  - [ ] `npm run build:types`, `npm run lint` clean.

  **Dependencies:** Gate A.

  **Files:** `src/constants/index.ts`, the test files whose values move, `docs/specs/WORLD_MELODY_C.md`, this file

  **Estimated scope:** XS to S

---

### Phase 3: The parts in the registry, and the lifted set (nothing heard differently)

- [ ] **Task 14: `melodyRegistry.ts` — `TunePart.role`, and `tuneOnStep` with a chair's part**

  **Description:** Spec §1.9, C18. `TunePart` gains `role?: TuneRole` (the lead's when absent). In `entriesOnStep` a part
  on 0 or 1 with a chair role gets that bar of `singersTune(tune, palette, singer, { role, chair })`, the chair being
  `tuneChair(worldKey, robotId, worldTune(worldKey).notes.length)`, kept per bar, chord, octave range, floor, world key
  **and role** (the kept key, code: `` `${bar}:${palette.join(' ')}:${octaveRange.join('-')}:${floor}:${worldKey}` ``,
  gains the role); a lead or a part with no role gets today's entries; `rest`, `own` and no part are as today. No cast
  hands a role on yet, so nothing heard changes.

  **Proof:** RED test — `src/engine/audioEngine/melodyRegistry.test.ts`.

  **Acceptance criteria:**
  - [ ] A part with role second on 0 gets exactly `singersTune(..., { role: 'second', chair })[0]`'s events at its own
        floor and register; the same robot with role third gets a different bar; a lead and two chairs on one step each
        get their own.
  - [ ] A part with no role gets today's entries (every B case passes unchanged); the kept entries are the same objects
        on a second read at the same role and new objects after the role changes.
  - [ ] Mutant: the role left out of the kept key.

  **Verification:**
  - [ ] `npx vitest run src/engine/audioEngine/melodyRegistry.test.ts src/engine/AudioEngine.test.ts` passes.
  - [ ] `npm run build:types`, `npm run lint` clean.

  **Dependencies:** Tasks 2, 4, 7, Gate A.

  **Files:** `src/engine/audioEngine/melodyRegistry.ts`, `src/engine/audioEngine/melodyRegistry.test.ts`

  **Estimated scope:** S

- [ ] **Task 15: `AudioEngine.ts` — `liftedIdsOf`, and `singerLifts`' rest**

  **Description:** Spec §1.10, C10, C19. `TunePart` gains `lifted?: boolean` (Architecture Decisions). `liftedIdsOf(cast)`
  beside `singingIdsOf`: the parts singing 0 or 1 whose role is lead or absent and whose `lifted` is not false; when
  that set is empty and some part sings 0 or 1, every part singing 0 or 1 (wandering's lone part). `takeTuneDip` hands
  `singerLifts` the lifted set (code: it hands `singing` today) and `emitTuneSingers` the singing set as today, so the
  red ring shows the whole chorus and the chairs fall into the lift's rest. On every cast B makes, the two sets are
  equal, so nothing moves.

  **Proof:** RED test — `src/engine/AudioEngine.tune.test.ts`: `liftedIdsOf` on casts written for the test.

  **Acceptance criteria:**
  - [ ] `liftedIdsOf`: a lead and two chairs singing 0 give the lead alone; a lead with `lifted: false` beside a chair
        singing 0 gives both (no lifted lead sings, so every singer is lifted); one chair alone singing 1 gives that
        chair; parts on `own` and `rest` never; two leads give both.
  - [ ] Every singer-lift case in `AudioEngine.tune.test.ts` and `AudioEngine.test.ts` passes unchanged (on B's casts the
        lifted set is the singing set).
  - [ ] Mutant: `liftedIdsOf` reading `singingIdsOf`'s rule.

  **Verification:**
  - [ ] `npx vitest run src/engine/AudioEngine.tune.test.ts src/engine/AudioEngine.test.ts` passes.
  - [ ] `npm run build:types`, `npm run lint` clean.

  **Dependencies:** Tasks 7, 14.

  **Files:** `src/engine/AudioEngine.ts`, `src/engine/audioEngine/melodyRegistry.ts` (the field),
  `src/engine/AudioEngine.tune.test.ts`

  **Estimated scope:** S

### Checkpoint B: the parts, unheard
- [ ] `npm run build:types`, `npm run lint`, `npm test`, `npm run build` clean.
- [ ] Nothing heard has changed: no cast hands a role or `lifted` on, so the registry plays today's bars and the lifted
      set equals the singing set on every measure (Task 15's parity criterion, and feature A's and B's engine cases
      unchanged).
- [ ] Reviewed with Crawford before proceeding (the next commit changes the live world).

---

### Phase 4: The choruses heard (the live world changes at Task 16)

- [ ] **Task 16: `AudioEngine.ts` — the static chorus: the companies, the deal and the fallback**

  **Description:** Spec §1.8, C13, C14, C15. The span memo keeps a decision, `{ presentation, companies, chairs } | null`
  (Architecture Decisions). `companyAble(roster, companyId, measure, length)`: the company's robots that `canSing`
  there. `chorusCompanies(..., count)`: the companies in the order of their first member in the quick-first order, the
  first `count` with two or more members able to sing a statement at the span's start and one of them not
  `tooSlowToOpen` (or the `?lead=` robot). `presentationFor` decides static when one such company exists, else
  alternating; the company id is kept with the decision. `castChorus`: on a tune bar (`tuneChorusAt`) the company's
  members able from `cycleStart`, in the quick-first order, dealt by `dealRoles`, each `{ robotId, sings, role }`, lead
  first then seconds then thirds in dealing order (C5); on an `own` bar every able member on `own`. Dealt fresh each
  measure (the keep is Task 17). `castOn` routes a chorus decision to `castChorus`. `byCycle`'s cap becomes
  `TUNE_CYCLES_KEPT × MAX_ROBOTS`; `TUNE_PARTS_MAX` goes. **The live world changes at this commit.**

  **Proof:** RED test — `src/engine/AudioEngine.tune.test.ts`.

  **Acceptance criteria:**
  - [ ] Under `?tune=static` with a company of three out, the span's first measure is cast static with lead, second and
        third in the quick-first order, each on 0, and `MeasureCast.presentation` is `'static'`; with two out, lead and
        second; with one, or none, alternating for the whole span.
  - [ ] A company whose every member is too slow (`TOO_SLOW_ATTACK`) is passed over for one that is not; a span with only
        such a company is alternating; a span decided alternating stays so when a company comes out mid-span (the
        decision is kept).
  - [ ] On a tune bar every member of the company is exempt and every other robot at the dip; on an `own` bar every
        member is still exempt (B12); freelancers are never cast in a chorus.
  - [ ] Mutants: the quick-first order not applied to the deal; the fallback re-read each measure; a company of one
        cast.

  **Verification:**
  - [ ] `npx vitest run src/engine/AudioEngine.tune.test.ts src/engine/AudioEngine.test.ts` passes.
  - [ ] `npm run build:types`, `npm run lint` clean.

  **Dependencies:** Tasks 9, 10, 14, 15, Gate A.

  **Files:** `src/engine/AudioEngine.ts`, `src/engine/AudioEngine.tune.test.ts`

  **Estimated scope:** M

- [ ] **Task 17: `AudioEngine.ts` — the deal's keep, and the tiers heard**

  **Description:** Spec §1.8, §1.10, C16. Each dealt slot is kept for the cycle under
  `` `${company}:${slot}@${cycleStart}` `` while its robot `stillLeads`; when any kept slot's robot no longer does, every
  slot of that company's cycle is dealt again over the members able at that measure and kept in turn, so a member coming
  out mid-cycle joins at the next cycle's deal and a leaver's role is filled from the measure it leaves. The tiers are
  Task 15's, heard here on a real chorus for the first time.

  **Proof:** RED test — `src/engine/AudioEngine.tune.test.ts`: a member coming out mid-cycle is not cast until the next
  cycle (RED: Task 16 deals fresh each measure); the tier cases.

  **Acceptance criteria:**
  - [ ] A member coming out mid-cycle joins at the next cycle, in its place in the order; a quick member coming out takes
        the lead at the next cycle, not mid-cycle; a lead that can no longer trigger is replaced from that measure, the
        roles dealt again; one member left sings as lead alone; four members give two leads.
  - [ ] The lead's bus is lifted `TUNE_SINGER_MARGIN_DB` over the loudest chair as it sounds (a chair louder than any
        other robot sets the mark), never over `LOUDNESS_LIFT_MAX_DB`; the chairs are exempt and unlifted; the fleet is
        at the dip; two leads are each lifted against the same rest; `tuneLeadAt` reads the lead.
  - [ ] Mutants: the chairs in the lifted set; the lead in the rest; a leaver's slot left empty for the cycle.

  **Verification:**
  - [ ] `npx vitest run src/engine/AudioEngine.tune.test.ts` passes.
  - [ ] `npm run build:types`, `npm run lint` clean.

  **Dependencies:** Task 16.

  **Files:** `src/engine/AudioEngine.ts`, `src/engine/AudioEngine.tune.test.ts`

  **Estimated scope:** S

- [ ] **Task 18: `AudioEngine.ts` — the growing chorus**

  **Description:** Spec §1.6, §1.8, C7–C10. At the span's first read `presentationFor` takes the first castable company
  as Task 16 does, counts its able members `M` and `K = M − ceil(M / 3)`, `C = spanStatements(span.end − span.start)`,
  and decides growing when `growingFits(C, K)`, else static; `chairs: K` is kept with the decision. `castChorus` on a
  growing decision: the cycle's deal gives the roles; the chairs of the deal, seconds first then thirds in dealing
  order, are peeled `chairsPeeled(cycleIndex, C, K)` deep: a peeled chair sings its role, an unpeeled one is cast
  `role: 'lead', lifted: false` (sings the melody as written, unlifted); once every chair has peeled, every chair sings
  its role whoever the cycle's deal gives it to.

  **Proof:** RED test — `src/engine/AudioEngine.tune.test.ts`.

  **Acceptance criteria:**
  - [ ] Under `?tune=growing` with three out on a span of four statements or more: every member sings the melody as
        written for the opening statements (one lead lifted, the rest unlifted); the second chair peels at its statement,
        the third last; from the last peel the full arrangement; `MeasureCast.presentation` is `'growing'`.
  - [ ] A span of `K + 1` statements is decided static, and `MeasureCast.presentation` reads `'static'`; with one member
        out, or none, alternating.
  - [ ] An unpeeled chair is exempt and unlifted; the lead over it is lifted as over a chair.
  - [ ] Mutants: the peel order thirds first; `chairs` re-read each cycle; the fit read with `K + 1`.

  **Verification:**
  - [ ] `npx vitest run src/engine/AudioEngine.tune.test.ts` passes.
  - [ ] `npm run build:types`, `npm run lint` clean.

  **Dependencies:** Task 17.

  **Files:** `src/engine/AudioEngine.ts`, `src/engine/AudioEngine.tune.test.ts`

  **Estimated scope:** M

- [ ] **Task 19: `AudioEngine.ts` — the mixed chorus**

  **Description:** Spec §1.6, §1.8, C11, C15, C17. `presentationFor` takes the first two castable companies
  (`chorusCompanies(..., 2)`), decides mixed with two and alternating otherwise (never static), and keeps both ids.
  `castChorus` on a mixed decision deals each company at the cycle's first measure as Task 17 does; on its own bar
  (`tuneChorusAt`'s `companies[i]` 0 or 1) a company's members sing their roles, on every other bar `own`; a company
  with no able member leaves its bar unsung and the other still sings its own in turn; with neither able, no cast.

  **Proof:** RED test — `src/engine/AudioEngine.tune.test.ts` (a roster of two companies of two handed to `setUp`).

  **Acceptance criteria:**
  - [ ] Under `?tune=mixed` with two companies of two out: bar 0 is company A on 0 in full arrangement with company B on
        `own`, bar 1 company B on 1 with A on `own`, bars 2 and 3 both `own`; every member of both companies is exempt on
        every bar of the cycle; `clear` is true on bars 0 and 1 after silence.
  - [ ] With one company out the span is alternating, not static; a third company coming out mid-span changes nothing;
        a company whose members all leave leaves its bar unsung while the other sings its own.
  - [ ] Mutants: mixed's companies dipping each other's bars; the fallback to static; the two companies swapped.

  **Verification:**
  - [ ] `npx vitest run src/engine/AudioEngine.tune.test.ts` passes.
  - [ ] `npm run build:types`, `npm run lint` clean.

  **Dependencies:** Task 18.

  **Files:** `src/engine/AudioEngine.ts`, `src/engine/AudioEngine.tune.test.ts`

  **Estimated scope:** M

- [ ] **Task 20: `AudioEngine.ts` — wandering's lone part**

  **Description:** Spec §1.7, C12, C19. `castWandering` hands the part's role on (`{ robotId, sings, role }`), so a bar
  whose second draw is under `TUNE_WANDER_PART_ODDS` is sung as the rotation's robot's second-chair part; `liftedIdsOf`
  (Task 15) lifts it, since no lead sings on that bar. The singer is still the rotation's (B9); `sings` is still B's.

  **Proof:** RED test — `src/engine/AudioEngine.tune.test.ts`.

  **Acceptance criteria:**
  - [ ] Bar 0 is never a lone part; a later bar whose roll says so casts the rotation's robot with role second and B's
        `sings`; a bar whose roll does not is B's cast, part for part.
  - [ ] On a lone-part bar the singer is lifted as the bar's singer; on a bar without the roll, B's lift.
  - [ ] Mutant: the lone part cast on bar 0.

  **Verification:**
  - [ ] `npx vitest run src/engine/AudioEngine.tune.test.ts` passes.
  - [ ] `npm run build:types`, `npm run lint` clean.

  **Dependencies:** Tasks 8, 15, 19.

  **Files:** `src/engine/AudioEngine.ts`, `src/engine/AudioEngine.tune.test.ts`

  **Estimated scope:** XS

- [ ] **Task 21: Run — the cost of a step**

  **Description:** Spec §5.3's last row, §5.5, Q10, in B's Task 15 method (one fixed fleet of twelve, `entriesForStep`
  alone, 1,500 measures, seven timed runs a round, six rounds): a no-cast arm, a chorus bar of three parts (lead, second,
  third) and one of six, beside A's 0.61 µs and B's 2.50 µs for duet's second bar.

  **Proof:** Run.

  **Acceptance criteria:**
  - [ ] The table is in Results; the median over the no-cast arm is no more than 1.5 µs a step per singing part on both
        chorus arms, or the miss is flagged beside B's duet miss (Q10: flagged, not fixed, his call).

  **Verification:**
  - [ ] The run's output pasted into Results as written.

  **Dependencies:** Task 20.

  **Files:** `docs/tasks/WORLD_MELODY_C.md`

  **Estimated scope:** XS

### Checkpoint C: the choruses
- [ ] `npm run build:types`, `npm run lint`, `npm test`, `npm run build` clean.
- [ ] Every later carrying span is heard as its draw or, when it could not be cast, as alternating; span 0 is
      alternating; alternating, duet and sparse spans, and wandering bars without the roll, are B's cast measure for
      measure (the parity case over the eight test worlds, `30_000` timeout as B's, excluding chorus spans and
      lone-part bars); with the dial at 0 no cast, no dip, no lift.
- [ ] Reviewed with Crawford before proceeding.

---

### Phase 5: His ear

- [ ] **Task 22: The listening list = Gate B (stop)**

  **Description:** Spec §5.4's Gate B. The switch needs no code (Task 6). Into Results: the links for the three
  feature-A worlds (`?seed=Kryndara&x=0&y=-40`, `?seed=Pelagos&x=0&y=80`, `?seed=Halcyon+Drift&x=0&y=0`), each with
  `&tune=static`, `&tune=growing`, `&tune=mixed` and `&tune=wandering`; Task 11's chords with the most no-room falls;
  the phone route (`npx vite --host`, deferred as B's was unless he asks); a hard reload first; and the questions: does
  the tune stay recognisable under its own harmony; is a growing chorus heard to thicken, the melody-only opening and
  the arrival both; is the mixed chorus heard as a call and an answer between two companies; is the lone part heard as
  the tune through one robot's harmony; does the lead sit on top of its chairs; does the mix of the seven without the
  switch feel right. A note that `?tune=mixed` in a world with one company out is heard as alternating, and
  `?tune=growing` on a short span as static (§1.11).

  **Proof:** Run (the list); the gate is his ear.

  **Acceptance criteria:**
  - [ ] The list and the questions are in Results.
  - [ ] **Crawford listens on desktop and answers;** his answers are recorded in Results.

  **Verification:**
  - [ ] Each link opened once headless or by hand and the presentation confirmed (the cast read at a span's first
        measure where a company is out), noted in Results.

  **Dependencies:** Task 21.

  **Files:** `docs/tasks/WORLD_MELODY_C.md`

  **Estimated scope:** XS

- [ ] **Task 23: What Gate B moved**

  **Description:** As Task 13, after the ear: each moved constant or rule changed with its test, in a task of its own
  where a rule moves. With nothing moved, a line in Results.

  **Proof:** RED test where a rule moves; otherwise Read.

  **Acceptance criteria:**
  - [ ] Results, the spec and the code agree on every value he moved.

  **Verification:**
  - [ ] Focused tests of the files moved pass; `npm run build:types`, `npm run lint` clean.

  **Dependencies:** Gate B.

  **Files:** as moved; `docs/specs/WORLD_MELODY_C.md`, this file

  **Estimated scope:** XS to S

### Checkpoint D: his ear
- [ ] `npm run build:types`, `npm run lint`, `npm test`, `npm run build` clean.
- [ ] Gate B answered and recorded; what moved is built; the phone listen done or deferred on his word.

---

### Phase 6: Docs

- [ ] **Task 24: `docs/MELODY_SYSTEM.md`, `docs/HARMONY_SYSTEM.md`**

  **Description:** The world tune section ("The tune on a chord, in a singer's register", "Spans, the cycle and who
  sings", "The cast") gains a harmony part (the ladder, the chair's stream, the roles' tables, the no-room fall, the
  octave), the three choruses bar by bar with the growing schedule and mixed's trade, wandering's lone part, the seven
  draws, the chorus's companies, the deal and its keep, and the registry's roles. HARMONY_SYSTEM.md's API section gains
  `chordLadder`. Every name spot-checked against the shipped source.

  **Proof:** Read — human review. No test file.

  **Acceptance criteria:**
  - [ ] Every function, constant and stream named matches the shipped code.

  **Verification:**
  - [ ] Manual review against the source; `npm run lint` clean.

  **Dependencies:** Checkpoint D.

  **Files:** `docs/MELODY_SYSTEM.md`, `docs/HARMONY_SYSTEM.md`

  **Estimated scope:** XS

- [ ] **Task 25: `docs/AUDIO_SYSTEM.md`, `docs/PROCEDURAL_GENERATION.md`**

  **Description:** `busGainTarget`'s lift: the lifted set (`liftedIdsOf`), the chairs in the rest, the three tiers; the
  `:tune:chair:` stream and the `:tune:wander:` stream's second draw; the `:tune:presentation:` stream read against
  seven weights.

  **Proof:** Read — human review.

  **Acceptance criteria:**
  - [ ] Both docs match the shipped code.

  **Verification:**
  - [ ] Manual review against the source; `npm run lint` clean.

  **Dependencies:** Checkpoint D.

  **Files:** `docs/AUDIO_SYSTEM.md`, `docs/PROCEDURAL_GENERATION.md`

  **Estimated scope:** XS

- [ ] **Task 26: CLAUDE.md's line, roadmap 95, the idea doc, the spec's "As built"**

  **Description:** CLAUDE.md's MELODY_SYSTEM.md reference line names the seven presentations and the harmony parts: **the
  wording is shown to Crawford before this commit** (spec Q7). Roadmap 95 and the idea doc's feature C status point at
  the build (and roadmap 95 is ready to archive once C is merged: A, B and C are its three features); the spec gains §8,
  "As built": the constants as shipped, what each gate moved, §5.5 criterion by criterion, and where the build left the
  spec (the `lifted` field above all).

  **Proof:** Read — human review.

  **Acceptance criteria:**
  - [ ] The CLAUDE.md wording is his, committed at his word.
  - [ ] "As built" lists every departure recorded in Results.

  **Verification:**
  - [ ] Manual review; `npm run lint` clean.

  **Dependencies:** Tasks 24, 25.

  **Files:** `CLAUDE.md`, `docs/todo/roadmap.md`, `docs/ideas/world-melody.md`, `docs/specs/WORLD_MELODY_C.md`

  **Estimated scope:** XS

### Checkpoint: Complete
- [ ] `npm run build:types`, `npm run lint`, `npm test`, `npm run build` all clean.
- [ ] Every automated acceptance criterion met; spec §5.5 ticked in "As built".
- [ ] Docs match the shipped code.
- [ ] Any check not done this session (the phone listen, a cost miss) flagged here, never skipped silently.
- [ ] Ready for Crawford's PR.

## Risks and Mitigations

| Risk | Impact | Mitigation |
|---|---|---|
| A chorus draw is cast as sparse the moment the list grows (`presentationFor`'s last branch is sparse today) | High | Task 5 lands the guard before Task 6 grows the list, with its own RED case; Checkpoint A states that every chorus draw plays as alternating. |
| Choruses rarely castable (companies are two or three robots, mean 5.84 company members a world; 42 % of duet draws fell back at Light) so the three draws mostly fall to alternating | Medium | Task 12's Full and Light census beside the drawn mix, before any engine work; the weights move at Gate A. Casting is written against who is out, not tuned to today's numbers (the intent: the lifecycle revamp is his, later). |
| The chairs' intervals clash with the lead on some chords, or the no-room fall doubles the lead too often on four-note chords | Medium | Task 11 counts intervals and falls per chord and role; Gate A reads them; Gate B listens where Task 11 names the worst chords. The no-room rule (C3) is his to move. |
| A lifted chair, one commit long, if the lifted set landed after the first chorus | Medium | Task 15 lands before Task 16; its parity criterion proves nothing moves on B's casts. |
| The deal dealt fresh each measure at Task 16 lets a member join mid-cycle for one commit | Low | Task 17's keep follows in the next commit; Task 16's own cases read a fixed roster. Both are behind Gate A and before Gate B. |
| `tuneOnStep` for six parts costs over the bar (B's duet already reads 1.25 µs a part) | Medium | Task 21 measures three and six parts; a miss is flagged beside B's, not fixed (Q10, his call). The kept bar per role means a step reads a kept map once built. |
| The `TuneParts` list refactor changes a cast by accident | High | Task 7's parity criterion: every B case and all 132 `tuneLeadAt` cases unchanged. |
| The seven-way redraw changes which spans are duet, wandering or sparse before Gate A | Low | Named in Architecture Decisions and Checkpoint A; pre-v1, no clause keeps the old draws (spec §1.5). No note of a cast span changes. |
| `AudioEngine.tune.test.ts` grows past Babel's 500 kB note as `AudioEngine.test.ts` did | Low | The new describes are short, as B's were; if the note appears it is recorded at the checkpoint, not fixed (splitting is his re-org). |
| The `lifted` field on `TunePart` is Claude's, not the spec's | Low | Named in Architecture Decisions and Open Questions; read by `liftedIdsOf` alone, so renaming or replacing it is one function. |

## Open Questions

1. Spec Q1 to Q10. **Resolved** (Crawford, 2026-12-01, "this is all fine"): every default, as Architecture Decisions
   states.
2. `TunePart.lifted` (an unpeeled chair cast as a lead that is not lifted). **Open**, mine: the spec's `TunePart` names
   `role` alone; this is the smallest way to tell a doubled lead (lifted) from an unpeeled chair (not), both of which
   sing the melody as written. His to keep, rename or replace at Checkpoint B.
3. The cost bar at six parts (Q10). **Open** until Task 21 measures it; a miss is flagged as B's duet miss was.
4. Retire `tuneLeadAt` once the chorus has its own tests? **Open**, carried from B's plan; it still reads the cast's
   first part, which C5 keeps a lead.
5. A dial drag resets the kept casts, so a chorus's deal can change mid-statement (feature A's review finding 5).
   **Open**, carried; not this feature.

## Results

Filled by the build: each checkpoint's run, each run's tables, each gate's answers, and where the build left the plan
or the spec.
