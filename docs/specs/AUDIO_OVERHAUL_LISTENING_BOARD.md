# Phase Spec: Audio overhaul phase 2 — the listening board (roadmap 106)

> **Execution Commands**
>
> - Type check: `npm run build:types` (`tsc --noEmit`)
> - Lint: `npm run lint`
> - Focused tests: `npx vitest run src/board src/engine/songSingers.test.ts src/engine/songForm.test.ts src/utils/debugParams.test.ts`
> - Unit tests: `npm test`
> - Build check: `npm run build`
> - Dev server: `npm run dev`, then the board at `http://localhost:5173/trace-atlas/board.html`

**Status: shipped and archived, 2026-12-24.** Both slices are merged (PRs #715 and #716); Gate 1 passed by ear,
Gate 2 part run (the eight differ audibly; no export), Checkpoint B's checks passed; roadmap
[106](../todo/archive/roadmap-archive.md#106-the-listening-board-one-section-played-eight-ways-marked-keep-bin-or-love-and-exported)
is archived. What is left stands on roadmap 106's stub. The history follows.

**Status, as it went: written 2026-12-21 from the confirmed intent
[docs/intent/audio-overhaul-listening-board.md](../intent/audio-overhaul-listening-board.md) (`interview-me`,
2026-12-21). Approved by Crawford on 2026-12-21, its eleven questions ruled each as recommended (§7.1). Nothing is
planned, nothing is built.** Phase 2 of [the audio overhaul](../intent/audio-overhaul.md),
[plan.md](../todo/plan.md) Stage 9, roadmap 106. §1 is written to the rulings.

**Where the facts come from.** Everything marked **(code)** was read on 2026-12-21 on `docs/listening-board-intent`
(`main` at PR #713), with the file and function named. Where the code differs from the intent's account of it, §1.1
says so under "Where the intent is off". Nothing in this spec is measured, and nothing was run.

**No guardrail is relaxed.** Two CLAUDE.md lines are close enough to name (§7.1, Q4 and Q6): the content-layer rule,
which is written for user-facing text, and "what a world would play", which the dock's silence makes harder than the
intent knew. Neither is written around; both are his to rule.

**The words.** The song form's, the singer's and the groundwork's stand (a section, a pass, a place, a style, a
character, a cell, an idea, a family, the pin). This spec adds these:

- **The board** is the dev-only page.
- **A dial** is one field of a style record (`TuneStyle`) that a round may move: a number, or a set of odds.
- **A round** is one committed file: a style, a round number, and for each dial it moves, a centre and a range.
- **A candidate** is one of a round's eight: a whole style record (the round's style with its dials moved) and a
  stream name its tune is written on.
- **The centre** is candidate 1: the round's centre values, unmoved.
- **A mark** is Keep, Bin or Love on a candidate, with an optional note.
- **A reading** is what a candidate's tune did, measured from the tune itself.
- **A listen** is one press of Play: one section, once.

---

## 0. Scope check

One roadmap number, six modules. Four are testable apart; the page and the listen meet in the browser and are proved
by ear.

| Module id | What it is | Depends on |
|---|---|---|
| `probe` | A world built on a plain page with no scene, playing one pinned section of its song as shipped, once, then silence. No candidate, no board. It answers what §7.1's Q6 and Q7 cannot answer from reading | — |
| `candidate` | The pin carries a candidate; the song's chosen tune type is written in it; every reader of the song's tunes reads the same writing | — |
| `round` | The round file's type, one round for Hymn, and the function that makes eight candidates from a round | `candidate` |
| `reading` | What a tune did, as plain data, from the tune sweep's own readers | `candidate` |
| `board` | The page: the picks, the eight rows, Play / Replay / Previous / Next, the marks, the export | `probe`, `round`, `reading` |
| `docs` | SONG_SYSTEM.md's pin parts, a short `docs/LISTENING_BOARD.md`, CLAUDE.md's reference line, the roadmap entry and plan.md's Stage 9 line | all |

Build order: `probe` and `candidate` first, in either order; then `round` and `reading`; then `board`; `docs` last.
`probe` goes first in the plan because it can change the shape of `board` (§7.1, Q6).

---

## 1. Overview & Claude Explanation

A dev-only page plays one section of one song of a world eight ways. The eight differ in how the singer's tune was
written: each is the round's style with some of its numbers moved inside a range. Crawford marks each, exports the
marks with what each tune did, and an agent edits the next round's file. The page uses the app's own stores, spawn
path, lifecycle and engine, and reaches them through the developer's pin, which every one of them already reads.

### 1.1 Today (code)

**The pin is already the one seam every reader shares**

- `SongPin` (`src/types/song.ts`) is read at boot from `?pin=` by `readSongPin(search, dev)`
  (`src/utils/debugParams.ts`), which gives `null` unless `dev` is true (`DEV_TUNING`, `import.meta.env.DEV`). It is
  kept in the module variable `SONG_PIN`; `getSongPin()` hands a copy. Nothing sets it after boot.
- `getSongPin()` is read by the spawn (`spawnInitialRoster`, `src/systems/spawnSystem.ts`), the lifecycle tick
  (`tickRobotLifecycle`, `src/systems/robotSystems.ts`), the engine (`sectionOn` and `readOn`,
  `src/engine/AudioEngine.ts`), the HUD (`src/components/debug/hudLines.ts`) and `Robot.tsx`.
- The pin already opens a world on any song and section: its `song` and `section` parts, read by `pinnedSong` and
  `pinnedSection` (`src/engine/songPin.ts`) and laid by `openingPlace` and `generateSongStart`.
- `songOf(worldKey, songIndex, pin, bands)` (`src/engine/songForm.ts`) memoises on the world, the slot, the bands and
  **the pin's JSON**. `layingOf` keys the laid-section memo on the pin too. So a song under a different pin is
  already a different song to both memos.

**How a tune reaches a song**

- `songFrom` (`songForm.ts`) writes the tunes first: `tunesOf(where, tuneWritten, songStyles({ character, sections:
  plans }))`, with `character` the literal `'hymn'`. Then `sectionNeeds` gives each section the notes its tune needs
  and `sectionOf` builds its chords with those reserved. A different tune can change a section's back slots.
- `tunesFor` (`src/engine/songSingers.ts`) writes verse, chorus and bridge in that order, each on the stream
  `<world>:song:<placeName(place)>:tune:<type>`, each avoiding the busy cell of the ones before (`taken`).
- `tunesOf` memoises on the world, the place, and each type's written progression with its style's `id`.
- `songStyles(song)` reads each type's style from `styleOf(sectionCharacter(song, first))`. `sectionTune`,
  `isSungBar` and `sungBarsOn` reach the tunes only through `songTunes(worldKey, place, song)`: the song is their one
  source for what style a tune was written in.
- `writeTune(written, style, stream, taken)` (`src/engine/tuneMaker.ts`) is pure; its random numbers come from
  `alea(stream)`. An idea under the style's `spanMin` is drawn again up to `TUNE_REDRAWS_MAX` (20) times, then kept
  with `flat`; a B whose peak is not over A's is kept with `low` the same way.

**Building and starting a world**

- `bootWorld(localeId)` (`src/systems/worldBoot.ts`) is what `OceanScene`'s mount effect runs once a page load:
  `initializeLocale` (the district, `spawnInitialRoster`, the companies, the aspect deal), then the link's payload
  applied where the address held one. The stores read the link (`seed`, `x`, `y`, `theme`, the aspect picks, `s`;
  `WORLD_LINK_PARAMS` in `src/utils/worldLink.ts`) at module load; with none they roll a random world.
- `powerController.coldStart()` (`src/systems/powerController.ts`) starts the audio (`AudioEngine.start`, the tempo,
  `reRegisterAllRobotsAudio`) and then `startLocaleSystems` (`src/systems/worldTransition.ts`): the lifecycle tick,
  the work loop, the station fades and the swells. `powerOnSequence` awaits the off screen's fade first.
- `tearDownPausedWorld` (`worldTransition.ts`, not exported) stops those four and calls `AudioEngine.killAll()`,
  which also resets the BeatClock to measure 0.
- `stepSong` (`songForm.ts`) lays the next section when a section's bars run out (`nextPlace`). A place one past a
  song's last section is its break, nobody out (`laySongAt`'s own account).

