# Implementation Plan: The World Melody — a tune each world keeps, sung by one robot at a time

Source spec: [docs/specs/WORLD_MELODY.md](../specs/WORLD_MELODY.md) (approved by Crawford, 2026-11-27, with his
answers to its seven open questions). Source intent: [docs/intent/world-melody.md](../intent/world-melody.md). Roadmap
[95](../todo/roadmap.md#95-the-world-melody-a-tune-each-world-keeps-sung-by-its-robots), the first of its three
features.

**Status:** Built as far as Gate B, 2026-11-27 and 28, on `feature/world-melody`: Tasks 1 to 17 and 19 to 33, one
commit each, the checks of Checkpoints A to E, and Task 34's listening list (Results). A ticked task box means the
task was built and committed; its acceptance criteria are checked in its commit message. Unpushed.

- **The live world changed at Task 27.** From that commit a world has a tune: the store draws the dial with the
  world's name and pushes it to the engine.
- **Gate A was read on 2026-11-28,** after the build had gone on past it on Crawford's prompt ("implement each
  remaining task in each phase"). He moved the dial's band to 70 to 100 and nothing else, and Task 18 set it
  (Results, "Gate A and Gate B: his answers" and "Task 18").
- **Gate B is answered** (2026-11-28 and 29; Results, "Gate B: the remaining answers"). One rule moved: slow robots
  lead too, Task 34a, inserted before Phase 8. Phase 8 (Tasks 35 to 37, the docs) has not been started. Task 37's
  CLAUDE.md wording is his to see again before any commit.
- **The review boxes of Checkpoints B, C, D and E are ticked**, marked passed at his word on 2026-11-28 ("Mark them
  as passed"; Results, "Gate A and Gate B: his answers").
- **The branch** is cut from `docs/world-melody-idea` at 1cb4dfb7, not from `main`: the docs branch is not merged
  yet, and `main` (c32a5212) has not moved under it, so the tree is `main` with the idea, the intent, the spec and
  this plan on it (spec §6).

- **He listened once, 2026-11-28, and six rules changed on his word** (Results, "After the first listen"; spec
  §1.18): a world opens on its tune, the lead sings every note, the quickest attack leads, and the tune is a line
  with a shape whose second bar answers its first. That listen is not Gate B.

- **Phase 8 is built** (2026-11-29, Tasks 35 to 37; Results, "Phase 8"), with the CLAUDE.md wording shown to him
  and committed at his word. The spec's §8 is the "As built".

Next: Crawford's PR. The feature is complete; roadmap 95's second and third features wait for their interviews.

## Overview

A world gets a two-bar tune worked out from its coordinates. In some stretches of the fleet's journey one robot sings
it in place of its own melody, two bars in every four, while the other robots sit lower (spec §1.2). One dial in
Fleet Params sets how many stretches carry it. Thirty-seven tasks in eight phases:

1. **The reads** (Tasks 1–4). Three new exports of `harmonySystem.ts` and one of `melodyJourney.ts`. Nothing calls
   them yet.
2. **The tune** (Tasks 5–11). A new pure `worldTune.ts`: the shares, the long notes, the short notes, the notes, the
   tune of a world key, the tune on a chord in a singer's register, the slow singer.
3. **The presentation** (Tasks 12–15). A new pure `tunePresentation.ts`: spans, which spans carry the tune, the
   cycle, the order of singers.
4. **The numbers** (Tasks 16–18). The runs over the 121-world grid, then **Gate A**. What he moves is pinned.
5. **The engine** (Tasks 19–24). The registry's switch, the measure's lead, `stepNotes`, the dip. The engine's copy
   of the dial starts at 0, so the live world does not change in this phase. The cost is measured at its end.
6. **The dial** (Tasks 25–31). Its words and schema, its band and seed, the store (**the live world changes at
   Task 27**), a theme change, the control, a save, a link.
7. **The listening switch** (Tasks 32–34). Two query parameters, then **Gate B**.
8. **Docs** (Tasks 35–37).

Two gates stop for Crawford: **Gate A** after Task 17 and **Gate B** at Task 34.

## Architecture Decisions

- **Resolves spec Q2: the dial starts again in each world, and it does not copy Humanize** (Crawford, 2026-11-27:
  "the dial should start again in each world"; "don't mimic humanize"). Humanize is seeded once a session behind a
  sentinel and then carried from world to world. The dial is drawn the way the tempo is: its own
  `regenerateTuneAmountFromSeed`, called beside `regenerateBpmFromSeed` in the two places that function is called
  (the style-sync in `audioStore.ts`, and `regenerateGlobalHalfFromSeed` in `worldTransition.ts`). No sentinel: the
  field is 0 until the first draw, as `bpm` is 60. So a new world name draws the dial again and replaces a hand-set
  value. A plot move under the same name leaves it where it is, as it leaves the tempo (read from
  `worldTransition.ts`; `worldTransition.test.ts` pins this for `bpm` today). See Open Question 8.
- **The engine before the dial.** `AudioEngine`'s copy of the dial is 0 until something pushes a value, and 0 is
  off. So Phase 5 builds and tests the whole playing path with the live world unchanged, and the world first sings
  at Task 27, when the store pushes a seeded value. The control (Task 29) never appears before it does something.
- **Gate A comes before the dial's band is written.** Q1's band (30 to 70) and label ("Melody") are his to set
  from the presence table, so Tasks 25 and 26 follow the gate.
- **Phases 2 and 3 do not depend on each other.** The tune reads the chord table. The presentation reads the
  fleet's journey and `nextChordStart`. They meet in the engine (Task 21).
- **Each task adds the constants it reads** (spec §4), beside the journey's in `src/constants/index.ts`. None is
  added ahead of its first reader.
- **The tests read the constants.** Every odd, share and length in spec §4 is a first cut that Gate A may move, so
  an expected share or range is worked out from the constants in the test, never written as a number. The pins that
  do name a value (Task 26's band, the row counts) are listed in the task that moves them.
- **Names, pinned** (spec §4 leaves them provisional). `worldTune.ts`: `tuneShares`, `placeLongNotes`,
  `placeShortNotes`, `tunePlaces`, `worldTune`, `singersTune`. `tunePresentation.ts`: `tuneSpanAt`, `tunePlaceAt`,
  `tuneOrder`. `AudioEngine.ts`: `tuneLeadAt`, `setTuneAmount`. `melodyRegistry.ts`: the type `TuneLead`. Each rhythm
  step takes the grid's length in sixteenths as an argument (32 by default), so a rule written "for a tune of another
  length" (spec §1.4) can be tested on a one-bar grid. `WorldTune` also carries `leader`, which the runs and Gate B's
  choice of worlds read.
- **`commonNotes` counts pitch classes.** The spec's counts (D 10, C 9, G 8, F 6, A 5, B 5, Bb 4, Ab 3) only come
  out that way: Ab is held by three chords when the last chord's G# is counted with it, and by two when it is not
  (checked against `HARMONY_PALETTES` by hand, 2026-11-27). Each note is named as the table first spells it, as
  `stepInPalette` names a class.
- **The registry is handed the measure's lead and the measure's palette.** `stepNotes` already reads
  `paletteForMeasure(at.measure)`; it hands that array on, so `paletteForMeasure` keeps its one caller and the
  registry still reads no table.
- **One new test file the spec's §2 does not list:** `src/engine/audioEngine/melodyRegistry.test.ts`. The registry
  is pure (no store, no Tone), and its switch is tested there before the engine reads it.
- **The lead's memo** (spec §1.13) is module state in `AudioEngine.ts`, keyed on the world key, the dial's value and
  the measure, a few measures deep, with the cycle's kept lead beside it. `killAll` drops it. Nothing in it is a
  running count: a jump to a measure rebuilds it from the measure and who can sing.
- **`TunePlace.clear` is true on a clear statement's tune bars only,** so the engine's level for a measure is the
  clear gain when `clear`, the dip when there is a lead, and nothing otherwise.
- **The listening switch's two options arrive with the switch** (Task 33): `always` on `tunePlaceAt` and `first` on
  `tuneOrder`, both plain arguments, so the pure functions still read no URL.
- **Runs are throwaway `vite-node` scripts** in the session's scratchpad (`npx vite-node --root <repo> <script>`),
  not committed, each writing its tables to a scratchpad file that is pasted into Results with a line on what was
  run (as roadmap 92's and 93's were). The check that stays in the suite is `worldTune.worlds.test.ts`.
- **The cost row is measured after the registry's switch exists** (Task 24, at Checkpoint D), not at Gate A: there
  is nothing to time before Task 19. Its bar is read on the whole added read of a step (Open Question 7).
- **A pin moves in the commit that moves it.** Task 26: `resolveBands.test.ts`'s 84 bands become 85 and its two
  world keys three. Task 29: Pacing's first box goes from two rows to three in `FleetParamsScreen.test.tsx`.
- **The store's push has a blast radius.** From Task 27 `audioStore.ts` calls `AudioEngine.setTuneAmount` at module
  load. Six test files mock `engine/AudioEngine`; two of them load the real store against an engine whose methods
  are listed by hand (`audioStore.test.ts`, `audioStore.tempoSync.test.ts`) and gain the method. All six are run
  before that commit.
- **Measured numbers go into Results** at the end of this file. The docs take them from there (Phase 8).

## Dependency Graph

```
Task 1 (commonNotes)    Task 2 (noteOnChord)    Task 3 (nextChordStart)    Task 4 (journeyTripAt)
        └──────────────────────┴───────────┬───────────┴──────────────────────┘
                                      Checkpoint A
                 ┌─────────────────────────┴──────────────────────────┐
   Task 5 (shares) ── Task 6 (long notes)              Task 12 (spans) ── Task 13 (which carry)
   Task 7 (short notes) ── Task 8 (notes)              Task 14 (the cycle, in the clear)
   Task 9 (worldTune, the worlds test)                 Task 15 (the order)
   Task 10 (on a chord, a register) ── Task 11 (slow singer)
              Checkpoint B                                        Checkpoint C
                 └─────────────────────────┬──────────────────────────┘
        Task 16 (run: tunes, chords, singers) ── Task 17 (run: presence, casting)
                                           │
                    Checkpoint = Gate A (stop) ── Task 18 (the picks, pinned)
                                           │
        Task 19 (the registry's switch) ── Task 20 (the lead) ── Task 21 (stepNotes plays it)
                                           │
        Task 22 (the dip's target) ── Task 23 (the ramps, killAll)
                                           │
                         Checkpoint D ── Task 24 (run: the cost)
                                           │
        Task 25 (words, schema) ── Task 26 (band, seed) ── Task 27 (the store: the live world changes)
                                           │
        Task 28 (a theme change)    Task 29 (the control)    Task 30 (a save) ── Task 31 (a link)
                                           │
                                      Checkpoint E
                                           │
        Task 32 (the two parameters) ── Task 33 (the switch applied) ── Task 34 (Gate B: stop)
                                           │
        Task 35 (MELODY, HARMONY)    Task 36 (AUDIO, SESSION, PROCEDURAL)    Task 37 (CLAUDE.md, roadmap, As built)
                                           │
                                  Checkpoint: Complete
```

Tasks 1 to 4 are independent of each other. Phase 2 (Tasks 5–11) and Phase 3 (Tasks 12–15) are independent of each
other. Tasks 28, 29 and 30 are independent once Task 27 is in; so are 35 and 36.

## Task List

Every task names its **Proof**: **RED test** for behaviour (a test that imports or renders the code and fails
first), **Run** for a measurement, **Look** or **Ear** for Crawford's gate, **Read** for docs. Only a RED-test task
lists a `*.test.ts`. No file-text tests (CLAUDE.md). Where a task names a mutant (spec §5.1), the task runs it by hand
and names it in the commit; a mutant that lives means the test is mended or the code goes. One commit per task, the
suite green at each. A ticked box means the task was built and committed; its criteria are checked in its commit
message. Each checkpoint stops for a report.

### Phase 1: The reads the tune needs (pure; nothing calls them)

- [x] **Task 1: `harmonySystem.ts` — `commonNotes`, the chord table's eight commonest notes**

  **Description:** Spec §1.6. `commonNotes(palettes = HARMONY_PALETTES)` ranks the table's notes by how many chords
  hold each, then by how many slots, then from C upward, and returns the first eight names. A note is a pitch class
  (`pitchClass`, already in the file), named as the table first spells it. The default table's list is worked out
  once. The argument exists for a table a test writes. Nothing calls it yet.

  **Proof:** RED test — `src/engine/harmonySystem.test.ts`: today's eight in order (fails: no such export).

  **Acceptance criteria:**
  - [ ] Today's table gives D, C, G, F, A, B, Bb, Ab, in that order.
  - [ ] On a table written for the test: two notes held by as many chords rank by slots, two equal on both rank from
        C upward, and a sharp and its flat count as one note under the table's first spelling.
  - [ ] `paletteForMeasure` and `stepInPalette` pass their existing tests unmodified.
  - [ ] Mutant killed: the rank by slots first (today's table then swaps Bb and Ab).

  **Verification:**
  - [ ] `npx vitest run src/engine/harmonySystem.test.ts` passes.
  - [ ] `npm run build:types`, `npm run lint` clean.

  **Dependencies:** None.

  **Files:** `src/engine/harmonySystem.ts`, `src/engine/harmonySystem.test.ts`

  **Estimated scope:** S (one export, one test block)

- [x] **Task 2: `harmonySystem.ts` — `noteOnChord`, a tune note on a chord**

  **Description:** Spec §1.7. `noteOnChord(palette, name, inUse?)` returns `{ noteIndex, octaveShift }`: the first
  slot that holds the note, or, where the chord lacks it, the slot of the chord note fewest semitones away, up or
  down. `inUse` is the set of tune notes this chord holds, read by pitch class; it settles a tie. A bend that crosses
  C downward is an octave lower (`-1`), one that crosses B upward an octave higher (`1`), any other `0`.

  **Proof:** RED test — `src/engine/harmonySystem.test.ts`: a held note, a bent note, a tie, a bend across the
  octave.

  **Acceptance criteria:**
  - [ ] A note the chord holds plays from the first slot that holds it, with no shift, under either spelling (an Eb
        is found on a chord that spells it D#).
  - [ ] A note the chord lacks plays as the chord note fewest semitones away. On `B F# D# C# A B D# F#` a C with
        nothing in use plays as the B below it, an octave down; no bend that stays inside C to B shifts.
  - [ ] Two equally close: the one that is not in `inUse`; when both or neither are in it, the lower.
  - [ ] Mutants killed: the tie sent up; the shift dropped.

  **Verification:**
  - [ ] `npx vitest run src/engine/harmonySystem.test.ts` passes.
  - [ ] `npm run build:types`, `npm run lint` clean.

  **Dependencies:** None.

  **Files:** `src/engine/harmonySystem.ts`, `src/engine/harmonySystem.test.ts`

  **Estimated scope:** S

- [x] **Task 3: `harmonySystem.ts` — `nextChordStart`, the measure a chord begins on**

  **Description:** Spec §1.9. `nextChordStart(measure)` is the first measure at or after `measure` on which a chord
  begins. It is the one new read of how long a chord holds, and it lives beside `MEASURES_PER_PALETTE_ENTRY`, which
  stays private. Everything outside this file that needs a chord boundary asks it.

  **Proof:** RED test — `src/engine/harmonySystem.test.ts`.

  **Acceptance criteria:**
  - [ ] A chord's first measure gives itself; a measure inside a chord gives the next chord's first measure.
  - [ ] It agrees with `paletteForMeasure`: the palette changes at every measure it returns and at no other, over
        the first 48 measures.

  **Verification:**
  - [ ] `npx vitest run src/engine/harmonySystem.test.ts` passes.
  - [ ] `npm run build:types`, `npm run lint` clean.

  **Dependencies:** None.

  **Files:** `src/engine/harmonySystem.ts`, `src/engine/harmonySystem.test.ts`

  **Estimated scope:** XS

- [x] **Task 4: `melodyJourney.ts` — `journeyTripAt`, where a trip starts and ends**

  **Description:** Spec §1.9. `journeyTripAt(key, measure)` returns `{ index, start, end }`: the trip `measure` falls
  in, counted from 0 on the journey's shares (the `trips` memo `drawnTo` keeps), and the measures it runs over,
  `[start, end)`, at `JOURNEY_TIME_MAX` (the max time every robot travels at, as `journeyTurns` reads). It draws as
  far ahead as the trip's end needs and changes no existing function.

  **Proof:** RED test — `src/engine/melodyJourney.test.ts`, on journeys found by key so the cases are real trips.

  **Acceptance criteria:**
  - [ ] Every measure inside a trip gives the same trip; its `end` gives the next trip, whose `start` it is; the
        trips cover the measures from 0 with no gap.
  - [ ] A trip that opens with a drop starts on an odd measure. A robot that has crossed reads the same count from
        `journeyAt(...).trip`.
  - [ ] The same key gives the same trips whichever measure is asked first.
  - [ ] Mutants killed: a robot's lagging trip read in place of the shares'; the end read from the trip's first pair.

  **Verification:**
  - [ ] `npx vitest run src/engine/melodyJourney.test.ts` passes.
  - [ ] `npm run build:types`, `npm run lint` clean.

  **Dependencies:** None.

  **Files:** `src/engine/melodyJourney.ts`, `src/engine/melodyJourney.test.ts`

  **Estimated scope:** S

### Checkpoint A: the reads
- [x] `npm run build:types`, `npm run lint`, `npm test` clean. (2026-11-27, after Task 4: types clean; lint 0 errors
      and 4 warnings, all `react-refresh/only-export-components` in `Scenery.tsx` and `gemShape.tsx`, none this
      branch's; the suite 366 files, 14,904 passed, 0 failed, 2 skipped, the two sim report tests that run only under
      their switch. Results has the run.)
- [x] Four exports exist with their tests, and nothing in `src/` outside the tests calls them. (The four names, and
      the two types that came with them, occur only in `harmonySystem.ts`, `melodyJourney.ts` and their two test
      files.)
- [x] Read: nothing outside `harmonySystem.ts` reads how many measures a chord holds. (`MEASURES_PER_PALETTE_ENTRY`
      is read by `paletteForMeasure` and `nextChordStart` and nothing else, and `paletteForMeasure`'s one caller is
      still `stepNotes`. `journeyTripAt` and its tests count no chord. `harmonySystem.test.ts`, the module's own
      tests, steps the table two measures at a time, as it did before this branch.)
- [x] Reviewed with Crawford before Phase 2. (2026-11-27: he asked for Phase 2 built, in a new session, and asked
      for no change to Phase 1.)

---

### Phase 2: The tune (pure: `src/engine/worldTune.ts`)

Each step is a pure function of its numbers and a `rand` (spec §4), so a test hands it a syncopation of 0 or 1
without hunting for a world that draws it. Every decision takes a fixed number of draws, used or not.

- [x] **Task 5: `worldTune.ts` — the shares**

  **Description:** Spec §1.3. A new file. `tuneShares(rand)` takes four draws in order (which leads, the leader's
  share, the second share, syncopation) and returns the leader (`'long' | 'short' | 'rest'`), the three shares in
  sixteenths, and the syncopation from 0 to 1. The second share is a share of what is left (A1). The three are
  rounded by largest remainder so they sum to `16 × TUNE_BARS` (A2); an exact tie in remainders goes to the earlier
  of long, short, rest. Adds `TUNE_BARS` and the eight odds and share constants of spec §4.

  **Proof:** RED test — `src/engine/worldTune.test.ts`: the three shares sum to 32 (fails: no such file).

  **Acceptance criteria:**
  - [ ] Over 5,000 draws each leader comes up within three points of its odds, as the constants give them.
  - [ ] Each share lies inside the range the constants bound for its leader (today's draws fill 16–23, 7–14 and
        1–4 sixteenths of long, short and rest when long notes lead; the same with long and short swapped when short
        notes lead; 10–16, 2–5 and 13–19 when rests lead), and the three always sum to `16 × TUNE_BARS`.
  - [ ] Four draws are taken, in that order.
  - [ ] Mutant killed: the second share taken as points of the whole.

  **Verification:**
  - [ ] `npx vitest run src/engine/worldTune.test.ts` passes.
  - [ ] `npm run build:types`, `npm run lint` clean.

  **Dependencies:** None.

  **Files:** `src/engine/worldTune.ts`, `src/engine/worldTune.test.ts`, `src/constants/index.ts`

  **Estimated scope:** S (a new file with one function)

- [x] **Task 6: `worldTune.ts` — the long notes**

  **Description:** Spec §1.4. `placeLongNotes(share, syncopation, rand, total = 16 × TUNE_BARS)` returns the long
  notes as `{ start, sixteenths }`. Three draws: the split (an even pick among the ways to split the share into the
  most different lengths of `TUNE_LONG_MIN_SIXTEENTHS` to `TUNE_NOTE_MAX_SIXTEENTHS`, A4), the order, and the places
  (an even pick among every way to set the lengths down in that order, inside the grid, without overlap, with exactly
  `round(syncopation × k)` starts off the beat, A5). With no such placement, the nearest count that some placement
  has. If no split into *k* lengths can meet the count, a split into *k* − 1 is tried first. Adds the two length
  constants.

  **Proof:** RED test — `src/engine/worldTune.test.ts`.

  **Acceptance criteria:**
  - [ ] For every share from 5 to 23 the notes' sixteenths sum to the share, in the most different lengths it allows
        (one for 5–10, two for 11–17, three for 18–23), none overlapping and none past the end of the grid. A note
        may cross the middle bar line. A share under 5 places nothing.
  - [ ] At syncopation 0 every start is on a beat, and at 1 none is.
  - [ ] On a one-bar grid (`total` 16), a share of 16 at syncopation 0 is one note on the beat: two different
        lengths would leave one off it, so the split falls back to *k* − 1.
  - [ ] Three draws are taken whatever is used.
  - [ ] Mutant killed: the split skipped (one note of the whole share).

  **Verification:**
  - [ ] `npx vitest run src/engine/worldTune.test.ts` passes.
  - [ ] `npm run build:types`, `npm run lint` clean.

  **Dependencies:** Task 5 (the file).

  **Files:** `src/engine/worldTune.ts`, `src/engine/worldTune.test.ts`, `src/constants/index.ts`

  **Estimated scope:** M (the enumeration of splits and placements)

- [x] **Task 7: `worldTune.ts` — the short notes, and the rests they leave**

  **Description:** Spec §1.5 (A6). `placeShortNotes(share, syncopation, taken, rand, total)` returns the short notes
  placed on the sixteenths the long notes (`taken`) leave free. The lengths: 1 + 2 + 3 + 4 for each whole 10
  sixteenths of the share, and what is left as the most different lengths of 1 to 4 that sum to it (a drawn pick
  where there are two ways). `round(syncopation × count)` of them aim off the beat, and which is drawn. They are
  placed longest first: an even pick among the free starts of the note's kind; with none of its kind, among the
  others; with nowhere at all, one sixteenth shorter and tried again; a note that reaches nothing is left out. The
  rests are the sixteenths no note covers.

  **Proof:** RED test — `src/engine/worldTune.test.ts`.

  **Acceptance criteria:**
  - [ ] The notes never cover more sixteenths than the share; each is 1 to 4 long, inside the grid, on sixteenths
        that neither a long note nor another short note holds.
  - [ ] At syncopation 0 every note that has a free start on a beat takes one; at 1 every note that has a free start
        off the beat takes one.
  - [ ] A share of 10 is the lengths 1, 2, 3 and 4; a left-over of 5 is 1 + 4 or 2 + 3, both seen over many draws.
        With no room at all nothing is placed.
  - [ ] One draw for the split, one for which notes are off the beat, and one a note, taken whether used or not.

  **Verification:**
  - [ ] `npx vitest run src/engine/worldTune.test.ts` passes.
  - [ ] `npm run build:types`, `npm run lint` clean.

  **Dependencies:** Task 6.

  **Files:** `src/engine/worldTune.ts`, `src/engine/worldTune.test.ts`

  **Estimated scope:** M

- [x] **Task 8: `worldTune.ts`, `melodyGenerator.ts` — the notes**

  **Description:** Spec §1.6 (A7, A9, A10). `tunePlaces(notes, pitchRepeat, rand)` gives each note, in start order,
  its place in `commonNotes()`, 0 to 7. A note belongs to the bar it starts in. Bar 1: a weighted draw on
  `NOTE_INDEX_WEIGHTS`, which `melodyGenerator.ts` now exports, unchanged. If bar 1 has two notes or more and all
  drew one place, its last note is drawn again from the other seven, by the same weights. Bar 2: each note takes the
  place of the matching note of bar 1 on a roll under `pitchRepeat`, else a weighted draw of its own; the match is by
  order, round and round. Two draws a note (the roll and the pick) and one redraw draw after bar 1's notes, each
  taken whether used or not.

  **Proof:** RED test — `src/engine/worldTune.test.ts`.

  **Acceptance criteria:**
  - [ ] Over many seeds a bar-1 note's places follow the weights (place 0 the most drawn, each place within three
        points of its weight), and a bar 1 of two notes or more is never all one place.
  - [ ] At a Pitch Repeat of 1 every bar-2 note has the place of its match in bar 1, by order, round and round when
        bar 2 has more notes; at 0 none is copied. A bar 1 with no note leaves bar 2 its own draws.
  - [ ] A note's two draws are the same whatever an earlier note's outcome was.
  - [ ] `melodyGenerator.test.ts` passes unmodified.
  - [ ] Mutant killed: the echo matched by step in place of order.

  **Verification:**
  - [ ] `npx vitest run src/engine/worldTune.test.ts src/engine/melodyGenerator.test.ts` passes.
  - [ ] `npm run build:types`, `npm run lint` clean.

  **Dependencies:** Task 5 (the file).

  **Files:** `src/engine/worldTune.ts`, `src/engine/worldTune.test.ts`, `src/engine/melodyGenerator.ts`

  **Estimated scope:** S

- [x] **Task 9: `worldTune.ts` — a world's tune, and the 121 worlds**

  **Description:** Spec §1.2 (1), §4. `worldTune(worldKey)` makes the three streams (`:tune:shares`, `:tune:rhythm`,
  `:tune:notes`), draws Pitch Repeat as the notes stream's first draw (`TUNE_PITCH_REPEAT_MIN` to `MAX`, added
  here), calls Tasks 5 to 8's steps and returns the `WorldTune`: its notes (`start`, `sixteenths`, `common`), its
  leader, its shares as aimed for, its syncopation and its Pitch Repeat. Memoised per key, as the journey's shares
  are. A new sweep file holds every sim world's tune to the rhythm's invariants.

  **Proof:** RED test — `src/engine/worldTune.test.ts` (the same key gives the same tune) and
  `src/engine/worldTune.worlds.test.ts` (the sweep).

  **Acceptance criteria:**
  - [ ] The same key gives the same tune on every call, and two keys differ.
  - [ ] Each part reads its own stream: the tune equals the steps run on those three streams, and Pitch Repeat is
        the first draw of `:tune:notes` whatever the rhythm drew.
  - [ ] Over the 121 sim worlds (`SIM_SEED_COORDS`): no tune has overlapping notes or a note outside the two bars,
        the long share is met exactly, every `common` is 0 to 7, and every tune has at least one note.
  - [ ] The sweep's run time is noted in the commit.

  **Verification:**
  - [ ] `npx vitest run src/engine/worldTune.test.ts src/engine/worldTune.worlds.test.ts` passes.
  - [ ] `npm run build:types`, `npm run lint` clean.

  **Dependencies:** Tasks 5, 6, 7, 8.

  **Files:** `src/engine/worldTune.ts`, `src/engine/worldTune.test.ts`, `src/engine/worldTune.worlds.test.ts`,
  `src/constants/index.ts`

  **Estimated scope:** S

- [x] **Task 10: `worldTune.ts` — the tune on a chord, in a singer's register**

  **Description:** Spec §1.7, §1.8 (A11, A12). `singersTune(tune, palette, singer)` returns one array of ordinary
  `MelodyEvent`s a bar. Each note is an event in the bar it starts in: `startStep` 1 to 16, `sixteenths` its whole
  length (a note that crosses the bar line keeps it, so a length past 16 is real), `noteIndex` the chord's slot for
  it (`noteOnChord`, handed the tune's notes this chord holds as `inUse`), `octave` the middle of the singer's
  `octaveRange`, `floor((min + max) / 2)`, moved by a bend's shift when that stays inside the range. `length` is a
  placeholder, never read while `sixteenths` is present. A tune's slots on a chord are worked out once per chord.
  This task is the singer with a floor of 1; Task 11 is the slow one. The comment on `MelodyEvent.sixteenths` in
  `Robot.ts` changes in this commit: the tune writes it too, and past 16.

  **Proof:** RED test — `src/engine/worldTune.test.ts`; the sweep gains the chords.

  **Acceptance criteria:**
  - [ ] A held note is on its first slot and a bent one on the closest chord note; a tie goes to the note the tune is
        not using on that chord, else down.
  - [ ] The octave is the middle of the range; a shift is taken inside the range and dropped outside it (a range of
        one octave drops every shift).
  - [ ] A floor of 1 keeps every note at its written start and length; no event has a rest, a mark, a pitch step or
        a pitch lock; the same tune, chord and singer give the same events, ids included.
  - [ ] The sweep: for every sim world and every chord the table plays (read measure by measure through
        `paletteForMeasure`), every event's slot is 0 to 7.
  - [ ] Mutant killed: the tie rule's third case dropped (`inUse` not handed on).

  **Verification:**
  - [ ] `npx vitest run src/engine/worldTune.test.ts src/engine/worldTune.worlds.test.ts` passes.
  - [ ] `npm run build:types`, `npm run lint` clean.

  **Dependencies:** Tasks 1, 2, 9.

  **Files:** `src/engine/worldTune.ts`, `src/engine/worldTune.test.ts`, `src/engine/worldTune.worlds.test.ts`,
  `src/types/Robot.ts`

  **Estimated scope:** M

- [x] **Task 11: `worldTune.ts` — the slow singer**

  **Description:** Spec §1.8 (A13). With the singer's floor *f*, over the tune's notes in order: a note at least *f*
  sixteenths long is kept; any other is tied into the kept note before it (it is left out, and that note sounds on to
  its end); one with no kept note before it is left out; and if no note is *f* long, the tune's longest (the earliest
  of equals) is kept as if it were.

  **Proof:** RED test — `src/engine/worldTune.test.ts`: each of the four rules on a tune written for the test.

  **Acceptance criteria:**
  - [ ] Each rule holds on its own case. A tied note ends where its last tied note ended, may cross the bar line and
        may be longer than a bar, and keeps the pitch it was struck on.
  - [ ] A floor of 1 changes nothing (Task 10's cases pass unmodified).
  - [ ] The sweep: for every sim world's tune and every floor from 1 to 16, the singer's version has at least one
        note.
  - [ ] Mutant killed: rule 4 dropped.

  **Verification:**
  - [ ] `npx vitest run src/engine/worldTune.test.ts src/engine/worldTune.worlds.test.ts` passes.
  - [ ] `npm run build:types`, `npm run lint` clean.

  **Dependencies:** Task 10.

  **Files:** `src/engine/worldTune.ts`, `src/engine/worldTune.test.ts`, `src/engine/worldTune.worlds.test.ts`

  **Estimated scope:** S

### Checkpoint B: the tune
- [x] `npm run build:types`, `npm run lint`, `npm test` clean. (2026-11-27, after Task 11: types clean; lint 0 errors
      and the 4 warnings Checkpoint A had, none this branch's; the suite 368 files, 15,004 passed, 0 failed, 2
      skipped, the two sim report tests. Results has the run.)
- [x] `worldTune.ts` imports no store, no clock, no Tone and no GSAP (spec §3), and no tune note, event or robot
      carries a note name. (Read: it imports `alea`, the constants, `harmonySystem.ts` for `commonNotes` and
      `noteOnChord`, `melodyGenerator.ts` for a bar's sixteen steps and the weights, and the `MelodyEvent` type; what
      those reach is `randomId.ts`, `articulation.ts` and types. A tune note is `{ start, sixteenths, common }`, an
      event `{ id, startStep, length, noteIndex, octave, sixteenths }`, and nothing is written to a robot. A letter
      is read from the chord table in one place, where a tune's slots on a chord are worked out, and what is kept
      there is slots, under the chord's own names.)
- [x] Every mutant named in Tasks 5 to 11 was run and is recorded in its commit. (Five are named, in Tasks 5, 6, 8,
      10 and 11, and they are spec §5.1's five for this file. 186 were run in all. Results has the table.)
- [x] Reviewed with Crawford before Phase 3. (2026-11-28: marked passed at his word, "Mark them as passed". He built
      on past it and waived the review.)

---

### Phase 3: The presentation (pure: `src/engine/tunePresentation.ts`)

- [x] **Task 12: `tunePresentation.ts` — spans**

  **Description:** Spec §1.9 (A14). A new file. `tuneSpanAt(worldKey, measure)` returns the span `measure` falls in:
  `{ index, start, end }`. A span is a trip of the fleet's journey (`journeyTripAt` on
  `journeyKey(worldKey, { kind: 'fleet' })`) that is longer than `TUNE_SHORT_TRIP_MEASURES`, with every short trip
  after it. Span 0 starts at measure 0 whatever its first trip's length. A span starts on the first measure at or
  after its trip's start on which a chord begins (`nextChordStart`), and ends where the next starts. Memoised per
  key, drawn as far as asked. Adds `TUNE_SHORT_TRIP_MEASURES`.

  **Proof:** RED test — `src/engine/tunePresentation.test.ts`, on journeys found by key.

  **Acceptance criteria:**
  - [ ] Span 0 starts at 0. A trip of `TUNE_SHORT_TRIP_MEASURES` or fewer starts no span; a trip one measure longer
        does.
  - [ ] Every span starts on a chord's first measure (a trip that opens with a drop starts its span a bar later),
        each start is after the one before, and the spans cover the measures from 0 with no gap.
  - [ ] The same key gives the same spans whichever measure is asked first.
  - [ ] Mutant killed: the short-trip rule off by one.

  **Verification:**
  - [ ] `npx vitest run src/engine/tunePresentation.test.ts` passes.
  - [ ] `npm run build:types`, `npm run lint` clean.

  **Dependencies:** Tasks 3, 4.

  **Files:** `src/engine/tunePresentation.ts`, `src/engine/tunePresentation.test.ts`, `src/constants/index.ts`

  **Estimated scope:** S

- [x] **Task 13: `tunePresentation.ts` — which spans carry the tune**

  **Description:** Spec §1.10 (A15). `tunePlaceAt(worldKey, amount, measure)` returns null when the measure's span
  has no tune. Span 0 never carries it. A later span carries it when its roll,
  `` alea(`${worldKey}:tune:span:${index}`) ``, is under `amount ÷ 100`. The place carries its span and `carried`,
  the number of carrying spans before this one at this amount. No history: every span is read as if the amount had
  always held. (The cycle's fields come in Task 14.)

  **Proof:** RED test — `src/engine/tunePresentation.test.ts`.

  **Acceptance criteria:**
  - [ ] Span 0 never carries the tune. At 0 no span does, and at 100 every later span does.
  - [ ] A span that carries at 30 still carries at 60.
  - [ ] `carried` counts the carrying spans before this one, at this amount.
  - [ ] Mutants killed: the roll compared the wrong way; `carried` read as the span's index.

  **Verification:**
  - [ ] `npx vitest run src/engine/tunePresentation.test.ts` passes.
  - [ ] `npm run build:types`, `npm run lint` clean.

  **Dependencies:** Task 12.

  **Files:** `src/engine/tunePresentation.ts`, `src/engine/tunePresentation.test.ts`

  **Estimated scope:** S

- [x] **Task 14: `tunePresentation.ts` — the cycle, and the statement in the clear**

  **Description:** Spec §1.11, §1.14 (A16, A21). A carrying span is cut into cycles of `2 × TUNE_BARS` measures from
  its first measure: the tune's bars, then as many of the lead's own. The place gains `cycleStart`, `bar` (the bar of
  the tune this measure plays, or null) and `clear`. A statement needs its `TUNE_BARS` measures inside the span: one
  that would not finish is not started, and its measures read `bar` null in a place that is still not null (the span
  still has a lead). `clear` is true on the tune bars of the first cycle of a carrying span whose span before did not
  carry, and nowhere else.

  **Proof:** RED test — `src/engine/tunePresentation.test.ts`.

  **Acceptance criteria:**
  - [ ] From the span's first measure `bar` reads 0, 1, null, null, round and round, and `cycleStart` is each
        cycle's first measure. The bar is counted from the span's start, never from a chord's first measure.
  - [ ] In a span whose length leaves one measure for its last cycle, that measure reads `bar` null; with two left,
        the statement is started.
  - [ ] `clear` is true on exactly the two tune bars of the first cycle of a carrying span that follows one without
        the tune, and false on that cycle's other bars, on later cycles, and in a span that follows a carrying one.
  - [ ] Mutant killed: a statement started with one measure left.

  **Verification:**
  - [ ] `npx vitest run src/engine/tunePresentation.test.ts` passes.
  - [ ] `npm run build:types`, `npm run lint` clean.

  **Dependencies:** Task 13.

  **Files:** `src/engine/tunePresentation.ts`, `src/engine/tunePresentation.test.ts`

  **Estimated scope:** S

- [x] **Task 15: `tunePresentation.ts` — the order of singers**

  **Description:** Spec §1.12 (A17). `tuneOrder(worldKey, roster, carried)` returns the robot ids that may be asked
  to sing, first to last. Each robot has a place, a draw from `` alea(`${worldKey}:tune:order:${robot.id}`) ``. The
  freelancers (no `companyId`) come first in the order of their draws, then the company robots in theirs, and each of
  the two lists is turned by `carried`. It reads only `id` and `companyId`.

  **Proof:** RED test — `src/engine/tunePresentation.test.ts`.

  **Acceptance criteria:**
  - [ ] Every freelancer comes before every company robot, whatever the turn, and the same world and roster give the
        same order.
  - [ ] `carried + 1` starts each list on its next robot, and a turn past the end of a list wraps.
  - [ ] Moving one robot into a company leaves every other robot's place among its own list as it was.
  - [ ] Mutant killed: the two lists turned as one.

  **Verification:**
  - [ ] `npx vitest run src/engine/tunePresentation.test.ts` passes.
  - [ ] `npm run build:types`, `npm run lint` clean.

  **Dependencies:** Task 12 (the file).

  **Files:** `src/engine/tunePresentation.ts`, `src/engine/tunePresentation.test.ts`

  **Estimated scope:** S

### Checkpoint C: the presentation
- [x] `npm run build:types`, `npm run lint`, `npm test` clean. (2026-11-27, after Task 15: types clean; lint 0 errors
      and the 4 warnings Checkpoints A and B had, none this branch's; the suite 369 files, 15,034 passed, 0 failed, 2
      skipped, the two sim report tests. Results has the run.)
- [x] `tunePresentation.ts` is pure, and nothing in it reads how many measures a chord holds (it asks
      `nextChordStart`). (Read: it imports `alea`, the two constants, `nextChordStart` from `harmonySystem.ts`,
      `journeyKey` and `journeyTripAt` from `melodyJourney.ts`, and the `Robot` type. `harmonySystem.ts` imports
      nothing; what `melodyJourney.ts` reaches is `melodyDevelopment.ts`, `melodyGenerator.ts`, `randomId.ts`,
      `articulation.ts`, the constants and types. No store, no clock, no Tone, no GSAP. The one number of measures
      it counts is a cycle's, `2 × TUNE_BARS`, which is the tune's. Two cases run it under chords of eight measures
      and of one, and its spans follow them.)
- [x] The same world at the same measure gives the same place and the same order (spec §5.5's first criterion, as
      far as the pure half goes). (Tests: a module that has read nothing gives the same spans whichever measure is
      asked first, the same places read backwards at one amount after another module read two, and the same orders
      whichever world and roster is asked first. A robot's id is a function of the world's coordinates
      (`generateRobotId` in `spawnSystem.ts`), so the order's draws are the same on every load.)
- [x] Reviewed with Crawford before Phase 4. (2026-11-28: marked passed at his word, "Mark them as passed". He built
      on past it and waived the review.)

---

### Phase 4: The numbers (no live change; nothing is heard yet)

- [x] **Task 16: Run — the tunes, the chords and the singers over the 121 worlds**

  **Description:** Spec §5.3's first three rows. One table, a row a world: the leader; the shares aimed for and met;
  how many notes; the long lengths; the syncopation aimed for and met; how much of the tune plays as written across
  the chords, and its largest bend; how many of the world's twelve robots sing it whole; what its slowest robot's
  version keeps. The robots are the roster baseline's, their floors at the top of the theme's tempo band, as
  `melodyDevelopment.worlds.test.ts` builds them. Then across the worlds: how many tunes share a rhythm, how many
  share their notes, how many are the same tune; by how much the short share falls short; and on how many note and
  chord pairs two tune notes become one (the spec's 12.5 % with every tie sent down, which A11's rule is there to
  lower). The run also names three worlds for Gate B: one led by long notes, one by short notes, one by rests.

  **Proof:** Run — a throwaway `vite-node` script in the scratchpad, `npx vite-node --root <repo> <script>`.

  **Acceptance criteria:**
  - [ ] The tables are in Results with the date, what the script did, and the three worlds named.
  - [ ] Each of spec §1.3's and §1.7's measured numbers is marked as matched or not by the built generator, with no
        constant changed.

  **Verification:**
  - [ ] The run's output pasted into Results as written.

  **Dependencies:** Checkpoints B and C.

  **Files:** `docs/tasks/WORLD_MELODY.md`

  **Estimated scope:** S (a script and a table)

- [x] **Task 17: Run — presence and casting**

  **Description:** Spec §5.3's fourth and fifth rows. **Presence**, from `tunePlaceAt` over 2,000 measures a world,
  with the dial at 30, 50, 70 and 100: the share of measures a statement sounds in; the wait for the first entry in
  measures and in seconds at 60 BPM; the longest run of measures with no statement. **Casting**, from the shift sim
  at 60 BPM (`buildShiftSimRoster` and `stepShiftLifecycle` over `SIM_SEED_COORDS`, as `runShiftCoverSim` steps
  them), with every later span carrying: of all statements, the share with a freelancer out who is not leaving during
  it, the share with only a company robot, and the share with nobody the order can use. The sim knows docking only,
  so it stands for the Full tier (A25).

  **Proof:** Run — a throwaway `vite-node` script, as Task 16's.

  **Acceptance criteria:**
  - [ ] Both tables are in Results with the date and what the script did.
  - [ ] The presence table sits beside Q1's default band (30 to 70), so he can set the band from it.

  **Verification:**
  - [ ] The run's output pasted into Results as written.

  **Dependencies:** Checkpoint C.

  **Files:** `docs/tasks/WORLD_MELODY.md`

  **Estimated scope:** S

### Checkpoint = Gate A: the numbers (stop)
- [x] `npm run build:types`, `npm run lint`, `npm test` clean. (Checkpoint C's run stands: Tasks 16 and 17 changed
      this file alone, so nothing under `src/` has moved since 6e7c18f8.)
- [x] Results holds Task 16's and Task 17's tables.
- [x] **Crawford reads them and keeps or moves** spec §4's constants, §7.1's rules (A1 to A22), and Q1's band and
      label. (2026-11-28: the band moves to 70 to 100, the label stays "Melody", and nothing else moves. Results,
      "Gate A and Gate B: his answers".) Nothing is wired or heard yet. (Not read yet. The build went on past this gate on his prompt of
      2026-11-27, "implement each remaining task in each phase", with every constant, rule, band and label at its
      first cut. Results, "Gate A", lists what the tables put to him.)

- [x] **Task 18: The picks, pinned** (2026-11-28: the band to 70 to 100, nothing else moved; Results, "Task 18")

  **Description:** Whatever Gate A moved is changed in `src/constants/index.ts` and the spec, the runs it touches are
  run again into Results, and any test that names a moved value moves in the same commit. A moved rule (one of A1 to
  A22) is a task of its own, inserted here with its RED test. With nothing moved, this task is a line in Results
  saying so.

  **Proof:** RED test where a rule moves (the test fails first); otherwise Run.

  **Acceptance criteria:**
  - [x] The constants are Gate A's, each with his date in its comment. (The one that moved is a band, so it is in
        `src/data/bands/classic.ts`, not `src/constants/index.ts`.)
  - [x] Results holds the final rows, and spec §4 and §7 carry the same numbers and rules.

  **Verification:**
  - [ ] `npx vitest run src/engine/worldTune.test.ts src/engine/worldTune.worlds.test.ts src/engine/tunePresentation.test.ts`
        passes.
  - [ ] `npm run build:types`, `npm run lint` clean.

  **Dependencies:** Gate A.

  **Files:** `src/constants/index.ts`, the test files whose values move, `docs/specs/WORLD_MELODY.md`, this file

  **Estimated scope:** XS to S

---

### Phase 5: The engine (the engine's dial is 0, so the live world does not change)

- [x] **Task 19: `melodyRegistry.ts` — the lead's tune entries**

  **Description:** Spec §1.13. `entriesForStep(robotOf, worldKey, bpmTop, at, tune?)` gains a fifth argument: the
  measure's lead (`TuneLead`: `robotId`, `bar`, `clear`, exported here) with the measure's palette. For the lead on a
  tune bar, `entriesOnStep` gives the tune's entries for that bar: `singersTune(worldTune(worldKey), palette,
  { floor, octaveRange })[bar]`, the floor as the journey reads it (`robotJourney`). They are kept by step per bar,
  chord, floor, octave range and world key, four a robot, least recently read first out, as the developed melodies
  are. Every other robot, and the lead on its own bars, gets what it gets today. AudioEngine's call does not pass the
  argument yet.

  **Proof:** RED test — `src/engine/audioEngine/melodyRegistry.test.ts` (new): the lead's entries on a tune bar are
  the tune's.

  **Acceptance criteria:**
  - [ ] With no fifth argument, or a lead whose `bar` is null, every robot's entries equal the call without it.
  - [ ] For the lead on a tune bar its entries are the tune's for that bar, palette and singer, each with no accent,
        level, floor or click-track flag; every other robot's are untouched, in registration order.
  - [ ] A robot the store does not hold, or one on the Click Track, plays what is registered even when named as the
        lead.
  - [ ] A repeat read hands back the kept entries; a new chord, bar, floor, octave range or world key builds once.

  **Verification:**
  - [ ] `npx vitest run src/engine/audioEngine/melodyRegistry.test.ts src/engine/AudioEngine.test.ts` passes.
  - [ ] `npm run build:types`, `npm run lint` clean.

  **Dependencies:** Task 11.

  **Files:** `src/engine/audioEngine/melodyRegistry.ts`, `src/engine/audioEngine/melodyRegistry.test.ts`

  **Estimated scope:** M

- [x] **Task 20: `AudioEngine.ts` — the measure's lead, and the engine's copy of the dial**

  **Description:** Spec §1.12, §1.15 (A18, A19). `AudioEngine.setTuneAmount(amount)` keeps the dial in module state:
  clamped to `TUNE_AMOUNT_MIN`–`TUNE_AMOUNT_MAX` (added here), a NaN read as 0, kept through `killAll`, 0 until
  something pushes. `tuneLeadAt(measure)` returns the measure's `TuneLead` or null. At 0, and where `tunePlaceAt`
  gives no place, there is none. Otherwise the lead is the first robot of `tuneOrder` that can sing: the store holds
  it, it is not on the Click Track, `mayRobotTrigger` passes it, no station fade is recorded for it, and its
  `exitsAtMeasure` is not one of the statement's measures. It is read when a measure is first asked for and kept: the
  cycle's lead stays for its four measures while it can still trigger, the first robot that can sing takes over from
  the measure it cannot (and is kept in turn), and a measure with nobody is asked again at the next. Answers are kept
  per world key, dial value and measure, a few measures deep, and `killAll` drops them. Nothing calls `tuneLeadAt`
  yet.

  **Proof:** RED test — `src/engine/AudioEngine.test.ts`, in worlds and measures found with `tunePlaceAt`.

  **Acceptance criteria:**
  - [ ] With nothing pushed, at 0, in span 0 and in a span without the tune there is no lead. `setTuneAmount` clamps
        (150 reads as 100, −5 and NaN as 0) and its value survives `killAll`.
  - [ ] The lead is the first robot in the order that can sing: a muted robot, a docked one, one outside the sounding
        set, one not soloed under a Solo, one on the Click Track, one with a station fade recorded and one whose
        `exitsAtMeasure` is in the statement are each passed over. With nobody, none.
  - [ ] The lead is the same for the four measures of its cycle and for a second read of a measure; when it can no
        longer trigger, the next robot that can sing has the following measure and keeps the cycle.
  - [ ] A dial move and a new world key each give a fresh read, and after `killAll` nothing is kept.
  - [ ] Mutant killed: the memo keyed on the measure alone.

  **Verification:**
  - [ ] `npx vitest run src/engine/AudioEngine.test.ts` passes.
  - [ ] `npm run build:types`, `npm run lint` clean.

  **Dependencies:** Tasks 14, 15.

  **Files:** `src/engine/AudioEngine.ts`, `src/engine/AudioEngine.test.ts`, `src/constants/index.ts`

  **Estimated scope:** M

- [x] **Task 21: `AudioEngine.ts` — `stepNotes` plays the tune**

  **Description:** Spec §1.13. `stepNotes` asks `tuneLeadAt(at.measure)` once a step and, when there is a lead on a
  tune bar, hands it to `entriesForStep` with the measure's palette, which it still reads once. The tune's notes then
  resolve as any event's: the slot through the palette, `sixteenths` in seconds at the live tempo, the velocity any
  unaccented note has, the singer's Dynamics and the fleet's Humanize (A22), `time + MIN_LEAD`. The trigger and the
  early announcement both come through here, so they agree.

  **Proof:** RED test — `src/engine/AudioEngine.test.ts`: on a tune bar the lead's notes are the tune's.

  **Acceptance criteria:**
  - [ ] On a tune bar the lead's notes are the tune's for that bar on the measure's chord (name, octave, length in
        seconds), with no accent multiplier, at `time + MIN_LEAD` plus its Humanize roll; on the cycle's other two
        bars they are its own. At most one robot is on the tune in a measure.
  - [ ] Every other robot's notes are, step for step, what they are with the dial at 0; and with the dial at 0 every
        robot's notes are today's over a whole carrying span.
  - [ ] An earlier read of a step (the announcement's) and the trigger's read give the same notes.
  - [ ] `paletteForMeasure` is read once a step.

  **Verification:**
  - [ ] `npx vitest run src/engine/AudioEngine.test.ts src/engine/audioEngine/melodyRegistry.test.ts` passes.
  - [ ] `npm run build:types`, `npm run lint` clean.

  **Dependencies:** Tasks 19, 20.

  **Files:** `src/engine/AudioEngine.ts`, `src/engine/AudioEngine.test.ts`

  **Estimated scope:** S

- [x] **Task 22: `headroom.ts`, `AudioEngine.ts` — the dip in `busGainTarget`**

  **Description:** Spec §1.14 (A20, A21). `TUNE_DIP_DB` (−4) and `TUNE_CLEAR_DB` (−12) with their gains go beside
  `HIGHLIGHT_DIP_DB` in `headroom.ts`. On a measure's first step `processMelodyStep` takes the measure's lead and
  level (none, the dip, or the clear level on a clear statement's tune bars) into module state. `busGainTarget` gains
  a fourth factor: while a measure has a lead, every other robot's target is multiplied by that level's gain. A robot
  under both this and a Highlight takes the deeper of the two, never their product. This task writes to no existing
  voice: a voice built later, and any Volume or Highlight write, lands on the new target because each already goes
  through `busGainTarget`.

  **Proof:** RED test — `src/engine/AudioEngine.test.ts`: a voice reserved after a carrying measure's first step
  starts at its Volume's gain times `TUNE_DIP_GAIN`.

  **Acceptance criteria:**
  - [ ] While a measure has a lead, a voice reserved for any other robot starts at its Volume's bus gain times
        `TUNE_DIP_GAIN`, and `TUNE_CLEAR_GAIN` on a clear statement's tune bars; the lead's starts at its Volume's
        alone. The level holds on the lead's own bars as on the tune's.
  - [ ] With a Highlight live, a robot under both is at the deeper of the two gains.
  - [ ] A Volume write (`updateRobotMasterVolume`) lands on the dipped target. With no lead every target is today's.
  - [ ] Mutants killed: the dip on the lead; the two dips multiplied.

  **Verification:**
  - [ ] `npx vitest run src/engine/AudioEngine.test.ts src/engine/audioEngine/headroom.test.ts` passes.
  - [ ] `npm run build:types`, `npm run lint` clean.

  **Dependencies:** Task 20.

  **Files:** `src/engine/audioEngine/headroom.ts`, `src/engine/AudioEngine.ts`, `src/engine/AudioEngine.test.ts`

  **Estimated scope:** S

- [x] **Task 23: `AudioEngine.ts` — the ramp on a change, and `killAll`**

  **Description:** Spec §1.14. When a measure's first step finds the lead or the level changed from the last it set,
  every reserved voice ramps to its new target over `TUNE_DIP_RAMP_SECONDS` (0.5, beside `HIGHLIGHT_RAMP_SECONDS`)
  from the tick's own time, through `rampOver`. A robot with a station fade recorded is left alone, as in
  `writeBusGain`. No change, no write, and no step but a measure's first writes. `killAll` clears the level and the
  kept leads, so a replaced world starts with no dip.

  **Proof:** RED test — `src/engine/AudioEngine.test.ts`: one ramp a voice on the first step of a carrying span.

  **Acceptance criteria:**
  - [ ] On a change each reserved voice gets one ramp to its new target, 0.5 s long, from the tick's time: at a
        carrying span's first measure, from the clear level to the dip two measures on, and back up at the span's
        end.
  - [ ] A first step that changes nothing writes nothing, and steps 2 to 16 never write. The ramps are counted on
        gains the test built itself.
  - [ ] A robot under a station fade gets no write. After `killAll` a voice reserved for any robot starts at its
        Volume's gain.
  - [ ] Mutant killed: the write on every step.

  **Verification:**
  - [ ] `npx vitest run src/engine/AudioEngine.test.ts` passes.
  - [ ] `npm run build:types`, `npm run lint` clean.

  **Dependencies:** Task 22.

  **Files:** `src/engine/AudioEngine.ts`, `src/engine/AudioEngine.test.ts`

  **Estimated scope:** S

### Checkpoint D: the engine
- [x] `npm run build:types`, `npm run lint`, `npm test`, `npm run build` all clean. (2026-11-27, after Task 23: types
      clean; lint 0 errors, the 4 warnings the earlier checkpoints had, and one new Babel note that
      `AudioEngine.test.ts` is over 500 kB, which is this branch's; the suite 370 files, 15,115 passed, 0 failed, 2
      skipped; the build built, with the two warnings `main` has. Results has the run and the note.)
- [x] No Tone node, synth or timeline was added, and no timer: the tune's notes go through `stepNotes` and
      `scheduleNote` with `MIN_LEAD`, and the dip rides each robot's existing bus gain (spec §3). (Read, and a search
      of the phase's added source lines: Results.)
- [x] With nothing pushing the dial, the app sounds as `main` does (the engine's copy is 0). (By test and by read,
      not by ear: nothing outside the engine's tests calls `setTuneAmount`, and at 0 every robot's notes and every bus
      target are held to what they were. Results.)
- [x] Reviewed with Crawford before Task 24. (His. Task 24 was run in the same session, on his prompt to implement
      each remaining task. 2026-11-28: marked passed at his word, "Mark them as passed".)

- [x] **Task 24: Run — the cost of a step**

  **Description:** Spec §5.3's last row, as roadmap 93 measured it (docs/PERFORMANCE.md, "Journey dynamics"): one
  fixed fleet of twelve robots, registered, read over measures 1 to 1,500, every step, a warm-up then seven timed
  runs, the median kept. Two arms in one session, switched twice (A, B, A, B): the dial at 0 (`entriesForStep` as
  today), and at 100 (the measure's place and the order's first robot, then `entriesForStep` handed the lead). The
  bar is spec §5.5's: no more than 2 µs a step over today's, read on the whole added read.

  **Proof:** Run — a throwaway `vite-node` script, as Task 16's.

  **Acceptance criteria:**
  - [ ] Results holds both arms' medians and spreads beside roadmap 93's 13.5 µs, with the date and what was run.
  - [ ] The bar is marked met or missed. A miss stops for Crawford with options; the bar is not moved to pass.

  **Verification:**
  - [ ] The run's output pasted into Results as written.

  **Dependencies:** Checkpoint D.

  **Files:** `docs/tasks/WORLD_MELODY.md`

  **Estimated scope:** XS

---

### Phase 6: The dial (the live world changes at Task 27)

The dial is a world's pacing setting, drawn again with each world's name as the tempo is. It is not built on
Humanize's seed-once path (Architecture Decisions).

- [x] **Task 25: `fleet.ts`, `audioRigConfig.ts` — the dial's words and its schema**

  **Description:** Spec §1.15, with Gate A's label. A content entry `'fleet.pacing.tuneAmount'`: the label ("Melody"
  unless he moved it), a unit of " %", and one line of help saying what the share is and that 0 turns the tune off.
  A line in the `'fleet.pacing'` intro's list and a clause in `'fleet.world'`'s. All stand-in copy, in the voice of
  `docs/reference/copy-tone-guide.md`, marked in the file for backlog 62's pass. `TUNE_AMOUNT_SCHEMA` in
  `audioRigConfig.ts`: a horizontal `sliderLinear`, `TUNE_AMOUNT_MIN` to `TUNE_AMOUNT_MAX` by 1, id
  `audioRig.tuneAmount`, a bare Pacing setting like `BPM_SCHEMA`, never in `AUDIO_RIG_CONFIG`'s array.

  **Proof:** RED test — `src/data/audioRigConfig.test.ts`: the schema's range, step, id and labels (fails: no such
  export).

  **Acceptance criteria:**
  - [ ] The schema is as described, and its labels, unit and help come from the content entry.
  - [ ] The `'fleet.pacing'` intro names the dial by its label, as it names the other rows.
  - [ ] `src/content/content.test.ts` passes: no display string sits outside `src/content/`.

  **Verification:**
  - [ ] `npx vitest run src/data/audioRigConfig.test.ts src/content` passes.
  - [ ] `npm run build:types`, `npm run lint` clean.

  **Dependencies:** Gate A (the label); Task 20 (the two bounds).

  **Files:** `src/content/copy/fleet.ts`, `src/data/audioRigConfig.ts`, `src/data/audioRigConfig.test.ts`

  **Estimated scope:** S

- [x] **Task 26: `bandKeys.ts`, `classic.ts`, `globalAudioSeed.ts` — the band and the seed**

  **Description:** Spec §1.15, with Gate A's band. `'tuneAmount'` joins `WORLD_RANGE_KEYS`, and Classic's row is
  `{ min: 30, max: 70 }` unless he moved it. No theme or aspect column names it. `generateTuneAmount(id, name)` in
  `globalAudioSeed.ts`: an even draw (`getUniformSeededVal`) on the world's name at `'globalAudio.tuneAmount'`, into
  `getBand('tuneAmount')`, quantized to the schema's step. Pins moved here: `resolveBands.test.ts`'s 84 bands become
  85, its two world keys three, its expected Classic table gains the row, and its bounds table gains
  `[TUNE_AMOUNT_MIN, TUNE_AMOUNT_MAX]`.

  **Proof:** RED test — `src/utils/globalAudioSeed.test.ts` (no such export) and
  `src/data/bands/resolveBands.test.ts` (the pins fail first).

  **Acceptance criteria:**
  - [ ] `generateTuneAmount` is a whole number inside the loaded world's band, the same for the same name, and over
        many names it reaches both ends of the band.
  - [ ] It is drawn on its own dataId: no other seeded value moves when it is drawn.
  - [ ] Classic holds the row, and a band outside the slider's range is reported as a problem.

  **Verification:**
  - [ ] `npx vitest run src/utils/globalAudioSeed.test.ts src/data/bands` passes.
  - [ ] `npm run build:types`, `npm run lint` clean.

  **Dependencies:** Gate A (the band); Task 25.

  **Files:** `src/data/bands/bandKeys.ts`, `src/data/bands/classic.ts`, `src/utils/globalAudioSeed.ts`,
  `src/utils/globalAudioSeed.test.ts`, `src/data/bands/resolveBands.test.ts`

  **Estimated scope:** S

- [x] **Task 27: `audioStore.ts` — the dial in the store, drawn with each world's name**

  **Description:** Spec §1.15, Q2 as answered. **The live world changes here:** from this commit a world has a tune.
  `tuneAmount` (0 until the first draw; no sentinel) and `setTuneAmount`: truncated to a whole number, clamped to
  0–100, a NaN read as 0, written, then pushed to `AudioEngine.setTuneAmount`. `regenerateTuneAmountFromSeed(id,
  name)` draws `generateTuneAmount` and writes it through the setter. The style-sync
  (`syncGlobalAudioToCurrentAttenuationStyle`) calls it beside `regenerateBpmFromSeed`, so it runs at page load and
  on every change of the world's name. The two engine mocks that list methods by hand gain `setTuneAmount`.

  **Proof:** RED test — `src/stores/audioStore.test.ts`: on module load the dial is a whole number inside its band
  and the engine has been pushed it.

  **Acceptance criteria:**
  - [ ] On module load the dial is a whole number inside its band, pushed to the engine once.
  - [ ] `setTuneAmount` stores and pushes the same value over a table of inputs (a fraction truncated, 150 as 100,
        −5 and NaN as 0), and calls no other engine setter.
  - [ ] A change of the world's name draws the dial again and pushes it, a hand-set value replaced
        (`worldTransition.test.ts`, beside the tempo's two cases). A plot move under the same name leaves a hand-set
        dial where it is.
  - [ ] Mutants killed: the setter not pushing; the draw skipped on a later name change.

  **Verification:**
  - [ ] `npx vitest run src/stores src/systems/worldTransition.test.ts` passes.
  - [ ] The six files that mock `engine/AudioEngine` pass: `src/stores/audioStore.test.ts`,
        `src/stores/audioStore.tempoSync.test.ts`, `src/animation/sceneWash.test.ts`,
        `src/components/panels/screen/screens/OffScreen.test.tsx`, `src/systems/powerController.test.ts`,
        `src/systems/powerController.world.test.ts`.
  - [ ] `npm run build:types`, `npm run lint` clean.

  **Dependencies:** Tasks 20, 26.

  **Files:** `src/stores/audioStore.ts`, `src/stores/audioStore.test.ts`, `src/stores/audioStore.tempoSync.test.ts`,
  `src/systems/worldTransition.test.ts`

  **Estimated scope:** M

- [x] **Task 28: `audioStore.ts`, `worldTransition.ts` — a theme change**

  **Description:** Spec §1.15. `GlobalHalfMoves` gains `tuneAmount`. `deriveGlobalHalfMoves` draws it under each
  loading and carries it only when the two draws differ; `applyGlobalHalfMoves` writes it through the setter. So a
  theme picked in place moves the dial only when its band moves the draw. Where a theme rides on a plot move,
  `regenerateGlobalHalfFromSeed` draws the dial again beside the tempo.

  **Proof:** RED test — `src/systems/aspectDeal.widened.test.ts`: a theme whose band moves the draw writes the dial
  through its setter.

  **Acceptance criteria:**
  - [ ] A theme whose band moves the draw moves the dial, and the engine is pushed the new value; one whose draw
        lands where the old one did carries no `tuneAmount` and pushes nothing.
  - [ ] A theme riding on a plot move draws the dial again (`worldTransition.test.ts`).
  - [ ] A theme picked in place leaves a hand-set dial alone when its band does not move the draw.

  **Verification:**
  - [ ] `npx vitest run src/systems/aspectDeal.widened.test.ts src/systems/worldTransition.test.ts src/stores` passes.
  - [ ] `npm run build:types`, `npm run lint` clean.

  **Dependencies:** Task 27.

  **Files:** `src/stores/audioStore.ts`, `src/systems/worldTransition.ts`, `src/systems/aspectDeal.widened.test.ts`,
  `src/systems/worldTransition.test.ts`

  **Estimated scope:** S

- [x] **Task 29: `FleetParamsScreen.tsx` — the dial in Pacing's first box**

  **Description:** Spec §1.15, Q3 as answered. A third row of box `fleetParams.pacing.p1`, under Tempo and Humanize:
  a `SliderLinear` on `TUNE_AMOUNT_SCHEMA`, its value from the store, its change through a module-level
  `setTuneAmount` as the other rows have. `PacingPanel` subscribes to the value. Nothing else on the screen changes.
  The pinned row count of the first box moves from 2 to 3 in this commit.

  **Proof:** RED test — `src/components/panels/screen/screens/FleetParamsScreen.test.tsx`: the first box holds
  Tempo, Humanize and the dial, a row each.

  **Acceptance criteria:**
  - [ ] The first box holds the three rows in that order, and only Tempo's cell is featured.
  - [ ] The slider shows the stored value, 0 to 100. An edit calls `setTuneAmount` once with the next whole number
        and no other Pacing setter; Home and End reach 0 and 100. Its help button is there.
  - [ ] Pacing re-renders on a `tuneAmount` change, and the other rows keep their values when it moves.

  **Verification:**
  - [ ] `npx vitest run src/components/panels/screen/screens/FleetParamsScreen.test.tsx` passes.
  - [ ] `npm run build:types`, `npm run lint` clean.
  - [ ] Look, at Checkpoint E: Fleet Params, World, Pacing at desktop width and at 360 px. The three rows sit in the
        first box, and the box keeps its width as the dial's readout changes.

  **Dependencies:** Tasks 25, 27.

  **Files:** `src/components/panels/screen/screens/FleetParamsScreen.tsx`,
  `src/components/panels/screen/screens/FleetParamsScreen.test.tsx`

  **Estimated scope:** S

- [x] **Task 30: `session.ts`, `sessionDiff.ts` — a save**

  **Description:** Spec §1.15. `SessionPayload.tuneAmount?`. `buildSessionPayload` writes the live value every time.
  `applySessionPayload` restores it through `setTuneAmount`, after the world change, so a save's value wins over the
  new name's seed. A payload is untrusted there: a `tuneAmount` that is not a finite number is ignored. A payload
  without the field leaves the dial as the world change left it.

  **Proof:** RED test — `src/utils/sessionDiff.test.ts`: a save captures the dial and a load restores it.

  **Acceptance criteria:**
  - [ ] A save carries the live value; a load of it sets the store and pushes the engine, whatever the dial was and
        whichever name the save holds.
  - [ ] A payload with no `tuneAmount`, and one whose `tuneAmount` is a string, a NaN or an infinity, leaves the
        dial where the world change left it.

  **Verification:**
  - [ ] `npx vitest run src/utils/sessionDiff.test.ts` passes.
  - [ ] `npm run build:types`, `npm run lint` clean.

  **Dependencies:** Task 27.

  **Files:** `src/types/session.ts`, `src/utils/sessionDiff.ts`, `src/utils/sessionDiff.test.ts`

  **Estimated scope:** S

- [x] **Task 31: `seedBaseline.ts`, `worldDiffCodec.ts` — a link**

  **Description:** Spec §1.15. `tuneAmount` joins `WorldSeedBaseline` (the name's seeded value under the identity's
  loading), `WorldDiff` and `PACING_KEYS`, and `fillWorldFromSeed` takes the diff's value, else the seed's. On the
  wire its short key is `ta`, checked as a number with the other pacing scalars. The two shared fixtures in
  `src/testUtils/worldLinkFixtures.ts` carry it: the untouched world its seed, the fully edited world a value off its
  seed (the parity-fixture rule).

  **Proof:** RED test — `src/utils/seedBaseline.test.ts`: a dial off its seed is in the diff.

  **Acceptance criteria:**
  - [ ] The diff carries `tuneAmount` only when the payload's value differs from the name's seed, and the fill gives
        back the diff's value, else the seed's.
  - [ ] On the wire `ta` is written when the diff carries the key and absent when it does not, and reads back to the
        same number. A `ta` that is not a number fails the shape check.
  - [ ] `worldLink.test.ts` and `worldLinkBoot.test.ts` pass with the two fixtures carrying the key.
  - [ ] Mutant killed: `ta` written when the value equals the seed.

  **Verification:**
  - [ ] `npx vitest run src/utils/seedBaseline.test.ts src/utils/worldDiffCodec.test.ts src/utils/worldLink.test.ts src/utils/worldLinkBoot.test.ts`
        passes.
  - [ ] `npm run build:types`, `npm run lint` clean.

  **Dependencies:** Tasks 26, 30.

  **Files:** `src/utils/seedBaseline.ts`, `src/utils/worldDiffCodec.ts`, `src/testUtils/worldLinkFixtures.ts`,
  `src/utils/seedBaseline.test.ts`, `src/utils/worldDiffCodec.test.ts`

  **Estimated scope:** S

### Checkpoint E: the dial
- [x] `npm run build:types`, `npm run lint`, `npm test`, `npm run build` all clean (note any failure that is not
      this branch's). (2026-11-28, after Task 31: types clean; lint 0 errors, the 4 warnings and the one Babel note
      Checkpoint D had; the suite 370 files, 15,183 passed, 0 failed, 2 skipped; the build built. Results has the
      run.)
- [x] Task 29's Look, done in a live browser and recorded here, or flagged as not done. (Done headless, on the dev
      server at 1440 px and at 360 px: three rows in the first box, and the box keeps its width as the readout goes
      from 0 % to 100 %. The dial's row is 20 px shorter than its neighbours, having no lore word; that is for his
      eye. Not looked at: a real phone. Results.)
- [x] A world's tune is the same on every load, the dial is drawn with the world's name, and it is saved, loaded
      and linked (spec §5.5). (By test: Results lists which.)
- [x] Reviewed with Crawford before Phase 7. (His. Phase 7 was built in the same session, on his prompt to implement
      each remaining task. 2026-11-28: marked passed at his word, "Mark them as passed".)

---

### Phase 7: The listening switch, and his ear

- [x] **Task 32: `debugParams.ts` — `?tune=always` and `?lead=<n>`**

  **Description:** Spec §1.16 (A24), Q5 as answered: the dev server only. `parseTuneParam(raw)` is on only for
  `always` (any case). `parseLeadParam(raw)` is a whole number from 1 to `MAX_ROBOTS`, else none. The boot-time read
  takes `DEV_TUNING` as an argument of a pure function, so both read as off outside it whatever the URL says.
  `isTuneAlways()` and `getLeadOverride()` hand out the result. Neither is stored, saved or linked, and there is no
  control and no content string.

  **Proof:** RED test — `src/utils/debugParams.test.ts`, beside `parseNotesParam`'s.

  **Acceptance criteria:**
  - [ ] `always`, `ALWAYS` are on; absent, a bare `?tune`, `1`, `on` and anything else are off.
  - [ ] `1` to `12` are that place; `0`, `13`, `2.5`, a word and absent are none.
  - [ ] With the dev flag handed in as false, both are off for every input.

  **Verification:**
  - [ ] `npx vitest run src/utils/debugParams.test.ts` passes.
  - [ ] `npm run build:types`, `npm run lint` clean.

  **Dependencies:** None.

  **Files:** `src/utils/debugParams.ts`, `src/utils/debugParams.test.ts`

  **Estimated scope:** XS

- [x] **Task 33: `tunePresentation.ts`, `AudioEngine.ts` — the switch applied**

  **Description:** Spec §1.16. `tunePlaceAt` gains an `always` argument: every span carries the tune, span 0
  included, whatever the amount, 0 included. No span then follows one without the tune, so nothing is stated in the
  clear. `tuneOrder` gains a `first` argument: that robot leads the order ahead of the freelancers, the rest as they
  were, an unknown id changing nothing. `tuneLeadAt` hands both in from Task 32's reads, the place *n* of the roster
  mapped to its robot's id.

  **Proof:** RED test — `src/engine/tunePresentation.test.ts` (the two arguments) and
  `src/engine/AudioEngine.test.ts` (the engine reads the switch).

  **Acceptance criteria:**
  - [ ] With `always`, measure 0 has a place at any amount and `clear` is never true; without it every Phase 3 test
        passes unmodified.
  - [ ] With `first`, the named robot is first and still passed over when it cannot sing.
  - [ ] Under `?tune=always` a world's first measures have a lead with the dial at 0; under `?lead=3` the roster's
        third robot sings whenever it can.

  **Verification:**
  - [ ] `npx vitest run src/engine/tunePresentation.test.ts src/engine/AudioEngine.test.ts` passes.
  - [ ] `npm run build:types`, `npm run lint` clean.

  **Dependencies:** Tasks 21, 32.

  **Files:** `src/engine/tunePresentation.ts`, `src/engine/tunePresentation.test.ts`, `src/engine/AudioEngine.ts`,
  `src/engine/AudioEngine.test.ts`

  **Estimated scope:** S

- [x] **Task 34: Gate B — Crawford's ear (stop)** (2026-11-28 and 29: all eight answered; question 4 moved a rule,
  Task 34a. Results, "Gate B: the remaining answers")

  **Description:** Spec §5.4. First a listening list goes into Results: Task 16's three worlds (one led by long
  notes, one by short, one by rests) as world links, each with its tune written out as note names and lengths; the
  measures its Db and B chords fall on (read through `paletteForMeasure`); a robot of each with a high floor, to hear
  with `?lead=<n>`; and, at the seeded dial, the measure and the seconds at which its first carrying span starts.
  Then his listen, on desktop and on a phone. The switch works on the dev server only, so the phone opens the dev
  server over the network (`npx vite --host`); the seeded dial needs no switch and can be heard on any build. The
  statement in the clear is heard without `?tune=always`, since with it no span is without the tune. He hard-reloads
  before listening: an edit to an engine or store file while the dev page is open leaves the audio graph split.

  **Proof:** Ear — Crawford's, on the built branch after a hard reload.

  **Acceptance criteria:**
  - [x] He answers: is it heard as the tune; would he know it again; the bends on the Db and B chords; a slow
        singer's version; the dip's depth and its ramp; the statement in the clear, arriving on the bar line (Q4);
        the cycle of tune and own melody; how much of it there is at the seeded dial.
  - [x] Each answer is written into Results with his words and the date. Anything he moves becomes a task inserted
        here, before Phase 8.

  **Verification:**
  - [x] His words quoted in Results.

  **Dependencies:** Checkpoint E; Task 33.

  **Files:** this file

  **Estimated scope:** XS for the agent; the gate is his

- [x] **Task 34a: Slow robots lead too: the order picks the lead, and a slow lead ties away** (Results, "Task 34a")

  **Description:** Gate B question 4 (Crawford, 2026-11-29: "Let slow robots lead too", then "Order, ties away").
  Two rules of the first listen (spec §1.18) are turned back. (1) The lead is the first robot of the order that can
  sing (`tuneOrder` filtered by `canSing`), not `quickestSinger`'s pick: `tuneLeadAt` in `src/engine/AudioEngine.ts`
  takes `able[0]`, and `quickestSinger` in `src/engine/tunePresentation.ts` loses its one caller (its removal is
  his to say). (2) The lead sings `singersTune` at its own floor (`developmentFloor` of its stored attack at the
  bpm band's top, as the journey reads it), so a slow lead ties away the short notes its attack cannot reach (A13's
  four tie rules, kept at Gate A: "Keep it"). `tuneOnStep` in `src/engine/audioEngine/melodyRegistry.ts` passes
  that floor in place of 1, and its kept key gains the floor, so an attack edit works the tune out again. Spec
  §1.12, §1.13 and §1.18 are rewritten to match.

  **Proof:** RED test first, per half: a roster whose first-in-order singer is slower than a later one leads with
  the first; a lead with a floor above 1 plays the tied-away bar `singersTune` gives at that floor, and an attack edit
  changes it.

  **Acceptance criteria:**
  - [x] The order alone picks the lead; the listening switch's `?lead=<n>` still puts its robot first.
  - [x] A lead's tune is `singersTune` at its own floor; a floor of 1 plays it whole, as now.
  - [x] The spec says both, and the first-listen record names the reversal with his words.

  **Verification:**
  - [x] `npx vitest run src/engine/tunePresentation.test.ts src/engine/audioEngine/melodyRegistry.test.ts` and the
        tune describes of `src/engine/AudioEngine.test.ts` pass.
  - [x] `npm run build:types`, `npm run lint`, `npm test` clean.

  **Dependencies:** Task 34.

  **Files:** `src/engine/AudioEngine.ts`, `src/engine/audioEngine/melodyRegistry.ts`, their tests,
  `docs/specs/WORLD_MELODY.md`, this file

  **Estimated scope:** S

  **Risk:** the first listen moved to the quickest lead and to every note because a slow lead's version was one or
  two notes and a swelling attack lost the tune mid-statement, and he heard the tune only "sometimes" at question 1.
  His question said a slow lead is harder to hear; it did not say a slow version can be one or two notes. A slow
  lead's statement will be simpler and quieter.

---

### Phase 8: Docs

- [x] **Task 35: `docs/MELODY_SYSTEM.md`, `docs/HARMONY_SYSTEM.md` — the tune as shipped**

  **Description:** MELODY_SYSTEM.md gains a section for the world tune: the shares, the rhythm, the notes, the tune
  on a chord, a singer's version, spans, the cycle, who sings, and the registry's switch in Playback Integration.
  HARMONY_SYSTEM.md gains `commonNotes`, `noteOnChord` and `nextChordStart` in its API section, and `stepInPalette`,
  which that section omits today. Every name and number is checked against the shipped source and Results, not this
  plan.

  **Proof:** Read — human review. No test file.

  **Acceptance criteria:**
  - [ ] Every function, constant and stream named exists in the shipped source, and every figure is in Results.
  - [ ] No sentence says the existing sound is kept (the pre-v1 rule).

  **Verification:**
  - [ ] Manual review against the source.
  - [ ] `npm run build:types`, `npm run lint` clean.

  **Dependencies:** Gate B.

  **Files:** `docs/MELODY_SYSTEM.md`, `docs/HARMONY_SYSTEM.md`

  **Estimated scope:** S (docs only)

- [x] **Task 36: `docs/AUDIO_SYSTEM.md`, `docs/SESSION_STORAGE.md`, `docs/PROCEDURAL_GENERATION.md`**

  **Description:** AUDIO_SYSTEM.md: the note resolution pipeline's read of the lead, `busGainTarget`'s fourth factor
  and the write on a measure's first step, and the third world key in the band table. SESSION_STORAGE.md: the dial in
  a save and on the link (`ta`), and that it is drawn with each world's name. PROCEDURAL_GENERATION.md: the five
  `:tune:` streams and the dial's dataId.

  **Proof:** Read — human review. No test file.

  **Acceptance criteria:**
  - [ ] Each doc matches the shipped source, name for name.

  **Verification:**
  - [ ] Manual review against the source.
  - [ ] `npm run build:types`, `npm run lint` clean.

  **Dependencies:** Gate B.

  **Files:** `docs/AUDIO_SYSTEM.md`, `docs/SESSION_STORAGE.md`, `docs/PROCEDURAL_GENERATION.md`

  **Estimated scope:** S (docs only)

- [x] **Task 37: CLAUDE.md's two lines, roadmap 95, and the spec's "As built"**

  **Description:** Spec Q6, his "ok". The wording below is shown to him again before the commit, because the
  guardrails are his. In the Melody Logic guardrail, after its first sentence: "The world tune stores places in the
  chord table's commonest notes (0..7) and plays as slot indices worked out for each chord, never a letter." On the
  `docs/MELODY_SYSTEM.md` reference line, added at its end: "and the world tune (a seeded two-bar tune, its notes on
  each chord, a singer's version, and who sings it when; roadmap 95)". Nothing else in CLAUDE.md moves. Roadmap 95's
  entry says the first feature is built and what the gates moved; the second and third features still wait for their
  interviews, so the entry is not archived. The spec gains an "As built" section: every constant as shipped, what
  each gate moved, each of §5.5's criteria marked, and where the build left the spec (this plan's own departures
  among them). A line in `plan.md` if he places the roadmap item.

  **Proof:** Read — human review. No test file.

  **Acceptance criteria:**
  - [ ] CLAUDE.md's forbidden list and its other guardrails are untouched; the two lines read as he approved them.
  - [ ] The spec's "As built" lists every departure and marks spec §5.5 criterion by criterion.

  **Verification:**
  - [ ] Manual review against the source.
  - [ ] `npm run build:types`, `npm run lint` clean.

  **Dependencies:** Tasks 35, 36.

  **Files:** `CLAUDE.md`, `docs/todo/roadmap.md`, `docs/specs/WORLD_MELODY.md`, this file

  **Estimated scope:** S (docs only)

### Checkpoint: Complete
- [x] `npm run build:types`, `npm run lint`, `npm test`, `npm run build` all clean (Results, "Phase 8").
- [x] Every acceptance criterion above is met, and spec §5.5 is marked criterion by criterion in the spec's "As
      built".
- [x] CLAUDE.md's PR checklist holds: no synth in a component, no timeline or ref in state, all scheduling on the
      transport with `MIN_LEAD`, state JSON-serialisable (`tuneAmount` is a number).
- [x] Any browser or ear check not done in the session is flagged here, never skipped silently. **Flagged:** no
      phone listen is recorded for Gate B (spec §5.4 asked for desktop and phone); the bends on the Db and B chords
      and the statement in the clear were not noticed at Gate B; nothing in Phase 8 was looked at in a browser (docs
      only).
- [x] Ready for Crawford's PR.

## Risks and Mitigations

| Risk | Impact | Mitigation |
|---|---|---|
| The first-cut shares, lengths and weights make tunes that are not heard as tunes, or that sound alike from world to world | High | Gate A reads every number over 121 worlds before anything is wired (Task 16 counts shared rhythms and notes). Gate B is his ear. Every number is a constant the tests read, so moving one rewrites no test. |
| Bending makes two tune notes into one on a chord, so the tune loses its shape there | Medium | A11's tie rule; Task 16 reports the share beside the 12.5 % measured with every tie sent down. Gate B listens on the Db and B chords, where most bends are. |
| The lead is read before the bar line (the early announcement asks first) and the robot is muted or docks just after | Medium | The lead is asked again on every measure's first read (Task 20), so a statement loses at most one bar before the next robot takes it. Tested by muting between two measures. |
| The store's push at module load breaks a test file that mocks the engine | Medium | Task 27 names the six mock sites and runs them before its commit; the full suite follows at Checkpoint E. |
| A Volume swell on a robot during the dip's half-second ramp finishes that robot's ramp in one tick (A20, read from `rampOrSet`, not measured) | Low | Not handled here. Gate B listens for a step in a world with swells running; if he hears one, the swell's write learns to keep the ramp, as a task before Phase 8. |
| On a phone only four robots sound, so often nobody the order names can sing | Medium | The casting run stands for the Full tier only (A25). Gate B is heard on a phone, and the order already falls through to any robot that can trigger. |
| A constant moved at Gate A breaks tests written to the first cut | Medium | Expected values are worked out from the constants (Architecture Decisions). Task 18 lists any pin that names a value. |
| An assumption that a chord holds two measures creeps in outside `harmonySystem.ts` | Medium | `nextChordStart` is the one read; the sweep reads chords measure by measure; Checkpoints A and C review for it by eye. No source scan. |
| `?tune=always` hides the statement in the clear, so Gate B misses it | Low | Task 34's listening list gives the measure of a clear statement at the seeded dial, heard without the switch. |
| An edit to an engine or store file while his dev page is open leaves the audio graph split (silence, or a missing room) | Low | A hard reload before any listen, stated in Task 34. |
| The sweep and the new engine cases lengthen the suite | Low | The sweep is 121 small tunes; Task 9 notes its run time, and each checkpoint notes the suite's. |

## Open Questions

Carried from spec §7.2, with his answers of 2026-11-27 ("1) fine. 2) the dial should start again in each world.
3) sounds good. 4) ok. 5) ok 6) ok. 7) no.", and then "don't mimic humanize").

1. **Q1, the dial's band and label.** **Resolved by default** ("fine"): 30 to 70 % of spans and "Melody", as
   stand-ins. Gate A's presence table (Task 17) is where he sets them, and Tasks 25 and 26 write what he sets.
2. **Q2, does the dial start again in each world.** **Resolved** (Architecture Decisions): yes. It is drawn with
   each world's name, as the tempo is, and it does not copy Humanize's seed-once path.
3. **Q3, where the dial sits.** **Resolved** ("sounds good"): World, Pacing, a third row under Tempo and Humanize
   (Task 29).
4. **Q4, how the statement in the clear arrives.** **Resolved by default** ("ok"): the others fall back over half a
   second from the bar line the tune starts on. Gate B hears it.
5. **Q5, the listening switch.** **Resolved by default** ("ok"): two query parameters, read on the dev server only
   (Tasks 32 and 33).
6. **Q6, CLAUDE.md.** **Resolved** ("ok"): one sentence in the Melody Logic guardrail and a clause on the
   MELODY_SYSTEM.md line. Task 37 holds the wording and shows it to him again before the commit.
7. **Q7, the cost bar.** **Resolved, as read:** no Pixel listen before the merge. The per-step measurement
   (Task 24) is the bar, and Gate B's phone listen is the spec's own, a listen for the music and not an underrun
   A/B. His word was "no" to a question with two halves ("is a per-step measurement enough, or does he want the
   Pixel listen"). **If he meant the measurement is not enough, a Pixel underrun A/B joins Task 34**, and nothing
   else in this plan moves.
8. **A plot move under the same name.** **Resolved 2026-11-28: as planned, the dial keeps its hand-set value on a
   plot move** (Crawford: "Dial should reset like everything else", then, told that tempo and the rest keep theirs on
   a plot move, "Oh right. B."). Task 27's criterion stands and nothing is built. As planned, a new world name draws the dial again,
   and a move to another plot under the same name leaves a hand-set dial where it is, because that is what the tempo
   and the rest of a world's settings do (the name seeds them; the plot seeds the robots and the tune). If "each
   world" should include a plot move, the dial is also drawn where the plot changes (`retransmitCoordsOnly`), and
   Task 27's plot-move criterion turns round. One call and one test either way.

## Results

Filled in by Tasks 16, 17, 18, 24 and 34, and at each checkpoint.

### Checkpoint A: the reads (2026-11-27)

Phase 1 on `feature/world-melody`, one commit a task. Every mutant was applied to the source, the task's test file
run, and the source restored; a killed mutant is one that failed at least one test.

| Task | Commit | Export | New tests | Mutants run, all killed |
|---|---|---|---|---|
| 1 | 14334f3d | `commonNotes` | 7 | 10, the plan's among them (the rank by slots first) |
| 2 | aff88195 | `noteOnChord`, and its type `ChordSlot` | 12 | 15, the plan's two among them (the tie sent up; the shift dropped) |
| 3 | a1661ea4 | `nextChordStart` | 3 | 5 (the plan names none) |
| 4 | c587b56f | `journeyTripAt`, and its type `JourneyTrip` | 9 | 12, the plan's two among them (a robot's lagging trip; the end read from the first pair) |

- **Checks, after Task 4.** `npm run build:types`: clean. `npm run lint`: 0 errors, 4 warnings, all
  `react-refresh/only-export-components` in `Scenery.tsx` and `gemShape.tsx`, none this branch's. The full suite, one
  run (`npx vitest run`): 366 files, 14,904 tests passed, 0 failed, 2 skipped (the shift sim's and the loop sim's
  report tests, which run only under their switch), 245.6 s.
- **Where the build left the plan.**
  - `noteOnChord` returns a named type, `ChordSlot { noteIndex, octaveShift }`. The plan pinned no name for it.
  - Two cases of `noteOnChord` the plan does not name, each settled by spec §1.7's rules and pinned by a test: a
    chord whose only note is six semitones from the tune note is reached the lower way (the tie rule, read on one
    note), and a chord with no note answers slot 0 with no shift.
  - `commonNotes` hands out a copy of its kept list, and gives fewer than eight names for a table with fewer notes.
  - `journeyTripAt` reads a negative or non-finite measure as the first trip, as `journeyAt` reads one as home. An
    infinite measure would otherwise draw pairs without end.
  - `nextChordStart` takes a whole measure from 0. Nothing is promised for a negative one, and no caller has one.
- **One mutant not run.** `Math.round` for `Math.ceil` in `nextChordStart` is the same function while a chord holds
  two measures. The test walks `paletteForMeasure`, so it would tell the two apart at any other length.
- **A test mended by the mutation run.** Task 4's drop test first walked from trip to trip by each trip's own `end`.
  Under "the end read from the first pair" it never advanced, so the run hung where it should have failed. It now
  walks the oracle's trips, and that mutant fails three tests. The commit says so.
- **For Phase 5, and not in this plan's list of blast radii.** `AudioEngine.test.ts` mocks `./harmonySystem` with two
  functions only, `paletteForMeasure` and `stepInPalette`. A read of any other export of the mocked module throws.
  So that mock has to hand on the real `nextChordStart`, `commonNotes` and `noteOnChord` by the first task whose
  engine tests reach them: Task 20 at the latest, where `tuneLeadAt` asks `tunePlaceAt`, which asks
  `nextChordStart`. Task 19 changes the registry, but the engine does not hand it a lead yet.

### Checkpoint B: the tune (2026-11-27)

Phase 2 on `feature/world-melody`, one commit a task, all in a new pure file `src/engine/worldTune.ts` with its
tests in `worldTune.test.ts` and the sweep in `worldTune.worlds.test.ts`. Every mutant was applied to the source, the
two test files run, and the source restored; a killed mutant is one that failed at least one test.

| Task | Commit | What it added | New tests | Mutants run, all killed |
|---|---|---|---|---|
| 5 | d0c424a4 | `tuneShares`, the types `TuneLeader` and `TuneShares`; `TUNE_BARS` and the eight odds and share constants | 9 | 21, the plan's among them (the second share as points of the whole) |
| 6 | 64029e0d | `placeLongNotes`, the type `TuneRhythmNote`; the two length constants | 13 | 33, the plan's among them (the split skipped) |
| 7 | f0381c58 | `placeShortNotes` | 17 | 34 (the plan names none) |
| 8 | c9befcf4 | `tunePlaces`; `NOTE_INDEX_WEIGHTS` exported from `melodyGenerator.ts` | 15 | 27, the plan's among them (the echo matched by step) |
| 9 | f4771c74 | `worldTune`, the types `TuneNote` and `WorldTune`; the two Pitch Repeat constants; the sweep file | 7, and 6 in the sweep | 23 (the plan names none) |
| 10 | a4feb364 | `singersTune`, the type `TuneSinger`; the comment on `MelodyEvent.sixteenths` | 15, and 4 in the sweep | 32, the plan's among them (`inUse` not handed on) |
| 11 | f7e749c4 | the slow singer's four rules, in `singersTune` | 10, and 4 in the sweep | 16, the plan's among them (rule 4 dropped) |

That is 100 new tests (86 and 14) and 186 mutants.

- **Checks, after Task 11.** `npm run build:types`: clean. `npm run lint`: 0 errors, the 4 warnings Checkpoint A had.
  The full suite, one run (`npx vitest run`): 368 files, 15,004 tests passed, 0 failed, 2 skipped, 247.3 s. Checkpoint
  A's run was 366 files, 14,904 tests, 245.6 s.
- **The two new files' run time.** `worldTune.test.ts` alone: 86 cases in 2.8 s, most of it the long notes' cases.
  `worldTune.worlds.test.ts` alone: 2.5 s, of which the 14 cases take 0.2 s and the 121 tunes about 0.05 s; the rest
  is loading the sim's module graph for `SIM_SEED_COORDS`, as `melodyDevelopment.worlds.test.ts` does.
- **Nothing outside the tests calls the file.** The six exports occur in `worldTune.ts` and its two test files only.
  `melodyGenerator.test.ts` passes unmodified (151 tests).

**Where the build left the plan.** Each is in its task's commit message, and none changes a tune that two bars can
be dealt.

- **`tuneShares(rand, total)` takes the grid's length too** (Task 5), as the plan gives the two placing steps. The
  tie rule and the share-of-what-is-left rule are tested on other grids.
- **The long notes' draws are even picks among what can keep the count** (Task 6): the splits some order of which can
  be set down at it, the drawn split's orders that can, the drawn order's ways that do. The plan does not say what
  happens when the drawn split cannot keep the count and another split of as many lengths can; here the other is
  drawn. And when no number of lengths can keep the count, it is given up for the count nearest it that any way of
  the most lengths has, not the nearest the one drawn order has. Both follow "respecting syncopation is more
  important than variety". On two bars neither changes a tune, by spec §1.4's own count: a long share of up to 23
  leaves at least 9 sixteenths free, and three notes need at most 9 to shift onto or off a beat, so every split and
  order can keep every count. The sweep holds every share from 5 to 23 to its count in the most lengths.
- **`placeLongNotes` tries every split, order and place.** On two bars that is at most 6,600 places a call (a share
  of 23: five splits, six orders, 220 places each), about 0.3 ms a call over the shares, once a world. It is not
  written for a long grid.
- **Shares a step cannot use.** A long share the grid cannot hold places nothing, as one under 5 does. A short share
  under one places nothing. Neither is dealt by `tuneShares`.
- **A short note keeps its whole length on a start of the other kind before it is shortened** (Task 7). This is the
  plan's order (its kind, the others, then shorter), pinned by a case because the other order reads as naturally.
- **"Which notes aim off the beat" reads its one draw as one pick after another** among the notes left (Task 7).
  Every choice is as likely as any other, and no list of choices is built.
- **`tunePlaces` takes its notes in start order** (Task 8); `worldTune` sorts them. Every note that starts after bar 1
  copies from bar 1, which today is bar 2 alone.
- **`NOTE_INDEX_WEIGHTS` is exported `readonly`,** with a comment naming both readers. Its values are unchanged.
- **`worldTune` hands out the tune it keeps, frozen, not a copy** (Task 9). Every caller reads the one object and a
  write to it throws. The slots a tune has on a chord are kept with that object. `WorldTune` carries `leader` by
  extending `TuneShares`.
- **`singersTune` hands `noteOnChord` every note of the tune as the notes in use** (Task 10), not only those the
  chord holds. `noteOnChord` asks only about the chord's own notes, so the answer is the same; a case pins it.
- **An event's id is `tune:<start>`,** the same on every chord and for every singer, and its `length` is `'16n'`,
  which the engine never reads while `sixteenths` is there.
- **One case spies on `noteOnChord`** to show a tune is worked out on a chord once. A kept value has no other face.
- **Rule 4 is written as "the longest note is always kept"** (Task 11). Where any note is the floor long the longest
  is too, so rule 1 keeps it already.

**Pins that name a value,** for Task 18 if Gate A moves a constant:

- `placeShortNotes`' cases that lay a grid out by hand name short lengths of 1 to 4 (`TUNE_LONG_MIN_SIXTEENTHS` less
  one). One case says so and fails first.
- `placeLongNotes`' two one-bar cases name a note of 16 (`TUNE_NOTE_MAX_SIXTEENTHS`), and the case on six grids names
  a grid of 28 as where the longest note binds.
- `tuneShares`' three tie cases find their grids from the constants (today 20, 20 and 50) and say so if none ties.
- The cases that say "bar 1" and "bar 2", and one `expect(GRID).toBe(32)`, are written for `TUNE_BARS` of 2.
- `singersTune`'s cases name notes by letter through `commonNotes()` and write four chords of the table out. A change
  to the chord table moves them (A26).
- The sweeps' preconditions are counts over the 121 worlds.

**Found by the mutation runs.**

- Task 6: two pieces of code could not be killed and were taken out: a clamp on a pick's index (a draw is under 1)
  and a check for room behind each note (the notes behind find they have none).
- Task 10: "the slots kept by the chord's first note" lived. It would hand `C G F D A` the slots of `C G E D B`, and
  the tests only checked that a slot was 0 to 7. A case now reads one tune on those two chords, and the sweep checks
  every slot's note against its own table of semitones. The mutant fails two cases.
- Task 11: a check for "does any note reach the floor" changed nothing and was taken out (rule 4, above).
- Task 6, not a mutant: five cases each ran the same sweep and the file took 6.4 s. The sweep now runs once.

**For later phases.**

- Task 16's run can read a bend from `singersTune(tune, palette, { floor: 1, octaveRange })`: the events are in the
  tune's order, so `palette[noteIndex]` against `commonNotes()[common]` is the bend and `octave` its crossing.
- Task 19: no test mocks `melodyGenerator` or `worldTune`, and `AudioEngine.test.ts` is still the only file that
  mocks `harmonySystem` (Checkpoint A's note; checked again 2026-11-27). `worldTune.ts` reads `commonNotes` and
  `noteOnChord` only when a singer's tune is built, so that mock needs them from the first engine case that hands
  the registry a lead.

### Checkpoint C: the presentation (2026-11-27)

Phase 3 on `feature/world-melody`, one commit a task, all in a new pure file `src/engine/tunePresentation.ts` with
its tests in `tunePresentation.test.ts`. Every mutant was applied to the source, the test file run, and the source
restored; a killed mutant is one that failed at least one test.

| Task | Commit | What it added | New tests | Mutants run |
|---|---|---|---|---|
| 12 | 5c3d31c9 | `tuneSpanAt`, the type `TuneSpan`; `TUNE_SHORT_TRIP_MEASURES`; the two new files | 10 | 23: 20 killed, the plan's among them (the short-trip rule off by one); 3 that are the same function |
| 13 | 62ab9a8b | `tunePlaceAt`, the type `TunePlace` with `span` and `carried` | 8 | 20, all killed, the plan's two among them (the roll compared the wrong way; `carried` read as the span's index) |
| 14 | c4bf8a0b | `cycleStart`, `bar` and `clear` on the place | 5 | 21, all killed, the plan's among them (a statement started with one measure left) |
| 15 | 792237a4 | `tuneOrder` | 7 | 19, all killed, the plan's among them (the two lists turned as one) |

That is 30 new tests and 83 mutants: 80 killed, and 3 that change nothing. A fifth commit, a9de3d43, corrects one
comment in the test file (below).

- **Checks, after Task 15.** `npm run build:types`: clean. `npm run lint`: 0 errors, the 4 warnings Checkpoints A and
  B had. The full suite, one run (`npx vitest run`): 369 files, 15,034 tests passed, 0 failed, 2 skipped (the two sim
  report tests), 228.0 s. Checkpoint B's run was 368 files, 15,004 tests, 247.3 s.
- **The new file's run time.** `tunePresentation.test.ts` alone: 30 cases in 1.3 s, a third of it the walk of every
  measure of eight worlds.
- **Nothing outside the tests calls the file.** `tuneSpanAt`, `tunePlaceAt`, `tuneOrder` and
  `TUNE_SHORT_TRIP_MEASURES` occur in `tunePresentation.ts`, its test file and the constants only.
- **Checkpoint B's review box is still unticked.** It is Crawford's: he asked for Phase 3 built and for no change to
  Phase 2, and the box is left for him.

**Where the build left the plan.** Each is in its task's commit message.

- **A trip whose chord begins no later than the last span's start starts no span** (Task 12). Under today's
  two-measure chords that is the first trip only: its chord begins on measure 0, where span 0 already starts, and
  that is how span 0 is the first trip's whatever its length. Under longer chords it also stops two long trips that
  reach one chord change from starting an empty span, so each start is after the one before at any chord length.
- **A negative or a non-finite measure reads as span 0** (Task 12), so it has no place (Task 13). `journeyTripAt`
  reads one as the first trip. An infinite measure would otherwise read trips without end.
- **`tunePlaceAt` does not clamp the amount** (Task 13). An amount over 100 reads as 100, and one under 0 or a NaN
  as 0, because that is what "the roll is under the share" gives. A case pins it. The engine clamps its own copy of
  the dial in Task 20.
- **"A span whose length leaves one measure for its last cycle" does not happen under today's chords** (Task 14). A
  span starts on a chord's first measure and a chord holds two measures, so every span is an even number of measures
  long: its last cycle has none left, or two. The rule is there for chords of other lengths (A16). Its case reads it
  under chords a measure long, where a trip that opens with a drop starts its span on an odd measure, and the plan's
  mutant dies in that case alone. A count over the eight worlds the tests read (978 spans in 2,000 measures each):
  no span has an odd length.
- **Two cases spy on `nextChordStart`**: chords of eight measures (Task 12) and of one (Task 14), each on worlds no
  other case reads. A file that must not count a chord's measures has no other way to be shown not to. The mutant
  that counts a chord as two measures inside the file was killed by the first of them alone when Task 12 ran it.
- **`tuneOrder` keeps each robot's draw, and `tunePlaceAt` each span's roll.** Measured in the session (a scratch
  `vite-node` loop, 8 rounds of 20,000): a draw on a new stream costs 1.6 µs, so an order of twelve robots costs 19.2
  to 20.3 µs each time it is asked for with nothing kept. Task 24's bar is 2 µs a step for the whole added read.
- **`measure` is a whole measure** for `tunePlaceAt`. A fraction is not rounded, and no caller has one.
- **Every read hands out an object of its own**: a span, a place and an order can be written to by a caller without
  changing a later read. A case pins each.
- **The test roster's ids are written for the test** (`roster-0` to `roster-11`). Its comment first said spawn names
  robots that way. Spawn names them `robot-<count>-<a seeded suffix>` (`generateRobotId`), a function of the world's
  coordinates, so a world's order is the same on every load either way. a9de3d43 corrects the comment.

**Pins that name a value,** for Task 18 if Gate A moves a constant:

- Two cases are written out for `TUNE_BARS` of 2 and say so first: the bars 0, 1, null, null with `cycleStart` 0 and
  4, and the last cycle's 1, 2 and 3 measures.
- The preconditions are counts over eight worlds of 2,000 measures, among them: more than 20 trips exactly
  `TUNE_SHORT_TRIP_MEASURES` long and more than 10 a measure longer; more than 50 long trips that open inside a
  chord; more than 100 spans that the rise from 30 to 60 adds. A moved `TUNE_SHORT_TRIP_MEASURES` can leave one of
  them short, and the case says which.
- The share of spans that carry the tune is held within five points of the dial at 10, 30, 50, 70 and 90, over
  about 970 spans.

**Found before the commits.**

- Task 12: a negative measure on a world not read before gave span −1. The edge case found it on the first green
  run, and the measure is now read as 0.
- Task 12: three mutants lived and are the same function: the trips read from measure 1, each read a measure past a
  trip's end (only a one-measure trip is passed over, and it is short), and the scan back begun one start early. The
  scan now begins from the last start, the plainer of the two.

**For later phases.**

- **A count for Task 17, not its table.** Over the eight worlds the tests read, 2,000 measures each (a scratch
  `vite-node` script, 2026-11-27): 978 spans, 4 to 78 measures long, median 14 (p10 to p90: 8 to 28). Span 0 is 9.5
  measures long on average. With every later span carrying, 53.1 % of their measures are tune bars. 51.2 % of later
  spans are two measures over a multiple of four, so they end on a statement; when the next span carries too, it
  opens on one, and the two statements run back to back, the second from the next robot in the order. Task 17 reads
  this over the 121 worlds at the four amounts, and Gate B hears it.
- **Task 17** can read presence straight from `tunePlaceAt(world, amount, m)`: a place whose `bar` is not null is a
  measure a statement sounds in, when somebody can sing.
- **Task 20.** `AudioEngine.test.ts` is still the only file that mocks `harmonySystem`, with `paletteForMeasure`
  and `stepInPalette` alone (checked again 2026-11-27), and no file mocks `melodyJourney`. `tunePresentation.ts`
  calls `nextChordStart` on every span it reads, so that mock must hand the real one on before the first engine case
  that asks for a place (Checkpoint A's note).
- **Task 33** adds `always` to `tunePlaceAt` and `first` to `tuneOrder` as plain arguments; neither exists yet.

### Task 16: the tunes, the chords and the singers (2026-11-27)

**What was run.** A throwaway `vite-node` script in the session's scratchpad (`npx vite-node --root <repo>
task16-run.ts`), not committed. For each of `SIM_SEED_COORDS`' 121 worlds it reads `worldTune(worldKeyOf(coordinates))`;
the tune on each of the table's twelve chords through `singersTune` at a floor of 1, where a bend is the played slot's
note and octave against the written note; and the world's twelve robots from
`generateRobotRosterBaseline(simNoiseMap(x, y), MAX_ROBOTS)`, each floor `developmentFloor(attack, getBand('bpm').max)`,
which is 100 BPM, the top of Classic's tempo band, as the journey reads a floor. A singer's version is `singersTune` at
that floor. Then 200,000 draws of `tuneShares` on a stream of its own, and `noteOnChord` on the eight commonest notes
with nothing in use. No constant was changed. The tables are as the script wrote them.

**The columns.** Shares are sixteenths of the two bars: long, short, rest. "Long off beat" is how many of the long
notes start between beats, with `round(syncopation × their count)` as the aim. "Short off beat" is the same for the
short notes placed, with the aim out of the notes dealt. "As written" is the share of the tune's notes, on each of the
twelve chords, that the chord holds. "Sing it whole" counts the robots whose floor is no longer than the tune's
shortest note. "Slowest robot" is the highest floor among the twelve and how many notes its version keeps; "(rule 4)"
marks a floor no note reaches.

#### The 121 worlds, a row a world

| World | Leads | Aimed L/S/R | Met L/S/R | Notes | Long lengths | Sync aimed | Long off beat | Short off beat | As written | Largest bend | Sing it whole | Slowest robot: floor, keeps |
|---|---|---|---|---|---|---|---|---|---|---|---|---|
| -200:-200 | short | 10/19/3 | 10/19/3 | 8 | 10 | 21 % | 0 of 1 (aim 0) | 3 of 7 (aim 1 of 7) | 65 % | 2 | 1 of 12 | 6, 1 of 8 |
| -200:-160 | long | 17/13/2 | 17/13/2 | 8 | 6 11 | 70 % | 1 of 2 (aim 1) | 5 of 6 (aim 4 of 6) | 68 % | 2 | 5 of 12 | 5, 2 of 8 |
| -200:-120 | long | 21/9/2 | 21/9/2 | 6 | 6 7 8 | 49 % | 1 of 3 (aim 1) | 0 of 3 (aim 1 of 3) | 54 % | 2 | 5 of 12 | 7, 2 of 6 |
| -200:-80 | short | 12/16/4 | 12/16/4 | 9 | 7 5 | 5 % | 0 of 2 (aim 0) | 3 of 7 (aim 0 of 7) | 75 % | 1 | 7 of 12 | 6, 1 of 9 |
| -200:-40 | rest | 13/2/17 | 13/2/17 | 3 | 6 7 | 56 % | 1 of 2 (aim 1) | 1 of 1 (aim 1 of 1) | 75 % | 2 | 4 of 12 | 5, 2 of 3 |
| -200:0 | long | 19/10/3 | 19/10/3 | 7 | 8 5 6 | 54 % | 2 of 3 (aim 2) | 3 of 4 (aim 2 of 4) | 71 % | 2 | 4 of 12 | 6, 2 of 7 |
| -200:40 | long | 20/9/3 | 20/9/3 | 6 | 5 7 8 | 50 % | 1 of 3 (aim 1) | 2 of 3 (aim 1 of 3) | 75 % | 2 | 3 of 12 | 4, 4 of 6 |
| -200:80 | long | 18/11/3 | 18/11/3 | 8 | 7 6 5 | 43 % | 1 of 3 (aim 1) | 3 of 5 (aim 2 of 5) | 60 % | 2 | 3 of 12 | 6, 2 of 8 |
| -200:120 | long | 18/11/3 | 18/11/3 | 8 | 7 5 6 | 19 % | 1 of 3 (aim 1) | 2 of 5 (aim 1 of 5) | 56 % | 2 | 0 of 12 | 6, 2 of 8 |
| -200:160 | rest | 11/3/18 | 11/3/18 | 4 | 6 5 | 64 % | 1 of 2 (aim 1) | 1 of 2 (aim 1 of 2) | 79 % | 2 | 3 of 12 | 7, 1 of 4 (rule 4) |
| -200:200 | rest | 11/3/18 | 11/3/18 | 4 | 6 5 | 19 % | 0 of 2 (aim 0) | 0 of 2 (aim 0 of 2) | 67 % | 2 | 1 of 12 | 5, 2 of 4 |
| -160:-200 | rest | 14/3/15 | 14/3/15 | 4 | 9 5 | 89 % | 2 of 2 (aim 2) | 2 of 2 (aim 2 of 2) | 46 % | 2 | 3 of 12 | 5, 2 of 4 |
| -160:-160 | short | 9/21/2 | 9/21/2 | 10 | 9 | 90 % | 1 of 1 (aim 1) | 7 of 9 (aim 8 of 9) | 75 % | 2 | 4 of 12 | 7, 1 of 10 |
| -160:-120 | short | 8/21/3 | 8/21/3 | 10 | 8 | 74 % | 1 of 1 (aim 1) | 7 of 9 (aim 7 of 9) | 66 % | 2 | 4 of 12 | 6, 1 of 10 |
| -160:-80 | short | 11/18/3 | 11/18/3 | 9 | 5 6 | 77 % | 2 of 2 (aim 2) | 5 of 7 (aim 5 of 7) | 72 % | 2 | 0 of 12 | 7, 1 of 9 (rule 4) |
| -160:-40 | long | 20/9/3 | 20/9/3 | 6 | 5 9 6 | 98 % | 3 of 3 (aim 3) | 3 of 3 (aim 3 of 3) | 56 % | 2 | 4 of 12 | 7, 1 of 6 |
| -160:0 | long | 21/8/3 | 21/8/3 | 6 | 5 6 10 | 29 % | 1 of 3 (aim 1) | 1 of 3 (aim 1 of 3) | 58 % | 2 | 10 of 12 | 3, 5 of 6 |
| -160:40 | short | 13/16/3 | 13/16/3 | 9 | 8 5 | 36 % | 1 of 2 (aim 1) | 4 of 7 (aim 2 of 7) | 72 % | 2 | 1 of 12 | 7, 1 of 9 |
| -160:80 | short | 13/16/3 | 13/16/3 | 9 | 8 5 | 9 % | 0 of 2 (aim 0) | 3 of 7 (aim 1 of 7) | 72 % | 2 | 3 of 12 | 7, 1 of 9 |
| -160:120 | rest | 15/4/13 | 15/4/13 | 4 | 7 8 | 59 % | 1 of 2 (aim 1) | 1 of 2 (aim 1 of 2) | 65 % | 1 | 5 of 12 | 6, 2 of 4 |
| -160:160 | long | 21/9/2 | 21/9/2 | 6 | 5 9 7 | 64 % | 2 of 3 (aim 2) | 1 of 3 (aim 2 of 3) | 63 % | 2 | 10 of 12 | 6, 2 of 6 |
| -160:200 | long | 20/9/3 | 20/9/3 | 6 | 8 7 5 | 86 % | 3 of 3 (aim 3) | 3 of 3 (aim 3 of 3) | 56 % | 2 | 10 of 12 | 5, 3 of 6 |
| -120:-200 | short | 13/16/3 | 13/16/3 | 9 | 7 6 | 29 % | 1 of 2 (aim 1) | 4 of 7 (aim 2 of 7) | 57 % | 2 | 4 of 12 | 6, 2 of 9 |
| -120:-160 | rest | 12/3/17 | 12/3/17 | 4 | 5 7 | 73 % | 1 of 2 (aim 1) | 1 of 2 (aim 1 of 2) | 65 % | 2 | 2 of 12 | 6, 1 of 4 |
| -120:-120 | short | 9/20/3 | 9/20/3 | 9 | 9 | 37 % | 0 of 1 (aim 0) | 4 of 8 (aim 3 of 8) | 57 % | 2 | 6 of 12 | 6, 1 of 9 |
| -120:-80 | short | 8/21/3 | 8/21/3 | 10 | 8 | 96 % | 1 of 1 (aim 1) | 9 of 9 (aim 9 of 9) | 63 % | 2 | 4 of 12 | 5, 1 of 10 |
| -120:-40 | long | 19/11/2 | 19/11/2 | 8 | 8 6 5 | 16 % | 0 of 3 (aim 0) | 4 of 5 (aim 1 of 5) | 56 % | 2 | 4 of 12 | 7, 1 of 8 |
| -120:0 | rest | 11/3/18 | 11/3/18 | 4 | 5 6 | 23 % | 0 of 2 (aim 0) | 0 of 2 (aim 0 of 2) | 67 % | 2 | 1 of 12 | 7, 1 of 4 (rule 4) |
| -120:40 | long | 21/9/2 | 21/9/2 | 6 | 9 5 7 | 14 % | 0 of 3 (aim 0) | 2 of 3 (aim 0 of 3) | 67 % | 2 | 10 of 12 | 4, 4 of 6 |
| -120:80 | long | 22/8/2 | 22/8/2 | 6 | 7 6 9 | 5 % | 0 of 3 (aim 0) | 2 of 3 (aim 0 of 3) | 75 % | 1 | 6 of 12 | 5, 3 of 6 |
| -120:120 | short | 8/22/2 | 8/22/2 | 10 | 8 | 63 % | 1 of 1 (aim 1) | 7 of 9 (aim 6 of 9) | 68 % | 2 | 4 of 12 | 7, 1 of 10 |
| -120:160 | long | 21/8/3 | 21/8/3 | 6 | 5 10 6 | 19 % | 1 of 3 (aim 1) | 1 of 3 (aim 1 of 3) | 72 % | 2 | 5 of 12 | 6, 2 of 6 |
| -120:200 | long | 16/13/3 | 16/13/3 | 8 | 5 11 | 61 % | 1 of 2 (aim 1) | 4 of 6 (aim 4 of 6) | 69 % | 2 | 0 of 12 | 7, 1 of 8 |
| -80:-200 | long | 21/9/2 | 21/9/2 | 6 | 7 9 5 | 17 % | 1 of 3 (aim 1) | 2 of 3 (aim 1 of 3) | 54 % | 1 | 6 of 12 | 7, 2 of 6 |
| -80:-160 | rest | 12/4/16 | 12/4/16 | 4 | 5 7 | 95 % | 2 of 2 (aim 2) | 2 of 2 (aim 2 of 2) | 73 % | 2 | 0 of 12 | 7, 1 of 4 |
| -80:-120 | long | 16/12/4 | 16/12/4 | 7 | 6 10 | 71 % | 1 of 2 (aim 1) | 4 of 5 (aim 4 of 5) | 57 % | 2 | 2 of 12 | 6, 2 of 7 |
| -80:-80 | long | 18/12/2 | 18/12/2 | 8 | 6 5 7 | 47 % | 1 of 3 (aim 1) | 4 of 5 (aim 2 of 5) | 69 % | 2 | 9 of 12 | 5, 3 of 8 |
| -80:-40 | long | 18/11/3 | 18/11/3 | 8 | 7 6 5 | 16 % | 0 of 3 (aim 0) | 3 of 5 (aim 1 of 5) | 64 % | 2 | 3 of 12 | 7, 1 of 8 |
| -80:0 | long | 22/8/2 | 22/8/2 | 6 | 5 7 10 | 19 % | 1 of 3 (aim 1) | 1 of 3 (aim 1 of 3) | 74 % | 2 | 3 of 12 | 5, 3 of 6 |
| -80:40 | short | 10/19/3 | 10/19/3 | 8 | 10 | 68 % | 1 of 1 (aim 1) | 5 of 7 (aim 5 of 7) | 68 % | 2 | 9 of 12 | 4, 3 of 8 |
| -80:80 | long | 17/12/3 | 17/12/3 | 7 | 9 8 | 25 % | 1 of 2 (aim 1) | 2 of 5 (aim 1 of 5) | 51 % | 2 | 5 of 12 | 6, 2 of 7 |
| -80:120 | long | 19/10/3 | 19/10/3 | 7 | 8 6 5 | 56 % | 2 of 3 (aim 2) | 2 of 4 (aim 2 of 4) | 74 % | 1 | 0 of 12 | 7, 1 of 7 |
| -80:160 | short | 9/20/3 | 9/20/3 | 9 | 9 | 100 % | 1 of 1 (aim 1) | 8 of 8 (aim 8 of 8) | 64 % | 2 | 4 of 12 | 7, 1 of 9 |
| -80:200 | rest | 14/2/16 | 14/2/16 | 3 | 6 8 | 86 % | 2 of 2 (aim 2) | 1 of 1 (aim 1 of 1) | 61 % | 2 | 4 of 12 | 6, 2 of 3 |
| -40:-200 | long | 19/10/3 | 19/10/3 | 7 | 6 5 8 | 72 % | 2 of 3 (aim 2) | 3 of 4 (aim 3 of 4) | 61 % | 2 | 5 of 12 | 7, 1 of 7 |
| -40:-160 | rest | 11/2/19 | 11/2/19 | 3 | 6 5 | 44 % | 1 of 2 (aim 1) | 0 of 1 (aim 0 of 1) | 78 % | 2 | 6 of 12 | 4, 2 of 3 |
| -40:-120 | long | 21/9/2 | 21/9/2 | 6 | 8 7 6 | 86 % | 3 of 3 (aim 3) | 2 of 3 (aim 3 of 3) | 49 % | 2 | 5 of 12 | 5, 3 of 6 |
| -40:-80 | short | 7/23/2 | 7/23/2 | 11 | 7 | 28 % | 0 of 1 (aim 0) | 5 of 10 (aim 3 of 10) | 71 % | 2 | 1 of 12 | 6, 1 of 11 |
| -40:-40 | long | 22/8/2 | 22/8/2 | 6 | 8 9 5 | 13 % | 0 of 3 (aim 0) | 2 of 3 (aim 0 of 3) | 67 % | 2 | 7 of 12 | 6, 2 of 6 |
| -40:0 | rest | 14/3/15 | 14/3/15 | 4 | 5 9 | 92 % | 2 of 2 (aim 2) | 2 of 2 (aim 2 of 2) | 65 % | 2 | 2 of 12 | 6, 1 of 4 |
| -40:40 | long | 21/8/3 | 21/7/4 | 6 | 8 6 7 | 65 % | 2 of 3 (aim 2) | 2 of 3 (aim 2 of 3) | 76 % | 2 | 3 of 12 | 6, 3 of 6 |
| -40:80 | long | 22/8/2 | 22/8/2 | 6 | 5 8 9 | 71 % | 2 of 3 (aim 2) | 1 of 3 (aim 2 of 3) | 78 % | 1 | 3 of 12 | 7, 2 of 6 |
| -40:120 | long | 20/10/2 | 20/10/2 | 7 | 8 7 5 | 86 % | 3 of 3 (aim 3) | 3 of 4 (aim 3 of 4) | 61 % | 2 | 0 of 12 | 6, 2 of 7 |
| -40:160 | long | 20/9/3 | 20/9/3 | 6 | 7 5 8 | 14 % | 0 of 3 (aim 0) | 1 of 3 (aim 0 of 3) | 69 % | 2 | 5 of 12 | 7, 2 of 6 |
| -40:200 | long | 19/10/3 | 19/10/3 | 7 | 5 8 6 | 13 % | 0 of 3 (aim 0) | 2 of 4 (aim 1 of 4) | 67 % | 2 | 1 of 12 | 7, 1 of 7 |
| 0:-200 | short | 12/16/4 | 12/16/4 | 9 | 5 7 | 8 % | 0 of 2 (aim 0) | 4 of 7 (aim 1 of 7) | 75 % | 2 | 4 of 12 | 7, 1 of 9 |
| 0:-160 | long | 19/10/3 | 19/10/3 | 7 | 5 8 6 | 53 % | 2 of 3 (aim 2) | 2 of 4 (aim 2 of 4) | 73 % | 2 | 6 of 12 | 7, 1 of 7 |
| 0:-120 | long | 22/8/2 | 22/8/2 | 6 | 8 9 5 | 26 % | 1 of 3 (aim 1) | 1 of 3 (aim 1 of 3) | 64 % | 2 | 3 of 12 | 5, 3 of 6 |
| 0:-80 | rest | 12/3/17 | 12/3/17 | 4 | 7 5 | 15 % | 0 of 2 (aim 0) | 0 of 2 (aim 0 of 2) | 52 % | 2 | 4 of 12 | 6, 1 of 4 |
| 0:-40 | long | 17/12/3 | 17/12/3 | 7 | 8 9 | 96 % | 2 of 2 (aim 2) | 5 of 5 (aim 5 of 5) | 79 % | 2 | 3 of 12 | 7, 2 of 7 |
| 0:0 | rest | 16/3/13 | 16/3/13 | 4 | 7 9 | 53 % | 1 of 2 (aim 1) | 1 of 2 (aim 1 of 2) | 67 % | 2 | 4 of 12 | 7, 2 of 4 |
| 0:40 | rest | 15/3/14 | 15/3/14 | 4 | 5 10 | 85 % | 2 of 2 (aim 2) | 2 of 2 (aim 2 of 2) | 65 % | 2 | 4 of 12 | 6, 1 of 4 |
| 0:80 | short | 13/16/3 | 13/16/3 | 9 | 6 7 | 28 % | 1 of 2 (aim 1) | 4 of 7 (aim 2 of 7) | 68 % | 2 | 7 of 12 | 6, 2 of 9 |
| 0:120 | short | 9/20/3 | 9/20/3 | 9 | 9 | 51 % | 1 of 1 (aim 1) | 5 of 8 (aim 4 of 8) | 66 % | 2 | 8 of 12 | 5, 1 of 9 |
| 0:160 | short | 11/18/3 | 11/18/3 | 9 | 6 5 | 94 % | 2 of 2 (aim 2) | 7 of 7 (aim 7 of 7) | 79 % | 2 | 4 of 12 | 7, 1 of 9 (rule 4) |
| 0:200 | short | 10/20/2 | 10/20/2 | 9 | 10 | 63 % | 1 of 1 (aim 1) | 6 of 8 (aim 5 of 8) | 68 % | 2 | 8 of 12 | 7, 1 of 9 |
| 40:-200 | rest | 13/4/15 | 13/4/15 | 4 | 5 8 | 57 % | 1 of 2 (aim 1) | 1 of 2 (aim 1 of 2) | 67 % | 2 | 1 of 12 | 5, 2 of 4 |
| 40:-160 | rest | 11/2/19 | 11/2/19 | 3 | 6 5 | 37 % | 1 of 2 (aim 1) | 0 of 1 (aim 0 of 1) | 42 % | 1 | 2 of 12 | 6, 1 of 3 |
| 40:-120 | long | 17/11/4 | 17/11/4 | 7 | 8 9 | 42 % | 1 of 2 (aim 1) | 2 of 5 (aim 2 of 5) | 42 % | 2 | 4 of 12 | 5, 2 of 7 |
| 40:-80 | short | 9/20/3 | 9/20/3 | 9 | 9 | 24 % | 0 of 1 (aim 0) | 4 of 8 (aim 2 of 8) | 56 % | 2 | 6 of 12 | 4, 3 of 9 |
| 40:-40 | long | 20/9/3 | 20/9/3 | 6 | 7 5 8 | 66 % | 2 of 3 (aim 2) | 2 of 3 (aim 2 of 3) | 58 % | 2 | 5 of 12 | 7, 2 of 6 |
| 40:0 | long | 16/13/3 | 16/13/3 | 8 | 10 6 | 26 % | 1 of 2 (aim 1) | 3 of 6 (aim 2 of 6) | 65 % | 2 | 7 of 12 | 6, 2 of 8 |
| 40:40 | long | 16/13/3 | 16/13/3 | 8 | 6 10 | 22 % | 0 of 2 (aim 0) | 3 of 6 (aim 1 of 6) | 63 % | 2 | 1 of 12 | 7, 1 of 8 |
| 40:80 | long | 18/11/3 | 18/11/3 | 8 | 5 7 6 | 0 % | 0 of 3 (aim 0) | 3 of 5 (aim 0 of 5) | 65 % | 2 | 2 of 12 | 7, 1 of 8 |
| 40:120 | long | 22/8/2 | 22/8/2 | 6 | 11 6 5 | 29 % | 1 of 3 (aim 1) | 2 of 3 (aim 1 of 3) | 42 % | 2 | 2 of 12 | 7, 1 of 6 |
| 40:160 | short | 13/16/3 | 13/16/3 | 9 | 8 5 | 18 % | 0 of 2 (aim 0) | 4 of 7 (aim 1 of 7) | 59 % | 2 | 3 of 12 | 6, 1 of 9 |
| 40:200 | long | 22/8/2 | 22/8/2 | 6 | 6 5 11 | 17 % | 1 of 3 (aim 1) | 1 of 3 (aim 1 of 3) | 71 % | 2 | 1 of 12 | 7, 1 of 6 |
| 80:-200 | rest | 15/3/14 | 15/3/14 | 4 | 5 10 | 17 % | 0 of 2 (aim 0) | 0 of 2 (aim 0 of 2) | 58 % | 2 | 2 of 12 | 7, 1 of 4 |
| 80:-160 | long | 22/8/2 | 22/8/2 | 6 | 7 9 6 | 18 % | 1 of 3 (aim 1) | 2 of 3 (aim 1 of 3) | 63 % | 1 | 0 of 12 | 7, 2 of 6 |
| 80:-120 | long | 17/12/3 | 17/12/3 | 7 | 5 12 | 31 % | 1 of 2 (aim 1) | 2 of 5 (aim 2 of 5) | 40 % | 2 | 0 of 12 | 7, 1 of 7 |
| 80:-80 | rest | 10/3/19 | 10/3/19 | 3 | 10 | 73 % | 1 of 1 (aim 1) | 1 of 2 (aim 1 of 2) | 64 % | 2 | 1 of 12 | 6, 1 of 3 |
| 80:-40 | long | 21/9/2 | 21/9/2 | 6 | 8 7 6 | 89 % | 3 of 3 (aim 3) | 3 of 3 (aim 3 of 3) | 49 % | 2 | 3 of 12 | 7, 2 of 6 |
| 80:0 | long | 21/9/2 | 21/9/2 | 6 | 6 8 7 | 5 % | 0 of 3 (aim 0) | 1 of 3 (aim 0 of 3) | 74 % | 2 | 0 of 12 | 6, 3 of 6 |
| 80:40 | rest | 15/3/14 | 15/3/14 | 4 | 9 6 | 18 % | 0 of 2 (aim 0) | 0 of 2 (aim 0 of 2) | 73 % | 2 | 1 of 12 | 7, 1 of 4 |
| 80:80 | long | 21/9/2 | 21/9/2 | 6 | 5 6 10 | 44 % | 1 of 3 (aim 1) | 2 of 3 (aim 1 of 3) | 74 % | 2 | 1 of 12 | 5, 3 of 6 |
| 80:120 | long | 19/10/3 | 19/10/3 | 7 | 6 5 8 | 30 % | 1 of 3 (aim 1) | 1 of 4 (aim 1 of 4) | 71 % | 1 | 3 of 12 | 6, 2 of 7 |
| 80:160 | long | 19/11/2 | 19/11/2 | 8 | 6 5 8 | 88 % | 3 of 3 (aim 3) | 4 of 5 (aim 4 of 5) | 63 % | 2 | 5 of 12 | 5, 3 of 8 |
| 80:200 | short | 8/22/2 | 8/22/2 | 10 | 8 | 47 % | 0 of 1 (aim 0) | 5 of 9 (aim 4 of 9) | 71 % | 2 | 9 of 12 | 4, 3 of 10 |
| 120:-200 | short | 8/21/3 | 8/21/3 | 10 | 8 | 46 % | 0 of 1 (aim 0) | 5 of 9 (aim 4 of 9) | 67 % | 2 | 8 of 12 | 6, 1 of 10 |
| 120:-160 | long | 21/9/2 | 21/9/2 | 6 | 6 8 7 | 6 % | 0 of 3 (aim 0) | 1 of 3 (aim 0 of 3) | 74 % | 2 | 9 of 12 | 5, 3 of 6 |
| 120:-120 | rest | 14/4/14 | 14/4/14 | 4 | 8 6 | 16 % | 0 of 2 (aim 0) | 0 of 2 (aim 0 of 2) | 71 % | 2 | 5 of 12 | 6, 2 of 4 |
| 120:-80 | long | 19/10/3 | 19/10/3 | 7 | 5 8 6 | 68 % | 2 of 3 (aim 2) | 3 of 4 (aim 3 of 4) | 67 % | 2 | 4 of 12 | 7, 1 of 7 |
| 120:-40 | short | 8/22/2 | 8/22/2 | 10 | 8 | 65 % | 1 of 1 (aim 1) | 6 of 9 (aim 6 of 9) | 66 % | 2 | 1 of 12 | 6, 1 of 10 |
| 120:0 | rest | 16/3/13 | 16/3/13 | 4 | 7 9 | 77 % | 2 of 2 (aim 2) | 2 of 2 (aim 2 of 2) | 79 % | 2 | 3 of 12 | 7, 2 of 4 |
| 120:40 | rest | 14/3/15 | 14/3/15 | 4 | 9 5 | 14 % | 0 of 2 (aim 0) | 0 of 2 (aim 0 of 2) | 63 % | 2 | 4 of 12 | 7, 1 of 4 |
| 120:80 | long | 18/10/4 | 18/10/4 | 7 | 7 6 5 | 76 % | 2 of 3 (aim 2) | 4 of 4 (aim 3 of 4) | 76 % | 2 | 7 of 12 | 5, 3 of 7 |
| 120:120 | long | 22/8/2 | 22/8/2 | 6 | 9 6 7 | 62 % | 2 of 3 (aim 2) | 2 of 3 (aim 2 of 3) | 54 % | 2 | 6 of 12 | 5, 3 of 6 |
| 120:160 | long | 18/11/3 | 18/11/3 | 8 | 7 5 6 | 96 % | 3 of 3 (aim 3) | 5 of 5 (aim 5 of 5) | 71 % | 2 | 4 of 12 | 7, 1 of 8 |
| 120:200 | long | 17/12/3 | 17/12/3 | 7 | 12 5 | 54 % | 1 of 2 (aim 1) | 4 of 5 (aim 3 of 5) | 65 % | 2 | 4 of 12 | 7, 1 of 7 |
| 160:-200 | rest | 14/3/15 | 14/3/15 | 4 | 9 5 | 50 % | 1 of 2 (aim 1) | 1 of 2 (aim 1 of 2) | 71 % | 2 | 4 of 12 | 7, 1 of 4 |
| 160:-160 | short | 11/17/4 | 11/17/4 | 9 | 6 5 | 18 % | 0 of 2 (aim 0) | 3 of 7 (aim 1 of 7) | 52 % | 2 | 5 of 12 | 7, 1 of 9 (rule 4) |
| 160:-120 | short | 8/22/2 | 8/22/2 | 10 | 8 | 87 % | 1 of 1 (aim 1) | 8 of 9 (aim 8 of 9) | 78 % | 2 | 5 of 12 | 6, 1 of 10 |
| 160:-80 | rest | 15/3/14 | 15/3/14 | 4 | 8 7 | 72 % | 1 of 2 (aim 1) | 1 of 2 (aim 1 of 2) | 83 % | 1 | 5 of 12 | 6, 2 of 4 |
| 160:-40 | long | 22/8/2 | 22/8/2 | 6 | 5 11 6 | 7 % | 0 of 3 (aim 0) | 2 of 3 (aim 0 of 3) | 44 % | 2 | 2 of 12 | 6, 2 of 6 |
| 160:0 | short | 9/20/3 | 9/20/3 | 9 | 9 | 54 % | 1 of 1 (aim 1) | 4 of 8 (aim 4 of 8) | 73 % | 2 | 5 of 12 | 4, 3 of 9 |
| 160:40 | short | 11/17/4 | 11/17/4 | 9 | 5 6 | 67 % | 1 of 2 (aim 1) | 6 of 7 (aim 5 of 7) | 72 % | 2 | 0 of 12 | 5, 2 of 9 |
| 160:80 | rest | 13/4/15 | 13/4/15 | 4 | 8 5 | 29 % | 1 of 2 (aim 1) | 1 of 2 (aim 1 of 2) | 54 % | 2 | 6 of 12 | 5, 2 of 4 |
| 160:120 | rest | 15/3/14 | 15/3/14 | 4 | 5 10 | 24 % | 0 of 2 (aim 0) | 0 of 2 (aim 0 of 2) | 79 % | 1 | 3 of 12 | 7, 1 of 4 |
| 160:160 | long | 18/11/3 | 18/11/3 | 8 | 6 7 5 | 22 % | 1 of 3 (aim 1) | 2 of 5 (aim 1 of 5) | 73 % | 1 | 3 of 12 | 7, 1 of 8 |
| 160:200 | long | 17/12/3 | 17/12/3 | 7 | 6 11 | 4 % | 0 of 2 (aim 0) | 2 of 5 (aim 0 of 5) | 68 % | 2 | 1 of 12 | 7, 1 of 7 |
| 200:-200 | rest | 12/2/18 | 12/2/18 | 3 | 5 7 | 10 % | 0 of 2 (aim 0) | 0 of 1 (aim 0 of 1) | 78 % | 2 | 4 of 12 | 7, 1 of 3 |
| 200:-160 | rest | 12/3/17 | 12/3/17 | 4 | 5 7 | 86 % | 2 of 2 (aim 2) | 2 of 2 (aim 2 of 2) | 52 % | 2 | 3 of 12 | 4, 2 of 4 |
| 200:-120 | short | 12/17/3 | 12/17/3 | 9 | 7 5 | 100 % | 2 of 2 (aim 2) | 7 of 7 (aim 7 of 7) | 72 % | 2 | 5 of 12 | 6, 1 of 9 |
| 200:-80 | rest | 15/3/14 | 15/3/14 | 4 | 5 10 | 31 % | 1 of 2 (aim 1) | 1 of 2 (aim 1 of 2) | 69 % | 2 | 5 of 12 | 7, 1 of 4 |
| 200:-40 | rest | 15/3/14 | 15/3/14 | 4 | 9 6 | 5 % | 0 of 2 (aim 0) | 0 of 2 (aim 0 of 2) | 65 % | 2 | 6 of 12 | 7, 1 of 4 |
| 200:0 | long | 17/11/4 | 17/11/4 | 7 | 7 10 | 96 % | 2 of 2 (aim 2) | 5 of 5 (aim 5 of 5) | 65 % | 2 | 4 of 12 | 6, 2 of 7 |
| 200:40 | long | 18/11/3 | 18/11/3 | 8 | 7 6 5 | 9 % | 0 of 3 (aim 0) | 3 of 5 (aim 0 of 5) | 69 % | 2 | 5 of 12 | 7, 1 of 8 |
| 200:80 | long | 17/12/3 | 17/12/3 | 7 | 11 6 | 6 % | 0 of 2 (aim 0) | 2 of 5 (aim 0 of 5) | 58 % | 2 | 4 of 12 | 7, 1 of 7 |
| 200:120 | long | 20/9/3 | 20/9/3 | 6 | 8 5 7 | 42 % | 1 of 3 (aim 1) | 2 of 3 (aim 1 of 3) | 56 % | 2 | 7 of 12 | 6, 2 of 6 |
| 200:160 | long | 19/11/2 | 19/11/2 | 8 | 6 5 8 | 64 % | 2 of 3 (aim 2) | 3 of 5 (aim 3 of 5) | 69 % | 2 | 3 of 12 | 7, 1 of 8 |
| 200:200 | long | 17/12/3 | 17/12/3 | 7 | 6 11 | 5 % | 0 of 2 (aim 0) | 2 of 5 (aim 0 of 5) | 71 % | 2 | 4 of 12 | 7, 1 of 7 |

#### Across the 121 worlds

| Leader | Worlds | Share | Long aimed | Short aimed | Rest aimed | Notes in the tune (median, range) | Short share met (median, range) |
|---|---|---|---|---|---|---|---|
| long | 62 | 51.2 % | 16-22 | 8-13 | 2-4 | 7, 6-8 | 10, 7-13 |
| short | 29 | 24.0 % | 7-13 | 16-23 | 2-4 | 9, 8-11 | 20, 16-23 |
| rest | 30 | 24.8 % | 10-16 | 2-4 | 13-19 | 4, 3-4 | 3, 2-4 |

| What is compared | Different ones | Worlds that share one with another world | Largest group |
|---|---|---|---|
| The rhythm (every start and length) | 121 | 0 | 1 |
| The notes (every place, in order) | 119 | 3 | 3 |
| The whole tune | 121 | 0 | 1 |

Worlds that share their notes: -200:200, 0:0, 40:-200 (D F D F).

Notes: 804 in all, 6.6 a tune (range 3-11); different notes a tune: median 3, range 1-6. By place: D 35 % (weight 35 %), C 16 % (weight 20 %), G 17 % (weight 15 %), F 11 % (weight 10 %), A 5 % (weight 7 %), B 8 % (weight 6 %), Bb 6 % (weight 4 %), Ab 3 % (weight 3 %).
Tunes by how many different notes they use: 1: 2, 2: 26, 3: 45, 4: 34, 5: 13, 6: 1. The tunes of one note: 40:-160 (3 notes, all B), 160:-80 (4 notes, all D).

| Short share falls short by (sixteenths) | Worlds |
|---|---|
| 0 | 120 |
| 1 | 1 |

The long share is met exactly in 121 of 121 worlds. The short share is met exactly in 120, and falls short by 1 sixteenths in all (0.01 a world); the rests take the difference.

The long notes are the most different lengths the share holds (one for 5 to 10, two for 11 to 17, three for 18 to 23) in 121 of 121 worlds. Notes that cross the middle bar line: 72 worlds have one.
Syncopation met: the long notes off the beat equal round(syncopation x their count) in 121 of 121 worlds. The short notes: every dealt note placed and round(syncopation x their count) of them off the beat in 66 of 121 worlds that are dealt a short note.
A tune's share of notes off the beat, less its syncopation: median 7.2 points, range -33 to 37.

On the chords: 9648 note-and-chord pairs (every note of every tune on each of the 12 chords). As written: 65.6 %; Bent 1: 29.9 %; Bent 2: 4.6 %. A world's tune plays as written on a median 67 % of its pairs (range 40 % to 83 %).

| Chord | Pairs as written | Largest bend |
|---|---|---|
| C G E D B C E G | 75.1 % | 2 |
| C G F D A C F F | 83.6 % | 1 |
| D A F D A C F D | 66.9 % | 2 |
| F G B D G D G G | 70.1 % | 2 |
| G D B A B D A G | 64.4 % | 2 |
| A D C G E C A E | 72.6 % | 1 |
| Bb D C G F C Bb F | 84.1 % | 1 |
| Bb Eb C G F D Bb Eb | 84.1 % | 1 |
| Ab Eb C G Ab D Ab Eb | 70.4 % | 2 |
| Db F C Ab Bb Db Ab F | 35.6 % | 1 |
| B F# D# C# A B D# F# | 12.9 % | 1 |
| E C G# D Bb E G# B | 67.2 % | 1 |

| Two different notes of a tune, on a chord | Pairs | Become one | Direction turned over |
|---|---|---|---|
| The built tie rule (A11) | 6120 | 281 (4.6 %) | 0 |
| Every tie sent down | 6120 | 351 (5.7 %) | 0 |

A world's own share of pairs that become one, under the built rule: median 1.4 %, highest 50.0 % (-160:-200); 57 worlds have none.

The singers: 1452 robots, floors at 100 BPM: 1: 443, 2: 196, 3: 169, 4: 214, 5: 144, 6: 167, 7: 119.
Robots that sing their world's tune whole: 477 of 1452 (32.9 %). Worlds by how many of their twelve do: 0: 10, 1: 14, 2: 8, 3: 19, 4: 26, 5: 18, 6: 9, 7: 6, 8: 3, 9: 4, 10: 4.
Over every robot and its world's tune: 64.6 % of the written notes are sung. 18 robots reach no note of their tune and sing its longest alone (rule 4).

| A robot sings, of its world's tune | Robots | Share |
|---|---|---|
| every note | 477 | 32.9 % |
| half its notes or more, not all | 582 | 40.1 % |
| two notes or more, under half | 199 | 13.7 % |
| one note of a tune that has more | 194 | 13.4 % |

| Leader | Robots that sing the tune whole | Written notes sung |
|---|---|---|
| long | 33.5 % | 66.9 % |
| short | 37.4 % | 61.2 % |
| rest | 27.2 % | 64.0 % |

#### Spec §1.3, measured again on the built `tuneShares` (200,000 draws of a stream of its own)

| Leader | Draws | Long | Short | Rest | The spec has |
|---|---|---|---|---|---|
| long | 49.9 % | 16-23 | 7-14 | 1-4 | 50 %; 16-23, 7-14, 1-4 |
| short | 30.1 % | 7-14 | 16-23 | 1-4 | 30 %; 7-14, 16-23, 1-4 |
| rest | 20.0 % | 10-16 | 2-5 | 13-19 | 20 %; 10-16, 2-5, 13-19 |

#### Spec §1.7, measured again on the built `noteOnChord` (the eight commonest notes on the twelve chords, nothing in use, so every tie goes down)

| The spec says (measured with every tie sent down) | The built functions give |
|---|---|
| The eight commonest are D, C, G, F, A, B, Bb, Ab | D, C, G, F, A, B, Bb, Ab |
| Every bend is one or two semitones | 0: 50, 1: 40, 2: 6 of 96 note-and-chord pairs |
| As written on 52 % of pairs, 67 % under the weights | 52.1 %, 66.7 % under the weights |
| About a third of bends are ties | 17 of 46 (37.0 %) |
| The direction between two notes never flips | 0 of 336 pairs of notes on a chord turn over |
| On 12.5 % of pairs two notes become one | 42 of 336 (12.5 %) |

#### Three worlds for Gate B (the nearest to 0:0 of each leader, a tune of four notes or more)

| Leads | World | Shares met L/S/R | Sync | Pitch Repeat | The tune: note, start+length in sixteenths (bar 2 starts on 16) |
|---|---|---|---|---|---|
| long | 0:-40 | 17/12/3 | 96 % | 98 % | D 1+2, G 3+3, D 7+2, D 9+8, D 17+1, G 18+4, D 23+9 |
| short | 0:80 | 13/16/3 | 28 % | 98 % | D 0+6, C 6+4, G 10+2, A 12+1, C 13+3, D 16+2, C 19+7, G 28+3, A 31+1 |
| rest | 0:0 | 16/3/13 | 53 % | 85 % | D 3+1, F 9+7, D 16+9, F 28+2 |

**The spec's measured numbers, against the built generator.** No constant was changed for any of them.

| The spec | Its number | The build | |
|---|---|---|---|
| §1.3 | Long notes lead 50 % of worlds, short 30 %, rests 20 % | 49.9, 30.1 and 20.0 % of 200,000 draws. The 121 worlds are 62, 29 and 30 (51.2, 24.0, 24.8 %) | matched |
| §1.3 | Long-led 16–23, 7–14, 1–4; short-led 7–14, 16–23, 1–4; rest-led 10–16, 2–5, 13–19 | The same nine ranges on 200,000 draws | matched |
| §1.4 | One long length for a share of 7 to 10, two for 11 to 17, three for 18 to 23 | 121 of 121 worlds | matched |
| §1.4 | On two bars the syncopation count is never given up | The long notes meet `round(syncopation × k)` in 121 of 121 worlds | matched |
| §1.5 | The long share is met exactly; the short share can fall short | Long: 121 of 121. Short: one world (-40:40) is a sixteenth short | matched |
| §1.6 | The eight commonest are D, C, G, F, A, B, Bb, Ab | The same, in that order | matched |
| §1.7 | Every bend is one or two semitones | 40 of one and 6 of two, on 96 note and chord pairs; the worlds' tunes: 29.9 % of one, 4.6 % of two | matched |
| §1.7 | As written on 67 % of pairs under the weights | 66.7 % under the weights (52.1 % unweighted); the worlds' tunes: 65.6 % of 9,648 pairs | matched |
| §1.7 | The direction between two notes never flips | 0 of 336 pairs on the table; 0 of 6,120 in the worlds' tunes | matched |
| §1.7 | On 12.5 % of pairs two notes become one, every tie sent down | 42 of 336, 12.5 % | matched |
| A11 | About a third of bends are ties | 17 of 46, 37 % | matched |
| A13 | 119 robots have a floor of 7 | 119 of 1,452 | matched |

**The three worlds for Gate B:** 0:-40 (long notes lead), 0:80 (short notes lead), 0:0 (rests lead). Each is the
nearest to 0:0 of its leader with a tune of four notes or more. Task 34 writes their links and their slow robots.

**What the tables say.** This reading is Claude's, for Gate A. Nothing was changed on it.

- **Every world has a tune of its own.** 121 rhythms, no two alike. 119 note lists: three rest-led worlds share
  D F D F, on three different rhythms.
- **A rest-led tune is three or four notes**: its two long notes and one or two short ones. A long-led tune is 6 to
  8 notes and a short-led one 8 to 11.
- **Two tunes are one note throughout** (40:-160, three Bs; 160:-80, four Ds), and 26 more use two notes. A9 holds
  bar 1 to two different notes only when bar 1 has two notes; these two have one note in bar 1, and bar 2 echoes it.
  D is 35 % of all notes, as its weight says.
- **The short notes miss their syncopation in 55 of 121 worlds.** The long notes go in first and take beats, and a
  short note with no free beat goes off it (A6: "with none of its kind, among the others"). At a syncopation of 0 %
  (40:80) three of five short notes start off the beat. A tune's share of off-beat starts sits 7 points over its
  syncopation at the median, and from 33 under to 37 over.
- **Two chords change the tune most.** On the Db chord 35.6 % of notes play as written, and on the B chord 12.9 %:
  there nearly every note is a semitone off. The other ten run from 64 to 84 %. No bend is more than two semitones.
- **A11's rule lowers the merging a little.** Of a tune's pairs of different notes on a chord, 4.6 % become one
  pitch, against 5.7 % with every tie sent down. 57 worlds have none. The worst is -160:-200, where its two notes
  become one on half the chords.
- **Most robots do not sing the tune whole.** A third of the 1,452 robots sing every note of their world's tune.
  13.4 % sing one note of a tune that has more, and ten worlds have no robot that sings it whole. Over every robot,
  64.6 % of the written notes are sung. The floors are read at 100 BPM, the top of the band, whatever tempo the world
  plays at, as the journey reads them. So in most statements the tune is heard as its long notes, each sounding on
  through what was tied into it. This is A13 as specced, and it is the number most likely to bear on "a tune I'd know
  again". The order of singers does not read a floor. The other readings he was shown are in the idea doc: cast only
  robots that can speak the tune, or make an eighth the tune's shortest note.

### Task 17: presence and casting (2026-11-27)

**What was run.** A second throwaway `vite-node` script in the session's scratchpad (`npx vite-node --root <repo>
task17-run.ts`), not committed. Presence reads `tunePlaceAt(world, dial, measure)` and `tuneSpanAt` for measures 0 to
1,999 of each of the 121 worlds, at a dial of 30, 50, 70 and 100. Casting steps each world's shift-sim roster at 60
BPM and casts every statement the dial at 100 gives. No constant was changed. The tables are as the script wrote them.

#### Presence: `tunePlaceAt` over 2000 measures of each of the 121 worlds

A statement sounds in a measure whose place has a bar of the tune (when somebody can sing: the casting table). "In a carrying span" is every measure with a place: the measures the others are turned down in. Spreads are over the worlds: the median (p10 to p90; the most). Seconds are at 60 BPM, four a measure.

| Dial | Later spans that carry | Measures a statement sounds in | A world's share of such measures | Measures in a carrying span | The first entry, in measures | In seconds | The longest run of measures with no statement | In seconds | Statements in the clear, a world |
|---|---|---|---|---|---|---|---|---|---|
| 30 | 29.4 % of 15009 | 15.5 % | 15.2 (12.2 to 18.8; most 22.1) % | 29.1 % | 34 (10 to 154; most 492) | 136 s (40 s to 616 s; most 1968 s) | 194 (142 to 306; most 492) | 776 s (568 s to 1224 s; most 1968 s) | 26 (21 to 31; most 34) |
| 50 | 49.6 % of 15009 | 26.2 % | 26.2 (23 to 29.4; most 31.1) % | 49.2 % | 20 (8 to 66; most 170) | 80 s (32 s to 264 s; most 680 s) | 118 (78 to 196; most 258) | 472 s (312 s to 784 s; most 1032 s) | 31 (26 to 36; most 43) |
| 70 | 70.0 % of 15009 | 37.0 % | 37.2 (33.8 to 40.1; most 43.1) % | 69.6 % | 14 (6 to 38; most 138) | 56 s (24 s to 152 s; most 552 s) | 72 (48 to 136; most 206) | 288 s (192 s to 544 s; most 824 s) | 26 (22 to 31; most 37) |
| 100 | 100.0 % of 15009 | 52.9 % | 52.8 (52.3 to 53.3; most 53.9) % | 99.3 % | 12 (6 to 24; most 28) | 48 s (24 s to 96 s; most 112 s) | 12 (6 to 24; most 28) | 48 s (24 s to 96 s; most 112 s) | 1 (1 to 1; most 1) |

The trips of the fleet's journey: 17895 in all, 2779 of them 4 measures or fewer (15.5 %; the spec has one in seven), which start no span.

The spans (the same at every dial): 14905 later spans that end inside the 2000 measures, 14 (8 to 28; most 84) measures long; odd lengths: 0. Span 0, which never carries the tune, is 12 (6 to 24; most 28) measures long, so no world can state its tune before measure 2. 51.5 % of later spans are two measures over a whole number of cycles, so they end on a statement, and where the next span carries too the two statements run back to back.

#### Casting: the shift sim at 60 BPM, every later span carrying (the dial at 100)

Each world's roster (`buildShiftSimRoster`) is stepped a measure at a time (`stepShiftLifecycle`), as `runShiftCoverSim` steps it. A statement is the two tune bars of a cycle; it is cast on its first measure from the roster as that measure's step left it. A robot is out when the sim has it Active or Recalled (the cover sim's "sounding"), and it can be handed the statement when it is out and its `exitsAtMeasure` is neither of the statement's two measures. The sim knows docking only: no Mute, Solo or Audio Load, so it stands for the Full tier (A25).

| Of all statements | Statements | Share |
|---|---|---|
| A freelancer is out and not leaving during it | 54659 | 85.5 % |
| Only a company robot can be handed it | 9295 | 14.5 % |
| Nobody the order can use | 0 | 0.0 % |
| All | 63954 | 100 % |

Of the 9295 statements a company robot has, 1984 have a freelancer out who leaves during the statement. A world's share of statements with nobody: 0 (0 to 0; most 0) %; with only a company robot: 8.5 (3.1 to 31; most 37.7) %.

| Freelancers that can be handed a statement | Statements | Share |
|---|---|---|
| 0 | 9295 | 14.5 % |
| 1 | 22897 | 35.8 % |
| 2 | 18718 | 29.3 % |
| 3 | 9111 | 14.2 % |
| 4 | 3368 | 5.3 % |
| 5 | 527 | 0.8 % |
| 6 | 38 | 0.1 % |

A world has 4 (2 to 6; most 6) freelancers among its twelve robots (457 of 1452 robots).

**Beside Q1's default band, 30 to 70.** The dial is drawn evenly inside the band, a world at a time.

| A world seeded at | Measures with a statement | Its first statement, the median world | One world in ten waits | Its longest stretch with no statement in 2,000 measures, the median world |
|---|---|---|---|---|
| 30, the band's low end | 15.5 %, about one in six | measure 34, 2 min 16 s at 60 BPM | 154 measures, over 10 minutes | 194 measures, about 13 minutes |
| 50, its middle | 26.2 %, about one in four | measure 20, 1 min 20 s | 66 measures, 4 min 24 s | 118 measures, about 8 minutes |
| 70, its high end | 37.0 %, about three in eight | measure 14, 56 s | 38 measures, 2 min 32 s | 72 measures, under 5 minutes |
| 100 (outside the band) | 52.9 % | measure 12, 48 s | 24 measures, 1 min 36 s | 12 measures: span 0 |

**What the tables say.** This reading is Claude's, for Gate A. Nothing was changed on it.

- **The dial is the share of spans, and the spans follow it:** 29.4, 49.6, 70.0 and 100 % of the 15,009 later spans
  carry the tune. A statement sounds in a little over half a carrying span's measures, which is the cycle.
- **The low end of the band is sparse.** At 30 the median world goes 13 minutes at 60 BPM somewhere in its 2,000
  measures with no statement, and one world in ten waits over 10 minutes for its first. He asked for passages
  without the tune and for no start "right off the bat"; whether 13 minutes is such a passage is his call. A band of
  50 to 70 would bring the median longest stretch to between 5 and 8 minutes.
- **A statement in the clear comes 26 to 31 times in 2,000 measures at any dial in the band:** about once in 70
  measures. At 100 it comes once a world, because no later span is then without the tune.
- **Back-to-back statements.** 51.5 % of later spans end on a statement. Where the next span carries too, it opens
  on one, sung by the next robot in the order. At a dial of 50 that is about one span boundary in eight.
- **Casting is never empty on the Full tier.** A freelancer has the statement 85.5 % of the time and a company robot
  14.5 %; no statement of 63,954 has nobody. In 35.8 % of statements one freelancer is the only choice, so "a
  different freelancer each trip" has a choice to make in about half of them (49.7 %). A world has a
  median of four freelancers. The phone's four voices are not in this sim (A25); Gate B hears them.
- **A short trip is one in 6.4** (15.5 % of 17,895 trips are four measures or fewer), against the spec's one in
  seven.

### Gate A: the numbers (2026-11-27) — the tables are in; the read is Crawford's and has not happened

The plan stops here for him. His prompt for this session was "Implement each remaining task in each phase", so the
build went on with **nothing moved**: every constant of spec §4, every rule A1 to A22, the band of 30 to 70 and the
label "Melody" are the first cuts. Task 18 is not done and its box is open: it records what he keeps or moves, and he
has not read the tables. Nothing below was decided for him.

What the two runs put to him, each with the rule or constant it belongs to:

| The tables show | It belongs to | If he moves it |
|---|---|---|
| A third of robots sing their world's tune whole; 13.4 % sing one note of a tune that has more (Task 16) | A13, the slow singer; A17 and A18, who sings | A rule: a task with its RED test. Casting by floor would be one more condition where the lead is chosen (Task 20). |
| The short notes miss their syncopation in 55 of 121 worlds, because the long notes take the beats first (Task 16) | A6, the short notes' places | A rule in `placeShortNotes`. |
| Two tunes are one note throughout, and 26 use two notes (Task 16) | A9, bar 1's two notes; A10, the echo | A rule in `tunePlaces`. |
| A rest-led tune is three or four notes (Task 16) | `TUNE_REST_LEAD_SHARE_*`, `TUNE_LEAD_ODDS_*` | Constants; the tests read them. |
| On the B chord 12.9 % of notes play as written, on the Db chord 35.6 % (Task 16) | §1.7; the chord table is not this feature's | Gate B hears it. |
| At a dial of 30 the median world's longest stretch with no statement is about 13 minutes at 60 BPM (Task 17) | Q1, the band | `classic.ts`'s row and the pins Task 26 names. |
| Two statements run back to back at about one span boundary in eight at a dial of 50 (Task 17) | A16, the cycle | A rule in `tunePlaceAt`. |

Each is a pure function or a constant. The engine (Phase 5) reads the functions and none of the numbers, so a move
after the fact changes the function, its tests and these tables, and no engine code. The one exception is casting by
floor, noted above.

### Checkpoint D: the engine (2026-11-27)

Phase 5 on `feature/world-melody`, one commit a task. Every mutant was applied to the source, the task's cases run,
and the source restored; a killed mutant is one that failed at least one test.

| Task | Commit | What it added | New tests | Mutants run, all killed |
|---|---|---|---|---|
| 19 | 4dca2f3c | `entriesForStep`'s fifth argument, the types `TuneLead` and `MeasureTune`, the lead's kept tune entries; `melodyRegistry.test.ts` (new) | 19 | 22 (the plan names none) |
| 20 | 9307f04a | `tuneLeadAt`, `AudioEngine.setTuneAmount`, the kept leads; `TUNE_AMOUNT_MIN` and `MAX` | 33 | 40, the plan's among them (the memo keyed on the measure alone) |
| 21 | 4e7a367c | `stepNotes` asks for the lead and hands it to the registry with the measure's palette | 9 | 8 (the plan names none) |
| 22 | b921289a | `TUNE_DIP_DB`, `TUNE_CLEAR_DB` and their gains; the level taken once a measure; `busGainTarget`'s fourth factor | 11 | 19, the plan's two among them (the dip on the lead; the two dips multiplied) |
| 23 | 3f63722f | the half-second ramp on a change; `killAll` clears the level | 9 | 14, the plan's among them (the write on every step) |

That is 81 new tests and 103 mutants, all killed.

- **Checks, after Task 23.** `npm run build:types`: clean. `npm run lint`: 0 errors, the 4 warnings the earlier
  checkpoints had, and one new note (below). The full suite, one run (`npx vitest run`): 370 files, 15,117 tests,
  15,115 passed, 0 failed, 2 skipped (the two sim report tests), 247.8 s. Checkpoint C's run was 369 files, 15,034
  tests, 228.0 s. `npm run build`: built, with the two warnings `main` has (a module imported both ways; a chunk over
  500 kB).
- **A new lint note, this branch's.** `AudioEngine.test.ts` is now 508 kB as checked out (10,089 lines; it was 9,017),
  and Babel prints "The code generator has deoptimised the styling of ... as it exceeds the max of 500KB" on every
  lint run. It is a note, not a warning: nothing fails. The file was within a few kilobytes of the line before this
  phase. The way to clear it is to move the tune's 62 engine cases to a file of their own, which needs that file's
  340 lines of mocks shared or copied. Not done here: it is a change to how his largest test file is laid out, and
  his to ask for.
- **No Tone node, synth or timeline was added, and no timer** (read, and a search of the phase's added source lines
  for `new Tone`, `getToneCtor`, `Synth`, `gsap`, `setTimeout`, `setInterval`, `requestAnimationFrame`,
  `queueMicrotask`, `scheduleRepeat` and `scheduleOnce`: none). The tune's notes go through `stepNotes` and
  `scheduleNote` at `time + MIN_LEAD`, and the dip is a factor in `busGainTarget` and a ramp on each robot's existing
  bus gain.
- **Nothing pushes the dial yet.** `setTuneAmount` and `tuneLeadAt` occur in `AudioEngine.ts` and its test file only,
  so the engine's copy is 0 in the app. At 0 `leadIn` returns before it reads the store or asks for a place; a case
  holds every robot's notes to its own melody over a whole carrying span at 0, and another holds every bus target to
  its Volume alone. This is by test and by read, not by ear.
- **The review box is Crawford's** and is left unticked, as B's and C's are.

**Where the build left the plan.** Each is in its task's commit message.

- **The registry's fifth argument is a named type,** `MeasureTune { lead, palette }` (Task 19).
- **On a tune bar its version has no note in, the lead is silent** (Task 19). It does not fall back to its own melody
  there: a slow singer whose one kept note is in bar 2 rests through bar 1.
- **A lead named on a bar the tune does not have plays its own melody,** and a stored robot with no octave range
  sings in the default octave alone (Task 19). Neither can happen through `tunePlaceAt` and a spawned robot.
- **A kept lead stays while the store holds it, it is off the Click Track and it can trigger** (Task 20). A station
  fade or an exit turn that comes after it was handed the tune does not take the tune from it: spec A19 names only
  "can no longer trigger". At a takeover the statement is still the cycle's first two measures.
- **The cycles' leads are kept three deep and the measures' answers eight** (Task 20), where the plan says "a few
  measures deep" and one cycle's lead. A cycle read ahead by the early announcement does not unseat the one playing.
- **`tuneAmount` is not truncated by the engine** (Task 20): the store's setter does that (Task 27).
- **On a tune bar the palette is read on every step, with notes or without** (Task 21), because the chord is what
  the lead's kept entries are keyed by. On every other bar a step with no notes still reads none.
- **The level is taken on the first of a measure's steps that fires, not on step 1 alone** (Task 22), so a lost
  first tick does not leave a stale level for a measure. Steps after it take nothing and write nothing.
- **The step's one read of the store is shared** (Task 22). `processMelodyStep` reads it once for the dip and the
  notes, and `stepNotes` takes that read as an optional third argument. The existing case "reads the roster once per
  step" failed on the first cut, which read the store a second time on a measure's first step; it passes unmodified.
- **A voice whose target has not moved gets no write** (Task 23), where the plan has every reserved voice ramp: the
  lead when a span begins, and a robot already deeper under a Highlight. A takeover moves two buses. So the tune
  does not cut across a Volume ramp it has no reason to touch.
- **A bus whose ramp throws is logged and skipped** (Task 23); the others and the step's notes go on.

**Found by the tests and the mutation runs.**

- Task 19: the first other chord the cases used, the B chord, puts this world's first bar on the same five slots as
  the C chord, an octave apart. The case that tells two chords apart now reads the D chord.
- Task 20: the first later span of a world at a dial of 100 follows span 0, which never carries the tune, so its
  first statement is in the clear. Two cases had expected `clear: false` there. At 100 a world has exactly one
  statement in the clear, which is Task 17's "1".
- Task 20: the lower clamp of `setTuneAmount` could not be killed while the "off" check read `<= 0`. The check now
  reads "equal to `TUNE_AMOUNT_MIN`", and both mutants die.
- Task 21: the audio store pushes its seeded Humanize when the engine starts, so a case that assumes machine-exact
  timing must set it to 0 first.
- Task 23: `rampOrSet` in place of `rampOver` lived until a case set a tick length: with none known the two make the
  same call.

**For later phases.**

- **Task 27.** From that commit the store pushes a value and the app has a tune. Every engine case here sets the dial
  itself, and the existing engine cases run with the store's seeded push only after `AudioEngine.start()`; any case
  that reads notes or bus gains after a start may then meet a lead. The full suite at Checkpoint E is the check.
- **Task 33** adds `always` to `tunePlaceAt` and `first` to `tuneOrder`; `leadIn` is where both are handed in.
- **Gate B.** The risks the plan lists for the ear are unchanged: a Volume swell during the half-second ramp (A20),
  and a phone's four voices (A25).

### Task 24: the cost of a step (2026-11-27)

**The bar is met:** the dial at 100 costs about 0.6 µs a step more than the dial at 0, against a bar of 2 µs.

**What was run.** A throwaway `vite-node` script in the session's scratchpad (`npx vite-node --root <repo>
task24-run.ts`), not committed, in the method roadmap 93 used (docs/PERFORMANCE.md, "Journey dynamics"): one fixed
fleet of twelve robots, registered with `registerMelody` and read over measures 1 to 1,500, every step (24,000 steps a
run), a warm-up run then seven timed runs, the median kept. Roadmap 93's fleet JSON is gone with its session, so the
fleet was made again to its description, every draw seeded: melodies from `generateMelodyForRobot`, six freelancers on
Fleet and two companies of three, four robots at a max intensity of 0 and the rest at 1 to 16, attacks 0.005 to 0.4 s.
World 0:80. Node v24.19.0. Two arms in one process, one after the other:

- **A, the dial at 0:** `entriesForStep` with four arguments, as before this branch.
- **B, the dial at 100:** the whole added read of a step, mirrored from `stepNotes` with the pure functions: the
  measure's kept lead (on a measure's first read `tunePlaceAt`, and `tuneOrder`'s first robot where the cycle has no
  kept lead), the measure's palette on a tune bar, then `entriesForStep` handed the lead.

The script was run twice. The first session had two rounds, as the plan asks. Its second round read 3.28 µs with arm
B spread over 2.7 µs inside the round, so the script was run again with four rounds. Every round of both sessions is
below.

| Session, round | A: the dial at 0 | B: the dial at 100 | B less A |
|---|---|---|---|
| 1, 1 | 12.74 µs (12.30–13.72) | 12.83 µs (12.59–13.18) | 0.09 µs |
| 1, 2 | 12.01 µs (11.93–12.36) | 15.30 µs (13.39–16.11) | 3.28 µs |
| 2, 1 | 12.47 µs (12.18–14.29) | 12.68 µs (12.53–12.92) | 0.22 µs |
| 2, 2 | 12.05 µs (11.94–12.38) | 13.28 µs (12.70–13.57) | 1.24 µs |
| 2, 3 | 11.99 µs (11.87–12.10) | 12.57 µs (12.40–12.73) | 0.57 µs |
| 2, 4 | 11.91 µs (11.83–12.05) | 12.56 µs (12.40–12.66) | 0.65 µs |

- **The median of the six differences is 0.61 µs,** and five of the six are under the bar. Round 2 of the first
  session is over it. Claude reads that round as a disturbed one, not as the cost: arm B's seven runs span 13.39 to
  16.11 µs there, against a span of 0.3 to 0.9 µs in the other five rounds, and the four rounds run straight after
  gave 0.22 to 1.24. The bar was not moved, and the round is not dropped from the table.
- **Beside roadmap 93's 13.5 µs:** arm A reads 11.9 to 12.7 µs. The fleet is a rebuild and the machine's state is a
  day's, so the two are not one measurement; the registry's read at the dial's 0 is the code roadmap 93 left.
- **The palette costs nothing measurable.** Arm B reads it on every step of a tune bar (12,672 of 24,000 steps, 52.8
  %); the engine already read it on every step with a note. With arm A reading the palette on the same steps: A 12.03
  µs (11.93–12.68), B 12.66 µs (12.46–12.71), a difference of 0.62 µs. So the 0.6 µs is the lead's kept answer and
  the key the lead's tune entries are kept by, built once a step for one robot.
- **Entries read a run:** A 155,363, B 152,003. The lead's tune entries stand in place of its own on the tune's bars.
- **Not timed here:** what the engine adds once a measure, not once a step. `mayRobotTrigger` for the lead (once a
  measure, and for each robot asked when a cycle's lead is chosen) and the dip's read of each voice's target (once a
  measure). A measure is sixteen steps, so a few microseconds a measure is a few tenths of a microsecond a step at
  most. Roadmap 93 measured the audio thread too (`npm run perf:audio`); this task's bar is the per-step read
  (Open Question 7), and that run was not made.

### Checkpoint E: the dial (2026-11-28)

Phase 6 on `feature/world-melody`, one commit a task. **From Task 27 the live world has a tune:** the store draws the
dial with the world's name and pushes it to the engine. Every mutant was applied to the source, the task's cases
run, and the source restored; a killed mutant is one that failed at least one test.

| Task | Commit | What it added | New tests | Mutants run, all killed |
|---|---|---|---|---|
| 25 | 7fc75ef1 | `'fleet.pacing.tuneAmount'`, the dial's line in two intros, `TUNE_AMOUNT_SCHEMA` | 6 | 11 (the plan names none) |
| 26 | e1bfda32 | `'tuneAmount'` in `WORLD_RANGE_KEYS`, Classic's row, `generateTuneAmount`; the band table's pins moved | 9, and 5 checks in the pinned cases | 11 (the plan names none) |
| 27 | 4fd66c65 | `tuneAmount`, `setTuneAmount`, `regenerateTuneAmountFromSeed`, the style-sync's call | 20 | 14, the plan's two among them (the setter not pushing; the draw skipped on a later name change) |
| 28 | ce7be57e | `GlobalHalfMoves.tuneAmount`; the dial in `regenerateGlobalHalfFromSeed` | 5 | 9 (the plan names none) |
| 29 | 26eb3b39 | the dial's row in Pacing's first box; the pinned row count moved from 2 to 3 | 8, 1 rewritten | 8 (the plan names none) |
| 30 | 94485c55 | `SessionPayload.tuneAmount`, written into every save and restored after the world change | 13 | 10 (the plan names none) |
| 31 | c2bca3c2 | `tuneAmount` in the seed baseline, the diff and `PACING_KEYS`; `ta` on the wire; the two fixtures | 4, 2 rewritten, 2 shape rows | 12, the plan's among them (`ta` written when the value equals the seed) |

That is 65 new tests and 75 mutants, all killed.

- **Checks, after Task 31.** `npm run build:types`: clean. `npm run lint`: 0 errors, the 4 warnings and the one Babel
  note Checkpoint D had. The full suite, one run (`npx vitest run`): 370 files, 15,185 tests, 15,183 passed, 0
  failed, 2 skipped (the two sim report tests), 249.5 s. Checkpoint D's run was 15,117 tests, 247.8 s. `npm run
  build`: built, with the two warnings `main` has.
- **The suite at Task 27, where the live world changed.** One run before that commit: 3 failed, all this branch's
  own engine cases from Tasks 20 and 22. Each read the engine "with nothing pushed" after `AudioEngine.start()`,
  which now loads the store and its seeded dial; Checkpoint D's note foresaw it. One case now asks for no start, and
  two set the dial to 0 themselves. No other test of the 15,152 moved: nothing else in the suite reads notes or bus
  gains inside a carrying span.
- **Task 29's Look: done in a live browser, headless.** The dev server (`npx vite --port 5199`), driven with the
  repo's own `scripts/perf/cdp-lib.mjs` from a scratch script, not committed: the tablet powered on, Fleet Params
  opened at World > Pacing (`openFleetParamsAt`), at 1440 by 900 and at 360 by 740. At both widths the first box
  holds three rows in the order Tempo, Humanize, Melody, one slider a row, Tempo's alone featured. The box is 1,167
  px wide on desktop and 260 px at 360, and it stayed exactly that as the dial's readout was set to 0 %, 5 %, 50 %
  and 100 %; the page has no sideways scroll at 360. Two screenshots were read. **One thing to see with his own
  eye:** the dial's row is 20 px shorter than the two above it (101 against 121 px on desktop, 85 against 105 at
  360), because Tempo and Humanize each carry a lore word over the label ("PING RATE", "PING JITTER") and the dial
  has none. A lore word is his to name (backlog 62). Not looked at: a real phone, and his desktop at full screen.
- **A world's tune is the same on every load, the dial is drawn with the world's name, and it is saved, loaded and
  linked** (spec §5.5). By test: `worldTune` gives one key one tune (Checkpoint B); `generateTuneAmount` is a
  function of the name alone; a new name draws the dial again and a plot move leaves it (Task 27); a save carries it
  and a load restores it after the world change (Task 30); a link carries it only when it is off the name's draw
  (Task 31). In the look above two page loads landed on two worlds, seeded at 35 and at 51.
- **The review box is Crawford's** and is left unticked, as B's, C's and D's are.

**Where the build left the plan.** Each is in its task's commit message.

- **The dial's unit is "%", not " %"** (Task 25). Every percent unit in the content layer is unspaced; a spaced one
  would be the only "45 %" readout in the app.
- **The dial has no lore word** (Task 25). The plan names none, and a new display string beyond the dial's own is
  "ask first" (spec §3). It is why the row is shorter (above).
- **The copy is stand-in, all of it** (Task 25): the label "Melody", the help line, and the dial's line in the
  Pacing and World intros. The label and the band are Gate A's to set and Gate A has not been read, so they are Q1's
  defaults.
- **The band's two case files hold it to the table, not to 30 and 70** (Task 26): `generateTuneAmount`'s cases read
  `CLASSIC.tuneAmount`, so a moved band moves one pinned row in `resolveBands.test.ts` and nothing else.
- **A plot move under the same name leaves a hand-set dial** (Task 27), as the plan has it. Open Question 8 is still
  his: if "each world" should include a plot move, it is one call in `retransmitCoordsOnly` and one test turned
  round.
- **A new name's draw and then the save's value are both pushed** when a save under another name is loaded (Task
  30): the world change draws, then the load sets. The engine keeps the last.
- **No theme names the band,** so in the app a theme picked in place never moves the dial (Task 28). The path is
  tested with a column written for the test.

**Found by the tests and the mutation runs.**

- Task 26: `vi.restoreAllMocks()` in the new describe reset `globalAudioSeed.test.ts`'s own wrapped mocks (the real
  `getUniformSeededVal` behind a `vi.fn`), and a later Delay Sync case failed. The describe restores its one spy by
  hand.
- Task 27: the store's value before any draw lived as a mutant (50 in place of 0). A case now loads the store with
  no world named and holds the dial to 0 with nothing pushed.
- Task 31: two lines of the new codec case did not type-check (`in` on an `unknown`); vitest ran them green, and
  `npm run build:types` caught them before the commit.

**For Phase 7.**

- **Task 34's list** needs each of Task 16's three worlds' seeded dial. The dial is drawn on the world's name, and a
  link's name is its `seed` parameter, so the list's links fix it.
- **The listening switch is dev-only** (Q5). The seeded dial needs no switch: from Task 27 any build of this branch
  sings.

### Task 34: the listening list for Gate B (2026-11-28) — the gate is Crawford's ear, and it has not happened

Phase 7's two code tasks first, one commit each; every mutant applied to the source, the cases run, the source
restored.

| Task | Commit | What it added | New tests | Mutants run |
|---|---|---|---|---|
| 32 | 00223f81 | `parseTuneParam`, `parseLeadParam`, `readTuneSwitch`, `isTuneAlways`, `getLeadOverride` in `debugParams.ts` | 8 | 15, all killed (the plan names none) |
| 33 | 87c25932 | `always` on `tunePlaceAt`, `first` on `tuneOrder`; the engine's lead read hands both in | 16 | 17: 16 killed, and one that lived on code that did nothing, which was taken out |

- **Checks, after Task 33.** `npm run build:types`: clean. `npm run lint`: 0 errors, the 4 warnings and the one
  Babel note as before. The full suite, one run (`npx vitest run`): 370 files, 15,209 tests, 15,207 passed, 0
  failed, 2 skipped (the two sim report tests), 225.3 s. `npm run build`: built, with the two warnings `main` has.
- **Where the build left the plan.** `debugParams.ts` now imports the constants (the dev flag and `MAX_ROBOTS`); it
  imported nothing before. `readTuneSwitch` is the pure boot-time read, with the dev flag an argument. A `?lead`
  place is written in digits alone (`03` reads as 3; `3.0`, `+3` and `1e1` read as nothing). Under `always` the
  carrying spans before a span are all of them, span 0 included, so the order turns once more than without it. One
  Task 20 case pinned `tunePlaceAt`'s three arguments and now names the fourth.

**How to listen.** The switch works on the dev server only (Q5), so:

1. `npm run dev`, then open a link below under the dev server's address, for example
   `http://localhost:5173/trace-atlas/?seed=Kryndara&x=0&y=-40`. On a phone: `npx vite --host`, and the same link
   under the machine's network address.
2. **Hard-reload first** (Ctrl+Shift+R). An edit to an engine or store file while the page is open leaves the audio
   graph split, and this branch edited both.
3. Power on. Measure 0 is the moment the transport starts, and the times below count from there at the link's seeded
   tempo. Moving Tempo moves them.
4. `&tune=always` makes every span carry the tune from measure 0, at any dial. `&lead=<n>` puts the roster's n-th
   robot first in the order. With `&tune=always` nothing is stated in the clear, so **hear the clear statement
   without the switch**, at the time given for each world.
5. The dial is Fleet Params > World > Pacing > Melody. At 0 the tune is off; at 100 every span after the first
   carries it.

A world's tune comes from its coordinates and its dial and tempo from its name, so each link fixes all three. The
three worlds are Task 16's, each the nearest to 0:0 of its leader. The names were picked from a short list so the
three dials differ. The list is as a scratch `vite-node` script wrote it (not committed), from `worldTune`,
`singersTune`, `tunePlaceAt`, `generateTuneAmount`, `generateAttenuationStyleBpm` and the roster baseline.

**World 0:-40, led by long notes.** Link: `seed=Kryndara&x=0&y=-40` (the name "Kryndara": a low seeded dial of 42 %, and a tempo of 96 BPM, 2.50 s a measure).

- **The tune** (shares met 17/12/3 of long, short and rest as aimed; syncopation 96 %; Pitch Repeat 98 %). Each note is its name, the sixteenth it starts on counted from 1 in its bar, and its length:
  - Bar 1: D on 2 for 2/16; G on 4 for 3/16; D on 8 for 2/16; D on 10 for 8/16.
  - Bar 2: D on 2 for 1/16; G on 3 for 4/16; D on 8 for 9/16.
- **Its Db chord** falls on measures 18, 19, 42, 43, 66, 67 and every 24 after; **its B chord** on 20, 21, 44, 45, 68, 69 and every 24 after. With `&tune=always`, the tune's bars among them: Db 90 (3:45), 91 (3:48); B 20 (0:50), 21 (0:53), 44 (1:50), 45 (1:53), 68 (2:50), 69 (2:53).
- **A slow singer:** robot 2 of the roster, Rust Seeker, with a floor of 7 sixteenths. Add `&tune=always&lead=2`. Its version keeps 2 of the 7 notes: D for 13/16, D for 9/16 (on the first chord). For the whole tune, robot 1, Azure Pilot, floor 1: `&tune=always&lead=1`.
- **At the seeded dial, no switch:** span 0 runs to measure 12 (0:30). The first span that carries the tune starts on measure 20, at 0:50, and runs to measure 40; its first statement is in the clear (measures 20 and 21).

**World 0:80, led by short notes.** Link: `seed=Pelagos&x=0&y=80` (the name "Pelagos": a middle seeded dial of 45 %, and a tempo of 41 BPM, 5.85 s a measure).

- **The tune** (shares met 13/16/3 of long, short and rest as aimed; syncopation 28 %; Pitch Repeat 98 %). Each note is its name, the sixteenth it starts on counted from 1 in its bar, and its length:
  - Bar 1: D on 1 for 6/16; C on 7 for 4/16; G on 11 for 2/16; A on 13 for 1/16; C on 14 for 3/16.
  - Bar 2: D on 1 for 2/16; C on 4 for 7/16; G on 13 for 3/16; A on 16 for 1/16.
- **Its Db chord** falls on measures 18, 19, 42, 43, 66, 67 and every 24 after; **its B chord** on 20, 21, 44, 45, 68, 69 and every 24 after. With `&tune=always`, the tune's bars among them: Db 66 (6:26), 67 (6:32), 90 (8:47), 91 (8:53); B 20 (1:57), 21 (2:03), 44 (4:18), 45 (4:23).
- **A slow singer:** robot 1 of the roster, Iron Wisp, with a floor of 6 sixteenths. Add `&tune=always&lead=1`. Its version keeps 2 of the 9 notes: D for 18/16, C for 13/16 (on the first chord). For the whole tune, robot 2, Neon Nomad, floor 1: `&tune=always&lead=2`.
- **At the seeded dial, no switch:** span 0 runs to measure 20 (1:57). The first span that carries the tune starts on measure 20, at 1:57, and runs to measure 32; its first statement is in the clear (measures 20 and 21).

**World 0:0, led by rests.** Link: `seed=Halcyon+Drift&x=0&y=0` (the name "Halcyon Drift": a high seeded dial of 67 %, and a tempo of 78 BPM, 3.08 s a measure).

- **The tune** (shares met 16/3/13 of long, short and rest as aimed; syncopation 53 %; Pitch Repeat 85 %). Each note is its name, the sixteenth it starts on counted from 1 in its bar, and its length:
  - Bar 1: D on 4 for 1/16; F on 10 for 7/16.
  - Bar 2: D on 1 for 9/16; F on 13 for 2/16.
- **Its Db chord** falls on measures 18, 19, 42, 43, 66, 67 and every 24 after; **its B chord** on 20, 21, 44, 45, 68, 69 and every 24 after. With `&tune=always`, the tune's bars among them: Db 18 (0:55), 19 (0:58), 42 (2:09), 43 (2:12), 90 (4:37), 91 (4:40); B 68 (3:29), 69 (3:32), 92 (4:43), 93 (4:46).
- **A slow singer:** robot 11 of the roster, Azure Courier, with a floor of 7 sixteenths. Add `&tune=always&lead=11`. Its version keeps 2 of the 4 notes: E for 7/16, D for 14/16 (on the first chord). For the whole tune, robot 1, Solar Pilot, floor 1: `&tune=always&lead=1`.
- **At the seeded dial, no switch:** span 0 runs to measure 6 (0:18). The first span that carries the tune starts on measure 30, at 1:32, and runs to measure 56; its first statement is in the clear (measures 30 and 31).

**Reading the list.** A note's name is the tune's own; on a chord that lacks it, it sounds as the nearest chord note
(the slow singers' lines show the C chord's version, where 0:0's F sounds as E). A slow singer's kept notes sound on
through what was tied into them, so their lengths are longer than written. "Robot n of the roster" is the n-th robot
as spawned, which is the place `&lead=<n>` reads.

**Gate B's questions (spec §5.4).** His answers go here, in his words, with the date. Anything he moves becomes a
task before Phase 8.

| | The question | Where to hear it | His answer |
|---|---|---|---|
| 1 | Is it heard as the tune? | Any world, `&tune=always&lead=<the whole-tune robot>` | |
| 2 | Would he know it again? | The same world twice, and the same tune from another robot (`&lead=` another place) | |
| 3 | The bends on the Db and B chords | Each world's Db and B measures above | |
| 4 | A slow singer's version | `&lead=<the slow robot>` beside `&lead=<the whole-tune robot>` | |
| 5 | The dip's depth (4 dB) and its ramp (half a second) | A carrying span's first bar and its last, no switch | |
| 6 | The statement in the clear (12 dB), arriving on the bar line (Q4) | Each world's first carrying span, no switch, at the time given | |
| 7 | The cycle: two bars of the tune, two of the lead's own | Any carrying span | |
| 8 | How much of it there is at the seeded dial | The three worlds at 42, 45 and 67 %; and the dial moved by hand | |

**Beside them, from Gate A, which has not been read either.** His ear can settle these faster than the tables can:

- A third of robots sing their world's tune whole (question 4 is the same matter: A13, and whether the order should
  read a floor).
- The short notes miss their syncopation in 55 of 121 worlds (0:-40's is 96 %, 0:80's 28 %).
- A rest-led tune is three or four notes (0:0's is four, on D and F).
- At a dial of 30 the median world goes about 13 minutes at 60 BPM with no statement (question 8).
- Statements run back to back where one carrying span ends on a statement and the next begins on one.

**Not heard by Claude.** Nothing here was listened to: the build is by test, by the runs and by one headless look at
the Pacing panel. On a phone the Light tier sounds four robots (A25), and no run covers that.

### After the first listen (2026-11-28): six rules changed on Crawford's word

**What he said.** "I'm having trouble hearing the world melody." Then, shown why: "that's way too long to wait and a
pretty boring sounding melody." Asked whether to build six changes, three for the wait and three for the tune:
"sure." This is his first listen. It is not Gate B: its eight questions are still unanswered.

**What a headless read found first** (a scratch CDP script on the dev server; the Kryndara link with
`&tune=always&lead=1`, 200 s, 81 measures; what `stepNotes` hands the lead each measure):

- 41 tune bars. 4 were sung whole, 26 were one note, 11 were two.
- `&lead=1` waited without saying so: robot 1 was not in the water until measure 64 (2:40). Until then one or two
  robots sounded, both slow, and the switch fell to them.
- The quick robot lost the tune too: its stored attack swelled from 0.21 s to 3.01 s over measures 72 to 75, its
  floor rose with it, and in a second run of the same link it had no note at all on one tune bar. The two bars of a
  statement were read at two attacks.
- Over the 121 sim worlds a tune of 7 notes (the median) had 3 different pitches; 28 tunes had one or two; half a
  typical tune's notes sat on D and C. Kryndara's was D G D D, then D G D.

**What was built**, one commit each, the failing cases first. The rules are in the spec's §1.18.

| Commit | The change | New or moved cases | Mutants |
|---|---|---|---|
| 7c274ca9 | Span 0 carries the tune while the dial is on; its first statement is in the clear | 7 red; 13 older cases moved off "never in span 0" | 4, all killed |
| 652ffc7a | The lead sings every note: the registry asks for a floor of 1 and does not read the attack | 2 red; 1 moved | 3, all killed |
| dbce0056 | The quickest attack leads, the order settling a tie; `?lead` keeps its place | 7 red, 10 new in all | 7, all killed |
| 8ee4b29b | Bar 2 opens as bar 1 did and ends its own way: no per-note copy roll | 7 red | 6, all killed |
| ee773b8f | The tune is a line: steps of 1 or 2 rungs, a leap of 3 or 4 on a roll under 0.2; `commonLadder` | 20 red | 17, all killed |
| b6595a3d | The shape: 8 tries, four pitches, one high point, an ending on the commonest note by a step or a leap | 13 new, written first but not run red | 20: 17 killed at once, 2 lived until their cases were mended, 1 did not compile and was replaced |
| ff7426c6 | One world-transition case reads robots' own notes with the dial at 0 | 1 moved | none |

- **Checks, on ff7426c6.** `npm run build:types` clean. Lint on `src/engine` and `src/constants`: 0 errors. The full
  suite, run before ff7426c6: 370 files, 15,238 passed, 1 failed, 2 skipped; the one failure is the case ff7426c6
  moves, and its file passes after (121 cases). The full suite was not run again after that one-line change.
- **A correction.** b6595a3d's message says 50 tunes had four pitches or more before today. The count is 48.
- **Where the build left what was proposed.** "Among the robots that are out, the fastest attack leads" is built on
  the floor (whole sixteenths at the top of the bpm band), not the raw attack, so robots as quick as each other still
  take turns by the order. The Pitch Repeat was kept and reread as how much of bar 2 is bar 1's opening. "Same
  rhythm" for bar 2 was not built: the rhythm rules were left alone, as said in the same message. A copy never goes
  round bar 1 twice. The `singersTune` floor rule and its cases are still there, unused by the engine: removing them
  is Crawford's call.

**The tunes after** (the same sweep, 121 sim worlds):

| | Before | The line | The line with a shape |
|---|---|---|---|
| Tunes with four different pitches or more | 48 | 73 | 101 |
| Tunes of one or two pitches | 28 | 6 | 1 |
| Different pitches, median | 3 | 4 | 4 |
| Notes that repeat the note before, median | 13 % | 0 | 0 |
| Notes on the two commonest pitches, median | 50 % | 50 % | 44 % |

The 20 tunes still under four pitches are short ones: a tune is asked for as many pitches as it has notes of its own.

**The Kryndara world again, no switch, 200 s** (the dial at its seeded 42 %): the first statement starts at measure
0, in the clear, sung by the one robot out. Every tune bar read was whole, 4 notes then 3. Measures 12 to 19 and 60
to 67 had no tune (spans that did not roll under the dial). The lead was robot 5 (octave 2), then robot 9 (octave
4), then robot 8 (octave 5) once the fleet was out at measure 68.

**The listening list, as it is now.** The links, dials and tempos are Task 34's. The tunes are new, and the slow
singers' lines of Task 34's list no longer hold: every lead sings the whole tune.

| World | Link | The tune, bar 1 | Bar 2 |
|---|---|---|---|
| 0:-40, long-led | `?seed=Kryndara&x=0&y=-40` (42 %, 96 BPM) | C on 2 for 2/16; G on 4 for 3/16; F on 8 for 2/16; Ab on 10 for 8/16 | C on 2 for 1/16; G on 3 for 4/16; D on 8 for 9/16 |
| 0:80, short-led | `?seed=Pelagos&x=0&y=80` (45 %, 41 BPM) | A on 1 for 6/16; G on 7 for 4/16; A on 11 for 2/16; B on 13 for 1/16; Bb on 14 for 3/16 | A on 1 for 2/16; G on 4 for 7/16; A on 13 for 3/16; D on 16 for 1/16 |
| 0:0, rest-led | `?seed=Halcyon+Drift&x=0&y=0` (67 %, 78 BPM) | F on 4 for 1/16; C on 10 for 7/16 | F on 1 for 9/16; D on 13 for 2/16 |

Power on and the tune is the first thing sung, by whichever robot is out. A note's name is the tune's own; on a chord
that lacks it, it sounds as the nearest chord note. `&tune=always` and `&lead=<n>` still work on the dev server;
under `&tune=always` nothing is in the clear.

**Still open.** Gate A's read and Task 18; Gate B's eight questions (question 4, a slow singer's version, no longer
has a slow version to hear); the tables of Tasks 16 and 17, which were made under the first rules and not made
again; the review boxes; Phase 8. Not heard by Claude: this is still by test and by the headless reads.

### Gate A and Gate B: his answers (2026-11-28)

He found the tune with two dev-only finding aids, `?showlead` (a red ring on the singer, 4e2546cc) and `?tune=solo`
(the tune on every bar, d7253e69). Then he said "ok i hear it. we can undo those helpers", and both were reverted
(d418b2b6, 0bc9f657). After that, he was asked the open questions one at a time. His words are quoted.

**Gate B (Task 34).** He has heard the tune only with the aids on.

| Question | His answer |
|---|---|
| 1. Is it heard as the tune? | "No, but I'm not sure I ever heard it without the dev helpers" |
| 2. Would he know it again? | "I would" |
| 3. The bends on the Db and B chords | "Haven't heard that yet" |
| 4. A slow singer's version | "I only heard it when the dev helpers were on. No." (Since the first listen, the quickest singer leads, so a slow singer sings only under `?lead=<n>`.) |
| 5. The dip's depth and its ramp | "Yes" (he heard it), then "It was fine" |
| 6. The statement in the clear, on the bar line (Q4) | "Not sure" |
| 7. The cycle of tune and own melody | "Not sure" |
| 8. How much there is at the seeded dial | "No sure", and at Gate A's band (below): "that's way too sparse" |

Task 34 stays open. Questions 1, 3, 4, 6 and 7 wait for a listen without the aids, after Task 18 moves the band.
Questions 2 and 5 are answered, and he moved nothing for them.

**Gate A (the Checkpoint before Task 18).**
- **The band moves to 70 to 100.** He was asked whether to keep 30 to 70 and "Melody", told that at 30 the median
  world's longest stretch without a statement is about 13 minutes at 60 BPM. He said "Hmmm, we need to tweak the
  intensity, that's way too sparse", and then, offered 60 to 100, 80 to 100 or 100 alone, "For now 70 - 100".
  Task 18 sets it in `classic.ts`'s row and the pins Task 26 names, and runs Task 17's table again.
- **The label stays "Melody"**, and the dial still has no lore word ("Fine for now").
- Nothing else moves. Most of the table's other rows were replaced on the first listen (span 0 carries, the quickest
  leads, the shaped line).

**The other open items.**
- **Open Question 8: the dial keeps its hand-set value on a plot move**, as tempo does. He first said "Dial should
  reset like everything else", and then, told that tempo and the rest keep theirs on a plot move, "Oh right. B." (B
  was keep). Nothing is built.
- **The `singersTune` floor rule stays** ("Keep it"), though the engine never calls it.
- **`AudioEngine.test.ts` is not split** ("Leave it, gonna do a re-org later").
- **The four open review boxes** (before Phase 3, Phase 4, Task 24 and Phase 7) are marked passed ("Mark them as
  passed").

### Task 18: the band, pinned (2026-11-28)

**What moved.** Gate A moved one value: Classic's `tuneAmount` band, `{ min: 30, max: 70 }` to `{ min: 70, max: 100 }`
in `src/data/bands/classic.ts`, his words and date in its comment. No constant in `src/constants/index.ts` and no rule
of A1 to A22 moved, so no rule task was inserted and the proof is a run.

**The pins.** The band's one pinned row in `resolveBands.test.ts` was moved first and failed (the two Classic parity
cases), then the row moved and it passed. Eight cases in `audioStore.test.ts`, `worldTransition.test.ts` and
`aspectDeal.widened.test.ts` hand-set the dial to 95 as a value "outside the band, so it cannot be a draw". Under 70 to
100 it can be one, so each now sets 20, and the one that held `band.max < 95` holds `band.min > 20`.

**The run.** Task 17's presence table again, at the band's ends and middle, under today's rules (span 0 carries, so
every world's first statement is at measure 0). A throwaway `vite-node` script in the session scratchpad, not
committed; the casting table is not re-run, because it was cast at a dial of 100 and the band does not change it.

| Dial | Later spans that carry | Measures a statement sounds in | A world's share of such measures | Measures in a carrying span | The longest run of measures with no statement | In seconds at 60 BPM | Statements in the clear, a world |
|---|---|---|---|---|---|---|---|
| 70 | 70 % of 14905 | 37.4 % | 37.4 (34.3 to 40.4; most 43.3) % | 70.2 % | 72 (48 to 132; most 206) | 288 s (192 s to 528 s; most 824 s) | 26 (22 to 32; most 38) |
| 85 | 85 % of 14905 | 45.3 % | 45.4 (43 to 47.8; most 49) % | 85.1 % | 44 (32 to 76; most 162) | 176 s (128 s to 304 s; most 648 s) | 17 (13 to 21; most 26) |
| 100 | 100 % of 14905 | 53.2 % | 53.2 (52.8 to 53.7; most 54.2) % | 100 % | 2 (2 to 2; most 2) | 8 s | 1 (1 to 1; most 1) |

Spreads are over the 121 worlds: the median (p10 to p90; the most), over measures 0 to 1,999. At the band's low end
the median world's longest stretch with no statement is under 5 minutes at 60 BPM (it was about 13 at 30); at its
middle about 3. At 100 the only gap is a cycle's two own bars, and the one statement in the clear is span 0's.

**Checks.** `npm run build:types` clean; `npm run lint` 0 errors (the four standing warnings and the Babel note on
`AudioEngine.test.ts`); `npm test` 15,239 passed, 0 failed, 2 skipped. Task 18's own line, the three tune files,
passes within it.

### Gate B: the remaining answers (2026-11-29)

Asked one at a time after Task 18 moved the band, for a listen without the aids. His picks are quoted.

| Question | His answer | What it moves |
|---|---|---|
| 1. Is it heard as the tune? | "Sometimes" | Nothing on its own |
| 3. The bends on the Db and B chords | "Didn't notice" | Nothing |
| 4. A slow singer's version | "Let slow robots lead too", then, asked how: "Order, ties away" | Task 34a |
| 6. The statement in the clear, on the bar line | "Didn't notice" | Nothing |
| 7. The cycle of tune and own melody | "Works as is" | Nothing |
| 8. How much there is, at the band of 70 to 100 | "About right" | Nothing: the band stands |

With questions 2 and 5 (Gate A and Gate B: his answers), all eight are answered and Task 34 is done. The one rule
moved is Task 34a, inserted before Phase 8. Questions 3 and 6 were not heard; nothing was changed for them.

### Task 34a: slow robots lead too (2026-11-29)

**What changed.** `tuneLeadAt`'s pick in `src/engine/AudioEngine.ts` is the first of the order that can sing
(`able[0]`), and `tuneOnStep` in `src/engine/audioEngine/melodyRegistry.ts` asks `singersTune` for the lead's own
floor (`journey.floor`), keyed by it. Spec §1.18 gains a "Gate B" part and strikes the two first-listen rules.

**The tests, RED first.** The registry: a slow lead's bars are `singersTune` at its floor, fewer notes than the tune;
an attack edit works the tune out again and back; the kept-tune case turned round (an attack on the same floor keeps,
a new floor builds). The engine: "the quickest attack leads" became "the order picks the lead" (four cases: a quick
company robot behind slow freelancers does not lead; the order turns between spans; a muted first goes to the next in
the order; a robot made quick mid-cycle takes nothing); the `?lead=3` case now hands a muted third to the order's next,
not the quick robot; "a slow lead sings every note" became "a slow lead ties away". Each new case failed on its lead
or its notes, not on a precondition. One mutant beyond the RED runs (the floor dropped from the kept key) was killed by
two cases.

**Removed at his word.** `quickestSinger` (`src/engine/tunePresentation.ts`) had no caller in the engine after
this task. He said "remove quickestSinger" (2026-11-29), and it and its describe (four cases) are gone.

**His plan for later** (2026-11-29, not built): variations of the two-bars-on, two-bars-off cycle come next, "at that
point i think i'll silo out slow robots to play only during certain variations".

**Checks.** `npm run build:types` clean; `npm run lint` 0 errors (the four standing warnings); `npm test` 15,239
passed, 0 failed, 2 skipped.

### Phase 8: the docs (2026-11-29)

Docs only, so no RED test (CLAUDE.md); each task's proof is a read against the shipped source, one commit each.

| Task | Commit | What it wrote |
|---|---|---|
| 35 | fe62d8cb | MELODY_SYSTEM.md, "The world tune (roadmap 95)", its constants and the registry's switch; HARMONY_SYSTEM.md's API with every export (`nextChordStart`, `stepInPalette`, `commonNotes`, `commonLadder`, `noteOnChord`) |
| 36 | 8605fea0 | AUDIO_SYSTEM.md: the lead in the pipeline, `busGainTarget`'s fourth factor and the dip's write, the third world key (85 band keys; the doc's 83 was stale since roadmap 92); SESSION_STORAGE.md: the dial in a save and on the link (`ta`); PROCEDURAL_GENERATION.md: the five `:tune:` streams and `globalAudio.tuneAmount` |
| 37 | this commit | CLAUDE.md's two lines (shown to him again; "Commit as written"); roadmap 95's entry; the spec's §8, "As built"; this plan's record |

- **Read against the source, not the plan:** every name grepped in the shipped code; the commonest notes' order
  (D C G F A B Bb Ab) and the ladder by running `commonNotes()` and `commonLadder()`; figures from this Results
  (Task 18's presence run, Task 24's cost, the first listen's sweep).
- **Not done:** no `plan.md` line (he has not placed roadmap 95 there).
- **Found, then fixed at his word:** `generateTuneAmount`'s doc comment in `src/utils/globalAudioSeed.ts` said
  Classic's band was [30, 70]; it has been 70 to 100 since Task 18. Fixed after Task 37 ("fix the stale comment").
- **Checks, on the Task 37 tree.** `npm run build:types` clean. `npm run lint` 0 errors (the four standing warnings
  and the Babel note). `npm run build` built, with the two warnings `main` has. `npm test`: 370 files, 15,235 passed,
  0 failed, 2 skipped, 256.7 s (four fewer than Task 34a's 15,239: `quickestSinger`'s four cases went at his word).
