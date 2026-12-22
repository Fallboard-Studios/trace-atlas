# Phase Spec: Audio overhaul phase 1 — groundwork (roadmap 105)

> **Execution Commands**
>
> - Type check: `npm run build:types` (`tsc --noEmit`)
> - Lint: `npm run lint`
> - Focused tests: `npx vitest run src/engine/tuneMaker.test.ts src/engine/tuneBars.test.ts src/engine/songSingers.test.ts src/engine/songForm.test.ts src/systems/spawnSystem.songStart.test.ts src/systems/tuneSweep.test.ts src/data/tuneTables.test.ts`
> - The four sweeps (§5.2): `npm run sketch:tunes`, `npm run sketch:chords`, `npm run sketch:songs`, `npm run sketch:busy`
> - Unit tests: `npm test`
> - Build check: `npm run build`
> - Dev server: `npm run dev`

**Status: shipped and archived, 2026-12-21.** All three slices are merged (PRs #711, #712 and #713); Checkpoint C
passed, the four sweeps the same as the baseline, and the Melody Logic sentence extended in his chosen words; roadmap
[105](../todo/archive/roadmap-archive.md#105-groundwork-a-style-record-cells-in-beats-a-song-started-at-any-place-and-a-length-on-every-chord)
is archived. What is left for phase 5 stands on roadmap 105's stub. The history follows.

**Status, as it went: written 2026-12-20 from the confirmed intent
[docs/intent/audio-overhaul-groundwork.md](../intent/audio-overhaul-groundwork.md) (`interview-me`, 2026-12-20). Its nine
questions were ruled by Crawford on 2026-12-20, each as recommended (§7.1). Its plan,
[docs/tasks/AUDIO_OVERHAUL_GROUNDWORK.md](../tasks/AUDIO_OVERHAUL_GROUNDWORK.md), was approved the same day; nothing
is built.** Phase 1 of [the audio overhaul](../intent/audio-overhaul.md),
[plan.md](../todo/plan.md) Stage 8, roadmap 105.

**Where the facts come from.** Everything marked **(code)** was read on 2026-12-20 on `docs/audio-overhaul-intent`
(846805d8, `main` at PR #708 plus docs commits), with the file and function named. Where the code differs from the
intent's own account of it, §1.1 says so under "Where the intent is off". Nothing in this spec is measured.

**One guardrail sentence needs his words (§7.1, Q1).** CLAUDE.md's Melody Logic says "a progression is a key and
roles". §1.6 puts a chord's length on the written progression, as ruled. The rule the sentence guards (never a
letter, never a pitch) is untouched, but the sentence's own account of what a progression holds is no longer whole.
He extends the sentence, in his words, before the `lengths` slice merges; nobody else edits it.

**The words.** The song form's, the chord grammar's and the singer's stand (a section, a pass, the hold, a slot, a
cell, an idea, a form, a family, a landing, the half close). This spec adds these:

- **A style** is the set of numbers and tables one kind of tune is written by: its odds, its window, which cells and
  which form families it may draw. **Hymn** is the style that holds today's values.
- **A character** is what a song carries that picks its style. Today there is one, `hymn`.
- **A beat** of a cell is a quarter of a chord (four slots), not a quarter of a bar: at a hold of 2 it lasts a half
  note.
- **A group** is a run of whole beats inside a cell that a note may not cross out of. **A strong beat** is the first
  beat of a group.
- **A chord's length** is how many holds it lasts. Every length is 1.
- **A place** is a song number and a section number in it.

---

## 0. Scope check

Seven items, one roadmap number. Five change code and are testable apart; two are docs. They are one spec because one
proof covers them all (the four sweeps, §5.2) and three of them meet in the same files.

| Module id | What it is | Depends on |
|---|---|---|
| `baseline` | The four sweeps' output kept before any change; the two that only print learn to write a file; the tune sweep also runs under two more themes' bands | — |
| `style` | The `TuneStyle` record, Hymn, and the tune maker's functions taking a style | `baseline` |
| `character` | A song carries a character, a section may carry its own, and the character picks the style its tunes are written in | `style` |
| `cells` | A cell written as groups of beats; the strong-beat helper; every reader of a cell through one helper | `style` |
| `start` | "Start a song at a place": a section laid at any place, and each robot's start there | `baseline` |
| `lengths` | A length on every chord, read by the bar arithmetic | `baseline` |
| `docs` | The theme sheet's table; this spec's map of 4s and 16s (§7.4); the system docs brought up to date | all |

Build order: `baseline` → `style` → `character` → `cells`; `start` and `lengths` after `baseline`, in either order;
`docs` last. They fall into three PRs (Q7, §7.1).

---

## 1. Overview & Claude Explanation

The tune maker, the rhythm cells, the song start and the chord arithmetic are reshaped so the listening board (phase
2), the styles (phase 3), the song character and chords of different lengths (phase 5) plug in without rewriting them.
This phase adds no draw and tunes no number: it is a reshaping, and its proof is that the four sweeps report the same
music after it as before (§5.2).

### 1.1 Today (code)

**The tune's numbers**

- The tune block of `src/constants/index.ts` (lines 318 to 370) is seventeen constants: `TUNE_SLOTS_PER_CHORD` (16),
  `TUNE_START_ODDS`, `TUNE_MOVE_ODDS`, `TUNE_KIND_ODDS`, `TUNE_LEAP_STEPS`, `TUNE_LEAP_ODDS`, `TUNE_AGAIN_SAME_ODDS`,
  `TUNE_VARY_ODDS`, `TUNE_WINDOW`, `TUNE_A_HEADROOM`, `TUNE_B_SWAP_ODDS`, `TUNE_OCTAVES`, `TUNE_HALF_CLOSE_SLOTS`,
  `TUNE_LANDING_SLOTS`, `TUNE_COUNTER_UNDER_MIN`, `TUNE_SPAN_MIN`, `TUNE_REDRAWS_MAX`.
- `src/engine/tuneMaker.ts` imports sixteen of them (all but `TUNE_OCTAVES`). Who reads which:

  | Constant | Read in `tuneMaker.ts` by |
  |---|---|
  | `TUNE_START_ODDS` | `startOf` |
  | `TUNE_KIND_ODDS`, `TUNE_MOVE_ODDS`, `TUNE_LEAP_STEPS`, `TUNE_LEAP_ODDS`, `TUNE_AGAIN_SAME_ODDS`, `TUNE_VARY_ODDS`, `TUNE_HALF_CLOSE_SLOTS` | `writeBody` |
  | `TUNE_WINDOW` | `tuneWindow` (and so `headroomWindow`, `windowFor`, `tuneWindowOf`, `writeTune`, `relanded`) |
  | `TUNE_A_HEADROOM` | `headroomWindow` (and so `windowFor`, `landingsOf`, `relanded`) |
  | `TUNE_LANDING_SLOTS` | `landingsOf` |
  | `TUNE_SPAN_MIN`, `TUNE_REDRAWS_MAX` | `plannedIdea` (`writeIdea`'s work) |
  | `TUNE_B_SWAP_ODDS` | `writeTune` |
  | `TUNE_SLOTS_PER_CHORD` | `writeBody` (the half close), `counterOf` |
  | `TUNE_COUNTER_UNDER_MIN` | `counterOf` |

- None of `tuneCells`, `writeBody`, `ideaBody`, `writeIdea`, `writeTune`, `tuneWindow`, `tuneWindowOf`, `landingsOf`,
  `relanded` or `counterOf` takes a style argument.
- Outside the maker: `src/engine/tuneBars.ts` (`TUNE_SLOTS_PER_CHORD`, for `QUARTER`); `src/engine/songSingers.ts`
  (`TUNE_OCTAVES`, in `sungBarsOn`); `src/data/bands/singer.ts` (`TUNE_SLOTS_PER_CHORD` in `slotSeconds`, and
  `TUNE_CELLS` for `SHORTEST_NOTE_SLOTS`); `src/systems/tuneSweep.ts` (`TUNE_A_HEADROOM`, `TUNE_HALF_CLOSE_SLOTS`,
  `TUNE_LEAP_STEPS`, `TUNE_SLOTS_PER_CHORD`, in `POSITIONS` and the checks of `tuneChecks`);
  `src/systems/tuneSweepReport.ts` (`TUNE_AGAIN_SAME_ODDS`, `TUNE_B_SWAP_ODDS`, `TUNE_KIND_ODDS`, `TUNE_LEAP_ODDS`,
  `TUNE_LEAP_STEPS`, `TUNE_VARY_ODDS`, the odds it prints the drawn shares against).
- `tuneWindowOf` is read by `octaveShift` in `tuneBars.ts`, so the window reaches the singer's octave with no style in
  hand: a tune's reader needs to know the style it was written in.
- `tuneCells(stream, taken, rand)` draws a tune's family evenly over `FAMILIES` (the four keys of `TUNE_FORMS`) and
  its cells evenly over `CELLS` (the ten keys of `TUNE_CELLS`), less `taken`. Both lists are module constants in the
  table's own key order, and `pick` reads that order.
- `tunesFor(where, written)` (`songSingers.ts`) writes a song's verse, chorus and bridge tunes with `writeTune` on the
  stream `<world>:song:<placeName(place)>:tune:<type>`; `tunesOf` remembers them in `tunesMemo` by world, place and
  each type's written progression (`keyOf`). `songFrom` (`src/engine/songForm.ts`) calls `tunesOf` before it builds
  any section, so each section's chords get the notes its tune needs (`sectionNeeds`).

**The cells**

- `TuneCell = readonly number[]` (`src/data/tuneTables.ts`): a flat row of note lengths in slots. All ten of
  `TUNE_CELLS` add to 16; every length is 2, 4, 6 or 8; each has a note starting on slot 8. The file's header says it
  holds written rows only and nothing that computes.
- Three cells hold a 6-slot note that runs across a beat's start: `dotted` `[6, 2, 4, 4]`, `dotted-long` `[6, 2, 8]`
  and `lilt` `[6, 2, 6, 2]` (across slot 4, and in `lilt` slot 12 too). No cell crosses slot 8.
- A cell's lengths are read in four places: `noteCount` and `rows` (inside `writeBody`) in `tuneMaker.ts`;
  `SHORTEST_NOTE_SLOTS` in `singer.ts`; the `grid` check and the statement count in `tuneSweep.ts`;
  `src/data/tuneTables.test.ts`, which checks the rows.
- Code that assumes 16 slots and its halves: `writeBody`'s half close (`TUNE_SLOTS_PER_CHORD − TUNE_HALF_CLOSE_SLOTS`);
  `TUNE_LANDING_SLOTS` (8); `counterOf`'s `half = TUNE_SLOTS_PER_CHORD / 2`; `tuneBars.ts`'s
  `QUARTER = TUNE_SLOTS_PER_CHORD / 4` and its own `BAR_STEPS = 16`; `tuneSweep.ts`'s `POSITIONS` and its `grid`
  check's `middle`.

**The song and its character**

- `Song` (`src/types/song.ts`) is `shapeId`, `sections`, `ending`. `SongSection` has no character and no style.
  `songFrom` returns the three fields; `songOf` copies them.

**Starting a song**

- `openSong(start, env, roster)` (`songForm.ts`) lays the section `openingPlace(env)` names: song 0's first section,
  or under `?pin=` the song its `song:` part names and the section its `section:` part or first opening part names.
  `layOut(songIndex, index, start, laying)`, which lays any section of any song (and the break, one past the last),
  is private to `songForm.ts`; `stepSong` and `forecast` call it too.
- `generateSongStart(noiseMap, { bpm, worldKey, startMeasure, bands, pin })` (`src/systems/spawnSystem.ts`) calls
  `openSong`, then `forecast`, `outOn`, `runEnd` and `entranceOf`, and gives each roster index its start (out or
  docked, battery, entrance, exit) with the laid section's robots as roster indices. It takes a pin, not a place.
  `spawnSystem.songStart.test.ts` already starts a world on song 2's section 3 through the pin.
- `openSong` is called from `spawnSystem.ts` (`generateSongStart`), `src/systems/robotSystems.ts`
  (`tickRobotLifecycle`, for a locale with no song), `src/systems/tuneSweep.ts`, `scripts/sketch/tunes.harness.ts`
  and `scripts/perf/robot-loudness.mjs`. `generateSongStart` is called from `spawnInitialRoster` and
  `src/systems/lifecycleSim.ts`.

**A chord's length**

- `holdFor(bpm)` is 1, 2 or 4 bars and every chord of a section lasts it. `sectionBars(chordCount, hold, passes)` is
  their product. `chordPlaceIn` (`tuneBars.ts`) is `floor((measure − start) ÷ hold) mod chords.length`;
  `chordInSection` and `chordAt` (`songForm.ts`) read it.
- `Written` is `key` and `roles`. It is also a memo key (`keyOf` in `songSingers.ts`), a pin form
  (`verse:A:I-ii7-V-I`) and a printed label.
- `chords.length` or `roles.length` is read on 57 lines of 12 source files. §1.6 sorts them: nine turn a chord count
  into bars or a measure into a chord; the rest count chords.
- Three more places do bar arithmetic on the hold with no chord count in sight: `tuneBarOn` and `counterBarOn`
  (`songSingers.ts`), which take the bar inside a chord as `(measure − start) mod hold`; the tune sweep's own recount
  (`bar % hold`, `tuneSweep.ts` line 371); and `endingGroups` (`src/engine/sectionGroups.ts`) and `leaveBy`
  (`songSingers.ts`), which count a section's "chords" as `bars ÷ hold`.
- The tune reads a chord as 16 slots and cuts bars by `slot × hold` against `BAR_STEPS` (`cutInBars`, `tuneBars.ts`).

**4/4**

- `BEATS_PER_MEASURE = 4` (`src/constants/index.ts`) is imported by ten source files; §7.4 lists every literal.
  `clickTrack.ts` declares its own `BEATS_PER_MEASURE` and `SIXTEENTHS_PER_BEAT`. No constant names the steps in a
  measure: `beatClock.ts` (`perMeasure`), `busLifts.ts` (`STEPS_PER_BAR`) and `stationFadeSystem.ts` each work
  `BEATS_PER_MEASURE * 4` out for themselves.
- `generateMelodyForRobot` (`src/engine/melodyGenerator.ts`) takes no `subdivisions` argument; it reads the constant
  `DEFAULT_SUBDIVISIONS` (16). Only `buildMotifOnsets` and `computePitchLockPlan` take one.

**The sweeps and the sheets**

- `npm run sketch:tunes` (`scripts/sketch/tunes.harness.ts`) writes `scripts/sketch/out/tune-sweep.md`, under
  Classic's bands; `tuneSweepWorlds(worldKeys, bands?, rosterOf?)` takes the bands. `npm run sketch:chords`
  (`chordGrammar.harness.ts`) writes `chord-sweep.md`. `sketch:songs` (`songRun.harness.ts`) and `sketch:busy`
  (`howBusy.harness.ts`) print with `console.log` and write no file; the busy run already covers every theme
  (`THEME_IDS`). `scripts/sketch/out/` is git-ignored. The tunes and busy harnesses also print cost tables (run times)
  that differ run to run.
- `docs/reference/THEME_AND_ASPECT_SHEETS.md` has one table that is a row a theme: "The song bands (roadmap 100)",
  fourteen rows. Nothing in it names a character, a bass rule, a mood or a swell.

**Where the intent is off**

- It lists `openSong`'s callers without `scripts/perf/robot-loudness.mjs`.
- It gives Trench and Polar Low as "the slowest and the fastest" for the tune sweep. The tune sweep runs every world at
  one tempo (`SWEEP_BPM`); what a theme changes in it is the song bands, and through them each section's band and so
  its walk. The two are still a good pair by that measure (Q5).
- Its "sixteen constants as module constants" is right; its list of functions that take no style leaves out
  `tuneWindow`, `tuneWindowOf`, `ideaBody` and `plannedIdea`, which also read the numbers.

### 1.2 The style record (`style`)

- **One record type, one record.** `TuneStyle` holds the numbers a kind of tune is written by, and the cells and form
  families it may draw. `TUNE_STYLES.hymn` holds today's values, each copied as it stands. It lives in
  `src/data/tuneStyles.ts`, beside `tuneTables.ts`.
- **Thirteen numbers move, four stay.** The record takes `TUNE_START_ODDS`, `TUNE_MOVE_ODDS`, `TUNE_KIND_ODDS`,
  `TUNE_LEAP_STEPS`, `TUNE_LEAP_ODDS`, `TUNE_AGAIN_SAME_ODDS`, `TUNE_VARY_ODDS`, `TUNE_WINDOW`, `TUNE_A_HEADROOM`,
  `TUNE_B_SWAP_ODDS`, `TUNE_HALF_CLOSE_SLOTS`, `TUNE_LANDING_SLOTS` and `TUNE_SPAN_MIN`, and those thirteen leave
  `src/constants/index.ts`: one home. `TUNE_SLOTS_PER_CHORD` (the grid), `TUNE_OCTAVES` (the singer's),
  `TUNE_COUNTER_UNDER_MIN` (the counter-melody's rule) and `TUNE_REDRAWS_MAX` (a budget, not a taste) stay constants
  (Q3).
- **The cells and families a style may draw** are two lists of names on the record. Hymn's are all ten cells in
  `TUNE_CELLS`' key order and all four families in `TUNE_FORMS`' key order: `tuneCells` picks by place in the list, so
  the order is part of the record.
- **The maker's functions take a style.** `tuneCells`, `writeBody`, `ideaBody`, `writeIdea`, `writeTune`,
  `tuneWindow`, `landingsOf` and `relanded` take the `TuneStyle` they write in, as a required argument with no default
  (Q2). `counterOf` takes none: it reads only the two shared constants.
- **A tune says which style wrote it.** `Tune` gains `style`, the record's id. `tuneWindowOf` and `relanded` read the
  window from it, so `octaveShift` and every later reader of a tune need no style handed in.
- **The sweep reads the tune's own style.** `tuneSweep.ts`'s checks read the headroom, the half close and the leap
  steps of the style of the tune they check; `tuneSweepReport.ts` prints each drawn share against the odds of the
  style the tunes were written in. With one style the report reads as it does now.
- **`singer.ts` stays on the whole table.** `SHORTEST_NOTE_SLOTS` is a spawn-time cap, taken before any song has a
  character, so it reads the shortest note of every cell in `TUNE_CELLS`, whatever style may draw it.
- **Not in the record:** a note palette, a shape, repeat literalness, or any field Hymn does not read (Crawford, Q1 of
  the interview). Phase 3 adds them with their meaning.

### 1.3 The song's character (`character`)

- `SongCharacter` is a type with one member, `'hymn'`. `Song` gains `character`, set to `'hymn'` by `songFrom`.
  `SongSection` gains an optional `character`; absent, the section's is the song's. Nothing sets a section's in this
  phase.
- **The character picks the style.** One function gives the style of a character (`TUNE_STYLES` is keyed by
  character). `songFrom` reads the song's character, works out the character of each tune type (the type's first
  section that is no connector, as `firstOf` picks it, else the song's), and hands `tunesOf` each type's style.
  `songTunes`, which reads a finished `Song`, works the same styles out from the song by the same rule, so the two
  writings still share one memo entry.
- **The memo's key takes the styles.** `tunesMemo` is keyed on everything `tunesFor` reads; the style id of each type
  joins the key now (Q4).
- **Nothing draws a character.** No theme key, no stream, no pin part, no `?debug` line.
- `Song` is live state on the locale and in memos; it is not in a save or a link, and this adds nothing to either.

### 1.4 Cells as beats (`cells`)

- **The shape.** A cell is a row of groups; a group is a row of note lengths in slots that add up to whole beats. A
  note may run across a beat's start inside its group and may not run out of its group.

  ```ts
  /** A group: note lengths in slots, adding up to whole beats. */
  export type TuneGroup = readonly number[];
  /** A cell: its groups in order. Their beats are the meter's groups (meterGroups). */
  export type TuneCell = readonly TuneGroup[];
  ```

- **The ten cells convert exactly.** Each is today's row cut at slot 8:

  | Cell | Today | As groups |
  |---|---|---|
  | `walk` | `[4, 4, 4, 4]` | `[[4, 4], [4, 4]]` |
  | `long-short-short` | `[8, 4, 4]` | `[[8], [4, 4]]` |
  | `short-short-long` | `[4, 4, 8]` | `[[4, 4], [8]]` |
  | `dotted` | `[6, 2, 4, 4]` | `[[6, 2], [4, 4]]` |
  | `dotted-long` | `[6, 2, 8]` | `[[6, 2], [8]]` |
  | `run-up` | `[2, 2, 4, 8]` | `[[2, 2, 4], [8]]` |
  | `turn` | `[4, 2, 2, 8]` | `[[4, 2, 2], [8]]` |
  | `skip` | `[2, 2, 4, 2, 2, 4]` | `[[2, 2, 4], [2, 2, 4]]` |
  | `push` | `[4, 2, 2, 4, 4]` | `[[4, 2, 2], [4, 4]]` |
  | `lilt` | `[6, 2, 6, 2]` | `[[6, 2], [6, 2]]` |

- **The helpers**, in a new pure file `src/data/tuneCells.ts` (`tuneTables.ts` keeps to written rows):
  - `TUNE_SLOTS_PER_BEAT`, worked out as `TUNE_SLOTS_PER_CHORD / BEATS_PER_MEASURE`.
  - `meterGroups(beats)`: the beats of each group of a measure of `beats` beats. For four, `[2, 2]`.
  - `strongBeats(beats)`: the first beat of each group, counted from 0. For four, `[0, 2]`: beats 1 and 3.
  - `cellNotes(cell)`: the cell's notes in order, each its first slot and its length. Every reader of a cell's notes
    goes through it (`tuneMaker.ts`'s `noteCount` and `rows`, `singer.ts`'s shortest note, `tuneSweep.ts`).
- **The rule.** "One note starts on slot 8" becomes "a note starts on each strong beat", and the shape makes it so: a
  group's first note starts on the group's first beat. `tuneTables.test.ts` holds each cell's groups to
  `meterGroups(BEATS_PER_MEASURE)`, and `tuneSweep.ts`'s `grid` check reads "across its chord's middle" as "across a
  strong beat" through `strongBeats`.
- **What `meterGroups` answers for other counts** is the meter work's. In this phase it is written and tested for four
  only (Q6).
- **On paper, not shipped** (the intent's ask):
  - *A rest, an anticipation.* A group's entry widens in phase 3 from a number to a number or
    `{ slots, rest?, anticipates? }`. `cellNotes` hands back the flags; its callers do not change shape. An
    anticipation is a flag on a group's first note (it starts early, out of the note before), so the group line stays
    where it is.
  - *A sixteenth run*, `[[1, 1, 2, 4], [8]]`. The shape holds it. What it costs is elsewhere and is phase 3's: a note
    on an odd slot (`TuneNote`'s comment, the sweep's `grid` check), `developed`'s halving in `tuneBars.ts`, and
    `SHORTEST_NOTE_SLOTS`, which would halve the singer's attack cap.
  - *A 3-beat cell*, `[[4, 2, 2, 4]]`: one group of three beats, 12 slots, a note on beat 1. The shape holds it. What
    stops it today is the 16s of §7.4 (the half close, the landing, `counterOf`'s halves, `BAR_STEPS`), none of them
    the cell's.
- **Not in it:** `rest` or `anticipates` on any note; any new cell.

### 1.5 Start a song at a place (`start`)

- **In `songForm.ts`:** a new exported function lays the section at a place on a start measure, for an env and a
  roster, and gives the `SongState`. It is `layOut` behind a public name; `layOut` stays private. `openSong` becomes
  that function at `openingPlace(env)`.
- **In `spawnSystem.ts`:** a new exported function takes the noise map, the env (tempo, world key, bands, start
  measure, and a pin where there is one) and a place, and gives what `generateSongStart` gives today: each roster
  index's start, the laid section with its robots as roster indices, and the song's number. `generateSongStart`
  becomes that function at `openingPlace(env)`.
- **Any section, not only a song's first.** A place in the middle of a song (the board opens on a chorus) gives each
  robot's start by the rules the step uses: out on the start bar per `outOn`, an exit from `runEnd`, an entrance from
  `entranceOf`, read off the laid section and its `forecast`. A borrower is laid beside its neighbour as `layOut` lays
  it. A place one past a song's last section is its break: nobody out.
- **The pin still rides in the env.** A pin changes what a song is (a pinned progression, a band, a cast), not only
  where it opens, so the place-taking function reads the place from its argument and the song from the env. The board
  hands in no pin.
- **It only works things out.** Nothing here moves a running world: no store write, no engine call.
  `tickRobotLifecycle`'s own `openSong` (a locale with no song) is as it is.

### 1.6 A length on every chord (`lengths`)

- **Where it sits.** `Written` gains an optional `lengths`: one whole number a role, in holds. Absent, every chord is
  one hold. Nothing writes one in this phase, so every `Written` the app makes is `key` and `roles` as today, and its
  memo key, pin form and label are untouched (Q1 ruled this its home; the guardrail's sentence is extended in his words).
- **Two readers in one place:** the lengths of a written progression (each 1 where absent) and their sum, the holds in
  a pass.
- **The bar arithmetic reads them.** One function gives where a measure falls in a laid section: the chord, and the
  bar inside that chord counted from the chord's first bar. `chordPlaceIn` is its chord. Of the 57 chord counts, these
  nine read the holds in a pass instead:

  | File | Line | What it is |
  |---|---|---|
  | `src/engine/songForm.ts` | 641 | `barsOf`: a section's bars |
  | `src/engine/tuneBars.ts` | 235 | `chordPlaceIn`: the chord a measure plays |
  | `src/engine/songSingers.ts` | 301 | `passIndexOn`: the pass a measure is in |
  | `src/engine/songSingers.ts` | 333 | `isFullerPass`: a pass's bars |
  | `src/systems/songListing.ts` | 35 | a section's bars, printed |
  | `src/systems/chordSweepTallies.ts` | 254 | a song's bars |
  | `src/systems/tuneSweep.ts` | 365, 370 | the sweep's own count of a pass's bars and of a bar's chord |
  | `src/systems/tuneSweep.ts` | 466 | a pass's bars |

  and so do the three bar-inside-a-chord reads with no chord count on the line: `tuneBarOn` and `counterBarOn`
  (`songSingers.ts` lines 274 and 294) and `tuneSweep.ts` line 371.
- **`sectionBars`** keeps its three arguments; its first is the holds in a pass, which is the chord count wherever
  every length is 1. `chordInSection` and `chordAt` read `chordPlaceIn` as they do now.
- **The other 48 count chords and do not change.** By file: `hudLines.ts` (2: the last chord, `chord 2/4`);
  `chordWalk.ts` (3: a walk's length); `songForm.ts` (6: draws a chord, a pin's first and last role, `passChoices`,
  `endingPasses`, the section maps' `chords × passes`); `songSingers.ts` (9: a section's chord count against its
  tune's); `songWalks.ts` (14: last roles, draws a chord); `tuneMaker.ts` (4: the tune's own chords);
  `chordSweepChecks.ts` (6), `chordSweepReport.ts` (1), `tuneSweep.ts` (3: last chords, phrases).
- **Left counting chords on purpose, for phase 5 to rule on:** `passChoices` and `endingPasses` (how many passes a
  section of so many chords plays), the section maps (`MapSection.chords`; phase 5's file says a long chord counts
  once there), and `endingGroups` and `leaveBy`, which count holds as `bars ÷ hold` and so already follow a section's
  bars, but would let a group leave partway through a long chord.
- **The tune does not read a length.** A chord is 16 slots to `writeTune`, `tuneBar`, `counterBar` and `cutInBars`
  whatever its length. A length other than 1 is not sung yet: on a chord of two holds the tune's sixteen slots fall in
  the chord's first hold and its second is silent, and a sung bar (`isSungBar`) is read the same way. That is what the
  arithmetic gives, not a rule; how a long chord is sung is phase 5's, by ear on the board.
- **Not in it:** any draw of a length; a pin form for one; a length in a label, a HUD line or a sweep report.

### 1.7 No new 4s and 16s

- Code written in this phase names no literal 4 or 16 for a meter, a beat or a bar. It reads `BEATS_PER_MEASURE`, or a
  number worked out from it (`TUNE_SLOTS_PER_BEAT`).
- No task foreseen needs the steps in a measure. If one does, it is one new constant beside `BEATS_PER_MEASURE`,
  worked out from it, not a fourth private copy.
- No existing 4 or 16 changes. §7.4 is the map of them for the meter work.

### 1.8 The theme sheet's table (`docs`)

- `docs/reference/THEME_AND_ASPECT_SHEETS.md` gains one section after "The song bands (roadmap 100)": a table, a row a
  theme, the same fourteen rows in the same order, with four empty columns: character weights, the bass rule, the
  mood, the swell bands. A line over it says which phase fills each column and that a value is written here before it
  is written in `src/data/bands/themes.ts`.
- Nothing in `src/` reads it.

### 1.9 What this phase leaves alone

- No draw is added, removed or reordered on any stream.
- No `?pin=` form, `?debug` line or band key is added.
- None of Hymn's numbers is retuned.

---

## 2. Target File Structure

```text
src/
├── data/
│   ├── tuneStyles.ts            NEW   TuneStyle, TUNE_STYLES.hymn, the style of a character
│   ├── tuneStyles.test.ts       NEW
│   ├── tuneCells.ts             NEW   TUNE_SLOTS_PER_BEAT, meterGroups, strongBeats, cellNotes
│   ├── tuneCells.test.ts        NEW
│   ├── tuneTables.ts            the ten cells as groups; the TuneGroup and TuneCell types
│   ├── tuneTables.test.ts       rewritten for the new shape
│   └── bands/singer.ts          the shortest note through cellNotes
├── constants/index.ts           thirteen TUNE_ constants leave
├── types/song.ts                SongCharacter; Song.character; SongSection.character?; Written.lengths?
├── engine/
│   ├── tuneMaker.ts             a style argument; Tune.style; cells through cellNotes
│   ├── tuneBars.ts              where a measure falls in a section (chord and bar), reading lengths
│   ├── songSingers.ts           tunesFor / tunesOf / songTunes take styles; passIndexOn, isFullerPass,
│   │                            tuneBarOn, counterBarOn read lengths
│   └── songForm.ts              Song.character; the place-taking layer; barsOf reads lengths
└── systems/
    ├── spawnSystem.ts           the place-taking start; generateSongStart on top of it
    ├── tuneSweep.ts             the tune's own style; cells through cellNotes; lengths in its recount
    ├── tuneSweepReport.ts       the tune's own style's odds
    ├── songListing.ts           a section's bars through the shared reader
    └── chordSweepTallies.ts     a song's bars through the shared reader
scripts/sketch/
├── tunes.harness.ts             also writes the sweep under Trench's and Polar Low's bands
├── songRun.harness.ts           also writes its report to scripts/sketch/out/
└── howBusy.harness.ts           also writes its report to scripts/sketch/out/
docs/
├── reference/THEME_AND_ASPECT_SHEETS.md   the new table
├── reference/TUNE_SHEET.md                the numbers' new home
├── SONG_SYSTEM.md, MELODY_SYSTEM.md, HARMONY_SYSTEM.md   the character, the style, the place, the length
└── todo/roadmap.md, todo/plan.md          the 105 entry and Stage 8's line (Q8)
```

Test files beside each source file above change where a signature does. `CLAUDE.md` changes by Q1's ruling: one
sentence, in his words, before the `lengths` slice merges.

---

## 3. Implementation Boundaries & Constraints

- **Always:**
  - The Melody Logic guardrail: a tune's note is a degree and an octave, a read note a slot index 0 to 7, never a
    pitch string; a progression never stores a letter; a chord's notes are worked out, never written by hand, saved
    or linked.
  - Seeded and deterministic: every stream's name and the order of its draws are as they are.
  - The tune maker stays pure: no song, no robot, no store, no clock. `src/data/` imports nothing from
    `src/engine/`.
  - No dead fields: a field, a flag, a type or a constant lands with its first reader.
  - A record's ids (`hymn`, cell names, family names) are ids, not display text; nothing here is user-facing, so
    `src/content/` is untouched.
  - Run the focused tests, the type check and lint before each commit; one commit a task.
- **Ask first:**
  - Any change to `CLAUDE.md` (Q1).
  - Any difference in a sweep's kept output that looks intended.
  - Touching a file outside §2.
- **Never:**
  - Retune a number, add a cell, a style, a character or a draw.
  - Change an existing literal 4 or 16.
  - Add a permanent test that pins Hymn's tunes note for note.
  - A test that reads a source, doc or CSS file's text. The sweeps' before-and-after comparison is a manual gate on
    files the harnesses write, not a test.
  - Write to a save, a link, a store shape or the audio and animation architecture.

---

## 4. Code Style & Architecture Conventions

The repo's: pure functions in `src/engine/` and `src/data/`, a comment on each export saying what it gives and which
spec section it is from, tables as `as const satisfies`. The record, as a shape to follow (names may settle in the
plan):

```ts
// src/data/tuneStyles.ts
import type { SongCharacter } from '../types/song';
import type { TuneCellName, TuneFamily } from './tuneTables';

/** The numbers and tables one kind of tune is written by (docs/specs/AUDIO_OVERHAUL_GROUNDWORK.md §1.2). */
export interface TuneStyle {
  id: SongCharacter;
  /** An idea's first note: the first chord's third (or fourth), fifth, root, laid end to end on one draw. */
  startOdds: readonly [number, number, number];
  /** A move in the figure: one step down, the same note, one step up, a skip down, a skip up. */
  moveOdds: readonly [number, number, number, number, number];
  /** An idea's kind: moved up, moved down, again, inverted. */
  kindOdds: readonly [number, number, number, number];
  leapSteps: { fourth: number; fifth: number };
  leapOdds: { fourth: number };
  againSameOdds: number;
  varyOdds: { last: number };
  window: { behind: number; ahead: number };
  aHeadroom: number;
  bSwapOdds: number;
  halfCloseSlots: number;
  landingSlots: number;
  spanMin: number;
  /** The cells and the form families it may draw, in the order a draw picks from. */
  cells: readonly TuneCellName[];
  families: readonly TuneFamily[];
}

export const TUNE_STYLES = {
  hymn: {
    id: 'hymn',
    startOdds: [0.5, 0.35, 0.15],
    // ... each value as it stands in src/constants/index.ts today
  },
} as const satisfies Record<SongCharacter, TuneStyle>;
```

---

## 5. Testing & Verification Requirements

### 5.1 Tests (Vitest, beside the file)

Tests import and call what they check. A task with no behaviour (a moved constant, a doc, the sheet's table) gets no
test; its **Proof** line names the read. Nothing here is copied from a spec written before 2026-10-23.

| Behaviour | Test |
|---|---|
| A style restricts the draw | `tuneCells` with a made-up style of three cells and one family draws only those, over many streams |
| A style's numbers reach the maker | `writeTune` with a made-up style (a narrower window; a swap odds of 1) writes tunes inside that window, every B a swap |
| A tune names its style | `writeTune(...).style` is the style's id; `tuneWindowOf` reads that style's window |
| A style record is drawable | Each record of `TUNE_STYLES`: its odds add to 1, its cells hold two note counts or more, its lists name real cells and families |
| The character picks the style | `tunesFor` handed a made-up style for the bridge alone writes the bridge in it and the verse and chorus in Hymn; `songOf(...).character` is `'hymn'` |
| A section's character wins over its song's | The helper that reads a section's character, on a hand-made song |
| The memo tells styles apart | `tunesOf` at one world, place and written progressions, with two styles, gives two writings |
| The cells' shape | `tuneTables.test.ts`: each cell's groups add to `meterGroups(BEATS_PER_MEASURE)` in beats; `cellNotes` gives each cell the starts and lengths of the table in §1.4 |
| Strong beats | `strongBeats(4)` is `[0, 2]`; the sweep's `grid` check faults a hand-made note across a strong beat |
| Start at a place | The place-taking start at `openingPlace(env)` equals `generateSongStart` for the same env; at a song's chorus, the robots `outOn` gives are Active with `runEnd`'s exit and the rest Docked with `entranceOf`'s entrance; one past the last section, nobody is out |
| Lay at a place | The new `songForm.ts` function at each place of a song equals `stepSong` walked there from the opener, starts aligned |
| Lengths in the arithmetic | With made-up lengths `[2, 1, 1]` and `[4, 1]` at holds 1, 2 and 4: a section's bars; the chord and the bar inside it on every measure of two passes; `chordInSection`; `passIndexOn`; `isFullerPass`'s pass |
| An absent length is 1 | The same readers on a `Written` with no `lengths` give what `[1, 1, …]` gives |

Existing tests keep their expectations. Their call sites gain a style argument where a signature gains one (Q2);
`tuneTables.test.ts` is rewritten for the new shape; imports move with the thirteen constants; a test that reads a
cell's notes reads them through `cellNotes` (Crawford's ruling at Task 13, 2026-12-21, so the cells' new shape leaves
those tests as they are). Nothing else in a test changes, and a test that needs more than that is a finding to stop
on.

### 5.2 The sweeps (a manual gate)

1. **Before the first code task**, on `main`: the two harnesses that only print learn to write their report to
   `scripts/sketch/out/` (the cost tables stay on the console), and the tunes harness learns to write the sweep under
   Trench's and Polar Low's bands as two more files. Run all four; copy `scripts/sketch/out/` to
   `scripts/sketch/out/baseline/` (ignored, as the folder is).
2. **At the end of each slice**: run all four again and compare each written file with its baseline
   (`git diff --no-index`). The files must be the same but for a line that names the run's date or time.
3. A difference is a fault in the slice. It is fixed before the next slice starts.

### 5.3 Before the PR

`npm run build:types`, `npm run lint`, `npm test`, `npm run build`, and §5.2's comparison clean. There is nothing to
listen for; a short run of the dev server on one preset link, to see a world start and sing, is the look.

---

## 6. Git & Workflow Context

- Crawford handles branches, pushes and PRs. Claude commits a task at a time on the branch he names.
- Branches: `feature/audio-groundwork-<slice>`, from `main` (names his to change).
- Commit pattern: `feat(105): …`, `refactor(105): …`, `docs(105): …`, one a task, each naming its proof.
- This spec, the intent and the plan ride `docs/audio-overhaul-intent` until his PR.

---

## 7. Rulings, Assumptions and the Map

### 7.1 The nine questions, ruled

Crawford ruled all nine on 2026-12-20, each as Claude recommended. The way not taken is kept in a line where it
explains the ruling. Nothing here is open.

1. **The length's home: on `Written`.** The tune is written from `Written`, a type's sections share it, and phase 5
   will want the tune to read the length. (Not on `SongSection` beside `written`: the length would be split from the
   progression it belongs to.) Melody Logic's "a progression is a key and roles" is then extended by him, in his
   words, before the `lengths` slice merges. That edit to CLAUDE.md is his alone.
2. **The style argument is required, with no default**, so a caller in phase 3 cannot forget it and write Hymn by
   silence. About 220 calls in `tuneMaker.test.ts` and `songSingers.test.ts` gain an argument; their expectations do
   not change. This is more than the intent's "only an import may change", and is accepted.
3. **Which numbers are a style's: as §1.2 has them.** `TUNE_SLOTS_PER_CHORD`, `TUNE_OCTAVES`,
   `TUNE_COUNTER_UNDER_MIN` and `TUNE_REDRAWS_MAX` stay constants; `TUNE_SPAN_MIN` goes in the record. `TUNE_OCTAVES`
   waits on the umbrella's question 5.
4. **The tunes memo's key takes the style now**, though one style cannot collide with itself.
5. **Trench and Polar Low are the tune sweep's two extra themes**, and the harness writes their files on every run
   from now on, not only for this phase.
6. **`meterGroups` answers for four only and throws for any other count**, so the meter work must decide 5 and 6 and
   cannot inherit a guess.
7. **Three PRs, each closing on §5.2's comparison shown to him, no listen:** (a) `baseline`, `style`, `character`,
   `cells`; (b) `start`; (c) `lengths` and `docs`. (b) is what phase 2 needs first and may go ahead of (a); the plan
   sets the order.
8. **The plan's first task writes roadmap 105** and replaces plan.md Stage 8's "No number yet", on this docs branch.
9. **"No change in sound" stays as worded:** stated once, as the proof of a reshaping (§1, §5.2), and not as a rule
   on later phases or a promise to any world, save or link.

### 7.2 What Claude assumed

- The character and the style are one-to-one in this phase, so `TUNE_STYLES` is keyed by character. If phase 3 wants
  two characters to share a style, the lookup function is the one place that changes.
- A section's character is read from the type's first section that is no connector, because `tunesFor` writes one
  tune a type. "The bridge pulls a different character" then means every bridge of the song; a song has one bridge in
  every shipped shape (not checked shape by shape).
- The place-taking start keeps roster indices, as `generateSongStart` does, because the board may ask before any robot
  exists. If the board has real robots in hand it can call the `songForm.ts` layer with their ids.
- `scripts/perf/robot-loudness.mjs` keeps calling `openSong`; nothing about it changes.
- `endingGroups` and `leaveBy` are left counting holds. Under lengths other than 1 a thinning group could leave inside
  a long chord; phase 5 owns that.
- The system docs (`SONG_SYSTEM.md`, `MELODY_SYSTEM.md`, `HARMONY_SYSTEM.md`, `TUNE_SHEET.md`) are updated in the
  `docs` module, and CLAUDE.md's reference lines for them only if a new term needs naming there.

### 7.3 Out of scope (deferred)

- Any new style, cell, move, form or character draw; palette, shape and repeat-literalness fields; rest and
  anticipation flags: phase 3.
- Three places that hold only for Hymn's numbers, which a second style meets (found by the review of Tasks 5 to 10,
  2026-12-21; phase 3): the tune sweep's `breath` check reads the breath from the chord's middle
  (`TUNE_SLOTS_PER_CHORD / 2`), not the style's `landingSlots`, so a landing longer than 8 slots fails it; `octaveShift`
  (`tuneBars.ts`) counts on the window spanning three octave numbers at most, which Hymn's nineteen semitones do; and
  `octaveNear` (`tuneMaker.ts`) counts on a window of twelve semitones or more.
- The tunes memo is shared because no section carries a character yet (found by the review of Tasks 11 and 12,
  2026-12-21; phase 3). `songFrom` works out the styles from its section plans before any section is built, and a plan
  has no `character`. `songTunes` works them out from the finished song. Once phase 3 sets a section's character, the
  two must read it alike. If they don't, `songFrom` writes the tunes and reserves each section's back slots
  (`sectionNeeds`) in the song's style, while the singers sing the tunes `songTunes` writes in the section's. The
  guard is `songSingers.test.ts`'s "songTunes after songOf writes nothing new", which catches it only once a world it
  reads draws a character. Phase 3 also decides whether `sameSong`, the check that redraws a setlist song too like an
  earlier one, reads the character.
- A chord length other than 1 being drawn or sung; whether passes, the ending and the section maps count chords or
  holds; a group leaving on a chord change: phase 5.
- Changing any existing 4 or 16; `meterGroups` beyond four; any other time signature: the meter work.
- Two places still say "the chord's middle" where the rule is now "a strong beat" (found by the review of Tasks 13 to
  15, 2026-12-21; the meter work). They agree with `strongBeats` in four, where the strong beats are slots 0 and 8, and
  part from it once a meter has other groups. `tuneMaker.test.ts`'s "every note: an even slot, 2 to 8 slots, its side
  of the middle" holds a note to its side of `TUNE_SLOTS_PER_CHORD / 2`, kept by §5.1's rule that existing tests keep
  their expectations. The sweep's `breath` check is the other one, named above for phase 3. §7.4 maps `src/` only, so
  neither is on it.
- The listening board: phase 2. Moving a running world to another place: the board and the transport.
- Retuning Hymn (the umbrella's open question 12). A theme key, band key or pin part. A permanent pin of Hymn's tunes.

### 7.4 The map of 4s and 16s (read 2026-12-20; none is changed)

Literals that stand for beats in a bar, sixteenths in a beat or steps in a bar. Comments that only say "1..16" are
listed where they state a contract.

| File | Line | What it says |
|---|---|---|
| `src/constants/index.ts` | 325 | `TUNE_SLOTS_PER_CHORD = 16` |
| | 359, 362 | `TUNE_HALF_CLOSE_SLOTS = 4`, `TUNE_LANDING_SLOTS = 8` (a quarter and a half of 16; they move to the record as they are) |
| | 762 | `BEATS_PER_MEASURE = 4` |
| `src/engine/beatClock.ts` | 47 | `step` is 1..16 |
| | 56 | `ppq / 4`: a sixteenth in ticks |
| | 57 | `perMeasure = BEATS_PER_MEASURE * 4` |
| | 90 | `currentBeat = at.sixteenth / 4` |
| `src/engine/clickTrack.ts` | 12, 13 | its own `BEATS_PER_MEASURE = 4` and `SIXTEENTHS_PER_BEAT = 4` |
| `src/engine/audioEngine/busLifts.ts` | 330 | `STEPS_PER_BAR = BEATS_PER_MEASURE * 4` |
| | 402 | a fade read at `step ÷ 16` (comment; the code reads `STEPS_PER_BAR`) |
| `src/engine/AudioEngine.ts` | 144, 839, 1882 | comments: the 16-step measure, `at.step` 1..16 |
| `src/engine/melodyGenerator.ts` | 274 | `DEFAULT_SUBDIVISIONS = 16` |
| | 477 | `[4, '4n']` and its neighbours: note names by sixteenths |
| `src/engine/melodyDevelopment.ts` | 21 to 25 | sixteenths by note name: `'4n': 4`, `'1n': 16`, `'2m': 16`, `'4m': 16` |
| | 129, 131 | a length's name: `>= 16` is `'1n'`, `>= 4` is `'4n'` |
| `src/engine/tuneBars.ts` | 90 | `QUARTER = TUNE_SLOTS_PER_CHORD / 4` |
| | 246 | `BAR_STEPS = 16` |
| | 250, 252 | a length's name, as `melodyDevelopment.ts`'s |
| `src/engine/tuneMaker.ts` | 45 | a note's slot is 0 to 14 and even, its length 2, 4, 6 or 8 (comment, a contract) |
| | 931 | `half = TUNE_SLOTS_PER_CHORD / 2` (`counterOf`) |
| `src/engine/songSingers.ts` | 379 | `SUNG_FROM_STEP = 9`: the bar's second half |
| `src/engine/songForm.ts` | 113, 115 | `holdFor` gives 1, 2 or 4 bars (a hold, not a meter; listed because a hold of 4 bars is 16 beats) |
| `src/data/bands/singer.ts` | 35 | `slotSeconds` reads `BEATS_PER_MEASURE` and `TUNE_SLOTS_PER_CHORD`; its comment says `15 × hold ÷ bpm` |
| `src/data/noteValues.ts` | 4, 13, 27 to 33 | 4/4 note values in beats: `'1/16': 0.25`, `'1/4': 1`, `'4': 16` |
| `src/systems/audioSwells.ts` | 63 | `TICKS_PER_MEASURE = 16` |
| `src/systems/stationFadeSystem.ts` | 39 | `BEATS_PER_MEASURE * 4 - (at.step - 1)` |
| `src/systems/tuneSweep.ts` | 210 | `POSITIONS = TUNE_SLOTS_PER_CHORD / 2` |
| | 325 | `HOLDS = [1, 2, 4]` |
| | 353 | `16 * inChord + e.startStep - 1` |
| | 1069 | an event must end by step 16 |
| | 1114 | `middle = TUNE_SLOTS_PER_CHORD / 2` (becomes a read of `strongBeats`, §1.4) |
| | 1117 | a note is 2, 4, 6 or 8 slots |

Files that read `BEATS_PER_MEASURE` only to turn seconds into bars, with no literal beside it: `songForm.ts`
(`gapBars`), `sectionGroups.ts` (lines 74 and 171), `robotSystems.ts` (line 99), `lifecycleSim.ts` (227, 513),
`busyRun.ts` (296), `catalogueRun.ts` (207).

Not read line by line for this map, and so not vouched for: `src/engine/audioEngine/melodyRegistry.ts`,
`src/engine/noteEvents.ts`, `src/engine/companySeats.ts`, `src/systems/workLoop.ts`,
`src/utils/robotAudibility.ts` and `src/types/Robot.ts` (each names `startStep` or sixteenths; a search for a literal
16 in them found none), and every test file.