**The dock's silence needs the work loop**

- A robot is silent in the station only when it is `Docked` or `Undocking` **and** its `activity` is `'charging'`
  (`isDockMuted`, `src/utils/robotAudibility.ts`). The spawn writes `activity: 'charging'` for a docked robot and
  `'exiting'` for an active one (`spawnRobot`, `spawnSystem.ts`).
- `activity` is otherwise written by the work loop (`src/systems/workLoop.ts`), which is "the visual side of a
  robot's working life, on wall-clock time": a robot going home is `'returning'`, then `'entering'`, and becomes
  `'charging'` when the station fade system's tick calls `enterOnBar`. Whether that sequence completes with no robot
  body mounted was **not** established by reading.
- `probe` showed it does not (plan Task 7): with no body a robot sent home reaches `Docked` with `activity` still
  `'exiting'`, so it is neither faded nor muted. §7.1, Q6 has the ruling.

**What reads a tune**

- `tuneRow(type, tune, section)` and `readIdea(tune, letter)` (`src/systems/tuneSweep.ts`) are exported and pure.
  A row holds each idea's two cells, its kind, its notes (chord, slot, length, name, height), its two landings and
  their tones, each chord's eight positions (a note, held, or a rest), its lowest and highest note, its span, and
  `flat`, `low`, `redraws` and `swap`. A reading holds its moves by size (step, repeat, skip, wider), the heard leap,
  the shift, an `again` idea's start, and the variation's kind.
- `tuneChecks` reads `styleOf(tune.style)`: a tune's style **by its id**. A candidate with the id `hymn` and other
  numbers would be checked against Hymn's shipped ones. `tuneRow` reads no style. `readIdea` reads one number of it
  by its id, which the first reading of this section missed (found while building plan Task 15, 2026-12-23): its
  variation is found by asking whether one note moved a step makes the last statement clean, and that asks where a
  moved idea's second phrase may start, `styleOf(tune.style).leapSteps` (`bareStartProblem`, reached through
  `variationOf`, `stepProblems` and `startProblem`). A candidate's variation is so read against Hymn's `leapSteps`,
  which is its own while a round moves no `leapSteps` (§7.1, Q2). A round that moved them would first have this read
  take the style handed in, as Task 8a did for the engine's two readers.
- Two engine readers look the style up by its id too, which the first reading of this section missed (found while
  building plan Task 8, 2026-12-22): `relanded` (`tuneMaker.ts`), which works an outro's landings out again on its own
  last chord, reached from `sectionTune` and from `sectionNeeds` inside `songFrom`; and `tuneWindowOf`
  (`tuneMaker.ts`), which `octaveShift` (`tuneBars.ts`) reads to place a tune in a singer's range, on every sung bar
  (`tuneBar` with a singer) and in the counter-melody (`counterBar`). Under a candidate named `hymn` both would read
  Hymn's window; under an id the table lacks both throw. §1.3 has them take the style from the song (plan Task 8a).

**The page and the rules on strings**

- The app is one page: `index.html` names `src/main.tsx`, which imports `./engine/audioContextSetup` first and renders
  `App`. `vite.config.ts` sets `base: '/trace-atlas/'` and no build input, so a build takes `index.html` alone.
- The content-layer ESLint rule covers `src/components/**` and `src/data/**` (`eslint.config.js`). Its message and
  CLAUDE.md both say "user-facing text".
- Local storage is used by `sessionStorageEngine.ts`, `audioStore.ts`, `deviceFlags.ts`, `sessionDiff.ts` and
  `sessionConfig.ts`.

**Where the intent is off**

- "The song, its chords' walk, its band … are the same" between the eight. The walk and the band's cast are. The
  chords' back slots follow the tune (`sectionNeeds`), so the notes the band may play can differ a little. The intent
  lists this as its open question 1; §1.3 takes the rebuild (§7.1, Q1).
- "The world's twelve robots are built … for the sound only." Building them is `bootWorld`. Hearing what a world
  would play also needs the work loop, which is visual (above). That is `probe`'s question.
