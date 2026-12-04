# Song System Guide

A world plays songs built from sections. The song form decides two things: **the chord** every note takes, and **who
is out** of their stations playing. It is roadmap 97, built from the spec
[docs/specs/SONG_FORM.md](specs/SONG_FORM.md) and the plan [docs/tasks/SONG_FORM.md](tasks/SONG_FORM.md), whose
Results hold the gates' numbers. A cast company sings by seat: its first lead plays its own melody and the members
out with it harmonise or double it (the company melody, roadmap 99, [The cast](#the-cast)); freelancers play their
own. The melody journey still develops each melody ([MELODY_SYSTEM.md](MELODY_SYSTEM.md)).

```
the world's key ──▶ the setlist: the opener, then 3 or 4 songs, cycled          (worked out, never stored)
                      └─ a song: a shape, a progression for each section type,
                         each section's passes, its gap
                              └─ the section playing: first bar, bars, hold, cast  (remembered on the locale)
                                     │
                     ┌───────────────┴────────────────┐
              the chord                          who is out
   (stepNotes reads chordRowAt for          (stepSongLifecycle writes each
    the measure a note sounds in)            robot's two moves from the cast)
```

## Where it lives

| File | What it holds |
|---|---|
| [`src/types/song.ts`](../src/types/song.ts) | `SectionType`, `CastRole`, `Progression`, `SongShape`, `CastRow`, `SongSection`, `Song`, `LaidSection`, `SongState` |
| [`src/data/songTables.ts`](../src/data/songTables.ts) | The three tables: `PROGRESSIONS`, `OPENER` and `SHAPES`, `CAST_ROWS`. Ids and chord-table row numbers only |
| [`src/engine/songForm.ts`](../src/engine/songForm.ts) | The form, pure: `holdFor`, `passChoices`, `sectionBars`, `songOf`, `setlistSize`, `castGroups`, `castOf`, `openSong`, `stepSong`, `forecast`, `chordRowAt`; a robot's two moves, `runEnd` and `entranceOf` |
| [`src/constants/index.ts`](../src/constants/index.ts) | `HOLD_SLOW_BELOW_BPM`, `HOLD_FAST_FROM_BPM`, `LONG_PROGRESSION_OVER`, `PASSES_LONG`, `PASSES_SHORT`, `PASSES_BRIDGE`, `PASSES_INTRO`, `SETLIST_MIN`, `SETLIST_MAX`, `GAP_SECONDS_MIN`, `GAP_SECONDS_MAX`; `RECALL_LEAD_SECONDS` |
| [`src/engine/harmonySystem.ts`](../src/engine/harmonySystem.ts) | The chord table, read by row: `chordRow`, `CHORD_ROW_COUNT` ([HARMONY_SYSTEM.md](HARMONY_SYSTEM.md)) |
| [`src/systems/robotSystems.ts`](../src/systems/robotSystems.ts) | The docking step on the form: `stepSongLifecycle`, `SongLifecycleSnapshot`, `recallLeadBars`, the tick `tickRobotLifecycle`, `replayLifecycle` ([ROBOT_LIFECYCLE.md](ROBOT_LIFECYCLE.md)) |
| [`src/systems/spawnSystem.ts`](../src/systems/spawnSystem.ts) | The start on the opener: `generateSongStart`, `SongStartEntry`, `StartSection`, `songStartState`, `companyIdsByIndex`, `spawnInitialRoster` |
| [`src/engine/AudioEngine.ts`](../src/engine/AudioEngine.ts) | `stepNotes` reads a note's chord as `chordRow(chordRowAt(song, at.measure, env))` |
| [`src/systems/lifecycleSim.ts`](../src/systems/lifecycleSim.ts) | The song sim and the song run's rows: `buildSongSimRoster`, `runSongSim`, `tallySongRun`, `formatSongReport` |
| [`scripts/sketch/songRun.harness.ts`](../scripts/sketch/songRun.harness.ts) | The song run, `npm run sketch:songs` |
| [`src/components/debug/hudLines.ts`](../src/components/debug/hudLines.ts) | The `?debug` overlay's song line |

`songForm.ts` imports `alea`, the constants, `songTables.ts` and types, and nothing else: no store, no clock, no Tone,
no GSAP. Its memo only saves redrawing.

## The words

- **A section** is one part of a song: one of nine **section types** (`SectionType`): `intro`, `verseIntro`, `verse`,
  `verseOutro`, `chorusIntro`, `chorus`, `chorusOutro`, `bridge`, `outro`. The four with `Intro` or `Outro` in the name
  are the **small sections**.
- **A progression** (`Progression`) is rows of the chord table in playing order, and the section types it can go in.
- **A shape** (`SongShape`) is a written order of section types. The **opener** is the shape every world starts on;
  the other three are dealt into the setlist.
- **A song** (`Song`) is a shape as a world's key draws it: a progression for each section type, each section's
  passes (`SongSection`), and its gap in whole seconds.
- **The setlist** is a world's opener and the 3 or 4 songs after it. Song 0 is the opener, played once; songs 1, 2, 3
  and on take the setlist's slots in turn, round and round.
- **The hold** is the bars one chord lasts. **A pass** is one time through a section's progression.
- **The cast** is the robots a section has out. It is drawn from **four groups** (`CastRole`): `verse`, `chorus`,
  `bridge` and `elsewhere`.
- **The gap** is the silence after a song: no cast, the last chord held.
- **A laid section** (`LaidSection`) is a section as it was laid out on its first bar: its place in the shape
  (`index`; one past the last is the gap), its first bar (`start`), its `bars`, its `hold` and its `cast`.
- **The forecast** is the sections after the one playing, through the next song's first, laid out as they would be if
  the tempo and the companies stayed as they are now.

## What is worked out, and what is remembered

**Worked out from the world's key alone,** every time it is asked (`songOf`), never stored: which songs, each song's
shape, which progression each section type plays, how many passes, how long the gap. The same world plays the same
songs, whichever song is asked for first.

**Remembered** on the locale as `Locale.song` (a `SongState`: `songIndex` and the laid `section`), because a section
is laid out once and then kept: where it began, its bars, the hold it took from the tempo on its first bar, and the
robots it cast from the companies as they stood then. It is plain JSON and live state like `docking`: the lifecycle
tick writes it on the measure a section begins and on no other, and it is never saved, linked or shown. A new world, a
loaded save and an opened link each build a new locale, so each starts on its opener. A power-off pause freezes the
measures, so the song resumes on the bar it stopped on.

## The three tables

All three are in [`src/data/songTables.ts`](../src/data/songTables.ts). Crawford left every row unstruck on
2026-12-02, and Gate A moved none of them.

### The progressions (`PROGRESSIONS`)

The chord table is twelve rows in `harmonySystem.ts`. The chord names are a reading of each row's eight notes; the
code stores only the row numbers.

| Row | Chord | Row | Chord |
|---|---|---|---|
| 0 | C (major 9), home | 6 | B♭ (6/9) |
| 1 | C sus (an F chord over C) | 7 | B♭ sus (an E♭ chord over B♭) |
| 2 | D minor 7 | 8 | A♭ (major 7, sharp 11) |
| 3 | G7 over F | 9 | D♭ (major 7) |
| 4 | G (add 9) | 10 | B9 |
| 5 | A minor 11 | 11 | E7, altered |

| Id | Rows | Chords | Goes in |
|---|---|---|---|
| `home-walk` | 0 1 2 4 | C · C sus · Dm7 · G | verse |
| `long-climb` | 0 2 3 4 5 | C · Dm7 · G7/F · G · Am11 | verse |
| `lift` | 0 4 5 1 | C · G · Am11 · C sus | chorus |
| `flat-side` | 0 6 8 4 | C · B♭ · A♭ · G | chorus |
| `far-side` | 6 7 8 9 | B♭ · B♭ sus · A♭ · D♭ | bridge |
| `turn-home` | 8 9 10 11 | A♭ · D♭ · B9 · E7 | bridge |
| `open` | 0 1 4 | C · C sus · G | intro |
| `close` | 2 4 1 0 | Dm7 · G · C sus · C | outro |
| `pre-verse` | 3 4 | G7/F · G | verseIntro |
| `pre-chorus` | 2 3 | Dm7 · G7/F | verseOutro, chorusIntro |
| `turnaround` | 10 11 | B9 · E7 | chorusIntro |
| `settle` | 1 0 | C sus · C | chorusOutro |

### The shapes (`OPENER`, `SHAPES`)

| Id | Order |
|---|---|
| `opener` (`OPENER`) | intro · chorus · verse · chorus · outro |
| `two-verses` | intro · verse · verseOutro · chorus · verse · verseOutro · chorus · outro |
| `bridge` | intro · verse · chorusIntro · chorus · bridge · chorusIntro · chorus · outro |
| `back-to-verse` | verseIntro · verse · chorus · chorusOutro · verseIntro · verse · outro |

Between them every section type is used, so every type is heard in every world. A song ends when its shape runs out,
whatever its last section is; nothing in the form says an outro ends a song.

### The cast rows (`CAST_ROWS`)

One row per section type (`CastRow`): either the groups it has out of its own (`{ out: [...] }`), or the players of
the section beside it (`{ borrows: 'next' | 'before' }`).

| Section type | Row | Who is out |
|---|---|---|
| `intro` | `{ out: ['elsewhere'] }` | The elsewhere group |
| `verseIntro` | `{ borrows: 'next' }` | The next section's players (the verse's) |
| `verse` | `{ out: ['verse'] }` | The verse group |
| `verseOutro` | `{ borrows: 'before' }` | The section before's players (the verse's) |
| `chorusIntro` | `{ borrows: 'next' }` | The next section's players (the chorus's) |
| `chorus` | `{ out: ['chorus'] }` | The chorus group |
| `chorusOutro` | `{ borrows: 'before' }` | The section before's players (the chorus's) |
| `bridge` | `{ out: ['bridge'] }` | The bridge group |
| `outro` | `{ borrows: 'before' }` | The section before's players, whoever they are |

