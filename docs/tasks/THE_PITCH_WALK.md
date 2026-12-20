# Implementation Plan: The Pitch Walk — the singer's tune moves by step, in a shape, and comes home

Source spec: [docs/specs/THE_PITCH_WALK.md](../specs/THE_PITCH_WALK.md) (written 2026-12-17, its ten questions ruled the
same day, §7.2; not yet approved as a whole). Source intent: [docs/intent/the-pitch-walk.md](../intent/the-pitch-walk.md).
Roadmap [104](../todo/archive/roadmap-archive.md#104-the-pitch-walk-the-singers-tune-moves-by-step-in-a-shape-and-comes-home); Stage 7 of
[plan.md](../todo/plan.md).

**Status: shipped and archived, 2026-12-20.** All 31 tasks are built and merged (the reserve PR, #706, and the walk PR,
#707); Gate W passed at his listen and his rulings of 2026-12-20, nothing struck; roadmap 104 is archived. What was left
as it is stands on roadmap 104's stub and in Results, "Gate W". The status as it stood while planning follows.

**Status (2026-12-18): Tasks 1 to 13 built and merged (the reserve PR, #706; Checkpoints Phase 1, A, B and C ticked); Tasks 14 to 16 built on `feature/pitch-walk` (Checkpoint D ticked); Tasks 17 to 31 not started. Not approved as a whole.** Every code claim here was read on
`docs/pitch-walk-intent` (770e6278, on `main` at aa6ffc7c, roadmap 103 merged and archived), with the spec, plan.md's
Stage 7 and this file uncommitted on that branch for his commit and PR. The build starts at Task 1 on
`feature/pitch-walk-reserve` from `main` once both are merged; `feature/pitch-walk` follows from `main` once the first
slice is on it (spec §6). The spec's open questions are all ruled (§7.2); none changes a task. Eight things were found
while planning, each a fill-in of Claude's and listed under Open Questions for him to strike.

**Eight things found while planning.**

- **The sweep's grid test pins today's failures by count.** `tuneSweep.test.ts`'s "the grid" (line 622) expects
  `{ 'step B': 88, 'window B': 87 }` over the 121 worlds. Every task of Phase 7 moves every tune, so the first of them
  (Task 20) re-aims it to the six checks that hold by construction (`slot`, `grid`, `bars`, `landing`, `breath`,
  `alike`), and Task 27 re-pins it to none at all, the spec's §5.4 (Open Question 1).
- **Three grid tests re-voice every chord and will fail the moment the reserve is switched on.** `songForm.test.ts`
  lines 290 to 342 and 679 to 702 call `voiceChord(role, key, colours, before, order, draws)` and compare; lines 704 to
  726 bound the keep ratio at `BACK_KEPT_ODDS` or over. So the chord carries which slots were reserved
  (`BuiltChord.reserved`, Open Question 2), the re-voice tests hand the reserve back from it, the ratio test counts
  unreserved slots only, and all three change in the switch-on commit, Task 10.
- **The chord sweep's checks must learn the reserved slot before the switch, not after.** `chordSweep.test.ts` runs
  `sweepChecks` over the grid and expects none (line 838). Tasks 8 and 9 land before Task 10.
- **The spec's "between tally reads 100 %" needs the needs to count a between note.** A between note has no pitch on
  paper; the reader gives it the chord's note strictly between its neighbours nearest the middle. With today's maker
  still in place, `tuneNeeds` counts, for a between note, the step-scale note that rule would pick (Open Question 3), so
  the reserved slot is the slot the reader finds; the `walk` slice strikes both. A sus chord's six-note scale can have
  no note between two neighbours three semitones apart, so the run is read as "about every", not asserted at 100 %.
- **`tuneTables.test.ts` is not unchanged, as spec §5.1 says it is.** It reads `TUNE_MOVE_ODDS.climb` (lines 85 to 93)
  and `TUNE_WINDOW.under`/`.over` (lines 96 and 97). Its rows move with the constants in Tasks 20 and 23 (Open Question
  4).
- **The counter-melody keeps its core ladder, so the rung functions become generic.** Spec §1.8 strikes `stepRungs`,
  `nearestCore` and `rungsBetween`, but `counterOf` moves "a rung down" on the chord's four core tones and its test
  holds every note a core tone. So `stepDegrees`, `nearestStep` and `stepsBetween` take any pitch-class list laid
  octave on octave, and `counterOf` calls them on `coreTones` (Open Question 5).
- **The readers must stop naming the frame before the frame changes.** `tuneBars.ts` and `tuneSweep.ts` call
  `coresOf(written)` and read `TUNE_WINDOW` for themselves. Task 15 puts `framesOf`, `tuneWindowOf` and
  `ideaWindowOf` in the maker and the readers through them, so the degree note (Task 16) and the one window (Task
  20) each touch the maker and its tests alone.
- **Two tallies need a fact the idea does not carry.** B's redraws for the high point cannot be read off its notes;
  `Idea` gains `redraws?: number` (Open Question 6). The second cell's draw, "two of the same count: the second is drawn
  again", is taken as one draw over the cells of another count, so a tune is always five draws (Open Question 7).

## Overview

Two build branches (spec §0, §6), one a slice, each from `main` once the one before is on it. The first ends in a PR
with no listen; the second ends in Gate W, his listen on the three presets. Thirty-one tasks in eight phases.

**Slice 1, `feature/pitch-walk-reserve`** (Phases 1 to 4, Tasks 1 to 13): `voiceChord` takes `reserve`, the notes a
chord's back slots play before they are kept or picked; `stepScale` and `tuneNeeds`; the builders hand each chord its
needs; `tunesFor`, the one writer `songOf` and `songTunes` share; `sectionNeeds`, what a section will sing; the chord
sweep's rows, `back` and `passing` checks and tally learn the reserved slot; then the switch, `songOf` writing the
tunes before the chords; the tune sweep's `reserved` and `unsung` tallies; the runs; the docs. **Checkpoint C** is the
PR: his review, his Melody Logic sentence in CLAUDE.md (spec §3), his merge.

**Slice 2, `feature/pitch-walk`** (Phases 5 to 8, Tasks 14 to 31): the step-scale helpers; the readers through the
maker; a paper note as a degree; the between note struck in three commits; the one window; the figure by step; two
cells an idea; the kind and the second half; the variation; B its own figure, then the swap; the sweep's checks and
tallies rewritten; the runs; the sheet and the system docs. **Checkpoint G = Gate W** (stop): his listen, then his
PR. Nothing after it is planned; a strike goes back through the sheet's table and the sweep, then the listen again
(spec §5.3).

Four places stop for Crawford: Checkpoint C (the reserve PR and the guardrail sentence), its merge, Gate W, and the
walk PR.

## Architecture Decisions

Each is Claude's unless it names his word. Where one departs from the spec's §2 or §4 it says so.

- **The chord says which slots were reserved.** `voiceChord` returns `reserved?: readonly number[]`, the back slots
  (5 to 7) laid from `reserve`, present only when one was; `BuiltChord` gains the field (plain JSON, never stored:
  `types/song.ts` says so of the chord). The chord sweep's rows, its `back` and `passing` checks and its tally read it;
  the tune sweep's `reserved` tally reads it off the sections' chords; the grid tests that re-voice a chord hand it
  back as the reserve (its slots' pitch classes, in slot order, which is the order up from the root `tuneNeeds` gives).
  Spec §2 names no such field; without it every reader would write the tunes again to know.
- **`tunesFor` lives in `songSingers.ts`, beside `songTunes`.** `songForm.ts` already imports `songSingers.ts` at run
  time (the casting, the singers) and `songSingers.ts` imports `songForm.ts` as a type only, so there is no cycle; and
  the tune maker keeps knowing no song (its header's rule). `tunesFor(where, writtenByType)` is pure and unmemoised;
  `songTunes` keeps its memo and its signature and calls it. Spec §1.6 allowed either file.
- **`sectionNeeds` is the one count, read from the walked types before any section is built.** `sectionTune` reads a
  built song; `songFrom` has none yet. So `sectionNeeds(section, tunes, writtenByType, beforeType?)` in
  `songSingers.ts` takes what `songFrom` has (the type, its variant, its written progression and colours; the song's
  tunes; each walked type's written progression; the drawn type before an outro) and gives one list of pitch classes a
  chord, or nothing, by the cases of spec §1.6. `coloursOf` (exported from `songWalks.ts`) gives `songFrom` the
  section's colours before `sectionOf` does the same inside. The worlds test holds the two counts to one: every
  section `sectionTune` says sings has every paper note held, and its reserved slots are exactly `sectionNeeds` of
  `songTunes`'s tunes.
- **The reserved slot ignores its draw pair; the pairs do not shift** (spec §3). `backSlots` lays the reserved notes
  into slots 5, 6, 7 in order, then walks the slots left with each slot's own pair from `back`, so a chord with one
  reserved note keeps and picks slots 6 and 7 on their pairs exactly as today.
- **A reserved note's spelling and mark.** A reserved note that is one of the chord's passing tones takes that
  passing tone's name (`passingOf`'s); the second colour at one colour takes the recipe's spelling (`spellChord`'s
  `second`, which `frontOf` must now keep on the one-colour `Front`); both are marked `false` in `tones` (his, Q4).
  A reserved note counts as held (no note twice) and, where it rubs, as the chord's one rub, so no pick after it
  rubs; two reserved notes may both rub (his, Q3).
- **The readers read through the maker.** `framesOf(written)` (each chord's frame, the list a note's height is read
  on: today its core tones, from Task 16 its step scale), `tuneWindowOf(tune, frames)` (the whole tune's window, as
  `octaveShift` computes it today) and `ideaWindowOf(tune, letter, frames)` (an idea's window, as the sweep's
  `window` check computes it today) are exported from `tuneMaker.ts` in Task 15 with today's arithmetic exactly, and
  `tuneBars.ts` and `tuneSweep.ts` call them. Task 16 changes what `framesOf` returns; Task 20 makes both windows the
  one window. No reader imports `TUNE_WINDOW` after Task 15.
- **The step functions are generic.** `stepDegrees(scale, height, n)`, `nearestStep(scale, height)` and
  `stepsBetween(scale, from, to)` take any pitch-class list laid octave on octave. On a chord's step scale they are the
  walk's; on its core tones they are the counter-melody's rungs, so `stepRungs`, `nearestCore` and `rungsBetween` go in
  Task 16 and the counter-melody's rules do not move (spec §1.7).
- **The between note is struck in three commits, before the rules change.** The writers first (nothing marks one), the
  sweep's check and words second, the fields and the reader's branch last: each commit compiles and is green, and the
  figure's rules (Phase 7) are written on paper with no between note to reason about.
- **The ladder becomes the step scale in one commit, the climb kept for one more.** Task 21 moves `ideaBody` from each
  chord's core tones to its step scale (the figure, the figure again and today's climb all in steps), so the second
  phrase is never without a rule; Task 23 strikes the climb when the kinds take its place.
- **Where the kind's draws fall.** On an idea's stream, in the order spec §1.4 writes the rules: the first note, the
  kind, the figure's moves, the shift (moved) or the again start (again), then the variation's two draws. A forced move
  (the first move against the direction, a step back after a skip, the chain's step) takes no draw. B's swap draw is
  the first draw on B's stream and is taken before A is written, so A knows whether to keep `TUNE_A_HEADROOM` (spec
  §1.4 rule 4: an A whose B is its own figure keeps it; a swapped B needs no high point).
- **The cells' draws.** `tuneCells` takes five draws on the tune's stream whatever is used: the family; A's first cell,
  even over the cells not in `taken`; A's second, even over the cells not in `taken` whose count differs from the
  first's; B's first, even over the cells other than A's busy cell; B's second, even over the cells other than A's busy
  whose count differs from B's first's. The busier of each pair is the busy cell. So A's busy cell is never a taken
  cell, whichever of its two is busier, and the `alike` check and the `taken` chain read it (spec §1.5).
- **What `Idea` carries** (spec §4, and two of Claude's): `cells: { busy, plain }`, `kind`, `swap?: true` on B,
  `low?: true` and `flat?: true`, and `redraws?: number` (the tries the high-point or flat redraw took, for the tally).
  The shift drawn, the again start and the variation's kind are read off the notes by the sweep, not carried.
- **The swapped B's shape.** B's first phrase plays A's figure's moves cut to A's plain cell from A's first note, the
  figure again as A's rule 6 did it (A's chain, falling where A falls), the half close kept; its second phrase plays A's
  figure's full moves in A's busy cell from the start A's kind gave A (A's shift, A's again start, A's inversion), the
  chain as A's; its variation is its own (rule 8 on B's stream); its landings its own; `cells` are A's, `kind` A's,
  `swap: true`. The sweep's `shape` check reads a swapped B against A.
- **The tune sweep's pinned grid count moves twice.** Task 20 re-aims it to the six by-construction checks; Task 27
  pins it to none (the spec's success criterion). In between, the sweep's `core`, `step`, `window` and `peak` are read
  by the run, not by a test.
- **Order of the slices' docs** (spec §6): HARMONY_SYSTEM.md's back slots and the chord grammar sheet on `reserve`
  (Task 13); the tune sheet, MELODY_SYSTEM.md's tune and HARMONY_SYSTEM.md's "A tune's note and its slot" on `walk`
  (Tasks 30, 31); roadmap 104's status at each; CLAUDE.md's sentence his, before Checkpoint C's merge, not a task
  here.

## Dependency Graph

```
SLICE 1  feature/pitch-walk-reserve

PHASE 1  the reserved slot
Task 1 (voiceChord's reserve: laid, spelt, marked, reserved)
        │
Task 2 (the keeps and picks round it; the rub)

PHASE 2  what a chord needs
Task 3 (stepScale)
        │
Task 4 (tuneNeeds — needs 3)
Task 5 (chordOf, chordsOf, sectionOf take the needs — needs 1)
Task 6 (tunesFor; songTunes calls it)
        │
Task 7 (sectionNeeds — needs 4, 6)
  Checkpoint A

PHASE 3  the chord sweep learns the slot, then the switch
Task 8 (the rows, the reserved reason, back and passing — needs 1)
Task 9 (the tally and its line — needs 8)
        │
Task 10 (songOf writes the tunes first and hands each section its needs — needs 5, 7, 9)
  Checkpoint B

PHASE 4  the tune sweep, the runs, the docs
Task 11 (the reserved and unsung tallies — needs 10)
Task 12 (the runs — needs 11)
Task 13 (HARMONY_SYSTEM.md, the chord grammar sheet, roadmap 104)
  Checkpoint C = the reserve PR (stop) ── his CLAUDE.md sentence ── his review ── merge

SLICE 2  feature/pitch-walk

PHASE 5  the paper note on the step scale
Task 14 (stepDegrees, nearestStep, stepsBetween)
Task 15 (the readers through framesOf, tuneWindowOf, ideaWindowOf)
        │
Task 16 (TuneNote.tone as a degree; the rungs struck — needs 14, 15)
  Checkpoint D

PHASE 6  the between note struck
Task 17 (the writers)
        │
Task 18 (the sweep's check, positions, tallies, words)
        │
Task 19 (the fields and the reader's branch)
  Checkpoint E

PHASE 7  the idea rewritten
Task 20 (the one window: TUNE_WINDOW behind and ahead, the headroom; TUNE_SPAN_MAX struck)
        │
Task 21 (the ladder is the step scale: the figure, the figure again, the climb in steps)
        │
Task 22 (two cells an idea)
        │
Task 23 (the kind and the second half; the climb struck — needs 20, 21, 22)
        │
Task 24 (the variation)
        │
Task 25 (B its own figure: the first note, the high point by redraw, low; the fix-up struck)
        │
Task 26 (B the swap)
  Checkpoint F

PHASE 8  the sweep, the runs, the sheet, the docs
Task 27 (the checks: scale, step, shape, window, peak; the grid re-pinned to none — needs 26)
        │
Task 28 (the tallies and the words)
        │
Task 29 (the runs)   Task 30 (the tune sheet)   Task 31 (MELODY_SYSTEM.md, HARMONY_SYSTEM.md, roadmap, plan.md)
  Checkpoint G = Gate W (stop) ── his listen ── his PR
```

## Task List

Every task names its **Proof**: **RED test** for a task that changes behaviour (a test that imports the code and
fails first, in the file named); **Read** for a docs task or a run (a human read of the page or the sweep's output).
Only a RED-test task lists a `*.test.ts` in its Files. A refactor with no behaviour change (Task 15) names the
existing tests, unmodified, as its proof. Every task's **Mutants** are the breaks a reviewer makes to see the new test
fail; a mutant that survives means the test is fixed or the code deleted, never shrugged (the TDD rule). **Verification**
on every task ends with `npm run build:types` and `npm run lint` clean; it is written once here and not repeated.

### Phase 1: The reserved slot (`harmonySystem.ts`)

- [x] **Task 1: `voiceChord` takes `reserve`: the notes laid first, spelt, marked, and named on the chord**

  **Description:** `voiceChord(role, key, colours, before?, order?, back?, reserve?)` in `src/engine/harmonySystem.ts`
  (spec §1.6). `reserve` is pitch classes; `backSlots` lays those that are not among the chord's front tones at its
  colours into slots 5, 6, 7 in order, each a `BackNote` marked `passing: true` (so `false` in `tones`), its name the
  chord's passing tone's where it is one (from `frontOf`'s groups), else the recipe's spelling of the second colour at
  one colour (`frontOf` keeps `spellChord`'s `second` on the one-colour `Front` for this), with `rubs` worked out
  against the front's classes as a passing tone's is. The slots left are picked as today (Task 2 adds the keeps and
  the rub). The chord returned carries `reserved: [5, …]`, the slots laid from `reserve`, only when one was; `BuiltChord`
  in `src/types/song.ts` gains `reserved?: readonly number[]`. A `reserve` empty or absent is today's chord exactly,
  with no `reserved` field. No order moves a reserved slot. No caller yet.

  **Proof:** RED test — `src/engine/harmonySystem.test.ts`: `voiceChord('I', 'C', 2, undefined, undefined, undefined,
  [11])` plays `B` in slot 5, marked false, with `reserved: [5]`; today it has no seventh argument and plays `D`.

  **Acceptance criteria:**
  - [x] `voiceChord('I', 'C', 2, …, [11])` is `C G E D A B D A` with `tones[5]` false and `reserved: [5]`: the pick
        after it takes the colours left, `D` then `A`, in their group's order (§1.6, §5.1).
  - [x] A reserve of three (`[5, 9, 11]` on `I` in C at two: F, A, B; A is a front tone and ignored) fills slots 5 and 6
        in order up from the root and picks slot 7; a reserve of a front tone alone changes nothing; `reserve: []` and
        no `reserve` give a chord deep-equal to today's, with no `reserved` key (§1.6: "today's chord exactly").
  - [x] The second colour at one colour, reserved (`voiceChord('I', 'C', 1, …, [9])`), is laid as `A`, the recipe's
        spelling, marked false (his, Q4); a passing tone reserved on a borrowed chord (`bVII` in C, reserve E♭) is
        spelt `Eb`, as `passingOf` spells it; on a diatonic chord by its degree in the key (`IV` in C, reserve B, is `B`
        not `Cb`).
  - [x] An order (`[1, 0, 2, 3, 4]`) moves no reserved slot; the name, the front and `order` are today's.

  **Mutants:** lay the reserved notes last instead of first (slot 7 holds `B`: fails); mark a reserved note `true`
  (fails); spell the second colour as a passing tone or the plain name (fails); return `reserved: []` on a plain chord
  (the deep-equal fails); skip the front-tone filter (`A` laid twice: fails).

  **Verification:**
  - [x] `npx vitest run src/engine/harmonySystem.test.ts` passes, the Task 38a and 38b describes unmodified.

  **Dependencies:** None.

  **Files:** `src/engine/harmonySystem.ts`, `src/types/song.ts`, `src/engine/harmonySystem.test.ts`

  **Estimated scope:** S (one function and a type; three files, two of them a line each)

  **Done (2026-12-17), on `feature/pitch-walk-reserve`:** built as written; 10 new tests under "the reserve" (156 in the
  file, the Task 38a and 38b describes unmodified), RED first (8 of the first 9 failed; the ninth, today's chord, held before the
  change), then green; the mutants the task names all killed (laid last, marked true, the second colour marked true,
  `reserved: []` on a plain chord, the front-tone filter dropped). The review found the second colour's spelling
  unpinned (`I` in C spells it `A` by the recipe, the plain name and a passing tone alike), so a test was added that lays
  `VI` in C's second colour as `F#`, never `Gb`; the plain-name mutant is killed by it. One correction to the
  words above: the first criterion's row is `C G E D A B D A`, not `… B A D`: the colours left after `B` are `D` then
  `A` in their group's order, as spec §5.1 says ("D, A at two colours") and Task 2's example reads. Where it goes past
  the words: `Front` gains `second` (the recipe's second colour, name and class), `rubsAgainst` is `passingOf`'s rub
  test lifted out unchanged, and a reserved note that is neither a passing tone nor the second colour throws
  (`voiceChord: reserve N is no note of …`) rather than being laid under a guessed name, since the tune needs only step
  scale notes. A reserve lays none twice and none a front tone; a reserve of more than three such notes throws (added after the Phase 1 review, since a fourth was first dropped without a word). The keep loop is not yet reserve-aware, as the plan has it:
  with `before` and a reserve together a kept note can still overwrite a reserved slot, which Task 2's first criterion
  strikes; no caller passes a reserve yet.

- [x] **Task 2: the keeps and the picks round a reserved slot, and the rub**

  **Description:** `backSlots` with `before` and `reserve` together (spec §1.6, §3). A kept note never lands in a
  reserved slot: the keep loop runs over the slots left, each on its own pair of `back` (slot 6 on `back[1]`, slot 7
  on `back[2]`: the pairs do not shift). A reserved pitch class is in `held` before any keep, so it is neither kept
  nor picked again. A reserved note that rubs sets `rubbed`, so no pick after it rubs; two reserved notes that both rub
  are both laid (his, Q3).

  **Proof:** RED test — `src/engine/harmonySystem.test.ts`: `I` in C from a chord holding `E C G` in its back on the
  pairs `[[0.4, 0], [0.9, 0.6], [0.9, 0]]` (Task 38a's first test) with reserve `[11]`: slot 5 plays `B`, slot 6 keeps
  nothing on 0.9 and picks `A` on 0.6, slot 7 picks `D`; today slot 5 keeps `E`.

  **Acceptance criteria:**
  - [x] With `before` holding the reserved note's class in its slot 5 and a keep draw under `BACK_KEPT_ODDS`, slot 5
        still plays the reserved note (never kept into), and slots 6 and 7 keep or pick on `back[1]` and `back[2]`
        exactly as they do with no reserve on the same pairs (§3: the pairs do not shift).
  - [x] A reserved note that rubs (`I` in C at one colour, reserve F, which rubs E) blocks a rubbing pick after it:
        slots 6 and 7 never pick B; with no reserve the same draws pick `D F C` today (the existing test's row).
  - [x] Two reserved notes that both rub (`I` in C at one colour, reserve `[5, 11]`, F and B) are both laid, slots 5 and
        6, marked false; `reserved: [5, 6]`.
  - [x] The Task 38a grid test (every role, every key, both colours, led from every chord in C and G♭) passes
        unmodified: no reserve, nothing moves.

  **Mutants:** shift the pairs (slot 6 on `back[0]`: the first criterion fails); keep into a reserved slot (fails);
  leave `rubbed` false after a reserved rub (a rubbing pick lands: fails); refuse the second reserved rub (fails).

  **Verification:**
  - [x] `npx vitest run src/engine/harmonySystem.test.ts` passes.

  **Dependencies:** Task 1.

  **Files:** `src/engine/harmonySystem.ts`, `src/engine/harmonySystem.test.ts`

  **Estimated scope:** S

  **Done (2026-12-17), on `feature/pitch-walk-reserve`:** built as written; 6 new tests under "the reserve with the keeps,
  the picks and the rub" (162 in the file, the Task 38a and 38b describes and the grid test unmodified), RED first (3 of
  the 6 failed: the keep into slot 5, the keep with two reserved notes, the pick after a reserved rub; the two
  "pairs do not shift" tests and the two-rubs test held before the change, since only a mutant breaks them), then
  green; the four mutants the task names all killed (the pairs shifted: 9 fail; a keep into a reserved slot: 2 fail;
  `rubbed` left false after a reserved rub: 1 fails; the second reserved rub refused: 3 fail, two of them Task 1's).
  The change is two lines in `backSlots`: `rubbed` starts as whether a reserved note rubs, and the keep loop skips the
  reserved slots (`i < reserved.length`, since reserved notes fill slots 5 up in order); the held set was already
  Task 1's. The review approved with one nit, a test title that read awkwardly, reworded. No caller passes a reserve yet.

### Checkpoint: Phase 1
- [x] `npm run build:types`, `npm run lint` clean; `npx vitest run src/engine/harmonySystem.test.ts src/engine/songForm.test.ts src/systems/chordSweep.test.ts` green: no caller passes a reserve yet, so nothing else moves.
- [x] Reviewed with Crawford before Phase 2. (2026-12-17: APPROVE, no Required items; the one Consider acted on, a reserve of more than three notes throws; the overlapping tests left.)

---

### Phase 2: What a chord needs

- [x] **Task 3: `stepScale(role, key)`**

  **Description:** `stepScale(role, key)` in `src/engine/tuneMaker.ts` (spec §1.3, §4's example): the chord's
  `passingScale(quality, root, key)` less `TAKEN_OUT[quality]`, pitch classes in order up from the root; throws on a
  role the table lacks, as `coreTones` does. Imports `passingScale` and `TAKEN_OUT` from `harmonySystem.ts` (already
  an import of the maker's). No caller yet; Task 4 is its first.

  **Proof:** RED test — `src/engine/tuneMaker.test.ts`: `stepScale('I', 'C')` is `[0, 2, 4, 5, 7, 9, 11]`; the export
  does not exist.

  **Acceptance criteria:**
  - [x] `stepScale('I', 'C')` is C D E F G A B; `stepScale('Isus', 'C')` has six notes and no E; `stepScale('bVII', 'C')`
        is B♭ major's from B♭; `stepScale('V', 'C')` starts on G and is the key's scale (§1.3, §5.1).
  - [x] Every role in every key: six or seven classes, in order up from the root, the chord's four core tones among
        them (§1.3: "always holds the chord's four core tones").
  - [x] An unknown role throws.

  **Mutants:** forget `TAKEN_OUT` (`Isus` has seven: fails); use `chordScale` instead of `passingScale` (`IV` in C
  passes on B♭: the key's-scale case fails); sort from C instead of the root (fails).

  **Verification:**
  - [x] `npx vitest run src/engine/tuneMaker.test.ts` passes.

  **Dependencies:** None.

  **Files:** `src/engine/tuneMaker.ts`, `src/engine/tuneMaker.test.ts`

  **Estimated scope:** XS

  **Done (2026-12-17), on `feature/pitch-walk-reserve`:** built as written; 8 new tests under "Pitch walk Task 3:
  stepScale" (153 in the file), RED first (the export did not exist: 7 of the 8 failed, the unknown-role throw
  passing on the `TypeError`), then green; the three mutants the task names all killed (`TAKEN_OUT` forgotten: the
  `Isus` test fails; `chordScale` for `passingScale`: 3 fail, the `IV` in C test among them; sorted from C: 4 fail).
  The function is `roleOf`, `concrete`, then `passingScale` less `TAKEN_OUT`, as the spec's §4 sketch has it, with the
  quality read from `roleOf` as `coreTones` does. No caller yet; Task 4 is its first. The review approved twice: the
  first pass's one real nit (the every-role test allowed six or seven on any role, so a dropped note on a non-sus
  scale could pass) is tightened to six on a sus and seven on the rest; the other nits left.

- [x] **Task 4: `tuneNeeds(tune, written, colours, letters)`**

  **Description:** In `src/engine/tuneMaker.ts` (spec §1.6, "What a chord needs"): for each chord of `written`, the
  pitch classes the ideas named by `letters` (`'A'`, `'B'`; each with its body notes and both landings) sound on it that
  are not among the chord's front tones at `colours` (`chordTones` first five at two, first four at one), in order up
  from the root, no class twice. With today's maker still in place a between note counts the step-scale note strictly
  between its neighbours nearest the middle (a tie to the one nearer the note after), or nothing where the scale has
  none between (Open Question 3; struck in Task 17). One list a chord; the landing chord's holds the landings'. No
  caller yet; Task 7 is its first.

  **Proof:** RED test — `src/engine/tuneMaker.test.ts`: on a hand-written tune over `I IV V I` in C whose A sounds D
  and F on the `I` at two colours, `tuneNeeds(tune, written, 2, ['A'])[0]` is `[5]` (D is a front tone, F is not); the
  export does not exist.

  **Acceptance criteria:**
  - [x] Each chord's list is its sounded non-front classes in order up from the root, at most three, each a note of
        `stepScale(role, key)`; a chord no note sounds on has `[]`. The landings are core tones, so on the last chord
        they are front tones and add nothing: they cannot be a need (§1.6; the landings mutant below is dropped).
  - [x] At one colour the recipe's second colour counts where the tune sounds it; at two colours it does not (the
        intro's case, §1.6).
  - [x] `letters: ['A', 'B']` is the union of the two ideas' needs; `['A']` reads A alone.
  - [x] A between note between E and G on `I` in C needs F; between D and F on `Isus` in C needs nothing (the sus scale
        has no E).

  **Mutants:** read `coreTones` instead of the front at the colours (the second colour counted at two: fails); order by
  slot instead of up from the root (fails). Not mutants: forgetting the landings changes nothing, since a landing is
  always a front tone (recorded on the Done line); and "allow a class twice" cannot be written, since the needs are a
  `Set` per chord (the dedupe is the type).

  **Verification:**
  - [x] `npx vitest run src/engine/tuneMaker.test.ts` passes.

  **Dependencies:** Task 3.

  **Files:** `src/engine/tuneMaker.ts`, `src/engine/tuneMaker.test.ts`

  **Estimated scope:** S

  **Done (2026-12-17), on `feature/pitch-walk-reserve`:** built as written; 7 new tests under "Pitch walk Task 4:
  tuneNeeds" (160 in the file), RED first (the export did not exist: all 7 failed). Mutants: the front read as the core
  at two colours (2 fail: the one-colour second-colour test and the sweep), the order by slot (2 fail), the tie to the
  note before (1 fails); the "allow a class twice" mutant was not run separately (the set is the dedupe). The landings
  mutant survives by construction: a landing is a core tone, always front, so it adds no need; the criterion was
  reworded with Crawford's approval (option A) to say so. The reviewer's first pass said CHANGES NEEDED for that one
  item; the nits (the sweep guards only between notes, `frontTones` mirrors the recipe's slice, "at most three" is by
  the sweep) are left as they are. `npm run lint` 0 errors (4 warnings in unrelated scenery files), `build:types`
  clean.

- [x] **Task 5: `chordOf`, `chordsOf` and `sectionOf` take the needs**

  **Description:** `src/engine/songWalks.ts` (spec §1.6, "Through the builders"): `chordOf(role, key, colours, before?,
  draws?, back?, reserve?)` hands `reserve` to `voiceChord`; `chordsOf(written, colours, draws?, backs?, reserves?)`
  hands chord `i` its `reserves[i]` in every round of the cycle (the cycle's rule unchanged: round until the first comes
  back as it went in, else the first as with no chord before); `sectionOf(type, walked, passes, at, reserves?)` hands
  them to `chordsOf`. The connectors (`joinBetween`) take none. `WalkedType` does not carry them: a reserve is a
  section's, not a type's (an intro that plays the chorus's chords reserves at its own colours).

  **Proof:** RED test — `src/engine/songForm.test.ts` (its `sectionFrom` is `sectionOf`): `sectionFrom('verse', { written:
  { key: 'C', roles: ['I', 'V'] } }, 2, LOW, [[11], []])` lays `B` in the `I`'s slot 5 with `reserved: [5]`; today the
  fifth argument is not taken.

  **Acceptance criteria:**
  - [x] Each chord gets the list at its place; a section with `reserves` absent is deep-equal to today's (§1.6).
  - [x] The cycle test "goes round again until the first chord comes back as it went in" (line 403) passes with a
        reserve on the `V` alone, the `I` still settling as today; the never-settling fixture (line 418) still falls
        back to the first as with no chord before, its reserved slot laid in every round (§5.1).
  - [x] A connector's chords carry no `reserved` (a `joined` fixture).

  **Mutants:** hand every chord `reserves[0]` (fails); drop the reserve on the cycle's second round (the settled first
  chord lacks it: fails); hand reserves to the connector (fails).

  **Verification:**
  - [x] `npx vitest run src/engine/songForm.test.ts` passes (the file's songOf tests unchanged: no caller passes
        reserves yet).

  **Dependencies:** Task 1.

  **Files:** `src/engine/songWalks.ts`, `src/engine/songForm.test.ts`

  **Estimated scope:** S

  **Done (2026-12-17), on `feature/pitch-walk-reserve`:** built as written. `chordOf`, `chordsOf` and `sectionOf` take
  the reserve by place and hand it to `voiceChord`; the cycle keeps it fixed in every round, and `joinBetween` takes
  none. RED first: 3 new tests under "a section s reserves reach its chords by place" failed before the change; the
  parity test (absent and empty reserves) passes both ways, as a guard. A connector test ("lays no reserved slot in any
  connector of any grid song") passes on the real code. Mutants: every chord given `reserves[0]` (2 tests fail); the
  cycle's later rounds dropping the reserve (the "lays the I its reserved B" test fails); a reserve handed to connector
  chords (the connector test fails, but by a throw: `voiceChord` rejects B on a connector chord, so the file fails to
  load rather than an assertion). The criterion "a connector's chords carry no `reserved`" holds by construction, since
  `joinBetween` takes no reserve; the connector test is its guard. Review: the first pass said CHANGES NEEDED (the
  connector test; my lines over the 100-column width), both fixed; the second said APPROVE with nits, the F comment
  fixed, the rest left (the parity test compares the new code with its absent case; the new describe repeats `LOW` and
  `each`). Whole-file Prettier was not run: `songWalks.ts` already fails it at HEAD. (Review 2026-12-18: the build had in fact reflowed `songWalks.ts`, `harmonySystem.ts`, `songSingers.ts` and `tuneMaker.ts` whole; the reflow is reverted, those files' diff against `main` is the change alone.) `songForm.test.ts`: 379 of 379;
  `npm run lint` 0 errors (4 warnings in unrelated files); `npm run build:types` clean.

- [x] **Task 6: `tunesFor(where, writtenByType)`; `songTunes` calls it**

  **Description:** `src/engine/songSingers.ts` (spec §1.6, "Where the needs come from"): `tunesFor(where: SongWhere,
  written: Partial<Record<TuneType, Written>>)` writes the verse, chorus and bridge tunes in `TUNE_TYPES`' order, each
  `writeTune(written[type], `${where.worldKey}:song:${placeName(where.place)}:tune:${type}`, taken)`, the `taken` chain
  of A's cells as `songTunes` chains it, skipping a type with no written progression or none with roles. Pure,
  unmemoised. `songTunes(worldKey, place, song)` keeps its memo and signature and calls `tunesFor` with each type's
  first non-connector section's written progression.

  **Proof:** RED test — `src/engine/songSingers.test.ts`: `tunesFor({ worldKey: WORLD, place: PLACE }, { verse: VERSE,
  chorus: CHORUS, bridge: BRIDGE })` deep-equals `songTunes(WORLD, PLACE, song)` on the fixture song; the export does
  not exist.

  **Acceptance criteria:**
  - [x] `tunesFor` and `songTunes` give the same tunes for the fixture song and for Kryndara's opener (its sections'
        writtens handed in); a type left out of `written` is left out of the answer and out of the `taken` chain, as
        `songTunes` leaves out a type the song does not play (§1.6).
  - [x] The existing `songTunes` tests (Task 12's describe) pass unmodified: the memo, the streams and the chain do
        not move.

  **Mutants:** chain `taken` in another order (the chorus's A cell moves: fails); write the bridge on the verse's
  stream (fails); have `songTunes` stop calling `tunesFor` (a spy test on the module is not written: the deep-equal on
  Kryndara after a change to `tunesFor`'s stream string catches a fork).

  **Verification:**
  - [x] `npx vitest run src/engine/songSingers.test.ts` passes.

  **Dependencies:** None.

  **Files:** `src/engine/songSingers.ts`, `src/engine/songSingers.test.ts`

  **Estimated scope:** S

  **Done (2026-12-17), on `feature/pitch-walk-reserve`:** built as written. `tunesFor(where, written)` is exported from
  `songSingers.ts` (`SongWhere` is type-imported from `songWalks.ts`): it writes the verse, chorus and bridge in
  `TUNE_TYPES`' order on the stream `songTunes` uses, chains the A cells, and leaves out a type with no written or no
  roles. `songTunes` keeps its memo and signature and calls it. RED first: 4 tests failed with `tunesFor is not a
  function` before the export. Mutants: chain in reverse order (caught by the Task 12 chain test; the Task 6 parity
  tests cannot catch it, as both sides run `tunesFor`); the bridge on the verse's stream (caught by the Task 12 tests).
  Review: the first pass APPROVE, nits acted on (an absolute-expectation test added; Kryndara's opener pinned to verse
  and chorus, it has no bridge); the second APPROVE, nits acted on (memo key wrapped, parity titles say so). 148 of 148
  in `songSingers.test.ts`; `npm run lint` 0 errors (4 warnings in unrelated files); `npm run build:types` clean. The
  file already failed Prettier at HEAD, so it was not reformatted.

- [x] **Task 7: `sectionNeeds`, what a section will sing, before it is built**

  **Description:** `src/engine/songSingers.ts` (spec §1.6, "the one count `sectionTune` makes"):
  `sectionNeeds(section, tunes, writtenByType, beforeType?)` takes a section's type, variant, written progression and
  colours, the song's tunes (`tunesFor`'s), each walked type's written progression and, for an outro, the type of the
  drawn section before it, and gives `tuneNeeds`' lists, one a chord, or nothing: a verse, chorus or bridge (the
  ending and the doubled chorus among them) its own type's tune, letters A and B; an intro whose variant is `chorus`
  the chorus's A at the intro's own colours; an outro whose variant is `before` the tune of `beforeType`'s two ideas on
  its chords but the last (the last chord's list `[]`: its landing is a core tone, always held); a section whose chord
  count is not its tune's written progression's, an intro or outro with no variant, and a type with no tune, nothing.
  Pure; no caller yet.

  **Proof:** RED test — `src/engine/songSingers.test.ts`: on the fixture song's verse, `sectionNeeds` gives
  `tuneNeeds(tunes.verse, VERSE, 2, ['A', 'B'])`; the export does not exist.

  **Acceptance criteria:**
  - [x] Each case of §1.6 on a fixture: a chorus and the ending chorus (`ending: 'thin'`) both A and B; an intro
        `variant: 'chorus'` at one colour the chorus's A with the second colour counted where sounded; an outro
        `variant: 'before'` after a verse that tune's A and B, its last chord `[]`; an outro of its own, an intro of its
        own, and an intro whose chord count differs from the chorus's, nothing.
  - [x] The answer's length is the section's chord count whenever it is not nothing.

  **Mutants:** read the intro at two colours (the second colour missing: fails); give an own-walk intro the chorus's
  needs (fails); drop the ending chorus (fails). Not a mutant: reading the outro's last chord too changes nothing,
  since `tuneNeeds` gives the last chord `[]` on every tune (its landing is a core tone, always front); the answer's
  last list is `[]` by construction, and the Done line records that no test can fail on it.

  **Verification:**
  - [x] `npx vitest run src/engine/songSingers.test.ts` passes.

  **Dependencies:** Tasks 4, 6.

  **Files:** `src/engine/songSingers.ts`, `src/engine/songSingers.test.ts`

  **Estimated scope:** S

  **Done (2026-12-17), on `feature/pitch-walk-reserve`:** built as written. `sectionNeeds(section, tunes, writtenByType, beforeType?)` is exported from `songSingers.ts`; it returns `tuneNeeds`' list per chord, or undefined where the section sings nothing (a connector, an intro or outro on its own walk, a type with no tune, a chord count that is not its tune's). Outro: the tune relanded on its own written, its last chord `[]`. RED first: 12 tests failed with `sectionNeeds is not a function`. Mutants: outro reads its last chord (NOT killed: `tuneNeeds` gives the last chord `[]` on every tune probed, its landing being a core tone, so the rule is kept in code but no test can fail without it; flagged for Crawford); intro at two colours (killed); own-walk intro given the chorus's needs (killed); ending chorus dropped (killed). Review: first pass APPROVE with nits (a pinned answer added; a doubled chorus test added), second APPROVE with nits (the docstring corrected to say a tune-type section's chord count is guarded, unlike sectionTune; the test file normalised to CRLF). 162 of 162 in `songSingers.test.ts`; `npm run lint` 0 errors (4 warnings in unrelated files); `npm run build:types` clean.

### Checkpoint A: What a chord needs
- [x] `npm run build:types`, `npm run lint` clean; `npx vitest run src/engine/tuneMaker.test.ts src/engine/songSingers.test.ts src/engine/songForm.test.ts src/engine/harmonySystem.test.ts` green.
- [x] No world has changed yet: `songOf` passes no reserve. `npx vitest run src/systems/chordSweep.test.ts src/systems/tuneSweep.test.ts` green unmodified says so.
- [x] Reviewed with Crawford before Phase 3.

---

### Phase 3: The chord sweep learns the reserved slot, then the switch

- [x] **Task 8: the chord sweep's rows, the `reserved` reason, and the `back` and `passing` checks**

  **Description:** `src/systems/chordSweep.ts`: `SweepChord` gains `reserved?: number[]` from the built chord;
  `SlotReason` gains `'reserved'`, and `slotReasons(chord, key)` gives it to a slot in `chord.reserved` before any
  other reading. `src/systems/chordSweepChecks.ts` (spec §1.6, "Two of the chord sweep's checks must learn the
  reserved slot"): `backFault` leaves a reserved slot out of `picked` (it was neither kept nor picked); `passingFault`
  excuses a reserved slot from "own tones marked passing" (the second colour at one colour) and counts rubs so: where
  a reserved slot rubs, no unreserved slot marked false may rub; where none does, at most one may. Its "picked root,
  fifth or third where a passing tone could have been picked" already leaves the back's notes out of `could`, the
  reserved among them; `could` also leaves out a note that would rub beside a reserved rub.

  **Proof:** RED test — `src/systems/chordSweep.test.ts`: a fixture row `C G E D A B A D` with `tones[5]` false and
  `reserved: [5]` after `vi7`'s `G D B` passes `back` and `passing` and its slot 5 reads `reserved`; today `slotReasons`
  gives `passing tone` and `backFault` lists slot 5 picked with no colour left out, so the RED is the reason, then the
  checks on a row that rubs twice.

  **Acceptance criteria:**
  - [x] `slotReasons` reads `reserved` on a reserved slot whatever its note (a passing tone, or the second colour at
        one colour), and as today on every other slot; `sweepSong` carries `reserved` from `songOf`'s chords.
  - [x] `back`: a reserved slot playing a non-colour while a colour is left out is no fault; a picked slot doing the
        same still is (the existing fixtures pass unmodified).
  - [x] `passing`: a reserved second colour at one colour (a recipe tone marked false) is no fault; two reserved rubs
        are no fault; a reserved rub beside an unreserved rub is one; two unreserved rubs still are (the existing
        fixture).
  - [x] The grid test (line 838, `sweepChecks` over the 121 worlds, none) passes unmodified: no chord is reserved yet.

  **Mutants:** give `reserved` to every slot of a chord that has a reserve (the unreserved slots misread: fails);
  count a reserved slot as picked in `backFault` (fails); count a reserved rub among the unreserved (two reserved rubs
  fail: fails); excuse every false slot from "own tones marked passing" (a picked own tone marked false passes: the
  existing fixture fails).

  **Verification:**
  - [x] `npx vitest run src/systems/chordSweep.test.ts` passes.

  **Dependencies:** Task 1.

  **Files:** `src/systems/chordSweep.ts`, `src/systems/chordSweepChecks.ts`, `src/systems/chordSweep.test.ts`

  **Estimated scope:** M (two modules and a test; the rules are small, the fixtures several)

  **Done (2026-12-17), on `feature/pitch-walk-reserve`:** built as written. `slotReasons` reads `reserved` first, whatever
  the note; `SweepChord` gains `reserved?`, which `sweepSong` carries from `songOf`; `backFault` leaves a reserved slot out
  of `picked`; `passingFault` excuses reserved slots from "own tones marked passing", and a reserved rub lets no other
  marked slot rub (where none does, one may). RED first: four behaviour tests failed for the reasons named (`passing tone`
  for `reserved`; a back fault on a reserved passing tone; a passing fault on two reserved rubs; an own-tone fault on a
  reserved second colour). The Proof's fixture `C G E D A B A D` does not fail `back` today (every colour is in the back),
  so the back test uses `C G E D A F D G` with vi7 `A E C G D B D G`. The carry from `songOf` is tested through a
  pass-through `vi.mock` of `songForm`. Mutants, each failing a test: reserved on every slot; reserved counted as picked;
  reserved rub counted as free; every marked slot excused from own tones; the single-rub branch collapsed; the carry line
  removed. Review: first pass CHANGES (the carry untested: fixed); second APPROVE with nits. Left as is: `passingFault`'s
  `picked` does not exclude reserved slots, since a reserved slot is always marked false and the `tones !== false` filter
  already holds. The `could` rub note of the Description is covered by the existing `rubbing.length > 0` guard, not pinned
  by its own test. 122 of 122 in `chordSweep.test.ts`; `npm run build:types` clean; `npm run lint` 0 errors (4 warnings in
  files this task does not touch).

- [x] **Task 9: the chord sweep's `reserved` tally and its line**

  **Description:** `src/systems/chordSweepTallies.ts`: `BackTally` gains `reserved` (back slots reserved, over every
  chord) and `could` and `held` count unreserved slots only (a reserved slot neither keeps nor picks, so the keep's
  share is read on the slots it could move). `src/systems/chordSweepReport.ts`'s back-slots line names it: `Back slots:
  N, R reserved; of the C unreserved whose note before the chord has, H play it again (p %).` (spec §5.2: "the tallies
  say how many back slots moved").

  **Proof:** RED test — `src/systems/chordSweep.test.ts`: `sweepTallies` on the Task 38a fixture with its `I`'s slot 5
  reserved gives `backs.reserved: 1` and `could: 12` (the reserved slot no longer could); `reserved` is not a key today.

  **Acceptance criteria:**
  - [x] `backs` is `{ slots: 15, reserved: 0, could: 13, held: 2 }` on the clean fixture (today's numbers and a zero) and
        `{ slots: 15, reserved: 1, could: 12, held: … }` with one reserved slot whose note before the chord has.
  - [x] `formatSweep` prints the line with the reserved count; the existing printed-line expectation (line 1475) is
        updated to the new wording.

  **Mutants:** count a reserved slot in `could` (fails); print `reserved` from `slots` (fails).

  **Verification:**
  - [x] `npx vitest run src/systems/chordSweep.test.ts` passes.

  **Dependencies:** Task 8.

  **Files:** `src/systems/chordSweepTallies.ts`, `src/systems/chordSweepReport.ts`, `src/systems/chordSweep.test.ts`

  **Estimated scope:** S

  **Done (2026-12-17), on `feature/pitch-walk-reserve`:** built as written. `BackTally` gains `reserved`: a reserved back slot
  counts in `slots` and `reserved`, and is left out of `could` and `held`. The line reads `Back slots: N, R reserved; of the
  C unreserved whose note before the chord has, H play it again (p %).`. RED first: the reserved fixture (`I`'s slot 5
  reserved) gave no `reserved` key and `could` 13. A probe read `held` 2 with the slot reserved, the same as clean, so that
  slot was not a held one; the expectation is `{ slots: 15, reserved: 1, could: 12, held: 2 }`. Mutants, each failing a test:
  a reserved slot counted in `could`; the printed count taken from `slots`. Review: APPROVE, no must-fix; the nit (line
  1487 long) is not acted on, since the three files were already not Prettier-clean at `HEAD` and a write would reflow
  untouched lines. 123 of 123 in `chordSweep.test.ts`; `npm run build:types` clean; `npm run lint` 0 errors (4 warnings in
  files this task does not touch). Nothing else reads `backs`.

- [x] **Task 10: `songOf` writes the song's tunes first and hands each section its needs (the switch)**

  **Description:** `songFrom` in `src/engine/songForm.ts` (spec §1.6, "Where the needs come from"): after the pinned
  types are laid over `walked`, `tunesFor(where, written)` with each tune type's walked written progression, for the
  types `shape.sections` holds; then every `sectionOf(...)` call, the ending chorus's included, is handed
  `sectionNeeds(section, tunes, writtenByType, beforeType)` with the section's colours from `coloursOf(own, dials[i].band)`
  and, for an outro, the shape's section before it. From this commit every sung section of every song changes in its
  back slots; the walks, keys, passes, joins and the tunes themselves do not (their streams are untouched). The three
  grid tests that re-voice chords (songForm.test.ts lines 290 to 342, 679 to 702) hand `voiceChord` the reserve read
  off `chord.reserved` (its slots' pitch classes in slot order); the keep-ratio test (704 to 726) counts unreserved
  slots. Open Questions 2 and 8 record the two re-aims.

  **Amended at the switch (2026-12-18, Crawford's rulings):** (a) a between place with no step-scale note between its two
  notes is not marked: the note keeps its full length and is held through the place, a syncopation where the missing
  note would sound, so the tune's rhythm holds and no between note is left unsung (spec §1.6). The draw is taken at
  every place, as before. This moves the tunes at those places only. (b) An intro that plays its song's chorus on a
  walk that is not the chorus's own (a pin rewrote the chorus's tune) takes no reserve: `sectionNeeds` returns nothing
  unless its key and roles are the tune's (spec §1.6). (c) `songFrom` plans each section (walk, passes, dial, the
  ending and the doubled chorus), works out each reserve from the section's type, colours and chord count, and builds
  its chords once; the switch had made a cold song build about 2.6× slower, and this brings it back.

  **Proof:** RED test — new `src/engine/songForm.worlds.test.ts` (the `*.worlds.test.ts` shape): over the 121 sim
  worlds and the three presets, for every section `sectionTune` says sings, `ideaOnChords` reads every paper note of
  every letter of its form (none dropped); today 62.6 % of between notes and no core note are dropped, so the
  between notes make it RED.

  **Acceptance criteria:**
  - [x] Over the worlds: every sung section's every paper note is read (a between note included); every connector's,
        own-walk intro's and own-walk outro's chord carries no `reserved`; each sung section's reserved slots' pitch
        classes equal, chord by chord, `sectionNeeds` of `songTunes(worldKey, place, song)`'s tunes for it (§1.6, §5.1:
        "songOf's tunes equal songTunes's").
  - [x] A pinned progression's sections (`pin=verse:C:I-IV-V-I`) are reserved from the pinned progression's tune, as
        `songTunes` writes it (§1.6).
  - [x] Deterministic: `songOf` twice gives deep-equal songs; `songOf('12:68', n)`'s labels (line 350) are unchanged:
        no walk, key or pass moved (§5.4).
  - [x] The re-aimed grid tests pass with the reserve handed back and unreserved slots counted; the cycle's
        never-settling share (`plain / firsts < 0.03`, line 701) is read, and a move past the bound is reported, not
        re-tuned (the TDD rule).

  **Mutants:** write the tunes before the pinned override (a pinned section's needs are the walk's: the pin criterion
  fails); hand the ending chorus no needs (its notes unsung: fails); hand the intro the chorus's needs at two colours
  (its second colour unsung at one: fails); hand the outro its last chord's needs (its `reserved` on the last chord:
  the equality with `sectionNeeds` fails).

  **Verification:**
  - [x] `npx vitest run src/engine/songForm.worlds.test.ts src/engine/songForm.test.ts src/systems/chordSweep.test.ts src/systems/tuneSweep.test.ts src/engine/songSingers.test.ts` passes: the chord sweep's grid checks hold with Task 8's reading; the tune sweep's grid counts (`step B` 88, `window B` 87) do not move, since no tune did.
  - [x] Before committing, `grep -rln "vi.mock(.*songSingers\|vi.mock(.*songWalks" src` and run those files: `songForm.ts` now calls two more functions of `songSingers.ts` at build time (the memory's blast-radius rule).

  **Dependencies:** Tasks 5, 7, 9.

  **Files:** `src/engine/songForm.ts`, `src/engine/songForm.test.ts`, `src/engine/songForm.worlds.test.ts`, `src/engine/songSingers.ts` (`sectionNeeds` takes the section's shape, its chords' count not its chords, so each section is built once), `src/engine/tuneMaker.ts` (`markBetween`: a place with no step-scale note between its notes keeps its full length, syncopated through the place, and marks no between note; the draw is taken at every place as before), `src/engine/harmonySystem.ts` and `src/engine/harmonySystem.test.ts` (`backSlots`: a passing pick that rubs a reserved note is not picked, read against the reserve as well as the front; the property test over back draws), `src/systems/chordSweep.test.ts` (the reserved reason in the expected reasons), `docs/specs/THE_PITCH_WALK.md` (§1.6: the three rulings of 2026-12-18)

  **Estimated scope:** M (one function in the form, one new worlds test, three re-aims in an old one)

  **Done (2026-12-18), on `feature/pitch-walk-reserve`:** built as written, with the five rulings and re-aims the Description
  now names. RED first: `songForm.worlds.test.ts` failed on the unread between notes (62.6 %) and on the absent reserve
  (`reserved` on no sung chord). `songFrom` now plans each section, works out each reserve by `sectionNeeds` on its shape
  before its chords are built, and builds its chords once. Rulings made at the switch: a between place with no step note
  is held through (syncopation, not marked); an intro on another walk takes no reserve; a pick never rubs a reserve
  (`harmonySystem.test.ts`, RED on the property test first). Re-aimed: the grid tests hand back `reserveOf(chord)`; the
  pin tests compare reserves with `needsOf` (`songTunes` and `sectionNeeds`, not the chords); the chord sweep's reasons
  name a reserved slot `reserved`. The pin criterion is checked against `needsOf`, not the chords; its mutant (the tunes
  written from the walk before the pin is laid over it) was run at the review of 2026-12-18 and killed: the pin tests of
  `songForm.test.ts` and the intro ruling's fail.
  **Results (as read at Task 10):** the never-settling share, `plain / firsts`, 40 / 2,837 = 1.4 % (bound 3 %); the keep
  ratio, `held / could`, 17,270 / 28,647 = 0.60 (bound BACK_KEPT_ODDS to +0.25). Not re-tuned.
  **Open for Crawford (Checkpoint B):** the 5,000-key setlist test takes about 20 s alone and runs over its 30 s limit
  under full-suite load: the cut from 1.7 to about 1 ms a song is in, the rest is tune writing per song.

### Checkpoint B: The switch
- [x] `npm run build:types`, `npm run lint`, `npm test` clean (the full suite: the first commit that moves every world; any pre-existing unrelated failure named here).
- [x] The never-settling share and the keep ratio as read at Task 10, written in Results.
- [x] Reviewed with Crawford before Phase 4.

**Results (Checkpoint B, 2026-12-18):**
- `npm run build:types`: clean.
- `npm run lint`: 0 errors, 4 warnings, all pre-existing and outside this branch's changes: `Scenery.tsx` (line 42) and `gemShape.tsx` (lines 32, 39, 44), `react-refresh/only-export-components`.
- `npm test`, run 1: 397 of 397 test files passed; 17,123 tests passed, 1 skipped, 0 failed; duration 274.7 s. Vitest exited with code 1 on one unhandled error, `Timeout calling "onTaskUpdate"` from a worker. No test failed. This matches the `onTaskUpdate` worker-RPC timeout recorded in MEMORY (backlog 66); not confirmed as the same cause.
- `npm test`, run 2: 397 of 397 test files passed; 17,123 tests passed, 1 skipped, 0 failed; duration 265.6 s; exit code 0; no `onTaskUpdate` error.
- The 5,000-key setlist test passed in both runs. Its 30 s limit under full-suite load is still open for Crawford.
- Never-settling share (as read at Task 10): `plain / firsts` = 40 / 2,837 = 1.4 % (bound 3 %).
- Keep ratio (as read at Task 10): `held / could` = 17,270 / 28,647 = 0.60 (bound BACK_KEPT_ODDS to +0.25). Neither bound was re-tuned.
- Open for Crawford: the `onTaskUpdate` error in run 1 (intermittent, or pre-existing unrelated), the 5,000-key test's time under load, and the review before Phase 4.

---

### Phase 4: The tune sweep's tallies, the runs, the docs

- [x] **Task 11: the tune sweep's `reserved` and `unsung` tallies**

  **Description:** `src/systems/tuneSweep.ts` (spec §1.9, "reserved"): `TuneSweepSectionRead` gains `reserved`, read
  off the section's chords: each chord's reserved count (0 to 3), the chords with two reserved slots that rub (by
  `rubsAgainst` against the chord's other notes, as `chordSweepChecks` reads a rub), and the reserved slots whose note is
  the second colour at one colour (`chordTones`' fifth, `section.colours === 1`). `src/systems/tuneSweepReport.ts`:
  `TuneTallies` gains `reserved: { byCount: Record<0|1|2|3, number>; slots: number; of: number; twoRubs: number;
  secondColour: number }` over the sung sections, and `unsung`, the count of every section line's `unsung` list; two
  lines: `Reserved slots: … a chord (0: n, 1: n, 2: n, 3: n); R of S back slots in sung sections (p %); chords with two
  reserved rubs n; second colours at one colour n.` and `Unsung written notes: n.`

  **Proof:** RED test — `src/systems/tuneSweep.test.ts`: on a fixture section whose chord 0 carries `reserved: [5, 6]`,
  `sectionRead(...).reserved.byChord[0]` is 2; the field does not exist.

  **Acceptance criteria:**
  - [x] The counts on fixtures: a chord with none, one, two; two reserved rubs counted once a chord; a reserved second
        colour at one colour counted, at two colours not (§1.9).
  - [x] `tuneTallies` sums over the sung sections only (a section with no `read` adds nothing) and `unsung` sums the
        lists; `formatTuneSweep` prints both lines; the fixture world's tallies expectation (line 892) gains the two
        keys.
  - [x] The grid test (line 825) gains: `unsung` is 0 over the 121 worlds (the slot check's "none", §5.2).

  **Mutants:** count a section with no `read` in `of` (the fixture world's share fails); count a rub against the
  reserved pair only (fails); print `of` as the reserved count (fails).

  **Verification:**
  - [x] `npx vitest run src/systems/tuneSweep.test.ts` passes.

  **Dependencies:** Task 10.

  **Files:** `src/systems/tuneSweep.ts`, `src/systems/tuneSweepReport.ts`, `src/systems/tuneSweep.test.ts`, `src/engine/tuneBars.ts` (`TuneSection` gains `colours`), `src/engine/harmonySystem.ts` (`rubsAgainst` exported), `src/engine/tuneMaker.test.ts` (its literal sections gain `colours`)

  **Estimated scope:** M

  **Done (2026-12-18), on `feature/pitch-walk-reserve`:** built as written: `sectionRead` gains `reserved` (`byChord`,
  `twoRubs`, `secondColour`), `tuneTallies` gains `reserved` and `unsung`, and `formatTuneSweep` prints the reserved line
  and `Unsung written notes: n.`. RED first: 8 tests failed (the 7 new ones and the Task 17 fixture expectation) on the
  missing field. The fixture world's tallies are `byCount` 8/0/0/0 of 24 back slots, none reserved, none unsung. Mutants
  each failed a test and were reverted: a rub against the reserved pair only (the two-rub test), a section with no read
  added to `of` (the Task 17 and tally tests), and `of` printed as the slot count (the report test). Three files outside
  the Files line changed, as the build needed: `TuneSection` in `src/engine/tuneBars.ts` gains a required `colours` (the
  second colour at one colour reads it), `rubsAgainst` in `src/engine/harmonySystem.ts` is exported (the same half-step
  test `chordSweepChecks.ts` had as its own `rubsOn`, since replaced by it at review), and `src/engine/tuneMaker.test.ts`'s literal
  sections gain `colours`. Gates: `npm run build:types`, `npm run lint` (0 errors; 4 warnings in files not touched), and
  the three test files named above (418 tests) pass. The task-reviewer returned APPROVE with nits only, none changed.

- [x] **Task 12: the runs after `reserve`**

  **Description:** `npm run sketch:tunes` and `npm run sketch:chords` (spec §5.2), their output read and the numbers
  written into this file's Results: the between tally (expected about every marked note filled; the sus case, Open
  Question 3), the `slot` check (none), the new `reserved` tally and `unsung` (0); the chord sweep's `back` and
  `passing` checks (none failed) and its back-slots line; the harness's cost table ("a song's three tunes written
  cold" beside `songOf` cold, as today; `songOf` now carries the writing, so its row moves: reported, no bar, §1.10).
  No code changes; the harness prints the tallies' tail already.

  **Proof:** Read — the two output files (`scripts/sketch/out/tune-sweep.md`, `scripts/sketch/out/chord-sweep.md`) and
  the console tables, the numbers copied into Results with the commit they were read on. No test file.

  **Acceptance criteria:**
  - [x] Results holds: between filled share; `slot` faults (expected none); `reserved` by count and share; `unsung`;
        the chord sweep's failed checks (expected none) and back-slots line; the cost rows (§5.2).
  - [x] Any check that fails is read and either struck here with its reason or listed for him at Checkpoint C.

  **Verification:**
  - [x] The two runs complete; `npm run build:types`, `npm run lint` clean (nothing changed).

  **Dependencies:** Task 11.

  **Files:** `docs/tasks/THE_PITCH_WALK.md` (Results)

  **Estimated scope:** XS (a run and a read)

  **Done (2026-12-18), on `feature/pitch-walk-reserve`:** built as written, no code changed. `npm run sketch:tunes` and
  `npm run sketch:chords` both exit 0 on `812d8a28`, a clean tree; the numbers are in this file's Results under "Task 12".
  The tune sweep's 155 failed checks are the `step` and `window` checks, all on B tunes (the baseline run on `fcd6820d`, read after, gives the same 155: `reserve` added none, see Results): not struck here, recorded in Results for
  Crawford at Checkpoint C (Task 27 rewrites them). The chord sweep has none. No test file (a read, per the Proof line).

- [x] **Task 13: HARMONY_SYSTEM.md's back slots, the chord grammar sheet, roadmap 104**

  **Description:** `docs/HARMONY_SYSTEM.md`, "The back slots": the reserved slot first (the rule in one line, the
  spelling and the mark, the second colour at one colour, two rubs, the pairs that do not shift, the field on the
  chord), then kept and picked as written, and the numbers from Task 12's run beside Task 40's; its API list gains
  `voiceChord`'s seventh argument. `docs/reference/CHORD_GRAMMAR_SHEET.md`, "How a role becomes a chord": the back
  slots' order (reserved, kept, picked) and a strike row for the reserve (a rule, `tuneMaker.ts`'s `tuneNeeds` or
  `voiceChord`, its test RED first); "Reading the sweep": the `reserved` reason and the back-slots line. `docs/todo/roadmap.md`
  104: the status line (slice 1 built, on its branch). Every name spot-checked against the shipped code, not this
  plan.

  **Proof:** Read — human review of the three files against the code. No test file.

  **Acceptance criteria:**
  - [x] Every function, field, constant and number named exists as written in the shipped source; the chord
        example rows (`C G E D A D A F`) still hold with no reserve.

  **Verification:**
  - [x] Manual review; `npm run build:types`, `npm run lint` clean (docs only).

  **Dependencies:** Tasks 10, 12.

  **Files:** `docs/HARMONY_SYSTEM.md`, `docs/reference/CHORD_GRAMMAR_SHEET.md`, `docs/todo/roadmap.md`

  **Estimated scope:** S (docs only)

  **Done (2026-12-18), on `feature/pitch-walk-reserve`:** built as written, docs only, no test (Proof: Read). Every
  name, field, constant and number was checked against the shipped source, and Task 12's numbers were copied from its
  Results. The sheet also gained the `reserved` slot reason, the back-slots line and a strike row. The task-reviewer
  returned APPROVE on both passes, with nits only: the lines rewrapped, the branch name dropped from HARMONY_SYSTEM's
  status line, and the two sweeps named in the "after `reserve`" bullet. The strike row keeps "its test written RED
  first", since the Description asks for it. Gates: `npm run build:types` exit 0; `npm run lint` 0 errors and the same
  4 warnings in files this task did not touch (the last edits were to `.md` files, which lint does not read).

### Checkpoint C: The reserve PR (stop)
- [x] `npm run build:types`, `npm run lint`, `npm test`, `npm run build` all clean.
- [x] Results holds Task 12's numbers; the docs read against the code.
- [x] **His:** the Melody Logic guardrail's sentence on a chord's inputs extended in CLAUDE.md, in his words, before the merge (spec §3, §6). Not a task here; the Copilot file is a pointer.
- [x] **His:** the review (the review skill before it opens), the PR, the merge. The build stops here until `main` has it.

---

### Phase 5: The paper note on the step scale (`feature/pitch-walk` from `main`)

- [x] **Task 14: `stepDegrees`, `nearestStep`, `stepsBetween`**

  **Description:** `src/engine/tuneMaker.ts` (spec §1.3, §4): `stepDegrees(scale, height, n)` the note `n` steps up
  (negative, down) from `height` on `scale` laid octave on octave, from a note off the scale the first scale note that
  way, at 0 `height`; `nearestStep(scale, height)` the scale note nearest `height`, a tie to the lower;
  `stepsBetween(scale, from, to)` the steps from `from` to `to`, signed, a note off the scale counted from its nearest.
  Generic over any pitch-class list (Open Question 5): on `stepScale`'s list they are the walk's, on `coreTones`' the
  rungs. The three rung functions stay until Task 16 moves their callers.

  **Proof:** RED test — `src/engine/tuneMaker.test.ts`: `stepDegrees(stepScale('I', 'C'), 4, 1)` is 5 (E to F); the
  export does not exist.

  **Acceptance criteria:**
  - [x] On `I` in C: a step up from E is F, down is D; from B up is C an octave higher (11 to 12); three steps from C is
        F; 0 is itself; on `Isus` in C a step up from D is F (§1.3, §5.1).
  - [x] `nearestStep` from a note off a borrowed chord's scale (C♯ on `bVII` in C) is the nearer of C and D, the lower
        on a tie; `stepsBetween` counts from the nearest, signed.
  - [x] On a core-tone list the three give what `stepRungs`, `nearestCore` and `rungsBetween` give on the same inputs
        (a parity test over the rung tests' cases, so Task 16 can swap them).

  **Mutants:** tie to the higher (fails); count a note off the scale from the scale's root (fails); step by semitones
  (fails).

  **Verification:**
  - [x] `npx vitest run src/engine/tuneMaker.test.ts` passes.

  **Dependencies:** None (Task 3 is on `main`).

  **Files:** `src/engine/tuneMaker.ts`, `src/engine/tuneMaker.test.ts`

  **Estimated scope:** S

  **Done (2026-12-18), on `feature/pitch-walk`:** built as written. `stepDegrees`, `nearestStep` and `stepsBetween` are
  exported from `tuneMaker.ts`: the old ladder, nearest and index code made generic over any pitch-class list
  (`stepIndex` counts by the list's length where `rungIndex` counted by 4), and `stepRungs`, `nearestCore` and
  `rungsBetween` are now one-line wrappers over them, kept until Task 16 and struck with it. RED first: 19 new tests
  failed with `not a function`. Mutants, each run and put back: tie to the higher (killed, 5 tests); an off-scale note
  counted from the scale's root (killed, 2 tests; a cruder version that broke every count killed 6); step by semitones
  (killed, 8). Parity: the wrappers agree with the new functions by construction, so the parity test over a core-tone
  list holds the rung tests' own cases as literals and, in place of a self-comparison the first review flagged, a
  brute-force reference (the ladder laid out as a sorted list over 13 octaves, read by index) over every role in every
  key; it fails under the tie mutant. 179 of 179 in `tuneMaker.test.ts`; `npm run lint` 0 errors (the same 4 warnings in
  unrelated files); `npm run build:types` clean. Review: first pass APPROVE with two nits (the self-comparison, a comment
  on the wrappers; both done), second APPROVE with two nits (a test title, done; stepping from an off-scale note is
  covered by hand cases only, left).

- [x] **Task 15: the readers read heights and windows through the maker (a refactor)**

  **Description:** `src/engine/tuneMaker.ts` exports `framesOf(written)` (today `coresOf`'s answer: the list a note's
  height is read on, a chord), `tuneWindowOf(tune, frames)` (the tune's whole window exactly as `octaveShift` works it
  out today: from `TUNE_WINDOW.under` under the lower of the two first notes to `TUNE_WINDOW.over` over the higher) and
  `ideaWindowOf(tune, letter, frames)` (an idea's window exactly as the sweep's `window` check works it out today: from
  `under` under its first sounded note to `over` over it). `src/engine/tuneBars.ts` (`readOn`, `busyChanges`,
  `tuneChanges`, `octaveShift`, `tuneBar`, `counterBar`) and `src/systems/tuneSweep.ts` (`aFirstShift`, `ideaRow`,
  `sectionRead`, the `window` and `step` checks) call them in place of `coresOf` and `TUNE_WINDOW`; neither imports
  `TUNE_WINDOW` after. No behaviour moves.

  **Proof:** None RED: a refactor with no behaviour. Its proof is the existing tests of `tuneBars.ts`, `songSingers.ts`
  and the tune sweep passing unmodified (`src/engine/tuneMaker.test.ts`, `src/engine/songSingers.test.ts`,
  `src/systems/tuneSweep.test.ts`), the grid counts (`step B` 88, `window B` 87) included.

  **Acceptance criteria:**
  - [x] No reader names `coresOf` or `TUNE_WINDOW`; `grep -n "coresOf\|TUNE_WINDOW" src/engine/tuneBars.ts src/systems/tuneSweep.ts` is empty (a check at review, not a test: CLAUDE.md's "tests exercise code, not text").
  - [x] Every existing test passes unmodified; the sweep on Kryndara prints the same page as before the commit (a
        diff of `scripts/sketch/out/tune-sweep.md` run before and after, named in the commit).

  **Mutants:** none new; a slip in `tuneWindowOf`'s arithmetic fails the octave tests (lines 1285 to 1347), a slip in
  `ideaWindowOf` moves the grid's `window B` count.

  **Verification:**
  - [x] `npx vitest run src/engine/tuneMaker.test.ts src/engine/songSingers.test.ts src/systems/tuneSweep.test.ts` passes unmodified; `npm run sketch:tunes` diff empty.

  **Dependencies:** None.

  **Files:** `src/engine/tuneMaker.ts`, `src/engine/tuneBars.ts`, `src/systems/tuneSweep.ts` (no `*.test.ts`)

  **Estimated scope:** S (three files, no rule moves)

  **Done (2026-12-18), on `feature/pitch-walk`:** built with one departure. `framesOf` (today `coresOf`'s answer),
  `tuneWindowOf` and `ideaWindowOf` are exported from `tuneMaker.ts`, and `tuneBars.ts` (`readOn`, `busyChanges`,
  `tuneChanges`, `octaveShift`, `tuneBar`, `counterBar`; its `cores` now `frames`) and `tuneSweep.ts` read through
  them; neither names `coresOf` or `TUNE_WINDOW` (the grep is empty). The departure: the sweep's `window` check reads
  the sweep's rows, whose heights are already moved by `aFirstShift` and which the tests change by hand, with no engine
  `Tune` to hand `ideaWindowOf`; so the maker also exports `windowAround(first)` (the under/over arithmetic by itself,
  which `ideaWindow` and `ideaWindowOf` now use too) and the check calls it on the row's own first note.
  `ideaWindowOf` therefore has no caller yet; Task 20, which makes the one window, is where it is used or struck.
  No test file touched: 435 of 435 in the three files, unmodified; `npm run sketch:tunes` page diffed before and after
  (`scripts/sketch/out/tune-sweep.md`, 42,913 lines) with no difference, 155 checks failed (window 79, step 76) both
  times; `npm run lint` 0 errors (the same 4 warnings in unrelated files); `npm run build:types` clean. Mutants, each
  run and put back: `tuneWindowOf`'s low edge under `over` (killed, 1 test, the octave one); `windowAround`'s high edge
  one short (killed, 28 tests). A slip in `ideaWindowOf` is caught by nothing, as it has no caller. Review: APPROVE with
  three nits (the departure, recorded here; a comment past the wrap width, rewrapped; `tuneWindow` could build on
  `windowAround`, left, as Task 20 rewrites it).

- [x] **Task 16: `TuneNote.tone` as a degree; the rungs struck**

  **Description:** `src/engine/tuneMaker.ts` (spec §1.3, §4): `TuneNote.tone` becomes `{ degree: number; octave:
  number }`, a place in its chord's step scale (0 the root, up to 6) and the note name's own octave; `framesOf` returns
  each chord's `stepScale`; `heightOf(note, scale)` is `scale[degree] + 12 × octave`; `toneAt(scale, height)` gives the
  degree. The maker's writers (`ideaBody`, `landingsOf`, `markBetween`'s neighbours, `spanOf`, `peakOf`, `writeTune`'s
  fix-up, `relanded`, `counterOf`) read heights on the frames and write degrees; their rules do not move, so every note
  they write is still a core tone by pitch, now spelt as a degree. `ideaBody`'s ladder calls become `stepDegrees`,
  `nearestStep` and `stepsBetween` on `coreTones` (the rules unchanged), and `counterOf`'s too; `stepRungs`,
  `nearestCore` and `rungsBetween` are struck, and `coresOf` with them if no caller is left (`counterOf`'s `cores`
  parameter becomes `frames`, and it reads `coreTones(role, key)` for its ladder). `src/systems/tuneSweep.ts`: the air
  landing's tone reads the pitch class against the chord's fifth, not `tone.place`; the `step` check calls
  `stepsBetween` on `coreTones`. `src/engine/tuneBars.ts`'s `counterBar` hands `framesOf`'s frames. The fixtures in
  `tuneMaker.test.ts` and `tuneSweep.test.ts` are restated: each `place` becomes the tone's degree in its chord's step
  scale (on `I` in C: root 0, fifth 4, third 2, ninth 1; on `vi7`: root 0, fifth 4, third 2, seventh 6; and so on), the
  heights unchanged.

  **Proof:** RED test — `src/engine/tuneMaker.test.ts`: `writeIdea(VERSE, 'walk', alea('seed')).notes[0].tone` has a
  `degree` key and no `place`; today it has `place`.

  **Acceptance criteria:**
  - [x] Parity: every existing test of `tuneMaker.test.ts`, `songSingers.test.ts` and `tuneSweep.test.ts` passes with
        its fixtures' tones restated as degrees and nothing else changed; the sweep's page on Kryndara is the same as
        before (the Task 15 diff again); the grid counts hold (§1.3: the pitches do not move in this commit).
  - [x] `heightOf` on a degree note gives the pitch the place gave: a test on `I` in C and on `bVII` in C (a borrowed
        scale), both octaves.
  - [x] `counterOf`'s notes are degrees of their chord's step scale and still core tones by pitch (its "every note is a
        core tone" test, unmodified in rule).
  - [x] `stepRungs`, `nearestCore`, `rungsBetween` are no longer exported (`build:types` fails on a leftover import).

  **Mutants:** index the degree into the core tones (every height off: fails); keep the air landing's tone by place
  (the sweep's `fifth`/`colour` word wrong: fails); strike `coresOf` while `counterBar` still hands cores (type error).

  **Verification:**
  - [x] `npx vitest run src/engine/tuneMaker.test.ts src/engine/songSingers.test.ts src/systems/tuneSweep.test.ts` passes; `npm run sketch:tunes` diff empty.

  **Dependencies:** Tasks 14, 15.

  **Files:** `src/engine/tuneMaker.ts`, `src/engine/tuneBars.ts`, `src/systems/tuneSweep.ts`, `src/engine/tuneMaker.test.ts`, `src/systems/tuneSweep.test.ts`

  **Estimated scope:** M (a type and its frame across three modules; the fixture restatement is mechanical)

  **Done (2026-12-18), on `feature/pitch-walk`:** built with two departures. `TuneNote.tone` is `{ degree, octave }`;
  `framesOf` returns each chord's `stepScale`; `heightOf(note, scale)` and `toneAt(scale, height)` read and write
  degrees (`toneAt` throws on a height the scale lacks). The writers (`ideaBody`, `landingsOf`, `writeTune`'s fix-up,
  `counterOf`) still step on `coreTones` through `stepDegrees`, `nearestStep` and `stepsBetween`, and spell the result as
  a degree on the frames; `stepRungs`, `nearestCore` and `rungsBetween` are struck. The sweep's air landing reads the
  pitch class against the chord's fifth (`airTone`) and its `step` check calls `stepsBetween` on `coreTones`.
  `tuneBars.ts` needed no edit: it already handed `framesOf`'s frames (Task 15). Departures: (1) `coresOf` is kept, no
  longer exported, as the writers' ladder (`ideaBody`, `writeTune`, `counterOf` still have callers), so it is not struck;
  (2) `src/engine/songSingers.test.ts` is touched, off the Files line, because its `relanded` test read heights on core
  tones and now reads them on step scales. RED first: the three new tests (`degree` and no `place`; `heightOf` on `I`
  and `bVII`, both octaves; every written, landing and counter note a degree whose pitch is a core tone) failed. The
  old rung tests are kept, moved to the new functions on core-tone lists; the fixtures' `place` is restated as the
  degree in its chord's step scale (`vi7`'s seventh is 6, a `bVII` colour is 1, an `iii7` colour is 6). `betweenPc` and
  `markBetween` lose their unused `written` parameter (Task 17 strikes them). Mutants, each run and put back:
  `framesOf` returning the core tones (killed, all three files fail to load); the air landing's fifth test off by one
  (killed, 1 test). The third (`coresOf` struck while `counterBar` hands cores) is a type error and `counterBar` hands
  frames already. 438 of 438 in the three files; `npm run sketch:tunes` page diffed before (from `HEAD`, stashed) and
  after with no difference (42,913 lines, 155 checks failed, window 79, step 76 both times); `npm run lint` 0 errors
  (the same 4 warnings in unrelated files); `npm run build:types` clean. Review: first pass APPROVE with four nits (a
  literal pitch for the `bVII` test, `toned` throwing off the scale, `spanOf` taking the frames once: all done; the
  `songSingers.test.ts` scope, recorded here), second APPROVE with comment nits (fixed), the duplicate rung cases kept,
  and `docs/MELODY_SYSTEM.md:704` and `docs/SONG_SYSTEM.md:73` still naming the struck functions, left to Task 31.

  **Checkpoint D review follow-ups (2026-12-18):** `ideaWindowOf` struck (no caller, no test; Task 20 had it giving the
  one window, now `tuneWindowOf` alone), and `tuneWindow`'s comment says how it differs from `tuneWindowOf`. The test
  block that repeated the rung tests' hand cases on a core-tone list is gone (the rung describe and the brute-force
  sweep hold them), and the stale titles and comments (the wrappers, eleven octaves) are fixed. `toneAt` is exported and
  the test helper `toned` calls it in place of a copy. The sweep's `airTone` takes `written`, as `homeTone` does. The
  banner over the core tones and steps in `tuneMaker.ts` names the step scale. `counterOf`'s comment says it works out
  the core-tone ladder itself on every call until Task 21 moves the steps to the step scale. 437 of 437 in the three
  files (438 less the repeated test); `npm run build:types` and `npm run lint` clean.

  **Checkpoint D, the full suite (2026-12-18):** five `songForm.test.ts` pin tests failed, `voiceChord: reserve NaN is no
  note of Dsus`, from Task 16: an outro's last role is swapped for an ending chord, and a body note on it kept its
  degree, so degree 6 of a seven-note chord read off the end of `Isus`'s six-note step scale. `relanded(tune, written,
  from?)` now takes the progression the tune was written on and re-seats a note on a chord whose step scale changed (its
  height where the new scale holds it, else the nearest note, a tie to the lower); `sectionTune` and `sectionNeeds` pass
  it. The spec's §1.5 and §1.8 say so (they had `relanded` unchanged; its landing rule is). RED first: the new test in
  `tuneMaker.test.ts`, "given the progression it was written on", failed on the old source with `toneAt: NaN is not on
  the step scale`. `npm test` 17,153 passed; `npm run sketch:tunes` page (42,913 lines, 155 checks failed) identical on
  `HEAD`, with the fix, and on Checkpoint C's `main`: the sweep builds no pin and no swapped outro chord of a different
  size, so it never saw this. Commit `5589980f`.

### Checkpoint D: The paper note
- [x] `npm run build:types`, `npm run lint` clean; `npm test` green; the sweep's page unchanged since Checkpoint C's `main`.
- [x] Reviewed with Crawford before Phase 6.

---

### Phase 6: The between note struck (his, Q5)

- [x] **Task 17: the writers struck**

  **Description:** `src/engine/tuneMaker.ts`: `markBetween` struck, `tryIdea` hands the body straight to the landings;
  `counterOf`'s two between clauses struck (a between note was "a note the tune starts" in rule 2 and a bound in rule
  3's `lowestIn`). `src/engine/tuneBars.ts`: `busyChanges`' `between` kind struck (a busy change is a strike alone,
  `BusyChange.kind` goes with it), `developed`'s between branch with it. `src/constants/index.ts`: `TUNE_BETWEEN_ODDS`,
  `TUNE_BETWEEN_GAP_MIN`, `TUNE_BETWEEN_FROM_SLOTS` struck. The fields `TuneNote.between` and `ReadNote.between` stay
  for two commits, never set (Task 19 strikes them). Every tune changes: the between draws leave the idea's stream, and
  the flat redraw's `rand` position with them.

  **Proof:** RED test — `src/engine/tuneMaker.test.ts`: over 500 seeds on `I vi7 IV V`, no note of `writeIdea`'s has
  `between`; today Task 5's tests find them.

  **Acceptance criteria:**
  - [x] No paper note is a between note over 500 seeds and three progressions; `writeIdea` takes no draw between the
        body and the landings (a counting `rand`) (§1.4, "today's rule 7 is struck").
  - [x] `tuneChanges(tune, letter, written).busy` counts the strikes alone (a fixture with a long note and a leap: the
        between place no longer counts); a busy position never adds a between note (§1.7).
  - [x] `counterOf` on a fixture with no between note gives the line it gave before (the existing tests, their
        between cases removed) (§1.7).
  - [x] Task 5's between tests and Task 11's between-tier busy tests are removed; the rest of their describes pass.

  **Mutants:** leave one between draw in (`rand` count fails); leave the `between` kind in `busyChanges` (the count
  fails); leave `lowestIn`'s between clause in (dead code: the review's find, not a test's; the TDD rule's "delete the
  code").

  **Verification:**
  - [x] `npx vitest run src/engine/tuneMaker.test.ts src/engine/songSingers.test.ts src/systems/tuneSweep.test.ts` passes. The sweep's grid counts move with the tunes, so this task re-aims the pinned count: the six by-construction checks held at none, the rest read by the run until Task 27 (Open Question 1).

  **Dependencies:** Task 16.

  **Files:** `src/constants/index.ts`, `src/engine/tuneMaker.ts`, `src/engine/tuneBars.ts`, `src/engine/tuneMaker.test.ts`, `src/systems/tuneSweep.test.ts`

  **Estimated scope:** M (deletions in three modules; the grid test's first re-aim)

  **Done (2026-12-18), on `feature/pitch-walk`:** built with three departures. `markBetween` and `betweenPc` are struck
  (`tryIdea` hands the body to `landingsOf`; `spanOf` no longer filters), and so is `tuneNeeds`' between branch, the
  transitional code the risk table says Task 17 deletes (its two between-only tests go with it; the rest keep their
  checks with the real note in the between's place). `counterOf`'s `lowestIn` loses its between clause and rule 2's
  comment its words. `busyChanges` returns the strikes alone (`BusyChange` and `kind` struck, `frames` dropped from it
  and from `developed`); `tuneChanges` keeps its three-argument signature, `written` now `_written`, unused. The three
  `TUNE_BETWEEN_*` constants are struck; `TuneNote.between` and `ReadNote.between` stay, never set. Departures: (1)
  `src/engine/songSingers.test.ts` is touched, off the Files line: its two `sectionNeeds` pins (`[5]` on the iii7, the
  intro's one-colour and two-colour difference) came from between notes, and with every written note a core tone (a
  front tone) no tune of today's maker needs anything, so both now use a tune with one note placed by hand
  (`singing()`: F, degree 5, and D, degree 3, of the iii7's step scale); (2) the sweep's pinned count is not re-aimed:
  the 121 grid worlds' tunes did change (a hash of one world's rows differs before and after) and `step B` 88, `window
  B` 87 are the same on `HEAD` and now, so only its comment and the two between sums (`heard`, `marked`/`filled`, now
  `0`, Task 18 strikes them) change in `tuneSweep.test.ts`; (3) Task 11's "a skipped change does not count" test is
  rewritten, not removed: with strikes sorted longest first a skipped change is always last, so it now pins that the
  notes that fit land first and nothing past them moves. RED first: the two new tests in `tuneMaker.test.ts`
  ("Pitch walk Task 17": 500 seeds on three progressions with no `between` and a `tone` on every note; the body takes
  every draw an idea takes, 3 of 5 read) failed on the old source. Mutants, each run and put back: a draw left in
  `tryIdea` (killed, the draw count 4 against 3); a leap place left in `busyChanges` (killed, four Task 11 tests); the
  third (`lowestIn`'s between clause) is dead code, the review's find, and the diff shows it struck. Review: the first
  pass said the pinned count must move (shown wrong above: the comment now says so) and that `busy: 5` proved nothing
  new (a fixture of two notes of 8 slots and a leap, busy 3 where it was 4, added), second pass APPROVE, nits left to
  Tasks 18 and 19 (`readOn`'s between branch, `calmChanges`' filters, the doc words, `betweenAt` in the tests).
  `npx vitest run` the three files plus `songForm`, `songForm.worlds`, `catalogueRun` and `chordSweep` 949 of 949 (the
  three files 434); `npm run lint` 0 errors (the same 4 warnings in unrelated files); `npm run build:types` clean.

- [x] **Task 18: the sweep's between struck**

  **Description:** `src/systems/tuneSweep.ts`: the `between` check and its `TuneCheck` member; `TunePosition`'s
  `between` kind; `TuneSweepNote.between`; `TuneSweepEvent.written.between`; `sectionRead`'s between count and
  `ideaRow`'s `heard`. `src/systems/tuneSweepReport.ts`: the `between` tally, its line, the section line's "between
  notes n marked, n filled" words, `positionText`'s bracket case, `soundingOf`'s between branch. The fixtures'
  `between(...)` notes go.

  **Proof:** RED test — `src/systems/tuneSweep.test.ts`: `TUNE_CHECKS` has ten entries and no `between`; today eleven.

  **Acceptance criteria:**
  - [x] `TUNE_CHECKS` is the ten in order; `tuneChecks` on the fixture lists no `between`; the "checks come in order"
        test holds (§1.9).
  - [x] A section's line reads `n verse · sings the verse: a a B · sung by main` with no between words; the tallies
        print no between line and `tuneTallies` has no `between` key (§1.9).
  - [x] The grid test's `marked`/`filled` sums go; `slot` and `bars` still none.

  **Mutants:** leave the check in the list (fails); print the section line with the old words (fails).

  **Verification:**
  - [x] `npx vitest run src/systems/tuneSweep.test.ts` passes.

  **Dependencies:** Task 17.

  **Files:** `src/systems/tuneSweep.ts`, `src/systems/tuneSweepReport.ts`, `src/systems/tuneSweep.test.ts`

  **Estimated scope:** M (deletions across the rows, the checks, the tallies and the report)

  **Done (2026-12-18), on `feature/pitch-walk`:** built as written, with one departure. `TuneCheck`'s `between`, its
  `BY_CHECK` entry, `TunePosition`'s `between` kind, `TuneSweepNote.between`, `TuneSweepEvent.written.between`,
  `TuneSweepSectionRead.between`, `ideaRow`'s `heard` list and `sectionRead`'s between count are struck; in
  `tuneSweepReport.ts` the `between` tally and its line, the section line's "between notes n marked, n filled" words,
  `positionText`'s bracket case and `soundingOf`'s between branch (and its `before` carry) go. `ideaRow`'s `noteRow`
  and `writtenOf` always read a core note now, and `unsung`'s `!note.tone` guard is dropped (`tone` is still optional in
  the type until Task 19, so the `!` assertions and the `height !== undefined` filters stay for it). Departure: the
  fixture's `between(1, 4)` is replaced by a core note, E4 on vi7's slot 4 (not removed), so every hand-edited test's
  note index holds; the Task 14 and Task 17 tests that existed only for a between note (the mark, the empty fill, the
  filled fill, the contour fill, the event's neighbours, the `between` check, the marked/filled count) are removed, and
  the rest keep their checks with the new row `E4 – E4 G4 E4 – . .`. The grid test's pinned `step B` 88 and `window B`
  87 are unmoved (no tune changed in this task). RED first: three tests in "Pitch walk Task 18" failed on the old
  source (the ten names, no `between` line or word in the report, no between on a row); the third could not fail once
  the fixture lost its between note and the compiler forbids the kind, so it was removed after review, two remain.
  Mutants, each run and put back: `'between'` left in `TUNE_CHECKS` (killed by four tests); the old words left on the
  section line (killed by two). Review: first pass APPROVE (its nits: unrelated Prettier reflow of the Task 44, 63 and 11
  tests, put back; the dead third test, removed; `note.height!` and the dead filters wait for Task 19), second pass
  APPROVE. `npx vitest run src/systems/tuneSweep.test.ts` 89 of 89; `npm run lint` 0 errors (the same 4 warnings in
  unrelated files); `npm run build:types` clean.

- [x] **Task 19: the fields and the reader's branch struck**

  **Description:** `src/engine/tuneMaker.ts`: `TuneNote.between` struck, `tone` required (`heightOf` throws no more,
  `sounded` is every note), the header's "between notes among them" words. `src/engine/tuneBars.ts`:
  `ReadNote.between` struck; `readOn`'s between branch (a degree note is the first slot of its chord holding its pitch
  class; a note no slot holds is left unsung, the guard of §1.7); `calmChanges`' between tier. `songSingers.test.ts`
  line 401's `!r.between` goes.

  **Proof:** RED test — `src/engine/tuneMaker.test.ts`: `sounded(idea).length` equals `idea.notes.length + 2` on every
  idea over 200 seeds, and `TuneNote` has no `between` key (`build:types` on a fixture that sets it); today `sounded`
  filters.

  **Acceptance criteria:**
  - [x] `readOn` reads a degree note to the first slot of its chord holding its pitch class, in its octave; a note no
        slot holds is left out and the note before does not stretch (the guard, not a rule: §1.7); the existing
        `ideaOnChords` tests for core notes pass unmodified.
  - [x] `calmChanges` ties the notes off a quarter, then the second and fourth quarters, nothing else; `tuneChanges`'
        calm count on the fixture falls by its between count (§1.7).
  - [x] `build:types` rejects `between: true` on a `TuneNote` or a `ReadNote`.

  **Mutants:** leave the stretch of the note before in `readOn` (a note left unsung lengthens its neighbour: fails);
  leave the between tier in `calmChanges` (the count fails).

  **Verification:**
  - [x] `npx vitest run src/engine/tuneMaker.test.ts src/engine/songSingers.test.ts src/systems/tuneSweep.test.ts` passes.

  **Dependencies:** Task 18.

  **Files:** `src/engine/tuneMaker.ts`, `src/engine/tuneBars.ts`, `src/engine/tuneMaker.test.ts`, `src/engine/songSingers.test.ts`

  **Estimated scope:** S

  **Done (2026-12-18), on `feature/pitch-walk`:** built as written. `TuneNote.between` and `ReadNote.between` are struck,
  `TuneNote.tone` is required, `heightOf` no longer throws, `sounded` is every note, and `writeTune`, `relanded` and
  `counterOf` lose their `note.tone` guards; `readOn` is one branch (a note no slot holds is left out and the note
  before is not lengthened) and `calmChanges` has the two tiers left. The proof is type-level, as the Proof line says
  of the key: no between note is written today, so the `sounded` count test passes on the old source and the three
  `@ts-expect-error` lines in "Pitch walk Task 19" failed `build:types` (3 unused directives) before the source moved.
  Departure: the Task 11 fixture's `betweenAt` note became a real E on slot 6, so the calm order moved (the G on chord
  1 first, then the E, then the F) and its two tests were rewritten to read it; the Task 8 "a between note" describe
  and the `betweenAt` helper are removed. Mutants, each run and put back: the stretch of the note before left in
  `readOn` (killed by Task 8's "lacks a core tone" test); the middle note tied by the first tier (killed by 7 tests);
  the between tier itself is dead code once no note carries the field, so the compiler is its only mutant. Review:
  first pass APPROVE (nits fixed: a title that named the old tier, a formatting slip, three dead filters), second
  pass APPROVE. Left, for Task 27 or a tidy: `height!` and `height !== undefined` in `tuneSweep.ts` and
  `tuneSweepReport.ts` (the sweep row's own optional `height`, outside this task's Files), a few dead `tone` guards
  and `!` assertions in `tuneMaker.test.ts`, and a stale title in `songForm.worlds.test.ts` ("a between note
  included"). `npx vitest run` the three files 429 of 429; `npm run lint` 0 errors (the same 4 warnings in unrelated
  files); `npm run build:types` clean.

### Checkpoint E: No between note
- [x] `npm run build:types`, `npm run lint` clean; `npm test` green; `grep -rn "between" src/engine/tuneMaker.ts src/engine/tuneBars.ts src/systems/tuneSweep*.ts` finds only English (a review check, not a test).
- [x] Reviewed with Crawford before Phase 7.

  **Checkpoint E (2026-12-18):** the review of Tasks 17-19 (`49f8ff3e..dd53cb74`) found no Required item; its three Consider
  items were built in `622f9c6c` (`tuneChanges(tune, letter)` loses its unused `written`; `TuneSweepNote`'s `note` and
  `height` are required, with `soundedNotes`, the `!` assertions and the `height !== undefined` filters gone; Task 17's
  duplicate every-note-has-a-tone test dropped). `npm run build:types` clean; `npm run lint` 0 errors (the same 4
  warnings in unrelated files); `npm test` 17,143 passed, 1 skipped, 397 files, and the known `onTaskUpdate` timeout
  error (exit 0). `npm run sketch:tunes`: 42,046 lines, 155 checks failed (window 79, step 76), the count and split of
  Checkpoint D; no `between` check, tally or word on the page. The grep finds English only: `tuneSweepReport.ts:254`
  ("between chords") and `tuneSweep.test.ts`'s comments, titles and the absence pins of Task 18. Left, as nits: the
  stale title and dead branch in `songForm.worlds.test.ts:39,52`, the Task 17 history comment at `tuneSweep.test.ts:557`,
  and the dead `tone` guards in `tuneMaker.test.ts`. Docs naming between notes wait for Tasks 30 and 31 (`MELODY_SYSTEM.md:769`
  still shows `tuneChanges`' three arguments).

---

### Phase 7: The idea rewritten

- [x] **Task 20: the one window**

  **Description:** `src/constants/index.ts` (spec §1.4 rule 4, §7.1): `TUNE_WINDOW = { behind: 4, ahead: 15 }`,
  `TUNE_A_HEADROOM = 2`; `TUNE_SPAN_MAX` struck. `src/engine/tuneMaker.ts`: `tuneWindow(aFirst, direction)` is the one
  window, `behind` against the direction and `ahead` its way (up, until Task 23 gives an idea a kind), for A, B and
  both landings; `ideaWindow` struck; `ideaBody`, `landingsOf`, `relanded`, `writeTune` take the one window, A's top
  less `TUNE_A_HEADROOM` where B is its own figure (from Task 26 the swap draw decides; until then always); B's cap is
  the window itself. `tuneWindowOf` gives the one window, the full nineteen semitones (A's headroom is only in how A is written; `ideaWindowOf` was struck at Checkpoint D). The
  `tuneTables.test.ts` rows that read `TUNE_WINDOW.under`/`.over` read `behind`/`ahead` (Open Question 4). The sweep's
  grid test is re-aimed here if Task 17 did not already: the six by-construction checks at none, the other four read by
  the run until Task 27 (Open Question 1).

  **Proof:** RED test — `src/engine/tuneMaker.test.ts`: over 500 seeds on three progressions no note of A, B or any
  landing is under A's first note − 4 or over A's first note + 15, and no note of A is over + 13; today B climbs to + 17.

  **Acceptance criteria:**
  - [x] The window criterion above; A keeps the headroom; B may use the top (a fixture whose B is drawn to the top)
        (§1.4 rule 4, §5.1).
  - [x] `octaveShift` on the one window: a tune of nineteen semitones always fits `TUNE_OCTAVES` with A's first note
        in octave 4 (the Task 10 octave tests, their window arithmetic now the one window; "a tune of two octaves"
        words become nineteen semitones) (§1.5).
  - [x] `relanded` lands both ideas inside the one window (its test, updated).
  - [x] `TUNE_SPAN_MAX` is gone (`build:types` on a leftover import).

  **Mutants:** window B from its own first note (fails the first criterion on a lifted B); forget the headroom (A at
  the top: fails); keep two windows in `octaveShift` (the fit test fails on a tune B pushes wide).

  **Verification:**
  - [x] `npx vitest run src/engine/tuneMaker.test.ts src/data/tuneTables.test.ts src/engine/songSingers.test.ts src/systems/tuneSweep.test.ts` passes.

  **Dependencies:** Task 19.

  **Files:** `src/constants/index.ts`, `src/engine/tuneMaker.ts`, `src/engine/tuneMaker.test.ts`, `src/data/tuneTables.test.ts`, `src/systems/tuneSweep.ts`, `src/systems/tuneSweep.test.ts`, `src/engine/tuneBars.ts` (a comment)

  **Estimated scope:** M

  **Done (2026-12-18), on `feature/pitch-walk`:** built as written. `TUNE_WINDOW` is `{ behind: 4, ahead: 15 }`, `TUNE_A_HEADROOM` 2,
  `TUNE_SPAN_MAX` gone; `tuneWindow(aFirst, direction = 'up')` is exported and is the one window, and `windowAround`,
  `ideaWindow` and the `cap` argument are struck: `ideaBody`, `landingsOf`, `writeIdea` take a `window` (A's, none
  handed in, is the tune's less the headroom; B's is handed in, all of it), `relanded` and `tuneWindowOf` read the same
  window. Departures: (1) `tuneWindowOf` returns the full nineteen-semitone window round A's first note, not A's less the
  headroom (the octave criterion is "a tune of nineteen semitones"); the headroom is only A's writing. (2) The `writeTune`
  fix-up (struck at Task 25) now leaves B as drawn where the first rung over A's peak would pass the window's top: 19 of
  500 B ideas stay under A, which the sweep's `peak` check lists (34 `peak A` over the grid). (3) The sweep's `window`
  check keeps reading each idea round its own first note, with the new numbers (Task 27 reads the one window round A's
  first note and rewrites the fixture, whose B climbs 20 over A's first); the grid pin moved from `step B` 88 and
  `window B` 87 to `peak A` 34, `step A` 1, `step B` 228, `window B` 2121, `window B` being that interim read (B's notes
  under its own first less 4), not a fault of the one window. So `tuneSweep.ts`, its test and a `tuneBars.ts` docstring
  are in Files. (4) Task 3's "figure again copies exactly" share is loosened from over 0.9 to over 0.75 (81.5 % found: the
  narrower window turns more moves); Task 21 should put it back. The Task 10 fallback test now uses two-octave ranges
  (a seeded range always holds nineteen semitones), and the counter-melody octave test's first note is octave 4. Mutants,
  each run and put back: B's window from its own first note (killed, the window test), no headroom (killed, 2 tests), two
  windows in `tuneWindowOf` (killed, 2 octave tests). Review: APPROVE, six nits (Files line, a stale `octaveShift`
  docstring: both fixed; the grid pin, the 0.75 share and the `peak` fix-up: known, left; the `tuneWindowOf` wording: above).
  `npx vitest run` the four files and the song, tune-bar and sweep neighbours 873 of 873; `npm run lint` 0 errors (the
  same 4 warnings); `npm run build:types` clean.

- [x] **Task 21: the ladder is the step scale: the figure, the figure again, the climb in steps**

  **Description:** `ideaBody` in `src/engine/tuneMaker.ts` (spec §1.3, §1.4 rules 5 and 6): every move is counted on
  the chord's step scale (`framesOf`), not its core tones. `MOVES` are steps (one down, the same, one up, a skip down, a
  skip up); `TUNE_MOVE_ODDS.figure` takes the spec's row (0.35, 0.1, 0.35, 0.1, 0.1); the figure's first move is a
  step against the direction (down, until Task 23), no draw; after a skip the next move is a step back, no draw (today's
  one back after two, now in steps); the same note never sounds three times running (a step the direction's way). The
  figure again starts on `nearestStep` of the chord's scale to the figure's first note (a tie to the lower): on a chord
  the key owns the same notes, on a borrowed one the same steps. Today's climb stays for one commit, read in steps on
  `TUNE_MOVE_ODDS.climb`, so the second phrase has a rule (Task 23 strikes it). The window turn stays (a move that
  would leave goes the other way). `ideaBody` stops reading `coresOf`; the callers it has left (`writeTune`'s lift and
  fix-up, `counterOf`'s ladder, `tryIdea`'s start) are read here, and `coresOf` is struck where none is left (a review
  find at Checkpoint D: `counterOf` works the core tones out on every bar until then).

  **Proof:** RED test — `src/engine/tuneMaker.test.ts`: on `I IV V I` in C with draws that make the figure E D E F (the
  first move a step down, no draw), the second statement on IV is the same notes, E D E (the half close drops the
  fourth); on `I bVII V I` it is E♭ D E♭; today the first move is drawn and the rungs give other notes.

  **Acceptance criteria:**
  - [x] The figure: its first move a step against the direction; every move a step, a repeat, or a skip followed by a
        step back; no note three times running; every note a degree of the chord's step scale (over 500 seeds) (§1.4
        rule 5).
  - [x] The figure again on `I IV` in C: the same notes; on `I bVII` in C: the same steps on B♭'s scale, F→E♭ where the
        scale moves (§1.4 rule 6, §5.1).
  - [x] The half close trims as today (the existing test unmodified).
  - [x] `TUNE_MOVE_ODDS.figure`'s draw at 0.4 is the same note (the odds' order holds; the existing draw test
        re-numbered).

  **Mutants:** draw the first move (a counting `rand` fails); pay a skip back with a draw (fails); start the figure
  again on the nearest core tone (the `I IV` criterion gives E not F: fails); count steps on the core tones (fails).

  **Verification:**
  - [x] `npx vitest run src/engine/tuneMaker.test.ts src/data/tuneTables.test.ts` passes.

  **Dependencies:** Task 20.

  **Files:** `src/constants/index.ts`, `src/engine/tuneMaker.ts`, `src/engine/tuneMaker.test.ts`, `src/data/tuneTables.test.ts`, `src/engine/songSingers.test.ts`, `src/systems/tuneSweep.test.ts`, `src/engine/AudioEngine.test.ts` (tests that read a tune or a built section: see the Done line)

  **Estimated scope:** M

  **Done (2026-12-18), on `feature/pitch-walk`:** built as written. `ideaBody` counts every move on `framesOf` (the step
  scale): the figure's first move is a step down with no draw (`FIGURE_FIRST_MOVE`), the rest on `TUNE_MOVE_ODDS.figure`
  (0.35, 0.1, 0.35, 0.1, 0.1); a skip is paid back by a step, no draw; a third running is a step up; the figure again
  starts on `nearestStep` of its chord's step scale (same notes on a chord the key owns, the same steps on a borrowed one);
  the climb stays, read in steps on its row. `coresOf` is struck: `startOf` reads the first chord's core tones for the
  first note, `writeTune`'s lift and fix-up and `counterOf` read `coreTones` per chord (`counterOf` once a chord a call,
  not every chord of the progression). Departures: (1) the Proof line's "E F G F, then F G A G on IV" contradicted the
  Description (the first move is down, and a key-owned chord keeps the notes); the Proof is rewritten to `I IV V I` with
  the figure E D E F. (2) A written tune now sings notes that are not front tones, so every test that builds a section
  by hand and reads a tune on it builds the chords with the tune's `tuneNeeds` (the reserve), as `songOf` does:
  `tuneMaker.test.ts` and `songSingers.test.ts`; `songSingers.test.ts`'s `sectionNeeds` hand-placed-note test now
  compares to `tuneNeeds` and no longer expects the written tune to need nothing. (3) The sweep's `core` check (a note
  off the core tones) now fails for every walked note and `step` still counts core-tone rungs; both are rewritten at Task
  27, so the grid pin moved to `core A` 7229, `core B` 7177, `peak A` 3, `step A` 21, `step B` 166, `window B` 1735
  (the interim reads, not faults of the walk). (4) Two `AudioEngine.test.ts` seat tests (roadmap 99 Task 16) read the
  testLocale opener, whose chords now hold its tune's notes; the third chair `c` landed on a member's own slot, so that
  robot is `d` there. (5) The Task 3 "figure again copies exactly" share is put back to over 0.9 (98.9 % found). Mutants,
  each run and put back: draw the first move (killed, 13 tests), pay a skip back with a draw (killed, the counting test),
  start the figure again on the nearest core tone (killed, 3), count steps on core tones (killed, 10); the odds row at
  its old numbers (killed by the 0.32 and 0.47 draws). Review: APPROVE, seven nits (the Files line and the Proof line:
  both fixed; the odds pin: two edge draws added; the rest known). `npx vitest run` the two task files 240 of 240, the
  engine, data, systems, store and utils neighbours all passing; `npm run lint` 0 errors (the same 4 warnings);
  `npm run build:types` clean.

- [x] **Task 22: two cells an idea**

  **Description:** `src/engine/tuneMaker.ts` (spec §1.4 rule 1, §1.5): `tuneCells(stream, taken)` takes five draws
  (Architecture Decisions, "The cells' draws") and gives `{ family, A: { busy, plain }, B: { busy, plain } }`, the
  busier of each pair busy, the second of each pair from the cells of another count; `Idea.cells: { busy, plain }`
  replaces `Idea.cell`; `ideaBody` takes the two and plays the busy cell in the first phrase and, until Task 23, the
  busy cell in the second too. `src/engine/songSingers.ts`: the `taken` chain pushes `tune.A.cells.busy`.
  `src/systems/tuneSweep.ts`: the row's `cell` reads `cells.busy` for now (Task 28 gives the row both and the kind).
  Fixtures in `tuneSweep.test.ts` carry `cells`.

  **Proof:** RED test — `src/engine/tuneMaker.test.ts`: `tuneCells('s').A` has `busy` and `plain` of different counts;
  today `A` is one name.

  **Acceptance criteria:**
  - [x] Over 500 streams: A's two cells differ in count, the busier first; B's likewise; B's busy is never A's busy;
        A's busy and plain are none of `taken`; five draws whatever `taken` holds (a counting `rand`); the family never
        moves with `taken` (§1.4 rule 1, §1.5).
  - [x] The `alike` check and `songTunes`' chain read A's busy cell: a song's three A busy cells differ (the existing
        chain test, re-aimed).
  - [x] A statement in a cell of n notes plays n − 1 moves (the plain cell, shorter, plays the figure cut; §1.4).

  **Mutants:** pick the second cell from every other cell (a same-count pair: fails); chain `taken` on the plain cell
  (fails); let B's busy be A's (fails).

  **Verification:**
  - [x] `npx vitest run src/engine/tuneMaker.test.ts src/engine/songSingers.test.ts src/systems/tuneSweep.test.ts` passes.

  **Dependencies:** Task 21.

  **Files:** `src/engine/tuneMaker.ts`, `src/engine/songSingers.ts`, `src/systems/tuneSweep.ts`, `src/engine/tuneMaker.test.ts`, `src/engine/songSingers.test.ts`, `src/systems/tuneSweep.test.ts`

  **Estimated scope:** M

  **Done (2026-12-18), on `feature/pitch-walk`:** built as written. `tuneCells` takes five draws: the family; A's first
  cell, even over the cells not in `taken`; A's second, even over those of another count; B's first, even over the cells
  other than A's busy; B's second, even over those of another count than B's first. The busier of each pair is busy.
  `IdeaCells { busy, plain }` is exported and `Idea.cells` replaces `Idea.cell`; `ideaBody`, `tryIdea` and `writeIdea`
  take the pair and read `cells.busy` for both phrases (`cells.plain` is not read until Task 23). `tunesFor` chains
  `tune.A.cells.busy`; the sweep row's `cell` reads `cells.busy`. Departures: (1) `tuneCells` gains an optional third
  argument, `rand`, defaulting to the stream's own `alea`, so the five-draw criterion's counting `rand` can be handed
  in (as `ideaBody`'s already is). (2) `ofAnotherCount` falls back to every cell of another count where the free pool
  holds none; a real chain never reaches it (a song takes two cells at most), it only keeps a hand-made `taken` from
  throwing. (3) `songSingers.test.ts` is on the Files line: its chain tests are the criterion's "existing chain test,
  re-aimed". (4) The sweep's grid pin moved again, to `core A` 8470, `core B` 8439, `peak A` 12, `step A` 16, `step B`
  174, `window B` 1988 (the cells are new draws, so the walk is a different walk; the same interim reads, rewritten at
  Task 27). The Proof line's test is the 500-stream pair check; the criterion-3 test pins the busy cell's note count
  and slots on the first chord for every cell of four notes or more, and that the plain cell is unread until Task 23.
  Mutants, each run and put back: the second cell from every other cell (killed, 2 tests), `taken` chained on the plain
  cell (killed, 4), B's busy let be A's (killed, 3). Review: APPROVE twice; first review five nits (the tautological
  `moves` assertion dropped; the unreachable fallback commented; the Files line; two over-long lines wrapped; the
  re-pinned counts known). `npx vitest run` the three task files and `tuneTables.test.ts` 500 of 500, the engine, data,
  systems, store and utils neighbours 9,930 passing; `npm run lint` 0 errors (the same 4 warnings);
  `npm run build:types` clean.

- [x] **Task 23: the kind and the second half; the climb struck**

  **Description:** `src/constants/index.ts` (spec §1.4 rules 3 to 7, §7.1): `TUNE_KIND_ODDS` (moved up 0.35, moved
  down 0.15, again 0.25, inverted 0.25; his), `TUNE_LEAP_STEPS = { fourth: 3, fifth: 4 }`, `TUNE_LEAP_ODDS = { fourth:
  0.8 }`, `TUNE_AGAIN_SAME_ODDS = 0.5`; `TUNE_MOVE_ODDS` one row (the figure's), `.climb` struck. `src/engine/tuneMaker.ts`:
  `Idea.kind: 'up' | 'down' | 'again' | 'inverted'`, one draw after the first note; the direction (down for `down`,
  else up) sets the window's sides, the figure's first move and the chain; the figure is drawn inside the window less
  the chain's reach for its kind (the shift and a step for moved, a step for again, nothing for inverted), measured on
  the first chord's scale, so no statement turns; in a falling idea each first-phrase chord starts a step lower than
  the one before. The second phrase plays the plain cell with the figure's moves cut to it, from the start its kind
  gives: **moved**, the figure's first note shifted `TUNE_LEAP_STEPS` steps the direction's way (one draw on
  `TUNE_LEAP_ODDS.fourth`), a second chord a step further; **again**, the same note under `TUNE_AGAIN_SAME_ODDS` (its
  nearest scale note on a borrowed chord) else the chord's core tone nearest the figure's first (a tie to the lower),
  a second chord the same; **inverted**, from the figure's first note, every move the other way. This is one rule
  (rule 7) with three arms; its arms cannot land apart without a fake. The `tuneTables.test.ts` climb rows go; the
  move-odds row test reads the one row.

  **Proof:** RED test — `src/engine/tuneMaker.test.ts`: with the kind draw under 0.35 on `I IV V I` in C and a shift
  draw under 0.8, the second phrase's first note is three steps over the figure's first note on V's scale; today the
  climb draws it.

  **Acceptance criteria:**
  - [x] The kind is drawn on `TUNE_KIND_ODDS` in its order (draws at 0.1, 0.4, 0.6, 0.9 give up, down, again,
        inverted); the direction is down for `down` only; the window sits 4 against and 15 along the direction (§1.4
        rules 3, 4).
  - [x] Moved: the start is 3 steps over (or under) the figure's first note on the chord's scale under a draw below
        0.8, 4 at or over it; the plain cell plays the figure's first n − 1 moves; a second chord starts a step further;
        the heard leap is paid back by the statement's first move, a step the other way (§1.4 rule 7).
  - [x] Again: the same note under 0.5, else the nearest core tone; a second chord repeats it. Inverted: each move the
        figure's reversed, from the figure's first note (§1.4 rule 7).
  - [x] Over 500 seeds and three progressions: no statement turns (every note inside the window with no move
        reversed by it: a counting check on `moveFrom`'s turn); a falling idea's first-phrase starts fall a step a
        chord; the same note never three times running (§1.4 rules 5, 6).

  **Mutants:** draw the chain's step (a counting `rand` fails); measure the shift from the last note before the half
  close instead of the figure's first (the start criterion fails); forget the reach (a figure drawn to the top turns
  on the moved statement: the no-turn count fails); invert from the shifted note (fails).

  **Verification:**
  - [x] `npx vitest run src/engine/tuneMaker.test.ts src/data/tuneTables.test.ts` passes.

  **Dependencies:** Tasks 20, 21, 22.

  **Files:** `src/constants/index.ts`, `src/engine/tuneMaker.ts`, `src/engine/tuneMaker.test.ts`, `src/data/tuneTables.test.ts`, `src/engine/songSingers.test.ts`, `src/systems/tuneSweep.test.ts`

  **Estimated scope:** M (four files; the heart of the rewrite, kept to one rule)

  **Done (2026-12-18), on `feature/pitch-walk`:** built with departures. `TUNE_KIND_ODDS`, `TUNE_LEAP_STEPS`,
  `TUNE_LEAP_ODDS` and `TUNE_AGAIN_SAME_ODDS` are added and `TUNE_MOVE_ODDS` is one row. `writeBody` (new, exported;
  `ideaBody` is its notes alone) draws the first note, the kind, the figure's moves, then one draw for the shift or
  the again start where a second phrase exists (none for inverted); `Idea.kind` carries it, `directionOf` gives the
  window's sides, and `tuneWindowOf`, `relanded`, `writeTune` and `tryIdea` read A's direction. The figure is drawn in
  `figureWindow`, the window less the kind's reach on the first chord's scale; a falling idea starts each
  first-phrase chord a step lower. Departures: (1) `writeBody` is new beside `ideaBody`, which keeps its callers and
  loses `climbs`. (2) Every statement start is held inside the window and the no-three-running step turns the other
  way at an edge (the reach keeps A's starts in; it is B's interim lift that needs it). (3) The reach is counted from
  the nearest scale note inside the window: the 500-seed test caught an off-by-one where a window edge falls off the
  scale. Inverted is measured in steps from the first note. (4) B keeps Task 25's lift for now, clamped to the window's
  top (under a falling A the top is only 4 semitones over A's first note); Task 25 replaces it. (5) The criterion's
  "counting check on `moveFrom`'s turn" is read as "every statement's moves are the figure's (mirrored for inverted)",
  which a turn would break. (6) `songSingers.test.ts` and `tuneSweep.test.ts` are on the Files line: `kind` on the
  fixtures, the outro's landing windows, a hand-placed note found rather than assumed, and the sweep's interim grid
  pin re-pinned (`window A` now appears, the sweep reading a falling A against an upward window; `step` counts a
  statement's shifted start; Task 27 rewrites both reads). (7) **For Crawford (spec gap, not changed here):** a falling
  window reaches 15 semitones down, so with A's first note in octave 4 its low end can fall into octave 2, and in
  `TUNE_OCTAVES` (3 to 6) `octaveShift`, its rule unchanged, sings those tunes from octave 5; two ranges an octave
  apart can also sing a falling tune in the same octave where its window spans two octave numbers. Spec §1.5's "A's
  first note nearest octave 4" and "always fits octaves 3 to 6" hold for the window, not for that note. The two Task
  10 octave tests are re-aimed to what the rule gives. The sus chord's six-note scale makes a step bigger than the
  reach counts on the first chord's scale; none of the three test progressions has one. Mutants, each run and put
  back: draw the chain's step (killed, the counting test), measure the shift from the last note before the half close
  (killed, 3 tests, after a fixture was added where that note is not the first), forget the reach (killed, the 500-seed
  no-turn test), invert from the shifted note (killed, 3), and a falling idea that does not fall through the first
  phrase (killed, 2). Review: APPROVE twice; first review six nits (the fixture above added; the Files line; the
  rest the interim reads and Task 25's B), second the same plus the octave gap in (7). `npx vitest run` the four
  touched test files 517 of 517, the engine, data, systems, store and utils neighbours 9,945 passing (the one failure,
  `sessionDiff.test.ts`, timed out under load and passes alone); `npm run lint` 0 errors (the same 4 warnings);
  `npm run build:types` clean.

- [x] **Task 24: the variation**

  **Description:** `src/constants/index.ts`: `TUNE_VARY_ODDS = { last: 0.5 }`. `src/engine/tuneMaker.ts` (spec §1.4
  rule 8): the body's last statement has one note changed. Under `again`, its highest note (the first where two tie)
  moves a step up, no draw. Under every other kind, two draws: under `TUNE_VARY_ODDS.last` its last note moves one step
  the way the figure's own last move went (the direction's way where that move was none); else one note between its
  first and its last, picked evenly, moves one step the direction's way. A changed note that would leave the window
  goes the other way. One note of one statement, never a new shape.

  **Proof:** RED test — `src/engine/tuneMaker.test.ts`: under `up` with the two draws 0.2 and any, the last statement's
  last note differs from the kind's statement by one step up and every other note is the kind's; today none differs.

  **Acceptance criteria:**
  - [x] Exactly one note of the last statement differs from the kind's statement, by one step, over 500 seeds (§1.4
        rule 8, §5.1).
  - [x] Under `last` the last note, the way the figure's last move went; else an inner note, the direction's way;
        under `again` the highest note up, no draw (a counting `rand`); a one-note plain cell changes its one note
        (the inner pick has no room: the last).
  - [x] A change that would leave the window goes the other way (a fixture at the top).

  **Mutants:** change two notes (fails); draw under `again` (fails); move the top note down (fails).

  **Verification:**
  - [x] `npx vitest run src/engine/tuneMaker.test.ts` passes.

  **Dependencies:** Task 23.

  **Files:** `src/constants/index.ts`, `src/engine/tuneMaker.ts`, `src/engine/tuneMaker.test.ts`, `src/engine/songSingers.test.ts`, `src/systems/tuneSweep.test.ts`

  **Estimated scope:** S

  **Done (2026-12-18), on `feature/pitch-walk`:** built with departures. `TUNE_VARY_ODDS = { last: 0.5 }` is added;
  `writeBody` ends with the variation after the second half: under `again` the first highest note of the last
  statement a step up with no draw, under every other kind two draws always taken (the last note or an inner one, then
  which inner one, `floor(pick * inner.length)`), the last note the way the figure's own last move went (the direction's
  way where it was none), an inner note the direction's way, the last note where there is no inner one. Departures:
  (1) **For Crawford (spec gap):** a step that would sound a note a third time running goes the other way too, as one
  that would leave the window does. Spec rule 5 says the same note never sounds three times running and rule 8 names
  only the window; without the turn the Task 3 and 21 never-three-running sweeps failed on some seeds. It means that under `again` the "highest note
  moves up" is refused in the rare seed where the raised note would be a third in a row (the 500-seed test counts them:
  under a fifth of the `again` bodies, each shown to be a third-in-a-row or a window refusal). (2) The last statement
  has one varied note, so a statement's moves are no longer the figure's: the Task 3, 21 and 23 sweeps skip the last
  statement's moves (and `again`'s start), and the Task 24 sweep bounds them at three steps (a skip then a varied
  note); the Task 23 and Task 21 draw counts and the Task 5 scripted draws take the two more; the `again` start tests
  use a skip so the start is not the top note. (3) `songSingers.test.ts` (the Task 7 hand-placed note now hunted over
  every chord of the chorus, the seeded tune having changed) and `tuneSweep.test.ts` (the interim pin re-pinned:
  `core A` 7,306, `core B` 7,177, `peak A` 16, `step A` 503, `step B` 1,622, `window A` 1,226, `window B` 3,675; Task
  27 rewrites both reads) are on the Files line. (4) "A one-note plain cell" cannot arise: no cell leaves one note
  (the half close leaves a cell of three at two at the least), so the two-note statement is tested and the code takes
  the same path for one. (5) "The way the figure's own last move went" is read as the figure's last move (the busy
  cell's), not the statement's. Mutants, each run and put back: change two notes (killed, 10 tests), draw under
  `again` (killed, 2), move the top note down (killed, 2), the last of two tied tops (killed, 1), no window turn
  (killed, 3), no third-running turn (killed, 5), the inner pick always the first (killed, 1), the way always the
  direction's (killed, 3). Review: APPROVE twice; first review five nits (the Files line, the doc line and the fixture
  title for departure (1), a three-step bound on the varied statement, a restating test cut, the one-note case
  unreachable), all acted on or answered. `npx vitest run` the four touched test files 529 of 529;
  `npm run lint` 0 errors (the same 4 warnings); `npm run build:types` clean.

- [x] **Task 25: B its own figure: the first note, the high point by redraw, `low`; the fix-up struck**

  **Description:** `writeTune` in `src/engine/tuneMaker.ts` (spec §1.5): B is written by the same rules on B's stream
  with its own two cells, kind and variation; its first note is a step over A's first note on the first chord's scale
  where A rises, and a step over the first note of A's last first-phrase statement where A falls; where B's peak (its
  highest note, landings counted) is not over A's, B is drawn again on down its own stream, as a flat idea is, up to
  `TUNE_REDRAWS_MAX` times, the last kept and marked `low`; `Idea.redraws` counts the tries either redraw took (Open
  Question 6). The fix-up (B's highest body note moved to the first rung over A's peak) and `TUNE_B_LIFT_RUNGS` are
  struck; B keeps inside the one window with no headroom. The swap waits for Task 26: every B is its own figure in this
  commit.

  **Proof:** RED test — `src/engine/tuneMaker.test.ts`: over 500 seeds, B's peak is over A's or B carries `low`, and no
  note of B was moved after its body was written (B's notes equal `writeIdea` on B's stream from B's first note); today
  the fix-up moves a note in some seeds (Task 6's test at line 736).

  **Acceptance criteria:**
  - [x] B's first note: a step over A's first (A rising) on the first chord's scale; over A's last first-phrase start
        (A falling) (§1.5).
  - [x] B's peak is over A's, or B is `low` after `TUNE_REDRAWS_MAX` redraws on a fixture that pins B under A (A at the
        top with no headroom to give); `redraws` counts the tries; a flat redraw still marks `flat` (§1.5).
  - [x] No note of B is moved after its body is written: the fix-up is gone (the Task 6 fix-up test removed; this one
        in its place).
  - [x] Every note of the tune, landings included, inside the one window (the Task 20 criterion holds).

  **Mutants:** lift B from A's first note when A falls (fails on a falling fixture); keep the fix-up (fails); stop at
  the first redraw (the pinned fixture is not `low` after 20: fails); forget `redraws` (fails).

  **Verification:**
  - [x] `npx vitest run src/engine/tuneMaker.test.ts src/engine/songSingers.test.ts` passes.

  **Dependencies:** Task 24.

  **Files:** `src/constants/index.ts`, `src/engine/tuneMaker.ts`, `src/engine/tuneMaker.test.ts`, `src/systems/tuneSweep.test.ts`

  **Estimated scope:** S

  **Done (2026-12-18), on `feature/pitch-walk`:** built with departures. B's first note is a step over A's first on
  the first chord's step scale where A rises, and over the first note of A's last first-phrase statement where A falls
  (`directionOf(A.kind) === 'down'`); `TUNE_B_LIFT_RUNGS` and the fix-up are struck. `writeIdea` takes `over` (A's peak,
  B's own figure only): one loop and one budget of `TUNE_REDRAWS_MAX` tries redraws an idea that is flat or whose peak
  is not over `over`, the last kept with `flat` and/or `low`; `Idea` gains `low?: true` and `redraws?: number`.
  Departures: (1) **For Crawford:** `redraws` is set on any idea that took a redraw, A's flat redraw too (spec Open
  Question 6 names B's; one field and one loop, absent where none was taken), so the Task 5 good-try test now expects
  `redraws: 3`. (2) The flat and the high-point redraw share one budget of twenty tries, not twenty each. (3)
  `tuneSweep.test.ts` (the interim grid pin re-pinned: `core B` 7,758, `peak A` 70, `step A` 503, `step B` 1,564,
  `window A` 1,226, `window B` 1,681; `core A` 7,306 unchanged; Task 27 rewrites both reads) is on the Files line.
  **For Checkpoint F:** `peak A` rises 16 to 70, the `low` ideas: a falling A's top is only four semitones over its
  first note and A keeps two under it, so B has about two semitones of room to get over A. (4) The pinned-under-A
  fixture is `writeIdea` with an `over` no note reaches (1000); `writeTune` has no A that leaves B no room, and the
  500-seed test (B over A or `low`, some `low`, B equal to `writeIdea` on B's stream from B's first note, `redraws`
  equal to an independent replay of the tries) covers that `writeTune` hands A's peak in. Mutants, each run and put
  back: lift from A's first when A falls (killed, 2 tests), stop at the first redraw (killed, 4), forget `redraws`
  (killed, 1 first, so the 500-seed replay was added: then killed, 1). The fix-up mutant is covered by the equality
  with `writeIdea` over the `low` seeds. Review: APPROVE, three nits (the Files line, a `low` seed asserted, the
  pinned fixture's reach), the first two acted on. `npx vitest run` the four touched files (`tuneMaker`, `songSingers`,
  `tuneSweep`, `songForm`) 864 of 864 (`songForm`'s 5,000-key test failed once in a parallel run of `src/engine` and
  passed alone and again; unrelated, not chased); `npm run lint` 0 errors (the same 4 warnings); `npm run build:types`
  clean.

- [x] **Task 26: B the swap**

  **Description:** `src/constants/index.ts`: `TUNE_B_SWAP_ODDS = 0.4` (his, Q9). `writeTune` in `src/engine/tuneMaker.ts`
  (spec §1.5, Architecture Decisions "The swapped B's shape"): one draw on B's stream first; under it B is A with its
  halves' rhythms traded (A's figure's moves in A's plain cell from A's first note and the figure again as A's rule 6
  did, the half close; then A's figure's full moves in A's busy cell under A's kind from A's start, the chain as A's;
  its own variation on B's stream; its own landings), `cells` A's, `kind` A's, `swap: true`, no lift, no high-point
  redraw, never `low`; over it B is its own figure (Task 25), and A keeps the headroom. `relanded` lands a swapped B
  as any idea. B's own cells are still drawn (five draws whatever is used).

  **Proof:** RED test — `src/engine/tuneMaker.test.ts`: with B's first draw under 0.4, B's first phrase is A's figure's
  moves cut to A's plain cell from A's first note and B carries `swap: true`; today B is always its own idea.

  **Acceptance criteria:**
  - [x] A swapped B: first phrase A's figure in A's plain cell, second phrase A's figure's full moves in A's busy cell
        under A's kind and start, the chain A's; its variation differs from A's where B's stream says so; its landings
        its own; no `low`, no lift (§1.5, §5.1).
  - [x] Over 500 seeds the swap's share sits near 0.4 and an own-figure B's near 0.6; A keeps the headroom only when B
        is its own figure (a swapped tune's A may use the top).
  - [x] `tuneCells` is still five draws whatever B is.

  **Mutants:** trade the cells but keep B's own figure (the first-phrase criterion fails); redraw a swapped B for the
  high point (a `low` mark appears: fails); give A the headroom under a swap (the top criterion fails).

  **Verification:**
  - [x] `npx vitest run src/engine/tuneMaker.test.ts src/engine/songSingers.test.ts src/systems/tuneSweep.test.ts` passes.

  **Dependencies:** Task 25.

  **Files:** `src/constants/index.ts`, `src/engine/tuneMaker.ts`, `src/engine/tuneMaker.test.ts`, `src/engine/songSingers.test.ts`, `src/systems/tuneSweep.test.ts`

  **Estimated scope:** S

  **Done (2026-12-18), on `feature/pitch-walk`:** built with departures. `TUNE_B_SWAP_ODDS = 0.4` is added.
  `writeTune` takes the swap draw first on B's stream (`alea(`${stream}:B`)`), before A is written: under it A is
  written in the whole window (`writeIdea`'s `window` may be `'tune'`, the tune's window round A's own first note and
  kind, no headroom) and B is `writeBody` playing A's plan again (`BodyPlan`: the first note, kind, figure, shift and
  again start of A's kept try, read off `writeBody`'s new `plan` result), A's cells traded: the plain cell for the first
  phrase and the busy cell for the second, the only draws B's own variation, the tune's window, its own landings, then
  `swap: true` (`cells` and `kind` A's). Over the draw B is Task 25's own figure on the same stream, one draw on.
  `relanded` lands a swapped tune's A in the whole window. Departures: (1) **For Crawford (spec gap):** a swapped B's
  statement after the first may start a step off A's where the note-never-three-running turn applies (A's busy cell
  leaves a pair of level notes before the start that B's plain cell does not, or the other way); the moves in steps
  are A's exactly, and the test reads the starts except where that turn applies. (2) A swapped B is not redrawn for
  flatness either (the spec names no redraw; the draws are A's), so it never carries `flat` or `redraws`. (3)
  `songSingers.test.ts` (the outro test's A window is the headroom's only where B is its own figure) and
  `tuneSweep.test.ts` (the interim grid pin re-pinned: `core A` 7,317, `core B` 7,562, `peak A` 311, `step A` 506,
  `step B` 1,161, `window A` 1,177, `window B` 1,433; Task 27 rewrites both reads) are on the Files line. **For
  Checkpoint F:** `peak A` rises 70 to 311 because the interim `peak` reads a swapped B, which is not held over A; Task
  27's `peak` reads an own-figure B only. (4) The Task 6, 20 and 25 tests that read B as always its own figure now
  skip the swapped tunes (their own describe covers them). Mutants, each run and put back: the cells not traded (killed,
  2 tests), a swapped B marked `low` where under A (killed, 1), A given the headroom under a swap (killed, 3), `relanded`
  giving a swapped A the headroom (survived the seeds, which never land in the top two semitones; a hand-built fixture
  was added, then killed, 1). `npx vitest run` the four touched files (`tuneMaker`, `songSingers`, `tuneSweep`,
  `songForm`) 878 of 878; `npm run lint` 0 errors (the same 4 warnings); `npm run build:types` clean.

### Checkpoint F: The idea rewritten
- [x] `npm run build:types`, `npm run lint` clean; `npm test` green (the sweep's grid test holding the six by-construction checks at none). (Covered by Checkpoint G's full run, 2026-12-19, on `a41fd50e`; ticked at the archive.)
- [x] `npm run sketch:tunes` run once and read, not yet judged: how many `low`, how many `flat`, the spans' peak; written in Results so Task 27's checks are read against something. (Read 2026-12-18 on `54e02829`; see "Checkpoint F read" in Results.)
- [x] Reviewed with Crawford before Phase 8.

---

### Phase 8: The sweep, the runs, the sheet, the docs

- [x] **Task 27: the sweep's checks rewritten; the grid pinned to none**

  **Description:** `src/systems/tuneSweep.ts` (spec §1.9, "The checks"): the rows carry each idea's `cells`, `kind`,
  `swap`, `low` and `redraws`; `core` becomes `scale` (a written note none of its chord's step scale, or a first note
  or landing none of its core tones); `step` counts in steps on the chord's step scale: inside a statement a move is a
  step, or a skip followed by a step back, and the first move of every statement is a step against the idea's
  direction; between the first phrase's statements the start is the nearest scale note to the figure's first (a step
  lower each chord in a falling idea); into the second phrase the start is what the kind gives, its second chord a step
  further for moved; **`shape`** (new): every statement's moves in steps are the figure's cut to its cell, inverted under
  that kind, the last statement allowed one note off; a swapped B's halves are A's with the cells traded; `window`
  reads the one window (an own-figure A's top less the headroom); `peak` lists a tune whose forms sing B with an
  own-figure B's peak not over A's (a `low` idea), and an idea whose highest note sounds in more than one statement.
  `TUNE_CHECKS` is `slot, scale, grid, bars, window, step, shape, peak, landing, breath, alike`. The fixture tune is
  rewritten to the new rules (two cells, a kind, a swapped B), and the grid test pins `tuneChecks` over the 121 worlds
  to none (§5.4), each failure the run shows read and struck or listed for Gate W.

  **Proof:** RED test — `src/systems/tuneSweep.test.ts`: `TUNE_CHECKS` holds `shape` and `scale` and not `core`; today
  neither.

  **Acceptance criteria:**
  - [x] On fixtures, each check fails for its reason and nothing else: `scale` (a note off the scale; a landing off the
        core tones), `step` (a skip not paid back; a leap inside a statement; a statement's first move the direction's
        way), `shape` (steps not the figure's; an inverted statement not mirrored; a swapped B whose halves are not A's
        traded; a last statement two notes off), `window` (a note over an own-figure A's headroom; a note under B's
        bottom), `peak` (an own B not over A; a high point in two statements) (§5.1).
  - [x] The checks come in the new order; `tuneChecks` on the new fixture lists none.
  - [x] The grid: none over the 121 worlds (or each failure named in Results with its strike or its question). **Not
        none:** 2,200 faults in 393 of 1,219 tunes, all `step`, `shape` and `peak`; each named in Results, "Task 27", with
        its question for Gate W. The grid test pins those counts.

  **Mutants:** count `step` across the half close as a move (a statement start fails as a leap: the fixture's clean
  read fails); allow two notes off in `shape` (the two-off fixture passes: fails); read `window` from each idea's
  first note (the swapped-B fixture at A's bottom fails).

  **Verification:**
  - [x] `npx vitest run src/systems/tuneSweep.test.ts` passes, the grid test included (120 s budget as today).

  **Dependencies:** Task 26.

  **Files:** `src/systems/tuneSweep.ts`, `src/systems/tuneSweep.test.ts`

  **Estimated scope:** M (five checks and a fixture; one module)

  **Done (2026-12-18), on `feature/pitch-walk`:** built with departures; **the grid is not none** (see Results, "Task 27").
  `TUNE_CHECKS` is the eleven in the spec's order; the rows carry `cells`, `kind`, `swap`, `low` and `redraws` (`cell`,
  the busy cell, is kept for the report until Task 28). `scale`, `window` (one window round A's first note and direction,
  an own-figure A a headroom under the top), `step`, `shape` and `peak` are written as §1.9 words them; `slot`, `grid`,
  `bars`, `landing`, `breath` and `alike` (on the busy cell) are as they were. The fixture tune is rewritten (A moved up
  in `dotted` and `long-short-short`, B the swap; a second tune with `lilt` and an own-figure B in `walk`), with the
  fixtures' section chords the default ones, which hold every note. RED first (27 of the 30 new tests failed before the
  checks; 33 failed on the fixture alone). Readings the spec does not word, **for Crawford:** (1) an own-figure B's first
  note, a step over A's, is exempt from "a first note is a core tone"; (2) in an inverted idea's second phrase a
  statement's first move is a step *with* the direction (it is the figure mirrored), so `step` expects it so; (3) a start
  that would sound a note a third time running is read as the note it was before the step the maker takes (rule 5); (4) a
  statement's note count must be its cell's (the first phrase's last chord at most), and a swapped B's starts are A's give
  or take that step; (5) the last statement of a body passes a check if one note of it moved one step either way makes it
  clean, which is wider than "the variation" (it does not check which note or which way the variation went); (6) `peak`'s
  one-statement clause counts body statements only and reads a landing as no statement. Mutants, each run and put back:
  the start of a statement counted as a move from the note before (killed, several tests), two notes off allowed in `shape`
  (killed, 1 test and the grid pin), `window` read from each idea's own first note (killed, 1 test and the grid pin), the
  third-time exemption removed (killed, 1 test). The tune sweep's `scale`, `grid`, `window`, `bars`, `slot`, `landing`,
  `breath` and `alike` hold at none over all 1,219 tunes. `npx vitest run src/systems/tuneSweep.test.ts` 110 of 110;
  `npm run lint` 0 errors (the same 4 warnings); `npm run build:types` clean. The test file is not Prettier-clean, as it
  was not before.

- [x] **Task 28: the sweep's tallies and words**

  **Description:** `src/systems/tuneSweepReport.ts` and the rows' fields it reads (spec §1.9, "The words", "The
  tallies"): an idea's heading names its two cells, its kind and, for B, `own` or `swap` (`A · skip / walk · moved up
  +3`, `B · swap`), and `low` beside `flat`; the tallies gain the kinds drawn beside `TUNE_KIND_ODDS`, B own and swap
  beside `TUNE_B_SWAP_ODDS`, moves by kind (steps, repeats, skips; the heard leap into the second phrase by its size
  in steps and semitones), the shifts beside `TUNE_LEAP_ODDS`, the again starts beside `TUNE_AGAIN_SAME_ODDS`, the
  variations by kind beside `TUNE_VARY_ODDS`, the busy and plain cells drawn, the ideas by span and the tunes' spans,
  B's redraws and the `low` ideas beside the `flat`. The shift, the again start and the variation's kind are read off
  the notes (`stepsBetween` on the chord's scale), as `shape` reads them. `TuneTallies`' `cells` becomes `{ busy, plain }`.

  **Proof:** RED test — `src/systems/tuneSweep.test.ts`: `formatTuneSweep` on the fixture world prints `A · <busy> /
  <plain> · moved up +3`; today `A · <cell>`.

  **Acceptance criteria:**
  - [x] The headings as §1.9 words them, on an own B and a swapped B, a `low` and a `flat` (§1.9).
  - [x] Each tally on the fixture world: counts by kind, own/swap, moves, leaps, shifts, again starts, variations,
        cells, spans (ideas and tunes), redraws, `low`, `flat`; each odds line printed as the casting lines are
        (`kind n (p %, odds q %)`).
  - [x] The existing casting, fuller and `reserved`/`unsung` lines are unchanged.

  **Mutants:** read the shift from the first note after the half close instead of the figure's first (the heard leap
  and the shift swap: fails); count spans over B's landings only (fails); print `own` on a swapped B (fails).

  **Verification:**
  - [x] `npx vitest run src/systems/tuneSweep.test.ts` passes.

  **Dependencies:** Task 27.

  **Files:** `src/systems/tuneSweep.ts`, `src/systems/tuneSweepReport.ts`, `src/systems/tuneSweep.test.ts`

  **Estimated scope:** M

  **Done (2026-12-18), on `feature/pitch-walk`:** built as written. An idea's heading is `A · busy / plain · moved up +3`,
  `B · swap` alone, or `B · own · busy / plain · kind`, then `flat` and `low`; the tallies are the spec's, each odds line
  `kind n (p %, odds q %)`. `readIdea` (`tuneSweep.ts`) reads each idea's moves, heard leap, shift, again start and
  variation off the notes as `shape` does, and `mendedBy` is now shared with `allowingVariation`. The old `cell` field is
  struck (`cells` is `{ busy, plain }` in the rows and the tallies). RED first (25 of the new and updated tests failed
  before the code). Readings the spec does not word, **for Crawford:** (1) a swapped B draws no cells, kind, shift or
  again start, so those tallies leave it out; its variation is drawn, so that is counted; (2) the heading's shift is
  signed by the notes (`moved down -3`), the tally's is counted the way the idea goes; (3) the tune line
  (`family … · A dotted · B dotted`) is as it was, on the busy cells; (4) the variation kinds are `last`, `inner` (not
  the struck word) and `highest` (an `again` idea's), read as the first note one step from which the statement is clean,
  so `inner` against `last` is a close read, not exact, and a first note read so is no variation; (5) an `again` start
  where the same note and the core tone are one note cannot be read and is counted apart (`either`), and the shares are
  of `same` and `core` alone; (6) `B redraws` counts the tries of both the flat and the high-point redraw (the row
  cannot tell them apart); (7) a start the variation moved is read as it was. Mutants, each run and put back: the
  shift read from the note before the second phrase (killed, 2 tests), spans over B's landings only (killed, 2), `own`
  on a swapped B (killed, 2), the moved start not restored (killed, 1), a swapped B's draws counted (killed, 8), the
  falling idea's shift not negated (killed, 1, added at review). A smoke run of `npm run sketch:tunes` on 103 worlds
  (not Task 29's run) read: B own/swap 60.3/39.7 against 60/40, shifts 77.1/19.7 against 80/20, variations 50.4/49.6
  against 50/50, kinds 45.8 up / 17.4 down / 16.0 again / 20.8 inverted against 35/15/25/25 (for Task 29 and Gate W),
  145 of 266 again starts unreadable as `either`, `unsung` 0. `npx vitest run src/systems/tuneSweep.test.ts` 130 of
  130; `npm run lint` 0 errors (the same 4 warnings); `npm run build:types` clean. The test file is not Prettier-clean,
  as it was not before. task-reviewer twice: APPROVE, no must fix.

- [x] **Task 29: the runs after `walk`**

  **Description:** `npm run sketch:tunes` (spec §5.2): `## Checks` reads `None.` or each failure is read and struck or
  ruled; the kinds' and B's shares beside their odds; the spans' peak (an idea about an octave or less, a tune at or
  under nineteen); the moves tally (steps the large majority); the heard leaps and the shifts beside their odds;
  `unsung` none; `low` and `flat` counted; the cost table (a song's tunes written cold beside `songOf` cold, reported,
  no bar). `npm run sketch:chords` again (the reserved slots move with the tunes: its checks still none). The numbers
  into Results, and the three Gate W links checked as the harness prints them (Gate T's links, the sheet's table).

  **Proof:** Read — the two output files and the console tables, the numbers copied into Results with the commit they
  were read on. No test file.

  **Acceptance criteria:**
  - [x] Results holds every tally §5.2 names, the checks' line, the cost rows and the three links (§5.2, §1.10).
  - [x] A share far from its odds, a spans peak over twelve for an idea, or a `low` count that is not small is named
        for Gate W, not re-tuned.

  **Verification:**
  - [x] The two runs complete; `npm run build:types`, `npm run lint` clean (nothing changed).

  **Dependencies:** Task 28.

  **Files:** `docs/tasks/THE_PITCH_WALK.md` (Results)

  **Estimated scope:** XS

  **Done (2026-12-18), on `feature/pitch-walk`:** both runs read on `0a2619df`, a clean tree; numbers in Results, "Task 29".
  **`## Checks` is not `None.`:** 1,862 faults (`step` 1,266, `shape` 409, `peak` 187) in 338 of 1,035 tunes, the five
  classes of Task 27's paragraph, none struck or ruled here (a strike is his, at Gate W); the other eight checks list
  none. The chord sweep fails none (10,628 back slots reserved). Named for Gate W, not re-tuned: kinds up 45.8 % against
  35 % and `again` 16.0 % against 25 %; 400 of 2,070 ideas (19.3 %) spanning over twelve (tunes peak at 19, not over);
  `low` 55 of 624 own-figure Bs (8.8 %); 145 `again` starts read as `either`. B own/swap, shifts and variations sit on
  their odds; steps are 71.6 % of the moves; `unsung` 0, `flat` 1. The cost rows are reported (`songOf` 7.9 ms, the
  tunes' writing 67 % of it), and the three Gate W links match the sheet's table character for character.
  `npm run build:types` clean; `npm run lint` 0 errors (the same 4 warnings); no test file (a Read task). task-reviewer
  once: APPROVE, no must fix; its one wrong line (the `peak` split: 37 tune-level `low` lines and 150 several-statement
  lines, not 119) is reworded.

- [x] **Task 30: the tune sheet rewritten**

  **Description:** `docs/reference/TUNE_SHEET.md` (spec §1.9, "The sheet"): the words (the step scale, a step, a skip,
  a leap, a statement, the figure, the busy and plain cells, the kind, the swap, the variation, a reserved slot, the
  tune's window; the rung and the between note struck); "The numbers" to the new tune block; "How an idea is written"
  to §1.4's ten rules and §1.5's B; "Reading the sweep" to the new headings, checks and tallies, its Kryndara example
  from Task 29's run; "Today's run fails 155 checks" replaced by the new run's line; "Striking" rows for every new
  constant and rule, the between and climb rows struck; Gate W's links table (the sheet's Gate T table, re-read). Every
  name and number against the shipped code and Task 29's output.

  **Proof:** Read — human review against the code and the run. No test file.

  **Acceptance criteria:**
  - [x] No struck word, constant or rule remains; every constant in "The numbers" exists with the value shown; the
        sweep example is a real block from the run (§1.9).

  **Verification:**
  - [x] Manual review; `npm run build:types`, `npm run lint` clean (docs only).

  **Dependencies:** Task 29.

  **Files:** `docs/reference/TUNE_SHEET.md`

  **Estimated scope:** S (docs only; most of one page)

  **Done (2026-12-19), on `feature/pitch-walk`:** `docs/reference/TUNE_SHEET.md` rewritten against the shipped code and
  Task 29's run (`0a2619df`). The words (step scale, step, repeat, skip, leap, statement, figure, busy and plain cells,
  direction, kind, shift, variation, swap, reserved slot, the tune's window), the cells table with a Notes column, the
  numbers (the tune block as `constants/index.ts` holds it), the ten rules of §1.4 with B's own figure and the swap
  (§1.5), what a chord must play of the tune (§1.6), the reading (§1.7), the counter-melody's rules 2 to 5 without the
  between clauses, the sweep's headings, eleven checks and tallies, a Kryndara block copied verbatim from
  `tune-sweep.md` lines 73 to 117, "Today's run" (1,862 faults, the five classes, not struck or ruled: Gate W's), the
  Striking rows for every new constant and rule, and Gate W's links (character for character as Task 29 read them) with
  the listen's verse links (Kryndara `section:5`, Vessport Null `section:3`, Halcyon Drift `section:5`, from the sweep's
  section lines). No struck word remains (a case-insensitive grep finds no rung, climb, between note, `TUNE_BETWEEN_*`,
  `TUNE_SPAN_MAX`, `TUNE_B_LIFT_RUNGS`, `stepRungs`, `nearestCore` or `rungsBetween`). The counter-melody's "0.4 % of
  3,600 probed passes" figure is dropped, not re-measured. `npm run build:types` clean; `npm run lint` 0 errors (the
  same 4 warnings); no test file (a Read task). task-reviewer once: APPROVE, no must fix; its one fix (a line over the
  file's wrap) is rewrapped, so it was not run a second time. Its other nit, `constants/index.ts`'s comments still
  cite the old rule numbers (4, 8, 9 for 6, 9, 10), is code and left for a later task.

- [x] **Task 31: MELODY_SYSTEM.md, HARMONY_SYSTEM.md, roadmap 104, plan.md**

  **Description:** `docs/MELODY_SYSTEM.md`, "The tune (roadmap 103)": "An idea" (two cells, the step scale, the kind,
  the figure and the second half, the variation, the window), the B paragraph (own figure or the swap, the high point
  by redraw), "Read on a section's chords" (a degree note, every note held by the reserve, no between note),
  "Developed" (the strikes alone); a line naming roadmap 104. Also the lines Task 16 left behind: `MELODY_SYSTEM.md`'s
  "a place in the four" and "rungs" lines (about 703 to 713 and the test list near 1111) and the `tuneMaker.ts` row in
  `SONG_SYSTEM.md`'s file table (about 73), which name `stepRungs`, `nearestCore` and `rungsBetween`. `docs/HARMONY_SYSTEM.md`, "A tune's note and its slot":
  degrees, the reserved slot, no between note. `docs/todo/roadmap.md` 104: the status (both slices built; Gate W
  pending). `docs/todo/plan.md` Stage 7: the line's status. Every name spot-checked against the shipped source.

  **Proof:** Read — human review against the code. No test file.

  **Acceptance criteria:**
  - [x] Every named API and number matches the shipped source; no between note, rung, climb, `TUNE_SPAN_MAX` or
        `TUNE_B_LIFT_RUNGS` remains in the two system docs' tune parts (§1.8).

  **Verification:**
  - [x] Manual review; `npm run build:types`, `npm run lint` clean (docs only).

  **Dependencies:** Tasks 29, 30.

  **Files:** `docs/MELODY_SYSTEM.md`, `docs/HARMONY_SYSTEM.md`, `docs/SONG_SYSTEM.md` (the file-table row, the sweep's
  paragraph and the tune's numbers), `docs/specs/THE_PITCH_WALK.md` (§4's `Idea.redraws`, §5.1's `tuneTables.test.ts`
  line: Open Questions 4 and 6), `docs/todo/roadmap.md`, `docs/todo/plan.md`

  **Estimated scope:** S (docs only)

  **Done (2026-12-19), on `feature/pitch-walk`:** `MELODY_SYSTEM.md`'s tune part rewritten to the step scale: "An idea"
  (two cells, the step scale and degrees, the ten rules, the kind, the window, the figure and the second half, the
  variation, B's own figure by redraw or the swap, five draws a tune, `tuneNeeds`), the reader (a degree note, every
  note held by the reserve), the octave shift on the one window, "Developed" (the calm ties and the strikes alone),
  the counter-melody's rules 2 to 4 without the between and rung words, the constants list and the test list; a line
  naming roadmap 104. `HARMONY_SYSTEM.md`: the back slots' sus paragraph, `chordOf`'s `reserve?`, "A tune's note and
  its slot" (degrees, the reserved slot, no between note). `SONG_SYSTEM.md`: the `tuneMaker.ts` row, the sweep's checks
  and tallies, the tune's numbers from Task 29's run, the constants row. The spec's §4 (`Idea.redraws`) and §5.1
  (`tuneTables.test.ts` not unchanged) corrected as Open Questions 4 and 6 booked. Roadmap 104's status and plan.md
  Stage 7's line: slice 1 merged (#706), slice 2 built, Gate W pending. A case-insensitive grep of the three system docs
  finds no between note, rung, climb, `TUNE_SPAN_MAX`, `TUNE_B_LIFT_RUNGS`, `stepRungs`, `nearestCore` or
  `rungsBetween` in a tune context (the chair ladder's rungs, the attack rail's climb and the song map's climb are other
  things and stay). `npm run build:types` clean; `npm run lint` 0 errors (the same 4 warnings); no test file (a Read
  task). task-reviewer twice: the first, CHANGES NEEDED (the two spec corrections not made, `SONG_SYSTEM.md` not on the
  Files line, the low count left out, a `(his)` marker ambiguous, two long lines), all acted on; the second, APPROVE,
  no must fix.

### Checkpoint G: Gate W (stop)
- [x] `npm run build:types`, `npm run lint`, `npm test`, `npm run build` all clean. (2026-12-19, on `a41fd50e`: types and build clean, lint 0 errors and the same 4 warnings; `npm test` first read 17,254 of 17,256 with one failure, `sessionDiff.test.ts`'s 121-world test timing out at 5,000 ms under the full run's load (about 2.9 s alone against `main`'s 2.5 s: the branch's tune writing in `songOf` costs about 15 % on that test); his word 2026-12-20, that test's limit is now 15 s, and the full run reads 17,255 passed, 1 skipped, 397 of 397 files, with only the known `onTaskUpdate` error. Both sweeps rerun, the same numbers as Task 29.)
- [x] All automated acceptance criteria across Tasks 14 to 28 met; the sweep's `## Checks` `None.` or every line ruled; Results holds Task 29's numbers. (`## Checks` lists 1,862 faults, every class ruled by him 2026-12-20, none struck; Results, "Gate W".)
- [x] Docs reflect the shipped API, every name spot-checked.
- [x] **His: the listen** (spec §1.10; done 2026-12-19, his word: happy with it): the three presets, each under `pin=sing:<n>` on the harness's links and without a pin, a chorus and a verse each. What to hear: a line that goes somewhere and comes back, the same each time its section comes round, the figure heard again, moved or mirrored, before the landing. Pass is his word; a strike is a row of the sheet's table (a number, a cell, a rule with its test RED first), then the sweep and the listen again.
- [x] **His:** the review, the PR, the merge. Roadmap 104 to the archive after, by the conventions; not here.

## Risks and Mitigations

| Risk | Impact | Mitigation |
|---|---|---|
| The switch (Task 10) moves every sung section's back slots, and four grid tests re-voice or bound them | High | Tasks 8 and 9 teach the chord sweep first; Task 10 names the three `songForm.test.ts` re-aims and the new worlds test; Checkpoint B runs the full suite |
| A cycle that settled may stop settling with reserved slots fixed in every round, or the reverse; `plain / firsts < 0.03` (line 701) may move | Medium | Read at Task 10 and written in Results; a bound is never re-tuned to pass; a move past it is put to him at Checkpoint C |
| `tuneNeeds` counting a between note is transitional code that Task 17 deletes | Low | It is one branch of one function, named in Open Question 3; its test goes with it |
| "Every between note filled" is not provable at 100 %: a sus chord's scale can have none between | Low | Task 12 reads the share (100.0 %, true by construction since the switch: a place with no step note is not marked); the sus case is read in Results (review 2026-12-18): 211 of 695 eligible places on a sus held through, none on any other chord; no test asserts 100 % |
| `songOf` now writes every song's three tunes at build time (the alike check builds each slot's song under Classic) | Medium | Reported by the harness's cost table at Tasks 12 and 29, no bar (spec §1.10); the tune maker is microseconds a song today |
| The degree change (Task 16) touches five files; a slip in a fixture's degree reads as a wrong pitch | Medium | Parity is the whole existing suite unmodified in rule plus the sweep's page diff empty; `heightOf` has its own test on a borrowed scale |
| The sweep's grid test pins today's counts; every Phase 7 task moves them | High | Task 17 (or 20) re-aims it to the six by-construction checks; Task 27 pins none; between, the four are read by the run (Open Question 1) |
| The figure inside the window less the chain's reach leaves a rising idea little room (15 ahead − a shift of up to ~7 semitones − a step − the headroom), so figures may come out flat and the flat redraw loop busy | Medium | Task 23's no-turn count and Task 25's `redraws` field; Checkpoint F reads `flat`, `low` and the spans before the checks are written; a strike is a sheet row at Gate W |
| An own-figure B must out-peak A inside nineteen semitones with two of headroom; `low` may be common | Medium | Task 29's `low` count beside `flat`; the `peak` check lists each; the number is his to strike (`TUNE_A_HEADROOM`, `TUNE_WINDOW.ahead`) |
| The chord grammar's keep order or the forms or cells' rows get touched to make a rule fit | High | Spec §3's "ask first"; no task here changes `TUNE_CELLS`, `TUNE_FORMS`, `backSlots`' groups or `BACK_KEPT_ODDS` |
| Tests that mock `songSingers.ts` or `songWalks.ts` with a fixed method list break when `songForm.ts` calls `tunesFor` and `sectionNeeds` | Medium | Task 10's verification greps for the mocks and runs those files before the commit (the memory's blast-radius rule) |
| Melody Logic's sentence lists a chord's inputs; the reserve adds one | High | Not written around: his sentence in CLAUDE.md before Checkpoint C's merge; every task keeps a chord worked out when the song is, never written by hand, saved or linked |

## Open Questions

The spec's ten (§7.2) are all ruled; none is carried as open. What follows is what the plan filled in, each Claude's,
for him to strike.

1. **The sweep's pinned grid count.** `tuneSweep.test.ts` line 622 expects `{ 'step B': 88, 'window B': 87 }`. From the
   first tune-moving commit (Task 17) to Task 27 it holds the six by-construction checks (`slot`, `grid`, `bars`,
   `landing`, `breath`, `alike`) at none and does not count the rest; Task 27 pins every check at none. **Resolved**
   (Architecture Decisions).
2. **`BuiltChord.reserved`.** The chord carries the slots laid from the reserve, so the chord sweep, the tune sweep and
   the grid tests read it without writing the tunes again; plain JSON, never stored. **Resolved**; the spec's §1.6 and
   §2 gain the field (done at the review of 2026-12-18; Task 13's Files line had left the spec out).
3. **A between note's need.** With today's maker in place, `tuneNeeds` counts for a between note the step-scale note
   strictly between its neighbours nearest the middle (a tie to the one nearer the note after), the note the reader
   picks, so the reserve slice's between tally can read about every note filled. Struck with the between note in Task
   17. **Resolved** for the between tally (100.0 % filled, Task 12). The sus case is read (Results, review 2026-12-18) and, at the switch, ruled: a place with no step note is not marked and the note is held through (spec §1.6).
4. **`tuneTables.test.ts` is not unchanged.** Spec §5.1 says it is; it reads `TUNE_MOVE_ODDS.climb` and
   `TUNE_WINDOW.under`/`.over`. Its rows move with the constants at Tasks 20 and 23; nothing of the cells' and forms'
   tests moves. **Resolved**; the spec's line corrected at Task 31.
5. **The rung functions become the step functions on the core list.** `counterOf` keeps its core ladder through
   `stepDegrees(coreTones(...), …)`; `stepRungs`, `nearestCore` and `rungsBetween` go at Task 16, as §1.8 asks, without
   moving the counter-melody's rule. **Resolved**.
6. **`Idea.redraws`.** The tally of B's redraws (§1.9) needs the count the idea does not carry; the field is a number,
   absent where no redraw was taken. **Resolved**; §4's `Idea` gains it at Task 31.
7. **The second cell's draw.** "Two of the same count: the second is drawn again" is taken as one draw over the cells
   of another count, so a tune is always five draws; and A's second draw also avoids `taken`, so A's busy cell is never
   a taken cell whichever of its two is busier. **Resolved** (Architecture Decisions, "The cells' draws"); if he wants a
   redraw instead, Task 22's one line and its draw-count test change.
8. **The keep-ratio test counts unreserved slots.** `songForm.test.ts` lines 704 to 726 bound `held / could` at
   `BACK_KEPT_ODDS` or over; with reserved slots out of the keep, the ratio is read on the slots the keep could move.
   **Resolved** at Task 10; the number as read is written in Results.
9. **Where `tunesFor` lives.** `songSingers.ts`, beside `songTunes` (the spec allowed either file). **Resolved**
   (Architecture Decisions).
10. **A's headroom under a swapped B.** Read as: an A whose B is its own figure keeps `TUNE_A_HEADROOM`; a swapped
    tune's A may use the top, since a swapped B holds no high point. B's swap draw is therefore taken before A is
    written. **Resolved** (Architecture Decisions, "Where the kind's draws fall"); if he wants the headroom always,
    Task 26 drops one branch.

## Results

Filled in as the build goes: each checkpoint's numbers (Tasks 10, 12, Checkpoint F, 29), the never-settling share and
the keep ratio as read, every strike with its reason, and an "As shipped" line wherever the build moved from this plan.

**Task 12 (read on `812d8a28`, a clean tree, 2026-12-18; both runs exit 0; numbers from the console and `scripts/sketch/out/`):**
- **Tune sweep** (`npm run sketch:tunes`): 103 worlds, 458 songs, 1035 tunes, 2070 ideas.
  - Between: 4248 marked notes in the ideas; 11389 of 11389 marked notes in the sung sections filled (100.0 %). The
    sus case (Open Question 3) is not split out in this run's output; read separately in "Review 2026-12-18" below.
  - `slot` check: no failures listed under `## Checks`.
  - Reserved, by chord (0: 6943, 1: 3537, 2: 543, 3: 12). Back slots in sung sections: 4659 of 33105 reserved (14.1 %).
    Chords with two reserved rubs: 285. Second colours at one colour: 843.
  - Unsung written notes: 0. Flat ideas kept: 0.
  - Checks failed: 155 (window 79, step 76). Every one is on a B tune; none on an A tune. These are the old `step` and
    `window` checks that Tasks 17 to 27 rewrite, not the `slot` check. Not struck here: recorded here for Crawford's decision at Checkpoint C.
  - **Baseline (read after the run, 2026-12-18):** the tune sweep on `fcd6820d`, the commit before the switch (Task 10's parent), gives the same 155 (window 79, step 76), all on B tunes, none on A. The switch and `reserve` add none of them; the B-tune failures come from the tune rules as they stood before Task 10.
- **Chord sweep** (`npm run sketch:chords`): 103 worlds, 458 songs; 0 checks failed (`## Checks`: "None failed.").
  - Back slots: 40377, of which 4659 reserved. Of the 24540 unreserved back slots whose note before the chord has,
    14847 play it again (60.5 %).
  - Passing tones: 11248 in 9989 of 13459 chords (74.2 %).
- **Cost** (reported, no bar; spec §1.10, §5.3; the two runs in the console, run 1 then run 2):
  - Today `songOf`, a world's opener and setlist: mean 3.65 ms, p99 6.53 ms (run 2: 3.46 ms, p99 6.04 ms). This file
    holds no run from before `reserve` here; the row's movement is read in "Review 2026-12-18" below. `songOf` now carries the writing.
  - `songTunes`, as the harness read it on `812d8a28`: mean 7.1 µs a song, p99 242 µs, "0.9 % of a world's songs' time".
    **Not the tunes' cost:** `songOf` writes the tunes into the memo `songTunes` reads, so that row timed a memo hit.
    Read again below ("Review follow-up") with the harness timing `tunesFor`.
  - A measure's read of the sung bars (Kryndara's opener under `sing:1`): mean 29 µs over every measure.
  - `entriesForStep` with the sung bars: 12.5 µs a step; without: 15.1 µs. The difference (−2.6 µs) is inside the
    run's own noise (3.7 µs round to round). Not over the noise.
- **Gates:** `npm run build:types` exit 0. `npm run lint` exit 0: 0 errors, the same 4 warnings in `Scenery.tsx` and
  `gemShape.tsx` as at Checkpoint B.

**Review 2026-12-18 (Tasks 1 to 13 read against the code; what it found and what was done):**
- **The sus case, read** (a one-off count over the 121 grid worlds' tunes, A and B, not kept in the repo). Between places
  on a sus chord: 264 marked, 220 left unmarked by the draw with a step note between, 211 left unmarked because the sus
  scale has no note between the two (30 % of the 695 eligible places on a sus). On every other chord: 0 for want of a
  step note (4,767 marked, 3,145 left by the draw). So the syncopation ruling of the switch (spec §1.6) bites on sus
  chords only, and the between tally's 100 % holds by construction.
- **The cost baseline** (`npm run sketch:tunes`, same session, the "today: songOf, a world's opener and setlist" row, 121
  worlds a round): on `fcd6820d`, before the switch, mean 1.38 ms and 1.37 ms (two runs); on this branch, mean 3.39 ms and
  3.24 ms. So `songOf` now costs about 1.9 ms more a world (a song's three tunes written cold were 337 and 329 µs a song
  before, and are read from the memo after, 7 µs). Reported, no bar (spec §1.10); the 5,000-key setlist test (about 20 s
  alone) carries the same cost.
- **The pin mutant** of Task 10 (the tunes written from the walk before the pin is laid) was run and killed.
- **The reflow reverted.** `harmonySystem.ts`, `songWalks.ts`, `songSingers.ts` and `tuneMaker.ts` had been reformatted
  whole by Prettier (about 210 lines of no change in the PR); rebuilt from `main` plus the change alone, each checked
  identical to the branch's version once both are run through Prettier. The test files and `songForm.ts` were left: a
  re-merge made their diff larger, not smaller.
- **Docs.** The spec gains `BuiltChord.reserved` (§1.6 and §2). `HARMONY_SYSTEM.md` gains the pick-never-rubs-a-reserve
  ruling, who has a reserve, and the sus syncopation; the sheet's "own draw pair" wording is corrected and its pick rule
  added. The plan's status line is brought up to date.
- **Review follow-up (Tasks 11 to 13, 2026-12-18):**
  - **The tunes' cold cost, read properly.** The harness now times `tunesFor` (unmemoised) after `songOf`, not
    `songTunes`. Two runs: a song's three tunes written cold, mean 365 µs and 360 µs (p99 1.43 ms, 1.35 ms); a world's
    songs' tunes, mean 1.65 ms and 1.63 ms against `songOf`'s 3.56 ms and 3.50 ms, so the writing is 46 % of `songOf`
    and is the whole of its rise from about 1.4 ms (`fcd6820d`). Reported, no bar (spec §1.10). The tune sweep's 155
    failed checks (window 79, step 76) are the same on this run.
  - **`twoRubs`'s threshold** had no test: `>= 2` read as `>= 1` passed. A test of a chord with one reserved rub (count
    0) kills it.
  - **One half-step test.** `chordSweepChecks.ts`'s own `rubsOn` is gone; it reads `rubsAgainst`, as the tune sweep
    does (Task 11's Done line said it was left; it is not).
  - **The 5,000-key setlist test's limit** is 60 s (19 s alone; the cost above is why it grew). A decision of his if he
    would rather cut the keys.
  - **The passing tally's rise** (63.7 % to 74.2 %) is worded as mostly the reserve, not measured; HARMONY_SYSTEM.md says
    so.
- **Checkpoint C read (2026-12-18, on `747eba95` plus the CLAUDE.md edit).** Both sweeps rerun: every count in Task 12's
  Results is the same (155 failed checks, window 79 and step 76, all on B tunes; 4,659 reserved of 33,105 and of 40,377;
  reserved by chord 6,943 / 3,537 / 543 / 12; 285 two-rub chords; 843 second colours; 11,389 of 11,389 between notes
  filled; 14,847 of 24,540 kept or picked again, 60.5 %; passing tones 11,248 in 9,989 of 13,459 chords, 74.2 %); the
  chord sweep fails none. Only the timing rows move between runs (`songOf` 3.2 ms, the tunes' writing 46 % of it).
  The full suite: 17,131 of 17,132 pass, none fail, one skipped; the run still exits 1 (see below). HARMONY_SYSTEM.md's
  back-slots text and the sheet's back-slots lines were read against `voiceChord`, `reservedOf`, `backSlots`,
  `tuneNeeds` and `sectionNeeds`: the laying order, the draw pairs, the rub rules, who has a reserve and the sweep's
  line all match. The Melody Logic sentence in CLAUDE.md now lists the tune's needs among a chord's inputs.
- **Left as it was** (not for Claude to close): the "Reviewed with Crawford" ticks, the `onTaskUpdate` error of
  Checkpoint B's run 1, and the 5,000-key test's 30 s limit under full-suite load.

**Checkpoint F read (read on `54e02829`, a clean tree, 2026-12-18; read, not judged; Task 27's checks are read against these):**
- **Gates.** `npm run build:types` exit 0. `npm run lint` exit 0: 0 errors, the same 4 warnings. `npm test`: 17,211
  pass, 1 skipped, **3 fail, all timeouts under full-suite load, none an assertion**: the 5,000-key setlist test
  (60 s limit; about 19 s alone), "always ends the opener on its plain outro" (30 s) and `sessionDiff.test.ts`'s
  121-grid-world test (5 s), with two `onTaskUpdate` errors (the run exits 1). `songForm.test.ts` and `sessionDiff.test.ts`
  rerun alone: 781 of 781 pass in 88 s. The sweep's grid test passed (the six by-construction checks at none).
- **Tune sweep** (`npm run sketch:tunes`, run twice, one per environment; the tallies are the same in both):
  103 worlds, 458 songs, 1,035 tunes, 2,070 ideas.
  - **`flat`: 1 idea kept flat** (the tally line "Flat ideas kept: 1"), a B. It is also marked `low`, so it is one of the
    56 that spent all twenty redraws, not a separate one.
  - **`low`: 55 ideas, all B**, none A (A has no high point to get over). That is 55 of 1,035 B ideas (5.3 %).
  - **Redraws** (`idea.redraws`; a count the sweep's rows do not carry, read in a one-off over the same 103 worlds,
    not kept in the repo): A 57 ideas redrew (62 tries in all); B 323 redrew (2,041 tries; 31.2 % of the 1,035 B
    ideas). By tries: 1: 168, 2: 45, 3: 28, 4: 23, 5: 13, 6: 9, 7: 7, 8: 6, 9: 4, 10: 4, 11: 2, 12: 1, 13: 3, 14: 2,
    15: 2, 17: 2, 18: 3, 19: 2, 20 (the cap, kept): 56. The cap's 56 are the 55 `low` and the 1 `flat`.
  - **Spans in semitones** (every idea, its notes and both landings): from 3 to 19; the most common 12 (389), 10 (345),
    7 (243), 9 (224), 14 (186), 5 (156), 8 (134), 11 (130). Over twelve: 400 of 2,070 (13: 82, 14: 186, 15: 76,
    16: 22, 17: 33, 19: 1). The widest is one idea at 19; under five, ten (3: 4, 4: 6).
  - **Checks failed: 16,524** (`core` 12,691, `window` 2,145, `step` 1,415, `peak` 273). These are the four interim
    checks Tasks 17 to 27 rewrite (Open Question 1); the by-construction six list none. Not comparable with Task 12's
    155, which read only the B tunes before Task 17. **`peak` 273 is not a count of tunes whose B is under A:** the
    interim `peak` reads a swapped B, which is not held over A (Task 26's note); Task 27's `peak` reads an own-figure B
    only, and that is the number to read against the 55 `low`.
  - Families: sentence 255, answer 251, middle 256, halves 273. Cells for A: skip 235, push 223, dotted 130, lilt 115,
    run-up 111, turn 111, walk 110; for B: skip 233, push 208, lilt 126, walk 125, dotted 117, turn 114, run-up 112.
  - Notes a chord: 1: 2,070, 2: 105, 3: 3,150, 4: 3,142, 5: 1,014, 6: 631. Unsung written notes: 0.
  - Reserved slots by chord (0: 3,394, 1: 4,965, 2: 2,365, 3: 311); 10,628 of 33,105 back slots in sung sections
    (32.1 %); chords with two reserved rubs 1,465; second colours at one colour 1,923.
  - Castings drawn: one 135, two 162, three 161. Added parts drawn: none 150, harmony 202, counter 106. Fuller passes:
    573 of 901 choruses have one (63.6 %).
- **Cost** (reported, no bar; spec §1.10): `songOf`, a world's opener and setlist: mean 7.9 ms and 8.0 ms, p99 15.4 ms
  and 16.1 ms (Task 12's read, 3.2 to 3.6 ms, was before the idea rewrite); the tunes' writing 5.3 ms a world, 67.3 %
  and 65.9 % of `songOf`; a song's three tunes cold, mean 1.18 ms and 1.17 ms, p99 4.8 ms and 4.9 ms (most 7.8 ms).
  A measure's read of the sung bars, mean 33 to 35 µs; `entriesForStep` with the sung bars, no more than without
  (inside the run's noise). The idea's redraw loop (a third of B ideas redraw, 56 spend all twenty tries) is the rise.
- **Not judged here:** whether 55 `low` and 1 `flat` are few enough; `TUNE_A_HEADROOM` and `TUNE_WINDOW.ahead` are his
  to strike at Gate W (risk table), and the numbers above are what he reads.

**Task 27 (the checks as written; read 2026-12-18, on the uncommitted tree before the commit):** the grid is **not none**.
Over the 121 grid worlds (1,219 tunes) `slot`, `scale`, `grid`, `bars`, `window`, `landing`, `breath` and `alike` list
none. `step`, `shape` and `peak` list 2,200 faults in 393 tunes (32 %): `peak A` 82, `peak B` 140, `shape A` 10,
`shape B` 479, `step A` 181, `step B` 1,308. Of the 489 `shape` faults 488 are "moves differ from the figure's" and one
is the swapped-B start rule; the note-count rule lists none. None is a reading the checks make that the maker does not
promise, as far as the dumps read (the one place the checks gave way, a third note running, is exempt, reading 3 in the
Done line). Each class, with its question for Gate W (not struck here: they are the maker's rules and the spec's, and
Task 27's Files are the sweep's):
- **An own-figure B whose kind runs the other way from A's** (down under an up window, or up under a down one): 245 own
  Bs cross A's direction, 206 of those tunes fail. B is drawn "inside the window less its chain's reach" for its own
  kind, but the window is A's, `behind` is only 4 semitones, and a falling B needs five steps under its first note
  (`figureWindow`'s `moved`). The forced first move is turned, then the figure is walked back inside: leaps of three
  steps, a skip not paid back, a first move of two, the copies on the other chords not the figure. *Question:* does B's
  kind take A's direction (B moved up or down only the way A goes), or does the window give B room on its own side (B's
  own window, or `behind` wider)? Either changes spec §1.4 rule 4 or §1.5.
- **A figure in `again` is drawn with a step less room at the bottom** (`figureWindow`'s `bottom + 1` step for `again`),
  so its forced first move down is turned up in most `again` ideas: 96 of 250 tunes with an `again` A fail, 155 `step A`
  first moves and their copies, and the swapped Bs that play them. The variation then lifts a note of a statement that
  went up first (a skip of two and two back). *Question:* take the narrowing off the bottom for `again` (the chain
  reaches upward only), or give A's first note more room under it? Task 23's code, spec §1.4 rule 5.
- **An idea's highest note sounds in more than one statement** where the second half does not rise (`again`,
  `inverted`): the first phrase's statements are each the figure, so its top sounds once a chord. 136 tunes fail
  `peak` alone; `peak A` 82 and `peak B` 140 (the cases read were `again` and `inverted`, a few `up`). §1.4 says a falling idea's chain falls
  so its top sounds once, and says the same of `again` through the variation, which can hold only where the plain cell
  reaches the figure's top. *Question:* is the rule "once" meant for the idea as a whole (then `again` and `inverted` need
  a lift or a one-statement first phrase) or only of the second half over the first? The check reads it whole.
- **A copy turned by a window on a chord whose scale differs** (a sus, a borrowed chord): `shape A` 10 and a few `step`
  faults. §1.4 draws the figure inside the window so no statement turns, "measured on the first chord's step scale"; a
  chord with a scale that lacks the note under the start turns anyway. *Question:* strike (accept one turn on a
  borrowed or sus chord, read by `shape`) or draw the figure inside the window on every chord's scale?
- **A `low` own B** (the maker keeps a low B with its peak not over A's, by design): about 55 of 1,035 Bs in the 103-world
  run, which probably sit inside the 140 `peak B` faults when the forms sing B; they are a class of their own, not a
  fifth reading. *Question:* is a `low` B exempt from "not over A", or must the sweep count it apart from the rest?
Leniency stated: a body's last statement passes `step` and `shape` if one note of it moved one step either way makes it
clean, its first note included, so a bad start or a leap on the last chord can pass as "the variation" where one shifted
note repairs it; a check of which note and which way would be tighter (Gate W, if he wants it). Task 29 reads these
counts again after any strike.

**Task 29 (the runs after `walk`; read on `0a2619df`, a clean tree, 2026-12-18; `npm run sketch:tunes` and `npm run sketch:chords`
both exit 0, each run in both environments, node and jsdom, the tallies the same in both; numbers from the console and
`scripts/sketch/out/`; nothing struck or re-tuned here):**
- **Tune sweep:** 103 worlds, 458 songs, 1,035 tunes, 2,070 ideas.
  - **`## Checks` is not `None.`: 1,862 faults** (`step` 1,266, `shape` 409, `peak` 187), the same three classes as
    Task 27's grid read (there: 2,200 in 393 of 1,219 tunes over the 121 grid worlds; here 338 of 1,035 tunes, 32.7 %, in
    every one of the 103 worlds). The other eight (`slot`, `scale`, `grid`, `bars`, `window`, `landing`, `breath`,
    `alike`) list none. By idea: A 238 (`step` 162, `shape` 8, `peak` 68), B 1,624 (`step` 1,104, `shape` 401, `peak`
    119). `step`: a first move of two or three steps and not a step against the direction 766 (578 up, 188 down); a skip
    not paid back 197; a move of three steps inside a statement 181; a start two or three steps from the figure's first
    note, not the shift or a step further than the chord before, 122. `shape`: moves not the figure's 409 (a statement
    moving the other way from the figure 298, the same way or not at all by the wrong size 111). `peak`: a highest note in two statements 121, three 18,
    four 10, five 1. These are the five classes of Task 27's "Task 27" paragraph above and are **not struck here; each is
    Gate W's question there** (B's kind against A's window; `again`'s room at the bottom; the highest note in more than
    one statement under `again` and `inverted`; a copy turned on a sus or borrowed chord; whether a `low` B is exempt
    from `peak`). Task 29 changes none of them.
  - **Kinds drawn** (each idea's `kind` as the maker kept it, not read off the notes; every A and every own-figure B, a
    swapped B draws none; beside `TUNE_KIND_ODDS`): up 760 (45.8 %, odds 35 %), down 288 (17.4 %, odds 15 %), again 266
    (16.0 %, odds 25 %), inverted 345 (20.8 %, odds 25 %). **Far from the odds, for Gate W, not re-tuned:** up is 10.8
    points over and `again` 9.0 under. Task 28's smoke run on 103 worlds read the same shape (45.8 / 17.4 / 16.0 /
    20.8). **Where the skew sits** (counted from the headings of `tune-sweep.md`, review of Tasks 27 to 31): A, 1,035
    ideas, up 419 (40.5 %), down 158 (15.3 %), again 217 (21.0 %), inverted 241 (23.3 %); own-figure B, 624 ideas, up 341
    (54.6 %), down 130 (20.8 %), again 49 (7.9 %), inverted 104 (16.7 %). Most of it is in the own-figure Bs, and A is
    itself a little over on up and under on again. A likely cause, **not checked**: an own-figure B is drawn again up to
    `TUNE_REDRAWS_MAX` times until its peak is over A's (323 of 624 redrew), which keeps the kinds that rise and drops
    `again`; whether A's smaller skew has a cause is not known. The kinds are not read off the notes, so the turned
    first move of Task 27's second class does not move them.
  - **B drawn** (beside `TUNE_B_SWAP_ODDS`): own 624 (60.3 %, odds 60 %), swap 411 (39.7 %, odds 40 %). On the odds.
  - **Moves inside statements:** steps 16,492 (71.6 %), repeats 1,773 (7.7 %), skips 4,323 (18.8 %), wider 454 (2.0 %).
    Steps are the large majority; the skips are over a sixth.
  - **Heard leaps into the second phrase, in steps** (a count, the tally prints no odds line for it): 0: 229, 1: 428, 2:
    447, 3: 342, 4: 322, 5: 193, 6: 84, 7: 19, 8: 6. In semitones: 0: 209, 1: 136, 2: 312, 3: 242, 4: 193, 5: 273, 6:
    111, 7: 279, 8: 90, 9: 100, 10: 75, 11: 19, 12: 25, 13: 2, 14: 4.
  - **Shifts of moved ideas** (beside `TUNE_LEAP_ODDS`): 3 steps 808 (77.1 %, odds 80 %), 4 steps 206 (19.7 %, odds 20 %),
    other 34. Near the odds; what the 34 others are (a shift the window or a third note running turned, or a read the tally cannot place) is not read here.
  - **Again starts** (beside `TUNE_AGAIN_SAME_ODDS`): same 49 (42.6 %, odds 50 %), core 66 (57.4 %, odds 50 %); 145
    unreadable as the same note and the core tone are one note (`either`), 6 other. The shares are of 115 readable
    starts only, so 7.4 points from the odds on a small count is not read as a miss.
  - **Variations** (beside `TUNE_VARY_ODDS`): last 779 (50.4 %), inner 767 (49.6 %), odds 50 / 50; under `again` the
    highest note moved up 303.
  - **Cells drawn.** Busy: skip 379, push 339, dotted 198, lilt 195, walk 188, turn 183, run-up 177. Plain:
    long-short-short 427, short-short-long 395, dotted-long 381, turn 102, dotted 98, walk 85, lilt 78, run-up 75, push 18.
  - **Spans in semitones.** Ideas: from 3 to 19; 3: 4, 4: 6, 5: 156, 6: 39, 7: 243, 8: 134, 9: 224, 10: 345, 11: 130, 12:
    389, 13: 82, 14: 186, 15: 76, 16: 22, 17: 33, 19: 1. **Over twelve: 400 of 2,070 (19.3 %), the widest 19 (one
    idea); not "about an octave or less" for those 400, named for Gate W.** Tunes: 5: 25, 6: 8, 7: 66, 8: 31, 9: 69, 10:
    116, 11: 52, 12: 211, 13: 56, 14: 196, 15: 81, 16: 41, 17: 74, 19: 9. The peak is 19, at the limit and not over it
    (nine tunes at 19).
  - **`low` and `flat`:** `low` 55 ideas, all own-figure B, which is 55 of 624 own-figure Bs (8.8 %; 5.3 % of all 1,035
    Bs, the form Checkpoint F gave); `flat` 1 (a B, also `low`). B redraws 323 of 624 own-figure Bs, 2,041 tries in all.
    55 is the same as at Checkpoint F; **whether it is "small" is Gate W's**. Of the 187 `peak` faults, 37 are the tune-level
    line "B's high point … is not over A's … (low)" (a tune whose forms sing B with a `low` own B), and 150 are "its
    highest note sounds in N statements" (A 68, B 82). Gate W's question of whether a `low` B is exempt from `peak` is read
    against the 37 and the 55.
  - **`unsung` 0.** Notes a chord: 1: 2,070, 2: 105, 3: 3,150, 4: 3,142, 5: 1,014, 6: 631. Families: sentence 255, answer
    251, middle 256, halves 273. Reserved slots by chord (0: 3,394, 1: 4,965, 2: 2,365, 3: 311), 10,628 of 33,105 back
    slots in sung sections (32.1 %); 1,465 chords with two reserved rubs; 1,923 second colours at one colour. Castings
    drawn: one 135, two 162, three 161 (casting rows unchanged from Checkpoint F). Added parts: none 150, harmony 202,
    counter 106. Fuller passes: 573 of 901 choruses (63.6 %).
- **Chord sweep** (`npm run sketch:chords`, 103 worlds, 458 songs): **0 checks failed.** Connectors 875 (needed 612, breath
  263, lifted, borrowed and pinned 0); key changes 197; fallbacks 0, unended outros 0; sections by band low 399, mid
  1,964, high 923. Back slots 40,377, of which 10,628 reserved (the tune sweep's number); of 20,649 unreserved back
  slots whose note before the chord has, 12,530 play it again (60.7 %); passing tones 14,744 in 11,307 of 13,459 chords
  (84.0 %). Over 5 % for a label or over 40 % for a role: no type. The reserved slots move with the tunes as the spec
  says (Task 12's 4,659 became 10,628 at the idea rewrite, Checkpoint F's number), and the chord checks still list none.
- **Cost** (reported, no bar; spec §1.10; two runs, node then jsdom): `songOf`, a world's opener and setlist: mean 7.96 ms
  and 7.92 ms (p99 16.43 and 15.76 ms, most 18.71 and 25.69 ms); `tunesFor` a song's three tunes written cold: mean
  1,185.8 µs and 1,167.4 µs (median 794 and 787 µs, p99 4,861 and 4,819 µs, most 7,917 and 7,862 µs); a world's songs'
  tunes written cold 5.37 ms and 5.28 ms (p99 12.58 and 12.82 ms), 67.4 % and 66.7 % of `songOf`. Checkpoint F read 7.9
  and 8.0 ms, 5.3 ms, 1.18 and 1.17 ms: unchanged, the idea's redraw loop is still the rise. A measure's read of the
  sung bars (Kryndara's opener, `sing:1`): mean 35.3 and 32.4 µs every measure, 37.3 and 33.8 µs with no pin;
  `entriesForStep` with the sung bars 15.9 and 14.9 µs against 19.5 and 18.9 µs without (−3.6 and −4.0 µs, inside the
  run's own noise of 3.3 and 9.0 µs: not over the noise).
- **The three Gate W links** as the harness prints them, each checked against `docs/reference/TUNE_SHEET.md`'s Gate T
  table (lines 432 to 434) and spec §1.10: identical, character for character.
  - Kryndara (robot 1 sings, attack 1.151 s, register 4 to 6): `http://localhost:5173/trace-atlas/?seed=kr1nd4ra&x=12&y=68&debug&pin=section:3,sing:1`
  - Vessport Null (robot 2 sings, attack 0.050 s, register 4 to 6): `http://localhost:5173/trace-atlas/?seed=qb9mezm3&x=-84&y=131&debug&pin=section:2,sing:2`
  - Halcyon Drift (robot 3 sings, attack 0.490 s, register 3 to 5): `http://localhost:5173/trace-atlas/?seed=h4lcy0n&x=143&y=-57&debug&pin=section:3,sing:3`
- **Gates.** `npm run build:types` exit 0. `npm run lint` exit 0: 0 errors, the same 4 warnings. Nothing changed but this
  file.
- **For Gate W, from the run:** (1) `## Checks` is not `None.` (the five classes, Task 27's paragraph); (2) `up` and `again`
  are 10.8 and 9.0 points from `TUNE_KIND_ODDS`, mostly in the own-figure Bs (the kinds as kept, after B's redraws);
  (3) 400 ideas, 19.3 %, span over twelve; (4) `low` 55 of 624 own Bs (8.8 %); (5) the 145 `again` starts that read as `either`, which leave `TUNE_AGAIN_SAME_ODDS` read on 115. Nothing is
  re-tuned at Task 29. **Checkpoint G's line "the sweep's `## Checks` `None.` or every line ruled" does not hold until he
  rules the 1,862 faults (a strike is a row of the sheet's table, then the sweep again); Gate W carries it.**

**Gate W (his rulings, 2026-12-20; the sweep read on `a41fd50e`, the same numbers as Task 29):** he passed the listen on the
three presets and ruled the 1,862 faults and the run's four other notes. **Nothing is struck and no number or rule is
changed**; the sweep's `## Checks` stays as it lists, ruled accepted, and the grid test's pinned counts stand.
- **An own-figure B whose kind runs the other way from A's:** accepted as it is (the figure's first move and a skip
  not paid back at the start of such a B read as the window's squeeze).
- **An `again` figure with a step less room at the bottom:** accepted; its first move turns up, so it climbs from the
  bottom note.
- **A highest note sounding in more than one statement, under `again` and `inverted`:** accepted. His note for the next
  stage: the high point sounding many times on one repeated figure is the repetition he hears.
- **A copy turned by a window on a sus or borrowed chord:** accepted (one turn, `shape`, where the chord lacks the note).
- **A `low` B:** not exempted; the 55 stay listed in `peak` as known, counted apart in the tallies as they are.
- **The four notes:** kinds up 10.8 and `again` 9.0 points from `TUNE_KIND_ODDS`, 19.3 % of ideas over twelve semitones,
  `low` 55 of 624 own Bs, and the 145 `again` starts read as `either` are accepted, nothing re-tuned.
- **What he hears, for a new stage and not this PR:** after many listens the tunes are repetitive, lots of walks up and
  down a line, less random but not deliberate. He wants a mix of jumps and walks, more interesting rhythms with some
  syncopation, and options for how a melody is made (this walk, a short motif developed through the tune, leapier
  lines), set by a complexity pick at load, with the song's fullness (roadmap 100) still deciding how busy. Brainstormed in its own session;
  this branch is closed first.
