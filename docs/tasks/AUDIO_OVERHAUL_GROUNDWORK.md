# Implementation Plan: Audio overhaul phase 1 — groundwork (roadmap 105)

Source spec: [docs/specs/AUDIO_OVERHAUL_GROUNDWORK.md](../specs/AUDIO_OVERHAUL_GROUNDWORK.md) (written 2026-12-20, its
nine questions ruled the same day, §7.1). Source intent:
[docs/intent/audio-overhaul-groundwork.md](../intent/audio-overhaul-groundwork.md). Phase 1 of
[the audio overhaul](../intent/audio-overhaul.md); Stage 8 of [plan.md](../todo/plan.md); roadmap 105 (its entry is
Task 1).

**Status: shipped and archived, 2026-12-21.** All 24 tasks are built and merged (PRs #711, #712 and #713);
Checkpoint C passed and he approved it; roadmap
[105](../todo/archive/roadmap-archive.md#105-groundwork-a-style-record-cells-in-beats-a-song-started-at-any-place-and-a-length-on-every-chord)
is archived. What is left for phase 5 stands on roadmap 105's stub. The status as it stood while building follows.

**Status (2026-12-21): Tasks 1 to 24 done; the baseline is kept at 21c6cffd on `feature/audio-groundwork-style`; the
checkpoint "the style record" passed at b4b98878 and was reviewed with him; the checkpoint "the character" passed at
b1f0edbb; Tasks 13 to 15 reviewed twice (APPROVE); Checkpoint A passed and Slice A merged (PR #711); Tasks 16 and 17
done on `feature/audio-groundwork-start`, their checkpoint review (APPROVE) acted on; Checkpoint B passed and Slice B
merged (PR #712); Tasks 18 to 21 done on `feature/audio-groundwork-lengths`, their review acted on; the checkpoint
"the lengths" passed at 3655b52e; Tasks 22 to 24 done and reviewed; Checkpoint C's checks passed at dea9f45e and he
approved it; the Melody Logic sentence is extended; his review passed; next is his PR and merge.** Approved by Crawford on 2026-12-20. Every file and function named here was looked up on
`docs/audio-overhaul-intent` (846805d8, `main` at PR #708 plus docs commits). The spec has no open question. Six
things were found while planning; each is a fill-in of Claude's, listed under Open Questions for him to strike.

**Six things found while planning.**

- **`src/engine/tuneBars.test.ts` does not exist.** The spec's focused-test command names it. `chordPlaceIn` is tested
  today from `tuneMaker.test.ts`. Task 18 creates the file; the command is right from then on.
- **A required `Song.character` reaches hand-made songs in six test files.** `busyRun.test.ts`, `catalogueRun.test.ts`,
  `chordSweep.test.ts`, `lifecycleSim.test.ts`, `songForm.test.ts` (and `.fallback`) and `songSingers.test.ts` build
  songs by hand (about 36 places that write `shapeId:`). Each gains `character: 'hymn'` wherever the type check asks.
  That is more than spec §5.1's "call sites gain a style argument" (Open Question 1).
- **The thirteen constants are read by tests too.** `tuneTables.test.ts` (21 reads), `tuneMaker.test.ts` (29),
  `tuneSweep.test.ts` (3) and `songSingers.test.ts` (2) import them. Their imports move to `TUNE_STYLES.hymn` in Task
  10, with no expectation changed.
- **The record and the constants overlap for five commits.** A field lands on `TuneStyle` with the function that
  reads it (Tasks 5 to 8), and the constants leave only when the sweep has stopped reading them (Task 10). Between
  those commits a number sits in both homes; no function reads both (Open Question 2).
- **The bar readers take the lengths as an optional part of the section they already take.** `chordPlaceIn` and
  `passIndexOn` take `Pick<…, 'chords'>` today, and tests hand them sections with chords only. They widen to
  `{ chords, written?: { lengths? } }`, so no test call changes and "absent is 1" is the same rule everywhere
  (Open Question 3).
- **Three call sites cannot be reached by a test with a length in hand.** `barsOf` (`songForm.ts`) and `fullerRow`
  (`tuneSweep.ts`) are private and read songs `songOf` built, which never carry a length in this phase. Their change
  is proved by a read, the type check and the existing tests (Tasks 19 and 21 say so).

## Overview

Twenty-four numbered tasks in eight phases (twenty-three commits: Task 4 is the baseline's keeping, at a checkpoint),
three build branches (spec §7.1, ruling 7), each from `main` once the one before is
on it, each ending in a PR with no listen. One task before them on the docs branch.

**On `docs/audio-overhaul-intent`** (Phase 0, Task 1): roadmap 105 and plan.md Stage 8's line.

**Slice A, `feature/audio-groundwork-style`** (Phases 1 to 4, Tasks 2 to 15): the two harnesses that only print learn
to write a file, the tune sweep is written under two more themes, and the baseline is kept; `TuneStyle` and Hymn, a
field at a time with the function that reads it; a tune names its style; the sweep reads the tune's own style; the
thirteen constants leave; `tunesFor` takes a style a type; the song carries a character; every reader of a cell goes
through `cellNotes`; the cells become groups of beats; the strong beat. **Checkpoint A** is the PR.

**Slice B, `feature/audio-groundwork-start`** (Phase 5, Tasks 16 and 17): a section laid at any place; each robot's
start at any place. **Checkpoint B** is the PR.

**Slice C, `feature/audio-groundwork-lengths`** (Phases 6 and 7, Tasks 18 to 24): `Written.lengths` and where a
measure falls; the bars; the singers' pass and bar; the sweep's recount; the theme sheet's table; the system docs.
**Checkpoint C** is the PR, and it waits on his sentence in CLAUDE.md (ruling 1).

Four places stop for Crawford: the baseline (he need only know it was kept), Checkpoints A and B (the comparison
shown, his PR), and Checkpoint C (the comparison, his Melody Logic sentence, his PR). Nothing is listened to (spec
§5.3); each checkpoint has one look in the dev server.

## Architecture Decisions

Each is Claude's unless it names his ruling. Where one fills in what the spec left to the plan it says so.

- **Slice order is A, B, C** (ruling 7 left the order to the plan). The baseline's harness work is the first thing any
  slice needs, and it belongs to A. B is two tasks and waits a few days at most; phase 2 starts after all three.
- **The baseline is taken at Task 3's commit**, not on `main` itself: Tasks 2 and 3 touch only `scripts/sketch/`, so
  the music at that commit is `main`'s. If something that moves the music merges to `main` between slices, the
  baseline is taken again at the next slice's branch point before its first task (Risks).
- **The files the sweeps write.** `tune-sweep.md` and `chord-sweep.md` as today; new: `tune-sweep-trench.md`,
  `tune-sweep-polar-low.md`, `song-run.md`, `busy-run.md`, all in `scripts/sketch/out/`. A line that times the run
  (`(12 s)`) and the cost tables stay on the console and out of the files, so a file is the same from run to run.
- **A style field lands with the function that reads it** (spec §3, no dead fields). `TuneStyle` starts as `id`,
  `cells`, `families` (Task 5) and grows in Tasks 6 to 8. Until `writeTune` takes a style (Task 8), it hands Hymn down
  to the functions under it; until the character picks the style (Task 12), the song's builders hand Hymn to
  `tunesFor`. Each of those stand-ins is struck by the task named beside it.
- **Names.** `styleOf(character)` in `src/data/tuneStyles.ts`. `songStyles(song)` in `songSingers.ts`, beside
  `songWrittenByType`, by the same rule (`firstOf`). `sectionCharacter(song, section)` in `songSingers.ts`.
  `laySongAt(place, start, env, roster)` in `songForm.ts`. `generateSongStartAt(noiseMap, env, place)` in
  `spawnSystem.ts`. `chordLengths(section)`, `holdsIn(section)` and `placeIn(section, laid, measure)` in
  `tuneBars.ts`, where `chordPlaceIn` already lives so that `songSingers.ts` and `songForm.ts` can both read it.
- **A type with a written progression and no style throws.** `tunesFor` writes type `t` in `styles[t]`; a caller that
  hands a progression and no style for it has a bug, and Hymn by silence is what ruling 2 rules out.
- **The sweep carries the style on its rows.** A tune's row in `tuneSweep.ts` gains the tune's `style` id; the checks
  and `tuneSweepReport.ts` read `styleOf` of it. The report prints its odds from the first tune's style; a report over
  two styles is phase 3's to split.
- **`cellNotes` lands on today's flat shape first** (Task 13), with every reader moved to it, and the shape flips
  under it in Task 14. So the flip touches the table, the helper and their two tests, and no reader.
- **`meterGroups` and `TUNE_SLOTS_PER_BEAT` land in Task 14** with the table's test as their reader, one commit ahead
  of `strongBeats` (Task 15), their reader in `src/`.
- **Lengths are read off the section.** `chordLengths(section)` is `section.written?.lengths`, else a 1 a chord of
  `section.chords`. `holdsIn` is their sum. `placeIn` walks them. With no lengths every answer is today's arithmetic
  on `chords.length`, whatever the section's `written` says.
- **Every code task after Task 3 that is a reshaping keeps the existing tests' expectations.** Where a task says
  "existing tests pass with their expectations untouched", a test that needs an expectation changed is a finding to
  stop on (spec §5.1).

## Dependency Graph

```
Task 1 (roadmap 105; docs branch)

Slice A                                   Slice B                    Slice C
Task 2 (songs, busy write files)          Task 16 (laySongAt)        Task 18 (lengths, placeIn)
Task 3 (tune sweep, two themes)                 │                          │
   │                                      Task 17 (start at a place)  ┌────┼─────────┐
Checkpoint: baseline kept                       │                  Task 19 Task 20  Task 21
   │                                      Checkpoint B (PR)        (bars)  (singers) (sweep, needs 20)
Task 5 (record, tuneCells)   Task 13 (cellNotes, flat)                └────┬─────────┘
Task 6 (the body's numbers)        │                                  Task 22 (theme sheet)
Task 7 (window, landing)     Task 14 (cells as groups)                Task 23, 24 (system docs)
Task 8 (writeTune, Tune.style)     │                                       │
Task 9 (sweep reads the style) Task 15 (strong beats; needs 9)        Checkpoint C (PR; his sentence)
Task 10 (constants leave)
Task 11 (tunesFor takes styles)
Task 12 (Song.character)
   └──────────┬────────────────────┘
        Checkpoint A (PR)
```

Task 4 is the baseline's keeping, at the checkpoint after Task 3 (no commit). Slices B and C need only the baseline
and `main`; they follow A because each branch is cut from `main` with the one before on it.

## Task List

Every task names its **Proof**. A RED test imports and calls what it checks and fails before the change. A task with
no behaviour (a harness's output, a moved constant, a doc) has a **Look** or a **Read** and no test file. **Mutants**
are the breaks a reviewer makes to see the new test fail; one that survives means the test is fixed. No step here is
copied from a plan written before 2026-10-23. **Verification** always ends with `npm run build:types` and
`npm run lint` clean; it is not repeated on each task.

### Phase 0: The roadmap (on `docs/audio-overhaul-intent`)

- [x] **Task 1: `roadmap.md` and `plan.md` — roadmap 105 and Stage 8's line**

  **Description:** Write the roadmap 105 entry in `docs/todo/roadmap.md` in the form of its neighbours (what it is,
  links to the intent, the spec and this plan) and replace "No number yet" on Stage 8 of `docs/todo/plan.md` with 105
  and the same links.

  **Proof:** Read — his review of the two entries. No test file.

  **Acceptance criteria:**
  - [x] Roadmap 105 names phase 1 by the spec's seven modules (§0) and links the three documents (ruling 8).
  - [x] plan.md Stage 8 says 105; no other stage's line moves.

  **Mutants:** None (no test).

  **Verification:** Every link opened once.

  **Dependencies:** None.

  **Files:** `docs/todo/roadmap.md`, `docs/todo/plan.md`

  **Estimated scope:** S (two docs)

  **Done (2026-12-20), on `docs/audio-overhaul-intent`:** roadmap 105, "Groundwork: A Style Record, Cells in Beats, a
  Song Started at Any Place, and a Length on Every Chord", written after 104 in the form of its open neighbours: a
  status paragraph (interviewed, spec ruled, plan approved, nothing built) with the intent, the spec and this plan
  linked, the seven modules of the spec's §0 a line each, the three PRs (ruling 7) and the Melody Logic sentence his
  before the `lengths` slice merges (ruling 1). plan.md Stage 8's "No number yet" replaced by roadmap 105 with the idea,
  the intent, the spec and the plan linked; Stages 9 onward untouched. `docs/todo/backlog.md`'s header, not on the Files
  line, moved from "the next free number is 105" to 106, as roadmap.md's header says the counter is kept there. Every
  link opened once (the four files exist; the spec's `#0-scope-check` and the new 105 anchor match their headings).
  `npm run build:types` clean; `npm run lint` 0 errors (the same 4 warnings); no test file (a Read task).
  task-reviewer once: APPROVE, no must fix; its one nit (backlog.md not on the Files line) is answered here and in the
  commit, so it was not run a second time.

---

### Phase 1: The baseline (Slice A, `feature/audio-groundwork-style`)

- [x] **Task 2: `songRun.harness.ts`, `howBusy.harness.ts` — each writes its report to a file**

  **Description:** `scripts/sketch/songRun.harness.ts` writes what it prints, less its last line (the run's seconds),
  to `scripts/sketch/out/song-run.md`. `scripts/sketch/howBusy.harness.ts` writes the Classic report with its
  criteria and each theme's two tables to `scripts/sketch/out/busy-run.md`, less the seconds line and the cost table.
  Both still print as today. The busy harness runs a theme a case, so it gathers the parts and writes once, after the
  last theme. As `tunes.harness.ts` writes its file (`mkdirSync`, `writeFileSync`, `resolve`).

  **Proof:** Look — run `npm run sketch:songs` and `npm run sketch:busy`; each file exists, holds the tables the
  console shows, and holds no seconds line and no cost table. A harness asserts nothing and has no test.

  **Acceptance criteria:**
  - [x] `song-run.md` holds the song run, the catalogue, the loop sim, the criteria and the Q2/Q5 lines (spec §5.2).
  - [x] `busy-run.md` holds Classic's twelve tables, its criteria, and thirteen themes' `maps` and `thin` tables.
  - [x] The console output is unchanged.

  **Mutants:** None (no test).

  **Verification:** The Look above, recorded in the commit.

  **Dependencies:** None.

  **Files:** `scripts/sketch/songRun.harness.ts`, `scripts/sketch/howBusy.harness.ts`

  **Estimated scope:** S

  **Done (2026-12-20), on `feature/audio-groundwork-style` (from `main` at 96d9e421):** `songRun.harness.ts` builds
  its report as an array, writes it less the seconds line to `scripts/sketch/out/song-run.md`, and prints it with the
  seconds line as before. `howBusy.harness.ts` pushes each case's part (Classic's twelve tables and criteria, then each
  theme's `maps` and `thin`) to a list and writes `scripts/sketch/out/busy-run.md` once, in an `afterAll` of the busy
  run's `describe` (after the last theme, before the cost's `describe`); the cost never enters the file. Both as
  `tunes.harness.ts` writes (`mkdirSync`, `writeFileSync`, `resolve`); both header comments say what is written. The
  sketch config runs each harness under both projects (node and jsdom), so each file is written twice with the same
  bytes, as `tune-sweep.md` already is. Look: both harnesses run before and after the change, logs kept. The console
  logs differ only in the seconds lines, the cost table's µs and vitest's own timings. `song-run.md` (326 lines) is
  the console's block line for line; `busy-run.md` (326 lines) holds 38 tables (Classic's 12, 13 themes × 2) under
  Classic's heading, its criteria and the 13 `###` theme headings, with no seconds line and no cost table. The busy
  run takes about 12 minutes. `npm run build:types` clean; `npm run lint` 0 errors (the same 4 warnings); no test file
  (a Look task). task-reviewer once: APPROVE, no must fix. Its two nits were not acted on: a guard against a partial
  run (`-t`) overwriting `busy-run.md` is code the task does not ask for, and Task 4's baseline comparison shows a gap;
  the two files' trailing newlines are written two ways but both end in one. Not run a second time.

- [x] **Task 3: `tunes.harness.ts` — the sweep under Trench's and Polar Low's bands**

  **Description:** After Classic's file, `scripts/sketch/tunes.harness.ts` sweeps the same worlds under
  `songBandsOf(resolveBands('trench', {}))` and `songBandsOf(resolveBands('polarLow', {}))` (as `howBusy.harness.ts`
  works a theme's bands out) through `tuneSweepWorlds(keys, bands, rosterOf)`, and writes
  `scripts/sketch/out/tune-sweep-trench.md` and `tune-sweep-polar-low.md`. Each has the heading, naming its theme,
  and `formatTuneSweep`'s text; Gate T's links stay in Classic's file alone. Kept on every run (ruling 5).

  **Proof:** Look — run `npm run sketch:tunes`; three files; the two new ones name their theme and differ from
  Classic's in their sections' bands.

  **Acceptance criteria:**
  - [x] Three files are written; `tune-sweep.md` is byte for byte what it was before the task (spec §5.2).
  - [x] The harness's header comment says what it now writes.

  **Mutants:** None (no test).

  **Verification:** `tune-sweep.md` from before the task compared with after (`git diff --no-index`): no difference.

  **Dependencies:** None.

  **Files:** `scripts/sketch/tunes.harness.ts`

  **Estimated scope:** S

  **Done (2026-12-21), on `feature/audio-groundwork-style`:** the swept worlds, their keys and the roster by key move
  to module level (`SWEPT`, `SWEPT_KEYS`, `coordsOf`, `sweptRoster`), built as before, so Classic's sweep reads them
  unchanged. A second `it`, after Classic's, sweeps the same worlds under `songBandsOf(resolveBands(theme, {}))` for
  `THEMES` (Trench, Polar Low) and writes `scripts/sketch/out/tune-sweep-trench.md` and `tune-sweep-polar-low.md`: a
  heading naming the theme (`# The tune sweep: Trench`), the same paragraph with the theme's bands and a pointer to
  Classic's file for Gate T's links, then `formatTuneSweep`'s text. The console gets each file's path. The header
  comment's new paragraph says what is written. Verification: `npm run sketch:tunes` run at 3f2ae96b and after the
  change; `tune-sweep.md` before and after, `git diff --no-index` and `cmp`: no difference. Look: three files; each
  new one names its theme and holds Gate T's links nowhere; the report prints no section's band, so the bands show as
  other walks, chords and tunes (Trench's first Kryndara verse `IV V Isus IV ii7` where Classic's is
  `iii7 vi7 I iii7 ii7`; Trench 1897 checks failed, Polar Low 1827, Classic 1862). `npm run build:types` clean;
  `npm run lint` 0 errors (the same 4 warnings); no test file (a Look task). task-reviewer twice: APPROVE both, no
  must fix. Acted on: a doc comment on `coordsOf`. Not acted on: the cost's console µs may move with the song memo now
  fuller (console only, already differ run to run); the first header paragraph still reads as Classic's sweep alone
  (accurate, the next paragraph covers the rest).

### Checkpoint: the baseline (Task 4, no commit)
- [x] All four sweeps run twice at Task 3's commit: `npm run sketch:tunes`, `sketch:chords`, `sketch:songs`,
      `sketch:busy`.
- [x] The second run's six files compared with the first's (`git diff --no-index`): no difference. A line that does
      differ run to run is taken out of the file by a fix to Task 2 or 3 before going on.
- [x] `scripts/sketch/out/` copied to `scripts/sketch/out/baseline/` (ignored by git, as the folder is).
- [x] He is told the baseline is kept, and at which commit. No review needed to go on.

**Review of Tasks 1 to 3 (2026-12-21):** APPROVE, nothing required. Acted on, in 21c6cffd: Consider 1, a busy run
missing a theme (`-t`, or a case that threw) writes no `busy-run.md` and says so, so a short file never reads as a
change beside the baseline; the nits, the tune sweep's three headings from one `sweepHeading`, and both harnesses
naming a theme from content (`themeName`), so `busy-run.md`'s thirteen theme headings now read `### Polar Low` where
they read `### polarLow`. Not acted on (FYIs): `sketch:tunes` takes about 25 s longer a project for the two themed
sweeps (ruling 5 keeps them); both vitest projects (node, jsdom) run each harness at once and write the same files,
safe only because the bytes are the same.

**Done (2026-12-21), at 21c6cffd, not Task 3's commit:** the review's fix changed the busy file's theme headings, so
the baseline is taken after it. The music is still `main`'s: since 96d9e421 only `scripts/sketch/` and `docs/`
changed. Before the fix was committed, a run at Task 3's commit and a run of the fix were compared: `tune-sweep.md`,
the Trench and Polar Low files, `song-run.md` and `chord-sweep.md` the same, byte for byte; `busy-run.md` different
only in its thirteen theme headings. Then the four sweeps run twice with the fix, all exit 0; the six files of the
second run against the first's (`git diff --no-index --quiet`): no difference. `scripts/sketch/out/*.md` copied to
`scripts/sketch/out/baseline/` (ignored by the folder's `.gitignore`). The guard was looked at once: a run with
`-t "under trench"` printed "Not written: 1 of 14 themes ran" under both projects and left `busy-run.md` as it was.

---

### Phase 2: The style record (`style`)

- [x] **Task 5: `tuneStyles.ts` — the record, Hymn, and `tuneCells` drawing from it**

  **Description:** New `src/data/tuneStyles.ts`: `TuneStyle` with `id`, `cells`, `families`; `TUNE_STYLES.hymn` with
  all ten cells in `TUNE_CELLS`' key order and all four families in `TUNE_FORMS`' key order; `styleOf(character)`.
  `SongCharacter = 'hymn'` in `src/types/song.ts` (the record's id type; the song carries it from Task 12).
  `tuneCells` in `src/engine/tuneMaker.ts` takes the style as a required argument and picks from its two lists; the
  module constants `FAMILIES` and `CELLS` go. `writeTune` hands it Hymn until Task 8.

  **Proof:** RED test — `src/engine/tuneMaker.test.ts`: `tuneCells` with a made-up style of three cells and one
  family draws only those over many streams (fails: it takes no style). And `src/data/tuneStyles.test.ts`: each record
  of `TUNE_STYLES` names only real cells and families and its cells hold two note counts or more.

  **Acceptance criteria:**
  - [x] `tuneCells` with a made-up style draws no cell and no family outside it (spec §1.2, §5.1 row 1).
  - [x] `styleOf('hymn')` is `TUNE_STYLES.hymn`; its lists are in the tables' key order (§1.2).
  - [x] Existing `tuneCells` tests gain the argument and pass with their expectations untouched (ruling 2).

  **Mutants:** `tuneCells` reads `TUNE_CELLS`' keys, not `style.cells` (the made-up style test fails); reads
  `TUNE_FORMS`' keys (fails); Hymn's cells reordered (an existing draw test fails).

  **Verification:** `npx vitest run src/engine/tuneMaker.test.ts src/data/tuneStyles.test.ts`

  **Dependencies:** Task 4 (the baseline).

  **Files:** `src/data/tuneStyles.ts`, `src/data/tuneStyles.test.ts`, `src/types/song.ts`, `src/engine/tuneMaker.ts`,
  `src/engine/tuneMaker.test.ts`

  **Estimated scope:** M

  **Done (2026-12-21):** `tuneCells(stream, style, taken, rand)` takes the style second, required, and every pool is
  the style's: the family, A's first cell (and its fallback when `taken` holds them all), A's second, B's two, and
  `ofAnotherCount`'s fallback, which now takes the style's cells as `all`. `writeTune` hands it `TUNE_STYLES.hymn`
  until Task 8. Hymn's two lists are written out in the tables' key order, not computed from them. RED: the made-up
  style (`push`, `long-short-short`, `skip`; `middle`), over 1000 streams under five `taken` lists, two of which reach
  the two fallbacks, failed with "rand is not a function"; `tuneStyles.test.ts` failed on its missing module. Mutants,
  each failing and put back: the cells read from `TUNE_CELLS`' keys (both made-up-style tests fail); the family from
  `TUNE_FORMS`' keys (fails); `ofAnotherCount`'s fallback on the whole table (fails, a mutant of Claude's for the
  fallback the criteria name); Hymn's first two cells swapped (the existing "Task 68: counterBar" tally over 200 seeds
  fails, as does the new key-order test). 254 tests pass; `npm run build:types` clean; `npm run lint` 0 errors (the
  same 4 warnings). task-reviewer once: APPROVE, no must fix. Its two nits were not acted on: the "real cells and
  families" test repeats the types, but §5.1 row 4 asks for it; the made-up style keeps Hymn's id, harmless while
  nothing reads the id, though Task 8's test of `Tune.style` will need an id of its own (a cast, as `SongCharacter`
  has one member).

- [x] **Task 6: `tuneMaker.ts` — the body's numbers come from the style**

  **Description:** `TuneStyle` gains `startOdds`, `moveOdds`, `kindOdds`, `leapSteps`, `leapOdds`, `againSameOdds`,
  `varyOdds`, `halfCloseSlots` and `spanMin`, Hymn's each copied as it stands in `src/constants/index.ts`. `startOf`,
  `writeBody`, `ideaBody`, `writeIdea` and `plannedIdea` take the style (required) and read those fields; the maker
  stops importing the nine constants. `writeTune` hands Hymn down until Task 8.

  **Proof:** RED test — `src/engine/tuneMaker.test.ts`: `writeIdea` (or `writeBody`) with a made-up style that
  differs from Hymn in one number writes by that number, one case for each function that is exported and takes the
  style (for example: start odds of `[0, 0, 1]` start every idea on the root; a half close of 8 slots leaves the last
  8 slots of the half-close chord empty). The implementer picks cases that today's code visibly fails.

  **Acceptance criteria:**
  - [x] Each exported function above writes by the style handed in, not by a constant (§1.2).
  - [x] `tuneStyles.test.ts`: each record's odds add to 1 (§5.1 row 4).
  - [x] Existing tests gain the argument and pass with their expectations untouched.

  **Mutants:** one function still reads its constant (its made-up-style case fails), tried for `TUNE_START_ODDS`,
  `TUNE_KIND_ODDS` and `TUNE_HALF_CLOSE_SLOTS`; a Hymn value mistyped (an existing test fails).

  **Verification:** `npx vitest run src/engine/tuneMaker.test.ts src/data/tuneStyles.test.ts`

  **Dependencies:** Task 5.

  **Files:** `src/data/tuneStyles.ts`, `src/data/tuneStyles.test.ts`, `src/engine/tuneMaker.ts`,
  `src/engine/tuneMaker.test.ts`

  **Estimated scope:** M

  **Done (2026-12-21):** `TuneStyle` gains the nine fields, the three draws laid end to end typed as tuples of their
  places (3, 5 and 4); Hymn's are written out as the constants hold them. `startOf`, `writeBody`, `ideaBody`,
  `writeIdea`, `plannedIdea` and `tryIdea` take the style second, required (after `written`, as `tuneCells` takes it
  after `stream`); `writeTune` hands Hymn down from one local until Task 8. The figure window's room under its top
  (`leapSteps.fifth + 1`) reads the style too. RED: nine made-up-style cases, one a field, each on draws Hymn reads
  another way (start odds of `[0, 0, 1]`, kind odds all inverted, moves all a step up, leap steps of 1 and 2, the
  figure's room with a fifth of 0, no fourth, again-same of 1, no last variation, a half close of 8 through `ideaBody`,
  a span min of 2 through `writeIdea`), and the odds test, all failing before the change. Mutants, each failing and
  put back: each of the nine reads on its constant (the three named, and six of Claude's, one of which, the figure
  window's, first survived and got its own case); Hymn's kind odds mistyped as `[0.3, 0.2, 0.25, 0.25]` (the existing
  "Pitch walk Task 23" kind test and the "Task 68: counterBar" sweep fail). 265 tests pass; `npm run build:types`
  clean; `npm run lint` 0 errors (the same 4 warnings). `tuneMaker.ts` and its test were already unformatted by
  Prettier at HEAD, so neither was reformatted. task-reviewer twice: APPROVE both times, no must fix. Acted on: a
  rewrapped doc comment over the line width. Not acted on: the old kind test still pins `TUNE_KIND_ODDS` (a changed
  expectation; it moves in Task 10); the Done line (written here); two made-up styles change both halves of
  `leapSteps` (one field, and each case reads one half); the record's comments cite THE_PITCH_WALK's rule numbers,
  which `writeBody`'s list numbers differently (a mismatch already there in the constants' comments).

- [x] **Task 7: `tuneMaker.ts` — the window and the landing come from the style**

  **Description:** `TuneStyle` gains `window`, `aHeadroom` and `landingSlots`. `tuneWindow`, `headroomWindow`,
  `windowFor` and `landingsOf` take the style (required). `tuneWindowOf` and `relanded`, which take a finished tune
  and have no style in hand, read Hymn until Task 8 gives the tune its style.

  **Proof:** RED test — `src/engine/tuneMaker.test.ts`: `tuneWindow` with a made-up style of a narrower window gives
  that window; `landingsOf` with a made-up `landingSlots` lands there.

  **Acceptance criteria:**
  - [x] `tuneWindow` and `landingsOf` answer by the style handed in (§1.2).
  - [x] Existing tests gain the argument and pass with their expectations untouched.

  **Mutants:** `tuneWindow` reads `TUNE_WINDOW` (fails); `headroomWindow` reads `TUNE_A_HEADROOM` (a made-up
  headroom case fails); `landingsOf` reads `TUNE_LANDING_SLOTS` (fails).

  **Verification:** `npx vitest run src/engine/tuneMaker.test.ts`

  **Dependencies:** Task 6.

  **Files:** `src/data/tuneStyles.ts`, `src/engine/tuneMaker.ts`, `src/engine/tuneMaker.test.ts`

  **Estimated scope:** S

  **Done (2026-12-21):** `TuneStyle` gains `window`, `aHeadroom` and `landingSlots`, Hymn's written out as the
  constants hold them. `tuneWindow` and `headroomWindow` take the style second, required, before the direction (which
  keeps its default); `windowFor` takes it second; `landingsOf` takes it second, after `written`. `tuneWindowOf` and
  `relanded` read `TUNE_STYLES.hymn` until Task 8; the maker imports none of the three constants. Two files outside the
  Files line, forced by the required argument: `src/systems/tuneSweep.ts`'s `window` check hands Hymn until Task 9,
  and `src/engine/songSingers.test.ts`'s outro case gains the argument (its expectation untouched). RED: five
  made-up-style cases, all failing before the change: a narrower window (2 behind, 9 ahead) from `tuneWindow` either
  way; the same window through `writeBody`'s `'tune'`, its bounds written out and Hymn's notes leaving it as the
  control; a headroom of 6 on rising bodies (a falling one's top is 4 over its first note, under that headroom), Hymn
  coming within 6 of the top and the made-up style never; a headroom of 6 moving `landingsOf`'s home from the C at 12
  to the C at 0 with no window handed in; a `landingSlots` of 4. Mutants, each failing and put back: the three named;
  `windowFor`'s `'tune'` branch handing Hymn (Claude's, after the first review); Hymn's `aHeadroom` mistyped as 3 (the
  existing "Pitch walk Task 21" figure, "Pitch walk Task 23" no-turn and "Task 68: counterBar" bass tests fail). The
  `'tune'` case first read its bounds through `tuneWindow` and so survived the `tuneWindow` mutant; it now writes them
  out. 264 tests pass (562 with the singers, sweep and styles files); `npm run build:types` clean; `npm run lint` 0
  errors (the same 4 warnings). `songSingers.test.ts` and `tuneSweep.ts` were already unformatted by Prettier at HEAD,
  so neither was reformatted. task-reviewer twice: APPROVE both times, no must fix. Acted on: a wrong headroom in a
  test comment, the rewrapped `writeTune` doc comment over the line width, a Hymn control in the `'tune'` case; the
  stale Status line. Not acted on: `tryIdea` handing Hymn to `landingsOf` would pass every test (no `writeIdea` case
  uses a made-up window, headroom or landing; Task 8's made-up-style `writeTune` tests run through it); `octaveNear`
  assumes a window of twelve semitones or more, which a narrower style could break (for the phase that adds styles);
  spec §1.2 lists `relanded` among the functions that take a style, while its next bullet and Tasks 7 and 8 have it
  read the tune's (his to strike; the code follows the task).

- [x] **Task 8: `tuneMaker.ts` — `writeTune` takes the style, and a tune names it**

  **Description:** `TuneStyle` gains `bSwapOdds`. `writeTune` takes the style (required), hands it to everything
  under it (the Hymn stand-ins of Tasks 5 to 7 are struck) and writes `Tune.style`, the record's id. `tuneWindowOf`
  and `relanded` read `styleOf(tune.style)`. `tunesFor` (`src/engine/songSingers.ts`) hands `TUNE_STYLES.hymn` until
  Task 11. `tuneBars.ts`'s `octaveShift` is untouched: it calls `tuneWindowOf`.

  **Proof:** RED test — `src/engine/tuneMaker.test.ts`: `writeTune(...).style` is the style's id; with a made-up
  style (a narrower window, a swap odds of 1) every tune over many streams sits inside that window and every B is a
  swap; `tuneWindowOf` of a tune written in the made-up style reads that style's window.

  **Acceptance criteria:**
  - [x] A tune carries its style's id, and its readers need none handed in (§1.2, §5.1 rows 2 and 3).
  - [x] No function in `tuneMaker.ts` names `TUNE_STYLES.hymn`; the maker imports none of the thirteen constants.
  - [x] The about 170 `writeTune` and helper calls in `tuneMaker.test.ts` gain the argument and pass with their
        expectations untouched (ruling 2).

  **Mutants:** `writeTune` hands Hymn to `tuneCells` (the made-up style's tunes leave its cells: fails);
  `tuneWindowOf` reads Hymn's window (fails); `Tune.style` written as `'hymn'` always (fails on the made-up id).
  A made-up style handed in as an argument needs no lookup. Where a test needs one looked up by its id
  (`tuneWindowOf`, `relanded`, Task 9's checks), it adds the record to the table with a partial `vi.mock` of
  `src/data/tuneStyles` that keeps Hymn, and casts the id to `SongCharacter`, since the type has one member.

  **Verification:** `npx vitest run src/engine/tuneMaker.test.ts src/engine/songSingers.test.ts`

  **Dependencies:** Task 7.

  **Files:** `src/data/tuneStyles.ts`, `src/engine/tuneMaker.ts`, `src/engine/tuneMaker.test.ts`,
  `src/engine/songSingers.ts`

  **Estimated scope:** M

  **Done (2026-12-21):** `TuneStyle` gains `bSwapOdds`, Hymn's 0.4 as the constant holds it. `writeTune` takes the
  style second, required, before the stream (`taken` keeps its default); its Hymn stand-in is struck, it draws the swap
  under the style's odds and writes `Tune.style`, the style's id. `Tune` gains `style: SongCharacter`, required.
  `tuneWindowOf` and `relanded` read `styleOf(tune.style)`; the maker imports `styleOf` and no longer `TUNE_STYLES` or
  `TUNE_B_SWAP_ODDS` (its constants are the three that stay). `tunesFor` hands `TUNE_STYLES.hymn` until Task 11. Two
  files outside the Files line, forced by the required argument and the required field: `src/engine/songSingers.test.ts`
  (nine `writeTune` calls gain Hymn) and `src/systems/tuneSweep.test.ts` (17 hand-made tunes gain `style: 'hymn'`, as
  do nine in `tuneMaker.test.ts`); no expectation changed. The made-up style is filed beside Hymn by a file-wide partial
  `vi.mock` of `src/data/tuneStyles` (its id cast to `SongCharacter`, `styleOf` reading the widened table): three cells,
  one family, a window of 3 behind and 10 ahead, a swap odds of 1, landings of 4 slots. RED: six cases, all failing
  before the change: the id (Hymn's and the made-up); every note of 200 tunes inside the made-up window, written out,
  Hymn's leaving it as the control; every B the swap, Hymn's not all; only the made-up cells and family; `tuneWindowOf`
  reading the made-up window; `relanded` landing at 4 slots, Hymn's at 8. Mutants, each failing and put back: the three
  named; `relanded` reading Hymn and the swap drawn under Hymn's odds (Claude's); `tryIdea` handing Hymn to `landingsOf`
  (Task 7's open gap, closed after the first review by a seventh case, `writeTune`'s own landings at 4 slots). 271
  tests in `tuneMaker.test.ts`, 563 with the singers and sweep files; `npm run build:types` clean; `npm run lint` 0
  errors (the same 4 warnings). The four test files and `songSingers.ts` were already unformatted by Prettier at HEAD
  and were not reformatted; `tuneStyles.ts` is clean. task-reviewer twice: APPROVE both times, no must fix. Acted on:
  the missing space after 32 `HYMN,` / `hymn,` arguments and three `'sentence',` (the Edit tool trimmed a trailing
  space), the `tryIdea` gap, three new test lines and a rewrapped doc comment over the width. Not acted on: a `relanded`
  that took Hymn's window and the made-up landing would pass (it reads its style once; not named); lines over Prettier's
  100 in files unformatted at HEAD; spec §1.2's `relanded` wording (recorded under Task 7, his to strike).

- [x] **Task 9: `tuneSweep.ts`, `tuneSweepReport.ts` — the sweep reads the tune's own style**

  **Description:** A tune's row in `src/systems/tuneSweep.ts` carries the tune's `style`. The checks that read
  `TUNE_A_HEADROOM` (the `window` check), `TUNE_LEAP_STEPS` (the `step` check) and `TUNE_HALF_CLOSE_SLOTS` (the
  `breath` check) read `styleOf` of the row's style. `src/systems/tuneSweepReport.ts` prints each drawn share against
  the odds of the first tune's style instead of the six constants it imports.

  **Proof:** RED test — `src/systems/tuneSweep.test.ts`: `tuneChecks` on a song whose tune is written in a made-up
  style with a longer half close finds no `breath` fault where Hymn's number would find one (or the reverse);
  `formatTuneSweep` over tunes in a made-up style prints that style's odds.

  **Acceptance criteria:**
  - [x] Each of the three checks reads the style of the tune it checks (§1.2).
  - [x] The report's odds are the swept tunes' style's; with Hymn it reads as it does now.
  - [x] Neither file imports any of the thirteen constants.

  **Mutants:** the `breath` check reads `TUNE_STYLES.hymn` (fails); the report reads Hymn's `kindOdds` (fails).

  **Verification:** `npx vitest run src/systems/tuneSweep.test.ts`

  **Dependencies:** Task 8.

  **Files:** `src/systems/tuneSweep.ts`, `src/systems/tuneSweepReport.ts`, `src/systems/tuneSweep.test.ts`

  **Estimated scope:** M

  **Done (2026-12-21):** `TuneSweepTune` gains `style: SongCharacter`, which `tuneRow` copies from the tune. The
  `window` check reads the window (its Hymn stand-in struck) and `aHeadroom` from `styleOf(tune.style)`, `step` reads
  `leapSteps` in `bareStartProblem`, and `breath` reads `halfCloseSlots`. `tuneSweep.ts` imports `styleOf`, and no
  longer imports `TUNE_STYLES`, `TUNE_A_HEADROOM`, `TUNE_HALF_CLOSE_SLOTS` or `TUNE_LEAP_STEPS`. `formatTuneSweep`
  hands `tallyLines` the first tune's style (`sweptStyle`; Hymn's for a sweep with no tune, whose shares are all
  nought). The six odds the report printed from constants (kinds, the B swap, the leap sizes and their odds, the again
  start, the variation) now come from that style, and the report imports only the two singer odds. The made-up style
  is filed beside Hymn by a file-wide partial `vi.mock` of `src/data/tuneStyles`, as in Task 8. It has a half close of
  8, a window of 4 behind and 9 ahead, a headroom of 3, leap steps of 5 or 6, and odds of its own throughout. RED:
  seven cases, all failing before the change:
  - the row's style;
  - `breath` on vi7 (A's E and B's D from slot 8, none under Hymn);
  - `window` (the swapped B's air landing D5 outside a window 9 ahead);
  - the headroom (the chorus A's A4 over a top of 9 less 3, twice);
  - `step` (both ideas' shift of 3 against 5 or 6);
  - the report's five odds lines;
  - the first tune's style over the second's, both orders.

  The report case's variation count is 0, not the fixture's 4: a variation is read through `step`, and a shift of 3
  moved one step is neither 5 nor 6. Mutants, each failing and put back: the two named (`breath` reads Hymn, the
  report reads Hymn's `kindOdds`); the window, the headroom and the leap steps read from Hymn; the row always writing
  `'hymn'`; the report reading the last tune's style. 137 tests in `tuneSweep.test.ts`; `npm run build:types` clean;
  `npm run lint` 0 errors (the same 4 warnings). The three files were already unformatted by Prettier at HEAD and were
  not reformatted; the new lines keep the width. task-reviewer once: APPROVE, nits only, none acted on. The mocked
  `styleOf` copies the real lookup (Task 8's pattern). The no-tune fallback is untested, as it prints only nought
  shares. The test helper `statementOf` still reads `TUNE_HALF_CLOSE_SLOTS`, which is Task 10's.

- [x] **Task 10: `constants/index.ts` — the thirteen constants leave**

  **Description:** Delete `TUNE_START_ODDS`, `TUNE_MOVE_ODDS`, `TUNE_KIND_ODDS`, `TUNE_LEAP_STEPS`,
  `TUNE_LEAP_ODDS`, `TUNE_AGAIN_SAME_ODDS`, `TUNE_VARY_ODDS`, `TUNE_WINDOW`, `TUNE_A_HEADROOM`, `TUNE_B_SWAP_ODDS`,
  `TUNE_HALF_CLOSE_SLOTS`, `TUNE_LANDING_SLOTS` and `TUNE_SPAN_MIN` from `src/constants/index.ts`, their comments
  carried onto the record's fields. The four test files that import them read `TUNE_STYLES.hymn` instead.
  `TUNE_SLOTS_PER_CHORD`, `TUNE_OCTAVES`, `TUNE_COUNTER_UNDER_MIN` and `TUNE_REDRAWS_MAX` stay (ruling 3).

  **Proof:** Read — a deletion. The type check finds any reader left; the four test files pass with their
  expectations untouched. No new test.

  **Acceptance criteria:**
  - [x] The thirteen are gone from `src/constants/index.ts`; the four that stay are as they were (§1.2).
  - [x] Each Hymn field equals the constant it replaced (read side by side before the delete).

  **Mutants:** None (no test).

  **Verification:** `npx vitest run src/data/tuneTables.test.ts src/engine/tuneMaker.test.ts src/engine/songSingers.test.ts src/systems/tuneSweep.test.ts`

  **Dependencies:** Task 9.

  **Files:** `src/constants/index.ts`, `src/data/tuneStyles.ts` (the comments carried), `src/data/tuneTables.test.ts`,
  `src/engine/tuneMaker.test.ts`, `src/engine/songSingers.test.ts`, `src/systems/tuneSweep.test.ts`

  **Estimated scope:** M (five files, imports only)

  **Done (2026-12-21):** The thirteen were read beside Hymn's fields before the delete, and all thirteen match. They
  are gone from `src/constants/index.ts`. `TUNE_SLOTS_PER_CHORD`, `TUNE_OCTAVES`, `TUNE_COUNTER_UNDER_MIN` and
  `TUNE_REDRAWS_MAX` keep their lines, comments and order. The section's header gains a line saying the style's numbers
  live on the record. Each comment's detail is carried onto its field in `src/data/tuneStyles.ts`:
  - the Crawford's marks (Q6c on the kinds, Q8 on the window, Q9 on the B swap);
  - the window's nineteen semitones and the shift's three and four steps;
  - the steps' 0.35 each;
  - the kind setting the second half's start;
  - the variation's one step and its `again` case;
  - the landing's one note;
  - the span's `TUNE_REDRAWS_MAX` redraws;
  - the first-cuts line.

  The record's own header no longer says its numbers are the constants'. The Description asks for that file, and it is
  now on the Files line. The four test files now read `TUNE_STYLES.hymn` (as `HYMN` in `tuneTables.test.ts` and
  `tuneMaker.test.ts`, the real record past the files' partial mocks). No expectation changed. Four test titles and
  two comments that named a deleted constant now name the field. Proof by read and the type check:
  - no reader of the thirteen is left in `src/` or `scripts/`;
  - `npm run build:types` clean;
  - `npm run lint` 0 errors (the same 4 warnings);
  - the Verification's four files, 617 tests, all pass, with `tuneSweep.test.ts` still at 137.

  All six files were already unformatted by Prettier at HEAD and were not reformatted. task-reviewer: APPROVE with four
  nits:
  - the Files line, answered here;
  - a comment in `tuneSweep.test.ts` that didn't parse, reworded;
  - the ticks and the plan's Status line, both written;
  - the odds-sum cases in `tuneTables.test.ts` repeating `tuneStyles.test.ts`. That one is not acted on: it was there
    before, and pruning is Crawford's call.

  Second review: APPROVE with two nits. `tuneStyles.ts` is now on the Files line. The docs that still name the
  deleted constants (`MELODY_SYSTEM.md`, `TUNE_SHEET.md`) are Task 23's.

### Checkpoint: the style record
- [x] `npm run build:types`, `npm run lint` clean; the focused tests of spec's command pass.
- [x] `npm run sketch:tunes` and `sketch:chords`: their four files against the baseline, no difference.
- [x] Reviewed with him before Phase 3, or carried on if he has said to.

**Review of Tasks 5 to 10 (2026-12-21):** APPROVE, nothing required. Acted on, in b4b98878, all three Considers and both
nits:
- **Read-only record.** Every `TuneStyle` field is `readonly`, and `TUNE_STYLES` is `as const satisfies` (spec §4).
  `tuneStyles.test.ts` proves it with `@ts-expect-error` writes to copies; the type check failed on them before.
- **Hymn's numbers in one home.** `tuneTables.test.ts`'s "the tune numbers" and `tuneMaker.test.ts`'s window check
  move to `tuneStyles.test.ts`. The odds-sum cases are dropped.
- **Hymn-only places on record.** Spec §7.3 names the three places that hold only for Hymn's numbers: the sweep's
  `breath` check, `octaveShift` and `octaveNear`.
- **The nits.** Task 5's made-up style is the file's mocked one, and two stale comments are fixed.

Not acted on: the two value checks inside behaviour cases in `tuneMaker.test.ts` (the kind order, the swap share) stay,
as each states its own case's assumption.

**Done (2026-12-21), at b4b98878:**
- `npm run build:types` is clean, and `npm run lint` has 0 errors (the same 4 warnings).
- The spec's focused files that exist (all but `tuneBars.test.ts`, Task 18's) pass, 1029 tests over seven files with
  `tuneStyles.test.ts`.
- `npm run sketch:tunes` and `sketch:chords` both exit 0. `tune-sweep.md`, `tune-sweep-trench.md`,
  `tune-sweep-polar-low.md` and `chord-sweep.md` match the baseline byte for byte (`cmp`).

The review box ticked on his word (2026-12-21).

---

### Phase 3: The song's character (`character`)

- [x] **Task 11: `songSingers.ts` — `tunesFor` and `tunesOf` take a style a type**

  **Description:** `tunesFor(where, written, styles)` and `tunesOf(where, writtenByType, styles)` take
  `Partial<Record<TuneType, TuneStyle>>` (required) and write each type in its own; a type with a written
  progression and no style throws. `tunesMemo`'s key gains each type's style id (ruling 4). `songFrom`
  (`src/engine/songForm.ts`) and `songTunes` hand Hymn for every type until Task 12. `scripts/sketch/tunes.harness.ts`'s
  cost run calls `tunesFor` and gains the argument.

  **Proof:** RED test — `src/engine/songSingers.test.ts`: `tunesFor` handed a made-up style for the bridge alone
  writes the bridge in it and the verse and chorus in Hymn; `tunesOf` at one world, place and written progressions
  with two styles gives two writings; a written type with no style throws.

  **Acceptance criteria:**
  - [x] Each type's tune is written in the style handed for it (§1.3, §5.1 rows 5 and 7).
  - [x] The memo tells two styles apart at one world, place and progression.
  - [x] Existing `tunesFor` and `tunesOf` calls gain the argument and pass with their expectations untouched.

  **Mutants:** `tunesFor` writes every type in the verse's style (fails); the memo key without the style (the
  two-writings test fails); a missing style falls back to Hymn (the throw test fails).

  **Verification:** `npx vitest run src/engine/songSingers.test.ts src/engine/songForm.test.ts`

  **Dependencies:** Task 8.

  **Files:** `src/engine/songSingers.ts`, `src/engine/songSingers.test.ts`, `src/engine/songForm.ts`,
  `scripts/sketch/tunes.harness.ts`

  **Estimated scope:** M

  **Done (2026-12-21):** `tunesFor` and `tunesOf` take a required `styles` (the new `TuneStyles`,
  `Partial<Record<TuneType, TuneStyle>>`), and each type is written in its own style. A type whose progression has
  roles and no style throws, naming the type. A type with no progression, or none with roles, needs no style, as it
  writes no tune. `tunesOf`'s memo key gains `@<style id>` on each written type (ruling 4). One stand-in,
  `HYMN_EVERY_TYPE` in `songSingers.ts`, is what `songFrom`, `songTunes` and the harness's cost run hand until Task 12.
  `songFrom` and `songTunes` hand the same styles, so they still share one memo entry. Proof:
  - five RED tests in `songSingers.test.ts`, under a mocked made-up style beside Hymn (as `tuneMaker.test.ts`'s). Four
    failed before the change, for the right reasons; the fifth (no style needed where no tune is written) held then and
    holds now;
  - all three mutants were made and caught. Writing every type in the verse's style fails the bridge-alone and
    verse-alone tests, the memo key without the style fails the two-writings test, and a fallback to Hymn fails the throw
    test. All three were put back;
  - the existing `tunesFor` calls (nine) gain `HYMN_EACH` only, with no expectation changed. No test called `tunesOf`
    directly. It is imported as `tunesOfMemo`, as a describe keeps a local `tunesOf` of its own;
  - the Verification's two files pass, 547 tests;
  - `npm run build:types` is clean (app and sketch);
  - `npm run lint` has 0 errors (the same 4 warnings).

  task-reviewer: APPROVE with four nits:
  - the mock's comment was copied from `tuneMaker.test.ts`. Reworded;
  - the local `tunesOf` hid the import. Fixed by the alias, not by renaming the existing helper (§5.1);
  - the ticks, written here;
  - **a plan gap for Task 12:** the harness now names `HYMN_EVERY_TYPE`, which Task 12 strikes, but Task 12's Files line
    leaves out `scripts/sketch/tunes.harness.ts`. Added to Task 12's Files line on Crawford's word (2026-12-21).

  Second review: APPROVE with two nits. The memo comment now names a progression with no roles, which still keys its
  style (at worst the same tunes under two keys). Not acted on: the verse-alone test checks only the style ids, while
  the chain is pinned by the bridge-alone test and Task 6's absolute test.

- [x] **Task 12: `types/song.ts`, `songForm.ts` — a song carries a character, and it picks the style**

  **Description:** `Song` gains `character: SongCharacter`; `SongSection` gains an optional `character`. `songFrom`
  sets the song's to `'hymn'` and `songOf` copies it. In `songSingers.ts`: `sectionCharacter(song, section)` (the
  section's, else the song's) and `songStyles(song)` (each tune type's style, from the character of the type's first
  section that is no connector, as `firstOf` picks it). `songTunes` hands `songStyles(song)`; `songFrom` hands the
  styles of its own character by the same rule, so the two share one memo entry. Task 11's Hymn stand-ins are struck.
  Hand-made songs in tests gain `character: 'hymn'` where the type check asks (Open Question 1).

  **Proof:** RED test — `src/engine/songForm.test.ts`: `songOf(...).character` is `'hymn'`.
  `src/engine/songSingers.test.ts`: `sectionCharacter` on a hand-made song gives a section's own character over the
  song's; `songStyles` on a hand-made song whose bridge carries a made-up character gives the bridge that style and
  the others the song's; `songTunes` after `songOf` writes nothing new (the memo is shared, as today's test of it).

  **Acceptance criteria:**
  - [x] Every song `songOf` gives has `character: 'hymn'`; no section has one (§1.3).
  - [x] A section's character wins over its song's (§5.1 row 6).
  - [x] No file names `TUNE_STYLES.hymn` outside `tuneStyles.ts` and tests.
  - [x] Nothing draws a character: no stream, pin part or `?debug` line is added (§1.3, §1.9).

  **Mutants:** `sectionCharacter` gives the song's always (fails); `songStyles` reads the type's last section
  (fails on a hand-made song with two bridges); `songFrom` omits `character` (the type check and the `songOf` test
  fail).

  **Verification:** `npx vitest run src/engine/songForm.test.ts src/engine/songSingers.test.ts`, then `npm test` for
  the hand-made songs elsewhere.

  **Dependencies:** Task 11.

  **Files:** `src/types/song.ts`, `src/engine/songForm.ts`, `src/engine/songForm.test.ts`,
  `src/engine/songSingers.ts`, `src/engine/songSingers.test.ts`, `scripts/sketch/tunes.harness.ts` (its cost run
  hands `songStyles(song)` once `HYMN_EVERY_TYPE` is struck; added on Crawford's word, 2026-12-21); and
  `character: 'hymn'` on hand-made songs in
  `src/systems/busyRun.test.ts`, `catalogueRun.test.ts`, `chordSweep.test.ts`, `lifecycleSim.test.ts` and
  `src/engine/songForm.fallback.test.ts`, where the type check asks.

  **Estimated scope:** M (five files of substance; the fixtures are one line each)

  **Done (2026-12-21):** `Song` gains a required `character` and `SongSection` an optional one. `songFrom` sets the
  song's to `'hymn'` and `songOf` copies it through its spread. `songSingers.ts` gains `sectionCharacter` (the
  section's, else the song's) and `songStyles` (each type's style from the character of its first section that is no
  connector, and the song's for a type it does not play), through `styleOf`. `songTunes` hands `songStyles(song)`.
  `songFrom` hands `songStyles` of its plans, before any connector is laid in, so the two key the memo alike.
  `HYMN_EVERY_TYPE` is struck, and the harness's cost run hands `songStyles(song)`. Proof:
  - eight RED tests. Two are in `songForm.test.ts`: every grid song is `'hymn'` with no section's own, and a pinned song
    too. Six are in `songSingers.test.ts`, under the mocked made-up style: `sectionCharacter` both ways round; a bridge
    of the made-up character gets that style; the first section that is no connector is read (a connector bridge
    first, a Hymn bridge last); a type the song lacks takes the song's; `songTunes` writes in `songStyles`' styles;
    and `songTunes` after `songOf` writes nothing new, counted on `writeTune` wrapped in a pass-through `vi.fn`. Seven
    failed before the change, for the right reasons. The memo test held then and holds now, as both sides handed Hymn;
  - all three mutants were made and caught. `sectionCharacter` giving the song's always fails four tests. Reading the
    type's last section fails the first-section test, and so does dropping the connector filter. `songFrom` without
    `character` fails the type check and both `songOf` tests. An extra mutant, `songFrom` handing a made-up character,
    fails the memo test (18 writes, then 11 after the review's rework, against 9). All were put back;
  - `character: 'hymn'` added to the hand-made songs in `busyRun.test.ts` (2), `catalogueRun.test.ts` (10),
    `lifecycleSim.test.ts` (3), `songForm.test.ts` (1) and `songSingers.test.ts` (1). `chordSweep.test.ts` and
    `songForm.fallback.test.ts` build no `Song`, so the type check asked nothing there;
  - the Verification's two files pass, 555 tests. `npm test`: 398 files and 17,304 tests pass, with 1 skipped and the
    known `onTaskUpdate` worker timeout (backlog 66), which was there before;
  - `npm run build:types` is clean (app and sketch);
  - `npm run lint` has 0 errors (the same 4 warnings).

  task-reviewer: APPROVE with three nits:
  - **the memo test depended on test order.** `tunesMemo` empties at 256 entries, so an emptying between `songOf` and
    `songTunes` would fail it. Fixed: each song's `songTunes` is now read straight after its own `songOf`;
  - the memo test cannot tell the two rules apart while every section is Hymn's. It guards the memo key only. Not acted
    on, as nothing in this phase can tell them apart;
  - the ticks, written here.

  Second review: APPROVE with three nits. Not acted on: the same rule point; the `writeTune` spy keeping its calls for
  the file's run (the suite runs, and the memo holds the same tunes); and the ticks.

### Checkpoint: the character
- [x] `npm run build:types`, `npm run lint`, `npm test` clean (note any failure that was there before).
- [x] `npm run sketch:tunes`: three files against the baseline, no difference.

**Review of Tasks 11 and 12 (2026-12-21):** APPROVE, nothing required. Crawford had both Considers and both nits acted
on:
- **The style for every type, checked by the type check.** After Task 12, every caller handed all three styles, so
  Task 11's `Partial` styles and the throw for a missing one were reached only by tests. `TuneStyles` is now
  `Record<TuneType, TuneStyle>`. The throw, the memo key's `?? '-'`, and the two cases that tested the throw and
  "needs no style" are gone. This departs from Task 11's Description ("a type … with no style throws"): ruling Q2
  is now enforced when the code compiles, not when it runs. Proof: a case in `songSingers.test.ts` calls `tunesFor`
  and `tunesOf` with no bridge style under `@ts-expect-error`. `npm run build:types` failed on it before the change,
  with two unused directives.
- **The shared memo goes on record for phase 3.** Spec §7.3 gains a bullet: `songFrom` reads its styles from plans
  that carry no character, so the memo is shared only until a section carries one. `sameSong` is noted there too.
- **The nits.** The "first section" case drops its bridge connector, as no connector is a tune type
  (`CONNECTOR_TYPES`). The `songStyles` bridge case goes, as the `songTunes` case covers it end to end.

**Done (2026-12-21), at b1f0edbb:**
- `npm run build:types` is clean (app and sketch), and `npm run lint` has 0 errors (the same 4 warnings).
- `npm test`, run twice: 398 files, 17,302 tests pass and 1 is skipped, with no failed test. Each run exits 1 on one
  unhandled error, the known `onTaskUpdate` worker timeout (backlog 66), which was there before.
- `npm run sketch:tunes` exits 0 under both projects. `tune-sweep.md`, `tune-sweep-trench.md` and
  `tune-sweep-polar-low.md` match the baseline byte for byte (`cmp`).

---

### Phase 4: Cells as beats (`cells`)

- [x] **Task 13: `tuneCells.ts` — `cellNotes`, and every reader of a cell through it**

  **Description:** New pure `src/data/tuneCells.ts` with `cellNotes(cell)`: the cell's notes in order, each its
  first slot and its length, read off today's flat row. Its readers move to it: `noteCount` and `rows` (inside
  `writeBody`) in `tuneMaker.ts`; `SHORTEST_NOTE_SLOTS` in `src/data/bands/singer.ts` (still over every cell of
  `TUNE_CELLS`, §1.2); the statement count in `tuneSweep.ts` (line 1171).

  **Proof:** RED test — `src/data/tuneCells.test.ts`: `cellNotes` gives each of the ten cells the starts and
  lengths of the spec's table (§1.4), for example `dotted` → slots 0, 6, 8, 12 with lengths 6, 2, 4, 4.

  **Acceptance criteria:**
  - [x] `cellNotes` gives every cell's starts and lengths (§1.4, §5.1 row 8).
  - [x] No file but `tuneCells.ts` and `tuneTables.test.ts` reads a cell's row directly.
  - [x] `singer.test.ts` passes unmodified. `tuneMaker.test.ts`, `tuneSweep.test.ts` and `tuneStyles.test.ts` pass
    with only their reads of a cell's row moved to `cellNotes`, every expectation as it was (Crawford's ruling,
    2026-12-21: so Task 14's flip leaves them unmodified).

  **Mutants:** `cellNotes` starts every note at 0 (fails); drops the last note (fails; `singer.test.ts` and the
  maker's tests fail too).

  **Verification:** `npx vitest run src/data/tuneCells.test.ts src/engine/tuneMaker.test.ts src/data/bands/singer.test.ts src/systems/tuneSweep.test.ts`

  **Dependencies:** Task 4. (Independent of Phases 2 and 3 but for sharing `tuneMaker.ts`; built after them.)

  **Files:** `src/data/tuneCells.ts`, `src/data/tuneCells.test.ts`, `src/engine/tuneMaker.ts`,
  `src/data/bands/singer.ts`, `src/systems/tuneSweep.ts`; and, by Crawford's ruling, `src/engine/tuneMaker.test.ts`,
  `src/systems/tuneSweep.test.ts`, `src/data/tuneStyles.test.ts` (their cell reads only)

  **Estimated scope:** M

  **Done (2026-12-21):** `cellNotes(name)` in the new `src/data/tuneCells.ts` gives a cell's notes as `CellNote`s, each
  its first slot and its length. `noteCount` and `writeBody` read it (the statement rows are `CellNote[]`, so `place`
  reads `row[i].slot` and `row[i].slots`); `SHORTEST_NOTE_SLOTS` reads every cell of `TUNE_CELLS` through it; the
  sweep's `shape` check counts through it. `tuneCells.test.ts` writes every cell's starts and lengths out by hand from
  §1.4 (RED first: the file did not exist). The review found the plan at odds with itself: `tuneMaker.test.ts` (seven
  reads), `tuneSweep.test.ts` (one) and `tuneStyles.test.ts` (one) read flat rows, so Task 14's flip would break them
  while Task 14 says they pass unmodified. Crawford ruled they move to `cellNotes` here, expectations as they were; the
  criterion, the Files line and spec §5.1 record it. Mutants: every start at 0 failed 31 tests (`cellNotes`' eleven and
  the maker's); the last note dropped failed `cellNotes`' eleven, 38 of the maker's and 33 of the sweep's, but not
  `singer.test.ts`, as the plan said it would: `dotted` and `push` keep a 2 that is not their last note, so the
  shortest note stays 2. The verification files pass with `tuneStyles.test.ts`, `build:types` is clean and `lint` has 0
  errors (the same 4 warnings).

- [x] **Task 14: `tuneTables.ts` — the ten cells as groups of beats**

  **Description:** `TuneGroup` and `TuneCell = readonly TuneGroup[]` in `src/data/tuneTables.ts`; the ten cells
  converted by the spec's table (§1.4), each today's row cut at slot 8. `cellNotes` reads the groups. In
  `tuneCells.ts`: `TUNE_SLOTS_PER_BEAT`, worked out as `TUNE_SLOTS_PER_CHORD / BEATS_PER_MEASURE`, and
  `meterGroups(beats)`, `[2, 2]` for four and a throw for any other count (ruling 6). `tuneTables.test.ts` is
  rewritten for the shape. No literal 4 or 16 is written (§1.7).

  **Proof:** RED test — `src/data/tuneTables.test.ts`: each cell's groups, in beats, are
  `meterGroups(BEATS_PER_MEASURE)`; every group adds to whole beats. `src/data/tuneCells.test.ts`: `meterGroups(4)`
  is `[2, 2]`; `meterGroups(3)`, `(5)` and `(6)` throw. Task 13's `cellNotes` test passes unmodified on the new shape.

  **Acceptance criteria:**
  - [x] The ten cells are the spec's table exactly; no cell is added (§1.4, §3).
  - [x] `cellNotes` gives the same starts and lengths as before the flip (Task 13's test, unmodified).
  - [x] `tuneMaker.test.ts`, `singer.test.ts` and `tuneSweep.test.ts` pass unmodified.

  **Mutants:** `lilt` written `[[6, 2, 6, 2]]` (the groups test fails); `meterGroups(6)` answers `[2, 2, 2]` (the
  throw test fails); `cellNotes` restarts each group's slots at 0 (Task 13's test fails).

  **Verification:** `npx vitest run src/data/tuneTables.test.ts src/data/tuneCells.test.ts src/engine/tuneMaker.test.ts src/data/bands/singer.test.ts src/systems/tuneSweep.test.ts`

  **Dependencies:** Task 13.

  **Files:** `src/data/tuneTables.ts`, `src/data/tuneTables.test.ts`, `src/data/tuneCells.ts`,
  `src/data/tuneCells.test.ts`

  **Estimated scope:** M

  **Done (2026-12-21):** `TuneGroup` and `TuneCell = readonly TuneGroup[]` in `tuneTables.ts`, and the ten cells
  written as groups by §1.4's table, each today's row cut at slot 8. `cellNotes` runs its slot on across the groups.
  `tuneCells.ts` gains `TUNE_SLOTS_PER_BEAT` (`TUNE_SLOTS_PER_CHORD / BEATS_PER_MEASURE`) and `meterGroups`, which
  answers `[beats / 2, beats / 2]` for `BEATS_PER_MEASURE` and throws for any other count (ruling 6); no literal 4 or
  16 is written. `tuneTables.test.ts` reads the groups: each group adds up to whole beats, and a cell's groups in beats
  are `meterGroups(BEATS_PER_MEASURE)`, which takes the place of "a note starts on the chord middle"; its other cases
  read the groups run together. RED first: `meterGroups` did not exist and the flat rows failed the groups test.
  Mutants: `lilt` as `[[6, 2, 6, 2]]` failed `lilt`'s groups test; `meterGroups(6)` answering `[2, 2, 2]` failed the
  throw case for 6; `cellNotes` restarting each group at slot 0 failed all eleven of Task 13's tests. Task 13's test,
  `tuneMaker.test.ts`, `singer.test.ts` and `tuneSweep.test.ts` pass unmodified (517 tests in the verification files);
  `build:types` is clean and `lint` has 0 errors (the same 4 warnings). The review approved with nothing to fix.

- [x] **Task 15: `tuneCells.ts`, `tuneSweep.ts` — the strong beat**

  **Description:** `strongBeats(beats)` in `tuneCells.ts`: the first beat of each of `meterGroups(beats)`, from 0.
  The sweep's `grid` check (`tuneSweep.ts` line 1114) reads "across its chord's middle" as "across a strong beat":
  a note is faulted where it starts before a strong beat's first slot (`beat × TUNE_SLOTS_PER_BEAT`) and ends after
  it. The check's comment and its fault text say "a strong beat". `POSITIONS` (line 210) is not touched (§7.4).

  **Proof:** RED test — `src/data/tuneCells.test.ts`: `strongBeats(4)` is `[0, 2]`. `src/systems/tuneSweep.test.ts`:
  the `grid` check faults a hand-made note at slot 6 of 4 slots, and passes one at slot 2 of 6 slots (across a beat,
  inside its group).

  **Acceptance criteria:**
  - [x] `strongBeats(4)` is `[0, 2]` (§1.4, §5.1 row 9).
  - [x] The `grid` check reads `strongBeats`, and names no 8 and no `TUNE_SLOTS_PER_CHORD / 2`.
  - [x] The sweep's existing `grid` tests pass with their expectations untouched, but for the fault's wording.

  **Mutants:** `strongBeats` gives `[0]` (the unit test fails, and the slot-6 note passes: fails); the check tests
  every beat, not strong ones (the slot-2 note is faulted: fails).

  **Verification:** `npx vitest run src/data/tuneCells.test.ts src/systems/tuneSweep.test.ts`

  **Dependencies:** Tasks 9 and 14.

  **Files:** `src/data/tuneCells.ts`, `src/data/tuneCells.test.ts`, `src/systems/tuneSweep.ts`,
  `src/systems/tuneSweep.test.ts`

  **Estimated scope:** S

  **Done (2026-12-21):** `strongBeats` in `tuneCells.ts` gives the first beat of each of `meterGroups(beats)`, from 0.
  `tuneSweep.ts` works out `STRONG_SLOTS` once, `strongBeats(BEATS_PER_MEASURE)` times `TUNE_SLOTS_PER_BEAT`, and the
  `grid` check faults a note that starts before one and ends after it; its comment, the checks' doc line and its fault
  text say "a strong beat". `POSITIONS` is untouched. RED first: `strongBeats` did not exist, and the fault still read
  "crosses the middle". The new sweep test sits beside the existing `grid` test: a note at slot 6 of 4 slots is faulted
  "crosses a strong beat", one at slot 2 of 6 slots fails nothing. Mutants: `strongBeats` answering `[0]` failed its
  unit test, the new sweep test and the existing `across` case; the check reading every beat faulted the slot-2 note.
  The existing `grid` tests pass untouched (154 tests in the verification files); `build:types` is clean and `lint` has
  0 errors (the same 4 warnings). The review approved with nothing to fix; its nit for Task 23: `TUNE_SHEET.md` line
  395 still says `grid` faults a note "across its chord's middle".

**Review of Tasks 13 to 15 (2026-12-21):** APPROVE, nothing required. Crawford had both Considers and all three nits
acted on:
- **A beat of the chord.** `TUNE_SLOTS_PER_BEAT`'s comment says it is a beat at a hold of 1: at a hold of 2 or 4 a
  chord is that many measures, so its "beat" is 2 or 4 beats of the clock. Slice C's holds and lengths sit beside it.
- **The middle on record for the meter work.** Spec §7.3 gains a bullet: `tuneMaker.test.ts`'s "its side of the
  middle" case and the sweep's `breath` check still read the chord's middle, which is the strong beats only in four.
- **The nits.** `tuneTables.test.ts` drops the "whole beats" case and the "filling a chord" sum, which the groups
  case holds (a group of part of a beat, or of none, cannot equal the measure's; the measure's groups fill a chord).
  The sweep's fault wording is checked on the existing `across` case, and the new case keeps only the note across a
  beat inside its group. `statementOf` in `tuneSweep.test.ts` reads each note's slot from `cellNotes`.

Mutants for the moved checks: `walk`'s second group as `[4, 4, 2]` failed the groups case; the fault's wording put
back to "crosses the middle" failed the `across` case. Both put back. No expectation changed: 521 tests in the six
focused files (531 less the ten "whole beats" cases); `build:types` clean, `lint` 0 errors (the same 4 warnings).

### Checkpoint A: Slice A complete — STOP, his PR
- [x] `npm run build:types`, `npm run lint`, `npm test`, `npm run build` clean.
- [x] All four sweeps run; the six files against the baseline (`git diff --no-index`): no difference (spec §5.2). The
      comparison's output shown to him. A difference is a fault fixed before the PR.
- [x] Look: `npm run dev`, Kryndara's link (`?seed=kr1nd4ra&x=12&y=68`); the world starts and a singer sings.
- [x] No literal 4 or 16 for a beat or a bar was added (a read of the slice's diff, §1.7).
- [x] His review, his push, his PR, his merge (PR #711). Slice B starts from `main` after it.

**Review of Tasks 13 to 15, a second time (2026-12-21, a fresh session):** APPROVE, nothing required. Its three nits
were acted on in e424f401: `tuneTables.test.ts`'s even-slot case reads the starts from `cellNotes`, `tuneCells.test.ts`
drops the `dotted` case that its `it.each` row already holds, and the Status line was brought up to date.

**Done (2026-12-21), at e424f401:**
- `npm run build:types` is clean (app and sketch), and `npm run lint` has 0 errors (the same 4 warnings).
- `npm test`: 399 files, 17,318 tests pass and 1 is skipped, with no failed test. The run exits 1 on one unhandled
  error, the known `onTaskUpdate` worker timeout (backlog 66), which was there before.
- `npm run build` is clean (the usual chunk-size and dynamic-import warnings).
- `npm run sketch:songs`, `sketch:busy`, `sketch:chords` and `sketch:tunes` exit 0. `song-run.md`, `busy-run.md`,
  `chord-sweep.md`, `tune-sweep.md`, `tune-sweep-trench.md` and `tune-sweep-polar-low.md` each against
  `scripts/sketch/out/baseline/`: `git diff --no-index` prints nothing and exits 0.
- The look (headless Chrome on the dev server, `?debug`, 90 s): the world powers on with 12 of 12 out; in the intro
  the sings line reads `rest`; from bar 1 of the chorus (56 s) it reads `sings Solar Tide chorus a 1/3`, and on the
  fuller pass `chorus A 2/3 · Azure Seeker harmony`. No console error. The HUD showed underruns and a clock at x0.82,
  as the four sweeps were running on every core at the time; not a finding.
- No literal 4 or 16 for a beat or a bar: the slice's added `src/` and `scripts/` lines read; every 4 and 16 is a cell,
  a Hymn value moved to the record, or a test's.

---

### Phase 5: Start a song at a place (Slice B, `feature/audio-groundwork-start`)

- [x] **Task 16: `songForm.ts` — `laySongAt`, a section laid at any place**

  **Description:** `laySongAt(place, start, env, roster): SongState` in `src/engine/songForm.ts`, where `place` is a
  song number and a section number: `layOut` behind a public name, `layOut` staying private. `openSong` becomes
  `laySongAt(openingPlace(env), start, env, roster)`. The pin rides in the env and still changes what the song is
  (§1.5).

  **Proof:** RED test — `src/engine/songForm.test.ts`: for every place of a world's opener and its next song,
  `laySongAt` on the start `stepSong` reaches that section at equals the `SongState` `stepSong` gives there, walked
  from `openSong`; one past a song's last section is its break, nobody out.

  **Acceptance criteria:**
  - [x] `laySongAt` at each place equals the step's own laying there, starts aligned (§1.5, §5.1 row 11).
  - [x] `laySongAt` one past the last section gives the gap: no groups, no singers.
  - [x] `openSong`'s existing tests pass unmodified.

  **Mutants:** `laySongAt` ignores the section number (fails from place 1 on); ignores the song number (fails on the
  next song); `openSong` lays place 0 under a pin (an existing pin test fails).

  **Verification:** `npx vitest run src/engine/songForm.test.ts`

  **Dependencies:** Checkpoint A merged (branch point only).

  **Files:** `src/engine/songForm.ts`, `src/engine/songForm.test.ts`

  **Estimated scope:** S

  **Done (2026-12-21):** `laySongAt(place, start, env, roster)` in `songForm.ts` is `layOut` behind a public name,
  `layOut` staying private; `openSong` is `laySongAt(openingPlace(env), start, env, roster)`. The place comes from the
  argument and the song from the env, so a pin still changes what the song is. RED first: `laySongAt` did not exist.
  The new test walks `stepSong` from `openSong` on 7 through song 1's break, at 60 and 150 BPM, and `laySongAt` at each
  state's place and start equals that state; a second case lays one past song 0's and song 1's last section and gets
  the break, `gapBars` long, no groups, no singers. Mutants: `laySongAt` laying section 0 failed from place 1 on;
  laying song 0 failed on the next song; `openSong` laying place 0 failed 22 existing pin tests. All put back. 386
  tests in `songForm.test.ts` pass, no expectation changed; `build:types` clean, `lint` 0 errors (the same 4
  warnings). Reviewed twice, APPROVE. The first review's nit acted on (the test's comment no longer claims an ending
  in the walk); the second's two nits not: `laySongAt` does not check its place, as `layOut` never did and the spec
  asks no check, and the break laid on 40 is a start the break does not read.

- [x] **Task 17: `spawnSystem.ts` — `generateSongStartAt`, each robot's start at a place**

  **Description:** `generateSongStartAt(noiseMap, env, place)` in `src/systems/spawnSystem.ts` takes the env
  `generateSongStart` takes (tempo, world key, start measure, bands, a pin where there is one) and a place, lays it
  with `laySongAt`, and gives what `generateSongStart` gives: the entries, the laid section with roster indices, the
  song's number. `generateSongStart` becomes it at `openingPlace(env)`. It works things out only: no store write, no
  engine call (§1.5).

  **Proof:** RED test — `src/systems/spawnSystem.songStart.test.ts`: at `openingPlace(env)` it equals
  `generateSongStart` for the same env; at a song's first chorus the robots `outOn` gives on the start bar are Active
  at 100 with `runEnd`'s exit, and the rest Docked with `entranceOf`'s entrance where they have one; one past the
  last section nobody is Active.

  **Acceptance criteria:**
  - [x] A place in the middle of a song gives each robot's start by the step's own rule (§1.5, §5.1 row 10).
  - [x] The break gives twelve Docked robots.
  - [x] `generateSongStart`'s existing tests, the pinned song 2 section 3 start among them, pass unmodified.

  **Mutants:** `generateSongStartAt` lays `openingPlace(env)` whatever the place (the chorus test fails); reads
  `outOn` on bar 0, not the start bar (fails with a non-zero start measure, which the test uses); gives an out robot
  no exit (fails).

  **Verification:** `npx vitest run src/systems/spawnSystem.songStart.test.ts src/systems/spawnSystem.test.ts`

  **Dependencies:** Task 16.

  **Files:** `src/systems/spawnSystem.ts`, `src/systems/spawnSystem.songStart.test.ts`

  **Estimated scope:** S

  **Done (2026-12-21):** `generateSongStartAt(noiseMap, env, place)` in `spawnSystem.ts` lays the place with
  `laySongAt`, the pin and bands riding in the env, and gives the entries, the section by roster index and the song's
  number; `generateSongStart` is it at `openingPlace(env)`. The env and the result are named (`SongStartEnv`,
  `SongStart`), the same shapes as before. It works things out only. RED first: `generateSongStartAt` did not exist.
  Three new tests: at `openingPlace(env)` it equals `generateSongStart`, plain, in Trench's bands and under two pins;
  at the first chorus of songs 0 and 1, on start bar 37 at 60 and 120 BPM in 30 worlds, the section is `laySongAt`'s
  and each robot `outOn` gives is Active at 100 with `runEnd`'s exit, the rest Docked at the seeded level with
  `entranceOf`'s entrance; one past the last section of songs 0 and 1 gives no groups, no singers, twelve Docked and
  the next song's entrances. Mutants: laying `openingPlace` whatever the place failed the chorus and break tests;
  `outOn` on bar 0 failed the chorus test; no exit for an out robot failed it. All put back. 339 tests in the two
  files pass, no existing test changed beyond its imports; `build:types` clean, `lint` 0 errors (the same 4 warnings).
  Reviewed twice, APPROVE. Acted on: `StartSection`'s comment no longer calls it the opener's first; a tally that
  always equalled another left the chorus test. Not acted on: the identity test passes by construction (§5.1 asks for
  it, and it holds the two together); no start on a borrower place (`laySongAt`'s, Task 16, and no criterion asks).

  **Checkpoint review of Tasks 16 and 17 (2026-12-21, APPROVE), acted on:** the chorus and break tests read the start
  against the step's helpers, so a case now steps a start at a chorus and at the break once with `stepSongLifecycle`
  (30 worlds, songs 0 and 1, 20, 60 and 200 BPM) and finds no move changed and the song the same: the start checked
  against the step itself. It kills three mutants (no exit, `outOn` on bar 0, no forecast); laying `openingPlace`
  whatever the place lives under it, as the chorus test kills that. `generateSongStartAt`'s env is `env`, the form's
  `songEnv` (it was `start`, a measure's name next door); `generateSongStart` hands `openingPlace` its env as it is,
  so `songEnvOf` runs once.

### Checkpoint B: Slice B complete — STOP, his PR
- [x] `npm run build:types`, `npm run lint`, `npm test`, `npm run build` clean.
- [x] All four sweeps against the baseline: no difference, shown to him.
- [x] Look: `npm run dev`, Kryndara's link; the world starts on its opener as before.
- [x] His review, his PR, his merge. Slice C starts from `main` after it.

**Done (2026-12-21), at fdabeb49:**
- `npm run build:types` is clean (app and sketch), and `npm run lint` has 0 errors (the same 4 warnings).
- `npm test`: 399 files, 17,325 tests pass and 1 is skipped. One test failed on time alone: `songMap.test.ts`'s
  "has two, three or four points … under every theme and at every place" ran past its 5 s limit in the full run. Alone,
  the file passes 66 of 66, that test in 3.0 s. The slice does not touch `songMap.ts` or its test. The run also
  shows the known `onTaskUpdate` worker timeout (backlog 66), twice.
- `npm run build` is clean (the usual chunk-size and dynamic-import warnings).
- `npm run sketch:songs`, `sketch:busy`, `sketch:chords` and `sketch:tunes` exit 0. `song-run.md`, `busy-run.md`,
  `chord-sweep.md`, `tune-sweep.md`, `tune-sweep-trench.md` and `tune-sweep-polar-low.md` were written fresh. Each was
  checked against `scripts/sketch/out/baseline/`: `git diff --no-index` prints nothing and exits 0, and `cmp` finds them
  identical.
- The look (headless Chrome on the dev server, `?debug`, 90 s): 12 of 12 probes are active. The world opens on song 0,
  intro 1/7, and the sings line reads `rest`. From the chorus (53 s) it reads `sings Solar Tide chorus a 1/3`, and on
  the fuller pass `chorus A 2/3 · Azure Seeker harmony`, as at Checkpoint A. No console error.

---

### Phase 6: A length on every chord (Slice C, `feature/audio-groundwork-lengths`)

- [x] **Task 18: `tuneBars.ts` — `Written.lengths`, and where a measure falls**

  **Description:** `Written` (`src/types/song.ts`) gains an optional `lengths`: one whole number a role, in holds.
  In `src/engine/tuneBars.ts`: `chordLengths(section)` (the section's `written.lengths`, else a 1 a chord),
  `holdsIn(section)` (their sum) and `placeIn(section, laid, measure)`, the chord a measure plays and the bar inside
  that chord counted from the chord's first bar. `chordPlaceIn` becomes `placeIn(...).chord`, its section argument
  widened to `{ chords, written?: { lengths? } }`. Nothing writes a length (§1.6). New test file.

  **Proof:** RED test — `src/engine/tuneBars.test.ts` (new): with lengths `[2, 1, 1]` and `[4, 1]` at holds 1, 2
  and 4, `placeIn` gives the chord and the bar inside it on every measure of two passes (for `[2, 1, 1]` at hold 2:
  chord 0 for bars 0 to 3 with bars-inside 0 to 3, chord 1 for 4 and 5, chord 2 for 6 and 7, then round again);
  `holdsIn` is 4 and 5; with no lengths every answer equals the one for `[1, 1, …]`; before the section's first bar,
  its first chord, bar 0. And `chordInSection` (`songForm.ts`) on a hand-made section with `[2, 1, 1]` gives the
  first chord for two holds.

  **Acceptance criteria:**
  - [x] `placeIn` and `holdsIn` read the lengths; absent, each is 1 (§1.6, §5.1 rows 12 and 13).
  - [x] `chordPlaceIn`'s existing callers (`hudLines.ts`, `songForm.ts`, `songSingers.ts`, `tuneSweep.ts`) are
        untouched and its existing tests pass unmodified.
  - [x] No memo key, pin form or label of a `Written` changes (§1.6).

  **Mutants:** `placeIn` divides by the hold and ignores lengths (fails); the bar inside a chord taken as
  `(measure − start) mod hold` (fails on the long chord's second hold); `holdsIn` gives `chords.length` (fails).

  **Verification:** `npx vitest run src/engine/tuneBars.test.ts src/engine/tuneMaker.test.ts src/engine/songForm.test.ts`

  **Dependencies:** Checkpoint B merged (branch point only).

  **Files:** `src/types/song.ts`, `src/engine/tuneBars.ts`, `src/engine/tuneBars.test.ts`,
  `src/engine/songForm.test.ts`

  **Estimated scope:** M

  **Done (2026-12-21):** `Written` has an optional `lengths`, and nothing writes one. `tuneBars.ts` has
  `chordLengths` (a 1 for each chord with no length written, a short list included), `holdsIn` (their sum) and
  `placeIn`. `placeIn` wraps a pass at `holdsIn × hold` and walks each chord's `length × hold` bars, so the bar is
  counted from the chord's first bar. `chordPlaceIn` is now `placeIn(...).chord`, and its section is a
  `PlaceSection` (`{ chords, written?: { lengths? } }`). RED first: `placeIn`, `holdsIn` and `chordLengths` did not
  exist, and `chordInSection` ignored a length. Tests: `tuneBars.test.ts` (new, 12 tests) checks `[2, 1, 1]` and
  `[4, 1]` at holds 1, 2 and 4 against an oracle that lays out every bar, over two passes, plus the worked
  `[2, 1, 1]` at hold 2. With no lengths, the answer equals `[1, 1, 1, 1]`'s, on the progression or with none.
  Before the first bar it gives chord 0, bar 0. `songForm.test.ts` gives `chordInSection` a hand-made section of
  three distinct chords from Kryndara's opener, with lengths `[2, 1, 1]`: the first chord plays for two holds at
  each hold. Mutants: dividing by the hold and ignoring the lengths failed 8 tests; the bar inside as
  `(measure − start) mod hold` failed 7; `holdsIn` as `chords.length` failed 8. All were put back. The verification
  command passes 669 tests; `build:types` is clean and `lint` has 0 errors (the same 4 warnings). Reviewed once,
  APPROVE, three nits. Left for Task 19: `chordInSection`'s comment in `songForm.ts`, outside this task's Files,
  still gives the old floor formula. No code to change: the criterion names `tuneSweep.ts` as a `chordPlaceIn`
  caller, but it is not one; the callers are `hudLines.ts`, `songForm.ts` and `songSingers.ts`. Not acted on:
  the "chordPlaceIn is its chord" test holds the identity by construction, and the `chordInSection` test catches
  a slide back to the old formula. Checkpoint B's last box ticked (PR #712).

- [x] **Task 19: `songForm.ts`, `songListing.ts`, `chordSweepTallies.ts` — a section's bars from its holds**

  **Description:** The three places that turn a chord count into bars read `holdsIn(section)` as `sectionBars`'s
  first argument: `barsOf` (`songForm.ts` line 641), the printed bars in `src/systems/songListing.ts` (line 35), and
  a song's bars in `src/systems/chordSweepTallies.ts` (line 254, which reads `written.roles.length` today).
  `sectionBars` keeps its three arguments (§1.6).

  **Proof:** RED test — `src/systems/songListing.test.ts`: a hand-made section with lengths `[2, 1, 1]` and two
  passes lists 8 bars at hold 1 and 16 at hold 2. `src/systems/chordSweep.test.ts`: the song-bars tally of a
  hand-made song with one such section counts the same. `barsOf` is private and reads songs `songOf` built, which
  carry no length: its line is proved by a read and by `songForm.test.ts` passing unmodified.

  **Acceptance criteria:**
  - [x] The listing and the tally count a long chord's holds (§1.6's table, rows 1, 5 and 6).
  - [x] `barsOf` reads `holdsIn` (read).
  - [x] Existing tests of the three files pass unmodified. If a `chordSweep.test.ts` fixture has a `written` and no
        `chords`, that is a finding to stop on, not a fixture to rewrite.

  **Mutants:** the listing reads `chords.length` (fails); the tally reads `roles.length` (fails). `barsOf` on
  `chords.length` survives every test and is caught by the read alone.

  **Verification:** `npx vitest run src/systems/songListing.test.ts src/systems/chordSweep.test.ts src/engine/songForm.test.ts`

  **Dependencies:** Task 18.

  **Files:** `src/engine/songForm.ts`, `src/systems/songListing.ts`, `src/systems/songListing.test.ts`,
  `src/systems/chordSweepTallies.ts`, `src/systems/chordSweep.test.ts`

  **Estimated scope:** M

  **Done (2026-12-21):** `barsOf` (`songForm.ts`), the listing's bars (`songListing.ts`) and a song's bars in the
  sweep's tallies (`chordSweepTallies.ts`, which read `written.roles.length` and now calls `sectionBars`) all pass
  `holdsIn(section)` as `sectionBars`'s first argument. `sectionBars` keeps its three arguments; its first is renamed
  `holds` and its comment says so. `chordInSection`'s comment, left over from Task 18, now names `chordPlaceIn` and
  the lengths in place of the old floor formula. `songListing.ts` exports `sectionLine` for its test alone, as its
  comment says: `songOf` writes no length, so the listing's section is hand-made. RED first: the listing printed
  6 bars for 8, and the tally gave 12 for 16. Tests: `songListing.test.ts` gives a section of Kryndara's opener, cut
  to three chords with lengths `[2, 1, 1]` and played twice, 8, 16 and 32 bars at holds 1, 2 and 4. With no length
  written, it gives the chord count. `chordSweep.test.ts` makes the same section into a song, which tallies 16 bars
  at the sweep's tempo (hold 2) and 32 at 200 BPM. No existing fixture has a `written` without `chords` (every one
  builds its chords from its roles). Mutants: the listing on `chords.length` and the tally on `roles.length` each
  failed their test, and both were put back. `barsOf` was checked by a read. The verification command passes 518
  tests; `build:types` is clean and `lint` has 0 errors (the same 4 warnings). Reviewed twice, APPROVE both times.
  The first review's nits on `sectionBars`'s name and the export's note were acted on. Not acted on: a duplicate
  no-length test (harmless), and the test file's own `sectionLine` copy, which still counts `chords.length`. That
  copy is right for every section `songOf` builds, and the criterion keeps the existing tests unmodified.

- [x] **Task 20: `songSingers.ts` — the singers' pass and bar read the lengths**

  **Description:** `passIndexOn` and `isFullerPass` (lines 301 and 333) count a pass as `holdsIn(section) × hold`;
  `tuneBarOn` and `counterBarOn` (lines 274 and 294) take the chord and the bar inside it from `placeIn`.
  `passIndexOn` and `passLetterOn` widen their section argument as `chordPlaceIn`'s was. The tune still reads a chord
  as 16 slots: on a chord of two holds its notes fall in the first hold and the second is silent (§1.6).

  **Proof:** RED test — `src/engine/songSingers.test.ts`: on a hand-made section with lengths `[2, 1, 1]` at holds
  1, 2 and 4, `passIndexOn` turns to pass 1 on bar `4 × hold`; `isFullerPass` on a hand-made chorus reads the rating
  of that pass's first bar; `tuneBarOn` on the long chord's second hold plays nothing, and on its first hold plays
  what it plays on a chord of one hold.

  **Acceptance criteria:**
  - [x] The pass and the bar inside a chord follow the lengths (§1.6's table, rows 3 and 4, and the three
        bar-inside-a-chord reads).
  - [x] With no lengths every existing test passes unmodified.
  - [x] `tuneBar`, `counterBar` and `cutInBars` are untouched: the tune reads no length.

  **Mutants:** `passIndexOn` on `chords.length × hold` (fails); `tuneBarOn`'s bar as `(measure − start) mod hold`
  (the second hold replays the first: fails); `isFullerPass`'s `passBars` on `chords.length` (fails).

  **Verification:** `npx vitest run src/engine/songSingers.test.ts`

  **Dependencies:** Task 18.

  **Files:** `src/engine/songSingers.ts`, `src/engine/songSingers.test.ts`

  **Estimated scope:** S

  **Done (2026-12-21):** `passIndexOn` and `isFullerPass`'s `passBars` count a pass as `holdsIn(section) × hold`.
  `tuneBarOn` and `counterBarOn` take the chord and the bar inside it from `placeIn`, so a chord two holds long
  sings its sixteen slots in its first hold and is silent in its second. `isSungBar` and `sungBarsOn` read the bars
  through `tuneBarOn`, so they follow too. `passIndexOn` and `passLetterOn` take a `PlaceSection`. The harmony's chord
  still reads `chordPlaceIn`, which already follows the lengths. `tuneBars.ts` is not touched. RED first: a pass
  turned on bar `3 × hold`, the fuller pass read the wrong first bar, and the long chord's second hold replayed its
  first. Tests: `songSingers.test.ts` (7 new) uses a hand-made chorus `IV V vi7` in F with lengths `[2, 1, 1]`. At
  holds 1, 2 and 4, `passIndexOn` turns on bar `4 × hold`; with no lengths it turns on `3 × hold`. `isFullerPass` is
  checked bar by bar over three passes and four maps against the rating of its pass's first bar (both answers
  occur). `tuneBarOn` and `counterBarOn` are checked over two passes against the same section with no lengths: the
  long chord's first hold plays what a chord of one hold plays, its second plays nothing, and the first hold has
  notes. Mutants: `passIndexOn` on `chords.length` failed 4 tests; the bar inside as `(measure − start) mod hold`
  failed 1 in `tuneBarOn` and 1 in `counterBarOn` (the last not named in the plan); `passBars` on `chords.length`
  failed 1. All were put back. The verification command passes 178 tests; `build:types` is clean and `lint` has
  0 errors (the same 4 warnings). Reviewed twice, APPROVE both times. Acted on: a double-quoted test title, a guard
  test's title and comment, and the layout helper now reads `LONG.lengths`. Not acted on: the harmony on a long
  chord's silent second hold (`chairEvents` maps the tune's events, so an empty bar gives an empty harmony), and the
  guard test, which catches no mutant and says so. Both files failed `prettier --check` before this task too.

- [x] **Task 21: `tuneSweep.ts` — the sweep's own recount reads the lengths**

  **Description:** `sectionRead` (lines 365 to 371) counts a pass's bars as `holdsIn(section) × hold` and takes each
  bar's chord and bar-inside from `placeIn`, where it works `chords.length × hold`, `floor(bar ÷ hold) mod chords`
  and `bar mod hold` out for itself. `fullerRow` (line 466) counts a pass's bars the same way. Line 353's
  `16 * inChord` is not touched (§7.4).

  **Proof:** RED test — `src/systems/tuneSweep.test.ts`: `sectionRead` on a hand-made section with lengths
  `[2, 1, 1]` gives `form.length × 4 × hold` bars at each hold, each bar's events those `tuneBarOn` gives on that
  measure. `fullerRow` is private and reads laid songs, which carry no length: its line is proved by a read and by
  the sweep's tests passing unmodified.

  **Acceptance criteria:**
  - [x] The recount's bars and chords are `placeIn`'s (§1.6's table, rows 7 and 8).
  - [x] `fullerRow` reads `holdsIn` (read).
  - [x] The sweep's existing tests pass unmodified.

  **Mutants:** `perPass` on `chords.length` (the bar count fails); the bar's chord as `floor(bar ÷ hold)` (its
  events are filed under the wrong chord: fails). `fullerRow` on `chords.length` survives and is caught by the read.

  **Verification:** `npx vitest run src/systems/tuneSweep.test.ts`

  **Dependencies:** Tasks 18 and 20.

  **Files:** `src/systems/tuneSweep.ts`, `src/systems/tuneSweep.test.ts`

  **Estimated scope:** S

  **Done (2026-12-21):** `sectionRead` counts a pass's bars as `holdsIn(section) × hold` and takes each bar's chord
  and the bar inside it from `placeIn` (laid at bar 0, at the hold read), where it worked `chords.length × hold`,
  `floor(bar ÷ hold) mod chords` and `bar mod hold` out for itself. Its cache key, letter, chord and bar inside, is
  unchanged. `fullerRow` counts a pass's bars as `holdsIn × hold`. `writtenOf`'s `16 * inChord` is not touched
  (§7.4). RED first: the recount gave 9 bars at hold 1 where a pass of `[2, 1, 1]` sung `aaB` has 12. Tests:
  `tuneSweep.test.ts` (1 new) reads `IV V vi7` in F with lengths `[2, 1, 1]`, its tune `writeTune` on the same
  progression with no lengths, sung `aaB`. At holds 1, 2 and 4 it has `3 × 4 × hold` bars. Each bar's pass, letter
  and chord match a layout made by hand, and its events are those `tuneBarOn` plays on that measure. Each event is
  heard on its own chord's notes and stands beside a written note. The long chord's first bar sings at every hold.
  Mutants: `perPass` on `chords.length` failed the bar count; the chord as `floor(bar ÷ hold) mod chords` failed on
  hold 1, bar 1; the bar inside as `bar mod hold` (not named in the plan) failed the events on the long chord's
  silent second hold. All were put back. `fullerRow` on `chords.length` survives, as the plan says, and was checked
  by a read. The verification command passes 139 tests; `build:types` is clean and `lint` has 0 errors (the same 4
  warnings). Reviewed twice, APPROVE both times. Acted on: the first review's nit, which pins that the long chord's
  first bar sings, so the `bar mod hold` catch does not rest on the fixture by chance. Not acted on: the second
  review's nit that the heard-on-its-chord check mostly repeats `sectionRead`'s own spelling (it costs nothing).

### Checkpoint: the lengths
- [x] `npm run build:types`, `npm run lint`, `npm test` clean.
- [x] All four sweeps against the baseline: no difference.
- [x] A read of the 48 chord counts the spec leaves alone (§1.6): none was changed.

**Done (2026-12-21), at 3655b52e:**
- `npm run build:types` is clean (app and sketch), and `npm run lint` has 0 errors (the same 4 warnings).
- `npm test`: 400 files, 17,350 tests pass and 1 is skipped, with no failed test. The run exits 1 on two unhandled
  errors, both the known `onTaskUpdate` worker timeout (backlog 66); the type-check and lint ran beside it.
- `npm run sketch:songs`, `sketch:busy`, `sketch:chords` and `sketch:tunes` exit 0. `song-run.md`, `busy-run.md`,
  `chord-sweep.md`, `tune-sweep.md`, `tune-sweep-trench.md` and `tune-sweep-polar-low.md` each against
  `scripts/sketch/out/baseline/`: `git diff --no-index` exits 0 and `cmp` finds them the same, byte for byte.
- The read: in the phase's source diff since 96d9e421 (tests left out), nine lines that read `chords.length` or
  `roles.length` are removed and none is added. The nine are §1.6's: `barsOf`, `chordPlaceIn`, `passIndexOn`,
  `isFullerPass`, `songListing.ts`'s bars, `chordSweepTallies.ts`'s bars, and `tuneSweep.ts`'s `perPass`, its bar's
  chord and `fullerRow`. The counts left by file are §1.6's 48: `hudLines.ts` 2, `chordWalk.ts` 3, `songForm.ts` 6,
  `songSingers.ts` 9, `songWalks.ts` 14, `tuneMaker.ts` 4, `chordSweepChecks.ts` 6, `chordSweepReport.ts` 1,
  `tuneSweep.ts` 3; `tuneBars.ts`, `songListing.ts` and `chordSweepTallies.ts` now have none.

---

### Phase 7: Docs (`docs`)

- [x] **Task 22: `THEME_AND_ASPECT_SHEETS.md` — the table the later phases fill**

  **Description:** After "The song bands (roadmap 100)" in `docs/reference/THEME_AND_ASPECT_SHEETS.md`, one new
  section: a table, a row a theme, the same fourteen rows in the same order, with four empty columns (character
  weights, the bass rule, the mood, the swell bands), and a line over it saying which phase fills each column and
  that a value is written here before it is written in `src/data/bands/themes.ts` (spec §1.8).

  **Proof:** Read — his review. No test file; nothing in `src/` reads it.

  **Acceptance criteria:**
  - [x] Fourteen rows, in the song bands table's order; four empty columns; the line over it (§1.8).

  **Mutants:** None (no test).

  **Verification:** The rows read against the song bands table, name by name.

  **Dependencies:** None.

  **Files:** `docs/reference/THEME_AND_ASPECT_SHEETS.md`

  **Estimated scope:** S

  **Done (2026-12-21):** "The audio overhaul's columns (roadmap 105)" follows the song bands table: fourteen rows,
  Classic to Polar Low in that table's order (read name by name), and four empty columns, character weights, the bass
  rule, the mood and the swell bands. The paragraph over it gives each column's phase from the intent's phase table
  (3, tune styles; 4, the band; 5, harmony and mood; 6, the song level), links each phase's idea file, and says a
  value is written here before it is written in `src/data/bands/themes.ts`. No test (docs only). `build:types` is
  clean and `lint` has 0 errors (the same 4 warnings). Reviewed once, APPROVE, no findings.

- [x] **Task 23: `TUNE_SHEET.md`, `MELODY_SYSTEM.md` — the style, the cells, the numbers' new home**

  **Description:** `docs/reference/TUNE_SHEET.md`: each of the thirteen numbers is named as a field of
  `TUNE_STYLES.hymn` in `src/data/tuneStyles.ts`; the cells are shown as groups; the strong-beat rule replaces "a
  note on slot 8". `docs/MELODY_SYSTEM.md`'s singers section: the style record, that a tune names its style, the
  character that picks it, `cellNotes`, `meterGroups` and `strongBeats`. Every name checked against the shipped
  source, not this plan.

  **Proof:** Read — his review. No test file.

  **Acceptance criteria:**
  - [x] No doc names one of the thirteen deleted constants as a constant.
  - [x] Every function, type and file named exists in `src/` as written.

  **Mutants:** None (no test).

  **Verification:** Each documented name searched in `src/`.

  **Dependencies:** Tasks 5 to 15 (merged with Slice A).

  **Files:** `docs/reference/TUNE_SHEET.md`, `docs/MELODY_SYSTEM.md`

  **Estimated scope:** S

  **Done (2026-12-21):** The tune sheet names the thirteen numbers as fields of `TUNE_STYLES.hymn` (`startOdds` to
  `bSwapOdds`, with `cells` and `families`) in a table of their own, the four that stay constants (and
  `TUNE_SLOTS_PER_BEAT`) in another; its words gain a beat, a group, a strong beat, a style and a character; the cells
  table shows each cell's groups; "one note starts on slot 8" is now "a note starts on each strong beat", and the
  sweep's `grid` check reads "across a strong beat"; the rules, the tallies and the striking table name the style's
  fields; the tables' rules paragraph splits between `tuneTables.test.ts` and `tuneStyles.test.ts`. `MELODY_SYSTEM.md`:
  "The grid" gains the groups and `cellNotes`, `meterGroups` and `strongBeats`; a new part, "The style and the
  character" (`TuneStyle`, `styleOf`, `Tune.style`, `SongCharacter`, `sectionCharacter`, `songStyles`, the memo key);
  `writeTune`'s signature, the constants list and the tests list follow the source. It also corrects B's draw, which
  the doc had the wrong way round: B is the swap under `bSwapOdds` (`tuneMaker.ts`). Every name was searched in `src/`
  (`songFrom` and `figureWindow` are module-private, as the docs leave them). No test (docs only). `build:types` is
  clean and `lint` has 0 errors (the same 4 warnings). Reviewed twice: the first APPROVE, its two nits fixed (the
  striking intro's wording, two long lines); the second's must fix, `docs/todo/roadmap.md`'s `TUNE_KIND_ODDS` in
  roadmap 104's Open list, is outside this task's Files and goes to Task 24 on his word; its idea-file nit is history
  (`docs/ideas/audio-overhaul/01-groundwork.md` describes the code before 105) and its long line fixed.

- [x] **Task 24: `SONG_SYSTEM.md`, `HARMONY_SYSTEM.md`, the roadmap — the character, the place, the length**

  **Description:** `docs/SONG_SYSTEM.md`: `Song.character` and a section's own; `laySongAt` and
  `generateSongStartAt` beside `openSong` and the start; `Written.lengths`, the holds in a pass, `placeIn`, and what
  is left counting chords for phase 5 (spec §1.6). `docs/HARMONY_SYSTEM.md`: `chordAt`'s chord of a measure reads the
  lengths. Roadmap 105's entry says what shipped. The roadmap's one deleted tune constant (`TUNE_KIND_ODDS`, in
  roadmap 104's Open list) becomes Hymn's `kindOdds` (Task 23's review, on his word). CLAUDE.md's reference lines for
  these docs change only if a new term needs naming there, and then as a proposal put to him, not an edit (spec §3).

  **Proof:** Read — his review. No test file.

  **Acceptance criteria:**
  - [x] Every function, type and file named exists in `src/` as written.
  - [x] The docs say no length is drawn or sung yet, and name phase 5 for it.

  **Mutants:** None (no test).

  **Verification:** Each documented name searched in `src/`.

  **Dependencies:** Tasks 16 to 21.

  **Files:** `docs/SONG_SYSTEM.md`, `docs/HARMONY_SYSTEM.md`, `docs/todo/roadmap.md`

  **Estimated scope:** S

  **Done (2026-12-21):** `SONG_SYSTEM.md`: the file table names `SongCharacter`, `Written`'s `lengths`, `laySongAt`,
  `generateSongStartAt`, `sectionCharacter`, `songStyles`, the bar arithmetic (`PlaceSection`, `chordLengths`,
  `holdsIn`, `placeIn`, `SectionPlace`) and rows for `tuneCells.ts` and `tuneStyles.ts`; it also corrects
  `chordPlaceIn`, listed under `songForm.ts` but exported from `tuneBars.ts` since before 105. The words gain a song's
  character and a written progression's length; a section's bars read the holds in a pass; a new part, "A length on
  every chord (roadmap 105)", gives the arithmetic, the counts that read holds, the ones left counting chords for
  phase 5 (`passChoices`, `endingPasses`, the section maps, `endingGroups` and `leaveBy`) and that the tune reads no
  length; the step names `laySongAt` under `openSong`, the chord reads `chordPlaceIn`'s place, and the start gains "A
  start at any place". `HARMONY_SYSTEM.md`: "Chords by section"'s snippet is `placeIn`'s loop, and a chord lasts its
  length in holds, none drawn or sung before phase 5. The roadmap: 105's entry says what shipped (PRs #711, #712, this
  branch waiting on Checkpoint C), and 104's Open line names Hymn's `kindOdds` for `TUNE_KIND_ODDS`. Every name was
  searched in `src/`. No CLAUDE.md change proposed in the edit (spec §3). No test (docs only). `build:types` is clean
  and `lint` has 0 errors (the same 4 warnings). Reviewed twice, both APPROVE: the first's two nits fixed
  (`songSingers.ts`'s style import in the purity paragraph; the shapes' length counted in holds), the second's two
  fixed (that line's "a chord" made "a hold", two long lines wrapped).

### Checkpoint C: Complete — STOP, his sentence, his PR
- [x] `npm run build:types`, `npm run lint`, `npm test`, `npm run build` all clean.
- [x] All four sweeps against the baseline: no difference, shown to him.
- [x] Look: `npm run dev`, Kryndara's link; the world starts and sings.
- [x] **His:** the Melody Logic sentence in CLAUDE.md ("a progression is a key and roles") extended in his words, on
      this branch, before the merge (ruling 1). Nobody else edits it.
- [x] Every acceptance criterion across the 24 tasks met; any look not done this session flagged here.
- [x] His review, his PR, his merge. Then roadmap 105 to the archive, on his word. (Merged via PR #713,
      2026-12-21; archived the same day at his word.)

**Checks done (2026-12-21), at dea9f45e:**
- `npm run build:types` is clean (app and sketch), and `npm run lint` has 0 errors (the same 4 warnings).
- `npm test`, run twice: 400 files, 17,350 tests pass and 1 is skipped, with no failed test either time. Each run
  exits 1 on the known `onTaskUpdate` worker timeout (backlog 66), shown twice in the default reporter's run; the JSON
  report says `success: true`.
- `npm run build` is clean (the usual chunk-size and dynamic-import warnings).
- `npm run sketch:songs`, `sketch:busy`, `sketch:chords` and `sketch:tunes` exit 0. `song-run.md`, `busy-run.md`,
  `chord-sweep.md`, `tune-sweep.md`, `tune-sweep-trench.md` and `tune-sweep-polar-low.md` were written fresh, and each
  against `scripts/sketch/out/baseline/`: `git diff --no-index` exits 0 and `cmp` finds them the same, byte for byte.
- The look (headless Chrome on the dev server, `?debug`, 90 s, muted): 12 of 12 probes are active. The world opens on
  song 0, intro 1/7, and the sings line reads `rest`. From the chorus (52.9 s) it reads `sings Solar Tide chorus a
  1/3`, and on the fuller pass `chorus A 2/3 · Azure Seeker harmony`, as at Checkpoints A and B. No console error.
- Every acceptance criterion box of Tasks 1 to 24 is ticked; no task's look was left undone.
- He approved the checkpoint on 2026-12-21.
- The Melody Logic sentence (2026-12-21): Claude suggested the wording and he chose it, to be put in as written. It
  now reads "A progression is a key, roles (roman numerals relative to that key) and how many holds each role's chord
  lasts (one when none is written); a section stores its progression, never a letter;". The rest of the guardrail is
  unchanged.
- His review passed on 2026-12-21. The PR and the merge were left for later (he could not merge from where he was),
  so the last box stays open; the branch is unpushed.

## Risks and Mitigations

| Risk | Impact | Mitigation |
|---|---|---|
| A sweep file differs from run to run (a time, a memo's order, the loop sim), so the comparison cries wolf or hides a fault | High | The baseline checkpoint runs every sweep twice and compares before anything is kept; a line that moves is taken out of the file there. |
| Something else that moves the music merges to `main` between slices, and the baseline is stale | Medium | Each slice's first step compares `main` at its branch point with the baseline; a difference means a new baseline before Task 16 or 18. |
| A Hymn value is mistyped on its way to the record | High | Existing tune tests pin the draws; each of Tasks 5 to 8 ends on them with expectations untouched; the style checkpoint compares the tune and chord sweeps; Task 10 reads each field beside its constant before deleting. |
| A reordered cell or family list moves every draw | High | Task 5's criterion on key order and its mutant; the sweeps. |
| The style argument is threaded wrongly through about 220 test calls | Medium | Mechanical; expectations untouched is the criterion on every task that adds it, and a changed expectation is a stop. |
| `barsOf` or `fullerRow` left on `chords.length` | Low now, real in phase 5 | No test can reach them with a length; Tasks 19 and 21 name the read, and the lengths checkpoint repeats it. Phase 5's first drawn length would show it in the sweep. |
| A tune carries its style's id, so a test's made-up style must be in the table to be looked up | Low | Tasks 8 and 9 add it with a partial `vi.mock` of `src/data/tuneStyles` that keeps Hymn. If that proves awkward, it is a finding to raise (the other way is a tune carrying the record itself), not to work round. |
| The cells' flip changes `SHORTEST_NOTE_SLOTS` | Medium | It reads `cellNotes` from Task 13; `singer.test.ts` passes unmodified through Tasks 13 and 14. |

## Open Questions

The spec's nine are ruled (spec §7.1) and none is open. These are Claude's fill-ins from planning, each with what the
plan does unless he strikes it.

1. **`Song.character` is required, so about 36 hand-made songs in six test files gain `character: 'hymn'`.**
   **Resolved by the plan** (Task 12): required, in the spirit of ruling 2 (no Hymn by silence). The other way is an
   optional field read as the song's default, which touches no fixture. His to strike.
2. **The record and the constants overlap from Task 5 to Task 10.** **Resolved by the plan**: a field lands with its
   reader and the constants leave in one deletion once the sweep has moved. The other way is one large commit that
   moves all thirteen and every reader at once. His to strike.
3. **The bar readers take lengths as an optional part of the section** (`{ chords, written?: { lengths? } }`), so no
   existing test call changes. **Resolved by the plan** (Task 18).
4. **A written type with no style throws in `tunesFor`.** **Resolved by the plan** (Task 11).
5. **The report prints the odds of the first tune's style.** **Resolved by the plan** (Task 9); a report over two
   styles is phase 3's.
6. **Slice order A, B, C**, the baseline taken at Task 3's commit. **Resolved by the plan** (Architecture
   Decisions). If phase 2's board is wanted sooner, B can be cut from `main` first with Tasks 2 and 3 moved into it.