- "This phase leaves the board able to take [the room's numbers]: a round file's dials are not limited to a tune
  style's fields." A type that admits fields with no reader would break the no-dead-fields rule. §1.4 has a round
  file name tune-style dials only, in a shape a later phase can widen (§7.2).

### 1.2 The page (`probe`, `board`)

- A second HTML file, `board.html`, beside `index.html`, naming `src/board/main.tsx`. Vite's dev server serves it;
  the build's input stays `index.html`, so a production build holds no board by construction (§5.3 has the look).
- `src/board/main.tsx` imports `../engine/audioContextSetup` first, as `src/main.tsx` does.
- The world is the address's: the same link parts, read by the same stores. With no `seed` on the address the entry
  writes Kryndara's parts (`seed=kr1nd4ra&x=12&y=68`) onto the address before the stores load. A link's `s=` is
  taken off the address there too, with a `seed` or without: its tweaks' global half (the tempo, the pedals) would
  outlive a listen's rebuilt roster, so the board plays the untweaked world (plan Task 7a, from the review of plan
  Tasks 4 to 7).
- The page renders no `Tablet`, no `OceanScene`, no console. It calls `bootWorld` itself, after
  `startAudioBudget()`, as `src/main.tsx` starts the Audio Load Budget before the first power-on, so a listen plays
  under the app's caps (Crawford's ruling, 2026-12-21, from plan Task 4's review; plan Task 5).
- Crawford picks **a song** (its number, 1 by default: the first song after the opener) and **a section type** (the
  chorus by default; verse and bridge are the other two). A song that does not play the type shows nothing to play
  and says so.
- The round shown is the newest round file of the style. The style is Hymn: there is one.

### 1.3 A candidate reaches the song through the pin (`candidate`)

- `SongPin` gains two parts, each with its readers:
  - `candidate`: a tune type, a whole `TuneStyle` record, a stream name and a key (a short string that names the
    candidate's values).
  - `once`: the section playing, whichever it is, is followed by its song's break. A listen opens on its section, so
    that is the section opened on; the board pauses inside the break (§1.6), so what comes after it is never heard.
- Neither is read from `?pin=`. The board sets them with a new `setSongPin(pin)` beside `getSongPin`
  (`debugParams.ts`), which does nothing unless `DEV_TUNING` is true. `pinFaults` names a candidate whose type the
  song does not play.
- `songFrom` puts the pin's candidate on the song it returns (`Song.candidate`). `songStyles` reads it: the
  candidate's style for the candidate's type, the character's style for the other two. `tunesFor` writes the
  candidate's type on the candidate's stream and the other two on their own. `tunesOf`'s key takes the candidate's
  key and its stream (plan Task 11a, from the review of Tasks 3c to 11), so one key on two streams is two writings.
- So `songFrom`, `sectionTune`, `isSungBar`, `sungBarsOn` and the HUD read one writing, as they do today, and each
  section's chords are built with **that** tune's notes reserved. Every sung note is a note its chord holds (§7.1,
  Q1).
- The other two types are written in the song's own style on their own streams (§7.1, Q3). When the candidate's type
  is the verse, the chorus and the bridge avoid the candidate's busy cell, as `taken` already has it; they are not
  heard in a listen.
- `once`: `nextPlace` after any section of the song gives the song's break (one past its last section) when the pin
  says so; after the break, the next song's first section, as without it. The forecast then reads the break and the
  next song's first, so nothing more of the song: every robot out has its exit written inside the section, as a
  song's last section writes them.
- The break under `once` records the section it follows (`LaidSection.after`, absent after a song's last section).
  It holds that section's last chord, so a note sounded in it (a robot still swimming home) takes its letter from
  the chord the listen ended on, and it is `faded` only after a master fade's ending chorus, so the last notes ring
  out (§7.1, Q7). From the review of plan Tasks 1 to 3 (plan Tasks 3a, 3b).
- A `Tune` written from a candidate still says `style: 'hymn'`. Nothing in this phase may read a candidate's numbers
  back through `styleOf(tune.style)`; the board keeps the record it made.
- So the engine's readers of a written tune take its style from the song, as its writer did (§1.1; Crawford's ruling,
  2026-12-22, "the first fix"): `relanded` and `tuneWindowOf` take the style as an argument; what a section sings
  (`SectionTune`) carries the style its tune was written in, `songStyles(song)` for the type it sings; `tuneBar` and
  `counterBar` take it from there; `sectionNeeds` takes the styles `songFrom` wrote the tunes in. A song with no
  candidate reads the styles it reads today, so it sings and builds as it does. The sweep's own reads by id
  (`tuneSweep.ts`, `tuneSweepReport.ts`) stay: it reads shipped songs only. Plan Task 8a, before Task 8.

### 1.4 A round and its candidates (`round`)

- A round file is a typed data file under `src/board/rounds/`, one a round, kept when the next is written
  (`hymn-01.ts`, `hymn-02.ts`). An index names them in order.
- It names: the style it starts from (`hymn`), the round number, and for each dial it moves a centre and a range.
  A dial it does not name stays at the style's own value.
- The dials a round may name are `TuneStyle`'s numeric fields. Round 1 for Hymn moves the odds (`startOdds`,
  `moveOdds`, `kindOdds`, `leapOdds`, `againSameOdds`, `varyOdds`, `bSwapOdds`) and three numbers (`window`,
  `aHeadroom`, `spanMin`). It does not move `leapSteps`, `halfCloseSlots` or `landingSlots` (§7.1, Q2).
- `cells` and `families` are lists the round file may give whole; they are not drawn per candidate (§7.1, Q2). A
  tune draws from the list as it does today, and its reading says which it drew.
- `candidatesOf(round, where)` gives eight candidates, pure:
  - Candidate 1 is the centre on **the world's own stream** for that type. For a round whose centre is the shipped
    style, candidate 1 is the tune the world plays today (§7.1, Q5).
  - Candidates 2 to 8 have each named dial moved on the stream
    `board:<world>:<style>:<round>:<n>`, and their tunes are written on
    `<world>:song:<place>:tune:<type>:board:<style>:<round>:<n>`.
  - A set of odds is moved weight by weight inside the range, then scaled to add to 1; no weight goes under 0. A
    number is drawn evenly inside its range; a whole-number field (slots, semitones) is rounded.
  - A candidate's key is worked out from its values, so an edited round file never reads another's memo entry.