The small sections and the outro borrow, so nobody comes out for a section shorter than the trip home. A borrower
borrows the **groups**, not the robots: it reads its neighbour's row from the companies as they stand on its own first
bar, as every section does (`castOf` recurses to the neighbour with the same groups). With the companies unchanged
that is the neighbour's robots exactly. Every row names one group, so at a boundary one group goes home and another
comes out.

## A section's length: the hold and the passes

**bars = chords in the progression × the hold × the passes** (`sectionBars`).

**The hold** (`holdFor(bpm)`) is the world's alone, never a progression's: 1 bar under `HOLD_SLOW_BELOW_BPM` (80), 4
from `HOLD_FAST_FROM_BPM` (160), 2 between. A section takes its hold from the tempo on its first bar and keeps it to
its last. Crawford moved the thresholds from 60 and 120 to 80 and 160 at Gate A (2026-12-03, "go with option 2"), so
from 40 BPM up a chord lasts 3 to 6 seconds; under 40 a chord holds one bar and cannot be shorter.

| Tempo | Hold | One chord lasts |
|---|---|---|
| 20 (the slider's floor) | 1 | 12 s |
| 25 (the slowest seeded) | 1 | 9.6 s |
| 40 | 1 | 6 s |
| 79 | 1 | 3.0 s |
| 80 | 2 | 6 s |
| 159 | 2 | 3.0 s |
| 160 (the fastest seeded) | 4 | 6 s |
| 200 (the slider's top) | 4 | 4.8 s |

**The passes** (`passChoices(type, chordCount)`):

| Section type | Passes |
|---|---|
| `verse`, `chorus` | `PASSES_LONG` (2 or 3) on a progression of more than `LONG_PROGRESSION_OVER` (4) chords; `PASSES_SHORT` (3 or 4) on a shorter one |
| `bridge` | `PASSES_BRIDGE` (2) |
| `intro` | `PASSES_INTRO` (2) |
| `outro` and the four small sections | 1 |

A song draws its chorus's passes once, so every chorus of a song is the same length. Each verse of a shape draws its
own, so two verses of one song differ by one pass at most, on the same chords with the same robots.

## The setlist and its draws

`songOf(worldKey, songIndex)` hands back a copy of song `songIndex` of a world; `setlistSize(worldKey)` how many songs
its setlist holds (3 or 4, the opener not among them). The key is `worldKeyOf(coordinates)` (`melodyJourney.ts`),
`${x}:${y}`. Three kinds of `alea` stream on it, each read once and memoised per key:

| Stream | Draws |
|---|---|
| `${worldKey}:song:setlist` | The setlist's size, `SETLIST_MIN` to `SETLIST_MAX`; then the order of `SHAPES`, shuffled. Slot *i* takes shape *i* of that order, round, so every shape is in before one repeats |
| `${worldKey}:song:slot:${i}` | Slot *i*'s song |
| `${worldKey}:song:opener` | The opener's song |

A song takes a fixed number of draws for its shape, whatever they are used for: one per section type for its
progression (an even pick from those tagged for the type, in the order intro, verseIntro, verse, verseOutro,
chorusIntro, chorus, chorusOutro, bridge, outro), one for the chorus's passes, one per section of the shape for its
passes, and one for the gap (`GAP_SECONDS_MIN` to `GAP_SECONDS_MAX`, 10 to 20 whole seconds). A section type keeps one
progression for the whole song. A slot that comes out alike in every draw to an earlier slot draws again from its own
stream, so no two songs of a setlist are alike. It draws again at most 100 times (`SLOT_REDRAWS_MAX`, local to
`songForm.ts`; a match is about 1 in 350), then throws: tables that allow too few songs of a shape to fill a setlist
fail on the first read instead of looping. A song comes back as itself: at the same tempo with the same
companies it is the same bar for bar.

## The cast

`castGroups(roster, songIndex)` hands out the four groups from a roster (`CastRobot`: a robot's `id` and `companyId`,
in roster order), each group a list of ids in roster order. The companies are listed in roster order, by each one's
first robot, and the list is **turned `songIndex` places**, so each company takes the chorus in its turn and no two
songs in a row have the same company on it (Crawford, 2026-12-02: "turn it"; which company starts is not a rule).

| Companies | `chorus` | `verse` | `bridge` | `elsewhere` |
|---|---|---|---|---|
| Four or more | The first in the song's order | The second | The third | The fourth, with the freelancers. A fifth joins the verse, a sixth the bridge, turn about |
| Three | The first | The second | The third | The freelancers |
| Two | The first | The other | The freelancers | The freelancers |
| One, with freelancers | The company | Every second freelancer, from the first | The other freelancers | The bridge group |
| None, or one that holds every robot | Every third robot, from the second | Every third robot, from the first | Every third robot, from the third | The bridge group |

With one company or none there is nothing to turn. A group with nobody in it takes the verse group's robots, so no
section is left empty. The cast reads company membership only: never Mute or Solo, and never the Audio Load budget,
which keeps its first-come rule (a cast larger than the tier is heard in part).

`castOf(song, index, groups)` is the players of section `index`: the groups its row names, or a borrower's
neighbour's. Past the song's sections (the gap) it is nobody.

**What a cast company plays** is not the cast's to say: whenever a group is a company, its members out sing by seat
(roadmap 99, [MELODY_SYSTEM.md](MELODY_SYSTEM.md#the-company-melody-roadmap-99)). `seatsAt(roster)` deals each
company's members out, in roster order, lead, second chair, third chair, round robin; the first lead plays its own
melody, the chairs harmonise it on the measure's chord, a later lead doubles it, and the first lead sits about 3 dB
over its chairs. A freelancer group (the intro in every seeded world, a bridge with two companies) plays its own
melodies. At a handover each company out has its own seats. No row field says so: an arrangement field is Stage 4's.

## The step

Once a measure, inside the lifecycle's own tick and before any robot moves, the song moves on (`stepSong`). Inside the
section playing it hands back **the same object**: its bars, hold and cast stay as laid out, whatever the tempo and
the companies do. On the bar line after its last bar, the next section is laid out there, with its hold from the tempo
then and its cast from the companies as they then stand: the next section of the song, the gap after the last, the
next song's first after the gap. A jump of many measures lays each section out in turn. `openSong(start, env,
roster)` lays the opener's intro out on `start`.

**The gap** is the song's gap seconds in bars at the tempo on its first bar, rounded to the nearest bar and at least
one: 1 or 2 bars at 25 BPM, 8 to 17 at 200. It casts nobody, so the run of every robot out ends on the song's last
bar, and the sound stops together on that bar line. The ending needs no code of its own.

**The forecast** (`forecast(song, env, roster)`) is what lets robots move before a bar line: a robot leaving at a
boundary is recalled `recallLeadBars(bpm)` before it (`RECALL_LEAD_SECONDS`, 24 s, in bars rounded up), and one
coming out begins `Undocking` one bar before it, because the docking machine moves one state a measure. From inside a
gap the forecast is the next song's first section alone.

`stepSongLifecycle(roster, song, measure, env)` returns `{ roster, song }`. It steps the song, reads the forecast once,
writes each robot's two moves from the section playing and the forecast, moves each robot one state at most, and
steps each battery's gauge. The moves are written again every measure, so a tempo change or a company edit is read on
the next tick:

| Robot | Its move |
|---|---|
| `Active`, in the playing section's cast | `exitsAtMeasure` is the last bar of its **run**: the unbroken row of sections, from the one playing, that cast it |
| `Active`, not in the playing cast | It leaves at once: the exit it has if sooner, or the lead from now |
| `Docked`, in the playing cast | `entersAtMeasure` is the next measure |
| `Docked`, cast by a section to come | `entersAtMeasure` is the first bar of the first section to come that casts it |
| `Undocking` or `Recalled` | It keeps its hold and its moves |

So everyone changes on one bar line: at a boundary the leavers land `Docked` and the arrivals land `Active` on the
same measure, and the station fade ends the leavers' sound on it. A robot cast by two sections in a row stays out (a
verse company plays through the verse outro). The battery is a gauge on the two moves: 10 on the bar line after the
exit, 100 on the entrance. The docking machine itself, its transitions, the tick and the replay are in
[ROBOT_LIFECYCLE.md](ROBOT_LIFECYCLE.md).

**"At the next section."** For the chords this is exact. For the cast it is exact unless a company changes in a
section's last 24 seconds: then the bar line reads the companies fresh, and the machine puts it right with what it
already has. A robot already recalled that the new cast wants lands `Docked` on its hold and comes straight back out
(a turn-back, if it is not yet in its station); one left `Active` that the cast does not want is recalled on that
tick and plays its way home. A big tempo jump upward late in a section can recall a robot with less than its trip left; it
plays until it is in its station.

| The user | The section playing | The next section |
|---|---|---|
| Drags the tempo | Keeps its bars, its hold and its cast; its notes speed up or slow down at once | Takes its hold from the tempo on its first bar |
| Makes or deletes a company, or moves a robot between companies | Keeps its cast; a moved robot stays where it is | Is cast from the companies as they stand |
| Changes a robot's sound, Mute, Solo or Highlight | At once | — |

A chorus that returns on the other side of a hold edge has the same chords, passes and players, half or twice the
bars, and about the same seconds.

## The chord

`chordRowAt(song, measure, env)` is the chord-table row a measure plays: in the section it falls in, chord
`floor((measure − its first bar) ÷ its hold)` of its progression, round and round. So every section starts on its
progression's first chord, and a pass starts it again. A measure past the section playing is read from the sections to
come, laid out at `env` as the forecast lays them, so the engine and the lifecycle tick give the same chord whichever
runs first (a section's bars never depend on its cast, so no roster is read). In a gap it is the last row the song
played; with no song (no locale) it is row 0.

`stepNotes` reads it with the engine's own tempo (its transport's `bpm`) and the locale's `song`, and takes the note
names from `chordRow(row)`. Only a soloed robot in its station sounds in a gap. How a note turns a slot number into a
pitch is in [HARMONY_SYSTEM.md](HARMONY_SYSTEM.md).

## The start

A world starts on its opener. `generateSongStart(noiseMap, { bpm, worldKey, startMeasure })` is pure, from the noise
map: it lays the opener's intro out on `startMeasure` with `companyIdsByIndex`'s companies, starts its cast `Active`
at 100 with its exit on the last bar of its run, and every other robot `Docked` at its `'roster.dockedBattery'` draw
with its entrance on the first section that casts it. The two moves come from `runEnd` and `entranceOf`, the step's
own rule. It runs before the robots exist, so it hands the section back with its cast as roster indices
(`StartSection`). `spawnInitialRoster` places the roster and writes `Locale.song` in the same store write, the
indices named by the spawned robots' ids (`songStartState(section, ids)`); `spawnInitialCompanies` then makes the same companies from the same
membership, so the cast matches the store. A locale with no song (one a test builds by hand) is given its opener on
its `createdAtMeasure` by the first tick, and caught up.

## Seeing it: the `?debug` line

With `?debug` on, the overlay shows where the world is in its setlist, from the locale's song and the measure:

```
song 2 · chorus 4/8 · bar 5/16 · hold 2 · cast 4     the song's number (0 is the opener), the section type and its
                                                     place in the shape, the bar in the section, the hold, the cast
song 2 · gap · bar 3/9                               in a gap
song -                                               no song
```

The line after it shows the seats of the companies out (roadmap 99,
[MELODY_SYSTEM.md](MELODY_SYSTEM.md#seeing-it-the-debug-seats-line)): `seats Solar Seeker L · Glass Pilot 2 · Null
Nomad 3`, or `seats -`.

## The runs and the gates

`npm run sketch:songs` runs [`scripts/sketch/songRun.harness.ts`](../scripts/sketch/songRun.harness.ts), a harness and
not a test (it asserts nothing; `npm test` never runs it). It prints the song run (`runSongSim` over the 121-world grid,
the opener and one whole setlist a world, at 20, 25, 40, 60, 79, 80, 120, 159, 160 and 200 BPM, tallied by
`tallySongRun` and printed by `formatSongReport`), each shape beside the spec's worked table, the first bars after a
gap, the loop sim on the song step at 20, 110 and 200 BPM, and the spec's measured criteria, met or missed.

Always on in `npm test` (`lifecycleSim.test.ts`, one grid pass at 60 BPM): no section with an empty cast, no measure
inside a song with nobody out, nobody out in a gap; and the loop sim's readiness rows on the form (nobody charging
while visible at 20, 110 and 200 BPM).

**The numbers** (the plan's Results, 2026-12-03, after Gate A's move):

- **Song lengths:** from 40 BPM up, 100 % of songs run 2 to 7 minutes at 60, 79, 120, 159 and 200 BPM, and 91.3 % at
  40, 80 and 160 (only the longest Two verses run over, to 7:48). Under 40 BPM songs run long: 2.0 % fit at 25, none
  at 20.
- **The opener reaches its chorus** in 18 to 36 seconds from 40 BPM up, 58 at 25 BPM, 72 at the slider's 20.
- **Casts:** 3 or 4 robots a section, but the intro and the bridge, which reach 5 or 6 (the Light tier sounds 4). The
  chorus is no bigger than the verse in most songs (283 equal, 129 larger, 128 smaller, of 540).
- **Every robot is cast** in every setlist; freelancers are out a median 9 % of a setlist's bars.
- **Thin first bars** (a one-bar gap, a first-cast robot not yet `Active`) only at 20 and 25 BPM.
- **The loop sim** on the form: 0 late members, 0 turn-backs and 0 robots charging while visible at 20, 110 and 200
  BPM; door waits a median 16.5 to 18.5 s.

**Gate A** (the numbers, before anything was heard): Crawford moved the hold's thresholds to 80 and 160. **Gate B**
(his listen on the three preset worlds, Kryndara (12, 68), Vessport Null (−84, 131) and Halcyon Drift (143, −57), and
one phone): passed, 2026-12-03, "sections sound different and songs end". One thing seen in the browser runs is open
as backlog [98](todo/backlog.md#98-songs-a-tempo-drag-up-can-empty-an-outro-for-two-bars): a tempo drag up can leave
an outro with nobody out for two bars, because a robot recalled on the old forecast keeps its moves.

## Adding a row

Each change below moves what seeded worlds play: an even pick reads the length of the list it picks from, so a new
row changes other worlds' draws, and the sims' numbers move. Run `npx vitest run src/data/songTables.test.ts
src/engine/songForm.test.ts src/systems/lifecycleSim.test.ts`, then `npm run sketch:songs` and read the song lengths
and casts against the numbers above. The spec asks Crawford first for a new chord row, a progression not cut from the
twelve, and a cast row that names more than one group (spec §3, "Ask first").

### A progression

Add an entry to `PROGRESSIONS`:

```typescript
/** Am11 · Dm7 · G: a darker way into the chorus. */
{ id: 'minor-lift', chords: [5, 2, 4], sections: ['chorusIntro'] },
```

- `id`: a new one, never empty. It is what `SongSection.progressionId` names.
- `chords`: rows of the chord table in playing order, each a whole number from 0 to `CHORD_ROW_COUNT − 1` (11). A row
  may appear twice. A row number, never a letter (CLAUDE.md, Melody Logic). A new chord is a new row in
  `harmonySystem.ts`'s table first ([HARMONY_SYSTEM.md](HARMONY_SYSTEM.md)).
- `sections`: the section types it can go in, at least one.
- Its length sets the passes of a verse or chorus: more than `LONG_PROGRESSION_OVER` (4) chords draws 2 or 3, four or
  fewer 3 or 4. A small section plays it once, so keep a small section's progression short.
- `songTables.test.ts` checks the rows are in the table, the tags are real types, every type a shape plays has a
  progression, and verse, chorus and bridge keep at least two each.

### A shape

Add an entry to `SHAPES` (the setlist deals from it; `OPENER` is the one shape every world starts on):

```typescript
{ id: 'chorus-first', sections: ['chorusIntro', 'chorus', 'verse', 'chorus', 'outro'] },
```

- Every section type in it needs a progression tagged for it.
- A borrower needs a neighbour: no `'next'` borrower may be the shape's last section and no `'before'` borrower its
  first, and every chain of borrowers must end on a section with players of its own. `songTables.test.ts` checks it.
- The song ends when the shape runs out; the gap follows whatever the last section is.
- Its length in seconds is its chords (each section's progression × passes) × the hold's seconds a chord. Work it out
  at 3 and 6 seconds a chord (the fast and slow ends of a hold) against "2 to 7 minutes, roughly".
- The setlist holds 3 or 4 songs, so with more than four shapes a world hears only some of them. The shuffle reads the
  list's length, so every world's order changes.
- `songTables.test.ts` pins `SHAPES` at three; that case changes with the row.

### A cast row

`CAST_ROWS` has exactly one row per section type, so a cast row is changed, not added. Give a type its own players
with `{ out: ['verse'] }` (any of `'verse'`, `'chorus'`, `'bridge'`, `'elsewhere'`), or a neighbour's with
`{ borrows: 'next' }` or `{ borrows: 'before' }`. Who is in each group is `castGroups`'s table above, not a row of
`CAST_ROWS`. A row of two groups lists both groups' robots, the first group's first; none does yet, and the spec asks
Crawford first. A short section given players of its own brings robots out for less than their trip home (16 to 22
seconds); the run's turn seconds show it.

### A new section type

A ninth type is not a row but a change to the form: add it to `SectionType` (`src/types/song.ts`); give it a row in
`CAST_ROWS` and a progression tagged for it; give it a case in `passChoices` (TypeScript fails the build until it has
one); and add it to `SECTION_TYPES` in `songForm.ts` (the draw order, so every song's draws move), to `SECTION_ORDER`
in `lifecycleSim.ts` (the report's order) and to the list in `songTables.test.ts`.

## Testing

- `src/data/songTables.test.ts`: the tables are whole (above).
- `src/engine/songForm.test.ts`: the hold at the edges, the passes and bars, the setlist (the same whichever is asked
  first, every shape before a repeat, no two alike, the opener never a slot), the cast for every roster row and the
  rosters it does not name, the turn, the borrowers, the step (the same object inside a section, the gap, the next
  song, a jump), a tempo change or company edit inside a section, the gap's bars, the forecast, and the chord.
- `src/systems/robotSystems.test.ts`: the moves table row by row, one bar line at a boundary, the ending and the gap, a
  company changed inside the lead, a tempo jump, the gauge, the tick writing `Locale.song` only when it changes, and
  the prove-it (the live tick against one `replayLifecycle`, through two boundaries, an ending and a gap).
- `src/systems/spawnSystem.songStart.test.ts`: the start on the opener, the cast matching the store.
- `src/engine/AudioEngine.test.ts`: a note pitched from the section's chord, and the first step of a new section.
- `src/systems/workLoop.integration.test.ts`: the real tick into the real work loop and station fade, at 60 and 200
  BPM: a boundary and an ending on one bar line.
- `src/systems/lifecycleSim.test.ts`: the always-on rows (above), and the run's rows on hand-built traces.
- `src/components/debug/hudLines.test.ts`: the `?debug` line.
