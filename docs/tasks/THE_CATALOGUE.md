# Implementation Plan: The Catalogue — more progressions for a song to draw from, a doubled chorus, two fade endings and a five-second break

Source spec: [docs/specs/THE_CATALOGUE.md](../specs/THE_CATALOGUE.md) (written 2026-12-05, awaiting Crawford's approval).
Source intent: [docs/intent/the-catalogue.md](../intent/the-catalogue.md). Roadmap
[101](../todo/roadmap.md#101-the-catalogue-more-progressions-two-fade-endings-a-doubled-chorus-and-a-five-second-break);
Stage 4 of [plan.md](../todo/plan.md); step 4 of [songs and sections](../ideas/songs-and-sections.md#scope-in-order).

**Status (2026-12-07):** both branches built, Tasks 1 to 33, and every gate signed off: Checkpoint B, Checkpoint C,
Gate A, Gate B and Gate C, the last on today's twelve progressions. No batch is written: Crawford decided the same
day to finish 101 as it stands and revamp the chord-progression logic in a new stage, which takes the batches, the 28
aim and Task 34 with it. Merged as PR #682 (branch one) and PR #683 (branch two) on 2026-12-07, and Task 35 archived
roadmap 101 the same day. See Results.

**Status as written:** plan written 2026-12-05 **on the spec's defaults, before Crawford's answers to its §7.4** (as the plans
of Stages 2 and 3 were). Nothing is built. The spec is not approved: his answers to Q1 to Q10, §7.1's six and §7.3's
numbers go into the spec first, and the Open Questions below say which tasks each other answer moves. Every code
claim here was read on `docs/catalogue-intent` (on `main` at a15fdb63) the same day.

**Three things found while planning, each put to him below.**
- The spec's `?debug` examples run to 63 and 69 columns, and one test holds the song line to the overlay's 52. The
  overlay wraps a long line, so the plan keeps the spec's tails and lets a tailed line wrap (Open Question 24).
- `harmonySystem.test.ts` holds the chord table to twelve rows, so the first new chord would fail it. Task 7 makes
  that case follow the table (Open Question 25).
- The busy run counts a song's last `chorus`, so a fade ending's chorus would be read as the song's last chorus and
  its leaves as leaves partway. Task 22 has the busy run read the ending apart (Open Question 23).

## Overview

Two build branches (Q1's default), and his batches beside the second. Thirty-five tasks in seven phases.

**Branch one, `feature/catalogue-pin`,** from `main` once the intent, the spec and this plan are on it.

1. **The deal and the pin, pure** (Tasks 1 to 4): the pin parsed from the address bar; a setlist deals its
   progressions round; a pinned song; a pinned world's first song and the section it opens on. From Task 2 every
   world's songs change, because the deal replaces each song's own picks.
2. **The pin in the app, the chord line and the table path** (Tasks 5 to 10): the three callers hand the pin in,
   the `?debug` lines, the table tests that hold as the tables grow, the writing sheet, the docs. Then **Checkpoint
   B: he pins a progression he knows and hears it** (stop). It merges, and his batches can begin.

**Branch two, `feature/catalogue-endings`,** from `main` once branch one is on it.

3. **The break, the roll and the ending chorus, pure** (Tasks 11 to 17): the 5-second break in bars, a song's
   ending and its doubled chorus, the ending chorus's groups and its laid section, the song's share on a bar, the
   pin's `end:` and `double`.
4. **The lifecycle and the numbers** (Tasks 18 to 23): the endings through the real tick, the worlds sweep, the
   run's tallies and its harness. Then **Gate A: the numbers** (stop), and Task 24 pins his picks.
5. **The fade on the bus, the overlay and the runs** (Tasks 25 to 29): the song's share kept and read by every bus,
   the song line's tails, the cost and the browser runs. Then **Gate B: the listen** (stop), and Task 30 pins what
   he moved.
6. **The docs** (Tasks 31 to 33), Checkpoint Complete, his PR.

**After both are on `main`, with his batches.**

7. **Gate C: the catalogue** (stop), the three preset worlds for twenty minutes. Then Task 34 (the tidy of unused
   chord rows, at his word) and Task 35 (the archive).

Six places stop for Crawford: Checkpoint B, branch one's merge, Gate A, Gate B, branch two's merge, Gate C.

**His batches are not tasks here** (spec §6): each is a small branch and a PR of its own, by the steps under "A
batch's steps" below.

## Architecture Decisions

Where a decision departs from the spec's §2, §4 or §6 (whose names and order are "provisional; the plan pins
them"), it says so. Each is Claude's unless it names his word.

- **Two branches (Q1's default).** Nothing on branch two is needed to hear a progression, so the pin, the deal and
  the sheet merge alone and his writing starts.
- **The deal is built before the pin is laid over the form.** Spec §0 orders the modules pin, deal. The pin's
  parse is Task 1 and stands alone. In `songForm.ts` the pin replaces what the deal hands a song, so the deal (Task
  2) goes in first and the pin (Tasks 3 and 4) is written once, over it.
- **The deal is kept with the setlist and can be read.** `setlistOf` shuffles each section type's tagged
  progressions on the setlist's stream, after the size and the shapes' order, in `SECTION_TYPES`' order, by the same
  shuffle the shapes take. `dealOf(worldKey)` hands the nine orders back as ids, for the tests, the run and the
  sheet. A song takes `order[place mod count]` of each type (`songPlace`: the opener 0, slot *i* at *i* + 1).
- **Verse, chorus and bridge differ within a song by stepping on.** Taken in that order, a chorus or a bridge
  whose turn gives a progression the song already has takes the next in its own order that is free. With none free
  it keeps its turn's, so the form never throws for it. Task 7 adds a table test that three different ones can
  always be found. No progression is tagged for two of the three today, so nothing steps on yet.
- **A song is built from its draws, and the draws are kept.** The setlist's memo holds, for each place, its shape,
  its dealt progressions and its stream's draws as they settled after any redraw. So a pinned song is the same
  draws with other progressions: a pinned section's passes are picked by the song's own draw from the pinned
  progression's own choices (a five-chord progression pinned into a three-or-four-pass chorus plays two or three).
- **The pin comes in two halves.** Task 1 parses all three kinds of part. On branch one the form reads the type
  pins and opens on a pinned type; `end:` and `double` are parsed, carried and do nothing. The form reads them from
  Task 17, on branch two, where there is a roll to override. The sheet says so until then.
- **A pinned read is never kept on the world's key alone.** The setlist's memo stays the unpinned world's. A
  pinned song is worked out from it each time, and the laid-section memo's key gains the pin. The spec's mutant
  (the memo keyed on the world alone) fails Task 3.
- **What the pin does not know is found by `pinFaults(pin)`, and warned once.** The form ignores an unknown
  section type, an id no progression has and an unknown ending without a word, since it is read many times a
  measure and stays free of the console. `pinFaults` (pure, in `songForm.ts`) lists them, and the start
  (`spawnInitialRoster`, once a world) hands each to `devWarn`.
- **A pinned world's first song.** With a type pinned, song 0 takes the first of the opener and the three shapes,
  in the tables' order, that holds every pinned type the tables know; failing that, the first that holds the type
  the world opens on. It is drawn from the opener's own stream for that shape, and takes place 0's deal with the pin
  over it. Songs 1 and on keep their shapes. With only `end:` or `double` pinned, song 0 is the opener.
- **The section a pinned world opens on** is named by the pin's first part (`opensOn`): a type opens on song 0's
  first section of that type; `end` on the section before the song's last (the last chorus in the opener,
  `two-verses` and `bridge`; the last verse in `back-to-verse`); `double` on the doubled chorus. Where song 0 has
  nothing of what the first part names, the next part is tried, then the song's first section. A borrower opened on
  is laid beside its neighbour as any borrower is: the neighbour sits on the bars before the world's first, which
  the form allows, being arithmetic.
- **A pin goes over the roll, rules and all.** `?pin=end:fade,double` gives every song both, though a rolled song
  never has both (A7): that is how he hears whether the rule is right. A pinned type is not held to "verse, chorus
  and bridge differ" either.
- **The break is one function,** `gapBars(bpm)`: `max(GAP_BARS_MIN, round(GAP_SECONDS × bpm ÷ 240))`, exported for
  its table. `GAP_SECONDS` (5, his) and `GAP_BARS_MIN` (2, Q2's default) take the place of `GAP_SECONDS_MIN` and
  `GAP_SECONDS_MAX`. `Song.gapSeconds` and its draw go. "The break" in docs and comments; `gap` stays in code.
- **The roll goes in by steps, each green.** Task 12 draws a song's ending and puts the ending chorus in the
  song's sections; Task 13 draws the doubled chorus; Task 15 lays the ending chorus as the spec has it. Between
  Tasks 12 and 15 the ending chorus is laid as any chorus is, with a group of its own and inside the song map. It is
  two commits on a feature branch, and no gate is read on it.
- **The ending's passes are a function of their own,** `endingPasses(kind, chordCount)` beside `passChoices`:
  `max(2, round(target ÷ chords))`. The shipped choruses are all four chords, so the spec's rows for five and eight
  can only be tested through it.
- **The ending chorus is laid as a borrower of the section before it.** `layFresh` lays that section beside it,
  takes its groups through `endingGroups` and its take as it stands, and gives it a map of its own: from that
  section's last point down to `ENDING_THIN_TO`, or flat. The song's own maps are laid over the sections before the
  ending (`sectionMapsOf` is handed the song without it), so the earlier sections have the maps the song would have
  without an ending at all (A12).
- **A break after a master fade is marked when it is laid.** `layFresh` writes `faded: true` on the gap of a song
  whose ending is `fade`. So the share through the break is read from the laid section and nothing else.
- **The song's share is one number for the world.** `songShareOn(section, measure)` in `sectionGroups.ts` gives
  the two ends of a bar. `takeSongShare` in `busLifts.ts` keeps the share at the step's end
  (`start + (end − start) × step ÷ 16`, as a group's fade is read), `songShareOf()` reads it, and `busGainTarget`
  multiplies it in. When it moves, every bus with a voice and no station fade is written with the lifts' one-tick
  ramp. Three details the spec leaves open:
  - **A rise is written as a point,** before the step's note. The share never rises inside a song, so a rise is
    the next song's first step (or a jump), and a ramp there would soften its first note.
  - **It is taken under `?floor=off` too** (A17). Today the step returns early under that switch, before it reads
    the world, so that return moves: the lifts and levels are dropped as now, then the share is taken.
  - **Before a fade's first bar the share is 1, and past its last it is 0.** The engine only asks inside the
    section; a read outside it gives the nearer end.
- **The master gain is never written by any of it.** `globalFx.ts` is untouched; Task 26 holds that with a spy.
- **No lifecycle code is planned.** A thinning ending is spells and a master fade is everyone's run ending on the
  song's last bar, so `writeSongMoves`, `stepSongDocking`, the recall lead and the station fade stand. Task 18 is
  tests. If one of its cases fails for a reason inside the docking machine, the build stops there: that change is
  "ask first" (spec §3).
- **The run's tallies are a module of their own,** `src/systems/catalogueRun.ts` with its test file, not more rows
  in `lifecycleSim.ts` (1,003 lines today; spec §2 put them there). The first-bar tally the harness holds today
  (`firstBars` in `songRun.harness.ts`) moves into it, so thin and empty first bars are counted by tested code.
- **The busy run reads an ending apart.** `busyRun.ts` compares a song's first and last `chorus` and counts leaves
  partway. An ending chorus is outside the song map, so Task 22 leaves it out of both rows and counts endings in a
  row of their own. Without that, How busy's "last chorus fuller" number would fall for a reason that is not its
  own.
- **The `?debug` lines.** The chord line sits under the song line. In a break it prints the chord that is held, as
  `chord held · <id> · row N · <notes>`. The song line takes the spec's tails. A tailed line runs past 52 columns
  and wraps (`AudioDebugHud.css` is `pre-wrap`); the test that holds the song line to 52 stays, on a line with no
  tail.
- **The table tests follow the table.** `harmonySystem.test.ts`'s "holds twelve rows" and its wrap case read
  `CHORD_ROW_COUNT`. Its twelve literal rows stay pinned as rows 0 to 11; a batch that revoices one re-pins it.
- **The cost is taken in the browser.** The fade's cost is in the engine's step, which the sketch config cannot
  drive. A headless probe on the dev server wraps `processMelodyStep`, as the looks of roadmaps 99 and 100 did.
- **A pin moves in the commit that moves it,** named old to new. Three tasks move pinned rows across the song
  files: Task 2 (every world's songs), Task 11 (every break) and Tasks 12 and 13 (songs with an ending or a doubled
  chorus).
- **A task's named tests are not its blast radius.** `App.test.tsx` mocks `utils/debugParams` with one function,
  and three note-cloud test files spread the real module under theirs; Task 5 runs all four. Tasks 26 and 27 change
  `AudioEngine.ts` and `busLifts.ts`; each runs every test file that mocks either before it commits.
- **Names, pinned:** `SongPin`, `SongEnding`, `SongSection.doubled`, `SongSection.ending`, `Song.ending`,
  `LaidSection.ending`, `LaidSection.faded` in `types/song.ts`; `parsePinParam`, `readSongPin`, `getSongPin` in
  `debugParams.ts`; `SongEnv.pin`, `dealOf`, `pinFaults`, `gapBars`, `endingPasses` in `songForm.ts`, and
  `songOf(worldKey, songIndex, pin?)`; `endingGroups`, `songShareOn` in `sectionGroups.ts`; `takeSongShare`,
  `songShareOf` in `busLifts.ts`; `MeasureRead.share` in `AudioEngine.ts`; `HudWorld.pin` in `hudLines.ts`;
  `tallyCatalogueRun`, `formatCatalogueReport` in `catalogueRun.ts`; `GAP_SECONDS`, `GAP_BARS_MIN`, `ENDING_ODDS`,
  `DOUBLE_CHORUS_ODDS`, `ENDING_THIN_CHORDS`, `ENDING_FADE_CHORDS`, `ENDING_THIN_TO`, `ENDING_FADE_CURVE` in
  `constants/index.ts`, as spec §7.3 names them.

## Dependency Graph

```
BRANCH ONE  feature/catalogue-pin

PHASE 1  the deal and the pin, pure
Task 1 (the pin parsed)              Task 2 (the deal)
        └──────────────┬─────────────────┘
               Task 3 (a pinned song: SongEnv.pin, songOf, the memo keys, pinFaults)
                       │
               Task 4 (a pinned world's first song, and the section it opens on)
  Checkpoint A

PHASE 2  the pin in the app, the chord line, the table path
Task 5 (the tick, the start and the engine hand the pin in — needs 4)
Task 6 (?debug: the pin's tail, the chord line — needs 3)
Task 7 (the table tests)
        │
Task 8 (the writing sheet — needs 5, 6, 7)
        │
Task 9 (SONG_SYSTEM, HARMONY_SYSTEM, PROCEDURAL_GENERATION — needs 2 to 7)
        │
Task 10 (CLAUDE.md's two lines, the spec's As built, roadmap and plan.md)
  Checkpoint B = branch one (stop) ── his PR ── merge ── his batches begin

BRANCH TWO  feature/catalogue-endings          THE BATCHES  catalogue/batch-N, a PR each (not tasks)

PHASE 3  the break, the roll and the ending chorus, pure
Task 11 (the break)                                      Task 14 (endingGroups)
        │                                                        │
Task 12 (a song's ending; the ending chorus in the song)         │
        │                                                        │
Task 13 (the doubled chorus)                                     │
        └───────────────────────┬────────────────────────────────┘
                 Task 15 (the ending chorus laid; the faded break — needs 12, 14)
                        │
                 Task 16 (songShareOn)
                        │
                 Task 17 (the pin's end: and double — needs 13, 15)
  Checkpoint C

PHASE 4  the lifecycle and the numbers
Task 18 (the endings through the tick — needs 11, 17)     Task 19 (the worlds sweep — needs 16, 17)
Task 20 (the tallies: the deal, the roll, the lengths — needs 13, 15)
        │
Task 21 (the tallies: the endings in seconds, the break)  Task 22 (the busy run reads an ending apart — needs 15)
        └───────────────────────┬────────────────────────────────┘
                 Task 23 (the harness and the runs — needs 18, 19)
  Checkpoint D = Gate A (stop) ── Task 24 (his picks, pinned)

PHASE 5  the fade on the bus, the overlay, the runs
Task 25 (the song's share kept — needs 16)                Task 28 (?debug: the roll's tails — needs 13, 16, 17)
        │
Task 26 (every bus reads the song's share)
        │
Task 27 (the fade's edges: the break, the next song, a new voice)
        └───────────────────────┬────────────────────────────────┘
                 Task 29 (the cost and the browser runs)
  Checkpoint E = Gate B (stop) ── Task 30 (what he moved, pinned)

PHASE 6  the docs
Task 31 (SONG_SYSTEM, PROCEDURAL_GENERATION, the sheet)   Task 32 (ROBOT_LIFECYCLE, AUDIO_SYSTEM)
        └───────────────────────┬────────────────────────────────┘
                 Task 33 (CLAUDE.md's lines, the spec's As built, roadmap and plan.md)
  Checkpoint: Complete ── his PR ── merge

PHASE 7  after both branches and his batches are on main
  Gate C (stop) ── Task 34 (the tidy of unused chord rows, at his word) ── Task 35 (the archive)
```

Independent of each other: Tasks 1 and 2; Tasks 5, 6 and 7; Tasks 11 and 14; Tasks 18, 19, 20 and 22; Tasks 25 and
28; Tasks 31 and 32. The batches are independent of every task from 11 on.

## Task List

Every task names its **Proof**: **RED test** for behaviour (a test that imports or renders the code and fails
first), **Look** for something seen in the browser, **Read** for docs, **Run** for a measurement, **Ear** for
Crawford's gate. Only a RED-test task lists a `*.test.ts` it adds to. No file-text tests (CLAUDE.md). Where a case
passes on its first run (a task that adds tests over code already there), it is proven by a hand-run mutant, named
in the commit. Where the spec names a mutant (§5.1), its task runs it by hand and names it too. One commit per task,
in the repo's voice, ending with the session's attribution line. Every task's verification ends with
`npm run build:types` and `npm run lint` clean; it is not repeated below.

**The song files** are the tests that read a drawn or laid song, so a change to what a world plays can move a pin
in any of them: `src/engine/songForm.test.ts`, `songMap.test.ts`, `sectionGroups.worlds.test.ts`,
`AudioEngine.test.ts`, `src/systems/robotSystems.test.ts`, `spawnSystem.songStart.test.ts`, `lifecycleSim.test.ts`,
`workLoop.integration.test.ts`, `busyRun.test.ts` and `src/components/debug`. A task that says "the song files
pass" runs all of them.

## Branch one: `feature/catalogue-pin`

## Phase 1: The deal and the pin, pure

- [ ] **Task 1: `debugParams.ts`, `types/song.ts` — the pin, parsed and read at boot**

  **Description:** `SongPin` goes into `types/song.ts` as spec §4 has it. `parsePinParam(raw)` reads the parts
  between commas, each trimmed: `<type>:<id>` goes into `progressions` under the type as written, `end:<kind>` sets
  `ending`, `double` sets `doubled`, and `opensOn` is the first part read (a type, `'end'` or `'double'`). A part
  with no colon that is not `double`, a part with an empty side, and a second part for a type already read are
  dropped. Null when nothing is read. Nothing is checked against the tables here. `readSongPin(search, dev)` gives
  the parse only when `dev` is true, and `getSongPin()` hands back the boot read, made beside `?floor`'s under
  `DEV_TUNING`. No caller yet.

  **Proof:** RED test — `src/utils/debugParams.test.ts`: the three kinds of part, alone and together, and the boot
  read on and off the dev server.

  **Acceptance criteria:**
  - [ ] `chorus:lift`, `end:fade` and `double` each parse alone; `chorus:lift,end:fade,double` parses whole, and
        `opensOn` is the first part written in each of three orders.
  - [ ] `chorus`, `chorus:`, `:lift`, an empty string and null give null; `chorus:lift,chorus:flat-side` keeps
        `lift`; `verseOutro:pre-chorus` keeps its capital letter; a part the tables would not know
        (`bogus:thing`, `end:loud`) is still parsed.
  - [ ] `readSongPin` is null with `dev` false whatever the query says, and a fresh module load with `DEV_TUNING`
        false reads no pin while `?debug` in the same query is still read.
  - [ ] Changing what `getSongPin()` hands back does not change the next read.

  **Verification:**
  - [ ] `npx vitest run src/utils/debugParams.test.ts` passes.

  **Dependencies:** None.

  **Files:** `src/utils/debugParams.ts`, `src/types/song.ts`, `src/utils/debugParams.test.ts`

  **Estimated scope:** S (one parser, one type, the boot read)

- [ ] **Task 2: `songForm.ts` — a setlist deals its progressions round**

  **Description:** `setlistOf` gains the deal: after the size and the shapes' order, on the setlist's stream, each
  of the nine section types in `SECTION_TYPES`' order has its tagged progressions shuffled (the shapes' shuffle).
  `dealOf(worldKey)` hands the nine orders back as ids, a copy. A song takes `order[place mod count]` of each type,
  the opener at place 0 and slot *i* at *i* + 1. Verse, chorus and bridge are taken in that order, and a chorus or
  a bridge whose turn the song already has steps to the next free in its own order, keeping its turn's when none
  is. `drawSong` stops drawing a progression a type: a song's stream is one draw for the chorus's passes, one a
  section of the shape, and the gap's (until Task 11). A slot alike to an earlier one still draws again, keeping
  its dealt progressions; `SLOT_REDRAWS_MAX` and its error stand. **This changes every world's songs**, and the
  pinned rows that move with them are re-pinned here.

  **Proof:** RED test — `src/engine/songForm.test.ts`: `dealOf` (a missing export first), then the turn over the
  121 worlds and the fixture case.

  **Acceptance criteria:**
  - [ ] The same key gives the same deal and the same songs whichever song is asked first; each type's order holds
        exactly the progressions tagged for it, each once; two keys differ somewhere on the grid.
  - [ ] Over the opener and the slots of every one of the 121 worlds, a song's progression of each type is its
        place's turn of that type's order. So no two songs of a setlist share one until the type's count is used
        up, two of a type alternate by place, and one of a type is in every song.
  - [ ] On a fixture table that tags one progression for verse and chorus, no song has it as both; on one where a
        bridge has none free, the song is still drawn.
  - [ ] Every progression is still played somewhere on the grid, and the too-few-songs case still throws its
        error.
  - [ ] Mutants, each failing a case: each song picking on its own; the opener left out of the turn.

  **Verification:**
  - [ ] The song files pass, each moved pin named old to new in the commit.

  **Dependencies:** None.

  **Files:** `src/engine/songForm.ts`, `src/engine/songForm.test.ts`, and the song files whose pins move

  **Estimated scope:** M (one source file; pins across the song files)

- [ ] **Task 3: `songForm.ts` — a pinned song**

  **Description:** `SongEnv` gains `pin?: SongPin | null`, and `songOf` a third argument. With no pin, or null, a
  world plays exactly what Task 2 gives. With a type pinned, every section of that type, in every song, plays the
  named progression, tagged for that type or not, its passes picked by the song's own draw from that progression's
  choices; nothing else of the song moves. A type that is not one of the nine and an id no progression has are
  ignored. `layFresh`, `nextPlace` and `chordRowAt` read the song through the env's pin, and the laid-section
  memo's key gains the pin. `pinFaults(pin)` lists what the tables do not know, as plain strings. `end:` and
  `double` are carried and not read (Task 17). Song 0 keeps the opener's shape here (Task 4).

  **Proof:** RED test — `src/engine/songForm.test.ts`: a pinned type plays the named progression in every song,
  the opener included.

  **Acceptance criteria:**
  - [ ] `songOf(key, i, { chorus: 'far-side' })` has `far-side` in every chorus of every song and every other
        section as the unpinned song has it; a five-chord progression pinned into a chorus draws from 2 or 3
        passes.
  - [ ] An unknown type, an unknown id, `end:` and `double` change no song; `pinFaults` names the first two and
        nothing else.
  - [ ] A section laid under a pin has the pinned progression's bars, and `chordRowAt` under the same env goes
        round its rows.
  - [ ] An env with no pin gives what the key gives, before and after a pinned read of the same key, for `songOf`
        and for a laid section. Mutant: the memo keyed on the world alone.

  **Verification:**
  - [ ] `npx vitest run src/engine/songForm.test.ts` passes; the song files pass unmodified.

  **Dependencies:** Tasks 1, 2.

  **Files:** `src/engine/songForm.ts`, `src/engine/songForm.test.ts`

  **Estimated scope:** M (one source file: the env, the memo keys, the pinned read)

- [ ] **Task 4: `songForm.ts` — a pinned world's first song, and the section it opens on**

  **Description:** With a type pinned, song 0 takes the first of the opener and the three shapes, in the tables'
  order, that holds every pinned type the tables know (failing that, the first that holds the type the world opens
  on), drawn from the opener's stream for that shape, with place 0's deal and the pin over it. `openSong` lays song
  0's first section of the type the pin's first part names on `start`; with no pin it lays section 0, as today. A
  borrower opened on is laid beside its neighbour, which sits on the bars before `start`. Songs 1 and on keep their
  shapes.

  **Proof:** RED test — `src/engine/songForm.test.ts`: for each of the nine section types, `openSong` under a pin
  of that type lays a section of that type playing the pinned progression.

  **Acceptance criteria:**
  - [ ] Each of the nine types opens on a section of its own type, in a song 0 whose shape holds it: the opener
        for `intro`, `verse`, `chorus` and `outro`; another shape for a bridge and the four small sections.
  - [ ] From the opening section, `stepSong` lays the rest of song 0, its gap and song 1 in turn, and `forecast`
        equals what `stepSong` then lays.
  - [ ] An opened borrower has the groups its neighbour has out on the bar beside it.
  - [ ] With no pin, `openSong` and every existing case of it are unchanged (they pass unmodified).

  **Verification:**
  - [ ] `npx vitest run src/engine/songForm.test.ts` passes.

  **Dependencies:** Task 3.

  **Files:** `src/engine/songForm.ts`, `src/engine/songForm.test.ts`

  **Estimated scope:** S (one source file: song 0's shape, the opening index)

### Checkpoint A: the deal and the pin, pure
- [ ] `npm run build:types`, `npm run lint`, `npm test` clean (full suite; note backlog 66's worker timeout apart
      from a failing test).
- [ ] No pure module reads `debugParams.ts`: the pin reaches `songForm.ts` only through `SongEnv`.
- [ ] Reviewed with Crawford before Phase 2.

---

## Phase 2: The pin in the app, the chord line and the table path

- [ ] **Task 5: `robotSystems.ts`, `spawnSystem.ts`, `AudioEngine.ts` — the three callers hand the pin in**

  **Description:** Each caller that lays a section a robot or a note reads hands `getSongPin()` in on its
  `SongEnv`: `tickRobotLifecycle`; the engine's `sectionOn` and the chord read in `stepNotes`; and the start,
  where `generateSongStart`'s options gain `pin` and `spawnInitialRoster` passes it. So a pinned world starts on
  its pinned section with that section's groups out, and the tick, the notes and the chord all follow the pinned
  song. `spawnInitialRoster` hands each of `pinFaults` to `devWarn`, once a world.

  **Proof:** RED test — `src/systems/spawnSystem.songStart.test.ts`: a pinned start is the pinned section with its
  groups `Active`. `src/systems/robotSystems.test.ts`: with a pin read at boot, the tick writes a `Locale.song` of
  the pinned song. `src/engine/AudioEngine.test.ts`: the step's chord is a row of the pinned progression.

  **Acceptance criteria:**
  - [ ] A pinned world starts on its pinned section, the robots that section has out on its first bar `Active` and
        everyone else home; with no pin, on the opener's intro as today.
  - [ ] Under one pin the locale's song, the section the engine lays a bar ahead and the chord played are the same
        song's. Mutants: each of the three callers dropping the pin.
  - [ ] An unknown part is warned once at the start and changes nothing.
  - [ ] Nothing of the pin is written to the store, a save or a link: a pinned world's save diffs as the unpinned
        world's.

  **Verification:**
  - [ ] `npx vitest run src/systems/spawnSystem.songStart.test.ts src/systems/robotSystems.test.ts
        src/engine/AudioEngine.test.ts src/engine/AudioEngine.floor.test.ts` passes.
  - [ ] `npx vitest run src/App.test.tsx src/components/robot src/components/panels/screen/screens/RobotScreen.test.tsx`
        passes: the files that mock `utils/debugParams`.

  **Dependencies:** Task 4.

  **Files:** `src/systems/robotSystems.ts`, `src/systems/spawnSystem.ts`, `src/engine/AudioEngine.ts`, and the
  three test files

  **Estimated scope:** M (three callers, one line each, and the start's option)

- [ ] **Task 6: `hudLines.ts`, `AudioDebugHud.tsx` — the pin's tail and the chord line**

  **Description:** `HudWorld` gains `pin`, handed in by `AudioDebugHud.tsx` from `getSongPin()`. The song line
  reads the song through it and, on a section whose type is pinned, ends ` · pin <type>:<id>`. A new chord line
  sits under the song line: the chord's place in the progression, the progression's id, its row and the row's
  eight notes, as `chord 2/4 · lift · row 4 · G D B A B D A G`. In a break it prints the chord held, as
  `chord held · <id> · row N · <notes>`. A dash with no song, no measure or no coordinates.

  **Proof:** RED test — `src/components/debug/hudLines.test.ts`: the chord line in a section and in a break, and
  the song line in a pinned world.

  **Acceptance criteria:**
  - [ ] The chord line names the chord `chordRowAt` gives for the same measure, on a section's first bar, on a
        chord change, on a pass's first chord and in a break.
  - [ ] In a pinned world the song line names the pinned song's section and carries the pin's tail only on a
        section of a pinned type.
  - [ ] The song line with no tail still fits 52 columns (its case passes unmodified); the lines' order is
        pinned, old to new.

  **Verification:**
  - [ ] `npx vitest run src/components/debug` passes.

  **Dependencies:** Task 3.

  **Files:** `src/components/debug/hudLines.ts`, `src/components/debug/AudioDebugHud.tsx`,
  `src/components/debug/hudLines.test.ts`, `src/components/debug/AudioDebugHud.test.tsx`

  **Estimated scope:** S (one line added, one tail, one prop)

- [ ] **Task 7: `harmonySystem.test.ts`, `songTables.test.ts` — the tests that hold the tables as they grow**

  **Description:** Tests over the shipped tables, so a batch that breaks one fails (spec §5.1). In
  `harmonySystem.test.ts`: every row holds eight names, each a letter A to G with only sharps or flats after it;
  every row has four to six different notes (`pitchClass`); no two rows hold the same eight. The "holds twelve
  rows" case and the wrap case read `CHORD_ROW_COUNT`, so a new row moves neither; the twelve literal rows stay
  pinned as rows 0 to 11. In `songTables.test.ts`, whose `PROGRESSIONS` cases already follow the table: one more,
  that for every verse progression and every chorus progression other than it, a bridge progression other than both
  exists.
  No source changes.

  **Proof:** RED test where a case can fail first. The table passes these today, so each new case is proven by a
  hand-run mutant of the table, named in the commit: a row of seven names, a name `H`, a row of three different
  notes, a row copied, a bridge table tagged only with a verse's and a chorus's progressions.

  **Acceptance criteria:**
  - [ ] Each of the five mutants fails exactly the case written for it, and the table as shipped passes.
  - [ ] Adding a thirteenth row to the table (by hand, then taken out) fails no case.

  **Verification:**
  - [ ] `npx vitest run src/engine/harmonySystem.test.ts src/data/songTables.test.ts
        src/engine/companySeats.worlds.test.ts` passes.

  **Dependencies:** None.

  **Files:** `src/engine/harmonySystem.test.ts`, `src/data/songTables.test.ts`

  **Estimated scope:** S (two test files)

- [ ] **Task 8: `docs/reference/CATALOGUE_SHEET.md` — the writing sheet**

  **Description:** One new doc, as spec §1.15 lists it: the chord table (each row's number, name and eight notes);
  the progressions there are by section type against his count, and the places still open (15 today); what he can
  write and how long each type runs (§1.4's table); the voicing rule (§1.3's eight lines, with F and E minor 7
  worked); how to send a batch; how to pin one, with a link for each preset world, and a line that `end:` and
  `double` wait for branch two.

  **Proof:** Read — human review. No test file.

  **Acceptance criteria:**
  - [ ] Every row and progression on the sheet matches `HARMONY_PALETTES` and `PROGRESSIONS`, checked against a
        scratch print of both.
  - [ ] Every count by section type is the table's, and the open places add up to 15.
  - [ ] Each pin link opens the world it names on the dev server.

  **Verification:**
  - [ ] Manual review; links checked.

  **Dependencies:** Tasks 5, 6, 7.

  **Files:** `docs/reference/CATALOGUE_SHEET.md`

  **Estimated scope:** XS (docs only)

- [ ] **Task 9: `SONG_SYSTEM.md`, `HARMONY_SYSTEM.md`, `PROCEDURAL_GENERATION.md` — the deal, the pin and the path for a new chord**

  **Description:** `SONG_SYSTEM.md`: the deal under "The setlist and its draws"; the pin; the chord line under
  "Seeing it"; "Adding a row" follows the voicing rule and points at the sheet. `HARMONY_SYSTEM.md`: the voicing
  rule in place of "Row Design Guidelines"; a new chord is a row at the end; a struck row stays until the tidy; the
  count is no longer twelve by rule. `PROCEDURAL_GENERATION.md`: the setlist stream's new draws, and the song
  stream's draws without a progression a type. Every name is checked against the shipped source.

  **Proof:** Read — human review. No test file.

  **Acceptance criteria:**
  - [ ] Each doc's draws, names and examples match the code as Tasks 1 to 7 left it.
  - [ ] No doc says a world's songs are kept as they were: what a seed plays changed at Task 2 and changes with
        every batch.

  **Verification:**
  - [ ] Manual review, every documented name spot-checked against source; links and anchors checked.

  **Dependencies:** Tasks 2 to 7.

  **Files:** `docs/SONG_SYSTEM.md`, `docs/HARMONY_SYSTEM.md`, `docs/PROCEDURAL_GENERATION.md`

  **Estimated scope:** S (docs only)

- [ ] **Task 10: `CLAUDE.md`'s two lines, the spec's "As built", roadmap 101 and plan.md**

  **Description:** Two of Q10's reference lines belong to this branch: `docs/HARMONY_SYSTEM.md` (the count goes,
  the voicing rule comes in) and `docs/SONG_SYSTEM.md` (the deal and the pin). **Their wording is shown to
  Crawford before the commit** (spec §3, "ask first"). The spec gains an "As built" section for branch one; roadmap
  101 and plan.md's Stage 4 say branch one is built and waits on his checkpoint.

  **Proof:** Read — human review. No test file.

  **Acceptance criteria:**
  - [ ] The two CLAUDE.md lines are the words he approved, and no guardrail is touched.
  - [ ] "As built" lists every departure from the spec that Tasks 1 to 9 made.

  **Verification:**
  - [ ] Manual review; links checked.

  **Dependencies:** Task 9.

  **Files:** `CLAUDE.md`, `docs/specs/THE_CATALOGUE.md`, `docs/todo/roadmap.md`, `docs/todo/plan.md`

  **Estimated scope:** XS (docs only)

### Checkpoint B = branch one: he hears a pinned progression (stop)
- [x] `npm run build:types`, `npm run lint`, `npm test`, `npm run build` clean (full suite, production bundle).
- [x] Look, on the dev server with `?debug`, on Kryndara (`?seed=kr1nd4ra&x=12&y=68`): `&pin=chorus:lift` opens on
      a chorus playing `lift`, and the chord line names its rows as they change; `&pin=bridge:far-side` opens on a
      bridge; `&pin=verseOutro:pre-chorus` on a verse outro; with no pin the world opens on its intro. Recorded as
      seen or not seen in Results. (His look, 2026-12-07: Results, "Checkpoint B".)
- [x] A production build ignores `?pin=` (checked in the bundle, not served: Results, "Checkpoint B").
- [x] **Crawford pins a progression he knows and hears it where he asked for it.** Ear. **Stop here.** (Signed off
      2026-12-07: Results, "Checkpoint B".)
- [ ] His PR; branch one merges. His batches can begin.

---

## A batch's steps (not tasks)

Each batch is its own small change (spec §1.15, §6), on `catalogue/batch-N` from `main` after branch one is on it.

1. He sends chord names in a message, one progression a line, its section types first.
2. Claude matches each name to a row on the sheet; any other name is a new row at the end of `HARMONY_PALETTES`,
   voiced by the rule, its eight notes shown to him. Ids are plain kebab-case names unless he names one.
3. The rows and the progressions go into `harmonySystem.ts` and `songTables.ts`, with the sheet, the tables in
   `SONG_SYSTEM.md` and `HARMONY_SYSTEM.md`, and any pinned row the batch moves (re-pinned, named in the commit).
4. `npm run sketch:songs` is run for what the batch does to song lengths.
5. He pins each one in the real app and listens. What he corrects (a voicing, a chord, a tag, a strike) is changed
   on that branch. A struck chord's row stays in the table (A3).
6. He opens the PR. One batch, one PR.

**Proof:** his listen, each progression pinned once. The table tests (Task 7) and the full suite pass. A batch gets
no test of its own (spec §3: a batch's table rows have no behaviour to test, and its proof is his listen).

---

## Branch two: `feature/catalogue-endings`

## Phase 3: The break, the roll and the ending chorus, pure

- [ ] **Task 11: `constants/index.ts`, `types/song.ts`, `songForm.ts` — the break**

  **Description:** `GAP_SECONDS` (5) and `GAP_BARS_MIN` (2) take the place of `GAP_SECONDS_MIN` and
  `GAP_SECONDS_MAX`. `gapBars(bpm)` is `max(GAP_BARS_MIN, round(GAP_SECONDS × bpm ÷ 240))`, and `layFresh` lays
  every gap with it. `Song.gapSeconds` and the gap's draw go, and `sameSong` no longer reads it. Song fixtures in
  the test files lose the field.

  **Proof:** RED test — `src/engine/songForm.test.ts`: the break's bars at 20, 48, 60, 71, 72, 100, 120, 160 and
  200 BPM are spec §1.7's (2, 2, 2, 2, 2, 2, 3, 3, 4), and a laid gap has them.

  **Acceptance criteria:**
  - [ ] A song has no gap of its own: every song's break at one tempo is the same length.
  - [ ] `src/systems/robotSystems.test.ts`: a robot out on a song's last bar and in the next song's first group is
        `Active` on that song's first bar at 60 BPM. It passes on the old gap too, so it is proven by the mutant
        `GAP_BARS_MIN` 1.
  - [ ] The always-on sim rows hold at 60 and 120 BPM: somebody out on every bar of a section, nobody in a break.
  - [ ] The too-few-songs case still throws (its mocked constants lose the two gap keys).

  **Verification:**
  - [ ] The song files pass, each moved pin named old to new.

  **Dependencies:** Checkpoint B (branch one on `main`).

  **Files:** `src/constants/index.ts`, `src/types/song.ts`, `src/engine/songForm.ts`, `src/engine/songForm.test.ts`,
  `src/systems/robotSystems.test.ts`, and the test files whose `Song` fixtures lose the field

  **Estimated scope:** M (three source files; fixtures in three test files)

- [ ] **Task 12: `songForm.ts`, `types/song.ts` — a song's ending, and the ending chorus in the song**

  **Description:** `SongEnding`, `Song.ending` and `SongSection.ending` as spec §4 has them. A song's stream takes
  one more draw, after its sections', for its ending, on `ENDING_ODDS` (outro, thin and fade laid end to end: 0.7,
  0.15, 0.15). The opener takes the draw and is always `outro`. Under `thin` or `fade` the shape's last section,
  its outro, is replaced by the ending chorus: a `chorus` on the song's chorus progression, marked with its kind,
  its passes from `endingPasses(kind, chords)`: `max(2, round(ENDING_THIN_CHORDS ÷ chords))` or the same on
  `ENDING_FADE_CHORDS` (16 and 12). `sameSong` reads the ending. Until Task 15 the ending chorus is laid as any
  chorus is.

  **Proof:** RED test — `src/engine/songForm.test.ts`: `endingPasses` for progressions of 4, 5 and 8 chords gives
  spec §1.10's table (4, 3, 2 thinning; 3, 2, 2 fading), and a song with a fade ending ends on a chorus.

  **Acceptance criteria:**
  - [ ] Over many keys the three endings fall in the odds' shares, inside a stated tolerance; the opener is always
        plain; a song that comes round again has the same ending.
  - [ ] A song with a fade ending has its shape's sections in order with a chorus in the outro's place, on the
        song's own chorus progression; a plain song is its shape, as today.
  - [ ] `chordRowAt` goes round the chorus's rows through the ending chorus and holds its last row in the break.
  - [ ] Mutant: the roll keyed on the song's number, not its place.

  **Verification:**
  - [ ] The song files pass. The cases that hold a song to its shape and its choruses to one pass count are
        re-pinned, named in the commit.

  **Dependencies:** Task 11.

  **Files:** `src/constants/index.ts`, `src/types/song.ts`, `src/engine/songForm.ts`, `src/engine/songForm.test.ts`

  **Estimated scope:** M (the draw, the section swap, the passes)

- [ ] **Task 13: `songForm.ts`, `types/song.ts` — the doubled chorus**

  **Description:** A song's stream takes one more draw, after its ending's. The last chorus of a song plays twice
  its passes, marked `doubled`, when the draw is under `DOUBLE_CHORUS_ODDS` (0.25), the song is not the opener, its
  ending is the plain outro, and its shape has two choruses or more. Nothing else of the chorus changes: it is laid
  as any section is.

  **Proof:** RED test — `src/engine/songForm.test.ts`: somewhere on the grid a song's last chorus is marked
  `doubled` and has twice its first chorus's passes.

  **Acceptance criteria:**
  - [ ] The opener never doubles; a song with a fade ending never doubles; `back-to-verse` never doubles.
  - [ ] Of the songs that can, about one in four doubles, inside a stated tolerance; a song that comes round again
        is the same song.
  - [ ] A doubled chorus's laid section has twice the bars of the song's first chorus at the same tempo.
  - [ ] Mutant: the first chorus doubled.

  **Verification:**
  - [ ] The song files pass, each moved pin named.

  **Dependencies:** Task 12.

  **Files:** `src/constants/index.ts`, `src/types/song.ts`, `src/engine/songForm.ts`, `src/engine/songForm.test.ts`

  **Estimated scope:** S (one draw, one flag)

- [ ] **Task 14: `sectionGroups.ts` — `endingGroups`, who an ending chorus has out**

  **Description:** `endingGroups(before, kind, start, bars, hold)`: the groups `before` has out on its last bar,
  each with its order, its weight and its `own`, and no fade in. Under `fade` each is out for the whole section.
  Under `thin` the group in front is, and group *k* of *G* (0 in front) plays through chord
  `round(chords × (G − k) ÷ G)`, at least one, where `chords` is `bars ÷ hold`: so the last laid leaves first, each
  on a chord change, evenly spaced. Pure. No caller yet.

  **Proof:** RED test — `src/engine/sectionGroups.test.ts`: with one to four groups on a 16-chord ending at holds
  of 1, 2 and 4, the leaves are spec §1.11's table (4, 8, 12, 16; 5, 11, 16; 8, 16; 16).

  **Acceptance criteria:**
  - [ ] Thinning: the group in front has the whole section; each group behind ends on the last bar of a chord; the
        last laid leaves first.
  - [ ] Fading: every group has the whole section.
  - [ ] A group that had left `before` partway is not in it; each group's robots are a copy.
  - [ ] Mutants: the group in front leaving first; a leave off a chord change.

  **Verification:**
  - [ ] `npx vitest run src/engine/sectionGroups.test.ts` passes.

  **Dependencies:** None.

  **Files:** `src/engine/sectionGroups.ts`, `src/engine/sectionGroups.test.ts`

  **Estimated scope:** S (one pure function)

- [ ] **Task 15: `songForm.ts`, `types/song.ts` — the ending chorus laid, and the break after a fade**

  **Description:** `LaidSection` gains `ending` and `faded`. `layFresh` lays an ending chorus as a borrower of the
  section before it: that section laid beside it at the tempo and the roster now, its groups through
  `endingGroups`, its take, and a map of two points from that section's last point, down to `ENDING_THIN_TO` (10)
  under `thin` (flat where that point is already lower) and flat under `fade`. The song's maps are laid over the
  sections before the ending, so `sectionMapsOf` is handed the song without it. The gap of a song whose ending is
  `fade` is laid `faded`.

  **Proof:** RED test — `src/engine/songForm.test.ts`: a laid ending chorus has the groups the section before it
  has out on its last bar, that section's take, and its kind.

  **Acceptance criteria:**
  - [ ] A thinning ending's map runs from the last point of the section before to 10, flat where that point is
        under 10; a fading one's is flat at it.
  - [ ] The sections before an ending have the maps the same song has with its last section taken away.
  - [ ] The break after a `fade` is `faded`; after a `thin` or a plain outro it is not. A laid section still
        round-trips through `JSON.stringify`.
  - [ ] `src/engine/sectionGroups.test.ts`: `partsAt` on a thinning ending gives each group a fullness that falls
        with the rating, and a group that has left reads the nearer end of its spell.

  **Verification:**
  - [ ] The song files pass, each moved pin named.

  **Dependencies:** Tasks 12, 14.

  **Files:** `src/types/song.ts`, `src/engine/songForm.ts`, `src/engine/songForm.test.ts`,
  `src/engine/sectionGroups.test.ts`

  **Estimated scope:** M (the laid ending, its map, the song's maps without it)

- [ ] **Task 16: `sectionGroups.ts` — `songShareOn`, the song's share on a bar**

  **Description:** `songShareOn(section, measure)` gives the song's share of every bus at the bar's start and at
  its end. On bar *b* of *N* of a `fade` ending (counting from 0): `(1 − b ÷ N)` to the power `ENDING_FADE_CURVE`
  (2), and the same at *b* + 1. In a `faded` break, 0 and 0. Anywhere else, 1 and 1. A measure before a fade's
  first bar reads 1 and 1, one past its last 0 and 0. Pure: the laid section and the measure.

  **Proof:** RED test — `src/engine/sectionGroups.test.ts`: on a master fade the share is 1 at the first bar's
  start and 0 at the last bar's end.

  **Acceptance criteria:**
  - [ ] On a master fade each bar's end is the next bar's start, and the share falls on every bar; at a power of 2
        it is a quarter halfway through.
  - [ ] 1 and 1 in a verse, a plain outro, a thinning ending and the break after each.
  - [ ] 0 and 0 through the break after a master fade, and 1 and 1 on the next song's first bar.

  **Verification:**
  - [ ] `npx vitest run src/engine/sectionGroups.test.ts` passes.

  **Dependencies:** Task 15.

  **Files:** `src/constants/index.ts`, `src/engine/sectionGroups.ts`, `src/engine/sectionGroups.test.ts`

  **Estimated scope:** XS (one pure function, one constant)

- [ ] **Task 17: `songForm.ts` — the pin's `end:` and `double`**

  **Description:** The form now reads the two parts Task 3 carried. `end:outro`, `end:thin` or `end:fade` gives
  every song that ending, the opener included; an ending that is none of the three is ignored and joins
  `pinFaults`. `double` doubles the last chorus of every song with two choruses, the opener included. Both pinned
  give both. A world whose pin's first part is `end` opens on the section before song 0's last; one whose first
  part is `double` on the doubled chorus; where song 0 has neither, on what the next part names, then on its first
  section.

  **Proof:** RED test — `src/engine/songForm.test.ts`: under `end:fade` every song of a world ends on a fading
  ending chorus, the opener included.

  **Acceptance criteria:**
  - [ ] A pinned ending and a pinned double apply to every song that can have them; `end:outro` gives every song
        its plain outro.
  - [ ] `openSong` under `end:thin` lays the opener's last chorus, and the next section `stepSong` lays is the
        ending chorus; under `double` it lays the doubled chorus.
  - [ ] An env with no pin gives what the key rolls, before and after a pinned read of the same key.
  - [ ] `end:loud` changes nothing and is named by `pinFaults`.

  **Verification:**
  - [ ] `npx vitest run src/engine/songForm.test.ts src/systems/spawnSystem.songStart.test.ts` passes.

  **Dependencies:** Tasks 13, 15.

  **Files:** `src/engine/songForm.ts`, `src/engine/songForm.test.ts`

  **Estimated scope:** S (the pinned roll, two opening rules)

### Checkpoint C: the break, the roll and the ending chorus
- [x] `npm run build:types`, `npm run lint`, `npm test` clean (full suite). (Not run at Phase 3's end; Checkpoint D's
      and E's full runs stand for it: Results, "Checkpoint C".)
- [x] `songForm.ts`, `songMap.ts` and `sectionGroups.ts` read no store, no clock, no Tone, no GSAP and no
      `debugParams.ts`. (Their imports read 2026-12-07: Results, "Checkpoint C".)
- [x] Look, on the dev server with `?debug`: `&pin=end:thin` opens on the last chorus and the song line's `out`
      count steps down through the ending; nobody is out in the break; the next song starts. The sound does not
      fade yet under `end:fade` (Phase 5). Recorded in Results. (Seen at Gate B with the fade built, not before Phase 4.)
- [x] Reviewed with Crawford before Phase 4. (Not before Phase 4: signed off 2026-12-07 with every open gate.)

---

## Phase 4: The lifecycle and the numbers

- [ ] **Task 18: the endings and the break through the tick, end to end**

  **Description:** Tests only: no lifecycle code is planned (Architecture Decisions). Each case drives a world
  through the pin (`end:thin`, `end:fade`), which opens it one chorus before its ending. **If a case fails for a
  reason inside the docking machine, the recall lead or the station fade, stop and ask** (spec §3).

  **Proof:** RED test where a case fails first; a case that passes on its first run is proven by a hand-run
  mutant, named in the commit.

  **Acceptance criteria:**
  - [ ] `src/systems/robotSystems.test.ts`, a thinning ending: each group is recalled the lead before its own last
        bar and lands `Docked` on the bar line after it, the others playing on; the group in front on the song's
        last; nobody is out in the break.
  - [ ] The same file, a master fade: every robot out is recalled the lead before the song's last bar and lands
        `Docked` on the bar line after it.
  - [ ] The prove-it: the live tick equals one `replayLifecycle` through an ending of each kind and the break.
  - [ ] `src/systems/workLoop.integration.test.ts`: the real tick into the real work loop and station fade through
        a thinning ending at 60 and 200 BPM; each group's sound ends on its own bar line.
  - [ ] `src/systems/lifecycleSim.test.ts`: the always-on rows hold at 60 and 120 BPM with the endings in.

  **Verification:**
  - [ ] `npx vitest run src/systems/robotSystems.test.ts src/systems/workLoop.integration.test.ts
        src/systems/lifecycleSim.test.ts` passes.

  **Dependencies:** Tasks 11, 17.

  **Files:** the three test files

  **Estimated scope:** M (three test files, no source)

- [ ] **Task 19: `sectionGroups.worlds.test.ts` — the worlds sweep of the endings**

  **Description:** The sweep gains every ending chorus of the opener and one setlist of the 121 worlds at 25, 60,
  100 and 160 BPM, and each world again under `end:thin` and under `end:fade`, so every world lays both kinds
  whatever it rolled. The sweep's cases that hold a section's own group in front read an ending as a borrower.

  **Proof:** RED test where a case fails first; otherwise a hand-run mutant for each, named in the commit.

  **Acceptance criteria:**
  - [ ] In every ending chorus the group in front is out to the last bar, and every spell ends on a chord change.
  - [ ] No world lays more groups in an ending than its song has, and no robot comes out for one.
  - [ ] On every bar of every master fade and the break after it the share is from 0 to 1 and never rises.
  - [ ] Not vacuous: the sweep counts the endings of each kind it read, and each count is over a stated floor.

  **Verification:**
  - [ ] `npx vitest run src/engine/sectionGroups.worlds.test.ts` passes; its time alone is noted in the commit
        (about 10 seconds today).

  **Dependencies:** Tasks 16, 17.

  **Files:** `src/engine/sectionGroups.worlds.test.ts`

  **Estimated scope:** S (one test file)

- [ ] **Task 20: `src/systems/catalogueRun.ts` — the run's tallies: the deal, the roll and the lengths**

  **Description:** A new module beside `busyRun.ts`. `tallyCatalogueRun(worlds)` reads `runSongSim`'s worlds at
  one tempo and gives: **the deal** (in each setlist the songs that share a progression, by section type, and how
  many of each type's progressions a world plays); **the roll** (the share of songs with each ending and with a
  doubled chorus, and the share of worlds that play no fade ending); **the lengths** (each whole song's seconds by
  shape and by ending, shortest, median and longest, and the share inside 2 to 7 minutes).
  `formatCatalogueReport(rows)` prints them as markdown tables. Pure: the frames and the songs, nothing else.

  **Proof:** RED test — `src/systems/catalogueRun.test.ts`: a hand-built trace of three songs, one plain, one
  doubled and one with a fade ending, gives rows worked out by hand.

  **Acceptance criteria:**
  - [ ] Each row of the hand trace is the number worked out by hand in the test's comment.
  - [ ] Two worlds at two tempos throw, as `tallySongRun` does; no world gives no row.
  - [ ] The report holds every row and reads no store.

  **Verification:**
  - [ ] `npx vitest run src/systems/catalogueRun.test.ts` passes.

  **Dependencies:** Tasks 13, 15.

  **Files:** `src/systems/catalogueRun.ts`, `src/systems/catalogueRun.test.ts`

  **Estimated scope:** S (one new module, pure)

- [ ] **Task 21: `catalogueRun.ts` — the tallies: the endings in seconds, and the break**

  **Description:** The rows the ear gate is read against. **The endings:** the ending chorus's seconds by kind;
  for a thinning ending, the seconds between one group's leave and the next and the robots out at each stage; for
  a master fade, the seconds everyone is still at work before the recall. **The break:** its bars and seconds, and
  of the songs' first bars after it, those thin (a robot the section has out not yet `Active`) and those empty
  (nobody `Active`). The first-bar count moves here from `songRun.harness.ts`'s `firstBars`.

  **Proof:** RED test — `src/systems/catalogueRun.test.ts`: the hand trace gains a thinning ending of three groups
  and a one-bar break before a song whose first group is late; each row is worked out by hand.

  **Acceptance criteria:**
  - [ ] The thinning rows count a stage for each leave, and the robots out at each.
  - [ ] A first bar with one robot late is thin and not empty; one with nobody `Active` is both.
  - [ ] The report prints the new rows under the first three.

  **Verification:**
  - [ ] `npx vitest run src/systems/catalogueRun.test.ts` passes.

  **Dependencies:** Task 20.

  **Files:** `src/systems/catalogueRun.ts`, `src/systems/catalogueRun.test.ts`

  **Estimated scope:** S (more rows in the same module)

- [ ] **Task 22: `busyRun.ts` — the busy run reads an ending apart**

  **Description:** `tallyBusyRun`'s rows that compare a song's first and last chorus, place its highest rating and
  count its joins and leaves partway leave the ending chorus out: it is outside the song map, and its leaves are
  the ending's own. A new count says how many endings of each kind the run read. Without this, How busy's "last
  chorus fuller" number would move for a reason that is not its own.

  **Proof:** RED test — `src/systems/busyRun.test.ts`: a song with a thinning ending counts its last real chorus as
  its last, and its ending's leaves are not leaves partway.

  **Acceptance criteria:**
  - [ ] On a run with no ending the rows are what they are today (the existing cases pass unmodified).
  - [ ] The endings are counted by kind.

  **Verification:**
  - [ ] `npx vitest run src/systems/busyRun.test.ts` passes.

  **Dependencies:** Task 15.

  **Files:** `src/systems/busyRun.ts`, `src/systems/busyRun.test.ts`

  **Estimated scope:** XS (one filter, one count)

- [ ] **Task 23: `scripts/sketch/songRun.harness.ts` — the catalogue's rows, and the runs**

  **Description:** The harness's tempos gain 48, 71 and 72 (A19: the break's edges), and it prints
  `formatCatalogueReport` under the song run. Its worked-table check reads songs with a plain outro and no doubled
  chorus; the rest are printed by ending in the new rows. Its own `firstBars` goes (Task 21 holds the count).
  `npm run sketch:songs` is run, then `npm run sketch:busy` for the rows a longer last chorus and a falling ending
  move. The tables go into Results under "Gate A", beside spec §5.5's measured criteria, each marked met or missed.

  **Proof:** Run — `npm run sketch:songs` and `npm run sketch:busy`, their output in Results. No test: a harness
  prints, it asserts nothing.

  **Acceptance criteria:**
  - [ ] Results holds every row of spec §5.3's song run: the deal, the roll, the lengths, the endings in seconds,
        the break, and the loop sim again at 20, 110 and 200 BPM.
  - [ ] Each measured line of §5.5 is stated beside its bar: no first bar after a break thin or empty at any tempo;
        0 late members and 0 turn-backs, or the difference flagged; the share of songs over 7 minutes called out.
  - [ ] What Q2 and Q5 are read against is called out: the first bars under a floor of two bars, and the share of
        worlds that play no fade ending.

  **Verification:**
  - [ ] Both commands run to the end with no error; `npm test` runs neither.

  **Dependencies:** Tasks 18, 19, 21, 22.

  **Files:** `scripts/sketch/songRun.harness.ts`, `docs/tasks/THE_CATALOGUE.md` (Results)

  **Estimated scope:** S (one harness, the tables)

### Checkpoint D = Gate A: the numbers (stop)
- [ ] `npm run build:types`, `npm run lint`, `npm test` clean (full suite).
- [ ] Results holds Gate A's tables and each §5.5 number against its bar.
- [x] **Crawford reads the run** and keeps or moves the first cuts of spec §7.3: the break's floor, the endings'
      odds, the doubled chorus's odds, the two ending lengths, where a thinning ending's rating ends, the curve.
      With it he reads Q2 (the break under 72 BPM) and Q5 (rolled or dealt) against the numbers, and anything over
      7 minutes. Nothing is heard as intended yet: the master fade is not on the bus. **Stop here.**

- [x] **Task 24: his picks, pinned** (2026-12-06: he moved nothing; Results, "Gate A decisions")

  **Description:** Each number Gate A moved is changed where it lives (`constants/index.ts`), the tests that pin
  it are re-pinned old to new, and both runs are made again. His words and the new tables go into Results under
  "Gate A decisions" and into spec §7.3. If he moves nothing, this task records that and re-runs nothing. A change
  of kind (the endings dealt, a floor of one bar, robots sent home a bar early) is a new task written here before
  it is built; the last of those is "ask first" (spec §3).

  **Proof:** RED test for each moved number that a test pins (the test is moved first and fails on the old
  number). Run for the rest.

  **Acceptance criteria:**
  - [x] Every number in Results' "Gate A decisions" is the number in the code.
  - [x] The worlds sweep and the always-on sim rows hold on the moved numbers (none moved).

  **Verification:**
  - [x] `npx vitest run src/engine src/systems` passes (nothing moved: Checkpoint E's full suite stands).
  - [x] `npm run sketch:songs` run again, its tables in Results (nothing moved: not re-run, Gate A's tables stand).

  **Dependencies:** Gate A.

  **Files:** `src/constants/index.ts` and the tests his picks touch; `docs/specs/THE_CATALOGUE.md`,
  `docs/tasks/THE_CATALOGUE.md`

  **Estimated scope:** S (numbers and their pins)

---

## Phase 5: The fade on the bus, the overlay and the runs

- [ ] **Task 25: `busLifts.ts` — the song's share, kept**

  **Description:** `takeSongShare(at, share)` keeps one number for the world: the bar's two shares read at the
  step's end, `start + (end − start) × step ÷ 16`, as a group's fade is read. It hands back whether the share
  moved, flagged when it rose. `songShareOf()` reads it, 1 until one is taken. `clearBusLifts` puts it back to 1
  with the world. A function of the two shares and the step alone: no clock.

  **Proof:** RED test — `src/engine/audioEngine/busLifts.test.ts`: across a bar of 1 to 0.75 the share falls step
  by step to 0.75 on step 16.

  **Acceptance criteria:**
  - [ ] A bar of 1 and 1 after a bar of 1 and 1 moves nothing; a bar of 0 and 0 holds 0; 1 after 0 is a rise.
  - [ ] The same shares and step give the same number whatever was taken before (a jump reads what playing to it
        reads).
  - [ ] `clearBusLifts` puts it back to 1.

  **Verification:**
  - [ ] `npx vitest run src/engine/audioEngine/busLifts.test.ts` passes.

  **Dependencies:** Task 16.

  **Files:** `src/engine/audioEngine/busLifts.ts`, `src/engine/audioEngine/busLifts.test.ts`

  **Estimated scope:** XS (one number, two functions)

- [ ] **Task 26: `AudioEngine.ts` — every bus reads the song's share**

  **Description:** `MeasureRead` gains `share`, from `songShareOn` on the section the measure falls in (1 and 1
  with no song). `takeBusLifts` takes it each step from the same read, and when it moves every robot with a voice
  and no station fade joins the step's moved set, so `writeBusLifts` writes each bus once, as it does a lift.
  `busGainTarget` multiplies `songShareOf()` in. Under `?floor=off` the lifts and the levels are dropped as today
  and the share is still taken, so the step's early return moves below the world's read. The master gain is not
  touched.

  **Proof:** RED test — `src/engine/AudioEngine.floor.test.ts`: on a bar of a master fade every voiced robot's bus
  target is its regular target times the share, and it falls across the bar.

  **Acceptance criteria:**
  - [ ] A robot in no laid group fades with the rest. Mutant: the share on laid robots only.
  - [ ] The master gain is never written by a fade's step, and a Volume move in mid-fade lands on it alone.
        Mutant: the share written to the master gain.
  - [ ] A robot's own Volume edit, a Solo and a Highlight in mid-fade each multiply with the share.
  - [ ] Under `?floor=off` the share is still in, and the floor's existing cases pass unmodified.

  **Verification:**
  - [ ] `npx vitest run src/engine/AudioEngine.floor.test.ts src/engine/AudioEngine.test.ts
        src/engine/audioEngine` passes, with every test file that mocks `AudioEngine` or `busLifts`.

  **Dependencies:** Task 25.

  **Files:** `src/engine/AudioEngine.ts`, `src/engine/AudioEngine.floor.test.ts`, `src/engine/AudioEngine.test.ts`

  **Estimated scope:** M (the read, the step, the target)

- [ ] **Task 27: `AudioEngine.ts` — the fade's edges: the break, the next song, a new voice**

  **Description:** What happens where a master fade meets something else. Through the `faded` break every bus
  target is 0. On the next song's first step the share's rise is written as a point at the tick's time, before the
  step's note, so the first note is at its regular level. A voice built in mid-fade is built at the share (it is
  built at `busGainTarget`). A robot with a station fade recorded is left to it. `killAll` clears the share with
  the world.

  **Proof:** RED test — `src/engine/AudioEngine.floor.test.ts`: on the first step after a `faded` break the bus is
  set to its regular level as a point, not a ramp.

  **Acceptance criteria:**
  - [ ] The target is 0 on every step of the break after a master fade. Mutant: the break after a fade at 1.
  - [ ] A voice built on a fade's bar starts at the share; a robot on its station fade is not written.
  - [ ] A world change in mid-fade starts the new world at a share of 1.
  - [ ] The engine a bar ahead of the tick lays the same ending and the same `faded` break the tick then lays.

  **Verification:**
  - [ ] `npx vitest run src/engine/AudioEngine.floor.test.ts src/engine/AudioEngine.test.ts` passes.

  **Dependencies:** Task 26.

  **Files:** `src/engine/AudioEngine.ts`, `src/engine/AudioEngine.floor.test.ts`

  **Estimated scope:** S (one point write; the rest is cases)

- [ ] **Task 28: `hudLines.ts` — the song line's tails**

  **Description:** The song line says what the song rolled, where it applies (spec §1.14): ` · x2` on a doubled
  chorus, ` · end thin` on a thinning ending, ` · end fade NN` on a master fade with its share at the bar's start
  in percent. A pinned ending or doubling is marked as the pinned type is, ` · pin end:fade` or ` · pin double`,
  after the tail it caused. A tailed line may run past 52 columns; the overlay wraps it.

  **Proof:** RED test — `src/components/debug/hudLines.test.ts`: the song line on a doubled chorus, a thinning
  ending and a master fade with its share.

  **Acceptance criteria:**
  - [ ] Each of the spec's four example lines is printed for the state it describes.
  - [ ] The share printed is `songShareOn`'s for the bar, rounded: 100 on the first bar, 25 halfway.
  - [ ] A plain section's line is what it is today (its cases pass unmodified).

  **Verification:**
  - [ ] `npx vitest run src/components/debug` passes.

  **Dependencies:** Tasks 13, 16, 17.

  **Files:** `src/components/debug/hudLines.ts`, `src/components/debug/hudLines.test.ts`

  **Estimated scope:** XS (three tails)

- [ ] **Task 29: the cost and the browser runs**

  **Description:** One measurement and a set of looks, written into Results under "Task 29".
  - **The cost** (A18: reported, no bar): a headless probe on the dev server under `&pin=end:fade` wraps
    `processMelodyStep` and times a step on a master fade with twelve robots sounding, beside a step of the chorus
    before it. In µs and as a share of a step at 200 BPM. One run at a time, both in one session.
  - **In the browser,** `?debug` on, on Kryndara (12, 68): `&pin=end:thin` and `&pin=end:fade`, each watched from
    the chorus before to the next song's first bars; `&pin=double`; a type pin for a bridge and for a small
    section. Then, on each ending: a power off and on; a tempo drag (backlog 98's drag among them); a Volume move
    and a mute; a robot moved between companies.
  - **The listen links** for Gate B: the three preset worlds under each pin, and the address for a phone
    (`npx vite --host`).

  **Proof:** Run and Look. No test.

  **Acceptance criteria:**
  - [ ] Results holds the cost in µs and as a share.
  - [ ] Each browser run is recorded as seen or not seen, with what was found. Anything found is recorded, not
        fixed, unless it is a bug in a task above. Backlog 98 is recorded as seen or not seen on an ending.
  - [ ] No robot stops sounding before it is docked, in either ending, and no console error in any run.

  **Verification:**
  - [ ] The dev server is stopped and its port freed after the runs.

  **Dependencies:** Tasks 27, 28.

  **Files:** `docs/tasks/THE_CATALOGUE.md` (Results); the probes are scratch files, not committed

  **Estimated scope:** S (the runs)

### Checkpoint E = Gate B: the listen (stop)
- [x] `npm run build:types`, `npm run lint`, `npm test`, `npm run build` clean (full suite, production bundle).
- [x] Results holds Task 29's numbers and runs.
- [x] **Crawford listens,** on `feature/catalogue-endings` before the merge: numbers first, then his ear, then one
      phone. **It passes if a thinning fade sounds like a song thinning out and not like robots dropping out, the
      start of a master fade cannot be picked out, the sound is gone as the last robot docks, the next song starts
      whole after the break, and a doubled chorus does not outstay its welcome.** With it, by ear: the odds, the
      two lengths, the curve and the break. **Stop here.** Record only what he names.

- [x] **Task 30: what he moved, pinned** (2026-12-06: he moved nothing; Results, "Gate B")

  **Description:** Each thing Gate B moved is changed where it lives, RED first where a test pins it, and his
  words go into Results under "Gate B". A change of kind (the fade on a new node at the output, a thinning fade
  robot by robot, any change to the docking machine) is "ask first" and a new task with its own tests, written
  here before it is built. If he moves nothing, this task records that.

  **Proof:** RED test for each moved behaviour; Run for a moved number no test pins.

  **Acceptance criteria:**
  - [x] Every item in Results' "Gate B" is in the code or recorded as left.
  - [x] The full suite passes on what he moved (none moved).

  **Verification:**
  - [x] `npm test` passes (nothing moved: Checkpoint E's full suite stands).

  **Dependencies:** Gate B.

  **Files:** whichever his answers touch; `docs/tasks/THE_CATALOGUE.md` (Results)

  **Estimated scope:** S, unless an ending changes kind

---

## Phase 6: The docs

Every doc task spot-checks each name it writes against the shipped source, not against this plan.

- [ ] **Task 31: `SONG_SYSTEM.md`, `PROCEDURAL_GENERATION.md`, `CATALOGUE_SHEET.md` — the roll, the endings and the break**

  **Description:** `SONG_SYSTEM.md`: a song's roll, the doubled chorus, the ending chorus and its two kinds, the
  break in bars with its table, the pin's `end:` and `double`, the song line's tails, the runs' new rows.
  `PROCEDURAL_GENERATION.md`: a song's two new draws and the gap's going. The sheet: the line that said `end:` and
  `double` wait is replaced by how to use them.

  **Proof:** Read — human review. No test file.

  **Acceptance criteria:**
  - [ ] Every number is the code's after Tasks 24 and 30, and every name matches the source.
  - [ ] No doc says a world's sound is kept as it was.

  **Verification:**
  - [ ] Manual review; links and anchors checked.

  **Dependencies:** Task 30.

  **Files:** `docs/SONG_SYSTEM.md`, `docs/PROCEDURAL_GENERATION.md`, `docs/reference/CATALOGUE_SHEET.md`

  **Estimated scope:** S (docs only)

- [ ] **Task 32: `ROBOT_LIFECYCLE.md`, `AUDIO_SYSTEM.md` — the endings in the lifecycle, the fade on the bus**

  **Description:** `ROBOT_LIFECYCLE.md`: groups home one after another in a thinning ending, the fleet home under
  a master fade, the break of two bars and why a robot needs two. `AUDIO_SYSTEM.md`: the song's share on every
  bus, what it multiplies with, that the master gain stays the Volume control's, the user's hands during a fade
  (spec §1.13's table).

  **Proof:** Read — human review. No test file.

  **Acceptance criteria:**
  - [ ] Each rule is stated as the code has it, with the function that holds it named.
  - [ ] What Task 29 found and left is said where a reader would look for it.

  **Verification:**
  - [ ] Manual review; links and anchors checked.

  **Dependencies:** Task 30.

  **Files:** `docs/ROBOT_LIFECYCLE.md`, `docs/AUDIO_SYSTEM.md`

  **Estimated scope:** S (docs only)

- [ ] **Task 33: `CLAUDE.md`'s lines, the spec's "As built", roadmap 101 and plan.md**

  **Description:** Three of Q10's reference lines belong to this branch: `docs/SONG_SYSTEM.md` again (a song's
  ending and doubled chorus, the break), `docs/AUDIO_SYSTEM.md` (the master fade on the bus) and
  `docs/ROBOT_LIFECYCLE.md` (the endings). **Their wording is shown to Crawford before the commit.** The spec's
  "As built" gains branch two: his answers at both gates, every departure, what was found and left. Roadmap 101
  gains Shipped and Open; plan.md's Stage 4 says built, with Gate C still to come.

  **Proof:** Read — human review. No test file.

  **Acceptance criteria:**
  - [ ] The three CLAUDE.md lines are the words he approved, and no guardrail is touched.
  - [ ] "As built" answers each of this plan's Open Questions as built or as left.

  **Verification:**
  - [ ] Manual review; links checked.

  **Dependencies:** Tasks 31, 32.

  **Files:** `CLAUDE.md`, `docs/specs/THE_CATALOGUE.md`, `docs/todo/roadmap.md`, `docs/todo/plan.md`

  **Estimated scope:** XS (docs only)

### Checkpoint: Complete (branch two)
- [x] `npm run build:types`, `npm run lint`, `npm test`, `npm run build` all clean (Checkpoint E's run at f0458e04;
      no code has changed since: Results, "Checkpoint Complete").
- [x] Spec §5.5's tested lines hold, each named with its test: the same world plays the same songs, endings and
      doubled choruses whichever is asked first; a pinned type, ending or doubled chorus is what plays, and off the
      dev server the query changes nothing; the break's bars; every group of a thinning fade home on a chord
      change, the group in front last; every bus down to 0 across a master fade, never rising, the master gain
      unwritten; no robot silent before it is docked.
- [x] Docs reflect the shipped code, every documented name spot-checked against source.
- [x] Any look or listen not done in this session is flagged here, never skipped without a word.
- [x] Ready for his PR. **Branch two does not merge before Gate B** (spec §3): Gate B passed 2026-12-06.

---

## Phase 7: After both branches and his batches are on `main`

### Gate C: the catalogue (stop)
- [x] Every progression in the table has passed his ear once, pinned (each batch's own listen). (The twelve of
      today: signed off 2026-12-07. No batch was written: Results, "Gate C".)
- [x] **Crawford listens to the three preset worlds for twenty minutes each,** with whatever they draw: Kryndara
      (12, 68), Vessport Null (−84, 131), Halcyon Drift (143, −57). If they hold on fewer than 28 progressions he
      may stop; if 28 still sounds samey he writes more for the type that is thin. **Stop here.** (Signed off
      2026-12-07 on the twelve: Results, "Gate C".)

- [ ] **Task 34: the tidy of unused chord rows (at his word)**

  **Description:** "Ask first" (spec §3, A3): built only when Crawford says the catalogue is settled. The rows of
  `HARMONY_PALETTES` that no progression names are removed, the rest renumbered once, and every progression's rows
  moved with them. The sheet and the two docs' tables follow.

  **Proof:** Run — a scratch print of every progression's chords as note names, taken before and after, is the
  same list. The table tests (Task 7) and the full suite pass; the pinned literal rows are re-pinned, named.

  **Acceptance criteria:**
  - [ ] Every progression plays the same eight notes a chord after the tidy as before it.
  - [ ] No row is left that no progression names.

  **Verification:**
  - [ ] `npm test` passes.

  **Dependencies:** Gate C, and his word.

  **Files:** `src/engine/harmonySystem.ts`, `src/data/songTables.ts`, their tests,
  `docs/reference/CATALOGUE_SHEET.md`, `docs/SONG_SYSTEM.md`, `docs/HARMONY_SYSTEM.md`

  **Estimated scope:** S (two tables and their docs)

- [x] **Task 35: the archive**

  **Description:** On a docs branch from `main`: roadmap 101 moves whole to the roadmap archive with a stub left
  behind (its Open list kept if anything is open), backlog 7 moves to the backlog archive with it, plan.md's
  Stage 4 section goes and its intro names 101 in the archive, the spec's Status says merged and archived, and
  every link that pointed at a moved section is rebased.

  **Proof:** Read — human review, and a link check before and after.

  **Acceptance criteria:**
  - [x] No link is broken that was not broken before.
  - [x] plan.md's next stage is Stage 5.

  **Verification:**
  - [x] The link check's counts, before and after, in the commit.

  **Dependencies:** Gate C.

  **Files:** `docs/todo/roadmap.md`, `docs/todo/backlog.md`, `docs/todo/plan.md`,
  `docs/todo/archive/roadmap-archive.md`, `docs/todo/archive/backlog-archive.md`, `docs/specs/THE_CATALOGUE.md`

  **Estimated scope:** XS (docs only)

  **As built (2026-12-07):** on `docs/archive-101` from `main` at the merges (PRs #682 and #683). Roadmap 101 moved
  whole to the archive, links rebased; its stub keeps the heading and an Open list naming what the chord-progression
  revamp takes (the batches and the 28 aim, Task 34, the spec's ten questions), the three Gate B leftovers, backlog
  98 and backlog 7. Two departures from the description above, each his on the archive day: backlog 7 stays open,
  not archived, since its leftovers are the revamp's; and plan.md's Stage 4 is not only gone but the revamp is
  written in as Stage 5 with no number, so the Deck line and every stage after it moved down one, and every live
  "plan.md Stage N" in roadmap.md and backlog.md moved with them. The writing sheet carries a note that no batch is
  written until the revamp settles the table. The next free number stays 102.

## Results

Each heading is named by the task or the gate that fills it; a heading below is one that has been filled.

- **Checkpoint B** (the looks on branch one, and his word).
- **Gate A** (Task 23: the song run, the catalogue's rows, the busy run again, each §5.5 number against its bar).
- **Gate A decisions** (his words; Task 24).
- **Task 29** (the cost, the browser runs, the listen links).
- **Gate B** (his words; Task 30).
- **Checkpoint Complete** (branch two's checks, the tested lines, what was still his).
- **Checkpoint C** (recorded late: what stood for its checks, the three modules' imports, his sign-off).
- **Gate C** (his words, on the twelve; why it closes short of 28).

### Checkpoint B

Run 2026-12-06 on `feature/catalogue-pin` at Task 10 (3b66808c):

| Check | Result |
|---|---|
| `npm run build:types` | clean |
| `npm run lint` | 0 errors; 4 warnings, all `react-refresh/only-export-components` in `Scenery.tsx` and `gemShape.tsx`, files branch one does not touch |
| `npm test` | 381 files, 15,763 passed, 1 skipped, 250 s; no worker timeout (backlog 66) |
| `npm run build` | built; the usual chunk-size and dynamic-import notices |

- **A production build ignores `?pin=`: checked in the bundle, not served.** In `dist/assets/index-*.js` the boot
  read is `cb=Cce(window.location.search,Kb)` with `Kb=!1`, so `readSongPin` hands back `null` whatever the query
  says. Task 1's cases hold the same with the flag off. The built bundle was not served under the three links.
- **The Look on the dev server: not seen by Claude.** The three links on the
  writing sheet (`CATALOGUE_SHEET.md`, since removed: roadmap 102) (Kryndara `chorus:lift`, Vessport Null
  `bridge:far-side`, Halcyon Drift `verseOutro:pre-chorus`) and Kryndara with no pin are his to open at the listen.
  Tasks 4 to 6 hold what they should show: the start on the pinned section, the song line's tail, the chord line.
- **His listen: signed off 2026-12-07.** His words, for every gate still open on both branches at once: "i've
  listened to everything etc and am ready to sign off on all gates that were incomplete." He named no link and
  moved nothing. The Look above is taken as seen on his word; Claude did not see it. Branch one is clear to merge.

### Gate A

Run 2026-12-06 on `feature/catalogue-endings` at Task 23 (Task 22 at 1ff7c9fc, the harness change in Task 23's
commit): `npm run sketch:songs` (19 s), then `npm run sketch:busy` on its own (126 s; it times a step). Both ran to
the end with no error. The song run is the 121 worlds, the opener and one whole setlist each (540 whole songs, 419
of them the setlist's), at 13 tempos. Nothing here has been heard: the master fade is not on the bus yet.

**Spec §5.5's measured lines, each against its bar.**

| §5.5 line | Bar | Measured | |
|---|---|---|---|
| The break, and the first bar after it | no first bar after a break thin or empty, at any of the run's tempos | 0 thin and 0 empty of 540 first bars at each of the 13 tempos; 0 robots not yet Active | **met** |
| The loop sim | 0 late members and 0 turn-backs at 20, 110 and 200 BPM, or the difference flagged | 0 and 0 at all three (937, 2,661 and 2,416 member exits) | **met** |
| Late members (SONG_FORM's bar, kept) | under 5 % of member exits at each loop tempo | 0.0 % at all three | **met** |
| Song lengths beside today's, over 7 minutes put to him | printed; anything over 7 minutes called out | see the lengths below: **130 of 540 songs over 7 minutes at 40, 80 and 160 BPM (24.1 %)**, 21 at 48 (3.9 %), 6 at 200 (1.1 %), 534 and 540 at 25 and 20 (as today: those tempos were over before) | **for him** |
| The plain songs inside spec §1.5's worked table (SONG_FORM's bar, kept) | an outro and no doubled chorus: inside the table at every tempo | 364 plain songs (121 openers, 79 two-verses, 76 bridge, 88 back-to-verse); shortest and longest on the table's ends at all 13 tempos | **met** |
| The opener's chorus (SONG_FORM's bar, kept) | inside 70 s at every seeded tempo | longest 58 s (25 BPM) | **met** |
| The deal (also held by tests) | no two songs of a setlist share a verse, chorus or bridge progression before the type is used up; no song has one progression as two of the three | 0 early shares of any type; 0 songs with one progression as two of the three | **met** |

**What Q2 and Q5 are read against.**

- **Q2 (the break under 72 BPM), on the floor of two bars:** at 20, 25, 40, 48, 60 and 71 BPM every break is 2 bars
  (24, 19, 12, 10, 8 and 7 s), and of 540 first bars at each, 0 are thin and 0 empty. From 72 the break is
  `round(5 × bpm ÷ 240)` bars: 2 at 72 to 80 (7 to 6 s), 3 at 120 to 160 (6 to 5 s), 4 at 200 (5 s). Also 0 thin
  and 0 empty.
- **Q5 (rolled or dealt): 57.0 % of worlds play no master fade** in the opener and one setlist (the roll reads the
  world's key, not the tempo, so every tempo gives the same).

**The deal.** The same at all 13 tempos (it reads the key, not the tempo). The setlist's 419 songs:

| Section | Tagged | Setlist songs with it | Sharing a progression | Early (before the type is used up) | Played a world (least, median, most) |
|---|---|---|---|---|---|
| intro | 1 | 278 | 278 | 0 | 1, 1, 1 |
| verseIntro | 1 | 141 | 40 | 0 | 1, 1, 1 |
| verse | 2 | 419 | 354 | 0 | 2, 2, 2 |
| verseOutro | 1 | 139 | 36 | 0 | 1, 1, 1 |
| chorusIntro | 2 | 139 | 0 | 0 | 1, 1, 2 |
| chorus | 2 | 419 | 354 | 0 | 2, 2, 2 |
| chorusOutro | 1 | 141 | 40 | 0 | 1, 1, 1 |
| bridge | 2 | 139 | 0 | 0 | 1, 1, 2 |
| outro | 1 | 294 | 279 | 0 | 1, 1, 1 |
| one progression as two of verse, chorus and bridge | – | 0 songs | – | – | – |

**The roll.** The same at all 13 tempos. Of the 419 setlist songs:

| Outro | Thinning | Master fade | Doubled chorus | Worlds with no master fade |
|---|---|---|---|---|
| 70.2 % | 16.0 % | 13.8 % | 12.2 % | 57.0 % |

**The lengths,** every whole song (540, the openers in), by shape and by ending (count: shortest, median, longest),
the share from 2 to 7 minutes, and how many are over 7:

| BPM | opener | two-verses | bridge | back-to-verse | outro | doubled | thin | fade | 2–7 min | Over 7 min |
|---|---|---|---|---|---|---|---|---|---|---|
| 20 | 121: 8:48, 10:00, 11:36 | 139: 11:36, 14:48, 18:24 | 139: 11:12, 13:48, 17:12 | 141: 8:24, 10:48, 14:00 | 364: 8:24, 11:12, 15:36 | 51: 13:36, 16:00, 18:24 | 67: 10:48, 14:00, 17:12 | 58: 10:00, 13:48, 17:12 | 0.0 % | 540 |
| 25 | 121: 7:02, 8:00, 9:17 | 139: 9:17, 11:50, 14:43 | 139: 8:58, 11:02, 13:46 | 141: 6:43, 8:38, 11:12 | 364: 6:43, 8:58, 12:29 | 51: 10:53, 12:48, 14:43 | 67: 8:38, 11:12, 13:46 | 58: 8:00, 11:02, 13:46 | 1.1 % | 534 |
| 40 | 121: 4:24, 5:00, 5:48 | 139: 5:48, 7:24, 9:12 | 139: 5:36, 6:54, 8:36 | 141: 4:12, 5:24, 7:00 | 364: 4:12, 5:36, 7:48 | 51: 6:48, 8:00, 9:12 | 67: 5:24, 7:00, 8:36 | 58: 5:00, 6:54, 8:36 | 75.9 % | 130 |
| 48 | 121: 3:40, 4:10, 4:50 | 139: 4:50, 6:10, 7:40 | 139: 4:40, 5:45, 7:10 | 141: 3:30, 4:30, 5:50 | 364: 3:30, 4:40, 6:30 | 51: 5:40, 6:40, 7:40 | 67: 4:30, 5:50, 7:10 | 58: 4:10, 5:45, 7:10 | 96.1 % | 21 |
| 60 | 121: 2:56, 3:20, 3:52 | 139: 3:52, 4:56, 6:08 | 139: 3:44, 4:36, 5:44 | 141: 2:48, 3:36, 4:40 | 364: 2:48, 3:44, 5:12 | 51: 4:32, 5:20, 6:08 | 67: 3:36, 4:40, 5:44 | 58: 3:20, 4:36, 5:44 | 100.0 % | 0 |
| 71 | 121: 2:29, 2:49, 3:16 | 139: 3:16, 4:10, 5:11 | 139: 3:09, 3:53, 4:51 | 141: 2:22, 3:03, 3:57 | 364: 2:22, 3:09, 4:24 | 51: 3:50, 4:30, 5:11 | 67: 3:03, 3:57, 4:51 | 58: 2:49, 3:53, 4:51 | 100.0 % | 0 |
| 72 | 121: 2:27, 2:47, 3:13 | 139: 3:13, 4:07, 5:07 | 139: 3:07, 3:50, 4:47 | 141: 2:20, 3:00, 3:53 | 364: 2:20, 3:07, 4:20 | 51: 3:47, 4:27, 5:07 | 67: 3:00, 3:53, 4:47 | 58: 2:47, 3:50, 4:47 | 100.0 % | 0 |
| 79 | 121: 2:14, 2:32, 2:56 | 139: 2:56, 3:45, 4:39 | 139: 2:50, 3:30, 4:21 | 141: 2:08, 2:44, 3:33 | 364: 2:08, 2:50, 3:57 | 51: 3:27, 4:03, 4:39 | 67: 2:44, 3:33, 4:21 | 58: 2:32, 3:30, 4:21 | 100.0 % | 0 |
| 80 | 121: 4:24, 5:00, 5:48 | 139: 5:48, 7:24, 9:12 | 139: 5:36, 6:54, 8:36 | 141: 4:12, 5:24, 7:00 | 364: 4:12, 5:36, 7:48 | 51: 6:48, 8:00, 9:12 | 67: 5:24, 7:00, 8:36 | 58: 5:00, 6:54, 8:36 | 75.9 % | 130 |
| 120 | 121: 2:56, 3:20, 3:52 | 139: 3:52, 4:56, 6:08 | 139: 3:44, 4:36, 5:44 | 141: 2:48, 3:36, 4:40 | 364: 2:48, 3:44, 5:12 | 51: 4:32, 5:20, 6:08 | 67: 3:36, 4:40, 5:44 | 58: 3:20, 4:36, 5:44 | 100.0 % | 0 |
| 159 | 121: 2:13, 2:31, 2:55 | 139: 2:55, 3:43, 4:38 | 139: 2:49, 3:28, 4:20 | 141: 2:07, 2:43, 3:31 | 364: 2:07, 2:49, 3:55 | 51: 3:25, 4:02, 4:38 | 67: 2:43, 3:31, 4:20 | 58: 2:31, 3:28, 4:20 | 100.0 % | 0 |
| 160 | 121: 4:24, 5:00, 5:48 | 139: 5:48, 7:24, 9:12 | 139: 5:36, 6:54, 8:36 | 141: 4:12, 5:24, 7:00 | 364: 4:12, 5:36, 7:48 | 51: 6:48, 8:00, 9:12 | 67: 5:24, 7:00, 8:36 | 58: 5:00, 6:54, 8:36 | 75.9 % | 130 |
| 200 | 121: 3:31, 4:00, 4:38 | 139: 4:38, 5:55, 7:22 | 139: 4:29, 5:31, 6:53 | 141: 3:22, 4:19, 5:36 | 364: 3:22, 4:29, 6:14 | 51: 5:26, 6:24, 7:22 | 67: 4:19, 5:36, 6:53 | 58: 4:00, 5:31, 6:53 | 98.9 % | 6 |

**Beside today's.** Today's are roadmap 100's last song run
([HOW_BUSY.md's Results](HOW_BUSY.md), the shape table: every song an outro, no doubled chorus). The plain songs
here are exactly today's range at every tempo the two runs share. What moved is the longest song and the share
inside 2 to 7 minutes:

| BPM | 2–7 min today | 2–7 min now | Longest song today | Longest now |
|---|---|---|---|---|
| 20 | 0.0 % | 0.0 % | 15:36 | 18:24 |
| 25 | 2.0 % | 1.1 % | 12:29 | 14:43 |
| 40, 80, 160 | 91.3 % | 75.9 % | 7:48 | 9:12 |
| 60, 120 | 100.0 % | 100.0 % | 5:12 | 6:08 |
| 79 | 100.0 % | 100.0 % | 3:57 | 4:39 |
| 159 | 100.0 % | 100.0 % | 3:55 | 4:38 |
| 200 | 100.0 % | 98.9 % | 6:14 | 7:22 |

The songs over 7 minutes at 40, 80 and 160 BPM are 130 of 540. Today it was about 47 (100 − 91.3 % of 540; no song
there is under 2 minutes). The longest, 9:12, is both the longest two-verses song and the longest doubled one. At
200 BPM, 6 songs pass 7 minutes, where none did.

**The endings in seconds.** Of the 67 thinning endings (16 chords) and the 58 master fades (12 chords):

| BPM | Thinning, s (count: least, median, most) | Between leaves, s | Robots out by stage, median (least–most) | Master fade, s | At work before the first leaves, s |
|---|---|---|---|---|---|
| 20 | 67: 192, 192, 192 | 149: 48, 60, 96 | 12 (4–12) → 8 (3–10) → 4 (3–7) → 3 (3–4) | 58: 144, 144, 144 | 58: 108, 108, 108 |
| 25 | 67: 154, 154, 154 | 149: 38, 48, 77 | 12 (4–12) → 8 (3–10) → 4 (3–7) → 3 (3–4) | 58: 115, 115, 115 | 58: 77, 77, 77 |
| 40 | 67: 96, 96, 96 | 145: 24, 30, 48 | 12 (4–12) → 8 (3–10) → 4 (3–7) → 3 (3–4) | 58: 72, 72, 72 | 58: 42, 42, 42 |
| 48 | 67: 80, 80, 80 | 146: 20, 25, 40 | 12 (4–12) → 8 (3–10) → 4 (3–7) → 3 (3–4) | 58: 60, 60, 60 | 58: 30, 30, 30 |
| 60 | 67: 64, 64, 64 | 146: 16, 20, 32 | 12 (4–12) → 8 (3–10) → 4 (3–7) → 3 (3–4) | 58: 48, 48, 48 | 58: 20, 20, 20 |
| 71 | 67: 54, 54, 54 | 148: 14, 17, 27 | 12 (4–12) → 8 (3–10) → 4 (3–7) → 3 (3–4) | 58: 41, 41, 41 | 58: 10, 10, 10 |
| 72 | 67: 53, 53, 53 | 148: 13, 17, 27 | 12 (4–12) → 8 (3–10) → 4 (3–7) → 3 (3–4) | 58: 40, 40, 40 | 58: 10, 10, 10 |
| 79 | 67: 49, 49, 49 | 148: 12, 15, 24 | 12 (4–12) → 8 (3–10) → 4 (3–7) → 3 (3–4) | 58: 36, 36, 36 | 58: 9, 9, 9 |
| 80 | 67: 96, 96, 96 | 145: 24, 30, 48 | 12 (4–12) → 8 (3–10) → 4 (3–7) → 3 (3–4) | 58: 72, 72, 72 | 58: 45, 45, 45 |
| 120 | 67: 64, 64, 64 | 145: 16, 20, 32 | 12 (4–12) → 8 (3–10) → 4 (3–7) → 3 (3–4) | 58: 48, 48, 48 | 58: 22, 22, 22 |
| 159 | 67: 48, 48, 48 | 148: 12, 15, 24 | 12 (4–12) → 8 (3–10) → 4 (3–7) → 3 (3–4) | 58: 36, 36, 36 | 58: 11, 11, 11 |
| 160 | 67: 96, 96, 96 | 145: 24, 30, 48 | 12 (4–12) → 8 (3–10) → 4 (3–7) → 3 (3–4) | 58: 72, 72, 72 | 58: 47, 47, 47 |
| 200 | 67: 77, 77, 77 | 146: 19, 24, 38 | 12 (4–12) → 8 (3–10) → 4 (3–7) → 3 (3–4) | 58: 58, 58, 58 | 58: 32, 32, 32 |

- **A thinning ending leaves in four stages at the median,** 12 → 8 → 4 → 3 robots, the leaves 12 to 96 s apart.
- **A master fade's robots are recalled 24 s before its end** (the recall lead, `RECALL_LEAD_SECONDS`), so its
  robots are out at work for only part of it. That is 9 to 11 s of 36 to 41 s at 71, 72, 79 and 159 BPM, and 108 of
  144 s at 20. A recalled robot still sounds until it docks (§5.5); whether that start can be picked out is for
  Gate B's ear.

**The break.**

| BPM | Breaks | Bars (least, median, most) | Seconds | Songs' first bars after one | Thin | Empty | Robots out on them | Not yet Active |
|---|---|---|---|---|---|---|---|---|
| 20 | 540 | 2, 2, 2 | 24, 24, 24 | 540 | 0 | 0 | 2552 | 0 |
| 25 | 540 | 2, 2, 2 | 19, 19, 19 | 540 | 0 | 0 | 2602 | 0 |
| 40 | 540 | 2, 2, 2 | 12, 12, 12 | 540 | 0 | 0 | 2649 | 0 |
| 48 | 540 | 2, 2, 2 | 10, 10, 10 | 540 | 0 | 0 | 2691 | 0 |
| 60 | 540 | 2, 2, 2 | 8, 8, 8 | 540 | 0 | 0 | 2783 | 0 |
| 71 | 540 | 2, 2, 2 | 7, 7, 7 | 540 | 0 | 0 | 2854 | 0 |
| 72 | 540 | 2, 2, 2 | 7, 7, 7 | 540 | 0 | 0 | 2854 | 0 |
| 79 | 540 | 2, 2, 2 | 6, 6, 6 | 540 | 0 | 0 | 2854 | 0 |
| 80 | 540 | 2, 2, 2 | 6, 6, 6 | 540 | 0 | 0 | 2657 | 0 |
| 120 | 540 | 3, 3, 3 | 6, 6, 6 | 540 | 0 | 0 | 2795 | 0 |
| 159 | 540 | 3, 3, 3 | 5, 5, 5 | 540 | 0 | 0 | 2857 | 0 |
| 160 | 540 | 3, 3, 3 | 5, 5, 5 | 540 | 0 | 0 | 2665 | 0 |
| 200 | 540 | 4, 4, 4 | 5, 5, 5 | 540 | 0 | 0 | 2701 | 0 |

Today's were 345 and 223 thin first bars of 540 after a one-bar gap at 20 and 25 BPM (HOW_BUSY's Results). They are
0 now.

**The loop sim again** (121 placed worlds, 10 minutes, the door on, the shipped site cooldown):

| BPM | Member exits | Late members | Door wait (median, p90, longest) | Turn-backs | Charging visible | Longest Docked visible |
|---|---|---|---|---|---|---|
| 20 | 937 | 0 (0.0 %) | 16.9 s, 21.1 s, 23.6 s | 0 | 0 | 0.0 s |
| 110 | 2661 | 0 (0.0 %) | 18.6 s, 21.0 s, 23.5 s | 0 | 0 | 0.0 s |
| 200 | 2416 | 0 (0.0 %) | 18.7 s, 21.4 s, 23.6 s | 0 | 0 | 0.0 s |

**The busy run again** (under Classic, 25, 60, 100 and 160 BPM; Task 22 leaves an ending chorus out of the chorus,
peak and partway rows). Its §5.5 criteria are all met at all four tempos: the last chorus over the first in 82.0 %
of 399 songs with two choruses (bar 70 %), three places or more for the highest rating in every shape, and notes a
bar rising bracket to bracket (21, 42, 68, 90, 107 at the median). The rows the catalogue moves, beside roadmap
100's last run. Both the deal (Task 2's new progressions, so new section lengths) and the endings move them:

| Row | Today | Now |
|---|---|---|
| Last chorus higher, fuller (of 399) | 81.2 %, 81.2 % (81.0 % fuller at 100 and 160) | 82.0 %, 82.2 % at all four |
| Joins a song, most (25, 60, 100, 160 BPM) | 4, 1, 2, 2 | 3, 1, 1, 2 |
| Leaves a song, most | 2, 1, 1, 1 | 1, 1, 1, 1 |
| Verses and choruses long enough (60 and 100 BPM) | 50.2 % | 51.3 % |
| Fades, in at full (25, 60, 100, 160) | 122, 117; 15, 17; 23, 28; 49, 51 | 120, 132; 12, 14; 14, 21; 40, 45 |
| back-to-verse's highest rating at #5 verse, #6 outro | 23, 65 | 39, 35 |

Where a song peaks, now (the same at all four tempos; an ending chorus is never a place):

| Shape | Songs | Where the highest rating is (section index: songs) |
|---|---|---|
| opener | 121 | #0 intro: 1, #1 chorus: 25, #2 verse: 1, #3 chorus: 80, #4 outro: 14 |
| bridge | 139 | #0 intro: 3, #1 verse: 3, #2 chorusIntro: 5, #3 chorus: 14, #5 chorusIntro: 32, #6 chorus: 70, #7 outro: 12 |
| back-to-verse | 141 | #0 verseIntro: 7, #1 verse: 2, #2 chorus: 47, #4 verseIntro: 11, #5 verse: 39, #6 outro: 35 |
| two-verses | 139 | #0 intro: 4, #1 verse: 2, #2 verseOutro: 1, #3 chorus: 13, #5 verseOutro: 26, #6 chorus: 83, #7 outro: 10 |

The cost table (`entriesForStep`, roadmap 100's) printed as before: 21.7 µs mean a step on a moving rating, 9.3 µs
held, 0.029 % and 0.012 % of a step at 200 BPM. The master fade's own cost is Task 29's.

**Checkpoint D's checks,** at Task 23 (4d7890bb):

| Check | Result |
|---|---|
| `npm run build:types` | clean |
| `npm run lint` | 0 errors; the 4 `react-refresh/only-export-components` warnings in `Scenery.tsx` and `gemShape.tsx`, files this branch does not touch |
| `npm test` | 382 files, 15,913 passed, 1 skipped, 241 s; no worker timeout (backlog 66) |

- **Checkpoint C was not recorded.** Its look and review happened in no Results heading. Phase 3's tasks are
  committed (Tasks 11 to 17), and their tests are in the suite above.
- **His read of the run:** 2026-12-06, after his Gate B listen. See "Gate A decisions".

### Gate A decisions

2026-12-06, on `feature/catalogue-endings` at Checkpoint E (f0458e04), after his Gate B listen. Asked in one question
that named the songs over 7 minutes (130 of 540 at 40, 80 and 160 BPM), the 57 % of worlds with no master fade and
the break of 2 bars (7 to 24 s) under 72 BPM, his answer was **"Keep them all"**.

- **Nothing moved.** Every first cut in spec §7.3 stands: `GAP_SECONDS` 5, `GAP_BARS_MIN` 2, `ENDING_ODDS`
  70 / 15 / 15, `DOUBLE_CHORUS_ODDS` 1 in 4, `ENDING_THIN_CHORDS` 16, `ENDING_FADE_CHORDS` 12, `ENDING_THIN_TO` 10,
  `ENDING_FADE_CURVE` 2.
- **Q2 read as kept:** the break's floor stays 2 bars under 72 BPM.
- **Q5 read as kept:** endings and the doubled chorus stay rolled per song, not dealt.
- **Songs over 7 minutes:** kept as they are.
- Task 24 records this and re-runs nothing (its own description): the Gate A tables above stand.

### Task 29

Run 2026-12-06 on `feature/catalogue-endings` at Task 28 (c1d20874), **before his Gate A read**: Task 24 is not
built, so every number is still spec §7.3's first cut.

**How it was run.** Seven runs on the dev server (port 5199), in headless Chrome with `?debug` on. Each was on
Kryndara, `?seed=kr1nd4ra&x=12&y=68`, at its own 89 BPM, one at a time. A scratch probe (not committed) did three
things:
- it wrapped `AudioEngine.processMelodyStep` in the page to time each step and read the song's share
  (`songShareOf`) after it;
- it listened to every robot's notes through the note cloud's `onRobotNote`, which hears a note only past every gate,
  so the count is notes that sound;
- every 250 ms it read the HUD's lines, the locale's laid section, each robot's docking and activity, and the robots
  the budget lets sound.

#### The cost (A18: reported, no bar)

`processMelodyStep`'s whole step, timed in the page, on the master fade's ending chorus and on the chorus before it.
Twelve of twelve robots were sounding on both.

| Run | Section | Steps | Mean | Median | p99 | Most | Mean as a share of a step at 200 BPM (75 ms) |
|---|---|---|---|---|---|---|---|
| `end:fade`, watched | the chorus before | 384 | 1,598 µs | 1,400 µs | 4,500 µs | 20,300 µs | 2.13 % |
| `end:fade`, watched | the master fade | 384 | 1,666 µs | 1,600 µs | 4,100 µs | 4,900 µs | 2.22 % |
| `end:fade`, with the hands below | the chorus before | 384 | 1,659 µs | 1,400 µs | 5,900 µs | 28,300 µs | 2.21 % |
| `end:fade`, with the hands below | the master fade | 384 | 1,572 µs | 1,400 µs | 4,800 µs | 6,800 µs | 2.10 % |

- **The fade's cost cannot be told from the noise between two runs.** It is 69 µs more a step in one run and 88 µs
  less in the other. The fade writes every voiced bus each step, twelve ramps, where the chorus before writes none.
- **The step is mostly its notes.** On the thinning ending, with 4 to 12 robots out, the mean is 934 to 945 µs.
  The 9 to 19 µs of roadmap 100's `entriesForStep` is a small part of it.
- **The page's clock is coarse.** `performance.now()` counts in 100 µs steps in a page that is not cross-origin
  isolated, so the medians are whole hundreds and only the means are worth comparing.

#### In the browser

**No console error in any run.** The dev server was stopped after the runs and its port freed; no Chrome was left
running.

1. **`&pin=end:fade`, from the chorus before to the next song: seen.**
   - It opened on the chorus before the ending: song 0, chorus 4/5, 24 bars. The ending chorus (chorus 5/5) was 24
     bars, measures 24 to 47. Then a two-bar break, laid `faded`, then song 1 from measure 50.
   - **The song line** ran ` · end fade 100 · pin end:fade`, then 92, 84, 77, 69, 63 and on, bar by bar.
   - **The share,** read after each step, fell across every bar on the curve: 0.918 at the end of the first bar,
     which is (23/24)², and 0.000 at the end of the last. It was 0 on every step of the break, and rose once in the
     run, to 1 on the next song's first step (50:1).
   - **Docking.** All twelve robots sounded through the ending. All twelve were recalled on measure 38, 24 s before
     the ending's end (9 bars at 89 BPM). All twelve docked on 48, the bar line the share reached 0 on. The four
     freelancers came out on 49 and 50 for song 1's intro, `out 4`.
2. **`&pin=end:thin`, the same way: seen.**
   - The ending chorus was 32 bars, 24 to 55, its line ` · end thin · pin end:thin`, and the share 1 throughout.
   - Its three groups were recalled on 24, 36 and 46 and docked on 34, 46 and 56, four robots each: the last on the
     break's first bar line.
   - A two-bar break followed, then song 1 from 58 with `out 4`.
3. **`&pin=end:fade` with the hands: seen.** In the ending:
   - on bar 2, a power off, 4 s, and on;
   - on bar 5, Volume to 0.4;
   - on bar 7, mute, and on bar 8, unmute;
   - on bar 10, a robot out (Solar Seeker) moved from one company to the other;
   - on bar 13, a tempo drag from 89 to 160 BPM.

   What was seen:
   - **The share was the same, bar for bar, as in run 1.** The power off froze it and it carried on from the same
     bar.
   - **The break was three bars,** 48 to 50: `gapBars` at 160. The share was 0 through it and rose as a point on
     51:1.
   - **Every robot's last sounding note was on measure 47, and each docked on 48,** the moved robot among them.
   - **One robot played into the break.** Glass Seeker was recalled before the drag and was still on its way back on
     48. It sounded three notes on 48 at a share of 0, and was docked and charging on 49. That is spec §1.13's row:
     it plays until it is docked, in the break, where the share is 0.
   - **After the drag, fewer notes a bar sounded:** 68 or 69 before it, 51 to 60 after. Not looked into.
   - **Not seen:** the master gain's own value. The probe reads the share, not the output. Task 26's case holds that
     a step never writes the master gain and that a Volume move lands on it alone.
4. **`&pin=end:thin` with the same hands, on the same bars: seen.**
   - The groups docked on 34, 46 and 56, as in run 2.
   - Notes that sounded, a bar: 69, then 42 from bar 34, 19 from bar 46, falling to 4 to 8, then 4 on 56 and 0 in
     the rest of the break. The fall comes on the bar lines the groups dock on.
   - **Found: the last group's four notes on the break's first bar are heard.** On a thinning ending the share is 1
     there, unlike a master fade. They are robots playing until they dock, as the lifecycle has it. Recorded, not
     fixed. Whether they also play there without the drag was not counted: run 2 did not count notes that sound.
   - The break was three bars at 160. Song 1 started with `out 4` and 17 notes on its first bar, as many as on the
     bars after it.
5. **`&pin=double`: seen.**
   - It opened on the doubled chorus: song 0, chorus 4/5, 48 bars (twice the 24 of runs 1 and 2), its line
     ` · x2 · pin double`, all twelve out.
   - The outro followed it with all twelve out.
6. **`&pin=bridge:far-side`: seen.**
   - It opened on the pinned bridge, bridge 5/8 of song 0, 16 bars at a hold of 2, its line
     ` · pin bridge:far-side` with eight out.
   - Its chord line went far-side row 6, row 7, row 8, two bars a chord.
   - The chorusIntro followed it with twelve out.
7. **`&pin=chorusIntro:turnaround` (a small section): seen.**
   - It opened on chorusIntro 3/8, 4 bars, its line ` · pin chorusIntro:turnaround`.
   - Its chord line read turnaround rows 10 and 11.
   - The chorus followed it on flat-side's row 0.

- **Backlog 98 on an ending: not seen.** The tempo drag up came on bar 13 of each ending. Neither ending lost its
  players before its end: the master fade had twelve out to its last bar, and the thinning fade four.
- **No robot stops sounding before it is docked, in either ending.**
  - In the master fade, every robot sounded to the bar before it docked.
  - In the thinning fade, the notes a bar fell only on the bar lines groups docked on.
  - The one robot that sounded after its ending's last bar did so on the break's first bar, on its way in (run 3).

#### The listen links for Gate B

On `npm run dev` (port 5173). For a phone, `npx vite --host` and the address it prints for the network, with the same
path and query.

| World | `end:fade` | `end:thin` | `double` |
|---|---|---|---|
| Kryndara | http://localhost:5173/trace-atlas/?seed=kr1nd4ra&x=12&y=68&debug&pin=end:fade | http://localhost:5173/trace-atlas/?seed=kr1nd4ra&x=12&y=68&debug&pin=end:thin | http://localhost:5173/trace-atlas/?seed=kr1nd4ra&x=12&y=68&debug&pin=double |
| Vessport Null | http://localhost:5173/trace-atlas/?seed=qb9mezm3&x=-84&y=131&debug&pin=end:fade | http://localhost:5173/trace-atlas/?seed=qb9mezm3&x=-84&y=131&debug&pin=end:thin | http://localhost:5173/trace-atlas/?seed=qb9mezm3&x=-84&y=131&debug&pin=double |
| Halcyon Drift | http://localhost:5173/trace-atlas/?seed=h4lcy0n&x=143&y=-57&debug&pin=end:fade | http://localhost:5173/trace-atlas/?seed=h4lcy0n&x=143&y=-57&debug&pin=end:thin | http://localhost:5173/trace-atlas/?seed=h4lcy0n&x=143&y=-57&debug&pin=double |

Each opens on the section before what is pinned, or on the doubled chorus. Without `&pin=`, the world plays its own
rolls.

**Checkpoint E's checks,** at Task 29 (75d8e1eb):

| Check | Result |
|---|---|
| `npm run build:types` | clean |
| `npm run lint` | 0 errors; the 4 `react-refresh/only-export-components` warnings in `Scenery.tsx` and `gemShape.tsx`, files this branch does not touch |
| `npm test` | 382 files, 15,940 passed, 1 skipped, 265 s, on its first run; no worker timeout (backlog 66) |
| `npm run build` | built; the usual chunk-size notice |

- **His listen (Gate B):** 2026-12-06. See "Gate B".

### Gate B

2026-12-06, on `feature/catalogue-endings` at Checkpoint E (f0458e04), on the dev server. He was given seven links:
`end:thin` on Kryndara and Halcyon Drift, `end:fade` on Kryndara and Vessport Null, `double` on Kryndara and Halcyon
Drift, and Vessport Null with no pin. His words: **"everything sounds good for now"**.

- **Nothing moved.** The odds, the two lengths, the curve and the break stand as Gate A left them.
- **Not named:** which links he opened, and whether he listened on a phone. On 2026-12-07 he signed off every gate
  still open ("i've listened to everything"), the device still not named.
- **Left as they are** (Task 29's finds, put to him with the links): the thinning ending's last group sounds 4 notes
  on the break's first bar at full level after a drag; fewer notes a bar after a drag to 160 BPM.
- Task 30 records this and changes nothing (its own description).

### Checkpoint Complete

2026-12-07, on `feature/catalogue-endings` after Task 33 (f1794d64). Phase 6 is Tasks 31 to 33, docs only: 9 files
under `docs/` and `CLAUDE.md`.

**The checks.** Nothing under `src/`, `scripts/` or `package.json` changed after Checkpoint E (`git diff --stat
f0458e04..HEAD` on those paths is empty), so Checkpoint E's run stands for the code: types clean, lint 0 errors (the
4 old warnings), `npm test` 382 files, 15,940 passed, 1 skipped, and `npm run build` built. They were not run again.

**Spec §5.5's tested lines, each with its test:**

| Line | Held by |
|---|---|
| The same world plays the same songs, endings and doubled choruses whichever is asked first | `songForm.test.ts`: "gives the same songs for a key whichever is asked first" and "gives the same deal and the same songs whichever is asked first" (the whole `Song`, its `ending` and `doubled` in it); "gives a song that comes round again the same ending" and "the same doubled chorus" |
| A pinned type, ending or doubled chorus is what plays | `songForm.test.ts`: "the pin's end: and double" (every song under `end:fade`, under `double`, both together, where a world opens) and branch one's pinned-song cases |
| Off the dev server the query changes nothing | `debugParams.test.ts`: "reads no pin with the dev flag off, whatever the query says", and "reads ?pin= at boot on the dev server alone" |
| The break's bars | `songForm.test.ts`: "gapBars (THE_CATALOGUE §1.7, the break)" and "never gives the break under two bars" |
| Every group of a thinning fade home on a chord change, the group in front last | `sectionGroups.test.ts`: "endingGroups ... thinning"; `sectionGroups.worlds.test.ts`: "in every ending chorus the group in front is out to the last bar, and every spell ends on a chord change"; `robotSystems.test.ts`: "a thinning ending: each group is recalled the lead before its own last bar ..." |
| Every bus down to 0 across a master fade, never rising | `sectionGroups.test.ts`: "songShareOn"; `sectionGroups.worlds.test.ts`: "on every bar of every master fade and the break after it the share is from 0 to 1 and never rises"; `AudioEngine.floor.test.ts`: "on a bar of a master fade every voiced robot's bus target is its regular target times the share" and "every bus target is 0 on every step of the break after a master fade" |
| The master gain unwritten | `AudioEngine.floor.test.ts`: "the master gain is never written by a fade's step, and a Volume move in mid-fade lands on it alone" |
| No robot silent before it is docked | No one case says it whole. `robotSystems.test.ts`'s ending cases hold every robot out until it is recalled and lands `Docked` on the bar line after its exit, and `workLoop.integration.test.ts` holds each going in through one station fade over that last bar. Task 29's browser runs saw it ("No robot stops sounding before it is docked, in either ending") |

**The docs.** Every name they write was checked against the source as it was written (Tasks 31 to 33). Links: every
new link resolves. The broken ones in `PROCEDURAL_GENERATION.md` (2), `ROBOT_LIFECYCLE.md` (1) and `AUDIO_SYSTEM.md`
(7) were broken before Phase 6 and are left.

**Not done in that session, and his** (each closed 2026-12-07 but the PRs; see "Checkpoint C" and "Gate C" below):
- **Checkpoint B's listen** (branch one: a pinned progression): signed off 2026-12-07, Results "Checkpoint B".
- **Checkpoint C:** recorded 2026-12-07, below.
- **Gate B on a phone:** signed off with the rest 2026-12-07, the device still not named.
- **The plan's task boxes** for Tasks 11 to 23 and 25 to 33 are left unticked, as in the phases before; their
  commits and this Results section are the record.
- **The PRs:** branch one first (`feature/catalogue-pin`), then branch two, which holds branch one's commits.

### Checkpoint C

Recorded 2026-12-07, on `feature/catalogue-endings` after the rebase onto branch one's sign-off (516fb7d1). Phase 3
ended at Task 17 with no look and no review; the checkpoint was passed over, and its boxes are ticked now on what was
done later.

- **The checks:** not run at Phase 3's end. Checkpoint D's full run at Task 23 (4d7890bb) and Checkpoint E's at Task
  29 (75d8e1eb) covered Phase 3's code and everything after it.
- **The three pure modules:** their imports read 2026-12-07. `songForm.ts` reads `alea`, the constants, the four
  tables, the Classic band and `songBandsOf`, `songMap.ts` and `sectionGroups.ts`, and types; `songMap.ts` reads
  `alea`, the constants, `MAP_ROWS` and types; `sectionGroups.ts` reads `alea`, `songMap.ts`, the constants and
  types. No store, no clock, no Tone, no GSAP, no `debugParams.ts`.
- **The look** (`end:thin` on the song line, nobody out in the break, the next song starting) was his at Gate B
  with the fade built, under the seven links there, not before Phase 4.
- **The review with Crawford** did not happen before Phase 4. He signed the checkpoint off on 2026-12-07 with every
  gate then open: "i've listened to everything etc and am ready to sign off on all gates that were incomplete."

### Gate C

Signed off 2026-12-07 on the twelve progressions the table holds today, with no batch written. His words, for every
open gate at once: "i've listened to everything etc and am ready to sign off on all gates that were incomplete." He
named no world and no length of listen, and moved nothing.

**Why the gate closes short of its 28.** The same day he decided to finish roadmap 101 as it stands and to revamp
the chord-progression logic in a new stage: how a progression is constructed and the shape of the chord table's data,
with a full interview, spec and plan of its own. Writing progressions as row numbers of today's table, and tidying
that table (Task 34), would be undone by that stage, so the batches, the 28 aim and Task 34 go to it. Branch two is
clear to merge; it merged as PR #683 after branch one's PR #682, and Task 35 (the archive) followed on 2026-12-07.

## Risks and Mitigations

| Risk | Impact | Mitigation |
|---|---|---|
| The two-bar break is worked out from `stepSongDocking`, not run: a song's first bar could still be thin | Medium | Task 11's case at 60 BPM, proven by the one-bar mutant; Task 18's sim rows at 60 and 120; Task 21 counts thin and empty first bars at every tempo of the run; Gate A reads them before anything is heard |
| The pin leaks: read in a production build, or kept in a memo and played by an unpinned read | High | Task 1 reads it under `DEV_TUNING` alone, with a boot case off the dev server; Task 3's memo mutant; Checkpoint B serves the built bundle under a pin |
| One live caller drops the pin, so the robots are out for one song while the notes play another | Medium | Three callers and the overlay; Task 5 has a RED case and a mutant for each |
| A bus is left at 0 after a master fade: a world change in mid-fade, a jump, a power off | High | The share is a function of the laid section and the step, with no count kept; `killAll` clears it; Task 27's cases; Task 29's power off and world change |
| A thinning ending's first group is recalled before the ending begins, and is heard to drop out of the last chorus | Medium | It is the recall lead doing its job; Task 21 prints the seconds between leaves and the robots out at each stage; it is Gate B's first pass line |
| The deal moves every world's songs at Task 2, and pinned rows move across the song files | Medium | The song files are named once and run by every task that can move one; each moved pin is named old to new in its commit |
| A doubled chorus or a thinning ending takes songs past 7 minutes | Medium | Task 20 prints lengths by shape and ending beside today's; anything over 7 minutes is put to him at Gate A |
| The fade is sixteen writes a bar on twelve buses: a cost, or steps that are heard | Low | One-tick ramps, as the join fade already writes; Task 29's cost; the phone at Gate B. The fallback is one ramp a bar, which a Volume edit would cut short |
| On its last half bar to a bar a robot's station fade takes its bus from the share, in a straight line to 0 | Low | Both reach 0 on the same bar line; Task 27 holds that the station fade is not written over; Gate B's ear |
| The step's early return under `?floor=off` moves, in the floor's own comparison switch | Medium | `AudioEngine.floor.test.ts`'s existing cases pass unmodified (Task 26) |
| With the gap out of `sameSong`, two slots are alike more often and draw again | Low | The 5,000-key case that every slot differs stays; the ending and the doubling join `sameSong` two tasks later; the limit of 100 still throws by name |
| A batch tags one progression for two of verse, chorus and bridge, and two songs then share a chorus early | Low | Task 7's table test that three different ones can always be found; the run's deal row prints every share |
| A batch lands on `main` while branch two is open and moves its pinned rows | Medium | Branch two's rule tests run on fixture tables or on whatever the table holds; rows pinned to a world are re-pinned when the branch takes `main` in, named in that commit |
| The ending chorus is laid as any chorus between Tasks 12 and 15 | Low | Two commits, no gate between them; Checkpoint C is after Task 17 |
| A tailed `?debug` line wraps on a phone | Low | The overlay is `pre-wrap`; the alternative is a line of its own (Open Question 24) |
| The master fade's first bars are a little gentler than the curve, as the compressor eases (Q8) | Low | Not measured; Gate B hears it. The other answer adds a node, his to approve |
| Backlog [98](../todo/backlog.md#98-songs-a-tempo-drag-up-can-empty-an-outro-for-two-bars) can empty a bar or two of an ending chorus | Low | Not aimed at (spec §1.13). Task 29 drags across an ending of each kind and records what is seen |
| Spec §7.2's choices (A1 to A19) and §7.3's numbers are Claude's and are not yet gone through | Medium | Each is listed for him to strike; the numbers are what Gate A measures; a struck choice names its task below |

## Open Questions

Spec §7.4's ten, **not yet answered**. The plan is written on each default; what another answer moves is beside it.

1. **One branch or two? (Q1)** Default: two. *One:* nothing changes but Checkpoint B, which stops being a merge,
   and his first batch waits for Gate B.
2. **The break at slow tempos (Q2).** Default: a floor of two bars (Task 11). *Keep one bar:* `GAP_BARS_MIN` is 1,
   Task 11's table is the one he was shown, its 60 BPM case goes, and the always-on sim row has to allow a thin or
   empty first bar under 72 BPM. *Send them home a bar early:* a new task after Task 11 on where a run ends
   (`runEnd`), "ask first".
3. **What he can write (Q3).** Default: every chord the same length. *A chord of its own length* is not planned:
   it changes how a section counts its chords (`sectionBars`, `chordRowAt`, a progression's shape) and is new tasks
   before his first batch.
4. **The voicing rule (Q4).** Default: as drafted. A changed line moves Task 8's sheet and Task 9's doc, no code.
5. **The endings: rolled or dealt (Q5).** Default: rolled (Task 12). *Dealt:* Task 12's draw becomes a deal on the
   setlist's stream, one thinning and one fading ending among the slots, and Tasks 20 and 23 print it.
6. **The doubled chorus (Q6).** Default: as written (Task 13).
7. **By group or robot by robot (Q7).** Default: by group (Task 14). *Robot by robot* needs a rule the lifecycle
   does not have (a group's robots leaving apart, the lead last) and is new tasks, "ask first".
8. **Where the master fade is written (Q8).** Default: every robot's bus (Tasks 25 to 27). *A new stage at the
   output* replaces those three with a node after the limiter and a rule to put its level back, "ask first".
9. **The pin and the batches (Q9).** Default: as written (Tasks 1, 3, 4, 17; "A batch's steps").
10. **CLAUDE.md (Q10).** Default: four reference lines, two on each branch (Tasks 10 and 33), shown to him first.

Still his to strike before Task 1: spec §7.1's six, §7.2's choices (A1 to A19) and §7.3's numbers. Every task
builds on them as they stand.

What this plan filled in beyond the spec. Each is Claude's, and each goes into "As built" when the spec gains it.

11. **The deal is built before the pin is laid over the form,** where spec §0 orders them pin, deal. **Planned.**
12. **`dealOf` is exported, and a chorus or a bridge with nothing free keeps its turn's.** **Planned.** The other
    choice throws, which a batch could trip.
13. **A pinned section's passes come from the pinned progression's own choices,** by the song's own draw.
    **Planned.** Keeping the unpinned passes would play a five-chord progression four times through.
14. **Song 0 under a type pin** is the first shape in the tables' order that holds every pinned type, drawn from
    the opener's stream. **Planned.**
15. **What a pinned world opens on:** `end` is the section before the song's last, `double` the doubled chorus,
    and with nothing to open on the next part is tried, then the first section. **Planned.**
16. **`end:fade` and `double` pinned together give both,** though a rolled song never has both. **Planned.**
17. **Unknown parts are warned once, at the start, from `pinFaults`,** not from the form. **Planned.**
18. **The pin's `end:` and `double` do nothing on branch one.** They are parsed there and read from Task 17.
    **Planned;** the sheet says so.
19. **The roll goes in over three tasks,** and the ending chorus is laid as any chorus for two commits.
    **Planned.**
20. **`gapBars` and `endingPasses` are exported** for their tables. **Planned.**
21. **The share's rise is a point, it is taken under `?floor=off`, and it is read at the step's end.**
    **Planned.**
22. **The run's tallies live in `catalogueRun.ts`,** and the first-bar count moves into it from the harness.
    **Planned;** spec §2 named `lifecycleSim.ts`.
23. **The busy run leaves an ending chorus out** of its chorus, peak and partway rows (Task 22). **Planned.** The
    other choice changes no code and lets How busy's rows move.
24. **The `?debug` tails stay on the song line and wrap past 52 columns.** **Planned,** as the spec has them. The
    other choice is a line of their own. The chord line, with a long id and sharps, can reach about 57.
25. **`harmonySystem.test.ts`'s row count follows the table** (Task 7). **Planned.** It loosens a pin, so it is
    his to refuse: the other choice has every batch with a new chord re-pin the count.
26. **A new table test: verse, chorus and bridge can always differ** (Task 7). **Planned.**
27. **The fade's cost is taken by a browser probe,** not in a sketch harness. **Planned.**
28. **The tidy and the archive are Tasks 34 and 35,** after Gate C. **Planned.**