- `candidateFaults(style)` says what is wrong with a record the maker would not write well from: odds that do not add
  to 1, a window too small for `leapSteps.fifth` and `aHeadroom`, a window whose `behind` is under its `aHeadroom` (a
  moved-down idea's own window would sit below its first note; Crawford's ruling, 2026-12-23, plan Task 12a), a cells
  list with fewer than two note counts. The
  board shows a faulty candidate's faults in its row and does not play it. A round file whose **centre** has a fault
  is a failing test (§5.1).

### 1.5 What a tune did (`reading`)

- `tuneReading(type, tune, section)` gives plain data, from `tuneRow` and `readIdea` and nothing else: the family;
  for A and B the two cells, the kind, the moves by size, the heard leap, the shift, the span in semitones, the
  lowest and highest note, where the highest note falls (its chord and slot), both landings' tones, the variation's
  kind, and `flat`, `low`, `redraws` and `swap`.
- The rhythm strip is each chord's eight positions (`TuneSweepIdea.chords[].positions`), drawn a chord a group: a
  note's start, a held position, a rest.
- The board calls no sweep check.

### 1.6 A listen (`board`)

- **Play** on a candidate:
  1. the running listen, if any, is stopped (the four systems, `AudioEngine.killAll()`);
  2. the pin is set: the picked song and section (the first of the picked type), `once`, and the candidate;
  3. the locale's robots and companies are cleared and `initializeLocale` builds them again under the pin, so the
     section opens on measure 0 with its band already out, exactly as a pinned world opens today;
  4. the audio and the locale's systems start (`powerController.coldStart`'s two halves, without the off screen's
     fade).
- The section plays through all its passes. On its last bar line the break begins and nobody is out. The context is
  paused a fixed tail after that bar line, long enough for the rooms to ring out (`BOARD_TAIL_SECONDS`, 4 as a first
  cut; §7.1, Q7; the robots sent home are silent on the line, below). The pause is the app's power as a pause (`powerController.pause()`): the work loop's clock and the
  world's timelines freeze with the context and the world reads `paused`, so the next Play replaces a paused world
  (plan Task 7c, from the review of plan Tasks 4 to 7).
- A robot the song form sends home is faded by the board itself, on its hold's last sixteenth to the bar line after
  its exit: the bar plays at full volume, as the app plays it, and only what would ring past the line is cut. The
  board waits for no arrival: with no scene none comes (§7.1, Q6; plan Tasks 7e and 7f). The rooms (reverb, delay)
  ring on past the fade, since each robot's sends feed them after its bus; the tail before the pause is for them.
- **Replay** is Play on the same candidate. **Previous** and **Next** are Play on the nearest neighbour in their
  direction with no fault, wrapping at neither end, since a faulty candidate is never played (§1.4; Crawford's call,
  plan Task 20). Each starts from the top.
- A change of the song or section type while a listen plays stops it, so nothing of the old pick sounds and the new
  pick's songs are not worked out under playing audio (the review of plan Tasks 15 to 21; plan Task 21b).
- The first Play is the gesture that starts the audio context.
- A listen is the same every time for the notes: the same pin, the same world, measure 0. Wall-clock things (the
  swells' timing, an LFO's phase) are as repeatable as they are in a reloaded world, no more.
- Whether step 3 is right, and what the work loop does with no body mounted, is `probe`'s to show (§7.1, Q6).

### 1.7 The rows, the marks and the export (`board`)

- Eight rows. Each shows its number, the dials the round moves with this candidate's values in plain words (the
  centre's beside them), the family and cells its tune drew, the rhythm strip for A and for B, `flat` or `low` where
  kept so, and any fault.
- Each row takes one mark (Keep, Bin, Love; pressing the same mark again clears it) and a note.
- Marks and notes are kept in local storage under the board's own key, by world (its seed, x, y and theme), song,
  section type, style, round and candidate number. A reload shows them. A storage that refuses a write loses none
  made earlier in the page's life: a mark is worked out over the board's own marks, not a fresh read (plan Task 21a).
  What is written is the stored marks with that one entry changed, so a second board on the same storage keeps the
  first's (plan Task 21f); a mark made while the storage refused is saved when that entry is next touched.
- **Export** downloads one JSON file for the picked world, song, type and round:
  `tune-board-<style>-<round>-<seed>-<x>-<y>-<theme>-song<n>-<type>.json`. Unmarked candidates are in it, with no
  verdict. (The theme in both, Crawford's word, 2026-12-23: under another theme the same place plays its songs in
  other bands.)
- The file's shape (field names fixed here; the plan may add, not rename):

```json
{
  "version": 1,
  "exportedAt": "2026-12-22T10:04:00.000Z",
  "world": { "seed": "kr1nd4ra", "x": 12, "y": 68, "theme": "classic", "worldKey": "…" },
  "song": 1,
  "section": { "index": 3, "type": "chorus", "written": "A:I-V-vi-IV", "passes": 2, "hold": 2 },
  "style": "hymn",
  "round": 1,
  "candidates": [
    {
      "number": 1,
      "centre": true,
      "stream": "…:song:1:tune:chorus",
      "dials": { "moveOdds": [0.35, 0.1, 0.35, 0.1, 0.1], "window": { "behind": 4, "ahead": 15 } },
      "style": { "id": "hymn", "cells": ["walk", "…"], "families": ["sentence", "…"], "startOdds": [0.5, 0.35, 0.15] },
      "reading": {
        "family": "answer",
        "A": {
          "cells": { "busy": "run-up", "plain": "walk" },
          "kind": "up",
          "moves": { "step": 9, "repeat": 1, "skip": 2, "wider": 0 },
          "heardLeap": { "steps": 3, "semitones": 5 },
          "shift": 3,
          "span": 9,
          "lowest": "E4",
          "highest": "C#5",
          "peak": { "chord": 2, "slot": 4 },
          "landings": { "home": "tonic", "air": "fifth" },
          "variation": "last"
        },
        "B": { "swap": true }
      },
      "faults": [],
      "verdict": "keep",
      "note": "the second half drags"
    }
  ]
}
```

