# Implementation Plan: Audio overhaul phase 3 — tune styles, the first round (roadmap 109)

Source spec: [docs/specs/AUDIO_OVERHAUL_TUNE_STYLES.md](../specs/AUDIO_OVERHAUL_TUNE_STYLES.md) (approved 2026-12-30,
its six questions ruled, §7.1). Source intent:
[docs/intent/audio-overhaul-tune-styles.md](../intent/audio-overhaul-tune-styles.md). Roadmap slot:
[109](../todo/roadmap.md#109-tune-styles-the-first-round-hook-groove-and-drift-beside-hymn).
[plan.md](../todo/plan.md) Stage 10.

**Status: written and approved by Crawford on 2026-12-30. Nothing is built.** The spec leaves no question open.
Nine choices the spec did not make are under [Open Questions](#open-questions), approved with the plan.

## Overview

Three new kinds of tune, Hook, Groove and Drift, become records beside Hymn, written by the same tune maker. 46 tasks
in two slices, each ending in Crawford's PR. **Slice A** (Tasks 2 to 40, `feature/tune-styles-board`) teaches the
rhythm tables rests and held notes, gives the maker seven new style fields, lets a note ring across a chord change,
widens the tune sweep to check all of it, reads the singer's attack cap from the themes' weights, and puts the new
styles on the listening board. It closes on **Gate 1**, his board listen. **Slice B** (Tasks 41 to 46,
`feature/tune-styles-draw`) lets each song draw its character in the worlds. It closes on **Gate 2**, his listen there.
In slice A worlds still sing only Hymn; what changes in them is Hymn's off-beat rule, the sharper singer attack, and
notes held over the bar line at 160 BPM and over (spec §0).

## Architecture Decisions

- **Each style field lands with the code that reads it,** Hymn at today's behaviour. So the tune sweep stays byte for
  byte the same through Task 12, and a difference there is a bug. Task 13, the off-beat rule, is last of the seven
  because it is the one that changes Hymn. Each field task also touches `DialName` in `src/board/boardRound.ts`, since
  a new field becomes a dial unless it is left out by name (spec §1.1, §1.9).
- **The attack cap must not move early.** `SHORTEST_NOTE_SLOTS` (`src/data/bands/singer.ts`) reads every cell in the
  table, so adding Hook's one-slot cells would halve the cap in every theme, Trench included, before the weights
  exist. Task 4 makes it read Hymn's cells only, the one style a song can draw then. Task 32 replaces that with the
  weighted styles.
- **The `tune` pin moves from slice B to slice A** (Task 22; the spec lists it under `draw`). The sweep of spec §5.2
  is due before Gate 1, when every song is still Hymn. Without the pin the sweep cannot write whole songs in a new
  style. It is a dev-server pin, so no listener's world changes.
- **`SongBands.character` lands in slice B** with its readers (Task 42). In slice A the band key `'song.character'`
  exists and only the attack cap reads it, straight from the band table.
- **An idea's first note is never moved by the carry rule.** The window, `writeTune`'s `aFirst` and the sweep's
  `scale` check all count from it. Where it carries and the next chord does not hold it, it ends at the change. Only
  Drift's `late-lone` starts on its carry.
- **Carries are settled after the variation and before the landing,** on the finished body. A note under a carry is
  dropped then, so the figure's later moves are made as if it had sounded (spec §1.5).
- **A calm change never ties a carry away,** the mirror of "a busy change skips a note that carries". `tuneChanges`
  counts what `developed` can do, so the two change together (Task 21).
- **A statement is one run of the figure over up to `statementChords` chords.** The variation falls on the last run,
  and `writeTune`'s low end reads the start of the first phrase's last run, not of its last chord.
- **The harmony's rule lands before the bars.** `chairEvents` learns `over` (Task 18) before `cutInBars` writes it
  (Task 19), so no commit has a harmony ringing on a wrong chord.
- **Tests write made-up styles.** `tuneMaker.test.ts` already files a made-up style through a partial mock of
  `src/data/tuneStyles`. Tasks 6 to 13 use it, since the three records land in Task 14.
- **Gates.** Two listens are his. The docs of each slice come after its gate, when the numbers have settled.

## Dependency Graph

```
Task 1 (roadmap, plan.md; docs branch)

Slice A
rhythm    2 (entries) → 3 (Groove, Drift cells) → 4 (Hook cells, cap held)      5 (refrain)
                                   │
maker     6 (repeats) → 7 (opening) → 8 (one cell) → 9 (two chords) → 10 (varied) → 11 (B over A) → 12 (room)
                                   │                           CHECKPOINT: the sweep has not moved
          13 (off-beat rule) → 14 (the three records)
                                   │
carry     15 (both chords) → 16 (moved, struck) → 17 (reserve) → 18 (chairs) → 19 (bars) → 20 (sung) → 21 (developed)
                                   │
sweep     22 (the pin) → 23 (16 positions) → 24 (places) → 25 (moves) → 26 (peak, offbeat, space) → 27 (literal)
          → 28 (carry) → 29 (by style)                         CHECKPOINT: his read of the shares
                                   │
attack    30 (key, Classic) → 31 (themes) → 32 (the cap)
                                   │
board     33 (faults) → 34 (rounds) → 35 (style pick) → 36 (blindSet) → 37 (BlindListen) → 38 (the mode) → 39 (CSS)
                                   │
                        GATE 1: his board listen → 40 (docs) → CHECKPOINT A: his PR
Slice B
draw      41 (songCharacters) → 42 (the song's) → 43 (the bridge's) → 44 (`?debug`)
                                   │
                        GATE 2: his world listen → 45, 46 (docs) → CHECKPOINT B: his PR
```

## Task List

Every task names its **Proof**. A RED test imports and calls or renders what it checks and fails before the change. A
task with no behaviour (a doc, CSS) has a **Look** or a **Read** and no test file. **Mutants** are the breaks a
reviewer makes to see the new test fail; one that survives means the test is fixed. **Verification** always ends with
`npm run build:types` and `npm run lint` clean; it is not repeated on each task. One task is one commit,
`feat(109): …` or `docs(109): …`. A test that pins what the task changes on purpose gets its new expectation in the
same commit, named in the message (spec §5.1). Keep any one test well under 60 seconds.

**The sweep baseline (no commit; before Task 2).** On the new branch, run `npm run sketch:tunes` and copy
`tune-sweep.md`, `tune-sweep-trench.md` and `tune-sweep-polar-low.md` from `scripts/sketch/out/` into
`scripts/sketch/out/baseline/` (git-ignored). "The sweep has not moved" below means the three files compare equal to
these with `cmp`.

### Phase 0: The roadmap (on `docs/tune-styles-intent`)

- [ ] **Task 1: `roadmap.md`, `plan.md` — 109 has a spec and a plan**

  **Description:** Roadmap 109's status still says "no spec yet". Say the spec is approved and this plan written, link
  both, and add the seven modules of spec §0 a line each and the two PRs with their gates, in the form of 106's entry.
  Give plan.md's Stage 10 the same two links.

  **Proof:** Read — his review of the two edits. No test file.

  **Acceptance criteria:**
  - [ ] Roadmap 109 links the intent, the spec and this plan, and names the seven modules (spec §0).
  - [ ] plan.md Stage 10 links them; no other stage's line moves.

  **Mutants:** None (no test).

  **Verification:** Every link opened once.

  **Dependencies:** His approval of this plan.

  **Files:** `docs/todo/roadmap.md`, `docs/todo/plan.md`

  **Estimated scope:** XS

---

### Phase 1: The rhythm (Slice A, `feature/tune-styles-board`)

- [ ] **Task 2: `tuneTables.ts`, `tuneCells.ts` — a cell can hold a rest, a held note and a carry**

  **Description:** A group's entry becomes a number, `{ rest }`, `{ held }` or `{ over }` (spec §1.2). Split the
  reading out of `cellNotes(name)` into a new exported `notesOfCell(cell)`, so entries no shipped cell uses yet can be
  tested. `CellNote` gains `over?`. `singer.ts` reads the table's numbers with `.flat()`; it reads `cellNotes`
  instead, with the same result.

  **Proof:** RED test — `src/data/tuneCells.test.ts`: `notesOfCell` on a cell with a rest, a cell with a `held` first
  entry, and a cell ending in `over`.

  **Acceptance criteria:**
  - [ ] A rest sounds nothing and moves the next note's slot on; `held` lengthens the note before, across the middle;
        `over` is on the last note alone and adds nothing to its `slots` (spec §1.2).
  - [ ] `cellNotes` gives today's answer for the ten cells; the existing `EXPECTED` table passes unchanged.
  - [ ] No file but `tuneTables.ts` and `tuneCells.ts` reads an entry (spec §1.2). `singerAttackCap` is unchanged.

  **Mutants:** a rest does not advance the slot; `held` starts a new note; `over` is added to `slots`.

  **Verification:** `npx vitest run src/data` passes.

  **Dependencies:** None.

  **Files:** `src/data/tuneTables.ts`, `src/data/tuneCells.ts`, `src/data/bands/singer.ts`,
  `src/data/tuneCells.test.ts`, `src/data/tuneTables.test.ts`

  **Estimated scope:** M

- [ ] **Task 3: `tuneTables.ts` — Groove's five cells and Drift's six**

  **Description:** Add the eleven rows of spec §1.2's table to `TUNE_CELLS`. Hymn's record already lists its ten cells
  by name, so no tune changes. Re-pin the table tests that say there are ten cells, all on even slots, with lengths of
  2, 4, 6 and 8, and that Hymn's list is the whole table.

  **Proof:** RED test — `src/data/tuneCells.test.ts`: a row for each new cell in `EXPECTED`, its slots, lengths and
  `over` worked by hand from the spec's table.

  **Acceptance criteria:**
  - [ ] Each cell starts on the slots the spec's table gives; `off-push` and `early` carry 2, `late-three`, `late-over`,
        `half-late` and `late-lone` carry 4 (spec §1.2).
  - [ ] For every cell in the table, notes, rests and held slots fill each beat group of `meterGroups` (spec §1.2, §5.1).
  - [ ] No two cells have the same rhythm; Hymn's list is still its ten, in order.

  **Mutants:** drop `early`'s one-slot rest; make `late-long`'s `held` a struck note; drop `off-push`'s `over`.

  **Verification:** `npx vitest run src/data src/engine/tuneMaker.test.ts` passes.

  **Dependencies:** Task 2.

  **Files:** `src/data/tuneTables.ts`, `src/data/tuneCells.test.ts`, `src/data/tuneTables.test.ts`,
  `src/data/tuneStyles.test.ts`

  **Estimated scope:** S

- [ ] **Task 4: `tuneTables.ts`, `singer.ts` — Hook's five cells, and the attack cap stays where it is**

  **Description:** Add Hook's five rows (spec §1.2). In the same commit `SHORTEST_NOTE_SLOTS` reads the cells of
  `TUNE_STYLES.hymn` and not of the whole table, or every theme's cap would halve now (Architecture Decisions).

  **Proof:** RED test — `src/data/tuneCells.test.ts`: the five `EXPECTED` rows. `src/data/bands/singer.test.ts` holds
  the cap: its 0.375 s for Classic fails the moment the cells land without the `singer.ts` change.

  **Acceptance criteria:**
  - [ ] Each cell starts on the slots the spec's table gives (spec §1.2).
  - [ ] Only Hook's five cells hold a note under two slots (spec §1.2, §1.3).
  - [ ] `singer.test.ts` passes unmodified: no theme's cap moves in this task.

  **Mutants:** read every cell of the table in `singer.ts`; swap `patter`'s two halves; give `skitter` a note for its
  rest.

  **Verification:** `npx vitest run src/data src/systems/spawnSystem.test.ts src/systems/aspectDeal.test.ts` passes.

  **Dependencies:** Task 3.

  **Files:** `src/data/tuneTables.ts`, `src/data/bands/singer.ts`, `src/data/tuneCells.test.ts`,
  `src/data/tuneTables.test.ts`

  **Estimated scope:** S

- [ ] **Task 5: `tuneTables.ts` — the `refrain` family**

  **Description:** Add `refrain` to `TUNE_FORMS`: `aB` for two passes, `aaB` for three, `aaaB` for four (spec §1.2).
  A family is the order a tune's ideas come in over a section's passes. Hymn's list keeps its four.

  **Proof:** RED test — `src/engine/tuneMaker.test.ts`: `formFor('refrain', passes)` for 2, 3 and 4.

  **Acceptance criteria:**
  - [ ] The three forms are the spec's (spec §1.2).
  - [ ] Hymn still draws four families and never `refrain`.

  **Mutants:** `abB` for three passes; add `refrain` to Hymn's list.

  **Verification:** `npx vitest run src/data src/engine/tuneMaker.test.ts` passes.

  **Dependencies:** None.

  **Files:** `src/data/tuneTables.ts`, `src/data/tuneTables.test.ts`, `src/engine/tuneMaker.test.ts`

  **Estimated scope:** XS

### Checkpoint: the rhythm
- [ ] `npx vitest run src/data src/engine src/systems` passes; types and lint clean.
- [ ] The sweep has not moved.
- [ ] Fresh-session `/checkpoint-review` of Tasks 2 to 5, then his word to go on.

---

### Phase 2: The tune maker

- [ ] **Task 6: `tuneMaker.ts` — `repeatsMax`**

  **Description:** `TuneStyle` gains `repeatsMax`, Hymn 2. In `writeBody`, `thrice` and its two companions (`started`
  and rule 8's `running`) read it in place of the fixed limit (spec §1.4).

  **Proof:** RED test — `src/engine/tuneMaker.test.ts`: a made-up style with `repeatsMax` 4 and a high "same note"
  share, over many streams.

  **Acceptance criteria:**
  - [ ] No note sounds more than `repeatsMax` times running, at 2, 3 and 4, the variation and a chord change included
        (spec §1.3, §5.1).
  - [ ] At 4, three times running is heard over many streams.
  - [ ] `DialName` leaves the field out (spec §1.9).

  **Mutants:** leave the 2 in `thrice`; in `started`; in `running`.

  **Verification:** `npx vitest run src/engine/tuneMaker.test.ts src/data src/board` passes.

  **Dependencies:** None (after Phase 1 by order).

  **Files:** `src/data/tuneStyles.ts`, `src/engine/tuneMaker.ts`, `src/board/boardRound.ts`,
  `src/engine/tuneMaker.test.ts`

  **Estimated scope:** S

- [ ] **Task 7: `tuneMaker.ts` — `openingAgainst`**

  **Description:** `TuneStyle` gains `openingAgainst`, Hymn true: the figure's first move is a step against the idea's
  direction. When false, the first move is drawn on `moveOdds` like the rest (spec §1.3).

  **Proof:** RED test — `src/engine/tuneMaker.test.ts`: a made-up style with it false, whose first moves over many
  streams include a repeat and a step the idea's own way.

  **Acceptance criteria:**
  - [ ] False: the first move's shares follow `moveOdds`; after a skip the next move is still a step back (spec §1.4).
  - [ ] True: Hymn's first move is a step against, as today.
  - [ ] `DialName` leaves the field out.

  **Mutants:** ignore the field; let the drawn first move skip the step-back rule.

  **Verification:** `npx vitest run src/engine/tuneMaker.test.ts src/data src/board` passes.

  **Dependencies:** Task 6.

  **Files:** `src/data/tuneStyles.ts`, `src/engine/tuneMaker.ts`, `src/board/boardRound.ts`,
  `src/engine/tuneMaker.test.ts`

  **Estimated scope:** S

- [ ] **Task 8: `tuneMaker.ts` — `cellsAnIdea`**

  **Description:** `TuneStyle` gains `cellsAnIdea`, Hymn 2. At 1, `tuneCells` gives an idea its busy cell as its plain
  cell too. The second draw is still taken, so a tune always takes five (spec §1.4).

  **Proof:** RED test — `src/engine/tuneMaker.test.ts`: `tuneCells` with a made-up one-cell style.

  **Acceptance criteria:**
  - [ ] At 1, A's two cells are the same and B's two are the same; B's cell is still not A's.
  - [ ] At 1 and at 2 the same stream gives the same A busy cell and the same family (five draws either way).
  - [ ] `DialName` leaves the field out.

  **Mutants:** skip the second draw at 1; apply it to A alone.

  **Verification:** `npx vitest run src/engine/tuneMaker.test.ts src/data src/board` passes.

  **Dependencies:** Task 7.

  **Files:** `src/data/tuneStyles.ts`, `src/engine/tuneMaker.ts`, `src/board/boardRound.ts`,
  `src/engine/tuneMaker.test.ts`

  **Estimated scope:** S

- [ ] **Task 9: `tuneMaker.ts` — `statementChords`, a figure over two chords**

  **Description:** `TuneStyle` gains `statementChords`, Hymn 1. In a phrase the figure runs on across up to that many
  chords, the phrase's cell once on each, before it starts again. A move into the second chord counts from that
  chord's scale note nearest the note before. A phrase of one chord, or the odd chord of three, plays the figure's
  first moves (spec §1.4). `BodyPlan` carries the longer figure, and `writeTune`'s low end finds the start of the
  first phrase's last run.

  **Proof:** RED test — `src/engine/tuneMaker.test.ts`: a made-up style at 2 on progressions of 4, 5 and 6 chords.

  **Acceptance criteria:**
  - [ ] A two-chord phrase is one figure: its second chord's moves are not the first chord's again, over many streams
        (spec §5.1).
  - [ ] In a phrase of three chords the third plays the figure's first moves.
  - [ ] The variation changes the last run only; the swap still trades the halves' rhythms.
  - [ ] `DialName` leaves the field out; Hymn's tunes are unchanged.

  **Mutants:** start the figure again on each chord; on an odd chord play the figure's second half; keep the low end on
  the last chord.

  **Verification:** `npx vitest run src/engine/tuneMaker.test.ts src/data src/board` passes.

  **Dependencies:** Task 8.

  **Files:** `src/data/tuneStyles.ts`, `src/engine/tuneMaker.ts`, `src/board/boardRound.ts`,
  `src/engine/tuneMaker.test.ts`

  **Estimated scope:** M (few files, the deepest change to `writeBody`)

- [ ] **Task 10: `tuneMaker.ts`, `boardRound.ts` — `variedOdds`, and its dial**

  **Description:** `TuneStyle` gains `variedOdds`, Hymn 1: how often the last statement has a note changed. At 0 or 1
  no draw is taken (spec §1.4). This one is a dial (spec §1.9): it joins `DIALS` last, so no earlier dial's draw
  moves, and `boardWords.ts`'s `dials`.

  **Proof:** RED test — `src/engine/tuneMaker.test.ts`: made-up styles at 0, 0.5 and 1.
  `src/board/boardRound.test.ts`: `candidateFaults` on a value outside 0 to 1, and a range that moves it.

  **Acceptance criteria:**
  - [ ] At 0 every statement is the same moves; at 1 the last one always differs; at 0.5 about half do.
  - [ ] At 0 and 1 no draw is taken: the rest of the tune is the same as without the field.
  - [ ] The eight Hymn candidates of each shipped round are what they were.

  **Mutants:** take a draw at 1; put the dial first in `DIALS`; skip the variation for `again` ideas only.

  **Verification:** `npx vitest run src/engine/tuneMaker.test.ts src/data src/board` passes.

  **Dependencies:** Task 9.

  **Files:** `src/data/tuneStyles.ts`, `src/engine/tuneMaker.ts`, `src/board/boardRound.ts`,
  `src/board/boardWords.ts`, their two tests

  **Estimated scope:** M

- [ ] **Task 11: `tuneMaker.ts` — `bOver`**

  **Description:** `TuneStyle` gains `bOver`, Hymn true: B is drawn again until its peak is over A's. When false,
  `writeTune` hands `writeIdea` no `over`, so B is redrawn only if flat (spec §1.3).

  **Proof:** RED test — `src/engine/tuneMaker.test.ts`: a made-up style with it false, whose B sits at or under A's
  peak on some streams and is not redrawn for it.

  **Acceptance criteria:**
  - [ ] False: B at or under A's peak is kept, with no redraws spent on it.
  - [ ] True: as today. A flat B is redrawn either way.
  - [ ] `DialName` leaves the field out.

  **Mutants:** ignore the field; when false, skip the flat redraw too.

  **Verification:** `npx vitest run src/engine/tuneMaker.test.ts src/data src/board` passes.

  **Dependencies:** Task 10.

  **Files:** `src/data/tuneStyles.ts`, `src/engine/tuneMaker.ts`, `src/board/boardRound.ts`,
  `src/engine/tuneMaker.test.ts`

  **Estimated scope:** S

- [ ] **Task 12: `tuneMaker.ts` — the window keeps room only for what the style can draw**

  **Description:** `figureWindow` keeps `leapSteps.fifth + 1` steps for a moved idea and one step each side for one
  that plays again. In Hook's seven semitones that leaves too little. Keep the top step only where the variation can
  happen (`variedOdds` over 0) and the bottom step only where the second half may start elsewhere (`againSameOdds`
  under 1) (spec §1.4, "The window's room"). `octaveNear` already lets a landing sit outside a narrow window; pin it.

  **Proof:** RED test — `src/engine/tuneMaker.test.ts`: an `again` style with a window of 3 and 4, `variedOdds` 0 and
  `againSameOdds` 1, whose figure reaches both ends of its window over many streams.

  **Acceptance criteria:**
  - [ ] Every body note stays inside the style's window, for windows of 7, 12 and 19 semitones (spec §1.3).
  - [ ] Under twelve semitones a landing is in the octave nearest the note before, inside or not; at twelve and over it
        is inside (spec §1.4).
  - [ ] Hymn's tunes are unchanged.

  **Mutants:** keep both steps always; keep neither; let a body note out by one step.

  **Verification:** `npx vitest run src/engine/tuneMaker.test.ts` passes.

  **Dependencies:** Task 10.

  **Files:** `src/engine/tuneMaker.ts`, `src/engine/tuneMaker.test.ts`

  **Estimated scope:** S

### Checkpoint: the maker, Hymn unmoved — before Task 13
- [ ] `npx vitest run src/data src/engine src/systems src/board` passes; types and lint clean.
- [ ] The sweep has not moved. This is the last point where that is asked: Task 13 changes Hymn on purpose.

- [ ] **Task 13: `tuneCells.ts`, `tuneMaker.ts` — the off-beat rule**

  **Description:** A note is off the beat when its first slot is not a multiple of `TUNE_SLOTS_PER_BEAT`, counted on
  the chord's beat (ruling 1). `tuneCells.ts` gains `isOffBeat(name)`: whether a cell has such a note. `TuneStyle`
  gains `offBeatCells`, Hymn 1, and `tuneCells` (in `tuneMaker.ts`) keeps it for A and for B (spec §1.4). Hymn's
  tunes move here; pinned Hymn tunes in tests get new expectations.

  **Proof:** RED test — `src/engine/tuneMaker.test.ts`: Hymn over 1,000 streams, where today about one idea in twelve
  pairs two on-beat cells.

  **Acceptance criteria:**
  - [ ] At 1 every idea has a cell with a note off the beat; at 2 both cells have one; at 0 nothing is asked. For A and
        B, with and without `taken` (spec §1.4, §5.1).
  - [ ] Hymn still draws each of `walk`, `long-short-short` and `short-short-long`, for A and for B.
  - [ ] Where a pool runs empty `taken` gives way first, never the off-beat rule.
  - [ ] Still five draws. `DialName` leaves the field out.

  **Mutants:** apply the rule to A alone; at 2 check only the second cell; drop the off-beat rule before `taken`.

  **Verification:** `npx vitest run src/data src/engine src/systems src/board` passes.

  **Dependencies:** Tasks 3, 8.

  **Files:** `src/data/tuneCells.ts`, `src/data/tuneStyles.ts`, `src/engine/tuneMaker.ts`,
  `src/board/boardRound.ts`, tests beside them

  **Estimated scope:** M

- [ ] **Task 14: `song.ts`, `tuneStyles.ts` — the Hook, Groove and Drift records**

  **Description:** `SongCharacter` becomes the four names, and `TUNE_STYLES` gains the three records with the values of
  spec §1.3's two tables. `songFrom` still sets `'hymn'`, so nothing draws them. The limits of §1.3 become a test over
  every record.

  **Proof:** RED test — `src/data/tuneStyles.test.ts`: §1.3's limits over `Object.values(TUNE_STYLES)`, with the
  count of records four. `src/engine/tuneMaker.test.ts`: `writeTune` in each new style over many streams.

  **Acceptance criteria:**
  - [ ] Every limit of spec §1.3 holds for all four: a window of 24 semitones at most, `behind` at `aHeadroom` or more,
        room for a moved kind where one can be drawn, two note counts and enough off-beat cells, and no note under two
        slots outside Hook. Each odds list adds to 1.
  - [ ] Over many streams in each new style: body notes inside the window, repeats inside `repeatsMax`, every idea
        meeting `offBeatCells`, landings `landingSlots` long.
  - [ ] Hook's statements before the last share one rhythm and, away from a window's edge, one set of moves (spec §5.1).
  - [ ] The values are read against the spec's tables, field by field, in the commit.

  **Mutants:** Drift's `offBeatCells` 1 (none of its cells is off the beat); Drift's `behind` 1; Hook's `moveOdds` adding to
  1.1.

  **Verification:** `npx vitest run src/data src/engine src/board` passes.

  **Dependencies:** Tasks 4, 5, 6 to 13.

  **Files:** `src/types/song.ts`, `src/data/tuneStyles.ts`, `src/data/tuneStyles.test.ts`,
  `src/engine/tuneMaker.test.ts`

  **Estimated scope:** M

### Checkpoint: the maker
- [ ] `npm test`, types and lint clean.
- [ ] `npm run sketch:tunes` runs with no fault under Hymn. How many of its tunes moved is written here.
- [ ] A new sweep and busy-run baseline is kept, for Tasks 15 to 21 (Hymn has no carry, so its paper must not move).
- [ ] Fresh-session `/checkpoint-review` of Tasks 6 to 14, then his word.

---

### Phase 3: Notes that ring

- [ ] **Task 15: `tuneMaker.ts` — a carry both chords hold**

  **Description:** `TuneNote` gains `over?`. `writeBody` writes a cell's `over` where the same pitch is on both
  chords' step scales; where it is not, the note ends at the change (Task 16 does better). A note of the next chord
  that would start under a carry is not struck. Nothing carries into the last chord (spec §1.5).

  **Proof:** RED test — `src/engine/tuneMaker.test.ts`: `writeTune` in Groove and Drift over many streams.

  **Acceptance criteria:**
  - [ ] Every `over` is on both chords' step scales, the same pitch (ruling 4).
  - [ ] `off-push` followed by a chord that starts on slot 0 (`early`): slot 0 is not struck, and the later notes are
        the ones the figure's moves give (spec §1.5, §5.1).
  - [ ] No note has an `over` into the last chord, in either landing.
  - [ ] `slot + slots` never passes 16. Hymn and Hook have no `over`.

  **Mutants:** check the first chord alone; keep the note under the carry; allow a carry into the last chord.

  **Verification:** `npx vitest run src/engine/tuneMaker.test.ts` passes.

  **Dependencies:** Task 14.

  **Files:** `src/engine/tuneMaker.ts`, `src/engine/tuneMaker.test.ts`

  **Estimated scope:** M

- [ ] **Task 16: `tuneMaker.ts` — a carry moved a step, or struck on the change**

  **Description:** Where the written note is not on both scales, try the note a step either side that is, nearest
  first, the lower on a tie, inside the window. If none fits: a note with four slots or fewer before the change is not
  struck early but on the change, on the next chord's nearest scale note, for its `over` slots; a longer one ends at
  the change (spec §1.5). An idea's first note is never moved; it ends at the change.

  **Proof:** RED test — `src/engine/tuneMaker.test.ts`: chord pairs picked by hand from `stepScale` where the written
  note is on one alone, and a made-up pair of scales with nothing in common.

  **Acceptance criteria:**
  - [ ] The moved note is one step away, on both scales, inside the window; a tie goes to the lower.
  - [ ] Nothing in common: a note of four slots or fewer starts on slot 0 of the next chord for `over` slots, and a
        longer one keeps its `slots` with no `over`.
  - [ ] An idea's first note is where the draw put it.
  - [ ] `repeatsMax` still holds after a move or a strike.

  **Mutants:** take the upper on a tie; move out of the window; strike a long note on the change; move the first note.

  **Verification:** `npx vitest run src/engine/tuneMaker.test.ts` passes.

  **Dependencies:** Task 15.

  **Files:** `src/engine/tuneMaker.ts`, `src/engine/tuneMaker.test.ts`

  **Estimated scope:** M

- [ ] **Task 17: `tuneMaker.ts` — both chords reserve a carry's note**

  **Description:** The reserve is the list of notes a chord's eight must include because its tune sings them.
  `tuneNeeds` counts a carry on the chord it rings into as well (spec §1.5), so the note belongs to both chords as
  voiced.

  **Proof:** RED test — `src/engine/tuneMaker.test.ts`: `tuneNeeds` on a tune with one carry.

  **Acceptance criteria:**
  - [ ] The carry's note is in the needs of both chords; a note with no `over` is in its own alone.
  - [ ] Over many written progressions in each style, voiced with their needs, every sung note is a slot of its chord
        and every carry a slot of both (spec §5.1, §5.4).

  **Mutants:** count the carry on its own chord alone; on the chord before.

  **Verification:** `npx vitest run src/engine/tuneMaker.test.ts src/engine/songSingers.test.ts` passes.

  **Dependencies:** Task 16.

  **Files:** `src/engine/tuneMaker.ts`, `src/engine/tuneMaker.test.ts`

  **Estimated scope:** S

- [ ] **Task 18: `Robot.ts`, `companySeats.ts` — chairs and the harmony stop at the change**

  **Description:** `MelodyEvent` gains `over?`: how many of its `sixteenths` fall in the next chord; the comment on
  `sixteenths` no longer says 16 at most. `chairEvents` takes `over` off the moved note's length and drops the field,
  because the moved note may not be in the next chord (spec §1.5). Nothing writes `over` until Task 19.

  **Proof:** RED test — `src/engine/companySeats.test.ts`, `chairEvents`: an event with `sixteenths` 6 and `over` 2.

  **Acceptance criteria:**
  - [ ] The moved event is 4 sixteenths long and has no `over`.
  - [ ] An event of 24 sixteenths with no `over` keeps all 24: it may ring over a bar line inside a chord.

  **Mutants:** keep the full length; keep the field; cut at 16.

  **Verification:** `npx vitest run src/engine/companySeats.test.ts` passes.

  **Dependencies:** None (before Task 19 by design).

  **Files:** `src/types/Robot.ts`, `src/engine/companySeats.ts`, `src/engine/companySeats.test.ts`

  **Estimated scope:** S

- [ ] **Task 19: `tuneBars.ts` — a sung note is one event, held past the bar line**

  **Description:** `cutInBars` writes a note once, on the bar it starts in, with its whole length in `sixteenths` and
  its `over` in sixteenths. It no longer cuts and strikes again (spec §1.5, ruling 6). `counterBar` goes through it
  too, so the counter-melody is held the same way. `AudioEngine`'s `stepNotes` already sounds any length. Re-pin the
  "Task 9: tuneBar, in bars" cases at a hold of 4.

  **Proof:** RED test — `src/engine/tuneMaker.test.ts`, "Task 9: tuneBar, in bars" (where `tuneBar`'s tests live): a
  note crossing a bar line at holds of 2 and 4, and a carry at holds of 1, 2 and 4.

  **Acceptance criteria:**
  - [ ] One event a note, `(slots + over) × hold` sixteenths long, `over × hold` of them in `over`; nothing for it on
        the next bar (spec §5.1).
  - [ ] Every event starts inside its bar, on steps 1 to 16; a chord's bars still add up to its notes' whole length.
  - [ ] At holds of 1 and 2 Hymn's events are what they were.
  - [ ] An event with no carry has no `over` field.

  **Mutants:** cut at the bar line; strike again on the next bar; leave `over` in slots.

  **Verification:** `npx vitest run src/engine` passes.

  **Dependencies:** Tasks 15, 18.

  **Files:** `src/engine/tuneBars.ts`, `src/engine/tuneMaker.test.ts`, `src/engine/tuneBars.test.ts`

  **Estimated scope:** M

- [ ] **Task 20: `songSingers.ts` — a bar rung into is a sung bar**

  **Description:** On a sung bar the band is held back for the singer. `isSungBar` asks whether an event of the bar
  still sounds at its ninth sixteenth, so it would miss a note that began in the bar before. Work it out from the notes
  on paper: a note sounds from `slot × hold` for `(slots + over) × hold` sixteenths, and a carry sounds at the start of
  the next chord (spec §1.5).

  **Proof:** RED test — `src/engine/songSingers.test.ts`, "Task 49: isSungBar": a bar whose only sound started in the
  bar before.

  **Acceptance criteria:**
  - [ ] That bar is sung, at holds of 2 and 4. So is a bar whose first half is only a carry that rings past its eighth
        sixteenth.
  - [ ] A bar the tune leaves empty from its middle is still not sung (`SUNG_FROM_STEP` stays 9).
  - [ ] The existing cases pass unmodified.

  **Mutants:** ignore `over`; read the bar's own events; `>=` for `>` at the ninth sixteenth.

  **Verification:** `npx vitest run src/engine/songSingers.test.ts src/engine/AudioEngine.test.ts
  src/systems/busyRun.test.ts src/components/debug` passes.

  **Dependencies:** Task 19.

  **Files:** `src/engine/songSingers.ts`, `src/engine/songSingers.test.ts`

  **Estimated scope:** S

- [ ] **Task 21: `tuneBars.ts` — rests and carries survive development**

  **Description:** A tune is thinned (calm) or filled (busy) with the song's intensity. A calm change ties a note into
  the one before it only where the two touch, and never a note that carries. A busy change skips a note that carries;
  a held note inside its chord may be struck again, as today (spec §1.5). `tuneChanges` counts the same changes.

  **Proof:** RED test — `src/engine/tuneMaker.test.ts`, "Task 11: developed" (where its tests live): Groove and Drift
  tunes at every position.

  **Acceptance criteria:**
  - [ ] At every calm position nothing sounds where the paper rests (spec §5.1).
  - [ ] No busy change splits a carry, and no calm change removes one.
  - [ ] `tuneChanges` equals the changes `developed` can make, for every letter, in every style.
  - [ ] Hymn's developed tunes are unchanged.

  **Mutants:** tie across a rest; split a carry; leave `tuneChanges` counting the old set.

  **Verification:** `npx vitest run src/engine/tuneMaker.test.ts src/engine/tuneBars.test.ts` passes.

  **Dependencies:** Task 15.

  **Files:** `src/engine/tuneBars.ts`, `src/engine/tuneMaker.test.ts`

  **Estimated scope:** M

### Checkpoint: notes that ring
- [ ] `npm test`, types and lint clean.
- [ ] The tune sweep equals the maker checkpoint's baseline but for bars at a hold of 4, and the busy run's sung bars
      are unchanged. Every other difference is explained here.
- [ ] Fresh-session `/checkpoint-review` of Tasks 15 to 21, then his word.

---

### Phase 4: The sweep

The sweep writes tunes for many worlds and checks each one. Tasks 23 to 29 change its checks; each new check is tested
on a sound tune and on one broken by hand (spec §5.1).

- [ ] **Task 22: `songPin.ts`, `debugParams.ts`, `songForm.ts` — `?pin=tune:hook`**

  **Description:** `SongPin` gains `tune?`; `PLACE_PARTS` gains `'tune'`; `songPin.ts` gains `pinnedTune(pin)`, as
  `pinnedCast` is written. `songFrom` takes `pinnedTune(pin) ?? 'hymn'` as the song's character, `songAt`'s `laidOver`
  counts the part, and `pinFaults` names a value that is no character (spec §1.7).

  **Proof:** RED test — `src/engine/songForm.test.ts`: `songOf` under `{ tune: 'hook' }`.
  `src/utils/debugParams.test.ts`: `parsePinParam('tune:hook')`.

  **Acceptance criteria:**
  - [ ] Every tune of every song is in the pinned style, bridges too; the setlist's own song is not handed back.
  - [ ] `tune:polka` is named by `pinFaults` and changes nothing.
  - [ ] The board's candidate still wins for its own type (spec §1.7).
  - [ ] The world does not open on it, and outside the dev server it does nothing.

  **Mutants:** leave it out of `laidOver`; let the pin win over a candidate; take any string as a character.

  **Verification:** `npx vitest run src/engine/songForm.test.ts src/engine/songForm.pinMemo.test.ts
  src/utils/debugParams.test.ts` passes.

  **Dependencies:** Task 14.

  **Files:** `src/types/song.ts`, `src/utils/debugParams.ts`, `src/engine/songPin.ts`, `src/engine/songForm.ts`,
  their tests

  **Estimated scope:** M

- [ ] **Task 23: `tuneSweep.ts`, `tuneSweepReport.ts` — sixteen positions a chord**

  **Description:** A chord's row has eight positions of two slots. Hook starts notes on odd slots, so it needs sixteen,
  one a slot (spec §1.8). `POSITIONS`, the rows and the report's `soundingOf` change together. A carry is shown held at
  the start of the next chord. `RhythmStrip.tsx` draws whatever count it is given.

  **Proof:** RED test — `src/systems/tuneSweep.test.ts`: `tuneRow` on a hand-made tune with a note on slot 11 and a
  carry.

  **Acceptance criteria:**
  - [ ] Sixteen positions a chord; a one-slot note on slot 11 is on position 11 alone.
  - [ ] A carry's slots read as held in the next chord; a rest reads as a rest.
  - [ ] The report's tallies count the same notes as before for Hymn.
  - [ ] The board's strip renders sixteen (`src/board` tests re-pinned where they say eight).

  **Mutants:** halve the slot; drop the carry's held positions; count a held position as a note.

  **Verification:** `npx vitest run src/systems/tuneSweep.test.ts src/board` passes.

  **Dependencies:** Task 15.

  **Files:** `src/systems/tuneSweep.ts`, `src/systems/tuneSweepReport.ts`, `src/systems/tuneSweep.test.ts`, a board
  test where it counts eight

  **Estimated scope:** M

- [ ] **Task 24: `tuneSweep.ts` — `grid`, `breath`, `window` and `bars`**

  **Description:** Four checks still say what only Hymn does. `grid`: a note is where its cell writes it, compared
  with `cellNotes`, or on a change where a carry was struck there. `breath`: silence after the style's
  `landingSlots`, not after the chord's middle. `window`: a landing may sit outside a window under twelve semitones
  and no other. `bars`: an event starts inside its bar and may end past it (spec §1.8).

  **Proof:** RED test — `src/systems/tuneSweep.test.ts`: a Groove tune and a Drift tune faulted today by `grid` and
  `breath`, sound after; and one broken by hand for each check.

  **Acceptance criteria:**
  - [ ] Each check passes sound tunes of all four styles and names a broken one.
  - [ ] A Hymn landing outside its window is still a fault; so is a body note outside a narrow window.
  - [ ] A note sounding between a Hook landing's fourth slot and the chord's middle is a `breath` fault.

  **Mutants:** allow landings outside any window; keep the middle in `breath`; let `grid` pass any slot.

  **Verification:** `npx vitest run src/systems/tuneSweep.test.ts` passes.

  **Dependencies:** Tasks 19, 23.

  **Files:** `src/systems/tuneSweep.ts`, `src/systems/tuneSweep.test.ts`

  **Estimated scope:** M

- [ ] **Task 25: `tuneSweep.ts` — `step` and `shape` read the style's figure**

  **Description:** Both checks read a figure as one chord long, opening against its direction, with no note three
  times running. They read `statementChords`, `openingAgainst` and `repeatsMax` instead (spec §1.8). `walkOf` walks a
  run of up to `statementChords` chords. Moves beside a note dropped under a carry are skipped, a moved carry may be
  one step off, and a note struck on the change is not read as a move.

  **Proof:** RED test — `src/systems/tuneSweep.test.ts`: `writeTune` tunes of each style that the old checks fault,
  and one broken by hand for each check.

  **Acceptance criteria:**
  - [ ] Sound tunes of all four styles pass away from a window's edge; Hymn's readings are unchanged.
  - [ ] Broken by hand: a Drift figure started again on its second chord, a Hymn figure opening its own way, and a
        Groove note four times running are each named.
  - [ ] `readIdea` gives the board a reading for a tune of each style without throwing.

  **Mutants:** walk one chord always; skip every move in a chord with a carry; read `repeatsMax` as 4 for all.

  **Verification:** `npx vitest run src/systems/tuneSweep.test.ts src/board/tuneReading.test.ts` passes.

  **Dependencies:** Task 24.

  **Files:** `src/systems/tuneSweep.ts`, `src/systems/tuneSweep.test.ts`

  **Estimated scope:** M

- [ ] **Task 26: `tuneSweep.ts` — `peak` by style, and the new `offbeat` and `space`**

  **Description:** `peak` applies where `bOver` is true. `offbeat`: an idea's cells meet its style's `offBeatCells`.
  `space`: for Drift, the tune's first note comes after its chord's downbeat (spec §1.8).

  **Proof:** RED test — `src/systems/tuneSweep.test.ts`: `tuneChecks` on a tune broken by hand for each, and on a
  sound one.

  **Acceptance criteria:**
  - [ ] Hook and Groove are never faulted by `peak`; Hymn and Drift still are.
  - [ ] `offbeat` names a Hymn idea of `walk` and `long-short-short`, and a Groove idea with one on-beat cell.
  - [ ] `space` names a Drift tune with a note on slot 0 of its first chord, and no other style's.
  - [ ] Both names are in `TUNE_CHECKS`, so the report lists them.

  **Mutants:** `peak` for all; `offbeat` reads A alone; `space` for every style.

  **Verification:** `npx vitest run src/systems/tuneSweep.test.ts` passes.

  **Dependencies:** Task 25.

  **Files:** `src/systems/tuneSweep.ts`, `src/systems/tuneSweep.test.ts`

  **Estimated scope:** S

- [ ] **Task 27: `tuneSweep.ts` — the new `literal`**

  **Description:** For a style with one cell an idea (Hook), every statement but a varied last has one rhythm and one
  set of moves (spec §1.8). A figure turned at a narrow window may fail it; the report's share says how often.

  **Proof:** RED test — `src/systems/tuneSweep.test.ts`: a Hook tune with one middle statement's note moved by hand,
  and a sound one.

  **Acceptance criteria:**
  - [ ] A changed rhythm or a changed move before the last statement is named; a varied last statement is not.
  - [ ] No other style is read by it.

  **Mutants:** compare rhythm alone; read the last statement too.

  **Verification:** `npx vitest run src/systems/tuneSweep.test.ts` passes.

  **Dependencies:** Task 25.

  **Files:** `src/systems/tuneSweep.ts`, `src/systems/tuneSweep.test.ts`

  **Estimated scope:** S

- [ ] **Task 28: `tuneSweep.ts` — the new `carry`**

  **Description:** A carry is on both chords' step scales, is a note of both chords as the section voices them, and
  never enters the last chord (spec §1.8).

  **Proof:** RED test — `src/systems/tuneSweep.test.ts`: three tunes broken by hand, one a rule, and a sound one.

  **Acceptance criteria:**
  - [ ] Each of the three breaks is named, with its chord.
  - [ ] Sound Groove and Drift tunes over the test's worlds have none.

  **Mutants:** drop each of the three rules in turn.

  **Verification:** `npx vitest run src/systems/tuneSweep.test.ts` passes.

  **Dependencies:** Tasks 17, 25.

  **Files:** `src/systems/tuneSweep.ts`, `src/systems/tuneSweep.test.ts`

  **Estimated scope:** S

- [ ] **Task 29: `tuneSweepReport.ts`, `tunes.harness.ts` — faults and shares by style**

  **Description:** The report counts tunes by style and lists faults by style, with a share each for `step`, `shape`,
  `literal`, `peak` and `flat` (spec §1.8). `tuneSweepSong`, `tuneSweepWorld` and `tuneSweepWorlds` take an optional
  pin. `scripts/sketch/tunes.harness.ts` also runs each new style pinned under Classic, Trench and Polar Low, and
  writes one table of shares beside Hymn's to `scripts/sketch/out/tune-sweep-styles.md`.

  **Proof:** RED test — `src/systems/tuneSweep.test.ts`: `tuneTallies` over worlds swept unpinned and with
  `{ tune: 'hook' }`. The harness itself is a Read of its output.

  **Acceptance criteria:**
  - [ ] Tunes are counted under their own style, and a style's fault share is its faulted tunes over its tunes.
  - [ ] A style with no tunes shows none, not 0%.
  - [ ] The run stays near its minute today; if it passes three, the pinned runs take fewer worlds, and the file says
        how many.

  **Mutants:** divide by all tunes; drop the pin on the way to `songOf`.

  **Verification:** `npx vitest run src/systems/tuneSweep.test.ts` passes; `npm run sketch:tunes` writes the four files.

  **Dependencies:** Tasks 22, 26, 27, 28.

  **Files:** `src/systems/tuneSweep.ts`, `src/systems/tuneSweepReport.ts`, `src/systems/tuneSweep.test.ts`,
  `scripts/sketch/tunes.harness.ts`

  **Estimated scope:** M

### Checkpoint: the sweep — STOP, his read
- [ ] `npm test`, types and lint clean.
- [ ] No fault in `slot`, `scale`, `grid`, `bars`, `offbeat`, `carry`, `breath`, `landing` or `space`, in any style
      under any of the three themes (spec §5.2).
- [ ] Each style's share of `step`, `shape`, `literal`, `peak` and `flat` is written here beside Hymn's. A new style
      over 5% in any is shown to him as a finding, not passed.
- [ ] One tune of each new style from Kryndara's opener is printed for him to read.
- [ ] Fresh-session `/checkpoint-review` of Tasks 22 to 29, then his word.

---

### Phase 5: The weights and the attack cap

- [ ] **Task 30: the `song.character` band key, and Classic's weights**

  **Description:** `'song.character'` joins `SONG_PICK_KEYS`, a `PickBand<SongCharacter>`. `BandFor` types every song
  pick as a direction today, so it learns to tell the two apart. Classic weighs the four 1 each (spec §1.6). No aspect
  may own it. Nothing reads it yet.

  **Proof:** RED test — `src/data/bands/resolveBands.test.ts` and `src/data/bands/classic.test.ts`: the key resolves
  under Classic; the band count and key lists move by one.

  **Acceptance criteria:**
  - [ ] `resolveBands('classic')['song.character']` has weights 1, 1, 1, 1.
  - [ ] The key is refused to an aspect, as the other song keys are.
  - [ ] `songBandsOf` hands back what it did (Architecture Decisions).

  **Mutants:** a weight of 0 in Classic; leave the key out of `SONG_PICK_KEYS`.

  **Verification:** `npx vitest run src/data/bands` passes.

  **Dependencies:** Task 14.

  **Files:** `src/data/bands/bandKeys.ts`, `src/data/bands/resolveBands.ts`, `src/data/bands/classic.ts`, and the two
  tests

  **Estimated scope:** M

- [ ] **Task 31: `themes.ts` — the thirteen themes' weights**

  **Description:** Each theme gains its row, and its "Keys owned" line in the sheets (spec §1.6). In the order Hymn,
  Hook, Groove, Drift: Float 5 0 1 4, Anchor 5 1 2 2, Shatter 1 5 3 1, Undertow 1 0 3 6 (ruling 2), Trench 3 0 1 6,
  Tidepool 2 5 2 1, Floe 4 0 1 5, Thicket 2 1 5 2, Wreck 5 1 1 3, Open Water 3 1 1 5, Vent Field 1 3 5 1,
  Beacon 2 5 2 1, Polar Low 1 3 5 1.

  **Proof:** RED test — `src/data/bands/resolveBands.test.ts`: the thirteen rows as a literal in the test.

  **Acceptance criteria:**
  - [ ] Each theme resolves to the intent's row, Undertow to ruling 2's.
  - [ ] Hook is 0 in Float, Floe, Trench and Undertow, and in no other theme.
  - [ ] The sheets' line for each theme names the key (a Read).

  **Mutants:** Undertow's row from the intent, Hook 1; swap two themes' rows.

  **Verification:** `npx vitest run src/data/bands` passes.

  **Dependencies:** Task 30.

  **Files:** `src/data/bands/themes.ts`, `docs/reference/THEME_AND_ASPECT_SHEETS.md`,
  `src/data/bands/resolveBands.test.ts`, `src/data/bands/loadingContext.test.ts`

  **Estimated scope:** S

- [ ] **Task 32: `singer.ts`, `spawnSystem.ts`, `aspectDeal.ts` — the cap reads the weighted styles**

  **Description:** `singerAttackCap(bpm, weights)` takes the shortest note in the cells of the styles weighted over 0,
  in place of Task 4's Hymn-only reading. `singerBands` takes the weights third, and its callers hand in the table they
  read the tempo from: two calls in `generateAudioAttributes` and one in `dealtFields` (the spec says three in
  `spawnSystem.ts`; there are two). **Heard:** singers in Classic, Thicket, Beacon, Wreck and Open Water start
  sharper from here (spec §1.6).

  **Proof:** RED test — `src/data/bands/singer.test.ts`: Classic's cap 0.1875 s with Hook weighted, 0.375 s without.

  **Acceptance criteria:**
  - [ ] Trench, Floe, Float and Undertow keep 0.667, 0.545, 0.5 and 0.375 s; the other ten halve (spec §1.6).
  - [ ] A robot spawned as a singer, and one dealt an Envelope aspect, are both under their theme's cap; the two agree.
  - [ ] A robot that is not a singer is unchanged.

  **Mutants:** ignore the weights; count a style at weight 0; have the deal hand in Classic's weights.

  **Verification:** `npx vitest run src/data/bands src/systems/spawnSystem.test.ts src/systems/aspectDeal.test.ts`
  passes.

  **Dependencies:** Task 31.

  **Files:** `src/data/bands/singer.ts`, `src/systems/spawnSystem.ts`, `src/systems/aspectDeal.ts`, and their three
  tests

  **Estimated scope:** M

### Checkpoint: the attack
- [ ] `npm test`, types and lint clean.
- [ ] For Kryndara's singers, attack and note density before and after are written here. A seeded robot's density also
      follows its attack (`audibleDensityBand`), so a sharper singer may play more notes in its own melody. He is told
      before he listens.
- [ ] Fresh-session `/checkpoint-review` of Tasks 30 to 32, then his word.

---

### Phase 6: The board

- [ ] **Task 33: `boardRound.ts` — `candidateFaults` follows the style's limits**

  **Description:** The room check applies only to a style that can draw a moved kind, and the two-counts check only
  with two cells an idea (spec §1.9). A window over 24 semitones is a fault too (spec §1.3).

  **Proof:** RED test — `src/board/boardRound.test.ts`: the Hook and Groove records, which today's checks fault.

  **Acceptance criteria:**
  - [ ] The four shipped records have no fault.
  - [ ] A Drift with too little room, a Groove with one note count, and any window of 25 are each named.

  **Mutants:** drop the room check for all; keep the two-counts check for one cell; allow 25.

  **Verification:** `npx vitest run src/board/boardRound.test.ts` passes.

  **Dependencies:** Task 14.

  **Files:** `src/board/boardRound.ts`, `src/board/boardRound.test.ts`

  **Estimated scope:** S

- [ ] **Task 34: `rounds/` — round 1 for Hook, Groove and Drift**

  **Description:** `hook-01.ts`, `groove-01.ts` and `drift-01.ts` join `ROUNDS`. The centre is the shipped record; the
  ranges move `startOdds`, `moveOdds`, `variedOdds`, `window` and `spanMin`, plus `kindOdds` for Groove and Drift
  (spec §1.9). First-cut ranges, Claude's.

  **Proof:** RED test — `src/board/rounds/rounds.test.ts`: `newestRound` gives each style its own round, and the
  file's corner check runs over the new rounds. The ranges themselves are a Read.

  **Acceptance criteria:**
  - [ ] `newestRound('hook')`, `('groove')` and `('drift')` give their round 1; Hymn's is still round 2.
  - [ ] No corner of any range is a fault, so all eight candidates of each play.
  - [ ] No range moves one of the six fields that are what a style is; Hook's leaves `kindOdds` alone.

  **Mutants:** a Drift `window.ahead` range that starts at 9; file Groove's round under Hook.

  **Verification:** `npx vitest run src/board` passes.

  **Dependencies:** Tasks 10, 33.

  **Files:** `src/board/rounds/hook-01.ts`, `src/board/rounds/groove-01.ts`, `src/board/rounds/drift-01.ts`,
  `src/board/rounds/index.ts`, `src/board/rounds/rounds.test.ts`

  **Estimated scope:** M

- [ ] **Task 35: `Board.tsx` — the style pick**

  **Description:** A style pick beside the song and type picks. The board plays the picked style's newest round; marks
  and exports already carry the style (spec §1.9). A pick while a listen plays stops it, as the other picks do. The
  `round` prop stays for tests and fixes the style where given.

  **Proof:** RED test — `src/board/Board.test.tsx`: with the fake world, picking Groove and pressing Play hands
  `playAt` a candidate in Groove's style.

  **Acceptance criteria:**
  - [ ] Four styles, Hymn first and picked at the start; the round line names the picked one.
  - [ ] A pick mid-listen stops it. Marks made under one style are not shown under another.
  - [ ] An export under Drift names Drift in its style and its file name.
  - [ ] Its words are in `boardWords.ts`.

  **Mutants:** always play Hymn's round; let the listen run on; key the marks without the style.

  **Verification:** `npx vitest run src/board` passes.

  **Dependencies:** Task 34.

  **Files:** `src/board/Board.tsx`, `src/board/boardWords.ts`, `src/board/Board.test.tsx`

  **Estimated scope:** S

- [ ] **Task 36: `blindSet.ts` — eight tunes, shuffled**

  **Description:** New and pure: `blindSet(where, seed)` gives eight candidates, two of each style's newest round, in
  an order shuffled by the seed. A faulty candidate gives way to the style's next (spec §1.9). It takes the rounds as
  an argument with the shipped ones as default, so a test can hand in a faulty one. `blindScore(set, guesses)` counts
  the right ones and says whether he passes: six of eight, each style named right once (ruling 3).

  **Proof:** RED test — `src/board/blindSet.test.ts`.

  **Acceptance criteria:**
  - [ ] Two of each style; the same for the same seed; the order differs over many seeds, and no style favours a place.
  - [ ] Candidates 1 and 2 are taken; with 1 faulty, 2 and 3.
  - [ ] 6 right with every style named passes; 6 right with one style never right does not; 5 does not.

  **Mutants:** no shuffle; keep a faulty candidate; drop the "each style once" rule.

  **Verification:** `npx vitest run src/board/blindSet.test.ts` passes.

  **Dependencies:** Task 34.

  **Files:** `src/board/blindSet.ts`, `src/board/blindSet.test.ts`

  **Estimated scope:** S

- [ ] **Task 37: `BlindListen.tsx` — the rows, the guesses and Reveal**

  **Description:** New: eight numbered rows, each with Play and four guess buttons, then Reveal and New set (spec
  §1.9). It takes the set, the row playing and `onPlay` as props, and holds only the guesses. Before Reveal nothing on
  the page or in an element's label, class or data attribute says which style a row is; the four guess buttons
  naturally name all four on every row.

  **Proof:** RED test — `src/board/BlindListen.test.tsx`.

  **Acceptance criteria:**
  - [ ] Before Reveal, two sets with the same places and different styles render the same markup. This catches a leak
        by any route.
  - [ ] Reveal is disabled until all eight have a guess, then shows each row's style, the score and whether it passes.
  - [ ] A guess can be changed until Reveal and not after. The picked guess is `aria-pressed`.
  - [ ] Nothing is written to storage. Its words are in `boardWords.ts`.

  **Mutants:** a `data-style` on the row; enable Reveal at seven; allow a guess after Reveal.

  **Verification:** `npx vitest run src/board/BlindListen.test.tsx` passes.

  **Dependencies:** Task 36.

  **Files:** `src/board/BlindListen.tsx`, `src/board/boardWords.ts`, `src/board/BlindListen.test.tsx`

  **Estimated scope:** M

- [ ] **Task 38: `Board.tsx` — the blind listen as a second mode**

  **Description:** A switch between the board and the blind listen. In the blind listen the song and type picks stay;
  the style pick, the round line, the rows, the marks and Export are gone (spec §1.9). Play plays the row's tune
  undeveloped, as the board's Undeveloped button does. New set takes the next seed. Under `?debug` the console's
  listen report leaves out what would name the style.

  **Proof:** RED test — `src/board/Board.test.tsx`: switch, press Play on row 3, and `playAt` gets the third
  candidate of the set.

  **Acceptance criteria:**
  - [ ] No style name is on the page outside the guess buttons before Reveal.
  - [ ] Switching mode, changing a pick and New set each stop the listen and clear the guesses.
  - [ ] Back on the board, the marks are as they were.
  - [ ] Under `?debug`, no console line of a blind listen names a style or a candidate.

  **Mutants:** keep the guesses on leaving; leave the round line up; play the board's row 3.

  **Verification:** `npx vitest run src/board` passes.

  **Dependencies:** Tasks 35, 37.

  **Files:** `src/board/Board.tsx`, `src/board/boardWords.ts`, `src/board/Board.test.tsx`

  **Estimated scope:** M

- [ ] **Task 39: `BlindListen.css`, `Board.css` — the look of the picks and the blind listen**

  **Description:** Style the style pick, the mode switch and the blind rows to match the board. The new file is
  loaded by `BlindListen.tsx`. No row's look differs by its style before Reveal.

  **Proof:** Look — `npm run dev`, `http://localhost:5173/trace-atlas/board.html`: both modes at desktop width and at
  360 px, with a guess made, a row playing, and after Reveal.

  **Acceptance criteria:**
  - [ ] A row's Play and four guesses fit at 360 px, wrapped if they must; nothing scrolls sideways.
  - [ ] No control changes size when its state changes. The picked guess and the row playing are told apart without
        colour alone, and focus is visible.
  - [ ] Sixteen positions a chord are still readable on a candidate's strip at 360 px.

  **Mutants:** None (no test).

  **Verification:** The Look, recorded in the commit.

  **Dependencies:** Task 38.

  **Files:** `src/board/BlindListen.css`, `src/board/Board.css`, `src/board/BlindListen.tsx` (the import)

  **Estimated scope:** S

### GATE 1: the four styles on the board — STOP, his listen (spec §5.3)

Before he listens, Claude runs `npm test` and `npm run sketch:tunes` (the shares go here), and plays one candidate of
each style once to see that it sounds and logs no error.

- [ ] In Kryndara, he would keep at least one candidate of each of Hook, Groove and Drift.
- [ ] In the blind listen he gets six of eight, each style named right at least once.
- [ ] He is asked three things by name: does a carry ever sound sour (ruling 4), does the sharper singer attack bother
      him, and does a note held over the bar line at 160 BPM and over sound right.

**If a style fails:** his marks and notes write its round 2 (a new file in `rounds/`, one commit), he listens again,
and the winning numbers go into `TUNE_STYLES` (one commit, its proof the limits test of Task 14 and a clean sweep).
These are written here as Tasks 39a, 39b and so on. **If one passes with a candidate he likes better than the
centre,** its numbers go into the record the same way, on his word.

- [ ] **Task 40: docs for slice A**

  **Description:** Bring the docs to the shipped code. `docs/MELODY_SYSTEM.md`: the style record and its new fields,
  the cells' entries, a carry on paper and in bars, development, the sung bar, the counter-melody's held notes.
  `docs/reference/TUNE_SHEET.md`: the four styles' numbers and all the cells. `docs/HARMONY_SYSTEM.md`: a carry
  reserved by both chords. `docs/LISTENING_BOARD.md`: the style pick and the blind listen. `docs/SONG_SYSTEM.md`: the
  pin's `tune` part.

  **Proof:** Read — human review. No test file.

  **Acceptance criteria:**
  - [ ] Every named function, field and number is checked against the source, not this plan.
  - [ ] No doc still says a tune has one style's rhythm rules, that a note is cut at a bar line, or that a chord has
        eight positions.
  - [ ] The singer's attack cap reads as weighted wherever a doc gives it.

  **Mutants:** None (no test).

  **Verification:** Each doc read through once; links opened.

  **Dependencies:** Gate 1.

  **Files:** the five docs above

  **Estimated scope:** M (docs only)

### Checkpoint A: Slice A complete — STOP, his PR
- [ ] `npm run build:types`, `npm run lint`, `npm test`, `npm run build` clean; `dist/` holds no board file.
- [ ] Kryndara unpinned in the app: it sings, with no console error.
- [ ] `?pin=tune:groove` in the app: a carry rings across a change, and the harmony stops there.
- [ ] Fresh-session `/checkpoint-review` of Tasks 33 to 40.
- [ ] His review, push, PR and merge of `feature/tune-styles-board`.

---

### Phase 7: The draw (Slice B, `feature/tune-styles-draw`, from `main` after the merge)

- [ ] **Task 41: `songCharacter.ts` — the three draws**

  **Description:** New and pure: `songCharacters(worldKey, place, band)`, as written in spec §4, with
  `BRIDGE_CHARACTER_ODDS` (1/3) in `src/constants/index.ts`. The weighted pick `characterOn` follows `directionOn` in
  `songMap.ts`, which is private and typed to directions; it gives nothing where every weight is 0. No caller yet.

  **Proof:** RED test — `src/engine/songCharacter.test.ts`.

  **Acceptance criteria:**
  - [ ] The same world, place and weights give the same answer; three draws are taken whatever is used (spec §1.7).
  - [ ] A weight of 0 is never drawn, bridge included; with one style weighted, song and bridge are both it.
  - [ ] Over many places each share is near its weight, and about a third of bridges differ.
  - [ ] It does not read the tempo or an earlier song.

  **Mutants:** let the bridge draw the song's own again; draw a weight of 0; take the third draw only when needed.

  **Verification:** `npx vitest run src/engine/songCharacter.test.ts` passes.

  **Dependencies:** Checkpoint A.

  **Files:** `src/constants/index.ts`, `src/engine/songCharacter.ts`, `src/engine/songCharacter.test.ts`

  **Estimated scope:** S

- [ ] **Task 42: `songForm.ts` — each song draws its character**

  **Description:** `SongBands` gains `character`, `songBandsOf` fills it, `bandsKeyOf` lists its weights, and
  `songFrom` takes the drawn character where no pin names one (spec §1.7). The bridge still follows the song until
  Task 43. Test fixtures that write a `SongBands` by hand gain the field. The tests that pin every song as Hymn
  ("Groundwork Task 12") are re-pinned. **Heard from here:** worlds sing in all four styles.

  **Proof:** RED test — `src/engine/songForm.test.ts`: over many worlds, songs have the characters `songCharacters`
  gives.

  **Acceptance criteria:**
  - [ ] No song has a character its theme weights at 0 (spec §5.4).
  - [ ] `songOf` under two bands that differ only in these weights gives two answers, in either order (spec §5.1).
  - [ ] `?pin=tune:hymn` gives Hymn throughout; `sameSong` still does not read the character.
  - [ ] A new theme on a running world redraws the characters.

  **Mutants:** leave the weights out of `bandsKeyOf`; always hand in Classic's weights; let the draw win over the pin.

  **Verification:** `npx vitest run src/engine src/data/bands src/systems` passes. Run it first with the draw in place
  and count the test files that fail only because their world is no longer Hymn. Over five, move those tests to
  `tune: 'hymn'` or a Hymn-only weight in a commit of their own before this one.

  **Dependencies:** Task 41.

  **Files:** `src/data/bands/bandKeys.ts`, `src/data/bands/resolveBands.ts`, `src/engine/songForm.ts`,
  `src/engine/songForm.test.ts`, and the fixtures in `resolveBands.test.ts`, `songMap.test.ts`, `busyRun.test.ts` (one
  field each)

  **Estimated scope:** M

- [ ] **Task 43: `songForm.ts` — a bridge of another character**

  **Description:** Where the bridge differs, `songFrom` puts its character on the bridge's section plan and on the
  section built from it, before `songStyles` reads either (spec §1.7). `SectionPlan` gains `character?`. The song's
  tunes are written twice, on the plans and again on the finished song; both must find the same style.

  **Proof:** RED test — `src/engine/songForm.test.ts`: "songTunes after songOf writes nothing new", over worlds whose
  bridge differs.

  **Acceptance criteria:**
  - [ ] That test passes: the plans and the finished song agree (spec §5.1).
  - [ ] Every section but the bridge, connectors included, carries no character and reads the song's.
  - [ ] A bridge with the song's own character carries none. The `tune` pin covers bridges; a bridge candidate still
        wins its type.
  - [ ] Every sung note is a slot of its chord over worlds with such bridges.

  **Mutants:** set it on the section alone; on the plan alone; on a connector beside the bridge.

  **Verification:** `npx vitest run src/engine src/systems` passes.

  **Dependencies:** Task 42.

  **Files:** `src/engine/songForm.ts`, `src/engine/songForm.test.ts`

  **Estimated scope:** S

- [ ] **Task 44: `hudLines.ts` — the character on the `?debug` song line**

  **Description:** `songLine` gains the character of the section playing: ` · hook`, or ` · drift (song: hymn)` on a
  bridge of another (spec §1.7). Read through `sectionCharacter`. Developer text, not content.

  **Proof:** RED test — `src/components/debug/hudLines.test.ts`.

  **Acceptance criteria:**
  - [ ] Both forms read as the spec writes them; a connector shows the song's.
  - [ ] The rest of the line is unchanged.

  **Mutants:** always show the song's; show `(song: …)` when they agree.

  **Verification:** `npx vitest run src/components/debug` passes.

  **Dependencies:** Task 43.

  **Files:** `src/components/debug/hudLines.ts`, `src/components/debug/hudLines.test.ts`

  **Estimated scope:** XS

### Checkpoint: the draw
- [ ] `npm test`, types and lint clean.
- [ ] `npm run sketch:tunes`, unpinned, under Classic, Trench and Polar Low: spec §5.2's list is clean, and each
      theme's count of tunes by style is near its weights.
- [ ] Fresh-session `/checkpoint-review` of Tasks 41 to 44.

### GATE 2: the styles in worlds — STOP, his listen (spec §5.3)

Before he listens, Claude finds him a world and song whose bridge changes, with the `?pin=song:…,section:…` link that
opens on it, and says which styles the first songs of each listed world have. Claude also reads the `?debug` underrun
line and the voice count on a Hook chorus whose singer has a long release, and writes both here (spec §5.3).

- [ ] Kryndara, then Shatter, Trench, Thicket and Open Water: he hears what kind of song each is.
- [ ] He hears the bridge that changes, as part of its song.
- [ ] Nothing in the singer's attack or the band's level bothers him.
- [ ] The underrun line and voice count on that Hook chorus are written here, beside a Hymn chorus in the same world.

A weight or a style's number that has to change is his to say (spec §3, "Ask first"), and is written here as Task 44a
and so on.

---

### Phase 8: Docs

- [ ] **Task 45: `SONG_SYSTEM.md`, `MELODY_SYSTEM.md`, `TUNE_SHEET.md` — the draw**

  **Description:** Document the three draws and their stream, the bridge's own character, the weights and where they
  live, the memo's key, and the `?debug` line. Fix what still says every song is Hymn, the pin's section included.

  **Proof:** Read — human review. No test file.

  **Acceptance criteria:**
  - [ ] Every name and number is checked against the source; the weights point to the theme sheets and are not copied.
  - [ ] No doc still says the character is always `hymn`.

  **Mutants:** None (no test).

  **Verification:** Each doc read through once; links opened.

  **Dependencies:** Gate 2.

  **Files:** `docs/SONG_SYSTEM.md`, `docs/MELODY_SYSTEM.md`, `docs/reference/TUNE_SHEET.md`

  **Estimated scope:** S (docs only)

- [ ] **Task 46: `roadmap.md`, `plan.md` — 109 shipped**

  **Description:** Roadmap 109's status, what shipped, and what is left open (spec §7.3, plus anything the gates
  found). plan.md's Stage 10 line. Archiving is on his word, not here. If he wants the characters in CLAUDE.md's
  reference lines, the wording is shown to him first (spec §2).

  **Proof:** Read — human review. No test file.

  **Acceptance criteria:**
  - [ ] The status names both PRs and both gates' results as they happened.
  - [ ] Every deferred item of spec §7.3 has a home: a stage, the backlog or this entry.

  **Mutants:** None (no test).

  **Verification:** Links opened.

  **Dependencies:** Task 45.

  **Files:** `docs/todo/roadmap.md`, `docs/todo/plan.md`

  **Estimated scope:** XS

### Checkpoint B: Complete — STOP, his PR
- [ ] `npm run build:types`, `npm run lint`, `npm test`, `npm run build` clean.
- [ ] Spec §5.4's four success criteria, each with what showed it.
- [ ] Anything not looked at or listened to is named here, not skipped.
- [ ] His review, push, PR and merge of `feature/tune-styles-draw`.

## Risks and Mitigations

| Risk | Impact | Mitigation |
|---|---|---|
| Task 42 changes the songs of most worlds, so tests pinned to a world's Hymn song fail in many files | High | Counted before the commit; over five files they move to a pinned Hymn first, in their own commit |
| The carry, a note dropped under it and the figure's moves tangle in `writeBody` | High | Split in two (Tasks 15 and 16), settled after the figure is made; `repeatsMax` is checked again after |
| Sweep checks loosened for the new styles stop catching Hymn's faults | Medium | Every changed check has a Hymn case broken by hand; Hymn's readings must not change |
| The sharper attack also raises a singer's seeded note density | Medium | Measured at the attack checkpoint and told to him before Gate 1 |
| Hook in a seven-semitone window comes out flat or turned at the edge too often | Medium | `flat` and `literal` shares at the sweep checkpoint; over 5% stops there, before the board is built |
| A style leaks in the blind listen through a label, a class or the console | Medium | Two sets with different styles must render the same markup (Task 37); the console is covered in Task 38 |
| Eight Hook notes a chord on a long release go over the voice budget | Medium | Read on `?debug` at Gate 2 (spec §5.3) |
| A chord longer than one hold is not written today; `isSungBar` and the bars assume holds only through `placeIn` | Low | Both keep reading chord lengths through `placeIn` and `chordPlaceIn`; phase 5 of the overhaul draws the first |

## Open Questions

The spec's six are ruled (§7.1). These nine are Claude's fill-ins where the spec was silent or the code disagreed,
approved with the plan on 2026-12-30.

1. **The `tune` pin is built in slice A, not B,** so the sweep can check whole songs in the new styles before Gate 1
   (Task 22).
2. **An idea's first note is never moved to make a carry work.** It ends at the change instead (Task 16).
3. **Thinning a tune never removes a carry** (Task 21). The spec says it only for filling.
4. **The counter-melody's notes are held over the bar line too,** since they are cut by the same function (Task 19).
5. **The window keeps a spare step only where the style can use it:** above if it varies its last statement, below if
   its second half may start on another note (Task 12). The spec gives the rule and not the numbers.
6. **The blind listen plays each tune undeveloped** (Task 38).
7. **The blind listen says pass or not on Reveal,** by ruling 3's bar (Task 36). The spec asks for the score alone.
8. **The gate's docs come after the gate,** so a round 2 does not make them stale (Tasks 40, 45).
9. **Under `?debug` the console says nothing of the style in a blind listen** (Task 38).
