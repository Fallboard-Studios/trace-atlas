# Implementation Plan: Audio overhaul phase 2 — the listening board (roadmap 106)

Source spec: [docs/specs/AUDIO_OVERHAUL_LISTENING_BOARD.md](../specs/AUDIO_OVERHAUL_LISTENING_BOARD.md) (approved
2026-12-21, its eleven questions ruled as recommended, §7.1). Source intent:
[docs/intent/audio-overhaul-listening-board.md](../intent/audio-overhaul-listening-board.md). Roadmap slot: 106,
written by Task 1. [plan.md](../todo/plan.md) Stage 9.

**Status: shipped and archived, 2026-12-24.** All tasks are built and merged (PRs #715 and #716); Checkpoint B's
checks passed; roadmap
[106](../todo/archive/roadmap-archive.md#106-the-listening-board-one-section-played-eight-ways-marked-keep-bin-or-love-and-exported)
is archived at his word. What is left stands on roadmap 106's stub. The status as it stood while building follows.

**Status, as it went: written and approved by Crawford on 2026-12-21 ("approved, keep both tasks"). Tasks 1 to 3c are built
and the checkpoint "the pin at runtime" passed; Tasks 4 to 7 are built, and Tasks 7a to 7d from the review of Tasks 4
to 7. Ruling 6 came back on 2026-12-22 and is written as Task 7e, built. Tasks 7f to 7i, from the review of Tasks 4
to 7e, are built. Gate 1 passed on 2026-12-22 (spec §5.2; rulings 6 and 8 in §7.1). Task 8, begun, found two engine
readers that look a tune's style up by its id; Task 8a (Crawford's ruling, 2026-12-22, "the first fix") was written
before it. Tasks 8a and 8 to 11 are built. The review of Tasks 3c to 11 approved with one consider, taken on his word:
Task 11a, built. Checkpoint A run on 2026-12-22: two slow tests timed out under the full run's load (the same speed
as at Gate 1); on his call their limits were raised, and the full run passes. Slice A merged (PR #715). Task 12 is
built; its review found a moved-down idea's window unchecked, and Task 12a (his ruling, 2026-12-23) is written
before Task 13. Tasks 12a, 13 and 14 are built, and the checkpoint "the round" passed. Tasks 15 to 21 are built.
The review of Tasks 15 to 21 approved with three considers and five nits, all taken on his word: Tasks 21a to 21d,
built (21c widened by 21b's review to number each listen). Tasks 21e to 21g, the items left open after them, are
built on his word. Task 21h, the board's band cut (ruling 12, 2026-12-23, before his listen), is built. Task 21i,
singer B's raise (ruling 13, the same day), is built. Task 21j, the address pin's `cast` and `join` (ruling 14),
is built. Task 21k, each tune undeveloped and developed (ruling 15, the same day), is built. Gate 2 is part run: the
eight differ audibly, no marks or export; on his word his words stand in for the export. Task 22 (round 2) is built
and accepted. Task 23 is built; Task 24 is built but for its CLAUDE.md lines, which wait on
his word; he ruled "leave CLAUDE.md" and accepted round 2. Checkpoint B's checks are run (its Results): left are the
fresh-session checkpoint-review of Tasks 12 to 24 and his PR.**

## Overview

A dev-only page, `board.html`, plays one section of one song of a world eight ways, each with the singer's tune
written from a style whose numbers were moved inside a round file's ranges. 27 tasks in two slices (24; 3a and 3b
from the review of Tasks 1 to 3; 3c from the review of Tasks 1 to 3b), each ending in Crawford's PR. **Slice A**
proves the risky part first: the pin learns to be set at runtime and to end a listen (`once`, with a break that knows the section it follows), a world is built on a plain page and plays one section as shipped (`probe`, which stops for his listen),
and then the pin learns to carry a candidate. **Slice B** is the board itself: the round file and its eight
candidates, the reading of a tune, the marks, the export, the page, then his round on Hymn and the docs. Tasks 7a to
7d (from the review of Tasks 4 to 7), Task 7e (from ruling 6), Tasks 7f to 7i (from the review of Tasks 4 to 7e),
Task 8a (found while building Task 8), Task 11a (from the review of Tasks 3c to 11), Task 12a (from Task 12's
review), Tasks 21a to 21d (from the review of Tasks 15 to 21), Tasks 21e to 21g (left open after them), Task 21h
(ruling 12), Task 21i (ruling 13), Task 21j (ruling 14) and Task 21k (ruling 15) make the total 50. The pure
parts (`boardRound.ts`, `tuneReading.ts`, `boardMarks.ts`, `boardExport.ts`) are RED-test tasks; the page's HTML,
CSS and words, the round file's values and the docs are Looks and Reads.

## Architecture Decisions

- **The pin carries everything (spec §1.3, §7.2).** Every reader of a song already calls `getSongPin()`
  (`spawnInitialRoster`, `tickRobotLifecycle`, `sectionOn` and `readOn` in `AudioEngine.ts`, `hudLines.ts`), and
  `songOf` and `layingOf` already key their memos on the pin's JSON. The board sets the pin with a new `setSongPin`;
  nothing new is read from `?pin=`.
- **`setSongPin` takes the dev flag as an argument,** as `readSongPin(search, dev)` and `readFloorOff` do, so its
  "nothing outside the dev server" is testable without `import.meta.env`. Its default is `DEV_TUNING`.
- **`once` means "the section playing is followed by its song's break"** and is read in `nextPlace`
  (`songForm.ts`), the one place the next section is chosen. The break is five seconds at the least (`GAP_SECONDS`),
  so a pause four seconds after the last bar line (`BOARD_TAIL_SECONDS`, ruling 7) lands inside it; a test holds the
  tail under the gap.
- **A listen rebuilds the roster (ruling 8).** Play removes the locale's robots and companies
  (`removeRobot`, `removeCompany` in `localeStore.ts`, which release each robot's engine state) and calls
  `initializeLocale(localeId, { startSystems: false })`, whose own guards build them again under the pin. Then
  `powerController.start()` and `startLocaleSystems(localeId)`. **Not `powerController.coldStart()`:** that also
  fades the off screen, flips the app's power flag and writes the app's heard-a-world flag to local storage, which
  the board shares an origin with.
- **The teardown is the app's own.** `tearDownPausedWorld` (`worldTransition.ts`) gains `export`; the board does not
  keep a second list of what to stop.
- **The board plays the untweaked world.** `bootWorld` applies a link's `s=` payload once; a rebuilt roster does not
  have it, but its global half (the tempo, the pedals, the swells, the LFO bank) would stay. So `boardSearch` drops
  `s=` from the address before the stores read it (Task 7a), the board reads `seed`, `x`, `y`, `theme` and the aspect
  picks, and its doc says `s=` is ignored.
- **A type lands with its reader (spec §3).** `SongPin.candidate`, `Song.candidate` and `TuneCandidate` land in the
  task whose function reads them (Task 9), not in a types-only task.
- **`Tune.style` still says `hymn` for a candidate's tune.** Nothing in `src/board/` calls `styleOf(tune.style)` or
  `tuneChecks`; a reading comes from `tuneRow` and `readIdea`, which read no style (spec §1.1, §1.5). Nor, from Task 8a,
  does anything in `src/engine/`: `relanded` and the octave placement (`tuneWindowOf`, read by `octaveShift`) take the
  style the song wrote the tune in (spec §1.3).
- **One file the spec's §2 does not list:** `src/board/boardAddress.ts`, the pure half of "Kryndara when the address
  names no world", so it has a test and `main.tsx` stays a few lines.
- **Order.** `probe` (Tasks 4 to 7) is before `candidate` (Tasks 8 to 11) because rulings 6 and 8 come back to
  Crawford from it and may change Slice B. Tasks 2 and 3 are before `probe` because a listen cannot end without
  `once` or change section without `setSongPin`. Tasks 3a and 3b (from the review of Tasks 1 to 3) are before it too:
  without them the tail Gate 1 listens to is cut on a fade song and played on the wrong chord on every song. Task 3c
  (from the review of Tasks 1 to 3b) is before it as well: the board is the first caller to change the pin under a
  running world.
- **Gates.** Two listens are his (spec §5.2): after Task 7 and after Task 21. Each PR waits on one.

## Dependency Graph

```
Task 1 (roadmap 106)

Slice A   Task 2 (setSongPin)        Task 3 (once) → Task 3a (the break's after, faded) → Task 3b (the break's chord) → 3c
                 │                                                                        │
                 └───────────┬────────────────────────────────────────────────────────────┘
                             │
          Task 4 (page + address) → Task 5 (build + play) → Task 6 (the end of a listen)
                             │
                   Task 7 (the probe's button and report)
                             │
          Task 7a (no s=) → Task 7b (one build at a time) → Task 7c (the app's pause) → Task 7d (the report moves)
                             │
                   Task 7e (the board's bar-line fade; ruling 6)
                             │
          Task 7f (the fade short) → Task 7g (stopListen queued) → Task 7h (the dead guard) → Task 7i (a theme's bands)
                             │
                 GATE 1: his listen; ruling 8 comes back
                             │
                   Task 8a (a tune's style reaches its readers from the song)
                             │
          Task 8 (candidate writes its type) → Task 9 (its stream, the memo's key)
                             │                          │
                   Task 10 (pinFaults)        Task 11 (one writing for every reader)
                                                        │
                                              Task 11a (the memo tells streams apart)
                             │
                 CHECKPOINT A: his PR

Slice B   Task 12 (round types, faults) → Task 12a (the behind check) → Task 13 (candidatesOf) → Task 14 (hymn-01, index)
          Task 15 (tuneReading)      Task 16 (marks)      Task 17 (export, needs 13 + 15 + 16)
                             │
          Task 18 (words, rhythm strip) → Task 19 (row) → Task 20 (board) → Task 21 (CSS)
                             │
          Task 21a (marks over the board's own) → Task 21b (a pick stops the listen) → 21c (the end's guard) → 21d (nits)
          Task 21e (Prettier) → Task 21f (a write keeps another board's marks) → Task 21g (the pin's JSON round-trips)
          Task 21h (the board's band cut; ruling 12) → Task 21i (singer B's raise; ruling 13) → Task 21j (cast, join)
          → Task 21k (each tune undeveloped and developed; ruling 15)
                             │
                 GATE 2: his round on Hymn → Task 22 (hymn-02 from his export)
                             │
          Task 23 (LISTENING_BOARD.md, tune-board/) → Task 24 (SONG_SYSTEM.md, CLAUDE.md, roadmap)
                             │
                 CHECKPOINT B: his PR
```

## Task List

Every task names its **Proof**. A RED test imports and calls or renders what it checks and fails before the change.
A task with no behaviour (HTML, CSS, words, a round file's values, a doc) has a **Look** or a **Read** and no test
file. **Mutants** are the breaks a reviewer makes to see the new test fail; one that survives means the test is
fixed. **Verification** always ends with `npm run build:types` and `npm run lint` clean; it is not repeated on each
task. One task is one commit.

### Phase 0: The roadmap (on `docs/listening-board-intent`)

- [x] **Task 1: `roadmap.md`, `plan.md`, `backlog.md` — roadmap 106 and Stage 9's line**

  **Description:** Write the roadmap 106 entry in `docs/todo/roadmap.md` after 105, in the form of 105's (a status
  paragraph with the intent, the spec and this plan linked; the six modules of spec §0 a line each; the two PRs).
  Replace "No number yet" on Stage 9 of `docs/todo/plan.md` with 106 and the same links. Move
  `docs/todo/backlog.md`'s header from "the next free number is 106" to 107.

  **Proof:** Read — his review of the three edits. No test file.

  **Acceptance criteria:**
  - [x] Roadmap 106 names the six modules (spec §0) and links the three documents (ruling 11).
  - [x] plan.md Stage 9 says 106; no other stage's line moves.
  - [x] backlog.md's header says 107.

  **Mutants:** None (no test).

  **Verification:** Every link opened once.

  **Dependencies:** None.

  **Files:** `docs/todo/roadmap.md`, `docs/todo/plan.md`, `docs/todo/backlog.md`

  **Estimated scope:** S (three docs)

  **Done (2026-12-21), on `docs/listening-board-intent`:** roadmap 106, "The Listening Board: One Section Played
  Eight Ways, Marked Keep, Bin or Love, and Exported", written after 105 in its form: a status paragraph (interviewed,
  spec ruled, plan approved, nothing built) with the intent, the spec and this plan linked, a "What it is" paragraph,
  the six modules of the spec's §0 a line each, and the two PRs with their gates (ruling 10, §5.2). plan.md Stage 9's
  "No number yet" replaced by roadmap 106 with the idea, the intent, the spec and the plan linked; no other stage's
  line touched. backlog.md's header moved from "the next free number is 106" to 107. Every link opened once (the six
  files exist; the spec's `#0-scope-check` and the new 106 anchor match their headings). `npm run build:types` clean;
  `npm run lint` 0 errors (the same 4 warnings); no test file (a Read task). task-reviewer once: APPROVE, no must fix;
  its nits were this Done line and plan.md's line 24 still calling Stage 8 next (outside this task's criteria, left
  for a later tidy), so it was not run a second time.

---

### Phase 1: The pin at runtime (Slice A, `feature/listening-board-probe`)

