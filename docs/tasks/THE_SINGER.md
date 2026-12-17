# Implementation Plan: The Song's Singers — up to three freelancers sing tunes written to a song's chords

Source spec: [docs/specs/THE_SINGER.md](../specs/THE_SINGER.md) (written 2026-12-11, not yet approved). Source intent:
[docs/intent/the-singer.md](../intent/the-singer.md). Roadmap
[103](../todo/roadmap.md#103-the-songs-singers-up-to-three-freelancers-sing-tunes-written-to-a-songs-chords); Stage 6 of
[plan.md](../todo/plan.md).

**Status (2026-12-17): shipped and archived.** All five slices are merged (PRs #694 and #695, #696, #699, #700 and
#701), with the band's dip by the band out after them (#703); Gates T, S and L passed (Results); Task 72 archived
roadmap 103. What was left as it is stands on roadmap 103's stub. The history follows.

**Status (2026-12-12): Phases 1 to 4 built on `feature/singer-tune` (Tasks 1 to 26, 63ac1c1a on, from `main` at
4525e011, unpushed), at Crawford's word to build them; the reviews of Checkpoints A, B and C are his. The sweep's grid
finding (B's high point, 172 checks; Results, "Phase 3, as built") and two slow Gate T picks (Results, "Gate T") wait
on him. Task 26's roadmap and plan.md lines are on `docs/singer-intent` (Results, "Phase 4, as built"). Next:
Checkpoint D, Gate T (his). 2026-12-13: his octave-window ruling built (Task 27) and Gate T closed at his word
(Results, "Gate T decisions"); slice 1 is done. Next: his PR for `feature/singer-tune`, then slice 2 from `main`. What
follows was written on 2026-12-11, before the build.**

**Status (2026-12-11): planned. Not approved; nothing is built.** The plan is written on the spec's defaults, before
Crawford's answers to its §7.4 (Q1 to Q18), as the plans of Stages 2 to 5 were. The spec's own "On paper" gate (§5.4)
still comes first: his answers go into the spec, then this plan is brought to them. Open Questions below says which
tasks each answer would move. Every code claim here was read on `docs/singer-intent` (eb52aa84, on `main` at
4525e011). The spec and this plan are uncommitted on that branch for his commit and PR; the build starts at Task 1 on
`feature/singer-tune` from `main` once both are approved and merged.

**Nine things found while planning, each put to him below.**

- **The room rule cannot be worked out where the spec puts it.** `partsAt(section, measure)` reads a laid section and
  a measure and nothing else ([sectionGroups.ts](../../src/engine/sectionGroups.ts)); whether a bar is sung is a fact
  of the tune, which is never stored. So `partsAt` takes the fact as a third argument, and one wrapper in
  `songSingers.ts` (`partsOn`) works it out and is what the engine, the overlay and the busy run call (Tasks 50, 51;
  Open Question 21).
- **A laid section has to say who sings its tune.** The phone's budget (`activeFrontIds`), the dim's hook and the
  overlay read `Locale.song.section` and nothing of the song. The spec's `LaidSinger` is `{ id, cast, from, to }`;
  the plan adds `sings?: true` on the singer cast for the section's tune, where the section sings one (Task 34;
  Open Question 19).
- **The phone's order lives in a file the spec does not list.** `reconcileSounding`
  ([audioBudget.ts](../../src/utils/audioBudget.ts)) has one rank for the group in front and treats it as a set, so
  "the tune's singer, then the other singers, then the group in front" cannot be said by reordering a list. Task 54
  adds two ranks there (Open Question 22).
- **The guardrail has to land dark and be switched on in one commit.** Spawn, the baseline and the deal are held
  equal by tests (an untouched world saves `robotOverrides: {}`), so the flag in one of the three alone fails them.
  Task 29 adds the flag to spawn and the baseline with nobody handing it in, Task 30 writes `singerIndices` with no
  caller, and Task 31 gives the deal its flag and hands the answer in everywhere at once (`dealtFields` is private,
  so the deal's flag can only be tested once it is on). Two smaller facts with it: the register is drawn in
  `generateAudioAttributes` alone (the deal's Voice case reuses the seeded range), and the Envelope bands carry no
  `bpm`, so `singerBands` takes the tempo band beside them (Open Question 23).
- **The singers' readers have to land before the singers.** A robot laid as a singer and still in its group has two
  spells, which `spellOf` cannot answer. So `spellOf`, `outOn`, the copies and the start learn to read singers while
  none is laid (Tasks 34, 35), and one commit then lays them and deals the cast without them (Task 37). Every
  world's cast moves in that commit.
- **A casting needs what was drawn and what is sung, apart.** 41 of the 121 sim worlds have two freelancers, where
  `three` reads as `two`, so a share test on what is sung could never sit near `SINGER_CASTING_ODDS`. `Casting`
  holds `drawn` and `kind` (Task 32; Open Question 24).
- **Gate T's URLs cannot be written here, and the spec's example is off.** The spec asks the plan to name each
  preset world's section and robot. Both come from seeded draws. On the last chord sweep on disk (10 December; it
  may be stale) Kryndara's opener reads intro, a connector, chorus, so its first chorus is section 3 and not the
  example's 2. A live locale's noise map is its coordinates alone (`simNoiseMap`), so the harness can build each
  preset's real roster: Task 18 prints the three URLs, and Task 24 opens them.
- **Before Gate T the tune is heard as written.** The spec's switch sings "as written" in the `tune` slice, so a
  tune's development (Task 11) is tested there and first heard at the `singers` slice's Gate S (Task 40).
- **Five things the spec leaves unsaid, filled in here:** a singer not singing the tune is read at `BEHIND_VOLUME`
  on a harmony or a counter-melody too; a singer on its own melody is not held by the room rule; a form of five
  passes or more still ends on a capital; the counter-melody sits in the tune's octave as sung where its singer's
  range allows; in a world with no freelancer the lead that sings is not dimmed (Open Questions 25 to 29).

## Overview

Five build branches (spec §6), one a slice, each from `main` once the one before is on it. A gate closes each: Gate T
(the stop point) after the first, a short listen (Gate S) after each of the other four, and the twenty-minute listen
(Gate L) after the fifth. Seventy-two tasks in twelve phases.

**Slice 1, `feature/singer-tune`** (Phases 1 to 4, Tasks 1 to 27): the cells and the forms; an idea on paper, its
two landings, B, the forms; the tune read on a section's chords, cut into bars, placed in an octave, developed;
which tune a section sings; the sweep (`npm run sketch:tunes`); the pin's `sing` part, a sung bar in the measure's
read and the registry; the cost, the browser look, the sheet and the docs. **Gate T:** he reads the sweep and hears
each preset world's chorus tune. If they are not tunes after his strikes, nothing after this slice is built.

**Slice 2, `feature/singer-cast`** (Phases 5 to 8, Tasks 28 to 48): the guardrail (the bands, the three derive
paths, switched on); the casting; the singers' type, their readers, their spells; the singers laid and the cast
dealt without them; the docking and the song start; what a singer plays; with no freelancer; the dimmed controls;
the sweep's casting columns; the runs, the looks, the docs. **Gate S.** From Task 31 the first three freelancers of
every seeded world change sound, and from Task 37 every world's cast changes.

**Slice 3, `feature/singer-room`** (Phase 9, Tasks 49 to 59): a sung bar; the group in front held on one; the three
readers on one rule; the singer's lift; the budget's ranks; the sings line; the busy run's rows; the runs, the look,
the docs. **Gate S.**

**Slice 4, `feature/singer-harmony`** (Phase 10, Tasks 60 to 65): the pin's `join` part; a fuller pass; the
harmony's bar; the sweep's tally; the run, the look, the docs. **Gate S.**

**Slice 5, `feature/singer-counter`** (Phase 11, Tasks 66 to 71): the counter-melody's rhythm, its notes, its bars
and its place in the main singer's bar; the run, the look; every doc brought to what shipped; CLAUDE.md's reference
line on his word. **Gate S.**

**After all five are on `main`** (Phase 12): **Gate L**, then Task 72, the archive.

Eleven places stop for Crawford: Gate T, four Gate S listens, each slice's merge, and Gate L.

## Architecture Decisions

Where a decision departs from the spec's §2, §4 or §6 (whose names and order are "provisional; the plan pins them"),
it says so. Each is Claude's unless it names his word.

- **Five branches in the spec's order, the switch singing by today's cast (Q1's default).** Nothing but the tune
  maker, the sweep and the switch is built before Gate T.
- **One table and three pure modules.** `src/data/tuneTables.ts` holds the written rows (`TUNE_CELLS`,
  `TUNE_FORMS`) and nothing that computes. `src/engine/tuneMaker.ts` writes a tune from a written progression and
  reads it into bars; it knows no song and no robot. `src/engine/songSingers.ts` knows a song: which tune a section
  sings, the casting, the singers' spells, what each plays on a bar. The numbers of spec §7.3 go in
  `src/constants/index.ts` under one heading, as the chord grammar's did.
- **`songSingers.ts` imports nothing from `songForm.ts` at run time,** as `sectionGroups.ts` does not: `songForm.ts`
  calls it to lay the singers, so every reader hands in the `Song`, the place and the laid section. It imports
  `sectionGroups.ts`, `companySeats.ts`, `songMap.ts` and `tuneMaker.ts`.
- **A tune is written from the written progression and nothing built.** `coreTones(role, key)` is the first four of
  `chordTones(roleOf(role).quality, concrete(role, key).root)`: the root, the fifth, the third (or fourth), the
  first colour. A note on paper is a place in that list and an octave counted from the tune's first note: no pitch
  string anywhere. The octave is the note name's own (C to B): `spellChord` never spells `Cb`, `Fb`, `E#` or `B#`,
  so a slot's letter and the octave beside it are its pitch.
- **The streams are the spec's (§4).** The tune's stream takes three draws whatever is used, so `tuneCells(stream,
  taken)` gives a type's family and cells with no progression in hand: the cells chain verse, chorus, bridge
  (`taken`) in a song that plays any of them. An idea's stream is its own; a forced move (one rung back after two,
  a turn at the window) takes no draw.
- **The tunes are remembered beside the song, never in state.** `songTunes(worldKey, place, song)` is memoised on
  the world's key, the place and each type's written progression (its key and roles), so a pinned progression or a
  pinned band has tunes of its own and a song keeps its tunes each time it comes round.
- **Before Gate T the switch sings as written.** `sungBarsOn` under `sing:<n>` reads the tune at position 0 on the
  bars today's cast has robot `n` out. From Task 40 a tune follows the fullness of the group in front.
- **`entriesForStep` takes the sung bars as a trailing argument** (`sung`), each built once a measure as a by-step
  map (`sungBarOf`), so a step is a map read. A robot's bar is its sung bar, else its seat's, else its own; an
  empty sung bar plays nothing; a Click Track robot plays the click; a chair whose lead has a sung bar follows that
  bar. `MeasureRead` gains `sung`.
- **`LaidSection.singers` is required; its readers take it optional.** A laid section always has the list (empty in
  a gap). `spellOf` and `outOn` read `{ groups, singers? }`, so a fixture of groups alone still reads. `LaidSinger`
  gains `sings?: true` beyond the spec's four fields.
- **Readers before writers, then one commit.** Tasks 34 and 35 change no world (no singer is laid). Task 37 lays
  the singers and deals the cast from the roster without them: the commit that moves every world.
- **The guardrail lands dark, then on.** `generateAudioAttributes`, `generateRobotAudioBaseline` and `spawnRobot`
  take `singer` (false by default) in Task 29; Task 30 writes `singerIndices`; Task 31 gives the private
  `dealtFields` the flag and hands `singerIndices`' answer in at `spawnInitialRoster`,
  `generateRobotRosterBaseline`, `applyDealToBaselines`, `applyAspectDeal` and `rederiveLoading`.
  `singerBands(bands, bpm)` takes the tempo band as a second argument, where the spec's sketch reads it off the
  table: `currentEnvelopeBands()` holds no `bpm`.
- **A casting holds its draw and its reading.** `Casting` is `{ drawn, kind, join, singers }`: `drawn` is the draw
  (or the pin's `cast`), `kind` what the world's freelancers allow of it.
- **Every laid singer has a part.** `partsAt` gives each the fullness of the group in front before any hold, `own`,
  and `behind` unless it `sings`. So a singer on its own melody plays through today's path, and a singer not on the
  tune is read at `BEHIND_VOLUME` for the whole section, on a harmony or a counter-melody too (no level write on a
  pass line).
- **Room is one argument and one reader.** `partsAt(section, measure, sung = false)` holds the group in front to
  `FULLNESS_AS_WRITTEN` when `sung`; `partsOn` in `songSingers.ts` is `partsAt` with `isSungBar` worked out, and the
  engine's read, the busy line and the busy run all call it. The busy line's `room` mark is on the group in front
  on every sung bar, whether or not its number moved.
- **The lift is the lead's rule with its own margin.** `singerLiftDb` in `loudnessFloor.ts`; `takeSingerLifts` in
  `busLifts.ts`, once a measure, after the lead's lifts (each other robot is read "with the lift it has");
  `liftOf` reads the singer's, then the lead's, then the floor's.
- **The budget gains two ranks.** Solo, Highlight, the tune's singer, the other singers, the group in front, Auto.
  `AdmissionRanks` gains `tuneIds` and `singerIds`; both read the laid section alone.
- **The added parts reuse what exists.** The harmony is `chairEvents` at the role `second` on the main singer's own
  `seatChair`. The counter-melody is written by `counterOf` as an idea's notes and read by the tune's own reader,
  undeveloped.
- **With no freelancer the read finds the lead.** `sungBarsOn` takes the measure's seats: with no singer cast, the
  first robot of the group in front that leads its company has the tune's bar, and its chairs follow through the
  registry. Nothing is laid for it.
- **The sweep is two modules and one test file,** as the chord sweep's four share one: `tuneSweep.ts` (the rows and
  the checks) and `tuneSweepReport.ts` (the tallies and the report), both under `tuneSweep.test.ts`. It reads
  `songOf` and `songSingers.ts`; from Task 44 it is handed each world's roster (the song sim's:
  `companyIdsByIndex(simNoiseMap(x, y))`), and from Task 63 it lays each song on that roster for the ratings.
- **Pins move in the commit that moves them,** named old to new. Three tasks move pinned worlds: Task 31 (the first
  three freelancers' sound), Task 37 (who is out), Task 51 (the group in front's fullness on sung bars).
- **No perf gate; the cost is reported** (A30), in µs, at Tasks 23 and 46.
- **Names, pinned:** `TUNE_CELLS`, `TUNE_FORMS`, `TuneCell`, `TuneCellName`, `TuneFamily` in `tuneTables.ts`;
  `TuneNote`, `Idea`, `Tune`, `coreTones`, `tuneCells`, `ideaBody`, `landingsOf`, `writeIdea`, `writeTune`,
  `relanded`, `formFor`, `ideaOnChords`, `tuneBar`, `tuneChanges`, `counterOf` in `tuneMaker.ts`; `TuneType`,
  `songTunes`, `sectionTune`, `tuneBarOn`, `sungBarsOn`, `Casting`, `castingOf`, `laySingers`, `tuneSingerOf`,
  `SingerPart`, `singerPartOn`, `isSungBar`, `partsOn`, `isFullerPass` in `songSingers.ts`; `SingerCast`,
  `LaidSinger`, `LaidSection.singers`, `SongPin.sing`, `SongPin.cast`, `SongPin.join` in `types/song.ts`;
  `singerAttackCap`, `singerBands`, `SingerDrawBands` in `data/bands/singer.ts`; `singerIndices` in
  `spawnSystem.ts`; `SungBar`, `sungBarOf` in `melodyRegistry.ts`; `MeasureRead.sung` in `AudioEngine.ts`;
  `singerLiftDb` in `loudnessFloor.ts`; `SINGER_MARGIN_DB` in `headroom.ts`; `takeSingerLifts`, `dropSingerLifts`
  in `busLifts.ts`; `AdmissionRanks.tuneIds`, `AdmissionRanks.singerIds` in `audioBudget.ts`; `useIsSinging` in
  `hooks/useIsSinging.ts`; `tuneSweepSong`, `tuneSweepWorld`, `tuneSweepWorlds`, `tuneChecks` in `tuneSweep.ts`;
  `tuneTallies`, `formatTuneSweep` in `tuneSweepReport.ts`; `probe.composition.singing` in `src/content/`; and in
  `constants/index.ts`, as spec §7.3 names them, `TUNE_SLOTS_PER_CHORD`, `TUNE_START_ODDS`, `TUNE_MOVE_ODDS`,
  `TUNE_WINDOW`, `TUNE_HALF_CLOSE_SLOTS`, `TUNE_LANDING_SLOTS`, `TUNE_BETWEEN_ODDS`, `TUNE_B_LIFT_RUNGS`,
  `TUNE_SPAN_MIN`, `TUNE_REDRAWS_MAX`, `SINGERS_MAX`, `SINGER_CASTING_ODDS`, `SINGER_JOIN_ODDS`,
  `FULLER_FROM_RATING`, with two the table leaves unnamed: `TUNE_BETWEEN_GAP_MIN` (3 semitones) and
  `TUNE_BETWEEN_FROM_SLOTS` (4).

## Dependency Graph

```
SLICE 1  feature/singer-tune

PHASE 1  the tune on paper
Task 1 (the cells, the forms, the numbers)
        │
Task 2 (core tones, rungs, the three draws)
        │
Task 3 (an idea's body: rules 1 to 6)
        │
        ├── Task 4 (the two landings)
        │           │
        │   Task 5 (between marks, the flat redraw: writeIdea — needs 3, 4)
        │           │
        │   Task 6 (B and writeTune)
        └── Task 7 (formFor — needs 1)
  Checkpoint A

PHASE 2  the tune in bars
Task 8 (an idea on a section's chords — needs 5)
        │
Task 9 (tuneBar at a hold of 1, 2 and 4)
        │
        ├── Task 10 (in a singer's octave)
        └── Task 11 (developed — needs 9)
Task 12 (a song's tunes; what a section sings — needs 6, 7)
        │
Task 13 (the tune's bar on a measure — needs 10, 11, 12)
  Checkpoint B

PHASE 3  the sweep
Task 14 (the rows — needs 8, 12)
        │
        ├── Task 15 (the checks on paper)
        ├── Task 16 (the checks as read — needs 13)
        └── Task 17 (the tallies and the report — needs 15, 16)
                    │
            Task 18 (the harness, sketch:tunes, Gate T's URLs)
  Checkpoint C

PHASE 4  the switch
Task 19 (the pin's sing part)
        │
Task 20 (the switch's sung bars — needs 13, 19)
        │
Task 21 (the registry: a sung bar first)
        │
Task 22 (the measure's read: MeasureRead.sung — needs 20, 21)
        │
        ├── Task 23 (the cost — needs 18)
        ├── Task 24 (the browser look — needs 18)
        └── Task 25 (the tune sheet)   Task 26 (the system docs)
  Checkpoint D = Gate T (stop) ── Task 27 (his strikes) ── his PR ── merge

SLICE 2  feature/singer-cast

PHASE 5  the guardrail
Task 28 (singerAttackCap, singerBands)
        │
        ├── Task 29 (spawn and the baseline take a singer, dark)
        └── Task 30 (singerIndices, no caller)
                    │
            Task 31 (the deal takes a singer; switched on in all three — needs 28, 29, 30)
  Checkpoint E

PHASE 6  the casting and the singers laid
Task 32 (castingOf)
        │
Task 33 (the pin's cast part)
Task 34 (LaidSinger, LaidSection.singers, the copies)
        │
Task 35 (spellOf and outOn read the singers)
Task 36 (laySingers — needs 12, 32, 34)
        │
Task 37 (the singers laid, the cast dealt without them — needs 33, 35, 36)
        │
Task 38 (the docking and the song start)
  Checkpoint F

PHASE 7  what a singer plays
Task 39 (a singer's part in partsAt — needs 37)
        │
Task 40 (a singer's part on a bar; its sung bar; the pin's one voice — needs 39)
        │
        ├── Task 41 (with no freelancer)
        └── Task 42 (useIsSinging) ── Task 43 (the dim and its note)
  Checkpoint G

PHASE 8  the numbers, the looks, the docs
Task 44 (the sweep's casting columns — needs 40)
Task 45 (the busy run reads singers — needs 40)
        │
Task 46 (the runs: the sweep, the song run, the busy run, the cost)
Task 47 (the browser looks)   Task 48 (the docs)
  Checkpoint H = Gate S, singers (stop) ── his PR ── merge

SLICE 3  feature/singer-room

PHASE 9  room, level, the phone
Task 49 (a sung bar)
        │
Task 50 (partsAt holds the group in front; partsOn)
        │
Task 51 (the three readers; the room mark)
Task 52 (singerLiftDb, SINGER_MARGIN_DB)
        │
Task 53 (takeSingerLifts, liftOf, ?floor=off)
Task 54 (the budget's ranks)
Task 55 (the sings line)
Task 56 (the busy run's sung rows — needs 51)
        │
Task 57 (the runs)   Task 58 (the browser look)   Task 59 (the docs)
  Checkpoint I = Gate S, room (stop) ── his PR ── merge

SLICE 4  feature/singer-harmony

PHASE 10  the harmony
Task 60 (the pin's join part)
Task 61 (a fuller pass)
        │
Task 62 (the harmony's bar — needs 60, 61)
        │
Task 63 (the sweep's tally; the overlay's case)
        │
Task 64 (the run and the look)   Task 65 (the docs)
  Checkpoint J = Gate S, harmony (stop) ── his PR ── merge

SLICE 5  feature/singer-counter

PHASE 11  the counter-melody
Task 66 (its rhythm)
        │
Task 67 (its notes)
        │
Task 68 (in bars; the main singer's bar)
        │
Task 69 (the run and the look)   Task 70 (every doc)   Task 71 (CLAUDE.md, on his word)
  Checkpoint K = Gate S, counter (stop) ── his PR ── merge

PHASE 12  after all five are on main
  Gate L (stop) ── Task 72 (the archive) ── Checkpoint: Complete
```

## Task List

Every task names its **Proof**: **RED test** for behaviour (a test that imports or renders the code and fails first),
**Look** for something seen in the browser, **Read** for docs and copy, **Run** for a measurement, **Ear** for
Crawford's gate. Only a RED-test task lists a `*.test.ts` it adds to. No file-text tests (CLAUDE.md). Where a case
passes on its first run (a test added over code already there), it is proven by a hand-run mutant, named in the
commit. Where the spec names a mutant (§5.1), its task runs it by hand and names it too. One commit per task, in the
repo's voice, ending with the session's attribution line. Every task's verification ends with `npm run build:types`
and `npm run lint` clean; it is not repeated below.

**The song files** are the tests that read a drawn or laid song, so a change to who is out or what a world plays can
move a pin in any of them: `src/engine/songForm.test.ts`, `songMap.test.ts`, `sectionGroups.worlds.test.ts`,
`companySeats.worlds.test.ts`, `AudioEngine.test.ts`, `src/systems/robotSystems.test.ts`,
`spawnSystem.songStart.test.ts`, `lifecycleSim.test.ts`, `catalogueRun.test.ts`, `busyRun.test.ts`,
`workLoop.integration.test.ts` and `src/components/debug`. A task that says "the song files pass" runs all of them.

**The focused tests** (the spec's execution commands, and two files its list lacks, `audioBudget.test.ts` and
`CompositionSections.test.tsx`):
`npx vitest run src/data/tuneTables.test.ts src/engine/tuneMaker.test.ts src/engine/songSingers.test.ts src/engine/songForm.test.ts src/engine/sectionGroups.test.ts src/engine/audioEngine/melodyRegistry.test.ts src/engine/audioEngine/busLifts.test.ts src/engine/AudioEngine.test.ts src/data/bands/singer.test.ts src/systems/spawnSystem.test.ts src/systems/aspectDeal.test.ts src/utils/sessionDiff.test.ts src/systems/robotSystems.test.ts src/systems/lifecycleSim.test.ts src/systems/audioBudgetSystem.test.ts src/utils/audioBudget.test.ts src/systems/tuneSweep.test.ts src/utils/debugParams.test.ts src/components/debug/hudLines.test.ts src/engine/loudnessFloor.test.ts src/systems/busyRun.test.ts src/systems/spawnSystem.songStart.test.ts src/hooks/useIsSinging.test.ts src/components/robot/CompositionSections.test.tsx src/components/panels/screen/screens/RobotScreen.test.tsx`.

## Slice 1: `feature/singer-tune`

## Phase 1: The tune on paper

- [x] **Task 1: `src/data/tuneTables.ts`, `src/constants/index.ts` — the cells, the forms and the tune's numbers**

  **Description:** A new table file: `TUNE_CELLS` (ten rows) and `TUNE_FORMS` (four families) as spec §4 writes
  them, with the types `TuneCell`, `TuneCellName` and `TuneFamily`. `constants/index.ts` gains one heading, "The
  tune (roadmap 103)", with the tune's numbers of spec §7.3: `TUNE_SLOTS_PER_CHORD`, `TUNE_START_ODDS` (third,
  fifth, root), `TUNE_MOVE_ODDS` (`figure` and `climb`, each in the order one down, the same, one up, two down, two
  up), `TUNE_WINDOW`, `TUNE_HALF_CLOSE_SLOTS`, `TUNE_LANDING_SLOTS`, `TUNE_BETWEEN_ODDS`, `TUNE_BETWEEN_GAP_MIN`,
  `TUNE_BETWEEN_FROM_SLOTS`, `TUNE_B_LIFT_RUNGS`, `TUNE_SPAN_MIN`, `TUNE_REDRAWS_MAX`. The singers' numbers and the
  fuller pass's come with their slices (Tasks 31, 32, 61). No caller yet.

  **Proof:** RED test — `src/data/tuneTables.test.ts` (new): the tables' invariants, a missing export first.

  **Acceptance criteria:**
  - [x] Ten cells, each name its own. Every cell's lengths are 2, 4, 6 or 8, add up to `TUNE_SLOTS_PER_CHORD`, hold
        one to three different lengths, and one of its notes starts on slot 8 (so none crosses the chord's middle).
  - [x] Every family has a form for two, three and four passes with that many letters, of `a`, `A`, `b` and `B`
        only, the last a capital; a family's three forms end on the same letter.
  - [x] `TUNE_START_ODDS` and each row of `TUNE_MOVE_ODDS` add up to 1.
  - [x] Mutant: a cell of 4 6 6 (a note across the middle) fails the slot-8 case.

  **Verification:**
  - [x] `npx vitest run src/data/tuneTables.test.ts` passes.

  **Dependencies:** None.

  **Files:** `src/data/tuneTables.ts`, `src/data/tuneTables.test.ts`, `src/constants/index.ts`

  **Estimated scope:** S (one table, its test, one constants block)

- [x] **Task 2: `src/engine/tuneMaker.ts` — the core tones, the rungs and the three draws**

  **Description:** A new pure module. `coreTones(role, key)`: the four pitch classes every voicing of a chord
  holds, in recipe order (root, fifth, third or fourth, first colour): the first four of
  `chordTones(roleOf(role).quality, concrete(role, key).root)`. The rung arithmetic the writer and the sweep share:
  a note is a place in that list and an octave; its height in semitones from the tune's first note; the note `n`
  rungs up or down a chord's ladder (its core tones laid octave on octave by pitch); a chord's core tone nearest a
  height (a tie to the lower); the rungs between two notes read on a chord (a note the chord does not hold counts
  from its nearest core tone). `tuneCells(stream, taken = [])`: the three draws of a tune's stream: the family,
  even over the four; A's cell, even over the cells not in `taken`; B's cell, even over the cells other than A's.

  **Proof:** RED test — `src/engine/tuneMaker.test.ts` (new): `coreTones('I', 'C')` (a missing export first).

  **Acceptance criteria:**
  - [x] `coreTones('I', 'C')` is C, G, E, D and `coreTones('ii7', 'C')` is D, A, F, C. For every role of `ROLES` in
        every key of `KEYS` the four are different pitch classes and every rung is one to five semitones.
  - [x] One rung up from E on `I` in C is G and one down is D; up from G is C, an octave number higher; the core
        tone of `IV` in C nearest E is F, and a tie goes to the lower.
  - [x] `tuneCells` gives the same answer for the same stream and takes three draws whatever `taken` holds; A's
        cell is none of `taken`, B's is not A's; over 1,000 streams each family comes about one time in four.
  - [x] Mutant: B's cell drawn over all ten (it can be A's).

  **Verification:**
  - [x] `npx vitest run src/engine/tuneMaker.test.ts` passes.

  **Dependencies:** Task 1.

  **Files:** `src/engine/tuneMaker.ts`, `src/engine/tuneMaker.test.ts`

  **Estimated scope:** S

- [x] **Task 3: `tuneMaker.ts` — an idea's body (spec §1.4, rules 1 to 6)**

  **Description:** `ideaBody(written, cell, rand, from?)`: an idea's notes before its landing. The last chord is the
  landing's; the chords before it are the body, the first half (rounded up) the first phrase and the rest the
  second. Rule 1: the first note on `TUNE_START_ODDS` (or `from`, which B hands in). Rule 2: the first chord plays
  `cell`, each note a move from the one before on `TUNE_MOVE_ODDS.figure`; after a move of two rungs the next is one
  back; no rung sounds three times running. Rule 3: every other chord of the first phrase makes the same moves from
  its own chord's core tone nearest the figure's first note. Rule 4: the first phrase's last chord is quiet for its
  last `TUNE_HALF_CLOSE_SLOTS`. Rule 5: the second phrase plays the cell on `TUNE_MOVE_ODDS.climb`. Rule 6: no note
  leaves `TUNE_WINDOW`; a move that would goes the other way. Across a chord change a move is counted from the new
  chord's core tone nearest the note before (Claude's reading; the sweep's `step` check counts the same way). A
  forced move takes no draw. `rand` is handed in so a test can feed the draws.

  **Proof:** RED test — `tuneMaker.test.ts`: on `I vi7 IV V` in C the body's notes sit on the cell's slots over
  three chords and the fourth is empty.

  **Acceptance criteria:**
  - [x] On progressions of four, five and six chords, 200 seeds each: every note starts on an even slot, is 2, 4, 6
        or 8 slots, stays its side of slot 8 and names a core place; the phrases are 2 and 1, 2 and 2, 3 and 2
        chords; the last chord holds nothing.
  - [x] No note is outside the window; no move is over two rungs; a move of two is followed by one back; no rung
        sounds three times running.
  - [x] Each later chord of the first phrase makes the figure's moves from its own start; the first phrase's last
        chord has nothing in its last four slots (a note that would start there is gone, one that would run in is
        cut short).
  - [x] On fixture draws: the first note is the third, the fifth or the root by `TUNE_START_ODDS`; a draw of 0.4 is
        the same rung in the figure and one rung up in the climb. A progression of two chords has a body of one (the
        figure, with its half close) and a progression of one has none.
  - [x] Mutants: the climb drawn on the figure's odds; the half close skipped.

  **Verification:**
  - [x] `npx vitest run src/engine/tuneMaker.test.ts` passes.

  **Dependencies:** Task 2.

  **Files:** `src/engine/tuneMaker.ts`, `src/engine/tuneMaker.test.ts`

  **Estimated scope:** M (the writer's core; one function, six rules)

- [x] **Task 4: `tuneMaker.ts` — the two landings (rule 8)**

  **Description:** `landingsOf(written, before)`: both landings of an idea on the last chord of `written`, `before`
  the note before it (the body's last; with no body, the first note). Each is one note on slot 0,
  `TUNE_LANDING_SLOTS` long, so the chord's second half is the breath. **Home:** of the chord's root, third (or
  fourth) and fifth, the key's tonic, else the key's third, else its fifth; where the triad holds none of them, the
  chord's root; in the octave nearest `before`, at or under it on a tie. **In the air:** the chord's first colour
  or its fifth, whichever is nearer `before`; never the note home takes. Both inside the window.

  **Proof:** RED test — `tuneMaker.test.ts`: in C, home on `… I` is C.

  **Acceptance criteria:**
  - [x] In C: home on `… I` is C, on `… IV` C, on `… V` G, on `… ii7` D (its triad holds none of C, E and G).
  - [x] Home takes the octave nearest the note before, the one at or under it on a tie. The landing in the air is
        the nearer of the first colour and the fifth and is never home's note: on `… IV` in C, where home is the
        chord's fifth, it is the first colour.
  - [x] Each landing is one note of 8 slots on slot 0 of the last chord, inside the window.
  - [x] Mutant (spec): home's order read fifth first (`… I` in C lands on G).

  **Verification:**
  - [x] `npx vitest run src/engine/tuneMaker.test.ts` passes.

  **Dependencies:** Task 2.

  **Files:** `src/engine/tuneMaker.ts`, `src/engine/tuneMaker.test.ts`

  **Estimated scope:** S

- [x] **Task 5: `tuneMaker.ts` — the between marks and the flat redraw: an idea whole (rules 7 and 9)**

  **Description:** `writeIdea(written, cell, rand, from?)`: the body (Task 3); then rule 7: wherever two notes next
  to each other in one chord are `TUNE_BETWEEN_GAP_MIN` semitones or more apart and the first is
  `TUNE_BETWEEN_FROM_SLOTS` or longer, one draw, and under `TUNE_BETWEEN_ODDS` the first note gives its last two
  slots to a between note, which has no tone on paper; then the landings (Task 4). Rule 9: an idea whose body and
  home landing span under `TUNE_SPAN_MIN` semitones is drawn again, on down the same `rand`, up to
  `TUNE_REDRAWS_MAX` times, then kept with `flat: true`.

  **Proof:** RED test — `tuneMaker.test.ts`: a fixture draw under 0.6 at a leap marks a between note on the first
  note's last two slots.

  **Acceptance criteria:**
  - [x] A between note sits on the last two slots of a note of 4 slots or more whose next note in the chord is 3
        semitones or more away, and nowhere else; it has `between: true` and no tone; one draw is taken at each such
        place whether it marks or not.
  - [x] An idea is its body, at most one between note a place, and both landings; the same draws give the same idea.
  - [x] On a fixture run of draws a span under five semitones is drawn again from where the draws had got to; after
        twenty it is kept and marked `flat`. Over 500 seeds on a four-chord progression the flat ideas kept are
        counted, and the count is in the commit.
  - [x] Mutant: a redraw that starts the stream again (every redraw is the same idea).

  **Verification:**
  - [x] `npx vitest run src/engine/tuneMaker.test.ts` passes.

  **Dependencies:** Tasks 3, 4.

  **Files:** `src/engine/tuneMaker.ts`, `src/engine/tuneMaker.test.ts`

  **Estimated scope:** M

- [x] **Task 6: `tuneMaker.ts` — B, and `writeTune`**

  **Description:** `writeTune(written, stream, taken?)`: `tuneCells(stream, taken)`, then idea A on the stream
  `${stream}:A` in A's cell and idea B on `${stream}:B` in B's. B (spec §1.4): its first note is
  `TUNE_B_LIFT_RUNGS` rungs over A's on the first chord; every chord of its body after the figure climbs (no figure
  again; it keeps the half close, Claude's reading); its octaves are counted from A's first note, so the two ideas
  keep their heights against each other; where B's highest note is not over A's, it moves up to the first rung over
  A's peak.

  **Proof:** RED test — `tuneMaker.test.ts`: `writeTune` on one progression and stream twice gives one tune.

  **Acceptance criteria:**
  - [x] The same written progression and stream give the same tune, another stream another; A's cell is none of
        `taken` and B's is not A's.
  - [x] B's first note is two rungs over A's; B's peak is over A's in each of 500 seeds, and on a fixture where B is
        drawn under A its highest note is the first rung over A's peak.
  - [x] B is written whatever the family, and B's stream is its own: with A's draws fixed, another B leaves A as it
        was.
  - [x] Mutants: B's lift given to A (spec); B drawn on A's stream.

  **Verification:**
  - [x] `npx vitest run src/engine/tuneMaker.test.ts` passes.

  **Dependencies:** Task 5.

  **Files:** `src/engine/tuneMaker.ts`, `src/engine/tuneMaker.test.ts`

  **Estimated scope:** S

- [x] **Task 7: `tuneMaker.ts` — `formFor`**

  **Description:** `formFor(family, passes)`: the letters a section of `passes` passes sings (spec §1.5): the
  table's form for two, three and four; one pass the family's last letter; five or more the form for four started
  again for the passes there are, the last letter a capital so the section still ends home. The capital is Claude's:
  §1.5 says both "start it again" and "the last letter always comes home" (Open Question 27).

  **Proof:** RED test — `tuneMaker.test.ts`: `formFor('sentence', 3)` is `aaB`.

  **Acceptance criteria:**
  - [x] Two, three and four passes give the table's forms; one pass gives `B` for `sentence` and `halves` and `A`
        for `answer` and `middle`.
  - [x] Five passes of `sentence` give `aabBA`, six `aabBaA`, eight `aabBaabB`.
  - [x] For 1 to 12 passes of each family the answer has that many letters and ends on a capital.
  - [x] Mutant: one pass read as the first letter of the form for two.

  **Verification:**
  - [x] `npx vitest run src/engine/tuneMaker.test.ts` passes.

  **Dependencies:** Task 1.

  **Files:** `src/engine/tuneMaker.ts`, `src/engine/tuneMaker.test.ts`

  **Estimated scope:** XS

### Checkpoint A: the tune on paper
- [x] `npm run build:types`, `npm run lint` clean; `tuneTables.test.ts` and `tuneMaker.test.ts` pass.
- [x] A tune is written from a written progression and a stream alone: nothing in `tuneMaker.ts` reads a song, a
      chord's voicing, a robot, the store or the clock.
- [ ] Reviewed with Crawford before Phase 2.

---

## Phase 2: The tune in bars

- [x] **Task 8: `tuneMaker.ts` — an idea read on a section's chords**

  **Description:** `ideaOnChords(tune, letter, section)`: one pass of a tune's idea (`a` or `A` idea A, `b` or `B`
  idea B; a capital the home landing, a small letter the one in the air) with each note found on the section's own
  chords: `section` is its written progression and its built chords (`BuiltChord.notes`). A core note becomes the
  first slot of its chord that holds its pitch class, with the octave its height gives. A between note becomes a
  slot of its chord whose note lies strictly between the notes either side of it (the nearest the middle; a tie to
  the one nearer the note after); with none, it is not sung and the note before it has its two slots back. A core
  tone no slot holds is not sung (the sweep's `slot` check lists it). This and `tuneBar` take the tune, a letter and
  the section's written progression, where spec §4's sketch hands an idea, a landing and the chords alone: a place
  needs its chord's role and key to become a pitch class, and the octave is the tune's (Task 10).

  **Proof:** RED test — `tuneMaker.test.ts`: a fixture idea's first note on a fixture chord is the first slot that
  holds it.

  **Acceptance criteria:**
  - [x] A core note's slot is the first of its chord that holds its note. Read on a one-colour and a two-colour
        voicing of one progression, an idea gives the same core notes by letter and octave.
  - [x] A between note takes a slot whose note lies strictly between its neighbours, the nearest the middle; on a
        chord with none there it is not sung and the note before it is its full length again.
  - [x] Every slot is 0 to 7; a fixture chord that lacks a core tone drops that note and nothing else.
  - [x] Mutant (spec): a between note taken from outside its neighbours.

  **Verification:**
  - [x] `npx vitest run src/engine/tuneMaker.test.ts` passes.

  **Dependencies:** Task 6.

  **Files:** `src/engine/tuneMaker.ts`, `src/engine/tuneMaker.test.ts`

  **Estimated scope:** M

- [x] **Task 9: `tuneMaker.ts` — `tuneBar`: in bars, at a hold of 1, 2 and 4**

  **Description:** `tuneBar(tune, letter, section, at, singer)`: the events of bar `at.bar` (0 to `at.hold` − 1) of
  chord `at.chord`. Slot `s` of a chord falls in bar `floor(s × hold ÷ 16)` on step `(s × hold) mod 16 + 1`, and a
  note of `n` slots is `n × hold` sixteenths. At a hold of 4 a note that would cross a bar line is cut there and
  struck again on the next bar's first step: two events, nothing held over. Each event is a `MelodyEvent` with an
  id of its own, a `startStep`, a `noteIndex`, an `octave` and its length in `sixteenths` (its `length` a
  placeholder name: the engine reads `sixteenths` first); no rest, no mark. In this task the octave is the height's
  own and the position is 0 (Tasks 10, 11).

  **Proof:** RED test — `tuneMaker.test.ts`: at a hold of 1, a note of 4 slots on slot 4 is one event on step 5,
  4 sixteenths long.

  **Acceptance criteria:**
  - [x] At a hold of 1, 2 and 4, for every bar of both ideas over 200 seeds: every event has a `startStep` of 1 to
        16 and a `noteIndex` of 0 to 7 and ends by its bar's last step; a chord's bars together hold its notes'
        lengths, nothing lost.
  - [x] At a hold of 2 the landing fills its chord's first bar and the second is empty; at a hold of 1 the landing's
        note ends on step 8 and the bar's second half is empty.
  - [x] At a hold of 4 a note of 8 slots is two events, one a bar, each on step 1 and 16 sixteenths long; a note of
        6 slots on slot 0 is 16 sixteenths in the chord's first bar and 8 on step 1 of its second.
  - [x] Mutant (spec): a note left across a bar line at a hold of 4.

  **Verification:**
  - [x] `npx vitest run src/engine/tuneMaker.test.ts` passes.

  **Dependencies:** Task 8.

  **Files:** `src/engine/tuneMaker.ts`, `src/engine/tuneMaker.test.ts`

  **Estimated scope:** M

- [x] **Task 10: `tuneMaker.ts` — in a singer's octave**

  **Description:** `tuneBar`'s `singer.range` (spec §1.6): the tune sits in the octave that puts its whole window
  (A's and B's together) inside the range, with A's first note as near octave 4 (`DEFAULT_NOTE_OCTAVE`) as the range
  allows. The placing is the tune's, so both ideas and both landings move together. Where a range cannot hold the
  window, the nearest octave is taken and a note outside the range sounds an octave in.

  **Proof:** RED test — `tuneMaker.test.ts`: in a range of 2 to 4 a tune whose first note would sit in octave 4
  with notes above the range sits an octave lower.

  **Acceptance criteria:**
  - [x] For each seeded register (`OCTAVE_REGISTERS`) and 200 tunes, every note of both ideas sounds inside the
        range and A's first note is in the octave nearest 4 that allows it.
  - [x] Two singers whose ranges sit an octave apart sing one tune an octave apart, note for note.
  - [x] A range of one octave folds a note outside it an octave in; no slot and no step moves.
  - [x] Mutant: the octave chosen for the idea asked for, not the tune (B's notes jump against A's).

  **Verification:**
  - [x] `npx vitest run src/engine/tuneMaker.test.ts` passes.

  **Dependencies:** Task 9.

  **Files:** `src/engine/tuneMaker.ts`, `src/engine/tuneMaker.test.ts`

  **Estimated scope:** S

- [x] **Task 11: `tuneMaker.ts` — developed: calmer and busier**

  **Description:** `tuneBar`'s `singer.position` and `singer.floor` (spec §1.7), and `tuneChanges(tune, letter)`:
  how many calm changes and how many busy changes an idea has, which a caller hands to `positionAtFullness` with a
  fullness. **Calmer:** each change ties one note into the note before it, in order: the between notes; the notes
  that start off a quarter of their chord; the notes on a chord's second and fourth quarters; the last note first
  in each. The floor is the notes on each chord's first slot and its middle. **Busier:** each change adds one note:
  a between note at each place rule 7 left unmarked, the first first; then each written note of 4 slots or more,
  the longest first, struck again halfway on the same note, each once (the landing among them: it is a note of 8
  slots, and its second strike sits inside its own half). A busy change that would leave a note under `floor`
  sixteenths at the bar's hold is skipped. The changes are made on the idea's slots before it is cut into bars, so
  Task 9's cut still holds.

  **Proof:** RED test — `tuneMaker.test.ts`: at position −1 a fixture idea's last between note is tied into the
  note before it.

  **Acceptance criteria:**
  - [x] Position 0 is the tune as written. Each step under 0 ties one more note in §1.7's order, the last step
        leaving the notes on each chord's first slot and middle; each step over 0 adds one more note, the unmarked
        between places first, then the longest notes struck again.
  - [x] `tuneChanges` counts both sides, and a position past either end plays the end.
  - [x] With a floor of 4 sixteenths at a hold of 1 a busy change that would leave a note under 4 sixteenths is
        skipped and the others still land; no written note is dropped or merged for a floor.
  - [x] At every position, on 200 seeds at a hold of 1, 2 and 4: no written note's start or pitch moves, nothing
        sounds in the half close, the breath or a rest, and every event ends inside its bar.
  - [x] Mutants: a calm change that drops a note of the floor (spec); a busy change that adds a note in the half
        close.

  **Verification:**
  - [x] `npx vitest run src/engine/tuneMaker.test.ts` passes.

  **Dependencies:** Task 9.

  **Files:** `src/engine/tuneMaker.ts`, `src/engine/tuneMaker.test.ts`

  **Estimated scope:** M

- [x] **Task 12: `src/engine/songSingers.ts`, `tuneMaker.ts` — a song's tunes, and what a section sings**

  **Description:** A new pure module. `songTunes(worldKey, place, song)`: the tunes of the song's verse, chorus and
  bridge, each `writeTune` on its type's written progression (the first section of the type that is no connector)
  and the stream `<world>:song:<placeName(place)>:tune:<type>`, the cells chained verse, chorus, bridge through
  `tuneCells`; none for a type the song does not play. Memoised on the world's key, the place and each written
  progression, emptied at a size as `songMemo` is. `sectionTune(worldKey, place, song, index)`: what section
  `index` sings (spec §1.8), as the tune, the type it is of and one letter a pass: a verse, a chorus or a bridge its
  family's form for its passes; a doubled chorus its form for half its passes, twice; the ending chorus the form
  for its own passes; an intro whose `variant` is `'chorus'` the chorus's idea A alone, the `answer` family's form
  for its passes (`aA` at its two); an outro whose `variant` is `'before'` the last letter of the form the section
  before it sings (the last one before it that is no connector), on that tune `relanded` on the outro's own written
  progression. Nothing for an intro or an outro on a walk of its own, a connector, and past the song's last
  section. `relanded(tune, written)` in `tuneMaker.ts` works both ideas' landings out again on `written`'s last
  chord.

  **Proof:** RED test — `src/engine/songSingers.test.ts` (new): a fixture verse of three passes sings its family's
  three letters.

  **Acceptance criteria:**
  - [x] §1.8's table on fixture songs: a verse of three passes its family's three letters; a doubled chorus its
        form twice; the ending chorus the form for its own passes; a chorus-variant intro `aA` of the chorus's tune;
        a before-variant outro one capital, home worked out on the outro's own last chord (a fixture whose last role
        is swapped lands on that chord's home); an own-walk intro or outro, a connector and the gap nothing.
  - [x] In the opener and setlist of all 121 grid worlds, a song's verse, chorus and bridge take different cells for
        A.
  - [x] The same song gives the same tunes each time it comes round and whichever song is asked first; a pinned
        progression for one type gives that type another tune and leaves the others'.
  - [x] Mutants (spec): the tune written from a section's built chords; the doubled chorus read as one long form;
        the outro keeping the borrowed landing. The spec's fourth (the tune's draws taken from the walk's stream)
        cannot be told apart by behaviour here, since a stream is made from its name at each use; As built says so.

  **Verification:**
  - [x] `npx vitest run src/engine/songSingers.test.ts src/engine/tuneMaker.test.ts` passes.

  **Dependencies:** Tasks 6, 7.

  **Files:** `src/engine/songSingers.ts`, `src/engine/songSingers.test.ts`, `src/engine/tuneMaker.ts`,
  `src/engine/tuneMaker.test.ts`

  **Estimated scope:** M

- [x] **Task 13: `songSingers.ts` — the tune's bar on a measure**

  **Description:** `tuneBarOn(sung, section, laid, measure, singer)`: the bar a laid section's tune plays on
  `measure`. `sung` is `sectionTune`'s answer, `section` the song's section (its written progression and built
  chords), `laid` its first bar and its hold. The pass is `floor((measure − start) ÷ (chords × hold))` and its
  letter the pass's; the chord and the bar inside it are counted as `chordPlaceIn` counts them; then `tuneBar`.
  Empty where the tune rests.

  **Proof:** RED test — `songSingers.test.ts`: the first bar of a fixture chorus is the first bar of its first
  letter's idea.

  **Acceptance criteria:**
  - [x] Over a fixture chorus of three passes at a hold of 2, pass 1's bars are its first letter's idea chord by
        chord, two bars a chord, and pass 3's last chord is the home landing and then an empty bar.
  - [x] The same section laid at a hold of 1 and at a hold of 2 plays the same notes on the same slots: the hold-2
        bars are the hold-1 bars spread over twice as many (spec §1.3's tempo edge).
  - [x] Two choruses of one song voiced with other colours give the same core notes by letter on every bar. For
        every section that sings in the opener and setlist of the 121 grid worlds, at a hold of 1, 2 and 4, every
        event of every bar has an index of 0 to 7 and ends inside its bar (spec §5.5).
  - [x] Mutant: the pass counted without the hold (at a hold of 2, pass 2 starts halfway through pass 1).

  **Verification:**
  - [x] `npx vitest run src/engine/songSingers.test.ts` passes.

  **Dependencies:** Tasks 10, 11, 12.

  **Files:** `src/engine/songSingers.ts`, `src/engine/songSingers.test.ts`

  **Estimated scope:** S

### Checkpoint B: the tune in bars
- [x] `npm run build:types`, `npm run lint` clean; `tuneMaker.test.ts` and `songSingers.test.ts` pass.
- [x] Every tune note the engine could be handed is a slot number of its measure's chord and ends inside its bar,
      at a hold of 1, 2 and 4 (Task 13's grid criterion): Melody Logic holds as written.
- [ ] Reviewed with Crawford before Phase 3.

---

## Phase 3: The sweep

- [x] **Task 14: `src/systems/tuneSweep.ts` — the rows**

  **Description:** A new pure module, built as `chordSweep.ts` is. `tuneSweepSong(worldKey, songIndex, bands?)`: one
  song's rows, from `songOf`, `songTunes` and `sectionTune`. For each of its verse, chorus and bridge a tune row: the
  type, its written progression, the family and that family's forms for two, three and four passes, A's cell and
  B's, and both ideas chord by chord. For each section a line: what it sings, a letter a pass, or nothing.
  `tuneSweepWorld(worldKey, bands?)`: the opener and one whole setlist. `tuneSweepWorlds(keys, bands?)`. An idea's
  row is a chord's name (the type's first section's) and eight positions a chord, two slots each: a note by its name
  and octave (A's first note in octave 4, the octave a wide range sings it in), a between note marked with the note
  that section's chords give it (or none), a held position, a rest; then the idea's lowest and highest note, its span
  in semitones, both landings with the tone each takes (the key's tonic, third or fifth, or the chord's root; the
  first colour or the fifth), and `flat` where it is. A note's name is its core tone as its chord spells it.

  **Proof:** RED test — `src/systems/tuneSweep.test.ts` (new): a world's rows hold one row a song, the opener first.

  **Acceptance criteria:**
  - [x] A world's rows are its opener and one setlist in order; each song has a tune row for each of verse, chorus
        and bridge it plays and none for a type it lacks, and a line a section: a letter a pass where it sings,
        nothing on a connector or an own-walk intro or outro.
  - [x] A tune row's written progression is `songOf`'s for that type; its family, forms and cells are `songTunes`'s.
        Every chord of every idea has eight positions; a fixture note of 6 slots is a note and two held positions;
        the half close and the breath are rests; a between note is marked and carries the first section's note for
        it, or none.
  - [x] An idea's lowest note, highest note and span agree with its positions; each landing names its note and the
        tone it takes.
  - [x] The same key gives the same rows.
  - [x] Mutant: a held position written as a rest (a long note and a silence read alike).

  **Verification:**
  - [x] `npx vitest run src/systems/tuneSweep.test.ts` passes.

  **Dependencies:** Tasks 8, 12.

  **Files:** `src/systems/tuneSweep.ts`, `src/systems/tuneSweep.test.ts`

  **Estimated scope:** M

- [x] **Task 15: `tuneSweep.ts` — the checks on paper**

  **Description:** `tuneChecks(song)`: the faults of one song's rows, each with its check, world, song and place
  (the type, the idea, the chord), in spec §1.14's order. This task writes the eight that read a tune as written:
  `core`, `grid`, `window`, `step`, `peak`, `landing`, `breath`, `alike`. The checks read the rows, so a broken twin
  is a row edited by hand, and each check is proven by one. `step` counts a move across a chord change as Task 3
  does. `peak` reads a tune whose forms sing B. `window` reads each idea from its own first note.

  **Proof:** RED test — `tuneSweep.test.ts`: a fixture tune's rows fail nothing; its twin with a note off the
  chord's core tones fails `core`.

  **Acceptance criteria:**
  - [x] Each of the eight passes on a fixture tune and fails on its broken twin: a note that is not one of its
        chord's four core tones (`core`); a note on an odd slot, one of 3 slots, one across slot 8 (`grid`); a note
        over the window (`window`); a move of three rungs, and a move of two not followed by one back (`step`); the
        highest note in A of a tune whose forms sing B (`peak`); a form that ends on a small letter, and two landings
        on one note (`landing`); a note in the last chord's second half, and one in a half close's last four slots
        (`breath`); two tunes of a song in one cell for A (`alike`).
  - [x] Each twin fails its own check; where a twin cannot help failing a second, As built names it. A fault names
        its world, song and place.
  - [x] The opener and setlist of the 121 grid worlds fail none of the eight, or each failure is listed in the
        commit and put to him at Gate T.

  **Verification:**
  - [x] `npx vitest run src/systems/tuneSweep.test.ts` passes.

  **Dependencies:** Task 14.

  **Files:** `src/systems/tuneSweep.ts`, `src/systems/tuneSweep.test.ts`

  **Estimated scope:** M

- [x] **Task 16: `tuneSweep.ts` — the checks as read**

  **Description:** The three checks that read a tune on a section's chords: `slot`, `bars`, `between`. A song's rows
  gain, for each section that sings, its read at a hold of 1, 2 and 4: every bar's events from `tuneBarOn`, each
  beside the written note it came from and the chord it was read on, and the section's between notes marked and
  filled. `tuneChecks` reads them: `slot` lists an index outside 0 to 7, a slot whose note is not the note written,
  and a core tone the chord does not hold (Task 8 leaves it unsung); `bars` an event that sounds past its bar's last
  step; `between` a between note whose slot does not lie strictly between its neighbours. A twin is a read edited by
  hand.

  **Proof:** RED test — `tuneSweep.test.ts`: a fixture section's read fails nothing; its twin with an index of 8
  fails `slot`.

  **Acceptance criteria:**
  - [x] Each of the three passes on a fixture read and fails on its twin: an index of 8, and a slot whose note is
        not the one written (`slot`); an event of 20 sixteenths on step 5 (`bars`); a between note over both its
        neighbours (`between`). A fixture chord that lacks a core tone lists that note under `slot`.
  - [x] Every section that sings in the opener and setlist of the 121 grid worlds is read at a hold of 1, 2 and 4
        and fails none of the three, or each failure is listed in the commit and put to him at Gate T (spec §5.5's
        second criterion).
  - [x] A section's row counts its between notes marked and filled; `tuneChecks` runs all eleven.

  **Verification:**
  - [x] `npx vitest run src/systems/tuneSweep.test.ts` passes.

  **Dependencies:** Tasks 13, 14.

  **Files:** `src/systems/tuneSweep.ts`, `src/systems/tuneSweep.test.ts`

  **Estimated scope:** M

- [x] **Task 17: `src/systems/tuneSweepReport.ts` — the tallies and the report**

  **Description:** `tuneTallies(worlds)`: the families; the forms by pass count; the cells (A's and B's); the ideas'
  spans in semitones; notes a chord; between notes marked, and filled by section; flat ideas kept.
  `formatTuneSweep(worlds)`: the report (spec §1.14). For each world and song, each tune: its written progression,
  its family and three forms, its cells; each idea a line a chord (the chord's name, then its eight positions: a
  note as `E4`, a between note in brackets, a held position as `–`, a rest as `.`); a contour drawing of each idea
  (one line of text a pitch, highest first, a mark where that pitch sounds); its lowest and highest note, its peak
  and both landings with their tones. Then a line a section: what it sings. Then `## Checks` (each failure with its
  world, song and place, or `None.`) and `## Tallies`, last, so the harness can print from it.

  **Proof:** RED test — `tuneSweep.test.ts`: a fixture idea prints in §1.14's shape.

  **Acceptance criteria:**
  - [x] On a fixture world of two songs the tallies count its families, its forms by pass count, its cells, its
        spans, its notes a chord, its between notes marked and filled and its flat ideas; the families sum to the
        tunes.
  - [x] A fixture idea prints a line a chord in §1.14's shape, then its contour (the highest pitch on the first
        line, a mark under every position where that pitch sounds, no line for a pitch that never sounds), then its
        lowest and highest note, its peak and both landings.
  - [x] A section's line reads its type and its letters, or that it sings nothing; a fixture fault prints with its
        world, song and place; a clean sweep prints `None.`; the report ends with `## Tallies`.
  - [x] Mutant: the contour printed lowest first.

  **Verification:**
  - [x] `npx vitest run src/systems/tuneSweep.test.ts` passes.

  **Dependencies:** Tasks 15, 16.

  **Files:** `src/systems/tuneSweepReport.ts`, `src/systems/tuneSweep.test.ts`

  **Estimated scope:** M

- [x] **Task 18: `scripts/sketch/tunes.harness.ts`, `package.json` — `npm run sketch:tunes`, and Gate T's links**

  **Description:** The harness, after `chordGrammar.harness.ts`: one `it` that asserts nothing, run by
  `vitest.sketch.config.ts` so `npm test` never runs it. It sweeps the three presets (`12:68`, `-84:131`, `143:-57`)
  and the first hundred of `SIM_SEED_COORDS` under Classic's bands, writes `formatTuneSweep`'s text to the ignored
  `scripts/sketch/out/tune-sweep.md`, and prints the tallies. `package.json` gains
  `"sketch:tunes": "vitest run --config vitest.sketch.config.ts scripts/sketch/tunes.harness.ts"`.
  **Gate T's links:** for each preset the harness lays the opener as the form does, on the sim's roster for its
  coordinates at the chord sweep's tempo (`SWEEP_BPM`; a live world's tempo comes from its style, which the harness
  does not have, and Task 24 checks each link in the browser). It prints: the number of the opener's first chorus,
  counted from 1 as the `?debug` song line counts, connectors included; each robot the cast has out for the whole
  of that chorus (its group in front) by roster number, with its company or `freelancer`, a lead marked, its seeded
  attack under Classic and its register; and the link,
  `http://localhost:5173/trace-atlas/?seed=<the preset's>&x=<x>&y=<y>&debug&pin=section:<s>,sing:<n>`. The pick `n`
  is the group's first lead whose attack is at or under 0.375 s (two of the tune's slots at the fastest they come
  under Classic: the guardrail's measure, Task 28), else the listed robot with the shortest attack. The guardrail is
  a slice off, and Gate T judges the tune, not a slow voice (Claude's; Open Question 20).

  **Proof:** Run — `npm run sketch:tunes` on the branch: the file written, the tallies and the three links printed.

  **Acceptance criteria:**
  - [x] `npm run sketch:tunes` writes `scripts/sketch/out/tune-sweep.md` for 103 worlds and prints the tallies and
        the run's time; `npm test` does not run it; `git status` shows nothing new (the folder is ignored).
  - [x] The three links are printed, each with its chorus's number and the list it was picked from. Kryndara's
        chorus number is read against the sweep's own page for that world.
  - [x] The tallies and the links are in Results under "Gate T".

  **Verification:**
  - [x] The run above, recorded.

  **Dependencies:** Task 17.

  **Files:** `scripts/sketch/tunes.harness.ts`, `package.json`

  **Estimated scope:** S

### Checkpoint C: the tunes on paper
- [x] `npm run build:types`, `npm run lint`, `npm test` clean (full suite; a worker timeout of backlog 66's kind
      named apart from a failing test).
- [x] `npm run sketch:tunes` has run on the branch; the 121 grid worlds fail no check, or each failure is listed
      for Gate T.
- [x] `tuneSweep.ts` and `tuneSweepReport.ts` read no store, clock, Tone or GSAP.
- [ ] Reviewed with Crawford before Phase 4. He may read the sweep here, ahead of Gate T: a strike made now is one
      less at the gate.

---

## Phase 4: The switch

- [x] **Task 19: `types/song.ts`, `debugParams.ts`, `songForm.ts` — the pin's `sing` part**

  **Description:** `SongPin` gains `sing?: string`, a robot's number in the roster as written, 1 the first.
  `PLACE_PARTS` gains `sing`, so the part is kept as written, a second one is dropped, and it is never a part the
  world opens on. `pinFaults` names a `sing` that is not a whole number from 1, and one over `MAX_ROBOTS`, in the
  shape of its other sentences (`pin: "x" is not a robot's number (1 to 12); "sing:x" is ignored`). It rides
  `SongEnv.pin` as the other parts do: read on the dev server only, never stored, saved, linked or shown.

  **Proof:** RED test — `src/utils/debugParams.test.ts`: `parsePinParam('sing:4')` keeps `sing: '4'` and has no
  `opensOn`.

  **Acceptance criteria:**
  - [x] `sing:4` is kept as written beside a type's part, `band`, `song` and `section`; `section:3,sing:4` keeps both, with
        no `opensOn`; a second `sing` is dropped; `readSongPin` off the dev server is null.
  - [x] `pinFaults` names `sing:0`, `sing:x`, `sing:1.5` and `sing:13`, and says nothing of `sing:4`.
  - [x] A pin of `sing:4` alone gives the song (`songOf`) and the laid sections a world has with no pin.
  - [x] Mutant: `sing` read as a part the world opens on.

  **Verification:**
  - [x] `npx vitest run src/utils/debugParams.test.ts src/engine/songForm.test.ts` passes.

  **Dependencies:** None.

  **Files:** `src/types/song.ts`, `src/utils/debugParams.ts`, `src/utils/debugParams.test.ts`,
  `src/engine/songForm.ts`, `src/engine/songForm.test.ts`

  **Estimated scope:** M by files (five), small in each: one pin part and one fault

- [x] **Task 20: `songSingers.ts` — the switch's sung bars**

  **Description:** `sungBarsOn(world, laid, measure, roster, pin)`: each robot's sung bar on a measure, by robot id.
  `world` is the world's key, the place and the song; `roster` is the fleet in order, each robot's id, octave range
  and floor. In this slice it reads the pin alone (spec §1.13): under `sing:<n>` the roster's robot `n` has the
  tune's bar (`tuneBarOn`, position 0, its own range and floor) on every bar `outOn` has it out in a section that
  sings a tune, and an empty bar where the tune rests. No casting, no guardrail, no room, no lift.

  **Proof:** RED test — `src/engine/songSingers.test.ts`: under `sing:4` the fourth robot has the tune's bar on the
  first bar of a chorus it is out for.

  **Acceptance criteria:**
  - [x] Under `sing:4` the fourth robot has the tune's bar on a bar it is out, in its own octave range; on a bar
        where the tune rests (the breath at a hold of 2) its bar is there and empty.
  - [x] A robot of a group behind has the tune's bar from its spell's first bar to its last and none outside it.
  - [x] It has no sung bar on a bar it is not out, in a section that sings nothing and in the gap; no other robot has
        one; with no pin, or a `sing` that names no robot of the roster, nobody has.
  - [x] Mutant: the sung bar given on every bar of the section, out or not.

  **Verification:**
  - [x] `npx vitest run src/engine/songSingers.test.ts` passes.

  **Dependencies:** Tasks 13, 19.

  **Files:** `src/engine/songSingers.ts`, `src/engine/songSingers.test.ts`

  **Estimated scope:** S

- [x] **Task 21: `src/engine/audioEngine/melodyRegistry.ts` — a sung bar first**

  **Description:** `entriesForStep` takes the measure's sung bars as a trailing argument, `sung`. A registered
  robot's bar is its sung bar, else its seat's, else its own. `SungBar` is a bar's entries by step with the events
  they came from, built once a measure by `sungBarOf(robotId, events, key)`: every entry at level 0 with no accent
  (a tune's development is the tune's own, Task 11), so a step is a map read. An empty sung bar plays nothing. A
  chair whose lead has a sung bar follows that bar (`chairEvents` on the sung events), not the lead's home melody.
  A robot with Click Track on plays the click, as today.

  **Proof:** RED test — `src/engine/audioEngine/melodyRegistry.test.ts`: a robot with a sung bar plays its note on
  the step and not its own melody's.

  **Acceptance criteria:**
  - [x] A robot with a sung bar plays it and neither its seat's bar nor its own; a robot with none plays as today
        (the existing cases pass with `sung` left out).
  - [x] An empty sung bar plays nothing on every step of the bar.
  - [x] A chair whose lead has a sung bar follows that bar along the ladder, note for note in time; a chair with a
        sung bar of its own plays that and does not follow.
  - [x] A robot with Click Track on and a sung bar plays the click.
  - [x] Mutants (spec): falling through to its own melody on a rest; the chair following the lead's home melody.

  **Verification:**
  - [x] `npx vitest run src/engine/audioEngine/melodyRegistry.test.ts` passes.

  **Dependencies:** None (it takes plain events).

  **Files:** `src/engine/audioEngine/melodyRegistry.ts`, `src/engine/audioEngine/melodyRegistry.test.ts`

  **Estimated scope:** M

- [x] **Task 22: `src/engine/AudioEngine.ts` — the measure's read carries the sung bars**

  **Description:** `MeasureRead` gains `sung`. `readOn` builds it once a measure: `sungBarsOn` on the world's song
  (`songOf(worldKey, songIndex, getSongPin(), currentSongBands())`), its place (`songPlace`), the laid section, and
  the roster with each robot's `octaveRange` and `developmentOptionsOf(robot, bpmTop).floor`; each bar through
  `sungBarOf`. `stepNotes` hands it to `entriesForStep`. A sung note is pitched as every note is: from
  `chordAt(...).notes` at its index, for its own measure. Scheduling is untouched: the notes go out through
  `scheduleNote` on the transport's path, as a seat's do.

  **Proof:** RED test — `src/engine/AudioEngine.test.ts`: under `sing:<n>` a tune's note on a section's second chord
  is scheduled with that chord's letter.

  **Acceptance criteria:**
  - [x] Under the pin the measure's read carries robot `n`'s sung bar on a bar it is out in a section that sings;
        with no pin `sung` is empty and every note scheduled is today's (the existing live-tick cases pass as they
        are).
  - [x] `stepNotes` pitches a sung note from `chordAt(...).notes` at its index for its own measure, in the event's
        octave: a tune's bar on a section's second chord takes that chord's letter.
  - [x] The sung bars are worked out once a measure: the sixteen steps of a bar make one `sungBarsOn` call.
  - [x] Mutant: a sung note pitched from the section's first chord whatever the measure.

  **Verification:**
  - [x] `npx vitest run src/engine/AudioEngine.test.ts src/engine/audioEngine/melodyRegistry.test.ts` passes; the
        song files pass (nothing moves with no pin).

  **Dependencies:** Tasks 20, 21.

  **Files:** `src/engine/AudioEngine.ts`, `src/engine/AudioEngine.test.ts`

  **Estimated scope:** M

- [x] **Task 23: the cost**

  **Description:** Timed in `tunes.harness.ts`, in rounds as `howBusy.harness.ts` times a step, in µs: a song's
  three tunes written cold (`songTunes` with its memo emptied) over the grid's songs; a measure's `sungBarsOn` under
  the pin; a step through `entriesForStep` with a sung bar beside the same step without one. Beside today's
  figures, taken in the same run: `songOf` (about 2.1 ms a world) and `entriesForStep` (about 19 µs a step). No bar
  is set (A30): it is reported.

  **Proof:** Run — the harness's cost part, its numbers in Results.

  **Acceptance criteria:**
  - [x] Results, "Gate T", holds the three costs, each beside its figure for today from the same run.
  - [x] A step with a sung bar is a map read: its time is not over a step's without one by more than the run's own
        noise, or the difference is put to him at Gate T.

  **Verification:**
  - [x] `npm run sketch:tunes`, recorded.

  **Dependencies:** Tasks 18, 22.

  **Files:** `scripts/sketch/tunes.harness.ts` (Results in this plan)

  **Estimated scope:** XS

- [x] **Task 24: the browser look**

  **Description:** On the dev server with `?debug`, Task 18's three links (spec §5.3, "after `tune`"). On each: the
  world opens on its first chorus and the picked robot sings the chorus's tune; its notes over the first pass, read
  from the engine's note events with a console probe, are the sweep's page for that world's chorus, letter for
  letter. On Kryndara, a tempo drag across a hold edge (79 to 80 BPM): the next section laid sings the same tune at
  the same speed over twice the bars. No console error; with no pin the same world plays as on `main`.

  **Proof:** Look — the three links and the drag, what was seen in Results.

  **Acceptance criteria:**
  - [x] On each preset the picked robot's notes over the chorus's first pass match the sweep's idea line for it;
        any link whose robot is not out, or whose section is not the chorus, is fixed in the harness and printed
        again.
  - [x] The drag from 79 to 80 BPM on Kryndara: the next section laid holds a chord two bars and sings the same
        notes on the same slots.
  - [x] Anything not looked at is flagged for him by name.

  **Verification:**
  - [x] The looks above, recorded in Results under "Gate T".

  **Dependencies:** Tasks 18, 22.

  **Files:** none (Results in this plan)

  **Estimated scope:** XS

- [x] **Task 25: `docs/reference/TUNE_SHEET.md` — the sheet**

  **Description:** A new sheet, as the chord grammar's is: the words (a slot, a cell, an idea, a phrase, the half
  close, a landing, home and in the air, the breath, a family, a form, a between note, a rung, the window); the ten
  cells row by row as `TUNE_CELLS` holds them; the four families and their forms; the tune's numbers from
  `constants/index.ts`; the nine rules in short; how to read the sweep (an idea's line, the brackets, `–` and `.`,
  the contour, the eleven checks, the tallies); how to strike a row (a cell, a form, an odd, a rule's number: which
  field to edit, then `npm run sketch:tunes`); and the switch, with Gate T's three links.

  **Proof:** Read — human review. No test file.

  **Acceptance criteria:**
  - [x] Every cell, form and number in the sheet matches `tuneTables.ts` and `constants/index.ts` as built, checked
        row by row.
  - [x] The three links are Task 18's as Task 24 left them; every link in the sheet resolves.

  **Verification:**
  - [ ] Manual review (his read); links resolve (checked: every relative link's file exists, the anchor is "Gate T").

  **Dependencies:** Tasks 18, 24.

  **Files:** `docs/reference/TUNE_SHEET.md`

  **Estimated scope:** S (docs only)

- [x] **Task 26: the docs — the tune and the switch**

  **Description:** What the slice built, where the docs keep it. `docs/MELODY_SYSTEM.md`: a part, "The tune": the
  grid, an idea, the forms, how a tune is read on a section's chords, in bars and in an octave, how it is developed,
  which tune a section sings; it says plainly that nobody is cast to sing yet. `docs/HARMONY_SYSTEM.md`: how a tune's
  note finds its slot (a core tone's first slot; a between note's). `docs/SONG_SYSTEM.md`: the pin's `sing` part,
  the sweep (`npm run sketch:tunes`), the tunes remembered beside the song. `docs/reference/` gains nothing more
  (Task 25). `docs/todo/roadmap.md`'s entry for 103 and `docs/todo/plan.md`'s Stage 6 line say the spec and the plan
  are written and the `tune` slice is built, with Gate T next. The spec gains "As built" notes where the build
  departed (the names this plan pinned; `tuneBar`'s arguments). CLAUDE.md is not touched (Task 71).

  **Proof:** Read — human review. No test file.

  **Acceptance criteria:**
  - [x] Every function, constant and file the three docs name exists as named; every number matches the constants.
  - [x] No doc says a singer is cast, a band makes room or a voice is lifted: those are later slices.
  - [x] Links resolve; `npm run lint` clean.

  **Verification:**
  - [ ] Manual review (his read); links resolve (checked: every relative link and anchor the task added resolves).

  **Dependencies:** Tasks 22, 25.

  **Files:** `docs/MELODY_SYSTEM.md`, `docs/HARMONY_SYSTEM.md`, `docs/SONG_SYSTEM.md`, `docs/todo/roadmap.md`,
  `docs/todo/plan.md`, `docs/specs/THE_SINGER.md`

  **Estimated scope:** S (docs only)

### Checkpoint D = Gate T: are they tunes? (stop)
- [x] `npm run build:types`, `npm run lint`, `npm test`, `npm run build` all clean.
- [x] **The read.** `npm run sketch:tunes` rerun on the branch's last commit; the file is his: the three presets'
      pages, and as many of the hundred as he likes. **He strikes cells, forms and rules:** a cell that reads
      square, a form that does not come home, an odd, a rule's number. Each strike is an edit to `tuneTables.ts` or
      a constant, and the sweep is rerun until it reads clean to him (Task 27).
- [x] **The hearing (Ear).** Each preset's chorus tune on the switch, at Task 18's three links. **It passes if he
      says they are tunes:** he can hum a chorus's tune back once it has come round twice, and it goes somewhere (a
      high point, then a landing).
- [x] **If they are not tunes after the strikes, the stage stops here.** Not needed: he closed the gate.
- [x] The cost, the flat ideas kept and any check that failed, put to him here.
- [x] Reviewed with Crawford: his words in Results, "Gate T decisions". His PR and the merge before slice 2 branches
      are still to come.

- [x] **Task 27: his strikes, pinned**

  **Description:** Every strike from Gate T written into `tuneTables.ts`, `constants/index.ts` or, for a rule,
  `tuneMaker.ts` (a rule's change RED first, as any behaviour), with `tuneTables.test.ts` still green (a strike that
  breaks an invariant is put back to him), the sweep rerun, the pins that move in `tuneMaker.test.ts`,
  `songSingers.test.ts` and `tuneSweep.test.ts` re-pinned and named, and the sheet and the spec's §1.3 to §1.8 and
  §7.3 brought to match. Zero strikes is a line in Results saying so.

  **Proof:** Read — the strikes in Results, each named; Run — the sweep rerun. A struck rule is a RED test.

  **Acceptance criteria:**
  - [ ] Results, "Gate T decisions", lists each strike and the row, constant or rule it changed, or says he struck
        none.
  - [ ] The tables and the sheet agree row for row; the spec's tables match the code.

  **Verification:**
  - [ ] The focused tests pass; the sweep rerun.

  **Dependencies:** Gate T.

  **Files:** `src/data/tuneTables.ts`, `src/constants/index.ts`, `src/engine/tuneMaker.ts`,
  `docs/reference/TUNE_SHEET.md`, `docs/specs/THE_SINGER.md`, and the tests whose pins move

  **Estimated scope:** XS to M (by his strikes)

  **Done (2026-12-13):** one strike, the octave window, ruled and built (b10a99a6, bb1f9285); Results, "Gate T
  decisions". No cell, form or other number struck.

---

## Slice 2: `feature/singer-cast`

From `main` once slice 1 is on it and Gate T has passed.

## Phase 5: The guardrail

- [x] **Task 28: `src/data/bands/singer.ts` — `singerAttackCap`, `singerBands`**

  **Description:** A new band file beside `founder.ts`. `singerAttackCap(bpm)`: the longest attack a singer may draw
  under a tempo band (spec §1.9): two of the tune's slots at the band's shortest slot. A slot is `15 × hold ÷ bpm`
  seconds: shortest at the band's top, or 0.1875 s where the band crosses 80 or 160 BPM (its bottom under the edge,
  its top at or over it). The hold's edges are read from `HOLD_SLOW_BELOW_BPM` and `HOLD_FAST_FROM_BPM`, so a moved
  edge moves the cap; the band file imports the constants and nothing from the engine (`songForm.ts` imports the
  band tables). `singerBands(bands, bpm)`: `bands` with `robot.attack` and
  `robot.shapedAttack` held under the cap, and `robot.octaveRegister`'s bass weight at 0. A band under the cap is
  the same object; one across it keeps its bottom and takes the cap as its top; one over it collapses onto the cap
  (the singer wins, the reverse of the founder rule). Every other key passes through as the same object, and a table
  that holds only some of the three keys has those narrowed. `SingerDrawBands` names the three. Generic over the
  table, as `founderBands` is. The tempo band is a second argument (Open Question 23).

  **Proof:** RED test — `src/data/bands/singer.test.ts` (new): `singerAttackCap` of 40 to 100 BPM is 0.375 s.

  **Acceptance criteria:**
  - [x] `singerAttackCap`: 0.375 s for 40 to 100 BPM (it crosses 80) and for a band that crosses 160; 0.667 s for 25
        to 45; 0.429 s for 110 to 140; a band that starts on 80 does not cross it (80 to 100: 0.6 s).
  - [x] `singerBands`: an attack band under the cap is the same object; one across it keeps its bottom and takes
        the cap as its top; one over it collapses onto the cap; `robot.shapedAttack` the same.
  - [x] The register pick's bass weight is 0 and the others are as they were; a pick that weighs bass alone gives
        low; every other key is the same object.
  - [x] Mutants (spec): the cap as a floor; the collapse onto the band's own bottom (the founder rule's direction);
        the bass weight left.

  **Verification:**
  - [x] `npx vitest run src/data/bands/singer.test.ts` passes.

  **Dependencies:** None.

  **Files:** `src/data/bands/singer.ts`, `src/data/bands/singer.test.ts`

  **Estimated scope:** S

  **Done (2026-12-14), on `feature/singer-cast`:** built as written; 44 tests, 20 mutants run and all killed (the three
  the task names, and the edges hardcoded, the cap read at the band's top, a bottom or a top on an edge, one slot, the
  lit share dropped, a missing key gaining an entry, the cap fixed at Classic's tempo). Where it goes past the words
  above: the stretches of tempo (`HOLDS`) are read from the two constants, so the cap is each stretch the band touches
  taken at its top, or just under its edge where the band crosses one (a top on an edge crosses it, a bottom does
  not); the tune's shortest note is read off `TUNE_CELLS` (2 slots) and not written as a 2, so a cell struck to one
  slot moves the cap (Open Question 2); a pick that weighs bass alone gives low `1`. `singerBands` takes a table with
  at least one of the three keys (`Partial<SingerDrawBands>`): a Melody table is a type error, not a no-op. **Still
  his, as Results, "Gate T decisions", left it:** whether a singer still never draws the bass register now that the
  tune is sung in octaves 3 to 6 whatever its range. **Ruled 2026-12-14: it does; the rule stays** (his words under Open
  Question 6: the bass gets lost on bad speakers and he cannot tell when). Built as the plan has it (Open Question 6's default).

- [x] **Task 29: `src/systems/spawnSystem.ts` — spawn and the baseline take a singer, dark**

  **Description:** `generateAudioAttributes(noiseMap, offset, singer = false)`,
  `generateRobotAudioBaseline(noiseMap, spawnCount, priorBaselines, founder = false, singer = false)` and
  `spawnRobot`'s option `singer`, its alea fallback too. With the flag the Envelope draw and the register pick read
  `singerBands` of the bands they read today, under the loaded theme's tempo band. What is drawn against the attack
  or the register follows the ones it lands on, as it follows any robot's: the density's reach (the attack rail),
  the Volume bias, the low-pass seed. No other band is narrowed. Nobody hands the flag in, so no world changes.

  **Proof:** RED test — `src/systems/spawnSystem.test.ts`: `generateRobotAudioBaseline` with the flag, at a sim
  world's index whose seeded attack is over 0.375 s, gives one at or under it.

  **Acceptance criteria:**
  - [x] With the flag, at every roster index of the 121 sim worlds under Classic: the attack is at or under 0.375 s
        and the register is not bass; `spawnRobot` with the option and the baseline with the flag agree field for
        field.
  - [x] The density sits inside the attack rail of the attack it landed on; the Volume bias and the low-pass seed
        are the landed register's. Every field not drawn from, or against, the attack or the register is the
        unflagged robot's.
  - [x] `spawnRobot` with no noise map takes the same cap.
  - [x] With the flag false or left out every field is today's: the file's existing cases pass as they are.
  - [x] Mutants: the flag read by spawn and not by the baseline; the Volume bias read from the register before the
        narrowing.

  **Verification:**
  - [x] `npx vitest run src/systems/spawnSystem.test.ts src/utils/sessionDiff.test.ts` passes.

  **Dependencies:** Task 28.

  **Files:** `src/systems/spawnSystem.ts`, `src/systems/spawnSystem.test.ts`

  **Estimated scope:** M

  **Done (2026-12-14), on `feature/singer-cast`:** built as written; 11 tests under "a singer's draw" in
  `spawnSystem.test.ts`, 4 mutants run and all killed (the baseline not reading the flag, spawn not reading the
  option, the Volume bias read off the plain register, the low-pass seed read off the plain register). The tempo band
  is `getBand('bpm')`, the loaded theme's, read where `currentMelodyBands().bpm` reads it. The flag lives in
  `generateAudioAttributes` alone: the attack rail, the Volume bias and the low-pass seed follow the attack and the
  register it returns with no other change. The no-locale path (a constant noise map) never lands on bass plain, so
  only its attack shows the flag at work there; the all-world test covers the register. **The register half is built
  as the plan has it (Open Question 6's default, bass weight 0); ruled his 2026-12-14: it stays** (see Task 28's Done).

- [x] **Task 30: `spawnSystem.ts`, `constants/index.ts` — `singerIndices`**

  **Description:** `singerIndices(membership, rosterSize)` beside `founderIndices`: the roster indices of the first
  `SINGERS_MAX` (3, new in `constants/index.ts`) robots in no seeded company, lowest first. The one reading of "a
  seeded singer" that spawn, the baseline and the deal share. No caller yet.

  **Proof:** RED test — `spawnSystem.test.ts`: a membership of `[[0, 1, 2], [3, 4]]` in a roster of 8 gives 5, 6
  and 7.

  **Acceptance criteria:**
  - [x] The first three indices in no company, in order; two in a world of two freelancers, one of one, none of
        none; never a company's member.
  - [x] Over the 121 sim worlds every answer holds two or three indices, none in a company of
        `generateCompanyMembership`.
  - [x] Mutant: the first three roster indices, whatever their company.

  **Verification:**
  - [x] `npx vitest run src/systems/spawnSystem.test.ts` passes.

  **Dependencies:** None.

  **Files:** `src/systems/spawnSystem.ts`, `src/systems/spawnSystem.test.ts`, `src/constants/index.ts`

  **Estimated scope:** XS

  **Done (2026-12-14), on `feature/singer-cast`:** built as written; 8 tests in `spawnSystem.test.ts` ("singerIndices:
  the first freelancers of a roster"), 2 mutants run and both killed (the company test dropped, so the first three
  roster indices whatever their company; the cap read as `<=`, so four). The grid test also checks lowest first and
  that no freelancer below the last singer is left out, and that some world holds three (so the cap is read, not
  met by chance). `singerIndices` takes `membership` as `generateCompanyMembership` gives it, in any member order, and
  no caller yet. `npm run build:types` and ESLint clean; `spawnSystem.test.ts` + `sessionDiff.test.ts` 692 passed.

- [x] **Task 31: `aspectDeal.ts`, `spawnSystem.ts` — the deal takes a singer; the guardrail switched on**

  **Description:** `dealtFields` gains `singer`: at a singer's deal index the resolved bands go through
  `singerBands(resolved, resolved.bpm)`, as a founder's go through `founderBands`, so a dealt singer is what it
  would have been had it spawned under the aspect. Then `singerIndices`' answer is handed in at all five call sites
  in this one commit: `spawnInitialRoster` (the `singer` option), `generateRobotRosterBaseline`,
  `applyDealToBaselines`, `applyAspectDeal` and `rederiveLoading`. **This commit changes the sound of the first
  three freelancers of every seeded world.** It is one commit because spawn, the baseline and the deal are held
  equal by tests; `dealtFields` is private, so its flag is tested through its three callers. Every pin that moves is
  named old to new in the commit.

  **Proof:** RED test — `spawnSystem.test.ts`: over the 121 sim worlds under Classic every seeded singer's attack is
  at or under 0.375 s.

  **Acceptance criteria:**
  - [x] Over the 121 sim worlds under Classic every singer's attack is at or under 0.375 s and its range is not
        bass; the fourth freelancer on and every company member have the fields the unflagged functions give.
  - [x] `aspectDeal.test.ts`: a singer dealt Swelling draws an attack of 0.3 to 0.375 s and keeps Swelling's sustain
        and release; dealt Bowed, 0.375 s; the fourth freelancer dealt Bowed keeps 0.4 to 1.2 s; a re-deal in place
        and a theme change give a singer the fields a fresh spawn under the same picks has.
  - [x] `sessionDiff.test.ts`: an untouched world under every theme and under each Envelope pick saves as
        `robotOverrides: {}`.
  - [x] Mutants (spec): the flag dropped from each of the five call sites in turn; the cap worked out from Classic's
        tempo band under another theme.
  - [x] The song files pass, and every other test pinned on a seeded freelancer's sound, each moved pin named.

  **Verification:**
  - [x] `npx vitest run src/systems/spawnSystem.test.ts src/systems/aspectDeal.test.ts src/utils/sessionDiff.test.ts`
        passes; the song files pass; `npm test` clean.

  **Dependencies:** Tasks 28, 29, 30.

  **Files:** `src/systems/aspectDeal.ts`, `src/systems/aspectDeal.test.ts`, `src/systems/spawnSystem.ts`,
  `src/systems/spawnSystem.test.ts`, `src/utils/sessionDiff.test.ts`, and the tests whose pins move

  **Estimated scope:** M (one flag and five call sites of a line each; the pins are the bulk. It cannot be split)

  **Done (2026-12-14), on `feature/singer-cast`:** built as written, in one commit. `dealtFields` takes `singer` and reads
  `singerBands(resolved, resolved.bpm)` (the resolved table's own tempo band, so the cap is the loaded theme's); the five
  call sites hand `singerIndices`' answer in (`spawnInitialRoster` over `MAX_ROBOTS`, the others over the roster they
  hold). Tests: 4 in `spawnSystem.test.ts` ("the guardrail on", the 121 sim worlds), 6 in `aspectDeal.test.ts` ("the deal
  narrows a singer": Swelling 0.3 to 0.375 s, Bowed 0.375 s, the fourth freelancer and members unmoved, every theme live
  against baseline, the theme's own cap, re-deal in place and theme change against a fresh build), 14 in `sessionDiff.test.ts`, one a theme:
  an untouched world saves `robotOverrides: {}` with no pick and each Envelope pick, three
  worlds a case). 7 mutants run and all killed (the flag dropped from each of the five call sites in turn, the cap read from
  Classic's tempo band, `dealtFields` ignoring the flag). **Pins moved, old to new:** `spawnSystem.test.ts` "Classic parity:
  a fixed roster baseline" (a roster of three is all singers: attacks 0.7031 -> 0.1398, 0.9793 -> 0.1899, 0.1807 -> 0.0450 s;
  registers of robots 1 and 2 [2, 4] -> [3, 5]; densities 1 -> 2 and 25 -> 82; volumes 0.78 -> 0.73 and 0.83 -> 0.78) now
  reads the unflagged draw, so it stays the bands' parity pin; "the deal pass (band-table T27)" applyDealToBaselines test,
  robot 9 (a singer in that world) density 22 -> 57, its expected robot now drawn with the singer flag. No other pin moved.
  `npm run build:types`, ESLint (0 errors) clean; full suite 16,685 passed, 0 failed, 1 skipped.

### Checkpoint E: the guardrail
- [x] `npm run build:types`, `npm run lint`, `npm test` clean (full suite).
- [x] Every seeded singer of the grid is inside its theme's cap and off the bass register; nobody else moved; an
      untouched world saves no override under every theme and every Envelope pick.
- [x] `singer.ts` reads no store; `robotFieldDerivation.ts` is untouched (the guardrail narrows the bands it is
      handed, as the founder band does).
- [x] Reviewed with Crawford before Phase 6. (2026-12-14: read through, "so far i'm happy"; the bass-register rule ruled to stay,
      Open Question 6; Task 32 is run in another session.)

---

## Phase 6: The casting and the singers laid

- [x] **Task 32: `songSingers.ts`, `constants/index.ts` — `castingOf`**

  **Description:** `castingOf(worldKey, place, roster, pin?)`: a song's casting (spec §1.10), `{ drawn, kind, join,
  singers }`. Two draws on the stream `<world>:song:<placeName(place)>:singers`, taken whatever the roster holds:
  who sings (`one`, `two` or `three` on `SINGER_CASTING_ODDS`: 0.25, 0.4, 0.35), then the part its fuller choruses
  add (`none`, `harmony` or `counter` on `SINGER_JOIN_ODDS`: 0.35, 0.4, 0.25). `drawn` is the first draw; `kind` is
  what the roster's freelancers allow of it (`three` reads as `two` with two of them; every casting as `one` with
  one). `join` is the second draw as drawn. `singers` holds the robots the casting uses, by cast: of the first
  `SINGERS_MAX` robots with no company in the roster handed in, the first is `main`, the second `chorus` (under
  `two` and `three`), the third `bridge` (under `three`). With no freelancer it is empty. `pin` is taken and first
  read in Task 33. Both odds are new in `constants/index.ts`.

  **Proof:** RED test — `src/engine/songSingers.test.ts`: the same world and place give the same casting.

  **Acceptance criteria:**
  - [x] The same world and place give the same casting, whichever song is asked first; the opener and each slot
        draw their own.
  - [x] Over the grid's songs the shares of `drawn` sit within five points of `SINGER_CASTING_ODDS`, and those of
        `join` within five of `SINGER_JOIN_ODDS`.
  - [x] The singers are the first three robots with no company in the roster handed in, so a freelancer moved into a
        company hands its place to the next. Under `one` only `main` is cast, under `two` `main` and `chorus`.
  - [x] With two freelancers `three` reads as `two` and `drawn` is still `three`; with one every `kind` is `one`;
        with none there are no singers.
  - [ ] Mutant (spec, with Task 37): the casting drawn from the slot's own stream (a redraw then moves the song's
        passes).

  **Verification:**
  - [x] `npx vitest run src/engine/songSingers.test.ts` passes.

  **Dependencies:** None (slice 1 merged).

  **Files:** `src/engine/songSingers.ts`, `src/engine/songSingers.test.ts`, `src/constants/index.ts`

  **Estimated scope:** S

  **Done (2026-12-14), on `feature/singer-cast`:** built as written, in one commit, plus `SingerCast` in `types/song.ts` (Task 34 reads it, not adds it). `castingOf` takes the two draws on `<world>:song:<place>:singers` whatever the roster holds, `drawn` and `join` laid end to end on `SINGER_CASTING_ODDS` and `SINGER_JOIN_ODDS`; `kind` is `drawn` capped by the freelancers the roster holds; `singers` is the first `SINGERS_MAX` robots with no company. The `pin` is taken as `_pin` and unread until Task 33. Tests: 10 in `songSingers.test.ts` ("castingOf"; the shares over the 121 grid worlds). 3 mutants run, all killed (`kind` not capped; the roster in the stream; companies ignored). The spec mutant (the casting from the slot's own stream) waits for Task 37. `npm run build:types` and ESLint clean.

- [x] **Task 33: `types/song.ts`, `debugParams.ts`, `songForm.ts`, `songSingers.ts` — the pin's `cast` part**

  **Description:** `SongPin` gains `cast?: string`; `PLACE_PARTS` gains `cast` (kept as written, never a part the
  world opens on). `pinFaults` names a `cast` that is not `one`, `two` or `three`, and a `cast` beside a `sing` (it
  is ignored under one). `castingOf` reads the pin: `cast:<kind>` stands in for the first draw (`drawn` is the
  pin's, `kind` what the freelancers allow of it), the second draw as drawn. Under `sing:<n>` the casting is `one`
  and its main singer is the roster's robot `n`, in a company or not: the song's one voice (spec §1.13). A `sing`
  that names no robot of the roster is read as no pin.

  **Proof:** RED test — `src/utils/debugParams.test.ts`: `parsePinParam('cast:two')` keeps `cast: 'two'` and has
  no `opensOn`.

  **Acceptance criteria:**
  - [x] `cast:two` is kept as written and opens the world on nothing; off the dev server nothing is read.
        `pinFaults` names `cast:four`, and `cast:two` beside `sing:4`.
  - [x] Under `cast:three` every song's `drawn` is `three` and its `join` is its own draw; in a world of two
        freelancers its `kind` is `two`.
  - [x] Under `sing:4` every song is cast `one` with the fourth robot as `main`, a company's member included, and no
        other singer.
  - [x] Mutant: the pin's `cast` read as `kind` (a world of two freelancers lays a bridge singer that is not there).

  **Verification:**
  - [x] `npx vitest run src/utils/debugParams.test.ts src/engine/songForm.test.ts src/engine/songSingers.test.ts`
        passes.

  **Dependencies:** Task 32.

  **Files:** `src/types/song.ts`, `src/utils/debugParams.ts`, `src/utils/debugParams.test.ts`,
  `src/engine/songForm.ts`, `src/engine/songForm.test.ts`, `src/engine/songSingers.ts`,
  `src/engine/songSingers.test.ts`

  **Estimated scope:** M by files (seven), small in each: one pin part, one fault, one reader

  **Done (2026-12-14), on `feature/singer-cast`:** built as written, in one commit, plus `pinnedCast` in `songPin.ts`
  (the reader `pinFaults` and `castingOf` share, as `pinnedSinger` is). `cast` joins `PLACE_PARTS` (read, never a part
  the world opens on); `pinFaults` names a `cast` that is none of the three, and a good `cast` beside a good `sing`
  (a bad one is named alone, a bad `sing` beside a `cast` leaves the cast standing). `castingOf` still takes both draws
  whatever the pin says, so no other song's draw moves: `cast:<kind>` replaces the first (`drawn` the pin's, `kind` what
  the freelancers allow of it), and `sing:<n>` with a robot `n` in the roster gives `drawn` and `kind` `one`, `main` that
  robot (a company's member too) and no other singer, the join as drawn. Tests: 2 in `debugParams.test.ts` (parse) and
  1 (`readSongPin`, the off-dev-server read extended by one query), 3 in `songForm.test.ts`, 6 in `songSingers.test.ts`
  ("castingOf under the pin"). 1 mutant run, killed (the pin's `cast` read as `kind`). `npm run build:types` and ESLint
  clean; the three files pass (451 tests).

- [x] **Task 34: `types/song.ts`, `songForm.ts`, `spawnSystem.ts` — `LaidSinger`, `LaidSection.singers`, the copies**

  **Description:** `SingerCast` (`main`, `chorus`, `bridge`) and `LaidSinger { id, cast, from, to, sings? }`: a
  singer's spell in a laid section, plain JSON, and `sings: true` on the one cast for the section's tune (Open
  Question 19). `LaidSection` gains `singers: LaidSinger[]`, required, the main singer first. Every place that makes
  a laid section carries the list, empty for now: `layFresh`'s three returns and the gap. `copyOfLaid` copies it.
  The song start carries it as its groups are carried, by roster index: `StartSection`, `generateSongStart`,
  `songStartState`. The 41 `LaidSection` literals in eleven test files gain `singers: []` (`hudLines.test.ts` 14,
  `sectionGroups.test.ts` 8, `AudioEngine.test.ts` 5, `songForm.test.ts` 3, `workLoop.integration.test.ts` 3,
  `AudioDebugHud.test.tsx` 2, `AudioEngine.floor.test.ts` 2, and one each in `songMap.test.ts`, `useIsChair.test.ts`,
  `audioBudgetSystem.test.ts` and `robotSystems.test.ts`). No singer is laid: no world changes.

  **Proof:** RED test — `src/engine/songForm.test.ts`: a copy of a laid section copies its singers (a change to the
  copy's leaves the original's).

  **Acceptance criteria:**
  - [x] Every section `layOut` lays has `singers: []`, the gap too; a copy's singers are equal and not the same
        objects.
  - [x] `songStartState` turns a start section's singers from roster indices into the ids handed in, in order, as it
        turns its groups.
  - [x] `npm run build:types` is clean with `singers` required; the eleven files' fixtures changed by that one line
        each and nothing else.
  - [x] Mutant: `copyOfLaid` sharing the singers' array with the original.

  **Verification:**
  - [x] The song files pass; `npx vitest run src/hooks/useIsChair.test.ts src/systems/audioBudgetSystem.test.ts`
        passes.

  **Dependencies:** None.

  **Files:** `src/types/song.ts`, `src/engine/songForm.ts`, `src/engine/songForm.test.ts`,
  `src/systems/spawnSystem.ts`, `src/systems/spawnSystem.songStart.test.ts`, and the ten other test files above

  **Estimated scope:** L by files, mechanical: one type, four small code changes, and one line a fixture. It is one
  commit because the type is required

  **Done (2026-12-14), on `feature/singer-cast`:** built as written, in one commit. `LaidSinger` joins `SingerCast` in
  `types/song.ts`; `LaidSection.singers` is required; `layFresh`'s four returns lay `[]`, `copyOfLaid` copies each
  singer, and the start carries them by roster index (`StartSinger`, `generateSongStart`, `songStartState`).
  The fixtures that gained `singers: []` are in 13 test files, not the plan's eleven: `busyRun.test.ts`,
  `catalogueRun.test.ts`, `lifecycleSim.test.ts` and `songSingers.test.ts` were not counted, and the oracle in
  `songForm.test.ts` mirrors `layFresh`. Tests: 1 added to the copy test and 1 new in `songForm.test.ts`
  (an empty list in every section laid, the gap too, each its own array), 1 in `spawnSystem.songStart.test.ts`
  (singer indices named by ids, in order). 1 mutant run, killed (`copyOfLaid` sharing the array). `npm run build:types`
  and ESLint clean; the full suite passes (16,709 tests; the known `onTaskUpdate` timeout error is back).

- [x] **Task 35: `songForm.ts`, `sectionGroups.ts` — `spellOf` and `outOn` read the singers**

  **Description:** `spellOf(section, id)` answers a singer's spell where `id` is one of the section's singers, and a
  group's as today. `outOn(section, measure)` is the groups' robots out, as today, then the singers out on the bar,
  the main singer first. Both take `{ groups, singers? }`, so a fixture of groups alone still reads. `runEnd` and
  `entranceOf` follow, since they read `spellOf`. `frontIds` is unchanged: the group in front's robots. No singer is
  laid yet: no world changes.

  **Proof:** RED test — `src/engine/songForm.test.ts`: `spellOf` on a fixture section answers its singer's spell.

  **Acceptance criteria:**
  - [x] `spellOf` answers a singer's `from` and `to`; a robot in neither a group nor the singers has none.
  - [x] `outOn` counts the singers out on a bar after the groups' robots, the main singer first, and leaves out a
        singer whose spell has not begun or has ended; `frontIds` is still the group in front's robots.
  - [x] Over fixture sections, `runEnd` of a main singer laid in every section is the song's last bar, and
        `entranceOf` of a chorus singer is its chorus's first bar.
  - [x] Mutant (spec): `spellOf` reading the groups alone.

  **Verification:**
  - [x] `npx vitest run src/engine/songForm.test.ts src/engine/sectionGroups.test.ts` passes; the song files pass.

  **Done (2026-12-14), on `feature/singer-cast`:** built as written, in one commit. `spellOf` takes a group's spell
  first, then a singer's; `outOn` lists the groups' robots then the singers out on the bar, each once. `runEnd` and
  `entranceOf` follow through `spellOf`; `frontIds` is unchanged. Tests: 4 new in `songForm.test.ts` (spellOf twice,
  runEnd, entranceOf) and 4 in `sectionGroups.test.ts` (outOn with singers), written RED first; 5 failed before the
  change. One existing pin changed: the
  "reads nothing of a section but its groups" test now allows `singers`, since `outOn` reads them by design. 1 mutant
  run (`spellOf` reading groups alone), killed by 3 tests, reverted. `npm run build:types` and ESLint clean; the four
  song files pass (591 tests).

  **Dependencies:** Task 34.

  **Files:** `src/engine/songForm.ts`, `src/engine/songForm.test.ts`, `src/engine/sectionGroups.ts`,
  `src/engine/sectionGroups.test.ts`

  **Estimated scope:** S

- [x] **Task 36: `songSingers.ts` — `laySingers`**

  **Description:** `laySingers(casting, song, index, laid)`: the singers a section has out, each with its spell
  (spec §1.11), from the casting, the song, the section's place in it and the section as laid (its first bar, its
  bars, its groups, its ending). **The main singer:** the whole of every section. **The chorus singer** (`two`,
  `three`): each chorus, the ending chorus, and every section that borrows a chorus's players, resolved through
  `CAST_ROWS` as `castOf` resolves a borrower. **The bridge singer** (`three`): the bridge and its borrowers.
  **Nobody** past the song's last section. **Under a thinning fade** the tune's singer stays to the last bar; any
  other singer's spell ends with the first group to go, or halfway where the group in front is out alone. **Under a
  master fade** every spell is whole. `tuneSingerOf(casting, song, index)`: the cast that sings a section's tune: a
  verse's the main singer; a chorus's the main singer under `one`, else the chorus singer; a bridge's the bridge
  singer under `three`, else the main singer; an intro's the main singer; an outro's whoever sang the section
  before it. `sings` is set on that singer where `sectionTune` says the section sings.

  **Proof:** RED test — `src/engine/songSingers.test.ts`: under `one` a fixture chorus lays the main singer for the
  whole of it, and it `sings`.

  **Acceptance criteria:**
  - [x] The main singer's spell is the whole of every section. The chorus singer's is each chorus, the ending chorus
        and every section that borrows the chorus's players (a connector either side, an outro after), and no other.
        The bridge singer's is the bridge and its borrowers. The gap has none.
  - [x] `sings` is on one singer at the most, and on none in a section that sings nothing: under `two` the chorus
        singer on a chorus, the main singer on a verse, a bridge and a chorus-variant intro; on a before-variant
        outro whoever sang the section before.
  - [x] Under a thinning fade the tune's singer stays to the last bar and any other leaves with the first group to
        go; where the group in front is out alone, halfway. Under a master fade nobody leaves early.
  - [x] Mutants: the chorus singer laid in every section (a second voice never arrives); `sings` set on a connector.

  **Verification:**
  - [x] `npx vitest run src/engine/songSingers.test.ts` passes.

  **Done (2026-12-14), on `feature/singer-cast`:** built as written, in one commit. `laySingers` and `tuneSingerOf` join
  `songSingers.ts`. `laySingers` lays each singer the casting names (the chorus singer under `two` and `three`, the
  bridge singer under `three`) in the sections whose players are theirs, a borrower resolved through `CAST_ROWS` as
  `castOf` resolves it; it imports nothing from `songForm.ts` at run time. `sings` is decided from the song alone by
  `tuneTypeOf`, which mirrors `sectionTune`'s conditions; a grid test holds the two to agree. Two choices the spec left
  open: halfway is `round(chords ÷ 2)` chords, at least one, as `endingGroups` rounds; "the first group to go" is the
  earliest `to` among the laid groups. Tests: 23 new in `songSingers.test.ts`, RED first (all 23 failed on the missing
  functions). One assertion was corrected after the first green run: `tuneSingerOf` answers by type, so the grid test
  compares its cast only where the section sings. 2 mutants run by hand, both killed, both reverted: the chorus singer
  in every section (4 tests), a connector singing (1 test). `npm run build:types` and ESLint clean; 624 tests pass across
  `songSingers`, `songForm`, `sectionGroups` and `tuneBars`.

  **Dependencies:** Tasks 12, 32, 34.

  **Files:** `src/engine/songSingers.ts`, `src/engine/songSingers.test.ts`

  **Estimated scope:** M

- [x] **Task 37: `songForm.ts` — the singers laid, the cast dealt without them**

  **Description:** `layFresh` reads the song's casting (`castingOf(env.worldKey, place, roster, env.pin)`), deals
  the four groups (`songGroups`) from the roster without the casting's singers, and lays the singers
  (`laySingers`) on every section it returns. A group left with nobody takes the verse group's robots, as today. A
  freelancer the casting does not use stays in the cast. **This commit changes who is out in every world:** every
  pin that moves across the song files is named old to new.

  **Proof:** RED test — `src/engine/songForm.test.ts`: a laid section's groups hold none of its song's singers.

  **Acceptance criteria:**
  - [x] A laid section's groups hold none of its song's singers, and its singers are `laySingers`' for it. No group
        of any section is empty in the 121 worlds under `cast:one`, `cast:two` and `cast:three`.
  - [x] A section laid after a roster change has the new singers (a freelancer moved into a company hands its place
        on); the sections already laid keep theirs.
  - [x] The forecast and the live read agree on a singer's spell past the section playing.
  - [x] A song is as long as it was: over the grid every section's first bar and bars are those `main` lays.
  - [x] Mutants (spec): the singers left in their group (a robot with two spells); the casting drawn from the
        slot's stream.

  **Verification:**
  - [x] `npx vitest run src/engine/songForm.test.ts` passes; the song files pass, each moved pin named.

  **Done (2026-12-14), on `feature/singer-cast`:** `layFresh` casts with `castingOf`, deals `songGroups` from
  `dealtRoster` (the roster without the casting's singers), and lays `laySingers` on every section it returns: ending,
  borrower and normal paths; a gap lays none. A freelancer the casting does not use stays in the roster. Tests: the
  leak and match grid (`songForm.test.ts`: the first 40 sim worlds, five rosters, 60 and 120 bpm) and `cast:one`,
  `cast:two`, `cast:three` with no empty group and no leak (all 121 sim worlds, four rosters, 60 bpm); the roster-change
  test. Mutants: `songGroups`
  on the whole roster (24 tests fail, reverted); `singers: []` (21 fail, reverted). **Pins that moved, old to
  new** are in the commit's diff: `songForm.test.ts` (the -23:69 fixture and the spell and entrance values), the
  `sectionGroups.worlds`, `lifecycleSim`, `spawnSystem.songStart`, `robotSystems` and `workLoop.integration` pins, and
  `AudioEngine.test.ts`'s live-tick cases (a tempo drag now recalls the chorus singer, `f2`, not `f1`; the cold start's
  first bar is allowed its hold and its leave). Gates: `npm run build:types` and ESLint on the changed files print
  nothing; the full suite passes 394 of 394 files and 16,744 tests (1 skipped). The run exits 1 on one unhandled
  `onTaskUpdate` timeout (the known backlog-66 noise).

  **Finished (2026-12-14), a follow-up commit:** the three boxes the commit left open are proven, and the one
  relaxed pin is traced.
  - *The forecast and the live read agree* (`songForm.test.ts`, "the forecast and the live read agree on a singer's
    spell past the section playing, and on its run"): over the first 40 sim worlds, three rosters and 60 and 120 BPM,
    each section `forecast` lays from each state of the live run (`stepSong` a section at a time, through the gap)
    has the singers, each singer's spell and each singer's `runEnd` the live run has. Not vacuous (over 1,000 spells
    and 500 runs compared). Mutant, killed by 16 tests, reverted: the forecast cuts each singer's spell one bar short.
  - *A song is as long as it was* (same file, "a song is as long as it was"): over the same grid every laid section's
    first bar, bars and hold are written from `sectionBars`, `holdFor` and `gapBars` alone (no roster in them), and
    the gap is `gapBars`. Mutant, killed by 30 tests, reverted: a verse one bar short when the song has a main singer.
  - *The spec's second mutant* (the casting drawn from the slot's own stream): `castingOf` on `songPlace + index`
    in `layFresh`. Killed by 3 tests, among them the Task 37 leak grid. Reverted.
  - *The relaxed pin, traced:* `workLoop.integration`'s boundary case was not moved by the singers' timing at all. The
    old exact value, the bar's first sixteenth, was an artefact of the sim: with all three robots docking, nothing kept
    GSAP's root timeline long, so the sim's `globalTimeline.time(...)` was clamped to the root's duration (43.2 s, with
    the sim at 56 s) and the 4 s entry arc ran out in one jump. Now the singer r4 and the verse's r1 keep tweens
    running, the root keeps pace, and the arc takes its whole fade: `charging` is written on the last sixteenth before
    the bar line (239 at 60 BPM, 463 at 200), which is where the fade ends. The assertion is now exact
    (`barLine * 16 - 1`), tighter than the window and than the old pin, with the cause in its comment. **Still
    standing, not changed:** the gap case in the same file pins `(gapStart - 1) * 16` the same way and, with every
    robot going in, is probably the same artefact; it passes and the code is right, but that pin does not read the
    loop's timing.

  **Dependencies:** Tasks 33, 35, 36.

  **Files:** `src/engine/songForm.ts`, `src/engine/songForm.test.ts`, and the song files whose pins move

  **Estimated scope:** M (one function; the pins are the bulk)

- [x] **Task 38: `robotSystems.test.ts`, `lifecycleSim.test.ts`, `spawnSystem.songStart.test.ts` — the docking and the song start**

  **Description:** The docking machine reads a singer's spell as it reads a group's (`spellOf`, `runEnd`,
  `entranceOf`), so the spec expects nothing new to write in `robotSystems.ts`: this task proves the moves, and
  fixes what a test finds. The song start (`generateSongStart`) opens a world with its main singer out.

  **Proof:** RED test — `src/systems/spawnSystem.songStart.test.ts`: a world opens with its main singer out. A case
  that passes on its first run is proven by a hand-run mutant, named in the commit.

  **Acceptance criteria:**
  - [x] The main singer undocks the bar before its song's first bar and is recalled the lead before the song's last.
  - [x] A chorus singer comes out on its chorus's bar line and goes home after it, or after the section that borrows
        it; a bridge singer the same for its bridge.
  - [x] Nobody is out in the break. The always-on rows (every bar of a section has somebody out, nobody in the
        break) hold with the singers in at 60 and 120 BPM.
  - [x] A world opens with its main singer out and docked nowhere it should not be: the start's docking states agree
        with `outOn` on the start measure.
  - [x] Mutant: the main singer's run read section by section (it docks and undocks at every join).

  **Verification:**
  - [x] `npx vitest run src/systems/robotSystems.test.ts src/systems/lifecycleSim.test.ts
        src/systems/spawnSystem.songStart.test.ts src/systems/workLoop.integration.test.ts` passes.

  **Dependencies:** Task 37.

  **Files:** `src/systems/robotSystems.test.ts`, `src/systems/lifecycleSim.test.ts`,
  `src/systems/spawnSystem.songStart.test.ts`, and `src/systems/robotSystems.ts` or `src/systems/spawnSystem.ts`
  only where a case finds a fault

  **Estimated scope:** S

  **Done (2026-12-14), two commits on `feature/singer-cast`:** the first wrote the RED case, the second the rest.
  No `robotSystems.ts` or `spawnSystem.ts` fault was found, so no source changed; every case below passed on its
  first run, so each is proven by hand-run mutants, named here, each reverted.
  - *The start* (`spawnSystem.songStart.test.ts`, "the start with its main singer"): a world opens with its main
    singer out on the start bar, Active at 100, its run read through the forecast with `runEnd`. Mutants: the start
    drops the singers from `outOn` (the case fails); the run read on the first section alone, `runEnd([sections[0]], id)`
    (the case fails, and so do the three existing start pins).
  - *The singers not out yet at the start* (same file): a chorus singer the opener has not out on the start bar
    starts Docked at its seeded battery, its entrance the first bar of its first spell (read with `spellOf`, not
    `entranceOf`), in a section whose players are its own or that borrows them. Not vacuous (over 100 starts). Mutant,
    killed by 4 tests: the start reads entrances off the opener's first section alone. No bridge singer waits in a
    start: the opener has no bridge.
  - *The rows over the grid* (`lifecycleSim.test.ts`, "a singer is out on every bar of its spell and home on every
    other", at 60 and 120 BPM, on the song sim's 121 worlds and the casting the form draws for each song): each song's
    singers are out on exactly the bars of their spells (the break's included, where nobody is laid) and every
    spell starts on its section's first bar; a singer lands Active only on its spell's first bar, in a section whose
    players are its own, and lands Docked only on the bar after a spell, after such a section. Main singers 540
    comings and goings, chorus 702, bridge 32, each the same either way. **The main singer undocks the bar before
    its song's first bar** (songs 1 on, 540) **and is recalled the lead before its spell's last bar** (494 songs: the
    song's last bar). **In 46 songs it leaves earlier, and that is the spec:** under a thinning fade the chorus
    singer sings the ending chorus, so the main singer, no longer the tune's, leaves with the first group to go
    (Task 36's rule). The case counts both, asserts every early leave is under a thinning fade, and reads the lead
    from the spell's last bar. The criterion's wording,
    "the lead before the song's last", holds for the 494 and not the 46. Mutants: the main singer's run read section
    by section (`runEnd` stops at the first section): killed by 6 tests, the new rows and the start's among them; the
    chorus singer laid in every section: killed by the new rows alone; a spell one bar long, into the break: killed
    by 4, the existing break rows among them, which is the proof that "nobody is out in the break" holds with the
    singers in.
  - *The always-on rows*, the existing grid cases at 60 and 120 BPM, pass with the singers laid (and the break
    mutant above fails them).
  Gates: `npm run build:types` and ESLint on the four changed test files print nothing; the four named files pass; the
  full suite passes 394 of 394 files and 16,750 tests (1 skipped), exit 1 only on two unhandled `onTaskUpdate`
  timeouts (backlog 66's noise, the two-error form).

### Checkpoint F: the singers laid
- [x] `npm run build:types`, `npm run lint`, `npm test` clean (full suite).
- [x] With the singers in: every bar of every section has somebody out, nobody is out in the break, no group is
      empty under any casting, and a song is as long as it was.
- [x] `songSingers.ts` imports nothing from `songForm.ts` at run time.
- [x] Reviewed with Crawford before Phase 7.

---

## Phase 7: What a singer plays

- [x] **Task 39: `sectionGroups.ts` — a singer's part in `partsAt`**

  **Description:** `partsAt(section, measure)` gives every singer out on the bar a part, beside the groups' robots':
  the fullness of the group in front on that bar, `own` (its own melody, not by seat), `behind` unless it `sings`,
  and a fade of `[1, 1]`. So a singer on its own melody plays through the path a group behind on its own melody
  takes today and is read at `BEHIND_VOLUME`, with no new code in the engine (spec §1.12). The tune's singer is read
  at full level; its bar comes from the sung bars (Task 40).

  **Proof:** RED test — `src/engine/sectionGroups.test.ts`: a singer out on its own melody has a part: the group in
  front's fullness, behind, its own melody.

  **Acceptance criteria:**
  - [x] A singer out on a bar has a part with the group in front's fullness and `own`; `behind` is true unless it
        `sings`. A singer whose spell has not begun or has ended has none.
  - [x] The groups' robots' parts are what they were (the file's existing cases pass).
  - [x] `AudioEngine.test.ts`: on a live tick a laid singer that does not sing plays its own melody's notes with its
        bus at `BEHIND_VOLUME`, and the tune's singer's bus is not held down.
  - [x] Mutant: the tune's singer read as behind.

  **Verification:**
  - [x] `npx vitest run src/engine/sectionGroups.test.ts src/engine/AudioEngine.test.ts` passes; the song files
        pass.

  **Dependencies:** Task 37.

  **Files:** `src/engine/sectionGroups.ts`, `src/engine/sectionGroups.test.ts`, `src/engine/AudioEngine.test.ts`

  **Estimated scope:** S

- [x] **Task 40: `songSingers.ts`, `AudioEngine.ts` — a singer's part on a bar, its sung bar, the pin's one voice**

  **Description:** `singerPartOn(world, laid, measure, singer)`: what a laid singer plays on a bar (spec §1.12):
  `tune` where it `sings`, else `own`. (`harmony` and `counter` arrive with their slices: a song that drew one adds
  nothing until then.) `sungBarsOn` now reads the laid singers and the measure's parts in place of the pin: the
  singer on `tune` has the tune's bar, in its own range and floor, at
  `positionAtFullness(the group in front's fullness, busy, calm)` on the idea's own counts (`tuneChanges`), and an
  empty bar where the tune rests; a singer on `own` has none. Slice 1's branch goes: under `sing:<n>` robot `n` is
  the laid main singer of a song cast `one` (Task 33) and sings by this path. `readOn` hands the parts in. From
  here a tune is heard developed.

  **Proof:** RED test — `src/engine/songSingers.test.ts`: the singer cast for a fixture chorus's tune has the
  tune's bar, and the main singer beside it has none.

  **Acceptance criteria:**
  - [x] §1.12's table on fixture sections: the singer cast for the section's tune is on `tune` with the tune's bar;
        on a bar the tune rests on its bar is empty; in a section that sings nothing every singer is on `own` with
        no sung bar; the main singer on a chorus the chorus singer sings is on `own`.
  - [x] The tune follows the group in front: at a fullness of 25 the bar is the tune as written; under 25 calmer and
        over it busier, by `positionAtFullness` on the idea's counts.
  - [x] Under `sing:<n>` robot `n` has the tune's bar on every bar of every section that sings, and nobody else has
        one.
  - [x] `AudioEngine.test.ts`: the measure's read carries the singing singer's bar; in the gap `sung` is empty.
  - [x] Mutants: the tune developed on the singer's own Max Intensity; the main singer handed the chorus's tune
        under `two`.

  **Verification:**
  - [x] `npx vitest run src/engine/songSingers.test.ts src/engine/AudioEngine.test.ts` passes; the song files pass.

  **Dependencies:** Task 39.

  **Files:** `src/engine/songSingers.ts`, `src/engine/songSingers.test.ts`, `src/engine/AudioEngine.ts`,
  `src/engine/AudioEngine.test.ts`, and `scripts/sketch/tunes.harness.ts` (it called `sungBarsOn`)

  **Estimated scope:** M

  **Done (2026-12-14), on `feature/singer-cast`:** built as written, in one commit. `singerPartOn` answers `tune` for
  the singer that `sings`, else `own`; `sungBarsOn(world, laid, measure, parts, roster)` has no pin and gives each
  laid singer on `tune` the tune's bar in `TUNE_OCTAVES` at its own floor, developed by `positionAtFullness(the
  group in front's fullness, busy, calm)` on the pass's `tuneChanges` (never the singer's Max Intensity), empty where
  the tune rests; `readOn` hands the measure's parts in, and `sungOnMeasure` returns early with no singer laid.
  Under `sing:<n>` robot `n` is the laid main singer (Tasks 33, 37) and sings by this path. Tests: the old Task 20
  block became Task 40 tests in `songSingers.test.ts` (the §1.12 table, the fullness sweep at 0, 10, 24, 25, 26, 60
  and 100, the floor, the octaves, a spell, the `sing:<n>` sweep over every bar of every section, the gap); in
  `AudioEngine.test.ts` the Task 22 fixtures lay their singer, and new cases cover the tune developed by fullness on a
  robot with Max Intensity 0, a laid singer with no pin, and the gap. Mutants run, each reverted: the tune developed
  on the singer's own Max Intensity (killed by 3 tests), the main singer handed the chorus's tune under `two` (3),
  the tune left as written at floor 1 (4). **Outside the Files line:** `tunes.harness.ts` follows the new signature
  (its "no pin" cost row now reads the opener laid without the pin; Task 46 re-measures); Task 39's tune-singer case
  expects the sung bar it said was "not yet"; two Task 33 chord tests put their lone robot in a company, since a lone
  freelancer is now the main singer of the section laid ahead (the Task 41 world). Reviewed once by `task-reviewer`:
  approve, four nits, no fix needed. Gates: `npm run build:types` and `npm run lint` clean (0 errors); the five song
  files pass, 1,184 tests. The full suite is the checkpoint's.

- [x] **Task 41: `songSingers.ts`, `AudioEngine.ts` — with one freelancer, and with none**

  **Description:** Both are a user's worlds (spec §1.19). **One:** the casting is `one` whatever was drawn (Task
  32), so it sings every section and nothing is added; this task proves it end to end. **None:** no singer is laid,
  and `sungBarsOn` finds the lead: it takes the measure's seats, and in a section that sings, the first robot of
  the group in front that leads its company has the tune's bar, in its own range, developed as a singer's is. Its
  chairs follow that bar through the registry (Task 21), so they harmonise the tune. Its lift is the lead's.
  Nothing is laid for it, and its controls are not dimmed (Open Question 29).

  **Proof:** RED test — `src/engine/songSingers.test.ts`: in a roster with no freelancer, the first lead of the
  group in front has the tune's bar.

  **Acceptance criteria:**
  - [x] A roster of one freelancer: every song is cast `one`, it sings every section that sings, and no other singer
        is laid.
  - [x] A roster of none: no section has a singer; on each bar of a section that sings, the first lead of the group
        in front has the tune's bar and no other robot has one; through `entriesForStep` its chairs play that bar
        moved along the ladder.
  - [x] The fallback is not read where a singer is laid: in a seeded world no lead has a sung bar.
  - [x] Mutant: the first robot of the group in front, lead or not.

  **Verification:**
  - [x] `npx vitest run src/engine/songSingers.test.ts src/engine/AudioEngine.test.ts` passes.

  **Dependencies:** Task 40.

  **Files:** `src/engine/songSingers.ts`, `src/engine/songSingers.test.ts`, `src/engine/AudioEngine.ts`,
  `src/engine/AudioEngine.test.ts`

  **Estimated scope:** S

  **Done (2026-12-14), on `feature/singer-cast`:** built as written, in one commit. `sungBarsOn(world, laid, measure, parts, roster, seats)` takes the measure's seats (default none); with no singer laid, the first robot of the group in front out on the bar whose seat is a lead naming itself (a fourth member names the first lead and is passed over) has the tune's bar, in `TUNE_OCTAVES` at its own floor, developed by its group's fullness as a singer's is, so its chairs follow it through the registry (Task 21); it is never read where a singer is laid. The octaves are `TUNE_OCTAVES`, not "its own range" as the Description says: Gate T ruled it for every voice. `AudioEngine.ts` computes the seats once in `readOn`, hands them to `sungOnMeasure`, and returns early only with no singer and no seats. Nothing is laid for the lead and nothing is dimmed (Task 42 reads the laid section alone). Tests: `songSingers.test.ts` (one freelancer over 40 places, the sweep of every section, no singer laid, the fullness, a section that sings nothing, the gap, no seats, a docked lead, a fourth member, the fallback not read beside a laid singer) and `AudioEngine.test.ts` (the lead hears the tune and its chair that bar moved along the ladder over m12 to m15; a lead beside a laid singer plays its own melody). Mutants run, each reverted: the first robot of the group in front, lead or not (killed by 4 tests); the engine's early return kept on singers alone (1); the `leadId` clause dropped (1, after the reviewer's nit). **Outside the Files line:** five existing `AudioEngine.test.ts` cases used company-only worlds with no singer laid, which now sing the lead's tune, so each has a freelancer laid as the singer (the Task 33 pair, the HOW_BUSY Task 27 world, the two accents tests). Reviewed twice by `task-reviewer`: approve both times; the first review's nits (the `leadId` clause untested, a blank line, an escaped apostrophe) were fixed. Gates: `npm run build:types` and `npm run lint` clean (0 errors); `songSingers.test.ts` and `AudioEngine.test.ts` pass (661). **Found, not mine:** `AudioEngine.floor.test.ts` has 21 failing cases at Task 40's commit too: its hand-written sections have no `singers` field, which `sungOnMeasure` has read since Task 40; Checkpoint G's full suite is where it is fixed.

- [x] **Task 42: `src/hooks/useIsSinging.ts` — one boolean from the store**

  **Description:** `useIsSinging(robotId)`, as `useIsChair` is: true while the section playing
  (`Locale.song.section`) has the robot as a singer that `sings`. It reads the laid section alone, so neither the
  lead that sings in a world with no freelancer nor the main singer on an added part is counted (Open Questions 29
  and 30).

  **Proof:** RED test — `src/hooks/useIsSinging.test.ts` (new): true for the robot cast for the tune of the section
  playing.

  **Acceptance criteria:**
  - [x] True for the robot cast for the tune of the section playing; false for any other robot, for a singer out on
        its own melody, in a section that sings nothing, and with no song.
  - [x] It follows the store: when the next section is laid with another singer, the answer changes.
  - [x] Mutant: true for every singer out.

  **Verification:**
  - [x] `npx vitest run src/hooks/useIsSinging.test.ts` passes.

  **Dependencies:** Task 37.

  **Files:** `src/hooks/useIsSinging.ts`, `src/hooks/useIsSinging.test.ts`

  **Estimated scope:** XS

  **Done (2026-12-14), on `feature/singer-cast`:** built as written, in one commit. `useIsSinging(robotId)` selects the
  active locale's `song.section.singers` and is true for an entry with that id and `sings`; it reads the laid section
  alone, as `useIsChair` reads the laid groups, so the lead that sings with no freelancer and a singer on its own
  melody are not counted, and the selector returns one boolean, so the screen re-renders only when the answer flips.
  Tests (`useIsSinging.test.ts`, 6): the cast singer is true; a chorus singer on its own melody and a robot that is no
  singer are false; a section that sings nothing, an empty section, no song and no locale are false; the next section
  laid with another singer flips both answers, one render each; a battery tick does not re-render. Mutant run,
  reverted: true for every singer out (the `sings` clause dropped), killed by 3 tests. Reviewed once by
  `task-reviewer`: approve; its one nit (the §1.12 citation) is right as it stands, so no fix. Gates: `npm run
  build:types` clean, `npm run lint` 0 errors (4 warnings in files this task did not touch); the new test file passes.

- [x] **Task 43: `CompositionSections.tsx`, `RobotScreen.tsx`, `src/content/copy/probe.ts` — the dim and its note**

  **Description:** `CompositionSections` gains `singing`, beside `chair`. While it is true the seven controls a
  chair's note dims (Density, Phrase Length, Pitch Repeat, Note Variance, Max Intensity, Rests, Accents) are
  disabled with their values kept, and a note says why, from a new content entry, `probe.composition.singing`. The
  octave controls stay live (a narrowed range moves the tune's octave) and so does the dev Click Track.
  `RobotScreen` hands `useIsSinging(robot.id)` to both composition sections. The note's words are a stand-in in the
  copy guide's voice; the words are his.

  **Proof:** RED test — `src/components/robot/CompositionSections.test.tsx`: with `singing` the Density control is
  disabled and the note is shown.

  **Acceptance criteria:**
  - [x] With `singing` the seven controls are disabled and keep their values, the octave controls are live, and the
        note is shown with `role="note"` from the content entry. Without it nothing is dimmed and there is no note.
  - [x] `RobotScreen.test.tsx`: the screen dims them while `useIsSinging` is true for its robot.
  - [x] `src/content/content.test.ts` passes: the note's words are in `src/content/` alone.

  **Verification:**
  - [x] `npx vitest run src/components/robot/CompositionSections.test.tsx
        src/components/panels/screen/screens/RobotScreen.test.tsx src/content/content.test.ts` passes.

  **Dependencies:** Task 42.

  **Files:** `src/components/robot/CompositionSections.tsx`, `src/components/robot/CompositionSections.test.tsx`,
  `src/components/panels/screen/screens/RobotScreen.tsx`,
  `src/components/panels/screen/screens/RobotScreen.test.tsx`, `src/content/copy/probe.ts`

  **Estimated scope:** M by files (five), small in each: one prop, one line of wiring, one content entry

  **Done (2026-12-14), on `feature/singer-cast`:** built as written, in one commit. Both sections take `singing` beside
  `chair`: it joins `melodyDisabled`, so Density, Phrase Length, Pitch Repeat (still also off at Phrase Length 0), Note
  Variance, Max Intensity, Rests and Accents dim with their values kept, while the octaves and the dev Click Track read
  `disabled` alone and stay live. The one note above the box is now `MelodyNote`: the singer's line
  (`probe.composition.singing`) when `singing`, else the chair's; a robot that is both shows the singer's alone (the
  task did not say, so the more specific note wins). `RobotScreen` hands `useIsSinging(robot.id)` to both halves and
  into the memo's deps. The note's words are a stand-in in `probe.ts`; the words are his. Tests: `CompositionSections.test.tsx`
  (the singer's dim, kept values, live octaves and Click Track, the note above the box and not the chair's words, no
  dim or note for false or absent, the chair-and-singer case, disabled with a singer) and `RobotScreen.test.tsx` (the
  singer true and a robot on its own melody false, Details the same, no song, the next section laid flipping the dim).
  Mutants run, each reverted: the octaves dimmed by the singer (killed by 2 tests), the Rhythm section ignoring
  `singing` (1), the screen dimming for every robot (3). Reviewed once by `task-reviewer`: approve; its one nit (the
  entry has no `lore`) matches `probe.composition.syncing`, so no fix. Gates: `npm run build:types` clean, `npm run
  lint` 0 errors (4 warnings in files this task did not touch), the three verification files pass (494).

### Checkpoint G: what a singer plays
- [x] `npm run build:types`, `npm run lint`, `npm test` clean (full suite). (2026-12-14, on d49ebe3b: types clean; lint
      0 errors, the same 4 warnings in files this slice did not touch; 395 files, 16,803 passed, 1 skipped, 0 failed,
      and backlog 66's one `onTaskUpdate` worker timeout, which makes the run exit 1.)
- [x] A tune's note still reaches the engine as a slot number and leaves through `scheduleNote` on the transport's
      path: no synth, voice, timer or timeline was added (CLAUDE.md's checklist, read against the slice's diff).
      (2026-12-14: `git diff main...HEAD` over the 15 changed non-test source files, searched for `Tone`, synths,
      `setTimeout`, `setInterval`, `requestAnimationFrame`, `queueMicrotask`, GSAP, `timelineMap`, `useGSAP`,
      `scheduleNote`, `Transport` and voice calls: no match. The one engine change is `sungOnMeasure` in
      `AudioEngine.ts` reading the measure's `parts` and `seats`; the measure read stays the one reader.)
- [x] Reviewed with Crawford before Phase 8. (Confirmed by him, 2026-12-15.)

---

## Phase 8: The numbers, the looks, the docs

- [x] **Task 44: `tuneSweep.ts`, `tuneSweepReport.ts`, `tunes.harness.ts` — the sweep's casting columns**

  **Description:** The sweep takes each world's roster (ids and companies); the harness builds it from the world's
  coordinates as the song sim does (`companyIdsByIndex(simNoiseMap(x, y))`). A song's row gains its casting, as
  drawn and as sung, and its added part. A section's line gains who sings it (`main`, `chorus` or `bridge`; the lead
  where there is no freelancer; nobody) and each other singer out. The tallies gain the castings both ways and the
  added parts; the report prints them (spec §1.14). With no roster handed in the rows are slice 1's.

  **Proof:** RED test — `src/systems/tuneSweep.test.ts`: a fixture world's song row names its casting.

  **Acceptance criteria:**
  - [x] A song's row holds its casting as drawn and as sung and its added part; a section's line names who sings
        it, by cast, and each other singer out.
  - [x] The tallies count the castings both ways and the added parts; the report prints the drawn shares beside
        `SINGER_CASTING_ODDS` and `SINGER_JOIN_ODDS`.
  - [x] A fixture world of two freelancers that drew `three` reads `two (drawn three)` on its line and counts once
        in each tally.

  **Verification:**
  - [x] `npx vitest run src/systems/tuneSweep.test.ts` passes.

  **Dependencies:** Task 40.

  **Files:** `src/systems/tuneSweep.ts`, `src/systems/tuneSweepReport.ts`, `src/systems/tuneSweep.test.ts`,
  `scripts/sketch/tunes.harness.ts`

  **Estimated scope:** M

  **Done (2026-12-15), on `feature/singer-cast`:** built as written, in one commit. `tuneSweepSong`, `tuneSweepWorld`
  and `tuneSweepWorlds` take the roster (the last a function, a world's key to its roster, since each world's differs);
  with none the rows are slice 1's, nothing added. With one a song's row gains `casting` (`drawn`, `kind`, `join` and
  `cast`, the singers cast, 0 with no freelancer) from `castingOf`, and a section's line `singer` (its cast, or `lead`
  where no freelancer is cast, absent where it sings nothing) and `out` (each other singer `laySingers` lays), both read
  from `laySingers` so the sweep restates no rule. The tallies gain `casting`: drawn and sung by kind, `nobody` (a song
  with no freelancer, counted in neither `sung` kind) and the added parts; the report prints a `casting two (drawn
  three) · added part harmony` line above a song's sections, `sung by chorus · main out` on a section's line, and the
  drawn shares beside the odds, the sung counts and the added parts in the tallies, none of it for a sweep with no
  roster. `tunes.harness.ts` builds each world's roster from its coordinates (`companyIdsByIndex` over `simNoiseMap`,
  as `gateTChorus` does). Tests: 14 in `tuneSweep.test.ts` ("Task 44") over the grid's real songs and rosters of 3, 2,
  1 and 0 freelancers. Mutants run, each reverted: the sung tally read from the drawn kind (killed by 2 tests), the
  `(drawn …)` suffix never printed (1), `out` keeping the tune's singer (3), no `lead` fallback (1), nobody counted as
  sung (1). Reviewed twice by `task-reviewer`: approve both times; its first nits fixed (Prettier's reflow of three
  unrelated harness lines undone; `singer` worked out only with a casting), the rest left (an `one` song with nobody
  cast reads `nobody (drawn one)`, accurate). The sweep over the 103 worlds (`npm run sketch:tunes`, the sweep case
  alone): 458 songs, the same 155 checks failed as slice 1 (window and step, in B); castings drawn one 135, two 162,
  three 161 (29.5 / 35.4 / 35.2 % against 25 / 40 / 35), as sung one 135, two 212, three 111, nobody 0; added parts
  none 150, harmony 202, counter 106 (32.8 / 44.1 / 23.1 % against 35 / 40 / 25). Gates: `npm run build:types` clean,
  `npm run lint` 0 errors (the same 4 warnings), `tuneSweep.test.ts` 77 passed.

- [x] **Task 45: `src/systems/busyRun.ts` — the busy run counts the singers**

  **Description:** The busy run reads who is out through `outOn` and the parts through `partsAt`, so the singers
  are in it from Tasks 35 and 39. A row gains what the next slice is judged against: the bars with one, two and
  three singers out, and on the phone (`phoneOf`) the frames on which the tune's singer does not sound, beside the
  group in front's waits. The report prints both. The group in front's fullness is still read from its own robots.

  **Proof:** RED test — `src/systems/busyRun.test.ts`: on a fixture world a frame on which the tune's singer does
  not sound counts as a wait.

  **Acceptance criteria:**
  - [x] A row counts the bars with one, two and three singers out, and the phone's frames without the tune's
        singer.
  - [x] The group in front's fullness on a bar is what it was with a singer's part beside it.
  - [x] The report prints the new counts under the old ones.

  **Verification:**
  - [x] `npx vitest run src/systems/busyRun.test.ts` passes.

  **Dependencies:** Task 40.

  **Files:** `src/systems/busyRun.ts`, `src/systems/busyRun.test.ts`

  **Estimated scope:** S

  **Done (2026-12-15), on `feature/singer-cast`:** built as written, in one commit. A row's `out.singers` holds the
  share of the section bars (gaps out) with one, two and three singers out, a robot laid for two casts counted once,
  and each phone entry gains `singerWaits`, the share of bars on which the section's tune singer (the laid singer that
  `sings`) is out and not sounding, counted where `frontWaits` is, so the two share a denominator. The phone already
  admitted the singers, since `outOn` reads them; nothing in the admission changed. `groupFullnessOn` now reads
  `partsAt` with the section's singers left off: a singer's part replaces its robot's, so a singer laid inside a group
  behind would have given that group the group in front's fullness (the criterion's line; the engine lays singers out
  of the groups, so it is a guard; **removed in the review, 2026-12-15**, with its world T). The report's phone table gains a "Bars the tune singer waits" column beside the
  group in front's, and an eleventh table, "One, two, three singers out", comes under the old ten. Tests: 6 new in
  `busyRun.test.ts` ("Task 45") on two hand-laid worlds, S (the tune's singer put out at a cap of 4 for three bars,
  two other singers waiting on a fourth, three singers out on one bar) and T (a singer inside a group behind), and the
  phone and report tests' expected rows updated to the new shape. Mutants run, each reverted: the singers left in
  `groupFullnessOn`'s read (killed by 1 test), any singer counted as the tune's (2), singers counted by entry not by
  robot (1), a singer's spell ignored (4). Reviewed once by `task-reviewer`: approve, no must fix; its nits left (the
  test titles drop their apostrophes by the repo's rule; `scripts/sketch/howBusy.harness.ts` says "ten tables" and reads
  them by position, so the eleventh breaks nothing, and Task 46 adds it there if the run is to print it). Gates:
  `npm run build:types` clean, `npm run lint` 0 errors (the same 4 warnings), `busyRun.test.ts` 48 passed.
  **Reviewed again with Tasks 44 to 48 (2026-12-15):** the run counted the groups' robots only, so the singers were
  missing from "robots out" and the notes a bar; it now counts them (`busyRun.test.ts` 51 passed), and `howBusy` says
  eleven tables and lists the eleventh.

- [x] **Task 46: the runs: the sweep, the song run, the busy run, the cost**

  **Description:** `npm run sketch:tunes`: the casting tallies. `npm run sketch:songs`: the always-on rows with the
  singers in, and the song lengths beside `main`'s from the same session (they are to be the same). `npm run
  sketch:busy`: the rows with the singers in, and the phone's frames without the tune's singer, the number the next
  slice is to bring to none. The cost: the measure's read with singers laid (up to three sung bars), in µs, beside
  slice 1's figure from the same run.

  **Proof:** Run — the four, their numbers in Results.

  **Acceptance criteria:**
  - [x] Results, "Gate S, singers", holds: the casting tallies beside the odds; the always-on lines met or missed;
        the song lengths the same as `main`'s or each difference listed; the busy run's counts; the cost pair.

  **Verification:**
  - [x] The runs above, recorded.

  **Dependencies:** Tasks 38, 44, 45.

  **Files:** none (Results in this plan)

  **Estimated scope:** XS

  **Done (2026-12-15), on `feature/singer-cast`:** the four runs, no code. Recorded under "Gate S, singers" in
  Results, each beside `main`'s (700673c6, in a scratch worktree, the same session). The sweep: 155 checks failed, as
  on `main`; the casting drawn 29.5 / 35.4 / 35.2 % against the odds 25 / 40 / 35. The song run: every song length is
  `main`'s to the character, and the breaks' bars and seconds too; the loop and break lines MET; the opener's chorus
  inside 70 s MISSED, as on `main`. The busy run: the spec's lines MET; the tune's singer waits on 75 to 77 % of bars
  at a cap of 4 and 31 to 33 % at 8 (the number the room slice is to bring to none); the busiest bars carry fewer
  notes (106 to 93 at 100 BPM; **withdrawn in the review: the run had left the singers out, and counted, the top
  bracket is 103**). The cost: the measure's read with singers laid is 26.4 µs
  against 3.2 µs on `main` (once a measure, 0.002 % of one); the step is unchanged. Open, and named there: the
  casting drawn (162 two, 161 three) is not the casting sung (212 two, 111 three), and no bar has three singers out
  though 111 songs sing three (both answered at Task 47 and 48: the roster's cap, and §1.11's spells); the report
  counts a singer as "never cast";
  and a robot is out on 3.3 % of bars. Gates: `build:types` and `lint` clean (0 errors, the same 4 warnings); no code
  changed.

- [x] **Task 47: the browser looks**

  **Description:** On the dev server with `?debug`, on Kryndara (spec §5.3, "after `singers`"): a song through its
  casting, with `pin=cast:three` to be sure of three; a second voice seen to arrive (it undocks the bar before its
  chorus) and to go home; the dimmed controls and their note on the singing robot's screen, live again when it
  stops; a theme change on the off screen (the singers re-derived inside the new theme's cap, read off their attack
  readouts), then a save and a load with the same sounds. No console error.

  **Proof:** Look — each, what was seen in Results.

  **Acceptance criteria:**
  - [x] Each look above done and recorded, or flagged for him by name.
  - [x] The note reads right at the narrowest screen the console supports and with reduced motion on (the dim is a
        state, not an animation).

  **Verification:**
  - [x] The looks above, recorded in Results under "Gate S, singers".

  **Dependencies:** Tasks 41, 43.

  **Files:** none (Results in this plan)

  **Estimated scope:** XS

  **Done (2026-12-15), on `feature/singer-cast`:** the looks, no code. Recorded under "Gate S, singers", "The looks", in
  Results. Seen: `pin=cast:three` lays two voices in a song with no bridge and all three in Kryndara's song 2 (robots
  2, 5 and 7), never more than two out at once, which is §1.11 and answers Task 46's open question; a second voice
  undocks the bar before its section, is recalled the lead before its exit, and lands home on the bar line; the seven
  controls dim with their values kept while it sings and are live again when the section sings nothing, with the note
  above them, at 1280 px and at 320 px with reduced motion on and off (the note wraps to two lines, nothing clipped);
  under all 14 themes the three singers' attacks are at or under the theme's cap and the fourth freelancer and the
  members keep the theme's draw; a save under Float has `robotOverrides: {}` and its load gives the same sounds, in
  the page and after a reload. No console error; the "AudioContext suspended" warning on a paused world's theme click
  is on `main` too (7 of 14 clicks) and comes more often here (11 of 14), not looked into. Flagged for him: the ear,
  the picture of the world, a click on the robot's card, the dim's words, and a singer edited by hand then saved. The
  attack was read from the store the readout binds to, not off the screen's readout. Gates: no code or file but this
  plan changed; `main`'s worktree and both dev servers are removed.

- [x] **Task 48: the docs — who sings**

  **Description:** `docs/MELODY_SYSTEM.md`: "Who sings": the singers, the casting, what a singer plays on a bar, the
  tune following the group in front, the fallbacks; the line from Task 26 that nobody is cast goes.
  `docs/SONG_SYSTEM.md`: the casting and its stream, the singers' spells beside the groups', the cast dealt without
  them, the pin's `cast` part and what `sing` means now, the sweep's casting columns. `docs/COMPANIES.md`: the
  guardrail beside the founder band, `singerIndices`, which freelancers keep the theme's bands, the deal's flag.
  `docs/ROBOT_LIFECYCLE.md`: a singer's entrance and exit, the main singer's run, the song start.
  `docs/reference/TUNE_SHEET.md`: the casting columns. `docs/COMPONENT_LIBRARY.md` or `docs/UI_SHELL.md` only if
  either names the chair's note today. Roadmap 103's status and plan.md's Stage 6 line. The spec's "As built".

  **Proof:** Read — human review. No test file.

  **Acceptance criteria:**
  - [x] Every function, constant and file the docs name exists as named; every number matches the constants.
  - [x] No doc says the band makes room, a singer is lifted or a harmony is sung: those are later slices.
  - [x] Links resolve; `npm run lint` clean.

  **Verification:**
  - [x] Manual review; links resolve.

  **Dependencies:** Tasks 46, 47.

  **Files:** `docs/MELODY_SYSTEM.md`, `docs/SONG_SYSTEM.md`, `docs/COMPANIES.md`, `docs/ROBOT_LIFECYCLE.md`,
  `docs/UI_SHELL.md`, `docs/reference/TUNE_SHEET.md`, `docs/todo/roadmap.md`, `docs/todo/plan.md`,
  `docs/specs/THE_SINGER.md`

  **Estimated scope:** S (docs only)

  **Done (2026-12-15), on `feature/singer-cast`:** docs only, no test (Proof: a read). `MELODY_SYSTEM.md` gains "Who
  sings the tune" (the singers, the casting and its table, the singers laid, what a singer plays on a bar, the tune
  following the group in front, the fallbacks for one freelancer and none, the dimmed controls), its "Under the switch"
  and "Developed" are rewritten (the switch is the song's one voice; a sung tune is developed by the group in front, no
  longer position 0), and the line that nobody is cast is gone, here and in `SONG_SYSTEM.md` and `TUNE_SHEET.md`.
  `SONG_SYSTEM.md`: "The singers" (the casting and its stream, the spells beside the groups', the cast dealt without
  them, the start), the pin's `cast` part and what `sing` means now, the sweep's casting columns. `COMPANIES.md`: "The
  singer guardrail" beside the founder band (`singerIndices`, `singerBands`, the cap, the deal's flag, which freelancers
  keep the theme's bands). `ROBOT_LIFECYCLE.md`: "A singer's spell". `TUNE_SHEET.md`: the casting columns, the three
  constants, the switch. `UI_SHELL.md` names the chair's note, so it gained the singer's, which is why it is on the
  Files line now. Roadmap 103's status, plan.md's Stage 6 line, and the spec's status and a new "As built" part for the
  `cast` slice (the names, the rules, what Gate S's runs and looks found). Reviewed twice by `task-reviewer`: approve
  both times; the first review's nits fixed (UI_SHELL on the Files line, a blank line in `ROBOT_LIFECYCLE.md`, one line
  saying a singer's Octave Min and Max stay live but do not move the tune), the second's left (a long line, and the
  sim's 121 worlds taken from the other docs). **Found, not mine:** the comment above `CompositionDetailsSection` in
  `CompositionSections.tsx` says a narrowed range "moves the tune's octave"; the tune is sung in `TUNE_OCTAVES`
  whatever the range (Gate T), so the comment is stale from slice 1. **Cleared:** Task 46's open question about the
  casting drawn (162 two, 161 three) against sung (212, 111) is the roster's cap: 50 drawn `three`s are sung as `two`
  with two freelancers; recorded in the spec's "As built". Gates: `npm run lint` 0 errors (the same 4 warnings) and
  `npm run build:types` clean.

### Checkpoint H = Gate S, singers: a second voice (stop)
- [x] `npm run build:types`, `npm run lint`, `npm test`, `npm run build` all clean.
- [x] The sweep rerun on the branch's last commit; the casting tallies and the song run's lines put to him.
- [x] **The listen (Ear),** on Kryndara and one other preset, on the branch before its PR. **It judges** (spec
      §5.4): a second voice arriving reads as an event; no note of a tune is swallowed on an untouched world; a
      song's band does not read thin without its singers. By ear with it: the casting's shares, the dim's note.
- [ ] What he moves is a strike made on the branch before its PR (a constant or a row; RED first where behaviour
      moves), the sweep rerun, named in Results under "Gate S, singers".
- [x] Reviewed with Crawford: his words in Results; his PR; merge before slice 3 branches.

---

## Slice 3: `feature/singer-room`

From `main` once slice 2 is on it.

## Phase 9: Room, level, the phone

- [x] **Task 49: `songSingers.ts` — a sung bar**

  **Description:** `isSungBar(world, laid, measure)`: whether the section's tune, as written, is still sounding at
  or after the bar's ninth sixteenth (spec §1.15). It reads the tune at position 0 through `tuneBarOn`, so the answer
  is the song's: the same whoever sings, however they are developed, muted or not. A landing ends at its chord's
  middle, so the breath's bars are the band's.

  **Proof:** RED test — `src/engine/songSingers.test.ts`: at a hold of 2 the landing's bar is a sung bar and the
  breath's is not.

  **Acceptance criteria:**
  - [x] At a hold of 1 a bar with a note sounding on its ninth sixteenth or later is a sung bar, and the landing's
        bar is not (its note ends on the eighth). At a hold of 2 the landing's bar is one and the breath's is not.
        At a hold of 4 the landing's two bars are and the breath's two are not.
  - [x] A section that sings nothing has none; the gap has none.
  - [x] The answer does not move with the group in front's fullness or with who is cast.
  - [x] Mutant: a bar read as sung wherever a note starts in it (the landing's bar at a hold of 1).

  **Verification:**
  - [x] `npx vitest run src/engine/songSingers.test.ts` passes.

  **Dependencies:** None (slice 2 merged).

  **Files:** `src/engine/songSingers.ts`, `src/engine/songSingers.test.ts`

  **Estimated scope:** S

  **Done (2026-12-15), on `feature/singer-room`:** built as written; 7 tests in `songSingers.test.ts` ("Task 49:
  isSungBar"), the one named mutant run and killed (a bar sung wherever a note starts in it: the hold-1 landing bar
  test and the hold-1 pattern test both fail). `isSungBar(world, laid, measure)` reads `sectionTune` and `tuneBarOn`
  with no singer (position 0, the tune's own octaves) and is true when an event's last sounding sixteenth,
  `startStep + sixteenths - 1`, is the ninth or later (`SUNG_FROM_STEP`). Its `laid` is `Pick<'index' | 'start' |
  'hold'>`, so it cannot read groups, fullness or singers: "does not move with who is cast" is held by the type, and
  the test says so. Nothing calls it yet (Task 50). Reviewed twice by `task-reviewer`: approve both times; the first
  review's nit (the comment above the cast test) taken, the rest left. `npm run lint` 0 errors (the same 4 warnings)
  and `npm run build:types` clean. Prettier flags both files on `main` too (not run by lint), so not touched here.

- [x] **Task 50: `sectionGroups.ts`, `songSingers.ts` — `partsAt` holds the group in front; `partsOn`**

  **Description:** `partsAt(section, measure, sung = false)`: on a sung bar every robot of the group in front plays
  at `FULLNESS_AS_WRITTEN` (25) at the most: the smaller of its own fullness and 25, never raised. The groups behind
  are not held. A singer's part keeps the group in front's fullness from before the hold (spec §1.7: the tune
  follows it), so a singer on its own melody is not held either (Open Question 26). No gain is written: `behind` and
  `fade` do not move with `sung`. `partsOn(world, laid, measure)` in `songSingers.ts` is `partsAt` with
  `isSungBar`'s answer: the one reader the engine, the overlay and the busy run call (Open Question 21). Nothing
  calls it yet.

  **Proof:** RED test — `src/engine/sectionGroups.test.ts`: on a sung bar every robot of the group in front has a
  fullness of 25 or under.

  **Acceptance criteria:**
  - [x] With `sung`, every robot of the group in front has a fullness of 25 or under and every robot of a group
        behind has its own; without it everyone has its own; a fullness already under 25 is not raised.
  - [x] A singer's part has the group in front's fullness from before the hold, on a sung bar too.
  - [x] `behind`, `own` and `fade` are the same with and without `sung`.
  - [x] `partsOn` is `partsAt(laid, measure, true)` on a sung bar and `partsAt(laid, measure)` on any other.
  - [x] Mutants (spec): every group held; the breath's bar held; a fullness under 25 lifted to it.

  **Verification:**
  - [x] `npx vitest run src/engine/sectionGroups.test.ts src/engine/songSingers.test.ts` passes.

  **Dependencies:** Task 49.

  **Files:** `src/engine/sectionGroups.ts`, `src/engine/sectionGroups.test.ts`, `src/engine/songSingers.ts`,
  `src/engine/songSingers.test.ts`

  **Estimated scope:** S

  **Done (2026-12-15), on `feature/singer-room`:** built as written; 9 tests in `sectionGroups.test.ts` ("partsAt on
  a sung bar") and 4 in `songSingers.test.ts` ("Task 50: partsOn"), 218 pass across the two files. The three named
  mutants run and killed (every group held: the held-to-25 test and the group-behind `partsOn` test; the breath's bar
  held: the `partsOn` pair and the intro test; a fullness under 25 lifted to it: the quiet-section test). The held
  fullness is `Math.min(fullness, FULLNESS_AS_WRITTEN)` on group 0 only, taken after the fade has thinned it, and
  `singerPartsOn` still reads the unheld share, so a singer follows the group in front from before the hold.
  `partsOn(world, laid, measure)` is `partsAt(laid, measure, isSungBar(...))`. Nothing calls either yet (Task 51).
  Reviewed once by `task-reviewer`: approve, no must fix; its three nits left (a test that restates the expression,
  the literal 25 in `sectionGroups.test.ts` as that file pins Crawford's numbers, an intro test that relies on Task 49).
  `npm run lint` 0 errors (the same 4 warnings) and `npm run build:types` clean.

- [x] **Task 51: `AudioEngine.ts`, `hudLines.ts`, `busyRun.ts` — the three readers on one rule; the room mark**

  **Description:** The engine's measure read (`readOn`), the `?debug` busy line and the busy run's fullness read
  take their parts from `partsOn` in place of `partsAt`. The busy line marks the group in front on every sung bar,
  whether or not its number moved: `Solar Seeker 25 room`. The tune's own position is still read from the fullness
  before the hold (Task 40 reads the singer's part; the lead that sings with no freelancer reads `partsAt` without
  the hold). **This commit moves what the group in front plays on sung bars in every world:** every pin that moves
  is named old to new.

  **Proof:** RED test — `src/components/debug/hudLines.test.ts`: the busy line marks the group in front `room` on a
  sung bar and not on the breath's.

  **Acceptance criteria:**
  - [x] `AudioEngine.test.ts`: on a sung bar the measure's read has the group in front at 25 or under, and on the
        breath's bar at its own; no bus gain is written for it (the levels `takeGroupLevels` writes are the same on
        both bars).
  - [x] `hudLines.test.ts`: `room` after the group in front's number on a sung bar, on no other group, and on no
        bar of the breath or of a section that sings nothing.
  - [x] `busyRun.test.ts`: the run's fullness on a sung bar is the engine's.
  - [x] A tune over a group in front at 60 is as busy on a sung bar as the same fullness makes it anywhere.
  - [x] The song files pass, each moved pin named.

  **Verification:**
  - [x] `npx vitest run src/engine/AudioEngine.test.ts src/components/debug/hudLines.test.ts
        src/systems/busyRun.test.ts` passes; the song files pass.

  **Dependencies:** Task 50.

  **Files:** `src/engine/AudioEngine.ts`, `src/engine/AudioEngine.test.ts`, `src/components/debug/hudLines.ts`,
  `src/components/debug/hudLines.test.ts`, `src/systems/busyRun.ts`, `src/systems/busyRun.test.ts`, and, for the
  empty-roles guard below, `src/engine/songSingers.ts`, `src/engine/songSingers.test.ts`

  **Estimated scope:** M (three call sites and one mark; the pins)

  **Done (2026-12-15), on `feature/singer-room`:** built as written, plus one guard. `readOn` takes its parts from
  `partsOn`; the tune keeps the group in front's fullness from before the hold: a laid singer's part already is
  (`singerPartsOn`), and with none laid the lead that sings reads `partsAt` unheld (`tuneParts`; the Task 41 test kills
  the mutant that reads the held parts). `songOf` moved from `sungOnMeasure` into `readOn` so the room rule and the
  tune share it (it is memoised). The busy line marks `group === section.groups[0]` ` room` on a sung bar through
  `partsOn`, with no coordinates a bar is the band's. `groupFullnessOn` and `totalFullnessOn` in `busyRun.ts` take the
  song's `SungWorld`. Tests: 3 in `AudioEngine.test.ts` ("the group in front makes room on a sung bar"), 1 for the tune at
  60, 6 in `hudLines.test.ts`, 3 in `busyRun.test.ts`, 2 in `songSingers.test.ts`. Mutants run and killed: every group
  marked, the mark on every bar (HUD), the lead's tune read from the held parts (engine); the engine and the run without
  `partsOn` failed RED first. **The guard:** `songTunes` writes no tune for a type whose written progression has no roles
  (a hand-laid song's; the tune maker threw on it now that the run reads tunes), two tests; real songs never have one.
  **Pins moved, old to new:** `hudLines.test.ts` busy-line fixtures, `AudioEngine.test.ts` Task 25 fixtures
  (`songWith`) and `busyRun.test.ts` fixtures moved to the song's first section that sings nothing, so they still pin the
  fullness arithmetic; the Task 25 `fullnessOf` and the Task 30 `expectAgreed` oracles now read `partsAt` held on
  `isSungBar`; Task 30's "thins on 111" reads the written parts (bar 110 is held to 25). `busyRun.test.ts` (world S):
  without singers `[4,10,10]`, `[4,24,24]` to `[4,8,10]`, `[4,16,24]`; on their own melodies `[4,15,15]`, `[4,30,42]` to
  `[4,13,15]`, `[4,22,36]`; the tune singer's verse row now sums 4 notes a robot on a sung bar. No other song file moved
  (15 files, 1,726 tests pass). Reviewed once by `task-reviewer`: approve, no must fix; its nits taken: the Files line
  (above); `songOf` is memoised; the song files were run in full. `npm run lint` 0 errors (the same 4 warnings) and
  `npm run build:types` clean.

- [x] **Task 52: `loudnessFloor.ts`, `headroom.ts` — `singerLiftDb`, `SINGER_MARGIN_DB`**

  **Description:** `singerLiftDb(singerLevel, otherLevels, floorLift)`, in `leadLiftDb`'s shape, pure: the lift that
  puts the tune's singer `SINGER_MARGIN_DB` (3 dB, new in `headroom.ts`) over the loudest of the other robots out,
  from the singer's own voice level; never under its floor lift, never over `LOUDNESS_LIFT_MAX_DB` (12 dB). Volume
  is not read: it stays the user's, on top.

  **Proof:** RED test — `src/engine/loudnessFloor.test.ts`: a singer 2 dB under the loudest other robot out is
  lifted 5 dB.

  **Acceptance criteria:**
  - [x] The lift puts the singer 3 dB over the loudest of the others; a singer already 3 dB over them keeps its
        floor lift; with nobody else out, its floor lift.
  - [x] Never under the floor lift; never over 12 dB.
  - [x] Mutants (spec): the margin over the quietest; the cap dropped.

  **Verification:**
  - [x] `npx vitest run src/engine/loudnessFloor.test.ts` passes.

  **Dependencies:** None.

  **Files:** `src/engine/loudnessFloor.ts`, `src/engine/loudnessFloor.test.ts`,
  `src/engine/audioEngine/headroom.ts`

  **Estimated scope:** S

  **Done (2026-12-15), on `feature/singer-room`:** built as written; `singerLiftDb(singerLevel, otherLevels,
  floorLift)` is `leadLiftDb`'s shape with `SINGER_MARGIN_DB` (3, new in `headroom.ts`, its own number beside
  `SEAT_LEAD_MARGIN_DB`). 10 tests in `loudnessFloor.test.ts` ("singerLiftDb: the tune's singer over the loudest other
  robot out"): the RED case (2 dB under, lifted 5), the margin over the loudest in either order, the floor lift kept
  when already 3 dB over and with nobody else out, the larger of the two lifts, the cap (a floor lift over it
  included), and NaN and −Infinity on each argument. 2 mutants run and both killed (the margin over the quietest
  other, 4 tests fail; the cap dropped, 2 fail). The third mutant, the singer counted among the others, is Task 53's
  engine call and is pinned there. No caller yet. `npx vitest run src/engine/loudnessFloor.test.ts` 25 passed;
  `npm run lint` 0 errors (the same 4 warnings) and `npm run build:types` clean. Reviewed once by `task-reviewer`:
  approve, no must fix; three nits, none taken (the constant pin matches `leadLiftDb`'s test; the import line is
  over 100 characters as its neighbour already was; the ticks are this edit).

- [x] **Task 53: `busLifts.ts`, `AudioEngine.ts` — `takeSingerLifts`, `liftOf`, `?floor=off`**

  **Description:** `takeSingerLifts`: once a measure, after the leads' lifts (`takeSeatLifts`), so every other robot
  is read with the lift it has: for the laid section's singer that `sings`, out on the bar, `singerLiftDb` over
  every other robot out, each by its voice level and its own lift. `liftOf` answers the singer's lift, then the
  lead's, then the floor's. A singer on a harmony, a counter-melody or its own melody keeps its floor lift alone,
  and a singer that stops singing loses the lift on the next measure. `dropSingerLifts` joins the others under
  `?floor=off` in `takeBusLifts`. The write is the bus's own, as the lead's lift is: no new gain node. **The band's
  dip stays** (Crawford, 2026-12-13: "keep the dip"): `singerRoomOf`'s `SINGER_ROOM_DIP_DB` (−3 dB) on every robot
  but the singer, read from the laid section's singer rather than the pin, on the same bars as its lift (Claude's
  reading: while it is out and sings the tune; Results, the singer's room, has the stand-in). Open for him at this
  task: whether the lift is worked out against the others before their dip (the singer then sits 3 dB over them and
  they a further 3 dB down) or after it.

  **Proof:** RED test — `src/engine/audioEngine/busLifts.test.ts`: the tune's singer's lift puts it 3 dB over the
  loudest other robot out, a lifted lead counted with its lift.

  **Acceptance criteria:**
  - [x] The tune's singer is 3 dB over the loudest other robot out, each read with the lift it has; a singer on its
        own melody has its floor lift alone.
  - [x] `liftOf` answers the singer's lift first; it is worked out once a measure; a change of Volume moves nothing.
  - [x] On the measure after its section ends the old singer's lift is gone.
  - [x] `AudioEngine.test.ts`: under `?floor=off` the singer's bus target is as with no lift.
  - [x] Mutants: the singer counted among the others (spec); the lift kept past the section.
  - [x] The band's dip is read from the laid section's singer, not the pin: every other robot is `SINGER_ROOM_DIP_DB`
        down on the bars its singer sings the tune and not on others; with no singer singing nobody is dipped; its
        cases in `AudioEngine.floor.test.ts` and its lines in the docs say so.

  **Verification:**
  - [x] `npx vitest run src/engine/audioEngine/busLifts.test.ts src/engine/AudioEngine.test.ts
        src/engine/AudioEngine.floor.test.ts` passes.

  **Dependencies:** Task 52.

  **Files:** `src/engine/audioEngine/busLifts.ts`, `src/engine/audioEngine/busLifts.test.ts`,
  `src/engine/AudioEngine.ts`, `src/engine/AudioEngine.test.ts`, `src/engine/AudioEngine.floor.test.ts`,
  `src/engine/audioEngine/headroom.ts`, `docs/AUDIO_SYSTEM.md`, `docs/SONG_SYSTEM.md`

  **Estimated scope:** M

  **Done (2026-12-15), on `feature/singer-room`:** built as written. **His ruling (2026-12-15): the lift is worked out
  against the others before their dip** ("before the dip is fine"), so the singer sits 3 dB over the others as they
  are and the dip then takes them 3 dB further down. `takeSingerLifts(measure, roster, singerId, outIds, voiced)` in
  `busLifts.ts`, once a measure after `takeSeatLifts`, reads each other robot out at its voice level and its lead or
  floor lift (`singerLiftDb`); `liftOf` answers the singer's lift, then the lead's, then the floor's; `dropSingerLifts`
  joins the others under `?floor=off`. The band's dip is `singerRoomOf` and `takeSingerRoom(singerId, robotIds)` in
  `busLifts.ts` (not `headroom.ts`: the constants were there already), read from `MeasureRead.tune`, the laid singer
  whose bar is sung on the measure, never from the pin; it hands back the robots whose share moved, so each bus is
  written once, and it stays under `?floor=off` (it is the band's, not a lift). The old pin-reading `singerRoomOf` in
  `AudioEngine.ts` is gone. Tests: 17 new in `busLifts.test.ts` (the lift and the room), 8 in `AudioEngine.floor.test.ts`
  ("the tune's singer: its lift and the room the others give it"), which replace the six pin-based dip cases there.
  Mutants run and killed: the singer counted among the others, the lift kept past its section, and the singer's lift
  not dropped under `?floor=off`. **Pins moved, old to new:** `AudioEngine.test.ts`, the Task 39 singer case: the
  non-singing singer's bus `robotBusGain(VOLUME * BEHIND_VOLUME)` to that times `SINGER_ROOM_DIP_GAIN`, and the tune's
  singer's `= robotBusGain(VOLUME)` to above it (it is lifted); the A19 case: a1's bus on bars 137 and 138 read over
  `robotBusGain(VOLUME) * SINGER_ROOM_DIP_GAIN` (its +3 dB lead lift and the −3 dB dip had made it exactly its Volume).
  No other file moved (the song and engine files, 697 + 412 tests, pass). Reviewed three times by `task-reviewer`:
  approve; then one must fix, real: the others were read through `liftOf`, which answers the last measure's singer
  lift first, so a new singer sat 3 dB too loud (a test failed RED by exactly 3 dB; the others are now read at the
  lead's or floor lift); its nits taken: a weak assertion tightened, a missing space. Not taken: `roomSinger` stays set
  for a tick when a step returns early (no voices, no melodies), where nothing sounds. The third review was not run
  (his instruction: do not loop). Docs: `AUDIO_SYSTEM.md` (the room, the singer's lift, the order and `?floor=off`) and
  `SONG_SYSTEM.md` (the dip under `sing:<n>`). `npm run lint` 0 errors (the same 4 warnings) and `npm run build:types`
  clean.

- [x] **Task 54: `audioBudget.ts`, `audioBudgetSystem.ts`, `busyRun.ts` — the budget's ranks**

  **Description:** `reconcileSounding` has one rank for the group in front, a set, so an order inside it cannot be
  said (Open Question 22). Two ranks are added over it: the tune's singer, then the other singers out.
  `AdmissionRanks` gains `tuneIds` and `singerIds`; the order is Solo, Highlight, the tune's singer, the other
  singers, the group in front, Auto. `audioBudgetSystem.ts` hands both from the laid section's singers (the one that
  `sings`, and the rest out on the bar) beside `frontIds`; the busy run's phone the same. With no singer laid the
  ranks are today's.

  **Proof:** RED test — `src/utils/audioBudget.test.ts`: with four allowed, the tune's singer is admitted before
  the group in front.

  **Acceptance criteria:**
  - [x] `audioBudgetSystem.test.ts`: with four robots allowed the tune's singer is admitted first, then the other
        singers out, then the group in front; Solo and Highlight still come before all three; with no singer the
        front rank is the group in front, as today.
  - [x] A tune's singer that arrives when four are sounding takes the place of the newest robot of the lowest rank,
        on that measure.
  - [x] `busyRun.test.ts`: on a fixture world the phone has no frame without the tune's singer.
  - [x] Mutant (spec): the singers placed after the group in front.

  **Verification:**
  - [x] `npx vitest run src/utils/audioBudget.test.ts src/systems/audioBudgetSystem.test.ts
        src/systems/busyRun.test.ts` passes.

  **Dependencies:** None (slice 2 merged).

  **Files:** `src/utils/audioBudget.ts`, `src/utils/audioBudget.test.ts`, `src/systems/audioBudgetSystem.ts`,
  `src/systems/audioBudgetSystem.test.ts`, `src/systems/busyRun.ts`, `src/systems/busyRun.test.ts`

  **Estimated scope:** M (two ranks; two call sites of a line each)

  **Done (2026-12-15), on `feature/singer-room`:** built as written. `AdmissionRanks` gains `tuneIds` and `singerIds`;
  `reconcileSounding` ranks Solo, Highlight, the tune's singer, the other singers, the group in front, Auto (six rank
  constants; the admit order and the eviction order both follow them). `audioBudgetSystem.ts` hands both from the laid
  section's singers (`activeSingerRanks`: the one that `sings`, then the rest) and the signature carries them, so the
  tick that lays a new section reconciles on a new singer alone. **Reading to know:** the store's section is laid on
  the bar the section begins and carries no bar, so the system ranks every singer the section lays, not only those out
  on the bar; a singer that is not out is not eligible and the budget ignores it, and a singer is never in a group
  (Task 37), so a singer whose spell ends early goes home and drops out. The busy run reads `singersOutOn` per bar,
  the same ranks. Tests: 9 in `audioBudget.test.ts` ("the tune's singer and the other singers rank over the group in
  front"), 7 in `audioBudgetSystem.test.ts` ("the singers are admitted before the group in front"). Mutant run and
  killed: the singers ranked and admitted after the group in front (11 tests fail across the three files; reviewer
  also tried swapping the two singer ranks, dropping an `admit` and dropping the signature change, each caught).
  **Pins moved, old to new:** `busyRun.test.ts`, world S's phone at a cap of 4: put out per song 1 to 2, section starts
  putting one out 1/2 to 0, bars a robot in front waits 0 to 4/8, bars the tune's singer waits 3/8 to 0 (x1 keeps its
  slot to bar 6, so s4 waits on bars 4 and 5, x2 and x3 put out s3 and s2 on bar 6, and s2 and s3 wait on bar 7); the
  printed phone row `1, 1, 1 | 50.0 % | 0.0 % | 37.5 %` to `2, 2, 2 | 0.0 % | 50.0 % | 0.0 %`; two comments reworded.
  No other file moved. Reviewed once by `task-reviewer`: approve, no must fix; nits not taken: the system ranks the
  section's singers, not the bar's (above, and no spell-window fixture, since a singer is never in a group), and the
  ticks (this edit). `npm run lint` 0 errors (the same 4 warnings) and `npm run build:types` clean.

- [x] **Task 55: `hudLines.ts` — the sings line**

  **Description:** A line after the seats line (spec §1.16): `sings Tidal Wisp chorus b 3/4 · Iron Rover harmony`.
  The tune's singer by name, the section's type, the letter of the pass playing and the pass of its passes; then
  each other singer out with what it plays, as `singerPartOn` answers it (`own` in this slice; `harmony` and
  `counter` once their slices teach it, with no change here). `sings rest · Iron Rover own` where the section sings
  nothing; a dash with no singer laid. It reads the laid section and the song as the other lines do.

  **Proof:** RED test — `src/components/debug/hudLines.test.ts`: the sings line in §1.16's three shapes.

  **Acceptance criteria:**
  - [x] The three shapes on fixture worlds: a tune's singer with its type, letter and pass, and another singer on
        `own`; `sings rest` with the singers out in a section that sings nothing; `sings -` in the gap, with no song
        and in a world with no freelancer.
  - [x] The letter is the pass's own: a doubled chorus's fourth pass reads the first letter of its second form.
  - [x] The line comes after the seats line in `buildHudLines`, and a singer with no roster entry is named by id.

  **Verification:**
  - [x] `npx vitest run src/components/debug` passes.

  **Dependencies:** None (slice 2 merged).

  **Files:** `src/components/debug/hudLines.ts`, `src/components/debug/hudLines.test.ts`,
  `src/engine/songSingers.ts` (two exports: `passIndexOn`, and `passLetterOn` now exported)

  **Estimated scope:** S

  **Done (2026-12-15), on `feature/singer-room`:** built as written. `singsLine(world)` in `hudLines.ts`, after
  `seatsLine` in `buildHudLines`: the tune's singer (the laid singer out on the bar that `sings`) by name, the
  section's type from `sectionTune`, the pass's own letter and `pass/passes`, then each other singer out as
  `singerPartOn` answers it, a robot laid for two casts once and never as the other of the tune's singer; `sings rest`
  where nothing sings the tune on the bar (no tune, the tune's singer home, a pass past the form); `sings -` with no
  singer laid, in the gap, and with no song, measure or coordinates. **One file beyond the Files line:** the pass
  number and its letter were worked out privately in `songSingers.ts`, so `passIndexOn` is split out of `passLetterOn`
  and both are exported rather than the arithmetic copied (no behaviour change; `tuneBarOn` reads them as before).
  Tests: 9 in `hudLines.test.ts` ("the sings line"). Mutants run and killed: the letter always the form's first, the
  pass counted from 0, and the tune's singer listed among the others. **Pin moved, old to new:** the seats-line test
  ("the other lines are unchanged") had the events line right after the seats line; the sings line now sits between
  (`line + 1` the sings line, `line + 2` the events). No other file moved (`src/components/debug` 138 tests and the
  songSingers files, 239, pass). Reviewed twice by `task-reviewer`: the first approve (nits: the file beyond the Files
  line, the `split(' ')[4]` in the doubled test, taken); the second flagged only the file beyond the Files line as a
  must fix, a scope note, now on the Files line and here. Not taken: the tune's singer is left out of the line on a pass
  past the form (an outro's later passes), where `rest` is said; the spec does not say what to show there, and the only
  part `singerPartOn` can answer for it is `tune`, which the bar does not play. `npm run lint` 0 errors (the same 4
  warnings) and `npm run build:types` clean.

- [x] **Task 56: `busyRun.ts` — the busy run's sung rows**

  **Description:** A row gains the group in front's fullness on sung bars and on the band's (every other bar of a
  section that sings), and its share of songs whose last chorus is fuller than the first is worked out twice: with
  the room rule (`partsOn`) and without it (`partsAt`), so the fall, if there is one, is on the page (spec §5.5).
  The report prints them side by side.

  **Proof:** RED test — `src/systems/busyRun.test.ts`: on a fixture world the row holds the group in front's
  fullness on sung bars, 25 or under, beside its fullness on the band's.

  **Acceptance criteria:**
  - [x] The two fullness figures are means over the fixture's sung bars and its other bars, and the first is 25 or
        under.
  - [x] The last-chorus-fuller share is given with the rule and without it; on a fixture where the rule flattens
        the last chorus the two differ.
  - [x] The report prints both pairs.

  **Verification:**
  - [x] `npx vitest run src/systems/busyRun.test.ts` passes.

  **Dependencies:** Task 51.

  **Files:** `src/systems/busyRun.ts`, `src/systems/busyRun.test.ts`

  **Estimated scope:** S

  **Done (2026-12-15), on `feature/singer-room`:** built as written. `BusyRunRow` gains `chorusesRise.fullerAsWritten`
  (the last chorus fuller read through `partsAt`, beside `fuller`, which reads through `partsOn`: `groupFullnessOn` and
  `totalFullnessOn` take a `held` flag, true by default) and `room: { sung, band }`, each `{ bars, mean }`: the group in
  front's (`section.groups[0]`) fullness as `partsOn` gives it, on a sung bar (`isSungBar`) and on every other bar of a
  section that has a tune (`sectionTune`), a bar with the group in front home counted in neither. The report's choruses
  table gains a "no room rule" column and a twelfth table, last, prints the two means with their bars. Tests: 8 in
  `busyRun.test.ts` ("the sung rows", "the group in front, not the first group out"); world R (two choruses of two sung
  bars, 40 then 70) is where the rule flattens the last chorus, `fuller` 0 and `fullerAsWritten` 1; world S gives 6 sung
  bars at 25 and 2 of the band's at 50. Mutants run and killed: the without-rule share read with the rule, the sung mean
  read as written, no-tune sections counted on the band's side, and the first group out taken for the group in front
  (the last found by the first review, a test added). **Pins moved, old to new:** three `chorusesRise` pins gain
  `fullerAsWritten` (equal to `fuller`: those worlds have no tune); the rise table's printed row gains its fifth column
  (`| 60 | 3 | 66.7 % | 33.3 % |` to `... | 33.3 % | 33.3 % |`); the report's table count 11 to 12. No other file moved.
  Reviewed twice by `task-reviewer`: approve both times. Not taken, left to Task 57: `scripts/sketch/howBusy.harness.ts`
  (`TABLES` and its "eleven tables" comment take `room`, and `criteriaOf` may read `fullerAsWritten`), and the busy
  run's table line in `docs/SONG_SYSTEM.md` (Task 59). `npm run lint` 0 errors (the same 4 warnings) and
  `npm run build:types` clean.

- [x] **Task 57: the runs**

  **Description:** `npm run sketch:busy`: the group in front's fullness on sung bars and on the band's; the share of
  songs whose last chorus is fuller than the first, with the rule and without; the phone's frames without the tune's
  singer (none). `npm run sketch:tunes` rerun. The cost: the measure's read with `isSungBar` and the singer's lift,
  in µs, beside slice 2's from the same run.

  **Proof:** Run — the three, their numbers in Results.

  **Acceptance criteria:**
  - [x] Results, "Gate S, room", holds the busy run's two pairs, the phone's count and the cost pair.
  - [x] A fall in the last-chorus-fuller share is put to him at the gate, with the songs that lost it listed. (Put
        to him, flagged by name, **the list not made**: 82.5 to 82.7 % with the rule, as on slice 2; against the share
        without the rule one song of 399 is lost at 25 and 60 BPM and one gained at 160. The run does not name songs.)

  **Verification:**
  - [x] The runs above, recorded.

  **Dependencies:** Tasks 53, 54, 56.

  **Files:** none (Results in this plan)

  **Estimated scope:** XS

  **Done (2026-12-15), on `feature/singer-room`:** the runs, no code; recorded under "Gate S, room" in Results, on
  c1a0f0e2. `npm run sketch:busy` (438 s, 30 tests) and `npm run sketch:tunes` (11 s, the sweep's figures as before to
  the digit: 103 worlds, 155 checks failed, castings as sung one 135, two 212, three 111). The group in front plays at
  24.0 on a sung bar and 38.2 to 38.6 on the band's; the last chorus is fuller in 82.5 to 82.7 % of songs with the room
  rule (level with slice 2; against the share without the rule one of 399 songs lost at 25 and 60 BPM and one gained
  at 160, not named by the run, put to him); **the tune's singer waits on 0.0 % of the phone's bars at caps of 4
  and 8** (slice 2: 74.8 to 77.0 % and 30.8 to 32.5 %). **For him by name:** a robot of the group in front now waits on
  64.1 % of bars at a cap of 4 (slice 2: 0.3 %), the price of the singers' rank; at 8 it is 0.0 %. The cost: the
  measure's read 25.0 µs against slice 2's 26.4 (level), the step 12.5 µs with the sung bars; the singer's lift
  (`takeSingerLifts`, timed with a throwaway harness, not kept) 77 µs with four robots out to about 220 µs with twelve,
  once a measure. Not taken, noted: `scripts/sketch/howBusy.harness.ts`'s `TABLES` list and its "eleven tables"
  comment (Task 56's note) are still as they were: the file's own tests pass and nothing the run printed is missing,
  but `TABLES` stops at `singers`, so `tableOf` cannot name the two newer tables; it is a code change, outside this
  task's Files, left to him.

- [x] **Task 58: the browser look**

  **Description:** On the dev server with `?debug`, on Kryndara (spec §5.3, "after `room`"): the sings line's
  letter and pass read against the sweep's line for the section; the busy line's `room` mark on the sung bars and
  off on the breath; the phone's budget of four, forced with `?load=light`, through a chorus with a second voice
  out, the tune's singer never dropped; the same chorus with `?floor=off` beside it, the lift gone.

  **Proof:** Look — each, what was seen in Results.

  **Acceptance criteria:**
  - [x] Each look above done and recorded, or flagged for him by name. No console error.

  **Verification:**
  - [x] The looks above, recorded in Results under "Gate S, room".

  **Dependencies:** Tasks 51, 53, 54, 55.

  **Files:** none (Results in this plan)

  **Estimated scope:** XS

  **Done (2026-12-15), on `feature/singer-room`:** the looks, no code; recorded under "Gate S, room", "The looks", in
  Results. Seen on Kryndara with `?debug`, `pin=section:3,cast:three` (the verse at `pin=section:5`): the sings line
  reads the sweep's page for the section letter by letter and pass by pass (the chorus `a A B`, the verse `a a B`,
  the tune on the chorus singer, `own` on the main singer, `rest` through the outro); the busy line's `room` mark is
  on the group in front on every sung bar and **off on the breath bars** (the chorus's fourth bar of every four, the
  verse's bars 4, 10, 14, 20, 24 and 30), where the group in front reads about 40 for 25, and absent on the outro; under `?load=light` four robots sound throughout and **the tune's singer sounds on every bar it
  is out (185 of 185)**, with two of the four front robots sounding (the price Task 57 named, seen); the singer's lift
  is 1.25 to 1.77 over the chorus and 3.98 (12 dB, the cap) in the verse with the floor on and **1.0 on every sample
  with `?floor=off`**, the room (0.708 on the others) staying. No console error. **Flagged for him:** one Tone
  warning at a section change, from the budget's `reconcile` through `standingBy`'s `admit` and `rebuildVoice` to
  `rampOrSet` (a voice re-seated in a transport callback), on a Full run too, whether it predates the slice unknown
  (not run on `main`); the ear, a real
  phone, and a tempo change across a hold edge. Gates: no code or file but this plan changed; the dev server is
  stopped and no Chrome is left.

- [x] **Task 59: the docs — room, level, the phone**

  **Description:** `docs/AUDIO_SYSTEM.md`: the singer's lift beside the lead's and the floor's (the margin, the cap,
  once a measure, `?floor=off`), and the budget's ranks. `docs/MELODY_SYSTEM.md`: room, in the fullness part: a sung
  bar, the hold on the group in front, the tune read before the hold. `docs/SONG_SYSTEM.md`: the sings line and the
  busy line's `room` mark among the `?debug` lines. `docs/POLYPHONY_GUIDE.md` only if it names the budget's ranks
  today. `docs/reference/TUNE_SHEET.md`: how to read both lines. The roadmap's and plan.md's status; the spec's "As
  built".

  **Proof:** Read — human review. No test file.

  **Acceptance criteria:**
  - [x] Every function, constant and file the docs name exists as named; every number matches the code.
  - [x] Links resolve; `npm run lint` clean.

  **Verification:**
  - [x] Manual review; links resolve.

  **Dependencies:** Tasks 57, 58.

  **Files:** `docs/AUDIO_SYSTEM.md`, `docs/MELODY_SYSTEM.md`, `docs/SONG_SYSTEM.md`, `docs/ROBOT_LIFECYCLE.md`,
  `docs/reference/TUNE_SHEET.md`, `docs/todo/roadmap.md`, `docs/todo/plan.md`, `docs/specs/THE_SINGER.md`

  **Estimated scope:** S (docs only)

  **Done (2026-12-15), on `feature/singer-room`:** docs only, no test (Proof: a read). `AUDIO_SYSTEM.md`: the budget's
  paragraph carries the two singer ranks (`tuneIds`, `singerIds`, `activeSingerRanks`), the admission and eviction
  order and the signature; the singer's lift, its margin, cap, once-a-measure take and `?floor=off` were written at
  Task 53 and stand. `MELODY_SYSTEM.md`: "Room on a sung bar" (the sung bar, the hold, the one reader, the tune read
  before the hold, what it costs the form), its "What is not built yet" and the Testing Notes. `SONG_SYSTEM.md`: the
  sings line and the busy line's `room` mark among the `?debug` lines, the busy run's new columns and table, the
  slice named in the intro. `TUNE_SHEET.md`: "Reading the sings and busy lines", the room's numbers and two strikes.
  `ROBOT_LIFECYCLE.md` names the budget's ranks too, so it is on the Files line now; `POLYPHONY_GUIDE.md` names none
  and is untouched. Roadmap 103's status, plan.md's Stage 6 line, and the spec's status and an "As built" part for the
  `room` slice. Reviewed twice by `task-reviewer`: the first found one must fix, real (`ROBOT_LIFECYCLE.md`'s next
  paragraph still gave the eviction order without the singers), fixed with its two nits; the second approved, its
  nits taken (this line; "while it is out" on the phone's four; the breath described without a row number) but one:
  `scripts/sketch/howBusy.harness.ts`'s `TABLES` item stays open for him to place (spec "As built", "Left open"), as
  Task 57 noted. **Not taken, checked only against Results:** the run and look numbers (24.0 and 38, 64.1 %, the cost
  pair, 38 to 40 on the breath), which are copied from Results and not rerun. Gates: `npm run lint` 0 errors (the same
  4 warnings) and `npm run build:types` clean.

### Checkpoint I = Gate S, room: one voice on top (stop)
- [x] `npm run build:types`, `npm run lint`, `npm test`, `npm run build` all clean.
- [x] The sweep and the busy run rerun on the branch's last commit; the last-chorus-fuller pair put to him.
- [x] **The listen (Ear),** on Kryndara and one other preset, on a phone too. **It judges** (spec §5.4): one voice
      on top; the band makes room and nothing pumps. By ear with it: the margin (3 dB) and the cap (12 dB), each a
      constant he may move.
- [x] What he moves is a strike made on the branch before its PR (RED first where behaviour moves), the runs
      rerun, named in Results under "Gate S, room". (He moved nothing: the runs above are on the branch as built.)
- [ ] Reviewed with Crawford: his words in Results; his PR; merge before slice 4 branches.

---

## Slice 4: `feature/singer-harmony`

From `main` once slice 3 is on it.

## Phase 10: The harmony

- [x] **Task 60: `types/song.ts`, `debugParams.ts`, `songForm.ts`, `songSingers.ts` — the pin's `join` part**

  **Description:** `SongPin` gains `join?: string`; `PLACE_PARTS` gains `join` (kept as written, never a part the
  world opens on). `pinFaults` names a `join` that is not `none`, `harmony` or `counter`, and a `join` beside a
  `sing` (a song with one voice adds nothing). `castingOf` reads it in place of the second draw. For the gates the
  part is forced with a casting beside it: `pin=cast:two,join:harmony`.

  **Proof:** RED test — `src/utils/debugParams.test.ts`: `parsePinParam('join:counter')` keeps `join: 'counter'`
  and has no `opensOn`.

  **Acceptance criteria:**
  - [x] `join:counter` is kept as written beside the other parts and opens the world on nothing; off the dev server
        nothing is read. `pinFaults` names `join:duet`, and `join:harmony` beside `sing:4`.
  - [x] Under `join:harmony` every song's `join` is `harmony` and its casting is its own draw.
  - [x] Mutant: the pin's `join` read in place of the first draw.

  **Verification:**
  - [x] `npx vitest run src/utils/debugParams.test.ts src/engine/songForm.test.ts src/engine/songSingers.test.ts`
        passes.

  **Dependencies:** None (slice 3 merged).

  **Files:** `src/types/song.ts`, `src/utils/debugParams.ts`, `src/utils/debugParams.test.ts`,
  `src/engine/songPin.ts`, `src/engine/songForm.ts`, `src/engine/songForm.test.ts`, `src/engine/songSingers.ts`,
  `src/engine/songSingers.test.ts`

  **Estimated scope:** M by files (seven), small in each: Task 33's shape again

  **Done (2026-12-16), on `feature/singer-harmony`:** built as written, in one commit, plus `pinnedJoin` in
  `songPin.ts` (the reader `pinFaults` and `castingOf` share, as `pinnedCast` is). `join` joins `PLACE_PARTS` (read,
  never a part the world opens on); `pinFaults` names a `join` that is none of the three, and a good `join` beside a
  good `sing` (a bad one is named alone, a bad `sing` beside a `join` leaves the join standing). `castingOf` still takes
  both draws whatever the pin says, so no other song's draw moves: `join:<part>` replaces the second, the casting as
  drawn; under `sing:<n>` the join stays as drawn (one voice adds nothing). Tests: 2 in `debugParams.test.ts` (parse) and
  1 (`readSongPin`, the off-dev-server read extended by one query), 3 in `songForm.test.ts`, 5 in `songSingers.test.ts`
  ("castingOf under the pin: the join"). 2 mutants run, both killed (the pin's `join` read in place of the first draw,
  so the casting moves; the pin's `join` read under a `sing`). `npm run build:types` and ESLint clean (0 errors; 4
  warnings in files not touched); the three files pass (525 tests). The task reviewer approved twice, with three nits:
  the Files line (fixed), the doc comment's width (reflowed) and the sing-beside-a-join fault firing on a robot number
  the roster lacks, as `cast`'s does (left).

- [x] **Task 61: `songSingers.ts`, `constants/index.ts` — a fuller pass**

  **Description:** `isFullerPass(song, laid, measure)`: whether the measure is in a pass of a chorus (the ending
  chorus too) rated `FULLER_FROM_RATING` (67, new in `constants/index.ts`) or over on the pass's first bar
  (`ratingAt`; spec §1.17). The pass is counted as Task 13 counts it. False in any other section. So an added part
  can come in on a chorus's later passes as it fills, and drop away as an ending thins.

  **Proof:** RED test — `src/engine/songSingers.test.ts`: a pass whose first bar rates 67 is a fuller pass, and one
  whose first bar rates 66 is not.

  **Acceptance criteria:**
  - [x] A pass is fuller on every one of its bars when its first bar rates 67 or over, and on none when it rates
        under, whatever its later bars rate.
  - [x] A fixture chorus that climbs from 50 to 90 has its first pass plain and its last fuller; a thinning ending
        that falls through 67 has its later passes plain.
  - [x] No bar of a verse, a bridge, an intro, an outro, a connector or the gap is in a fuller pass.
  - [x] Mutant (spec): the rating read on the pass's last bar.

  **Verification:**
  - [x] `npx vitest run src/engine/songSingers.test.ts` passes.

  **Dependencies:** None (slice 3 merged).

  **Files:** `src/engine/songSingers.ts`, `src/engine/songSingers.test.ts`, `src/constants/index.ts`

  **Estimated scope:** S

  **Done (2026-12-16), on `feature/singer-harmony`:** built as written, in one commit. `FULLER_FROM_RATING = 67` in
  `constants/index.ts`; `isFullerPass(song, laid, measure)` in `songSingers.ts` takes the song's section at
  `laid.index`, counts the pass with `passIndexOn` (the chords times the hold, as `tuneBarOn` does), and reads
  `ratingAt` on the pass's first bar. It is false for any section that is not type `chorus` (the ending chorus is one;
  a connector's type never is), for the gap, and for a measure outside the section's bars. Tests: 7 in
  `songSingers.test.ts` (the constant; 67 fuller and 66 plain, each read on every bar of the pass; the climb 50 to 90
  as plain, plain, fuller; the thinning ending 90 to 20 as fuller, plain, plain, its middle pass opening on 66; the
  sections that are no chorus and the gap, all rated 95; the measures outside the chorus). 4 mutants run, all killed
  (the rating read on the pass's last bar, `>` for `>=`, the pass counted without the hold, the type guard dropped).
  `npm run build:types` and ESLint clean (0 errors; the same 4 warnings in files not touched); `songSingers.test.ts`
  passes (113 tests). The task reviewer approved on its first read, with one nit, left: the constant's own test
  restates the number the boundary test already pins.

- [x] **Task 62: `songSingers.ts` — the harmony's bar**

  **Description:** `singerPartOn` gains `harmony`: the main singer, in a song cast `two` or `three` (as sung) that
  drew `harmony`, on a fuller pass of a chorus the chorus singer sings (spec §1.17). `sungBarsOn` gives it the
  harmony's bar: `chairEvents` on the tune's bar as its singer sings it on that measure, at the role `second`, with
  the main singer's own seeded chair (`seatChair(worldKey, mainId)`), the two singers' ranges and the chord's tones,
  so every note moves along the chord tones only. Nothing new is written. On any other pass the main singer plays
  its own melody. A song cast `one` adds nothing, and a song that drew `counter` adds nothing until slice 5. The
  main singer on a harmony is still read at `BEHIND_VOLUME` and keeps its floor lift alone (Open Question 25).

  **Proof:** RED test — `src/engine/songSingers.test.ts`: in a song cast `two` that drew `harmony`, the main
  singer's bar on a fuller pass of the chorus is `chairEvents` of the tune's bar at the role `second` with its own
  `seatChair`.

  **Acceptance criteria:**
  - [x] On a fuller pass the main singer's sung bar is that `chairEvents` answer; on any other pass of the chorus it
        has none and plays its own melody.
  - [x] Every harmony note starts and ends with the tune's note and is a chord tone of its bar's chord, never a
        passing tone; where the tune rests the harmony rests.
  - [x] A song cast `one` adds nothing; a song that drew `none` or `counter` adds nothing; `join:harmony` on the pin
        forces the part in a song cast `two` or `three`.
  - [x] Mutant (spec): the harmony left on under 67.

  **Verification:**
  - [x] `npx vitest run src/engine/songSingers.test.ts src/engine/AudioEngine.test.ts` passes; the song files pass.

  **Dependencies:** Tasks 60, 61.

  **Files:** `src/engine/songSingers.ts`, `src/engine/songSingers.test.ts`, `src/engine/AudioEngine.ts`,
  `src/engine/AudioEngine.floor.test.ts`, `src/components/debug/hudLines.ts`, `src/components/debug/hudLines.test.ts`
  (the last four are the engine's reads of the part, found in the build: see the Done line)

  **Estimated scope:** M

  **Done (2026-12-16), on `feature/singer-harmony`:** built as written, in one commit, plus three small reads the
  part needs to be heard and read right. `SungWorld` gains `pin?` (the pin's `join` forces the part; the drawn part is
  read through `castingOf` on the world's key and place, with no roster: the join is drawn whatever the roster holds).
  `singerPartOn` answers `harmony` for the `main` singer when another singer sings the tune on the bar, the part is a
  harmony and `isFullerPass`; `sungBarsOn` gives it `chairEvents(chord.notes, the tune singer's bar, 'second',
  seatChair(worldKey, id), TUNE_OCTAVES, TUNE_OCTAVES, chord.tones)` on the section's chord of the measure, and none
  where the tune singer has no bar. In `AudioEngine.ts` the measure's `tune.singer` is now the laid singer that `sings`
  (the main singer is laid first and now has a bar of its own, so it was taken for the tune's singer and got the lift:
  Open Question 25), and `sungOnMeasure` hands the pin in; `hudLines.ts`'s `sungWorldOf` hands it in too, so the sings
  line reads `harmony` under `join:harmony`. Tests: 13 in `songSingers.test.ts` ("Task 62: the harmony"), 1 in
  `AudioEngine.floor.test.ts` (the main singer on a harmony has its floor lift alone, the chorus singer the lift), 1 in
  `hudLines.test.ts` (the pin's harmony on a song that drew none, and `own` under 67). 5 mutants run, all killed
  (the harmony left on under 67; the "another singer sings the tune" condition dropped, which first survived and
  brought a test; any added part read as a harmony; the chord tones not handed to the chair; the engine's `sings`
  filter dropped). `busyRun.ts` is left reading the drawn part only (it holds no pin). `npm run build:types` and
  ESLint clean (0 errors; the same 4 warnings in files not touched); `songSingers`, `AudioEngine`,
  `AudioEngine.floor`, `hudLines`, `busyRun`, `songForm` and `sectionGroups` tests pass (1466). The task reviewer
  approved on its first read, with four nits: the Files line (fixed), Task 63's "no code" claim (fixed below), a
  shadowed `lead` (renamed) and no three-cast test for a bridge singer sitting out a chorus (left: `laySingers`
  never lays one).

- [x] **Task 63: `tuneSweep.ts`, `tuneSweepReport.ts`, `hudLines.test.ts` — the sweep's tally; the overlay's case**

  **Description:** The sweep's tallies gain the choruses with a fuller pass (spec §1.14): how many choruses have
  one, and how many passes; a chorus's line names its fuller passes and the part its song adds on them. A rating is
  read off a laid section, so the sweep lays each song on its world's roster at the chord sweep's tempo
  (`SWEEP_BPM`, named in the report's heading). The sings line already prints what `singerPartOn` answers (Task
  55), so its `harmony` case is a test and no code. Task 62 added the pinned case (`join:harmony` on a song that drew
  none, and `own` under 67) and the one line that hands the pin to the line; this task adds the drawn case.

  **Proof:** RED test — `src/systems/tuneSweep.test.ts`: a fixture world's tallies count its choruses with a fuller
  pass. The sings line's case passes on its first run and is proven by a hand-run mutant, named in the commit.

  **Acceptance criteria:**
  - [x] The tallies count the choruses with a fuller pass and the fuller passes; a chorus's line names them and the
        part added.
  - [x] `hudLines.test.ts`: on a fuller pass of a song that drew `harmony` the line reads `sings Tidal Wisp chorus
        b 3/4 · Iron Rover harmony`, and `· Iron Rover own` on a pass under 67.

  **Verification:**
  - [x] `npx vitest run src/systems/tuneSweep.test.ts src/components/debug/hudLines.test.ts` passes.

  **Dependencies:** Task 62.

  **Files:** `src/systems/tuneSweep.ts`, `src/systems/tuneSweepReport.ts`, `src/systems/tuneSweep.test.ts`,
  `src/components/debug/hudLines.test.ts`

  **Estimated scope:** S

  **Done (2026-12-16), on `feature/singer-harmony`:** built as written, in one commit. `tuneSweep.ts` gains
  `laidSongs` (the world stepped from its opener through `openSong` and `stepSong` on the roster at `SWEEP_BPM`, so
  a rating is read off a section as the form lays it) and `fullerRow`; a chorus line of a sweep handed a roster holds
  `fuller: { of, passes, part }` (the passes counted from 0, as `isFullerPass` answers; the part the song drew where
  two or more singers sing it, else `none`), and no other line holds one. `tuneSweepReport.ts` tallies the choruses,
  the choruses with a fuller pass, the fuller passes and all the chorus passes, prints them as `Fuller passes, laid at
  100 BPM: 2 of 3 choruses have one (66.7 %); 3 of 9 chorus passes are fuller.` (with a roster only), and a chorus's
  line names its passes from 1 and the part, before who sings it: `fuller passes 3, 4 of 4 · harmony`. The tempo is
  named on that tally line, not in a heading: `formatTuneSweep` builds none and the harness is outside this task's
  Files. Tests: 8 in `tuneSweep.test.ts` ("Task 63"; the rows are checked against an independent `ratingAt` read
  of the laid sections, over six grid worlds, with some choruses fuller and some not), 1 in `hudLines.test.ts` (the
  drawn case, no pin: `harmony` at a map of 90, `own` at 50), which passed on its first run. 4 mutants run, all
  killed (every pass fuller; the part kept where one voice sings; `withFuller` counted by chorus not by fuller pass;
  the sings line reading the pin's `join` alone and not the drawn one, for the `hudLines` case). `npm run
  build:types` and ESLint clean (0 errors; the same 4 warnings in files not touched); `tuneSweep`, `hudLines` and
  `songSingers` tests pass (336). The task reviewer asked for changes on its first read (the tempo's naming, a wrong
  comment, a bare `found!`: all fixed) and approved on its second, with three nits left (the tempo is in the tally
  line, not a heading; the part test leans on `songThatDrew`; the new `hudLines` loop throws if no song qualifies).

- [x] **Task 64: the run and the look**

  **Description:** `npm run sketch:tunes`: the tally of choruses with a fuller pass, which says how often an added
  part is heard at all. In the browser, on the dev server with `?debug`: `pin=cast:two,join:harmony` on a chorus
  that reaches 67 (Kryndara where one of its choruses does; else the nearest preset or grid world the tally lists):
  the main singer on the harmony on the fuller passes and on its own melody on the others, the sings line saying
  so. The cost: the measure's read with a harmony's bar, in µs, beside slice 3's.

  **Proof:** Run — the sweep and the cost; Look — the chorus. All in Results.

  **Acceptance criteria:**
  - [x] Results, "Gate S, harmony", holds the tally, the cost pair, the world and song looked at and what was seen.
  - [x] A tally under one chorus in ten with a fuller pass is put to him at the gate: the part would be rare. (Not
        under: 573 of 901 choruses, 63.6 %; nothing to put.)

  **Verification:**
  - [x] The run and the look above, recorded.

  **Dependencies:** Task 63.

  **Files:** none (Results in this plan)

  **Estimated scope:** XS

  **Done (2026-12-16), on `feature/singer-harmony`:** the run and the look, no code; recorded under "Gate S, harmony" in
  Results, on 4ca205db. `npm run sketch:tunes` (the sweep's figures as at Checkpoint I to the digit: 155 checks failed,
  added parts none 150, harmony 202, counter 106) tallies **573 of 901 choruses (63.6 %) with a fuller pass and 1443
  of 2665 chorus passes**, far over one in ten. The cost: a harmony's bar adds about 26 µs to the measure's read on the
  24 of Kryndara's 112 opener measures that carry one (83.4 to 109.8 µs node, 71.9 to 100.4 jsdom), 6 to 7 µs over
  every measure, once a measure; the machine ran about twice as slow as at Gate S, room, so the pairs are within the
  one run (the kept harness's no-pin read was 58.9 µs against 25.0). The look, on Kryndara's first chorus under
  `pin=section:3,cast:two,join:harmony`: the main singer reads `own` on pass 1 (the first bar rates 66), `harmony` on
  passes 2 and 3 (67), `own` in the outro, on bar lines, as the sweep's page says; `join:none` never reads `harmony`;
  no console error. The harmony's cost was timed with a throwaway harness (deleted, not kept; the kept one reads no
  `join`). The ear, the fuller line and a second preset are the listen's. No file but this plan changed; the dev server
  is stopped and no Chrome is left.

- [x] **Task 65: the docs — the harmony**

  **Description:** `docs/MELODY_SYSTEM.md`: a fuller pass and the harmony, beside the second chair's rule it
  reuses. `docs/SONG_SYSTEM.md`: the pin's `join` part; the added part in the casting. `docs/reference/
  TUNE_SHEET.md`: the fuller-pass tally and how to force a part. The roadmap's and plan.md's status; the spec's "As
  built".

  **Proof:** Read — human review. No test file.

  **Acceptance criteria:**
  - [x] Every function, constant and file the docs name exists as named; every number matches the code.
  - [x] No doc says a counter-melody is sung yet. Links resolve; `npm run lint` clean.

  **Verification:**
  - [x] Manual review; links resolve.

  **Dependencies:** Task 64.

  **Files:** `docs/MELODY_SYSTEM.md`, `docs/SONG_SYSTEM.md`, `docs/reference/TUNE_SHEET.md`,
  `docs/todo/roadmap.md`, `docs/todo/plan.md`, `docs/specs/THE_SINGER.md`

  **Estimated scope:** XS (docs only)

  **Done (2026-12-16), on `feature/singer-harmony`:** docs only, no test (the task has no behaviour; its proof is a
  read). `MELODY_SYSTEM.md` gains "A fuller pass and the harmony" (`isFullerPass` and `FULLER_FROM_RATING`, who and
  when `singerPartOn` answers `harmony`, the bar `sungBarsOn` gives it through `chairEvents` at `second` on the main
  singer's `seatChair`, its level, the tally and the cost), the harmony row in the part table, the pin's `join` and the
  constants; `SONG_SYSTEM.md` the fourth slice, the pin's `join:<part>` (table, parse, bullet, `pinFaults`), the
  harmony on the sings line and the sweep's fuller passes; `TUNE_SHEET.md` the `FULLER_FROM_RATING` row, the fuller-passes
  bullet and tally, three striking rows, the harmony on the sings line and `join:` on the switch; roadmap 103 and
  plan.md say slice 3 merged (PR #699) and slice 4 built; the spec's header, §1.17 and §8 gain "The `harmony` slice"
  and two slice-2 rows a note. Every function, constant and number was checked against the code and Results; anchors
  against their headings. The counter-melody is named as not sung in each. `npm run lint` and `npm run build:types`
  clean. The task reviewer asked for changes on its first read (the §8 section pasted twice by an append that errored
  yet partly ran: fixed) and approved on its second, with three nits: long lines in the new text (left: the files
  already run past 120), the singular `fuller pass` form (fixed), and the ticks (this).

  **Review of Tasks 60 to 65 (2026-12-16), acted on in 98b9b04f:** the added part is laid, not read again:
  `LaidSinger.adds` (`harmony` or `counter`) is set by `laySingers` on the main singer of a song cast two or three
  that drew a part (or whose pin forces one), so `singerPartOn` reads it off the laid singer, `SungWorld.pin` and the
  pin handed in by `sungOnMeasure` and `sungWorldOf` are gone, and the `castingOf` call with an empty roster at read
  time (Task 62's note above) with them. `chordPlaceIn` moved from `songForm.ts` to `tuneBars.ts` so `tuneBarOn` and
  the harmony's bar count the chord as `chordInSection` does, once; the Task 62 tests read the chord through
  `chordInSection`. The sweep's tally gains the fuller passes that carry a harmony (`withHarmony`, `harmony`). Task 62
  and 63's two `hudLines` tests are one; the constant's own test is cut (the boundary tests pin 67). Left, for him: the
  main singer's composition controls on a fuller pass are not dimmed (`useIsSinging` reads `sings` alone), a decision
  the spec does not record (Q15 says "while it sings a tune").

### Checkpoint J = Gate S, harmony: with the tune (stop)
- [x] `npm run build:types`, `npm run lint`, `npm test`, `npm run build` all clean. (2026-12-16, on 98b9b04f: types
      clean; lint 0 errors, the same 4 warnings in files this slice did not touch; 395 files, 16,976 passed, 1 skipped,
      0 failed, and backlog 66's one `onTaskUpdate` worker timeout, which makes the run exit 1; the build exits 0, with
      its usual chunk-size warning.)
- [x] The sweep rerun on the branch's last commit; the fuller-pass tally put to him. (2026-12-16, on 98b9b04f's
      code: `npm run sketch:tunes` exits 0, 155 checks failed (window 79, step 76), added parts none 150, harmony 202,
      counter 106, all as at Task 64, so the review's changes moved nothing the sweep counted. The tally: 573 of 901
      choruses (63.6 %) have a fuller pass, and 169 (18.8 %) carry a harmony, 441 of 1443 fuller passes. Neither is
      under one in ten, so nothing is put to him on rarity; both are in Results under "Gate S, harmony".)
- [x] **The listen (Ear),** on Kryndara and one other preset, with `pin=cast:two,join:harmony` and without. **It
      judges** (spec §5.4): the added voice reads as with the tune, not against its chord. By ear with it: the
      fuller line (67). (His, 2026-12-16: "happy with checkpoint j".)
- [x] What he moves is a strike made on the branch before its PR, named in Results under "Gate S, harmony". (2026-12-16:
      he moved nothing, so no strike.)
- [x] Reviewed with Crawford: his words in Results; his PR; merge before slice 5 branches. (2026-12-16: his words in
      Results under "Gate S, harmony"; his PR and the merge before slice 5 branches are still to come.)

---

## Slice 5: `feature/singer-counter`

From `main` once slice 4 is on it.

## Phase 11: The counter-melody

- [x] **Task 66: `tuneMaker.ts` — the counter-melody's rhythm**

  **Description:** `counterOf(idea, landing, written)`: the counter-melody of one pass of an idea, worked out from
  the tune half a chord at a time with no draw (spec §1.18). This task writes its rhythm, rules 1 and 2: in a half
  chord where the tune starts one note or none (a long note, the landing, the breath) it plays two notes of 4
  slots; where the tune starts two notes or more it plays one of 8. Each note is a `TuneNote` with its chord, slot
  and length; its tone comes in Task 67.

  **Proof:** RED test — `src/engine/tuneMaker.test.ts`: over a fixture half chord where the tune holds one long
  note, the counter-melody plays two notes of 4 slots.

  **Acceptance criteria:**
  - [x] Two notes of 4 slots in a half chord where the tune starts one note or none; one of 8 where it starts two
        or more. Every half of every chord is filled, the landing's and the breath's too.
  - [x] It takes no stream: the same idea and landing give the same answer, and nothing in it draws.
  - [x] Mutant (spec): moving where the tune moves.

  **Verification:**
  - [x] `npx vitest run src/engine/tuneMaker.test.ts` passes.

  **Dependencies:** None (slice 4 merged).

  **Files:** `src/engine/tuneMaker.ts`, `src/engine/tuneMaker.test.ts`

  **Estimated scope:** S

  **Done (2026-12-16), on `feature/singer-counter`:** built as written, in one commit. `counterOf(idea, landing,
  written)` (`landing` is `'home'` or `'air'`) returns `TuneNote`s of chord, slot and length with no tone (Task 67's),
  in order, every half of every chord of `written` filled: the tune is the idea's notes and the chosen landing, and a
  half where it starts one note or none gets two of 4 slots, two or more one of 8. 10 tests under "Task 66" in
  `tuneMaker.test.ts` (fixtures for the long note, two starts, the 1-and-2 boundary, a held half, the landing's and the
  breath's halves, and a landing that is the second start in its half; a 200-seed sweep over three progressions, both
  ideas and both landings). 6 mutants run: the two rules swapped (the spec's) and the cutoff at `< 1`, the landing left
  out of the count, and between notes left out of the count all killed; the home landing always read and the half
  taken from `slot + 1` survive as equivalents (the two landings share a chord and slot; slots are even). Claude's
  reading, which the spec does not state: a between note is a note the tune starts, so a half holding a 6-slot note
  and its between note plays one note of 8. The task reviewer approved on its first read with two nits (the
  arity check as a proxy for "takes no stream" and a redundant length check), both cut. `npm run build:types` and
  ESLint clean (the same 4 warnings); `tuneMaker.test.ts` 111 passed.

- [x] **Task 67: `tuneMaker.ts` — the counter-melody's notes**

  **Description:** Rules 3 to 5. Every note is a core tone of its chord, under the tune. The first is the nearest
  core tone a third or more (3 semitones) under the tune's note sounding as it starts. Each later note moves against
  the tune from the one before, on its own chord's ladder: a rung down where the tune went up since the
  counter-melody's last note, a rung up where it went down, the same rung where it stayed. Where that would bring it
  within a third of the tune's sounding note, or over it, it takes the nearest core tone a third or more under
  instead. In a rest the tune's last note is read. In the breath its two notes walk down a rung at a time. The
  order of the two rules (the move first, then the bound) is Claude's reading of §1.18 (Open Question 31).

  **Proof:** RED test — `src/engine/tuneMaker.test.ts`: where a fixture tune steps up, the counter-melody's next
  note is a rung down.

  **Acceptance criteria:**
  - [x] Over 200 seeds, for both ideas and both landings: every note is a core tone of its chord, a third or more
        under the tune's sounding note, and none is over it.
  - [x] On fixtures: a rung down where the tune went up, a rung up where it went down, the same rung where it
        stayed; a move that would close on the tune takes the nearest core tone a third or more under.
  - [x] In the breath the two notes walk down a rung at a time from the note before.
  - [x] Mutants (spec): moving with the tune; crossing over it.

  **Verification:**
  - [x] `npx vitest run src/engine/tuneMaker.test.ts` passes.

  **Dependencies:** Task 66.

  **Files:** `src/engine/tuneMaker.ts`, `src/engine/tuneMaker.test.ts`

  **Estimated scope:** M

  **Done (2026-12-16), on `feature/singer-counter`:** built as written, in one commit. `counterOf` now gives every
  note its tone, in the tune's own frame of octaves (Task 68 places it in the singer's). The first note is the
  nearest core tone 3 or more semitones under the tune's note sounding as it starts; each later one moves against
  the tune from the note before (taken from its nearest core tone on its own chord's ladder, so a chord change
  never reads as a move), then the bound; the breath is a rung down, twice, whatever the tune does. 10 tests under
  "Task 67" in `tuneMaker.test.ts` (fixtures for up, down, stay, closing on the tune, going over it, the first
  note's exact third, a rest, the breath and its slots; a 200-seed sweep over three progressions, both ideas and
  both landings), and Task 66's "no tone yet" key-set test rewritten to the four keys. 7 mutants run: moving with
  the tune, the bound left out, the bound only against crossing over, the breath not forced down, the first note not
  a third under, and the move taken from the raw note rather than the nearest core tone all killed; `>=` for `>` in
  the bound survives as an equivalent (a note exactly on the ceiling is the nearest core tone under it).
  Claude's readings, which the spec does not state: a between note has no tone, so the tune's sounding note skips
  it and the last toned note is read; the breath is the counter-melody's notes from the landing's last slot on;
  where the tune starts nothing before the first counter note, its first toned note is read. The constant
  `TUNE_COUNTER_UNDER_MIN` (3) is in `src/constants/index.ts` beside the other `TUNE_*` numbers, one file past the
  task's Files line. The task reviewer approved on its first read with four nits (that constant, the `>=` mutant
  above, a test title it read as overstating a check the key set already makes, and the between-note reading
  above); the two real ones are recorded here and no code changed, so it was not run twice. `npm run build:types`
  and ESLint clean (the same 4 warnings); `tuneMaker.test.ts` 121 passed.

- [x] **Task 68: `tuneMaker.ts`, `songSingers.ts` — in bars; the main singer's bar**

  **Description:** The counter-melody is read by the tune's own reader: on the section's chords, cut into bars at
  a hold of 1, 2 and 4, undeveloped. Its octave is the tune's as its singer sings it, where the main singer's range
  allows, so "under the tune" holds in sound; where it does not, the nearest octave under (Open Question 28).
  `singerPartOn` gains `counter`: the main singer, in a song cast `two` or `three` that drew `counter`, on a fuller
  pass of the chorus, in the harmony's place. `sungBarsOn` gives it the counter-melody's bar for the pass's letter.
  The sings line reads `counter` with no change (Task 55).

  **Proof:** RED test — `src/engine/songSingers.test.ts`: in a song cast `two` that drew `counter`, the main
  singer's bar on a fuller pass of the chorus is the counter-melody's.

  **Acceptance criteria:**
  - [x] At a hold of 1, 2 and 4 every event of the counter-melody is inside its bar with an index of 0 to 7, and a
        note across a bar line at a hold of 4 is cut and struck again, as the tune's is.
  - [x] Where both ranges hold the tune's octave, no counter-melody note sounds over the tune's note sounding with
        it; a main singer whose range sits lower sings it an octave under.
  - [x] On a fuller pass of a song that drew `counter` the main singer's bar is the counter-melody's; on any other
        pass it plays its own melody; a song that drew `harmony` still sings the harmony; `join:counter` forces it.
  - [x] `hudLines.test.ts`: the sings line reads `· Iron Rover counter` on such a pass (a case that passes on its
        first run, proven by a mutant).
  - [x] Mutant: the counter-melody placed in the main singer's own octave whatever the tune's.

  **Verification:**
  - [x] `npx vitest run src/engine/tuneMaker.test.ts src/engine/songSingers.test.ts
        src/components/debug/hudLines.test.ts` passes; the song files pass.

  **Dependencies:** Task 67.

  **Files:** `src/engine/tuneMaker.ts`, `src/engine/tuneMaker.test.ts`, `src/engine/songSingers.ts`,
  `src/engine/songSingers.test.ts`, `src/components/debug/hudLines.test.ts`

  **Estimated scope:** M

  **Done (2026-12-17), on `feature/singer-counter`:** built as written, in one commit, with two readings of Claude's
  below. `counterBar(tune, letter, section, at, tuneRange, ceiling)` in `tuneBars.ts` (not `tuneMaker.ts`, which cannot
  import the reader without a cycle; `tuneMaker.ts` is unchanged) reads `counterOf` on the section's chords with the
  tune's own reader and cutter, undeveloped, so a hold of 4 cuts a note of 8 slots at the bar line and strikes it
  again. `songSingers.ts` gains `counterBarOn` (counted as `tuneBarOn` counts a bar), and `singerPartOn` now returns
  the singer's `adds`, so the main singer of a song cast `two` or `three` that drew (or was pinned to) `counter` plays
  it on a fuller pass in the harmony's place, under the harmony's conditions; the sings line needed no change. Tests
  under "Task 68" in `tuneMaker.test.ts` and `songSingers.test.ts` and one in `hudLines.test.ts`, with a 200-seed
  sweep at holds 1, 2 and 4 and a 200-seed check against the tune as `tuneBar` places it; the two Task 62 and Task 55
  cases that read a `counter` song as `own` are rewritten. 8 mutants run
  and all killed: the counter-melody in the singer's own octave whatever the tune's (the plan's), the ceiling
  ignored, a pass an octave high, `counter` never a part, on any pass, the letter always A, the landing always home,
  and no bar given. The HUD case is killed by the never-a-part mutant. Claude's readings: (1) the octave is the tune's
  shift in `tuneRange` and only the **ceiling** folds it (the whole pass the fewest octaves under that bring it in);
  its floor is not a range's, because a probe over 600 tunes found 31 % of passes reach under octave 3 of the tune's
  3 to 6, where folding up put a note level with or over the tune; (2) a main singer "whose range sits lower" is
  `ceiling`, and `sungBarsOn` passes octave 6 for every singer (the Gate T ruling that all sing in octaves 3 to 6, as
  the harmony does), so that branch is pinned through `counterBar` and not reachable in the app yet. The task
  reviewer approved on its first read with five nits: the two real test ones (a title that read the breath as "its
  own", a hold-4 assertion that proved little) are fixed, the Files line and the ceiling are recorded here, and the
  fifth (the tune folded at the range top is not compared) is inside "where both ranges hold the tune's octave"; no
  behaviour changed after the review, so it was not run twice. `npm run build:types` and ESLint clean (the same 4
  warnings); the three files pass (395 tests) and the song, section-group and tune files (916).

- [x] **Task 69: the run and the look**

  **Description:** `npm run sketch:tunes` rerun (the added parts' tally now all heard). In the browser, on the dev
  server with `?debug`: `pin=cast:two,join:counter` on the chorus Task 64 used: the main singer on the
  counter-melody on the fuller passes, moving where the tune holds, the sings line saying `counter`. The cost: the
  measure's read with a counter-melody's bar, in µs, beside slice 4's.

  **Proof:** Run — the sweep and the cost; Look — the chorus. All in Results.

  **Acceptance criteria:**
  - [x] Results, "Gate S, counter", holds the tallies, the cost pair and what was seen.

  **Verification:**
  - [x] The run and the look above, recorded.

  **Dependencies:** Task 68.

  **Files:** none (Results in this plan)

  **Estimated scope:** XS

  **Done (2026-12-17), on `feature/singer-counter`:** the run and the look, no code; recorded under "Gate S, counter"
  in Results, on 496cbabc. `npm run sketch:tunes` (the sweep's figures as at Checkpoint J to the digit: 155 checks
  failed, added parts none 150, harmony 202, counter 106). The sweep has no line for the counter-melody's fuller
  passes, so a throwaway harness counted them over the same worlds: **250 of 1443 fuller passes, in 102 of 901
  choruses (11.3 %)**, just over one in ten, so nothing is put to him on rarity. The cost: a counter-melody's bar adds
  about 48 µs to the measure's read on the 24 of Kryndara's 112 opener measures that carry one (38.1 to 85.9 µs node,
  38.3 to 81.2 jsdom), 8 to 9 µs over every measure, once a measure; slice 4's 26 µs was on a machine about twice as
  slow, so the pairs are not compared across runs. The look, on Kryndara's first chorus under
  `pin=section:3,cast:two,join:counter`: the main singer reads `own` on pass 1, `counter` on passes 2 and 3, `own` in
  the outro, on bar lines; `join:none` never reads `counter`; no console error. The ear (moving where the tune holds,
  answering without fighting) is Checkpoint K's. No file but this plan changed; both throwaway harnesses are deleted,
  the dev server is stopped and no Chrome is left.

- [x] **Task 70: every doc, brought to what shipped**

  **Description:** The counter-melody into `docs/MELODY_SYSTEM.md` and `docs/reference/TUNE_SHEET.md`; then one
  read across everything the stage touched, against the code as it is on the branch: `docs/MELODY_SYSTEM.md` (the
  singers, the tune, its development, who sings, room, the harmony, the counter-melody), `docs/SONG_SYSTEM.md` (the
  casting, the singers' spells, the pin's three parts, the sings line, the sweep), `docs/COMPANIES.md` (the
  guardrail), `docs/ROBOT_LIFECYCLE.md` (a singer's entrance and exit), `docs/AUDIO_SYSTEM.md` (the lift, the
  budget's ranks), `docs/HARMONY_SYSTEM.md` (how a tune's note finds its slot), the sheet. The spec's Status and "As
  built" final for the build; the roadmap's and plan.md's status say all five slices are built, with Gate L next.

  **Proof:** Read — human review. No test file.

  **Acceptance criteria:**
  - [x] Every function, constant, file and number the seven docs name matches the code, spot-checked name by name.
  - [x] Nothing the gates struck is still described; links resolve; `npm run lint` clean.

  **Verification:**
  - [x] Manual review; links resolve.

  **Dependencies:** Task 69.

  **Files:** `docs/MELODY_SYSTEM.md`, `docs/SONG_SYSTEM.md`, `docs/COMPANIES.md`, `docs/ROBOT_LIFECYCLE.md`,
  `docs/AUDIO_SYSTEM.md`, `docs/HARMONY_SYSTEM.md`, `docs/reference/TUNE_SHEET.md`, `docs/todo/roadmap.md`,
  `docs/todo/plan.md`, `docs/specs/THE_SINGER.md`

  **Estimated scope:** S (docs only)

  **Done (2026-12-17), on `feature/singer-counter`:** docs only, in one commit; the proof is a read, so no test. The
  counter-melody went into `MELODY_SYSTEM.md` (a new "The counter-melody" section: the five rules, `counterBar`'s
  octave, who sings it, level, cost, how often; the intro, the part table, the casting line, "Who, and when", the
  constants and the testing notes brought to it; "What is not built yet" and "Not built" gone), `TUNE_SHEET.md` (a
  section with the rules as a table, `TUNE_COUNTER_UNDER_MIN` in the numbers, two strike rows, the sings line, the
  pin), `SONG_SYSTEM.md` (the intro, the casting, the pin's `join:counter` with a link, the sings line), and
  `HARMONY_SYSTEM.md` (a counter-melody's notes read as a tune's core notes are). The spec's Status is final for the
  build and its §8 has "The `counter` slice" (the names as built, the rules as Claude read them, the run and the look);
  two earlier "not sung yet" lines are marked as of their slice. The roadmap's and `plan.md`'s status say all five
  slices are built, Gate S, counter, next, then Gate L; the harmony slice's PR (#700) is recorded. Spot-checked
  against the code, name by name: every identifier the seven docs name exists (about 110 functions, constants and
  files, checked by search), the constants' values match (`SINGERS_MAX`, both odds tables, `FULLER_FROM_RATING`,
  `TUNE_COUNTER_UNDER_MIN`, `SUNG_FROM_STEP`, the three dB constants, `BEHIND_VOLUME`), the sweep has eleven checks,
  the test files and titles the testing notes cite exist, and the anchors I added resolve. `COMPANIES.md`,
  `ROBOT_LIFECYCLE.md` and `AUDIO_SYSTEM.md` needed no change: their singer sections name nothing the counter slice
  moved, and `AUDIO_SYSTEM.md` already names the counter-melody's floor-lift-only rule. Not re-measured: the µs and
  sweep figures, which are copied from Results. `npm run lint` (0 errors, the same 4 warnings) and `npm run
  build:types` clean. The task reviewer found one must fix (`SONG_SYSTEM.md`'s intro still said "four slices"), fixed,
  and one nit left for him: the spec's Status still says "Not yet approved", which only he can settle.

- [x] **Task 71: `CLAUDE.md` — the reference lines, on his word only**

  **Description:** Melody Logic and the other guardrails stand as written, with no new sentence (Q13). The
  reference lines that name what this stage changed are drafted and put to him: `docs/MELODY_SYSTEM.md`'s (the
  singers and their tunes), and with it `docs/SONG_SYSTEM.md`'s (the casting, the pin's `sing`, `cast` and `join`,
  the sings line, `npm run sketch:tunes`), `docs/COMPANIES.md`'s (the guardrail), `docs/ROBOT_LIFECYCLE.md`'s (a
  singer's entrance and exit) and `docs/AUDIO_SYSTEM.md`'s (the singer's lift, the budget's ranks). The spec names
  the first alone; the other four are drafted because their docs changed, and each is his to take or leave. Nothing
  is committed to `CLAUDE.md` without his word, quoted in the commit. `.github/copilot-instructions.md` stays a
  pointer.

  **Proof:** Read — his word, quoted in the commit.

  **Acceptance criteria:**
  - [x] The drafted lines are in Results under "Gate S, counter" before the gate.
  - [x] `CLAUDE.md` changes only by the lines he says yes to; with no word it is untouched and the task is closed
        saying so.

  **Verification:**
  - [x] Manual review (Crawford).

  **Dependencies:** Task 70.

  **Files:** `CLAUDE.md` (on his word)

  **Estimated scope:** XS (docs only)

  **Done (2026-12-17), on `feature/singer-counter`:** docs only, one commit; the proof is his word, so no test. The five
  lines were drafted in Results under "Gate S, counter" and put to him. His word, quoted: "Take lines 1 and 2 only,
  name the counter-melody". `CLAUDE.md` gained two clauses and nothing else: `docs/MELODY_SYSTEM.md`'s reference line
  now ends with the song's singers (the tune, who sings it, the room the voice on top is given, and the added part a
  fuller pass takes, a harmony or a counter-melody), and `docs/SONG_SYSTEM.md`'s names the singers (the casting, the
  spells, the sings line, the pin's `sing`, `cast` and `join`, `npm run sketch:tunes`) before "the step and the
  forecast". Lines 3 to 5 (`COMPANIES.md`, `ROBOT_LIFECYCLE.md`, `AUDIO_SYSTEM.md`) are not taken. Melody Logic and
  every guardrail stand as written; `.github/copilot-instructions.md` is untouched.

### Checkpoint K = Gate S, counter: an answer, not a fight (stop)
- [x] `npm run build:types`, `npm run lint`, `npm run build` clean; `npm test` passes every test (17,048) but exits 1
      on the two `onTaskUpdate` timeout errors (open since 2026-12-04), so not "clean" by exit code.
- [x] The sweep rerun on the branch's last commit.
- [x] **The listen (Ear),** on Kryndara and one other preset, with `pin=cast:two,join:counter` and without. **It
      judges** (spec §5.4): the counter-melody answers the tune and does not fight it. His word: "I listened and am
      happy with the current sound" (presets and pin not named in his word).
- [x] What he moves is a strike made on the branch before its PR, named in Results under "Gate S, counter". If the
      counter-melody does not pass after the strikes, what becomes of the slice is his: the four before it stand
      without it, and a song that drew `counter` then adds nothing, as it does before this slice. (No strike at K.)
- [x] Reviewed with Crawford: his words in Results; his word on Task 71 (lines 1 and 2). Checkpoint K marked done on
      his word, 2026-12-17; the PR and the merge are his.

---

## Phase 12: After all five slices are on `main`

### Gate L: the listen (stop)
- [x] With all five slices on `main`: the three preset worlds (Kryndara 12, 68; Vessport Null −84, 131; Halcyon
      Drift 143, −57) for twenty minutes each with whatever they draw, on one phone too. **It passes on the four
      tests of 2026-12-10:** a tune he can hum, a tune that goes somewhere, one voice on top, the band makes room.
      With them: a section's tune is heard to return as itself; the last chorus is still the fullest; nothing is
      swallowed (spec §5.4). By ear with it: the casting's shares, the added part's, the fuller line (67), the
      margin. What he moves is a strike on a docs-and-constants branch, named in Results.
- [x] His words recorded in Results, "Gate L".
      (Passed on his word, 2026-12-17; nothing moved.)

- [x] **Task 72: the archive**

  **Description:** Roadmap 103 archived by the conventions (`docs/todo/roadmap.md` to its archive, a stub left, the
  links rebased on the move), anything left open written on the stub, plan.md's Stage 6 marked shipped, the spec's
  and this plan's Status lines final, the idea and intent docs' status lines saying shipped, the memory's note.

  **Proof:** Read.

  **Acceptance criteria:**
  - [x] Every link from the moved entry resolves; the todo files' one counter is untouched (next free 104 as this
        plan is written). (Next free is now 105: roadmap 104 was raised on 2026-12-17.)
  - [x] plan.md's Stage 6 is marked shipped and the stages after keep their numbers.

  **Verification:** manual review of links; `npm run lint` clean (docs only).

  **Dependencies:** Gate L.

  **Files:** `docs/todo/roadmap.md`, `docs/todo/archive/*`, `docs/todo/plan.md`, `docs/specs/THE_SINGER.md`,
  `docs/tasks/THE_SINGER.md`, `docs/intent/the-singer.md`

  **Estimated scope:** XS (docs only)

### Checkpoint: Complete
- [x] All five slices merged; Gate L passed; `npm run build:types`, `npm run lint`, `npm test`, `npm run build`
      clean on `main`. (Run 2026-12-17 on this branch, whose code is `main`'s at 694526e1: types clean; lint 0 errors,
      the same 4 warnings; build clean; `npm test` 395 files, 17,056 passed, 1 skipped, and the one known "Timeout
      calling `onTaskUpdate`" worker error, no test failing.)
- [x] Every automated acceptance criterion met; every docs name spot-checked; every browser look done or flagged.
- [ ] The spec's success criteria (§5.5) read one by one against Results. (Not read one by one at Gate L: his word
      passed the gate's criteria whole. Left for him to say whether he wants the line-by-line read.)
- [x] Roadmap 103 archived.

## Results

Filled in as the gates are passed: "Gate T", "Gate T decisions", "Gate S, singers", "Gate S, room", "Gate S,
harmony", "Gate S, counter", "Gate L", and the cost pairs from Tasks 23, 46, 57, 64 and 69.

### Phase 1, as built (2026-12-12)

Seven commits on `feature/singer-tune`, one a task, each RED first: 58 tests in `tuneMaker.test.ts`, 46 in
`tuneTables.test.ts`; 53 hand-run mutants, all killed (two only after a fixture was tightened, named in their
commits). Checkpoint A: types clean; lint 0 errors (the four warnings are `gemShape.tsx`'s, on `main` too); the full
suite 391 files, 16,421 passed, 1 skipped, 0 failed (284 s). `tuneMaker.ts` imports `alea`, `chordWalk.ts`
(`concrete`, `pick`), `harmonySystem.ts` (`chordTones`, `pitchClass`), the constants, `chordRoles.ts`,
`tuneTables.ts` and the `Written` type: no song, voicing, robot, store or clock.

Where the build went past the plan's words (each Claude's, each in its commit and its doc comment):

- **Task 1.** `TUNE_START_ODDS` is `[0.5, 0.35, 0.15]` (third, fifth, root) and each row of `TUNE_MOVE_ODDS` is
  laid end to end in the order one down, the same, one up, two down, two up; `TUNE_WINDOW` is `{ under, over }`.
- **Task 2.** A height is semitones over C of the tune's octave 0. The rung helpers are `stepRungs`,
  `nearestCore` and `rungsBetween`; from a note off the ladder a rung is the next ladder note that way.
  `tuneCells` returns `{ family, A, B }`.
- **Task 3.** After a move of two rungs the next is one back with no draw, **in a repeated figure too**: the sweep
  case found 6 of 600 seeds where a copied two the window had turned was followed by the copy, not one back. A move
  (or a repeated figure's start) that would sound a rung a third time running goes one rung up; a move of none from
  outside the window walks back in. The half close takes its dropped notes' draws all the same.
- **Task 4.** `landingsOf(written, before, first = before)`: a third argument, the idea's first note, so the
  landings can be kept inside the window (where the nearest octave is outside it, the next nearest). The air's tie
  goes to the lower.
- **Task 5.** With no body (a progression of one chord, only a pin makes one) `writeIdea` draws the first note
  itself and the idea is its landings. Flat ideas kept over 500 seeds: 0 on each of four, five, six and two chords.
- **Task 6.** `ideaBody` and `writeIdea` take a fifth argument, `climbs` (B's). An idea's peak counts its landings;
  the note moved to the high point is B's highest body note, the first on a tie. B was moved in 24 of 500 seeds.
- **Task 7.** As planned: five passes or more end on a capital (Open Question 27).

### Phase 2, as built (2026-12-12)

Six commits on `feature/singer-tune` (de230f4e to 86e19b85), one a task, each RED first: `tuneMaker.test.ts` now 98
tests, `songSingers.test.ts` (new) 23; 54 hand-run mutants, all killed (two survived a first run and were killed by a case
added for each, named in their commits). Checkpoint B: types clean; lint 0 errors (the four warnings are `gemShape.tsx`'s and
`Scenery.tsx`'s, on `main` too); the full suite 392 files, 16,484 passed, 1 skipped, 0 failed (297 s).
`songSingers.ts` imports `songMap.ts` (`placeName`) and `tuneMaker.ts`, nothing from `songForm.ts`.

Where the build went past the plan's words (each Claude's, each in its commit and its doc comment):

- **Task 8.** `ideaOnChords` returns `ReadNote`s (chord, slot and slots on paper, `noteIndex`, `octave`, `between`)
  and takes a `TuneSection` (`Pick<SongSection, 'written' | 'chords'>`). A between note's tie on the middle goes to
  the one nearer the note after, then the first slot.
- **Task 9.** `tuneBar`'s `singer` came with Task 10, its first reader. Ids are `tune:<letter>:<chord>:<bar>:<k>`;
  the `length` placeholder is the longest note name not over the event's `sixteenths`.
- **Task 10. Found: the spec's "every seeded range holds it" does not hold.** The window of A and B together spans
  four octave numbers in 359 of 2,000 tunes (18%), past a seeded range's three; the notes themselves span four in 57
  (2.9%). The window rule stands wherever a shift holds it; where none does, "the nearest octave" is the shift that
  leaves the fewest of the tune's notes on paper outside the range, then A's first note nearest 4, so the tune moves
  as one and folds an octave in only where its notes cannot fit. With no singer `tuneBar` reads the tune's own
  octaves (the sweep can read it so).
- **Task 11.** `tuneChanges(tune, letter, written)`: a third argument, since a busy place is a leap and a `Tune` does
  not carry its chords. A note that gives its last two slots to a between place is struck as what is left (its
  length for the order counts those places in), so a note of 4 with a place is not struck. A skipped busy change
  does not count: the next that fits lands at its position. `TuneSinger.position` and `floor` are optional (0 and
  1). The 200-seed sweep at every position has its own 60 s timeout (4.4 s alone).
- **Task 12.** `sectionTune` returns `{ type, tune, form }`. An intro or outro variant whose chords are not as many
  as its tune's sings nothing (only a pin makes one). Two of the spec's four mutants have no behavioural twin here:
  the tune written from built chords (`writeTune` takes a `Written`; Task 13's colours case reads it as heard) and
  the draws taken from the walk's stream (a stream is made from its name at each use).
- **Task 13.** As planned; `singer` is optional, as on `tuneBar`. The 121-world grid case reads each letter's first
  pass at each hold (a later pass of a letter plays the same bars) and has its own 120 s timeout (3.4 s alone).

### Phase 3, as built (2026-12-12)

Five commits on `feature/singer-tune` (bd89c166 to 64a2b188), one a task, Tasks 14 to 17 RED first, Task 18 a run:
`tuneSweep.test.ts` (new) 62 tests; 72 hand-run mutants, all killed (12, 22, 18 and 20 a task; the survivors of a
first run were killed by a case added for each, named in their commits). Checkpoint C: types clean; lint 0 errors
(the four warnings on `main` too); the full suite 393 files, 16,546 passed, 1 skipped, 0 failed (294 s), and one
unhandled error, backlog 66's `Timeout calling "onTaskUpdate"`, a worker timeout, not a test. `tuneSweep.ts` imports
`harmonySystem.ts`, `songForm.ts`, `songSingers.ts`, `tuneMaker.ts`, the constants, `tuneTables.ts` and types;
`tuneSweepReport.ts` imports `tuneSweep.ts`, `chordWalk.ts` (`labelOf`) and `tuneTables.ts`. Neither, nor any engine
module they import, reads a store, a clock, Tone or GSAP.

**Found: the grid fails 172 checks, all in B** (Task 15; the 53 tunes are listed in 45f17fed). Over the 121 grid
worlds' openers and setlists, 85 `step` and 87 `window`. 171 come from spec §1.4's "B holds the high point": in 54 of
1,219 tunes B's highest body note was moved up, which can leap past two rungs, and where that note is B's first it
carries B's window with it; 52 of the 54 fail. The last is 40:0's opener chorus, where rule 6 (the window) turns the
one-back after a move of −2. The generator is left as built; the grid case pins the counts. Put to Gate T. `slot`,
`bars` and `between` fail nowhere in the grid at a hold of 1, 2 or 4.

Where the build went past the plan's words (each Claude's, each in its commit and its doc comment):

- **Task 14.** The rows shift every height so A's first note sits in octave 4. An idea's positions show its home
  landing; its lowest, highest and span count the air landing too. A note its chord does not spell takes the plain
  name on the key's side (`PLAIN_SHARPS`, `PLAIN_FLATS`). A between note carries the note the type's first section
  fills it with, and (since Task 17) that note's height.
- **Task 15.** `TUNE_CHECKS` lists all eleven in spec §1.14's order (`slot` first); `TuneFault` carries its check,
  world, song, type, idea, chord or section, and a line of detail. `step` takes an idea's first note, and A's notes
  on slot 0 of chords 1 to the first phrase's last but one (each a figure starting again), as starts, not moves;
  it skips between notes; landings are not moves. `peak` counts the landings, and a tie fails. `landing` reads the
  tune's forms and every section's form. `alike` names the later tune. One twin cannot help failing a second check:
  the window's, whose note a semitone over the edge is no core tone of its chord, fails `core` too.
- **Task 16.** A section's read is memoised by letter, chord and bar inside the chord, so a later pass reads the
  same bars. Under `slot`, an event that carries no written note, and one whose height is not the written height,
  fail too. `bars` reads an event from step 1 to 16.
- **Task 17.** The report counts chords and sections from 0. On the contour an unheard between note shows the note
  before it sounding on, and a held position sounds. The tallies' counts print the most first, then by name.
- **Task 18.** The links are on the page too, above the sweep, under "Gate T's links". The harness runs once in each
  of the suite's two projects (node, jsdom), as any file named on the sketch config does, so the page is written
  twice, the same.

### Phase 4, as built (2026-12-12)

**Task 19.** One commit (5951e8c2), RED first; full suite 393 files, 16,552 passed, 1 skipped, 0 failed: `debugParams.test.ts` 4 tests, `songForm.test.ts` 3; 6 hand-run mutants, all
killed (`sing` read as a part the world opens on; `sing` dropped from `PLACE_PARTS`, so read as a section type; the
bounds 1 and `MAX_ROBOTS` each removed, and `<` for `<=`; no fault). Where the build went past the plan's words:
the number is read by `pinnedSinger(pin)` in `songPin.ts` (a sixth file, beside `pinnedSong` and `pinnedSection`),
which `pinFaults` and Task 20 read; `''` is named as a fault too, as `song:` is (the parser never keeps one). The
fault's bound is written from `MAX_ROBOTS`, not as `12`.

**Task 20.** One commit, RED first (`sungBarsOn` not a function); `songSingers.test.ts` 10 new tests; full suite 393
files, 16,562 passed, 1 skipped, 0 failed, plus backlog 66's `onTaskUpdate` worker timeout (exit 1, no test failed).
Hand-run mutants: the sung bar on every bar of the section, out or not (killed, 2 tests); the roster read from 0, not
1 (killed, 5); a fixed range for the robot's own (killed, 4). The floor dropped for 1 survives and is equivalent here:
at position 0 `developed` breaks before the floor is read, so the floor is first heard from Task 40. Names the plan
left open: `world` is `SungWorld` (`{ worldKey, place, song }`), a roster robot is `SungRobot` (`{ id, range, floor }`),
`laid` is read as `Pick<LaidSection, 'index' | 'start' | 'hold' | 'groups'>`, and the answer is a
`Map<string, MelodyEvent[]>` (the engine's `MeasureRead` holds its seats and parts as maps). The robot is
`roster[pinnedSinger(pin) - 1]`; its section's tune is `sectionTune` on `laid.index`, so a gap (one past the last
section) sings nothing.

**Task 21.** One commit, RED first (`sungBarOf` not a function, 13 failed); `melodyRegistry.test.ts` 13 new tests (56
in all). Full suite 393 files, 16,574 passed, 1 skipped, and 1 failed, run twice: `tuneMaker.test.ts`'s Task 9 sweep
("at a hold of 1, 2 and 4, over 200 seeds") ran past Vitest's 5 s default under the full run's load (5.03 s; 1.9 s
alone, where it passes), beside backlog 66's `onTaskUpdate` timeout. It does not read the registry, and unlike the grid
cases it has no timeout of its own: put to him, not changed here. Seven hand-run mutants, all killed: a rest falling
through to its own melody (5 tests), the chair following the lead's home melody (3), a Click Track robot playing its
sung bar (2), the seat's bar before the sung bar (1), the sung bar's key left out of the chair's kept key (1), an empty
sung bar read as none (2), a sung entry accented (1). Names the plan left open: `SungBar` is `{ byStep, events, key }`;
`key` names the bar's events (two sung bars of one key hold the same events), and a chair's moved bar is kept under it,
so Task 22 must give each different bar its own key. A private `sungOn(registered, sung)` gives the bar or null, so
`entriesForStep` reads `sungOn ?? seatedBar ?? barOnMeasure` as the spec writes it, and `seatedBar` reads its lead's bar
as `sungOn ?? barOnMeasure`. `sung` follows `tones`, so a caller with sung bars and no chord mark passes `undefined`
for `tones`. Past the plan's words: a Click Track lead with a sung bar plays the click, and its chairs move the click, as
they do today (tested); a robot with a sung bar that the store does not hold plays the sung bar (as built, not tested).

**Task 22.** One commit, RED first (4 of 5 new tests failed: the robot played its own melody, and `sungBarsOn` was
never called); `AudioEngine.test.ts` 5 new tests, in "a sung bar under the pin". Full suite 16,580 passed, 1 skipped,
0 failed, exit 1 with no failed test (backlog 66's worker timeout; Task 21's slow Task 9 sweep passed this run).
Four hand-run mutants, all killed: a sung note pitched from the section's first chord (2 tests); one key for every sung
bar (1: the chair's test, whose two bars share a chord); the sung bars worked out each step, not kept on the measure's
read (1); a fixed range for the robot's own (3). The floor left out is equivalent at position 0, as Task 20 found, and
was not run. Names the plan left open: a private `sungOnMeasure(measure, at, place, world)` builds `MeasureRead.sung`
(`NO_SUNG` with no song); the song is `songOf(worldKey, songIndex, getSongPin(), currentSongBands())`, as `chordAt`
reads it. A sung bar's key is its events as JSON, so two different bars never share one and the same bar sung again
keeps the chair's moved bar. With no pin the read still calls `songOf` (a memo hit) and `developmentOptionsOf` for
each robot once a measure; Task 23 times it. Past the plan's words: a chair of the singer's company follows the
measure's sung bar (tested).

**Task 23.** One commit (7574c1e8), a run (no test: a measurement). `tunes.harness.ts` gains a "the cost" describe of three
cases after the sweep, each case printing a table; numbers under "Gate T", "The cost". Gate T's pick is worked out by a
`gateTChorus` the links now share, so the cost pins the robot the links sing. Where the build went past the plan's
words: "with its memo emptied" is done without touching `songSingers.ts`: each round's 121 worlds are the grid's moved
off it along x (100,000 a round), so no memo (`songOf`'s, the setlist's, `songTunes`') has seen them, and `songOf`'s
cold figure for today is taken on the same worlds. The measure's read is timed as the engine's private
`sungOnMeasure` works it (`songOf`, the roster's floors, `sungBarsOn`, `sungBarOf`), copied into the harness, under the
pin and with none (what Task 22 added to every measure), with `sungBarsOn` alone beside it. The step is timed on the
opener's bars the pinned robot sings, with the measure's real parts, seats and chord.

**Task 24.** A look, no repository change (the record is here, under "Gate T", "The look"; its commit is empty and
says so). Headless Chrome on the dev server (`npx vite --port 5199`), driven by a scratchpad CDP probe on
`scripts/perf/cdp-lib.mjs`'s `withChrome`: before the Power click it imports the page's own modules and listens with
`onRobotNote` to every robot of the roster, and reads each note's step as `positionAt(at − MIN_LEAD)` (a note's time
is its step's plus `MIN_LEAD` and its Humanize roll: read at `at` alone, every note lands a sixteenth late), with its
section from `sectionOn` and its chord from `chordAt`. The tempo is moved with `useAudioStore.getState().setBPM`,
the call the Fleet screen's slider makes. `main` was run from a scratchpad worktree at 4525e011 on a second port. No
link needed fixing; the harness is untouched.

**Task 26.** Docs only, a read (no test). On `feature/singer-tune`, one commit: `docs/MELODY_SYSTEM.md` gains "The
tune (roadmap 103)" (the grid, an idea, the forms, which tune a section sings, read on chords, in bars and in an
octave, developed, under the switch; "nobody is cast to sing yet"), its constants line and its tests;
`docs/HARMONY_SYSTEM.md` gains "A tune's note and its slot"; `docs/SONG_SYSTEM.md` gains the files, the words, the tunes
worked out (and their memo) beside the song, the pin's `sing` part and its fault, the tune sweep and its numbers, and
the tests. Every name checked against the code, every number against the constants and Results; every link and anchor
the task added resolves (a scratchpad checker), and `npm run lint` is 0 errors. Where the build went past the plan's
words: **roadmap 103's entry and plan.md's Stage 6 line are not on this branch** (they were written on
`docs/singer-intent`, eb52aa84, and the two branches would conflict over them), so they are brought to "spec and plan
written, `tune` built, Gate T next" in a second commit on `docs/singer-intent`. The spec, untracked, gains a Status
line, two inline pointers and §8, "As built", in the working tree (not committed: it is untracked on both branches).
Found and left alone: three links broken on `main` too (`MELODY_SYSTEM.md`'s `specs/PITCH_REPEAT.md`, and
`SONG_SYSTEM.md`'s two `AUDIO_SYSTEM.md#the-songs-share-the-master-fade-roadmap-101`).

**The singer's ring** (not a planned task; Crawford's ask before Gate T, 2026-12-12, "we don't need to remove it right
away"). One commit (c3c8bd21), RED first: with `?debug` and `sing:<n>`, the roster's robot `n` wears a red ring in the
world (`Robot.tsx`, `.robot__singer-ring` in `OceanScene.css`), beside the body in `.robot__row`, clearing the canvas
at the robot's own body scale, taking no clicks. It writes nothing to the body, so the Visual Mapping guardrail's three
overlays stand; a shipped singer marker would be a fourth, his to rule for a later slice. `Robot.test.tsx` 8 new cases;
3 hand-run mutants killed; seen headless on Vessport Null's link. Recorded in `SONG_SYSTEM.md` beside `sing:<n>`.

**The singer's room** (not a planned task; Crawford, 2026-12-12: "the tune singing robots don't stand out enough,
particularly on faster themes like shatter"; asked who drops, "companies should come down as a whole, as should
freelancers who aren't singing the main tune"; asked how much, −3 dB). One commit (35a8166a), RED first: under
`sing:<n>` every robot but the roster's robot `n` has its bus gain times `SINGER_ROOM_DIP_GAIN` (`SINGER_ROOM_DIP_DB`,
−3 dB, `headroom.ts`) in `busGainTarget` (`singerRoomOf`), for the whole session: the pin is read at boot and the
roster is fixed, so it never steps. It multiplies with Highlight's dip, the floor's lift, the group level and the song's
share. A stand-in for the `room` slice's singer lift (spec §1.16: 3 dB over the loudest other robot out), which
replaces it; whether the slice keeps a dip of the band too, beside the room rule's "by notes, not volume", is his.
`AudioEngine.floor.test.ts` 6 new cases; 2 hand-run mutants killed. Recorded in `AUDIO_SYSTEM.md` beside Highlight's
dip and in `SONG_SYSTEM.md`. Not heard by Claude.

**The review's follow-ups** (Claude's five-axis review of Tasks 1-26, the ring and the room, 2026-12-12; Crawford:
"act on the required item and the Consider items"). Four commits:
- 704411b2: the Task 9 and Task 10 sweeps get 30 s timeouts.
- 2b249934: a case for the landing in the air's tie, which goes to the lower note (on `… bVI`, the only role whose
  colour and fifth sit an even distance apart). It kills the one mutant of 18 that had lived.
- 12dada5d: the read and in-bars half of `tuneMaker.ts` moves whole to `src/engine/tuneBars.ts` (`ideaOnChords`,
  `tuneBar`, `tuneChanges`, `TuneSection`, `ReadNote`, `TuneAt`, `TuneSinger`), leaving 539 + 380 lines, ahead of
  slice 5's counter-melody. Its tests stay in `tuneMaker.test.ts`.
- efd82879: the sweep reads the engine's helpers instead of its copies (`coresOf`, `paperOf`, `pcOfHeight`,
  `TUNE_TYPES`, `plainName`), and works out the A-first shift once. `npm run sketch:tunes` is unchanged but for its
  timings.

Task 53 now names the room's dip coming out. The review's nits (`sungOnMeasure` before its pin check,
`formatTuneSweep`'s two `tuneChecks`) and its two FYIs (a busy strike of a 6-slot note on slot 3; B's high point
moved after its landing was placed) are not acted on.

**Checkpoint D's run** (2026-12-12, on 35a8166a): `npm run build:types` clean; `npm run lint` 0 errors (the four
warnings on `main` too); `npm run build` clean (Vite's chunk-size warning only); the full suite 393 files, 16,594
passed, 1 skipped, **1 failed** (331 s): `tuneMaker.test.ts`'s Task 9 sweep ("at a hold of 1, 2 and 4, over 200
seeds") past Vitest's 5 s default under the full run's load, as at Task 21, with no timeout of its own; plus backlog
66's `onTaskUpdate` worker timeout, twice. Every other test passed. His ruling: give the sweep 30 s of its own
(`}, 30_000);`, uncommitted). The rerun (289 s): 393 files, **16,595 passed**, 1 skipped, 0 failed; backlog 66's
`onTaskUpdate` worker timeout once (an unhandled worker error, not a test, so the run exits 1). The box is ticked.

### Gate T

**The sweep** (`npm run sketch:tunes`, 2026-12-12, 64a2b188; 3.4 s): 103 worlds (the three presets and the first
100 of the grid), 458 songs, 1,035 tunes, 2,070 ideas; 152 checks failed (window 79, step 73), all B's high point,
as above.

- Families: sentence 255, answer 251, middle 256, halves 273.
- Forms by passes: 1: B 133, A 131; 2: aA 589, aB 321; 3: aAB 208, aaB 200, aaA 189, abA 170; 4: aAbA 69, aAbB
  65, aAaA 63, aabB 52, aBaB 9; 6: abAabA 9, aaBaaB 7, aABaAB 6, aaAaaA 3; 8: aabBaabB 3, aAaAaAaA 2, aAbBaAbB 1.
- Cells for A: dotted-long 121, turn 117, lilt 114, dotted 102, push 101, skip 101, long-short-short 98,
  short-short-long 98, walk 98, run-up 85. Cells for B: long-short-short 125, dotted 120, walk 110,
  short-short-long 105, turn 102, push 100, skip 100, run-up 95, lilt 92, dotted-long 86.
- Spans in semitones: 5: 13, 6: 5, 7: 79, 8: 47, 9: 79, 10: 204, 11: 78, 12: 621, 13: 92, 14: 265, 15: 169, 16:
  61, 17: 231, 18: 15, 19: 111.
- Notes a chord: 1: 2,070, 2: 163, 3: 1,595, 4: 2,996, 5: 2,003, 6: 974, 7: 311.
- Between notes: 4,387 marked in the ideas; by section, 7,353 of 11,714 marked filled (62.8 %).
- Flat ideas kept: 0.

**The links** (Task 18; the opener laid on the sim's roster at 100 BPM; Task 24 checks each in the browser):

- **Kryndara 12:68.** The first chorus is section 3, measure 20 (the sweep's page lists it as its section 2,
  counted from 0: they agree). Its group in front, one company (`company-1-b7y1nhvd`): 1 (lead), 2, 4, 12, each at
  attack 1.151 s, register 4 to 6. No lead is at or under 0.375 s, so the pick falls back to the shortest attack,
  robot 1. `http://localhost:5173/trace-atlas/?seed=kr1nd4ra&x=12&y=68&debug&pin=section:3,sing:1`
- **Vessport Null -84:131.** Section 2, measure 24. Its group in front (`company-0-ngetgast`): 2 (lead), 5, 8, 9,
  each at attack 0.050 s, register 4 to 6. Pick: robot 2.
  `http://localhost:5173/trace-atlas/?seed=qb9mezm3&x=-84&y=131&debug&pin=section:2,sing:2`
- **Halcyon Drift 143:-57.** Section 3, measure 16. Its group in front (`company-1-qbmcj0mk`): 3 (lead), 8, 10,
  each at attack 0.490 s, register 3 to 5. No lead is at or under 0.375 s; pick: robot 3.
  `http://localhost:5173/trace-atlas/?seed=h4lcy0n&x=143&y=-57&debug&pin=section:3,sing:3`

**Found: two of the three picks are slow voices.** Each group in front is one company, and a member takes its
founder's voice, so the list never holds a second attack to fall back to: Kryndara's 1.151 s and Halcyon Drift's
0.490 s are over the 0.375 s the risk table names (Risks: "a slow attack swallows the tune"). The pick rule
(decision 20) is his to keep or change; another robot of the roster, outside the group in front, is his to name.

**The cost** (Task 23; `npm run sketch:tunes`, 2026-12-12, on c585db03 with Task 23's harness; 10.7 s in all). The
harness runs once in each project, so each figure is two runs in one session, node's first, then jsdom's. Mean; median;
p99; most. No bar is set (A30).

| | node | jsdom |
|---|---|---|
| Today: `songOf`, a world's opener and setlist, cold (605 worlds) | 1.36; 1.30; 2.91; 3.37 ms | 1.39; 1.31; 3.17; 3.58 ms |
| `songTunes`, a song's three tunes, cold (2,738 songs) | 350.0; 315.6; 1,537.1; 2,726.5 µs | 354.0; 317.1; 1,549.1; 8,469.1 µs |
| `songTunes`, a world's songs' tunes (605 worlds) | 1.58; 1.48; 3.43; 5.08 ms | 1.60; 1.47; 3.55; 11.80 ms |
| The measure's sung bars under `sing:1`, every measure of Kryndara's opener (4,480) | 18.3; 21.5; 69.6; 707.5 µs | 16.8; 20.4; 59.4; 469.3 µs |
| The same, the 56 measures robot 1 sings (2,240) | 31.5; 25.7; 85.5; 707.5 µs | 29.1; 25.8; 69.4; 469.3 µs |
| `sungBarsOn` alone, those measures (2,240) | 26.0; 21.2; 63.5; 558.5 µs | 24.2; 21.2; 56.2; 625.0 µs |
| The measure's sung bars with no pin, every measure (4,480): what Task 22 added to every read | 3.8; 3.1; 9.9; 910.7 µs | 3.2; 2.9; 8.2; 63.0 µs |
| Today: `entriesForStep` a step, twelve robots, without the sung bars (17,920) | 13.5; 12.9; 39.6; 680.2 µs | 14.1; 12.9; 42.0; 621.5 µs |
| `entriesForStep` a step with the sung bars (17,920) | 11.1; 10.3; 34.0; 619.5 µs | 11.5; 10.3; 34.7; 662.0 µs |

- **The tunes.** Writing a song's three tunes costs about what building its songs does: 1.6 ms a world against
  `songOf`'s 1.4 ms in the same run (116 %). This session's `songOf` is under the 2.1 ms the docs give (Task 38's run,
  another session), so the pair is read against itself. It is once a song (the memo), not a step: the first measure a
  song's section sings writes it, on the main thread, inside the measure's read. The longest song was 8.5 ms in the
  jsdom run (2.7 ms in node's), under Tone's 100 ms lookahead.
- **The measure.** A measure the pinned robot sings costs about 30 µs (most of it `sungBarsOn`: the section's tune
  and the bar); a measure with no pin about 3 µs (the song from the memo and twelve floors). Once a measure.
- **The step.** With the sung bars a step is 2.4 µs (node) and 2.6 µs (jsdom) *faster* than without, inside the run's
  own noise (the read without, round to round: 3.0 and 5.1 µs): the singer and its company's three chairs read the
  sung bar by step instead of working out their own or their seat's bar. Not over the noise: nothing to put to him.
  Today's step here (13.5 µs) is under the docs' 19 µs, which was taken on a rating that moves every bar
  (`howBusy.harness.ts`); this run reads the opener's own parts.

**The look** (Task 24; 2026-12-12, on 7574c1e8, headless Chrome with `?debug`, audio muted; how it was read is under
"Phase 4, as built"). The world's own tempo, not the links' 100 BPM, lays each section: Kryndara 89 BPM (a hold of
2), Vessport Null 76 (a hold of 1), Halcyon Drift 94 (a hold of 2).

- **Each link opens on its chorus and the picked robot sings the sweep's page, letter for letter.** Read in its
  section's slots, the robot's notes over the first pass are the page's A line, between notes as the page fills them,
  landing in the air (lower-case `a`) where the page names the air note:
  - **Kryndara**, robot 1, section 2 counted from 0 (the chorus, 24 bars): F#4 A4 F#4 · A4 D5 E5 | G4 C5 G4 · C5 D5 |
    F#5 E5 F#5 · E5 A4 D5 | D5 (the air). The whole chorus was heard: the second pass lands home on C5 and the B pass
    is the page's B, the filled [B5] sounding. Octaves as the page's (register 4 to 6).
  - **Vessport Null**, robot 2, section 1 (the chorus, 12 bars at a hold of 1): the six chords of A with [G4] and
    [F#4] filled, landing in the air on B4; the B pass with [B4] filled and the other [] silent, landing home on E5.
    The three filled between notes are the page's three.
  - **Halcyon Drift**, robot 3, section 2 (the chorus, 36 bars): the six chords of A with [Bb3], [A3] and [C4]
    filled, landing in the air on C5; the second pass lands home on F4. B was heard to its third chord (G4 G4 D5 Bb4 |
    Bb4 Eb5 G5 F5 | G5 Eb5 G5 Eb5), as the page; its last three chords fell after the 75 s run.
  - Every pinned robot was out and sounding; every section was the chorus. No link needed fixing.
- **The drag, on Kryndara** (one run, 200 s). The first chorus is laid when the world loads, at 89 BPM (a hold of 2,
  24 bars): a tempo set before the Power click does not move it. So: 79 BPM ten seconds in, 80 once the second
  chorus is laid.
  - At 79 the next sections were laid at a hold of 1 (chorusOutro 2 bars, verse 15, the second chorus 12). The second
    chorus sings the first chorus's three passes on the same slots, note for note, in half the bars.
  - At 80 the next section laid, the outro (which sings the chorus's B), holds a chord two bars (8 bars) and sings B on
    the same slots: D5 · D5 E5 A5 · F#5 | E5 · E5 G5 G5 | A5 · D6 D6 F#5 · A5 | D6. Two differences, both the outro's own,
    as the sweep has them: its third chord leaves [B5] silent (the page: "outro · sings the chorus: B · between notes 2
    marked, 0 filled"), and its last chord is Bm7, not C, so B lands on D6, not C6 (the sweep's `slot` check reads
    every section's events against the written notes and fails nowhere at a hold of 1, 2 or 4).
- **No pin plays as `main`.** Each preset with no pin, 60 s on this branch and 60 s on `main`: every robot's notes,
  measure, step and pitch, are the same over every measure both runs heard whole (Kryndara measures 0 to 20, 1,033
  notes; Vessport Null 0 to 17, 1,446; Halcyon Drift 0 to 22, 555). The sections laid are the same, at the same
  measures.
- **No console error** on this branch in any run. The one warning is Tone's "Events scheduled inside of scheduled
  callbacks should use the passed in scheduling time", once a power-on, on `main` too (seen since 2026-11-12). The
  `main` runs also logged ten 403s each: its worktree's `node_modules` is a junction outside Vite's root, so files
  served from it were refused there; not the app's.

Not looked at, for him by name:

- **The ear.** Nothing was heard (headless, muted). Whether the three choruses sound like tunes, and whether
  Kryndara's 1.151 s and Halcyon Drift's 0.490 s attacks swallow them, is Gate T's hearing.
- **The picture.** No screenshot; the note cloud and the robots on screen were not looked at. The `?debug` overlay's
  rows were read (song, section, bar, hold, chord).
- **A drag of the slider by pointer.** The tempo was set through the store call the slider makes, not by dragging it.
- **Halcyon Drift's B pass past its third chord**, and every pass of every chorus after the first on Vessport Null
  and Halcyon Drift.
- **Measures in the links' lines.** The links name their chorus's measure at 100 BPM (Vessport Null: 24). At its own
  76 BPM, a hold of 1, Vessport Null's chorus starts on measure 12 with no pin. The pin opens on the section whatever
  the tempo, so the links work; the measure on the page is the sim's, not the world's.

**The sheet** (Task 25; 2026-12-12). `docs/reference/TUNE_SHEET.md`, a read (no test): the cells, forms and twelve
numbers checked row by row against `tuneTables.ts` and `constants/index.ts`; its example is Kryndara's opener chorus
from a sweep rerun on 8f297a3a (the tallies the same as above). Where it goes past the plan's words: the nine rules
are written as built (the departures in "Phase 1, as built"); the edges table is `sectionTune`'s (an intro sings the
`answer` family's form for its passes); "today's run fails 152 checks, all in B" is on the sheet so the read starts
from it; the intent and roadmap 103's entry are named, not linked, since neither is on this branch.

### Gate T decisions

Task 27's record, filled as he rules. Before the hearing, 2026-12-13:

- **The slow picks: no change now.** He asked to cap the singer's attack on load "so they can play the whole
  melody"; told it is §1.9's guardrail (Phase 5, slice 2), he said to tackle it when the plan has it. Kryndara's
  1.151 s and Halcyon Drift's 0.490 s stay for the hearing: a swallowed note there is the attack, not the tune.
- **The octave window, a rule: "limit the melody to a range of 2 octaves, and it should only be between octaves 3 and
  6."** Asked, he read "2 octaves" as 24 semitones from the tune's lowest note to its highest (not two octave
  numbers), and "3 to 6" as always, whatever the robot's own range (not the range cut to 3 to 6).
  - **b10a99a6, the span.** `TUNE_SPAN_MAX = 24` (`constants/index.ts`): the tune's window runs from
    `TUNE_WINDOW.under` under A's first note, 24 wide; B's window (ideaBody, landingsOf) is cut to it through
    `writeIdea`'s new `cap`, and `relanded` cuts B's landings the same way. RED first (`tuneMaker.test.ts`, Task 6:
    over 500 seeds every note in the tune's window; it failed with tunes up to 31 semitones wide). Re-pinned and
    named: Task 6's two tests and Task 12's that rebuild B take the cap; `tuneSweep.test.ts`'s grid, step B 85 to 88
    (two more tunes have B drawn under A and its high note moved; 40:0's one fault gone), window B 87. The sweep: 155
    checks fail (window 79, step 76), was 152; ideas of 19 semitones 111 to 32. Mutants: B's body, landings and
    relanded uncut killed; the window a semitone wider survives (no note of 20,000 streams falls on the 25th).
  - **bb1f9285, the octaves.** `TUNE_OCTAVES = [3, 6]`: `sungBarsOn` hands `tuneBarOn` it as the singer's range,
    and `SungRobot` loses `range` (nothing read it; the engine, its test and the tunes harness stop handing it in).
    RED first (`songSingers.test.ts`, Task 20's "the bar is in the robot own octave range" turned round: robot 4 and
    robot 1 sing every bar of the chorus alike, in 3 to 6). A Task 10 sweep pins that a two-octave tune always fits:
    over 200 tunes, sung in 3 to 6, every pass is the same as in a range that holds anything, A's first note in
    octave 4. Mutants on `sungBarsOn`'s range: 4 to 7 killed; 3 to 5 survives (Task 20's chorus never reaches octave
    6); 2 to 6 is equivalent.
  - The sheet, MELODY_SYSTEM, SONG_SYSTEM and the spec (§1.4 rule 6, §1.6, §7.3, §8) say so.
  - **Left for later slices, his to rule there:** §1.9's "never bass" register rule was for a singer's range to
    hold its tune and buys the tune nothing now (Tasks 28, 29 and 31 narrow the register); §1.6's two singers an
    octave apart are gone, so the `harmony` slice's duet reads both singers in the same octaves.
- **Gate T closed** (2026-12-13, after the octave window was built and he was told of the 175 grid faults and the
  155 in the sweep): "ok i think we can call this gate done then". So B's high point stays as built: he struck
  nothing about it. On the rebuilt commits `npm run build:types`, `npm run lint` (0 errors, the 4 warnings), `npm
  run build` are clean; the full suite is 393 files, 16,598 passed, 1 skipped, 0 failed, with two of backlog 66's
  `onTaskUpdate` worker timeouts (exit 1 from those alone).
- **The room's band dip: kept** (2026-12-13, "keep the dip"). Task 53 now keeps `SINGER_ROOM_DIP_DB`, read from the
  laid section's singer, in place of removing it.
- **Still his:** the review's nits and FYIs, then his PR and the merge before slice 2 branches.

### Gate S, singers

**The runs** (Task 46; 2026-12-15, on 16a0eb87, `feature/singer-cast`). Each is `npm run sketch:*` on the branch, and
where a "main" figure is named it is the same command run in a worktree of `main` (700673c6, slice 1 merged, no
singer laid) in the same session, one at a time, so the pairs are read against each other. Each harness runs in node
and in jsdom; they agreed, and the figures below are node's unless a jsdom one is named.

**The sweep** (`npm run sketch:tunes`; 3.6 s). 103 worlds, 458 songs, 1,035 tunes, 2,070 ideas. Checks failed: 155
(window 79, step 76), the same on `main`: the singers change no tune. The casting, drawn beside its odds:

| | drawn | share | odds |
|---|---|---|---|
| one singer | 135 | 29.5 % | 25 % |
| two | 162 | 35.4 % | 40 % |
| three | 161 | 35.2 % | 35 % |

As sung: one 135, two 212, three 111, nobody 0 (the sweep's own line; "as sung" is not the draw's, and the 212 against
the 162 drawn is not explained here). The added parts drawn: none 150 (32.8 %, odds 35 %), harmony
202 (44.1 %, 40 %), counter 106 (23.1 %, 25 %). Every share is within five points of its odds; the 40 % cast of two
is the furthest under (4.6 points). Nothing here is put to him but the reading.

**The song run** (`npm run sketch:songs`, 28 s; `main`'s 27 s).
- **Song lengths: the same as `main`'s, every row.** The lengths table (the opener, two-verses, bridge and
  back-to-verse by tempo, the 2 to 7 minute share, the opener to its chorus) and the catalogue's roll, lengths and
  endings tables are identical to the character, at all 13 tempos. No difference to list.
- **The always-on lines.** The break: no first bar after a break is thin or empty at any of the 13 tempos (0 thin, 0
  empty of 540 each): MET. The loop sim, the door on: 0 late members and 0 turn-backs at 20, 110 and 200 BPM: MET;
  late members 0 of 548, 2,250 and 1,965 member exits (`main`: 573, 2,323 and 2,030: 3 to 4 % fewer, not
  looked into further). The break table's "Not yet Active" is 0 at every tempo, and its bars (2 to 4) and seconds
  are `main`'s. **Missed, as on `main`:** "the opener's chorus inside 70 s at every seeded tempo" reads
  MISSED on both, to the character (25 BPM 134 s, 40 and 80 and 160 BPM 84 s, 48 BPM 70 s); it is the hold's own,
  not the singers'.
- **What moved.** The cast tables count who is spelled in a section's groups, and a singer is laid beside the
  groups, so they read differently. *Robots never cast* is 162 where `main`'s is 0 (a coincidence with the sweep's 162 two-singer songs: robots in the song run's 121 worlds, not songs in the sweep's 103): `tallySongRun` reads `spelledIn`,
  the groups' ids only, so a singer is "never cast", a counting artefact of the report (read off `lifecycleSim.ts`,
  not a missed cast). The freelancers' share of bars out is 96.5 to 97.6 % (`main`'s 32 to 97 %), and the robots'
  share runs from 3.3 % (`main`'s 32 %); not looked into further, most likely a robot that sings a bridge only. The
  thinning table's "robots out by stage, median (least to most)" is 10 (4–11) → 7 (3–10) → 3 (3–7) → 4 (3–4) where
  `main`'s is 12 (4–12) → 8 (3–10) → 4 (3–7) → 3 (3–4), and the busy run's most robots out at once is 11 where it
  was 12. Whether the report should count singers is his; no code changed here.

**The busy run** (`npm run sketch:busy`, 13 s for Classic; `main`'s the same).
- **The criteria, all met, as on `main`:** the last chorus over the first in 82.5 % of songs with two choruses (70 %
  asked) and fuller in 82.5 to 82.7 %; 3 places or more hold the highest rating in each shape; the notes a bar rise
  bracket to bracket. The first three tables are identical to `main`'s.
- **The count the next slice is to bring to none: the phone's frames without the tune's singer.** At a cap of 4 the
  tune's singer waits on **74.8 %, 77.0 %, 76.5 % and 75.5 %** of bars (25, 60, 100 and 160 BPM); at a cap of 8,
  **30.8 %, 32.5 %, 32.3 % and 31.4 %**. The group in front's own waits are 0.3 % at a cap of 4 and 0.0 % at 8 (`main`:
  5.0 % and 0.0 %). So with the singer admitted by `outOn` the phone keeps a robot in front on nearly every bar and
  the tune's singer on about a quarter of bars at a cap of 4: the room slice's number.
- **The singers out:** one singer on 64.5 % of bars, two on 35.5 %, three on 0.0 % at every tempo. **Answered by
  Task 47:** 111 songs are cast three, yet no bar has three singers out, because the chorus and bridge singers' spells
  never overlap (§1.11): by design, so the third column is always 0 and the report's header says so.
- **What moved against `main`, from the singers.** Four groups out together on 3.6 % of bars (was 10.6 %), three on
  51 % (was 45 %): the singers are out of the groups. The group in front's fullness: median 30.5 (was 30.0) and at 25
  or over on 68.4 % of bars (was 66.7 %), at 100 BPM. **As first run, the busy run counted the groups' robots only**,
  so the singers (out of the groups since Task 37) were missing from "robots out" (most 11, least 1) and from the
  notes a bar (**20, 40, 63, 86, 93** at 100 BPM against `main`'s 24, 44, 67, 92, 106), and the run put "the busiest
  bars carry fewer notes" to him as a fact. **Corrected in the review of Tasks 44 to 48 (2026-12-15):** `busyRun.ts`
  counts each singer out as a robot out and for its notes on a bar (the tune's bar for the tune's singer,
  `sungBarsOn`; its own melody at the group in front's fullness for another). Rerun, Classic: robots out least 2,
  median 10, most 12 (`main`'s: 2, 9, 12); notes a bar by bracket at 100 BPM **22, 44, 70, 93, 103** against `main`'s
  24, 44, 67, 92, 106, so the top bracket is 3 under (about 3 %) and the middle three level or over; the criterion
  MET at every tempo; the phone's waits and the singers-out shares are unchanged. Nothing here about the notes is put
  to him: the band's notes are as they were, the singers' own added.
- **The cost of a step** (Kryndara 12, 68; the busy run's own harness): 20.2 µs with a rating that moves every bar and
  8.7 µs held as written; 0.027 % and 0.012 % of a 75 ms step at 200 BPM.

**The cost pair** (`npm run sketch:tunes` on each; the measure's read of the sung bars, Kryndara's opener, 4,480
measures a read; mean; median; p99). Mean, node:

| | `main` (slice 1: no singer laid) | the branch (singers laid) |
|---|---|---|
| The measure's sung bars, no pin, every measure | 3.2; 2.9; 8.2 µs | **26.4; 27.7; 72.1 µs** |
| The same under the pin, every measure | 15.8; 19.8; 49.0 µs | 27.2; 28.5; 73.5 µs |
| `sungBarsOn` alone, the measures the robot sings | 22.1 (2,240 measures); 19.1; 47.5 µs | 26.2 (3,440 measures); 23.2; 60.4 µs |
| `entriesForStep` a step with the sung bars | 11.6; 10.2; 37.4 µs | 11.9; 10.9; 33.4 µs |
| `entriesForStep` a step without | 14.1; 13.0; 41.5 µs | 14.5; 13.4; 41.1 µs |

jsdom agrees (no pin 3.1 → 25.9 µs; the step 10.4 → 11.9 µs with, 12.9 → 14.4 without). Most (a once-in-a-run
spike) ran 306 to 1,326 µs on either side and is the run's noise. Worked sums:
- **The measure's read with the singers laid is about 8 times `main`'s with none** (26 µs against 3 µs): it now
  works out the song's casting and the sung bars of up to three singers every measure, where `main` found nobody to
  read. It is once a measure (a measure is 1.2 s at 200 BPM and longer below it), so 26 µs is 0.002 % of one, and p99
  72 µs is under a tenth of a millisecond: **nothing to put to him on cost.**
- **The step is unchanged** (a step with the sung bars is 2.6 µs below the step without, as on `main`, inside the
  run's own noise of 1.6 to 2.3 µs): 0.016 % of a step.
- **The tunes' own cost** is slice 1's (`songTunes` 365 µs a song and 1.65 ms a world, 114 % of `songOf`'s 1.45 ms,
  against 116 % at Gate T): the casting did not touch it.

**Gates for the task:** no code or file but this plan changed; `main`'s worktree (a junction on `node_modules`) is
removed. The song-run and busy-run output kept in the session's scratchpad (`songs-main.txt`, `songs-branch.txt`,
`busy-main.txt`, `busy-branch.txt`, `tunes-main.txt`), not in the repo.

**The looks** (Task 47; 2026-12-15, on 00e4f500, `feature/singer-cast`). Headless Chrome on the dev server
(`npx vite --port 5201`), audio muted, driven by scratchpad probes on `scripts/perf/cdp-lib.mjs`'s `withChrome` (not in
the repo): a sampler on the page's own stores (`useLocaleStore`'s `song.section.singers`, each robot's `docking`) and
`onRobotNote` for each measure's notes, the real buttons clicked for Power, the Probes tile, the theme row and Save, the
store call for the robot picked (`selectRobot`, not the card). Kryndara (`?seed=kr1nd4ra&x=12&y=68`) plays at 89 BPM, a
hold of 2. `main` (700673c6) was run in a scratch worktree for the one comparison below, then removed.

- **A song through its casting.** `pin=cast:three` on the opener (song 0) lays **two** voices, not three: the opener has
  no bridge, and the bridge singer's spell is the bridge (§1.11). The main singer, robot 2, is out the whole song and
  sings the verse (m48 to 77). The chorus singer, robot 5, is laid for the choruses and the connector after each
  (m16 to 47, m78 on) and sings the chorus's tune from m20. Songs 1, 3 and 4 of the same pin (`song:n`) have no bridge
  either; **song 2 has one, and plays all three**: robot 2 (main, out all song, sings the verse m16 to 39), robot 5
  (chorus, m44 to 67 and m84 on) and robot 7 (bridge, m68 to 83, singing it). No bar of any run had more than two out,
  as §1.11 has it (the chorus and bridge spells do not overlap): **this answers Task 46's open question** (111 songs
  cast three, no bar with three out), by design, not a fault.
- **A second voice arrives and goes home.** Per measure, from the docking letters: the chorus singer is `undocking`
  at m15 (opener) and m43 (song 2), the bar before its chorus at m16 and m44, `active` through it, `recalled` at m38
  (opener) and m62 (song 2) (the lead before its exit, still out and heard), and `docked` at m68 (song 2; song 1's
  chorus singer lands at m84 the same way). The bridge singer is `undocking` at m67, `active` m68 to 81, `recalled`
  m82, `docked` m84 (and the chorus singer is already undocking again at m83 for the chorus at m84). The tune is
  sung from the section's first bar: robot 5 plays 1 to 4 notes a bar over m44 to 67 and robot 7 1 to 3 over m68 to
  72 (the bars read). The main singer plays its own 4 a bar under the chorus
  singer's tune (the other voices keep their own melodies, as designed), and 2 or fewer a bar over the verse after
  its first.
- **The dim, and live again.** Picked robot 5 (Solar Tide) in the opener's chorus: on Composition, Rhythm & Melody
  tab, **Note Density 95, Phrase Length 1, Pitch Repeat Chance 41, Note Variance 1, Max Intensity 14 are dimmed**; on
  Details, **Rests 7 and Accents 22 are dimmed**; Octave Min 3, Octave Max 5 and Click Track are live; the note ("This
  probe is singing the song’s tune, so its own melody is resting", `role="note"`) is above the controls. The next
  section sings nothing (m44, 4 bars): the same seven controls are live with the same values (95, 1, 41, 1, 14, 7, 22)
  and the note is gone. **The robot was recalled at m38 and still dimmed to the section's end**, as Task 42 has it (the
  laid section alone).
- **The narrowest screen, and reduced motion.** At 1280 px the note is 596 × 26 px on one line. At **320 px** (the phone
  shell's floor, `docs/intent/layout-rework.md`), opening on the chorus (`pin=cast:three,section:2`), with reduced
  motion on (`prefers-reduced-motion: reduce`) and with it off, the same seven controls dim and keep their values and
  the same readings come back when the section stops; the note wraps to two lines in 248 × 44 px, `scrollWidth` equals
  `clientWidth`, and the page does not scroll sideways (document 320 px wide). Seen in screenshots taken without
  `?debug`, which otherwise covers the note at 320 px (the HUD, a dev overlay). The dim is a state (the `disabled`
  attribute), there is no motion on it to reduce.
- **A theme change on the off screen.** The Trace Type row clicked through all 14 themes on the paused world (the real
  buttons; the roster re-derived in place), the singers (robots 2, 5 and 7, the first three with no company) read
  off their ADSR attack and held against `singerAttackCap(resolveBands(theme, {}).bpm)`: **all three are at or under
  the cap under every theme.** Singers' attacks, in s (cap): Classic 0.140 · 0.139 · 0.167 (0.375); Float 0.370 · 0.369 ·
  0.384 (0.5); Anchor 0.015 ×3 (0.375); Shatter 0.015 ×3 (0.4286); Undertow 0.261 · 0.260 · 0.274 (0.375); Trench
  0.242 · 0.240 · 0.289 (0.6667); Tidepool 0.017 ×3 (0.5); Floe 0.516 · 0.516 · 0.519 (0.5455); Thicket and Beacon as
  Classic (0.375); Wreck 0.170 · 0.169 · 0.203 (0.4615); Open Water 0.149 · 0.148 · 0.177 (0.4); Vent Field 0.020 ·
  0.020 · 0.021 (0.48); Polar Low 0.017 ×3 (0.375). **The fourth freelancer keeps the theme's own draw** (robot 9:
  Classic 1.898, Trench 1.898, Floe 1.449, Float 0.774), and so do the company members (Classic's slowest 1.151).
- **A save and a load with the same sounds.** Float picked, Save Current clicked: the payload has `theme: "float"` and
  **`robotOverrides: {}`** (nothing about the singers is saved), then Classic picked (the singers back to 0.140 · 0.139
  · 0.166), then the saved row picked: the world reads Float again, singers 0.370 · 0.369 · 0.384. Every robot's
  `audioAttributes`, octave range, rhythm and melody fields, sends and melody notes were compared field by field
  against the Float world before the save: none differs, in the same page and again after a full page reload and the
  same pick. Left out of the comparison, each read as not a sound of the save: every melody event's `id` (a fresh uuid
  at each generation) and each layer's `gain` and `detune`, which differ only against a snapshot taken after a power
  cycle (the LFOs had moved them) and read the seeded value on a cold load (not proved apart).
- **Console.** No error in any run (headless runs of 100 to 330 s on Kryndara, its songs 0 to 4, the 14 theme
  clicks and the loads). Warnings: Tone's "Events scheduled inside of scheduled callbacks…", once a power-on, as on `main`
  (seen since 2026-11-12); and **"The AudioContext is "suspended"…" on theme clicks in the paused world**: 11 of 14
  clicks on this branch against 7 of 14 on `main`, the same clicks, the count the same on two runs each. A warning on
  `main` too, and not an error; why the branch gives it on four more clicks is not looked into (more robots' fields
  move on a theme change now that three singers are narrowed, so more writes reach the suspended context: a guess).

Not looked at, for him by name:

- **The ear.** Nothing was heard (muted). Whether a second voice arriving reads as an event, whether a tune is
  swallowed on an untouched world, and whether the band reads thin without its singers is Gate S's listen.
- **The picture.** No screenshot of the world itself (the robots, the note cloud): only the Probes screen at 1280 and
  320 px. The `?debug` overlay has no line for the singers yet (the sings line is slice 3, Task 55).
- **The attack readout on the screen.** The singers' attacks were read from the store value the readout binds to
  (`audioAttributes.adsr.attack`), not off the Envelope tab's readout.
- **A pointer on the robot's card.** The robot was selected through the store (`selectRobot`) with the Probes tile
  open, as Task 24 moved the tempo through the store, not by a click on its card.
- **The dim's words.** A stand-in (Task 43); they are his.
- **A singer edited by hand, saved and loaded** (a `robotOverrides` entry for a singer), and **worlds of one freelancer
  and of none** in the browser (Task 41's tests hold them).

**Checkpoint H's gates, rerun** (2026-12-15, on e8d163cb). `npm run build:types`, `npm run lint` (0 errors, the same 4
fast-refresh warnings), `npm test` (395 files, 16,828 passed, 1 skipped; the two `onTaskUpdate` timeouts of backlog 66
as before) and `npm run build` clean. `npm run sketch:tunes` rerun: the same figures as the sweep above to the digit
(103 worlds, 458 songs, 1,035 tunes, 2,070 ideas; 155 checks failed, window 79 and step 76; castings drawn one 135,
two 162, three 161; as sung one 135, two 212, three 111, nobody 0; added parts none 150, harmony 202, counter 106).

**His listen** (Kryndara and Vessport Null, the world's own casting and `pin=cast:*` links; the default theme; his
words, 2026-12-15).
- **The band does not sound thin** without its singers.
- **No swallowed tune note** heard on an untouched world.
- **A second voice arriving is not very noticeable:** it is typically too quiet and is lost in the mix. **Slice 3's,
  not a strike on this branch** (Tasks 52 to 54: the singer's lift, `SINGER_MARGIN_DB`, the budget's ranks); the
  casting itself is as drawn.
- Not listened to: a slow-attack theme (Float, Floe); the casting's shares and the dim's note by ear.

**The singers' ring, widened at his ask during the listen** (not a planned task; 2026-12-15). `?debug` alone, with no
`sing:` pin, rings every singer the laid section has out (the main singer in every section, the chorus and bridge
singers in theirs; none in the break or a world with no freelancer), where it rang only the `sing:<n>` robot. A dev aid
in `Robot.tsx` (`.robot__singer-ring`), no change to sound or to any body. Tests in `Robot.test.tsx`;
`docs/SONG_SYSTEM.md`'s pin paragraph says it. He keeps it. The ring does not say which singer carries the tune; a
second colour for it is his to ask.

### Gate S, room

**The runs** (Task 57; 2026-12-15, on c1a0f0e2, `feature/singer-room`, Classic; scratchpad copies `busy-room.txt` and
`tunes-room.txt`, not in the repo). `npm run sketch:busy` 438 s (30 tests; the tables print twice, the harness's two
passes, to the digit), `npm run sketch:tunes` 11 s. The criteria lines MET at every tempo, as on slice 2.

**The busy run's two pairs** (25, 60, 100, 160 BPM):

| | Slice 2 (the group in front held by the song's number on every bar) | Now |
|---|---|---|
| The group in front's fullness on a sung bar (mean) | not worked out | **24.1, 23.9, 23.9, 24.0** (25473, 25473, 50946, 108509 sung bars) |
| The same on the band's bars (mean) | not worked out | 38.6, 38.2, 38.2, 38.4 (6617, 6617, 13234, 19851 bars) |
| Last chorus fuller than the first, with the room rule | 82.5 to 82.7 % | **82.5, 82.5, 82.5, 82.7 %** (of 399 songs with two choruses) |
| The same without the rule (`partsAt`) | | 82.7, 82.7, 82.5, 82.5 % |

The rule holds the group in front at 25 or under on a sung bar (24.0 mean, the 25-or-under criterion met) and leaves
the band's bars at 38. **A fall of one song, not listed, for him by name:** of 399 songs 82.5 % is 329 and 82.7 % is
330, so at 25 and 60 BPM **one song** is fuller without the rule than with it (the rule costs it the last chorus's
lead), and at 160 BPM one song goes the other way (fuller with the rule than without); at 100 BPM they are level.
Against slice 2 the share is level (82.5 to 82.7 %). The busy run tallies songs and does not name them, so the song
is not listed here; naming it is a probe the report does not make, his to ask. The last chorus over the first in
rating stays at 82.5 %.

**The phone's count** (the busy run's phone table, caps of 4 and 8, Light and Standard):

| BPM | The tune's singer waits, cap 4 (slice 2) | cap 8 (slice 2) | A robot of the group in front waits, cap 4 (slice 2) | cap 8 (slice 2) |
|---|---|---|---|---|
| 25 | **0.0 %** (74.8 %) | **0.0 %** (30.8 %) | 64.1 % (0.3 %) | 0.0 % (0.0 %) |
| 60 | **0.0 %** (77.0 %) | **0.0 %** (32.5 %) | 64.1 % | 0.0 % |
| 100 | **0.0 %** (76.5 %) | **0.0 %** (32.3 %) | 64.1 % | 0.0 % |
| 160 | **0.0 %** (75.5 %) | **0.0 %** (31.4 %) | 64.1 % | 0.0 % |

The tune's singer is never out of the sound at either cap: **the phone's frames without it are none** (Task 54's
ranks). **For him by name, a price of that:** at a cap of 4 a robot of the group in front now waits on **64.1 %** of
bars where slice 2's was 0.3 % (and at a cap of 8, 0.0 % as before). The singers (up to two out on a bar, 35.5 % of
bars with two) are admitted first, so a front group of three or four loses a place on about two bars in three. The
phone's four sounding robots then carry the singer or singers and the rest of the front group, not the whole group;
"put out for the group in front" is the same median, 7 robots a song (0 to 12), at a cap of 4 and 3 (0 to 12) at 8.
This is the order the spec writes (§1.16) and Task 54 pinned (its Done line: "bars a robot in front waits 0 to
4/8"); the size of it was not known until the run. Whether it reads as a thin chorus on a phone is the listen's
(Gate S, room, "on a phone too"); the lever, if he wants one, is the cap or the rank.

**The cost pair** (`npm run sketch:tunes`, node, then jsdom; mean over every measure of Kryndara's opener, 4,480 a
read; slice 2's from its Gate S, singers, run above):

| | Slice 2 (singers laid, no `room`) | Now |
|---|---|---|
| The measure's read, no pin, every measure | 26.4 µs (median 27.7; p99 72.1) | **25.0 µs** (27.2; 64.8); jsdom 25.5 (27.7; 64.0) |
| Under the pin, every measure | 27.2 µs | 26.2 µs; jsdom 26.8 |
| `sungBarsOn` alone, the measures the robot sings | 26.2 µs (3,440 measures) | 25.5 µs; jsdom 25.7 |
| `entriesForStep` a step, with the sung bars | 11.9 µs | 12.5 µs; jsdom 12.2 |
| `entriesForStep` a step, without | 14.5 µs | 15.0 µs; jsdom 14.7 |

The measure's read is level with slice 2's (`isSungBar` is the read `sungBarsOn` already made; the room rule adds a
map read). With over without: -2.5 µs a step, inside the run's own noise (2.9 µs node, 2.2 µs jsdom).
**The singer's lift** (`takeSingerLifts`, once a measure, in `AudioEngine`'s step: not in the sweep's harness, so
timed once with a throwaway harness, not kept, over a 12-robot roster, the singer and 4, 8 and 12 robots out, 4,480
calls each, node, two runs): mean **77 µs, 161 to 167 µs, 210 to 239 µs** (median 72, 151 to 156, 207 to 227; p99 156
to 176, 318 to 333, 285 to 474). About 20 µs for each other robot out (each one's `seatLevelOf`, its voice level
worked out afresh), so a full fleet is a quarter of a millisecond once a measure: 0.02 % of a measure at 200 BPM
(1.2 s). It is the one new cost of slice 3 and **nothing to put to him on cost.** A level cached by robot would take
it to a map read; not proposed, no bar is set (spec §5.3).

**The looks** (Task 58; 2026-12-15, on ab33ad4d, `feature/singer-room`). Headless Chrome on the dev server
(`npx vite --port 5201`), audio muted, driven by a scratchpad probe on `scripts/perf/powered-world.mjs`'s
`withPoweredWorld` (not in the repo): the page's own overlay lines (`song`, `busy`, `sings`, the budget's `load`
line) read each 400 ms, with `liftOf` and `singerRoomOf` from `busLifts.ts`, the sounding set from `useAudioStore` and
each robot's docking, imported from the dev server's own modules. Kryndara (`?seed=kr1nd4ra&x=12&y=68`, `?debug`),
opened on the opener's chorus with `pin=section:3,cast:three` (the sweep's link, `section:3`, without `sing:1`),
85 s, about 35 bars; three runs, then the verse (`pin=section:5`), the same sampler. The sweep's file is the one
Task 57 wrote (`scripts/sketch/out/tune-sweep.md`, "12:68", song 0).

- **The sings line against the sweep.** The sweep's page for song 0 says `2 chorus · sings the chorus: a A B · sung by
  chorus · main out` and `4 verse · sings the verse: a a B · sung by main`. The line reads the same, bar by bar:
  `sings Solar Tide chorus a 1/3 · Azure Seeker own` on bars 1 to 8, `chorus A 2/3` on 9 to 16, `chorus B 3/3` on 17 to
  24 (the capital is the second form's, as the sweep prints it), the chorus singer (Solar Tide) on the tune, the main
  singer (Azure Seeker) on `own`; then `sings rest · Azure Seeker own · Solar Tide own` through the outro's four bars
  (nothing sings the tune there) and `sings Azure Seeker verse a 1/3` from the verse's first bar, `a 2/3` from bar 11
  and `B 3/3` from bar 21 (three passes of ten: a a B). The sweep's section numbers are its own (counted from 0 there,
  from 1 in the overlay).
- **The busy line's `room` mark.** On the chorus the group in front reads `Solar Seeker 25 room` on bars 1 to 3 of
  every four and **`Solar Seeker 40`, no mark, on the fourth** (bars 4, 8, 12, 16, 20 and 24, where bar 24 reads 42, not 40): the
  breath, where the tune is a held note that ends before the bar's ninth sixteenth, as the sweep's pass shows it (its
  fourth row of each pass is one note, `C5 – – –`, then rests). The groups behind (Drift Tide, Azure Courier) are
  never marked and never held. The outro (`sings rest`) has no mark on any bar, and the group in front (42, falling
  to 29) is not held; the verse is marked on its sung bars (`Azure Courier 25 room`) and off on its breaths (bars 4,
  10, 14, 20, 24 and 30 of its 30, two in each pass of ten, reading 38 to 40 for 25).
- **The phone's budget of four, through a chorus with a second voice out.** `?load=light` reads `sounding 4/4`
  throughout (its cap, `load 20%`). **The tune's singer sounds on every sample it is out, 185 of 185 (Full: 186 of
  186)**: the four are the tune's singer, the other singer (Azure Seeker, own) and two of the group in front (Glass
  Pilot and Solar Seeker), the chorus outro and the verse the same way, the verse's four being Azure Seeker (the main
  singer, on the tune), Azure Courier, Glass Seeker and Solar Courier. The price Task 57 named is seen: the group in
  front is four robots in this chorus and **two of them sound**, not all.
- **The lift, and `?floor=off` beside it.** With the floor on, under Full and Light alike, the tune's singer's bus is
  lifted: **1.25 to 1.77 over the chorus** (the singer over the loudest other robot out, worked once a measure and
  moving from bar to bar with the others' levels: 1.25 on 11 of 24 bars, up to 1.77 on bar 3), **3.98 in the verse**
  (12 dB, the cap); every other robot's room is 0.708 (3 dB under) on a sung bar and 1.0 off it, the singer's 1.0.
  With `?load=light&floor=off` the singer's lift is **1.0 on every sample**, in the chorus and the verse, and the
  other lifts are 1.0 too; **the room stays (0.708 on the others)** as the code says (the floor's switch is for the
  lifts). Same four sounding, same bars, no other difference between the two runs.
- **Console.** No console error and no exception on any run. **For him by name:** one Tone warning ("Events scheduled
  inside of scheduled callbacks should use the passed in scheduling time") on `?load=light` and on a Full run too,
  at a section change, from `reconcile` (`audioBudgetSystem.ts`) through `admit` (`standingBy.ts`), `rebuildVoice`
  and `updateRobotSends` to `rampOrSet`: the budget re-seating a robot's voice inside a transport callback. A warning,
  not an error. **Whether it was there before this slice is not known:** the call path runs through `reconcile`, whose
  ranks Task 54 changed, and it was not run on `main`; the run on `main` is his to ask.
- **Not looked at, for the listen:** whether the lift and the room sound as one voice on top and nothing pumps, the
  margin (3 dB) and the cap (12 dB) by ear, a thin chorus on a phone with two of four front robots; an ear on a real
  phone; a tempo change across a hold edge under the room (the sweep's page is the song's, not the tempo's).

**The reruns at Checkpoint I** (2026-12-16, on 72867c2c, the branch's last commit, `feature/singer-room`, Classic).
`npm run sketch:tunes` 12 s: 103 worlds, 458 songs, 1,035 tunes, 2,070 ideas; 155 checks failed (window 79, step 76);
castings drawn one 135, two 162, three 161, as sung one 135, two 212, three 111, nobody 0; added parts none 150,
harmony 202, counter 106: **the same as Task 57's run, to the digit.** The cost's read with no pin was 24.4 µs (node)
and 24.5 µs (jsdom), entriesForStep with over without -2.7 and -2.3 µs a step, inside the noise (1.9 and 1.6 µs).
`npm run sketch:busy` 427 s, 30 tests passed, no MISS: **the same as Task 57's, to the digit.** The group in front on
a sung bar 24.1, 23.9, 23.9, 24.0 and on the band's bars 38.6, 38.2, 38.2, 38.4 (25, 60, 100, 160 BPM). **The
last-chorus-fuller pair** (of 399 songs with two choruses): with the room rule 82.5, 82.5, 82.5, 82.7 %, without it
82.7, 82.7, 82.5, 82.5 %: level to within one song, the sign flipping across tempos, so the rule costs the last
chorus nothing the run can see, and it stays well over the 70 % bar. The phone's count as at Task 57: the tune's
singer waits 0.0 % of bars at both caps; a robot of the group in front waits 64.1 % at a cap of 4 and 0.0 % at 8.
The `TABLES` item below was closed after these runs (0a9c934c).

**The suite at Checkpoint I** (2026-12-16, on 72867c2c with the cut below): `npm run build:types`, `npm
run lint` (0 errors, the same 4 warnings) and `npm run build` clean; `npm test` 395 files and 16,933 tests passed, 1
skipped, **no test failed**, and the run exits 1 on one unhandled error, `[vitest-worker]: Timeout calling
"onTaskUpdate"`: the known worker error at 8 workers (backlog 66), not this slice's, ticked by him as known and
already planned for. **A test cut:** the first two full runs failed one test, `songSingers.test.ts` "every bar of
every real tune ends on the 8th, 12th or 16th sixteenth, or rests" (the tripwire the review of Tasks 49-59 added in
72867c2c), on its 5,000 ms limit (5,226 ms in the suite, 2.7 s alone; 224,630 bars read, 3.0 s of it `tuneBarOn`,
13 ms the songs, 271 ms the tunes). **Cut, on his word:** a bar's last note stops on a boundary of the written
cells (2, 4, 6 or 8 slots, all even) and the busy and calm changes split or merge inside that span without moving
where the last note stops, so a stop on the ninth sixteenth, the one place `>= 9` and `> 9` differ, cannot happen
(the part of `readOn` that drops a core tone no slot holds was not read).

**The listen** (2026-12-16; Checkpoint I). His words, in order: "i'm happy with the overall sound of
the app so far" (before the reruns); then, after the links and what to listen for: "kryndara sounds good, second
preset is fine, phone sounded good, i'm happy with the margin and cap." **Nothing moved:** the margin stays 3 dB
(`SINGER_MARGIN_DB`) and the cap 12 dB (`LOUDNESS_LIFT_MAX_DB`), the room's dip 3 dB. **Asked and dropped:** whether
two groups out together sit at even volumes, and whether the louder should come down by up to 10 %. They are not
evened (the group in front is at full Volume, a group behind at 0.75 of it, 6.5 to 10 dB down; every lift only
raises, nothing lowers a louder group but the room's flat dip), by his backlog 96 ruling, "a floor, not evenness". He
dropped the request ("i think i'm looking for perfection where none exists because of what i've built, and we can
skip my request"), so nothing was measured and nothing changed.

**Closed at Checkpoint I:** `scripts/sketch/howBusy.harness.ts`'s `TABLES` (eleven names, the report prints twelve)
and its "eleven tables" comment, left by Task 56 to Task 57, owned by no task: `room` added and the comment says
twelve (0a9c934c, on his word; build:types and lint clean, no test, the harness asserts nothing). **Not yet:** his PR
and the merge (Checkpoint I's last box).

### Gate S, harmony

**The runs** (Task 64; 2026-12-16, on 4ca205db, `feature/singer-harmony`, Classic; scratchpad copies
`tunes-harmony.txt` and `harmony-cost.txt`, not in the repo). `npm run sketch:tunes` exits 0 (103 worlds, 458 songs,
1,035 tunes, 2,070 ideas; 155 checks failed, window 79 and step 76; castings drawn one 135, two 162, three 161, as
sung one 135, two 212, three 111; added parts none 150, harmony 202, counter 106: **the same as Checkpoint I's run, to
the digit**, so the slice moved nothing the sweep counted before it).

**The tally.** `Fuller passes, laid at 100 BPM: 573 of 901 choruses have one (63.6 %); 1443 of 2665 chorus passes are
fuller.` **Well over one chorus in ten, so nothing is put to him on rarity.** It counts every chorus, including those
of songs cast `one` or that drew `none` or `counter`, which add no harmony: the share of choruses that are fuller
*and* carry a harmony is smaller (a song is cast two or three in 212 + 111 of 458, drew `harmony` in 202 of 458). The
run did not work it out; the review of Tasks 60 to 65 added the line, and a rerun gives `Fuller passes that carry a
harmony: 441 of the 1443 fuller passes, in 169 of 901 choruses (18.8 %).` **Still well over one in ten**, so nothing is
put to him on rarity; the chorus lines of `tune-sweep.md` carry both facts (`fuller passes 2, 3 of 3 · harmony`).

**The cost pair** (`npm run sketch:tunes`, node then jsdom, Kryndara's opener, 4,480 reads a row; **this machine was
about twice as slow as at Gate S, room**: the same no-pin read is 58.9 µs here against 25.0 there, so the pairs below
are within one run, not across runs):

| The measure's read (`sungRead`, as the engine's `sungOnMeasure`) | Node | jsdom |
|---|---|---|
| Slice 3's rows, this run: no pin, every measure | 58.9 µs (median 58.5; p99 181.2) | 63.8 µs |
| Slice 3's rows, this run: `sing:1`, every measure | 54.0 µs | 58.0 µs |
| Slice 3's rows, this run: `entriesForStep` a step, with the sung bars | 26.0 µs (-6.2 over without, noise 14.1) | 14.6 µs (-3.5, noise 9.5) |
| `cast:two,join:none`, every measure (throwaway harness, alongside the harmony's) | 64.3 µs (65.7; p99 184.4) | 54.0 µs |
| `cast:two,join:harmony`, every measure | **70.2 µs** (68.1; p99 209.2) | 61.1 µs |
| The same, the 24 measures of 112 with a harmony's bar (960 reads): `join:none` | 83.4 µs (79.6) | 71.9 µs |
| The same 24 measures, `join:harmony` | **109.8 µs** (99.2; p99 274.3) | 100.4 µs |

A harmony's bar adds **about 26 µs a measure it is sung on** (node 26.4, jsdom 28.5), 6 to 7 µs over every measure
of the opener, once a measure; the step is a map read as before. About 0.002 % of a bar at 200 BPM (1.2 s), the same order
as slice 3's cost (25 µs) and nothing to put to him. The throwaway harness (`scripts/sketch/tmpHarmonyCost.harness.ts`:
the harness's own `sungRead` with `singerPartOn` marking the harmony measures) is deleted, as slice 3's was; the
kept harness reads no `join`. Its pin is `{ cast: 'two', join: 'harmony' }`, with no `sing`, a song of one voice.

**The look** (Task 64; 2026-12-16, on 4ca205db). Headless Chrome on the dev server (`npx vite --port 5201`), driven
by a scratchpad probe on `scripts/perf/powered-world.mjs`'s `withPoweredWorld` (not in the repo), the overlay's lines
read each 400 ms. Kryndara (`?seed=kr1nd4ra&x=12&y=68`, `?debug`), `pin=section:3,cast:two,join:harmony`: the opener's
first chorus (24 bars at 100 BPM, passes of 8; the sweep's page for song 0 says `fuller passes 2, 3 of 3 · harmony`),
70 s.

- **The sings line.** Bars 1 to 8 (pass `a 1/3`): `sings Solar Tide chorus a 1/3 · Azure Seeker own`. Bars 9 to 16
  (`A 2/3`) and 17 to 24 (`B 3/3`): `sings Solar Tide chorus A 2/3 · Azure Seeker harmony`, then `B 3/3 · Azure Seeker
  harmony`. In the outro `sings rest · Azure Seeker own · Solar Tide own`. **The main singer is on the harmony on the
  two fuller passes and on its own melody on the first, as the sweep says**, the chorus singer on the tune throughout.
  The part comes in on bar 9's first sample and goes in the outro's: on bar lines, never mid-bar.
- **Why pass 1 is not fuller.** The busy line's rating reads 66 on bars 1 and 2 and 67 from bar 3, so the pass's first
  bar is under 67; pass 2's first bar (bar 9) reads 67 and pass 3's too: the threshold seen (`isFullerPass` rates the
  first bar of a pass).
- **The control.** `pin=section:3,cast:two,join:none`, 66 s: the sings line never reads `harmony`; the chorus's
  passes `a 1/3`, `A 2/3`, `B 3/3` and the outro are as before.
- **Console.** No console error and no exception on either run.
- **Not looked at, for the listen:** whether the harmony sits with the tune and not against its chord (spec §5.4), by
  ear; the fuller line (67) by ear; a second preset (Vessport Null, Halcyon Drift) and the pin's `join:harmony` on a
  chorus the world did not draw one. Gates: no file but this plan changed; the dev server is stopped, no Chrome is
  left, the throwaway harness is deleted.

**His words** (2026-12-16, at Checkpoint J): "i'm happy with checkpoint j". He moved nothing, so no strike is made on
the branch. The listen, the strike box and the review box are ticked on that word. **Not yet:** his PR and the merge
(Checkpoint J's last clause); slice 5 branches from `main` once slice 4 is on it.

### Gate S, counter

**The runs** (Task 69; 2026-12-17, on 496cbabc, `feature/singer-counter`, Classic; scratchpad copies `tunes-counter.txt`
and `counter-cost.txt`, not in the repo). `npm run sketch:tunes` exits 0 (103 worlds, 458 songs, 1,035 tunes, 2,070
ideas; 155 checks failed, window 79 and step 76; castings drawn one 135, two 162, three 161, as sung one 135, two 212,
three 111; added parts none 150, harmony 202, counter 106: **the same as Checkpoint J's run, to the digit**, so the
slice moved nothing the sweep counted before it; the sweep reads the song's tunes, not the counter-melody's bars).

**The tally.** The sweep prints the fuller passes that carry a harmony, not those that carry a counter-melody, so the
counter's was counted with a throwaway harness over the same worlds (the sweep's own `tuneSweepWorlds`, run beside it,
deleted, not kept; it gives the harmony's 441 in 169 as the sweep does, so it counts the same way): **250 of the 1443
fuller passes carry a counter-melody, in 102 of 901 choruses (11.3 %)**; the harmony's are 441 in 169 (18.8 %), and 573
of 901 choruses (63.6 %) have a fuller pass at all. The counter-melody is heard in a little over one chorus in ten:
over the line the plan sets for an added part (Task 64's), so nothing is put to him on rarity, but not by much; it is
the rarer part, in about two fifths fewer choruses (102 against 169), because a song draws it 23.1 % of the time
against the harmony's 44.1 %.

**The cost pair** (node then jsdom, Kryndara's opener, 4,480 reads a row, 40 rounds after a warm-up; the sung read as
the engine's `sungOnMeasure`; the machine ran a little slower than at Gate S, room (the no-pin read 32.4 µs here, 25.0
there) and about twice as fast as at Gate S, harmony (58.9), so the pairs are within the one run, not across runs):

| The measure's read (`sungRead`) | Node | jsdom |
|---|---|---|
| No pin, every measure | 32.4 µs (median 30.0; p99 101.6) | 30.5 µs |
| `cast:two,join:none`, every measure | 30.4 µs (29.9; p99 93.7) | 30.0 µs |
| `cast:two,join:counter`, every measure | **39.4 µs** (30.8; p99 148.9) | 37.9 µs |
| The 24 measures of 112 with a counter-melody's bar (960 reads): `join:none` | 38.1 µs (32.6) | 38.3 µs |
| The same 24 measures, `join:counter` | **85.9 µs** (74.0; p99 215.0) | 81.2 µs |

A counter-melody's bar adds **about 48 µs to a measure it is sung on** (node 47.8, jsdom 42.9), 8 to 9 µs over every
measure of the opener, once a measure; the step is a map read as before. Slice 4's harmony added about 26 µs on the same
measures, on a machine about twice as slow, so the counter-melody's bar is not the cheaper of the two and may cost
about as much again as a harmony's; no run put them side by side, and the cost was not traced to a cause. About
0.004 % of a bar at 200 BPM (1.2 s), the same order as slices 3 and 4 and nothing to put to him. The throwaway harness (`scripts/sketch/tmpCounterCost.harness.ts`: the
harness's own `sungRead` with `singerPartOn` marking the counter-melody's measures) is deleted; the kept harness reads
no `join`. Its pin is `{ cast: 'two', join: 'counter' }`, with no `sing`.

**The look** (Task 69; 2026-12-17, on 496cbabc). Headless Chrome on the dev server (`npx vite --port 5201`), driven by
a scratchpad probe on `scripts/perf/powered-world.mjs`'s `withPoweredWorld` (not in the repo), the overlay's lines read
each 400 ms. Kryndara (`?seed=kr1nd4ra&x=12&y=68`, `?debug`), `pin=section:3,cast:two,join:counter`: the opener's first
chorus (24 bars at hold 2, passes of 8), 75 s.

- **The sings line.** Bars 1 to 8 (pass `a 1/3`): `sings Solar Tide chorus a 1/3 · Azure Seeker own`. Bars 9 to 16
  (`A 2/3`) and 17 to 24 (`B 3/3`): `sings Solar Tide chorus A 2/3 · Azure Seeker counter`, then `B 3/3 · Azure Seeker
  counter`. In the outro `sings rest · Azure Seeker own · Solar Tide own`. **The main singer is on the
  counter-melody on the two fuller passes and on its own melody on the first**, as the harmony was on the same
  chorus at Gate S, harmony; the chorus singer on the tune throughout. The part comes in on bar 9 and goes in the
  outro, on bar lines, never mid-bar.
- **The fuller line.** The busy line rates 66 on bars 1 and 2 and 67 from bar 3, so pass 1's first bar is under 67 and
  passes 2 and 3's are not: the threshold seen, as before.
- **The control.** `pin=section:3,cast:two,join:none`, 68 s: the sings line never reads `counter`; the same passes and
  the outro.
- **Console.** No console error and no exception on either run.
- **Not looked at, for the listen:** whether the counter-melody moves where the tune holds and answers it without
  fighting it (spec §5.4), which is by ear (Checkpoint K); a second preset; the pin's `join:counter` on a chorus the
  world did not draw one. Gates: `npm run build:types` and `npm run lint` clean (0 errors, the same 4 warnings); no
  file but this plan changed; the dev server is stopped, no Chrome is left, both throwaway harnesses are deleted.

**The `CLAUDE.md` lines, drafted** (Task 71; 2026-12-17; **put to Crawford; he took lines 1 and 2, and `CLAUDE.md`
carries only those**, Q13). Melody Logic and every other guardrail stand as written, with no new sentence. Each draft below is a clause to
add at the end of that doc's existing reference line (the line's own words are not changed), worded on the pattern of
the lines roadmaps 99 to 102 added. Each is his to take or leave; the spec names the first alone, the other four are
drafted because their docs changed. `.github/copilot-instructions.md` stays a pointer.

1. **`docs/MELODY_SYSTEM.md`** (the spec's own), after "...(roadmap 100)": `, and the song's singers (roadmap 103): a
   tune written for each verse, chorus and bridge and read in bars the engine plays, who sings it (the first three
   freelancers), the room the voice on top is given (the group in front held back on a sung bar, the singer's lift), and
   the added part a fuller chorus pass takes (a harmony or a counter-melody)`
2. **`docs/SONG_SYSTEM.md`**, before "the step and the forecast": `the singers: the casting each song draws (one, two
   or three singing, and the part a fuller pass adds), their spells, the sings line on `?debug`, the pin's `sing`,
   `cast` and `join` parts, and the tune sweep (`npm run sketch:tunes`) (roadmap 103), `
3. **`docs/COMPANIES.md`**, after "...(the aspect picks dealt over the companies then the freelancers...; roadmap 57)":
   `, and the singer guardrail (the world's first three freelancers are seeded able to sing every note of a tune: a
   capped attack and no bass register; roadmap 103)`
4. **`docs/ROBOT_LIFECYCLE.md`**, after "...each coming out and going home whole on a bar line": `, a singer's spell
   read as a group's, its entrance a bar before its section (roadmap 103)`
5. **`docs/AUDIO_SYSTEM.md`**, in the Audio Load Budget clause, after "admits the section's group in front first; roadmap
   100": `, the tune's singer then the other singers ahead of that group; roadmap 103` and, after "the song's share (...)":
   `, the tune's singer's lift (3 dB over the loudest other robot out, on its bus; roadmap 103)`

**His word (2026-12-17):** "Take lines 1 and 2 only, name the counter-melody." Lines 1 and 2 are in `CLAUDE.md`
(line 1 as drafted, which already names the counter-melody, except "the tune's singer's lift" for "the singer's
lift"; line 2 as drafted, with "a harmony or a counter-melody" added to the casting's part). Lines 3, 4 and 5 are not taken and `CLAUDE.md` does not carry them.

**Review of Tasks 66 to 71 (2026-12-17), acted on.** A checkpoint review (range `94ba2c75..2b5b6934`) probed 3,600
passes (three progressions, 300 seeds, letters `a`, `A`, `b`, `B`; scratchpad probes, not kept) and found what the
start-only tests could not: the counter-melody crossed the tune while holding a note. His rulings, one by one:

1. **Bound each counter note against the lowest tune note in its span.** The bound read only the note sounding as the
   counter note starts; 1,348 of 51,778 counter notes (2.6 %) sounded level with or over the tune for part of their span,
   in 1,036 passes (29 %). `counterOf` now bounds a note under the lowest of the note sounding as it starts, every note
   the tune starts before it ends, and a between note sounding in the span (a semitone over the lower of its neighbours:
   the first fix left 8 crossings in 200 seeds, all at between notes). The tests now check every sixteenth the two sound
   together (52,088 in 200 seeds, none level or over), and the probes find none in 3,600 passes as written or calmer.
   Mutants killed: the span's starts left out, the between note left out, a between note counted that starts after the
   note ends. Equivalent: the between note's `+ 1` (no core tone of the fixture's chord sits at that difference), and a
   between note counted that ended before the note starts (the note sounding then is at least as low). A busy
   development (+2) still adds 16 level sixteenths in 8 of 3,600 passes: development puts notes in the tune that the
   counter-melody, written from the tune as written, was not written against.
2. **Stay out of the bass.** The counter-melody was sounding at octave 2 or lower in 3,141 events (6.1 %), down to about
   D#1. First built as a *rest* for a note under the range's floor (octave 3), on the reading that a note cannot be both
   a third under the tune and above the floor where the tune is low. **The cost, over the same 3,600 passes: 7.3 % of
   the notes left out, in 1,236 passes; 5.4 % of the half chords silent; 700 passes (19 %) without the breath's walk
   down.** He asked why not jump the note up an octave, and a probe said it works: of the 3,786 notes the rest left out,
   3,624 (96 %) stay a third or more under the tune an octave up (or the tune rests there), 6 come within a third, and
   156 go over it. So, on his "let's try it": `counterOf` takes an optional `floor` (the range's floor in the tune's
   frame, from `counterBar`: `12 × (range floor − the tune's shift)`), and a note under it jumps up the octaves that
   reach it, the same core tone, where it still sits a third under the lowest note the tune sounds in its span, and is
   left out where it cannot. The line is the rules' line (a jump does not move the notes after it). **Now, over the same
   3,600 passes: 0.4 % of the notes are left out (200 of 51,778), in 99 passes; 150 of 36,000 half chords are silent;
   5 passes lose the breath's notes; 0 sixteenths level or over the tune.** Over the 26 choruses of the three presets'
   setlists, 2 now lose any note (Kryndara's second song's chorus, 2 of 26 notes), where 9 did and Halcyon Drift's
   section 7 lost 21 of 57. Mutants killed: the jump with no bound against the tune (4 tests), one octave only and two
   octaves always (the floor-two-octaves case and the property), the floor not shifted with the tune and not passed
   (the `counterBar` octave and sweep tests). Equivalent: the line continuing from the note as it sounds against as it
   was written (the same notes on the ladder), and `<=` for `<` at the floor (a note on it moves by none). **What the
   ear should check:** the breath's walk down now jumps up an octave where it reaches the floor and goes on down, so it
   can bounce rather than only fall.
3. **`ceiling`: skipped, as he said.** It stays through `counterBar`, `counterBarOn` and `sungBarsOn`.
4. **The sweep tallies the counter-melody.** `tuneTallies` and the report gain `withCounter` and `counter` and a line
   "Fuller passes that carry a counter-melody", beside the harmony's; mutant killed (an empty `passes` counted). The
   250 of 1,443 fuller passes and 102 of 901 choruses above are unchanged (they depend on the draw), and the rerun at
   Checkpoint K will print them.
5. **The Task 68 tests count the chord and the bar from the spec**, not through `chordPlaceIn`.
6. **`counterBar` works the chords out once** (`counterOf`, `readOn` and `octaveShift` take them as an optional
   argument); `sungBarsOn`'s harmony and counter-melody blocks are one `add`. `tuneBar` still works them out three
   times. The cost pair above was not re-measured.
7. **The added part is let off the room's dip** (his, after the listen, "the harmonizing robot is a little quiet";
   "let's try 1"). The singer's room took 3 dB off every robot but the tune's singer, so the harmony's or the
   counter-melody's robot was dipped too. `MeasureRead.tune` gains `added`: the laid singers out on the measure that do
   not sing the tune and have a bar (so on an added part: one on its own melody has none), and `takeSingerRoom` takes
   them as a third argument and hands back a robot whose share moved when the added part comes in or goes, so each bus
   is still written once. The lift is unchanged (it reads the others before the dip). Mutants killed: the exemption
   dropped, the early return that ignores a change of added part, an own-melody singer counted as added, `added` not
   passed to the room. Equivalent: `clearBusLifts` keeping the added set (nothing is dipped with no singer, and a
   singer taken after it reads the new set). **It buys 3 dB of about 13: the added part is also read as a robot
   *behind* (`singerPartsOn`: `behind: singer.sings !== true`), its Volume read at 0.75 before the taper, 6.5 to 10 dB
   down.** Under the tune's singer, counting the behind read, the dip and the 3 dB margin: 12.5 to 16 dB before, 9.5 to
   13 dB after (before any floor lift on a quiet robot). He listened: not enough yet.
8. **The added part is read as in front** (his, "yes", after the explanation in plain terms). `partsOn` (the one reader
   the engine, the `?debug` busy line and the busy run call) sets `behind` false for a laid singer in its spell whose
   `singerPartOn` is `harmony` or `counter`, on those bars; on its own melody it is behind as before, and the
   part's fullness, own melody and fade are `partsAt`'s. `behind` is read in one place, the group level
   (`busLifts.ts`), so nothing else moves. With the dip off it too, the added part sits at its own Volume, 3 dB under
   the tune's singer by the margin (counting no floor lift): about 3 dB, where it sat 12.5 to 16 dB. Mutants killed:
   every singer in front, the fullness zeroed, counter only, harmony only; the engine's harmony test now reads the
   robot at `full`, and a new one holds an own-melody singer at its dip and behind. How far under the tune it
   sits is by ear. `SINGER_MARGIN_DB` moves the tune's singer over every other robot, the added part with them; a
   gap of the added part's own would be a new constant.
9. **The added part gets half the singer's lift** (his, after listening again: "not loud enough yet, but it's close ...
   can the support harmony/counter get half that boost as well?"). `takeSingerLifts` takes the added singers
   (`MeasureRead.tune.added`) as a sixth argument: each is lifted by half the tune singer's lift, in dB, never under its
   own floor lift (a boost never takes the floor's away) and never carried closer to the singer than half
   `SINGER_MARGIN_DB` (1.5 dB), so the tune stays on top (Claude's guard: the spec's "one voice on top"; a voice much
   louder than the singer's would otherwise pass it). The singer is read as before, over the others without the added
   part's lift, so its own lift does not move. `liftOf` answers the singer's lift first, so the added part's is held in
   the same map and dropped with it (`dropSingerLifts`, a measure it is not on the added part, no singer singing).
   Probed on six fixtures: half the lift is 1.5 to 6 dB; where the added part is a loud voice beside a quiet singer the
   cap binds (a quiet singer 0.25, the added 0.7 and another 0.7: half would be 6.0 dB, the cap gives 1.5); where the
   added part is already louder than the singer's carried level nothing can be done short of lowering it (a singer 0.2
   over an added 0.9), as before. Mutants killed: the whole lift not half, no cap, the cap's margin zero, the floor lift
   not kept, the singer allowed to be added, `added` not passed from the engine.

Gates after the fixes: `npm run build:types` and `npm run lint` clean, the tune, song-singer, HUD and sweep tests pass.
The cost pair, the browser look and the ear are Checkpoint K's, on the branch as it now stands.

**Checkpoint K (2026-12-17), on `9bf30289`, `feature/singer-counter`.**

- **Gates.** `npm run build:types` clean. `npm run lint` clean (0 errors, the same 4 warnings). `npm run build` clean (the
  two dynamic-import notes and the chunk-size note, as before). `npm test`: **395 files and 17,048 tests passed, 1
  skipped, twice (once with type-check and lint running beside it, once alone)**, and each run still exits 1 on **two
  unhandled "Timeout calling `onTaskUpdate`" errors** (the vitest worker's RPC, no test failing): the error recorded
  on 2026-12-04 at 8 workers, still open and not chased. So the suite's exit code is not clean; every test is.
- **The sweep rerun** (`npm run sketch:tunes`, exit 0): 103 worlds, 458 songs, 1,035 tunes, 2,070 ideas; 155 checks
  failed (window 79, step 76); added parts none 150, harmony 202, counter 106; **the same as Task 69's run, to the
  digit**, as the fixes after it touch the counter-melody's bars and the singers' levels and the sweep reads the tunes.
  Fuller passes that carry a counter-melody, now printed by the sweep itself (review item 4): **250 of the 1,443 fuller
  passes, in 102 of 901 choruses (11.3 %)**, the same as the throwaway harness counted; the harmony's 441 in 169. The
  sweep's own cost tables ran in both environments (a song's three tunes 496 to 505 µs; the measure's read with no pin
  50 to 56 µs, a machine a little slower than at Task 69's 32 µs; a step with a sung bar not over the noise).
- **The listen (Ear), his word:** "I listened and am happy with the current sound." That is the current sound: the
  counter-melody bounded and folded up out of the bass (item 2), the added part read in front, off the room's dip, and
  given half the singer's lift (items 7 to 9). **No strike is made at Checkpoint K**: nothing is moved on the branch
  after the review's fixes. The record does not name the presets or the pin he heard it under; the plan's own ask was
  Kryndara and one other, with `pin=cast:two,join:counter` and without, and he is the one who knows what was heard.
  The counter-melody passes, so the slice stands with its four before it.

### Gate L

**Passed on Crawford's word (2026-12-17), with all five slices on `main`** (the last, the counter-melody, #701) **and
the singer's room by count after them** (#703: the band's dip -3 dB for one robot out, a dB more for each further one).
His words: "ok, i'm happy with all of the listening portions of gate L." Nothing moved by ear: the casting's shares, the
added part's shares, the fuller line (67), the margin and the room's step ship as they stand. He named no tune he could
not hum, no section that went nowhere, no second voice on top, no band that crowded the tune, no tune that failed to
return as itself, no last chorus under an earlier one and no swallowed note; the gate's criteria were passed whole, not
one by one. The record does not say which worlds he heard it on or whether one was the phone; the gate's ask was the
three presets, on one phone too. Next: Task 72, the archive.

## Risks and Mitigations

| Risk | Impact | Mitigation |
|---|---|---|
| The tunes are not tunes, and everything after rests on them | High | Gate T is the stop point: only the tune maker, the sweep and the switch are built before it (Tasks 1 to 27). His strikes are table rows and constants, the sweep rerun each time. If they are still not tunes, nothing after is built |
| The spec is not approved and its eighteen questions are open; the plan stands on the defaults | High | Open Questions says which tasks each answer moves. His answers go into the spec first, this plan is brought to them, and Task 1 waits for both |
| Gate T is heard on a voice the guardrail has not reached, so a slow attack swallows the tune and the gate fails for the wrong reason | Medium | Task 18 prints each robot's attack and picks one at or under 0.375 s, the guardrail's own measure under Classic; the list lets him pick another |
| Task 31 changes three robots' sound in every seeded world; a path left off the flag makes every save carry overrides | High | The flag lands dark (Tasks 29, 30) and goes on in one commit. `sessionDiff.test.ts` under every theme and each Envelope pick; five mutants, the flag dropped from each call site in turn |
| Task 37 moves who is out in every world, and the pins across the song files, in one diff that can hide a wrong move | High | The readers land first with no singer laid (Tasks 34, 35), and `laySingers` is proven on fixtures (Task 36). Task 37's grid criteria: no group empty under any casting, every song as long as it was, the always-on rows at 60 and 120 BPM (Task 38) |
| A tune sounds on most bars of a section that sings, so the room rule holds the group in front at 25 for most of a chorus and the last chorus stops being the fullest | High | Task 56 works the last-chorus-fuller share out with the rule and without; Task 57 puts a fall to him with the songs that lost it; Gate S, room, is the ear. The lever is one number or Q12's other answer |
| A core tone the eight slots do not hold, or a chord with no slot between two notes, leaves a written note unsung | Medium | Task 8 drops the note and never plays a wrong one. The sweep's `slot` check and its filled-by-section tally list every case over the grid at Checkpoint C, before any ear |
| B's raised peak, or the octave placing on a range narrowed by hand, puts a note outside a window or a range | Low | The `window` check lists it (Task 15); Task 10 folds a note an octave in and moves no slot |
| The sweep's grid cases (121 worlds, three holds) add seconds to a suite that already times out under load (backlog 66) | Medium | The grid cases sit in their own `describe` with a timeout of their own, as the `*.worlds` files do. If one still tips the full run, moving it to the harness is put to him, not done quietly |
| The measure's read now writes up to three bars, asks `isSungBar` and works a lift | Medium | All once a measure, on tunes memoised beside the song; the step is a map read. The cost is reported at Tasks 23, 46, 57, 64 and 69 beside the slice before; a wide jump is put to him |
| An added part is rarely heard: it needs a song cast two or three that drew it and a chorus pass rated 67 | Medium | Task 64's tally says how often a chorus has a fuller pass; under one in ten is put to him at Gate S, harmony. The line is one constant |
| The harmony or the counter-melody sits at `BEHIND_VOLUME` and reads as too quiet | Low | It is the plan's reading (Open Question 25) and one line to change; the two Gate S listens judge it |
| The dim's note is a stand-in | Low | His words at Gate S, singers; `content.test.ts` holds it in `src/content/` |
| Five branches, each waiting on his merge before the next | Low | Each is from `main`. Building one stacked on the one before, as the chord grammar's last slice was, is his call |
| The docs drift over five slices | Low | A docs task closes each slice (Tasks 26, 48, 59, 65); Task 70 reads all seven against the code at the end |

## Open Questions

Spec §7.4's eighteen, **not yet answered.** The plan is written on each default; what another answer moves is
beside it.

1. **The slice order, and the switch in the first slice (Q1).** Default: the intent's order; the switch sings by
   today's cast (Tasks 19 to 22). *It brings its robot out for the whole song:* Tasks 34 and 35 and a one-singer
   `laySingers` move before Gate T; Task 20 lays robot `n` in place of reading `outOn`; Task 18's links need no
   list of robots.
2. **The tune's pace, and the cells (Q2).** Default: sixteen slots, a shortest note of two (Tasks 1, 9). *One-slot
   notes:* Task 1's invariants, the `grid` check, Task 5's between note, Task 11's floor and Task 28's cap (it
   halves) all change. A struck or added cell is Task 1's data and the sheet.
3. **The forms (Q3).** Default: as drafted (Tasks 1, 7, 12). A changed form is Task 1's data. A family added or
   struck changes Task 2's draw and Task 7's cases. Another rule for the doubled or the ending chorus is one row
   of Task 12.
4. **How an idea is written (Q4).** Default: the nine rules (Tasks 3 to 6). A changed odd is a constant; a changed
   rule is its task's criteria and its check in Task 15.
5. **How quick a singer's attack must be (Q5).** Default: the whole peak inside two slots (Task 28). *Half the
   peak:* the cap doubles (0.75 s under Classic); Task 28's numbers and Task 31's pins change, nothing else.
6. **The register (Q6). RULED 2026-12-14, his: keep the default, never bass** ("sometimes the bass gets lost on bad
   speakers, and i don't really have a way of knowing when that's happening, so let's keep the melody out of the
   bass"). Built as Tasks 28, 29 and 31 have it; nothing to strike. Default: never bass (Task 28). *Low, mid or high only:* a second weight at 0. *No rule:*
   the register leaves `SingerDrawBands`, and Tasks 29 and 31 lose its criteria.
7. **The cast without the singers (Q7).** Default: out of the cast (Task 37). *The singers stay in their group:* a
   robot needs two spells in a section, which `spellOf` and `partsAt` cannot hold: Tasks 35, 37 and 39 are
   rewritten and new tasks come before them. "Ask first" (spec §3).
8. **The casting's shares (Q8).** Default: as drafted (Task 32's constants). Numbers only.
9. **Who joins on a fuller chorus (Q9).** Default: the main singer alone (Task 62). *The bridge singer too:* Task
   36 keeps it out after its bridge, and Tasks 62 and 68 give it a part of its own; what two added voices sing
   together is not in the spec.
10. **What "fuller" is (Q10).** Default: by the pass, at 67 (Task 61). *A whole chorus:* `isFullerPass` reads the
    chorus's highest rating. *Another number:* the constant.
11. **What a tune's development follows (Q11).** Default: the group in front's fullness (Tasks 39, 40). *The
    section's rating:* `sungBarsOn` reads `ratingAt` in its place. *Nothing:* Task 11 is not built and `tuneBar`
    loses its position and its floor.
12. **Room and level (Q12).** Default: the group in front alone; 3 dB and 12 dB (Tasks 50, 52). *Every group held:*
    Task 50's first mutant becomes the rule. The numbers are constants.
13. **CLAUDE.md (Q13).** Default: no new sentence; the reference line on his word (Task 71).
14. **The edges (Q14).** Default: as drafted (Tasks 12, 36). Each edge is one row of Task 12 or one rule of Task
    36.
15. **A singer's own controls (Q15).** Default: dimmed, with a note (Tasks 42, 43). *Left live:* neither task is
    built.
16. **A world with no freelancer (Q16).** Default: build it (Task 41). *Leave it:* Task 41 keeps its one-freelancer
    half, and `sungBarsOn` takes no seats.
17. **The sweep and the sheet (Q17).** Default: as drafted (Tasks 14 to 18, 25). Every theme, the whole grid or
    other columns are the harness's constants and Task 17's report.
18. **The name (Q18).** Default: singer. Another name renames the files and the names pinned above, before Task 1.

Spec §7.1's nine assumptions, §7.2's choices (A1 to A30) and §7.3's numbers: as drafted, his to strike on paper
now or on the sweep and at the listens later. Gate T reads A2 to A12; the Gate S listens read the rest.

What this plan filled in beyond the spec. Each is Claude's, and each is his to strike.

19. **A laid singer says whether it sings the section's tune** (`LaidSinger.sings`, Task 34). The other choice
    leaves the spec's four fields, and the phone's budget, the dim's hook and the overlay each work the song and
    its casting out again.
20. **Gate T's links are printed by the harness, with a pick** (Task 18): the first lead of the first chorus's
    group in front whose attack is at or under 0.375 s, else the listed robot with the shortest attack. The other
    choice prints the list alone and he names the robot.
21. **The room rule is an argument and one reader** (`partsAt`'s `sung`, `partsOn`; Tasks 50, 51), where spec
    §1.15 puts it inside `partsAt`. The other choice writes the sung bars onto the laid section when it is laid, so
    `partsAt` reads them there: more kept on `LaidSection`, nothing asked of the song a measure.
22. **Two ranks in `reconcileSounding`** (Task 54), in `audioBudget.ts`, which spec §2 does not list. The other
    choice hands `frontIds` in ordered and makes the one rank an ordered list.
23. **The guardrail lands dark, then on in one commit; `singerBands` takes the tempo band** (Tasks 28 to 31).
24. **A casting holds what was drawn and what is sung** (`drawn`, `kind`; Task 32).
25. **A singer not singing the tune is read at `BEHIND_VOLUME` on a harmony or a counter-melody too** (Tasks 39,
    62, 68): no level is written on a pass line. The other choice lifts it to full level for an added part.
26. **A singer on its own melody is not held by the room rule** (Task 50): its part keeps the group in front's
    fullness from before the hold. The other choice holds it with that group.
27. **A form of five passes or more still ends on a capital** (Task 7). Spec §1.5 says both "start it again" and
    "the last letter always comes home", and its test list has five passes end on a small letter.
28. **The counter-melody sits in the tune's octave as its singer sings it,** where the main singer's range allows
    (Task 68), so "under the tune" is true in sound.
29. **With no freelancer the lead that sings is a lead and nothing more** (Tasks 41, 42, 53 to 55): not dimmed, no
    singer's lift, no rank of its own, and the sings line reads a dash.
30. **On a harmony or a counter-melody pass the main singer's composition controls stay live,** though they do
    nothing there either (Task 42). The spec's hook reads the tune's singer alone. The other choice has the hook
    read the measure, and the dim then comes and goes by the pass.
31. **The counter-melody moves first and is bounded second** (Task 67): the move against the tune, then the third
    under it. Spec §1.18 gives the two rules without an order.
32. **The reader takes the tune, a letter and the section's written progression** (Tasks 8, 9), where spec §4's
    sketch hands `tuneBar` an idea, a landing and the built chords: a place on paper needs its chord's role and
    key to become a note.
33. **Three readings of §1.4:** a move across a chord change is counted from the new chord's core tone nearest the
    note before (Task 3); B keeps the half close (Task 6); B's octaves are counted from A's first note, so the two
    ideas keep their heights against each other (Task 6).
34. **Before Gate T the tune is heard as written** (Task 20); its development is tested in slice 1 (Task 11) and
    first heard at Gate S, singers (Task 40). The other choice pulls a fullness into the switch.
35. **Readers before writers, and three commits that move pinned worlds** (Tasks 31, 37, 51), each named old to
    new.
36. **The sweep is given each world's roster from Task 44 on,** and the busy run two new counts (Tasks 45, 56):
    the frames a phone leaves the tune's singer out, and the last-chorus-fuller share with the room rule and
    without.
37. **Task 71 drafts five reference lines** where the spec names one (MELODY_SYSTEM.md's): the other four docs
    change too. Each is his to take or leave.