- `dials` holds only what the round moves; `style` holds the whole record the tune was written from. The values in
  the example are made up.

### 1.8 What this phase leaves alone

- `TUNE_STYLES`: no number in it changes.
- Every stream that exists today, and the order of its draws. A world with no candidate pinned plays what it plays.
- The room's numbers and rules in the app. On the board alone, the band sits a further `BOARD_BAND_CUT_DB` down while
  the tune sounds (§7.1, ruling 12; plan Task 21h), and singer B takes singer A's raise (§7.1, ruling 13; plan Task
  21i).
- `?pin=`'s grammar: no new part is read from the address.
- Saves, links, the session store's keys.
- `Locale.song`'s shape, but for one optional field: a break under `once` records the section it follows (§1.3). It
  is absent in every world without `once`, and `Locale.song` is never saved or linked.

---

## 2. Target File Structure

```text
board.html                         NEW   the board's page; names src/board/main.tsx
src/
├── board/
│   ├── main.tsx                   NEW   audioContextSetup first; Kryndara when the address names no world
│   ├── Board.tsx / Board.css      NEW   the picks, the eight rows, Export
│   ├── CandidateRow.tsx / .css    NEW   one row: dials, strip, marks, note, faults
│   ├── RhythmStrip.tsx / .css     NEW   a chord's eight positions
│   ├── boardWorld.ts              NEW   build the world once; play a candidate; stop
│   ├── boardRound.ts              NEW   BoardRound, BoardCandidate, candidatesOf, candidateFaults
│   ├── tuneReading.ts             NEW   tuneReading
│   ├── boardMarks.ts              NEW   marks and notes; the local storage key
│   ├── boardExport.ts             NEW   the export's object and its file name
│   ├── boardWords.ts              NEW   the board's own strings (§7.1, Q4)
│   └── rounds/
│       ├── index.ts               NEW   the rounds in order
│       └── hymn-01.ts             NEW   round 1
├── types/song.ts                  SongPin.candidate, SongPin.once; Song.candidate; LaidSection.after
├── utils/debugParams.ts           setSongPin
├── components/debug/hudLines.ts   the break's chord line reads the section it follows (plan Task 3b)
├── engine/
│   ├── songForm.ts                songFrom carries the candidate; nextPlace reads `once`; a break's after, its
│   │                              chord and its fade; pinFaults
│   ├── songPin.ts                 the readers of the two new parts
│   ├── songSingers.ts             songStyles, tunesFor and tunesOf read the song's candidate; SectionTune carries
│   │                              its style, and sectionNeeds takes the styles (plan Task 8a)
│   ├── tuneMaker.ts               relanded and tuneWindowOf take the style, not its id (plan Task 8a)
│   ├── tuneBars.ts                tuneBar and counterBar take the style for octaveShift (plan Task 8a)
│   └── audioEngine/busLifts.ts    deepenSingerRoom: the board's band cut, dev only (§7.1, ruling 12; plan Task 21h);
│                                  liftAddedAsSinger: singer B's raise, dev only (§7.1, ruling 13; plan Task 21i)
└── systems/
    └── worldTransition.ts         the teardown the board calls, exported (only if §1.6 step 1 needs it)
docs/
├── LISTENING_BOARD.md             NEW   how to open it, run a round, export, and write the next round file
├── SONG_SYSTEM.md                 the pin's `candidate` and `once` parts
├── reference/tune-board/          NEW   where a kept export goes (§7.1, Q5b); a one-line README
└── todo/roadmap.md, todo/plan.md  the 106 entry and Stage 9's line
CLAUDE.md                          one reference line for LISTENING_BOARD.md (ask first)
```

Test files sit beside each `.ts` above that has behaviour. `vite.config.ts` is not touched.

---

## 3. Implementation Boundaries & Constraints

- **Always:**
  - Melody Logic: a tune's note is a degree and an octave, a read note a slot index 0 to 7; a candidate changes how
    a tune is written, never a chord's notes by hand. Every sung note is one its chord holds.
  - Audio goes through `AudioEngine` and the BeatClock. The board makes no Tone node, schedules no note and keeps
    no musical time with a timer. The tail before the pause (§1.6) is a wait after the music has ended, not musical
    timing; if it can be a transport `scheduleOnce`, it is.
  - State stays JSON-serialisable: a candidate is plain data. No timeline, ref or synth goes in a store or in
    component state.
  - Dev-only end to end: `setSongPin` does nothing outside `DEV_TUNING`; nothing under `src/board/` is imported
    from outside it.
  - Seeded and deterministic: a candidate is a function of the round file, the world, the song, the type and its
    number.
  - No dead fields: a pin part, a type or a constant lands with its reader.
  - One commit a task; the focused tests, the type check and lint before each.
- **Ask first:**
  - Any change to CLAUDE.md (the reference line).
  - Mounting any part of the scene on the board. Q6 (§7.1) ruled it out: the board fades a robot sent home itself.
  - A new dependency. None is expected.
  - Touching a file outside §2.