- [x] **Task 2: `debugParams.ts` — `setSongPin`**

  **Description:** Beside `getSongPin` in `src/utils/debugParams.ts`, add `setSongPin(pin, dev = DEV_TUNING)`: with
  `dev` true it replaces the module's `SONG_PIN` with a copy of `pin` (or null); with `dev` false it does nothing.
  `getSongPin` keeps handing a copy. No caller yet; Task 5 is the first.

  **Proof:** RED test — `src/utils/debugParams.test.ts`: after `setSongPin(pin, true)`, `getSongPin()` equals `pin`
  and is not the same object; after `setSongPin(other, false)`, `getSongPin()` is unchanged.

  **Acceptance criteria:**
  - [x] `setSongPin(pin, true)` is what `getSongPin()` then hands back, a copy each call (spec §1.3).
  - [x] `setSongPin(pin, false)` changes nothing; `setSongPin(null, true)` clears the pin.
  - [x] A change to the object handed in, after the call, does not reach the next `getSongPin()`.

  **Mutants:** drop the `dev` guard; store the argument itself and not a copy; make `null` a no-op.

  **Verification:** `npx vitest run src/utils/debugParams.test.ts` passes.

  **Dependencies:** None.

  **Files:** `src/utils/debugParams.ts`, `src/utils/debugParams.test.ts`

  **Estimated scope:** S

  **Done (2026-12-21), on `feature/listening-board-probe`:** `setSongPin(pin, dev = DEV_TUNING)` beside `getSongPin`:
  with `dev` false it returns at once; otherwise `SONG_PIN` takes `copyPin(pin)` (null clears it). `copyPin`, the
  top level and `progressions` copied, is now what `getSongPin` hands back too. Six tests in a new `setSongPin`
  describe, each on a module loaded afresh: the pin handed back equal, never the same object, a new object (and new
  progressions) each read; a set pin replaces one read from the address; a change to the pin handed in (top level
  and progressions) after the call does not reach the next read; null clears a boot pin; dev false changes nothing,
  a pin or null, pinned or not; and, from the review, the flag left out is `DEV_TUNING` (`../constants` mocked to
  false: nothing set). `loadFreshWithQuery` moved to the file's top so both boot-time blocks share it. RED first
  (`setSongPin is not a function`); mutants killed: the `dev` guard dropped, the argument stored and not a copy,
  `null` a no-op, and the default flag `true` (the review's addition). `npx vitest run
  src/utils/debugParams.test.ts` 51 passed; `npm run build:types` clean; `npm run lint` 0 errors (the same 4
  warnings). task-reviewer twice: APPROVE both times; the first run's two nits (the default flag untested, the
  duplicated helper) fixed, the second's one nit carried forward: `copyPin` is shallow beyond `progressions`, so when
  Task 8 adds `SongPin.candidate` (a whole `TuneStyle` record) it must copy that too, or criterion 3 stops holding.

- [x] **Task 3: `song.ts`, `songPin.ts`, `songForm.ts` — the pin's `once`**

  **Description:** `SongPin` (`src/types/song.ts`) gains `once?: true`. `src/engine/songPin.ts` gains its reader,
  `pinnedOnce(pin)`. `nextPlace` (`src/engine/songForm.ts`) reads it: under `once`, the place after a section of a
  song is that song's break (one past its last section), whichever section is playing; after the break it is the
  next song's first, as today. `parsePinParam` is not touched: `once` is never read from the address.

  **Proof:** RED test — `src/engine/songForm.test.ts`: `stepSong` from a song's chorus (laid by `laySongAt`) under a
  pin with `once`, on the bar after the section's last, hands back the song's break with no group out; the same
  without `once` hands back the next section.

  **Acceptance criteria:**
  - [x] Under `once`, `stepSong` on the bar after a section's last gives a section with no group and no singer out,
        at index `sections.length` (spec §1.3).
  - [x] Under `once`, `forecast` from that section holds no section of the same song after it, so `runEnd` writes
        each out robot's exit inside the section.
  - [x] Without `once`, `stepSong` and `forecast` give what they give today; the existing tests pass unchanged.
  - [x] `readSongPin('?pin=once', true)` does not set `once`.

  **Mutants:** read `once` only for a song's first section; return the next song's first and not the break; ignore
  `once` in `nextPlace`.

  **Verification:** `npx vitest run src/engine/songForm.test.ts src/engine/songForm.pinMemo.test.ts
  src/utils/debugParams.test.ts` passes.

  **Dependencies:** None.

  **Files:** `src/types/song.ts`, `src/engine/songPin.ts`, `src/engine/songForm.ts`, `src/engine/songForm.test.ts`

  **Estimated scope:** M (three source files, one small reader each)

  **Done (2026-12-21), on `feature/listening-board-probe`:** `SongPin.once?: true`; `pinnedOnce(pin)` in `songPin.ts`;
  `nextPlace` gives the song's break (index `sections.length`) from any section of the song under it, and the next
  song's first from the break, as before. Nine tests in a new describe in `songForm.test.ts` on world 12:68's song 1
  (its chorus pinned as neither first nor last): the chorus steps to the break on the bar after its last, nobody out,
  the gap's bars, at 60 and 150 BPM; every section of song 1 steps to the break; the break steps to song 2's first;
  without `once` (no pin, and a pin without it) the chorus steps to the next section; a world opened by the board's
  pin (`song:1`, the chorus's section, `once`) plays it then the break; the forecast is the break then song 2's first;
  every out robot's `runEnd` is inside the chorus under `once`, and without it some robot runs past (the control).
  One guard in `debugParams.test.ts` (a file the Files line leaves out, though criterion 4 and Verification need it):
  `?pin=once` reads null and `once:true`, `once,section:3`, `section:3,once:1` set no `once`; it passed before the
  change, as `parsePinParam` is untouched. RED first (six failed); mutants killed: `once` read only for a song's
  first section, the next song's first and not the break, `once` ignored in `nextPlace`. Verification 453 passed;
  `npm run build:types` clean; `npm run lint` 0 errors (the same 4 warnings). task-reviewer: APPROVE, two nits, none
  acted on in code: the Files line above, and a wording split for Crawford: spec §1.3 says "the section the world
  opens on" is followed by the break, the task and the code "the section playing" (so after the break song 2's first
  is followed by its break too); the board pauses inside the first break, so nothing heard differs.

**From the review of Tasks 1 to 3 (2026-12-21, `checkpoint-review`, fresh session): CHANGES NEEDED.** Task 3 lets a
song's break follow a section that is not the song's last, and two older readers of the break still assume it
follows the last: `layFresh` lays every break of a fade-ending song `faded`, and `chordAt` (and the HUD's chord line)
reads a break's chord from the song's last section. Both change the tail ruling 7 keeps for the last notes. A scratch
probe on world `12:68` showed both: under `once`, song 3's chorus (a song that ends in a master fade) is followed by
a `faded` break, the song's share `[0, 0]` from its first bar, so every bus is cut on the bar line; song 1's chorus
ends on `vi7` and its break reads `Isus`, the outro's last chord, under robots still heard swimming home
(`isDockMuted` waits for `'charging'`). 20 of 120 sampled songs end in a fade. Tasks 3a and 3b are the two fixes, in
that order; spec §1.3 and §1.8 now say what they build. The review's nit (spec §1.3's two lines on `once` no longer
matching the code: "the section the world opens on", and "a section with nothing after it") is fixed in the spec.

- [x] **Task 3a: `song.ts`, `songForm.ts` — a break under `once` records the section it follows, and is faded only
  after a fade**

  **Description:** `LaidSection` (`src/types/song.ts`) gains `after?: number`: on a break, the index of the section it
  follows when that is not the song's last, which only `once` makes so; absent on every other break and on every
  section. `nextPlace` (`src/engine/songForm.ts`) hands it on under `once` (the playing section's index, when that is
  under `sections - 1`); `stepSong` and `forecast` pass it to `layOut`, whose memo key takes it; `layFresh` lays the
  break with it, and lays `faded` only when it is absent (the break after a master fade's ending chorus, as today).
  `laySongAt` and `openSong` are not touched: a break they lay follows the song's last section. `once` breaks of
  other songs and the next song's first are as Task 3 left them.

  **Proof:** RED test — `src/engine/songForm.test.ts`, in Task 3's describe: on world `12:68`'s first song that ends
  in a fade (song 3 today; a guard test says it ends in a fade and has a chorus before its ending), under `once` the
  step from that chorus lays a break with `after` the chorus's index and no `faded`, and `songShareOn` on its first
  bar is `[1, 1]`; the step from the song's ending chorus lays a `faded` break with no `after`; without `once` the
  break after the ending chorus is `faded` with no `after`, as today.

  **Acceptance criteria:**
  - [x] Under `once`, a break after a section that is not the song's last has `after` that section's index and no
        `faded`; the song's share through it is `[1, 1]` (spec §1.3, ruling 7: the last notes ring out).
  - [x] Under `once`, the break after a fade song's ending chorus is `faded`, with no `after`.
  - [x] Without `once`, no laid section has `after`, and every existing test passes unchanged (a gap compared with
        `toEqual` keeps its shape; spec §1.8).
  - [x] Two breaks laid on the same bar under one pin and roster, after two different sections, are two memo
        entries: each has its own `after` (the test lays both, the second section started so it ends where the first
        does).
  - [x] `forecast` from a section under `once` holds the same break the step lays (`after` included).

  **Mutants:** lay `faded` on every break of a fade song (the old rule); set `after` on the break after the song's
  last section; leave `after` out of `layOut`'s memo key; set `after` without `once`.

  **Verification:** `npx vitest run src/engine/songForm.test.ts src/engine/songForm.pinMemo.test.ts
  src/engine/sectionGroups.test.ts src/engine/AudioEngine.floor.test.ts` passes (the last two read a `faded` break).

  **Dependencies:** Task 3.

  **Files:** `src/types/song.ts`, `src/engine/songForm.ts`, `src/engine/songForm.test.ts`

  **Estimated scope:** S

  **Done (2026-12-21), on `feature/listening-board-probe`:** `LaidSection.after?: number`; `nextPlace` hands back
  `after` (the playing section's index) under `once` when that section is not the song's last; `stepSong` and
  `forecast` pass it to `layOut`, whose memo key ends in it; `layFresh` lays a gap with `after` and never `faded`, and
  lays `faded` as before when it is absent. Seven tests in a nested describe inside Task 3's, on world 12:68's song 3:
  a guard (songs 0 to 2 end in no fade, song 3 does, its chorus comes before its ending chorus, which is its last); under
  `once` the break after the chorus has `after` the chorus, no `faded`, and `songShareOn` `[1, 1]` on its first and
  last bars; under `once` the break after the ending chorus is `faded` with no `after`; without `once` (no pin, and a pin
  without it) that break is `faded` with no `after`; without `once` no section stepped to across song 3 has `after`; two
  breaks on the same bar after the chorus and section 0 each have their own `after`; the forecast's break equals the
  step's, `after` included. RED first (three failed; the guard and three controls passed before the change); mutants
  killed: `faded` on every break of a fade song, `after` on the break after the song's last section, `after` out of the
  memo key, `after` set without `once`. Verification 612 passed; `npm run build:types` clean; `npm run lint` 0 errors
  (the same 4 warnings). task-reviewer: APPROVE, one nit acted on (the guard said "first" but skipped song 0, the
  opener; it now checks songs 0 to 2); second pass APPROVE, no findings.

- [x] **Task 3b: `songForm.ts`, `hudLines.ts` — a break holds the chord the section it follows ended on**

  **Description:** One function in `src/engine/songForm.ts`, exported, gives the section a break holds the last chord
  of: the one its `after` names, else the song's last (today's rule). `chordAt` reads it for a measure in a break;
  `chordLine` (`src/components/debug/hudLines.ts`) reads it for the `chord held` line, so the two cannot drift, and its
  comment says a break under `once` holds the section it follows. A note sounded in the break (a robot still swimming
  home) then takes its letter from the chord the listen ended on (Melody Logic: a note takes its letter from the
  chord of the measure it sounds in).

  **Proof:** RED test — `src/engine/songForm.test.ts`: under `once`, `chordAt` on the first and last bar of the
  break after world `12:68` song 1's chorus is the chorus's last chord (`vi7` today; the test compares with
  `songOf(...).sections[chorusAt].chords`, not the name), and not the song's last section's last chord;
  `src/components/debug/hudLines.test.ts`: a break laid with `after` reads `chord held · <that section's type> in
  <its key> · <its last chord>`.

  **Acceptance criteria:**
  - [x] Under `once`, `chordAt` in a break gives the last chord of the section the break follows (spec §1.3).
  - [x] The HUD's `chord held` line in that break names that section and chord.
  - [x] With no `after`, both read the song's last section on its last chord; the existing break tests
        (`songForm.test.ts`'s "holds the last chord the song played through its gap", `hudLines.test.ts`'s "in a
        break, the chord held") pass unchanged.
  - [x] `chordAt` and `chordLine` read the rule from the one function, not each their own.

  **Mutants:** `chordAt` ignores `after`; `chordLine` ignores `after`; the section's first chord and not its last.

  **Verification:** `npx vitest run src/engine/songForm.test.ts src/components/debug/hudLines.test.ts
  src/engine/AudioEngine.test.ts` passes (`stepNotes` reads `chordAt`).

  **Dependencies:** Task 3a.

  **Files:** `src/engine/songForm.ts`, `src/engine/songForm.test.ts`, `src/components/debug/hudLines.ts`,
  `src/components/debug/hudLines.test.ts`

  **Estimated scope:** S

  **Done (2026-12-21), on `feature/listening-board-probe`:** `heldSection(sections, gap)` exported from `songForm.ts`:
  the section `gap.after` names, else the song's last; `chordAt` in a break and `chordLine`'s `chord held` both read
  it, and both comments say a break under `once` holds the section it follows. Three tests in a nested describe inside
  Task 3's, on world 12:68's song 1: a guard (the chorus's last chord is neither the song's last nor the chorus's
  first); under `once`, `chordAt` on the first and last bar of the break after the chorus is the chorus's last chord
  (`vi7`), compared with `songOf(...).sections[chorusAt].chords`; `heldSection` gives the section `after` names, and the
  song's last with no `after`. One HUD test: a break laid with `after` reads `chord held · <type> in <key> · <last
  chord>` on its first and last bars, for world 0:0 song 1's first drawn section that ends on neither the song's last
  chord nor its own first (the chorus the Proof named ends on the song's last chord there, so it would not tell them
  apart). RED first (three failed, the guard passed); mutants killed: `chordAt` ignores `after`, `chordLine` ignores
  `after`, the first chord and not the last (in each). Verification 1111 passed; `npm run build:types` clean; `npm run
  lint` 0 errors (the same 4 warnings). task-reviewer: APPROVE, one nit (the HUD test does not also check `chordAt`;
  not acted on, the songForm test covers it and both read `heldSection`).

**From the review of Tasks 1 to 3b (2026-12-21, `checkpoint-review`, fresh session): APPROVE, nothing required, three
considers, all taken on his word ("take care of the considers").** First: `heldSection` reads `sections[gap.after]`
with no fallback, so an `after` its song has no section at leaves `chordAt` (every step's chord, in `stepNotes`) and
the HUD's chord line reading `.chords` off nothing; the old rule (the song's last) could not fail. Before Task 2 the
pin was fixed for the session, so a laid break always matched its song; now a break laid under one pin can be read
under another whose song has fewer sections (a pinned progression or band changes the connectors laid between its
sections; the review said an `end:` or `double` part, which change none). Nothing reaches it yet (spec §1.6 stops the
running listen before it sets the pin), but the board is the first caller to change the pin under a world. Second:
Task 3b's test reads `chordAt` on a break already laid, not the walk `stepNotes` takes one measure ahead of the tick
(`chordAt` on the chorus at the break's first bar). Both are Task 3c. Third: `copyPin` copies only the top level and
`progressions`, so Task 8's `SongPin.candidate` (a whole `TuneStyle` record) would be shared between `setSongPin`'s
caller and the next read; Task 8 now copies it (its description, a criterion, a mutant, its Files). The review's two
nits (this file's Status line, and an overlap between Task 3's and Task 3a's forecast tests, harmless) were the Status
line, fixed, and nothing.

- [x] **Task 3c: `songForm.ts` — a break whose `after` its song does not have holds the song's last section**

  **Description:** `heldSection` (`src/engine/songForm.ts`) gives the song's last section when `after` names no
  section of the song (past its last, or below its first), as it does with no `after`, so `chordAt` and `chordLine`
  never read a chord off nothing. Task 3b's describe also reads `chordAt` walked into the break from the chorus, the
  way `stepNotes` reads it one measure ahead of the tick.

  **Proof:** RED test — `src/engine/songForm.test.ts`, in Task 3b's describe: `heldSection` of world `12:68` song 1
  with `after` its section count, and with `after` -1, is the song's last section; `chordAt` in a break laid by hand
  with `after` past the song's last gives the song's last chord and does not throw. Beside them, not RED (it passes
  before the change): `chordAt` on the chorus laid under `once`, at the first and last bar of the break after it, is
  the chorus's last chord.

  **Acceptance criteria:**
  - [x] `heldSection` with an `after` its song has no section at gives the song's last section (both ends).
  - [x] `chordAt` in such a break gives the song's last chord, and does not throw.
  - [x] Under `once`, `chordAt` on the chorus at the first and last bar of the break after it gives the chorus's last
        chord (the walk `stepNotes` takes).
  - [x] Task 3b's tests and the HUD's break tests pass unchanged.

  **Mutants:** drop the fallback; fall back to the song's first section and not its last; `stepSong` drops `after`
  (the walked assertion fails, with Task 3a's).

  **Verification:** `npx vitest run src/engine/songForm.test.ts src/components/debug/hudLines.test.ts` passes.

  **Dependencies:** Task 3b.

  **Files:** `src/engine/songForm.ts`, `src/engine/songForm.test.ts`

  **Estimated scope:** XS

  **Done (2026-12-21), on `feature/listening-board-probe`:** `heldSection` gives `sections[after]` when that is a
  section of the song, else the song's last (with no `after` too); its comment says why (a break laid under one pin,
  read under another). Three tests at the end of Task 3b's describe, on world 12:68's song 1: `chordAt` walked from the
  chorus laid under `once`, at the first and last bar of the break after it, is the chorus's last chord (not RED: it
  passed before the change, as the Proof says); `heldSection` with `after` the section count, the count plus 3 and -1
  is the song's last section (by identity); `chordAt` in a break laid by hand with `after` past the song's last, on its
  first and last bars, is the song's last chord. RED first (two failed: `heldSection` gave `undefined`, `chordAt` threw
  `Cannot read properties of undefined (reading 'chords')`); mutants killed: the fallback dropped (the RED itself),
  the fallback to the first section (both new tests), `stepSong` drops `after` (seven tests, the walk among them).
  `npx vitest run src/engine/songForm.test.ts src/components/debug/hudLines.test.ts src/engine/AudioEngine.test.ts`
  1114 passed; `npm run build:types` clean; `npm run lint` 0 errors (the same 4 warnings). task-reviewer: APPROVE, two
  nits: the checkboxes and this line (done here), and the opposite case, not this task's: a break laid when its song
  had N sections, read after a pin change gives the song more, has a section at its own index, so `chordAt` and the
  HUD read it as that section and not as a break. Nothing reaches it either (spec §1.6 stops the listen before the
  pin is set); it is for Task 5 to keep so (stop, set the pin, rebuild, before any reader runs), not code here.

### Checkpoint: the pin at runtime
- [x] `npm run build:types`, `npm run lint` clean; the focused tests of Tasks 2, 3, 3a, 3b and 3c pass.
- [x] A world on the dev server with no pin, and one under `?pin=song:1,section:3`, start and sing as before (a
      short look).

**Results (2026-12-21, at `55cb435d`, on his word "run the checkpoint's dev-server look"):** `npm run build:types`
clean; `npm run lint` 0 errors (the same 4 warnings); `npx vitest run src/utils/debugParams.test.ts
src/engine/songForm.test.ts src/engine/songForm.pinMemo.test.ts src/engine/sectionGroups.test.ts
src/engine/AudioEngine.floor.test.ts src/components/debug/hudLines.test.ts src/engine/AudioEngine.test.ts` 1374
passed. The look: a fresh Vite on :5202 and a headless Chrome over `scripts/perf/powered-world.mjs` (muted, `?debug`,
Power pressed), Kryndara (`?seed=kr1nd4ra&x=12&y=68`), the HUD's song, chord and sings lines read every 400 ms for 75
s, one world at a time. No pin: song 0's intro 1/7, the chorus intro at 42.4 s, Solar Tide sings the chorus from
52.9 s (the groundwork phase's Checkpoint C read 52.9 s too), out 7 then 12, 0 console errors. Under
`?pin=song:1,section:3`: song 1's verse 3/9 in G on its first bar, out 6 then 5, Azure Seeker sings the verse from the
first read, passes 1/3 to 3/3, 0 console errors. Both screenshots show the world drawn and the HUD live. Not a
listen (muted); the unpinned world's HUD read 57 underruns (1216 ms) over 78 s with 12 out in headless Chrome, the
pinned world's 0 with 5 out; not compared with a baseline.

---

### Phase 2: The probe (`probe`)

- [x] **Task 4: `board.html`, `src/board/main.tsx`, `boardAddress.ts` — the page and its world**

  **Description:** `board.html` at the repo root, a copy of `index.html` naming `/src/board/main.tsx`.
  `src/board/boardAddress.ts` exports `boardSearch(search)`: the query unchanged when it names a `seed`
  (`WORLD_LINK_PARAMS.seed`), else the query with Kryndara's parts (`seed=kr1nd4ra&x=12&y=68`) added and its other
  parts kept. `src/board/main.tsx` imports `../engine/audioContextSetup` first, writes `boardSearch`'s answer to the
  address with `history.replaceState` when it differs, and only then loads the board (a dynamic `import('./Board')`)
  so the stores read the address after it is written. `Board.tsx` is a placeholder heading in this task.

  **Proof:** RED test — `src/board/boardAddress.test.ts`: `boardSearch('')` holds Kryndara's three parts;
  `boardSearch('?seed=abc&x=1&y=2&theme=float')` is unchanged; `boardSearch('?debug')` keeps `debug` and adds the
  three. The page itself is a Look: `http://localhost:5173/trace-atlas/board.html` shows the heading and the address
  gains Kryndara's parts.

  **Acceptance criteria:**
  - [x] With no `seed`, the address names Kryndara before any store module loads (spec §1.2).
  - [x] With a `seed`, the address is left as it came.
  - [x] `audioContextSetup` is the first import of `src/board/main.tsx` (a Read).
  - [x] `vite.config.ts` is not touched.

  **Mutants:** add Kryndara's parts over a given `seed`; drop the query's other parts; add only `seed`.

  **Verification:** `npx vitest run src/board/boardAddress.test.ts` passes; the Look above, recorded in the commit.

  **Dependencies:** None.

  **Files:** `board.html`, `src/board/main.tsx`, `src/board/Board.tsx`, `src/board/boardAddress.ts`,
  `src/board/boardAddress.test.ts`

  **Estimated scope:** M (five small files)

  **Done (2026-12-21), on `feature/listening-board-probe`:** `board.html` beside `index.html` names
  `/src/board/main.tsx`; `main.tsx` imports `audioContextSetup` first, then React and `boardAddress`, writes
  `boardSearch`'s answer with `replaceState` when it differs, and only then loads `Board` by a dynamic import; `Board`
  is a placeholder heading. `boardSearch` gives the query unchanged when it has a `seed`; else its own parts as written
  (a `?pin=` stays readable, not percent-encoded) bar any `x` or `y`, then `seed=kr1nd4ra&x=12&y=68`. The `x` and `y`
  are dropped because `URLSearchParams.get` reads the first, so a lone `?x=5` would have opened Kryndara's seed at
  another place (the first review's nit, taken, RED first). What loads before the write, bundled alone with esbuild:
  `boardAddress` pulls 44 modules and `audioContextSetup` 18, no store, no `sessionShareUtils` and nothing under
  `systems/` among them; `debugParams` reads its params at load, and `boardSearch` keeps them all. Seven tests in
  `src/board/boardAddress.test.ts`, RED first (six failed: no `boardSearch`; then the coordinates test); mutants
  killed: Kryndara over a given seed (2 tests), the other parts dropped (2, then 3), only `seed` added (4, then 5).
  The Look, a fresh Vite on :5203 and headless Chrome: `board.html` with no query became
  `?seed=kr1nd4ra&x=12&y=68`, `?debug` became `?debug&seed=kr1nd4ra&x=12&y=68`, `?pin=song:1,section:3` became
  `?pin=song:1,section:3&seed=kr1nd4ra&x=12&y=68`, `?seed=abc&x=1&y=2&theme=float` stayed; the heading on each, 0
  console errors. `npm run build:types` clean; `npm run lint` 0 errors (the same 4 warnings); the new files formatted
  by Prettier. task-reviewer: APPROVE twice. The first pass's nits: the coordinates (fixed, above), Prettier (done),
  the heading's literal (a placeholder; `boardWords.ts` is Task 18) and these ticks. The second's: the wording of the
  coordinates (this line); `?seed=` empty counts as a seed and opens a random world (left: spec §1.2 says "no
  `seed`", and an empty one is the address's own); and `src/main.tsx` calls `startAudioBudget()` before power-on, which
  `src/board/main.tsx` and Tasks 5 to 7 do not, so a board listen would play without the Audio Load Budget's caps.
  That one is for Crawford before Task 5, not code here; he ruled it into Task 5 (its note on the Audio Load Budget).

- [x] **Task 5: `boardWorld.ts`, `worldTransition.ts` — build the world, play a place**

  **Description:** `tearDownPausedWorld` in `src/systems/worldTransition.ts` gains `export` and nothing else.
  `src/board/boardWorld.ts` exports `buildBoardWorld()` (calls `startAudioBudget()` and then
  `bootWorld(getActiveLocaleId())`, once) and `playAt(pin)`: the teardown; `setSongPin(pin)`; every robot and company of the active locale removed
  (`removeRobot`, `removeCompany`); `initializeLocale(localeId, { startSystems: false })`;
  `await powerController.start()`; `startLocaleSystems(localeId)`. It returns the section laid
  (`Locale.song.section`) so a caller knows its bars. The engine is mocked in the test as
  `src/systems/powerController.world.test.ts` mocks it.

  **The Audio Load Budget (his ruling, 2026-12-21, from Task 4's review: "yes, add startAudioBudget to Task 5").**
  `src/main.tsx` calls `startAudioBudget()` before the first power-on, so the app plays under the budget's caps
  (sounding robots, polyphony, LFOs); a board listen must too, or it is not the section as shipped. It is called in
  `buildBoardWorld`, not in `src/board/main.tsx`: `audioBudgetSystem.ts` imports the locale, audio and attenuation
  stores, so a static import there would load them before the address is written (Task 4). `buildBoardWorld` runs
  after the write, by `Board`'s dynamic import, and before any `playAt` powers the world on. `startAudioBudget`
  returns early when already started, so StrictMode's double mount is harmless.

  **Proof:** RED test — `src/board/boardWorld.test.ts`: after `playAt({ progressions: {}, song: '1', section: '3',
  once: true })` on a built world, the locale has `MAX_ROBOTS` robots, `Locale.song` is song 1's third section laid
  on the locale's `createdAtMeasure`, the robots `outOn` gives for that bar are `Active` and the rest `Docked`, and
  the mocked `AudioEngine.start` and `killAll` were each called; and `buildBoardWorld` called `startAudioBudget`
  (mocked or spied) before `bootWorld`.

  **Acceptance criteria:**
  - [x] `buildBoardWorld` starts the Audio Load Budget before it boots the world, as `src/main.tsx` does before the
        first power-on.
  - [x] `playAt` opens the pinned section with its band out on its first bar, through `initializeLocale` (spec §1.6,
        steps 1 to 4).
  - [x] A second `playAt` with another section leaves `MAX_ROBOTS` robots (none doubled) and the new section laid.
  - [x] `playAt` calls neither `powerController.coldStart` nor `powerOnSequence`, and the app's heard-a-world flag
        is not written (the fake storage in the test stays without it).
  - [x] `worldTransition.test.ts` passes unchanged.

  **Mutants:** skip removing the robots (the roster is not rebuilt, the old section stands); set the pin after
  `initializeLocale`; skip the teardown on a second play; drop the `startAudioBudget` call.

  **Verification:** `npx vitest run src/board/boardWorld.test.ts src/systems/worldTransition.test.ts` passes.

  **Dependencies:** Tasks 2, 3, 4.

  **Files:** `src/board/boardWorld.ts`, `src/board/boardWorld.test.ts`, `src/systems/worldTransition.ts`

  **Estimated scope:** M

  **Done (2026-12-21), on `feature/listening-board-probe`:** `tearDownPausedWorld` gains `export` and nothing else.
  `src/board/boardWorld.ts`: `buildBoardWorld()` runs once a page load (a module flag; StrictMode's second mount does
  nothing): `startAudioBudget()`, then `bootWorld(getActiveLocaleId())`. `playAt(pin)` tears down, sets the pin,
  removes the active locale's robots (before the build: the new roster reuses their ids, so a removal after would
  release the new voices) and companies, runs `initializeLocale(localeId, { startSystems: false })`, awaits
  `powerController.start()`, runs `startLocaleSystems(localeId)` and returns `Locale.song.section`. Four tests in
  `src/board/boardWorld.test.ts`, RED first (no module), with the engine, the BeatClock and the share link mocked as
  `powerController.world.test.ts` does, and the budget mocked to record the robots the locale held when it started
  (`[0]`: before the boot). Mutants killed: robots not removed (2 tests), the pin set after `initializeLocale` (2),
  no teardown on a second play (1), no `startAudioBudget` (1). `npx vitest run src/board/boardWorld.test.ts
  src/systems/worldTransition.test.ts` 121 passed; `npm run build:types` clean (the test's first import of
  `types/robot` failed the casing check and became `types/Robot`); `npm run lint` 0 errors (the same 4 warnings).
  task-reviewer: APPROVE twice. The first pass's nits: the test's teardown comment said more than it checked (narrowed:
  only the `killAll` is seen, since `startLocaleSystems` stops each system again); and `playAt` has no guard against a
  second call while the first awaits `start()`. That one is left for Task 6's `stopListen` and Task 7's button: a
  double press would run the second teardown inside the first's start. The second's: the fixture's `createdAtMeasure`
  is 0, so the start check cannot tell it from measure 0 (left: §1.6 says measure 0, and `killAll` rewinds the
  transport to 0); a world opened on a tweaked link (`s=`) has its tweaks wiped by the first `playAt`'s rebuild, as
  §1.6 step 3 asks (for the probe and Task 7 to note); and each removal runs the budget's reconcile, a small cost.

- [x] **Task 6: `boardWorld.ts` — the end of a listen**

  **Description:** `playAt` subscribes to the measure (`subscribeToMeasure`, `src/engine/beatClock.ts`). On the
  first measure at or past the laid section's `start + bars` it arranges one pause, `BOARD_TAIL_SECONDS` (4) later:
  `AudioEngine.pause()`. The wait is the engine's transport `scheduleOnce` if `AudioEngine` exposes one the board
  can use; if it does not, a plain timeout, since the music has ended and this is not musical timing (spec §3). The
  commit says which. `stopListen()` cancels a pending pause, unsubscribes and runs the teardown; `playAt` calls it
  first. `playAt` takes an `onEnd` callback, called when the pause runs.

  **Proof:** RED test — `src/board/boardWorld.test.ts`: with the measure driven by hand, no pause is asked for
  inside the section; one is asked for after the bar past its last, `BOARD_TAIL_SECONDS` on; `onEnd` runs once; a
  `stopListen()` before the tail is up means no pause and no `onEnd`.

  **Acceptance criteria:**
  - [x] The context is paused once, `BOARD_TAIL_SECONDS` after the section's last bar line (spec §1.6, ruling 7).
  - [x] `BOARD_TAIL_SECONDS` is under `GAP_SECONDS` (the test compares the two constants).
  - [x] A new `playAt` during the tail cancels the old pause.
  - [x] No note is scheduled by the board; it calls only `pause`.

  **Mutants:** pause on the section's last bar and not after it; leave the pending pause standing on
  `stopListen`; call `onEnd` at the bar line.

  **Verification:** `npx vitest run src/board/boardWorld.test.ts` passes.

  **Dependencies:** Task 5.

  **Files:** `src/board/boardWorld.ts`, `src/board/boardWorld.test.ts`

  **Estimated scope:** S

  **Done (2026-12-21), on `feature/listening-board-probe`:** `BOARD_TAIL_SECONDS = 4` in `src/board/boardWorld.ts`.
  `playAt(pin, onEnd?)` calls `stopListen()` first and, once the systems are started, watches the measure
  (`watchForEnd`): on the first measure at or past the laid section's `start + bars` it unsubscribes and arranges one
  `AudioEngine.pause()` `BOARD_TAIL_SECONDS` on, then `onEnd`. **The wait is a plain timeout:** `AudioEngine`
  exposes no transport `scheduleOnce` (its own voice release avoids one, `AudioEngine.ts` `scheduleVoiceRelease`),
  and the music has ended (spec §3). `stopListen()` drops the watch (its subscription and any pending pause) and
  runs the teardown. Five tests, RED first (no `stopListen`): the tail under `GAP_SECONDS`; one pause and one `onEnd`
  at the tail and not a millisecond before, none inside the section, none more on later measures, no `scheduleNote`
  and no further `killAll`; a skipped bar line still ends the listen; `stopListen` inside the tail; a new `playAt`
  inside the tail. Two more from the review (below). The measure is driven by hand through the mocked
  `subscribeToMeasure`, a listener reached only while subscribed. Mutants killed: pause on the last bar (1 test), the
  pause left standing on `stopListen` (2), `onEnd` at the bar line (3). `npx vitest run src/board/boardWorld.test.ts`
  11 passed; `npm run build:types` clean; `npm run lint` 0 errors (the same 4 warnings). task-reviewer: APPROVE twice.
  The first pass's two nits, both acted on: the unsubscribe checks passed by coincidence (the end tick had already
  unsubscribed; the `stopListen`-inside-the-section test added, and `stopListen` without its unsubscribe fails it); and
  two `playAt` calls overlapping in `powerController.start()` left the first's watch standing, to pause the second
  listen and call the first's `onEnd` (RED test first; `watchForEnd` now drops a standing watch; Task 5's open double
  press is closed for the watch, while the overlapping teardown and build stay Task 7's button's). The second's nits:
  the BeatClock tells a measure a lookahead before it is heard, so the pause lands that lead short of 4 s after the
  heard bar line, still inside the break (a comment says so); the `scheduleNote` check sees only the board's own
  calls, since the transport is mocked. For Task 7: after the pause the world state still reads running and the work
  loop runs on over the paused context until the next `playAt`; and a world with no `Locale.song.section` sets no
  watch, so `onEnd` never comes.

- [x] **Task 7: `Board.tsx` — the probe's button and report**

  **Description:** The placeholder `Board.tsx` calls `buildBoardWorld()` on mount and shows two number boxes (song,
  default 1; section, default the song's first chorus, counted from 1 as `?debug` counts) and one Play button that
  calls `playAt` with `once` and no candidate. On each measure of a listen it logs one console line: the measure,
  each robot's `docking` and `activity`, and whether `isDockMuted` holds for it. On the listen's end it logs the
  seconds from the press to `playAt`'s return. This report is what rulings 6 and 8 are answered from; Task 20
  replaces the buttons and keeps the report behind `?debug`.

  **Proof:** Look — on `board.html`, press Play: Kryndara's song 1 chorus plays once with its band out from the first
  bar and stops in silence; the console holds a line a measure and the wait. Claude does the look in a browser if
  it can, and says so if it cannot. No test: the task's behaviour is `playAt`'s, tested in Tasks 5 and 6.

  **Acceptance criteria:**
  - [x] One press plays the section through all its passes and nothing after it (spec §1.6).
  - [x] The console's lines name who was out and who was silenced on every measure, and the wait in seconds.
  - [x] No `Tablet`, `OceanScene` or console is rendered (spec §1.2).

  **Mutants:** None (no test).

  **Verification:** The Look above, with the console's lines pasted into the commit message or the task's Done
  note.

  **Dependencies:** Tasks 5, 6.

  **Files:** `src/board/Board.tsx`; and, from the look, `src/board/boardWorld.ts`, `src/board/boardWorld.test.ts`
  (the end watch's fix, in the Done line)

  **Estimated scope:** S

  **Done (2026-12-22), on `feature/listening-board-probe`:** `Board.tsx` calls `buildBoardWorld()` on mount and shows
  two number boxes, song (1) and section (the song's first chorus from `songOf` under the theme's bands, counted from
  1; 1 for a song with none), and Play, which calls `playAt` with `once` and no candidate and is disabled while the
  listen is built (Task 5's open double press closed; a `finally` frees it if the start rejects). The report
  subscribes to the measure after `playAt` returns (its teardown's `killAll` empties the BeatClock's listeners), so
  each line reads the robots after that measure's lifecycle step: `[board] measure N · 1 docking/activity[ muted] ·
  …`, a robot by its roster number, `muted` where `isDockMuted` holds; at the end, the seconds from press to
  `playAt`'s return. **Found by the look, fixed:** the end watch unsubscribed inside the BeatClock's dispatch, a
  `forEach` over the live list, so the listener after it (the report) missed the break's first measure; the watch
  now ignores the measures after its end (`ended`) and unsubscribes with the fired pause. One test in
  `boardWorld.test.ts`, RED first (`[17, 19]` for `[17, 18, 19]`), dispatching as the BeatClock does; mutants killed:
  no `ended` guard (2 pauses), no unsubscribe with the pause (the watch left subscribed). Only the board's watch
  unsubscribes mid-dispatch today (the lifecycle never does), so `beatClock.ts` is untouched. **The look**, a fresh
  Vite on :5207 and headless Chrome (muted, so no ear): `board.html` became `?seed=kr1nd4ra&x=12&y=68`, the page is
  a heading, two boxes (1, 5) and the button, no svg and no scene; one press laid song 1 section 5, measures 0 to 19,
  a line for each of measures 0 to 21, then `listen over` 4 s after measure 20's line; a second press after the
  pause played the same lines again; 0 errors. The lines, in short: measures 0 to 9 robots 1 to 7 and 9 to 12
  `active/exiting`, robot 8 `docked/charging muted`; 10 to 19 the eleven `recalled/exiting`; 20 the eleven
  `docked/exiting`; 21 robots 3, 8 and 10 `undocking` (the next song's entrance) — wait 0.35 s, 0.22 s and 0.37 s on
  three presses. **For ruling 6:** no robot's spell ended inside this section (all eleven out to its last bar), but
  the eleven sent home reached `docked` with `activity` still `exiting`, never `charging`, so with no scene the dock
  never silences them and they may sound on into the break until the pause. `npx vitest run src/board` 19 passed;
  `npm run build:types` clean; `npm run lint` 0 errors (the same 4 warnings). task-reviewer: APPROVE twice. The
  first pass's nits taken: the world key now `melodyWorldKey` (it was a copy), the `finally`, and this line names the
  out-of-scope fix. Left: spec §4's "only `boardWorld.ts` touches the stores and the engine" (`Board` reads the store,
  `songOf` and the measure for the report; the plan scoped this task to `Board.tsx`, and Task 20 rebuilds it), and the
  section picked by number, not type (Task 20's, as the task asks).

**From the review of Tasks 4 to 7 (2026-12-22, a fresh session, APPROVE; its five considers taken on his word, "take
care of the considers").** Tasks 7a to 7d are before Gate 1: 7a and 7c change what a listen plays and how it ends,
and 7d changes the report Gate 1 is answered from.

- [x] **Task 7a: `boardAddress.ts` — the board drops a link's `s=`**

  **Description:** `boardSearch` drops every `s` part (`WORLD_LINK_PARAMS.blob`) from the query, with a `seed` or
  without, and keeps the others as written. Without it `bootWorld` applies the link's payload once: the robots'
  tweaks go with the first `playAt`'s rebuild, but its global half (the tempo, the pedals, the swells, humanize, the
  LFO bank and its links, in `audioStore`) stays, so a board opened on an app's share link plays the untweaked robots
  at the link's tempo and through its pedals, neither world. A query with a `seed` and no `s` is still unchanged.

  **Proof:** RED test — `src/board/boardAddress.test.ts`: `boardSearch('?seed=abc&x=1&y=2&s=1.xyz')` is
  `?seed=abc&x=1&y=2`; `boardSearch('?s=1.xyz&debug')` is `?debug` and Kryndara's three; the existing tests pass
  unchanged.

  **Acceptance criteria:**
  - [x] No `s` part survives `boardSearch`, with a `seed` or without.
  - [x] A query with a `seed` and no `s` is left as it came.

  **Mutants:** keep `s` when a `seed` is present; drop only the first `s`.

  **Verification:** `npx vitest run src/board/boardAddress.test.ts` passes.

  **Dependencies:** Task 4. **Files:** `src/board/boardAddress.ts`, `src/board/boardAddress.test.ts`. **Scope:** XS

  **Done (2026-12-22), on `feature/listening-board-probe`:** `boardSearch` filters every part named `s` out of the
  query's parts first; with a `seed` it gives the query as it came when no `s` went, else the parts left, joined; with
  none, as before. Two tests, RED first (both failed: the `s` kept); the second case of the first holds two `s` parts.
  Mutants killed: `s` kept beside a `seed` (1 test), only the first `s` dropped (1). `npx vitest run
  src/board/boardAddress.test.ts` 9 passed; `npm run build:types` clean; `npm run lint` 0 errors (the same 4
  warnings). The address on the page is Task 7d's Look. task-reviewer: APPROVE, three nits. Taken: spec §1.2 now
  says the board takes `s=` off the address; a test for an `s` with no value and one named `%73` (not RED, it passed;
  it kills a raw `startsWith('s=')` filter, tried). Left: `boardAddress.test.ts`'s `@vitest-environment node` line is
  overridden by the project config (Task 4's, not this task's).

- [x] **Task 7b: `boardWorld.ts` — one listen is built at a time**

  **Description:** `playAt` runs its calls one after another: a call made while another is still building waits for
  it, then runs (a module-level chain; a rejected build does not stop the next). Each call still resolves to its own
  laid section. Today the rule lives only in `Board`'s disabled button: two overlapping calls run a second `killAll`
  inside the first's `AudioEngine.start()`, which clears `initialized`, so both run a full start (`initBeatClock` and
  `startMelodyPlayback` twice). Task 20's Replay, Previous, Next and eight Play buttons would each have to keep the
  rule; in `playAt` they cannot lose it. The button stays disabled while a listen builds, as feedback.

  **Proof:** RED test — `src/board/boardWorld.test.ts`, with `AudioEngine.start` held on a promise the test resolves:
  a second `playAt` made while the first awaits the start calls neither `killAll` nor `start` until the first's start
  resolves; after both, `start` ran twice and `killAll` twice, the second's section is laid, and only its `onEnd`
  runs. A first build that rejects still lets the second run. Task 6's overlap test keeps its expectations.

  **Acceptance criteria:**
  - [x] No teardown or start runs while another call's build is under way.
  - [x] A rejected build leaves the next call free to run, and rejects its own caller.

  **Mutants:** drop the chain (the second's `killAll` lands inside the first's start); chain on the raw promise, so a
  rejection stops every later call.

  **Verification:** `npx vitest run src/board/boardWorld.test.ts` passes.

  **Dependencies:** Task 6. **Files:** `src/board/boardWorld.ts`, `src/board/boardWorld.test.ts`. **Scope:** S

  **Done (2026-12-22), on `feature/listening-board-probe`:** `playAt` is no longer `async`: it hands its build
  (`buildListen`, Task 5's and 6's body unchanged) to the chain. With no build under way it starts at once, so the
  first press's `Tone.start()` is still called inside the click (a browser wakes the context only from a gesture);
  otherwise it runs once the last build settles. `building` holds the last build settled either way, and is cleared
  when that one settles with none after it. Two tests in Task 6's describe: the held start (RED first: `killAll` ran 2
  times inside the first start, not 1), and a rejected start, which passed before the change (each call ran alone)
  and is there for the second mutant. Task 6's overlap test passes unchanged. Mutants killed: no chain (1 test),
  chaining on the raw promise (the rejection test; the overlap test after it failed too, a spill-over of the
  rejection's unhandled errors in the run, not its own assertions). `npx vitest run src/board` 23 passed; `npm run
  build:types` clean; `npm run lint` 0 errors (the same 4 warnings). task-reviewer: APPROVE, two nits, both taken
  after Task 7c's commit: two lines no test pinned, now each with a test that passed and kills its mutant, tried. A
  lone `playAt` calls `killAll` and `start` before any await (kills `(before ?? Promise.resolve()).then(...)`, which
  would move the first press's `Tone.start()` out of the click); a third call made while the second builds, the first
  done and settled, waits for the second (kills clearing `building` whenever any build settles; it first survived,
  since `await` resumed before the first build's clean-up ran, and the test now waits a macrotask). And this line's
  wording on the overlap test.

- [x] **Task 7c: `boardWorld.ts` — the end of a listen is the app's pause**

  **Description:** the tail's end calls `powerController.pause()`, not `AudioEngine.pause()`. It is the app's power
  as a pause: the work loop's clock, the world's timelines and the context freeze together and the world state reads
  `paused`, so the next `playAt`'s `tearDownPausedWorld` replaces a paused world, the case it was written for. Today
  the world reads `running` over a suspended context and the work loop's clock runs on until the next press (Task 6's
  note for Task 7, not acted on). The power flag `pause()` clears is already off on the board.

  **Proof:** RED test — `src/board/boardWorld.test.ts`, in Task 6's describe: after the tail the world state is
  `paused` and `AudioEngine.pause` ran once; the next `playAt` leaves it `running`; the power flag stays off and the
  heard-a-world flag unwritten.

  **Acceptance criteria:**
  - [x] After a listen's tail the world state is `paused`, the context paused once.
  - [x] A `playAt` after it starts a running world from the top.

  **Mutants:** back to `AudioEngine.pause()` (the state stays `running`).

  **Verification:** `npx vitest run src/board/boardWorld.test.ts` passes.

  **Dependencies:** Task 6. **Files:** `src/board/boardWorld.ts`, `src/board/boardWorld.test.ts`. **Scope:** XS

  **Done (2026-12-22), on `feature/listening-board-probe`:** the pause timeout calls `powerController.pause()`, and
  `boardWorld.ts` no longer imports `AudioEngine`; `playAt`'s comment says what the pause freezes and why. Its other
  nit from the review of Tasks 4 to 7 taken here: `watchForEnd`'s comment now says the watch stays subscribed until
  the pause runs or `dropWatch`, not until `dropWatch` alone. One test in Task 6's describe, RED first (`running` for
  `paused`): after the tail the world is `paused`, `AudioEngine.pause` ran once, the power flag is off and the
  heard-a-world flag unwritten; a `playAt` after it leaves the world `running`, the flags as they were. The mutant is
  the RED itself (`AudioEngine.pause()` back). Task 6's tests pass unchanged (`AudioEngine.pause` is still called once
  through `powerController.pause()`). `npx vitest run src/board` 25 passed; `npm run build:types` clean; `npm run
  lint` 0 errors (the same 4 warnings). task-reviewer: APPROVE, four nits, three taken in Task 7d's commit: a test
  that a `'world'` timeline the pause froze plays again after the next `playAt` (a stand-in timeline, since gsap is
  mocked in the suite; it kills `tearDownPausedWorld` without its `resumeWorldTimelines`, tried); `playAt`'s comment
  no longer calls the pause the board's only call into the audio (the start and the teardown are too); spec §1.6 says
  the pause is the app's. Left: the power-flag checks only catch a flag turned on (it starts off, as on the page).

- [x] **Task 7d: `boardWorld.ts`, `Board.tsx` — the report moves into the world, and names the budget's silence**

  **Description:** spec §4 has only `boardWorld.ts` touch the stores and the engine; Task 7's `Board` reads the
  locale store, `songOf` and the measure. `playAt(pin, onEnd, report)` takes a third, optional argument: a function
  handed one line a measure of the listen, from the measure the section opens on to the pause, read after that
  measure's lifecycle step; its subscription goes with the watch's (`stopListen`, a new `playAt`, the pause). The line
  names each robot by its roster number with its `docking/activity`, `muted` where the dock's silence holds
  (`isDockMuted`) and `standing by` where the Audio Load Budget leaves it out of its sounding set
  (`isRobotSounding` on `audioStore`'s `soundingRobotIds`), since spec §5.2 asks who was silenced and the budget
  silences too. `firstSectionOf(song, type)` gives the number, counted from 1, of the song's first section of the
  type under the theme's bands, or `undefined` when the song plays none. `Board` keeps its boxes, its button and the
  press-to-return wait, and imports only React and `boardWorld.ts`; it falls back to section 1 as Task 7 does. The
  wait's line says what it measures: from the press to the listen's start (the first note is a lookahead later).

  **Proof:** RED test — `src/board/boardWorld.test.ts`: with a report, a listen's measures each hand it one line
  naming all `MAX_ROBOTS` robots, a robot the dock silences `muted`, one out of a non-empty sounding set
  `standing by`; no line after the pause or after `stopListen`; without a report nothing more subscribes.
  `firstSectionOf(1, 'chorus')` is one past the index of song 1's first chorus under the theme's bands. `Board` is a
  Look: the lines as Task 7's, with the new mark where it holds.

  **Acceptance criteria:**
  - [x] `Board.tsx` imports no store, no engine module and no song function.
  - [x] The report's lines name who the dock and who the budget silenced, on every measure of the listen.
  - [x] The report stops with the listen.

  **Mutants:** report every robot as sounding; leave the report subscribed after the pause; subscribe it before the
  lifecycle's step.

  **Verification:** `npx vitest run src/board` passes; the Look in a headless Chrome, as Task 7's.

  **Dependencies:** Tasks 7, 7b. **Files:** `src/board/boardWorld.ts`, `src/board/boardWorld.test.ts`,
  `src/board/Board.tsx`. **Scope:** S

  **Done (2026-12-22), on `feature/listening-board-probe`:** `boardWorld.ts` gains `firstSectionOf` and `reportLine`
  (not exported), and `playAt`'s third argument, which `watchForEnd` subscribes after the watch so one unsubscribe
  drops both (`stopListen`, a new `playAt`, the pause). `Board.tsx` imports React and `boardWorld.ts` only: it logs
  each line with `[board]` before it, and its wait line now reads "the wait from press to the listen's start" (the
  review's nit: it measures `playAt`'s return, and the first note is a lookahead later). Six tests, RED first (all six:
  no `firstSectionOf`, no line): one line a measure naming all twelve, the dock's `muted` and the budget's
  `standing by` (the first draft also asserted the other ten unmarked; robot 5 starts in the dock, so the test now
  reads each robot's own state); nobody `standing by` under an empty sounding set; the report subscribed after the
  lifecycle's tick; no line after the pause or after `stopListen`; one more subscription with a report than without;
  `firstSectionOf` over songs 0 to 5 and the three types (some type absent, so `undefined` is reached). Mutants
  killed: every robot sounding (1 test), the report left subscribed (1), the report subscribed before
  `startLocaleSystems` (4). **The Look**, a fresh Vite on :5208 and headless Chrome (muted, no ear), opened on
  `?seed=kr1nd4ra&x=12&y=68&s=1.abc&debug`: the address became `?seed=kr1nd4ra&x=12&y=68&debug` (Task 7a); a heading,
  song 1, section 5, Play, no svg; one press laid song 1 section 5, measures 0 to 19, a line for each of measures 0 to
  21, the same states as Task 7's, then `listen over` 4.1 s after measure 20's line and no line after it; a second
  press played again from measure 0; wait 0.35 s; 0 errors. New in the lines: robot 8 (`docked/charging`) is `muted
  standing by`; the eleven out are all in the budget's sounding set, every measure. `npx vitest run src/board` 34
  passed; `npm run build:types` clean; `npm run lint` 0 errors (the same 4 warnings). task-reviewer: APPROVE, four
  nits, three taken after this commit. A robot the dock silences read `muted standing by`, since the budget never
  counts it (`audioBudgetSystem.ts`'s eligibility), which a Gate 1 reader could take for the budget's silence: the
  line now marks `muted`, or else `standing by` (RED first: the test's docked robot, now out of the set as the budget
  writes it, read `muted standing by`), so robot 8 reads `muted` alone. The suite's `soundingRobotIds` is reset in
  `beforeEach`, and the stand-in timeline is killed in `afterEach`, not at the test's end. Left: the order test asks
  for the report as the last listener, which is stricter than "after the lifecycle's tick" but true.

**From ruling 6 (2026-12-22, Crawford; spec §7.1, Q6).** Task 7's lines show the eleven sent home reach `docked`
with `activity` still `exiting`: with no scene the work loop never brings a robot to its port, so the station fade
system (`stationFadeSystem.ts`), which waits for `'entering'`, never fades one, and they play on into the break until
the pause. Crawford: going home "shouldn't influence music at all, companies should play as they need to", and the
station is to go ([robots-out-of-sight](../ideas/robots-out-of-sight.md)). Ruled: the board fades each robot sent home
itself, on the song form's bar line, as the app fades an on-time robot waiting at its port. No scene is mounted, and
the dock's own silence (`isDockMuted`) is left as it is.

- [x] **Task 7e: `boardWorld.ts` — the board fades a robot sent home on its bar line**

  **Description:** a listen runs a `'16n'` tick of its own (`scheduleRepeat`), started with its watch and cancelled
  with it (`stopListen`, a new `playAt`, the pause). On each tick, every robot of the active locale that is
  `Recalled`, has a hold (`dockingHoldUntilMeasure`), is inside its hold's last bar or later (`measure ≥ hold − 1`,
  from `positionAt(time)`), and has no station fade recorded (`AudioEngine.hasStationFade`) gets
  `AudioEngine.scheduleStationFade(robot.id, time, left × tick)`: from the tick to the bar line, `left` the sixteenths
  left in the bar counting this one, `tick` from `getTickSeconds`. It is the station fade system's door for a robot
  waiting at its port on time, without the wait for `'entering'` and without the entry arc (Task 7f shortens the
  fade to the bar's last sixteenth; "the whole bar" below is Task 7e as built): the robot is silent on
  the bar line after its exit, which the song form sets, and its body's trip plays no part. A recall lands on a
  measure tick, so the board's first look at a robot in its last bar is that bar's first sixteenth, and the fade
  spans the whole bar, as the app's does for a robot already waiting; `STATION_FADE_MIN_STEPS`'s hold is not needed.
  The fade stays until the robot's next `Active` landing cancels it, as in the app. The station fade system keeps
  running beside the tick; the recorded-fade guard means a robot that does reach `'entering'` is faded once. No solo is
  read: the board sets no `audioMode`. The report marks `faded` where a station fade is recorded and the dock does not
  mute the robot, before the budget's `standing by`, so the lines show who the fade silenced.

  **Proof:** RED test — `src/board/boardWorld.test.ts`, the beatClock mock's `scheduleRepeat` handing the test its
  callback and `positionAt` and `getTickSeconds` given values: a robot `Recalled` with hold 20 gets no fade on a tick
  in measure 18, one on the first tick of measure 19, from the tick's time over sixteen ticks' seconds, and none on the
  next tick (its fade recorded); an `Active` robot and a `Docked` one get none; the repeat is cancelled after the
  pause and after `stopListen`; the report's line marks the faded robot `faded`. The tests of Tasks 5 to 7d keep their
  expectations.

  **Acceptance criteria:**
  - [x] A robot sent home is faded to silence on the bar line after its exit, with no scene and whatever its
        `activity`.
  - [x] One fade a robot: none before its hold's last bar, none a second time.
  - [x] The tick goes with the listen.
  - [x] The report names a faded robot.

  **Mutants:** fade on the hold's measure (a bar late, the robot heard into the break); no recorded-fade guard (the
  ramp restarted every tick); the tick left running after the pause; wait for `activity === 'entering'`, as the app's
  system does (nobody faded on the board).

  **Verification:** `npx vitest run src/board` passes; the Look in headless Chrome, as Task 7d's: the eleven read
  `faded` from measure 19 on. Whether they are heard to stop on the bar line is Gate 1's ear.

  **Dependencies:** Task 7d. **Files:** `src/board/boardWorld.ts`, `src/board/boardWorld.test.ts`. **Scope:** S

  **Done (2026-12-22), on `feature/listening-board-probe`:** `boardWorld.ts` gains `fadeHome` (not exported), the
  listen's `'16n'` repeat, asked for in `watchForEnd` after `startLocaleSystems` and cancelled by the watch's one
  unsubscribe (the pause, `stopListen`, a new `playAt`); it imports `AudioEngine` again, for the fade and its record.
  `reportLine` marks `muted`, or else `faded`, or else `standing by`: the first silence that holds. The suite's
  beatClock mock now gives each repeat its own id and hands the test its callback, with `positionAt` and
  `getTickSeconds` read from values a test sets; two tests stub the engine's fade record (`killAll` is mocked, so the
  real one would outlive a test). Three tests, RED first (all three: no tick, no mark): a robot `Recalled` with hold 20
  and `exiting` gets nothing in measure 18, one fade on measure 19's first tick over sixteen ticks' seconds, none after;
  one past its hold's last bar by the first look (`transit`, step 13) is faded over the four ticks left; an `Active` and
  a `Docked` robot with the same hold get none; the repeat is cancelled by the pause, by the next `playAt` and by
  `stopListen`; the report reads `faded` for the faded robot out of a non-empty sounding set and `muted` for a docked
  one with a fade recorded. Mutants killed: the hold's measure (2 tests), no recorded-fade guard (1), the tick left
  running after the pause (1), the wait for `'entering'` (2). The tests of Tasks 5 to 7d unchanged. **The Look**, a
  fresh Vite on :5208 and headless Chrome (muted, no ear), on `?seed=kr1nd4ra&x=12&y=68&s=1.abc&debug`: song 1 section
  5, measures 0 to 19; the eleven read `recalled/exiting` from measure 17 and `faded` from measure 19 on, landing
  `docked/exiting faded` at 20; robot 8 `docked/charging muted` throughout; `listen over` after measure 21's line; a
  second press played again from measure 0; wait 0.34 s; 0 errors. `npx vitest run src/board` 37 passed; `npm run
  build:types` clean; `npm run lint` 0 errors (the same 4 warnings). task-reviewer: APPROVE twice. First review's two
  nits taken: the comment no longer promises the bar's first sixteenth (where the BeatClock's own tick runs after the
  board's on the shared time, the first look is the second, and the fade runs fifteen ticks to the same bar line; the
  Look's measure 19 line already read `faded`, so the board's ran first there), which the Description above still
  states as the whole bar; the report's `dispatch` is shared, not written out again. Second review's nit taken: the
  comment says a robot faded here first is skipped by the station fade system, whose entry arc then never runs, which
  would leave a scene's robot at its port, silent; nothing here, as the board mounts no scene.

**From the review of Tasks 4 to 7e (2026-12-22, a fresh session, APPROVE; its three considers and three nits taken on
his word, "take care of the considers and nits").** Consider 1 came to him as a question: Task 7e's fade runs over the
whole last bar, so under `once` the whole band, the singer included, is heard fading through the last bar of the
section judged, where the app plays it at full volume into the next section. **Ruled (Crawford, 2026-12-22): short, at
the bar line** — the bar at full volume, the fade on its last sixteenth, silent on the bar line. Tasks 7f to 7i are
before Gate 1: 7f changes what Gate 1 hears.

- [x] **Task 7f: `boardWorld.ts` — the fade home is short, at the bar line**

  **Description:** `fadeHome` fades a robot sent home (`Recalled`, with a hold) on its hold's last sixteenth (step 16
  of measure `hold − 1`), over one tick to the bar line; a robot it first sees past that (measure ≥ `hold`, still
  `Recalled`) it fades at once, over one tick. The section's last bar plays at full volume, as in the app; only what
  would ring past the bar line is cut. The second case is a guard: a recall lands on a measure tick and its hold is a
  bar on at the least, so the board's tick sees the last sixteenth first; the test's late robot is that guard's state,
  and says so (the review's nit: Task 7e's late robot, `Recalled` on step 13 of its hold's measure, is a state the
  lifecycle never makes). The report reads `faded` from the measure after the fade (it is read on the measure tick).
  `BOARD_TAIL_SECONDS`'s comment: the robots are silent on the bar line; the tail is for the rooms (reverb, delay), which
  each robot's sends feed after its bus, so they ring on past the fade. Spec §1.6 and §7.1 Q6 say the fade's length;
  Task 7e's Description gains a pointer here (the review's nit: it still said "the whole bar").

  **Proof:** RED test — `src/board/boardWorld.test.ts`, Task 7e's fade test rewritten: a robot `Recalled` with hold 20
  gets no fade on measure 19's steps 1 and 15, one on step 16 from that tick's time over one tick, and none after; a
  robot still `Recalled` on its hold's first tick (hold 18, measure 18) is faded on it over one tick; an `Active` and a `Docked`
  robot get none. Task 7e's other two tests keep their expectations, their ticks moved to step 16.

  **Acceptance criteria:**
  - [x] A robot sent home is heard at full volume to its hold's last sixteenth and is silent on the bar line.
  - [x] One fade a robot, of one tick.
  - [x] Spec §1.6 and §7.1 Q6 say the fade is on the bar's last sixteenth.

  **Mutants:** fade on the bar's first sixteenth (Task 7e's rule); fade a guard-case robot over what is left of its bar
  (`left × tick`); fade on the hold's measure only (a bar late); no recorded-fade guard.

  **Verification:** `npx vitest run src/board` passes; the Look in headless Chrome, as Task 7e's: the eleven read
  `faded` from measure 20. How it sounds is Gate 1's ear.

  **Dependencies:** Task 7e. **Files:** `src/board/boardWorld.ts`, `src/board/boardWorld.test.ts`,
  `docs/specs/AUDIO_OVERHAUL_LISTENING_BOARD.md`, this file. **Scope:** S

  **Done (2026-12-22), on `feature/listening-board-probe`:** `fadeHome` fades a `Recalled` robot with a hold when the
  tick is on step 16 (`STEPS_PER_BAR`) of measure `hold − 1`, or on measure `hold` or later (the guard), over one tick
  (`getTickSeconds`); `left` is gone. `BOARD_TAIL_SECONDS`'s comment says the tail is for the rooms, which the sends feed
  after the bus (`AudioEngine.ts`: `busFilter`, after `busGain`, feeds each send). Spec §1.6 says the fade's length and
  what the tail is for; §7.1 Q6 records the ruling; Task 7e's Description points here. Task 7e's fade test rewritten,
  RED first (the late robot faded over 2 s, the rest of its bar, not one tick); the late robot is the guard's state
  (`Recalled` on its hold's first tick), and the test says it is not one the lifecycle makes. The report test's tick
  moved to step 16. Mutants killed: the first sixteenth (2 tests), the guard's robot over what is left of its bar (1),
  the hold's measure only (2), no recorded-fade guard (1). **The Look**, a fresh Vite on :5209 and headless Chrome
  (muted, no ear), on `?seed=kr1nd4ra&x=12&y=68&s=1.abc&debug`: song 1 section 5, measures 0 to 19; the eleven
  `recalled/exiting` from measure 10 (as Task 7's lines read; Task 7e's Look note says 17), no `faded` on measure 19's line, all eleven `docked/exiting faded` on measure 20's;
  robot 8 `docked/charging muted`; `listen over` after measure 21's line; a second press played again; wait 0.33 s; 0
  errors. `npx vitest run src/board` 37 passed; `npm run build:types` clean; `npx eslint src/board` clean.
  task-reviewer: APPROVE, one doc finding and two nits, all taken: spec §1.6's first tail line and §7.1 Q7 now say the
  tail is for the rooms, the robots' own sound ending on the bar line; the Proof names the late robot's hold as the
  test does; and the measure the eleven are recalled from, above.

- [x] **Task 7g: `boardWorld.ts` — `stopListen` waits for a build**

  **Description:** `stopListen()` made while a `playAt` build is under way waits for the last build queued to settle,
  then stops; with none under way it stops at once, as today. It returns a promise that resolves once it has stopped.
  Today it is exported and outside Task 7b's queue, so a call while a build awaits `AudioEngine.start()` would run
  `killAll` inside that start, the bug Task 7b closed. Only tests call it today; a later caller (a Stop button) cannot
  lose the rule. `buildListen` keeps its own immediate stop.

  **Proof:** RED test — `src/board/boardWorld.test.ts`, with `AudioEngine.start` held on a promise: a `stopListen()`
  made while two builds are queued, the first awaiting the start, calls no `killAll` inside it; after both, `killAll`
  ran three times (the two builds, then the stop), no watch stands and neither build's `onEnd` runs. The existing
  `stopListen` tests keep their expectations.

  **Acceptance criteria:**
  - [x] No teardown runs inside a build's start.
  - [x] With no build under way, `stopListen` stops before it returns.

  **Mutants:** stop at once whether or not a build is under way; wait for the first build queued, not the last.

  **Verification:** `npx vitest run src/board` passes.

  **Dependencies:** Task 7b. **Files:** `src/board/boardWorld.ts`, `src/board/boardWorld.test.ts`. **Scope:** XS

  **Done (2026-12-22), on `feature/listening-board-probe`:** `stopListen()` returns a promise: with a build under way
  it waits for `building` (the last build queued) and then stops; with none it stops at once. Its body is `stopNow`,
  which `buildListen` calls as its first step. **One change to Task 7b's queue, found while writing the test:** it cleared
  `building` one reaction after the build settled, so a caller resuming from `await playAt(...)` still read a build
  under way, and a `stopListen` there would have waited a microtask, leaving the listen running for the caller's next
  line (the existing "stops with the pause, and with stopListen" test would have failed). `building` is now cleared in
  the settle handler itself (`clear`), which runs before the caller resumes. Two tests, the first RED (`killAll` ran 2
  times inside the held start, not 1): a `stopListen` made while two builds are queued, the first held in its start, runs
  no teardown inside it, stops after the second (`killAll` 3 times, no watch standing) and neither `onEnd` runs; and a
  `stopListen` right after `await playAt(...)` stops before it returns, which passed before the change and is there for
  the clean-up mutant. The first test reads the `killAll` count while the start is held and asserts it after the
  release, so a failure leaves no build held to hang the tests after it (the first draft asserted while held, and its
  failure under the first mutant timed out ten later tests). Mutants killed: stop at once whatever is queued (1 test),
  wait for the first build queued, not the last (1: the second's watch left standing), `building` cleared a reaction
  late, as Task 7b had it (3). `npx vitest run src/board` 39 passed; `npm run build:types` clean; `npx eslint
  src/board` clean. task-reviewer: APPROVE, four nits, three taken: Task 7b's third-call test's comment no longer says
  its wait reaches the clean-up (the clean-up is before `await` resumes; the wait stays as a margin); the Proof names the
  two builds and three `killAll`s; the tests call `stopListen()` one way, and `__resetBoardWorldForTest` clears
  `building`, so a test that fails with a start held no longer leaves every later `playAt` queued behind it (its
  `afterEach` stop is queued behind it too). The fourth, `watchForEnd`'s comment, is Task 7h's.

- [x] **Task 7h: `boardWorld.ts` — the guard Task 7b's queue made dead, and its test**

  **Description:** `watchForEnd`'s opening `dropWatch()` and its comment's account of two calls overlapping in
  `powerController.start()` go: since Task 7b one build runs at a time and each opens with its stop, so no watch stands
  when `watchForEnd` runs. Task 6's overlap test ("two playAt calls that overlap in the start leave one watch") goes
  too: it passes by the queue, and Task 7b's held-start test makes the same checks.

  **Proof:** a deletion, no test (CLAUDE.md). A Read of the two places; `npx vitest run src/board` passes, Task 7b's
  held-start test among them.

  **Dependencies:** Task 7g. **Files:** `src/board/boardWorld.ts`, `src/board/boardWorld.test.ts`. **Scope:** XS

  **Done (2026-12-22), on `feature/listening-board-probe`:** `watchForEnd` no longer calls `dropWatch()`; its comment
  says no watch stands there, since builds run one at a time and each opens with its stop (Task 7g's review's fourth nit,
  the comment's "the second's stopListen having run", goes with it). Task 6's overlap test is removed; Task 7b's
  held-start test still checks that one watch stands after two calls and that only the second's `onEnd` runs. The only
  `dropWatch()` calls left are `stopNow`'s and the definition. A Read of the two places; `npx vitest run src/board` 38
  passed (39 less the removed test); `npm run build:types` clean; `npx eslint src/board` clean.

- [x] **Task 7i: `boardWorld.test.ts` — `firstSectionOf` under a theme's bands**

  **Description:** the review's nit: `firstSectionOf`'s test runs under Classic, so a `firstSectionOf` that passed
  Classic's bands, not the installed theme's (`currentSongBands()`), would pass it. A case under a theme whose song bands
  move some song's first section of a type, the theme installed through the loading store as a `theme=` link installs
  it.

  **Proof:** a test of behaviour already there: it passes at once, and kills the mutant (Classic's bands passed), tried.

  **Dependencies:** Task 7d. **Files:** `src/board/boardWorld.test.ts`. **Scope:** XS

  **Done (2026-12-22), on `feature/listening-board-probe`:** one test: with Trench installed through
  `useLoadingStore.getState().setLoading` (as a `theme=` link installs it, the loading store's subscription installing
  its bands), `firstSectionOf` over songs 0 to 5 and the three types gives the first section `songOf` lays in
  `currentSongBands()`, and at least one of those differs from where Classic's bands put it, so the case can tell the two
  apart; Classic is installed again in a `finally`. Trench was picked by a throwaway probe over all fourteen themes
  (deleted): in this test's locale Trench, Float, Undertow, Floe, Wreck, Open Water and Polar Low move song 1's first
  chorus from section 5 to 4 (Trench and Polar Low move more); the other seven move nothing in songs 0 to 5. It passed at
  once, and kills the mutant, tried: `firstSectionOf` handing `songOf` no bands (Classic's) fails it (song 1's chorus 5,
  not 4). `npx vitest run src/board` 39 passed; `npm run build:types` clean; `npx eslint src/board` clean.

### GATE 1: it plays — STOP, his listen (spec §5.2, gate 1)
- [ ] `npm run build:types`, `npm run lint`, `npm test` clean.
- [ ] Crawford opens `board.html` and hears Kryndara's song 1 chorus as shipped, once, then silence, and compares
      it with the app under `?pin=song:1,section:<n>`.
- [x] **Ruling 6 comes back.** Claude reports from Task 7's lines: did any robot whose spell ended inside the
      section fall silent (`activity` reaching `'charging'`), with no scene on the page? If not, Claude lays out the
      two ways on (the scene mounted out of sight; the board writing the arrival itself) and he rules. Neither is
      built before he does. **Came back 2026-12-22, before the listen:** no robot sent home reached `'charging'`.
      Ruled neither way as laid out: the board writes the fade on the bar line itself, not the arrival (Task 7e).
- [ ] **Ruling 8 comes back.** The wait from press to sound, in seconds. If he finds it too long, the re-lay in
      place is planned as a new task before Slice B.
- [ ] Nothing after this line is started until he has listened.

---

### Phase 3: The candidate (`candidate`)

**Found while building Task 8 (2026-12-22).** Task 8's setlist cases threw in `relanded`, reached from `sectionNeeds`
inside `songFrom`: two engine readers of a written tune look its style up by its id (`styleOf(tune.style)`), which
the spec's §1.1 missed. Under a candidate named `hymn` they would read Hymn's window, unseen; under an id the table
lacks they throw. Laid out to Crawford, two ways on; **ruled (2026-12-22): "the first fix"** — the style reaches
the readers from the song (spec §1.1, §1.3). Task 8a is built before Task 8. Task 8's work so far (the types,
`pinnedCandidate`, `songFrom` and `songAt` carrying the candidate, `songStyles` reading it, `copyPin`'s whole copy, and
its tests, all but two of them passing) is in `git stash` as "Task 8 in progress (listening board), waits on Task 8a";
Task 8 starts from it.

- [x] **Task 8a: `tuneMaker.ts`, `tuneBars.ts`, `songSingers.ts`, `songForm.ts` — a tune's style reaches its readers
  from the song**

  **Description:** Two engine readers of a written tune take its style as an argument and read no table:
  - `relanded(tune, style, written, from?)` (`tuneMaker.ts`), which works an outro's landings out again on its own
    last chord;
  - `tuneWindowOf(tune, style, frames)` (`tuneMaker.ts`), which `octaveShift` (`tuneBars.ts`) reads to place a tune
    in a singer's range.

  The style comes from the song, as its writer had it:
  - `SectionTune` gains `style`, the style its tune was written in: `sectionTune` gives `songStyles(song)[type]` for
    the type it sings (an outro that plays the section before, the borrowed type's) and hands it to `relanded`.
  - `tuneBar(tune, style, …)` and `counterBar(tune, style, …)` (`tuneBars.ts`) take it and hand it to `octaveShift`;
    `tuneBarOn` and `counterBarOn` pass `sung.style`.
  - `sectionNeeds` takes the styles (`TuneStyles`) `songFrom` handed `tunesOf`, and hands the borrowed type's to
    `relanded`; `songFrom` passes them.

  After it no reader in `src/engine/` calls `styleOf(tune.style)`. The sweep's own reads by id (`tuneSweep.ts`,
  `tuneSweepReport.ts`) stay (spec §1.3): it reads shipped songs only. Hand-made `SectionTune` fixtures in the tests
  gain the field.

  **Proof:** RED test —
  - `src/engine/tuneMaker.test.ts`: on a tune written in a style no table holds (a made-up id, a window other than
    Hymn's), `relanded` gives the landings `landingsOf` gives in that style, and `tuneWindowOf` the window
    `tuneWindow` gives in it; neither throws.
  - `src/engine/tuneBars.test.ts`: `tuneBar` with a singer, and `counterBar`, on one tune and one range, place it by
    the style handed in: a case where a style's window and Hymn's give different octave shifts (a wide window against
    a narrow range, say) gives different bars for the two styles, each the one its window asks for.
  - `src/engine/songSingers.test.ts`: `sectionTune`'s `style` is `songStyles(song)[type]` (a section of the made-up
    character gives the made-up style; an outro that plays it gives the same); a hand-made `SectionTune` in a style
    no table holds reads through `tuneBarOn` and `counterBarOn` without a throw, equal to `tuneBar` and `counterBar`
    handed that style; `sectionNeeds` of an outro that plays a chorus written in such a style, handed styles that
    hold it, equals `tuneNeeds` of the tune relanded in it.

  **Acceptance criteria:**
  - [x] The window a tune is placed by and an outro's landings are worked out in are those of the style its song
        wrote it in, whatever its id says (spec §1.3).
  - [x] A tune whose style's id no table holds is read by every engine reader without a throw.
  - [x] A song with no candidate sings and builds as today: existing tests keep their expectations; a call site gains
        an argument at most, a hand-made `SectionTune` a field.
  - [x] No reader in `src/engine/` calls `styleOf(tune.style)` (a Read; not a test of source text).

  **Mutants:** `relanded` reads `styleOf(tune.style)` again, ignoring the style handed in; `octaveShift` reads
  `styleOf(tune.style)`; `sectionTune` gives `styleOf(song.character)` as its style, ignoring its sections'
  characters; `songFrom` hands `sectionNeeds` Hymn's style for every type.

  **Verification:** `npx vitest run src/engine/tuneMaker.test.ts src/engine/tuneBars.test.ts
  src/engine/songSingers.test.ts src/engine/songForm.test.ts src/systems/tuneSweep.test.ts src/engine/AudioEngine.test.ts`
  passes.

  **Dependencies:** none (Gate 1 passed). Built on a clean tree, Task 8's stash left as it is.

  **Files:** `src/engine/tuneMaker.ts`, `src/engine/tuneMaker.test.ts`, `src/engine/tuneBars.ts`,
  `src/engine/tuneBars.test.ts`, `src/engine/songSingers.ts`, `src/engine/songSingers.test.ts`,
  `src/engine/songForm.ts`; the test fixtures of `src/systems/tuneSweep.test.ts` and `src/engine/AudioEngine.test.ts`
  where they build a `SectionTune` by hand

  **Estimated scope:** M (four source files, one concern)

  **Done (2026-12-22), on `feature/listening-board-probe`:** `relanded(tune, style, written, from?)` and
  `tuneWindowOf(tune, style, frames)` take the style and read no table; `octaveShift`, `tuneBar(tune, style, …)` and
  `counterBar(tune, style, …)` hand it on; `SectionTune.style` is `songStyles(song)[type]` (an outro that plays the
  section before, the borrowed type's), read by `tuneBarOn` and `counterBarOn`; `sectionNeeds` takes the `TuneStyles`
  `songFrom` wrote the tunes in, before `beforeType`. The only `styleOf(` left in `src/engine/`'s source is
  `songStyles`', on a character (a Read). New tests: a style in no table (`unfiled`) through `relanded` and
  `tuneWindowOf` (`tuneMaker.test.ts`), `tuneBarOn`, `counterBarOn` and an outro's `sectionNeeds`
  (`songSingers.test.ts`); a two-octave window placing Hymn tunes on its one held shift in `tuneBar`, and `tuneBar` and
  `counterBar` reading the window alone and differing from Hymn's on some tune (`tuneBars.test.ts`); `sectionTune`'s
  style for a made-up chorus and its outro. Existing tests gained the argument; the `sectionTune` expectations and the
  sweep's hand-made `SectionTune`s gained `style`; two Groundwork Task 8 titles that named the lookup by id ("with none
  handed in") now say the style is handed in, expectations unchanged. Also touched, for the new argument only:
  `src/engine/songForm.test.ts` and `src/engine/songForm.worlds.test.ts` (not on the Files line); `AudioEngine.test.ts`
  needed nothing (it builds no `SectionTune`). Mutants: `relanded` by id, `octaveShift` by id and `sectionTune` by the
  song's character each fail a new test. **`songFrom` handing `sectionNeeds` Hymn's style for every type is equivalent,
  recorded so (Crawford, 2026-12-22):** every song `songFrom` builds is Hymn's, and a style changes only a relanded
  tune's landings, which are front tones that `tuneNeeds` leaves out, so `sectionNeeds`' answer never reads the style,
  under a candidate too. Left for Task 24: `docs/MELODY_SYSTEM.md` (lines 796, 1007) still shows `tuneBar` and
  `counterBar` without the style. Verification files plus `songForm.worlds.test.ts` 1,598 passed; `npm run lint` 0
  errors; `npm run build:types` clean.

- [x] **Task 8: `song.ts`, `songPin.ts`, `songForm.ts`, `songSingers.ts` — a candidate writes its type**

  **Description:** `src/types/song.ts` gains `TuneCandidate` (`type`, `style`, `stream`, `key`; spec §4) and the
  optional `SongPin.candidate` and `Song.candidate`. `songPin.ts` gains `pinnedCandidate(pin)`. `songFrom`
  (`songForm.ts`) puts the pin's candidate on the song it returns and hands it to the tunes it writes.
  `songStyles` (`songSingers.ts`) gives the candidate's style for the candidate's type and the character's style
  for the other two. `songAt` counts a candidate among what a pin lays over a song, or it hands back the song its draw
  built, with no candidate (found while building it). The stream and the memo's key are Task 9's; in this task a
  candidate's tune is written on the type's own stream. `copyPin` (`src/utils/debugParams.ts`) copies the candidate
  too, its style's lists and objects included, so `setSongPin`'s promise holds (Task 2's criterion 3; from the review
  of Tasks 1 to 3b).

  **Proof:** RED test — `src/engine/songSingers.test.ts`: under a pin with a chorus candidate of a made-up style (a
  swap odds of 1, a window of `{ behind: 2, ahead: 9 }`), `sectionTune` for a chorus of `songOf(...)` gives a tune
  whose B is a swap and whose notes keep inside that window; the verse's tune equals the unpinned song's.
  `src/utils/debugParams.test.ts`: after `setSongPin` with a candidate, a change to the candidate handed in (its
  style's odds and its window) does not reach the next `getSongPin()`, and two reads hand two candidates.

  **Acceptance criteria:**
  - [x] The candidate's type is written from the candidate's record; the other two types from the song's own style
        (spec §1.3, ruling 3).
  - [x] `songOf(...).candidate` is the pin's candidate; with no candidate it is absent and the song is what it is
        today.
  - [x] `sectionTune`, reading the song alone, gives the tune `songFrom` wrote (the two are deep-equal).
  - [x] Existing tests keep their expectations; a call site gains an argument at most.
  - [x] A change to the candidate handed to `setSongPin`, after the call, its style's lists and objects included, does
        not reach the next `getSongPin()`; each read hands a candidate of its own (spec §1.3; Task 2's criterion 3).

  **Mutants:** apply the candidate's style to all three types; have `songStyles` ignore `song.candidate` (so
  `sectionTune` reads Hymn's tune while `songFrom` reserved for the candidate's); drop the candidate from the
  returned song; `copyPin` copies the candidate's top level only (its style shared).

  **Verification:** `npx vitest run src/engine/songSingers.test.ts src/engine/songForm.test.ts
  src/engine/songForm.pinMemo.test.ts src/utils/debugParams.test.ts` passes.

  **Dependencies:** Task 2 (`copyPin`); Task 8a (its setlist cases reach `relanded` with a style no table holds);
  otherwise independent of Phases 1 and 2. Starts from the stash named above.

  **Files:** `src/types/song.ts`, `src/engine/songPin.ts`, `src/engine/songForm.ts`, `src/engine/songSingers.ts`,
  `src/engine/songSingers.test.ts`, `src/utils/debugParams.ts`, `src/utils/debugParams.test.ts`

  **Estimated scope:** M (five source files, one concern)

  **Done (2026-12-22), on `feature/listening-board-probe`, from the stash:** `TuneCandidate` (`type`, `style`,
  `stream`, `key`) and the optional `SongPin.candidate` and `Song.candidate` (`song.ts`); `pinnedCandidate(pin)`
  (`songPin.ts`); `songFrom` hands the candidate to `songStyles` (whose styles also reach `sectionNeeds`, as Task 8a
  left them) and puts it on the song it returns; `songAt` counts it in `laidOver`; `songStyles` gives the candidate's
  style for its type, the character's for the other two; `copyPin` `structuredClone`s the candidate. New tests: a
  chorus candidate of a made-up style (B always the swap, a window of `{ behind: 2, ahead: 9 }`) sings its tune inside
  that window, the verse is the unpinned song's, every bridge of the setlist stays Hymn's, `songOf`'s candidate, the
  `songStyles` table, and `songTunes` after a candidate song writing nothing new (`songSingers.test.ts`); the copy on
  the way in and each read's own candidate, its style's lists and window too (`debugParams.test.ts`). The stash's
  copy test shared `moveOdds` with the shipped Hymn table and wrote to it (and failed `build:types`); it now builds its
  own lists. The made-up style id stands in for Task 9's memo key: until Task 9 a candidate that keeps the id `hymn`
  would be handed the unpinned song's tunes, so Task 9 lands before the board is wired in. Mutants: the candidate's
  style on all three types, `songStyles` ignoring the candidate, the candidate dropped from the returned song and
  `copyPin` copying the top level only each fail a new test. Verification 656 passed; `npm run lint` 0 errors;
  `npm run build:types` clean.

- [x] **Task 9: `songSingers.ts` — the candidate's stream and the memo's key**

  **Description:** `tunesFor` writes the candidate's type on `candidate.stream` and the other two on their own
  streams, the `taken` chain as it is. `tunesOf`'s memo key takes `candidate.key` for the candidate's type.

  **Proof:** RED test — `src/engine/songSingers.test.ts`: two candidates with equal styles and different streams
  write different chorus tunes in most of fifty worlds; two with one stream and different keys and styles give two
  writings at one world and place; a candidate whose stream is the type's own and whose style is Hymn's gives the
  unpinned song's tune.

  **Acceptance criteria:**
  - [x] A candidate's tune is written on its own stream (spec §1.3, §1.4).
  - [x] The memo never hands one candidate another's tunes, nor the unpinned song's (spec §1.1, the memo's key).
  - [x] The centre on the world's own stream is the world's own tune (ruling 5a).
  - [x] The verse and the bridge of a chorus-candidate song are on their own streams.

  **Mutants:** key the memo on the style's `id` alone; write the candidate on the type's own stream; write all
  three types on the candidate's stream.

  **Verification:** `npx vitest run src/engine/songSingers.test.ts` passes.

  **Dependencies:** Task 8.

  **Files:** `src/engine/songSingers.ts`, `src/engine/songSingers.test.ts`

  **Estimated scope:** S

  **Done (2026-12-22), on `feature/listening-board-probe`:** `tunesFor` and `tunesOf` take the candidate as an
  optional last argument: `tunesFor` writes its type on `candidate.stream`, the other two on their own, the `taken`
  chain as it was; `tunesOf` keys its type `candidate:<key>` in place of the style's id, so a candidate keyed `hymn`
  never reads the unpinned song's entry. `songTunes` hands `song.candidate`. Also `songForm.ts` (not on the Files line):
  `songFrom` hands its candidate to `tunesOf`, or it would reserve for the tune on the type's own stream while
  `sectionTune` sings the candidate's (Task 8's "writes nothing new" case fails without it). New tests: two
  candidates of one style on two streams write different choruses in more than 40 of fifty worlds; the chorus on the
  candidate's stream, the verse and the bridge on their own with the chain kept (deep-equal to `writeTune` by hand);
  two candidates of one id, one stream, different keys and odds are two writings; the same key again writes nothing;
  a candidate keyed `hymn` on the type's own stream is never handed the unpinned tunes (ten worlds); the centre in
  Hymn on the world's own stream sings Kryndara's song 1 chorus as unpinned, through `songOf` and `sectionTune`
  (ruling 5a). Task 8's stand-in comment (the made-up id as the memo key) dropped. Mutants: the memo on the style's id
  alone, the candidate on the type's own stream, and all three types on the candidate's stream each fail a new test.
  From the review, for Task 13: the memo key holds `candidate.key`, not the stream, as the spec has it; two
  candidates of equal values on two streams would share an entry, so Task 13's key must tell them apart (its streams
  differ by `n`, and so do its values). Verification plus `songForm.test.ts` and `songForm.pinMemo.test.ts` 608
  passed; `npm run lint` 0 errors; `npm run build:types` clean.

- [x] **Task 10: `songForm.ts` — `pinFaults` names a candidate the song cannot play**

  **Description:** `pinFaults(pin, world)` adds one line when the pin holds a candidate whose type the pinned song
  (`pinnedSong`, 0 with none) does not play in that world.

  **Proof:** RED test — `src/engine/songForm.test.ts`: a bridge candidate pinned on a song with no bridge gives one
  fault naming the type and the song; a chorus candidate on a song with a chorus gives none.

  **Acceptance criteria:**
  - [x] The fault names the type and the song's number (spec §1.3).
  - [x] No fault without a candidate; the existing faults are unchanged.

  **Mutants:** fault every candidate; read song 0 whatever the pin's song.

  **Verification:** `npx vitest run src/engine/songForm.test.ts` passes.

  **Dependencies:** Task 8.

  **Files:** `src/engine/songForm.ts`, `src/engine/songForm.test.ts`

  **Estimated scope:** S

  **Done (2026-12-22), on `feature/listening-board-probe`:** `pinFaults`, handed the world, lays the pinned song (song
  0 with none) as the section check does, with the pin and the theme's bands, and adds
  `pin: song N has no <type>; the <type> candidate is not heard` when `songWrittenByType` gives that song no
  progression for the candidate's type; the line comes last, after the faults the pin already had. No world, no line.
  New tests (`songForm.test.ts`): a bridge candidate on each of Kryndara's songs 0 to 4 with no bridge (the opener among
  them) gives the one line; on each with a bridge, and a chorus candidate on each with a chorus, none; no candidate,
  none; song 0 read when the pin names none; nothing without the world; a pin with a bad band and a bad singer keeps
  its two faults and gains the line after them. Mutants: fault every candidate, and read song 0 whatever the pin's
  song, each fail a new test. Review APPROVE, two nits answered (song 0 of Kryndara has no bridge, so the unpinned case
  does read it; the test's unpinned `songOf` lays the same sections as the pinned one). Verification 414 passed;
  `npm run lint` 0 errors; `npm run build:types` clean.

- [x] **Task 11: `songSingers.test.ts` — every sung note is one its chord holds, under a candidate**

  **Description:** The property ruling 1 rests on, tested through the readers the engine uses. Over twenty worlds
  and three made-up styles (wide window, all skips, B always its own figure), for each bar of the candidate's
  section, every event `tuneBarOn` hands back names a slot the section's chord on that bar holds. If the test
  passes on first run, the task is still a commit: it is the guard that Tasks 8 and 9 kept `songFrom`'s reserve and
  `sectionTune`'s reading on one tune, and its mutants are run to show it bites. If it fails, the fault is in Task 8
  or 9 and is fixed there.

  **Proof:** RED test — `src/engine/songSingers.test.ts`, shown red by the first mutant below before it is
  committed (the test is the deliverable; the code under it is Tasks 8 and 9).

  **Acceptance criteria:**
  - [x] No sung note of a candidate's section is outside its chord (spec §1.3, ruling 1; Melody Logic).
  - [x] The test reads slots through `tuneBarOn` and the section's built chords, not through file text.

  **Mutants:** have `songFrom` reserve for the unpinned tunes while `sectionTune` reads the candidate's; have
  `sectionNeeds` skip the candidate's type.

  **Verification:** `npx vitest run src/engine/songSingers.test.ts` passes; each mutant fails it.

  **Dependencies:** Tasks 8, 9.

  **Files:** `src/engine/songSingers.test.ts`

  **Estimated scope:** S

  **Done (2026-12-22), on `feature/listening-board-probe`:** one test, green on its first run as the task foresaw. In
  the first twenty worlds of the seed grid, song 1, for each type the song plays and three made-up styles (a window of
  32 semitones; all skips; B always its own figure), each a candidate on a stream of its own: every section that sings
  the candidate's tune (its own, an intro or an outro that borrows it) is laid at a hold of 1 and read bar by bar.
  `tuneBarOn`'s events must match the tune's notes on that chord one for one: the same slot, and a `noteIndex` whose
  built note has the pitch class the tune wrote. A note its chord does not hold is dropped by `readOn` and shows as a
  missing event. Guards: each type read, more than 1000 notes. Mutants: `songFrom` reserving for the unpinned tunes
  (1036 bars missed notes) and `songFrom` handing no needs to the candidate's type (1533 bars), each fails it. No code
  changed. Review APPROVE, three nits answered: the pitch half cannot fail alone (the count and the slots are its
  teeth); the sections a style reaches do not depend on the style, so a count per style adds nothing; the test runs in
  under half a second. Verification 195 passed; `npm run lint` 0 errors; `npm run build:types` clean.

**From the review of Tasks 3c to 11 (2026-12-22, `checkpoint-review`, fresh session): APPROVE, nothing required, one
consider, taken on his word ("take care of the considers").** `tunesOf` keys a candidate's type on `candidate.key`
alone, while `songOf` keys a song on the whole pin. Two candidates of one key and one style on two streams are two
songs but one memo entry: the second sings the first's tune, written on the first's stream. Task 13's key is to change
with the stream (its criterion 3), so nothing reaches it while that holds; but the stream is a field the engine reads
itself, so its memo should not lean on the board for it. That is Task 11a. A key that names a style's values stays the
board's to work out (spec §1.3, Task 13). The review's three nits (a type-only import cycle between `types/song.ts`
and `songSingers.ts`, with `EighthNotes` before it; `sectionTune` working `songStyles` out twice, cheap;
`boardWorld.test.ts`'s `afterEach` not awaiting `stopListen`, which no test reaches) are answered here and left.

- [x] **Task 11a: `songSingers.ts` — the memo tells a candidate's streams apart**

  **Description:** `tunesOf`'s memo key for the candidate's type takes the candidate's stream beside its key
  (`candidate:<key>@<stream>`), so a candidate's tune is never handed to one on another stream, whatever its key
  says. `TuneCandidate.key`'s comment says what the key must still name: the style's values.

  **Proof:** RED test — `src/engine/songSingers.test.ts`, in Task 9's describe: two candidates of one key and one
  style on two streams, read through `tunesOf` one after the other at one world and place, give each the tune
  `tunesFor` writes on its own stream, and the two differ.

  **Acceptance criteria:**
  - [x] One key on two streams is two writings; one key on one stream is one (Task 9's "the same key a second time
        writes nothing new" passes unchanged).
  - [x] A candidate keyed `hymn` on the type's own stream is still never handed the unpinned song's tunes.
  - [x] Task 9's other tests, and Tasks 8 and 11's, pass unchanged.

  **Mutants:** the memo key without the stream (the change undone); the memo key on the stream alone (Task 9's
  keys-and-styles case fails).

  **Verification:** `npx vitest run src/engine/songSingers.test.ts src/engine/songForm.test.ts
  src/engine/songForm.pinMemo.test.ts` passes.

  **Dependencies:** Task 9.

  **Files:** `src/engine/songSingers.ts`, `src/engine/songSingers.test.ts`, `src/types/song.ts` (a comment)

  **Estimated scope:** XS

  **Done (2026-12-22), on `feature/listening-board-probe`:** `tunesOf` keys the candidate's type
  `candidate:<key>@<stream>`; its comment says the stream is read there and not left to the key, and
  `TuneCandidate.key`'s that the key names the style's values. One test in Task 9's describe: two candidates of the
  key `shared` and Hymn's style on two streams, read through `tunesOf` one after the other at one world and place, each
  equal `tunesFor` on its own stream, and their choruses differ. RED first (the second was handed the first's tunes).
  Mutants: the stream dropped (the RED itself); the key on the stream alone (Task 9's keys-and-styles case fails).
  `npx vitest run src/engine/songSingers.test.ts src/engine/songForm.test.ts src/engine/songForm.pinMemo.test.ts` 614
  passed; `npm run build:types` clean; `npm run lint` 0 errors (the same 4 warnings). task-reviewer: APPROVE, two nits:
  these ticks and this line (done here); and the key joins its parts with `@` and `|`, so a key holding `@` could
  meet another key and stream as one string. Answered: Task 13's keys are hashes and its streams board names, so no
  key holds one; left.

### Checkpoint A: Slice A complete — STOP, his PR
- [x] `npm run build:types`, `npm run lint`, `npm test`, `npm run build` clean.
- [x] Look: `dist/` after the build holds no `board.html` and no chunk from `src/board/` (spec §5.3). A look, not a
      test.
- [x] Look: the app on a preset link starts and sings as before.
- [x] `checkpoint-review` run on Tasks 3c to 11 in a fresh session (Tasks 1 to 3 and then 1 to 3b were reviewed on
      2026-12-21; the notes above Tasks 3a and 3c); its findings acted on or answered.
- [x] Gate 1's two rulings are recorded in the spec's §7.1 (2026-12-22: the fade home a clean stop, the wait fine).
- [x] His PR of `feature/listening-board-probe` (#715, merged).

**Results (2026-12-22, at `e2fe10e2`, on his word "run the rest of Checkpoint A"):** `npm run build:types` clean;
`npm run lint` 0 errors (the same 4 warnings); `npm run build` clean (the app's one 1,431 kB chunk, its usual size
warning). **`npm test` not clean, so its box is left open:** 402 files, 17,446 passed, 1 skipped, 2 failed, both
timeouts in `src/engine/songForm.test.ts` and not wrong answers: "never has two songs of a setlist alike, over 5,000
keys beyond the grid" (over its 60 s) and "always ends the opener on its plain outro" (over its 30 s); and the two
`onTaskUpdate` worker timeouts of backlog 66. Alone, at `e2fe10e2`, the two take 33.6 s and 18.9 s; at Gate 1's
`59b5c8b7` (its `src/` checked out for the run, then HEAD's restored) 34.2 s and 18.9 s. So Tasks 8a to 11a did not slow
them: each runs at half its limit or more alone, and the full run's load (about twice as slow) took them past it. Gate
1's full run passed them. The first test's comment says "about 19 s alone"; it is 34 s now, at Gate 1 too. His call:
raise the two limits, trim the sweeps, or leave them. The `dist/` look: `dist/` holds `index.html`, `favicon.svg` and
`assets/` (one script, one stylesheet, the fonts); no `board.html`, nothing named for the board, and none of the
board's names (`buildBoardWorld`, `boardSearch`, `BOARD_TAIL`, "Listening board") in the script; its three "board"
matches are the app's own (`clipboard`, `roster-board`). Nothing outside `src/board/` imports from it (a grep). The app
look: a fresh Vite on :5211 and headless Chrome over `scripts/perf/powered-world.mjs` (`?debug`, Power pressed),
Kryndara's preset link (`?seed=kr1nd4ra&x=12&y=68`), the HUD's song, chord and sings lines read every 400 ms for 75 s:
song 0's intro 1/7, out 7; the chorus intro at 42.4 s, out 12; Solar Tide sings the chorus from 53.1 s (the checkpoint
"the pin at runtime" read 52.9 s, at the same 400 ms grain); 0 console errors; the screenshot shows the world drawn and
the HUD live, 12 of 12 sounding. Not a listen. The script asks for `--mute-audio`, but `withPoweredWorld` does not hand
`flags` on to Chrome, so this look and the one at "the pin at runtime" were not muted (that one's Results say muted).
The HUD read 62 underruns (1323 ms) over 76 s in headless Chrome, as before (57, 1216 ms); not compared with a baseline.

**His call (2026-12-22): "raise the two limits."** The setlist sweep's limit goes from 60 s to 120 s and the opener's
outro's from 30 s to 60 s (`src/engine/songForm.test.ts`); the sweep's comment says about 34 s alone, not 19. No test
of its own (a test's limit, no behaviour). `songForm.test.ts` alone: 414 passed, the two in 33.7 s and 18.9 s. The full
`npm test` again: 402 files, 17,448 passed, 1 skipped, the two in 47.8 s and 18.8 s; exit 1 from one `onTaskUpdate`
worker timeout alone (backlog 66), as at Gate 1. The box is ticked on that.

---

### Phase 4: The round (Slice B, `feature/listening-board-board`)

- [x] **Task 12: `boardRound.ts` — a round's types and `candidateFaults`**

  **Description:** `src/board/boardRound.ts` exports `DialName` (the numeric fields of `TuneStyle` a round may
  name), `DialRange`, `BoardRound` and `BoardCandidate` (a number, `centre`, the `dials` moved, the whole `style`,
  the `stream`, the `key`, its `faults`), and `candidateFaults(style)`: a list of plain strings from
  `boardWords.ts`'s later home (constants in this file until Task 18). Faults: a set of odds that does not add to 1
  within a small tolerance or holds a weight under 0; a window with less room than `leapSteps.fifth` and `aHeadroom`
  need (the room `tuneWindow` and `headroomWindow` in `tuneMaker.ts` assume; the task reads them and states the
  rule in the function's comment); a `cells` list with fewer than two note counts (`cellNotes`,
  `src/data/tuneCells.ts`); an empty `families`.

  **Proof:** RED test — `src/board/boardRound.test.ts`: no fault on `TUNE_STYLES.hymn`; one fault each on a
  `moveOdds` adding to 0.9, a negative weight, a window of `{ behind: 0, ahead: 3 }`, a cells list of two cells
  with one note count.

  **Acceptance criteria:**
  - [x] Hymn has no fault (spec §1.4).
  - [x] Each fault names the dial it is about.
  - [x] The function is pure and imports nothing from the stores or the engine's stateful modules.

  **Mutants:** accept odds adding to 0.9; skip the window check; count cells and not their note counts.

  **Verification:** `npx vitest run src/board/boardRound.test.ts` passes.

  **Dependencies:** Task 8 (`TuneCandidate`).

  **Files:** `src/board/boardRound.ts`, `src/board/boardRound.test.ts`

  **Estimated scope:** S

  **Done (2026-12-22), on `feature/listening-board-board`:** `boardRound.ts` exports `DialName` (`TuneStyle`'s fields
  less `id`, `cells` and `families`), `DialValue`, `DialRange`, `BoardRound`, `BoardCandidate` and
  `candidateFaults(style)`, its words in `FAULT_WORDS` until Task 18, each starting with its dial. The window rule, in
  the function's comment: an idea moved up has `window.ahead - aHeadroom` semitones over its first note
  (`tuneWindow`, `headroomWindow`), and the figure keeps `leapSteps.fifth + 1` steps under the window's end
  (`figureWindow`), so counted at a whole tone a step the room must be at least `2 * (leapSteps.fifth + 1)` (Hymn's 13
  against 10). Past the four faults listed: a single odds (`leapOdds.fourth`, `againSameOdds`, `varyOdds.last`,
  `bSwapOdds`) outside 0 to 1 is a fault, and each check asks that the value is sound, so a NaN (a set scaled to 1 from
  all zeros, which Task 13 could make) is a fault. Eleven tests: none on Hymn; one each on `moveOdds` adding to 0.9, a
  negative weight in a set adding to 1, `bSwapOdds` 1.2, a window of `{ behind: 0, ahead: 3 }`, `aHeadroom` 6 (5
  passes), two cells of 3 notes, no families, NaN; odds off 1 by a float's slip pass; two faults at once. RED first
  (no module). Mutants: odds within 0.11 taken (the 0.9 case fails); the window check skipped (both window cases fail);
  cells counted, not their note counts (the cells case fails). `npx vitest run src/board/boardRound.test.ts` 11
  passed; `npm run build:types` clean; `npm run lint` 0 errors (the same 4 warnings). task-reviewer: CHANGES NEEDED,
  the NaN must fix (built, test first) and three nits; again: APPROVE, nits: the step's wording (reworded); the extra
  checks (named here); and a moved-down idea's window, whose top is `first + behind - aHeadroom`, so `behind` under
  `aHeadroom` puts it below A's first note with no fault. Not built: the task does not name it and it would narrow
  round 1's ranges; his call.

**From Task 12's review (2026-12-23).** The window rule looks at an idea moved up alone. For one moved down,
`tuneWindow` turns the window round, so `behind` is on its high side, and `headroomWindow` takes `aHeadroom` off that
side: the top is `first + behind - aHeadroom`. With `behind` under `aHeadroom` (`{ behind: 1, ahead: 15 }` with
Hymn's 2) the top sits below A's own first note, and no fault is raised. **Ruled (2026-12-23): "add the behind check
as a task before 13."** Task 12a, before Task 13.

- [x] **Task 12a: `boardRound.ts` — a window with no room behind its headroom**

  **Description:** `candidateFaults` gains a second window rule: `window.behind` must be at least `aHeadroom`, so a
  moved-down idea's own window (`headroomWindow`, top `first + behind - aHeadroom`) still holds A's first note. A
  first move against the direction with no room turns, as `writeBody` already allows, so the rule asks for no step
  over the first note, only the note itself. The fault is its own string in `FAULT_WORDS`, starting `window:` and
  naming `behind` and `aHeadroom`. The function's comment states the rule beside the first, read from the same two
  functions.

  **Proof:** RED test — `src/board/boardRound.test.ts`: one fault naming `window` on `{ behind: 1, ahead: 15 }` with
  Hymn's `aHeadroom`; none on `{ behind: 2, ahead: 15 }` (equal is enough); none on Hymn; `{ behind: 0, ahead: 3 }`
  now two faults, one for each side. Task 12's "names a window Hymn would fill, once the headroom grows" case moves
  its `behind` to 6, so its headroom of 5 and 6 test the ahead side alone; its expectations do not change.

  **Acceptance criteria:**
  - [x] A window whose `behind` is under its `aHeadroom` is a fault naming `window` (spec §1.4).
  - [x] `behind` equal to `aHeadroom` is no fault; Hymn has none.
  - [x] Task 12's other tests pass unchanged.
  - [x] A NaN `behind` is a fault, as Task 12's checks ask that a value is sound.

  **Mutants:** skip the behind check; `>` in place of `>=` (the equal case fails); compare `behind` with `ahead` (the
  `{ behind: 1, ahead: 15 }` case fails).

  **Verification:** `npx vitest run src/board/boardRound.test.ts` passes.

  **Dependencies:** Task 12.

  **Files:** `src/board/boardRound.ts`, `src/board/boardRound.test.ts`

  **Estimated scope:** XS

  **Done (2026-12-23), on `feature/listening-board-board`:** `candidateFaults` gains the behind rule,
  `window.behind >= aHeadroom`, its words `FAULT_WORDS.windowBehind` (starting `window:`, naming `behind` and
  `aHeadroom`), the rule in the function's comment beside the first, read from `tuneWindow` and `headroomWindow`
  (Hymn's 4 against 2). Written `!(behind >= aHeadroom)`, so a NaN `behind` is a fault. Tests, 14 in all: one fault
  naming `window` and `behind` on `{ behind: 1, ahead: 15 }`; none on `{ behind: 2, ahead: 15 }`; a NaN `behind` one
  fault; `{ behind: 0, ahead: 3 }` now two, the ahead side's first and the behind side's second; the headroom case's
  window `{ behind: 6, ahead: 15 }`, its expectations unchanged. RED first (3 failed). Mutants: the check skipped (3
  fail); `>` for `>=` (the equal case fails); `behind` against `ahead` killed by Hymn's case and the equal case (10
  fail), **not** by `{ behind: 1, ahead: 15 }` as the task says, since 1 is under 15 and still a fault. `npx vitest run
  src/board/boardRound.test.ts` 14 passed; `npm run build:types` clean; `npm run lint` 0 errors (the same 4
  warnings). task-reviewer: APPROVE, nit: the two-faults case did not check the second names `behind` (added); again:
  APPROVE, nits: the mutant's wording (named here), and `toHaveLength(1)` on the headroom case (not built: its Proof
  keeps its expectations, and the equal case already tests behind equal to the headroom).

- [x] **Task 13: `boardRound.ts` — `candidatesOf`**

  **Description:** `candidatesOf(round, where)` with `where` the world's key, the place (`songPlace`) and the tune
  type. Eight candidates. Candidate 1: the round's centre values over `styleOf(round.style)`, on the stream
  `<world>:song:<placeName(place)>:tune:<type>` (the one `tunesFor` uses). Candidates 2 to 8: each named dial moved
  with `alea('board:<world>:<style>:<round>:<n>')`, their tune's stream the type's own with
  `:board:<style>:<round>:<n>` added. Odds: each weight moved by up to the range's `spread` either way, floored at
  0, then scaled to add to 1. A number: even inside `min` to `max`; `window`'s two fields, `aHeadroom` and `spanMin`
  rounded to whole numbers. A round's `cells` and `families`, where given, replace the style's. Each candidate's
  `key` is a short hash of its style record and stream; its `faults` are `candidateFaults` of its style.

  **Proof:** RED test — `src/board/boardRound.test.ts`: eight candidates; the first equals the centre and is on the
  type's own stream; every moved number is inside its range and every moved set of odds adds to 1 with no weight
  under 0, over fifty worlds; a dial the round does not name equals Hymn's; two calls are deep-equal; another world,
  round number or style changes candidates 2 to 8; two rounds differing in one range give different keys for
  candidate 2.

  **Acceptance criteria:**
  - [x] Eight candidates, the first the centre on the world's own stream (spec §1.4, ruling 5a).
  - [x] A candidate is a function of the round, the world, the place, the type and its number, and nothing else.
  - [x] The key changes when any value of the style or the stream does.
  - [x] Whole-number fields are whole.

  **Mutants:** move candidate 1; leave the world out of the stream; skip the scaling to 1; key on the candidate's
  number alone; draw every candidate from one stream (all seven equal).

  **Verification:** `npx vitest run src/board/boardRound.test.ts` passes.

  **Dependencies:** Task 12a.

  **Files:** `src/board/boardRound.ts`, `src/board/boardRound.test.ts`

  **Estimated scope:** M

  **Done (2026-12-23), on `feature/listening-board-board`:** `candidatesOf(round, where)`, `where` a `BoardWhere`
  (`SongWhere` and the tune type). Candidate 1: the centres over `styleOf(round.style)` on
  `<world>:song:<placeName(place)>:tune:<type>`; 2 to 8: each named dial moved, in a fixed dial order (`DIALS`, so a
  round file's key order moves no draw), on `alea('board:<world>:<style>:<round>:<n>')`, their tunes on the type's
  stream with `:board:<style>:<round>:<n>` added. The round's `cells` and `families` replace the style's for all
  eight. A candidate's `dials` are the named dials' values, the centres for candidate 1. Its `key`: 32-bit FNV-1a, 8 hex
  digits, over the style and stream as JSON with sorted keys. **Two departures, named here.** (1) A range had one shape
  for a record, so `window`'s `behind` and `ahead` would have shared one; `BoardRound.dials` is now typed per dial
  (`RoundDials`, `RangeOf<V>`): a number's `{ min, max }`, a set of odds' `{ spread }`, a record's range field by field
  (`window: { behind: {...}, ahead: {...} }`). (2) A whole field is not drawn then rounded, as §1.4 says, but each whole
  number from `min` to `max` is picked alike, since rounding gives each end half the chance. A whole range with no
  whole number inside it (`{ min: 2.2, max: 2.8 }`) gives one outside it; round files use whole ends. Whole fields:
  `window`, `aHeadroom`, `spanMin`, `leapSteps`, `halfCloseSlots`, `landingSlots` (the last three untested, as no round
  names them, ruling 2). Tests, 12 new (26 in the file): eight numbered, the first alone the centre; the centre over the
  style (centres off Hymn's in `moveOdds` and `window`) on the own stream; Hymn's own centres give Hymn; the seven
  streams; over fifty worlds every moved value inside its range, whole fields whole, odds adding to 1 with no weight
  under 0, unnamed dials Hymn's; odds moved weight by weight; the round's lists given to all eight; seven distinct; two
  calls deep-equal; another world or round moves 2 to 8 and not the centre; eight distinct keys, the key changing with
  the stream, one range and one list; a moved candidate's faults. **Another style is not tested**: `SongCharacter` is
  `'hymn'` alone, so the style left out of the draw's stream fails no test until a second lands. RED first (11
  failed). Mutants: candidate 1 moved (3 fail); the world left out of the draw's stream (1); the scaling skipped (1);
  the key on the number alone (1); one stream for all seven (1); from the review, the key on the dials and stream (1),
  faults always empty (2). `npx vitest run src/board/boardRound.test.ts` 26 passed; `npm run build:types` clean; `npm
  run lint` 0 errors (the same 4 warnings). task-reviewer: APPROVE, nits: the key not pinned to the whole style (a
  test added); another style (named here); the even pick (named here); the faults check repeating the code (a faulty
  round's test added, though the fifty-worlds round does draw faults); again: APPROVE, the same nits and the untested
  slots and steps (named here).

- [x] **Task 14: `rounds/hymn-01.ts`, `rounds/index.ts` — round 1**

  **Description:** `src/board/rounds/hymn-01.ts` exports round 1: style `hymn`, centres Hymn's own values, ranges
  for the seven sets of odds and for `window`, `aHeadroom` and `spanMin` (ruling 2), wide on purpose, each with a
  one-line comment marking it Claude's first cut. No `cells` or `families`. `src/board/rounds/index.ts` exports
  `ROUNDS`, the rounds in order, and `newestRound(style)`.

  **Proof:** RED test — `src/board/rounds/rounds.test.ts`: for each round in `ROUNDS`, the centre has no fault, and
  the two extreme styles a range allows (every number at its `min`, every number at its `max`) have none;
  `newestRound('hymn')` is the highest round number. It fails before the files exist. The values themselves are a
  Read.

  **Acceptance criteria:**
  - [x] Round 1's centre is `TUNE_STYLES.hymn` value for value (spec §1.4; the test compares the centre candidate's
        style with `styleOf('hymn')`).
  - [x] No range lets a candidate be faulty at its ends.
  - [x] `leapSteps`, `halfCloseSlots` and `landingSlots` are not named (ruling 2).

  **Mutants:** widen `window`'s range until its `min` is under the leap's room; add a second round with a lower
  number last in `ROUNDS` and see `newestRound` still pick the highest.

  **Verification:** `npx vitest run src/board/rounds/rounds.test.ts` passes.

  **Dependencies:** Task 13.

  **Files:** `src/board/rounds/hymn-01.ts`, `src/board/rounds/index.ts`, `src/board/rounds/rounds.test.ts`

  **Estimated scope:** S

  **Done (2026-12-23), on `feature/listening-board-board`:** `HYMN_01` (`as const satisfies BoardRound`): centres
  Hymn's own, written out as a record; ranges, each a one-line comment marking it Claude's first cut: the three laid-out
  sets a spread of 0.15; `leapOdds.fourth` 0.4 to 1; `againSameOdds` and `varyOdds.last` 0.1 to 0.9; `bSwapOdds` 0.1 to
  0.7; `window` behind 3 to 7 and ahead 13 to 19; `aHeadroom` 1 to 3; `spanMin` 3 to 7. No cells or families. The
  window's ends sit on both rules' edges at their tightest mix: ahead 13 less headroom 3 leaves the 10 needed, behind 3
  holds headroom 3. `ROUNDS` is `[HYMN_01]`; `newestRound(style)` is `newestOf(ROUNDS, style)`, a pure helper exported
  past the Description so a test can give it a list (the review's must fix: with one Hymn round, a "take the last"
  `newestRound` failed no test). A style with no round throws, naming it. **One departure, named here:** past the
  Proof's two extremes (every number at its min, every number at its max), a test checks every mix of the ends (2^11
  corners, a set of odds' end every weight at its low or its high, then scaled), as a candidate's dials are drawn apart;
  the task's own window mutant at ahead 12 passes the two extremes (12 less a headroom of 1) and fails only the mix
  (12 less 3). The two-extremes test is kept, as the Proof names it. Tests, 13: at least one round; per round, the
  centre no fault, the two extremes none, no mix any; round 1 first in `ROUNDS`, centred on `styleOf('hymn')`, its
  dials the ten exactly, no cells or families; `newestRound('hymn')` the highest, a style with no round throws;
  `newestOf` by number (the higher first, last, between), the style's own alone, an empty list throws. RED first (no
  module; then `newestOf` not a function). Mutants: ahead's min 12 (the mix fails), 10 (both fail); a round 2 first
  and `HYMN_01` last in `ROUNDS` (`newestRound` still picks 2), with it "take the last" (fails); on the shipped list,
  `newestOf` taking the last own round (2 fail) or the first (1 fails); a centre off Hymn and `leapSteps` named (each
  fails). `npx vitest run src/board/rounds/rounds.test.ts` 13 passed; `npx vitest run src/board` 78 passed; `npm run
  build:types` clean; `npm run lint` 0 errors (the same 4 warnings). task-reviewer: CHANGES NEEDED, the `newestRound`
  must fix (built, test first), nits: the repeated two-extremes test (kept, the Proof's), `moveOdds` 0.15 against the
  spec's sample 0.12 (a first cut), comments saying "First cut" (reworded "Claude's first cut"); again: APPROVE, nits:
  `newestOf` exported (named here), the repeated test, a comment on why a shared move covers a set of odds' ends
  (added), the Status line (updated).

### Checkpoint: the round
- [x] `npm run build:types`, `npm run lint` clean; `npx vitest run src/board` passes.
- [x] Claude prints round 1's eight candidates for Kryndara's song 1 chorus (their moved dials) in the checkpoint
      note, so he can see how far apart they sit before anything is heard.

**Results (2026-12-23, at `095cbeb8`, on his word "record them in the checkpoint note and tick it"):** `npm run
build:types` clean; `npm run lint` 0 errors (the same 4 warnings); `npx vitest run src/board` 4 files, 78 passed. The
eight, from `candidatesOf(HYMN_01, { worldKey: '12:68', place: 1, type: 'chorus' })` (Kryndara, `worldKeyOf({ x: 12,
y: 68 })`; song 1 is place 1, its streams named `slot:0`), printed by a scratch script outside the repo. Values rounded
to two places; every candidate has no fault. Candidate 1 is Hymn, on the world's own stream
`12:68:song:slot:0:tune:chorus`; 2 to 8 on that stream with `:board:hymn:1:<n>` added.

| # | key | startOdds (third, fifth, root) | moveOdds (down, same, up, skip down, skip up) | kindOdds (up, down, again, inverted) | leap fourth | again same | vary last | bSwap | window (behind + ahead) | aHeadroom | spanMin |
|---|---|---|---|---|---|---|---|---|---|---|---|
| 1 | 558bf6a0 | .50 .35 .15 | .35 .10 .35 .10 .10 | .35 .15 .25 .25 | .80 | .50 | .50 | .40 | 4 + 15 = 19 | 2 | 5 |
| 2 | 6eea0ea2 | .39 .44 .17 | .34 .03 .39 .14 .10 | .56 .15 .15 .14 | .81 | .75 | .71 | .34 | 5 + 14 = 19 | 1 | 6 |
| 3 | 56cd619e | .55 .42 .03 | .35 .06 .33 .07 .18 | .41 .18 .14 .27 | .64 | .54 | .81 | .29 | 5 + 16 = 21 | 1 | 4 |
| 4 | cae27be1 | .65 .34 .02 | .27 .14 .27 .15 .18 | .36 .19 .18 .27 | .53 | .89 | .41 | .67 | 3 + 19 = 22 | 1 | 4 |
| 5 | bbde2e59 | .48 .37 .15 | .22 .16 .42 .05 .14 | .27 .23 .16 .34 | .43 | .17 | .69 | .34 | 7 + 16 = 23 | 2 | 4 |
| 6 | b4d620c4 | .52 .40 .08 | .35 .08 .30 .02 .25 | .23 .13 .38 .25 | .71 | .76 | .63 | .34 | 7 + 14 = 21 | 2 | 6 |
| 7 | c8d5ab30 | .45 .40 .16 | .37 0 .37 .07 .19 | .33 .14 .29 .24 | .92 | .28 | .57 | .21 | 7 + 13 = 20 | 3 | 4 |
| 8 | dc6c68bb | .55 .24 .21 | .38 .02 .35 .14 .12 | .27 .23 .27 .22 | .66 | .36 | .78 | .62 | 5 + 19 = 24 | 2 | 6 |

How far apart: the plainest outliers are #4 (the root as first note almost never, the same note again mostly, B the
swap mostly), #7 (no repeated note, a fourth nearly always, the most headroom, the swap seldom), #2 (moved up over half
the time) and #8 (the widest window). The window drew 19 to 24 semitones, none under Hymn's 19 though the range allows
16; `spanMin` drew 4 to 6, never its ends of 3 and 7. A caution for Gate 2: most dials are odds, and one chorus tune
draws from each only a few times, so two candidates' odds can differ and their tunes still sound alike; the window, the
headroom, the kind and the swap are the likeliest to be heard in one pass, and so the ranges to widen first if the
eight do not differ (Gate 2's own fallback).

---

### Phase 5: The reading (`reading`)

- [x] **Task 15: `tuneReading.ts` — what a tune did**

  **Description:** `src/board/tuneReading.ts` exports `TuneReading` and `tuneReading(type, tune, section)`, built
  from `tuneRow` and `readIdea` (`src/systems/tuneSweep.ts`) and nothing else: the family; for A and B the cells,
  the kind, the moves by size, the heard leap, the shift, an `again` idea's start, the span, the lowest and highest
  note, `peak` (the chord and slot of the highest note, the first where two tie), both landings' tones, the
  variation's kind, and `flat`, `low`, `redraws` and `swap` where the row has them. It also hands back each idea's
  `chords[].positions` for the rhythm strip.

  **Proof:** RED test — `src/board/tuneReading.test.ts`: on a tune written by `writeTune` from a made-up style with
  a swap odds of 1, `B.swap` is true and B's cells are A's; on a hand-made `Tune` of known notes, the moves by size,
  the span, the peak's chord and slot and the landings' tones are the expected ones.

  **Acceptance criteria:**
  - [x] Every field of spec §1.5 is present, absent where the tune has no such place (as `IdeaReading` has it).
  - [x] The function calls neither `tuneChecks` nor `styleOf`.
  - [x] The result is plain JSON (it survives `JSON.parse(JSON.stringify(x))` unchanged).

  **Mutants:** read the peak as the last highest note; swap A's and B's readings; drop `swap`.

  **Verification:** `npx vitest run src/board/tuneReading.test.ts` passes.

  **Dependencies:** Task 8.

  **Files:** `src/board/tuneReading.ts`, `src/board/tuneReading.test.ts`

  **Estimated scope:** S

  **Done (2026-12-23), on `feature/listening-board-board`:** `tuneReading(type, tune, section)` gives `{ family, A,
  B }`, each a `TuneIdeaReading` (it extends `IdeaReading`): the row's cells and kind, `readIdea`'s reading spread in
  (moves, and `heardLeap`, `shift`, `againStart`, `variation` only where it sets them), the row's span, lowest and
  highest, `peak` (the chord and slot of the first highest note, over the body, the home landing, then the air, as
  tuneRow's own `>` reduce, so it is always the note `highest` names), the landings' tones, `flat`, `low`, `redraws`,
  `swap` by conditional spread, and the row's `chords` for the strip. It imports `tuneRow` and `readIdea` alone (the
  second criterion, met by its imports: no test may scan source). **Found, named here, not fixed:** `readIdea` reaches
  `styleOf` itself, `variationOf` → `stepProblems` → `startProblem` → `bareStartProblem`, which reads `styleOf(tune
  .style).leapSteps` (`tuneSweep.ts`), so a candidate's variation is read against Hymn's `leapSteps`; right while a round
  moves no `leapSteps` (§1.4, ruling 2), and the spec's §1.1 line "`tuneRow` and `readIdea` read no style" is not so;
  left for his word. Tests, 16, under jsdom (the risk table's cover): on a hand-made tune on C: I vi7 IV V (A moved up,
  C5 twice on IV; B played again, peaking on its air landing): the family, A's cells, kind and moves (4 steps, 1 repeat,
  4 skips), span 10, D4 to C5, the peak at chord 2 slot 4, both ideas' landings' tones, the heard leap (1 step, 2
  semitones) and the shift (3), B's cells, moves, peak and highest, the chords as the row's, `readIdea`'s whole reading
  carried (B's `againStart` there), the absent keys, plain JSON; `flat`, `low`, `redraws` carried; an idea with no body
  reads no leap, shift or variation; on a tune `writeTune` wrote at `bSwapOdds` 1: B the swap with A's cells, A not,
  `readIdea`'s reading carried (B's `variation` there), plain JSON. RED first (no module). Mutants: the peak by `>=`
  (1 fails), A's and B's readings swapped (10 fail), `swap` dropped (1 fails), `variation` and `againStart` stripped from
  the spread (2 fail, once the review's nit made those checks bite). `npx vitest run src/board/tuneReading.test.ts` 16
  passed; `npm run build:types` clean; `npm run lint` 0 errors (the same 4 warnings). task-reviewer: APPROVE, nits: the
  test's `@vitest-environment node` against the risk table (removed), `variation` and `againStart` shown only absent
  (checks added, B made an `again` idea), the chords checked against the row (kept, a pass-through); again: APPROVE,
  nits: the `styleOf` chain (named above), B's `variation` resting on the seed (kept: it is what makes the check bite).

---

### Phase 6: The board (`board`)

- [x] **Task 16: `boardMarks.ts` — marks and notes**

  **Description:** `src/board/boardMarks.ts` exports the `Mark` type (`keep`, `bin`, `love`), `markKey(where)` (the
  world's seed, x and y, the song, the type, the style, the round, the candidate's number), and three functions
  over a storage handed in (an object with `getItem` and `setItem`): `readMarks`, `setMark` (the same mark again
  clears it) and `setNote`. Everything is kept under one local storage key, `trace-atlas.tune-board.v1`. (Amended
  2026-12-23, his word: the key holds the world's theme too, after x and y.)

  **Proof:** RED test — `src/board/boardMarks.test.ts`, with a fake storage: a mark set is read back; set again it
  is cleared; a different mark replaces it; a note is kept beside a mark and without one; two worlds, two rounds or
  two candidates do not read each other's; unreadable stored text reads as no marks.

  **Acceptance criteria:**
  - [x] A reload (a fresh `readMarks` on the same storage) shows the marks and notes (spec §1.7).
  - [x] Only the board's own key is written.
  - [x] Broken stored text never throws.

  **Mutants:** leave the round out of the key; make a second press of the same mark keep it; write under the
  session store's key.

  **Verification:** `npx vitest run src/board/boardMarks.test.ts` passes.

  **Dependencies:** None.

  **Files:** `src/board/boardMarks.ts`, `src/board/boardMarks.test.ts`

  **Estimated scope:** S

  **Done (2026-12-23), on `feature/listening-board-board`:** `BOARD_MARKS_KEY` (`trace-atlas.tune-board.v1`), `Mark`,
  `MarkEntry`, `BoardMarks` (entries by `markKey`), `MarkStorage` (`getItem` and `setItem`), `MarkWhere` (seed, x, y,
  song, type, style, round, number) and `markKey(where)`, the eight parts as a JSON list; `readMarks(storage)` reads the
  one key, none at all on absence, text that is not a JSON object or a throwing storage, an entry it cannot read dropped
  (a mark it does not know, a note that is not text) and the rest kept; `setMark(storage, where, mark)` (the same mark
  again clears it, another replaces it, the note stays) and `setNote(storage, where, note)` (an empty note clears it,
  the mark stays) each hand back the marks as they now stand, an entry with neither dropped, and a throwing write is
  ignored. Tests, 27, with a fake storage that records each key written: set, cleared, replaced, handed back; a note
  without a mark, beside one and through the mark's changes, emptied; each of the eight parts changed is a key apart (a
  style that does not exist yet stands in for the next); a reload from the stored text; only the board's key written,
  the session store's left as it was; unreadable text, null, a number and a list read as none; bad entries dropped;
  marking over broken text; a storage that throws on both. RED first (no module). Mutants: the round out of the key (1
  fails), a second press keeping the mark (4 fail), the write under the session store's key (19 fail). `npx vitest run
  src/board/boardMarks.test.ts` 27 passed; `npm run build:types` clean; `npm run lint` 0 errors (the same 4 warnings).
  task-reviewer: APPROVE, nits: a test that a `:` join would also pass (removed: with one free text part and eight
  parts always, no input tells the two apart), a note of spaces kept (left: trimming is Task 20's box's); again:
  APPROVE, nits: the theme is not in the key though §1.7 says "by world" and the export's `world` holds it (left for his
  word: the task names seed, x and y), a `not.toBe` the `toEqual`s already cover (kept). **Then, on his word:** the
  theme (`ThemeId`) joins `MarkWhere` and the key, after x and y, nine parts; RED first (the same candidate under
  Trench read Classic's entry, 1 fails), 28 passed.

- [x] **Task 17: `boardExport.ts` — the export's object and file name**

  **Description:** `src/board/boardExport.ts` exports `boardExport(input)` and `exportFileName(input)`. The input is
  the world's identity and key, the song, the section (its index, type, written progression in pin form, passes and
  hold), the round, the eight candidates, their readings and the marks, and the time. The object is spec §1.7's,
  `version: 1`, field for field. The download itself (a Blob and a link's click) is Task 20's.

  **Proof:** RED test — `src/board/boardExport.test.ts`: on eight candidates with three marked and one noted, the
  object has the eight in order, each with `number`, `centre` on the first alone, `stream`, `dials`, `style`,
  `reading` and `faults`; the three have their `verdict`, the other five none; the file name is
  `tune-board-hymn-1-kr1nd4ra-12-68-classic-song1-chorus.json`, and under another theme names that theme (amended
  2026-12-23, his word: the theme joins the file name, after x and y, as it joined the marks' key).

  **Acceptance criteria:**
  - [x] The field names are spec §1.7's exactly.
  - [x] An unmarked candidate is in the export with no `verdict`.
  - [x] `dials` holds only the dials the round moves; `style` the whole record.
  - [x] The object is plain JSON.

  **Mutants:** leave unmarked candidates out; put the centre's dials on every candidate; write `verdict: null`;
  leave the theme out of the file name.

  **Verification:** `npx vitest run src/board/boardExport.test.ts` passes.

  **Dependencies:** Tasks 13, 15, 16.

  **Files:** `src/board/boardExport.ts`, `src/board/boardExport.test.ts`

  **Estimated scope:** S

  **Done (2026-12-23), on `feature/listening-board-board`:** `BoardExportInput` (the world's seed, x, y, theme and
  key; the song; the section's index, type, written progression, passes and hold; the round, as its `style` and
  `round`; the candidates and their readings in the same order, a reading undefined where a tune was not written; the
  marks as `readMarks` gives them; `exportedAt`, a `Date`), `BoardExport` and `BoardExportCandidate`;
  `boardExport(input)` gives §1.7's object field for field, `version: 1`, `exportedAt` as ISO text, every candidate in
  order with `number`, `centre` (on the centre alone, absent on the rest, as `verdict` is), `stream`, `dials` (the
  candidate's own), `style` (the whole record), `reading` (the whole `TuneReading`, its `chords` and flags added as
  §1.7 allows; absent where there is none) and `faults`, then `verdict` and `note` from the candidate's `markKey`,
  each absent where it has none; the whole a JSON round-trip, so it shares no object with the board's.
  `exportFileName(input)` is `tune-board-<style>-<round>-<seed>-<x>-<y>-<theme>-song<n>-<type>.json`. **For Task 20:**
  `section.index` is passed through as given; the comment says counted from 1, as `?debug` and `firstSectionOf` count.
  Tests, 14, on Hymn round 1's eight candidates at `kr1nd4ra-key` with made-up readings: the top-level fields and
  their order; the eight in order; each candidate's number, stream, dials, style, reading and faults; the centre on
  the first alone; the moved dials alone, candidate 2's its own; three marked (keep with a note, bin, love), one noted
  without a mark, the other verdicts and notes absent; another seed, x, y, theme, song, type or round's marks not
  read; the marks of a Trench world's song 2 verse read; a missing reading left out; plain JSON (`toStrictEqual`); the
  file name, under Trench, and for another song, type and round. RED first (no module). Mutants: an unmarked
  candidate left out (4 fail), the centre's dials on every candidate (2 fail), `verdict: null` (2 fail), the theme
  out of the file name (3 fail). `npx vitest run src/board/boardExport.test.ts` 14 passed; `npm run build:types`
  clean; `npm run lint` 0 errors (the same 4 warnings). task-reviewer: APPROVE, nits: a style test repeating the
  per-candidate check (removed), the style never varied in the key's test (left: `SongCharacter` is `'hymn'` alone,
  so no typed input tells `round.style` from a written `'hymn'`), the plain-JSON test passing by construction (kept:
  the criterion's guard), the index's count named only in a comment (named above); again: APPROVE, nit: a theme, song
  or type written into the key would pass (test added, the Trench song 2 verse; a written `'classic'` fails 1).

- [x] **Task 18: `boardWords.ts`, `RhythmStrip.tsx` — the board's words and the strip**

  **Description:** `src/board/boardWords.ts` holds every string the board shows: each dial's plain name and how its
  value is said (`moveOdds` as five named shares, `window` as "4 down, 15 up"), the marks, the buttons, the
  faults (moved here from Task 12's constants), the empty states. Outside the content layer by ruling 4.
  `src/board/RhythmStrip.tsx` draws one idea: a group a chord, eight positions each, a note's start, a held
  position and a rest told apart by a class and by a text alternative for the whole strip.

  **Proof:** RED test — `src/board/RhythmStrip.test.tsx`: rendered with two chords of known positions, it shows two
  groups of eight, the starts, helds and rests in the given order, and one accessible name that says the pattern.
  The words are a Read.

  **Acceptance criteria:**
  - [x] The strip shows every chord of the idea, eight positions each (spec §1.5).
  - [x] A start, a held position and a rest are told apart without colour alone.
  - [x] No string is written in a component under `src/board/`; each comes from `boardWords.ts`.

  **Mutants:** draw a held position as a start; drop the last chord.

  **Verification:** `npx vitest run src/board/RhythmStrip.test.tsx src/board/boardRound.test.ts` passes.

  **Dependencies:** Tasks 12, 15.

  **Files:** `src/board/boardWords.ts`, `src/board/RhythmStrip.tsx`, `src/board/RhythmStrip.test.tsx`,
  `src/board/boardRound.ts`

  **Estimated scope:** M

  **Done (2026-12-23), on `feature/listening-board-board`:** `boardWords.ts`'s `BOARD_WORDS`: the title; the picks
  (song, the probe's section, section type, the round's name, the three tune types); the buttons (Play, Replay,
  Previous, Next, Export); the marks (`satisfies Record<Mark, string>`); a row's words (the candidate's number, the
  centre and the centre's value beside, family, cells as busy / plain, A and B, swap, flat, low, faults, the note
  box's name, playing); each of the thirteen dials' plain name and its `say` (a set of odds as its named shares in the
  style's order, `startOdds` third / fifth / root, `moveOdds` step down / same note / step up / skip down / skip up,
  `kindOdds` moved up / moved down / again / inverted; a single odds a whole percent; `window` "4 down, 15 up"; the
  rest in semitones, slots or steps), typed field by field against `TuneStyle`; the strip's glyphs (● ━ ·), its
  kinds' words (start, held, rest) and its `label`; the faults, moved word for word from `boardRound.ts`, whose
  `FAULT_WORDS` now reads `BOARD_WORDS.faults`; the empty states (a song that plays no type, a candidate with no
  tune). `RhythmStrip.tsx`: one `role="img"` whose name says the pattern chord by chord (`A’s rhythm: C, start held
  rest …`), a group a chord, a span a position with its kind's class (`rhythm-strip-note`, `-held`, `-rest`) and
  glyph. **Outside the Files line:** `Board.tsx`'s four written strings (the heading, Song, Section, Play) read
  `BOARD_WORDS` (criterion 3; Task 4's Done line had left the heading's literal to this task); its `[board]` console
  report lines stay written there, a developer's log the page never shows. No ESLint line changes (ruling 4), so the
  criterion holds under `src/board/` by the words file, not a lint rule. Tests, 5, `RhythmStrip.test.tsx`: two groups
  of eight; the kinds by class in order; a glyph a kind, three distinct; one image whose name is the label of the
  given kinds; the name pinned for one chord. RED first (no module). Mutants: a held position drawn as a start in the
  class and glyph (2 fail), in the name (2 fail); the last chord dropped (2 fail); the label's kinds sorted (1 fails).
  The words are a Read. `npx vitest run src/board/RhythmStrip.test.tsx src/board/boardRound.test.ts` 31 passed; `npm
  run build:types` clean; `npm run lint` 0 errors (the same 4 warnings). task-reviewer: CHANGES NEEDED, must fix:
  `Board.tsx`'s literals (moved, above); nits: the expected name built by `label` itself (a pinned name added), test
  5 repeating test 4 (replaced by it); again: APPROVE, nits: `Board.tsx` off the Files line (named above), the name
  test built by `label` (covered by the pinned one), no lint guard under `src/board/` (ruling 4), the console lines
  (named above).

- [x] **Task 19: `CandidateRow.tsx` — one row**

  **Description:** A stateless row: the candidate's number (the centre named as such), each moved dial's value in
  words with the centre's beside it, the family and cells its tune drew, A's and B's strips, `flat` or `low` where
  kept so, its faults, three mark buttons (pressed state by `aria-pressed`), a note box, and Play. Props in,
  callbacks out; no store, no engine.

  **Proof:** RED test — `src/board/CandidateRow.test.tsx`: a row shows its dial values and the centre's; pressing
  Keep calls `onMark('keep')`; the pressed mark reads as pressed; typing calls `onNote`; a candidate with a fault
  shows it and its Play is disabled; the playing row says it is playing.

  **Acceptance criteria:**
  - [x] Everything spec §1.7 lists for a row is shown.
  - [x] A faulty candidate cannot be played (spec §1.4).
  - [x] Every control is reachable and operable by keyboard, and each has a name.

  **Mutants:** enable Play on a faulty candidate; show the centre's values in place of the candidate's; call
  `onMark` with the wrong mark.

  **Verification:** `npx vitest run src/board/CandidateRow.test.tsx` passes.

  **Dependencies:** Task 18.

  **Files:** `src/board/CandidateRow.tsx`, `src/board/CandidateRow.test.tsx`

  **Estimated scope:** M

  **Done (2026-12-23), on `feature/listening-board-board`:** `CandidateRow.tsx`, stateless: one `<section>` named
  `Candidate <n>` (a region Task 20 can find a row by); a heading with the number, `(the centre)` on candidate 1's;
  Play, `disabled` where the candidate has a fault, and `playing` beside it while it plays; a list of the dials the
  candidate holds (the round's moved ones), each its plain name, its value said by its dial's `say`, and `centre: …`
  beside (none on the centre's own row); the family; for A and for B its cells (busy / plain), `swap`, `flat`, `low`
  and `redrawn N×` where kept so, and its `RhythmStrip`; the faults, listed; Keep, Bin and Love, each `aria-pressed`
  by the row's mark and calling `onMark` with its own; a text input named `Note on candidate <n>`, controlled, calling
  `onNote` with its whole text. Play first, then the marks, then the note box: every control a native button or
  input. Props in (`candidate`, `centreDials`, `reading?`, `mark?`, `note`, `playing`), callbacks out; every word from
  `boardWords.ts`. **Outside the Files line:** `boardWords.ts`'s `row.redraws` (`redrawn N×`) and `row.centre` now
  `(the centre)`, so the brackets are not a literal in the component. **The row shows `redraws`, which the
  Description and spec §1.7 do not name:** the plan's risk table makes "`flat`, `low` and `redraws` shown on the row
  (Task 19)" the guard against a style the maker writes badly from; B's `swap` is shown too (a word Task 18 gave the
  row). Tests, 14, `CandidateRow.test.tsx`, round 1's candidates at a made-up world, each tune written on its own
  stream over a hand-built chorus and read by `tuneReading`: every moved dial's value and the centre's beside it
  (with a check that the draws differ from the centre somewhere); the number with no centre on a drawn row; the
  centre's row named so with none beside; the family, and per idea its cells and its strip's name (A's and B's
  rhythms checked to differ); flat, low, redraws and swap on the idea kept so and on no other; the empty reading; the
  three marks' calls in order; the pressed mark; the note box's value, name and `onNote`; Play calls `onPlay`; a
  fault shown and Play disabled, a click calling nothing; playing said, and not said; every control a named native
  button or input, in order. RED first (no module). Mutants: Play enabled on a faulty candidate (1 fails); the
  centre's values in place of the candidate's (1 fails); Bin calling `onMark('love')` (1 fails); B's strip drawn from
  A's chords (1 fails); the redraws, RED before shown. `npx vitest run src/board/CandidateRow.test.tsx` 14 passed;
  `npm run build:types` clean; `npm run lint` 0 errors (the same 4 warnings). task-reviewer: CHANGES NEEDED, must
  fix: `redraws` promised on the row by the risk table and not shown (shown, above); nits: cells and strips checked
  across the row, not per idea (scoped); a `tabindex` check that could not fail (removed); `swap` untested (tested);
  the region named apart from its heading (kept: a steady `Candidate <n>` name for Task 20); again: APPROVE, nits:
  `boardWords.ts` off the Files line (named above), the Description and the risk table disagree on `redraws` (named
  above), the brackets a literal (moved into the word), a fault keyed by its text (keyed by its place).

- [x] **Task 20: `Board.tsx` — the picks, the eight rows, the listen, the export**

  **Description:** `Board.tsx` replaces Task 7's probe. It takes its world as a prop with a default of
  `boardWorld.ts`'s functions, so a test hands a fake. The picks: a song (default 1) and a section type (default the
  chorus); a song that does not play the type shows the empty state. It works out the place, the round
  (`newestRound('hymn')`), the eight candidates (`candidatesOf`), and for each the song under its pin
  (`songOf(worldKey, song, pin, bands)`), its tune (`sectionTune`) and its reading (`tuneReading`). Play on a row
  calls the world's `playAt` with the pin (the song, the section's number, `once`, the candidate); Replay,
  Previous and Next are Play on the same row or its neighbour, wrapping at neither end; the row playing is marked
  until `onEnd`. Marks and notes go through `boardMarks.ts` on `window.localStorage`. Export builds
  `boardExport`'s object and downloads it. Task 7's per-measure report stays, behind `isDebugEnabled()`: since Task
  7d it is `playAt`'s third argument, and the first section of the picked type is `firstSectionOf`'s, so `Board`
  imports no store, engine module or song function (spec §4) and its fake world carries the two. `playAt` runs one
  build at a time itself (Task 7b), so no button has to keep that rule.

  **Proof:** RED test — `src/board/Board.test.tsx`, with a fake world and a fake storage: eight rows for Kryndara's
  song 1 chorus; Play on row 3 asks the fake to play a pin whose candidate is candidate 3's and whose `once` is
  set; Next then asks for candidate 4's; Previous on row 1 and Next on row 8 ask for nothing; Keep on a row is
  shown and survives a remount; picking a type the song does not play shows the empty state and no rows; Export
  hands the download the object `boardExport` gives for the marks made.

  **Acceptance criteria:**
  - [x] Eight rows, each with its own tune's reading (spec §1.7).
  - [x] Play, Replay, Previous and Next each start a listen from the top (spec §1.6).
  - [x] The pin a listen is played under holds the picked song, the first section of the picked type, `once` and
        the candidate.
  - [x] Marks survive a reload; the export is spec §1.7's.
  - [x] Nothing is written to a store's saved state, a save or the address beyond Task 4's.

  **Mutants:** play every row with the centre's candidate; leave `once` off the pin; export only marked rows; read
  the reading from the unpinned song.

  **Verification:** `npx vitest run src/board` passes.

  **Dependencies:** Tasks 6, 9, 14, 17, 19.

  **Files:** `src/board/Board.tsx`, `src/board/Board.test.tsx`

  **Estimated scope:** M (one component, wiring only; split the export's download into its own task if the
  component passes about 200 lines)

  **Done (2026-12-23), on `feature/listening-board-board`:** `Board.tsx` replaces the probe. Props, each with its
  default: `world` (`BOARD_WORLD`), `round` (`newestRound('hymn')`), `storage` (`window.localStorage`) and `download`
  (a Blob and a link's click). The picks: a song number box (1) and a section type select (chorus), the round named
  beside them, then Replay, Previous, Next and Export. For the song's first section of the type (`firstSectionOf`),
  the round's eight candidates (`candidatesOf` at the song's place), each with its pin (the song, that section, `once`,
  the candidate as a `TuneCandidate`) and its reading worked out under that same pin (`songOf`, `sectionTune`,
  `tuneReading`), so a row reads the tune it plays; a faulty candidate gets no reading, so the maker is never handed
  its style. Play on a row calls `playAt` with its pin, and the row is marked playing until `onEnd`, a listen that
  lays nothing, or one that fails (logged). Replay plays the row last played; Previous and Next play the nearest row
  in their direction with no fault (spec §1.4: a faulty candidate is never played), wrapping at neither end, and are
  disabled where there is none. Marks and notes go through `boardMarks.ts`. Export builds `boardExport`'s object over
  all eight (the section's written progression as `key:roles`, its passes, and `hold` from the world) and names it by
  `exportFileName`. A song with no section of the type shows `empty.noSection` and no rows. Under `?debug` the world's
  per-measure report goes to the console. Task 7's press-to-start wait and its "playing song n" line are gone: the
  Description keeps only the per-measure report, and Gate 1, which they served, has passed. **Outside the Files line:**
  `boardWorld.ts` gains `BoardIdentity`, `BoardWorld` and `BOARD_WORLD`: `identity` (the seed, x, y and theme from
  `currentWorldIdentity`, and the key), `hold` (`holdFor` at the store's tempo), `songPlace`, `songOf` (in the
  installed theme's bands) and `sectionTune` (at the song's place), beside `build`, `firstSectionOf` and `playAt`.
  Without them `Board` would have to import the stores and the song functions, which spec §4 rules out; the
  Description's fake world carrying "the two" undercounts. `boardWorld.test.ts` gains 3 tests: the identity and the
  hold under Trench, at two tempos; the song and every section's tune equal to `songOf` and `sectionTune` under
  Trench's bands (with a check that Trench lays some song otherwise than Classic); and the three functions it already
  had. **Not split:** `Board.tsx` is 270 lines; the component is about 180 of them, and the download a 10-line
  helper, so a task of its own would move little. Tests, 9, `Board.test.tsx`, a fake world whose song and tune are the
  engine's own at Kryndara's key, a `playAt` spy laying a made-up section, a fake storage: eight rows, each row's two
  strips named by its own candidate's pinned reading (with a check that the readings differ); Play on row 3 asks for
  candidate 3's pin, the row marked playing until `onEnd`; Next, Replay and Previous from row 3 ask for 4, 4 and 3;
  Previous on row 1 and Next on row 8 ask for nothing; with a round whose A's headroom makes some candidates faulty,
  Next and Previous skip a faulty row and that row has no reading, and Next past the last playable row is disabled; a
  Keep shown and kept across a remount; a song with no section of a type shows the empty state; Export hands the
  download `boardExport`'s object and `exportFileName`'s name (hold 4, not the usual 2). RED first (no `BOARD_WORLD`,
  then no faulty-row skip). Mutants, each killed: every row the centre's candidate, `once` left off, only marked rows
  exported, readings from the unpinned song (2, 1, 1 and 2 of the first 7 tests fail, run before the faulty-row
  pair was written); the theme's bands dropped from `BOARD_WORLD` (1 fails); no faulty-row skip (2 fail); a
  hardcoded hold of 2 (1 fails); readings written for faulty candidates (1 fails). `npx vitest run src/board` 167 passed; `npm run build:types` clean; `npm run lint` 0 errors (the same 4
  warnings). task-reviewer: APPROVE, nits: `boardWorld.ts` off the Files line (named above); Previous and Next
  disabled on a faulty neighbour, untested (removed, then put back as a skip, below); Task 7's two lines dropped
  (named above); a running listen outlives a change of pick (kept: its end is ignored by the row's index); not split
  (named above); a test of the three old functions proves little (kept, it pins the default's wiring). Again: CHANGES
  NEEDED, must fix: with the check removed, Next, Previous and Replay could play a faulty candidate (Crawford's call:
  skip faulty rows; a `round` prop lets a test hand a faulty round; Replay reaches only a row already played); nits:
  readings written for faulty candidates (not any more); a test hold of 2 (now 4); notes kept untrimmed (left);
  `TuneType` a type-only import from an engine module (kept: erased at build).

- [x] **Task 21: `Board.css`, `CandidateRow.css`, `RhythmStrip.css` — the page's look**

  **Description:** Plain CSS for a desk-width page: the picks on one line, eight rows that each fit a screen's
  width without scrolling sideways at 1280 px, the strips legible, the pressed mark and the playing row plain to
  see, visible focus. The app's tokens from `src/index.css` where one fits. No phone layout (spec §7.2).

  **Proof:** Look — `board.html` at 1280 px and 1920 px: eight rows read without sideways scroll; the playing row
  and each pressed mark are obvious; tabbing shows focus on every control.

  **Acceptance criteria:**
  - [x] The eight rows and the picks fit 1280 px.
  - [x] Focus is visible on every button and the note box.

  **Mutants:** None (no test).

  **Verification:** The Look above, done in a live browser and recorded in the commit, or flagged at Gate 2 if not
  done this session. No test file: the test environment loads no stylesheet.

  **Dependencies:** Task 20.

  **Files:** `src/board/Board.css`, `src/board/CandidateRow.css`, `src/board/RhythmStrip.css` (no `*.test.ts`)

  **Estimated scope:** S

  **Done (2026-12-23), on `feature/listening-board-board`:** `Board.css`: the page scrolls (the app's body is a
  fixed, unscrolled frame), a desk page up to 1600 px wide, the picks on one sticky line with the round's name and
  the board's buttons at its right, plain native controls on the app's surface, a disabled one dimmed, a 2 px accent
  ring on `:focus-visible` for every button, input and select (none on a mouse click). `CandidateRow.css`: a row is a
  grid of three columns, its name, Play and the playing tag on the left; its dials (flowed in 17rem columns, the
  centre's value muted beside each) and its reading in the middle; its marks and note on the right. The row playing
  has an accent border, a tinted ground and a bar down its left; a pressed mark is filled with the accent. Faults in a
  warm warning shade. `RhythmStrip.css`: each position one glyph wide so beats line up row under row, a chord a
  group with a rule on its left, a start in the accent, held in the text colour, a rest muted. Tokens from
  `src/index.css` throughout but two colours it has no token for (a control's border at a stronger alpha, the
  warning shade), each with a comment. **Outside the Files line:** `Board.tsx`, `CandidateRow.tsx` and
  `RhythmStrip.tsx` each import their sheet, and `src/board/main.tsx` loads `../index.css` (the tokens) and the
  faces the sheets use (Rajdhani 700, Titillium Web 400, 600, 700), after `audioContextSetup`, still first; without
  them no sheet loads. **Look, in a live browser** (headless Chrome over the repo's `cdp-lib.mjs`, the dev server,
  `board.html` on Kryndara): at 1280 px and 1920 px, eight rows, the page's and every row's `scrollWidth` equal to
  its `clientWidth` (no sideways scroll), the picks on one line, each strip's five chords on one line; a Keep and a
  Love pressed and Play on row 2 show the filled marks and the playing row plainly; Tab walks the song box, the type
  select, Export, then each row's Play, three marks and note box, each with the 2 px accent ring (Replay, Previous
  and Next disabled on a fresh load, so skipped). Not seen: a row with faults (round 1 has none). First look fixed
  three things: the marks stretched to the dials' height, the dial grid left holes beside a long dial, and at
  1280 px a strip's fifth chord wrapped. No test (the test environment loads no stylesheet). `npx vitest run
  src/board` 167 passed; `npm run build:types` clean; `npm run lint` 0 errors (the same 4 warnings). task-reviewer:
  APPROVE, nits: the four files outside the Files line (named above); Titillium loaded without 700, so the pressed
  mark's bold fell to 600 (700 added); two colours with no token (each now has a comment). Again: APPROVE, nits: the
  four files (named); the centre's label asked Rajdhani for 500, which is not loaded, so it rendered bold (moved to
  the controls face at its own weight); the warning shade (commented).

**From the review of Tasks 15 to 21 (2026-12-23, `checkpoint-review`, fresh session): APPROVE, nothing required,
three considers and five nits, all taken on his word ("fix the considers and nits").** Consider 1: a storage that
throws on its write loses the marks made before, since `setMark` and `setNote` read the storage again on each press
(the Task 16 test shows it: the note's call hands back no mark), though the comment says they last the page's life.
Consider 2: a change of pick during a listen leaves it playing with no row marked and Replay off, and the new pick's
eight pinned songs are built on the main thread under the playing audio. Consider 3: the guard that keeps a superseded
listen's end from clearing the new row's playing mark (`now?.index === index`) survives its mutant. Nits: the dead
`picks.section` word; spec §1.6 and §5.1 not saying Previous and Next skip a faulty row; the Status line; the
`written` text built the same way in `Board.tsx` and its test (so the test passes by construction) and the section
read again by `exportRound`; two routes to one world key. Written as Tasks 21a to 21d; the spec and the Status line
are fixed in the commit that writes them.

- [x] **Task 21a: `boardMarks.ts`, `Board.tsx` — a mark is written over the board's own marks**

  **Description:** `setMark(storage, marks, where, mark)` and `setNote(storage, marks, where, note)` take the marks
  as they stand (Board's state) and work the new entry out from them, not from a fresh read of the storage; the
  result is written under the board's key as before, and handed back whether the write lands or not. `readMarks`
  stays the one read, on a page load. `Board` hands its `marks` in. The comment on a failed write says what is now so:
  the marks last the page's life.

  **Proof:** RED test — `src/board/boardMarks.test.ts`: with a storage whose write throws, a Keep on one candidate
  then a note on another, each handed the marks the last call gave, hand back both; on a sound storage the marks
  handed in, not the stored text, are what the new marks start from (a stored entry the board's marks lack is not
  brought back). The existing cases move to the new signature with their expectations.

  **Acceptance criteria:**
  - [x] A storage that throws on its write loses no mark made earlier in the page's life (spec §1.7).
  - [x] A reload (`readMarks` on the same sound storage) still shows every mark and note.
  - [x] Board's Keep still survives a remount (Task 20's test, unchanged).

  **Mutants:** read the storage in place of the marks handed in; drop the marks handed in on a failed write.

  **Verification:** `npx vitest run src/board/boardMarks.test.ts src/board/Board.test.tsx` passes.

  **Dependencies:** Task 20.

  **Files:** `src/board/boardMarks.ts`, `src/board/boardMarks.test.ts`, `src/board/Board.tsx`

  **Estimated scope:** XS

  **Done (2026-12-23), on `feature/listening-board-board`:** `setMark(storage, marks, where, mark)` and
  `setNote(storage, marks, where, note)` work the entry out over the marks handed in, write the result under the
  board's key, and hand it back whether the write lands or not; `marks` itself is not changed. `readMarks` is read
  once, in Board's state's first value; Board hands its `marks` in. The tests thread the marks through a `board(storage)`
  helper, as Board does, so Task 16's cases keep their expectations but one: "never throws when the storage itself
  does" now keeps the mark beside the note (the fix). New: the marks handed in, not the stored text, are what a mark
  is worked out over (a stored entry they lack is not brought back); a mark pressed again cleared from them; they are
  not changed; a refusing storage loses nothing; a second page load over stored marks keeps them. **Outside the Files
  line:** `Board.test.tsx` gains "keeps every mark made when the storage refuses its writes", since the Board wiring
  mutant (a fresh `readMarks` handed in) passes every other test; and Board's comment says the marks live in its state.
  **Named, not changed:** a second board open on the same storage no longer merges with the first's writes; each
  writes its own marks over the key (the spec's "not a fresh read"). RED first (21 failed, the old arity). Mutants:
  the storage read in place of the marks handed in (4 fail); a failed write handing back only the new entry (2 fail);
  Board handing `readMarks(storage)` in (1 fails). `npx vitest run src/board` 173 passed; `npm run build:types` clean;
  `npm run lint` 0 errors (the same 4 warnings). task-reviewer: APPROVE, nits: `Board.test.tsx` off the Files line
  (named above), the second tab (named above), Board's comment (reworded).

- [x] **Task 21b: `boardWorld.ts`, `Board.tsx` — a change of pick stops the listen**

  **Description:** `BoardWorld` gains `stopListen` (boardWorld.ts's, its first caller). Changing the song or the
  section type while a listen is playing (a row marked playing, its tail included) calls `world.stopListen()` before
  the new pick is worked out, so no candidate of the old pick sounds unmarked and the new pick's eight songs are not
  built under playing audio. With no listen playing (none played, or the last one ended) a pick stops nothing.

  **Proof:** RED test — `src/board/Board.test.tsx`: Play on row 3, then a change of section type calls the fake's
  `stopListen` once and leaves no row playing; a change of song likewise; a pick with nothing played, or after the
  listen's `onEnd`, calls it not at all. `src/board/boardWorld.test.ts`: `BOARD_WORLD.stopListen` is `stopListen`.

  **Acceptance criteria:**
  - [x] A pick during a listen stops it (spec §1.6).
  - [x] A pick with no listen playing stops nothing.

  **Mutants:** never stop on a pick; stop on every pick; leave `stopListen` off `BOARD_WORLD`.

  **Verification:** `npx vitest run src/board/Board.test.tsx src/board/boardWorld.test.ts` passes.

  **Dependencies:** Task 21a.

  **Files:** `src/board/boardWorld.ts`, `src/board/boardWorld.test.ts`, `src/board/Board.tsx`,
  `src/board/Board.test.tsx`

  **Estimated scope:** S

  **Done (2026-12-23), on `feature/listening-board-board`:** `BoardWorld.stopListen` and `BOARD_WORLD.stopListen`
  (boardWorld.ts's own, its first caller). `pick` calls `world.stopListen()` when `current?.playing` (a rejection
  logged), before the new song and type are set; `playing` holds through the tail until `onEnd`, so a pick in the tail
  stops too, and `dropWatch` clears the pending pause, so neither the pause nor the old `onEnd` runs after. A pick
  while a build is queued stops once that build has laid its watch (`stopListen`'s `building.then(stopNow)`); a Play
  at once after the pick chains its build on the same settled promise after the stop, so the stop never lands on the
  new listen. Tests, 5 in `Board.test.tsx` (the fake world gains a `stopListen` spy): a type change during a listen
  stops it once and leaves no row playing; a song change likewise; nothing played, nothing stopped; after `onEnd`,
  nothing stopped; two picks in a row stop once. `boardWorld.test.ts`'s wiring test names `stopListen`. RED first (4
  failed; the two "stops nothing" cases pass before and after). Mutants: never stop (the RED); stop on every pick (3
  fail); `current !== null` for `current?.playing` (1 fails, the after-`onEnd` case); `stopListen` off `BOARD_WORLD`
  (the wiring test's RED). `npx vitest run src/board` 178 passed; `npm run build:types` clean; `npm run lint` 0
  errors (the same 4 warnings). task-reviewer: APPROVE, nits: the guard on `end` is the row's index, so the same row
  number on a new pick, played while the old pick's build is still queued, has its playing mark cleared if that old
  build fails or lays nothing (before this task too; **taken into Task 21c**, below); the `BoardWorld` comment
  (reworded); "leaves no row playing" passes without the change, as `setCurrent(null)` was there (kept: the Proof
  names it).

- [x] **Task 21c: `Board.tsx` — a superseded listen's end leaves the new listen playing**

  **Description:** Widened from tests only by Task 21b's review: the guard on a listen's `end` asks for the row's
  index, so the same row number on a new pick, played while the old pick's build is still queued, is cleared when the
  old build rejects or lays nothing. Each Play is numbered (a counter Board keeps outside its state: a number worked
  out from `current` would start again after a pick clears it, and so meet the old listen's), and a listen's `end`
  clears the playing mark only when the listen marked is its own.

  **Proof:** RED test — `src/board/Board.test.tsx`: Play on row 3 whose build is held, then a change of pick and Play
  on row 3 of the new pick; the old build then rejects: the new row 3 is still playing (fails on the index guard).
  Green from the start, and kept: Play on row 3 held, then Play on row 4; row 3's build rejects, or lays nothing: row
  4 is still playing, and row 3 is not.

  **Acceptance criteria:**
  - [x] Both paths (a rejected build, a build that lays nothing) are covered.
  - [x] The same row on a new pick is told from the old pick's.

  **Mutants:** `end` clears whatever listen is current (the review's mutant, which survived); the guard back on the
  row's index (the new pick's case fails).

  **Verification:** `npx vitest run src/board/Board.test.tsx` passes.

  **Dependencies:** Task 21b.

  **Files:** `src/board/Board.tsx`, `src/board/Board.test.tsx`

  **Estimated scope:** XS

  **Done (2026-12-23), on `feature/listening-board-board`:** `current` gains `listen`, the Play's number from a
  `useRef` count (`listens`, one a mount; a ref, not state, as nothing renders it and a number from `current` would
  restart after a pick); a listen's `end` clears the playing mark only where `current.listen` is its own, keeping
  `index` and `listen` (`{ ...now, playing: false }`). Every other reader of `current` (Replay, the neighbours, the
  row's playing, Task 21b's pick guard) reads `index` or `playing` and is unchanged. Tests, 3, in `Board.test.tsx`
  under "a superseded listen's end", the fake's first listen held until the test settles it: on another row, the old
  build rejecting or laying nothing leaves row 4 playing and row 3 not (green before, as the task says); the same row
  3 on a new pick (a song change, the second Play checked to be under the new song) stays playing when the old build
  rejects (RED on the index guard). The failed build's log is silenced in a `beforeEach` and restored in an
  `afterEach`. Mutants: `end` clearing whatever is current (3 fail); the guard back on the index (1 fails). `npx vitest
  run src/board` 181 passed; `npm run build:types` clean; `npm run lint` 0 errors (the same 4 warnings).
  task-reviewer: APPROVE, nits: `console.error` restored after the assertions, so a failing case left it silenced
  (moved to `beforeEach`/`afterEach`); the Description's reason for the ref (reworded: the restart after a pick).

- [x] **Task 21d: `boardWords.ts`, `Board.tsx`, `boardWorld.ts` — the review's code nits**

  **Description:** The dead `picks.section` word goes. `Board` keeps the picked section from its own reading of the
  song (the centre's pinned song) and `exportRound` reads it from there, not from a second `songOf`. The Board test's
  export case checks `written` against the pin grammar's own writer (`pinFormOf`, chordWalk.ts) in place of the same
  template Board uses. `identity()`'s `worldKey` is `melodyWorldKey(getActiveLocaleId())`, the key the board's songs
  are read on, so the two cannot part.

  **Proof:** No new behaviour: a deletion, a move and a test made independent. Task 20's tests pass; the export case
  fails if Board's `written` leaves pin form (a mutant: roles joined by spaces).

  **Acceptance criteria:**
  - [x] Nothing reads `BOARD_WORDS.picks.section`, and it is gone.
  - [x] `exportRound` calls no `songOf`.
  - [x] One key for the world under `src/board/`.

  **Mutants:** `written`'s roles joined by spaces (the export case fails).

  **Verification:** `npx vitest run src/board` passes.

  **Dependencies:** Task 21c.

  **Files:** `src/board/boardWords.ts`, `src/board/Board.tsx`, `src/board/Board.test.tsx`, `src/board/boardWorld.ts`

  **Estimated scope:** XS

  **Done (2026-12-23), on `feature/listening-board-board`:** `picks.section` gone (nothing read it). Board's memo
  keeps `section`, the picked section of the centre's pinned song (`songOf(pins[0])`, a memo hit beside the readings'
  own call for candidate 1, the centre never faulty); `exportRound` reads it. A candidate changes no section's
  `written` or `passes` (`songFrom` takes them from the walks, the draws, the ending and the double; the candidate
  reaches only the styles, the tunes and the reserves), as the memo's comment says. The export case takes the
  exported `written` into `boardExport`'s input and checks `chorus:<written>` against `pinFormOf('chorus', …)`
  (chordWalk.ts), the pin grammar's own writer. `identity()`'s key is `melodyWorldKey(getActiveLocaleId())`, the key
  BOARD_WORLD reads the songs on; `worldKeyOf` leaves `src/board/`. Both routes read the current style's locale, so the
  key's value cannot change and boardWorld.test.ts's identity test passes either way (no behaviour, as the Proof
  says). Mutant: `written`'s roles joined by spaces (the export case fails; the old test, writing `-` itself, caught
  it too: the gain is a check tied to the pin grammar, not to a copy of Board's template). `npx vitest run
  src/board` 181 passed; `npm run build:types` clean; `npm run lint` 0 errors (the same 4 warnings). task-reviewer:
  APPROVE, nit: `BoardIdentity`'s comment on the key (now names `melodyWorldKey`).

**After Tasks 21a to 21d (2026-12-23), on his word ("take care of the concerns and nits"):** three items left open in
the report on them. Task 21a's write puts the board's own marks over the key whole, so a second board open on the
same storage loses the first's marks on its next write. `boardMarks.ts` and its test are not Prettier's shape (Task
16's and 21a's lines). And the review's FYI: the engine's song memo hits the song the board read only because
`pinOf`'s field order matches what `copyPin` hands back; a candidate written before `once` would make the live listen
build its song again. Written as Tasks 21e to 21g.

- [x] **Task 21e: `boardMarks.ts`, `boardMarks.test.ts` — Prettier's shape**

  **Description:** `prettier --write` on the two files; nothing else. A separate commit so Task 21f's diff shows only
  its change.

  **Proof:** No behaviour: `npx prettier --check` on both passes, and `npx vitest run src/board/boardMarks.test.ts`
  passes unchanged.

  **Files:** `src/board/boardMarks.ts`, `src/board/boardMarks.test.ts`

  **Estimated scope:** XS

  **Done (2026-12-23), on `feature/listening-board-board`:** line wraps only (39 lines in, 9 out: the three
  functions' signatures, `setMark`'s entry, five long test lines). `npx prettier --check` on both passes; `npx vitest
  run src/board/boardMarks.test.ts` 33 passed; `npm run lint` 0 errors (the same 4 warnings). No task-reviewer: no
  behaviour, and the diff is wraps alone.

- [x] **Task 21f: `boardMarks.ts` — a write keeps what another board stored**

  **Description:** `setMark` and `setNote` still hand back the marks handed in with the one entry changed (Task 21a:
  a refused write loses nothing). What they write is the stored marks (`readMarks`) with that one entry changed
  (spec §1.7), so whatever another board wrote under any other key stays as it wrote it, and a board's stale copy of
  that key never undoes it. A mark made while the storage refused stays the page's until it is next touched. The
  board's own marks are not given the other board's entries until a reload.

  **Proof:** RED test — `src/board/boardMarks.test.ts`: two boards on one storage, each read on an empty storage; the
  first marks candidate 2, the second candidate 5: the storage holds both, and the second's marks only its own. A
  board clearing its own entry leaves the other's. Two boards read over a stored Keep: the first changes it, then
  clears it, and the second's notes on another key never bring the old Keep back. A storage that refuses one write
  then takes the next holds only the entry written, while the page keeps both. Task 21a's "are what a mark is worked
  out over" case keeps its handed-back expectation; its storage expectation is the stored entry and the one written.

  **Acceptance criteria:**
  - [x] Two boards on one storage keep each other's marks under different keys (spec §1.7).
  - [x] A refused write still loses nothing (Task 21a's cases).
  - [x] The marks handed back are the board's own with the one entry changed.

  **Mutants:** write the handed-back marks (Task 21a's way); hand back the merged stored marks.

  **Verification:** `npx vitest run src/board/boardMarks.test.ts src/board/Board.test.tsx` passes.

  **Dependencies:** Task 21e.

  **Files:** `src/board/boardMarks.ts`, `src/board/boardMarks.test.ts`

  **Estimated scope:** XS

  **Done (2026-12-23), on `feature/listening-board-board`:** `writeEntry` hands back the board's marks with the entry
  changed, as Task 21a has it, and writes `readMarks(storage)` less that key, with the entry set where it is kept.
  `readMarks` sits outside the `try` (it never throws). **First built otherwise:** the first cut wrote the board's
  whole marks over the stored ones, so marks made while the storage refused would land on the next write; its review
  (CHANGES NEEDED) found that disagreed with spec §1.7 and let a stale second board write back an entry the first had
  changed or cleared under another key. Rebuilt as the spec says; the trade-off, a mark made while the storage refused
  saved only when its entry is next touched, is now in the code's comment, this Description and spec §1.7. Tests:
  Task 21a's "are what a mark is worked out over" stores the stored entry and the one written; "two boards on one
  storage", four: both kept, the second handed back only its own; one clearing its own leaves the other's; over a
  stored Keep, the first's Bin and then its clear survive the second's notes on another key; a storage refusing one
  write then taking the next holds only the entry written, the page both. RED first (3 failed, then the stale-copy and
  refused cases failed on the first cut). Mutants: the board's marks alone written (5 fail); the first cut's
  whole-marks merge (3 fail); `written` handed back (4 fail); the changed key kept in `stored`, so a clear is not
  written (4 fail). `npx vitest run src/board` 186 passed; `npm run build:types` clean; `npm run lint` 0 errors (the
  same 4 warnings). task-reviewer: CHANGES NEEDED (above); again: APPROVE, nits: `Board.test.tsx` in the working tree
  is Task 21g's (staged apart); the spec's clause on the trade-off (added); a `getItem` that throws while `setItem`
  works writes the one entry over nothing, wiping the stored rest (named, not changed: real storages throw on both or
  neither); a curly apostrophe in a title (straightened).

- [x] **Task 21g: `Board.test.tsx` — the pin a listen plays reads back with the same JSON**

  **Description:** Tests only. The engine keys its song memo on the pin's JSON (`songOf`), and `setSongPin` stores a
  copy (`copyPin`, which writes the candidate last). For every row, the pin Board hands `playAt`, set with
  `setSongPin(pin, true)`, reads back from `getSongPin()` as the same JSON, so the live listen's first read hits the
  song Board already worked out. The pin is cleared after.

  **Proof:** Test — green on its first run; the mutant is the proof it bites.

  **Acceptance criteria:**
  - [x] Every row's pin round-trips with the same JSON.

  **Mutants:** `pinOf` writes `candidate` before `once` (the case fails).

  **Verification:** `npx vitest run src/board/Board.test.tsx` passes.

  **Dependencies:** Task 21f.

  **Files:** `src/board/Board.test.tsx`

  **Estimated scope:** XS

  **Done (2026-12-23), on `feature/listening-board-board`:** one case, "hands playAt a pin that reads back from the
  engine as the same JSON, on every row": Play on all eight rows, then each pin handed to the fake `playAt`, set with
  `setSongPin(pin, true)`, reads back from `getSongPin()` as the same JSON; the pin cleared in a `finally`. Only
  `candidate` moved off last changes `copyPin`'s order (its rest keeps the others' order), so the case fails only on a
  reorder that would really miss the memo. The memo key's other parts agree too: the engine's `worldKey` is
  `worldKeyOf(locale.coordinates)` (AudioEngine's active world), as `melodyWorldKey` is, and both read
  `currentSongBands()` (named in the test's comment). Green on its first run, as the task says. Mutant: `candidate`
  before `once` in `pinOf` (1 fails). `npx vitest run src/board` 186 passed (the case was in the working tree for
Task 21f's count too); `npm run build:types` clean; `npm run
  lint` 0 errors (the same 4 warnings). task-reviewer: APPROVE, nit: the comment named one copy where `getSongPin`
  copies again (reworded); not traced by it, the memo key's world key (traced here, above).

- [x] **Task 21h: the board's band cut — the band 15% quieter under the tune, on the board only (spec §7.1, ruling 12)**

  **Description:** Crawford, 2026-12-23: "one of the backing companies is really piercing. Can we reduce non-melodies
  by 15%"; on the board only, 15% quieter to the ear. `busLifts.ts` gains `deepenSingerRoom(db, dev = DEV_TUNING)`:
  under the dev flag, a finite dB at or under 0 is kept, anything else (over 0, not finite) reads as 0, and outside
  it nothing changes. `singerRoomOf` adds the kept dB to `singerRoomDipDb(bandOut)`, so it reaches exactly the robots
  the room dips (not the singer, not an added part, nobody while nobody sings). It is the page's, not the world's:
  `clearBusLifts` keeps it. `boardWorld.ts` gains `BOARD_BAND_CUT_DB = 10 × log₂ 0.85` (about −2.34 dB) and
  `buildBoardWorld` sets it once, before the boot; `__resetBoardWorldForTest` sets it back to 0. A file outside the
  spec's §2 until ruling 12 (now listed there).

  **Proof:** RED test — `src/engine/audioEngine/busLifts.test.ts`: deepened by −2 dB, a band robot reads the room's
  dip less 2 dB for one and for three robots out; the singer, an added part and everyone with nobody singing read 1;
  with the dev flag off nothing changes; over 0, NaN and ±Infinity read as 0; `clearBusLifts` keeps it; 0 sets it
  back. `src/board/boardWorld.test.ts`: `BOARD_BAND_CUT_DB` is about −2.34; after `buildBoardWorld`, with a singer and
  one robot out, a band robot reads −3 dB plus `BOARD_BAND_CUT_DB`.

  **Acceptance criteria:**
  - [x] On the board, every robot the room dips sits `BOARD_BAND_CUT_DB` further down while the tune sounds.
  - [x] The app's room is unchanged: no caller outside `src/board/`, and nothing outside the dev flag.
  - [x] The cut survives a listen's teardown (`clearBusLifts`).

  **Mutants:** the cut added for the singer too; `clearBusLifts` resetting it; the dev flag not read; a positive dB
  kept; `buildBoardWorld` not setting it.

  **Verification:** `npx vitest run src/engine/audioEngine/busLifts.test.ts src/board` passes; `npm run
  build:types` clean; `npm run lint` 0 errors.

  **Dependencies:** Task 21g.

  **Files:** `src/engine/audioEngine/busLifts.ts`, `src/engine/audioEngine/busLifts.test.ts`,
  `src/board/boardWorld.ts`, `src/board/boardWorld.test.ts`

  **Estimated scope:** XS

  **Done (2026-12-23), on `feature/listening-board-board`:** as described. `singerRoomOf` adds the kept dB after its
  early return of 1, so only the dipped robots take it; `buildBoardWorld` sets it after the `built` guard, before the
  budget and the boot, while no singer is taken (every share 1, so no bus is missed: `takeSingerRoom` reads the cut
  before and after). Tests: busLifts, five (one and three out, the untouched three, dev off, over 0 / NaN / ±Infinity
  each from a cut of −2, kept by `clearBusLifts` and set back by 0); boardWorld, one (the constant about −2.34, and
  after the build a band robot at −3 dB plus the cut, the singer at 1). RED first (5 failed on the missing export, 1 on
  the missing constant). Mutants, each failing: the cut on the singer too (2 fail); `clearBusLifts` resetting it (1);
  the dev flag not read (1); a positive dB kept (1); `buildBoardWorld` not setting it (1). `npx vitest run
  src/engine/audioEngine/busLifts.test.ts src/board src/engine/AudioEngine` 1790 passed; `npm run build:types` clean;
  `npm run lint` 0 errors (the same 4 warnings). task-reviewer: APPROVE; nits taken: the bad-dB case starts each value
  from a cut of −2 (a mutant keeping the last value now fails), `clearBusLifts` moved to the board test's afterEach,
  busLifts' header and `clearBusLifts` comments name the kept cut; left: a check restating the constant's definition.
  Not done: a listen by ear (his, at Gate 2).

- [x] **Task 21i: singer B's raise — the added part lifted as singer A is, on the board only (spec §7.1, ruling 13)**

  **Description:** Crawford, 2026-12-23: "I want to hear both singer a and singer b, this is for the board"; asked,
  the same raise as A. `busLifts.ts` gains `liftAddedAsSinger(on, dev = DEV_TUNING)`, kept under the dev flag only,
  the page's and not the world's (`clearBusLifts` keeps it). With it on, `takeSingerLifts` lifts each robot on an
  added part by `singerLiftDb` from its own voice over the loudest robot of the band out (the robots out but for
  the singer and every added part, each read with `liftBelowSinger`), in place of the half lift and its hold under
  the singer. Singer A's lift is worked out as before. Off, the half lift stands, as in the app. `buildBoardWorld`
  turns it on with the band cut; `__resetBoardWorldForTest` turns it off.

  **Proof:** RED test — `src/engine/audioEngine/busLifts.test.ts`: on, the added part sits `SINGER_MARGIN_DB` over
  the loudest band robot as carried (singer A and the added part not counted among them); a loud added voice beside a
  quiet singer is not held under the singer (the half-lift case's world); singer A's lift is the same on and off; a
  quiet band leaves a voice already 3 dB over it at its floor lift; off (and with the dev flag off) the half lift
  stands; `clearBusLifts` keeps it on. `src/board/boardWorld.test.ts`: after `buildBoardWorld`, an added part sits 3
  dB over the loudest band robot.

  **Acceptance criteria:**
  - [x] On the board, singer B sits `SINGER_MARGIN_DB` over the loudest band robot, as singer A does.
  - [x] Singer A's lift and the app's half lift are unchanged.
  - [x] The raise survives a listen's teardown (`clearBusLifts`).

  **Mutants:** singer A counted among singer B's others; the hold under the singer kept; the dev flag not read;
  `clearBusLifts` turning it off; `buildBoardWorld` not turning it on.

  **Verification:** `npx vitest run src/engine/audioEngine/busLifts.test.ts src/board` passes; `npm run
  build:types` clean; `npm run lint` 0 errors.

  **Dependencies:** Task 21h.

  **Files:** `src/engine/audioEngine/busLifts.ts`, `src/engine/audioEngine/busLifts.test.ts`,
  `src/board/boardWorld.ts`, `src/board/boardWorld.test.ts`

  **Estimated scope:** XS

  **Done (2026-12-23), on `feature/listening-board-board`:** as described. Found first, by a throwaway probe (not
  kept): on Kryndara's song 1 chorus Drift Tide sings the tune and Tidal Rover, a freelancer, the harmony on all ten
  bars, so the added part is what he could not hear; it was never dipped (and is not cut by Task 21h) but took only
  half the singer's lift. In `takeSingerLifts`, with the flag on, the band is the robots out but for the singer and
  every added part, each read with `liftBelowSinger` as singer A's others are, and each added part takes
  `singerLiftDb(own, band, floor)`; singer A's `lifted` is worked out before, unchanged. In the plain test world (a
  0.5 harmony beside a 0.4 singer and a 0.7 band robot) the half lift's hold bound too: singer B now sits level with
  singer A. Tests: busLifts, seven (over the band; the singer not counted; not held under the singer; singer A
  unchanged; a voice already over the band keeps its floor lift; off and dev-off the half lift; kept by
  `clearBusLifts`); boardWorld, one (after the build, three hand-made voices, singer B at the band plus 3 dB). RED
  first (7 on the missing export; the board case 2 dB short on the half lift). Mutants, each failing: the singer in
  the band (1); the hold kept (3); the dev flag not read (1); `clearBusLifts` turning it off (1); `buildBoardWorld`
  not turning it on (1). `npx vitest run src/engine/audioEngine/busLifts.test.ts src/board src/engine/AudioEngine`
  1798 passed; `npm run build:types` clean; `npm run lint` 0 errors (the same 4 warnings). task-reviewer: APPROVE;
  nits taken: `takeSingerLifts`' docstring names the board path, a test title reworded; left: the board test's voice
  helpers repeat busLifts.test.ts's. Not done: a listen by ear (his, at Gate 2).

- [x] **Task 21j: the address pin's `cast` and `join` on the board (spec §7.1, ruling 14)**

  **Description:** Crawford, 2026-12-23: "add cast and join to the board". `boardWorld.ts` gains a pure
  `castJoinOf(pin)`, the `cast` and `join` of a pin as typed (each only where the pin has it; none for no pin), and
  `BoardWorld.castJoin`, `BOARD_WORLD`'s reading `castJoinOf(readSongPin(location.search, DEV_TUNING))`. `Board.tsx`
  reads `world.castJoin()` once a mount and `pinOf` puts it on every pin, before the candidate, so each listen and
  each reading is under it.

  **Proof:** RED test — `src/board/boardWorld.test.ts`: `castJoinOf` keeps `cast` and `join` and nothing else (not
  `song`, `section`, `sing`, a progression); a pin with neither, and no pin, give none; `BOARD_WORLD.castJoin` reads
  the address's `?pin=cast:two,join:harmony`. `src/board/Board.test.tsx`: with a world whose `castJoin` is `cast:
  two, join: harmony`, Play hands `playAt` a pin carrying both, the readings are worked out under that pin, and it
  reads back from `setSongPin`/`getSongPin` as the same JSON (Task 21g's case); with none, the pins are as before.

  **Acceptance criteria:**
  - [x] `board.html?pin=cast:two,join:harmony` plays every listen under that casting and join.
  - [x] No other part of the address pin reaches a listen.
  - [x] The pin still round-trips as the same JSON.

  **Mutants:** `castJoinOf` copying the whole pin; `pinOf` dropping the casting; the casting after the candidate
  (the round-trip fails); the readings worked out without it.

  **Verification:** `npx vitest run src/board` passes; `npm run build:types` clean; `npm run lint` 0 errors.

  **Dependencies:** Task 21i.

  **Files:** `src/board/boardWorld.ts`, `src/board/boardWorld.test.ts`, `src/board/Board.tsx`,
  `src/board/Board.test.tsx`

  **Estimated scope:** XS

  **Done (2026-12-23), on `feature/listening-board-board`:** as described; the board reads the address once a mount
  (`useMemo` on the world; spec §7.1 ruling 14 says so). Tests: boardWorld, two (`castJoinOf` keeps `cast` and `join`
  alone, a `join` alone, none for a pin without them or no pin; `BOARD_WORLD.castJoin` reads
  `?pin=section:3,cast:two,join:harmony` as the two); Board, two (with a world's `cast: two, join: harmony`: the export's
  call and every unfaulted candidate's reading under them, Play's pin the old one plus the two, the candidate last, the
  JSON round-trip; with none, the pin as before). The fake world gained `castJoin` and a `songOf` spy. RED first (2 on
  the missing export and member, the Board case on behaviour). Mutants, each failing: the whole pin copied (2); the
  casting dropped from `pinOf` (1); the casting after the candidate (1, the last-key check); readings without it (1).
  `npx vitest run src/board` 192 passed; `npm run build:types` clean; `npm run lint` 0 errors (the same 4 warnings).
  task-reviewer: APPROVE, the boot-time `?pin=` (the whole address pin is still the pin when `buildBoardWorld` boots
  its cold world, so its `pinFaults` warnings show) found PRE-EXISTING, never reaching a listen (each Play sets the
  board's pin and rebuilds the roster); nits taken: the readings' call count checked exactly, the spec's "once a page
  load" now "once a mount". Not done: a listen by ear (his, at Gate 2).

- [x] **Task 21k: each tune undeveloped and developed (spec §7.1, ruling 15)**

  **Description:** Crawford, 2026-12-23: "is it possible to add a developed version of each melody example for me to
  hear? perhaps an undeveloped one as well?"; asked, the tune's own development, busier against plain.
  - **The pin.** `SongPin` (`src/types/song.ts`) gains `develop?: 'plain' | 'busiest'`, never read from `?pin=` (the
    board sets it, as `once` and `candidate`). `copyPin` already carries it (a string in `rest`).
  - **The sung bars.** `SungWorld` (`songSingers.ts`) gains `develop?: 'plain' | 'busiest'`. In `sungBarsOn` a tune
    voice's position is 0 under `plain`, the pass's whole `tuneChanges(...).busy` under `busiest`, and
    `positionAtFullness(part.fullness, ...)` with none, as today. The harmony reads the tune singer's bar, so it
    follows; the counter-melody is untouched. `sungOnMeasure` (`AudioEngine.ts`) hands `getSongPin()?.develop` into the
    world it builds; `busyRun.ts` hands none.
  - **The board.** `CandidateRow` gains two buttons after Play, **Undeveloped** and **Developed** (words in
    `boardWords.ts`), disabled as Play is; `onPlay` takes the way (`'song' | 'plain' | 'busiest'`, `'song'` for Play).
    The playing status names the way when it is not the song's. `Board.tsx` keeps the way with the row playing:
    `pinOf` puts `develop` on the pin (after `cast` and `join`, before the candidate) for `plain` and `busiest`, none
    for `song`; Replay plays the row last played in its way, Previous and Next the neighbour in that way. The readings
    are worked out under the song's pin as now (a reading is the tune as written; `develop` changes no song).

  **Proof:** RED test — `src/engine/songSingers.test.ts` (Task 40's world): under `develop: 'plain'` the singer's bar is
  the tune at position 0 on every bar of the chorus at fullness 0, 25 and 100; under `busiest` at position `busy` at
  each; not vacuous (each differs from the fullness-led bar on some bar); the harmony beside a `busiest` tune is moved
  from the busiest bar. `src/engine/AudioEngine.test.ts` (`setupSung`): with the pin's `develop: 'busiest'`, the
  singer is heard on every chorus bar as the tune at a fullness of 100; with `plain`, at 25. `src/board/
  CandidateRow.test.tsx`: the two buttons call `onPlay` with their ways, Play with `'song'`; disabled with a fault; the
  status names the way. `src/board/Board.test.tsx`: Developed hands `playAt` the candidate's pin with `develop:
  'busiest'` before the candidate (the JSON round-trip, as Task 21g's case); Undeveloped `plain`; Play none; Replay
  and Next keep the way. `src/utils/debugParams.test.ts`: `?pin=` never sets `develop`.

  **Acceptance criteria:**
  - [x] Each row plays its tune three ways: as the song plays it, undeveloped (as written) and developed (busiest).
  - [x] Nothing else in a listen changes with the way: the band, the room, the casting, the readings, the export.
  - [x] `?pin=` on the app or the board never sets `develop`.
  - [x] The pin still round-trips as the same JSON.

  **Mutants:** `plain` read as the fullness's position; `busiest` read as `busy − 1` or the fullness's; the engine not
  handing the pin's `develop` in; `pinOf` dropping it; `develop` after the candidate; Replay forgetting the way.

  **Verification:** `npx vitest run src/engine/songSingers.test.ts src/engine/AudioEngine.test.ts src/board
  src/utils src/systems/busyRun.test.ts` passes; `npm run build:types` clean; `npm run lint` 0 errors.

  **Dependencies:** Task 21j.

  **Files:** `src/types/song.ts`, `src/engine/songSingers.ts`, `src/engine/songSingers.test.ts`,
  `src/engine/AudioEngine.ts`, `src/engine/AudioEngine.test.ts`, `src/board/boardWords.ts`,
  `src/board/CandidateRow.tsx`, `src/board/CandidateRow.test.tsx`, `src/board/Board.tsx`, `src/board/Board.test.tsx`,
  `src/utils/debugParams.test.ts`

  **Estimated scope:** S

  **Done (2026-12-23), on `feature/listening-board-board`:** as described. `sungBarsOn` reads the world's `develop`
  through one `positionOf(fullness)` for every tune voice; `wayPin` in `Board.tsx` puts `develop` on a played pin
  only, so the readings and the export are worked out under the song's pins as before. Tests: songSingers, four (plain
  and busiest each at a fullness of 0, 25 and 100 on all 24 chorus bars, each not vacuous; none, the fullness leads;
  the harmony moved from the busiest bar on the fuller pass); AudioEngine, one (under `setupSung`, `busiest` heard as
  the tune at 100 and `plain` at 25 on bars 12 to 43, each differing from the chorus's own fullness on some bar);
  CandidateRow, three new and two widened (the ways, disabled with a fault, the status naming the way; Play calls
  `'song'`; the button order); Board, three (the three pins, exact; `develop` between `join` and the candidate and the
  JSON round-trip; Replay, Next and Previous keep the way and the row names it); debugParams, one. RED first (sung
  bars 3 on behaviour; the engine case on a missing strike; row and board 9 on the missing buttons). The debugParams
  case passed on its first run, since the parser never knew the part: a guard, not a RED. Mutants, each failing:
  `plain` dropped (1); `busiest` as `busy − 1` (2); the engine not handing `develop` in (1); `develop` dropped from the
  pin (3); `develop` after the candidate (1); Replay as the song's way (1); Next as the song's way (1); the status
  always the song's (1); Play's pin carrying `develop: undefined` (2, after the review's nit). `npx vitest run src/board
  src/engine/songSingers.test.ts src/engine/AudioEngine.test.ts src/utils/debugParams.test.ts
  src/systems/busyRun.test.ts` 1096 passed (1095 after the review); `npm run build:types` clean; `npm run lint` 0
  errors (the same 4 warnings). task-reviewer: APPROVE; nits taken: this file added to the Files line, Play's pin
  checked with `toStrictEqual`, a readings case dropped (worked out before any press, it could not fail); left: line
  lengths over Prettier's width in `songSingers.ts`, `AudioEngine.ts` and a `Board.tsx` comment (lint passes; those
  files already hold such lines). Not done: a look at the row's three buttons in the browser and a listen by ear (his,
  at Gate 2).

### GATE 2: a round on Hymn — STOP, his listen (spec §5.2, gate 2)
- [x] `npm run build:types`, `npm run lint`, `npm test` clean.
- [ ] Crawford runs round 1 on Kryndara's song 1 chorus: listens to the eight, marks them, exports.
- [x] **The eight differ audibly** (his call). If they do not, round 1's ranges are widened (a change to Task 14's
      file, its test still passing) and he listens again.
- [ ] **A reload replays each one the same** (his call, on two or three of them).
- [ ] He hands Claude the export. Nothing after this line is started until he has.

**Results (2026-12-23, after Task 21k):** the full `npm test` after Task 21k: 17,625 passed, exit 1 from the
onTaskUpdate worker timeout alone (backlog 66); types and lint clean. He listened to round 1 on Kryndara's song 1, the
verse as well as the chorus: **the eight differ audibly**, and he is happy with the board. No marks, no export, no
reload check ("won't be able to listen for a while"). His verdict in words: the one tune he did not like was the
verse's candidate 2, "the unsyncopated quarter notes that just did steps ... it's almost ONLY walks on down beats",
and "i don't mind walks". Read from the board's code, that tune paired `walk` with `short-short-long` in both A and B
(every note on a beat) and stepped about 73% of the time. His ruling: the rhythm rule (an idea's two cells include at
least one with a note off the beat) is phase 3's tune-maker code, not the board's, written in
`docs/ideas/audio-overhaul/03-tune-styles.md` on `docs/audio-overhaul-phase3-notes` (3205f681). **On his word ("write
round 2 and the docs now"), his words stand in for the export: Task 22 rests on them, and Tasks 23 and 24 are written
before an export exists.** Left open: the reload check and an export, both his, at any later listen.

- [x] **Task 22: `rounds/hymn-02.ts` — the next round, from his export**

  **Description:** Claude reads his export (the dials, the readings and the verdicts), writes what the kept and
  loved tunes did that the binned ones did not, and proposes `src/board/rounds/hymn-02.ts`: new centres and
  narrower ranges, each with a one-line reason in a comment. Added to `ROUNDS`. He rules on the proposal; Hymn's
  record in `TUNE_STYLES` does not change whatever he rules (intent, Q1).

  **Proof:** Read — his review of the proposal against his own marks. Task 14's test covers the new file (its
  centre and its ranges' ends have no fault).

  **Acceptance criteria:**
  - [ ] The proposal names, for each dial it moves, what in the export it rests on (spec §5.2, the third point).
  - [ ] `npx vitest run src/board/rounds/rounds.test.ts` passes with round 2 in `ROUNDS`.
  - [ ] `src/data/tuneStyles.ts` is not touched.

  **Mutants:** None new (Task 14's test).

  **Verification:** `npx vitest run src/board/rounds/rounds.test.ts` passes; the board shows round 2.

  **Dependencies:** Gate 2.

  **Files:** `src/board/rounds/hymn-02.ts`, `src/board/rounds/index.ts`

  **Estimated scope:** S

  **Done (2026-12-23):** built from his Gate 2 words, not an export (Gate 2's Results), on his word "write round 2
  and the docs now". Round 2 moves one dial, `moveOdds`: centre `[0.3, 0.1, 0.3, 0.15, 0.15]` (0.05 off each step
  onto each skip, steps 0.7 to 0.6), spread 0.15 to 0.1. It rests on the one tune he binned, verse candidate 2, which
  stepped 73% of the time on on-beat-only cells; the rhythm half is phase 3's rule (his ruling), so the step half is
  the one part a round can reach, and round 2 asks whether fewer steps on the same cells are heard as less plain.
  Every other dial keeps round 1's centre and range, each commented "no mark rests on it": with no marks there is
  nothing to narrow around. **Departure from the description:** no "narrower ranges" but the one, since nothing in
  his words points at another dial. **Consequence to rule on:** candidate 1 is round 2's centre, so the board no
  longer plays today's Hymn tune as candidate 1 (the board shows the newest round only; round 1 stays in `ROUNDS`).
  Round 2's eight on Kryndara's song 1 (`worldKey` `12:68`, place 1), printed by a scratch script outside the repo;
  the moves are the same for the chorus and the verse (the draws are keyed by round and number, the stream by type):

  | # | moveOdds (down, same, up, skip down, skip up) | steps |
  |---|---|---|
  | 1 | .30 .10 .30 .15 .15 | .60 |
  | 2 | .29 .04 .36 .23 .08 | .65 |
  | 3 | .32 .04 .27 .18 .19 | .59 |
  | 4 | .31 .16 .28 .11 .15 | .59 |
  | 5 | .33 .10 .25 .15 .18 | .58 |
  | 6 | .27 .14 .31 .14 .15 | .58 |
  | 7 | .25 .16 .29 .16 .13 | .54 |
  | 8 | .29 .20 .27 .10 .14 | .56 |

  Round 1's eight drew steps from .54 to .74, five of them at .68 or more (its checkpoint table); round 2's top out
  at .65. Every candidate has no fault. `npx vitest run
  src/board` 10 files, 201 passed (Task 14's tests run round 2's centre and all its corners); `npm run build:types`
  clean; ESLint and Prettier clean on both files; `src/data/tuneStyles.ts` untouched. **Accepted as written by
  Crawford (2026-12-23, "accept round 2")**, candidate 1 no longer today's Hymn tune included. Not done: a look at the
  board showing round 2 in a browser.

---

### Phase 7: Docs (`docs`)

- [x] **Task 23: `docs/LISTENING_BOARD.md`, `docs/reference/tune-board/README.md` — how the board is used**

  **Description:** `docs/LISTENING_BOARD.md`: the address and the dev server; the picks; what a round, a candidate,
  the centre, a mark and a reading are; how a listen is played and ends; the export's fields with one real example
  (from his Gate 2 export, trimmed); how an agent writes the next round file and where; what the board ignores (a
  link's `s=`, phones); that its strings are outside the content layer (ruling 4); what was learned at Gate 1 about
  the dock's silence. `docs/reference/tune-board/README.md`: one paragraph on what goes in the folder (ruling 5b).
  His Gate 2 export is saved there if he wants it kept.

  **Proof:** Read — human review. No test file.

  **Acceptance criteria:**
  - [ ] Every function, file and field named is spot-checked against the shipped source.
  - [ ] An agent with this doc and an export, and nothing else, could write a round file.

  **Mutants:** None (no test).

  **Verification:** Manual review; every documented name checked against the code.

  **Dependencies:** Task 22.

  **Files:** `docs/LISTENING_BOARD.md`, `docs/reference/tune-board/README.md`

  **Estimated scope:** S (docs only)

  **Done (2026-12-23):** written on his word "write round 2 and the docs now", before any export. **Departure:** the
  export example is not from his Gate 2 export (none was made): it was made by the board's own functions
  (`candidatesOf`, `songOf`, `sectionTune`, `tuneReading`, `setMark`, `setNote`, `boardExport`) in a scratch test,
  deleted after, for Kryndara's song 1 verse on round 1 under Classic, with candidate 2 marked `bin` by hand to stand
  for his words; the doc says so. Trimmed to two candidates. Nothing is saved in `docs/reference/tune-board/`; its
  README says why. Every function, file, field and constant named was read in the source: `boardSearch`,
  `newestRound`, `BoardRound`, `RangeOf`, `candidatesOf`, `candidateFaults`, `BOARD_MARKS_KEY`, `markKey`,
  `tuneReading`, `IdeaReading`'s fields, `playAt`'s four steps, `setSongPin`, `BOARD_TAIL_SECONDS`,
  `BOARD_BAND_CUT_DB`, `deepenSingerRoom`, `liftAddedAsSinger`, `buildBoardWorld`, `fadeHome`, `reportLine`'s
  format (the docking states print lower case), `boardExport`, `exportFileName`, `BOARD_WORDS`. Proof: a human read
  (his), not done yet.

- [x] **Task 24: `SONG_SYSTEM.md`, `CLAUDE.md`, `roadmap.md` — the pin's new parts and the pointers**

  **Description:** `docs/SONG_SYSTEM.md`'s section on the developer's pin gains `candidate` and `once`: what each
  does, that the board sets them and the address cannot, and (Tasks 3a, 3b) that a break under `once` records the
  section it follows, holds its last chord and is faded only after a master fade's ending chorus. `CLAUDE.md`'s reference list gains one line for
  `docs/LISTENING_BOARD.md`, and its `SONG_SYSTEM.md` line names the two parts; **the CLAUDE.md edit is ask-first
  (spec §3): Claude shows him the two lines and waits.** Roadmap 106's entry is brought up to "what shipped".

  **Proof:** Read — human review. No test file.

  **Acceptance criteria:**
  - [ ] `SONG_SYSTEM.md` names `setSongPin`, `pinnedCandidate`, `pinnedOnce`, `Song.candidate` and
        `LaidSection.after` as shipped.
  - [ ] CLAUDE.md changes only by the lines he approved.
  - [ ] Roadmap 106 says what shipped and what waits (the room's dials, phase 4).

  **Mutants:** None (no test).

  **Verification:** Manual review; every link opened once.

  **Dependencies:** Task 23.

  **Files:** `docs/SONG_SYSTEM.md`, `CLAUDE.md`, `docs/todo/roadmap.md`

  **Estimated scope:** S (docs only)

  **Built but for CLAUDE.md (2026-12-23):** on his word "write round 2 and the docs now". `SONG_SYSTEM.md` gains "The
  parts the listening board sets (roadmap 106)" under the pin: `once` (`pinnedOnce`, `nextPlace`, `LaidSection.after`,
  `heldSection` read by `chordAt` and the `?debug` chord line, `faded` only with no `after`), `candidate`
  (`pinnedCandidate`, `TuneCandidate`, `Song.candidate`, `songStyles`, `tunesFor`, the memo key
  `candidate:<key>@<stream>`, the style handed to `relanded`, `tuneWindowOf`, `tuneBar`, `counterBar` and
  `sectionNeeds`, the `pinFaults` line) and **`develop`, which this task's description predates** (ruling 15,
  `SungWorld.develop`, `sungBarsOn`); `setSongPin`, `pinnedOnce`, `pinnedCandidate` and `heldSection` added to its
  "Where it lives" table. **Also, off the Files line:** `docs/MELODY_SYSTEM.md`'s `tuneBar` and `counterBar`
  signatures gain the style (left for this task by Task 8a's Done line). Roadmap 106's head says what merged and what
  waits, with "What shipped" and "Open" (the room's dials for phase 4, his Gate 2 boxes, the rhythm rule for phase 3,
  the cold boot world's pin). Every name read in the source; every link checked to resolve. **CLAUDE.md is not
  touched:** the two lines are shown to him and wait for his word (spec §3); the SONG_SYSTEM line would name three
  parts, not two, since `develop` came after the plan. Proof: a human read (his), not done yet. **His ruling
  (2026-12-23): "leave CLAUDE.md"**: neither line is added, so CLAUDE.md changes by no line, as the criterion asks.

### Checkpoint B: Complete — STOP, his PR
- [x] `npm run build:types`, `npm run lint`, `npm test`, `npm run build` all clean.
- [x] Look: `dist/` holds no `board.html` and no chunk from `src/board/`.
- [x] Look: the app on a preset link starts and sings as before.
- [ ] `checkpoint-review` run on Tasks 12 to 24 in a fresh session; its findings acted on or answered. (Not recorded
      before the merge; the slice merged on his word.)
- [x] The intent's three success points are each ticked at Gate 2, or the one that is not is named here.
- [x] Any look not done in a live browser is named here, never skipped in silence.
- [x] His PR of `feature/listening-board-board`. (Merged via PR #716, 2026-12-24; archived the same day at his word.)

**Results (2026-12-23, at `36821d2c` plus this file's rulings, on his word "run Checkpoint B"):** `npm run
build:types` clean; `npm run lint` 0 errors (the same 4 warnings); `npm run build` clean (the old chunk-size warning).
Full `npm test`: 410 files, 17,628 passed, 1 skipped, 0 failed; exit 1 from the onTaskUpdate worker timeout alone
(backlog 66), named by a second run under the default reporter, as the JSON reporter omits unhandled errors. `dist/`
holds `index.html`, `favicon.svg`, one JS and one CSS file; no `board.html`, and no file in it contains "Listening
board", "tune-board", `candidatesOf` or `BOARD_TAIL`. App look: Vite on :5241, headless Chrome over
`scripts/perf/powered-world.mjs`, `?debug&seed=kr1nd4ra&x=12&y=68` unpinned, powered on and its overlay read each
second for 80 s: song 0's intro, chorus intro, then Solar Tide sings the chorus from about 56 s by the script's clock
(53 s at earlier looks, read with a different start-up and step), Azure Seeker on the harmony from the chorus's second
pass; 0 page errors. A board look on the same server: `board.html` opens on Kryndara's parts, shows `hymn round 2`, 8
rows, candidate 1's moves at round 2's centre, 0 page errors.

- **The intent's success points:** (1) the eight differ audibly: ticked at Gate 2. (2) A reload replays each
  candidate the same: **not checked** (his, at a later listen). (3) An agent can read the export and write a sensible
  next round: **not shown from an export**, as none was made; round 2 was written from his words and accepted
  (Task 22), and `docs/LISTENING_BOARD.md` says how one is written from an export.
- **Looks not done in a live browser:** both looks above were headless Chrome, not muted (withPoweredWorld does not
  forward Chrome flags) and unheard; no Play, Undeveloped or Developed was pressed by Claude (his Gate 2 listen pressed
  them by ear); no look at the board after Task 21k's buttons beyond the rows' count and round label.
- **Not run: the checkpoint-review of Tasks 12 to 24**, which asks for a fresh session; his to start.

## Risks and Mitigations

| Risk | Impact | Mitigation |
|---|---|---|
| With no scene mounted the work loop never marks a homebound robot `'charging'`, so it keeps playing and the board is not what a world plays | High | Seen in Task 7's report; ruling 6 (2026-12-22): the board fades a robot sent home on its bar line itself (Task 7e); Gate 1 (2026-12-22) heard a clean stop on the bar line |
| A listen's rebuild (12 robots, their voices) makes each Play slow | Medium | Task 7 logs the wait; Gate 1 (2026-12-22) ruled 0.33 to 0.37 s fine |
| An engine reader looks a candidate's style up by its id (`relanded`, the octave placement), so it reads Hymn's numbers or throws | High | Found while building Task 8; Task 8a hands the style from the song (spec §1.3) |
| `songFrom` reserves for one tune and `sectionTune` reads another, so a singer sings outside its chord | High | Task 11's property test over twenty worlds and three styles; Task 8's "deep-equal" criterion |
| A candidate reads another's memo entry after a round file is edited (hot reload keeps the memo) | Medium | The key is a hash of the candidate's values (Task 13) and is in `tunesOf`'s key (Task 9); the pin's JSON is already in `songOf`'s |
| A nudged style the maker writes badly from (endless redraws, every idea `flat`) | Medium | `candidateFaults` (Task 12), the ranges'-ends test (Task 14), `flat`, `low` and `redraws` shown on the row (Task 19) |
| The eight sound alike, so a round teaches nothing | Medium | Round 1's ranges are wide on purpose; the round's checkpoint prints the eight's dials; Gate 2 widens and repeats |
| The board writes the app's local storage (the heard-a-world flag, the session store) from the same origin | Medium | Task 5 avoids `coldStart` and tests that the flag is not written; Task 16 tests the board's own key |
| `setSongPin` or the pin's new parts reach a production world | Low | `setSongPin` is a no-op outside `DEV_TUNING` (Task 2); `readSongPin` gives null outside it already; nothing imports `src/board/` |
| Board code reaches the app's bundle through a shared import | Low | Nothing outside `src/board/` imports it (a Read at each checkpoint) and the `dist/` look |
| The tail's pause lands after the break, in the next song | Low | Task 6's test holds `BOARD_TAIL_SECONDS` under `GAP_SECONDS` |
| `tuneSweep.ts` drags harness-only code into the page | Low | Its imports were read (2026-12-21): engine and data modules only; Task 15's test runs it under jsdom |

## Open Questions

Carried from the spec's §7.1. All eleven are ruled; the two that came back by their own ruling (6, 8) are closed.

1. The band's notes under a candidate. **Resolved:** the song is rebuilt for each candidate (Tasks 8, 11).
2. Which dials round 1 moves. **Resolved:** the seven sets of odds, `window`, `aHeadroom`, `spanMin`; cells and
   families whole (Tasks 13, 14).
3. The other two tunes. **Resolved:** the song's own style, their own streams (Tasks 8, 9).
4. The board's strings. **Resolved:** `src/board/boardWords.ts`, outside the content layer (Task 18).
5. Candidate 1 and where exports go. **Resolved:** the centre on the world's own stream (Task 13);
   `docs/reference/tune-board/` (Task 23).
6. The dock's silence with no scene. **Resolved 2026-12-22:** robots sent home were not silenced; the board fades
   each on its bar line itself, no scene mounted (Task 7e); on the bar's last sixteenth (Task 7f); heard clean at
   Gate 1.
7. How a listen ends. **Resolved:** `once`, then a pause four seconds on (Tasks 3, 6).
8. The rebuild's wait. **Resolved at Gate 1 (2026-12-22):** 0.33 to 0.37 s, fine as it is; the rebuild stays.
9. A later, fuller pass. **Resolved:** not in this phase.
10. Gates and PRs. **Resolved:** two PRs, Checkpoints A and B, each after its gate.
11. The roadmap entry. **Resolved:** Task 1.

New in this plan, both ruled by Crawford on 2026-12-21: **keep both tasks.**

12. **Task 11 is a test with no code change of its own.** It is the guard on ruling 1, shown red by a mutant and
    not by a missing feature. If he would rather it be acceptance criteria on Task 9, the two fold together.
13. **Task 22 is Claude's proposal for round 2, inside this phase,** because the intent's third success point is
    "an agent can read the export and write a sensible next round file". If he would rather the phase close at his
    export, Task 22 leaves and Task 23's example comes from round 1 alone.
