# Implementation Plan: The Chord Grammar — a world's chords built from rules, in keys of their own

Source spec: [docs/specs/CHORD_GRAMMAR.md](../specs/CHORD_GRAMMAR.md) (written 2026-12-07, awaiting Crawford's
approval). Source intent: [docs/intent/chord-grammar.md](../intent/chord-grammar.md). Roadmap
[102](../todo/roadmap.md#102-the-chord-grammar-a-worlds-chords-built-from-rules-in-keys-of-their-own); Stage 5 of
[plan.md](../todo/plan.md).

**Status (2026-12-11): done.** All four slices merged, slices 3 and 4 as PRs #690 and #691 and Task 40b after them as
#692. Gate R4 closed by Crawford the same day ("i think i'm happy with the sound for now and we can call 40 done"),
Task 40 done with its two strikes, the bridge notes and `bV7` (Results, "Gate R4 decisions"); Gate L passed on his
word on his desktop and his phone (Results, "Gate L"); Task 41 archived roadmap 102 and backlog 7. What was left as it
is stands on roadmap 102's stub.

Before that, from 2026-12-08: slices 1 and 2 merged (PRs #687, #688); slice 3 on `feature/chord-recipe`, Tasks 24 to 29
built (every chord through `voiceChord`, the stone and the twelve rows gone; the ladder from chord tones; the sweep's
reasons and recipe checks; the runs, in Results "Gate R3"), and Task 30 (the system docs and the sheet on the
recipe); Gate R3 read by Crawford and his one strike built, Task 31 (`III7`'s flat nine back; Results "Gate R3
decisions"); his review and PR still to come. Slice 4 begun before that merge, at his word: Task 32 (the dial
read, `songOf` gaining bands, every chord read carrying them) and Task 33 (the bands applied: distance, colours,
key steps, kept odds, breath; `BAND_UNTIL_DIAL` gone), Task 34 (the voice-led back slots, each section's cycle gone
round until it settles), Task 35 (the bridge column: the leaving row on a hold's last bar, the pitch step masked)
and Task 36 (the chord line's ` · leaving` tail, the bridge note in slot 5, Crawford 2026-12-09) and Task 36a (each
chord's slot order drawn, CLAUDE.md's guardrail changed on his word; slots 2 to 4, when they reorder, keep the chord
before's notes in place, his second note the same day) and Task 37 (the sweep's dial columns and band checks, the
leaving rows read as `chordAt` plays them) and Task 38 (the runs and the browser looks, Results "Gate R4") on
`feature/chord-dial`, stacked on `feature/chord-recipe`; then, on his word after Task 38's finding (the back slots
gathered onto one note), CLAUDE.md's guardrail ("the draws its song makes for its slots") and Task 38a (the back
slots kept and picked, built, the sweep rerun into "Gate R4") and Task 38b (passing tones in the back slots, built,
the sweep rerun into "Gate R4"); then, on his word after Task 38b's out-of-key count, Task 38c (a diatonic chord's
passing tones in its key, built, the sweep rerun into "Gate R4"); then Task 39 (the docs, done: the system docs, the
sheet, the spec's "As built" in its §8, roadmap and plan, CLAUDE.md's two reference lines on his word) and Checkpoint
F's checks (all clean, Results "Gate R4"); then, on his word before his Gate R4 read (2026-12-10), CLAUDE.md's
guardrail (the bridge note's raise) and Task 38d (a bridge note raises the plain note on its chord's last two beats,
in place of the leaving row; built, the sweep rerun into "Gate R4"), then Task 39a (the docs brought to it) and
Checkpoint F's checks again (clean); then, opening his Gate R4 read the same day, his first strike: the bridge notes
removed whole (CLAUDE.md's guardrail first, 029c65d3; Task 38e the code, built, the sweep rerun into "Gate R4" and
Checkpoint F's checks again; Task 39b the docs, done; Results "Gate R4 decisions"); then his second, `bV7` struck
from the roles table (Task 40, its first strike, built with the songs re-pinned, the docs and the sweep rerun into
"Gate R4"); then Task 40a (his tool for the read: the pin's band, song and section, and the songs in the console),
the review's items, and Task 40b (no join inside a song fades to nothing), split onto its own branch.
Before that:
Phases 2
to 4 built on `feature/chord-walk` (Tasks 5 to 22), stacked on `feature/chord-sweep` (Phase 1, Tasks 1 to 4);
Checkpoints A to D reviewed with Crawford and his strikes built (Task 23, Results "Gate R2 decisions"). Phase 2 found four things for
him, each in its task's "As built": two moves added so `VI` and `II7` can be reached (Task 5); every pair of keys
shares a chord on the live table, so `keyMove`'s sharing filter excludes nothing (Task 6); a one-chord join is never
written (Task 9); the stone's row mapping corrected for `bIII`, `V7` and `IV` (Task 11). Phase 4's are in Results,
"Gate R2", and Tasks 21 and 22. The plan was written on the spec's defaults (as the
plans of Stages 2, 3 and 4 were) and Crawford then answered the spec's Q1 to Q15 and this plan's Open Questions in
an interview the same day: **every default kept**, §7.1's three assumptions kept, §7.2's A1 to A25 and §7.3's numbers
left as drafted for the gates to strike, the plan's fill-ins (16 to 27) accepted. Minor keys were raised under Q5 and
withdrawn ("no minor key for now at least"). Every code claim here was read on `docs/chord-grammar-intent`
(b1eb3e07, on `main` at c1eefe8e). The spec and this plan are uncommitted on that branch for his commit and PR; the
build starts at Task 1 on `feature/chord-sweep` from `main` once it is merged.

**Six things found while planning, each put to him below.**

- **The walk needs a band before the dial exists.** The spec's `walkOf`, `keyMove` and `connectorOf` all take a band,
  and the dial that gives a section its band is the fourth slice. So the walk slice and the recipe slice run every
  section at one fixed band, `high`, so Gate R2 reads the whole table and every move; the dial slice replaces the
  constant (Open Question 16).
- **The engine's chord read carries no bands.** `stepNotes` reads `chordRowAt(song, measure, { bpm, worldKey, pin })`
  ([AudioEngine.ts:1060](../../src/engine/AudioEngine.ts)), while the env the same step builds for the seats at line
  991 has `bands: currentSongBands()`. Once chords read the dial (spec §1.6), a chord read without bands would be
  Classic's while the section was laid in the theme's. Task 32 hands the bands into the chord read, and into the
  overlay (`HudWorld` has no `bands`) and the song sim (`runSongSim`'s `songOf(env.worldKey, i)`) (Open Question 17).
- **`lifecycleSim.ts` and `busyRun.ts` read no table.** Spec §2 says they "read chord counts from the song, not from
  `PROGRESSIONS`"; neither imports it today (the readers are `songForm.ts`, `hudLines.ts`, `catalogueRun.ts` and
  `spawnSystem.songStart.test.ts`). Nothing is planned for them beyond their tests.
- **The engine test mocks the whole of `harmonySystem`** (`AudioEngine.test.ts`, line 250: `chordRow` returns one fixed
  row). Moving the step to `chordAt(...).notes` moves that mock and the cases that spy on `chordRow` (lines 7459 to
  7706). Task 15 names them; the file is the one that mocks the module.
- **The ladder's chord-tone mask is a recipe-slice change, not a walk-slice one.** Spec §2 lists `companySeats.ts`
  under the walk slice, but `tones` (the mark the ladder skips) exists only from the recipe (spec §0's `recipe` row,
  "the chord-tone mark on each slot, the ladder from chord tones only"). Task 27 puts it there.
- **"Band" is already a word in the code** (`getBand('bpm')`, `SongBands`: a theme's ranges). The dial's low, mid and
  high are named `DialBand` here, so a reader never mistakes one for the other (Open Question 18).

## Overview

Four build branches (spec §6), one a slice, each from `main` once the one before is on it; a read by Crawford (Gate R)
closes each, and the listen (Gate L) follows the fourth. Forty-one tasks in seven phases.

**Slice 1, `feature/chord-sweep`** (Phase 1, Tasks 1 to 4): the sweep's rows, checks and report over today's twelve
rows and twelve progressions, the harness that writes `scripts/sketch/out/chord-sweep.md`, the ignored folder, the
doc line. **Gate R1:** he reads today's songs on paper, as a baseline for the three reads after.

**Slice 2, `feature/chord-walk`** (Phases 2 to 4, Tasks 5 to 23): the roles table and the keys, pure; the walk, the key
move, the written form, the joins and the connectors, the transposition stepping stone; then the form on walks: the
shapes without their small sections, `songOf` on keyed walks with the deal gone, the joins laid into the song,
`chordAt` in place of `chordRowAt`, the pin's new form, the chord line; the run's rows, the sweep's new columns, the
runs, the sheet and the docs. **Gate R2:** the read that judges the table and the joins. From Task 13 every world's
songs change.

**Slice 3, `feature/chord-recipe`** (Phase 5, Tasks 24 to 31): spelling, the five recipes, every chord built through
`voiceChord` and the stone and the twelve rows removed, the ladder from chord tones, the sweep's reason on every slot,
the docs. **Gate R3:** the voicings.

**Slice 4, `feature/chord-dial`** (Phase 6, Tasks 32 to 40): the dial read once a section in the theme's bands and
`songOf` gaining bands, the bands on distance, colours, key moves and breath, the voice-led back slots, the bridge
column and the leaving row, the overlay's tail, the sweep's last columns, the browser runs, the docs, CLAUDE.md's
sentence on his word. **Gate R4:** the bands and the bridge notes.

**After all four are on `main`** (Phase 7): **Gate L**, the twenty-minute listen on the three preset worlds, then
Task 41, the archive.

Nine places stop for Crawford: Gates R1 to R4, each slice's merge, and Gate L.

## Architecture Decisions

Where a decision departs from the spec's §2, §4 or §6 (whose names and order are "provisional; the plan pins them"),
it says so. Each is Claude's unless it names his word.

- **Four branches in the intent's order, with the stepping stone (Q1's default).** Slice 1 is small on purpose: the
  sweep over today's tables gives him a baseline read and proves the harness before any music moves.
- **One fixed band until the dial.** `songOf` hands `'high'` to every walk, key move and join on slices 2 and 3 (a
  named constant, `BAND_UNTIL_DIAL`, with a comment naming Task 33, which removes it). High admits every role and
  move, so Gate R2 reads the whole table; it also moves keys the most (up to three steps, kept 2 in 3) and breathes
  the least (0.1), which Gate R2's tallies will show and R4's correct. Mid was the other choice (Open Question 16).
- **The grammar is three pure modules and one constants block.** `src/data/chordRoles.ts` holds the table (`ROLES`,
  `KEYS`, `BRIDGE_NOTES`, the `Role`, `KeyName`, `Quality`, `DialBand` types) and nothing that computes.
  `src/engine/chordWalk.ts` holds the keys' arithmetic, the walk, the written form and the joins. `harmonySystem.ts`
  keeps the recipe, the spelling, the ladder and the pitch step. The numbers of spec §7.3 go in
  `src/constants/index.ts` under one heading, as the catalogue's did.
- **A fixture table is a parameter.** `walkOf` and `connectorOf` take the table as their last argument, `ROLES` by
  default, so the spec's fixture cases (a table with no cycle, a join that needs `lifted` or `borrowed`) run on a
  table of their own and never on a struck row.
- **The setlist's draws stay on the key; the songs are memoised on the key and the bands.** `setlistOf` (size, the
  shapes' order, each slot's passes, ending and doubling) reads no bands and keeps its one memo. The walks, keys,
  joins and chords of a song are built on top from the walk and join streams, and that build is memoised on
  `worldKey` and the bands' values (spec §1.6's "keyed on the world's key and the bands"), from Task 32; until then
  on the key alone. A pinned song is built on each read, as today.
- **The deal goes at Task 13, whole.** `dealOf`, `dealtFor`, the per-type shuffles, `Deal`, `DIFFER_IN_A_SONG`,
  `rowsOf`, `PROGRESSIONS` and the `Progression` type, with `songForm.test.ts`'s `dealOf` describe, the
  `PROGRESSIONS` describe in `songTables.test.ts`, the deal rows of `catalogueRun.ts` and their test. The setlist's
  stream then draws the size and the shapes' order and stops: that moves every world's setlist draws after the
  order, so every slot's passes, ending and doubling redraw too. One commit, every moved pin named.
- **The stepping stone is six lines of mapping and one transpose.** `stoneChord(role, key, before?)` in
  `chordWalk.ts`: a role's row in C (`I` 0, `Isus` 1, `ii7` 2, `V` 4, `vi7` 5, `bVII` 6, `bVI` 8, `bIII` 9, `V7` row
  3 with its F replaced by G's own notes, and three rows written for `iii7`, `VI` and `II7` by the catalogue sheet's
  voicing rule), transposed by `transposeRow(row, semitones, key)`, spelt by the key's side alone (sharp keys sharps,
  flat keys flats). The spec's full spelling rule (§1.10) is the recipe's, Task 24, written once; the stone's
  simpler rule is enough for a read and goes with it. `BuiltChord.from` on a stone chord ends ` · row 4 transposed
  +9`, which the sweep prints.
- **`chordAt` is `chordRowAt` renamed and widened.** `chordAt(song, measure, env): BuiltChord & { leaving: boolean }`
  keeps `chordRowAt`'s shape (the section's chord by the hold, the held chord in the break, the forecast past the
  section, the first chord before the first bar) and returns the built chord; `leaving` is false until Task 35.
  `chordRowAt` is removed in the same task (Task 15), with its describe moved over. With no song it returns `I` in C
  at the stone's voicing (Task 15) and then the recipe's (Task 26): what row 0 is today.
- **A connector is a `SongSection` with `connector` set,** its type one of the four small names by spec §1.7, its
  `written` the connector's key and roles (the key it is read in: the leaving key, switching to the arriving where
  the path switched, so one connector may hold two keys; `Written` gains `keys?` only if the read needs it, see Task
  14), `passes` 1. It sits in `song.sections` between the two it joins, so `layFresh` lays it as a borrower by
  `CAST_ROWS` and `sectionMapsOf` counts its chords, with no new case anywhere. `sectionTypeOf`, `openingAt` and the
  cast read it as they read a small section today.
- **The label is the alike rules' unit.** `labelOf(type, written)` is what `sameSong` compares (with the ending and
  the passes) and what "verse, chorus and bridge differ" compares by `written.roles` joined with a space, key
  ignored. No seed or row number is compared anywhere.
- **The pin keeps its parser and changes its reader.** `parsePinParam` splits at the first colon, as today, so
  `verse:A:I-ii7-V-I` keeps `verse` and `A:I-ii7-V-I`; `parseWritten` in `chordWalk.ts` reads the rest. A connector
  type pinned is a forced connector at every join whose name it is. An illegal typed move is played and named by
  `pinFaults` (Q12's default), which the start hands to `devWarn` as today. `firstShapeFor` picks the first shape in
  the tables' order whose sections or whose joins hold every pinned type.
- **The ladder takes a mask.** `chordLadder(notes, tones?)` skips a slot whose `tones` entry is false; with no mask,
  today's behaviour. `chairSlot`, `chairEvents` and `melodyRegistry`'s seated bar take `tones` beside `palette` and
  its memo key carries it; `stepNotes` hands `chordAt(...).tones` through. In the recipe slice every tone is true,
  so the mask is proven on a fixture and bites at Task 35.
- **The bands reach every chord read.** `chordAt`'s env in `stepNotes` gains `bands: currentSongBands()` (the seats'
  env at line 991 already has it); `HudWorld` gains `bands` and `AudioDebugHud.tsx` hands `currentSongBands()` in;
  `runSongSim` hands its `bands` to `songOf`. A read with no bands is Classic's, as `layingOf` has it.
- **The sweep reads the song, never the tables.** `chordSweep.ts` builds its rows from `songOf`'s sections (`written`,
  `chords`, `connector`, each chord's `from`, `notes`, `tones`, `leaving`), so each slice's new columns are new fields
  read, and the checks are functions of a song (`sweepChecks(song)`) the tests run on fixtures. On slice 1 it reads
  `progressionId` and `chordRow` and is rewritten at Task 19, as the spec expects.
- **The harness is the sweep's one impure line.** `scripts/sketch/chordGrammar.harness.ts` calls `sweepWorlds`,
  writes the file with `node:fs` and prints the tallies; it asserts nothing and `npm test` never runs it
  (`vitest.sketch.config.ts`'s include). `scripts/sketch/out/.gitignore` ignores the folder's contents but itself.
- **Pins move in the commit that moves them,** named old to new. Three tasks move pinned rows across the song files:
  Task 13 (every world's songs), Task 26 (every chord's notes), Task 33 (the bands on every walk). Tasks 12 and 14
  can move some; each says so.
- **No perf gate; the cost is reported** (A25): `songOf`'s time for an opener and a setlist with chords built, and
  `chordAt`'s beside `chordRowAt`'s, in µs, at Tasks 20, 29 and 38.
- **Names, pinned:** `KeyName`, `Quality`, `Role`, `DialBand`, `ROLES`, `KEYS`, `BRIDGE_NOTES` in `chordRoles.ts`;
  `Written`, `BuiltChord`, `SongSection.written`, `SongSection.chords`, `SongSection.connector` in `types/song.ts`;
  `sharesChord`, `fifthsBetween`, `keyMove`, `walkOf`, `connectorOf`, `breathOf`, `connectorTypeOf`, `parseWritten`,
  `labelOf`, `stoneChord`, `transposeRow` in `chordWalk.ts`; `spellChord`, `chordScale`, `voiceChord`,
  `chordLadder(notes, tones?)` in `harmonySystem.ts`; `songOf(worldKey, songIndex, pin?, bands?)`, `chordAt`,
  `dialOf`, `bandOf` in `songForm.ts`; `sweepWorlds`, `sweepSong`, `sweepChecks`, `sweepTallies`, `formatSweep` in
  `chordSweep.ts`; `DIAL_BANDS`, `DISTANCE_BY_BAND`, `COLOURS_BY_BAND`, `KEY_STEPS_BY_BAND`, `KEY_KEPT_ODDS`,
  `BREATH_ODDS_BY_BAND`, `WALK_CHORDS`, `WALK_REDRAWS_MAX`, `INTRO_VARIANT_ODDS`, `OUTRO_VARIANT_ODDS`,
  `BAND_UNTIL_DIAL` (removed at Task 33) in `constants/index.ts`, as spec §7.3 names them.

## Dependency Graph

```
SLICE 1  feature/chord-sweep
Task 1 (the sweep's rows and checks, today's tables)
        │
Task 2 (the report and the tallies)
        │
Task 3 (the harness, the ignored folder, sketch:chords)
        │
Task 4 (SONG_SYSTEM.md's runs section; the spec's status)
  Checkpoint A = Gate R1 (stop) ── his PR ── merge

SLICE 2  feature/chord-walk

PHASE 2  the grammar, pure
Task 5 (the roles table, the keys, the constants)
        │
        ├── Task 6 (keys: sharesChord, fifthsBetween, keyMove)
        ├── Task 7 (walkOf)
        ├── Task 8 (parseWritten, labelOf)
        ├── Task 9 (connectorOf — needs 6, 7)
        ├── Task 10 (breathOf, connectorTypeOf — needs 9)
        └── Task 11 (the stone: stoneChord, transposeRow)
  Checkpoint B

PHASE 3  the form on walks
Task 12 (types/song.ts, songTables.ts: Written, BuiltChord, the shapes reshaped)
        │
Task 13 (songOf on keyed walks; the deal and PROGRESSIONS go; sameSong on labels — needs 7, 8, 11, 12)
        │
Task 14 (the joins laid into the song — needs 9, 10, 13)
        │
        ├── Task 15 (chordAt replaces chordRowAt; stepNotes — needs 14)
        ├── Task 16 (the pin's new form — needs 14)
        └── Task 17 (the chord line and the pin tail — needs 15, 16)
  Checkpoint C

PHASE 4  the numbers, the sweep, the docs
Task 18 (catalogueRun's deal rows go; the always-on rows on the new form — needs 14)
Task 19 (the sweep's walk columns and tallies — needs 14, 17)
        │
Task 20 (the runs: the sweep, the song run, the cost — needs 18, 19)
        │
Task 21 (CHORD_GRAMMAR_SHEET.md; CATALOGUE_SHEET.md at his word)   Task 22 (the four docs)
        └───────────────────────┬──────────────────────────────────────┘
  Checkpoint D = Gate R2 (stop) ── Task 23 (his strikes, pinned) ── his PR ── merge

SLICE 3  feature/chord-recipe

PHASE 5  the recipe
Task 24 (spellChord, chordScale)
        │
Task 25 (voiceChord: the five recipes, the colours, plain back slots)
        │
Task 26 (every chord through voiceChord; the stone and the twelve rows removed)
        │
        ├── Task 27 (chordLadder(notes, tones); the chairs and the step hand tones through)
        └── Task 28 (the sweep's reason on every slot; the scale and spelling checks)
                │
Task 29 (the runs) ── Task 30 (HARMONY_SYSTEM.md, MELODY_SYSTEM.md, the sheet)
  Checkpoint E = Gate R3 (stop) ── Task 31 (his strikes, pinned) ── his PR ── merge

SLICE 4  feature/chord-dial

PHASE 6  the dial
Task 32 (dialOf, bandOf; songOf gains bands; every chord read carries them)
        │
Task 33 (the bands applied: distance, colours, key steps, kept odds, breath; BAND_UNTIL_DIAL goes)
        │
Task 34 (the voice-led back slots)
        │
Task 35 (the bridge column: the leaving row, gated by band and hold; chordAt.leaving; the mask bites)
        │
        ├── Task 36 (the chord line's leaving tail)
        └── Task 36a (the slot order drawn; CLAUDE.md's guardrail first, on his word; Crawford 2026-12-09)
                │
        Task 37 (the sweep's dial columns and band checks)
                │
Task 38 (the runs, the browser)
        │
Task 38a (the back slots kept and picked; the guardrail first, on his word; Crawford 2026-12-09)
        │
Task 38b (passing tones in the back slots)
        │
Task 38c (a diatonic chord's passing tones in its key; Crawford 2026-12-09) ── Task 39 (SONG_SYSTEM, HARMONY_SYSTEM,
                                               the sheet, PROCEDURAL_GENERATION, ROBOT_LIFECYCLE, CLAUDE.md on his
                                               word, the spec's As built)
        │
Task 38d (the bridge note raises the plain note on the last two beats; the guardrail first, on his word; Crawford
        │  2026-12-10)
Task 39a (the docs brought to Task 38d; CLAUDE.md's reference lines on his word)
  Checkpoint F = Gate R4 (stop) ── Task 40 (his strikes, pinned) ── his PR ── merge

PHASE 7  after all four are on main
  Gate L (stop) ── Task 41 (the archive: roadmap 102, backlog 7, roadmap 101's Open list)
```

Independent of each other: Tasks 6, 7, 8 and 11; Tasks 15 and 16; Tasks 18 and 19; Tasks 21 and 22; Tasks 27 and
28; Tasks 36 and 36a.

## Task List

Every task names its **Proof**: **RED test** for behaviour (a test that imports or renders the code and fails first),
**Look** for something seen in the browser, **Read** for docs, **Run** for a measurement, **Ear** for Crawford's gate.
Only a RED-test task lists a `*.test.ts` it adds to. No file-text tests (CLAUDE.md). Where a case passes on its first
run (a test added over code already there), it is proven by a hand-run mutant, named in the commit. Where the spec
names a mutant (§5.1), its task runs it by hand and names it too. One commit per task, in the repo's voice, ending
with the session's attribution line. Every task's verification ends with `npm run build:types` and `npm run lint`
clean; it is not repeated below.

**The song files** are the tests that read a drawn or laid song, so a change to what a world plays can move a pin in
any of them: `src/engine/songForm.test.ts`, `songMap.test.ts`, `sectionGroups.worlds.test.ts`,
`companySeats.worlds.test.ts`, `AudioEngine.test.ts`, `src/systems/robotSystems.test.ts`,
`spawnSystem.songStart.test.ts`, `lifecycleSim.test.ts`, `catalogueRun.test.ts`, `busyRun.test.ts`,
`workLoop.integration.test.ts` and `src/components/debug`. A task that says "the song files pass" runs all of them.

**The focused tests** (spec's execution commands):
`npx vitest run src/data/chordRoles.test.ts src/engine/harmonySystem.test.ts src/engine/chordWalk.test.ts src/engine/songForm.test.ts src/data/songTables.test.ts src/engine/companySeats.test.ts src/engine/AudioEngine.test.ts src/systems/chordSweep.test.ts src/utils/debugParams.test.ts src/components/debug/hudLines.test.ts src/systems/catalogueRun.test.ts src/systems/lifecycleSim.test.ts`.

## Slice 1: `feature/chord-sweep`

## Phase 1: The sweep on today's tables

- [x] **Task 1: `src/systems/chordSweep.ts` — the sweep's rows and checks, on today's tables**

  **Description:** A new pure module. `sweepSong(worldKey, songIndex)` gives a song's rows: its shape id and ending,
  and for each section its type, its label (today the progression id), its passes, and one row a chord with the
  eight notes of `chordRow(row)` and a reason a slot, "as written": slots 0 to 2 `skeleton`, 3 and 4 `colour`, 5 to 7
  `back`. `sweepWorld(worldKey)` is the opener and the setlist's songs. `sweepChecks(song)` runs the checks that
  already hold on a song's rows and lists each failure by world, song, section and chord: eight names a row, each a
  letter with only sharps or only flats after it; four to six distinct notes; every row a real row of the table. All
  from `songOf` and `chordRow`; no store, no clock. No caller yet.

  **Proof:** RED test — `src/systems/chordSweep.test.ts`: `sweepSong` (a missing export first) on Kryndara's opener
  gives five sections whose labels are its progression ids and whose rows are `chordRow` of its chords.

  **Acceptance criteria:**
  - [x] On world `12:68`, song 0 has the opener's five sections in order, each row's notes equal to `chordRow` of
        the progression's row at that chord, with `skeleton`, `colour`, `back` on slots 0 to 2, 3 to 4 and 5 to 7.
  - [x] `sweepWorld` gives `1 + setlistSize` songs, and the same key gives the same rows whichever is asked first.
  - [x] `sweepChecks` lists nothing on any of the 121 grid worlds, and on a fixture song with a row of seven notes,
        a row mixing `#` and `b`, and a row of three distinct notes it lists exactly those three, each naming its
        section and chord.
  - [x] Mutant: the distinct-note check counting slots, not pitch classes (fails the fixture case).

  **Verification:**
  - [x] `npx vitest run src/systems/chordSweep.test.ts` passes.

  **Dependencies:** None.

  **Files:** `src/systems/chordSweep.ts`, `src/systems/chordSweep.test.ts`

  **Estimated scope:** S (one new module and its test)

  **As built:** the spelling check reads each name (a letter, then only sharps or only flats), not each row: row 11
  (E7) holds `G#` and `Bb` together, so a row-wide "one kind of accidental" would list every `turn-home` bridge and
  break "lists nothing on the 121 worlds". The row-wide rule is the recipe's (spec §1.10, Task 24). The fixture's
  mixed case is the name `G#b`. Fifteen mutants killed, the plan's two readings of "counting slots" among them (names
  for pitch classes; the slot count).

- [x] **Task 2: `chordSweep.ts` — the report and the tallies**

  **Description:** `formatSweep(worlds)` prints the sweep as spec §1.15's shape: a heading a world (its coordinates),
  a line a song (`song 1 · two-verses · ending outro`), a line a section (its label and passes), one line a chord
  (the chord's place, its notes, the reasons joined with ` · `), then the checks' failures by world and the tallies.
  `sweepTallies(worlds)` counts, today: distinct labels by section type over the worlds and how many songs of the
  type each is in (the "no label in more than 5 % of its type's songs" line of §5.5), and the checks' failures. The
  roles histogram, connectors, key changes and fallbacks are columns Task 19 adds; the shape of the tallies object
  leaves room for them.

  **Proof:** RED test — `chordSweep.test.ts`: `formatSweep` on one fixture world prints a section line and its chord
  lines in the spec's order; `sweepTallies` counts a fixture's labels.

  **Acceptance criteria:**
  - [x] A fixture world of one song prints the song line, then each section's line, then its chords, each chord's
        reasons in slot order; the tallies follow the last world.
  - [x] Over two fixture worlds sharing one chorus label, that label's share of chorus songs is 100 %, and a label
        in one is 50 %.
  - [x] Nothing in the report is read from a store or the clock; the function is deterministic on its input.

  **Verification:**
  - [x] `npx vitest run src/systems/chordSweep.test.ts` passes.

  **Dependencies:** Task 1.

  **Files:** `src/systems/chordSweep.ts`, `src/systems/chordSweep.test.ts`

  **Estimated scope:** S

  **As built:** `sweepWorlds(keys)` (the harness's entry) came in here, a map of `sweepWorld`. A song counts once for a
  type and once for a label however many of its sections play them; the types are listed in the song form's order.
  The report is a world's `## x:y` heading, `song N · shape · ending E`, a section line (`type · label · N passes`,
  then `doubled` or `ending thin|fade`), a chord line (`place  row R  notes  reasons`), then `## Checks` (or "None
  failed.") and `## Tallies` (the counts, the failed checks by check, a row a type: songs, labels, the most shared
  label and its share against 5 %). Seventeen mutants killed; one (the types in first-seen order) survived the first
  fixture and was killed by playing a song's sections backwards.

- [x] **Task 3: `scripts/sketch/chordGrammar.harness.ts`, `scripts/sketch/out/.gitignore`, `package.json` — `npm run sketch:chords`**

  **Description:** The harness, after `songRun.harness.ts`'s pattern (one `it`, no assertion): `sweepWorlds` over the
  three preset worlds (Kryndara `12:68`, Vessport Null `-84:131`, Halcyon Drift `143:-57`) and the first hundred of
  `SIM_SEED_COORDS`, under Classic's bands at 100 BPM (a hold of 2; the tempo matters only from Task 35 and is
  named now), writes `formatSweep`'s text to `scripts/sketch/out/chord-sweep.md` with `node:fs` (making the folder)
  and prints the tallies to the console. `scripts/sketch/out/.gitignore` holds `*` and `!.gitignore`. `package.json`
  gains `"sketch:chords": "vitest run --config vitest.sketch.config.ts scripts/sketch/chordGrammar.harness.ts"`.
  `tsconfig.sketch.json` already includes `scripts/sketch`.

  **Proof:** Run — `npm run sketch:chords` writes the file and prints the tallies; the file opens and reads as the
  spec's shape. No test: a harness asserts nothing and `npm test` never includes it.

  **Acceptance criteria:**
  - [x] `npm run sketch:chords` exits 0, writes `scripts/sketch/out/chord-sweep.md`, and `git status` shows nothing
        new under `scripts/sketch/out/` but the `.gitignore` itself.
  - [x] The file holds 103 worlds, each with its opener and setlist; the console shows the tallies.
  - [x] `npm test` does not run the harness (`vitest.config.ts`'s include never matches a `*.harness.ts`).

  **Verification:**
  - [x] The Run above, its tallies copied into Results under "Gate R1".
  - [x] `npm run build:types` includes the sketch tsconfig and is clean.

  **Dependencies:** Task 2.

  **Files:** `scripts/sketch/chordGrammar.harness.ts`, `scripts/sketch/out/.gitignore`, `package.json`

  **Estimated scope:** S

  **As built:** the file is 15,677 lines (103 world headings, then `## Checks` and `## Tallies`); the sweep takes
  0.1 s. The console prints the report's `## Tallies` part. Classic's bands and 100 BPM are named in the file's
  heading and not read: `songOf` takes no bands until Task 32. The run passes through both of the suite config's
  projects (node and jsdom), so the harness runs twice and writes the same file twice; every `sketch:*` harness
  shares that config, so it is left as it is.

- [x] **Task 4: `docs/SONG_SYSTEM.md` — the sweep under "The runs and the gates"; the spec's status**

  **Description:** A short entry under `## The runs and the gates`: what `npm run sketch:chords` prints, where it
  writes, and that it is the read before the listen (roadmap 102). The spec's Status paragraph names the branch and
  that slice 1 is built. Nothing else moves until the walk slice.

  **Proof:** Read — human review. No test file.

  **Acceptance criteria:**
  - [x] The doc names the command, the file path and the worlds as the harness has them (spot-checked against
        Task 3's source).

  **Verification:**
  - [x] Manual review; links resolve.

  **Dependencies:** Task 3.

  **Files:** `docs/SONG_SYSTEM.md`, `docs/specs/CHORD_GRAMMAR.md`

  **Estimated scope:** XS (docs only)

### Checkpoint A = Gate R1: today's songs on paper (stop)
- [x] `npm run build:types`, `npm run lint`, `npm test` clean (full suite; note backlog 66's worker timeout apart from
      a failing test). 2026-12-07, at 8c485861: types clean; lint 0 errors (4 old `react-refresh` warnings); the full
      suite 15,839 passed, 1 skipped, and backlog 66's three load timeouts, none in a file this branch touches: the
      unhandled `onTaskUpdate` timeout, a module `fetch` timeout that failed `FleetParamsScreen.test.tsx` to load,
      and a 5 s timeout in one `globalAudioSeed.test.ts` case. Both files pass alone (306 of 306).
- [x] `npm run sketch:chords` run on the branch; the file is his to read: today's twelve progressions as rows,
      "as written", for the three presets and a hundred worlds. He reads as much as he likes; this read strikes
      nothing (there is no table of rules yet) and sets the baseline the three later reads are against.
- [x] Reviewed with Crawford (2026-12-08, at Gate R2); his PR; merge before slice 2 branches.

---

## Slice 2: `feature/chord-walk`

## Phase 2: The grammar, pure

- [x] **Task 5: `src/data/chordRoles.ts`, `src/constants/index.ts` — the roles table, the keys and the first-cut numbers**

  **Description:** The table as spec §1.4 drafts it, in spec §4's shape: `KeyName` and `KEYS` (the twelve, flats for
  the black keys, in rising order from C), `Quality`, `Role` (`name`, `degree` in semitones above the tonic,
  `quality`, `distance`, `sections`, `next`, `ends`), `ROLES` (thirteen rows), `BRIDGE_NOTES` keyed `` `${from}>${to}` ``
  (the three first cuts: `IV>V` `['#4']`, `V>vi7` `['#5']`, `I>ii7` `['#1']`), and `DialBand = 'low' | 'mid' | 'high'`.
  `roleOf(name)` reads a row by name, undefined for a name the table lacks (read by value, so `constructor` is not a
  role). In `constants/index.ts`, under one heading naming the spec: `DIAL_BANDS` (`{ low: [0, 33], mid: [34, 66],
  high: [67, 100] }`), `DISTANCE_BY_BAND` (1, 2, 3), `COLOURS_BY_BAND` (`[1]`, `[1, 2]`, `[2]`), `KEY_STEPS_BY_BAND`
  (0, 1, 3), `KEY_KEPT_ODDS` (2/3), `BREATH_ODDS_BY_BAND` (0.4, 0.25, 0.1), `WALK_CHORDS` (verse and chorus `[4, 8]`,
  bridge `[4, 4]`, connector `[2, 4]`, own intro `[3, 4]`, own outro `[4, 4]`), `WALK_REDRAWS_MAX` (20),
  `INTRO_VARIANT_ODDS` and `OUTRO_VARIANT_ODDS` (0.75), `BAND_UNTIL_DIAL` (`'high'`, with a comment naming Task 33).
  The table's rows are a first cut (spec §7.1's third); the test holds what every table must, not the rows.

  **Proof:** RED test — `src/data/chordRoles.test.ts`: `ROLES` (a missing export first), then the table's
  invariants, each run on the live table.

  **Acceptance criteria:**
  - [x] Every role's `name` is its own; every name in every `next` list and in every `BRIDGE_NOTES` key is a role,
        and every bridge key's move is one the table allows.
  - [x] Every role is reachable from every other within three moves (the connector search can always finish);
        no role lists itself as its own next.
  - [x] For each of intro, verse, chorus, bridge and outro, at least one role tagged for it has distance 0 or 1
        (a low-band walk can always start), and at least one tagged role at distance 0 or 1 has a next within the
        tag and the band (a low-band walk can always move).
  - [x] The four `ends` roles exist and `I` is one; `KEYS` has twelve names, none holding `#`; every `degree` is 0
        to 11 and no two roles share a degree and a quality.
  - [x] Mutant: a `next` entry misspelt (`ii7` → `ii`) fails the first case.

  **Verification:**
  - [x] `npx vitest run src/data/chordRoles.test.ts` passes.

  **Dependencies:** None.

  **Files:** `src/data/chordRoles.ts`, `src/data/chordRoles.test.ts`, `src/constants/index.ts`

  **Estimated scope:** S (one table, one constants block, one test)

  **As built:** the spec's first-cut table failed its own reachability case on the first run: no role listed `VI`
  or `II7` as a next, so neither could be reached from anywhere. Two moves added, `I → VI` and `vi7 → II7` (spec
  §1.4 updated, for Gate R2 to strike); every other row as drafted. `DrawnType` (the five types a walk is drawn for)
  is exported beside `Role` for its `sections`. The mutant (`ii7` → `ii` in `Isus`'s next) failed the next-names
  case.

- [x] **Task 6: `src/engine/chordWalk.ts` — the keys: `sharesChord`, `fifthsBetween`, `keyMove`**

  **Description:** A new pure module. `chordsOf(key)` lists the table's roles in `key` as `{ root, third }` pitch
  classes (the third from the quality: minor for `minor7`, the fourth for `sus`). `sharesChord(a, b)` is true when
  some chord of `a` has the root and third of some chord of `b` (spec §1.7, A9). `fifthsBetween(a, b)` is the
  shortest way round the circle of fifths, 0 to 6. `keyMove(before, band, rand)`: `low` keeps; `mid` and `high` keep
  on a draw under `KEY_KEPT_ODDS`, else an even pick among the keys within `KEY_STEPS_BY_BAND[band]` steps that
  share a chord with `before`, `before` itself excluded; with none, kept. Two draws when a move is possible, one
  when it is not, so a stream's later draws stay in step.

  **Proof:** RED test — `src/engine/chordWalk.test.ts`: `sharesChord` (a missing export first): C and G share
  (C major is `I` in C and `IV` in G); C and F♯ do not.

  **Acceptance criteria:**
  - [x] `sharesChord` is symmetric; every key shares with its neighbours a fifth away; `C` and `Gb` share no chord.
  - [x] `fifthsBetween('C', 'G')` is 1, `('C', 'Gb')` 6, `('C', 'F')` 1, `('A', 'A')` 0.
  - [x] `keyMove` at `low` returns `before` on any draw; at `mid` the result is `before` or one step away and
        shares a chord; at `high` at most three steps; over 3,000 draws at `mid` the key is kept between 60 % and
        73 %.
  - [x] Mutants: `KEY_STEPS_BY_BAND` ignored (a mid move of two steps); the sharing test dropped (a move to a key
        that shares nothing, on a fixture table of one role).

  **Verification:**
  - [x] `npx vitest run src/engine/chordWalk.test.ts` passes.

  **Dependencies:** Task 5.

  **Files:** `src/engine/chordWalk.ts`, `src/engine/chordWalk.test.ts`

  **Estimated scope:** S

  **As built:** one criterion could not hold. On the live table **every pair of the twelve keys shares a chord** by
  spec §1.7's rule (root and third, over all thirteen roles): the borrowed roles tie far keys together (C's `bIII`,
  E♭, is G♭'s `VI`; C's `bVI`, A♭maj7, has the root and third of G♭'s `II7`, A♭7). So "`C` and `Gb` share no
  chord" and "C and F♯ do not" are false, and the sharing filter in `keyMove` excludes nothing today: the band's
  steps alone decide. The rule is built as the spec writes it and proven on fixture tables (one role, where no two
  keys share; `I` with `vi7`, where C major and Cm7 share a root and not a third). Whether "shares a chord" should
  read only a key's own chords (distance 0 and 1) is put to Gate R2. `chordsOf(key, table)` is exported (the
  connector reads it). `keyMove` and `sharesChord` take the table as a last argument, as `walkOf` does. Mutants
  killed: the steps ignored, the sharing dropped, root-only comparison, a second draw taken when no move is possible,
  the kept odds flipped.

- [x] **Task 7: `chordWalk.ts` — `walkOf`, a section's roles on a seed**

  **Description:** `walkOf(type, key, band, count, cycle, rand, table = ROLES): Written` as spec §1.5: the first chord
  an even pick among the roles tagged for `type` (a connector: any role) within `DISTANCE_BY_BAND[band]`; each next
  an even pick among the previous role's `next` that are tagged and within the band, never the previous role itself;
  with `cycle`, the last chord picked among those that follow the one before it *and* list the first; if that set is
  empty the walk is drawn again from the same `rand`, up to `WALK_REDRAWS_MAX`, then `I IV V I` is returned with
  `fallback: true` on the result. `key` is carried into the `Written`. The caller handles "verse, chorus and bridge
  differ" (Task 13). The band the type's walk and connectors use is handed in; it is `BAND_UNTIL_DIAL` until Task 33.

  **Proof:** RED test — `chordWalk.test.ts`: `walkOf` (a missing export first): every move of a thousand verse walks
  at `high` is in the table.

  **Acceptance criteria:**
  - [x] Over 1,000 seeded walks of each type at each band: every move is in `next`; no chord repeats its
        predecessor; every role is tagged for the type and within the band; `written.roles.length` is `count`.
  - [x] With `cycle`, the last role lists the first in every walk; without it, not required.
  - [x] On a fixture table whose roles never cycle, the result is `I IV V I` with `fallback` after exactly
        `WALK_REDRAWS_MAX` redraws (counted by the draws consumed).
  - [x] The same seed gives the same walk; two seeds differ somewhere in a thousand.
  - [x] Mutants: the band ignored (a `bVI` in a low verse); the predecessor allowed (`I I`).

  **Verification:**
  - [x] `npx vitest run src/engine/chordWalk.test.ts` passes.

  **Dependencies:** Task 5.

  **Files:** `src/engine/chordWalk.ts`, `src/engine/chordWalk.test.ts`

  **Estimated scope:** S

  **As built:** `Written` (`key`, `roles`) moved forward from Task 12 into `types/song.ts`, since `walkOf` returns
  one; Task 12 adds `BuiltChord` and the section fields. The return is `Written & { fallback?: true }`. A try is
  drawn again on any chord with nowhere to go inside the band and tag, not only at the cycle's last chord, under the
  same bound. Over 27,000 walks on the live table (nine types, three bands, two to eight chords, half of them cycles)
  none fell back. The fallback `I IV V I` is four chords whatever the count asked, and as a cycle it repeats `I`
  across the pass; both as spec §1.5 writes it. The "same seed, other seeds" case: over a thousand seeds a six-chord
  high chorus gave more than a hundred walks. Mutants killed: the band ignored, the predecessor allowed (on a fixture
  that lists a role as its own next: the live table never does, so the filter guards a fixture only), the cycle
  dropped, one redraw fewer, the tags ignored, connectors read as drawn types, a dead end falling back at once.

- [x] **Task 8: `chordWalk.ts` — the written form: `parseWritten`, `labelOf`, `pinFormOf`**

  **Description:** `parseWritten('A:I-ii7-V-I')` gives `{ key: 'A', roles: ['I', 'ii7', 'V', 'I'] }`; undefined when
  the key is not in `KEYS`, any role is not in the table, the roles are empty, or there is no colon. `labelOf(type,
  written)` is `` `${type} in ${key} · ${roles.join(' ')}` `` (`verse in A · I ii7 V I`); `pinFormOf(type, written)`
  is `verse:A:I-ii7-V-I`, so a label on the overlay can be typed back as a pin. Pure strings.

  **Proof:** RED test — `chordWalk.test.ts`: `parseWritten` (a missing export first) round-trips through
  `pinFormOf`.

  **Acceptance criteria:**
  - [x] `parseWritten(pinFormOf(type, w).slice(type.length + 1))` is `w` for every key and a sample of roles.
  - [x] `H:I-V`, `A:I-ix`, `A:`, `A`, `:I` give undefined; `a:I-V` gives undefined (case as written).
  - [x] `labelOf('chorus', { key: 'Eb', roles: ['vi7', 'IV'] })` is `chorus in Eb · vi7 IV`.

  **Verification:**
  - [x] `npx vitest run src/engine/chordWalk.test.ts` passes.

  **Dependencies:** Task 5.

  **Files:** `src/engine/chordWalk.ts`, `src/engine/chordWalk.test.ts`

  **Estimated scope:** XS

  **As built:** also undefined: an empty role (`A:I--V`, `A:-I`), a sharp key (`C#:I`), an inherited name
  (`A:constructor`). Mutants killed: the key read case-blind, the roles unchecked, the label joined with dashes.
  Equivalent: the no-colon guard dropped (the text less its last character is then read as the key, and no role name
  starts with a key's letter, so it still parses to undefined); the guard is kept, since that is an accident of the
  names.

- [x] **Task 9: `chordWalk.ts` — `connectorOf`, the join between two sections**

  **Description:** `connectorOf(leaving, from, arriving, to, band, rand, table = ROLES)` as spec §1.7, where `leaving`
  and `arriving` are concrete chords (`{ root, quality }` pitch class and quality, read off a role in its key by
  `concrete(role, key)`): **direct** (undefined) when the table read in `to` (L named as a role of `to` where it is
  one) or in `from` (F named as a role of `from` where it is one) has a move L → F; else **needed**: a breadth-first
  search from L read in `from` over moves within the band, 2 to 4 chords long, a chord that is a role in both keys
  allowed to switch the reading to `to`, ending on a chord with a direct move to F in `to`; among the shortest paths
  an even pick on `rand`; none inside the band → the band lifted to 3 and `why: 'lifted'`; none at four chords →
  `borrowed`: `V7` of `to` when F is its `I`, else the arriving section's last two roles (handed in as
  `arrivingTail`). The result is `{ written, why }` where `written.key` is the key the path is read in at its end and
  `written.roles` are the roles as read (the switch point marked by `switchAt?` so the sweep can print `A→D`).

  **Proof:** RED test — `chordWalk.test.ts`: `connectorOf` (a missing export first) is undefined for `V` in A → `I`
  in A, and a 2-to-4 chord path for a fixture pair with no direct move.

  **Acceptance criteria:**
  - [x] Direct in the arriving key (`E` major → `A` major, both in A) and in the leaving key (a leaving chord whose
        move to F reads in `from` only) both give undefined.
  - [x] A needed connector is 2 to 4 roles, every move in the table within the band, its last role's chord moving
        directly to F in `to`; on the same seed the same path.
  - [x] The reading switches only on a chord both keys own (mutant: a switch on a chord only one owns, on a fixture
        pair); the band ignored is a mutant too (a `bVI` at `low`).
  - [x] On a fixture table with no path inside the band, `lifted`; with none at four chords, `borrowed` is `V7` of
        `to` when F is its `I`, else the two roles handed in.
  - [x] Mutant: a path that does not end on a predecessor of F.

  **Verification:**
  - [x] `npx vitest run src/engine/chordWalk.test.ts` passes.

  **Dependencies:** Tasks 6, 7.

  **Files:** `src/engine/chordWalk.ts`, `src/engine/chordWalk.test.ts`

  **Estimated scope:** M (the search and its two fallbacks)

  **As built:** `connectorOf(leaving, from, arriving, to, band, rand, arrivingTail, table = ROLES): Connector |
  undefined`, with `concrete(name, key, table)` giving a role's `{ root, quality }` (two chords are one when both
  match, so `V` and `V7` differ). The result is `{ written, why, switchAt? }`: `written.key` is always the arriving
  key; `switchAt`, on a searched path between two keys, is how many of the roles are read in the leaving key (the
  last of them a chord both keys own, re-read in the arriving key; 0 when the leaving chord itself is re-read). The
  search is depth-first by length, 2 then 3 then 4, staying in the leaving key before switching; paths with the same
  chords are one (the first found, so the latest switch), and one draw picks among them. A one-chord path is never
  written: a join that one chord would mend gets two (spec §1.7's 2 to 4; for Gate R2). The direct test reads no
  band. A borrowed `V7` is one chord.

  **The sweep in the test** (every leaving role in C into every arriving role in each of the twelve keys, three
  bands: 6,084 joins, checked against an oracle of the test's own): 1,278 direct, 3,992 needed, 799 lifted, 15
  borrowed; the paths 3,786 of two chords, 801 of three, 204 of four; 2,504 switch keys part way. With the switch
  disabled (a mutant) 1,581 joins borrow: the shared chord carries most joins between keys. These are all pairs, not
  the joins songs make; Task 19's sweep counts those.

  **Mutants killed:** a path not ending on F's predecessor; the band ignored; a switch on a chord only one key owns
  (the same role name re-keyed); the direct read in either key dropped (two); never lifted; no `V7` borrowed;
  one-chord paths allowed; five-chord paths allowed; no switch at all.

- [x] **Task 10: `chordWalk.ts` — `breathOf` and `connectorTypeOf`**

  **Description:** `breathOf(arriving, to, band, rand, table = ROLES)`: on a draw under `BREATH_ODDS_BY_BAND[band]`,
  a two-role walk in `to` (any role within the band, then one that lists F's role) returned as `{ written, why:
  'breath' }`, else undefined; one draw always taken, so the stream stays in step. `connectorTypeOf(fromType,
  toType)`: after `verse` → `verseOutro`, after `chorus` → `chorusOutro`, after `intro` or `bridge` → `verseIntro` or
  `chorusIntro` by the arriving type (spec §1.7's naming); undefined for a pair that never joins (two choruses in a
  row, anything into an outro from an outro).

  **Proof:** RED test — `chordWalk.test.ts`: `breathOf` (a missing export first) writes a two-chord connector whose
  last role leads to F on a draw under the odds and nothing above it.

  **Acceptance criteria:**
  - [x] Over 1,000 draws at each band the breath rate is within 5 points of `BREATH_ODDS_BY_BAND`; every breath is
        two roles in `to`, the second listing F's role.
  - [x] `connectorTypeOf('verse', 'chorus')` is `verseOutro`; `('chorus', 'verse')` `chorusOutro`; `('intro',
        'verse')` `verseIntro`; `('bridge', 'chorus')` `chorusIntro`; `('chorus', 'chorus')` undefined.

  **Verification:**
  - [x] `npx vitest run src/engine/chordWalk.test.ts` passes.

  **Dependencies:** Task 9.

  **Files:** `src/engine/chordWalk.ts`, `src/engine/chordWalk.test.ts`

  **Estimated scope:** XS

  **As built:** `breathOf` returns a `Connector` with `why: 'breath'` (the union gains it). The pair is picked first
  role then second, each even among those that can still reach F, so it never dead-ends; a breath takes three draws,
  no breath one. Found: **at the low band nothing leads to `bIII`** (only `bVII` and `bVI` list it, both past
  distance 1), so a direct join into a `bIII` never breathes at low. A drawn song cannot meet it (the breath reads
  the arriving section's band, and a low-band section's first chord is within distance 1); a typed pin can, and
  then the join is plain direct.
  `connectorTypeOf` also names none after an outro or a connector, and for an intro or a bridge into anything but a
  verse or a chorus. Mutants killed: the odds flipped, the second not leading to F, the first not moving to the
  second, the band ignored, chorus into chorus named, the intro named by the leaving type, a connector named after a
  connector.

- [x] **Task 11: `chordWalk.ts` — the stepping stone: `stoneChord` and `transposeRow`**

  **Description:** `transposeRow(row, semitones, key)` moves each of eight names by `semitones` and spells each by
  `key`'s side (sharp keys `G D A E B` spell sharps; `F Bb Eb Ab Db Gb` and `C` spell flats), so a row holds one
  kind of accidental. `stoneChord(role, key, before?): BuiltChord`: the role's row in C (`I` 0, `Isus` 1, `ii7` 2,
  `V` 4, `vi7` 5, `bVII` 6, `bVI` 8, `bIII` 9, `V7` row 3 with its slot-0 F replaced by G; `iii7` `E B G D A E G B`,
  `VI` `A E C# B C# A C# E`, `II7` `D A F# C E D F# A`, written here by the catalogue sheet's voicing rule),
  transposed to `key`; `name` from the role and key (`Bm7`); `tones` all true; `from` ending ` · row 2 transposed
  +9`. Marked in its doc comment as removed whole at Task 26. The three written rows live in `chordWalk.ts`, not in
  `HARMONY_PALETTES`, so the table test's twelve-row pin stands until Task 26 removes it.

  **Proof:** RED test — `chordWalk.test.ts`: `stoneChord('ii7', 'A')` (a missing export first) is named `Bm7` and is
  row 2 moved up nine semitones, spelt with sharps.

  **Acceptance criteria:**
  - [x] `transposeRow(chordRow(2), 9, 'A')` is `B F# D B F# A D B`; `transposeRow(chordRow(0), 6, 'Gb')` holds only
        flats; every result has eight names and one kind of accidental.
  - [x] `stoneChord` for every role in every key gives eight names, four to six distinct, and a `name` whose root
        letter matches slot 0's pitch class.
  - [x] `stoneChord('I', 'C')` is row 0 unchanged.

  **Verification:**
  - [x] `npx vitest run src/engine/chordWalk.test.ts` passes.

  **Dependencies:** Task 5.

  **Files:** `src/engine/chordWalk.ts`, `src/engine/chordWalk.test.ts`

  **Estimated scope:** S

  **As built:** three corrections to the row mapping above, each found by its own criterion. **`bIII` is not row
  9 as it stands**: row 9 is a D♭ chord (D♭ maj7 with its sixth), so the stone moves every row until its slot 0 is
  the role's root in C before moving it to the key (row 9 goes up 2 to E♭; `from` reads `row 9 transposed +2` for
  `bIII` in C). **`V7` keeps its seventh**: row 3 with its F *replaced* by G is `G G B D G D G G`, three notes and
  no seventh, so the stone swaps slots 0 and 1 (`G F B D G D G G`). **`IV` had no row** in the list: it takes row 4
  (V's major-with-ninth shape) moved down to F (`row 4 transposed +10` in C). `BuiltChord` moved forward from Task
  12 into `types/song.ts`, as spec §4 has it, `leaving?` included; it imports `EighthNotes` from `harmonySystem.ts`
  as a type. Names: the root spelt by the key's side and the quality's ending (`Bm7`, `Abmaj7`, `A7`, `Gsus`; in a
  sharp key a flat-side root reads sharp, `A#` for `bIII` in G, which the recipe's spelling replaces at Task 24).
  Every role in every key: eight names, four to six notes, its own third, slot 0 and the name on its root. Mutants
  killed: always flats, the root shift dropped, `V7`'s swap dropped, a suffix lost, `before` ignored.

### Checkpoint B: the grammar, pure
- [x] `npm run build:types`, `npm run lint`, `npm test` clean (full suite). 2026-12-07, at 26c52d11: types clean;
      lint 0 errors (the 4 old `react-refresh` warnings); the full suite 385 files, 16,026 passed, 1 skipped, exit 0
      (no backlog 66 timeout this run).
- [x] `chordRoles.ts` imports nothing; `chordWalk.ts` imports `chordRoles`, `harmonySystem` (`chordRow`,
      `pitchClass`, the `EighthNotes` type), the constants and types: no store, no clock, no Tone, no GSAP.
      `types/song.ts` gains two type-only imports (`KeyName`, `EighthNotes`) for `Written` and `BuiltChord`.
- [x] Reviewed with Crawford before Phase 3 (2026-12-08, at Gate R2: the two added moves, the key filter that rules
      nothing out, connectors of two to four, the stone's rows).

---

## Phase 3: The form on walks

- [x] **Task 12: `types/song.ts`, `songTables.ts` — `Written`, `BuiltChord`, the shapes reshaped**

  **Description:** `types/song.ts` gains `Written` and `BuiltChord` as spec §4 has them (`BuiltChord.leaving?` and
  `tones` included now, filled later), and `SongSection` gains `written?`, `chords?` and `connector?` as optional
  fields beside `progressionId`, which Task 13 removes with the deal (two commits, so each is green). `SHAPES` lose
  their small sections: `two-verses` is intro · verse · chorus · verse · chorus · outro, `bridge` is intro · verse ·
  chorus · bridge · chorus · outro, `back-to-verse` is verse · chorus · verse · outro (Q8's default); `OPENER` is
  unchanged. `songTables.test.ts`: "uses all nine section types between the opener and the three shapes" becomes
  "the shapes hold no small section type, and every drawn type has a cast row and a map row"; the small types keep
  their borrowing cast rows (a case). The `PROGRESSIONS` describe is untouched here (Task 13). **This changes every
  world's songs** (the shapes are shorter and the deal skips the types a shape lacks), and the pinned rows that move
  are re-pinned here.

  **Proof:** RED test — `src/data/songTables.test.ts`: no shape holds a small section type (fails on today's three).

  **Acceptance criteria:**
  - [x] No shape's `sections` holds `verseIntro`, `verseOutro`, `chorusIntro` or `chorusOutro`; the four shapes
        keep their ids; the opener starts on its intro.
  - [x] Every type a shape plays has a `CAST_ROWS` row with `out` and a `MAP_ROWS` row; each of the four small
        types has a `CAST_ROWS` row that borrows.
  - [x] `BuiltChord` and `Written` are plain JSON (no function, no class).

  **Verification:**
  - [x] The song files pass, each moved pin named old to new in the commit.

  **Dependencies:** None (Phase 2 is parallel).

  **Files:** `src/types/song.ts`, `src/data/songTables.ts`, `src/data/songTables.test.ts`, and the song files whose
  pins move

  **Estimated scope:** S (two source files; pins across the song files)

  **As built:** `Written` and `BuiltChord` were already in `types/song.ts` (moved forward at Task 11), so this task
  added `SongSection.written?`, `chords?` and `connector?` and reshaped `SHAPES`. **The outro is the exception to
  "a cast row with `out`"**: it borrows the section before, as it always has; the case holds every other played type
  to `out`. The RED (`songTables.test.ts`) failed on `two-verses` holding `verseOutro`. **What moved, by file:**
  `songForm.test.ts`: the cast's borrower cases read four fixture songs, the old shapes as songs with connectors laid
  in (`CONNECTED`), since `castOf` reads only types; "uses every progression" became "every progression a shape can
  play" (the small types' four have no shape); the pinned opener's `OPENS_ON` table keeps the five drawn types and a
  new case holds that a small type pinned alone plays the world's own opener and opens on its intro (Task 16 makes it
  a connector pin); the bridge shape's indexes moved by one (chorus 3 → 2, bridge 4 → 3); "where song 0 has no
  doubled chorus" now needs a fixture opener with one chorus (every shape a pin can give song 0 has two); the thinning
  ending under 10 reads a song whose ending follows a verse (a chorus leans over 10). `songMap.test.ts`: the probe
  songs take a two-chord connector at every join `connectorTypeOf` names (a stand-in until Task 14 lays them); a
  section map opening on a small section and two small sections in a row are read on songs by hand (under the grammar
  neither happens: one connector a join, never first). `robotSystems.test.ts`: world 376:-446's song 1 opens on its
  verse, 194 for 20 bars (was a verse intro, 4), and the thinning fixture's next section is `c1` 158 to 177 (was 161);
  "a group behind stays out through a two-chord section" is read on the opener's outro, the one borrower the shapes
  still play. `spawnSystem.songStart.test.ts`: the pinned start's borrower is `outro:close` (was `verseOutro`).
  `hudLines.test.ts`: the widest type a song plays is `chorus` until the connectors. **Task 14 puts three back:** the
  borrower sweep's `edgeMattered` over 0 (pinned at 0 here: no outro's neighbour has a group gone before its last
  bar), the five kinds of borrower, and `chorusIntro` as the widest type on the song line.

- [x] **Task 13: `songForm.ts`, `songTables.ts`, `types/song.ts` — `songOf` on keyed walks; the deal and `PROGRESSIONS` go**

  **Description:** The heart of the slice. For a song at `place`, in the walk's order whatever the shape's (spec §1.7):
  on `` `${worldKey}:song:${placeName(place)}:walk:verse` `` the verse's key (an even pick of `KEYS`), its chord count
  (`WALK_CHORDS`) and its walk (`walkOf`, `cycle` true when its passes are more than one); on `:walk:chorus` the
  chorus's key by `keyMove` from the verse's and its walk, drawn again on the same stream while its roles string
  equals the verse's, up to `WALK_REDRAWS_MAX`; on `:walk:bridge` from the chorus's, differing from both; on
  `:walk:intro` a draw under `INTRO_VARIANT_ODDS` takes the chorus's `written` (marked `variant: 'chorus'` on the
  section for the sweep), else an own walk of 3 or 4 in the key of the section after it; on `:walk:outro` a draw
  under `OUTRO_VARIANT_ODDS` takes the section before's `written` with its last role swapped for the first of `I`,
  `vi7`, `IV`, `Isus` that the role before can move to (kept when it already ends; left and marked `unended` when
  none is legal), else an own walk of 4 ending on an `ends` role. Every section carries `written` and `chords`
  (`stoneChord` of each role, `before` the chord before it in the section, the first led from the last). A shape's
  sections that are the same type (two verses, two choruses) share the type's one walk: a chorus returns as itself.
  The ending chorus takes the chorus's `written`; the doubled chorus is untouched. The band everywhere is
  `BAND_UNTIL_DIAL`. `SongSection.progressionId` is removed, `written` and `chords` become required; `sameSong`
  compares `labelOf` of each section with its passes; `barsOf` reads `chords.length`; `layFresh`'s `mapSections`
  read `chords.length * passes`. The deal goes whole (Architecture Decisions). `PROGRESSIONS` and `Progression` are
  deleted; `songTables.test.ts`'s `PROGRESSIONS` describe, `songForm.test.ts`'s `dealOf` describe and `catalogueRun.ts`'s
  deal rows (`DealRow`, `deal` in `CatalogueRunRow`, the deal table of `formatCatalogueReport`) go with them, with
  `catalogueRun.test.ts`'s deal cases; `hudLines.ts`'s `rowsOf` reads `section.chords` and prints the label where it
  printed the id (the line's shape is Task 17's); `spawnSystem.songStart.test.ts` reads `written` where it read an
  id. **This changes every world's songs**; pins across the song files are re-pinned here.

  **Proof:** RED test — `src/engine/songForm.test.ts`: every section of Kryndara's opener carries a `written` whose
  key is one of `KEYS` and whose roles are all roles, and `chords` one a role (fails: no `written`).

  **Acceptance criteria:**
  - [x] The same key gives the same songs whichever is asked first, and a song that comes round again has the same
        keys, roles and chords; the chorus's label is the same in every chorus of a song.
  - [x] Over the 121 worlds: the verse's key is spread over the twelve (no key over a quarter of the worlds);
        every chorus's key is the verse's or shares a chord with it; a `two-verses` song has no key move but
        verse → chorus; verse, chorus and bridge differ by roles string within every song.
  - [x] The intro is the chorus's `written` in about 3 of 4 songs over the grid (±10 points), an own walk of 3 or 4
        in the next section's key otherwise; the outro's last role ends in every song but those marked `unended`
        (none on the grid, or each listed in the commit).
  - [x] `sameSong` holds two songs alike only when shape, ending, every label and every passes match; the
        5,000-key case that every slot differs still passes; the too-few-songs error still throws by name.
  - [x] A chorus redrawn for matching the verse leaves the slot's passes, ending and doubling unchanged (mutant: the
        walk drawn from the slot's stream).
  - [x] `dealOf`, `PROGRESSIONS`, `Progression` and `SongSection.progressionId` are gone; `npm run build:types` is
        clean.

  **Verification:**
  - [x] The song files pass, each moved pin named old to new in the commit; `npx vitest run
        src/systems/catalogueRun.test.ts src/components/debug/hudLines.test.ts src/systems/spawnSystem.songStart.test.ts`
        passes.

  **Dependencies:** Tasks 7, 8, 11, 12.

  **Files:** `src/engine/songForm.ts`, `src/engine/songForm.test.ts`, `src/data/songTables.ts`,
  `src/data/songTables.test.ts`, `src/types/song.ts`, `src/systems/catalogueRun.ts`, `src/systems/catalogueRun.test.ts`,
  `src/components/debug/hudLines.ts`, `src/systems/spawnSystem.songStart.test.ts`, and the song files whose pins move

  **Estimated scope:** L (the one large task of the plan: one source file's heart, four readers' compile fixes, a
  deletion and the pins. Split further and the suite is red between the halves.)

  **As built:** The RED (`songForm.test.ts`, Kryndara's opener) failed on no `written`. `walksFor` walks the five
  types in the spec's order on their own streams, and `drawSong` lays the shape's sections from them; `sameSong`
  compares shape, ending and each section's `labelOf` and passes. **Pulled forward, or the suite is red once
  `PROGRESSIONS` goes:** Task 15's core: `chordAt` replaces `chordRowAt` (a `PlayedChord`, `BuiltChord` with
  `leaving: boolean`, always false; with no song I in C, C G E D B C E G); `stepNotes` and `hudLines.ts` read it;
  `chordRow` left `AudioEngine.ts`'s imports and `AudioEngine.test.ts`'s `harmonySystem` mock (which keeps `stepInPalette`).
  Task 16's core: a pin's rest is read by `parseWritten`, a pinned type plays its written progression in every
  section of the type, and `pinFaults` names a rest that is not a key and roles (`pin: "no-such" is not a key and
  roles; "chorus:no-such" is ignored`). Task 17's interim line: `chord N/M · <label> · <name> · <notes>`, and
  `chord held · …` in the break. **Left to those tasks:** Task 15's case that the mock's `chordRow` is absent;
  Task 16's illegal moves, connector pins and `firstShapeFor` on joins, and **an intro whose variant is `chorus`
  keeps the drawn chorus's progression under a chorus pin** (the pin case skips those intros); Task 17's role in the
  line and the connector and no-song shapes. **Dropped cases:** `songTables.test.ts`'s `PROGRESSIONS` describe,
  `dealOf`'s describe, `catalogueRun.test.ts`'s deal cases (its report is now four blocks: roll, lengths, endings,
  gaps), `hudLines.test.ts`'s "prints the eight notes of the row" (row-based), `chordSweep.test.ts`'s row check
  (its faults tally is total, eight, spelling, distinct), and `AudioEngine.test.ts`'s `chordRow` spies (the step
  counts now count `chordAt`, one read a step). **Re-pinned, by file:** `robotSystems.test.ts`, world 376:-446's
  opener (no key lays the old bars: 273k keys searched): intro 100-111 → 100-119, chorus 112-135 → 120-139, verse
  136-159 → 140-171, chorus 160-183 → 172-191, outro 184-191 → 192-201, gap 192-193 → 202-203, song 1's verse 194 →
  204; the same groups out on each. Its tempo case moved from 200 to 150 BPM (a lead of 20 bars no longer fits inside
  the chorus), the 1228 opener case to 1220, and the 4:18 block to 4:18's new layout. `songForm.test.ts` and
  `AudioEngine.test.ts`'s HOW_BUSY Task 30 world, 4:18: chorus 112-143 → 112-141 with the freelancers 120-135 (a fade
  in) → 112-133 (carried on from the intro); verse 144-167 → 142-165 with company A from 155 → 153. The join partway
  with its fade is now company A's in the verse alone, and "the jump into the middle of a fade" reads that one.
  `AudioEngine.test.ts`: the test locale's opener intro is IV V Isus IV vi7 ii7 V7 bVI in B (was rows 0, 1,
  4); world 0:0's is IV bVII IV V in Ab; the no-song notes are I in C, not the mock's `C44` names; the
  fullness cases pin `chordAt` to I in C (they read parts, not chords, as the old fixed palette had them). Pins in
  the pin tests went from ids to written forms: `far-side` → `D:I-vi7-IV-ii7-V` or `E:vi7-IV-I-V`, `long-climb` →
  `D:I-vi7-IV-ii7-V`, `lift` → `A:I-ii7-V-I`. **Two grid cases given 30 s** like `stationGem.test.ts`'s: the 5,000-key
  setlist case and "keeps every point of every map from 0 to 100" take 3.8 s and 2.3 s alone and passed 5 s in the
  full run. **Mutants, each killed:** the chorus's walk drawn from the slot's stream (the slot's ending moved);
  `sameSong` ignoring labels (every one-shape world threw); `OUTRO_ENDS` reversed. Full suite: 16,015 pass, and
  the one case already skipped (`lifecycleSim.test.ts`'s door report); `build:types` clean; lint clean but for the
  four `react-refresh` warnings already on the branch.

- [x] **Task 14: `songForm.ts` — the joins laid into the song**

  **Description:** After the sections are walked, for each adjacent pair in song order (spec §1.7): two choruses in a
  row (a doubled or ending chorus after a chorus) are direct and skipped; otherwise on
  `` `${worldKey}:song:${placeName(place)}:join:${fromType}-${toType}` `` `connectorOf` of the leaving section's last
  chord in its key and the arriving section's first in its key; when direct, `breathOf`; a connector found is put
  into `song.sections` between the two as a `SongSection` of type `connectorTypeOf(fromType, toType)`, with its
  `written`, its `chords` (`stoneChord`, led from the leaving chord), `passes` 1 and `connector` set to its reason.
  A join that recurs in a song (verse → chorus twice) reads the same stream and so gets the same connector. The
  ending chorus's join from the chorus before it is direct by the rule above; the outro's join is read like any
  other. `castOf`, `layFresh` and `sectionMapsOf` need no change: a connector's type has a borrowing cast row and no
  map row, as the small sections had. **Can move pins** (connectors add bars).

  **Proof:** RED test — `songForm.test.ts`: on a fixture world whose verse ends on a chord with no move to its
  chorus's first, a `verseOutro` section with `connector: 'needed'` sits between them (fails: no such section).

  **Acceptance criteria:**
  - [x] Over the opener and the setlist of every grid world, every adjacent pair of drawn sections is direct
        (no section between them) or has one connector between them of 2 to 4 chords whose last chord has a direct
        move to the arriving first in the arriving key; its type follows `connectorTypeOf`; two choruses in a row
        have none.
  - [x] A connector laid has its neighbour's groups on every bar (`layFresh` through `borrowGroups`) and no map
        row; its chords are counted once in `sectionMapsOf`'s spacing (mutant: counted twice).
  - [x] The same connector comes back when the join recurs in a song and when the song comes round.
  - [x] A `lifted` or `borrowed` connector appears nowhere on the grid at `high`, or each is listed in the commit.

  **Verification:**
  - [x] The song files pass; moved pins named.

  **Dependencies:** Tasks 9, 10, 13.

  **Files:** `src/engine/songForm.ts`, `src/engine/songForm.test.ts`

  **Estimated scope:** M

  **As built:** The RED (`songForm.test.ts`: the first grid song with a verse whose last chord has no move to its
  chorus's first, and no key move) failed on no `verseOutro` between them. `joined` lays the connectors last, after
  the whole song is drawn, so a slot's redraw compares drawn songs as before; `joinBetween` reads `connectorOf` and
  then `breathOf` on the join's stream, keyed by the place and the two types, so a join that comes again in a song
  gets the same connector. **One field added to `SongSection`, past the spec's §4:** `switched?: { from, at }` on a
  connector searched between two keys (its first `at` roles read in the leaving key, the rest in the arriving),
  since the chords are built from it here and Task 17's line (`verseOutro A→D`) reads it. **On the grid** (121 keys,
  540 songs, 2,297 joins): 1,341 direct, 825 needed (482 of 2 chords in one key, 339 of 2 switched, 4 of 3
  switched) and 131 breaths; **no `lifted` and no `borrowed`** at `high`. The test "joins every two drawn sections"
  checks every join of the grid against `connectorOf`/`breathOf` on its stream, the last chord's move to the arriving
  first, the chords built through `stoneChord` in the key the switch gives, `passes` 1, and the kinds seen. **The
  borrower sweep** that Task 12 deferred is back: every connector type and the outro borrow their neighbour's groups
  on every bar, on the grid. **`openingAt` on a small type pinned alone** now finds the first connector of that type
  the joins laid (the case reads "opens on its first `chorusOutro`, else on its intro"); forcing a connector by a pin
  stays Task 16's. **For Crawford:** the HUD's song line runs to **53 columns** at its widest, one past the 52 it
  was held to: a song with connectors runs to ten or eleven sections, so its place takes two digits (`song 2 ·
  chorusOutro 6/10 · bar 1/8 · hold 4 · out 12`, world 0:0). The case now pins that line at 53 rather than reshape
  the line here; Task 17 keeps the song line, so its form is his call at Checkpoint C. **Mutants, each killed:** the
  join's stream keyed per occurrence (the three join cases); a connector's chords counted twice in the map spacing
  (sixteen cases, "a laid section holds its map" among them); no breath (the grid's kinds). **Re-pinned, by file**
  (old → new): `songForm.test.ts`'s HOW_BUSY spell fixture moved from world 4:18 (the joins left its opener with no
  spell partway) to **world -64:-114** at 80 BPM: intro 100-123, chorus 124-159 with the freelancers to 149,
  chorusOutro 160-163, verse 164-199 with company A from 186 (a fade of 3), verseOutro 200-203, chorus 204-239,
  outro 240-251, gap 252-253, song 1 from 254; `spellOf`, `runEnd` and `entranceOf` read it. The cases that read
  sections by place read drawn sections (`drawnOf`) or find a type's index. `robotSystems.test.ts`: world 376:-446's
  opener keeps its world and gains a chorusOutro 140-143 that borrows company A and the freelancers, so from it on
  every bar moves by 4: verse 140-171 → 144-175, chorus 172-191 → 176-195, outro 192-201 → 196-205, gap 202-203 →
  206-207, song 1 204 → 208; company A's exit 139 → 143 (recalled 131 → 135); the last chorus is section 3 → 4; the
  pinned chorus opens as section 1 → 2 (a chorusIntro before it); the 150 BPM recall 124 → 128; the 200 BPM jump
  case's recall 119 → 127 (the chorusOutro laid at a hold of 4, 140-147), its jumps 121-130 → 128-134; the endings
  under `end:thin`/`fade` sections 3, 4, 5 → 4, 5, 6; the 20/60 BPM outro laid as section 4 → 5; its 4:18 block to
  -64:-114 as above. `AudioEngine.test.ts`'s HOW_BUSY Task 30 world 4:18 → -64:-114: the leave 133 → 149, the join
  153 → 186, the company move bar 125 → 137, the drag from 116 → 128 with the next section the chorusOutro (160),
  the fade jump 154 → 187. `workLoop.integration.test.ts` (world 3:8, opener now intro, chorus, chorusOutro, verse,
  verseOutro, chorus, outro): the boundary case lays the chorusOutro by hand (section 1 → 2, the verse 2 → 3); the
  ending's last chorus 3 → 5 and gap 5 → 7; the thinning ending's last chorus 3 → 5, ending 4 → 6, break 5 → 7.
  `chordSweep.test.ts`: Kryndara's opener is seven sections (a chorusIntro and a verseOutro). `hudLines.test.ts`:
  the widest line, above. Full suite: 16,018 pass, and the one case already skipped (`lifecycleSim.test.ts`'s door
  report); `build:types` clean; lint clean but for the four `react-refresh` warnings already on the branch.

- [x] **Task 15: `songForm.ts`, `AudioEngine.ts` — `chordAt` replaces `chordRowAt`; `stepNotes` reads built chords**

  **Description:** `chordAt(song, measure, env): BuiltChord & { leaving: boolean }` (Architecture Decisions): the
  section's chord by the hold round its `chords`, the song's last chord in the break, the first chord before the
  first bar, the forecast past the section, `leaving` always false here. With no song, `stoneChord('I', 'C')`.
  `chordRowAt` is removed; its describe in `songForm.test.ts` becomes `chordAt`'s, case for case. `stepNotes` reads
  `chordAt(song, at.measure, env).notes` where it read `chordRow(chordRowAt(...))`; `chordRow` leaves
  `AudioEngine.ts`'s imports. `AudioEngine.test.ts`'s `harmonySystem` mock drops `chordRow` and its cases that spy on
  `chordRow` (lines 7459 to 7706 today) read `chordAt` instead; the mock keeps `stepInPalette`. `hudLines.ts`'s chord
  read goes through `chordAt` too (the line's text is Task 17).

  **Proof:** RED test — `songForm.test.ts`: `chordAt` (a missing export first) on world `12:68` gives the opener's
  intro's first chord on its first bar, its second on the hold's next bar, and round again on a pass.

  **Acceptance criteria:**
  - [x] Every former `chordRowAt` case passes rewritten against `chordAt(...).notes` and `.role`; `leaving` is
        false on every bar; the held chord in the break is the song's last; the forecast and the live read agree on
        a bar past the section.
  - [x] `AudioEngine.test.ts`: `stepNotes` pitches a note from `chordAt(...).notes` for its measure and the first
        chord of a new section on its first bar; `chordRow` is not imported by `AudioEngine.ts` (a case asserts the
        mock's `chordRow` is absent and the step still runs).
  - [x] `grep -rln "vi.mock(.*harmonySystem" src` names only `AudioEngine.test.ts`, and it passes whole.

  **Verification:**
  - [x] `npx vitest run src/engine/songForm.test.ts src/engine/AudioEngine.test.ts src/components/debug/hudLines.test.ts`
        passes; the song files pass.

  **Dependencies:** Task 14.

  **Files:** `src/engine/songForm.ts`, `src/engine/songForm.test.ts`, `src/engine/AudioEngine.ts`,
  `src/engine/AudioEngine.test.ts`, `src/components/debug/hudLines.ts`

  **Estimated scope:** M (two source files; one large test file's mock)

  **As built:** Task 13 pulled this task's code forward (its As built), so no source changed here and **the RED
  passed on arrival**; each new case was proven by a hand-run mutant instead. Three cases added. `songForm.test.ts`:
  world 12:68's opener intro read through `openSong` plays its first chord on its first bar and its second on the
  hold's next bar, at **80 BPM** (60 BPM holds one bar, so first and second could not be told from a hold); the intro
  plays **one pass**, so "round again" is read on the opener's first section of two passes, from the intro's
  forecast. And no bar of three songs is a leaving bar, read live and from the forecast, across a gap and a
  connector. `AudioEngine.test.ts`: **the mock cannot drop `chordRow`**, since `chordWalk.ts` builds its stepping
  stone from `chordRow` as it loads (the same mocked module); the case instead `doMock`s a `chordRow` that throws on
  every call once the modules are loaded, and the step still plays the intro's Bsus at measure 5 (`stepNotes` and
  `processMelodyStep`), with no call made. The other criteria held from Task 13's rewrite: the `chordAt` describe is
  `chordRowAt`'s case for case, the oracle case pitches from `chordAt(...).notes`, the chorus's first chord on its
  first bar is "the next section's chords, whichever of the engine and the tick runs first", and the grep names only
  `AudioEngine.test.ts`. **Mutants, each killed:** a gap bar marked leaving, and a connector's (the leaving case); the
  chord index clamped, not wrapped (the intro case and three more); the step reading `chordRow(0)` (the refusing
  mock). No pins moved. The three files: 963 pass; `tsc` and lint clean on them.

- [x] **Task 16: `songForm.ts`, `debugParams.ts` — the pin's new form**

  **Description:** `parsePinParam` is unchanged in shape (`<type>:<rest>` at the first colon); its doc comment and a
  case say the rest is now `key:roles` (spec §1.13). In `songForm.ts`, `pinnedProgressions` becomes `pinnedWritten`:
  for each pinned part whose type is one of the nine, `parseWritten(rest)`; a type pinned replaces every section of
  that type's `written` (and `chords`, rebuilt) in every song, the walk stream still read so nothing else moves; a
  connector type pinned forces a connector of that type at every join whose `connectorTypeOf` it is, with the typed
  `written` read in the typed key, in place of the rule's answer. `pinFaults` names an unknown type, an unparseable
  rest (`pin: "A:I-ix" is not a key and roles; "verse:A:I-ix" is ignored`) and **every typed move the table does not
  allow**, which is still played (`pin: verse plays I → bIII, a move the table lacks`). `firstShapeFor` chooses the
  first shape, in the tables' order, whose sections hold every pinned drawn type and whose joins can hold every
  pinned connector type. `openingAt` finds a pinned connector type on its first forced connector. `end:` and
  `double` are as today. `songForm.test.ts`'s pin describes are rewritten to the new form.

  **Proof:** RED test — `src/utils/debugParams.test.ts`: `verse:A:I-ii7-V-I` keeps `verse` and `A:I-ii7-V-I` (passes
  today: proven by the doc case and a hand-run mutant that splits at the last colon); `songForm.test.ts`: a world
  pinned `verse:A:I-ii7-V-I` has `I ii7 V I` in A in every verse of every song (fails: the rest is not an id).

  **Acceptance criteria:**
  - [x] A pinned type plays its typed `written` in every section of the type in every song, the opener included,
        rebuilt into `chords`; every other section is as the unpinned song has it (same keys, roles, passes).
  - [x] `verseOutro:A:ii7-V7` forces a `verseOutro` of those two chords at every verse → chorus join; a pinned
        world opens on it when it is the first part.
  - [x] A typed illegal move (`verse:C:I-bIII-I`) plays and `pinFaults` names it; an unknown key or role is
        ignored and named; an env with no pin is the world's own, before and after a pinned read (mutant: the memo
        keyed on the world alone).
  - [x] `debugParams`: the old `chorus:lift` form parses as a value `parseWritten` will not know; `readSongPin` is
        null off the dev server.

  **Verification:**
  - [x] `npx vitest run src/utils/debugParams.test.ts src/engine/songForm.test.ts` passes; `App.test.tsx` and the
        three note-cloud test files that mock or spread `utils/debugParams` pass (the catalogue's Task 5 list).

  **Dependencies:** Task 14.

  **Files:** `src/engine/songForm.ts`, `src/engine/songForm.test.ts`, `src/utils/debugParams.ts`,
  `src/utils/debugParams.test.ts`

  **Estimated scope:** M

  **As built:** Task 13 had already moved the pin onto `parseWritten` (its As built), so **the Proof's two REDs passed
  on arrival**: `verse:A:I-ii7-V-I` in every verse, and `parsePinParam` keeping `verse` and `A:I-ii7-V-I`. Each was
  proven by a hand-run mutant instead (the parse split at the last colon fails two cases). What failed first, for the
  right reason, was the rest of the task: a pinned connector type not forced, `pinFaults` naming no move, and the
  shape chosen without joins (nine cases). `pinnedWritten` stayed under its name: it reads every pinned type, and
  `songOf` splits them, a drawn type into the walks and a connector type (`CONNECTOR_TYPES`, the four
  `connectorTypeOf` names) into `forced`, handed through `songFrom` and `joined` to `joinBetween`. There a forced type
  is laid at every join of its kind whatever the rule had written or left direct (a case shows both on the grid),
  every role read in the typed key, built on the stepping stone led from the leaving section's last chord, `passes`
  1. **One value added past the spec's §4:** `connector: 'pinned'` on a forced connector, since it is written for
  neither need nor breath; Task 17's line can tell it by that. **`pinFaults` reads each typed move**, a role to the
  next, against the first's `next` (`pin: verse plays I → bIII, a move the table lacks`), one fault a move; **not the
  loop's wrap**, last to first, which the user did not type. `firstShapeFor` holds a connector type at a join of its
  kind: the opener holds `verseOutro`, `chorusIntro` and `chorusOutro`, and two-verses is the first with an intro →
  verse. **With joins counted the bridge shape holds every type**, so the tables never reach the two fallbacks; a
  case on shapes laid by hand (`vi.doMock` of `songTables`) keeps them tested. `openingAt` needed no change: a forced
  type's first section of that type is its first forced connector. **An intro that plays its song's chorus keeps the
  walked chorus under a chorus pin** (a pin names a section type, §1.13), now its own case; the first pin case
  checks every other drawn section unchanged, that intro included. The memo case: a pinned read (chorus, a forced
  `verseOutro`, `end:thin`, `double`) leaves the next unpinned read as before it. `debugParams.ts`: the doc comment
  says `<type>:<key>:<roles>`; two cases, the new form split at the first colon and `chorus:lift` parsing to a rest
  `parseWritten` does not read; `readSongPin` off the dev server was already a case. **Re-pinned** (old → new):
  `songForm.test.ts`'s small-type case, "plays the world's own opener and opens on its first connector, else its
  intro" → "forces it at every join of its kind in song 0 and opens on the first" (`verseIntro` in a two-verses
  song 0, the other three in the opener); the shape case's `{verseIntro, bridge}` opener → bridge, opened on its verse
  intro (section 1), and `{bridge, verseIntro}`'s "no shape holds both" → the bridge shape holds both. **Mutants,
  each killed:** the forced chords in the leaving key; the shape ignoring joins (three cases); `pinFaults` reading the
  first move alone; the memo keyed on the world alone (nine cases); a chorus pin played in the chorus-variant intro;
  one forced progression for every connector type; the parse at the last colon. Full suite: 16,031 pass, and the one
  case already skipped; `build:types` clean; lint clean but for the four `react-refresh` warnings already on the
  branch.

- [x] **Task 17: `hudLines.ts` — the chord line in the written form; the song line's pin tail**

  **Description:** The chord line as spec §1.14: `chord 2/4 · verse in A · ii7 Bm7 · B F# D A E B D F#` (place in the
  section's chords, `labelOf`, the role and the name, the notes as spelt); a connector `chord 1/2 · verseOutro A→D ·
  V7 E7 · …` (its keys where the connector switched, else one key); in the break `chord held · outro in D · I D ·
  …`; `chord -` with no song. The ` · leaving` tail is Task 36. The song line's pin tail is ` · pin
  verse:A:I-ii7-V-I` (`pinFormOf`) on a pinned section and ` · pin verseOutro:A:ii7-V7` on a forced connector.
  `hudLines.test.ts`'s chord-line and pin-tail describes are rewritten.

  **Proof:** RED test — `src/components/debug/hudLines.test.ts`: the chord line on a drawn section reads `chord 1/N ·
  <label> · <role> <name> · <notes>` (fails on today's `row N` text).

  **Acceptance criteria:**
  - [x] The four shapes of the line (a drawn section, a connector with two keys, the break, no song) each match
        spec §1.14's text on a fixture song.
  - [x] The song line ends with the pin in its new form on a pinned section and on a forced connector, and has no
        tail on a section of a type not pinned.
  - [x] The other lines are unchanged; a tailed line may pass 52 columns and wrap, as today.

  **Verification:**
  - [x] `npx vitest run src/components/debug/hudLines.test.ts` passes.

  **Dependencies:** Tasks 15, 16.

  **Files:** `src/components/debug/hudLines.ts`, `src/components/debug/hudLines.test.ts`

  **Estimated scope:** S

  **As built:** The RED (the chord line on a drawn section with the chord's role) failed on Task 13's interim
  `chord N/M · chorus in D · G · …`. The line now reads `chord 2/4 · verse in A · ii7 Bm7 · …`: **the section's type
  and key, not `labelOf`**, which would add the whole roles list where spec §1.14's line has `verse in A`. A connector
  with `switched` (Task 14's field) names its keys leaving then arriving, `verseOutro A→D`; **a connector in one key
  reads as a drawn section, `chorusIntro in D`**, a form the spec did not show. The break is `chord held · outro in D
  · I D · …`, and `chord -` stays. Both connector cases find their fixture on the grid's corner (worlds 0:0 to
  12:12, songs 0 to 4). **The pin tail needed no code:** a forced connector's written is its pin form, so the line
  already ended ` · pin verseOutro:A:ii7-V7`; a case on world 0:0's song 2 (a chorusOutro beside its verseOutros)
  proves it and that no other connector is tailed, and the doc comment says so. **Re-pinned** (old → new):
  `hudLines.test.ts`'s chord cases name `<role> <name>` (`G` → `IV G` and so on);
  `AudioDebugHud.test.tsx`'s pinned intro `chord 3/5 · intro in D · G · ` → `· IV G · `. **Mutants, each killed:**
  the two keys arriving then leaving; no pin tail on a connector. Full suite: 16,034 pass, and the one case already
  skipped; `build:types` clean; lint clean but for the four `react-refresh` warnings already on the branch.

### Checkpoint C: the form on walks
- [x] `npm run build:types`, `npm run lint`, `npm test` clean (full suite; pre-existing failures named). On a7177d9d:
      16,034 pass and the one case already skipped (lifecycleSim's door report); no failures; lint clean but for the
      four `react-refresh` warnings already on the branch.
- [x] `songForm.ts`, `chordWalk.ts`, `songMap.ts`, `sectionGroups.ts` read no store, clock, Tone or GSAP; the pin
      and the bands reach them only on `SongEnv`. Their imports, and the imports of what they import
      (`harmonySystem.ts`, `chordRoles.ts`, `resolveBands.ts` and the band tables), are constants, data, types and
      each other; `loadingContext` is named only in `SongEnv`'s doc comment.
- [x] `git grep -n "PROGRESSIONS\|chordRowAt\|progressionId\|dealOf" src` finds nothing but comments naming history.
      It finds nothing at all.
- [x] Reviewed with Crawford before Phase 4 (2026-12-08, at Gate R2: the 53-column song line, `switched` and the
      `pinned` reason, Tasks 15 and 16 proven by mutants).

---

## Phase 4: The numbers, the sweep and the docs

- [x] **Task 18: `catalogueRun.ts`, `lifecycleSim.test.ts` — the run without its deal rows; the always-on rows on the new form**

  **Description:** Task 13 removed the deal rows; this task tidies what remains of `catalogueRun.ts` (its header
  comment, `formatCatalogueReport`'s four tables) and the `songRun.harness.ts` text that named the deal, and adds to
  `lifecycleSim.test.ts` the cases the spec names: on the song sim at 60 and 120 BPM over the grid, every bar of
  every drawn section has somebody out and nobody is out in a gap, on the new shapes with connectors; a connector's
  bars have its neighbour's players out. The existing always-on cases are read first; where they already cover a
  line, no case is added (the commit says which).

  **Proof:** RED test — `src/systems/lifecycleSim.test.ts`: a connector's every bar has its neighbour's players out
  (a new case over code already there: proven by a hand-run mutant that lays a connector with no groups).

  **Acceptance criteria:**
  - [x] `formatCatalogueReport` prints the roll, the lengths, the endings and the break, and no deal table; its
        test holds the four.
  - [x] At 60 and 120 BPM over the grid, no drawn section has a bar with nobody out, no gap has anybody out, and
        every connector's bars have its neighbour's players.

  **Verification:**
  - [x] `npx vitest run src/systems/catalogueRun.test.ts src/systems/lifecycleSim.test.ts` passes.

  **Dependencies:** Task 14.

  **Files:** `src/systems/catalogueRun.ts`, `src/systems/catalogueRun.test.ts`, `src/systems/lifecycleSim.test.ts`,
  `scripts/sketch/songRun.harness.ts`

  **Estimated scope:** S

  **As built:** **`catalogueRun.ts` and its test needed nothing:** Task 13 had already taken the deal's rows out, the
  header comment already says so, and both report cases already hold the four tables (`toHaveLength(4)`). The
  harness's two lines that named the deal now name the roll first. **Of the always-on lines, two were covered
  already** by the song sim's grid case at 60 and 120 BPM (every bar of a section has somebody out and a group out on
  it, nobody out in a gap), which runs on the new shapes with their connectors, so no case was added for them. **One
  case was added** at 60 and 120 BPM over the grid: on every bar of a connector the robots out are exactly its
  neighbour's as the frames laid it, the section before's on its last bar for an outro, the section after's on its
  first for an intro (not vacuous: it asks for more than 100 outros and 20 intros at each tempo). It
  passed on arrival, as planned. **Mutants, each killed:** a connector laid with no groups; an intro borrowing its
  neighbour's last bar in place of its first.

- [x] **Task 19: `chordSweep.ts` — the walk slice's columns, checks and tallies**

  **Description:** The sweep reads the new song (Architecture Decisions): a section line is its label, its passes, its
  key move (`key kept` / `key moved A→D (one step; shares A)`) and its variant mark (`(the chorus, plainer)`); a
  connector line is `↳ verseOutro A→D · ii7 V7 · needed (no move E → Em7)` (or `breath`, `lifted`, `borrowed`); a
  chord row holds its role, its name, its notes and `from` (`first pick`, `move vi7 → IV`, `row 2 transposed +9`).
  The checks grow: every move of every walk in the table; every section of more than one pass cycles; every join
  direct or connected with the connector's last chord leading to the arriving first; every key move within the band
  and sharing a chord; no `X X`; every fallback and `unended` outro listed. The tallies grow: distinct written
  progressions by type and their share of the type's songs; roles used by type as a histogram with each role's share
  of the type's picks (the 40 % line); connectors a song (needed, breath, lifted, borrowed); key changes a song;
  worlds with no key change; fallbacks; song lengths in bars at the sweep's tempo beside the shape's.

  **Proof:** RED test — `chordSweep.test.ts`: the checks fail on a fixture song with a move off the table and on one
  whose join is neither direct nor connected, and pass on a grid world; the tallies count a fixture's connectors and
  key changes.

  **Acceptance criteria:**
  - [x] Each of the five checks fails exactly its fixture and names the section and chord; all pass on every grid
        world's songs (or each failure is listed in the commit).
  - [x] On a fixture world of two songs with one `needed` and one `breath` connector and one key change, the tallies
        say so; the roles histogram sums to the picks.
  - [x] A section line and a connector line print as spec §1.15's example, read on a fixture.

  **Verification:**
  - [x] `npx vitest run src/systems/chordSweep.test.ts` passes.

  **Dependencies:** Tasks 14, 17.

  **Files:** `src/systems/chordSweep.ts`, `src/systems/chordSweep.test.ts`

  **Estimated scope:** M

  **As built:** **The 121 grid worlds' openers and setlists fail no check,** old or new. **One change outside the
  task's files: the song now carries walkOf's `fallback`.** `songForm.ts`'s `plain()` stripped the mark, so the sweep
  could not list a fallback (§1.15 "every fallback marked"). `walkFor` now returns the walked type with the mark, and
  `SongSection` gains `fallback?: true` beside `unended`, on the type's sections, the ending chorus's included, and on
  an outro's own walk, never on an intro or outro that plays another section. Its test, `songForm.fallback.test.ts`,
  wraps walkOf to mark three types, because the live table almost never falls back. **The checks as built:** `move`
  reads each move in the arriving chord's key, so a connector that switches keys reads its switch chord in both; a
  needed or lifted connector's first chord must follow the leaving chord (its search starts there), but a breath, a
  borrowed or a pinned one's need not (a breath is walked to the arriving chord, not from the leaving one). `repeat`
  compares the chords themselves, so V of C then I of G is a repeat, and a repeat is listed only as a repeat, not as a
  move as well, so each fixture fails one check. `join` skips a role the table lacks (`move` names it), and two
  choruses in a row (connectorTypeOf names no type) are one section's loop and not checked. `key` is the steps round
  the circle against the band's, then the sharing. **The lines:** a section line starts with its label (the label
  already names the type: `verse in C · I ii7 V vi7 · 2 passes`), then the doubled or ending mark, the variant
  (`(the chorus, plainer)`, `(the section before, ended)`), the key move on a chorus or bridge (`key kept`, `key
  moved C→G (one step; shares C)`, the shared chord the first of the table's in the key before), and `fallback`,
  `unended`. A connector's line is `↳ verseOutro C→G · IV V · needed (no move Am7 → G)`, its label naming both keys
  where it switches (as the overlay's chord line does). A chord line adds the role after the place and the move it
  came from after the reasons, as the song holds it: `vi7 → IV · row 4 transposed +5`, not `move vi7 → IV`. **A
  `## Marks` part** follows the checks: every fallback and unended outro by world, song and section, or `None.`.
  **The tallies:** the roles count a song once for each label of a type (a returning chorus once), so the
  histogram sums to the picks; the connectors count every one laid; key changes count a song's chorus and bridge
  once each; the lengths are a song's chords × passes × the hold at `SWEEP_BPM` (100, now exported; the harness reads
  it). **Mutants:** 33 run. 31 killed, after one case was added (two choruses in a row, played once, not checked:
  the exemption's mutant lived without it). One guard was deleted as dead (a connector given no `keyFrom`: no
  connector's type is chorus or bridge). One is equivalent on the live table: dropping the sharing half of the key
  check, because every pair of keys shares a chord (Task 6's finding); the check stays, as the spec asks.
  Full suite: 16,064 pass, the one case already skipped; `build:types` and lint clean.

- [x] **Task 20: the runs: the sweep, the song run and the cost**

  **Description:** `npm run sketch:chords` on the branch; the tallies into Results under "Gate R2". `npm run
  sketch:songs` for the lengths with connectors and 4-to-8-chord sections beside the catalogue's Results (THE_CATALOGUE
  Gate A), the always-on criteria and anything over 7 minutes, which is put to him at Gate R2. The cost: `songOf`'s
  time for a world's opener and setlist with chords built, in µs over the grid, beside the catalogue's figure for
  today's form (taken in the same harness run on `main`'s commit first, for a fair pair), and `chordAt`'s step time
  beside `chordRowAt`'s the same way. No bar: reported.

  **Proof:** Run — the three runs, their numbers in Results.

  **Acceptance criteria:**
  - [x] Results holds: the sweep's tallies; the song run's lengths by shape beside the catalogue's; the always-on
        lines met or missed; songs over 7 minutes listed; the two costs as pairs.

  **Verification:**
  - [x] The runs above, recorded.

  **Dependencies:** Tasks 18, 19.

  **Files:** none (Results in this plan)

  **Estimated scope:** XS

  **As built:** Results, "Gate R2". The sweep: 0 checks failed, no label over 5 %, no role over 40 %, no fallback.
  **Two misses for him:** the opener's chorus inside 70 s (now 173 s at 25 BPM, 108 s at 40, 80 and 160, 72 s at
  60 and 120), and songs over 7 minutes (298 of 540 at 40, 80 and 160 BPM, against the catalogue's 130). The
  worked-table criterion is missed everywhere because it counts SONG_FORM's drafted progressions; left in the harness
  for his word. The cost: `songOf` about 24 times (under 1 ms median, once a world), the step's chord read about 3
  times (under 1 µs). The `main` side ran in a scratch worktree of c89a565f, removed after.

- [x] **Task 21: `docs/reference/CHORD_GRAMMAR_SHEET.md` — the sheet; `CATALOGUE_SHEET.md` removed at his word**

  **Description:** The new sheet (A24): the roles table as the code holds it (each row's name, chord in C, recipe,
  distance, sections, next, ends), the bridge column, the twelve keys and how a role becomes a chord in one (the
  recipe section is a stub until Task 30, saying the stone voices today), how to read the sweep (the lines, the
  reasons, the marks `needed` `breath` `lifted` `borrowed`, `unended`, `fallback`) and how to strike a reason, how to
  pin a written progression and a connector (`?pin=verse:A:I-ii7-V-I`, `verseOutro:A:ii7-V7`; an illegal move plays
  with a console warning). `CATALOGUE_SHEET.md` is deleted and its links (`CLAUDE.md`'s SONG_SYSTEM line names it;
  `SONG_SYSTEM.md`'s "Adding a row") repointed **only on his word** (Q14); until then the sheet's head says the
  catalogue sheet is superseded.

  **Proof:** Read — human review. No test file.

  **Acceptance criteria:**
  - [x] Every role, move, key and constant named in the sheet matches `chordRoles.ts` and `constants/index.ts` as
        shipped (spot-checked row by row).
  - [x] The pin examples parse by `parseWritten` (checked by hand in a test run or the dev console).

  **Verification:**
  - [x] Manual review (Crawford, 2026-12-08); links resolve.

  **Dependencies:** Task 20.

  **Files:** `docs/reference/CHORD_GRAMMAR_SHEET.md`, `docs/reference/CATALOGUE_SHEET.md` (removed at his word)

  **Estimated scope:** S (docs only)

  **As built:** The sheet holds the words, the roles table row by row from `ROLES` (with each role's chord in C, its
  quality, distance, sections, next and ends), the bridge column (written, played from Task 35), the chord grammar
  constants, how a song is walked and joined, how a role becomes a chord (the recipe a stub: the stepping stone voices
  today), how to read the sweep and its marks, a table of strikes (what reads wrong, which field or constant to edit),
  and how to pin a section and a connector with a link for each preset. **`CATALOGUE_SHEET.md` is kept:** Q14's
  default is "replaced and deleted", but this task and the spec's "ask first" list leave the deletion, and the
  repointing of `CLAUDE.md`'s SONG_SYSTEM line and SONG_SYSTEM.md's five links, to his word; the new sheet's head says
  the old one is superseded. **The pin examples,** run through `parsePinParam`, `parseWritten` and `pinFaults` under
  `vite-node`: `verse:A:I-ii7-V-I`, `chorus:Eb:vi7-IV-I-V` and `verseOutro:A:ii7-V7` parse with no fault; `verse:A:
  I-bIII-IV-I` warns `pin: verse plays I → bIII, a move the table lacks`; `verse:a:I-ii7` and `verse:A:I-vii` are
  ignored with a warning; the verseOutro pin is forced at Kryndara's opener's verse-to-chorus join. **Found, for
  him:** a pinned section of two passes whose last role does not lead to its first is played without a warning
  (`pinFaults` reads the typed moves, not the cycle), and the spec's own example `verse:A:I-ii7-V-I` is one: its
  second pass starts `I` after `I`. Links resolve; the manual read is his.

- [x] **Task 22: `SONG_SYSTEM.md`, `HARMONY_SYSTEM.md`, `PROCEDURAL_GENERATION.md`, `ROBOT_LIFECYCLE.md` — the form on walks**

  **Description:** `SONG_SYSTEM.md`: "The words" gains the spec's (a key, a role, the roles table, a move, a walk, a
  written progression, a connector, the sweep); "The three tables" becomes the shapes and cast rows with the roles
  table pointed to; "The setlist and its draws" loses the deal and gains the walks, the keys, the alike rules on
  labels; a new "The joins and the connectors" section; "The chord" names `chordAt`; "The pin" and "Seeing it" the
  new forms; "Adding a row" becomes adding a role or a move (the sheet) and the small-type rows' fate.
  `HARMONY_SYSTEM.md`: a status line that the twelve rows are the walk slice's stepping stone (`stoneChord`,
  `transposeRow`) and go at the recipe slice; `chordRow`'s callers now (`chordWalk.ts` alone). `PROCEDURAL_GENERATION.md`:
  the walk and join streams in the song's table. `ROBOT_LIFECYCLE.md`: the shapes without their small sections,
  connectors as borrowers, nobody out for a connector. The spec's Status; roadmap 102's Open list; plan.md's Stage 5
  line.

  **Proof:** Read — human review. No test file.

  **Acceptance criteria:**
  - [x] Every function, stream and constant named is spot-checked against the shipped source; no doc names
        `PROGRESSIONS`, `dealOf` or `chordRowAt` as live.

  **Verification:**
  - [x] Manual review (Crawford, 2026-12-08); links and anchors resolve.

  **Dependencies:** Tasks 13 to 20.

  **Files:** `docs/SONG_SYSTEM.md`, `docs/HARMONY_SYSTEM.md`, `docs/PROCEDURAL_GENERATION.md`,
  `docs/ROBOT_LIFECYCLE.md`, `docs/specs/CHORD_GRAMMAR.md`, `docs/todo/roadmap.md`, `docs/todo/plan.md`

  **Estimated scope:** S (docs only)

  **As built:** `SONG_SYSTEM.md`: the intro and the diagram on walks; "Where it lives" with `chordRoles.ts`,
  `chordWalk.ts`, `chordSweep.ts`, the sweep's harness, `Written`, `BuiltChord`, `chordAt` (`PlayedChord`), roadmap
  102's constants and the new sheet, and without `Progression`, `PROGRESSIONS`, `dealOf`, `chordRowAt` and `DealRow`;
  "The words" gains a key, a role, the roles table, a move, a walk, a written progression and its label, a chord, a
  connector and the sweep, and loses the deal and the small sections (now "the small types", the connectors' names);
  "The three tables" is the shapes, the cast rows and the map rows, the progressions table gone and the roles table
  pointed to, the shapes as they now are; "The setlist and its draws" has the walk and join streams, a new "The walks"
  (the walk order, a walk, a key move, verse, chorus and bridge differing, `BAND_UNTIL_DIAL` and the stone) and "What
  a song draws" (the alike rule on labels, `sameSong`); a new "The joins and the connectors"; "The chord" on
  `chordAt`; "The pin" with the part table, forced connectors and typed moves the table lacks; "Seeing it" with the
  new song-line tail and chord lines (their notes the stone's, checked under `vite-node`); the runs with the sweep's
  real layout (Kryndara's opener, copied from `chord-sweep.md`) and Gate R2's numbers; "Adding a row" as a role or a
  move, the small types' rows, and a shape of drawn types; Testing with `chordRoles`, `chordWalk`, `chordSweep` and
  the fallback file. The ending chorus, the section maps and the borrowers read "connector" for "small section".
  `HARMONY_SYSTEM.md`: a status paragraph (the twelve rows are the stepping stone, ten roles cut from rows 0 to 9,
  rows 7, 10 and 11 unplayed, `chordWalk.ts` `chordRow`'s one caller, the table gone at Task 26); `chordAt` in place
  of `chordRowAt` throughout; "Adding a chord" as a role; the Melody Logic wording noted as waiting on Q13.
  `PROCEDURAL_GENERATION.md`: a row for `songForm.ts` and `chordWalk.ts`, and a new "The song form: the `:song:`
  streams" table with the walk and join streams. `ROBOT_LIFECYCLE.md`: "Nobody comes out for a connector" (the
  shapes, connectors as borrowers either side) and the song sim's connector line. **Beyond the task's files:**
  `AUDIO_SYSTEM.md` (three lines), `BEAT_CLOCK.md` and `MELODY_SYSTEM.md` (one each) named `chordRowAt` as live, now
  `chordAt(...).notes`; `CATALOGUE_SHEET.md` said it was true to the code, now headed superseded and kept unedited
  below (Q14 is his); the new sheet's chord-line example had a wrong fourth note (`B F# D A`, the stone plays
  `B F# D B`). **Checked:** every backticked name in the added lines is in `src/` or `scripts/` but `PROGRESSIONS`,
  named as gone; no doc names `PROGRESSIONS`, `dealOf` or `chordRowAt` but as gone or replaced; a link and anchor
  check over the twelve docs touched finds no broken link the edits made (16 broken before, the same 16 after, none in
  these edits). The manual read is his.

### Checkpoint D = Gate R2: the table and the joins (stop)
- [x] `npm run build:types`, `npm run lint`, `npm test`, `npm run build` all clean. (2026-12-08, after Task 23, on
      272a0f54: types clean; lint 0 errors, the 4 `gemShape.tsx` react-refresh warnings as before; build clean, the
      chunk-size note as before; `npm test` 386 files, 16,066 passed, 1 skipped, 0 failed, and vitest exits 1 on two
      `[vitest-worker]: Timeout calling "onTaskUpdate"` unhandled errors, its own RPC timeout under load (backlog 66),
      raised by no test.)
- [x] `npm run sketch:chords` rerun on the branch's last commit; the file is his to read: the three presets and as
      many of the hundred as he likes, as written progressions in keys with the moves, the connectors and their
      reasons, on today's voicings transposed. **He strikes reasons, not notes:** a move off a role's list, a role's
      tag, a distance, an ends mark, a connector that stalls, a key move that lurches. Each strike is an edit to
      `chordRoles.ts` or a constant, and the sweep is rerun until it reads clean to him.
- [x] The song run's lengths and any song over 7 minutes, put to him here.
- [x] Reviewed with Crawford (2026-12-08): the findings put to him, his strikes are Task 23; his PR; merge before
      slice 3 branches.

**The checks, run 2026-12-07 on 44e11682 (Task 22):** `npm run build:types` clean; `npm run lint` 0 errors, the 4
react-refresh warnings in `gemShape.tsx` that were there before; `npm run build` clean (the chunk-size note as
before). `npm test`: 16,063 passed, 1 skipped, **1 failed**: `aspectDeal.widened.test.ts`'s "lfoLink.lpf.frequency:
a lit share of 1 ties the master low-pass live …" (`hpf.frequency` also moved), a file this branch does not touch. It
passes alone (23 of 23), and the whole suite passed at Task 19 on the same code (Tasks 20 to 22 changed only docs and
the harness's text), so it is an order-dependent flake. Not chased; whether it is recorded or removed is his. So the
first box stays open. `npm run sketch:chords` on 44e11682 reads as Task 20's: 103 worlds, 458 songs, 0 checks
failed; connectors 814 (706 needed, 108 breath); key changes 198, 15 worlds with none; no fallback or unended outro;
the same label, role and length tables. The song run's lengths and the songs over 7 minutes are in Results, "Gate
R2". **His read of `scripts/sketch/out/chord-sweep.md` and his strikes (Task 23) are next.**

- [x] **Task 23: his strikes, pinned**

  **Description:** Every strike from Gate R2 written into `chordRoles.ts` or `constants/index.ts`, with `chordRoles.test.ts`
  still green (a strike that breaks an invariant is put back to him), the sweep rerun, the song files' pins that move
  re-pinned and named, the sheet and the spec's §1.4 and §7.3 updated to match. Zero strikes is a line in Results
  saying so.

  **Proof:** Read — the strikes in Results, each named; Run — the sweep rerun.

  **Acceptance criteria:**
  - [x] Results, "Gate R2 decisions", lists each strike and the row or constant it changed, or says he struck none.
  - [x] The table and the sheet agree row for row; the spec's §1.4 table matches the code.

  **Verification:**
  - [x] `npx vitest run src/data/chordRoles.test.ts` passes; the song files pass; the sweep rerun.

  **Dependencies:** Gate R2.

  **Files:** `src/data/chordRoles.ts`, `src/constants/index.ts`, `docs/reference/CHORD_GRAMMAR_SHEET.md`,
  `docs/specs/CHORD_GRAMMAR.md`, and the song files whose pins move

  **Estimated scope:** XS to S (by his strikes)

  **As built (2026-12-08):** His strikes are in Results, "Gate R2 decisions": two roles (`bV7`, `III7`) and their
  moves, written by him into `chordRoles.ts` and the stone; `WALK_CHORDS` verse and chorus 4 to 6; the harness's
  worked table removed; `pinFaults` reads a pinned part's coming round (RED first: the coming-round case failed on the
  old `pinFaults`, then passed; three mutants killed: every part read, none read, the move read first to last).
  `chordRoles.test.ts` 11 of 11 (five roles end a song now, `III7` the fifth). The
  `III7` case in `chordWalk.test.ts` was written for a plain E7 and his row is a flat nine "for now": the case now
  holds his row (in C and in G), one line to swap back if the row goes plain. The pins that moved, old → new, each for
  the shorter walks unless named:
  - `songForm.test.ts`: the chord count case's walks 4 to 8 → 4 to 6; the borrower sweep 24 → 48 grid worlds (24
    drew no borrower whose neighbour has a group not out on its edge bar); `-64:-114`'s spells (intro 100–123 →
    100–119, chorus 124–159 → 120–149 with F to 149 → 138, chorusOutro 160–163 → 150–153, verse 164–199 → 154–183
    with A from 186 → 172, verseOutro 200–203 → 184–187, last chorus 204–239 → 188–217, outro 240–251 → 218–227, gap
    252 → 228, song 1 254 → 230) and the `spellOf`, `runEnd` and `entranceOf` numbers read from them; the pin
    fixtures `C:I-bIII-I` → `C:I-bIII-IV` and the clean and ending cases' chorus of four chords → five, so each still
    names only the fault it is about (for the coming-round warning).
  - `robotSystems.test.ts`: `376:-446` at 80 BPM from 100 (intro 100–119 → 100–115, chorus 120–139 → 116–139,
    verse 144–175 → 144–167, a verseOutro 168–171 laid, last chorus [4] 176–195 → [5] 172–195, outro [5] 196–205 →
    [6] 196–203, gap [6] 206 → [7] 204, song 1 208 → 206; the freelancers' run to 203, A's 116–143 and 172–203); under
    the `end:` pins the last chorus [5] 100–123, the thinning fade [6] 124–155 (A to 155, F 147, C 139, B 131, gap 156,
    next 158) and the master fade [6] 124–147 (gap 148, next 150); `-64:-114` as above; the ticks to 1247 (a chorus
    laid from 1236, 24 bars).
  - `AudioEngine.test.ts`: roadmap 100's Task 30 live-tick block on `-64:-114` (play 100–176, the join from 172, the
    leave at 138; the tempo drag 100–121, to 140, then 122–165 with `nextAt` 150; the fade jump 100–172 then 173–178).
  - `chordSweep.test.ts`: Kryndara's opener five sections → six (a chorusIntro now joins its intro to the chorus).
  - `hudLines.test.ts`: the widest song line from world 0:0's song 2 → world 1:1's song 1 (0:0's song 2 has eight
    sections now), the same line.
  - `spawnSystem.songStart.test.ts`: the clean pin `chorus:A:I-ii7-V-I` → `chorus:D:I-vi7-IV-ii7-V` (the old one now
    warns, coming round I → I).
  - `workLoop.integration.test.ts`: the world (3, 8) → (5, -11), found by applying every case's preconditions to the
    grid ((3, 8)'s opener gained an outro of its own, a chorusOutro before it and a five-chord chorus).

  The 31 song files: 2,752 passed, 1 skipped (as before). Docs: the sheet's roles table (the Quality column
  `dominant 7` for both, as the code has it) and numbers, its pin examples moved to `verse:A:vi7-ii7-V-I` (which comes
  round) with the warning named; the spec's §1.4 table, §1.5, A7 and §7.3; `SONG_SYSTEM.md` (the walk's counts, the
  pin's coming round, the harness, the Gate R2 numbers); `HARMONY_SYSTEM.md` (the stone's two new rows).

---

## Slice 3: `feature/chord-recipe`

## Phase 5: The recipe

- [x] **Task 24: `harmonySystem.ts` — `spellChord` and `chordScale`**

  **Description:** `spellChord(rootPc, intervals, key)` spells a chord's tones from its root as spec §1.10: the root's
  letter, each tone by its letter step from the root with the accidental following; a black-key root tried flat then
  sharp, the spelling with no double accidental and none of `Cb Fb E# B#` winning, ties decided by `key`'s side
  (sharp keys `G D A E B`; flat keys the rest and `C`). `chordScale(quality, rootPc)` is the set of seven pitch
  classes of the quality's scale (major scale for `major`, `major7` and `sus`; dorian for `minor7`; mixolydian for
  `dominant7`). Pure. No caller yet.

  **Proof:** RED test — `src/engine/harmonySystem.test.ts`: `spellChord` (a missing export first): G♭ major is
  `Gb Bb Db`; F♯ minor 7 is `F# A C# E`.

  **Acceptance criteria:**
  - [x] `Gb` major `Gb Bb Db`; `F#` minor 7 (in A) `F# A C# E`; `B` major `B D# F#`; `Ab` dominant 7 flats
        throughout; `Db` major in `Db` flats; an `E` major in `E` sharps; no result holds `Cb`, `Fb`, `E#`, `B#` or a
        double accidental for any role in any key.
  - [x] `chordScale('minor7', 2)` (D dorian) is `D E F G A B C`'s classes; the five scales have seven classes each
        and hold their chord's tones.
  - [x] Mutant: ties decided by the root's side instead of the key's (an F♯ chord in a flat key spelt sharp).

  **Verification:**
  - [x] `npx vitest run src/engine/harmonySystem.test.ts` passes.

  **Dependencies:** None (slice 2 merged).

  **Files:** `src/engine/harmonySystem.ts`, `src/engine/harmonySystem.test.ts`

  **Estimated scope:** S

  **As built:** spec §1.10's rule leaves one chord with no clean spelling: a dominant 7 on pitch class 1 (`Db F Ab
  Cb` holds Cb, `C# E# G# B` holds E#), which the table plays as `V7` in Gb, `bV7` in G, `II7` in B and `III7` in A.
  So the "no `Cb` … for any role in any key" line could not hold on the rule as written. The fill-in (Claude's, for
  Gate R3): when neither spelling is clean, the key's side is taken and each awkward name is given its plain one (Cb
  as B, E# as F), so `Db Ab F B Eb` in Gb and `C# G# F B D#` in A. One kind of accidental still holds. `spellChord`
  takes semitone intervals (14 the ninth, 17 the eleventh) and reads each by a fixed letter step (the tritone as a
  flat fifth, 8 as a flat sixth; neither is a recipe tone). `chordScale` returns its classes in scale order from the
  root. The test reads spec §1.9's tones per quality from a table of its own. Thirteen hand-run mutants: the plan's
  (ties always flat, the root's side) killed, and ties always sharp, C on the sharp side, the awkward-name and
  fallback checks, dorian and mixolydian read as major, the ninth's letter step, the accidental's sign and the
  one-clean pick, all killed. Two survived the first run: dropping the double-accidental check (every double the
  role sweep meets also holds an E# or B#, so a case was added, E♭ major in E, which D# F## A# would be) and
  `mod12(interval)` → `interval % 24 % 12`, equivalent for every interval the recipes hand in (none is negative or
  past 23).

- [x] **Task 25: `harmonySystem.ts` — `voiceChord`: the five recipes, the colours, plain back slots**

  **Description:** `voiceChord(role, key, colours, before?): BuiltChord` as spec §1.9's table: slots 0 to 2 the root,
  the fifth, the third (the fourth for `sus`); one colour fills slot 3 and slot 4 repeats the third (or fourth), two
  colours fill 3 and 4 (the first then the second colour of the quality's row); slots 5 to 7 are root, third, fifth
  here (the voice-led version is Task 34; `before` is accepted and unused, with a comment naming it); `tones` all
  true; `name` from the root's spelt letter and the quality (`Bm7`, `E7`, `Ab maj7`, `Csus`, `D`); `notes` through
  `spellChord`; `from` is left for the caller. Every note is in `chordScale`.

  **Proof:** RED test — `harmonySystem.test.ts`: `voiceChord` (a missing export first) for `I` in C at two colours is
  `C G E D A C E G`.

  **Acceptance criteria:**
  - [x] For every role in every key at one and two colours: eight names, one kind of accidental, four or five
        distinct notes, slots 0 to 2 the root, fifth and third (fourth for sus), every slot in the chord's scale and
        one of its chord tones.
  - [x] `I` in C at two colours is `C G E D A C E G`; at one colour `C G E D E C E G`; `ii7` in A at two is
        `B F# D A E B D F#`; `Isus` in C at two is `C G F D A C F G`.
  - [x] Mutant: the colour slot reading the wrong degree (a seventh for the major's ninth).

  **Verification:**
  - [x] `npx vitest run src/engine/harmonySystem.test.ts` passes.

  **Dependencies:** Task 24.

  **Files:** `src/engine/harmonySystem.ts`, `src/engine/harmonySystem.test.ts`

  **Estimated scope:** S

  **As built:** three small moves from the description and spec §4's signature. (1) It returns
  `Omit<BuiltChord, 'from'>`, not `BuiltChord`, so Task 26's caller must set `from` (the compiler holds it) rather
  than a blank leaking through. (2) `before` is typed `Pick<BuiltChord, 'notes'>`, all Task 34's lead reads; a
  `BuiltChord` still fits. It is `_before` in the code (the lint rule's unused-argument mark), with a comment naming
  Task 34. (3) A name has no space: `Abmaj7`, as the stone, the sweep's widths (`Dbmaj7`) and `chordWalk.test.ts`
  already print it, not the description's `Ab maj7`. All five recipe tones are spelt together by `spellChord` at
  either number of colours, so a chord's spelling and name do not move with its colours (a case holds it over every
  role and key). The recipe table is semitones above the root, 14 the ninth and 17 the eleventh. A role the table
  lacks throws. Fourteen hand-run mutants: the plan's (the major's first colour the seventh) killed, and the other
  four recipes' colours and the sus fourth, slot 4 at one colour (the root; always the second colour), the back
  slots' order, the name's ending, the root's degree, the key's side handed to `spellChord`, a tone marked false and
  the unknown-role throw, all killed. One survived and is equivalent: spelling only the tones a colour count uses
  (four at one colour). On this table the second colour never decides which spelling wins, as the every-role
  same-name case shows by passing under it.

- [x] **Task 26: `chordWalk.ts`, `songForm.ts`, `harmonySystem.ts` — every chord through `voiceChord`; the stone and the twelve rows removed**

  **Description:** `songForm.ts` builds every section's and connector's `chords` with `voiceChord` at two colours
  (`COLOURS_BY_BAND[BAND_UNTIL_DIAL]`'s one value), the intro variant at one (spec §1.8: plainer whatever the dial
  says), `before` handed in as today, `from` set by the walk. `stoneChord`, `transposeRow` and the three written
  rows leave `chordWalk.ts`; `HARMONY_PALETTES`, `chordRow` and `CHORD_ROW_COUNT` leave `harmonySystem.ts`, with
  `harmonySystem.test.ts`'s `chordRow` describe and "the chord table as it grows" describe (their eight-names,
  one-accidental and distinct-notes cases live on in the recipe's cases of Task 25), and `chordSweep.ts`'s "real row"
  check goes with the table. `pitchClass`, `stepInPalette` and `chordLadder` stay. **This changes every chord's
  notes** (not the keys or roles: the walk streams are untouched), and note-level pins across the song files are
  re-pinned.

  **Proof:** RED test — `songForm.test.ts`: every chord of every section of world `12:68`'s opener equals
  `voiceChord` of its role in its key at the section's colours (fails: the stone's rows differ).

  **Acceptance criteria:**
  - [x] Over the grid: every chord's `notes` equal `voiceChord(role, key, colours)`'s for its section (two colours;
        one on an intro variant); every chord's `from` names its move or `first pick`; no `transposed` in any `from`.
  - [x] `chordRow`, `CHORD_ROW_COUNT`, `HARMONY_PALETTES`, `stoneChord`, `transposeRow` are gone and `npm run
        build:types` is clean; `grep -rln "chordRow\b" src` finds nothing.
  - [x] The keys and roles of every grid world's songs are unchanged from Task 23's sweep (a case holds a world's
        labels against pinned values from the slice 2 file).

  **Verification:**
  - [x] The song files pass, each moved pin named; `npx vitest run src/engine/harmonySystem.test.ts
        src/engine/chordWalk.test.ts src/systems/chordSweep.test.ts` passes.

  **Dependencies:** Task 25.

  **Files:** `src/engine/songForm.ts`, `src/engine/songForm.test.ts`, `src/engine/chordWalk.ts`,
  `src/engine/chordWalk.test.ts`, `src/engine/harmonySystem.ts`, `src/engine/harmonySystem.test.ts`,
  `src/systems/chordSweep.ts`, and the song files whose pins move

  **Estimated scope:** M (three source files, mostly deletion; pins across the song files)

  **As built:** `songWalks.ts` (where Task 23's review moved the walks and joins, not `songForm.ts`) builds every
  chord with a new `chordOf(role, key, colours, before?)`: `voiceChord`'s chord, `from` the move from `before`'s role
  (`vi7 → IV`) or `first pick`; `before`'s notes are handed on, unread until Task 34. `COLOURS_UNTIL_DIAL`
  (`COLOURS_BY_BAND[BAND_UNTIL_DIAL][0]`, 2) voices every section and connector; an intro walked as the chorus's
  variant takes the low band's (1). `chordAt` with no song is `chordOf('I', 'C', 2)`. The RED case failed on the
  intro's first chord (the stone's notes); it and two more live in `songForm.test.ts`'s "every chord through the
  recipe" describe (every chord of the grid against `voiceChord` and its exact `from`; world 12:68's four songs'
  labels pinned from the code before the change). The plan's "real row" check in `chordSweep.ts` no longer existed;
  its only stone read, `sharedName`, reads `voiceChord`'s name. **Beyond the plan's file list:** five test files read
  `chordRow` as a fixture palette and two sketch harnesses read it (`build:types` covers `scripts/sketch`): single
  pinned palettes became literal arrays of the old rows (`companySeats.test.ts`'s `CGE`, `melodyRegistry.test.ts`'s
  `ROW_0`/`ROW_5`); every-row sweeps walk the recipe's chords (`harmonySystem.test.ts` every role in every key at
  both colours; `companySeats.test.ts` every role in C at one and two colours by turns, 15 chords, because all 360
  timed its ladder sweep out at 5 s in a full run; `companySeats.worlds.test.ts` and `companyLeads.harness.ts` every
  role in C at two; `howBusy.harness.ts` I, vi7, IV, V7 in C). `AudioEngine.test.ts`'s "the step reads no
  chord-table row" (Task 15) describe went with `chordRow`. `scripts/perf/robot-loudness.mjs` read `chordRow` and
  `chordRowAt` (gone since Task 13, so already broken); it now reads `chordAt(...).notes`. `songForm.pinMemo.test.ts`
  counts `voiceChord`'s calls and gained a precondition that the count moves. **Pins moved:** `songForm.test.ts`'s
  oracles (`builtFrom`, the joins' chords, the pinned connector, the no-song chord) now read `voiceChord`;
  `chordWalk.test.ts`'s stone describe removed, its JSON round trip kept on `voiceChord`; `AudioEngine.test.ts` I in
  C's slot 4 B → A (melody order, both `PALETTE` fixtures, two comments), world 0:0's intro bVI in Ab spelt `Emaj7`
  so the announced pitch `Ab4` → `G#4`, and the front company's lead bar a slot higher than co's (`HIGHER`, was
  `LOWER`: a slot lower its chair sang F#3, Bsus's own slot 7 at one colour, and the precondition failed). **For Gate
  R3:** (1) III7's flat nine (Crawford's "for now" at Gate R2) is gone: the recipe's dominant 7 takes the ninth, so
  E7 is `E B G# D F#`; (2) a black-key root takes the other side to the key where its own is awkward (bV7 in C
  `F#7`, was `Gb7`; bVI in Ab `Emaj7`), one kind of accidental a chord but not a section. Twelve hand-run mutants:
  eleven killed (each colour choice, each `before`, `from`'s two branches, the no-song chord's key and colours); one
  survived, the `type === 'intro'` half of the plainer test (only an intro is walked as the chorus's variant), so it
  was removed. Full suite: 388 files, 16,106 passed, 1 skipped; exit 1 on backlog 66's two `onTaskUpdate` timeouts
  only. Types (app and sketch), lint (four warnings, none new) and build clean.

- [x] **Task 27: `harmonySystem.ts`, `companySeats.ts`, `melodyRegistry.ts`, `AudioEngine.ts` — the ladder from chord tones**

  **Description:** `chordLadder(notes, tones?)` skips a slot whose `tones[slot]` is false; with no mask, today's rungs.
  `chairSlot(palette, …, tones?)` and `chairEvents(palette, …, tones?)` hand it through; `melodyRegistry.ts`'s seated
  bar takes `tones` beside `palette` and its memo key carries it (`tones.join('')`); `entriesForStep` and `readOn`'s
  callers in `AudioEngine.ts` hand `chordAt(...).tones` in. With every tone true until Task 35 the behaviour is
  today's; the tests prove the skip on a fixture mask. `AudioEngine.test.ts`'s `harmonySystem` mock keeps
  `chordLadder` real (it is pure) or spreads the actual module.

  **Proof:** RED test — `harmonySystem.test.ts`: `chordLadder(['C','G','E','D','A','C','E','G#'], [true × 7, false])`
  has no rung at slot 7 (fails: slot 7's G♯ is a rung today); `companySeats.test.ts`: with that mask `chairSlot`
  steps over slot 7.

  **Acceptance criteria:**
  - [x] With no mask `chordLadder` is unchanged (its existing cases pass unmodified); with a mask a false slot is
        never a rung, and a class whose only slot is masked is not on the ladder.
  - [x] A chair never lands on a masked slot: with a leaving row whose slot 7 is a bridge tone the ladder has one
        rung fewer and `chairSlot` steps over it; `chairEvents` with and without the mask differ only where a chair
        would have landed on it (as built: or would have crossed it; see As built).
  - [x] `melodyRegistry`'s memo key differs when only the mask differs (mutant: the mask left out of the key).
  - [x] Every test file that mocks `lfoEngine`, `harmonySystem` or `companySeats` passes (`grep -rln "vi.mock(.*\(harmonySystem\|companySeats\)" src`).

  **Verification:**
  - [x] `npx vitest run src/engine/harmonySystem.test.ts src/engine/companySeats.test.ts
        src/engine/companySeats.worlds.test.ts src/engine/audioEngine/melodyRegistry.test.ts src/engine/AudioEngine.test.ts`
        passes.

  **Dependencies:** Task 26.

  **Files:** `src/engine/harmonySystem.ts`, `src/engine/harmonySystem.test.ts`, `src/engine/companySeats.ts`,
  `src/engine/companySeats.test.ts`, `src/engine/audioEngine/melodyRegistry.ts`, `src/engine/AudioEngine.ts`

  **Estimated scope:** M (four source files, one argument threaded through)

  **As built:** `chordLadder(palette, tones?)` skips a slot marked false; `chairSlot` and `chairEvents` take `tones?`
  last; the registry's seated bar takes it beside `palette`, and its memo key carries it as a string of 1s and 0s
  (`tones.join('')` would print `truetrue…`); `entriesForStep` takes it as an optional last argument, after `place`,
  not beside `palette`, so its 35 calls in `melodyRegistry.test.ts` stand unchanged (absent, every slot counts).
  `stepNotes` reads `notes` and `tones` from one `chordAt` and hands both in. `readOn`'s other caller (the step's
  group levels) reads no chord, so only `stepNotes` changed. `AudioEngine.test.ts`'s `harmonySystem` mock already
  spread the actual module. **Three things for Gate R3.** (1) Claude's fill-in, the plan and spec being silent: a
  lead may sing a bridge tone itself (its slot 7 on a leaving bar, Task 35), whose class is then off the ladder;
  its chair counts from the chord tone next to it in the chair's own direction, so an interval of 0 is that tone
  (a second chair over G#4 sings A4 going up, G4 going down), and where that tone is past the range it takes the
  chord tone the other side. (2) The second criterion as written was not exact: a ladder a rung shorter moves every
  chair move that crosses the bridge tone one rung on, not only one that lands on it (on C G E D A C E G#, G4 up two
  is A4 unmasked and C5 masked); the `chairEvents` case states it so. (3) Spec §1.9 and its done-line say "the
  chairs and the pitch step never land on" a bridge tone; no task masks the pitch step: `stepInPalette` (a note's
  `pitchStep` in `stepNotes`, and `leadSounding`) still walks every slot's class. Nothing differs until Task 35,
  where it bites; his to place. RED cases: `harmonySystem.test.ts` "with a chord-tone mask" (five; the all-true
  and back-slot sweeps passed at RED as guards), `companySeats.test.ts` "chairSlot with a chord-tone mask" (six)
  and a `chairEvents` case (written after both were threaded, so it passed on arrival; the mutant below proves it),
  `melodyRegistry.test.ts` two (the memo key; a seated chair over a bridge tone), `AudioEngine.test.ts` one
  (`chordAt` pinned to a row with a bridge tone; the chair sings A4, C5 where unmasked it would sing G#4, A4).
  Eleven hand-run mutants: ten killed (the mask ignored and inverted, `chairSlot`'s ladder without it, the bridge
  lead counted from the rung below or above either way, `chairEvents`, the memo key, the seated bar,
  `entriesForStep` and `stepNotes` each dropping the mask); one survived and is equivalent: the rungs below a
  bridge-tone lead counted with `<=` (read only when no rung shares its class). Full suite: 388 files, 16,121
  passed, 1 skipped, exit 0. Types (app and sketch) and lint on the changed files clean.

- [x] **Task 28: `chordSweep.ts` — the reason on every slot; the scale and spelling checks**

  **Description:** A chord row's reasons become the recipe's: `bass · fifth · third · ninth · third again · root ·
  third · fifth` (and `sixth`, `seventh`, `eleventh`, `fourth` by quality and colours), read from `voiceChord`'s
  construction (the recipe returns a `reasons: string[8]` beside `notes`, or the sweep re-derives them from the role
  and colours; the plan prefers the former, kept off `BuiltChord` on a sweep-only return). The checks grow: every
  chord-tone slot in its chord's scale and one of its chord tones; one kind of accidental a row; four or five distinct
  notes; the chord's name agrees with slot 0's class and its quality.

  **Proof:** RED test — `chordSweep.test.ts`: the scale check fails a fixture chord with a note off its scale and
  passes the grid.

  **Acceptance criteria:**
  - [x] A chord row prints eight reasons in slot order as spec §1.15's example; the checks fail their fixtures and
        pass every grid world.

  **Verification:**
  - [x] `npx vitest run src/systems/chordSweep.test.ts` passes.

  **Dependencies:** Task 26.

  **Files:** `src/systems/chordSweep.ts`, `src/systems/chordSweep.test.ts`, `src/engine/harmonySystem.ts` (the
  reasons' return, if taken)

  **Estimated scope:** S

  **As built:** **Open Question 27 settled the other way: the sweep reads the reasons off the notes,** not from a
  return of `voiceChord`'s. A section's colours are not on the song (the plainer intro is voiced at one colour, every
  other chord at two, and `songWalks.ts` alone knows which), so the sweep could only ask `voiceChord` again by copying
  that rule. Instead `harmonySystem.ts` names the recipe's tones (`RECIPES` now holds `[interval, ToneName]` pairs,
  `voiceChord` reads the intervals) and exports `chordTones(quality, rootPc)`, the five tones as pitch classes with
  their names, and `QUALITY_SUFFIX`, the name endings `voiceChord` names with. `chordSweep.ts`'s
  `slotReasons(chord, key)` names each slot by the tone its note plays, its role read in the key `keyAt` gives (a
  switched connector's first chords in the leaving key): the root in slot 0 is `bass`; slot 4 playing slot 2's third
  (or fourth) is `third again` (`fourth again`); a slot marked a bridge tone is `bridge tone`; a note none of the tones
  is `off the chord`, as is every slot of a role the table lacks. So it names what is played, at whatever colours,
  and the back slots read `root · third · fifth` until Task 34 voice-leads them (its `led from …` is that task's).
  `SweepChord` gains `tones` (a copy of the chord's marks). **The checks:** `spelling` also fails a row of sharps and
  flats both; `distinct` is four to five (was six), counted over the chord-tone slots only, so a leaving row's bridge
  notes (Task 35) do not count; new `scale` (a chord-tone slot off its chord's scale, `chordScale`), `tone` (a note
  of the scale that is none of the recipe's tones; an off-scale note is `scale`'s alone, so each note is one fault)
  and `name` (the name's root a letter and at most one accidental of slot 0's class, its ending its role's quality's;
  read by class, so `B#` names a chord on C). A role the table lacks gets no `scale`, `tone` or `name` fault: `move`
  names it. **Fixtures moved:** the Task 1 note fixtures put I-chord rows on the fixture's IV, V and vi7 (and ii7's
  notes on vi7); each row is now one its own role's tones fill, so only the check under test fails, and the old
  "four to six" case is now "four or five" (a six-note row also fails `tone`, since five tones is the most a chord
  holds). RED: `chordTones` (a missing export) and `slotReasons` (a missing export), the reason and check cases in
  three new describes. Eleven hand-run mutants: ten killed (no `bass`, `again` on any third, the reasons read in
  the written key, a bridge tone counted in `distinct`, `tone` listing off-scale notes, the name's class unread, no
  row mix, six distinct allowed, no `bridge tone` reason, the eleventh named the ninth; the `again` case was added
  when its mutant first survived); one survived and is equivalent today: `sweepSong` writing all-true `tones` in
  place of the chord's, since every chord is all chord tones until Task 35. Full suite: 388 files, 16,149 passed,
  1 skipped, exit 0. Types (app and sketch) and lint clean; Prettier fails on `chordSweep.ts` and `harmonySystem.ts`
  as it did before the task (not enforced).

- [x] **Task 29: the runs**

  **Description:** `npm run sketch:chords` and its tallies into Results under "Gate R3"; the cost of `songOf` with the
  recipe beside Task 20's; `npm run sketch:songs` only if a length can have moved (it cannot: chord counts are the
  walk's), so it is not rerun and the Results say so.

  **Proof:** Run.

  **Acceptance criteria:**
  - [x] Results holds the sweep's tallies, the checks' counts (zero failures or each listed) and the cost pair.

  **Verification:** the runs, recorded.

  **Dependencies:** Tasks 27, 28.

  **Files:** none (Results)

  **Estimated scope:** XS

  **As built:** Results "Gate R3". The sweep: 0 checks failed, no marks; its tallies equal Gate R2's rerun to the
  digit, since the recipe moves notes, not roles. The cost pair is `main` (0a4392c8, the walk on the stone) against
  the branch (6eca8847), Task 20's `cost.ts` unchanged. `npm run sketch:songs` not rerun: chord counts are the walk's.

- [x] **Task 30: `HARMONY_SYSTEM.md`, `MELODY_SYSTEM.md`, the sheet — the recipe, the spelling, the ladder**

  **Description:** `HARMONY_SYSTEM.md` rewritten around the recipe: the five recipes' table, the skeleton, the colours,
  the plain back slots (voice-led from Task 34, said so), spelling, `chordScale`, `voiceChord`'s signature, the
  ladder's mask, the twelve rows as worked examples (`C maj9` is `I` in C at two colours; `Am11` is `vi7` at two) and
  gone from the code; "Adding a chord" becomes adding a quality (ask first). `MELODY_SYSTEM.md`'s company-melody
  section: the ladder from chord tones. The sheet's recipe section filled. The spec's Status.

  **Proof:** Read — human review. No test file.

  **Acceptance criteria:**
  - [x] Every recipe row, name and signature matches the shipped source; the worked examples match `voiceChord`'s
        output (run once and pasted).

  **Verification:** manual review; links resolve.

  **Dependencies:** Task 29.

  **Files:** `docs/HARMONY_SYSTEM.md`, `docs/MELODY_SYSTEM.md`, `docs/reference/CHORD_GRAMMAR_SHEET.md`,
  `docs/specs/CHORD_GRAMMAR.md`

  **Estimated scope:** S (docs only)

  **As built:** `HARMONY_SYSTEM.md` rewritten on the recipe: the five recipes and the slot table from `RECIPES`,
  `SCALES` and `voiceChord`; the colours (`COLOURS_UNTIL_DIAL` 2, the plainer intro 1, the dial's at Task 33), the
  plain back slots (led from the chord before at Task 34, `_before` unread), the tones mark (all true until Task 35);
  spelling with its fill-in; the API from the source's signatures; the ladder and its mask, with the pitch step's
  unplaced mask (Task 27's item) said; the twelve rows as worked examples beside `voiceChord`'s output for their roles
  in C at one and two colours (a scratchpad `vite-node` run on the branch at 496333e9, pasted), and the four roles no row
  held; "Adding a chord" became "Adding a quality" (ask first). `MELODY_SYSTEM.md`'s company melody: the ladder from
  chord tones, `tones?` on `chairSlot`, `chairEvents` and `entriesForStep`, the bridge-tone lead's fill-in, the chair's
  kept bar keyed by the marks. The sheet: the recipe section filled (the table, the slots, spelling, the name), the
  code list, `Isus` and `bV7` (`F#7` in C) named as the recipe spells them, `III7`'s flat nine gone, the colours under
  the numbers, a real sweep excerpt (Kryndara's opener and a plainer intro) for the stone-era illustration, the slot
  reasons and the recipe checks, three strike rows (a colour, a spelling, a quality). The spec's Status.
  - **One worked example in the description is wrong against the source.** `I` in C at two colours is `C G E D A C E
    G`, a C 6/9, not a C major 9: the major recipe's colours are the ninth and the sixth, so row 0's major seventh B
    is in no role's voicing in C. The doc says so on row 0's line; `vi7` at two colours is an A minor 11 as written
    (the row's five notes, in the recipe's slots). His to judge at Gate R3 if `I` should sound the major seventh.
  - **Two files past the plan's list,** since Task 26 left them naming what it removed (the spec's §2: each slice
    updates what it changed): `SONG_SYSTEM.md` (the intro, "Where it lives", the purity paragraph, the band
    paragraph, the `?debug` example rows and the line under them, "A role", the sweep's lines and checks, the tests)
    and `AUDIO_SYSTEM.md`'s Harmony System paragraph (two lines).
  - **Links:** a scratchpad checker over the six files' relative links and anchors: every link this task wrote
    resolves. Ten broken links found, all older than this task and left alone: `MELODY_SYSTEM.md` →
    `specs/PITCH_REPEAT.md`; `SONG_SYSTEM.md` → `AUDIO_SYSTEM.md#the-songs-share-the-master-fade-roadmap-101` (twice,
    no such heading); `AUDIO_SYSTEM.md` → `#lfo-modulation`, `tasks/BPM_CONTROL.md`, `specs/AUDIO_LOAD_BUDGET.md`,
    `tasks/AUDIO_LOAD_BUDGET.md`, `todo/play-until-in-the-station-findings.md`, `specs/GLOBAL_VOLUME_CONTROL.md`,
    `specs/AUDIO_OUTPUT_DIAGNOSTIC.md`.

### Checkpoint E = Gate R3: the voicings (stop)
- [x] `npm run build:types`, `npm run lint`, `npm test`, `npm run build` all clean.
- [x] The sweep rerun; his read judges the voicings: a recipe line, a colour, a spelling. Strikes are edits to
      `voiceChord`'s recipe table and the sweep is rerun until clean. (Read 2026-12-08; his one strike is Task 31,
      Results "Gate R3 decisions".)
- [x] Reviewed with Crawford; his PR; merge before slice 4 branches. (Slice 4 was built on it, stacked, at his word;
      merged as PR #690, 2026-12-11, first of the three.)

- [x] **Task 31: his strikes, pinned**

  **Description:** As Task 23, for the recipe: the strikes into `harmonySystem.ts`'s recipe table, the tests' expected
  rows and the song files' pins moved and named, the sheet and the spec's §1.9 updated.

  **Proof:** Read and Run, as Task 23.

  **Acceptance criteria:**
  - [x] Results, "Gate R3 decisions", lists each strike, or says he struck none.

  **Verification:** the focused tests pass; the song files pass; the sweep rerun.

  **Dependencies:** Gate R3.

  **Files:** `src/engine/harmonySystem.ts`, `src/engine/harmonySystem.test.ts`, the sheet, the spec, and the song
  files whose pins move

  **Estimated scope:** XS to S

  **As built:** Results, "Gate R3 decisions". One strike: `III7` a dominant 7 flat 9 (`dominant7b9` in
  `chordRoles.ts`; its recipe, phrygian dominant scale and `7b9` ending in `harmonySystem.ts`; `ToneName` gained
  `flat ninth`, which the sweep's slot reasons print). Past the plan's file list: `chordWalk.ts` (`heardAs`, so the
  walk reads the 7♭9 as a dominant 7 and no pin moved; without it Kryndara's song 1 pin in `songForm.test.ts`
  moved), `chordSweep.ts` (the `spelling` check leaves a flat ninth's flat out), `chordRoles.test.ts` (no two roles
  on one degree and quality as the walk hears them) and `HARMONY_SYSTEM.md`. The pitch step's mask is a Task 35
  criterion now. RED: `harmonySystem.test.ts` (the 7♭9 scale, its tones' names, `E7b9` and `A7b9`, the other
  dominant 7s on the plain ninth, the flat ninth's spelling; the two one-kind-of-accidental sweeps leave the flat
  ninth out), `chordSweep.test.ts` (the `flat ninth` reason; `A7b9` and `D7b9` pass `spelling`, an `Ab` beside them
  fails), `chordWalk.test.ts` (`III7` heard as a dominant 7; the roles oracle reads heard qualities). Seven hand-run
  mutants, all killed: no flat-ninth exemption in `spelling`; every flat exempt where a flat ninth is; `THIRD_OF`'s
  7♭9 a minor third; `roleIn` reading the role's raw quality; `concrete` the raw quality; the 7♭9 scale
  mixolydian; its ending `7`. Full suite: 388 files, 16,159 passed, 1 skipped, exit 0. Types clean; lint 0 errors,
  the 4 known warnings. The sweep rerun: 0 checks failed, every tally as Gate R3's.

---

## Slice 4: `feature/chord-dial`

## Phase 6: The dial

- [x] **Task 32: `songForm.ts`, `AudioEngine.ts`, `hudLines.ts`, `AudioDebugHud.tsx`, `lifecycleSim.ts` — `dialOf`; `songOf` gains bands; every chord read carries them**

  **Description:** `dialOf(worldKey, place, shape, index, bands)`: `songMapOf(worldKey, place, bands)` read at the
  section's centre with the sections spaced evenly along the song by count (section `i` of `n` at `(i + 0.5) / n` of
  the map's span, the map's points interpolated as `ratingAt` interpolates), plus `MAP_ROWS[type].lean`, clamped to
  0 to 100 and rounded; a connector takes the dial of the section it leads into; `bandOf(dial): DialBand` by
  `DIAL_BANDS`. `songOf(worldKey, songIndex, pin?, bands?)`: the walks, keys, joins and chords are built with each
  section's band (Task 33 makes the band bite; here `dialOf` is computed and stored on the section as `dial` and
  `band` for the sweep and the line, and `BAND_UNTIL_DIAL` still drives the picks, so no world's song moves in this
  commit), the built songs memoised on the key and the bands' values, Classic's when absent; `layFresh`, `nextPlace`,
  `openSong`, `chordAt` hand `laying.bands` / `env.bands` in. The chord read in `stepNotes` gains `bands:
  currentSongBands()`; `HudWorld` gains `bands` and `AudioDebugHud.tsx` hands `currentSongBands()`; `runSongSim`'s
  `songs` read `songOf(env.worldKey, i, undefined, bands)`.

  **Proof:** RED test — `songForm.test.ts`: `dialOf` (a missing export first) on a fixture map `[20, 80]` gives a
  chorus at the song's centre about 60 (50 + 10 lean) and an intro at the start about 10 (20 − 10).

  **Acceptance criteria:**
  - [x] `dialOf` reads the map at each section's centre by count, adds the type's lean, clamps and rounds; a
        connector's dial is the arriving section's; `bandOf` splits at 33/34 and 66/67.
  - [x] Every section of every grid world carries `dial` and `band`; `songOf` with Classic's bands and with none
        agree; with a `fall` theme's bands the dials differ and the keys, roles and chords do not (yet).
  - [x] `chordAt` under an env with bands and without reads the same chords (yet); `stepNotes`' env carries bands
        (a case reads the env the mock receives); the overlay's `sectionsOf` passes its bands (a case with a fixture
        world).
  - [x] Mutant: the song memo keyed on the world alone (bands ignored) fails a case that asks two bands in turn.

  **Verification:**
  - [x] `npx vitest run src/engine/songForm.test.ts src/engine/AudioEngine.test.ts src/components/debug/hudLines.test.ts
        src/systems/lifecycleSim.test.ts` passes; the song files pass unmodified (no pin moves here).

  **Dependencies:** None (slice 3 merged).

  **Files:** `src/engine/songForm.ts`, `src/engine/songForm.test.ts`, `src/types/song.ts`, `src/engine/AudioEngine.ts`,
  `src/engine/AudioEngine.test.ts`, `src/components/debug/hudLines.ts`, `src/components/debug/hudLines.test.ts`,
  `src/components/debug/AudioDebugHud.tsx`, `src/systems/lifecycleSim.ts`

  **Estimated scope:** M (one function and one argument threaded to five readers)

  **As built:** On `feature/chord-dial`, **stacked on `feature/chord-recipe`** (slice 3 not yet merged; Crawford
  asked for Task 32 before it was, as Phase 2 was stacked on Phase 1). `dialOf` and `bandOf` in `songForm.ts`;
  `songOf(worldKey, songIndex, pin?, bands?)` lays the dials on the built song (`withDials`), so no pick reads them
  and no world's song moves. One memo, `songMemo` (256, emptied when full), keyed on the world, the slot, the bands'
  seven values (`bandsKeyOf`, as `songMapOf` keys its maps) and the pin's JSON, in place of `pinnedMemo`; the
  setlist's memo stays on the key alone. `SongSection.dial` and `.band` are optional (the test fixtures build
  sections by hand); `songOf` sets both on every section. Things for Crawford at Gate R4:
  - **The ending chorus reads the outro's place and lean** (−10): `dialOf` takes the shape, and the ending chorus
    stands in the shape's outro. My fill-in, on the reading that the ending winds the song down; the chorus's lean
    (+10) is the other way.
  - **The proof's numbers:** on the five-section fixture (intro, verse, chorus, verse, outro) the intro sits at a
    tenth of the song, so 26 − 10 = 16, not "about 10"; the test pins exact numbers (16, 33, 60, 57, 64; 18 for the
    first of four, the rounding).
  - **A join that comes again lays the same connector music but not the same dial**, since each takes the dial of
    the section it leads into, which sits elsewhere in the song. The joins' case "lays the same connector where a
    join comes again" now compares the connector without `dial` and `band`; that is the one existing case changed.
    No pin moved. For Task 33: once the band drives the connector's search, a recurring join may lay different
    connectors at different bands (its stream is keyed on the two types).
  - **For Task 33: a type's walk is one a song, a band is one a section.** Two verses of a song share one walk
    (`walksFor` walks a type once) and can sit in different bands; Task 33 has to say which band a type's walk,
    key move and colours read (the first such section's, the highest, or each section voiced at its own colours
    over the shared roles).
  - **Past the file list:** a case each in `AudioDebugHud.test.tsx` (the overlay hands the installed theme's bands)
    and `lifecycleSim.test.ts` (the sim's songs in its bands).
  RED: `songForm.test.ts` (`dialOf` and `bandOf` missing exports; every section's dial by an oracle that reads the
  song map alone, pinned songs and forced connectors included; Classic's equals none; Trench's moves dials and no
  music; two bands asked in turn; two bands that differ in one value, each of the seven; a copy; chordAt the same
  with bands), `AudioEngine.test.ts` (the step's `chordAt` env carries Trench's bands under `withLoading`),
  `hudLines.test.ts` (`songOf` spied: every read carries the world's bands), `AudioDebugHud.test.tsx`,
  `lifecycleSim.test.ts`. Mutants, a scratchpad harness: 24 run, 22 killed (memo keyed on the world alone; each of
  the seven values left out of the memo key; a connector the dial of the section it leaves; the start not the
  centre; no lean; no clamp at either end; floored; no interpolation; each `bandOf` edge exclusive; a pinned song
  without dials; `songOf` deaf to its bands; the sim's songs and the overlay without bands). Two survive,
  equivalent until Task 33: the lay's and `chordAt`'s reads without their bands (nothing a laid section or a chord
  reads moves with the bands yet; `nextPlace` and `openSong` likewise, not run). Full suite: 388 files, 16,176
  passed, 1 skipped, exit 0. Types clean; lint 0 errors, the 4 known warnings.

- [x] **Task 33: `songForm.ts`, `chordWalk.ts`, `constants/index.ts` — the bands applied; `BAND_UNTIL_DIAL` goes**

  **Description:** Each section's `band` from Task 32 drives its walk's distance (`DISTANCE_BY_BAND`), its colours
  (`COLOURS_BY_BAND`: 1, a draw of 1 or 2 on the walk stream, 2; the intro variant at 1 always), its key move at a join
  (`KEY_STEPS_BY_BAND` and `KEY_KEPT_ODDS` by the arriving type's band), its connector's search band and its breath
  odds (`BREATH_ODDS_BY_BAND` by the arriving band). `BAND_UNTIL_DIAL` is deleted. A theme changed on a live world
  reaches the chords from the next section laid, as it reaches the maps (`layingOf`'s key already holds the bands).
  **This changes every world's songs** (distance and key moves now vary by section); pins across the song files are
  re-pinned.

  **Proof:** RED test — `songForm.test.ts`: on a fixture world whose map is flat at 10, every section's roles are at
  distance 0 or 1 and every chord has one colour (fails: `high` admits `bVI` and two colours).

  **Acceptance criteria:**
  - [x] Over the grid under Classic: every role of every walk is within its section's band's distance; every
        chord's distinct-note count matches its colours (four at one, five at two); every key move is within its
        band's steps and shares a chord; the low band never moves a key; the intro variant has one colour at every
        band.
  - [x] Under each of the thirteen themes' bands (`songBandsOf` of each), every check of the sweep holds on the
        grid (a case iterates the themes' band tables through `sweepChecks`); a `fall` theme's opener is richer
        early than late (its first chorus's colours ≥ its last section's).
  - [x] `BAND_UNTIL_DIAL` is gone; `npm run build:types` is clean.
  - [x] Mutant: the breath odds read by the leaving band.

  **Verification:**
  - [x] The song files pass, each moved pin named.

  **Dependencies:** Task 32.

  **Files:** `src/engine/songForm.ts`, `src/engine/songForm.test.ts`, `src/engine/chordWalk.ts`,
  `src/engine/chordWalk.test.ts`, `src/constants/index.ts`, and the song files whose pins move

  **Estimated scope:** M

  **As built:** On `feature/chord-dial`, stacked on `feature/chord-recipe` as Task 32. The code lives in
  `songWalks.ts` and `songForm.ts`; `chordWalk.ts` needed no change (`walkOf`, `keyMove`, `connectorOf` and
  `breathOf` already took the band). `songFrom` now reads each section's dial and band first (`dialOf`, `bandOf`; Task
  32's `withDials` is gone), then walks the place in those bands (`walksFor(worldKey, place, shape, bands)`), so the
  walks are the song's in the bands asked and no longer kept on the setlist's `Drawn`. The setlist's alike check
  compares songs under Classic's bands (its draws read no bands, OQ19). `SongSection.colours` (optional, set with
  `dial`). With no song, `chordAt` plays `I` in C at two colours (`NO_SONG_COLOURS`). The sweep reads songs in bands
  (`sweepSong`, `sweepWorld`, `sweepWorlds` gain `bands?`), `SweepSection.band`, and its key check reads the arriving
  type's band. The rules as built:
  - **A type's walk and key move read the lowest band among the shape's sections of that type** (`walkBand`), the
    answer to Task 32's item: a type is walked once a song, so a walk two sections share keeps inside each one's band.
    A type the shape lacks (the bridge walked for the key chain alone) reads high.
  - **Colours are a section's own:** its band's, the mid band's one or two drawn once a type a song on the type's
    walk stream after its walk (`colourDraw`; the outro variant draws on its stream after the variant draw), so two
    mid choruses of a song match; the intro variant at one always (`coloursOf`). The ending chorus stands at the
    outro's place and band with the chorus's draw.
  - **A connector** stands at the dial, band and colours of the section it leads into; its search band and breath
    odds are that section's.
  - The live docs still name the removed constants (`HARMONY_SYSTEM.md` lines 90 and 177, `SONG_SYSTEM.md` 54, 289,
    291 and 911, the sheet's 84 and 88): Task 39's.

  Things for Crawford at Gate R4:
  - **A theme changed on a paused world reaches the chords at once, not from the next section laid.** `chordAt`
    reads the song in the env's bands on every bar, and the section playing keeps only its index, so on resume the
    playing section plays the new song's chords at that index; where the new bands lay other connectors that index
    can be another type (its laid bars and groups stay). The description's "from the next section laid" needs a laid
    section to remember its bands (a field on `SongState`, which the locale saves): a state change, not made. The
    maps behave as described.
  - **A copy plays its source's roles, past its own band where it sits lower:** an intro playing the chorus's, an
    outro playing the section before's, the ending chorus. The grid case checks a copy against its source's band.
  - **No shipped theme falls on every song** (the most, `themes.ts` line 294, four in ten), so the "a `fall` theme
    opens rich" case builds a falling `SongBands` (fall weight 1) rather than naming a theme.
  - A switched connector's pivot chord is filtered by the band in the key it is written in; its reading in the
    arriving key is not (the review's note): every written role is inside its band.

  **Pins moved** (old to new):
  - `songForm.test.ts`: world 12:68's setlist re-pinned (song 0 gains a `chorusOutro vi7 ii7` and a `verseOutro I
    vi7`, its verse `V I Isus IV vi7` to `iii7 vi7 I IV ii7`; song 1 rewalked, its intro and chorus in D, a
    `verseIntro` breath, the `verseOutro` `G→D · V IV`; song 2's intro `IV bVII I` to `IV Isus I`, a `verseIntro` and
    `verseOutro`, its verse `V IV V vi7` to `IV ii7 V7 I`, its bridge `Db · bVI bIII I V7` to `E · bV7 vi7 I ii7`
    behind a `chorusOutro B→E · bVII IV`, the `chorusIntro` gone; song 3 gains a `verseOutro I vi7`). The spell
    fixture from world -64:-114 (its opener now walked with no connector) to -89:171, every spell re-pinned (the
    intro 100-123, the chorus 124-159 with A and B, the freelancers to 146, the verse 164-199 with B and A from 175,
    the gap 252-253, song 1 from 254). The joins' oracle reads the arriving band and colours; a join that comes again
    is the same where its band and colours are too; Trench's songs move music now, and `chordAt` under Trench reads
    Trench's chords; a theme's laid bars are its songs'; song 0 in the bridge shape keeps the opener's verse and
    chorus only where their bands are.
  - `chordSweep.test.ts`: Kryndara's opener from six sections to eight (a `chorusOutro` and a `verseOutro`); the
    slot reasons read each section's colours; the key check's fixture reads the high band.
  - `hudLines.test.ts`: the forced connector's case from world 0:0's song 2 to song 1 (song 2 now has no other
    connector); the drawn opener's intro `1/5` to `1/7`. `AudioDebugHud.test.tsx`: world 0:0's first chorus from index
    1 to 2 (`chorus 2/` to `chorus 3/`).
  - `workLoop.integration.test.ts`: the world from (5, -11) to (2, 0), whose opener lays the old shape; every pin
    stands.
  - `robotSystems.test.ts`: the spell fixture from -64:-114 to -89:171, as `songForm.test.ts`; every measure
    re-derived (the freelancers leave the chorus on 146 and sit out the verse to the last chorus, 204; company A joins
    the verse on 175; company B runs 124-251; the gap 252; song 1 254; the replay to 266).
  - `AudioEngine.test.ts`: `testLocale`'s gap from index 5 to 6 (a `chorusOutro` before its verse); the live tick and
    the engine (HOW_BUSY Task 30) from -64:-114 to 115:129, whose opener has two joins with a fade (company A in the
    intro on 111, the freelancers back into the verse on 173) and the freelancers leaving the chorus on 151 (-89:171's
    join does not fade); the note cloud's chord change on world 0:0 from `G#4` to `Bb4` (its intro now `IV bVII IV V`
    in Ab).

  RED, proven by stashing the source with the new cases in place: the five cases of "the bands applied" failed (the
  flat-at-10 world's intro walked `bVII`, distance 2, in the low band), and pass with it. Mutants, a scratchpad
  harness: 14 run, 14 killed (the breath odds read by the leaving band, the plan's; the connector's search by the
  leaving band; the chorus's key move by the verse's band; `walkBand` the highest of a type's bands; the mid band
  always two colours; the intro variant at its band's colours; a connector at the colours of the section it leaves;
  the ending chorus at the last chorus's place, not the outro's; the sweep's key check by the section's own band;
  `chordAt`, the lay, `nextPlace` and `openSong` without their bands, Task 32's two survivors among them; the outro
  variant with no colour draw). Two survived the first run, `openSong` without its bands and the outro variant with
  no colour draw, and two cases were added that kill them: a pinned world opens on the type it names in the song of
  the env's bands, and every kind of mid section plays at one colour and at two over the grid. The lay without its
  bands hangs its describe (the lay and `nextPlace` read different songs, so the step never lands); a run filtered
  to one case fails it. Full suite: 388 files, 16,197 passed, 1 skipped, exit 0. Types clean; lint 0 errors, the 4
  known warnings.

- [x] **Task 34: `harmonySystem.ts`, `songForm.ts` — the voice-led back slots**

  **Description:** `voiceChord`'s slots 5 to 7, given `before`: each takes the chord tone of the new chord nearest in
  semitones round the octave to the note the same slot held in `before` (its `notes[5..7]`, bridge tones included as
  held), ties downward; with no `before`, root, third, fifth as now. `songForm.ts` hands `before` as it does today: a
  section's first chord led from its last (the cycle), a connector's first from the chord it leaves, the first chord
  of a section after a connector from the connector's last. Note-level pins move.

  **Proof:** RED test — `harmonySystem.test.ts`: from C major (`C G E D A C E G`) to G major, slot 5 (C) goes to B,
  not G (fails: root today).

  **Acceptance criteria:**
  - [x] From C major to G major the back slots are `B D G` (C→B, E→D, G→G); a tie goes down (from D to a chord with
        tones C and E, slot takes C); every back slot is still a chord tone in the scale; with no `before`, root,
        third, fifth.
  - [x] Over the grid every section's first chord's back slots are led from its last chord's, and every connector's
        first from the chord it leaves (a case recomputes and compares).
  - [x] Mutant: ties upward.

  **Verification:**
  - [x] `npx vitest run src/engine/harmonySystem.test.ts src/engine/songForm.test.ts` passes; the song files pass,
        moved pins named.

  **Dependencies:** Task 33.

  **Files:** `src/engine/harmonySystem.ts`, `src/engine/harmonySystem.test.ts`, `src/engine/songForm.ts`,
  `src/engine/songForm.test.ts`, and the song files whose pins move

  **Estimated scope:** S

  **As built:** On `feature/chord-dial`, stacked on `feature/chord-recipe` as Tasks 32 and 33. `voiceChord`'s back
  slots each take the tone of slots 0 to 4 nearest the note the same slot held in `before` (its `notes[5..7]`,
  whatever they are), round the octave, a tie going down (`nearestTone`), and take that tone's spelling; with no
  `before`, root, third, fifth. The chords are built in `songWalks.ts` (not `songForm.ts`): `chordOf` already handed
  `before`'s notes on, and a connector's chords (searched and pinned) were already handed the chord before them, so
  the one change there is `chordsOf`, a section's chords. **Past the plan, for speed:** going round a cycle voices
  its chords several times, and the first full run timed out three of `songForm.test.ts`'s 3,000-key sweeps (and a
  sweep of my own) at 5 s: `songOf` had gone from about 245 µs a song to about 395 (a scratchpad timing over 600 fresh
  keys' openers and four songs, best of three, HEAD in a worktree beside it). `voiceChord` now spells a role's front
  once per key and colours (`frontOf`, a memo of at most 408 entries: its name, slots 0 to 4 and their pitch classes)
  and leads the back slots on top; `songOf` is back to about 253 µs against HEAD's 237 to 254, and the three sweeps
  run alone at 2.90, 2.18 and 2.26 s against HEAD's 2.64, 2.06 and 2.11. My own sweep now lists its faults and checks
  the list once (87 ms). Things for Crawford at Gate R4:
  - **The cycle is circular, so it is gone round until it settles.** A section's first chord leads from its last,
    which was led, through the rest, from the first. `chordsOf` voices the chain from a plain first chord, leads the
    first again from the last, and goes round again until the first comes back as it went in. Every grid section
    does (a scratchpad probe over the 121 worlds' openers and four songs, 3,187 sections: 1,348 at once, 1,431 after
    one round, 368 after two, 40 after three). **Some cycles never settle:** 739 of the 107,000-odd progressions of
    two to four roles in C searched, at one colour (`I V bVII IV`: round the cycle the I's back slots go `C E G`,
    `G C E`, `E G C`, `C E G`, each slot drifting a third of the way round the octave a pass). None is drawn on the
    grid today. Such a section plays its first chord as with no chord before (root, third, fifth), the rest led from
    it, so its lead breaks at the top of each pass. **My fill-in;** the other reading is the first led from the last
    once and the rest left as led from the plain first, which breaks the lead between the first and second chords
    instead.
  - **The description's "the first chord of a section after a connector from the connector's last" is not built.**
    A section has one first chord for all its passes, and spec §1.9 and the criteria lead it from the section's own
    last (the cycle). So the step into a section's first pass, from a connector or the section before, is not led.
    Leading it would mean a first pass voiced apart from the rest, which `chordAt` would have to know: his call.
  - **The criterion's `E→D` holds at one colour.** G major at two colours holds E (its sixth), so E stays: `B E G`.
    Both are pinned.
  - **Back slots take colours and can double.** `I V` in C at one colour settles on `C D G` for the I (the ninth in
    slot 6) and `B D G` for the V; `vi7` from `G B D` at one colour takes `G C C`. A melody note stored in slot 5 to 7
    now plays these. The ladder does not move (a back slot only repeats a tone of slots 0 to 4, and a rung is the
    first slot of its class), nor the distinct count (four or five).
  - **The sweep's reason on a back slot names the tone it is led to** (`ninth`, `root`), read off the notes, not spec
    §1.15's `led from A`. Task 28's As built pointed `led from …` here, but this task's description names no sweep
    change, and nor does Task 37's: not built, for his word or Task 37.
  - The live docs still say the back slots are plain until Task 34 (`HARMONY_SYSTEM.md` line 16, the sheet's line
    136, the spec's line 29): Task 39's.

  **Pins moved:** no written note moved in any song file; the cases that compared a chord with `voiceChord` unled now
  read the chord before. `songForm.test.ts`: `builtFrom` reads a section's chords off `playedOf`, the test's own
  reading of the rule (played pass after pass from root, third, fifth until a pass plays as the one before; a cycle
  that never stops, its first pass), for its four cases; Kryndara's opener and the grid compare each chord with
  `voiceChord` led from `chordBefore` (the chord before it in the section, the section's last for its first, the
  section left's last for a connector's first); the joins lead a connector's first from the chord it leaves; "lays
  the same connector where a join comes again" keys the join on the leaving section's colours too (its last chord
  leads the connector's first); the pinned `verseOutro` leads its `ii7` from the verse's last and its `V7` from the
  `ii7`. `chordSweep.test.ts`: the two reasons cases read each back slot's reason off the front slot holding its note
  (`reasonsAt`). `harmonySystem.test.ts`: "accepts a chord before and does not read it yet" gave way to the new
  describe.

  RED: `harmonySystem.test.ts` (C to B, not G; `B D G` at one colour and `B E G` at two; the tie down, D to C in Am7;
  the back slots alone read, a bridge note held as any other; the front, the name and the marks unmoved; every role
  in every key at both colours led from every chord in C and in G flat, each back slot checked against its own
  reading of the nearest tone and the tie, the scale and the spelling), `songForm.test.ts` (the grid led from the
  chord before, the cycles moved and the connectors led in counted; `I V` settling on `C D G`, `B D G`; `I V bVII IV`
  never settling and played from root, third, fifth). Two cases passed at RED, as they should: root, third, fifth
  with no chord before, and a one-chord section on its own tones. Mutants, a scratchpad harness: 12 run, 12 killed
  (ties upward, the plan's; the back slots not led; led from the front slots of the chord before; the nearest going
  down only; the cycle not gone round; the first re-led and the rest left as led from the plain first; a cycle that
  never settles playing its last round; a connector's first, searched and pinned, not led from the chord it leaves;
  `chordOf` handing no notes on; the front memo keyed without the colours, and without the key). Four of them were
  run again on the memoised `voiceChord`'s lines and died again. Full suite: 388 files, 16,207 passed, 1 skipped, no
  failures; exit 1 on one `onTaskUpdate` RPC timeout (backlog 66). Types clean; lint 0 errors, the 4 known warnings.

- [x] **Task 35: `harmonySystem.ts`, `songForm.ts`, `AudioEngine.ts` — the bridge column and the leaving row**

  **Description:** For a chord whose move out (`` `${role}>${nextRole}` `` in its key, the next chord's role in the same
  section or, on a section's last chord, the first chord of what follows: the cycle's first on a pass, the connector's
  or next section's first on the section's last pass) has `BRIDGE_NOTES`, and whose section's band is `mid` or
  `high`, and under a hold of 2 or 4: `BuiltChord.leaving` holds a copy of `notes` with the bridge notes (degrees of
  the key resolved and spelt by the key's side) in slots 5, 6, 7 in turn, each marked false in its `tones`, the rest
  voice-led as before. `chordAt` returns `{ ...chord, notes: leaving.notes, tones: leaving.tones, leaving: true }` on
  the chord's last bar of its hold when it has one; the hold is `env.bpm`'s, so under 80 BPM no leaving row is ever
  returned (hold 1). `stepNotes` already reads `chordAt(...).notes` and `.tones`, so the ladder skips the bridge
  tones (Task 27). The walk slice's `leaving: false` cases of `chordAt` move to "at a hold of 1 and in the low band".

  **Proof:** RED test — `harmonySystem.test.ts`: `IV` in C followed by `V` at `mid` has a `leaving` whose slot 5 is
  `F#` marked a bridge tone (fails: no `leaving`); `songForm.test.ts`: `chordAt` at 100 BPM (hold 2) on that chord's
  second bar returns the leaving row and on its first the plain row.

  **Acceptance criteria:**
  - [x] `IV>V` gives `#4` in slot 5; `V>vi7` `#5`; `I>ii7` `#1`; a move with no bridge notes has no `leaving`; at
        `low` none; two or three written notes fill 5–6 or 5–7 and the rest stay voice-led.
  - [x] `chordAt`: the leaving row on the last bar of a chord's hold at 2 and at 4, never at 1, never on a
        non-last bar; the held chord in the break is the plain row; the forecast agrees with the live read on a
        leaving bar past the section (mutant: the leaving row on every bar).
  - [x] `stepNotes` on a leaving bar reads the leaving notes and the chairs' ladder skips the bridge slot (a case
        through `AudioEngine.test.ts` with a fixture song whose chord has a bridge note).
  - [x] **The pitch step masked** (Gate R3, Crawford 2026-12-08: Task 27's item (3) placed here): `stepInPalette`
        takes the chord-tone mask as `chordLadder` does, and `stepNotes` and `leadSounding` (`companySeats.ts`)
        hand it in, so a note's `pitchStep` never lands on a bridge tone (spec §1.9's "the chairs and the pitch
        step never land on one"); a case on a leaving row whose step would land on the bridge slot, and a mutant
        (the mask unread).
  - [x] Every bridge tone of every grid world's songs is written in `BRIDGE_NOTES` for that move (the sweep's check
        is Task 37; here a direct case).

  **Verification:**
  - [x] `npx vitest run src/engine/harmonySystem.test.ts src/engine/songForm.test.ts src/engine/AudioEngine.test.ts
        src/engine/companySeats.test.ts` passes; the song files pass.

  **Dependencies:** Task 34.

  **Files:** `src/engine/harmonySystem.ts`, `src/engine/harmonySystem.test.ts`, `src/engine/songForm.ts`,
  `src/engine/songForm.test.ts`, `src/engine/AudioEngine.ts`, `src/engine/AudioEngine.test.ts`,
  `src/engine/companySeats.ts`

  **Estimated scope:** M

  **As built:** On `feature/chord-dial`, stacked on `feature/chord-recipe` as Tasks 32 to 34. `leavingOf`
  (`harmonySystem.ts`) gives a chord's leaving row for its move to a role named in its key, in its section's band:
  none at `low` or for a move the column does not hold (read by value, so a move named `constructor` is none), else a
  copy of its notes and tones with the move's degrees in slots 5, 6, 7 in turn, each marked false. `bridgeNote` spells
  a degree of a key. `withLeaving` (`songWalks.ts`) lays the rows on a song's sections, and `chordAt` returns a row on
  the last bar of its chord's hold when the hold is 2 or 4. `stepInPalette` takes the tones mask; `stepNotes` and
  `leadSounding` hand it in, and `chairEvents` hands it to `leadSounding`. Over the grid (the 121 worlds' openers and
  setlists: 540 songs, 3,865 sections, 15,832 chords, a scratchpad probe): 811 leaving rows inside their sections
  (`V>vi7` 321, `I>ii7` 290, `IV>V` 200; 104 of them round the cycle; 572 at mid, 239 at high) and 165 out of a
  section's last pass, 17 of those into another key. Things for Crawford at Gate R4:
  - **A section's last chord has two rows.** It leaves round its cycle to the section's first chord on every pass but
    the last (its own `leaving`, laid only when the section has more than one pass), and out to the first chord of
    what follows on its last pass: the new `SongSection.leavingOut`, none on a song's last section (the break follows
    it). The description names both moves but gives a chord one `leaving`. **My fill-in:** the row out on the section,
    since it is the section's join; so `songWalks.ts` and `src/types/song.ts`, outside the task's Files. Task 37's
    sweep has two rows to print for a last chord.
  - **A move into another key is named in the key being left:** the next chord's role made concrete in its own key and
    read back as a role of the leaving chord's key (`roleIn`), none where it is no role there (`IV` in C moving out to
    `A7` has none). In one key the role is its own name, with no `roleIn`.
  - **A bridge note is spelt from its degree's letter** with the accidental its pitch needs, and only where that is
    not clean (a double accidental, or Cb, Fb, E#, B#) by the key side's plain name: `#4` in C is F#, in B F (not
    E#); `#5` in A is F (not E#), in B G (not F##); `b2` in Gb is G; `b4` in Db is F. "Spelt by the key's side" read literally
    would make `#4` in C Gb (`SHARP_KEYS` is G D A E B, so C takes the flat side's names), against the proof's F#.
  - **Spec §1.14's and §1.15's examples put the bridge note in slot 7,** and §1.15's `C#` is not `#5` of A (E#,
    played F), on `V7`, which the column does not hold (`V>vi7` it does). The description, §1.11 and the proof put
    the notes in slots 5 to 7 from 5, as built. Task 36's proof ("the bridge note in slot 7's place") follows the
    spec's examples: **his call** before Task 36. **Crawford 2026-12-09: slot 5.** Tasks 36 and 37 re-pinned to
    slot 5; the spec's two examples are Task 39's.
  - **A step from a bridge tone** counts from the chord tone next to it in the step's direction: in a IV of C on
    F A C G, one up from F# lands on G, one down on F, as `chairSlot` reads a note off the ladder. **My fill-in;** the
    description says nothing of it. A note written on the bridge slot with no step plays the bridge note.
  - **`chordAt` reads the laid section's hold** (`at.section.hold`, laid at `env.bpm`), not `env.bpm` again.
  - **The column is keyed on roles as written:** `IV>V7` has no bridge note though `IV>V` does, nor `V7>vi7`
    though `V>vi7` does. As the table stands; for his word or Task 37's sweep.
  - **The rows are laid in `songAt` only, for speed,** not on the setlist's draws, which build songs only to tell
    them apart (`sameSong`). With the rows laid in `songFrom` the first full run timed out two of `songForm.test.ts`'s
    3,000-key sweeps at 5 s. `withLeaving` now passes over a chord whose role starts no move of the column, copies no
    section without a row, and names a move in one key without `roleIn`: 7.1 µs a song hot (from 15.1), about 6 µs
    cold over the sweep's own 12,000 songs, and `songOf` cold is 286 to 296 µs against HEAD's 276 to 277 (scratchpad
    timings, HEAD in a worktree beside it). A leaner pass (no closure, no move string, no array copied before a row)
    saved 1.3 µs a song and was not taken. Run alone in one session, the three slowest sweeps ("always ends the opener
    on its plain outro", "rolls the three endings…", "doubles about one in four…") take 3.24 to 3.35, 2.54 to 2.60 and
    2.57 to 2.66 s against HEAD's 3.06 to 3.13, 2.28 and 2.35; with the pass switched off, 3.24, 2.39 and 2.49.
  - **Under a pin,** the row out of the section beside a changed join moves with the join.
  - **The engine case reads the test locale's own song,** `TEST_INTRO` (`IV V Isus IV ii7 V` in B at mid; measure 1
    is IV's leaving bar at 120 BPM, with F, B's `#4`, in slot 5), as the criterion's fixture song. Its doc comment had
    the chords wrong since Task 33 and is corrected.
  - **Pre-existing, recorded, not fixed:** `AudioEngine.test.ts`'s "the next section's chords, whichever runs first"
    case is vacuous at measures 12 and 14 since Task 33: the intro and the chorus both play E then F# there.
  - The HUD's chord line now prints a leaving row's notes on a leaving bar, without its tail until Task 36. (**Not
    so,** Task 36 found: the line read the built chord, not `chordAt`, so it printed the plain row on a leaving bar.)

  **Pins moved:** `songForm.test.ts`'s cases that compare a song's chords with chords built apart from it
  (`voiceChord`, `sectionFrom`, a pinned song beside an unpinned one) compare them without `leaving` (`plainOf`) and
  the sections without `leavingOut` (`withoutOut`): the Task 26 opener and grid cases, "keeps one written
  progression…", "builds every drawn section's chords…", the joins case and the pin cases. With whole sections
  compared the one difference was `leavingOut`. The walk slice's two `leaving: false` cases of `chordAt` are titled
  "at a hold of 1"; the low band is the new describe's own case. `AudioEngine.test.ts`: the Task 27 case's comment.

  RED: `harmonySystem.test.ts` (`leavingOf`: IV to V in C at mid, F# in slot 5 marked false; `V>vi7`, `I>ii7`; the
  none cases; fixture tables of two and three notes; every first cut in every key; `bridgeNote` over every degree in
  every key; the step's mask: over a bridge tone, the octave carried past every chord tone and turned back at the
  range, an all-true mask stepping as none, and no landing on a bridge tone over every first cut in every key),
  `companySeats.test.ts` (`leadSounding` masked; `chairEvents` handing the mask on: a lead stepped down from G4 heard on
  F4, not the bridge F#4), `songForm.test.ts` (IV's second bar at 100 BPM the leaving row and its first the plain; the
  leaving bars of every pass; hold 4; the forecast; the grid, each row checked against the column in its key) and
  `AudioEngine.test.ts` (failed `expected [ 'F4' ] to deeply equal [ 'F#4' ]`: the step landing on the bridge).
  Passed at RED, as they should: a step from a bridge tone, a note written on the bridge slot with no step, hold 1,
  the low band and the break. The cycle-against-out case was written after the build; the mutants below prove it.
  Mutants, a scratchpad harness: 16 run, 16 killed (the leaving row on every bar; at a hold of 1; the row out never
  read; the row out on every pass; no band gate; the step's mask unread; a step up from a bridge tone skipping the
  tone above; a bridge note always the key side's plain name; the notes from slot 7 down; a bridge note left marked a
  chord tone; the next chord named in its own key; the cycle's row on a section of one pass; the row out in the next
  section's band; `leadSounding`'s step unmasked; `chairEvents` handing `leadSounding` no mask; `stepNotes` handing
  the step no mask). The task's files and the song files: 10 files, 1,193 passed. Full suite, two runs on this code:
  16,237 tests, 1 skipped, and in each two or three of those three sweeps failed on the 5 s timeout (5.31 to 6.39 s;
  no assertion failed), every other test passing. **HEAD fails them too:** its two full runs today timed out one,
  then two of the same three (5.68 s; 5.50 and 5.05 s). The timeout is not raised and no sweep is cut: **his call**.
  Types clean; lint 0 errors, the 4 known warnings.

- [x] **Task 36: `hudLines.ts` — the chord line's ` · leaving` tail**

  **Description:** On a bar where `chordAt` returns `leaving: true` the chord line prints the leaving row's notes and
  ends ` · leaving` (spec §1.14's second example). Nothing else on the line moves.

  **Proof:** RED test — `hudLines.test.ts`: on a leaving bar the line shows the bridge note in slot 5's place
  (Crawford 2026-12-09; Task 35's As built) and ends ` · leaving`; on the bar before, neither.

  **Acceptance criteria:**
  - [x] The two bars print in the form of spec §1.14's first two examples (the place, the label, the role, the name,
        the notes) on a fixture song at 100 BPM, the bridge note in slot 5: the spec's example puts it in slot 7, on
        `ii7`, a move the column does not hold.

  **Verification:** `npx vitest run src/components/debug/hudLines.test.ts` passes.

  **Dependencies:** Task 35.

  **Files:** `src/components/debug/hudLines.ts`, `src/components/debug/hudLines.test.ts`

  **Estimated scope:** XS

  **As built:** On `feature/chord-dial`, stacked on `feature/chord-recipe` as Tasks 32 to 35. On a bar whose chord
  sounds its leaving row the line prints that row's notes and ends ` · leaving`: world 0:0's opener, its chorus at 100
  BPM, bar 5 `chord 3/4 · chorus in Ab · IV Db · Db Ab F Eb Bb Db F Ab` and bar 6 `chord 3/4 · chorus in Ab · IV Db ·
  Db Ab F Eb Bb D F Ab · leaving` (D, Ab's `#4`, in slot 5). In the break the chord held is its plain row, no tail.
  - **Past the file list, `songForm.ts`:** `chordAt`'s read inside a section is moved out unchanged as
    `chordInSection(section, laid, measure)`, which `chordAt` calls and the chord line calls on the locale's laid
    section, so the line and the engine read one rule. The line cannot call `chordAt` itself: `HudWorld` carries no
    tempo, and past the laid section's bars `chordAt` steps into the sections to come where the line goes round the
    laid section's chords, as it did before.
  - **Task 35's As built was wrong** that the line already printed a leaving row's notes: it read the built chord, so
    it printed the plain row (the RED run: `… Bb Db F Ab` where the row has `D` in slot 5). Corrected there.
  - **For Task 37 and Gate R4: with the first cut of the bridge column each role starts one move** (`IV>V`, `V>vi7`,
    `I>ii7`), so a last chord that leaves with a row both ways (round its cycle and out of its section) has the same
    row both ways; none in the grid's corner worlds' songs 0 to 4 differs. The case for a last chord's two rows reads a
    section whose last chord has a row one way only: round only, the tail on the last bar of each pass before the
    last and none on the last; out only, the reverse. Task 37's leaving lines for a last chord print one row twice
    wherever both exist, until the column grows.
  - No pin moved: the chord line's earlier cases read no leaving bar.

  RED: `hudLines.test.ts`, a new describe of four cases on the grid's corner worlds: the proof's two bars at 100 BPM
  (the plain row on the chord's first bar, the leaving row and the tail on its second; the bridge note in slot 5 a
  bridge tone, the front unchanged); a last chord's rows round its cycle and out, on every pass (round only: 0:2's
  opener intro, two passes; out only: 0:0's opener chorus); the break (0:7's song 3, its last chorus's held chord
  having a row); and every bar of six sections against `chordAt` at holds of 1, 2 and 4, with no tail at a hold of 1
  and some at 2 and 4 (0:0's opener chorus, verse and second chorus, 0:2's opener intro, and two needed connectors,
  0:1's song 2 `verseOutro` and 0:2's opener `chorusOutro`; a scratchpad probe named them). Three failed for the
  missing row and tail; the break's passed at RED, as it should. Mutants, a scratchpad harness running the chord
  line's cases only: 8 run, 8 killed (the tail never printed; the plain notes with the tail; the tail on every bar; the
  break printing the held chord's row; and in `chordInSection`, the row out never read, the row out on every pass, a
  hold of 1 admitted, the row on a hold's first bar). Full suite: 16,240 passed, 1 skipped, 0 failed, the JSON report's
  `success` true; the run exited 1 with no error printed (the JSON reporter alone prints none; backlog 66's
  `onTaskUpdate` has done this before, not seen here). The three 3,000-key sweeps Task 35 saw time out passed this
  run, at 3.07, 2.77 and 2.82 s. Types clean; lint 0 errors, the 4 known warnings.

- [x] **Task 36a: `harmonySystem.ts`, `songWalks.ts`, `constants/index.ts`, `chordSweep.ts` — the slot order drawn**

  **Why (Crawford, 2026-12-09):** "the intervals don't need to always be in exactly the same order. in fact, a little
  variation on those notes is probably a good thing, make it feel less like an arpeggiator. the first two should
  change the least." Today every chord lays its recipe in one order, slots 0 to 4 the root, the fifth, the third (or
  fourth), the first colour and the second, so a melody's index 0 (35 % of its notes, `NOTE_INDEX_WEIGHTS`) is always
  the root and its index 1 (20 %) always the fifth: every chord traced in the same shape. Asked how (AskUserQuestion,
  the same day): **a seeded draw on the song's own streams, in this slice before the sweep.**

  **First, his word on the guardrail.** CLAUDE.md's Melody Logic guardrail says a chord's eight notes "are worked out
  from its role, its key and the chord before it by the voicing recipe"; a drawn order adds an input. Before any code,
  the sentence is shown to him, and committed with spec §1.16 on his word; the default: "a chord's eight notes are
  worked out from its role, its key, the chord before it and the order its song draws for its slots by the voicing
  recipe when the song is, never written by hand, saved or linked". With no word, the task stops there.

  **Description:** `voiceChord` gains `order`, the front's five slots in the order they are laid (a permutation of 0
  to 4; the recipe's own, `[0, 1, 2, 3, 4]`, when absent). The tones, their spelling, the name and the back slots do not
  move: a back slot is led to the nearest tone of the front's set, which no order changes, and with no chord before
  is root, third, fifth by tone, not by slot. Each chord's order is drawn when its song is: slots 0 and 1 swap (the
  fifth first) on `SLOT_ORDER_ODDS.rootFifth`, and slots 2 to 4 take one of their five other orders, an even draw, on
  `SLOT_ORDER_ODDS.upper` (first cut 0.15 and 0.4, his to strike at Gate R4 or Gate L; with these, reckoned off `NOTE_INDEX_WEIGHTS`,
  about one melody note in six lands on another tone than today). The draws are on a stream of their own a section type
  (`<world>:song:<place>:order:<type>`, one draw pair a chord of its written progression, in order), so no walk,
  colour, key, pass or join draw moves, and a type plays the same orders wherever its song plays it: every chorus of
  a song, and each copy (the intro that plays the chorus's, the ending chorus, a doubled chorus) its source's orders.
  A connector draws on `<world>:song:<place>:order:<a>-<b>`, as its join is keyed, so a join that comes again lays
  the same orders; a pinned progression draws on its type's stream. The order is on the built chord
  (`BuiltChord.order`), for the sweep and the tests: my fill-in. The leaving row copies the notes, so a bridge note
  still sits in slot 5. `chordSweep.ts`'s name check reads the chord's root off its role and key, not slot 0.

  **Proof:** RED test — `harmonySystem.test.ts`: `voiceChord('I', 'C', 2, undefined, [1, 0, 2, 3, 4])` gives
  `G C E D A C E G` (fails: no order read); `songForm.test.ts`: over the grid every chord's front is a permutation of
  its recipe's, in the order on the chord.

  **Acceptance criteria:**
  - [x] Over the grid's chords, slots 0 and 1 swapped at `SLOT_ORDER_ODDS.rootFifth` and slots 2 to 4 reordered at
        `SLOT_ORDER_ODDS.upper`, each within 0.03; a fresh copy of the module on the odds mocked to 0 lays every chord
        in the recipe's order and the same written progressions, passes, keys and connectors as the real odds (no
        other draw moves).
  - [x] A chorus returns as itself: every chorus of a song, its copies, and a join that comes again play the same
        orders; a pass plays as the pass before. With the shared-note rule (his, mid-task), the orders are the same
        at the same colours and, for a join, from the same chord left; a copy at other colours swaps and reorders
        where its source does (As built, fill-ins 2 and 3).
  - [x] The back slots and the leaving row as before: each back slot the nearest tone of the front's set to the
        chord before's, a bridge note in slot 5, whatever the order.
  - [x] Mutants: the order drawn on the walk's stream (a walk moves); a copy drawing its own order; the upper odds
        read for the swap; the order laid on the back slots too.
  - [x] `songOf`'s cost timed against HEAD as Task 35's, and the 3,000-key sweeps' times recorded.

  **Verification:**
  - [x] `npx vitest run src/engine/harmonySystem.test.ts src/engine/songForm.test.ts src/systems/chordSweep.test.ts
        src/engine/AudioEngine.test.ts src/engine/companySeats.test.ts` passes; the song files pass, moved pins named
        (every note-level pin moves: pre-v1, no world keeps its sound).

  **Dependencies:** Task 35; his word on the guardrail.

  **Files:** `CLAUDE.md` and `docs/specs/CHORD_GRAMMAR.md` §1.16 (on his word), `src/engine/harmonySystem.ts`,
  `src/engine/harmonySystem.test.ts`, `src/engine/songWalks.ts`, `src/engine/songForm.test.ts`, `src/types/song.ts`,
  `src/constants/index.ts`, `src/systems/chordSweep.ts`, `src/systems/chordSweep.test.ts`, and the song files whose
  pins move

  **Estimated scope:** M

  **As built:** On `feature/chord-dial`, stacked on `feature/chord-recipe` as Tasks 32 to 36. **His word on the
  guardrail first:** shown the sentence (AskUserQuestion), he answered "Yes, as drafted"; CLAUDE.md's Melody Logic and
  spec §1.16 committed alone before any code (9bd29a04).
  - **His second note, mid-task (2026-12-09):** "if a note is shared between chords it should be favored for the
    switch so the same robot plays the same note twice." Asked how (AskUserQuestion: pick the switch, raise the odds,
    or always keep), he chose **pick the switch**: the odds stay `SLOT_ORDER_ODDS` (0.15, 0.4); where the second draw
    falls under `upper`, slots 2 to 4 take, of their five other orders, the one that keeps the most of the chord
    before's notes in the slots that held them, the orders that keep as many picked evenly on the same draw. Built as
    `slotOrder(role, key, colours, draws, odds, before?)` in `harmonySystem.ts` (the odds handed in, so the module
    still reads no constants); `songWalks.ts`'s `chordOf` calls it with `SLOT_ORDER_ODDS` and the chord it is led
    from. C to G: G's upper slots lay `E B A`, keeping C major's E and A in place (`G D E B A B E G`).
  - **Built:** `voiceChord(role, key, colours, before?, order?)`; `BuiltChord.order`, required, set by `voiceChord`
    (the recipe's `[0, 1, 2, 3, 4]` with none); `orderDraws(worldKey, place, source, count)` in `songWalks.ts`, the
    stream `<world>:song:<place>:order:<source>`, one pair a chord, so a longer list starts with a shorter one's pairs;
    `WalkedType.orderDraws`, set in `walksFor`; a pinned type's on its type's stream (`songFrom`); a connector's on
    `<from>-<to>`, a pinned connector's on its type's (`joinBetween`). `chordsOf`'s settling now compares the whole
    chord, not its back slots alone: a first chord's upper order can follow the last chord's front, so the cycle goes
    round until front and back both come back as they went in (a cycle that never does plays its first chord with no
    chord before, as a drifting one did). The sweep's name check reads the root off the role and its key; its detail
    names the root as the chord spells it.
  - **Fill-ins, for Gate R4:** (1) **the outro that plays the section before draws on that section's type's stream**,
    a copy as the intro that plays the chorus's is (the task's list named the intro, the ending chorus and the doubled
    chorus only). (2) **A copy takes its source's draws, not its orders:** with the shared-note rule an upper order
    follows the chord before, so a copy at other colours (the intro that plays the chorus's, at one) can pick another
    upper order where both reorder. Where and whether a chord swaps and reorders is its source's always; the orders are
    the same wherever the colours are (the acceptance criterion's "same orders", read at the same colours). (3) **A
    join that comes again** swaps and reorders where it did, but its first chord's upper pick follows the chord it
    leaves, so its orders are the same only where it leaves the same chord. (4) Shared notes are counted by pitch class,
    slot for slot, in slots 2 to 4 only (the only slots the pick moves); a first chord with no chord before (a cycle's
    first pass) picks evenly from all five.
  - **The RED:** `harmonySystem.test.ts`, 12 new cases failed (8 on `slotOrder` missing, 4 on no order read: the swap,
    the upper order, the order carried, and every role, key, colours and order leaving tones, name, marks and back
    slots alone). `songForm.test.ts`, six new cases: four failed (no `SLOT_ORDER_ODDS`, nothing reordered); **the
    proof's own grid case passed on arrival**, as did the copies case: harmonySystem went first, and its default order
    gave every chord `[0, 1, 2, 3, 4]` (at HEAD the case throws, `order` undefined). `chordSweep.test.ts`, the new
    swapped-I case failed on the name read off slot 0, and with it the 14 grid sweeps (every theme) once chords were
    swapped.
  - **Pins moved:** `AudioEngine.test.ts`'s two `pitchStep` cases on `testLocale` (measure 0's E at one colour is laid
    `[0, 1, 3, 2, 4]`, so slot 2 is F#4, not G#4, and up two is B4, not E5). The older songForm cases that rebuild a
    chord (`voiceChord`, `builtFrom`) now take the chord's own order, and the pin cases check the pinned chorus's and
    the pinned `verseOutro`'s orders against `slotOrder` on their type's stream. `chordSweep.test.ts`'s reason oracle
    (`reasonsAt`) takes the chord's order and the section's colours, not colours guessed from slot 4.
  - **Cost:** `songOf` cold, best of three, three runs each alternating with a HEAD worktree: **254 µs to 370 µs a
    song (+45 %)**. Split: an order stream made and drawn is 3.2 µs, about 8 to 10 a song, and a song is built twice
    on a key's first read (the setlist's look-alike check, then the song): about 60 µs; `slotOrder` 0.65 µs on a
    reorder; the rest the extra settling. The three 3,000-key sweeps passed in the full run at **4.34 s** (ends the
    opener; its timeout is 5 s), 3.52 and 3.05 s (Task 36's run: 3.07, 2.77, 2.82). Not tuned and no timeout raised:
    his call.
  - **The grid** (121 worlds, songs 0 to 4, 17,806 chords): root and fifth swapped on 0.146, slots 2 to 4 reordered on
    0.394; of the reorders, 54 % keep one note or more of the chord before in its slot; 22 % of all front slots play
    another note than the recipe's order would. None of the 3,187 cycles fell back to a plain first chord.
  - **For Task 37:** the sweep's chord carries no order yet; "chords by slot order" needs it on `SweepChord`.
  - **Mutants,** a scratchpad harness (several edits a mutant, each with its own test files and filter): 17 run, 17
    killed: the upper odds read for the swap; the order laid on the back slots; the chord before never read (every
    reorder an even pick); the recipe's own order a candidate; the chord before read by spelling; read a slot off;
    ties always the first; the order stream named as the walk's; a pair drawn on the verse's walk stream (the walk
    moves); a copy drawing its own; the outro that plays the section before drawing its own; the cycle settled on its
    back slots alone; a connector on its type's stream; a section's draws never handed to its chords; a pinned type
    in the recipe's order; a pinned connector on its join's stream; the sweep's name read off slot 0. **The spelling
    mutant survived the first run:** the Fb case's one draw fell on the same order either way; the case now reads
    three draws across the odds, and kills it.
  - Full suite: 16,259 passed, 1 skipped, 0 failed, the JSON report's `success` true; the run exited 1 with no error
    printed, as Task 36's did. Types clean; lint 0 errors, the 4 known warnings.

- [x] **Task 37: `chordSweep.ts` — the dial columns and the band checks**

  **Description:** A section line gains ` · dial 38 mid`; a chord row gains the colours and distance admitted and,
  where it has one, a second line `leaving: <the leaving row's notes> (bridge #5 from V → vi7)`, the bridge note in
  slot 5 (Crawford 2026-12-09; spec §1.15's example has it in slot 7, and `C#` is not `#5` of A); a key-move line says
  `(one step; shares A)` with the band. The checks grow: every role within its band's distance; colours by band;
  every key move within its band's steps; every bridge tone written for its move and never at `low` or at a hold
  of 1 (the sweep runs at 100 BPM, so it sees them); no bridge tone on the ladder (a check through `chordLadder`).
  The tallies gain: sections by band; chords with a leaving row; bridge notes by move; chords by slot order (Task
  36a: the recipe's, root and fifth swapped, the upper slots reordered, both).

  **Proof:** RED test — `chordSweep.test.ts`: the band check fails a fixture section whose role is beyond its band
  and passes the grid; a fixture bridge tone not in `BRIDGE_NOTES` fails.

  **Acceptance criteria:**
  - [x] Each new check fails its fixture and passes every grid world under Classic and under each theme's bands.
  - [x] A section line and a leaving line print in the form of spec §1.15's example, the bridge note in slot 5.

  **Verification:** `npx vitest run src/systems/chordSweep.test.ts` passes.

  **Dependencies:** Tasks 35 and 36a.

  **Files:** `src/systems/chordSweep.ts`, `src/systems/chordSweep.test.ts`

  **Estimated scope:** S

  **As built:** On `feature/chord-dial`, stacked on `feature/chord-recipe` as Tasks 32 to 36a; the two files named, no
  other.
  - **The rows are read as `chordAt` plays them.** `sweepSong`, `sweepWorld` and `sweepWorlds` take `bpm` after
    `bands` (`SWEEP_BPM` when absent), and the song carries the `hold` it was read at. Each chord's leaving row is read
    through `chordInSection` (Task 36's export) on the last bar of its hold: round its section on the first pass
    (`SweepChord.leaving`; a last chord's only where another pass follows) and out of it on the last pass
    (`SweepSection.leavingOut`). So "never at a hold of 1" is a check through the engine: at 60 BPM the grid sweeps no
    row, and a row on a song read at a hold of 1 fails `bridge`. `SweepSection` gains `dial` and `colours`, `SweepChord`
    its `order`.
  - **Four checks, appended to the list** so the printed counts keep their order: `distance`, `colours`, `bridge`,
    `ladder`. The key move was already checked by its band (Task 33); the section line now prints the band before it.
  - **Fill-ins, for Gate R4:**
    (1) **A drawn section's roles are checked against its walk's band, not its own** (`walkBand`, Task 33's rule; the
    sweep's `moveBand` renamed, as the key check reads it too): stricter where a type's sections sit in two bands, and
    the band the walk was drawn in. A copy is checked against its source's walk: the intro that plays the chorus's and
    the ending chorus against the chorus's, the outro that ends the section before against that section's. The chord
    line's "admits up to" prints the same. Under Classic, 141 copies on the grid play roles past their own band, as
    Task 33 recorded.
    (2) **A connector** is checked against its own band (its search band, the arriving section's); a lifted one against
    the whole table (the band lifted to 3); a borrowed one, which plays its arriving section's tail, as that section is
    admitted (before the ending chorus, the chorus's walk). The grid lays no lifted connector, and no borrowed one past
    its band, under any of the thirteen themes, so these two rules are proved on fixtures only.
    (3) **Colours:** a section's colours among its band's (`COLOURS_BY_BAND`), the intro that plays the chorus's at one,
    a connector at exactly its arriving section's (stricter than its band); and each chord's distinct chord tones its
    colours' (four at one, five at two), a count outside four to five left to `distinct`.
    (4) **The bridge check reads the notes, the ladder check the marks.** The sweep names each row's move itself
    (`moveOf`: the next chord, round from the last to the first, or the next section's first for the row out, read in
    the leaving chord's key through `roleIn`, as `withLeaving` names it) and asks the row to be the chord's own notes
    with the column's notes from slot 5 (`bridgeNote` in its key). One `bridge` fault a row names everything wrong (a
    hold of 1, the low band, a move the column does not hold, the slots that differ). The `ladder` check asks
    `chordLadder` of the row to climb the plain row's rungs. No fixture can put a bridge tone on the ladder with the
    column's notes marked as written (each first-cut bridge note is off its chord), so it fails on the marks (a bridge
    note left marked a chord tone, a chord tone marked a bridge tone) and on `chordLadder` deaf to its mask (a mutant).
    (5) **Not built: a missing row.** Nothing checks that a move the column holds, at mid or high and a hold of 2 or 4,
    has its row; the tallies count the rows by move. His word if he wants it.
  - **The lines:** a section line gains ` · dial 60 mid` before its key move, as spec §1.15's example; a connector's
    line is unchanged (the example prints none). A chord line, where its section has a band, ends `2 colours (admits 1
    or 2) · distance 1 (admits up to 2)`: the section's colours, the role's distance, what each admits. A leaving row
    prints under its chord, `      leaving: Db Ab Bb F Eb D F Ab (bridge #4 from IV → V)` (world 0:0's opener chorus),
    and a last chord's row out after it, `      leaving out: …`; a last chord with both prints both, one row twice with
    the first-cut column (Task 36's note). The tallies gain `Sections by band: …`, `Leaving rows: N on M chords; by
    move: …` and `Chords by slot order: …`.
  - **Over the grid** (121 worlds, opener and setlist: 540 songs, 3,865 sections, 15,832 chords; Classic, 100 BPM): 0
    checks failed; sections low 479, mid 2,292, high 1,094; 976 leaving rows on 953 chords (Task 35's 811 and 165),
    `V → vi7` 372, `I → ii7` 351, `IV → V` 253; chords by slot order 8,247 the recipe's, 1,400 swapped, 5,261
    reordered, 924 both. Under each of the twelve other themes, 0 checks failed (578 to 1,132 rows). The grid sweeps in
    0.47 s.
  - **For Task 38:** the harness's header comment (`scripts/sketch/chordGrammar.harness.ts`) still says the bands are
    not read and the tempo gives only the lengths; it now gives the rows too. Not changed here (outside the Files).
  - **Pins moved:** no earlier expectation moved but three shapes: `NO_FAULTS` gains the four checks, "counts nothing
    over no worlds" the three tallies, and the test's `chordAt` helper copies the chord's order.

  RED: `chordSweep.test.ts`, 27 new cases and 3 changed; 29 failed on the missing fields, checks, lines and tallies,
  and the case that a correct row passes passed at RED, as it should. The proof's two: a verse in the low band walking
  to `iii7` fails `distance` on that chord and passes at mid and high; `G#` where `IV → V` writes `#4` (F#) fails
  `bridge`, naming both. Mutants, a scratchpad harness running the file: 28 run, 28 killed. The checks: a drawn section
  by its own band; the intro that plays the chorus's and the ending chorus not read as copies; the outro that ends the
  section before not read as one; a lifted connector held to its band; a borrowed one by its own band; distance never
  checked; the intro's colours by its band; a connector's by its band; a section's colours never checked; a chord's
  tone count never checked; a row at a hold of 1 passing; a row in the low band passing; the notes never compared; the
  next chord named in its own key; a last chord's own row read past its section; the bridge notes from slot 7 down;
  the ladder never checked. The reading: a last chord's round row read on a section of one pass; the row out read on
  the first pass; the hold not handed to the rows; `sweepWorld` without its tempo. The tallies: the swap read off slot
  1; a chord with a row out alone uncounted; the row out uncounted by move. And the engine, through the sweep alone:
  `chordInSection` playing a row at a hold of 1; `withLeaving` naming the next chord in its own key; `leavingOf` with no
  band gate; `chordLadder` deaf to its mask. Three first came back "timed out" (vitest's failure output overflowed the
  harness's 1 MB buffer); rerun with a larger buffer, killed with 20, 16 and 22 failures. `songForm.fallback.test.ts`
  (which reads `sweepSong`) passes. Full suite: 16,286 passed, 1 skipped, 0 failed, the JSON report's `success` true;
  the run exited 1 with nothing printed, as Tasks 36 and 36a's did. The three 3,000-key sweeps at 3.70, 3.23 and 3.43
  s. Types clean; lint 0 errors, the 4 known warnings.

- [x] **Task 38: the runs and the browser**

  **Description:** `npm run sketch:chords` into Results under "Gate R4", with the §5.5 lines read off the tallies
  (no label over 5 % of its type's songs; no role over 40 % of its type's picks; key kept at more than half the
  joins that could move; fallbacks listed). The cost pairs as Tasks 20 and 29. **In the browser,** on the dev server
  with `?debug` on Kryndara (`?seed=kr1nd4ra&x=12&y=68&debug`): a world's own songs through a key change and a
  connector, the chord line read against the sweep's page for `12:68`; `?pin=verse:A:I-ii7-V-I` and
  `?pin=verseOutro:A:ii7-V7` heard and seen on the line; a tempo drag across a hold edge (79 → 80 BPM) to see the
  leaving row arrive; a theme change on a live world reaching the next section's chords; `npm run build` served
  with `?pin=` showing no pin. Each recorded in Results with what was seen.

  **Proof:** Run and Look.

  **Acceptance criteria:**
  - [x] Results holds the tallies, the §5.5 lines met or missed, the cost pairs, and one line per browser check.

  **Verification:** the runs and looks, recorded; a look not done this session is flagged at the checkpoint.

  **Dependencies:** Tasks 36, 37.

  **Files:** none (Results)

  **Estimated scope:** S

  **As built:** Results, "Gate R4". The sweep: 0 checks failed; §5.5's four lines met (the key kept at 379 of the 576
  joins that could move it, counted by a scratchpad script, since the tallies print only the changes). The cost
  pair is against `feature/chord-recipe` (bc07792a), the slice's base, with a second step-read row one world at a time,
  because Task 20's loop reads 121 worlds' songs through the song memo Task 32 bounded at 256 and rebuilds them. Five
  looks, headless and muted, every one done; **nothing was heard**, so the two pins' "heard" is the notes the engine
  scheduled, read against the chord line (flagged for the checkpoint; the listening is Gate L's). Past the Files: the
  harness's header comment, as Task 37 handed it on (no behaviour, no test). Things for Crawford at Gate R4, each in
  Results: **the voice-led back slots gather onto one note** (505 chords, 117 sections with every chord so); **a theme
  change on a paused world slips the section index** where the new bands lay other connectors (Task 33's item, seen:
  Kryndara's last chorus cut to four bars under Float); 47 `AudioContext is "suspended"` warnings across one pause
  and none across another, not chased. Not rerun: `npm run sketch:songs` (the shapes' bars are in the sweep's tallies).

- [x] **Task 38a: `harmonySystem.ts`, `songWalks.ts`, `songForm.ts`, `constants/index.ts`, `chordSweep.ts` — the back
  slots kept and picked**

  **Why (Crawford, 2026-12-09, on Task 38's finding that the voice-led back slots gather onto one note):** "i didn't
  want 5 - 7 to be all the same note, i meant if 5 was E in the previous chord and a C chord is next, it's ok to
  sometimes have E at index 5 for the C chord ... then the remaining numbers just get the remaining notes as usual but
  jumbled a bit." Asked how (AskUserQuestion, three rounds the same day): slots 5 to 7 are **for colour and passing
  tones**, root, third and fifth allowed but not needed; **each of 5, 6 and 7 keeps its note half the time**; the rest
  are picked **colours first, then (Task 38b) passing tones, then root, third, fifth, each group shuffled**; a chord
  **stays within its own colours**. **CLAUDE.md's guardrail first, on his word ("Yes, as drafted"):** "the order its song
  draws for its slots" became "the draws its song makes for its slots", committed alone with spec §1.16 (bb01b091), as
  Task 36a's was. Spec §1.9 and §1.11 rewritten with it.

  **Description:** `voiceChord` gains `back`, three draw pairs, one a back slot: a keep and a pick (`BackDraws`). The
  back slots are laid in two steps. **Kept:** slot by slot (5, 6, 7), where `before` is given, the slot's keep draw is
  under `BACK_KEPT_ODDS` (0.5, new), and the note `before` held there is, by pitch class, one of the new chord's own
  (its five front tones at its colours) not already kept, the slot keeps it, spelt as the new chord spells it.
  **Picked:** each slot not kept, in turn, takes from the first group with a note left that no back slot holds yet, the
  chord's colours (slot 3's tone, and slot 4's at two colours) and then its root, fifth and third (or fourth), the one
  its pick draw lands on in the group's recipe order (an even pick, `floor(draw × left)`), so the group comes out in an
  order its draws shuffle. No note twice in slots 5 to 7; a chord has four or five notes of its own, so a pick never
  runs out. With no `back` the keeps never happen and each pick is the group's first: colours, then root, fifth,
  third, in recipe order (`voiceChord('I', 'C', 2)` is `C G E D A D A C`). `nearestTone` goes.

  The draws are on a stream of their own, `<world>:song:<place>:back:<source>` (`backDraws`, by `orderDraws`, one
  triple of pairs a chord in playing order), its source as the slot order's (a type's, a copy's source's, a join's
  `<from>-<to>`, a pinned connector's type): no walk, colour, key, pass, join or order draw moves. `WalkedType` gains
  `backDraws` beside `orderDraws`; `chordOf` and `chordsOf` pass them; `joinBetween` and the pin's path in `songForm.ts`
  draw them where they draw the orders. `chordsOf`'s round of the cycle stays as it is: the first chord keeps from the
  last until it comes back as it went in, else plays as with no chord before (picked whole, nothing kept). The sweep
  gains a check, **`back`**: no note twice in a chord's back slots, and a back slot that is not the note the chord
  before held there (so was picked, not kept) plays the root, fifth or third only where every colour of the chord is
  in its back slots; and a tally, **the back slots held**: of every back slot, those playing the note the chord before
  played there.

  **Proof:** RED test — `harmonySystem.test.ts`: `voiceChord('I', 'C', 2)` gives `C G E D A D A C` (fails: `C E G`
  today), and on the draws `[[0.4, 0], [0.9, 0.6], [0.9, 0]]` from `before` `… E C G` it keeps slot 5's E and picks A,
  then D (fails: nearest-tone today); `songForm.test.ts`: over the grid no chord holds a note twice in slots 5 to 7
  (fails: 505 chords at Task 38).

  **Acceptance criteria:**
  - [x] Over every role in every key at both colours, led and not, on draws across the range: the back slots are the
        chord's own notes, none twice, the kept ones the before's where the draw and the chord allow, the picked ones
        colours first; the front, the name, the marks and the order unmoved.
  - [x] Over the grid's chords: no back slot holds a note twice; of the back slots whose before's note the new chord
        has, the share kept is at `BACK_KEPT_ODDS` or above (a pick may land on it too) and under it plus 0.25; every
        chord's back draws are its source's stream's.
  - [x] `chordsOf` still settles a cycle or plays it plain: the Task 34 describe rewritten on the new rule.
  - [x] The sweep's `back` check fails on a fixture with a note twice and on one whose picked slot plays the root
        with a colour left out, passes on the grid; the tally prints.
  - [x] Mutants killed (the odds read, the keep's pitch class, the dedupe, the group order, the pick index, the
        stream's name).

  **Verification:** the focused files (`harmonySystem`, `songForm`, `songForm.pinMemo`, `chordSweep`, `companySeats`,
  `chordWalk`); the full suite; types; lint; `npm run sketch:chords` rerun into Results "Gate R4" (the back-slot
  finding replaced by the new tallies and checks).

  **Dependencies:** Task 38; the guardrail commit.

  **Files:** `src/engine/harmonySystem.ts`, `src/engine/songWalks.ts`, `src/engine/songForm.ts`,
  `src/constants/index.ts`, `src/systems/chordSweep.ts`, their tests, the plan's Results.

  **Estimated scope:** M

  **As built:** as described, with these differences, each named:
  - **A settled cycle plays its first chord as led from its last in the last round,** not the one it went in with
    (`chordsOf` returns `[first, ...chords.slice(1)]`). At one colour two orders can lay the same notes (the third
    twice), so a first chord could come back as it went in on an order drawn from an older last; the grid's tests
    caught seven such chords. A cycle that never settles plays its first as planned, nothing kept: 23 of the grid's
    2,110 drawn sections (1.1 %), every song of each setlist.
  - **The chord before, in the sweep** (`chordBeforeIn`): the chord before it in its section; a drawn section's first
    chord reads its own last (the cycle); a connector's first reads the section before's last. A slot is held over
    where it plays the note the chord before held in that slot; `back` skips a row that is not eight notes (the
    `eight` check owns it). The check goes last in `CHECKS`, after `ladder`. Its details: "a note twice in the back
    slots: …" and "slot N X picked, the colour Y left out". The tally prints "Back slots: N; of the C whose note
    before the chord has, H play it again (x %)."
  - **Measured:** the grid's kept share 0.654 (the test holds it in `[BACK_KEPT_ODDS, BACK_KEPT_ODDS + 0.25)`, the
    plan's line); the unsettled share under 0.03 in the test; over `harmonySystem.test.ts`'s 21,600 chords on draws
    across the range, the kept share within 0.02 of `BACK_KEPT_ODDS`.
  - **Past the Files, two test changes the full suite asked for.** `AudioEngine.test.ts`'s `HIGHER` bar (HOW_BUSY
    Task 27's seat test) moves from one slot above the lead bar to three. Bsus's slot 7 at one colour is now F# (it was
    B), so a slot higher the front company's chair sang a member's own F#3, and the test's precondition failed; three
    higher it sings C#4, apart from co's chairs and from a member's own. `songForm.test.ts`'s three 3,000-key sweeps
    (the plain outro, the ending shares, the doubled chorus) take the file's `30_000`, as the 5,000-key one does.
    Timed alone, HEAD's tree then the branch's, alternating, twice each: 4.1 to 4.2 s against 4.5 to 5.0 s for the
    plain outro, 3.2 to 3.6 s against 3.4 to 3.7 s for the other two, so the branch runs 8 to 10 % slower, at the
    5 s default's edge (4,956 ms in a full run).

  RED: `harmonySystem.test.ts`, 44 failed on the missing rule, the proof's two among them; `songForm.test.ts`'s grid
  test, 7,703 of the grid's chords held a note twice in slots 5 to 7 (every song of each setlist; Task 38's 505 were
  the sweep's chords with one note in all three); `chordSweep.test.ts`, 8 failed on the missing check and tally.
  Mutants, the scratchpad harness running each one's test file: 23 run, 23 killed. Five first came back "skipped",
  because their search text spanned the files' CRLF line ends; they were rewritten on one line and run again. The
  keep: at the odds too; never; slot 5's class for every slot; a note kept twice; spelt as before spelt it. The pick:
  the triad before the colours, at two and at one; always the first; blind to the notes held; marking nothing held.
  The stream: named `order`; a copy on its own type; `chordsOf` dropping the backs after the first; a join, a pinned
  connector and a pinned section dropping theirs; a settled cycle keeping its old first. The sweep: no note-twice
  check; no pick check; a held slot counted as picked; a colour not played counted as left out; a connector's first
  read from its own last; the tally counting held without could. Full suite: 16,297 passed, 1 skipped, 0 failed, the
  JSON report's `success` true. A first run, with the sweep and two scratchpad scripts running beside it, failed five:
  the seat precondition and the four slow `songForm.test.ts` sweeps, which timed out under the load. Types clean;
  lint 0 errors, the 4 known warnings. `npm run sketch:chords` rerun into Results "Gate R4": 0 of sixteen checks
  failed; Task 38's back-slot finding replaced.

- [x] **Task 38b: `harmonySystem.ts`, `chordSweep.ts` — passing tones in the back slots**

  **Why (Crawford, 2026-12-09):** slots 5 to 7 "for more color and passing tones"; passing tones are **scale notes
  off the chord, on any bar**, marked so the chairs and the pitch step skip them; picked **before root, third, fifth**;
  which ones: "avoid notes that are specifically removed, like the third in a sus. Otherwise, up to one half step rub
  is fine per chord. obvs no tones that break the color like an Eb in a C major chord."

  **Description:** a chord's passing tones are the notes of its scale (`chordScale`, the wrong-note guard, so nothing
  that breaks the colour) that are none of its recipe's five tones (so a chord at one colour never plays its second
  colour as one) and not one its quality takes out (the sus chord's major third). The pick of Task 38a gains them as
  its second group, between the colours and root, fifth, third, in scale order. **The rub, my reading of his rule (a
  fill-in for Gate R4):** a rub is a passing tone a half step from another note the chord plays (its own five at its
  colours, or another passing tone); at most one passing tone in a chord rubs, so a pick skips a rubbing tone once one
  is in, and the slot takes the next. A passing tone in the back slots is marked `tones` false, as a bridge tone is,
  so `chordLadder` and `stepInPalette` skip it and a melody's index 5 to 7 plays it; a kept note is a chord tone only
  (a passing tone of the chord before is kept only where the new chord has it as its own). Spelt as the chord's other
  notes are, from its root's letter, on the chord's side, a plain name where that is not clean (as `bridgeNote`). In
  C major (scale C D E F G A B, recipe C G E D A) the passing tones are F and B, both rubs (E, C): one at most. In
  `Isus` the major third is out. `leavingOf` copies the marks, so a passing tone past the bridge notes stays marked.
  The sweep: the reason `passing tone`; the check **`passing`**: every passing tone of its chord's scale, none of its
  recipe's tones nor its quality's taken-out note, at most one rubbing, and a picked slot playing root, fifth or third
  only where no passing tone could have been picked; the `back` check reads passing tones as the second group; a
  tally, the chords with a passing tone and the passing tones by quality.

  **Proof:** RED test — `harmonySystem.test.ts`: `voiceChord('I', 'C', 1)` gives `C G E D E D F C` with slot 6 marked
  false, B skipped as a second rub (fails: no passing tones); `voiceChord('Isus', 'C', 1)` never plays E in a back slot on any draws; a chord never
  holds two rubbing passing tones; `chordSweep.test.ts`: the `passing` check fails on a fixture with E in `Csus`'s back.

  **Acceptance criteria:**
  - [x] Over every role in every key at both colours on draws across the range: every passing tone in its scale, off
        its recipe, not taken out, at most one rubbing, marked false, spelt cleanly on the chord's side.
  - [x] Over the grid: the sweep's `passing`, `back` and the other fifteen checks clean; the chairs' ladder and the
        pitch step never land on a passing tone (the `ladder` check, and `companySeats`' tests).
  - [x] Mutants killed (the scale read, the recipe filter, the sus third, the rub count, the mark, the group order).

  **Verification:** as Task 38a; `npm run sketch:chords` rerun into Results "Gate R4" with the passing-tone tallies;
  the cost pair rerun (`songOf` against Task 38's row).

  **Dependencies:** Task 38a.

  **Files:** `src/engine/harmonySystem.ts`, `src/systems/chordSweep.ts`, their tests, the plan's Results.

  **Estimated scope:** M

  **As built:** as described, with these differences, each named:
  - **The engine.** `TAKEN_OUT` (exported, `{ sus: [4] }`, semitones above the root) is the quality's notes taken
    out; `passingOf` lays a chord's passing tones once a role, key and colours, beside its front (`FRONTS`), and
    `backSlots` picks from three groups: the colours played, the passing tones, root, fifth and third. A rub is read
    against the chord's own five at its colours; no quality's two passing tones sit a half step apart, so the plan's
    "or another passing tone" never arises. Defaults: `voiceChord('I', 'C', 2)` is `C G E D A D A F` (slot 7
    marked false), and at one colour `C G E D E D F C` (slot 6 false; B, a second rub, skipped for the root). Every
    quality has a passing tone: major the fourth and the seventh (both rub), major7 the fourth (rubs) and the sixth
    (does not), minor7 the second and the sixth, dominant7 the fourth and the sixth, dominant7b9 the fourth and the
    flat sixth (each pair both rubbing), sus the seventh alone.
  - **Spelling, a fill-in for Gate R4: III7's flat thirteenth.** In `D7b9` (III7 in Bb) the passing tone a minor
    sixth above the root is Bb, a flat in a row of sharps (`F#`), as its flat ninth `Eb` is. The sweep's `spelling`
    check keeps it beside the flat ninth (`noteFaults` passes both to `spellingFault`), and the property test's
    oracle drops it with the flat ninth. Of the table's 348 passing tones (every role in every key), 13 are not clean
    spelt from the root's letter (`Cb`, `E#`, `B#`), and each takes a white key's plain name, so the key's side never
    shows (mutant E15 below).
  - **The sweep.** `slotReasons`: a slot marked false is a `passing tone` where it plays a note of its chord's scale
    off its recipe, else a `bridge tone`; with a role the table lacks there is no scale to read, so a marked slot is a
    bridge tone. The **`passing`** check goes last in `CHECKS` (seventeen now) and names every fault on a chord in one
    detail: a slot marked false off its chord's scale, on one of its own tones, or on the note its quality takes out;
    more than one rubbing; and, **a fill-in, once every colour its front plays is in its back slots** (else `back`
    owns the chord), a picked slot (not held over) playing root, fifth or third while a passing tone could have been
    picked (one of its chord's, in none of its back slots, and not rubbing once one rubs). `back` reads a passing tone
    as it reads root, fifth and third. The tally counts each chord's own row, not its leaving rows, and prints
    "Passing tones: N in W of C chords (x %); by quality: …", the qualities in the table's order.
  - **Past the Files, the test changes the suite asked for.** `chordSweep.test.ts`'s `fixture` marks a row as
    `voiceChord` would (`marksOf`: false on a passing tone in slots 5 to 7, the front always true), or as a case
    gives; 26 older cases were rewritten, their rows' slot 7 now the passing tone the engine plays there, or their back
    slots held over from the chord before, so only the check under test fails. `AudioEngine.test.ts`'s seat cases:
    their own oracle called `chairEvents` with no marks, so it moved a chair onto a passing tone the engine passes by;
    it now hands in `chordAt`'s tones, as the step does (the engine was right). A member's own slot 7 on Bsus at one
    colour is now `A#3`, its passing tone. `songForm.test.ts`'s Task 34 cycle rows: `I V` in C at one colour plays
    back slots `D C G`, `A C G`.

  RED, reproduced after the build: this task's test files copied into a worktree at Task 38a's commit (6b969eb4).
  `harmonySystem.test.ts` 51 of 152 failed, 9 of the new describe's 10 among them (the proof's `I` at one colour, the
  sus third, the rub limit's property sweep); the tenth, that a passing tone of the chord before is kept only as the
  new chord's own, holds on 38a's code too. `chordSweep.test.ts` 25 of 127 failed, all 8 of the new describe's (the
  proof's `E` in `Csus`'s back among them). `songForm.test.ts` 3 of 350 failed (the cycle rows). `AudioEngine.test.ts`
  0 of 565 failed (its oracle's change is neutral where no slot is marked false).
  Mutants, the scratchpad harness running each one's test file: 29 run, 28 killed, 1 equivalent. The engine: no
  passing tones; recipe tones not filtered; only the triad filtered; the sus third not taken out; no rub limit; a rub
  never recorded; a rub one side only; a rub at a whole step; every passing tone rubbing; no marks; slot 7's mark
  alone; the triad before the passing tones; the passing tones before the colours; always the plain name; never the
  plain name. The sweep: a passing tone read as a bridge tone; off-scale, own-tone and taken-out marks passing; two
  rubs passing; the triad rule off; a held slot counted as picked; rubbing tones counted as could-be-picked; the check
  not run; the rub read on one side; the tally counting chords as tones, by quality too; the flat thirteenth not kept.
  That last one first survived (no case put `D7b9`'s Bb in a back slot); a case was added to the flat-ninth spelling
  test and it was killed. **E15, the plain name on the wrong side, is equivalent:** every unclean passing tone is a
  white key by its plain name (above), so the side never shows; it is not tested.
  Full suite, alone, twice. The first: 16,315 passed, 1 skipped, 0 failed, the JSON report's `success` true, vitest's
  exit code 1 all the same. The second, with the default reporter beside the JSON one, printed why: one unhandled
  `Timeout calling "onTaskUpdate"` (backlog 66's). It also failed one: `companySeats.worlds.test.ts`'s ladder sweep
  timed out at 5,280 ms on the 5 s default (16,314 passed, 1 failed; it ran 3,955 ms in the first run, 4,321 and 4,503
  ms in Task 38a's). Timed alone, 38a's tree then the branch's, twice each: 2,373 and 2,002 ms against 2,145 and 2,226
  ms, so this task does not slow it; under a full run's load it sits at the edge. Not changed: his call. Types clean;
  lint 0 errors, the 4 known warnings.
  `npm run sketch:chords` rerun into Results "Gate R4": 0 of seventeen checks failed, the passing-tone tallies added.
  The cost pair is in Results' cost table.

- [x] **Task 38c: `harmonySystem.ts`, `chordSweep.ts` — a diatonic chord's passing tones in its key**

  **Why (Crawford, 2026-12-09):** Task 38b's run found 30 % of passing tones outside the song's key, a passing tone
  being read off its chord's own scale (IV in C passing on Bb, V on F#). His word: "keep passing tones in the key for
  diatonic chords"; asked which way (drop the off-key ones, or draw on the key's notes), **"Use the key's notes"**.

  **Description:** a **diatonic** chord is one whose five recipe tones are all notes of the major scale of the key it
  is read in: on the table, I, Isus, ii7, iii7, IV, V, V7 and vi7 in every key. Its passing tones are the key's notes
  that are none of its recipe's tones and not one its quality takes out, in scale order from its root; any other
  chord's stay its own scale's (Task 38b). `passingScale(quality, rootPc, key)`, exported, is the scale a chord's
  passing tones are drawn from, so the engine and the sweep read one rule. In C: iii7 passes on F and C (was F# and
  C#), IV on B and E (was Bb and E), V on C and F (was C and F#), vi7 on B and F (was B and F#); I, Isus, ii7 and V7
  as they were. A diatonic chord's passing tone takes its letter by its degree in the key counted from the root's (as
  `bridgeNote` spells a degree), so IV's raised fourth in C is B, not Cb; any other chord's by its interval, as Task
  38b. The rest of Task 38b stands: the groups, the one rub, the marks, the plain name where a spelling is not clean.
  The sweep: `slotReasons` and the `passing` check read `passingScale` where they read `chordScale`.

  **Proof:** RED test — `harmonySystem.test.ts`: `voiceChord('IV', 'C', 2)` gives `F C A G D G D B` (fails: Bb
  today) and `voiceChord('iii7', 'C', 2)` gives `E B G D A D A F` (fails: F#); V in C on a high pick draw plays F
  (fails: F#); `bVII` in C keeps its own scale (Eb); the property test over every role in every key, its oracle
  drawing a diatonic chord's passing tones from the key (fails: the chord scale's off-key notes);
  `chordSweep.test.ts`: the `passing` check fails Bb marked a passing tone in IV in C.

  **Acceptance criteria:**
  - [x] Over every role in every key at both colours on draws across the range: a diatonic chord's passing tones all
        in its key, a borrowed chord's in its own scale; Task 38b's other criteria still hold.
  - [x] Over the grid: every check clean; counted over the sweep's worlds, no diatonic chord's passing tone outside
        its key.
  - [x] Mutants killed (the diatonic test, the key's scale, its order from the root, the degree letter, the sweep's
        read).

  **Verification:** the focused files; the full suite alone; types; lint; `npm run sketch:chords` rerun into Results
  "Gate R4" with the out-of-key count again.

  **Dependencies:** Task 38b.

  **Files:** `src/engine/harmonySystem.ts`, `src/systems/chordSweep.ts`, their tests, the plan's Results.

  **Estimated scope:** S

  **As built:** as described, with these differences, each named:
  - **The engine.** `passingScale(quality, rootPc, key)` is exported; private beside it, `degreeIn` (a pitch class's
    degree in a key's major scale, -1 off it) and `diatonicIn` (every recipe tone has one). The key's scale is laid
    in order up from the chord's root, so a pick's order is the one Task 38b's scale order was. `passingOf` filters
    by pitch class (the recipe's and the taken-out note moved onto the root) and letters a diatonic chord's passing
    tone by its degree from the root's; `nameAt`, split out of `spellFrom`, names a pitch class a number of letters
    up. Still no chord's two passing tones sit a half step apart: a diatonic recipe holds five of the key's seven
    notes, and the two left out are never the key's third and fourth or its seventh and first (counted in the key: I
    the fourth and the seventh; Isus the seventh; ii7 the third and the seventh; iii7 the first and the fourth; IV the
    third and the seventh; V the first and the fourth; V7 the first and the third; vi7 the fourth and the seventh).
  - **A change past the description: V at one colour plays two passing tones.** V's second, the key's fourth (F in C),
    rubs on none of its own five (G D B A at one colour, with B again), where Task 38b's F# rubbed G; so its slot 7
    takes it over the root: `voiceChord('V', 'C', 1)` is `G D B A B A C F`, slots 6 and 7 marked false. Every other
    diatonic chord's second passing tone still rubs, so at one colour its slot 7 is still the root.
  - **Spelling.** IV's raised fourth, a passing tone only now, takes a fourth's letter: C# in D, C in Db, B in C (read
    by interval, as Task 38b spells, it would be Db, Dbb's plain C and Cb's plain B; mutant C6 below). The plain name
    stays for a key whose own scale holds an awkward name: I in Gb
    passes on Cb, so B; IV in Gb (its root Cb, spelt B) on E#, so F, and A#. V in B, Task 38b's E#-to-F case, passes on
    B and E now, both clean.
  - **The sweep.** `slotReasons` and the `passing` check read `passingScale` in place of `chordScale`; the check's
    detail names the scale "off the scale X passes on in KEY". The `scale` check (a chord tone off the chord's own
    scale, Task 28) still reads `chordScale`.
  - **Past the Files, the tests' pins.** `chordSweep.test.ts`'s `marksOf` reads C major for a diatonic chord, its own
    scale for any other; rows with IV's Bb now play B (the spelling, counts-failed and connector rows); the two
    leaving prints end `A F#` and `D B`; the back-slot tally's could-keep is 13, not 12 (IV's B is V's third); the
    every-role reasons test names V at one colour's slot 7 a passing tone. `harmonySystem.test.ts`: the spelling case
    moved to V in A's D and Gb's I and IV; the leaving cases' IV rows play B. `songForm.test.ts`'s Task 34 cycle rows:
    `I V` in C at one colour plays back slots `D C F`, `A C F` (V's F).

  RED: before the build, `harmonySystem.test.ts` 30 of 158 failed: 5 of the new describe's 6 (the sixth, that bVII and
  bVI keep their own scales, holds on Task 38b's code), the 38b property test on its new oracle, and the recipe test's
  iii7 rows in every key at both colours (24); `chordSweep.test.ts` 26 of 130, all 3 of the new describe's, the rest
  because `marksOf` now reads the old engine's Bb in IV as a chord tone. Mutants (C1 to C10 the engine, S1 to S3 the
  sweep), the scratchpad harness running both files: 13 run, 13 killed: every chord on its own scale; every chord on
  the key's; diatonic on some tone, not every; the key's scale from the tonic; downward from the root; the letter by
  interval always (C6); by degree from the tonic; by degree on borrowed chords too; the taken-out note not moved onto
  the root; the engine filtering its own scale; the reasons, then the check, reading the chord's own scale; the check
  reading C's.
  Full suite, alone, three runs: the first, 16,323 passed, 1 skipped, 1 failed (the `songForm` cycle rows, then
  pinned); the second, 16,324 passed, 1 skipped, 0 failed, the JSON report's `success` true, vitest's exit code 1 all
  the same; the third, with the dot reporter beside the JSON one, printed why: one unhandled `Timeout calling
  "onTaskUpdate"` (backlog 66's), 388 files and 16,324 tests passed. Types clean; lint 0 errors, the 4 known warnings.
  `npm run sketch:chords` rerun into Results "Gate R4": 0 of seventeen checks failed; the out-of-key count again.

- [x] **Task 38d: `harmonySystem.ts`, `songForm.ts`, `AudioEngine.ts`, `hudLines.ts`, `chordSweep.ts` — the bridge
  note raises the plain note on the last two beats**

  Built after Task 39 and Checkpoint F's checks, before his Gate R4 read; Task 39a brings the docs to it.

  **Why (Crawford, 2026-12-10):** "Instead of having the raised note as an option to play regularly, it should instead
  alter any occurrence of the unraised note during the last two beats of the last measure of the first chord." Today
  a bridge note takes a back slot of the chord being left for the whole of its last bar, so only a melody note on that
  slot plays it. Asked three things, his "Yes" took the readings put to him: **(1)** only a note that starts on those
  two beats is raised; a note struck before them that still rings keeps its pitch (a sounding note cannot change
  pitch); **(2)** a hold of 1 raises too: the reason the column skipped it (the whole bar would have been the row) is
  gone; **(3)** CLAUDE.md's Melody Logic gains the clause as drafted, committed alone first (aafe8057, spec §1.16).
  Read off the table as it stands: each of the three first cuts raises the root of the chord being left (`IV>V` the
  key's fourth, `V>vi7` its fifth, `I>ii7` its first), so the raise always has a note to act on, and the root is a
  melody's index 0 about six chords in seven, the most played index (35 %).

  **Description:**
  - **`leavingOf(chord, key, next, band, bridges?)`** (`harmonySystem.ts`) returns the chord's raises, not a row: for
    each of the move's degrees, a `BridgeRaise` `{ plain, bridge }` (`src/types/song.ts`): `bridge` the degree as
    `bridgeNote` spells it, `plain` the degree without its sign as `bridgeNote` spells that (`#4` in C: F to F#). A
    raise whose plain note is none of the chord's eight, by pitch class, is dropped: it would raise nothing, as every
    note a step can sound (a melody's, a stepped one's, a chair's) is one of the chord's. None left, none. None at
    `low` and none for a move the column lacks, as before. The chord's notes and marks are untouched: no slot holds a
    bridge note.
  - **`BuiltChord.leaving` and `SongSection.leavingOut`** hold the raises; `withLeaving` lays them as it laid the rows.
  - **`chordInSection` (and so `chordAt`):** on the last bar of a chord's hold, **at every hold, 1 included**, the
    chord's own notes and marks with `leaving` set to its raises (its own, or on the section's last pass the last
    chord's `leavingOut`); on any other bar no `leaving`. `PlayedChord.leaving` goes from a boolean to the raises,
    present on a leaving bar only.
  - **`stepNotes`** (`AudioEngine.ts`): on a leaving bar, on a step after `(BEATS_PER_MEASURE − BRIDGE_BEATS) × 4`
    (steps 9 to 16: beats 3 and 4), a note whose pitch class is a raise's plain note sounds as its bridge note,
    whoever plays it (its own melody, a group's part, a chair) and after its pitch step. `raisedNote(note, octave,
    raises)` (`harmonySystem.ts`, pure) carries the octave where a raise crosses C: B4 raised to C sounds C5 (`#1` in
    B), C4 lowered to B sounds B3. `BRIDGE_BEATS = 2` in `constants/index.ts`. Steps 1 to 8 as before.
  - **The chord line** (`hudLines.ts`): on a leaving bar, the chord's own notes, ending ` · leaving F→F#` (each raise
    `plain→bridge`), where it printed the row and ` · leaving`.
  - **The sweep** (`chordSweep.ts`): a chord's leaving and its section's `leavingOut` are the raises, read through
    `chordInSection` as before and now at every hold. The `bridge` check fails raises other than the move's degrees in
    the chord's key whose plain note the chord plays, any in the low band, and no longer any at a hold of 1. The
    `ladder` check goes: with no row there is nothing for the ladder to climb otherwise (sixteen checks). The leaving
    line prints the raise and the chord as its last two beats sound it, `leaving: F → F# on beats 3 and 4: F# C A G A
    G B F# (bridge #4 from IV → V)`; the tally line "Leaving bars: N on M chords; by move: …".
  - **The tones mask stays:** passing tones are still marked false (Task 38b), and the ladder and the pitch step still
    skip them.

  **Proof:** RED test — `harmonySystem.test.ts`: `leavingOf(voiceChord('IV', 'C', 1), 'C', 'V', 'mid')` is
  `[{ plain: 'F', bridge: 'F#' }]` (fails: a row); `raisedNote` (fails: no export). `songForm.test.ts`: at 100 BPM
  IV's leaving bar plays IV's own notes with that raise (fails: F# in slot 5), and at 60 BPM (a hold of 1) its bar has
  it (fails: no leaving). `AudioEngine.test.ts`: the test locale's intro (IV in B at mid, 120 BPM), measure 1, IV's
  leaving bar: a note on slot 0 (E) plays E4 on step 1 and F4 on step 9 (fails: E4). `hudLines.test.ts`: the leaving
  bar's line ends ` · leaving F→F#` (or its key's) over the plain notes. `chordSweep.test.ts`: the raise's line and
  the `bridge` check on raises.

  **Acceptance criteria:**
  - [x] Every first cut in every key at both colours: the raise is the move's degree and its plain degree, the plain
        note the leaving chord's root; a fixture column's degree whose plain note the chord lacks is dropped; none at
        `low`, none for a move the column lacks.
  - [x] `raisedNote`: a note of the plain's pitch class takes the bridge note, any other is untouched; the octave
        carried both ways across C; a sharp spelt plainly (`#1` in B, C) and a flat degree.
  - [x] `chordAt`: the raises on the last bar of a chord's hold at 1, 2 and 4, never on another bar; the notes and
        marks the chord's own on every bar; the held chord in the break none; the forecast agrees with the live read;
        every grid song's raises its moves' in the column, in their keys.
  - [x] `stepNotes` on a leaving bar: steps 1 to 8 as the chord, 9 to 16 raised, for a written note, a stepped note
        and a chair; a note of another pitch class untouched; no raise on a bar that is not a leaving bar.
  - [x] The chord line and the sweep as described; the sweep rerun over the grid: 0 checks failed.
  - [x] Mutants killed (the raise on every step; from step 8, from step 10; by name, not pitch class; the octave not
        carried; no raise at a hold of 1; a plain note the chord lacks kept; the raise before the pitch step, or on a
        stepped note only; the HUD's tail without its raise; the sweep's check on a row).

  **Verification:** the focused files; the song files; the full suite alone; types; lint; `npm run sketch:chords`
  rerun into Results "Gate R4".

  **Dependencies:** Task 39 (built after it); CLAUDE.md's guardrail clause (aafe8057).

  **Files:** `src/engine/harmonySystem.ts`, `src/engine/songWalks.ts`, `src/engine/songForm.ts`,
  `src/engine/AudioEngine.ts`, `src/constants/index.ts`, `src/types/song.ts`, `src/components/debug/hudLines.ts`,
  `src/systems/chordSweep.ts`, their tests, the plan's Results.

  **Estimated scope:** M

  **As built:** as described, with these differences, each named:
  - **A fill-in: a measure before a section's first bar carries no raise.** `chordInSection` reads such a measure as
    its first chord's first bar (`Math.max(0, measure − start)`); at a hold of 1 that bar is also its last, so with
    the hold-of-1 exclusion gone it would have carried the first chord's raises. It now returns the chord plain when
    `measure < start` (a `songForm.test.ts` case on `chordInSection`, with `start` 8).
  - **A raise that crosses C is not turned back at the robot's octave range.** `raisedNote` carries the octave (B4
    raised to C sounds C5) after the pitch step's range check. Only `#1` in B crosses C on the first cut, so a robot
    whose range tops out at B sounds the C above it on those two beats. Left; his call.
  - **`leavingOf` takes no `tones` and has no cap of three:** with no slot to fill there is no slot limit, and the
    chord's marks are not read.
  - **The sweep's `bridge tone` slot reason** (a slot marked false that is no passing tone) is now reachable only by a
    fixture; kept, its tests kept. A removal is his to say.
  - **The sweep's tally type** reads `bars` for `rows` (`LeavingTally`), and its leaving line names the beats from
    `BEATS_PER_MEASURE` and `BRIDGE_BEATS` (`beats 3 and 4`).

  RED: before the build, the five files 41 failed of 1,318, each for the reason named; two cases passed at RED as
  they should (`leavingOf` leaves the chord's notes untouched; the mask over voiced chords' passing tones). The
  `AudioEngine.test.ts` case failed at its precondition (the leaving bar's old row shape), before the `E4` the Proof
  named. GREEN: the five files 1,319 passed. Mutants, a scratchpad harness running each one's test file: 12 run, 12
  killed: the raise on every step; from step 8; from step 10; the raise before the pitch step; on a stepped note
  only; by name, not pitch class; the octave not carried; a plain note the chord lacks kept; no raise at a hold of 1;
  a measure before the section read as its bar; the HUD's tail without its raise; the sweep's check on bridges alone
  (a row's reading). Full suite, alone: 388 files, 16,329 passed and 1 skipped, 0 failed, the JSON report's
  `success` true; exit code 1 from one unhandled `Timeout calling "onTaskUpdate"` (backlog 66's), not a test. Types
  clean; lint 0 errors, the 4 known warnings. `npm run sketch:chords` rerun into Results "Gate R4": 0 of sixteen
  checks failed; every tally as Task 38c's, the leaving bars at a hold of 2 the rows' 856 on 836 chords.

- [x] **Task 39: the docs, CLAUDE.md on his word, the spec's "As built"**

  **Description:** `SONG_SYSTEM.md`: the dial and its bands, the key move's odds, the breath, the leaving row,
  `songOf`'s bands, the chord line's tail, the sweep's columns. `HARMONY_SYSTEM.md`: the back slots kept and picked
  (Task 38a) and the passing tones (Tasks 38b and 38c) with their stream, the bridge column, `leaving`, the slot order drawn
  (Task 36a) and its stream; the spec's other mentions of voice-led back slots (§0's table, §1.2's diagram, §1.15,
  the worked examples) brought to them. `MELODY_SYSTEM.md`: a melody's index 0
  is the root most of the time, not always (Task 36a). The sheet: the bands' table, the bridge column, how to strike a band edge. `PROCEDURAL_GENERATION.md`
  and `ROBOT_LIFECYCLE.md` checked against the final code. `CLAUDE.md`: §1.16's guardrail sentence and the reference
  lines (HARMONY_SYSTEM's and SONG_SYSTEM's, and the sheet's where the catalogue sheet was) **shown to him first and
  committed on his word** (Q13; given at Gate R2 and committed then, so this task checks the guardrail and the reference
  lines against the final code and changes them only on his word again). The spec gains "As built" (every deviation named: this plan's Open Questions 16 to
  25 and what Gates R1 to R4 struck). The spec's §1.14 and §1.15 examples rewritten from the shipped code: the bridge
  note in slot 5 (Crawford 2026-12-09), on a move the column holds, spelt as `bridgeNote` spells it. Roadmap 102's Open list; plan.md's Stage 5 line.

  **Proof:** Read — human review. No test file.

  **Acceptance criteria:**
  - [x] Every documented name spot-checked against the shipped source; the guardrail's words are the spec's §1.16
        or his edit of them.

  **Verification:** manual review; links and anchors resolve.

  **Dependencies:** Task 38.

  **Files:** `docs/SONG_SYSTEM.md`, `docs/HARMONY_SYSTEM.md`, `docs/MELODY_SYSTEM.md`, `docs/reference/CHORD_GRAMMAR_SHEET.md`,
  `docs/PROCEDURAL_GENERATION.md`, `docs/ROBOT_LIFECYCLE.md`, `CLAUDE.md`, `docs/specs/CHORD_GRAMMAR.md`,
  `docs/todo/roadmap.md`, `docs/todo/plan.md`

  **Estimated scope:** S (docs only)

  **As built:** On `feature/chord-dial`, two commits: CLAUDE.md's first, then the rest.
  - **CLAUDE.md** (its own commit, 7ad33d95, on his word, "Commit both", 2026-12-09): the Melody Logic guardrail is
    §1.16's word for word as widened on his word at Tasks 36a and 38a, unchanged here; the HARMONY_SYSTEM line, which
    still named the stepping stone and the eight-note rows, now names the recipe as built (the colours by band, the
    slot order, the back slots kept and picked with their passing tones, the bridge column and the leaving row); the
    SONG_SYSTEM line gains the dial and `chordAt`'s leaving row. The sheet is named inside that line, where the
    catalogue sheet was (Gate R2's change), and still holds the roles table and how to strike a reason.
  - **`SONG_SYSTEM.md`:** a new "The dial" (`dialOf`, `bandOf`, the bands' table, `walkBand`, `coloursOf`, a connector
    at the band of the section it leads into, the share of sections by band); the key move's odds and the breath by
    band; `songOf`'s bands and its memo; the streams table's `order:` and `back:` rows and the walk stream's colour
    draw; what is worked out from the key alone and what from the key and the theme; the env's bands to `chordAt`
    and a theme change in the user's-hands table; the chord (`chordInSection`) and "The leaving row"; the `?debug`
    examples rerun on Task 38c's code (Kryndara pinned `verse:A:I-ii7-V-I`) with the ` · leaving` tail; the sweep's
    seventeen checks, a real excerpt and its tallies, and Gate R4's numbers; `dominant7b9` in the quality list; a band
    edge's strike; Testing.
  - **`HARMONY_SYSTEM.md`** rewritten on the dial: the slot order and its stream, the back slots kept and picked, the
    passing tones (`passingScale`, `TAKEN_OUT`) and their stream, the bridge column (`leavingOf`, `bridgeNote`,
    `withLeaving`), the worked examples from `voiceChord` on Task 38c's code.
  - **`MELODY_SYSTEM.md`:** index 0 is the root about six chords in seven (the root and fifth swap under 0.15), and
    indices 5 to 7 are the back slots; `stepInPalette`, `leadSounding` and the ladder on the tones mask.
  - **The sheet:** the code pointers, the words, the bands' table and "The band a section reads", the bridge column
    playing (856 rows at Gate R4), the slots worked in C, a real sweep excerpt on Task 38c's code, the seventeen
    checks, the strike rows (a band edge among them), the pin's leaving line, a pointer to the spec's §8.
  - **`PROCEDURAL_GENERATION.md`:** the memo's bands, the walk stream's colour draw, the `order:` and `back:` streams
    and their source. **`ROBOT_LIFECYCLE.md`:** one Known gaps bullet, a theme changed during a pause. Both were
    otherwise checked against the code; nothing else had moved.
  - **The spec:** the Status; §0's table, §1.2's diagram, §1.6, §1.9's bullets and §4's `voiceChord` signature brought
    to the slot order and the back slots kept and picked; §1.14's and §1.15's examples rewritten from the shipped code
    (the bridge note in slot 5: `A E C# B F# A# E B · leaving`, `I` leaving for `ii7` in A); §5.1's and §6's notes; a
    new **§8, "As built"**: the plan's Open Questions 16 to 27 (two past the description's 25), what Gates R1 to R3
    struck (R4 to be read) and where the build moved, section by section.
  - **Roadmap 102's** status line and Open list (a Gate R4 bullet on the theme change among them); **plan.md's**
    Stage 5 line.

  Spot-checked against the source on the branch at 51f27990: every constant and its numbers (`DIAL_BANDS`, the lean
  in `MAP_ROWS`, `DISTANCE_BY_BAND`, `COLOURS_BY_BAND`, `KEY_STEPS_BY_BAND`, `KEY_KEPT_ODDS`, `BREATH_ODDS_BY_BAND`,
  `SLOT_ORDER_ODDS`, `BACK_KEPT_ODDS`, `UPPER_ORDERS`, `TAKEN_OUT`, `BRIDGE_NOTES`, `NO_SONG_COLOURS`), every signature
  named (`dialOf`, `bandOf`, `songOf`, `coloursOf`, `slotOrder`, `orderDraws`, `backDraws`, `passingScale`,
  `leavingOf`, `bridgeNote`, `withLeaving`, `chordInSection`, `chordAt`, `voiceChord`, `leadSounding`,
  `stepInPalette`), the sweep's seventeen check names and what `name` reads (the role's root wherever it lies), and
  the `?debug` line's tail. The examples and excerpts were run on the branch (a scratchpad `vite-node` probe) and
  pasted. Every relative link and anchor in the ten files resolves, checked by a scratchpad script; five links that do
  not were there before this branch and are not touched (`MELODY_SYSTEM.md`'s `specs/PITCH_REPEAT.md`,
  `PROCEDURAL_GENERATION.md`'s `specs/ATTENUATION_STYLE.md` and `specs/LOCALE_SEED_DECOUPLING.md`, the roadmap's two
  `Layout - *.csv`). Lint: 0 errors, the 4 known warnings. Corrections made along the way: the sweep's `name` check
  first said slot 0's root or slot 1's; the sheet first said `IV` passes on B alone (B and E); the spec's §8 first
  gave the sweep's walk columns to Task 20 (Task 19's); the Gate R4 browser looks' chord lines (Task 37's code) were
  replaced by the probe's on Task 38c's code.

  Noticed, not touched:
  - `chordSweep.ts`'s comment on `slotReasons` still says a section's colours are not on the song until the dial;
    they are now. A comment in source, past this docs task.
  - Roadmap 102's opening paragraph, the intent's summary, still says slots 5 to 7 are voice-led from the row
    before; it is the item as asked, and the archive (Task 41) can say how it was built.
  - Results "Gate R4"'s browser looks were taken on Task 37's code (a1f70f76), before Tasks 38a to 38c, so the chord
    lines they quote have the voice-led back slots, and they do not say so. What they check (the line and the engine
    reading one rule, the leaving row on its bar, the pin, the tempo edge, the theme change) those tasks did not move;
    the docs' examples are the probe's on Task 38c's code. Not redone; his call at Gate R4.

- [x] **Task 39a: the docs brought to Task 38d, CLAUDE.md's reference lines on his word**

  **Description:** Every live doc Task 39 wrote on the leaving row, brought to the raise: the spec's §1.9 (the back
  slots no longer hold bridge notes), §1.11 rewritten (where a raise sounds: the last two beats of a chord's last
  bar, at every hold; a note struck on them; Crawford's three readings), §1.14's and §1.15's examples from the shipped
  code, §4's `BuiltChord.leaving` and `chordAt`, §5.1's and §5.5's lines, A18 and Q10's hold, and §8 (Task 38d where
  the build moved); `HARMONY_SYSTEM.md`'s bridge column; `SONG_SYSTEM.md`'s "The leaving row", the chord line's tail
  and the sweep's sixteen checks and tally; `MELODY_SYSTEM.md` where it names the bridge slot; the sheet's bridge
  column and leaving line. `CLAUDE.md`'s HARMONY_SYSTEM and SONG_SYSTEM reference lines name the leaving row: the
  new wording **shown to him first and committed only on his word**, alone.

  **Proof:** Read — human review. No test file.

  **Acceptance criteria:**
  - [x] Every documented name spot-checked against the shipped source; no live doc says a bridge note takes a slot.

  **Verification:** manual review; links and anchors resolve.

  **Dependencies:** Task 38d.

  **Files:** `docs/specs/CHORD_GRAMMAR.md`, `docs/HARMONY_SYSTEM.md`, `docs/SONG_SYSTEM.md`, `docs/MELODY_SYSTEM.md`,
  `docs/reference/CHORD_GRAMMAR_SHEET.md`, `CLAUDE.md` (on his word)

  **Estimated scope:** S (docs only)

  **As built:** on `feature/chord-dial`, one commit after Task 38d's; CLAUDE.md not touched (its two lines below wait
  for his word).
  - **`HARMONY_SYSTEM.md`:** the status line; the slots (no slot holds a bridge note; a passing tone the only slot
    marked false); "The bridge column and the leaving row" renamed **"The bridge column and the raise"** (its anchor
    with it, the four links to it rewritten), with his words, `leavingOf`'s raises, the laying, `chordAt` at every
    hold, `stepNotes`' two beats and `raisedNote`; the API block (`leavingOf`'s new type, `raisedNote`); the ladder
    and the pitch step (passing tones only); "Chords by section"; the tests and the debug display; the numbers.
  - **`SONG_SYSTEM.md`:** the words (a leaving bar), "The leaving row" as **"The leaving bar"**, the chord line's
    example (the probe's line, Kryndara pinned `verse:A:I-ii7-V-I`: `I A · A E C# B F# F# E B · leaving A→A#`), the
    sweep's excerpt from this run, its leaving line, sixteen checks, `bridge` at every hold, the tally line, the
    Gate R4 numbers and the tests.
  - **`MELODY_SYSTEM.md`:** indices 5 to 7 hold no bridge note; the raise acts on whatever index plays the plain note
    (most often index 0, the root); the event fields' order (the raise after the pitch step); the ladder.
  - **The sheet:** the code's names, the words, the bridge column paragraph, the slot rules, the excerpt, the
    `bridge tone` reason (none since Task 38d), the leaving line, sixteen checks, the tallies and the pin's line (no
    "pin at 80 or over": a hold of 1 raises too).
  - **The spec:** the status, the words (a bridge note, not a bridge tone), §1.2's diagram, §1.9, §1.11 rewritten (his
    words and his three readings, the drafted form kept as history), §1.14's and §1.15's examples and "As built"
    notes, §2's file notes, §3's two lines, §4's `BuiltChord.leaving`, `leavingOf`, `raisedNote` and `chordAt`, §5.1,
    §5.3's hold-edge run noted, §5.5's two lines, §6's order, A18 and Q10 with his answer of 2026-12-10, and §8 (the
    header, §1.11's item with Task 38d's moves past the description, §1.14's, §1.15's sixteen checks).
  - **Past the Files:** `docs/todo/roadmap.md`'s roadmap 102 Open entry (Tasks 32 to 39a, the raise, sixteen checks,
    the fill-ins to 38d).
  - **For CLAUDE.md, shown to him and not committed:** the HARMONY_SYSTEM line's "the bridge column and the leaving
    row on a chord's last bar" to "the bridge column and its raise on the last two beats of a chord's last bar", and
    the SONG_SYSTEM line's "the chord of a measure (`chordAt`, its leaving row on a hold's last bar)" to "the chord of
    a measure (`chordAt`, its raises on a hold's last bar)". Overtaken by Task 38e: the lines lose the bridge wording
    instead (029c65d3).

- [x] **Task 38e: `chordRoles.ts`, `harmonySystem.ts`, `songWalks.ts`, `songForm.ts`, `AudioEngine.ts`, `hudLines.ts`,
  `chordSweep.ts` — the bridge notes go**

  Gate R4's first strike, built before the rest of his read.

  **Why (Crawford, 2026-12-10):** "we just updated the bridge note logic, however i decided i don't like the current
  idea of bridge notes (the raised half step before certain chords) and want them removed." Shown the removal (the
  column, the raise, the line's tail, the sweep's check), the guardrail's shorter sentence and the two reference
  lines, he said "yes". CLAUDE.md's Melody Logic loses the raise's clause and the HARMONY_SYSTEM and SONG_SYSTEM
  lines their bridge wording, committed alone first (029c65d3, spec §1.16): a note takes its letter from the chord
  of the measure it sounds in, and nothing more.

  **Description:** every piece of the bridge column and its raise goes; nothing replaces it.
  - **`chordRoles.ts`:** `BRIDGE_NOTES`.
  - **`harmonySystem.ts`:** `bridgeNote`, its `DEGREE`, `leavingOf` and `raisedNote`. `SteppedNote` stays
    (`stepInPalette` returns it). The comments that name a bridge tone or `bridgeNote` (`passingOf`'s plain-name
    fallback, `voiceChord`'s marks, `stepInPalette`'s mask) say what they do without them.
  - **`types/song.ts`:** `BridgeRaise`, `BuiltChord.leaving`, `SongSection.leavingOut`.
  - **`songWalks.ts`:** `withLeaving` and `LEAVING_ROLES` (and `keyOfChord` and any import only they read).
  - **`songForm.ts`:** `songAt` hands back `songFrom`'s song as it is. `PlayedChord` and `playing` go: `chordInSection`
    and `chordAt` return a `BuiltChord` with its own copy of the notes, as `playing` gave, on every bar alike; the
    `measure < start` guard (Task 38d's fill-in, there only for the raise) goes, and a measure before the section
    still reads its first chord.
  - **`AudioEngine.ts`:** `stepNotes`' raise on steps 9 to 16 and its imports; **`constants/index.ts`:**
    `BRIDGE_BEATS`.
  - **`hudLines.ts`:** the chord line's ` · leaving F→F#` tail.
  - **`chordSweep.ts`:** `SweepLeaving`, `SweepChord.leaving`, `SweepSection.leavingOut`, `raisesAt`, the `bridge`
    check and its faults (fifteen checks), the leaving line under a chord, the "Leaving bars" tally, and the `bridge
    tone` slot reason (a slot marked false is a passing tone where it plays one, and otherwise read as any other
    slot); the header comments. **`scripts/sketch/chordGrammar.harness.ts`:** its header comment.
  - **The tones mask stays:** passing tones are marked false (Task 38b), and the ladder (`companySeats.ts`), the
    pitch step and the chairs still pass them by. Where a comment or a test title names that mask's slot a bridge
    tone (`companySeats`, `melodyRegistry`, `harmonySystem`, `AudioEngine`, the sweep), it says a passing tone, or a
    slot marked false where the fixture plays no passing tone.
  - **The tests:** each case of the removed behaviour goes with it (the column's table, `bridgeNote`, `leavingOf`,
    `raisedNote`, the raises in `chordAt` and `chordInSection`, the engine's two beats, the line's tail, the sweep's
    `bridge` check, leaving line and tally).

  **Proof:** no RED test. A task that only deletes gets none (CLAUDE.md, "No RED test for a task with no
  behaviour"); its proof is the suite and the sweep run on what is left, and mutants on the mask that stays.

  **Acceptance criteria:**
  - [x] No source or test under `src/` or `scripts/` names `BRIDGE_NOTES`, `bridgeNote`, `leavingOf`, `raisedNote`,
        `BridgeRaise`, `withLeaving`, `leavingOut`, `BRIDGE_BEATS` or `PlayedChord`, nor a chord's `leaving`.
  - [x] Every other test passes unchanged but for wording, `bridge tone` to passing tone.
  - [x] Mutants on the mask that stays killed: `stepInPalette` reading every slot; `chordLadder` climbing a slot
        marked false; `slotReasons` reading a passing tone as off the chord.
  - [x] The sweep rerun: 0 of fifteen checks failed; no leaving line and no "Leaving bars" tally; every other tally
        as Task 38d's run (no chord's notes move).

  **Verification:** the focused files; the song files; the full suite alone; types; lint; `npm run sketch:chords`
  rerun into Results "Gate R4".

  **Dependencies:** CLAUDE.md's guardrail (029c65d3).

  **Files:** `src/data/chordRoles.ts`, `src/engine/harmonySystem.ts`, `src/types/song.ts`, `src/engine/songWalks.ts`,
  `src/engine/songForm.ts`, `src/engine/AudioEngine.ts`, `src/constants/index.ts`, `src/components/debug/hudLines.ts`,
  `src/systems/chordSweep.ts`, `scripts/sketch/chordGrammar.harness.ts`, the comments in `src/engine/companySeats.ts`
  and `src/engine/audioEngine/melodyRegistry.ts`, their tests, the plan's Results.

  **Estimated scope:** M (mostly deletion)

  **As built:** on `feature/chord-dial`, one commit after the plan's entry (e8b7f64f); 20 files, 1,370 lines out and
  234 in. Everything the description names went; nothing replaces it. Moves past the description:
  - **The sweep's tempo for a song:** `SweepSong.hold` and the `bpm` parameter of `sweepSong`, `sweepWorld` and
    `sweepWorlds` went too. Task 37 added them only to read the leaving bars as `chordAt` played them; with no leaving
    bar a song's chords are read off `songOf` alone. `formatSweep` and `sweepTallies` keep theirs (`SWEEP_BPM`, the
    shapes' bars), as they had before Task 37.
  - **`slotReasons`:** a slot marked false is a passing tone where it plays a note of its chord's scale that is none
    of its recipe tones (Task 38b's rule), and otherwise falls through to the ordinary reading (its tone, or off the
    chord). So a fixture's off-scale note marked false (`C#` on `I` in C, `Bb` on `IV`, `E` on `bVII`) and every slot
    of a role the table lacks now read **off the chord**, where they read `bridge tone`. No chord the engine plays
    marks a slot false but a passing tone, so the sweep's reasons do not move.
  - **The mask's fixtures:** the `companySeats` and `melodyRegistry` tests that step and climb over a slot marked
    false keep their rows (`G#` on a row of `I` in C, `F#` on `IV`), named a fixture row with a masked note, not a
    leaving row with a bridge tone (`LEAVING` → `MASKED_ROW`, `SLOT_7_BRIDGE` → `SLOT_7_MASKED`). In
    `companySeats.ts` and `melodyRegistry.ts` the comments say a chair never lands on a passing tone.
  - **`chordSweep.ts`'s check list** keeps one line of history: the `ladder` and `bridge` checks went with the
    bridge column (Tasks 38d and 38e).

  Proved by what is left: `npm run build:types` clean (app and sketch); `npm run lint` 0 errors, the 4 known
  warnings; the nine focused files, 1,442 tests, all passed; `npm test`, run alone: 388 files, 16,286 tests (Task
  38d's 16,330 less the 44 that tested the column, its raise, the line's tail and the `bridge` check), 16,284
  passed, 1 skipped, 1 failed: `companySeats.worlds.test.ts`'s ladder sweep, timed out at 5,059 ms on the 5 s default.
  That is the timeout Task 38b's "As built" recorded (2.0 to 2.4 s alone, 4.0 to 5.3 s in a full run). Alone, the
  file passes in 2.6 s (the test 1.9 s), and this task changed only comments in the code it runs. `npm run build`
  exit 0 (the usual over-500 kB chunk note). The three mutants were each killed and each reverted:
  `stepInPalette` reading every slot (6 failed in `harmonySystem` and `companySeats`), `chordLadder` climbing a slot
  marked false (14 failed in those and `melodyRegistry`), and `slotReasons` naming a passing tone off the chord (10
  failed in `chordSweep`). The sweep rerun: Results, "Gate R4".

- [x] **Task 39b: the docs with no bridge notes**

  **Description:** every live doc that describes the bridge column or its raise, brought to none.
  `HARMONY_SYSTEM.md`: "The bridge column and the raise" goes, with the links to it, its API lines, the ladder's
  and the pitch step's words on it, its tests and numbers. `SONG_SYSTEM.md`: "The leaving bar" goes; the chord
  line's example and the sweep's excerpt rerun on Task 38e's code; fifteen checks; the tallies and Gate R4's
  numbers. `MELODY_SYSTEM.md`: the raise after the pitch step. The sheet: the bridge column, the `bridge tone`
  reason, the leaving line, the checks, the pin's line. The spec: the status; §1.11 struck to a short record (what
  it was, the tasks that built and moved it, his word removing it); every other mention (§1.2's diagram, §1.9,
  §1.14's and §1.15's examples, §2, §3, §4, §5, §6, A18, Q10, §7.3) brought to none; §8 gains the strike. Roadmap
  102's Open entry; plan.md's Stage 5 line where it names the column. The intent and roadmap 102's opening
  paragraph are the item as asked, left.

  **Proof:** Read — human review. No test file.

  **Acceptance criteria:**
  - [x] No live doc says a chord plays a bridge note; every documented name spot-checked against the source.

  **Verification:** manual review; links and anchors resolve.

  **Dependencies:** Task 38e.

  **Files:** `docs/HARMONY_SYSTEM.md`, `docs/SONG_SYSTEM.md`, `docs/MELODY_SYSTEM.md`,
  `docs/reference/CHORD_GRAMMAR_SHEET.md`, `docs/specs/CHORD_GRAMMAR.md`, `docs/todo/roadmap.md`, `docs/todo/plan.md`

  **Estimated scope:** S (docs only)

  **As built:** on `feature/chord-dial`, one commit after Task 38e's (ac82061c).
  - **`HARMONY_SYSTEM.md`:** the status line (Tasks 32 to 38e; the column built and struck, linked to the spec's
    §1.11); "The bridge column and the raise" removed whole with the three links to it; the back slots' and the
    spelling's bridge sentences; the API block's `bridgeNote`, `leavingOf` and `raisedNote`; "Chords by section" (no
    raises; a chord's eight notes the same on every bar of it); the DO rule on `BRIDGE_NOTES`; the tests, the
    engine's tests, the debug line and its console snippet; the performance line names the column "since struck".
  - **`SONG_SYSTEM.md`:** the file table's `BRIDGE_NOTES`, `PlayedChord`, `withLeaving` and the bridge functions; the
    words' leaving bar; "The chord" (a `BuiltChord`, no leaving-bar paragraph); the pinned type; the chord line's
    examples, rerun on Task 38e's code (a scratchpad `vite-node` probe on Kryndara pinned `verse:A:I-ii7-V-I`: the
    three lines kept match it to the note, the leaving line and its gloss removed); the sweep's excerpt and its
    line-by-line description (Task 38e's run, no leaving line); fifteen checks; the tallies; the dial's numbers (no
    leaving bars; rerun at Tasks 38a to 38e); the table's rules and constants; the tests.
  - **`MELODY_SYSTEM.md`:** the index paragraph, the event fields' order and the ladder lose the raise.
  - **The sheet:** the code pointers; the words' leaving bar; the bridge column paragraph, now two lines saying there
    is none and linking the spec's record; the slot rules; the sweep excerpt (Task 38e's run); the reasons (no `bridge
    tone`); the leaving line; fifteen checks; the tallies; the strike row; the pin's chord-line example and its
    "leaves where its moves have bridge notes".
  - **The spec:** the status; the words (a bridge note named once, as struck); §0's table, §1.2's diagram and
    §1.4's column (past tense); §1.9's last sentence; **§1.11 rewritten as "The bridge column, struck"**, a short
    record: as drafted, built (Task 35), moved (Task 38d, his words), struck (Gate R4, his words); §1.14's and §1.15's
    examples and "As built" notes from Task 38e's code; §1.15's checks and slice line; §2's file notes; §3's three
    lines; §4's `BRIDGE_NOTES`, `BuiltChord.leaving`, `leavingOf`, `raisedNote` and `chordAt`'s `PlayedChord`; §5.1's
    tests; §5.3's hold-edge run; §5.4's Gate R4 and Gate L lines (the lead-in criterion named as struck); §5.5; §6's
    order; A18, §7.3's row and Q10 marked moot; §8's header, **§8.2's Gate R4 entry** (the strike, the rest of his
    read to come), and §8.3's §1.11, §1.13, §1.14 and §1.15 items.
  - **Roadmap 102's Open entry** (Tasks 32 to 39b, fifteen checks, the column built and struck, the fill-ins to 38c)
    and **plan.md's Stage 5 line** (the column "struck whole at Gate R4").
  - **Left as they are:** the intent and the idea (`docs/intent/chord-grammar.md`, `docs/ideas/chord-grammar.md`) and
    roadmap 102's opening paragraph, which are the item as asked; §1.16's history of the guardrail (written at
    029c65d3); this plan's earlier tasks and Results, which record what was built when.

  Spot-checked against the source at ac82061c: `chordAt` and `chordInSection` return a `BuiltChord`; `stepNotes`
  reads `{ notes, tones }`; the sweep's fifteen check names and its reasons; `chordRoles.ts` exports no column. No
  live doc outside the record names `BRIDGE_NOTES`, `leavingOf`, `raisedNote`, `withLeaving`, `PlayedChord`, a
  leaving bar or a bridge tone (a grep over `docs/`, `CLAUDE.md` and `.github/`, the archive, the intent, the idea,
  the spec's record and this plan aside). Every relative link and anchor in the seven files resolves (a scratchpad
  script), but for two that were not touched: `MELODY_SYSTEM.md`'s `specs/PITCH_REPEAT.md` (missing before this
  branch, Task 39) and `SONG_SYSTEM.md`'s two links to `AUDIO_SYSTEM.md`'s song's-share anchor, an HTML `<a id>` the
  script does not read.

### Checkpoint F = Gate R4: the bands and the bridge notes (stop)
- [x] `npm run build:types`, `npm run lint`, `npm test`, `npm run build` all clean. (Clean at Task 39, 35b3e244;
      run again after Tasks 38d and 39a, clean; again after Task 38e, clean but for the known full-run timeout of
      `companySeats.worlds.test.ts`; again after Task 40's `bV7` strike, clean but for two full-run timeouts, each
      passing alone: Results, "Gate R4"; again after Task 40b, clean on its second run.)
- [x] The sweep rerun; his read judges the bands and the bridge notes: a band's edge, a colour count, a key step, a
      breath rate, a bridge note. Strikes are edits to the constants or `BRIDGE_NOTES`, the sweep rerun until clean.
      (The bridge notes struck whole, 2026-12-10: Tasks 38e and 39b, Results "Gate R4 decisions"; the checks above
      run again after Task 38e and the sweep with them. `bV7` struck the same day, Task 40, the sweep rerun clean.
      Closed by him 2026-12-11 with no further strike: a band's edge, the colour counts, the key steps and the
      breath rates stand at the spec's §7.3, for Gate L.)
- [x] The browser looks done or flagged. (Task 38's five headless looks, Results "Gate R4"; nothing was heard in
      them, so the ear is Gate L's.)
- [x] Reviewed with Crawford; his PR; merge. (PR #691, the dial, merged 2026-12-11, and Task 40b after it as #692.)

- [x] **Task 40: his strikes, pinned**

  **Description:** As Tasks 23 and 31, for the constants (the bridge column is gone, Task 38e); §7.3's table in the
  spec updated to the shipped numbers.

  **Proof:** Read and Run.

  **Acceptance criteria:**
  - [x] Results, "Gate R4 decisions", lists each strike, or says he struck none; the spec's §7.3 matches
        `constants/index.ts`.

  **Verification:** the focused tests pass; the song files pass; the sweep rerun.

  **Dependencies:** Gate R4.

  **Files:** `src/constants/index.ts`, `src/data/chordRoles.ts`, the sheet, the spec, and the song files whose pins
  move

  **Estimated scope:** XS to S

  **As built, its first strike (2026-12-10; the task stays open while his read goes on):** Results, "Gate R4
  decisions". `bV7` struck: its row and the four moves into it (from `I`, `ii7`, `IV` and `II7`) out of
  `chordRoles.ts`, fourteen roles of three to nine targets; `harmonySystem.test.ts`'s plain-ninth case loses its
  `bV7` line. No RED (a deletion, CLAUDE.md): the proof is the pins that moved and the sweep rerun, and one hand-run
  mutant, the row and its moves put back, which fails the 12:68 setlist case and Kryndara's sweep case. A walk
  through `I`, `ii7`, `IV` or `II7` draws from one target fewer, so the songs moved well past the chords `bV7` was
  in. The pins that moved, old → new:
  - `songForm.test.ts`: world 12:68's four songs' labels (song 0's chorus `III7 IV bV7 vi7` → `I bVII I bVII`, its
    verseOutro gone; song 2's chorusOutro and song 3's gone; each label in the case). The spell fixture's world
    -89:171 → -23:69: the strike joined -89:171's chorus to its verse direct, so it laid no chorusOutro. A grid search
    (scratchpad) found no world within radius 100 laying the old pattern exactly; -23:69 lays it section for section
    and differs only in song 1, which opens on a verse with company C out where -89:171's intro had the freelancers.
    Every spell, run and entrance number re-read: the intro 100–123 → 100–119, the chorus 124–159 → 120–149 with the
    freelancers to 146 → 138, the chorusOutro 160–163 → 150–153, the verse 164–199 → 154–173 with company A from 175
    → 162, the verseOutro 200–203 → 174–177, the last chorus 204–239 → 178–207, the outro 240–251 → 208–217, the gap
    252 → 218, song 1 254 → 220 (company C). The "none to come" entrance case reads `f1` after the outro, as `c1` now
    has song 1's verse.
  - `robotSystems.test.ts`: the same world in the spells describe and the prove-it run (100 to 266 → 100 to 232),
    every number as above; the cases that read song 1's freelancers read company C (its entrance on 220, its landing
    in the run, the gap case), and the stale-entrance case reads `f2`.
  - `workLoop.integration.test.ts`: the world (2, 0) → (−1, −7). The strike joined (2, 0)'s verse to its last
    chorus direct (six sections); (−1, −7) is the nearest world meeting all four "by the form" cases at 60 and 200
    BPM (the same search).
  - `chordSweep.test.ts`: Kryndara's opener eight sections → seven (its verseOutro gone).
  - `hudLines.test.ts`: the widest song line, world 1:1's song 1 `chorusOutro 6/10` → its song 3 `chorusOutro 5/10`
    (song 1 has nine sections now; still 53 columns); world 0:0's opener `intro 1/7` → `1/8` (a verseOutro).
  - `AudioEngine.test.ts`: the comment naming the spells world.

  Docs: the sheet's roles and quality tables, the strike in its roles paragraph, its band shares, its sweep excerpt
  and its spelling rows (`II7` in B in place of `bV7` in G; `V7` in Gb and `III7` in F were Task 30's rows, from
  before the back slots, now `voiceChord`'s); the spec's §1.4 table and a strike note, §1.9's table, §1.12's
  excerpt, its Status and §8; `HARMONY_SYSTEM.md` (the quality table, the spelling examples, the worked rows, the
  back-slot and passing-tone numbers, the chord-line example); `SONG_SYSTEM.md` (the roles' count, the band and
  connector numbers, the chord-line and sweep examples, the dial's numbers); roadmap 102's Open entry. On the struck
  table every pair of the twelve keys still shares a chord (132 of 132 ordered pairs, scratchpad), so §8.3's
  finding stands. Not changed: `constants/index.ts` (no number struck yet), plan.md.

  **Closed (2026-12-11), on his word:** "i think i'm happy with the sound for now and we can call 40 done", after
  PRs #690 to #692 merged. Two strikes in all, the bridge notes (Tasks 38e and 39b) and `bV7` (above); no constant
  struck, so `constants/index.ts` stands as built. The spec's §7.3 matches it, once its roles row read fourteen (it
  still said fifteen). Proof: a read of §7.3 against `constants/index.ts`, row by row.

- [x] **Task 40a: `debugParams.ts`, `songForm.ts`, `spawnSystem.ts`, `lifecycleSim.ts`, a new `songListing.ts` — the
  pin's band, song and section; the songs in the console**

  Gate R4's tool, built during his read.

  **Why (Crawford, 2026-12-10):** "can i set the band value somehow? and can we just console log the chord
  progressions right away so i don't need to wait to see things? how about a way to change songs or measures, just
  using pins in the url?" Asked (AskUserQuestion): a section to open on, not a bar (`section:N`, numbered as the
  `?debug` song line numbers them); the listing printed only under `?debug`; built on this branch now, as the read's
  tool.

  **Description:** three more parts of the dev server's `?pin=`, and every song of a world printed to the console when
  it starts.
  - **`band:<low|mid|high>`:** every section of every song is laid in that band: its walk's distance, its colours, its
    key steps and its breath odds, as `songFrom` lays a band, and the joins and connectors read it as any other. Its
    dial is still read off the song map and carried (`SongSection.dial`), so the listing shows where the dial put it.
    The setlist, the shapes, the maps, the groups and the fullness do not move.
  - **`song:<n>`:** the world opens on song `n` (0 is the opener), past the setlist round as the step goes. The start
    (`generateSongStart`) lays it, so the robots its section has out start `Active`, and `Locale.song` holds `n`; the
    song after it is `n + 1`.
  - **`section:<n>`:** the world opens on section `n` of that song, counted from 1 as the song line counts them
    (`chorus 3/7`), connectors and the ending chorus included. It goes over the pinned type the world would open on.
    Past the song's last section, the world opens as it would without it.
  - **The parse** (`parsePinParam`) keeps each value as typed (`SongPin.band`, `.song`, `.section`), as it keeps an
    ending; a second part of the same name is dropped. None of the three is a part the world opens on, so a pin of
    these alone has no `opensOn` (`SongPin.opensOn` becomes optional) and is not null.
  - **The form** (`songForm.ts`) reads them: a band that is none of the three, a song that is not a whole number, and
    a section that is not a whole number from 1 are ignored, and `pinFaults` names each. Handed the world
    (`pinFaults(pin, { worldKey, bands })`), it also names a section past the song's end (`pin: song 2 has 7
    sections; "section:9" is ignored`). Where the world opens is one exported function, `openingPlace(env)`, which
    `openSong` lays and the listing names.
  - **The listing** (`songListing(worldKey, env)`, pure): a header with the world, the tempo, the hold and where it
    opens; then every song from the opener to the end of the setlist (or to the song it opens on, if later), a line a
    song (its number, shape and ending) and a line a section (its number, type, dial and band, colours, label, passes,
    bars at the tempo, chord names, and its marks: connector kind, ending, doubled, variant, fallback). Read from
    `songOf` under the pin and the theme's bands. `spawnInitialRoster` prints it with one `console.log` beside the pin's
    warnings, on the dev server under `?debug` only.
  - **`songStartState`** takes the song's number (`generateSongStart` hands it back), so spawn and the song sim
    (`buildSongSimRoster`) write the song the start opened on.

  **Proof:** Run. RED first: the parse cases, `songOf` under a band, `openSong` and `openingPlace` under a song and a
  section, the new faults, the start's song number, the listing's lines, and spawn's one log under `?debug`.

  **Acceptance criteria:**
  - [x] `parsePinParam('band:low,song:2,section:3')` reads the three as typed, with no `opensOn`; beside a type, the
        type is `opensOn`; empty sides and repeats dropped.
  - [x] Under `band:<b>`, every section of every song of a world has band `b`, its dial as unpinned, its colours
        `b`'s (one at low, two at high), and its shape and section types the unpinned song's.
  - [x] `openSong` under `song:n` lays song `n`'s first section; under `section:k` its `k`th; under both with a pinned
        type, the section asked for; a section past the end opens as without it.
  - [x] `pinFaults` names a band, a song and a section it cannot read, and, handed the world, a section past the end;
        a pin of a known band, song and section warns nothing.
  - [x] `spawnInitialRoster` under `song:2,section:3` writes `Locale.song` at song 2, section index 2, and the robots
        out on it `Active`; with `?debug` it logs the listing once, and without it logs nothing.
  - [x] Mutants killed: the band not handed to `songFrom`; `openSong` reading section `n` not `n - 1`; spawn writing
        song 0; the listing not printed under `?debug`.

  **Verification:** the focused files; the song files; the full suite alone; types; lint. A look on the dev server:
  Kryndara with `?debug&pin=song:2,section:3,band:low` opens there and prints its songs.

  **Dependencies:** none.

  **Files:** `src/utils/debugParams.ts`, `src/types/song.ts`, `src/engine/songForm.ts`, `src/systems/spawnSystem.ts`,
  `src/systems/lifecycleSim.ts`, `src/systems/songListing.ts` (new), their tests; `docs/SONG_SYSTEM.md` (the pin),
  `docs/reference/CHORD_GRAMMAR_SHEET.md` (how to pin one). CLAUDE.md's SONG_SYSTEM line names the pin's parts: its
  change is his word.

  **Estimated scope:** S to M

  **As built:** on `feature/chord-dial`, one commit after the plan's entry (a058c8e0), the code, its tests and the two
  docs together. As described; the choices the description left open:
  - **The parse** keeps the three values as written in `SongPin.band`, `.song` and `.section` (strings, as `ending`),
    and the form reads them: a band by value (`low`, `mid`, `high`, exact, as an ending is), a song or a section as
    digits alone (`/^\d+$/`), so `-1`, `1.5`, `2a` and the empty string are none; a section of 0 is none.
  - **`openingPlace(env)`** is exported from `songForm.ts`; `openSong` lays what it names. A song with no section opens
    on that song's first pinned part where it has one (the opener's rule, read in song `n`), else its first section.
    The song's sections are read under the pin, so a band pin's section count is the one counted.
  - **`pinFaults(pin, world?)`:** the world is `Pick<SongEnv, 'worldKey' | 'bands'>`; `spawnInitialRoster` hands it the
    env it lays the start in.
  - **`songStartState(section, ids, songIndex = 0)`:** the default keeps the tests' calls for an unpinned start;
    `generateSongStart` hands back `songIndex`, and spawn and `buildSongSimRoster` pass it.
  - **The listing** lives in `src/systems/songListing.ts`, beside the sweep: one `console.log` of one block of lines,
    so the console shows it whole and it copies as one (the lint's `no-console` allows `log`, not `groupCollapsed`). A
    section line: `  3. verse in B · iii7 IV V I · mid 42 · 2 colours · x3 · 24 bars · D#m7 E F# B`, then its marks
    (`needed`, `breath`, `lifted`, `borrowed`, `pinned`, `end thin`, `end fade`, `doubled`, `as the chorus`, `as the
    section before`, `fallback`, `unended`). Its bars are at the tempo the world started at, and it is printed once:
    a theme or tempo change after it is not reprinted.
  - **Not built:** a mark on the `?debug` song line for a pinned band, song or section (the line still marks a pinned
    progression, ending and double).

  Mutants: 21, each killed (scratchpad `mutate40a.mjs`). One survived the first run: the section-past-the-end fault
  reading the song's sections without the pin's band, as the case's section (40) was past the end in every band. The
  case now reads Kryndara's song 1, which has 9 sections from the dial and 7 in the low band, at section 8; the mutant
  is killed. One test of mine failed first on my own matcher (`toContain` with `expect.stringMatching`, which compares
  by `===`), fixed in the test.

  Proved: `npm run build:types` clean (app and sketch); `npm run lint` 0 errors, the 4 known warnings; the seven
  focused files (with `songForm.pinMemo` and `hudLines`), 590 passed and 1 skipped; `npm test`, run alone: 3,079
  suites, 16,310 tests (Task 40's 16,286 and the 24 new), 16,309 passed, 1 skipped, 0 failed, the JSON report's
  `success` true; the process exits 1 with nothing printed, as the runs since Task 36 (backlog 66). Task 40's two
  full-run timeouts passed this run. The look, headless Chrome on the dev server, Kryndara (`12:68`, 89 BPM):
  `?debug&pin=song:2,section:3,band:low` printed one listing headed `opens on song 2, section 3`, every section `low`,
  no warning, and after Power on the song line read `song 2 · verse 3/8`; `?debug&pin=song:2,section:40,band:loud`
  warned `pin: "loud" is not a band (low, mid or high); "band:loud" is ignored` and `pin: song 2 has 8 sections;
  "section:40" is ignored` and opened on `song 2 · intro 1/8`; `?pin=song:1` without `?debug` printed nothing.

- [x] **Task 40b: `sectionGroups.ts`, `songForm.ts` — no join inside a song fades to nothing: the group before plays
  on**

  From Gate R4's listen.

  **Why (Crawford, 2026-12-10):** "i don't like breaks between sections in a song, it sounds like a mistake". Asked
  what he hears: "sometimes a section fades out to nothing, that should only happen on outros". Asked how a join should
  keep someone (the old group plays on, the new group comes early, the intro only): "just don't have a total fade out
  until the outro". The ending chorus kept as it is (asked: "Keep the ending chorus").

  **Found** (scratchpad `joins.ts`: the song sim of the 121 grid worlds at 60, 90 and 120 BPM, every join inside a
  song): about one join in ten has nobody out on both sides of its bar line, 338 of 3,313 at 90 BPM. Every robot out on
  the leaving section's last bar goes home under its station fade, and the arriving section's group starts on the bar
  line, so the section fades to nothing and the next starts cold. Two-thirds follow the intro, whose own group
  (`elsewhere`) hands over to the verse's or the chorus's: intro → verse intro 112 of 158, intro → verse 79 of 120,
  intro → chorus 30 of 90. The rest: verse outro → chorus 34 of 323, verse → chorus 31 of 356, chorus outro → verse 19
  of 225, and a few more. Kryndara: 2 of 25, songs 1 and 2, intro → verse intro.

  **Description:** a section with a group of its own (not a borrower, not the ending chorus) that is not its song's
  first reads the groups out on the last bar of **the section it follows**: the one before it, passing over a
  borrower of the next (a verse intro or a chorus intro, which has out this section's own first bar). Where none of
  the groups it lays out on its first bar is among them, the first of them that is one of its groups behind **plays
  on**: it is wanted on the section's first bars for `SPELL_MIN_SECONDS` in bars, besides the bars its join rating
  wants it on, so its one spell starts on the first bar and runs at least that long. Then it is squared to the last bar
  as any spell, never dropped, never fading in, and goes home partway as a group behind does. Its order, weight, join
  rating and `own` roll are its place's in the type's roll, as before.
  - So the borrower between them has it out too, and every join inside a song keeps a group playing over its bar
    line. Only the song's last section (its outro, or the ending chorus) goes home to nothing.
  - The borrowers, the ending chorus and the break are unchanged: a borrower has out its neighbour's groups on the bar
    beside it, so it carries already.
  - `GroupsInput` gains `held`: the groups out on the last bar of the section it follows, none for a song's first
    section. `layFresh` lays the section it follows beside it, at the tempo and the roster now, as a borrower lays its
    neighbour (`layOut`, remembered), and hands in its last bar's groups (`groupsOutOn`).

  **Proof:** Run. RED first: `layGroups` with `held`, and a world's joins through `stepSong`.

  **Acceptance criteria:**
  - [x] `layGroups` with `held` of which no group is out on the section's first bar: the first held group that is a
        group behind is out from the first bar, for at least `SPELL_MIN_SECONDS` in bars (the whole section where that
        is shorter, or where it would end within the edge of the last bar), with no `fadeBars`; one its rating wants
        later stays out from the first bar to its wanted end.
  - [x] `layGroups` with `held` of which a group is out on the first bar anyway, and with no `held`, lays what it laid
        before.
  - [x] Every join inside every song of a world (Kryndara's included) keeps a robot out over its bar line, read through
        `stepSong`; and the song sim of the 121 grid worlds at 60, 90 and 120 BPM has none empty (scratchpad).
  - [x] Docking: a robot of the group that plays on is not recalled at the join (its run runs through it), and lands
        `Docked` on the bar line after its spell.
  - [x] Mutants killed: playing on at every join, not only an empty one; the spell not starting on the first bar; the
        least spell not added; the section followed read as the borrower of the next; the group that plays on fading
        in.

  **Verification:** the focused files; the song files; the full suite alone; types; lint. A listen-free look on the
  dev server: Kryndara with `?pin=song:1`, the output level across the intro → verse intro join (scratchpad
  `probe-level.mjs`) no longer sinks to nothing.

  **Dependencies:** none.

  **Files:** `src/engine/sectionGroups.ts`, `src/engine/songForm.ts`, their tests, and the song files whose pinned
  spells move; `docs/SONG_SYSTEM.md` (the spells, the step), `docs/ROBOT_LIFECYCLE.md` (a robot out in two sections in
  a row).

  **Estimated scope:** S

  **As built:** on `feature/chord-dial`, one commit after the plan's entry (0720e8ab), the code, its tests and the two
  docs together. As described; the choices the description left open:
  - **Read by robot, not by group.** Nothing plays on where any robot of the held groups is in a group out on the
    first bar; the group that plays on is the group behind sharing a robot with the first held group that shares one.
    With the roster unchanged the lists are the same either way; a company edit between the two sections cannot make
    a list match fail.
  - **`layGroups`** lays each group behind's spell as before (`spellFor`), then, where one plays on (`playingOn`), lays
    that one again with its first least bars wanted too. Its order, weight, join and `own` roll are unchanged, and it
    never fades in, as it starts on the first bar.
  - **`heldBefore`** (`songForm.ts`) lays the section followed with `layOut`, remembered, on the bars before this one
    at the tempo now; a song's first section hands `[]`. The memo key is unchanged: `held` reads nothing the key does
    not.
  - **Tests.** `sectionGroups.test.ts`: a new describe, six cases. `songForm.test.ts`: the Task 12 walk's `layGroups`
    case hands `held` from the walk's section followed and counts the sections where a group played on (over 50); a
    new case, every join inside a song of the walk keeps a robot out, the leaving front's run going over it; the
    oracle `expectedSection` hands `held` too. `sectionGroups.worlds.test.ts`: the join-rating row allows a group
    playing on over its first `SPELL_MIN_SECONDS`, and counts them. `lifecycleSim.test.ts`: the grid row "every bar of
    a section has a group out" also checks every join inside a song in the docking frames, folded into that row's loop
    so no sim runs twice (a case of its own first, which added 8.7 s of sims to the full run).
  - **No pinned spell moved:** the spell fixture world -23:69's joins carried already, and no other case pins a group
    that now plays on.

  Mutants: 10 (scratchpad `mutate40b.mjs`), 9 killed. One survived, equivalent: passing over every borrower, not only
  a borrower of the next. A `verseOutro` or `chorusOutro` has out on its last bar the groups the section before it has
  out on its last bar (`borrowGroups`), so the held groups are the same.

  Proved: `npm run build:types` clean; `npm run lint` 0 errors, the 4 known warnings; `npm test`, run alone: the first
  run, with the grid case of its own, 16,319 tests, 1 failed, `songForm.test.ts`'s "never has two songs of a setlist
  alike, over 5,000 keys" timed out at 30.2 s on its 30 s (13.3 s alone; `songOf` lays no groups). The case then
  folded in, the second run: 3,080 suites, 16,317 tests (Task 40a's 16,310 and the 7 new), 16,316 passed, 1 skipped, 0
  failed, the JSON report's `success` true; the process exits 1 with nothing printed (backlog 66). The sweep
  (scratchpad `joins.ts`), the 121 grid worlds at 60, 90 and 120 BPM: none of 3,313 joins empty at each tempo (338 at
  90 BPM before); Kryndara none of 25 (2 before). The look, headless Chrome on the dev server, Kryndara with
  `?debug&pin=song:1`, the engine's output taps over 80 s (scratchpad `probe-level.mjs`), the intro → verse intro join
  at 53.3 s: with `held` taken out (the old lay), the intro's last second at -28.5 dB and its quietest 250 ms at -38.4
  dB on the bar line, 19 dB under its median of -19.6; with Task 40b, its last second at -18.7 dB and its quietest at
  -27.1 dB 1.35 s before the bar line, 7 dB under its median of -19.9, the intro's robots `Active` into the verse
  intro.

---

## Phase 7: After all four slices are on `main`

### Gate L: the listen (stop)
- [x] With all four slices on `main`: the three preset worlds (Kryndara 12, 68; Vessport Null −84, 131; Halcyon Drift
      143, −57) for twenty minutes each with whatever they draw, on one phone too. **It passes if** no note clashes
      with its chord, no chord makes no sense after the one before, a chorus is heard to return as itself, a key
      change reads as an event and not a lurch, and a connector reads as a join and not a stall (spec §5.4; its
      bridge note struck with the column, Task 38e). By ear with it: the bands, the kept-key odds, the breath odds,
      the intro and outro odds. What he moves is a strike on a docs-and-constants branch, named in Results.
      (Passed on his word, 2026-12-11, on his desktop and his phone; nothing moved.)
- [x] His words recorded in Results, "Gate L".

- [x] **Task 41: the archive**

  **Description:** Roadmap 102 archived by the conventions (`docs/todo/roadmap.md` to its archive, a stub left),
  backlog 7 archived with it (no stub), roadmap 101's Open list closed (the batches, the 28 aim, Task 34, its Q3 and
  Q4 moot, each with a line saying what took them), plan.md's Stage 5 marked shipped with the stages after moved up,
  the spec's and this plan's Status lines final, the memory's note.

  **Proof:** Read.

  **Acceptance criteria:**
  - [x] Every link from the moved entries resolves; the backlog's counter is untouched (next free 103).

  **Verification:** manual review of links; `npm run lint` clean (docs only).

  **Dependencies:** Gate L.

  **Files:** `docs/todo/roadmap.md`, `docs/todo/archive/*`, `docs/todo/backlog.md`, `docs/todo/plan.md`,
  `docs/specs/CHORD_GRAMMAR.md`, `docs/tasks/CHORD_GRAMMAR.md`

  **Estimated scope:** XS (docs only)

  **As built (2026-12-11):** roadmap 102 moved whole to the roadmap archive, after 101, its links rebased; its live
  stub keeps the heading and an Open list of what was left as it is (a theme changed during a pause, the songs over 7
  minutes, a pinned intro's one colour in the mid band). Backlog 7 moved whole to the backlog archive, before 8, with
  no stub and a closing line from the intent's Out of scope; its 20 inbound links repointed (eight in the ideas and
  intents, the rest in the todo files and archives). Roadmap 101's archived entry gains a closing line for each item
  its stub handed over (the batches and the 28 aim moot; Task 34 moot; Q4 the voicing recipe; Q3 standing on its
  default; backlog 7 closed), and its live stub's Open list loses them for one line pointing there. Roadmap 58's open
  question and plan.md's line for it say backlog 7 closed with no Mood built; whether 58's question closes too is
  Crawford's. **One reading of the description:** plan.md's Stage 5 section is deleted and the shipped line added to
  its head; the stages after keep their numbers, as plan.md's own rule kept Stages 1 to 4's ("moved up" read as up
  the page, not renumbered). Past the Files: the idea doc's status says shipped. Proof: a link check over the 26
  files that hold or point at the moved entries (a scratchpad script: file and heading anchor): 1,387 links and 44
  broken before, 1,391 and the same 44 after, every one older than this task (archived specs, the removed writing
  sheet, roadmap 91's two CSV paths, the never-saved world-clock idea, and one slug the script reads wrong).

### Checkpoint: Complete
- [x] All four slices merged; Gate L passed; `npm run build:types`, `npm run lint`, `npm test`, `npm run build` clean
      on `main`. (2026-12-11, on `docs/archive-102`, whose code is `main`'s at beb3dc7d: types clean; lint 0 errors,
      the 4 known warnings; 16,317 passed, 1 skipped, 0 failed, exit 0; the build clean.)
- [x] Every automated acceptance criterion met; every docs name spot-checked; every browser look done or flagged.
      (Each task's criteria ticked with it; Task 38's looks in Results "Gate R4", the ear at Gate L.)
- [x] Roadmap 102 and backlog 7 archived; roadmap 101's Open list closed.

## Results

Filled in as the gates are passed: "Gate R1", "Gate R2", "Gate R2 decisions", "Gate R3", "Gate R3 decisions", "Gate
R4", "Gate R4 decisions", "Gate L", and the cost pairs from Tasks 20, 29 and 38.

### Gate R1

`npm run sketch:chords` on `feature/chord-sweep` (Task 3), 2026-12-07: today's twelve progressions over the three
presets and the first hundred grid worlds, the rows "as written".

103 worlds, 458 songs; 0 checks failed.

| Type | Songs | Labels | Most shared | Its share | Over 5 % |
|---|---|---|---|---|---|
| intro | 341 | 1 | open | 100.0 % | yes |
| verseIntro | 117 | 1 | pre-verse | 100.0 % | yes |
| verse | 458 | 2 | home-walk | 51.3 % | yes |
| verseOutro | 119 | 1 | pre-chorus | 100.0 % | yes |
| chorusIntro | 119 | 2 | pre-chorus | 52.9 % | yes |
| chorus | 458 | 2 | flat-side | 50.0 % | yes |
| chorusOutro | 117 | 1 | settle | 100.0 % | yes |
| bridge | 119 | 2 | far-side | 51.3 % | yes |
| outro | 355 | 1 | close | 100.0 % | yes |

Every type is over spec §5.5's 5 % line, as it must be on twelve progressions (one or two a type): the baseline the
walk slice's labels are read against.

### Gate R2

Task 20's three runs on `feature/chord-walk` at ca3f0d4e (Task 19), 2026-12-07.

**The sweep.** `npm run sketch:chords`: the three presets and the first hundred grid worlds, Classic's bands, 100 BPM
(a hold of 2), every section at `BAND_UNTIL_DIAL` (`high`), on the stepping stone's rows. The whole of it is
`scripts/sketch/out/chord-sweep.md`, his to read.

103 worlds, 458 songs; 0 checks failed.
Connectors: 814, 1.78 a song: needed 706, breath 108, lifted 0, borrowed 0, pinned 0.
Key changes: 198, 0.43 a song; worlds with no key change: 15 of 103.
Fallbacks: 0; unended outros: 0.

| Type | Songs | Labels | Most shared | Its share | Over 5 % |
|---|---|---|---|---|---|
| intro | 341 | 339 | intro in Ab · bVI bVII bVI V | 0.6 % | no |
| verseIntro | 123 | 113 | verseIntro A→B · V I | 1.6 % | no |
| verse | 458 | 457 | verse in Gb · IV Isus V vi7 | 0.4 % | no |
| verseOutro | 236 | 229 | verseOutro Bb→Db · I bVII | 0.8 % | no |
| chorusIntro | 81 | 77 | chorusIntro in Ab · I IV | 3.7 % | no |
| chorus | 458 | 455 | chorus in Ab · bVI bVII bVI V | 0.4 % | no |
| chorusOutro | 267 | 252 | chorusOutro in B · IV I | 1.1 % | no |
| bridge | 119 | 115 | bridge in Bb · bIII IV bVII bVI | 1.7 % | no |
| outro | 356 | 352 | outro in Ab · bVI bVII bVI IV | 0.8 % | no |

| Type | Picks | Roles, most picked first | Most picked | Its share | Over 40 % |
|---|---|---|---|---|---|
| intro | 1822 | I 16.2 %, IV 16.2 %, V 14.8 %, vi7 11.1 %, bVII 10.2 %, Isus 8.7 %, ii7 8.2 %, V7 6.5 %, bVI 6.3 %, II7 1.7 % | I | 16.2 % | no |
| verseIntro | 246 | I 24.4 %, IV 19.1 %, V 15.0 %, bVII 8.1 %, vi7 7.7 %, Isus 6.9 %, ii7 6.5 %, VI 4.1 %, V7 2.8 %, bVI 2.0 %, iii7 1.6 %, bIII 1.2 %, II7 0.4 % | I | 24.4 % | no |
| verse | 2759 | I 18.9 %, IV 15.8 %, vi7 14.7 %, ii7 13.2 %, V 12.1 %, Isus 7.9 %, V7 7.5 %, iii7 7.5 %, VI 2.4 % | I | 18.9 % | no |
| verseOutro | 505 | IV 20.4 %, I 17.2 %, V 14.7 %, vi7 10.5 %, ii7 10.1 %, bVII 9.9 %, Isus 4.0 %, iii7 4.0 %, VI 3.0 %, V7 2.4 %, bIII 1.4 %, bVI 1.4 %, II7 1.2 % | IV | 20.4 % | no |
| chorusIntro | 163 | IV 21.5 %, I 16.6 %, V 12.9 %, vi7 12.3 %, bVII 6.7 %, V7 6.1 %, ii7 5.5 %, Isus 4.3 %, bVI 3.7 %, VI 3.1 %, iii7 3.1 %, bIII 2.5 %, II7 1.8 % | IV | 21.5 % | no |
| chorus | 2726 | IV 17.1 %, V 15.0 %, I 14.7 %, vi7 10.7 %, bVII 9.9 %, Isus 8.4 %, ii7 8.3 %, bVI 7.2 %, V7 6.7 %, II7 2.1 % | IV | 17.1 % | no |
| chorusOutro | 578 | I 23.5 %, IV 19.0 %, V 11.9 %, bVII 9.7 %, ii7 7.4 %, vi7 7.4 %, bIII 4.7 %, Isus 4.5 %, bVI 3.6 %, V7 3.5 %, iii7 2.1 %, VI 1.9 %, II7 0.7 % | I | 23.5 % | no |
| bridge | 476 | IV 14.1 %, I 12.8 %, bVII 11.3 %, V 10.7 %, ii7 10.3 %, vi7 9.2 %, bVI 7.8 %, bIII 6.3 %, V7 5.5 %, Isus 4.8 %, iii7 4.2 %, VI 1.7 %, II7 1.3 % | IV | 14.1 % | no |
| outro | 1932 | I 20.4 %, IV 17.5 %, vi7 13.6 %, V 11.6 %, Isus 10.1 %, ii7 7.8 %, V7 5.9 %, bVII 5.4 %, bVI 4.5 %, iii7 1.3 %, II7 1.2 %, VI 0.6 % | I | 20.4 % | no |

| Shape | Songs | Bars at 100 BPM (least, median, most) |
|---|---|---|
| opener | 103 | 90, 136, 182 |
| two-verses | 119 | 120, 172, 264 |
| bridge | 119 | 112, 162, 264 |
| back-to-verse | 117 | 74, 112, 176 |

Against Gate R1: every type was over the 5 % line on twelve progressions, and now none is. The most shared label of
any type is a chorusIntro at 3.7 %. No role is more than 24.4 % of its type's picks, against the 40 % line. Read off
the tables, not judged: `I` is never the verse's or the chorus's most-picked role by much (18.9 % and third at 14.7 %),
and the walk lays a connector at 1.78 joins a song, 87 % of them needed.

**The song run.** `npm run sketch:songs` (`songRun.harness.ts`), the 121 grid worlds, the opener and one setlist
each. The lengths (count: shortest, median, longest) beside the catalogue's Gate A run
([THE_CATALOGUE.md's Results](THE_CATALOGUE.md), the same harness and worlds on the deal's progressions):

| BPM | opener, catalogue → now | two-verses | bridge | back-to-verse | Over 7 min, catalogue → now |
|---|---|---|---|---|---|
| 40, 80, 160 | 4:24, 5:00, 5:48 → 4:30, 6:36, 9:06 | 5:48, 7:24, 9:12 → 6:00, 8:24, 13:12 | 5:36, 6:54, 8:36 → 5:36, 8:00, 13:12 | 4:12, 5:24, 7:00 → 3:42, 5:36, 8:48 | 130 → 298 of 540 (24.1 → 55.2 %) |
| 48 | 3:40, 4:10, 4:50 → 3:45, 5:30, 7:35 | 4:50, 6:10, 7:40 → 5:00, 7:00, 11:00 | 4:40, 5:45, 7:10 → 4:40, 6:40, 11:00 | 3:30, 4:30, 5:50 → 3:05, 4:40, 7:20 | 21 → 131 |
| 60, 120 | 2:56, 3:20, 3:52 → 3:00, 4:24, 6:04 | 3:52, 4:56, 6:08 → 4:00, 5:36, 8:48 | 3:44, 4:36, 5:44 → 3:44, 5:20, 8:48 | 2:48, 3:36, 4:40 → 2:28, 3:44, 5:52 | 0 → 18 |
| 71 | 2:29, 2:49, 3:16 → 2:32, 3:43, 5:08 | 3:16, 4:10, 5:11 → 3:23, 4:44, 7:26 | 3:09, 3:53, 4:51 → 3:09, 4:30, 7:26 | 2:22, 3:03, 3:57 → 2:05, 3:09, 4:57 | 0 → 5 |
| 72 | | | | | 0 → 4 |
| 79, 159 | 2:14, 2:32, 2:56 → 2:17, 3:21, 4:36 | 2:56, 3:45, 4:39 → 3:02, 4:15, 6:41 | 2:50, 3:30, 4:21 → 2:50, 4:03, 6:41 | 2:08, 2:44, 3:33 → 1:52, 2:50, 4:27 | 0 → 0 |
| 200 | 3:31, 4:00, 4:38 → 3:36, 5:17, 7:17 | 4:38, 5:55, 7:22 → 4:48, 6:43, 10:34 | 4:29, 5:31, 6:53 → 4:29, 6:24, 10:34 | 3:22, 4:19, 5:36 → 2:58, 4:29, 7:02 | 6 → 108 |
| 20, 25 | | | | | 540 → 540; 534 → 533 |

(The 79 and 159 rows are 79's; 159's differ by a second or two. 72's lengths are 71's less a few seconds.) The share
of songs from 2 to 7 minutes at 40, 80 and 160 BPM is 44.8 % (the catalogue's 75.9 %); at 60 and 120, 96.7 % (100 %);
at 200, 80.0 % (98.9 %). The shortest songs are no shorter but for `back-to-verse` (it lost its small sections); the
medians and the longest grew, because a verse or chorus is now 4 to 8 chords and a song lays 1.78 connectors.

**The song run's criteria, met or missed:**
- **The always-on lines: met.** At 60 and 120 BPM over the grid, every bar of a section has somebody out, nobody is
  out in a gap, and every connector's bars have its neighbour's players (Task 18's cases, in the suite). Late members
  0 of 517, 1,987 and 1,767 member exits at 20, 110 and 200 BPM, 0 turn-backs; no first bar after a break thin or
  empty at any tempo (0 of 540 each).
- **The opener's chorus inside 70 s at every seeded tempo: missed** (the catalogue: met, longest 58 s at 25 BPM).
  Longest now: 173 s at 25 BPM, 108 s at 40, 80 and 160, 90 s at 48, 72 s at 60 and 120, 61 s at 71, 60 s at 72,
  55 s at 79, 54 s at 159. The longest is 18 chords at every tempo (173 s is 18 chords of 9.6 s at 25 BPM; 108 s is
  18 of 6 s at 40), as many as an intro that plays the chorus (up to eight chords) twice (`PASSES_INTRO`) and a
  connector of two to four before the chorus can make. Read off the shapes, not traced song by song.
- **The plain songs inside SONG_FORM's worked table: missed at every tempo.** The table (`WORKED_CHORDS` in the
  harness) counts SONG_FORM §1.5's drafted progressions, which the walks replaced, so it no longer measures this form.
  Left in the harness unchanged; whether it goes or is rewritten is his.
- **Songs over 7 minutes, put to him here:** the right-hand column above. At the tempos where most worlds sit (60 to
  79, 120 to 159) 0 to 18 of 540; at 40, 80 and 160 BPM, 298 of 540.

**The cost,** in one session, one run at a time, alternating, each twice (scratchpad `cost.ts` under `vite-node`, on
`main`'s c89a565f in a worktree, then on the branch): `songOf` for a world's opener and setlist from a cold memo, each
grid world once after 40 other worlds warm the JIT; and the chord a step reads, over every frame of the song sim at
100 BPM, five passes, the least pass kept.

| | `main` (c89a565f, the deal) | the branch (ca3f0d4e, walks) |
|---|---|---|
| `songOf`, a world's opener and setlist, µs (mean; median; p90; longest) | 33.6; 31.1; 43.9; 75.2, then 35.5; 33.0; 46.5; 91.4 | 827.9; 717.3; 986.7; 7,173.0, then 810.0; 719.8; 908.1; 6,531.3 |
| The chord a step reads, µs a call (`chordRowAt` → `chordAt`) | 0.285, then 0.275 | 0.823, then 0.826 |

`songOf` is about 24 times what it was, under a millisecond at the median, once a world (it is memoised); the chord a
step reads is about 3 times, under a microsecond. No bar: reported.

### Gate R2 decisions

Crawford's, 2026-12-08, on the sweep and the song run above (Task 23):

- **Two roles added, by him:** `bV7` (G♭7 in C, dominant 7, distance 1, all types, next `I` `vi7` `bVI`, not an
  ending), reached from `I`, `ii7`, `IV` and `II7`; and `III7` (E7 in C, dominant 7, distance 3, verse, chorus and
  bridge, next `IV` `ii7` `bVII` `vi7`, an ending), reached from `vi7` and `VI`. Beside them `VI → II7` and
  `Isus → bVII`. Fifteen roles, three to ten targets each. On the stone `bV7` is `II7`'s row moved to its root and
  `III7` his row with a flat nine last, "for now" (`chordWalk.ts`).
- **`WALK_CHORDS`:** verse and chorus 4 to 8 → 4 to 6 (`constants/index.ts`), for the songs over 7 minutes and the
  opener's late chorus.
- **`WORKED_CHORDS` removed** from the song-run harness with the criterion and table it fed (it measured SONG_FORM's
  drafted progressions, which the walks replaced).
- **`pinFaults` names a part that comes round on a move the table lacks** (Claude's finding, his yes): where the type
  may play more than one pass on that many chords, the last role must lead to the first, `pin: verse comes round I →
  I, a move the table lacks`; still played.
- **The flaky `aspectDeal.widened.test.ts` case removed** (4fb3c22e); **Q13** given, CLAUDE.md's Melody Logic
  reworded (e6c3999b); **Q14**, the catalogue's writing sheet removed (92e85643).

**The rerun** on these (`npm run sketch:chords`, `npm run sketch:songs`, 2026-12-08):

- **The sweep:** 103 worlds, 458 songs, 0 checks failed; connectors 849, 1.85 a song (739 needed, 110 breath, none
  lifted, borrowed or pinned); key changes 198, 0.43 a song, 15 worlds with none; no fallback, no unended outro. The
  most shared label of any type a chorusIntro at 2.2 % (3.7 % before); the most-picked role of any type 22.0 %
  (`I` in the verseIntro; 24.4 % before). `bV7` is 3.0 % to 6.0 % of a type's picks, `III7` 0.8 % to 3.0 %. Bars at
  100 BPM (least, median, most): opener 88, 118, 150 (90, 136, 182); two-verses 124, 154, 220 (120, 172, 264); bridge
  112, 146, 202 (112, 162, 264); back-to-verse 74, 98, 144 (74, 112, 176).
- **Songs over 7 minutes** (of 540): 40, 80 and 160 BPM 190 (298 at 4 to 8; the catalogue's 130); 48 BPM 49 (131);
  60 and 120 BPM 2 (18); 71, 72, 79 and 159 BPM 0; 200 BPM 35 (108); 20 and 25 BPM 540 and 514 (540, 533). Songs from
  2 to 7 minutes: 64.8 % at 40, 80 and 160 BPM (44.8 %), 99.6 % at 60 and 120 (96.7 %), 93.5 % at 200 (80.0 %).
- **The opener's chorus inside 70 s at every seeded tempo: still missed**, nearer: the longest 134 s at 25 BPM (173),
  84 s at 40, 80 and 160 (108), 70 s at 48 (90), 56 s at 60 and 120 (72), 47 s at 71 and 72, 43 s at 79, 42 s at 159.
- **The always-on lines** and the catalogue's criteria: met as before (0 late members, 0 turn-backs, no first bar
  after a break thin or empty at any tempo).

### Gate R3

Task 29's runs on `feature/chord-recipe` at 6eca8847 (Task 28), 2026-12-08.

**The sweep.** `npm run sketch:chords`, as at Gate R2 (the three presets and the first hundred grid worlds, Classic's
bands, 100 BPM, a hold of 2, every section at `BAND_UNTIL_DIAL`, `high`), now on `voiceChord`'s chords: two colours
on every chord but the plainer intro's, which has one (`COLOURS_UNTIL_DIAL`). Each row prints its eight reasons, read
off its notes (Task 28). The whole of it is `scripts/sketch/out/chord-sweep.md`, his to read.

103 worlds, 458 songs; 0 checks failed: none of `eight`, `spelling`, `distinct`, `scale`, `tone`, `name`, `move`,
`cycle`, `join`, `key` or `repeat`. No marks.
Connectors: 849, 1.85 a song: needed 739, breath 110, lifted 0, borrowed 0, pinned 0.
Key changes: 198, 0.43 a song; worlds with no key change: 15 of 103.
Fallbacks: 0; unended outros: 0.

The recipe moves a chord's notes, not its role, so every tally is Gate R2's rerun to the digit, the tables below
included (the most shared label of any type a chorusIntro at 2.2 %; the most-picked role of any type `I` in the
verseIntro at 22.0 %; `bV7` 3.0 % to 6.0 % of a type's picks, `III7` 0.8 % to 3.0 %).

| Type | Songs | Labels | Most shared | Its share | Over 5 % |
|---|---|---|---|---|---|
| intro | 341 | 340 | intro in Bb · bV7 bVI V I | 0.6 % | no |
| verseIntro | 123 | 119 | verseIntro in Ab · I vi7 | 1.6 % | no |
| verse | 458 | 454 | verse in Ab · VI III7 vi7 I | 0.4 % | no |
| verseOutro | 244 | 229 | verseOutro F→D · V I | 1.2 % | no |
| chorusIntro | 92 | 90 | chorusIntro in Ab · bV7 vi7 | 2.2 % | no |
| chorus | 458 | 454 | chorus in Ab · II7 V IV vi7 | 0.4 % | no |
| chorusOutro | 276 | 261 | chorusOutro in A · IV I | 1.1 % | no |
| bridge | 119 | 119 | bridge in A · I IV bVII V | 0.8 % | no |
| outro | 356 | 352 | outro in Ab · II7 V IV vi7 | 0.6 % | no |

| Type | Picks | Roles, most picked first | Most picked | Its share | Over 40 % |
|---|---|---|---|---|---|
| intro | 1568 | I 17.2 %, IV 15.6 %, V 12.6 %, vi7 12.0 %, bVII 9.8 %, Isus 6.7 %, ii7 6.5 %, bVI 6.1 %, bV7 5.4 %, V7 5.0 %, II7 1.8 %, III7 1.3 % | I | 17.2 % | no |
| verseIntro | 246 | I 22.0 %, IV 17.5 %, V 13.4 %, vi7 11.4 %, ii7 6.9 %, bVII 6.5 %, Isus 4.1 %, iii7 4.1 %, V7 3.3 %, VI 3.3 %, bV7 3.3 %, II7 1.6 %, III7 1.6 %, bIII 1.2 % | I | 22.0 % | no |
| verse | 2297 | I 18.9 %, vi7 15.2 %, IV 14.9 %, ii7 11.5 %, V 10.2 %, Isus 7.1 %, iii7 6.1 %, V7 5.7 %, bV7 4.7 %, III7 3.0 %, VI 2.7 % | I | 18.9 % | no |
| verseOutro | 506 | IV 18.4 %, I 15.6 %, V 13.6 %, vi7 13.0 %, bVII 9.7 %, ii7 8.5 %, Isus 3.6 %, iii7 3.4 %, V7 3.0 %, bV7 3.0 %, VI 2.8 %, III7 1.8 %, II7 1.6 %, bIII 1.4 %, bVI 0.8 % | IV | 18.4 % | no |
| chorusIntro | 184 | IV 17.4 %, I 16.8 %, vi7 12.0 %, V 9.8 %, bVII 7.6 %, ii7 7.1 %, bV7 6.0 %, Isus 5.4 %, V7 4.3 %, bVI 3.3 %, iii7 2.7 %, III7 2.2 %, VI 2.2 %, bIII 2.2 %, II7 1.1 % | IV | 17.4 % | no |
| chorus | 2283 | I 15.8 %, IV 15.0 %, V 13.1 %, vi7 11.8 %, bVII 9.4 %, bVI 7.6 %, ii7 6.5 %, Isus 6.4 %, bV7 5.7 %, V7 4.6 %, II7 2.1 %, III7 2.0 % | I | 15.8 % | no |
| chorusOutro | 618 | I 21.2 %, IV 18.9 %, V 9.5 %, vi7 9.5 %, ii7 7.3 %, bVII 6.5 %, Isus 4.2 %, iii7 4.2 %, bV7 4.0 %, bVI 4.0 %, VI 3.4 %, bIII 2.6 %, V7 2.3 %, II7 1.5 %, III7 0.8 % | I | 21.2 % | no |
| bridge | 476 | I 15.3 %, IV 12.0 %, bVII 10.3 %, vi7 9.7 %, V 9.0 %, bVI 7.1 %, ii7 6.9 %, bIII 5.7 %, V7 4.4 %, bV7 4.4 %, iii7 4.4 %, Isus 4.2 %, III7 2.9 %, VI 2.7 %, II7 0.8 % | I | 15.3 % | no |
| outro | 1675 | I 20.3 %, vi7 15.5 %, IV 15.5 %, V 10.0 %, Isus 7.5 %, ii7 6.4 %, V7 5.9 %, bV7 5.2 %, bVII 4.8 %, bVI 4.8 %, II7 1.3 %, III7 1.3 %, VI 0.8 %, iii7 0.8 % | I | 20.3 % | no |

| Shape | Songs | Bars at 100 BPM (least, median, most) |
|---|---|---|
| opener | 103 | 88, 118, 150 |
| two-verses | 119 | 124, 154, 220 |
| bridge | 119 | 112, 146, 202 |
| back-to-verse | 117 | 74, 98, 144 |

**The voicings, counted off the printout** (read, not judged): 13,407 chord rows under 63 chord names, and every row's
eight reasons one of seven lines, one a quality at two colours or at the intro's one. No slot reads `off the chord`
or `bridge tone` (the bridge column is Task 35's).

| Slots 0 to 7 | Rows | Roles |
|---|---|---|
| bass · fifth · third · ninth · sixth · root · third · fifth | 6,405 | `I` 2,190, `IV` 1,869, `V` 1,391, `bVII` 725, `VI` 171, `bIII` 59 |
| bass · fifth · third · seventh · eleventh · root · third · fifth | 2,882 | `vi7` 1,587, `ii7` 989, `iii7` 306 |
| bass · fifth · third · seventh · ninth · root · third · fifth | 2,076 | `bV7` 617, `V7` 586, `bVI` 489 (a major 7), `III7` 244, `II7` 140 |
| bass · fifth · fourth · ninth · sixth · root · fourth · fifth | 782 | `Isus` |
| bass · fifth · third · ninth · third again · root · third · fifth | 682 | the intro's `I` 207, `IV` 188, `V` 160, `bVII` 127 |
| bass · fifth · third · seventh · third again · root · third · fifth | 497 | the intro's `vi7` 144, `bVI` 96, `ii7` 78, `bV7` 69, `V7` 61, `II7` 29, `III7` 20 |
| bass · fifth · fourth · ninth · fourth again · root · fourth · fifth | 83 | the intro's `Isus` |

**Not rerun: `npm run sketch:songs`.** A song's length is its chord count, and the chord counts are the walk's, which
the recipe does not touch (the bars above equal Gate R2's rerun).

**The cost,** in one session, one run at a time, alternating, each twice: Task 20's scratchpad `cost.ts` unchanged
under `vite-node`, on `main`'s 0a4392c8 (the walk on the stepping stone, Gate R2's strikes in) in a worktree, then on
the branch. Task 20's own branch column is not the baseline: Gate R2's strikes (verse and chorus 4 to 6 chords) made
every song shorter since, so `main` was measured again beside the recipe.

| | `main` (0a4392c8, the stone) | the branch (6eca8847, the recipe) |
|---|---|---|
| `songOf`, a world's opener and setlist, µs (mean; median; p90; longest) | 741.6; 670.0; 903.6; 6,006.9, then 749.3; 677.1; 911.3; 7,106.9 | 794.4; 703.4; 951.4; 5,478.6, then 807.3; 699.9; 961.7; 6,167.8 |
| The chord a step reads, µs a call (`chordAt`) | 0.861, then 0.865 | 0.901, then 0.855 |

`songOf` is about 7 % more at the mean and 4 % at the median (the recipe voices each chord once, inside the memoised
`songOf`); the longest is one cold world's and moves by a millisecond either way between runs. The chord a step reads
is the same within the runs' spread: `chordAt` reads a built chord and voices nothing. No bar: reported.

**Checkpoint E** (2026-12-08, the branch at 20c047dc, Task 30). `npm run build:types` clean (app and sketch);
`npm run lint` 0 errors, 4 warnings (`react-refresh/only-export-components` in `Scenery.tsx` and `gemShape.tsx`,
files the branch does not touch); `npm test` 388 files, 16,150 tests, 16,149 passed and 1 skipped, exit 0, no
unhandled errors; `npm run build` exit 0 (the bundle's usual over-500 kB chunk note). The sweep rerun: the same as
Task 29's above to the digit (103 worlds, 458 songs, 0 checks failed, no marks; connectors 849, key changes 198), as
it must be, since only docs changed since. Its read, and the review, are Crawford's: the two boxes after the first are
left for him.

### Gate R3 decisions

Crawford's, 2026-12-08, on the items Tasks 24 to 30 left for the gate (Task 31):

- **One strike: `III7` gets its flat nine back.** A sixth quality, `dominant7b9` (`chordRoles.ts`), `III7`'s alone:
  root · fifth · third, the seventh, then the flat ninth as the second colour; phrygian dominant its scale (E F G♯ A
  B C D for E7♭9); `7b9` its name's ending. `III7` in C is `E7b9`, `E B G# D F E G# B` at two colours and `E B G# D
  G# E G# B` at one (the flat ninth is the second colour, so the plainer intro has none).
- **Kept:** the major recipe's 6/9 (`I` in C is `C G E D A C E G`; no role sounds the major seventh but `bVI`); the
  spellings (`bV7` in C `F#7`, `bVI` in Ab `Emaj7`, Task 24's plain-name fill-in); Task 27's chair rule (a chair
  under a lead on a bridge tone counts from the next chord tone in its own direction).
- **The pitch step's mask placed in Task 35** (Task 27's item (3)): a criterion added there.

**Two things the strike brought, built here (Claude's, for his review):**

- **The walk hears `dominant7b9` as `dominant7`** (`heardAs` in `chordWalk.ts`, read by `concrete` and `roleIn`).
  Without it a B7♭9 (`III7` of G) was no longer `II7` of A (B7) to a key move or a join, and Kryndara's second song
  lost its `verseOutro G→A · III7 IV` for `II7 V` (the `songForm.test.ts` pin). At Gate R2 his flat nine was on the
  stone's notes and the walk read `III7` as a dominant 7; this keeps that, so a voicing strike moves no walk and no
  song file's pin moved. The other answer (the flat ninth a different chord to the walk) moves Kryndara's pin and
  the sweep's tallies; his to ask for.
- **A flat ninth keeps its flat over a sharp third.** `III7` in F is `A7b9`, `A E C# G Bb`, and in Bb `D7b9`, `D A
  F# C Eb`: sharps and flats in one row, as these chords are written. The sweep's `spelling` check and the two
  table tests that held one kind of accidental a row now leave the flat ninth's flat out, and only it (an `Ab` in
  `A7b9`'s seventh slot still fails). Task 24's fill-in also reaches three more chords: `III7` in A, B and E is
  `C#7b9` `C# G# F B D`, `D#7b9` `D# A# G C# E` (F𝄪 named G) and `G#7b9` `G# D# C F# A` (B♯ named C).

**The rerun** (`npm run sketch:chords`, 2026-12-08, the branch with Task 31): 103 worlds, 458 songs, 0 checks
failed, no marks; connectors 849, key changes 198, every tally as Gate R3's above to the digit (the walk unmoved).
`III7`'s rows: 244 at two colours, `bass · fifth · third · seventh · flat ninth · root · third · fifth`, and 20 of
the plainer intro's at one; 264 under twelve names, `E7b9` 32, `C7b9` 33, `A7b9` 29, `B7b9` 26, `C#7b9` 22, `Bb7b9`
22, `G#7b9` 21, `G7b9` 19, `D#7b9` 18, `F#7b9` 18, `D7b9` 12, `F7b9` 12. The dominant 7 row of Gate R3's slot table
drops from 2,076 to 1,832 (`III7`'s 244 gone to its own line); the intro's one-colour line holds at 497, `III7`'s
20 among them, since at one colour a 7♭9 reads as a plain seventh chord.

### Gate R4

Task 38's runs and looks on `feature/chord-dial` at a1f70f76 (Task 37), 2026-12-09.

**The sweep.** `npm run sketch:chords`: the three presets and the first hundred grid worlds, Classic's bands, 100 BPM
(a hold of 2), each section at its own dial and band, its chords voiced at its band's colours, voice-led, in their
drawn slot orders, with the leaving rows `chordAt` plays. The whole of it is `scripts/sketch/out/chord-sweep.md`, his
to read. The harness's header comment, which still said the bands were not read and the tempo gave only the lengths,
now says what it reads (Task 37's note).

103 worlds, 458 songs; 0 checks failed: none of the fifteen, the four Task 37 added (`distance`, `colours`, `bridge`,
`ladder`) among them. No marks.
Connectors: 889, 1.94 a song: needed 613, breath 276, lifted 0, borrowed 0, pinned 0.
Key changes: 197, 0.43 a song; worlds with no key change: 15 of 103.
Fallbacks: 0; unended outros: 0.
Sections by band: low 403, mid 1,961, high 936.
Leaving rows: 856 on 836 chords; by move: `V → vi7` 321, `I → ii7` 315, `IV → V` 220.
Chords by slot order: the recipe's 7,101, root and fifth swapped 1,191, the upper slots reordered 4,439, both 772.

| Type | Songs | Labels | Most shared | Its share | Over 5 % |
|---|---|---|---|---|---|
| intro | 341 | 341 | intro in A · I IV ii7 V IV | 0.3 % | no |
| verseIntro | 137 | 118 | verseIntro in A · V I | 2.2 % | no |
| verse | 458 | 457 | verse in Db · Isus V I V | 0.4 % | no |
| verseOutro | 240 | 237 | verseOutro in F · iii7 IV | 2.1 % | no |
| chorusIntro | 91 | 87 | chorusIntro in Ab · I V | 2.2 % | no |
| chorus | 458 | 454 | chorus in B · bV7 vi7 ii7 IV | 0.4 % | no |
| chorusOutro | 292 | 273 | chorusOutro in E · V I | 1.4 % | no |
| bridge | 119 | 115 | bridge in Ab · II7 bV7 I vi7 | 1.7 % | no |
| outro | 356 | 353 | outro in A · V7 vi7 V Isus | 0.6 % | no |

| Type | Picks | Roles, most picked first | Most picked | Its share | Over 40 % |
|---|---|---|---|---|---|
| intro | 1572 | I 20.0 %, IV 16.0 %, vi7 13.9 %, V 11.3 %, bVII 8.4 %, ii7 7.7 %, Isus 7.0 %, V7 6.5 %, bV7 5.9 %, II7 2.1 %, bVI 1.1 %, III7 0.2 % | I | 20.0 % | no |
| verseIntro | 274 | I 21.2 %, IV 19.0 %, V 13.5 %, ii7 12.0 %, vi7 10.9 %, bVII 6.2 %, Isus 4.7 %, iii7 4.7 %, V7 3.3 %, bV7 2.9 %, II7 1.1 %, bIII 0.4 % | I | 21.2 % | no |
| verse | 2297 | I 21.6 %, IV 14.8 %, vi7 14.6 %, ii7 11.2 %, V 11.1 %, Isus 7.8 %, V7 6.6 %, bV7 6.3 %, iii7 5.8 %, III7 0.1 %, VI 0.1 % | I | 21.6 % | no |
| verseOutro | 544 | I 19.9 %, IV 16.4 %, vi7 12.7 %, V 11.4 %, ii7 8.6 %, bVII 8.3 %, iii7 6.6 %, Isus 5.0 %, V7 4.0 %, bV7 2.4 %, II7 2.0 %, VI 1.3 %, bVI 0.7 %, bIII 0.6 %, III7 0.2 % | I | 19.9 % | no |
| chorusIntro | 182 | I 18.7 %, vi7 14.8 %, ii7 13.2 %, IV 11.5 %, V 11.5 %, iii7 7.1 %, bVII 6.0 %, Isus 4.4 %, bV7 3.8 %, II7 2.7 %, V7 2.2 %, bVI 1.6 %, III7 1.1 %, VI 0.5 %, bIII 0.5 % | I | 18.7 % | no |
| chorus | 2287 | I 18.9 %, IV 15.5 %, vi7 13.1 %, V 11.7 %, bVII 8.9 %, ii7 7.5 %, Isus 7.3 %, V7 6.2 %, bV7 6.2 %, II7 2.4 %, bVI 1.6 %, III7 0.6 % | I | 18.9 % | no |
| chorusOutro | 674 | I 19.6 %, IV 19.0 %, vi7 13.4 %, V 11.7 %, ii7 8.9 %, bVII 6.2 %, Isus 5.2 %, V7 5.2 %, iii7 4.0 %, bV7 3.7 %, II7 1.8 %, bVI 0.7 %, bIII 0.4 %, III7 0.1 % | I | 19.6 % | no |
| bridge | 476 | I 16.6 %, vi7 14.1 %, IV 13.7 %, ii7 12.0 %, V 11.1 %, bVII 6.5 %, V7 6.1 %, iii7 5.7 %, Isus 5.3 %, bV7 5.0 %, II7 2.5 %, bVI 1.1 %, VI 0.2 %, bIII 0.2 % | I | 16.6 % | no |
| outro | 1679 | I 23.2 %, vi7 16.6 %, IV 15.4 %, V 9.1 %, Isus 8.6 %, bV7 6.4 %, ii7 6.4 %, V7 6.0 %, bVII 5.0 %, II7 1.4 %, bVI 0.9 %, iii7 0.7 %, III7 0.2 % | I | 23.2 % | no |

| Shape | Songs | Bars at 100 BPM (least, median, most) |
|---|---|---|
| opener | 103 | 92, 116, 152 |
| two-verses | 119 | 118, 156, 212 |
| bridge | 119 | 108, 146, 200 |
| back-to-verse | 117 | 72, 98, 136 |

Against Gate R3 (every section at `high`), read off the tallies, not judged: the breath connectors rose from 110 to
276 (the low and mid bands breathe at 0.4 and 0.25 against high's 0.1) and the needed ones fell from 739 to 613; the
far roles thinned (`III7` 0.1 % to 1.1 % of a type's picks, from 0.8 % to 3.0 %; `VI` 1.3 % at most, from 3.4 %;
`bVI` 1.6 % at most, from 7.6 %), so `I` is now every type's most picked role; key changes held (197, from 198). The
bars moved by a few either way.

**Spec §5.5's lines, read off the tallies:**
- **No label over 5 % of its type's songs: met.** The most shared is 2.2 % (`verseIntro in A · V I`, `chorusIntro in
  Ab · I V`).
- **No role over 40 % of its type's picks: met.** The most is `I` in the outro, 23.2 %.
- **The key kept at more than half the joins that could move it: met.** Counted from the sweep's worlds (a scratchpad
  `kept.ts` over `sweepWorlds`: each song's chorus join from the verse and bridge join from the chorus, once a song,
  by the band its walk reads): 577 joins, 197 moved, 380 kept (65.9 %). One is in the low band, which cannot move a
  key; of the 576 that could, 379 kept (65.8 %, against `KEY_KEPT_ODDS` 2/3): mid 297 of 449, high 82 of 127.
- **Fallbacks listed: none** (0 under Classic; Task 37 swept the twelve other themes' bands with 0 checks failed).

**The back slots, rerun at Task 38a** (the branch with Task 38a, 2026-12-09). Task 38's run found the voice-led
back slots gathering onto one note (505 of 13,503 chords one note in slots 5 to 7, 117 sections with every chord so);
Crawford answered with the back slots kept and picked (Task 38a). `npm run sketch:chords` again: 103 worlds, 458
songs, **0 checks failed of sixteen**, the new `back` among them (no note twice in a chord's slots 5 to 7; a slot
picked, not held over from the chord before, plays the root, fifth or third only where every colour the chord plays
is in its back slots). Every tally line above prints as Task 38's run did, the slot orders' four counts included,
and one is new: "Back slots: 40509; of the 26721 whose note before the chord has, 17490 play it again (65.5 %)." So
of the back slots whose note the chord before held there is one of the new chord's own, about two in three play it
again: the keep's half (`BACK_KEPT_ODDS`, 0.5) and the picks that land on it besides. No chord holds a note twice
there.

A drawn section's chords play round, its first led from its last, and `chordsOf` goes round the cycle until the
first comes back as it went in. Over the grid's 121 worlds, every song of each setlist (a scratchpad `settle.ts`),
**23 of 2,110 drawn sections never settle** (1.1 %): their first chord plays as with no chord before, nothing kept
(`-120:200`'s song 4 verse in A, `Isus ii7 V7 I IV` at two colours, is one). On the same count the held share is
0.654. A settled cycle's first chord is now the one led from its last in the last round, where Task 34 kept the one
it went in with: at one colour two orders can lay the same notes (the third twice), so a first chord could come back
as it went in on an order drawn from an older last; the grid's tests caught seven such chords.

**Passing tones, rerun at Task 38b** (the branch with Task 38b, 2026-12-09). Crawford's slots 5 to 7 "for more color
and passing tones": a chord's back slots pick its colours, then its passing tones (notes of its scale off its
recipe, its quality's taken-out note excepted, at most one a half step from its own notes), then root, fifth and
third. `npm run sketch:chords` again: 103 worlds, 458 songs, **0 checks failed of seventeen**, the new `passing`
among them. Every tally line prints as at Task 38a's run but two. "Back slots: 40509; of the 24866 whose note before
the chord has, 15338 play it again (61.7 %)": it was 26,721 and 17,490 (65.5 %); a passing tone is none of the next
chord's own, so fewer slots can keep. And the new line: "Passing tones: 9134 in 9116 of 13503 chords (67.5 %); by
quality: major 4656, major7 95, minor7 2207, dominant7 1382, dominant7b9 27, sus 767." Two chords in three play a
passing tone, 18 of them two. A chord with nothing kept always plays one (its colours fill at most two slots), so the
4,387 with none each kept a note of the chord before.

**For Gate R4: a passing tone is read off its chord's own scale, by quality, not off the key,** so IV in C passes on
Bb and V on F#. Counted over the sweep's worlds (a scratchpad `outkey.ts`: each chord's own row, in the key it is read
in), 2,742 of the 9,134 passing tones (30.0 %) are outside their key's major scale: IV's flat seventh of the key (722
of its 1,411), vi7's sharp fourth (625 of 1,255), V's sharp fourth (422 of 830), all of iii7's (213: the sharp fourth
118, the flat second 95), and the borrowed chords' (bV7 398 of 771, bVII 304 of 568, bVI 52 of 95, bIII 5 of 6, VI 1
of 5). I, ii7, V7, Isus, II7 and III7 play none outside it. His rule was the chord's colour ("no tones that break the
color like an Eb in a C major chord"), and this keeps it; whether a chord the key owns should pass only on the key's
notes is his. **He answered the same day: "keep passing tones in the key for diatonic chords", drawn on the key's
notes (Task 38c).** Three more of Task 38b's fill-ins are his too: a rub read against the chord's own five at its colours;
the `passing` check's root-fifth-third rule only once every colour is in (else `back` owns the chord); and III7's
flat thirteenth (`Bb` in `D7b9`) kept beside sharps, as its flat ninth is. And one for the suite:
`companySeats.worlds.test.ts`'s ladder sweep runs 2.0 to 2.4 s alone and 4.0 to 5.3 s in a full run, one of Task
38b's two full runs timing it out on the 5 s default; this task does not slow it (Task 38b's "As built").

**Passing tones in the key, rerun at Task 38c** (the branch with Task 38c, 2026-12-09). His "keep passing tones in
the key for diatonic chords", drawn on the key's notes: `npm run sketch:chords` again: 103 worlds, 458 songs, **0
checks failed of seventeen**. Every tally line prints as at Task 38b's run but two. "Back slots: 40509; of the 25550
whose note before the chord has, 15658 play it again (61.3 %)": it was 24,866 and 15,338 (61.7 %); a diatonic chord's
passing tones are the key's, so more of them are the next chord's own (IV's B is V's third). "Passing tones: 9253 in
8960 of 13503 chords (66.4 %); by quality: major 4821, major7 93, minor7 2174, dominant7 1397, dominant7b9 28, sus
740": it was 9,134 in 9,116 (67.5 %). 293 chords play two, where 18 did: V at one colour among them, its F rubbing
on nothing (Task 38c's "As built"); fewer chords play one at all, likely as more slots keep the note before (not
traced). The out-of-key count again (`outkey.ts`): **749 of the 9,253 passing tones (8.1 %) are outside their key's
major scale, every one a borrowed chord's**: bV7 396 of 788 (the key's flat third), bVII 297 of 558 (the flat
third), bVI 50 of 93 (the flat second), bIII 5 of 6 (the flat sixth), VI 1 of 4 (the flat sixth). No diatonic chord
plays one outside it, and neither do II7 and III7, whose own scales' passing tones are the key's (D7's G and B, E7b9's
A and C, in C).

**The cost,** in one session, one run at a time, alternating, each twice: Task 20's scratchpad `cost.ts` unchanged
under `vite-node`, on `feature/chord-recipe`'s bc07792a (the slice's base: Gate R3's strike in, every section at
`high`) in a worktree, then on the branch.

| | `feature/chord-recipe` (bc07792a) | the branch (a1f70f76, the dial) |
|---|---|---|
| `songOf`, a world's opener and setlist, µs (mean; median; p90; longest) | 811.2; 698.0; 999.4; 5,499.2, then 811.8; 724.2; 1,005.1; 5,551.9 | 2,114.6; 1,928.8; 2,541.2; 6,989.8, then 2,110.8; 1,903.3; 2,679.2; 6,132.1 |
| The chord a step reads, µs a call (`chordAt`), Task 20's loop: 121 worlds' frames in one pass | 0.842, then 0.863 | 3.289, then 3.327 |
| The same, one world at a time: each world's frames read once untimed, then the least of five timed passes (scratchpad `cost-step.ts`) | 0.771, then 0.773 | 1.514, then 1.530 |

`songOf` is about 2.6 times the slice's base, 2.1 ms for a world's opener and setlist, once a world and theme (it
is memoised); Task 36a's own A/B put the slot order at +45 % of a song, and Tasks 32 to 35 the rest. The chord a step
reads is about 3.9 times in Task 20's loop, but that loop reads about 600 songs over 121 worlds through the song memo
Task 32 bounded at 256 (`SONG_MEMO_MAX`), so it rebuilds songs as it goes; one world at a time, as the app plays, it
is about 2 times (1.5 µs a call). Where the rest goes was not traced. No bar: reported.

**The cost, rerun at Task 38b,** in one session, one run at a time, alternating, each twice, `cost.ts` unchanged:
Task 38's code (a worktree at 2e3ac3ee, a1f70f76's code) against the branch with Tasks 38a and 38b. This session ran
slower than Task 38's (the same code then: 2,114.6 and 2,110.8 µs a world), so the pair is read against itself.

| | Task 38 (a1f70f76's code) | the branch (Tasks 38a and 38b) |
|---|---|---|
| `songOf`, a world's opener and setlist, µs (mean; median; p90; longest) | 2,657.3; 2,339.5; 3,979.6; 7,433.7, then 2,627.0; 2,377.5; 3,696.1; 8,012.9 | 3,042.5; 2,802.8; 4,339.1; 7,933.8, then 3,046.7; 2,876.8; 4,248.5; 7,921.2 |
| The chord a step reads, µs a call (`chordAt`), Task 20's loop, the least of five passes | 3.455, then 3.442 | 3.954, then 3.884 |

The back slots kept, picked and passing put about 15 % on a world's songs and 13 % on a step in Task 20's loop. No
bar: reported.

**In the browser.** Looked at, not listened to: each on the dev server (`npx vite --port 5199`) or the built app
served (`npx vite preview`), in a headless Chrome with its sound muted, driven by scratchpad scripts on
`scripts/perf/cdp-lib.mjs`'s `withChrome` that click the rocker and the off screen's rows and read the overlay's song
and chord lines each time they change. Kryndara loads under Classic at 89 BPM, a hold of 2 as at the sweep's 100, so
the sweep's page for `12:68` holds its leaving rows too. **Nothing here was heard: the listening is Gate L's**; where a
check says "heard" the notes the engine scheduled were read instead (a wrap on `AudioEngine.scheduleNote`).
- **A world's own songs, through a key change and connectors** (`?seed=kr1nd4ra&x=12&y=68&debug`, 9 minutes): song 0
  whole (eight sections, a needed `chorusIntro`, a breath `chorusOutro`, a needed `verseOutro`), the two-bar break,
  and song 1 to the tenth bar of its chorus: `verseIntro in G`, `verse in G`, `verseOutro G→D · V IV`, `chorus in D`
  with the key moved, and its leaving row `D A F# E B D# D E · leaving` on `I`'s second bar. All 190 changes of the
  chord line were found on the sweep's page for `12:68`, each its section's label, role, name and eight notes, or on a
  leaving bar its leaving row (a scratchpad matcher, which failed both rows of a doctored copy).
- **`?pin=verse:A:I-ii7-V-I`:** the song starts on the opener's verse, its line ending ` · pin verse:A:I-ii7-V-I`
  and the chord line walking `I A · A E C# B F# A C# E`, `ii7 Bm7`, `V E`, `I A`, with the leaving row `A E C# B F#
  A# C# E · leaving` on `I`'s second bar (`#1` from I → ii7) and none on the last `I` (`I → I` comes round, which the
  table lacks; the console warns so, as Gate R2 decided). All 1,135 notes scheduled in its 17 bars are pitch classes
  of the chord the line shows on their bar, the bridge `A#` with `A` on the leaving bars.
- **`?pin=verseOutro:A:ii7-V7`:** the song starts on the pinned connector, its line ending ` · pin
  verseOutro:A:ii7-V7`, `ii7 Bm7` then `V7 E7`, then Kryndara's own chorus in D as the sweep's page prints it. All
  931 notes scheduled in its 13 bars are pitch classes of the chord on their bar.
- **The tempo across the hold edge, 79 to 80 BPM** (through the audio store's `setBPM`, the action the tempo slider
  calls; not a dragged slider): a section is laid at the tempo of its first bar and keeps its hold (`songForm.ts`'s
  lay reads `holdFor(env.bpm)`), and the world's first section is laid when it spawns, at its own 89. With 79 set
  before the power-on and the pin `chorus:D:IV-V-vi7-V,verse:A:I-ii7-V-I`: the chorus played at its spawn hold of 2,
  then the `chorusOutro` and the pinned verse were laid at a hold of 1, and the verse's `I → ii7` played no leaving
  row in its 16 bars. 80 set on the verse's third bar: the verse kept its hold of 1 to its end, and the pinned chorus
  after it was laid at a hold of 2 with both its leaving rows, `G D A B E G# B D · leaving` (`#4`, IV → V) and `E A F#
  B C# A# B C# · leaving` (`#5`, V → vi7). So the leaving row arrives with the first section laid after the drag. (A
  first try set 79 after the spawn and saw only the spawn's hold of 2; and with three headless Chromes running at
  once the bars ran about a third slow, so the tempos are read off the store and the holds, not the clock.)
- **A theme change on a live world:** the rocker's Power off (the world paused), the off screen's theme row, Power on.
  **Shatter** clicked on the intro's third bar: on the resume the intro's chords changed at once, on the same bar,
  to Shatter's high band at two colours (`V A · A E B C# C# A C# A` → `A E B F# C# B E F#`), and the chorusIntro after
  it played Shatter's voicing (`V A · A E F# C# B B E F#`); the tempo moved 89 → 135, the section's laid hold kept. **Float** clicked on the first
  bar of Classic's `verseOutro` (section 6 of 8; Float's song lays no connector there, 7 sections): on the resume the
  line read `chorus 6/7 · bar 1/4`, Float's last chorus (`I bVII I bVII`), for the four bars laid for the connector,
  two of its four chords, then the outro (7/7) at a hold of 1 (Float's 56 BPM). `chordAt` reads the same
  `songOf(…).sections[index]`, so the engine played what the line shows. **So a theme change reaches the playing
  section's chords at once, not the next section's, and where the new bands lay other connectors the section index
  slips: here the song's last chorus was cut to four bars.** Task 33 named this (its first Gate R4 item: the laid
  section remembers no bands, a `SongState` change not made); this is it seen. Not chased; his call.
  Across the Shatter pause the console warned 47 times `The AudioContext is "suspended". Invoke Tone.start() from a
  user action…` (none in the Float run, whose pause was the same); not chased.
- **`npm run build` served with `?pin=verse:A:I-ii7-V-I&debug`:** no pin. The song starts on its own intro (`song 0
  · intro 1/8`, `intro in D · bVII C · C G E E D G D G`, as the dev server plays it unpinned), no ` · pin` tail and
  no pin warning. The build exits 0 with its usual over-500 kB chunk note.

**Checkpoint F** (2026-12-09, the branch at 35b3e244, Task 39; no source changed since Task 38c's 51f27990).
`npm run build:types` clean (app and sketch); `npm run lint` 0 errors, the 4 known warnings
(`react-refresh/only-export-components`, files the branch does not touch); `npm test`, run alone: 388 files, 16,325
tests, 16,324 passed and 1 skipped, 0 failed, the JSON report's `success` true, and exit code 1 from two unhandled
`Timeout calling "onTaskUpdate"` (backlog 66's), not from a test; `npm run build` exit 0 (the usual over-500 kB chunk
note). The sweep rerun: byte for byte Task 38c's (103 worlds, 458 songs, 0 of seventeen checks failed, no marks). Its
read, the browser looks and the review are Crawford's: the boxes after the first are left for him.

**Before his read, on his word (2026-12-10):** a bridge note no longer takes a back slot for its chord's last bar; on
that bar's last two beats it raises every note that would sound as its plain note (Task 38d, the guardrail's clause
first, aafe8057). The leaving rows above are the slot-5 rows; the rerun at Task 38d follows, and Checkpoint F's checks
are run again after Tasks 38d and 39a.

**The raise, rerun at Task 38d** (the branch with Task 38d, 2026-12-10). `npm run sketch:chords` again: 103 worlds,
458 songs, **0 checks failed of sixteen** (Task 37's `ladder` went with the row; `bridge` now checks each leaving
bar's raises against its move's degrees in the chord's key, at every hold). No marks. Every tally line prints as at
Task 38c's run, the voicings' counts with them (Task 38d builds no chord differently; it only stops putting a bridge
note in a copy of one), and one is renamed: "Leaving bars: 856 on 836 chords; by move: V → vi7 321, I → ii7 315, IV → V 220", the
rows' count at a hold of 2, since a leaving bar is where a row was. Each leaving line under its chord now prints the
raise and the chord as its last two beats sound it, `leaving: A → A# on beats 3 and 4: A# E F# B C# A# E F# (bridge
#5 from V → vi7)` (Kryndara's opener, `V` in D: its A in slots 0 and 5 raised). With the first cut every raise acts
on the leaving chord's root, so every leaving bar has a note to raise.

**Checkpoint F, run again** (2026-12-10, the branch at 072bea22, Task 39a; no source changed since Task 38d's
5dd5e585). `npm run build:types` clean (app and sketch); `npm run lint` 0 errors, the 4 known warnings; `npm test`,
run alone on Task 38d's source: 388 files, 16,330 tests, 16,329 passed and 1 skipped, 0 failed, the JSON report's
`success` true, and exit code 1 from one unhandled `Timeout calling "onTaskUpdate"` (backlog 66's), not from a test;
`npm run build` exit 0 (the usual over-500 kB chunk note). The sweep: the rerun above. Its read, the browser looks
(taken on Task 37's code, before Tasks 38a to 38d) and the review are Crawford's: the boxes after the first are left
for him.

**The bridge notes struck, rerun at Task 38e** (the branch with Task 38e, 2026-12-10). `npm run sketch:chords` again:
103 worlds, 458 songs, **0 checks failed of fifteen** (`bridge` went with the column). No marks. No chord prints a
leaving line and the "Leaving bars" tally is gone; the written file names no leaving, raise or bridge tone anywhere.
Every other tally line prints as at Task 38d's run, which printed as at Task 38c's: connectors 889 (613 needed, 276
breath), key changes 197, sections low 403, mid 1,961, high 936, slot orders 7,101 / 1,191 / 4,439 / 772, back
slots 40,509 (15,658 of 25,550 playing the note before again, 61.3 %), passing tones 9,253 in 8,960 of 13,503
chords. No chord's notes moved: since Task 38d a bridge note took no slot, so removing it builds every chord as before.

**Checkpoint F, run again after Task 38e** (2026-12-10, Task 38e's source; Task 39b changes docs only).
`npm run build:types` clean (app and sketch); `npm run lint` 0 errors, the 4 known warnings; `npm test`, run alone:
388 files, 16,286 tests, 16,284 passed, 1 skipped, 1 failed. The failure is `companySeats.worlds.test.ts`'s ladder
sweep, timed out at 5,059 ms on the 5 s default, the full-run timeout Task 38b recorded; the file passes alone.
`npm run build` exit 0 (the usual over-500 kB chunk note). The sweep: the rerun above. Its read, the browser looks
and the review are Crawford's.

**The `bV7` strike, rerun at Task 40** (2026-12-10). `npm run sketch:chords` again: 103 worlds, 458 songs, **0
checks failed of fifteen**, no marks, and no type picks `bV7`. The tallies moved, as the walks did: connectors 875,
1.91 a song (612 needed, 263 breath; 889, 613 and 276 before); key changes 197, 0.43 a song, 15 worlds with none (as
before); sections low 399, mid 1,964, high 923 (403, 1,961, 936); slot orders 7,072 / 1,174 / 4,439 / 774 of 13,459
chords; back slots 40,377, of the 27,908 whose note before the chord has 17,292 playing it again, 62.0 % (61.3 %);
passing tones 8,923 in 8,577 chords, 63.7 % (66.4 %). Off the key's major scale, 390 passing tones (4.4 %), every one
a borrowed chord's (`bVII` 334, `bVI` 49, `bIII` 4, `VI` 3), where Task 38c counted 749 (8.1 %) with `bV7` (scratchpad
`outkey.ts`). The key kept at 380 of 577 joins that could move it, 65.9 % (379 of 576; `kept.ts`). No label over 5 %
(the most, 2.3 %, a verseIntro); no role over 40 % of its type's picks (the most, `I` in the verseIntro, 24.0 %).
Shapes at 100 BPM: opener 88, 118, 152 bars; two-verses 118, 154, 212; bridge 108, 146, 208; back-to-verse 72, 98,
144. For his read: Kryndara's opener chorus is now `I bVII I bVII` (it was `III7 IV bV7 vi7`), a two-chord turn.

**Checkpoint F, run again after Task 40** (2026-12-10, the strike's source). `npm run build:types` clean (app and
sketch); `npm run lint` 0 errors, the 4 known warnings; `npm run build` exit 0 (the chunk note). `npm test`, run
alone: 388 files, 16,286 tests, 16,283 passed, 1 skipped, 2 failed, both timeouts under the full run's load, each
passing alone: `songMap.test.ts`'s every-theme case (5,606 ms on the 5 s default; 3,606 ms alone, 4,699 ms in Task
38e's full run; `songMap.ts` reads no role, so the strike cannot reach it) and `songForm.test.ts`'s 5,000-key
setlist sweep (36,304 ms on its 30 s; 17,774 ms alone, 25,924 ms in this task's first full run of the same
source). `companySeats.worlds.test.ts`, Task 38e's timeout, passed in both of this task's full runs.

### Gate R4 decisions

Crawford's, read from 2026-12-10, closed 2026-12-11:

- **The bridge notes struck whole.** "i don't like the current idea of bridge notes (the raised half step before
  certain chords) and want them removed." The column (`IV>V` `#4`, `V>vi7` `#5`, `I>ii7` `#1`), its raise on a
  chord's last two beats, the chord line's ` · leaving` tail and the sweep's `bridge` check go; CLAUDE.md's Melody
  Logic loses its clause on his word (029c65d3). Built: Task 38e (the code), Task 39b (the docs).
- **`bV7` struck.** "the tritone sub works in blues and jazz but not here, let's get rid of the bV chord." Its row
  and the four moves into it (from `I`, `ii7`, `IV` and `II7`) go; the walks through those roles draw again, so the
  songs and the pins moved. Built: Task 40, its first strike (the code, the re-pins and the docs together, as Task
  23).
- **Closed, no further strike** (2026-12-11, PRs #690 to #692 merged): "i think i'm happy with the sound for now and
  we can call 40 done." The bands' edges, the colour counts, the key steps, the kept-key and breath odds, the slot
  order's odds and the back slots' kept odds stand at their first cuts (the spec's §7.3), for Gate L to move by ear.
  Raised for this gate and standing as built: a theme changed during a pause reaches the playing section's chords at
  once, and its place in the song can slip (Task 33's item, seen at Task 38).

### Gate L

**Passed, 2026-12-11, on Crawford's word,** with all four slices on `main` (PRs #687, #688, #690 and #691, and Task
40b's #692). After the merges, on his desktop: "i think i'm happy with the sound for now". Then on his phone (a Pixel
8a): "ok, i'm happy with the phone. i think we can call Gate L passed and move on to task 41, archiving". Nothing
moved by ear: the bands, the kept-key odds, the breath odds, the intro and outro odds, the slot order's odds and the
back slots' kept odds ship at their first cuts (the spec's §7.3). He named no clash, lurch or stall; the gate's
criteria were passed whole, not one by one.

## Risks and Mitigations

| Risk | Impact | Mitigation |
|---|---|---|
| Task 13 moves every world's songs and the pins across the song files at once, a large diff that hides a wrong move | High | Phase 2 proves the walk, the keys and the written form pure on fixtures before any song moves; Task 13's grid criteria (key spread, sharing, differing) run on every world; the sweep at Gate R2 is the read |
| The walk and recipe slices run at one fixed band (`high`), so Gate R2 reads more away-chords and key moves than the dial will give, and R3's voicings all at two colours | Medium | Said in the sweep's header and in each Gate's checkpoint; Open Question 16 offers mid; Task 33's tallies are read beside R2's |
| A chord read without the theme's bands plays Classic's chords under the theme's maps | High | Task 32 hands bands to every read (`stepNotes`, the overlay, the sim) with a case on each; the memo mutant |
| The breadth-first connector search cannot finish on a struck table (a role left unreachable) | Medium | `chordRoles.test.ts` holds every role reachable within three moves; a strike that breaks it is put back to him (Task 23) |
| `AudioEngine.test.ts` mocks `harmonySystem` whole; removing `chordRow` leaves cases that spy on it | Medium | Task 15 names the lines and rewrites them; its criterion asserts the mock no longer holds `chordRow` and the step runs |
| The chord-tone mask is threaded through four files and one memo key; a reader left on `palette` alone lands a chair on a bridge tone | Medium | Task 27's fixture mask proves each reader; Task 35's engine case through a real bridge note; `companySeats.worlds.test.ts` runs after 35 |
| A connector adds bars, so songs lengthen past 7 minutes at slow tempos | Medium | Task 20's song run prints lengths beside the catalogue's and lists songs over 7 minutes for Gate R2 |
| A section of one pass (an outro variant) is not a cycle, so its last chord may not lead back to its first; a pass restarting it would jump | Low | `cycle` is `passes > 1`; the outro's passes are 1 and the ending chorus takes the chorus's cycled walk (Task 13's criteria) |
| `labelOf` as the alike unit lets two slots share a shape with different keys and the same roles, which `sameSong` calls different | Low | Intended (spec §1.12): alike is on the label, key included; verse/chorus/bridge differ is roles-only; both are cases |
| The outro's last-role swap finds no legal `ends` role and the song ends on a chord that does not end | Low | Marked `unended` and listed in the sweep and the commit (Task 13); a strike adds an `ends` or a move |
| `firstShapeFor` cannot find a shape whose joins hold a pinned connector type (a `chorusIntro` needs intro→chorus or bridge→chorus) | Low | The opener has intro→chorus; the `bridge` shape has bridge→chorus; Task 16's case tries all four connector types |
| The stone's three hand-written rows (`iii7`, `VI`, `II7`) are heard at Gate R2 and judged as the table's | Low | Marked `transposed` in every `from` and in the sweep's header as the stone's; Gate R2 strikes reasons, not notes |
| The spelling rule's tie-break by key's side spells a borrowed chord oddly in a far key (`bVI` in `B` is `G` major, fine; `bIII` in `Gb` is `Bbb`?) | Medium | Task 24's criterion: no double accidental for any role in any key; the flat-then-sharp try handles it; failures are listed and the rule amended on paper |
| Spec §7.2's A1 to A25 and §7.3's numbers are Claude's, accepted on paper 2026-12-07 but not yet read in a sweep | Medium | Gates R2 to R4 read them on the printout; a struck choice names its task in Open Questions and lands in Tasks 23, 31 or 40 |

## Open Questions

Spec §7.4's fifteen, **answered 2026-12-07: every default kept.** The plan is written on each default; what another
answer would have moved stays beside it, for the record.

1. **The slice order (Q1).** Default: sweep, walk, recipe, dial with the stone (Tasks 11 and 26). *Recipe before the
   walk:* Tasks 24 and 25 move before Task 12, Task 11 and the stone go, Task 26 shrinks to removing the twelve
   rows, and Gate R2 reads new voicings of a walked form at once.
2. **Where the chords read the dial (Q2).** Default: once a section in the theme's bands (Task 32). *Theme-free:*
   Task 32 reads Classic's bands always and `songOf` gains no argument; the three readers' changes go. *Per bar:*
   "ask first" (spec §3); new tasks after 35 that move a chord's notes inside a section, and the chord line changes
   under one chord.
3. **The roles table (Q3).** Default: as drafted (Task 5). A changed row is Task 5's data and the sheet; a changed
   invariant (a role unreachable) changes `chordRoles.test.ts`.
4. **The bands (Q4).** Default: as drafted (Task 5's constants, Task 33). Numbers only.
5. **Keys (Q5).** Default: twelve major (Task 5), the verse even of twelve, chorus from verse, bridge from chorus
   (Task 13). *Minor keys:* "ask first"; a sixth recipe column and a second `KEYS` list, new tasks. **He picked
   minor keys first; asked how (its own table or the major's recentred on vi7; mode per song, section or world; the
   odds; which slice), he withdrew it: "no minor key for now at least".** The default stands.
6. **Spelling and the key names (Q6).** Default: flats for black keys, the key's side on ties (Tasks 5, 11, 24).
7. **Connectors (Q7).** Default: as drafted (Tasks 9, 10, 14). *One name and one cast rule:* `connectorTypeOf`
   returns one type, `CAST_ROWS` loses three rows, `SectionType` loses three names, and Tasks 12, 14 and 18 shrink.
8. **The shapes (Q8).** Default: `back-to-verse` opens cold (Task 12). *A song intro on every shape:*
   `back-to-verse` is intro · verse · chorus · verse · outro in Task 12.
9. **The alike rules (Q9).** Default: roles string, key ignored, variants exempt (Task 13).
10. **The bridge column (Q10).** Default: by band, not type; not under a hold of 1 (Task 35). *By type too:* a
    `bridges: boolean` on `MAP_ROWS` or the role table, read in Task 35. *At every hold:* the hold test goes and the
    listen judges 60 BPM. **Moot since Gate R4 (Crawford, 2026-12-10): the column struck whole** (Task 38e).
11. **The intro and the outro (Q11).** Default: 3 in 4 variants (Task 13). Numbers only.
12. **The pin's form (Q12).** Default: an illegal move is played with a warning (Task 16). *Refused:* Task 16 drops
    the typed section to the world's own and `pinFaults` says so.
13. **CLAUDE.md (Q13).** Default: §1.16's sentence and the reference lines, committed on his word (Task 39).
    **Decided at Gate R2 (Crawford, 2026-12-08): done,** §1.16's sentence word for word, and the HARMONY_SYSTEM and
    SONG_SYSTEM reference lines on the walks; Task 39 checks them again when the recipe and the dial land.
14. **The writing sheet (Q14).** Default: replaced and deleted (Task 21). *Kept as history:* Task 21 leaves it with a
    superseded line. **Decided at Gate R2 (Crawford, 2026-12-08): deleted,** its links in the live docs made plain
    text or pointed at the chord grammar's sheet.
15. **The sweep's worlds (Q15).** Default: the three presets and the grid's first hundred at 100 BPM under Classic
    (Task 3). Another tempo, every theme or the whole grid is a change to the harness's constants.

Spec §7.1's three assumptions: **kept, 2026-12-07.** §7.2's choices (A1 to A25) and §7.3's numbers: **left as
drafted** (his Q3 and Q4 answers), for Gates R2 to R4 to strike on the sweep.

What this plan filled in beyond the spec. Each is Claude's; **each was accepted 2026-12-07** (16 as `high`, 25 as
kept, the rest as planned) and goes into "As built" when the spec gains it.

16. **One fixed band, `high`, on slices 2 and 3** (`BAND_UNTIL_DIAL`, removed at Task 33). **Planned.** The other
    choice is `mid`, which reads fewer away-chords and fewer key moves at Gate R2 but is nearer the dial's centre.
    A third is pulling `dialOf` forward into Task 13 so Gate R2 reads the walks as the dial will give them, at the
    cost of the slice boundary Q1 asks about.
17. **The bands reach every chord read** (`stepNotes`' env, `HudWorld.bands`, `runSongSim`). **Planned** (Task
    32); the spec's §2 did not list the three readers.
18. **`DialBand`,** not `Band`, for low, mid and high. **Planned.**
19. **The setlist's draws stay memoised on the key; the built songs on the key and the bands.** **Planned**
    (Task 32); the spec's one sentence had the setlist's memo keyed on both.
20. **The stone spells by the key's side alone,** and the full rule is the recipe's. **Planned** (Tasks 11, 24).
21. **A connector is a `SongSection` with `connector` set,** laid by the small types' cast rows with no new case.
    **Planned** (Task 14).
22. **`chordAt` with no song returns `I` in C** (the stone's, then the recipe's), where `chordRowAt` returned row
    0. **Planned** (Tasks 15, 26).
23. **The ladder's mask lands in the recipe slice** (Task 27), where spec §2 listed `companySeats.ts` under the
    walk. **Planned.**
24. **`lifecycleSim.ts` and `busyRun.ts` are not changed** beyond their tests; neither reads a table. **Planned**
    (Task 18).
25. **Gate R1 is a baseline read with no strikes.** **Planned** (Checkpoint A). The other choice folds slice 1 into
    slice 2's branch and drops a stop.
26. **Pinned worlds move in three places** (Tasks 13, 26, 33), each named. **Planned.**
27. **The reasons on each slot come from `voiceChord` on a sweep-only return,** not re-derived by the sweep.
    **Settled the other way** (Task 28's As built): the sweep reads each slot's reason off the note it plays against
    the recipe's named tones (`chordTones`), since a section's colours are not on the song.