- **Never:**
  - Change a number in `TUNE_STYLES`, a room number or a lift the app plays, or any existing stream. The board's
    band cut and singer B's raise (§7.1, rulings 12 and 13) are the board's alone.
  - Read a new part from `?pin=`, or write anything the board does to a save, a link or the session store.
  - A test that reads a source, doc, CSS or built file's text. "No board in a build" is a look (§5.3).
  - A permanent test that pins a candidate's notes.
  - Dial controls on the board, an import of a round, looping, playing on into the song (the intent's out of scope).

---

## 4. Code Style & Architecture Conventions

The repo's: pure functions with a comment on each export saying what it gives and which section of this spec it is
from; tables `as const satisfies`; components as plain named functions with a CSS file beside them. `src/board/`
keeps its pure parts (`boardRound.ts`, `tuneReading.ts`, `boardMarks.ts`, `boardExport.ts`) free of React and of the
stores; only `boardWorld.ts` touches the stores and the engine. Shapes to follow (names may settle in the plan):

```ts
// src/types/song.ts
/** A tune written for a listen on the board (docs/specs/AUDIO_OVERHAUL_LISTENING_BOARD.md §1.3): the type it is the
 *  tune of, the whole record it is written from, the stream it is written on, and a key that names its values. */
export interface TuneCandidate {
  readonly type: TuneType;
  readonly style: TuneStyle;
  readonly stream: string;
  readonly key: string;
}

// src/board/boardRound.ts
/** A range a dial is moved inside (§1.4): a number's low and high, or how far each weight of a set of odds may move. */
export type DialRange = { readonly min: number; readonly max: number } | { readonly spread: number };

/** One round (§1.4): the style it starts from, its number, and each dial it moves. */
export interface BoardRound {
  readonly style: SongCharacter;
  readonly round: number;
  readonly dials: Partial<Record<DialName, { readonly centre: DialValue; readonly range: DialRange }>>;
  readonly cells?: readonly TuneCellName[];
  readonly families?: readonly TuneFamily[];
}

// src/board/rounds/hymn-01.ts
export const HYMN_01 = {
  style: 'hymn',
  round: 1,
  dials: {
    moveOdds: { centre: [0.35, 0.1, 0.35, 0.1, 0.1], range: { spread: 0.12 } },
    bSwapOdds: { centre: 0.4, range: { min: 0.1, max: 0.7 } },
    // ... round 1's ranges are first cuts, Claude's, wide on purpose so the eight differ
  },
} as const satisfies BoardRound;
```

---

## 5. Testing & Verification Requirements

### 5.1 Tests (Vitest, beside the file)

Tests import and call what they check. A task with no behaviour (a round file's values, the page's HTML, a doc, the
board's words) gets no test; its **Proof** line names the read or the look.

| Behaviour | Test |
|---|---|
| The pin can be set on the dev server only | `setSongPin` with the dev flag true: `getSongPin` hands the pin back, a copy; with it false, nothing changes |
| A candidate writes its type | `songOf` under a pin with a chorus candidate of a made-up style (swap odds of 1, a narrow window): `sectionTune` for a chorus gives a tune inside that window with B a swap; the verse's tune equals the unpinned song's |
| One writing for every reader | Under that pin, the tune `sectionTune` reads is the one the chorus's chords were reserved for: each note `tuneBarOn` hands over a section's bars is a slot its chord holds |
| The memo tells candidates apart | Two candidates of one type at one place with different keys give two writings; the same key gives one |
| A candidate's stream | Two candidates with equal styles and different streams write different tunes over many worlds; the centre on the world's own stream writes the unpinned world's tune |
| `once` | `stepSong` from the opened section under `once` gives the song's break on the bar after its last, nobody out; without it, the next section |
| A fault is named | `pinFaults` for a candidate whose type the song does not play |
| Eight candidates | `candidatesOf` gives eight; the first is the centre; each moved number is inside its range; each moved set of odds adds to 1 with no weight under 0; a dial the round does not name equals the style's |
| Replays exactly | `candidatesOf` twice with the same arguments is deep-equal; a different world, round or style changes candidates 2 to 8 |
| A key names the values | Two rounds that differ in one range give different keys for a moved candidate |
| Faults | `candidateFaults` on odds that do not add to 1, a window under the leap's room, a cells list of one note count; none on Hymn |
| Every round file is playable | Each round in `rounds/index.ts`: its centre has no fault, its ranges are inside what `candidateFaults` allows at both ends |
| A reading | `tuneReading` on a hand-made tune and section: the moves by size, the span, the peak's chord and slot, the landings' tones, `swap` |
| Marks | Setting, changing and clearing a mark and a note; keys by world, song, type, style, round and number; read back through a fake storage |
| The export | `boardExport` on eight candidates, three marked: the shape of §1.7, unmarked ones with no verdict, the file name |
| The board | `Board` rendered with a fake world: eight rows; pressing Keep marks a row and pressing it again clears it; Next asks the fake to play the nearest neighbour with no fault; a faulty candidate's Play is disabled; a change of pick during a listen stops it |

Existing tests keep their expectations. Where `songStyles`, `tunesFor` or `tunesOf` gain an argument, call sites gain
it and nothing else changes; more than that is a finding to stop on.

### 5.2 The gates (by ear; Crawford's)

1. **After `probe`: it plays.** On `board.html` with Kryndara, song 1's chorus plays as shipped, once, with its band
   out from the first bar, and stops in silence. He compares it with the app under `?pin=song:1,section:<n>`: the
   same section. Claude reports beside it what the `?debug` lines or a console line say about who was out and who
   was silenced, since that is what Q6 turns on.
   **Passed 2026-12-22 (Crawford):** "they sound largely the same — the mix is a little different, but the melody
   sounds the same". The ending was a clean stop (§7.1, Q6), and the wait is fine (§7.1, Q8). The difference in the
   mix is noted and accepted, with no work on it: the board judges the tune, and the tune matched. Its cause was not
   looked for.
2. **After `board`: a round on Hymn.** The intent's three: the eight differ audibly; a reload replays each one the
   same; an agent reads his export and writes `hymn-02.ts` from it, and he finds the proposal sensible.

### 5.3 Before the PR

`npm run build:types`, `npm run lint`, `npm test`, `npm run build`. Two looks, not tests: the `dist/` folder after a
build holds no `board.html` and no chunk from `src/board/`; the app on a preset link starts and sings as before.

---

## 6. Git & Workflow Context

- Crawford handles branches, pushes and PRs. Claude commits a task at a time on the branch he names.
- Branches: `feature/listening-board-<slice>`, from `main` (names his to change).
- Commit pattern: `feat(106): …`, `docs(106): …`, one a task, each naming its proof.
- This spec and the intent ride `docs/listening-board-intent` until his PR.

---

## 7. Rulings, Assumptions and What Is Deferred

### 7.1 The eleven questions, ruled

Crawford ruled all eleven on 2026-12-21 ("approved, all as recommended"). Each line marked **Recommended** below is
the ruling; the way not taken is kept where it explains it. Two rulings are to wait for `probe` and come back to him:
Q6 (the dock's silence with no scene) and Q8 (the wait a rebuild costs). Q6 came back and was ruled on 2026-12-22,
and Gate 1 (2026-12-22) heard it and ruled Q8. A twelfth, the board's band cut, a thirteenth, singer B's raise, a fourteenth, the address pin's `cast` and `join`,
and a fifteenth, each tune undeveloped and developed, were ruled before Gate 2's listen.
Nothing here is open.

1. **The band's notes under a candidate (the intent's question 1).** A song's chords reserve the notes its tune
   needs, so a different tune can change the band's notes a little.
   - **Recommended: the song is rebuilt for each candidate.** It is what a world would play if that tune were its
     own, every sung note is in its chord, and it falls out of putting the candidate on the pin (§1.3).
   - The other way: the band held to the centre's chords, the eight differing in the tune alone. A candidate could
     then sing a note its chord does not hold, which Melody Logic forbids.
2. **Which dials round 1 moves (the intent's question 2).**
   - **Recommended: the seven sets of odds, and `window`, `aHeadroom` and `spanMin`.** Not `leapSteps`,
     `halfCloseSlots` or `landingSlots`: other code reads those as structure (the sweep's checks, the singer's
     shortest note, the half close), and moving them is a design change, not a tuning. The board's own reading leans
     on this too: `readIdea` reads Hymn's `leapSteps` by the tune's id to find a variation (§1.1, What reads a tune).
   - **Recommended: cells and families are a list the round file gives whole,** not a subset drawn per candidate.
     Each tune already draws from the list and its reading says what it drew, so the verdicts still speak about
     cells.
3. **The other two tunes of the song (the intent's question 3).** **Recommended: in the song's own style, on their
   own streams.** Only the picked type is the candidate's. They are not heard in a listen.
4. **The board's strings (the intent's question 4).** CLAUDE.md's rule is for user-facing text, and the ESLint rule
   covers `src/components/**` and `src/data/**`.
   - **Recommended: the board is outside the content layer.** Its strings live in `src/board/boardWords.ts`, the
     board lives under `src/board/`, and no ESLint line changes. `docs/LISTENING_BOARD.md` says so in one line.
   - The other way: entries in `src/content/`, which then ship in the app's bundle for a page no listener sees.
5. **Two small ones about what is kept.**
   - a. **Candidate 1 is the centre on the world's own stream** (§1.4), so on a round centred on the shipped style
     it is the tune the world plays today. Recommended. The other way gives it a board stream like the rest, and
     the yardstick is then a tune no world plays.
   - b. **Where exports go when he keeps one: `docs/reference/tune-board/`** (the intent's question 5). Recommended.
     Round files are under `src/board/rounds/` because the page imports them.
6. **What "what a world would play" needs with no scene.** A robot going home falls silent only when the work loop
   marks it `'charging'`, and the work loop is the visual side (§1.1). Reading did not settle whether it gets there
   with no robot body on the page. `probe` shows it.
   - **Recommended: run the real systems as they are, and let `probe` report.** If robots sent home mid-section are
     not silenced, come back to him with what was heard and two ways on: the board mounts the scene out of sight
     (the same code, more cost), or the board writes the arrival itself (less cost, a second rule for the dock).
     Neither is chosen here.
   - **Ruled 2026-12-22 (Crawford), after `probe`: neither way as laid out.** Task 7's lines showed the eleven sent
     home reach `Docked` with `activity` still `'exiting'`: with no body the work loop never brings a robot to its
     port, so the station fade system never fades it, and it plays on into the break until the pause. Crawford:
     going home "shouldn't influence music at all, companies should play as they need to"; the station itself is to
     go (`docs/ideas/robots-out-of-sight.md`). So the board fades each robot sent home itself, on the bar line after
     its exit, as the app fades an on-time robot waiting at its port, and waits for no arrival (plan Task 7e). The
     scene is not mounted: it would tie the board to the station code that idea removes. The dock's own silence
     (`isDockMuted`, at `'charging'`) stays as it is in the app; the rule that a robot plays until it is gone, its
     sound and body leaving together on the bar line, still stands.
   - **The fade's length, ruled 2026-12-22 (Crawford), from the review of plan Tasks 4 to 7e: "short, at the bar
     line".** As Task 7e built it the fade ran over the whole last bar, so under `once` the whole band, the singer
     included, was heard fading through the last bar of the section judged, where the app plays it at full volume. Now
     the fade is on that bar's last sixteenth, silent on the bar line (plan Task 7f).
   - **Heard at Gate 1 (Crawford, 2026-12-22): a clean stop.** The last bar at full volume, every robot silent on
     the bar line, only the rooms ringing after; no robot heard into the break, no fade early in the bar.
7. **How a listen ends (the intent's "then silence").** **Recommended: the section is followed by its song's break
   (`once`), and the context is paused four seconds after the last bar line.** Robots go home as they do at a song's
   end, and the last notes ring out. The other way cuts the sound on the bar line. Since Q6's fade (plan Tasks 7e and
   7f) the robots' own sound ends on the bar line, as each is sent home; the rooms (reverb, delay) still ring out in
   the tail.
8. **A listen rebuilds the roster (§1.6, step 3).** It opens the section through the path a pinned world already
   takes, so the start is the same every time. Its cost in seconds is not measured. **Recommended: accept it, and
   `probe` reports the wait.** If it is long, the other way is to re-lay the section in place on the standing
   roster, which nothing does today.
   - **Ruled at Gate 1 (Crawford, 2026-12-22): fine as it is.** `probe` measured 0.33 to 0.37 s from a press to
     `playAt`'s return (plan Tasks 7 to 7f, headless Chrome). The rebuild for each listen stays.
9. **A later, fuller pass (the intent's question 6).** **Recommended: not in this phase.** Play takes the first
   section of the type. The pick could later be a section number; nothing here blocks it.
10. **Gates and PRs (the intent's question 7).** **Recommended: two PRs, each closing on its gate of §5.2:**
    (a) `probe` and `candidate`; (b) `round`, `reading`, `board` and `docs`.
11. **The roadmap entry (the intent's question 8).** **Recommended: the plan's first task writes roadmap 106** and
    replaces plan.md Stage 9's "No number yet", as the groundwork's did.
12. **The band under the tune on the board (Crawford, 2026-12-23, before Gate 2's listen).** "One of the backing
    companies is really piercing. Can we reduce non-melodies by 15%." Asked where, he chose **the board only**, not the
    app and not phase 4's notes; asked how much, **15% quieter to the ear**: about −2.3 dB (`BOARD_BAND_CUT_DB`,
    `10 × log₂ 0.85`, loudness doubling every 10 dB). So while the tune sounds, every robot the singer's room dips
    sits that much further down on the board; the singer and an added part are not touched, and with nobody singing
    nobody is. The app's room is unchanged. This departs from the intent's "the board plays the room exactly as
    shipped" (the intent's Q3) by his choice: the board's mix is now one no world plays, a little in the tune's favour.
    The cut is the board's, set once a page load through a dev-only engine setter (`deepenSingerRoom`, plan Task 21h);
    the room's dials stay phase 4's.
13. **Singer B on the board (Crawford, 2026-12-23, after ruling 12's cut).** "I'm having a hard time hearing it ... I
    want to hear both singer a and singer b, this is for the board." Singer A is the robot that sings the tune; singer
    B is the singer on an added part beside it (a harmony or a counter-melody; on Kryndara's song 1 chorus, a harmony
    on all ten bars). In the app singer B takes half singer A's lift, held at least half the margin under A (his
    ruling, 2026-12-17, "half that boost"). Asked, he chose **the same raise as A**: on the board singer B is lifted
    from its own voice to `SINGER_MARGIN_DB` over the loudest robot of the band out (the robots out but for singer A
    and the added parts), never under its floor lift, never over the cap, and with no hold under singer A. Singer A's
    own lift is unchanged. The app keeps the half lift. Set once a page load through a dev-only engine setter
    (`liftAddedAsSinger`, plan Task 21i).
14. **The address pin's `cast` and `join` on the board (Crawford, 2026-12-23).** "Can I add a pin to the url to force a
    harmonizing singer?" Until now the board's own pin replaced the address's on every Play, so `?pin=` did nothing on
    `board.html`. Ruled: "add cast and join to the board". The board reads the address's `?pin=` once a mount (dev
    only, through `readSongPin`) and carries its `cast` and `join`, as typed, on every pin it plays and reads its
    readings under (before the candidate, so the pin still reads back as the same JSON, plan Task 21g). Nothing new is
    read from `?pin=`: both are parts it already knows, and the engine reads them as in the app (a bad one is ignored,
    and `pinFaults` names it). No other part of the address pin is carried. The export does not record them: they
    change who sings, not the tune written. Plan Task 21j.
15. **Each tune undeveloped and developed (Crawford, 2026-12-23).** "Is it possible to add a developed version of each
    melody example for me to hear? perhaps an undeveloped one as well?" Asked which of the code's developments he meant
    (the tune's own, the band's, the added part, or a tune varied on its return, which nothing writes today), he picked
    the tune's own: busier against plain. Play stays as it is, the tune developed by the group in front's fullness as
    the song plays it (MELODY_SYSTEM.md "Developed"). Each row gains two more ways to start a listen of the same
    candidate: **Undeveloped**, the tune at position 0 on every bar (as written: no calm tie, no busy strike), and
    **Developed**, the tune at the pass's whole busy count on every bar (every long note struck again halfway that the
    singer's floor allows; today's rule, so it is only a little busier). Nothing else in the listen moves: the band,
    the room, the casting; a harmony follows the tune singer's bar as in the app, so it is undeveloped or developed with
    it, and a counter-melody stays as written. The way travels on the pin the board plays under, as `develop: 'plain'`
    or `develop: 'busiest'` (never read from `?pin=`; the board sets it, as `once` and `candidate`), before the
    candidate so the pin still reads back as the same JSON (plan Task 21g); the engine's sung bars read it. Replay
    plays the row last played in the way it was played; Previous and Next play the neighbour in that way. A verdict is
    still one a candidate, on the tune; the readings and the export do not change (a reading is the tune as written).
    Plan Task 21k.

### 7.2 What Claude assumed

- The pin is the right carrier. It is dev-only, every reader already takes it, and both song memos already key on
  it. A separate argument through `songOf`, `stepSong`, `sectionOn` and the tick would touch the same call sites to
  no gain.
- `setSongPin` ships in the app's bundle as a function that does nothing outside the dev server, as `readSongPin`
  does. "A production build has no board" is read as: no page, no round file, no board code; not "no line added to
  shared code".
- Song 1 is the default pick, not the opener: the opener has its own shape, and the styles are judged on ordinary
  songs. He can pick song 0.
- Round 1's ranges are Claude's first cuts, wide on purpose. They are tuned by the first export, not argued here.
- A range for a set of odds is one spread for the set, not one a weight. If an agent needs to pin one weight and
  free another, the round's type grows then.
- The room's dials (phase 4) will need a second kind of dial: one that is not a `TuneStyle` field and is read by the
  engine. The round file's `dials` map is keyed by name so that kind can be added beside this one; nothing is built
  for it now.
- The marks' local storage key is `trace-atlas.tune-board.v1`, apart from the session store's keys.
- `docs/LISTENING_BOARD.md` is the board's doc, and CLAUDE.md's reference list gets one line for it. The edit to
  CLAUDE.md is ask-first.
- The export's `exportedAt` is the one field that is not a function of the round and the marks.
- The board is desk-only and gets no phone layout, no reduced-motion work (it animates nothing) and ordinary
  keyboard reach (buttons and a text box).

### 7.3 Out of scope (deferred)

- The room's numbers as dials: phase 4.
- Retuning Hymn for keeps: the umbrella's open question 12.
- A panel over the running app, the scene, taking over and handing back a live world: the transport, later.
- Looping, and playing on into the song.
- Dial controls on the board; importing a round.
- Writing an export into the repo from the dev server.
- Phone use.
- The character mode (eight songs from one theme): with the characters.
- A second style on the board: phase 3 adds a record to `TUNE_STYLES` and a round file; the style pick appears with
  it.
- Candidates for more than one type in a listen.
- The sweep's checks run on a candidate's tune: they read a style by id and would need the candidate's record.
- A section picked by number, for a fuller pass (Q9).
