# Phase Spec: The Song Form — a world plays songs built from sections, on today's notes

> **Execution Commands**
>
> - Type check: `npm run build:types` (`tsc --noEmit`)
> - Lint: `npm run lint`
> - Focused tests: `npx vitest run src/engine/songForm.test.ts src/data/songTables.test.ts src/engine/harmonySystem.test.ts src/systems/robotSystems.test.ts src/systems/spawnSystem.songStart.test.ts src/systems/lifecycleSim.test.ts src/systems/workLoop.integration.test.ts src/engine/AudioEngine.test.ts`
> - Song run (§5.3): `npm run sketch:songs` (a harness, as `sketch:bands` is; the plan's Task 28 adds it)
> - Unit tests: `npm test`
> - Build check: `npm run build`
> - Dev server: `npm run dev`

**Status:** spec written 2026-12-02 from the confirmed intent [docs/intent/song-form.md](../intent/song-form.md)
(`interview-me`, 2026-12-02). Roadmap
[97](../todo/roadmap.md#97-the-song-form-a-world-plays-songs-built-from-sections), Stage 1 of
[plan.md](../todo/plan.md), step 1 of [songs and sections](../ideas/songs-and-sections.md#scope-in-order).
**Approved by Crawford, 2026-12-02,** with his answers to §7.2's seven questions written in below. He struck nothing
from the three tables (§1.3, §1.5, §1.7), so they stand as drafted, and Gate A can still move a row. The plan is
[docs/tasks/SONG_FORM.md](../tasks/SONG_FORM.md). **Built** on `feature/world-tune-removal` (merged, PR #670) and
`feature/song-form`; Gate A moved the hold's thresholds, and **Gate B passed** (Crawford, 2026-12-03). What the build
changed from this spec and from the plan is in §8, "As built". The reference doc is
[docs/SONG_SYSTEM.md](../SONG_SYSTEM.md).

**Where the facts come from.** Everything marked **(code)** was read on 2026-12-02 on `docs/launch-scope` (b3223df7:
three docs commits on `main` d760b96b, so the source is `main`'s). Numbers marked **(worked)** are arithmetic from this
spec's own tables. None is measured: Gate A (§5.4) measures them before anything is heard. Where a line is Claude's
and not something Crawford ruled on, §7.1 lists it.

---

## 0. Scope check

Two pieces, and the second is the feature.

| Module id | What it is | Depends on |
|---|---|---|
| `world-tune-removal` | A deletion: the world tune (roadmap 95) and its dial come off `main` | — |
| `song-form` | The form, and its two readers: the chords and who is out | `world-tune-removal` (the engine it edits is smaller once the tune is gone) |

Build order: `world-tune-removal` → `song-form`.

- **The removal stands whatever the stop point says.** Crawford's decision of 2026-12-02 is that the world tune goes
  under either plan ([launch scope](../ideas/launch-scope.md)). So it does not sit on a branch that a failed listen
  leaves unmerged: it has its own branch and PR, first (Q4, his yes).
- **The form is one capability.** A setlist with no reader plays nothing. Chords that restart with a section and a
  cast that changes with it cannot be judged apart: "sections sound different from each other" is the two together.
  So one spec, staged and gated (§5.4): the numbers first on pure code, then the wiring and his ear.

---

## 1. Overview & Claude Explanation

### 1.1 Today (code)

- **The chords** are `paletteForMeasure(measure)` in [harmonySystem.ts](../../src/engine/harmonySystem.ts): row
  `floor(measure ÷ 2) % 12` of `HARMONY_PALETTES`, so one lap of 12 chords, 2 bars each, the same in every world.
  `stepNotes` in [AudioEngine.ts](../../src/engine/AudioEngine.ts) asks it for every step's notes.
- **A chord is a row of eight note names,** and a melody stores slot numbers 0 to 7. Slot 0 holds the note each row
  is built on. The idea doc's "the root at slots 0 and 5 and the fifth at slot 1" is looser than it reads: slot 5
  repeats slot 0 in five rows (0, 1, 9, 10, 11) and slot 1 is a fifth above slot 0 in six (0, 1, 2, 4, 8, 10).
  Nothing in step 1 leans on it. Stage 2's tune does.
- **Who is out** is `stepShiftLifecycle(roster, measure, env)` in
  [robotSystems.ts](../../src/systems/robotSystems.ts), once a measure. Each group (a company, or one freelancer)
  draws its own exit and entrance on its journey's turns ([shiftPlan.ts](../../src/systems/shiftPlan.ts)), and the
  step moves each robot on its `entersAtMeasure` and `exitsAtMeasure`. The last group out stays (the stay), so the
  fleet is never silent. A tempo change rescales the moves (`shiftBpm`, `entersAim`, `exitsAim`).
- **Leaving** is already what the intent asks for. A robot is recalled `recallLeadBars(bpm)` before its exit turn (24
  seconds in bars, rounded up), plays all the way home, and fades into its station on the bar line after the turn
  ([stationFadeSystem.ts](../../src/systems/stationFadeSystem.ts)). The trip home takes 16 to 22 seconds
  ([ROBOT_LIFECYCLE.md](../ROBOT_LIFECYCLE.md#recall)). A robot that lands `Active` before it is inside its station
  turns back.
- **A world starts by groups:** `generateRosterStart` ([spawnSystem.ts](../../src/systems/spawnSystem.ts)) starts each
  group out or home on a seeded draw (`SHIFT_START_OUT_ODDS`) with its first move.
- **The battery is a gauge** that follows the two moves (`gaugeLevel`). `Robot.batterySize` is read only by the plan.
- **A locale remembers one measure,** `createdAtMeasure`, stamped in `buildLocale`
  ([worldTransition.ts](../../src/systems/worldTransition.ts)). Nothing about a song exists.
- **The world tune** is [worldTune.ts](../../src/engine/worldTune.ts),
  [tunePresentation.ts](../../src/engine/tunePresentation.ts), the cast code in `AudioEngine.ts`, the parts in
  `melodyRegistry.ts`, and the dial `tuneAmount` through the audio store, the session, the link codec, the bands, the
  content and the Fleet screen. The five names (`tuneAmount`, `worldTune`, `tunePresentation` and the two type names)
  appear 272 times in 37 files, tests included.
- **Tempo:** seeded from 25 BPM to 160 across the themes ([themes.ts](../../src/data/bands/themes.ts)), 40 to 100 on
  Classic; the slider runs 20 to 200.
- **The three preset worlds** of the listen are the off screen's placeholders, backlog
  [45](../todo/backlog.md#45-off-screen-crawfords-three-preset-links): Kryndara (12, 68), Vessport Null (−84, 131)
  and Halcyon Drift (143, −57).

### 1.2 The shape of it

```
the world's key ──▶ the setlist: the opener, then 3 or 4 songs, cycled        (worked out, never stored)
                      └─ a song: a shape, a progression for each section type,
                         its passes, its gap
                              └─ the section playing: first bar, bars, hold, cast  (remembered on the locale)
                                     │
                     ┌───────────────┴────────────────┐
              the chords                         who is out
   (the engine reads the chord of a       (the docking step moves each robot
    measure from the section)              on the section's cast)
```

Two kinds of fact, kept apart:

- **Worked out from the world's key alone,** as a journey is: which songs, each song's shape, which progression each
  section type plays, how many passes, how long the gap. The same world plays the same songs.
- **Remembered,** because the intent's next-section rule makes it so: where the section playing began, how many bars
  it was laid out with, the hold it took from the tempo on its first bar, and the robots it cast from the companies as
  they stood then. It is plain JSON on the locale and it is not saved (§1.11).

Every robot plays its own melody. Development stays with the journeys.

### 1.3 The chords and the progressions

**The chord table is today's twelve rows, unchanged,** now read by row number instead of by lap. The names are
Claude's reading of each row's eight notes:

| Row | Chord | Row | Chord |
|---|---|---|---|
| 0 | C (major 9), home | 6 | B♭ (6/9) |
| 1 | C sus (an F chord over C) | 7 | B♭ sus (an E♭ chord over B♭) |
| 2 | D minor 7 | 8 | A♭ (major 7, sharp 11) |
| 3 | G7 over F | 9 | D♭ (major 7) |
| 4 | G (add 9) | 10 | B9 |
| 5 | A minor 11 | 11 | E7, altered |

**A progression** is rows of that table in playing order, and the section types it can go in. A row may appear twice.
Stage 4 adds chords and progressions by adding rows; step 1 writes none.

**Not struck (Crawford, 2026-12-02); Gate A may move a row.** Twelve progressions, each cut from the table:

| Id | Rows | Chords | Goes in | Why this cut |
|---|---|---|---|---|
| `home-walk` | 0 1 2 4 | C · C sus · Dm7 · G | Verse | Stays near home and ends on G, which leads back to C |
| `long-climb` | 0 2 3 4 5 | C · Dm7 · G7/F · G · Am11 | Verse | The table's own opening run less one row; the long one |
| `lift` | 0 4 5 1 | C · G · Am11 · C sus | Chorus | The plainest chorus there is: home, five, six, four |
| `flat-side` | 0 6 8 4 | C · B♭ · A♭ · G | Chorus | Steps down through the flat chords and lands on G |
| `far-side` | 6 7 8 9 | B♭ · B♭ sus · A♭ · D♭ | Bridge | Rows 6 to 9 as the table has them: away from home |
| `turn-home` | 8 9 10 11 | A♭ · D♭ · B9 · E7 | Bridge | Rows 8 to 11 as the table has them: the way back to C |
| `open` | 0 1 4 | C · C sus · G | Intro | Sets up home and leaves on G |
| `close` | 2 4 1 0 | Dm7 · G · C sus · C | Outro | Ends on home, with the sus resolving on the last chord |
| `pre-verse` | 3 4 | G7/F · G | Verse intro | Two chords that pull to C |
| `pre-chorus` | 2 3 | Dm7 · G7/F | Verse outro, chorus intro | A lift into the chorus |
| `turnaround` | 10 11 | B9 · E7 | Chorus intro | The table's last two rows, which he has heard lead to C |
| `settle` | 1 0 | C sus · C | Chorus outro | Comes to rest after a chorus |

Two departures from the intent's "a handful of progressions of three to six chords", both Claude's (§7.1 A4): there
are twelve, because each of nine section types needs one and verse, chorus and bridge need two for songs to differ;
and the four small ones are two chords, because a small section plays its progression once and should be a "little
bit".

### 1.4 A section's length

**bars = chords in the progression × the hold × the passes.**

**The hold** is the bars one chord lasts. It is the world's alone (§7.1 A1): 1 bar under 80 BPM, 2 from 80 to under
160, 4 from 160. A section takes its hold from the tempo on its first bar and keeps it to its last. **Moved at Gate A**
(Crawford, 2026-12-03, "go with option 2"): the thresholds were the intent's 60 and 120, which gave a chord 4 to 8
seconds from 30 BPM up and put most of the long shapes past seven minutes (§1.5).

| Tempo | Hold | One chord lasts |
|---|---|---|
| 20 (the slider's floor) | 1 | 12 s |
| 25 (the slowest seeded) | 1 | 9.6 s |
| 40 | 1 | 6 s |
| 79 | 1 | 3.0 s |
| 80 | 2 | 6 s |
| 120 | 2 | 4 s |
| 159 | 2 | 3.0 s |
| 160 (the fastest seeded) | 4 | 6 s |
| 200 (the slider's top) | 4 | 4.8 s |

So from 40 BPM up a chord lasts 3 to 6 seconds. Under 40 a chord holds one bar and cannot be shorter: 6 to 9.6
seconds across the seeded tempos. **(worked)**

**The passes:**

| Section | Passes | Whose number |
|---|---|---|
| Verse | 2 or 3 for a progression of more than four chords; 3 or 4 for a shorter one. Drawn for each verse in the shape | His rule; "3 or 4" is Claude's |
| Chorus | The same rule, drawn once for the song, so every chorus of a song is the same length | His |
| Bridge | 2 | Claude's: his rule would give 3 or 4, and a bridge is a short way out and back |
| Intro | 2 | Claude's |
| Outro | 1 | Claude's |
| The four small sections | 1 | His |

With the drafted progressions **(worked)**, at 3 and at 6 seconds a chord (Gate A's thresholds):

| Section | Chords | Lasts |
|---|---|---|
| Intro | 6 | 18 to 36 s |
| Verse | 10, 12, 15 or 16 | 30 to 96 s |
| Chorus | 12 or 16 | 36 to 96 s |
| Bridge | 8 | 24 to 48 s |
| Outro | 4 | 12 to 24 s |
| A small section | 2 | 6 to 12 s |

Two verses of one song differ by one pass at most, on the same chords with the same robots.

### 1.5 The shapes

**Not struck (Crawford, 2026-12-02); Gate A may move a row.** Three shapes and the opener. Between them every one of
the nine section types is used. The opener starts on its intro (Q2, his answer).

| Shape | Order | Chords |
|---|---|---|
| **The opener** | Intro · Chorus · Verse · Chorus · Outro | 44 to 58 |
| **Two verses** | Intro · Verse · Verse outro · Chorus · Verse · Verse outro · Chorus · Outro | 58 to 78 |
| **The bridge** | Intro · Verse · Chorus intro · Chorus · Bridge · Chorus intro · Chorus · Outro | 56 to 70 |
| **Back to the verse** | Verse intro · Verse · Chorus · Chorus outro · Verse intro · Verse · Outro | 42 to 58 |

**How long each lasts (worked).** The intent asked for every shape in seconds at both ends of each hold before a
shape is written. With Gate A's thresholds a chord lasts about 3 seconds at the fast end of a hold (79, 159 BPM) and 6
at the slow end (40, 80, 160 BPM):

| Shape | Fast end of a hold (3 s) | Slow end (6 s) | At 25 BPM (9.6 s) |
|---|---|---|---|
| The opener | 2:12 to 2:54 | 4:24 to 5:48 | 7:02 to 9:17 |
| Two verses | 2:54 to 3:54 | 5:48 to 7:48 | 9:17 to 12:29 |
| The bridge | 2:48 to 3:30 | 5:36 to 7:00 | 8:58 to 11:12 |
| Back to the verse | 2:06 to 2:54 | 4:12 to 5:48 | 6:43 to 9:17 |

- **From 40 BPM up, "2 to 7 minutes, roughly" holds but for the longest Two verses.** Every shape fits at the fast
  end of a hold. At the slow end the Two verses draws of more than 70 chords run past seven minutes, to 7:48; The
  bridge reaches 7:00 at most. Gate A's run: 91.3 % of songs inside 2 to 7 minutes at 40, 80 and 160 BPM, 100 % at
  60, 79, 120, 159 and 200.
- **Under 40 BPM the songs run long,** and no threshold can help: a chord already holds one bar. At 25 BPM (the
  slowest seeded tempo, not in Classic's 40 to 100) 2.0 % of songs fit, and at the slider's 20 none.
- **Three levers, all his** (Q1): strike a shape; strike the "4" from "3 or 4"; or move the hold's thresholds.
- **At Gate A he moved the thresholds** (Crawford, 2026-12-03: "go with option 2", from 60 and 120 to 80 and 160).
  The cost: worlds from 60 to 80 BPM change chord every bar where they would have held two, and worlds from 120 to
  160 every two bars where they would have held four. With 60 and 120 (as drafted and kept on 2026-12-02 at his
  "keep") a chord lasted 4 to 8 seconds from 30 BPM up and the slow end of each hold ran 5:36 to 10:24; Gate A's first
  run put 30.6 % of songs inside 2 to 7 minutes at 60 and 120 BPM. No shape was struck and no pass count changed.
- **The opener reaches its chorus in 18 to 36 seconds** from 40 BPM up (58 at 25 BPM, 72 at the slider's floor), so
  "inside about 70 seconds" holds for every seeded tempo.

### 1.6 The setlist

- **A world plays the opener once, then cycles its setlist.** Song 0 is the opener. Songs 1, 2, 3 and on take the
  setlist's slots in turn, round and round.
- **A setlist is 3 or 4 songs** (§7.1 A5: the intent's "four to six" was Claude's number, lowered here because the
  songs are longer than it assumed). Three songs and their gaps last about 11 to 28 minutes **(worked)**.
- **The shapes are dealt round,** in an order the world draws, so every shape is in a setlist before one repeats.
  Every section type is then heard in every world.
- **A slot draws, once:** a progression for each section type in its shape, from those tagged for the type; the
  chorus's passes; each verse's passes; its gap, 10 to 20 whole seconds. A slot that comes out the same as an earlier
  one in every draw draws again, so no two songs of a setlist are alike.
- **A song comes back as itself:** the same shape, chords and passes. At the same tempo with the same companies, it
  is the same bar for bar.
- **The draws** come from `alea` streams keyed on the world's key, as the journeys' do, memoised, so a song's draws
  do not depend on which was asked for first.
- **A song ends when its shape runs out,** whatever type its last section is, and the gap follows. Nothing in the
  form says "an outro ends a song". That is what lets Stage 4 end a song on a chorus by writing a shape.

### 1.7 The cast

A section's cast is the robots it has out. It is read from the companies as they stand on the section's first bar,
from company membership alone: never a robot's Mute or Solo, and never the Audio Load budget.

**Not struck (Crawford, 2026-12-02); Gate A may move a row.** One row per section type:

| Section | Who is out |
|---|---|
| Intro | The elsewhere group |
| Verse intro | The players of the section after it (the verse's) |
| Verse | The verse group |
| Verse outro | The players of the section before it (the verse's) |
| Chorus intro | The players of the section after it (the chorus's) |
| Chorus | The chorus group |
| Chorus outro | The players of the section before it (the chorus's) |
| Bridge | The bridge group |
| Outro | The players of the section before it, whoever they are |

- **A short section borrows.** Nobody comes out for a section shorter than the trip home, so the four small sections
  and the outro are played by the robots already out, or about to be. That is the idea doc's lean, with the outro
  added: "everyone heads home during it" is the robots who are out.
- **A borrower borrows the groups, not the robots.** It takes the groups its neighbour's row names and reads them
  from the companies as they stand on its own first bar, like every other section (§7.1 A19). With the companies
  unchanged that is the neighbour's robots exactly.
- **One group a section.** At a boundary one group goes home and another comes out. It is the most two sections can
  differ on today's notes, since a seeded company is one voice and one rhythm
  ([COMPANIES.md](../COMPANIES.md)). It is also what the Light tier can play: a company is three or four robots and
  the tier sounds four. A row may name more than one group; none does yet.

**The four groups, by what the roster holds.** The rows for two and three companies are the ones Crawford said yes
to, turned song by song at his word (Q3); the rest are Claude's first cut. Not struck; Gate A may move a row.

| Companies | Chorus | Verse | Bridge | Elsewhere |
|---|---|---|---|---|
| Four or more | The first in the song's order | The second | The third | The fourth, with the freelancers. A fifth joins the verse group and a sixth the bridge group |
| Three (his, turned) | The first in the song's order | The second | The third | The freelancers |
| Two (his, turned) | The first in the song's order | The other | The freelancers | The freelancers |
| One, with freelancers | The company | Every second freelancer, from the first | The other freelancers | The bridge group |
| None, or one company that holds every robot | Every third robot, from the second | Every third robot, from the first | Every third robot, from the third | The bridge group |

- **The song's order** (Q3; Crawford, 2026-12-02: "turn it"). The companies are listed in roster order (by each
  one's first robot). The list is turned one place on with each song: song 0, the opener, reads it as listed, song 1
  from its second company, and so on round. So every company takes the chorus in its turn, and no two songs in a row
  have the same company on it. Which company starts is not a rule (Crawford, 2026-12-02: "no need to start
  specifically on the biggest company, just make sure they change").
- **The turn is the companies'.** With one company or none there is nothing to turn: the last two rows read the same
  in every song.
- **Nobody is left with an empty section.** A group with nobody in it (no freelancers, say) gives its sections to the
  verse group.
- **Changed from the idea doc:** its row for one company put "its lead, thin" on the verse. There are no seats until
  Stage 2, so step 1 gives the verse to half the freelancers.
- **What follows from his rows:**
  - A company's chorus comes round once in as many songs as there are companies, so in Stage 2 no one company's
    tune is every chorus. With two companies the smaller one takes every second song's chorus.
  - With three companies the freelancers are heard in intros only, 24 to 48 seconds a song, and never in Back to the
    verse.
  - A group out for a short section turns for home almost as it arrives. The recall is 24 seconds before its exit, so
    intro players are out 0 to 24 seconds before they turn, and bridge players 8 to 40. They are heard for the whole
    section either way. Crawford on a robot out for a few seconds: "that's fine". Gate B looks at it.

### 1.8 The step, and "at the next section"

Once a measure, before any robot moves, the song moves on: when the measure reaches the end of the section playing,
the next one is laid out on that bar line. Its hold comes from the tempo at that moment and its cast from the
companies as they then stand. After a song's last section comes its gap, and after the gap the next song's first
section.

Two things have to be known before that bar line, and they are read from a **forecast**: the sections to come, laid
out as they would be if the tempo and the companies stayed as they are now.

- **A robot leaving at a boundary is recalled the lead before it,** about 24 seconds, on the forecast of who the next
  section casts.
- **A robot coming out at a boundary begins `Undocking` one bar before it,** on the same forecast, because the
  docking machine moves one state a measure.

So "the song takes notice at the next section" is exact for the chords, and for the cast it is exact unless a
company changes in the last 24 seconds of a section. Then the bar line reads the companies fresh, and the machine
puts it right with what it already has: a robot sent home that the new cast wants turns back, and one left out that
it does not want is recalled and plays its way home.

### 1.9 Who is out

The docking machine keeps its four states, its one-state-a-measure rule, its holds, its landing effects and its seam.
What changes is who decides the two moves. Each measure the step writes them from the form:

| Robot | Its move |
|---|---|
| Out, and in the playing section's cast | `exitsAtMeasure` is the last bar of its **run**: the unbroken row of sections, from the one playing, that cast it |
| Out, and not in the playing section's cast | It leaves at once: the exit it has, or with none, the lead from now |
| Home, and cast by a section to come | `entersAtMeasure` is that section's first bar, the first one that casts it |
| Home, and in the playing section's cast | The next measure |
| `Undocking` or `Recalled` | It keeps its hold |

The transitions are today's:

- `Docked` → `Undocking` the measure before its entrance, held to it; `Undocking` → `Active` on its hold.
- `Active` → `Recalled` at `exitsAtMeasure − recallLeadBars(bpm)`, held to the bar line after its exit;
  `Recalled` → `Docked` on its hold.

What follows:

- **Everyone changes on one bar line.** At a boundary the leaving robots land `Docked` and the arriving ones land
  `Active` on the same measure, and the station fade ends the leavers' sound on it, as it does today.
- **A robot cast by two sections in a row stays out.** A verse company plays through the verse outro; a chorus
  company plays the outro and then goes home.
- **The stay goes.** Inside a song every section casts someone, so nobody has to be kept out. `lifecycleGroupOf`, the
  out-of-step rules and the tempo rescale go with it: a section's bars do not move once it is laid out.
- **A tempo drag** moves the lead in bars, not the section. A big jump upward late in a section can recall a robot
  with less than its trip left. It is then late: it plays until it is in its station, as a late member does today.

### 1.10 The chords

The chord of a measure is read from the form: in the section playing, chord number
`floor((measure − its first bar) ÷ its hold)`, wrapped round the progression. So every section starts on its
progression's first chord, and a pass starts the progression again.

- **A measure past the section playing** is read from the forecast, so a note announced early and the first step of
  a new section get the same chord whichever runs first, the engine or the lifecycle's tick.
- **In the gap** the chord is the last one played. Only a soloed robot in its station sounds there.
- **With no song** (no locale) the chord is row 0.
- `paletteForMeasure` and its 2-bar constant go. The table stays in `harmonySystem.ts` and is read by row.
  `stepInPalette` is untouched.

### 1.11 The ending, the gap, and the start

- **The ending needs no code of its own.** The gap casts nobody, so the run of every robot that is out ends on the
  song's last bar. Each is recalled the lead before it, plays home, and the sound stops together on that bar line.
- **The gap** is the slot's 10 to 20 seconds in bars at the tempo on its first bar, rounded to the nearest bar and
  at least one, and it is finished as laid out like any section. At 25 BPM that is 1 or 2 bars; at 200, 8 to 17.
  **(worked)**
- **The next song's first cast** begins `Undocking` on the gap's last bar and lands on the song's first.
- **The never-silent rule is reversed here and only here.** The song run checks both halves: no measure inside a song
  with nobody out, and nobody out in a gap (§5.5).
- **A world starts on its opener.** `generateRosterStart` lays the opener's first section out on the locale's
  `createdAtMeasure`: its cast starts `Active` at 100, everyone else `Docked` at today's seeded battery draw. The
  start-out odds and the first-entrance draw go.
- **What is remembered, and where.** `Locale.song`: the song's number and the section playing as laid out (§4). It
  is live state like `docking`: written by the lifecycle tick when the section changes, never saved, linked or
  shown.
- **A power-off pause** freezes the measures, so the song resumes on the bar it stopped on. Nothing new is needed.
- **A new world, a loaded save and an opened link** build a new locale, so each starts at its opener. That is the
  intent's "saving where the song is: not doing".
- **The battery** stays a gauge on the two moves. With the form known ahead it has a target nearly always: 10 on the
  bar line after the exit, 100 on the entrance. `batterySize` is then read by nothing, and it goes (Q5, his word).

### 1.12 The user's hands

| The user | The section playing | The next section |
|---|---|---|
| Drags the tempo | Keeps its bars, its hold and its cast. Its notes speed up or slow down at once, as today | Takes its hold from the tempo on its first bar |
| Makes or deletes a company, or moves a robot between companies | Keeps its cast. A moved robot stays where it is, out or home | Is cast from the companies as they stand |
| Changes a robot's sound, Mute, Solo or Highlight | At once, as today | — |

- **A hold that changes mid-song.** A tempo dragged across 80 or 160 (60 or 120 until Gate A) gives the next section
  a different hold. A chorus
  that returns on the other side has the same chords, passes and players, half or twice the bars, and about the same
  seconds. That is what "a chorus returns as itself" means here.
- **The cost he accepted:** after a big drag the rest of one section is hectic or sluggish.

### 1.13 What goes

**With the form:** `shiftPlan.ts` (the windows, the odds, the drifting exits, the stagger, the rescale) except
`recallLeadBars`, which moves; the stay and the grouping rules in `robotSystems.ts`; `Robot.shiftBpm`, `entersAim`
and `exitsAim`; the `SHIFT_*`, `GROUP_EXIT_*` and `ENTRANCE_*` constants; the shift cover sim and its group tally;
`paletteForMeasure`; `journeyTurns`, which nothing else reads (the plan's caller check, 2026-12-02); and
`Robot.batterySize` with its draw and its three constants (Q5).

**With the world tune (`world-tune-removal`):**

- `worldTune.ts`, `tunePresentation.ts`, their tests and `AudioEngine.tune.test.ts`.
- In `AudioEngine.ts`: the tune's cast (`tuneCastAt`, `tuneLeadAt` and everything they call), `setTuneAmount`, the
  dip under a statement in the clear, and the singer's half of the loudness floor. The quiet robot's lift stays.
- In `melodyRegistry.ts`: the tune's parts. The registry hands back each robot's own melody and nothing else.
- In `harmonySystem.ts`: `nextChordStart`, `commonNotes`, `commonLadder` and `noteOnChord`.
- **Found by the plan's caller check (2026-12-02), all the tune's and all read by nothing once it is gone:**
  - The dev server's red ring on the singer: `tuneSingerEvents.ts`, `useTuneSingerRing.ts` and its test, the
    `tuneRing` prop of `RobotGem.tsx`, its use in `RobotBody.tsx`, and `isTuneRingEnabled`.
  - The singer's lift: `singerLiftDb` (`loudnessFloor.ts`), `sungVoiceLevel` (`voiceLevel.ts`), and in
    `headroom.ts` the two dip levels, `TUNE_NOTE_SECONDS`, `SUNG_LEVEL_OFFSET_DB` and `TUNE_SINGER_MARGIN_DB`.
  - The tune's half of the loudness probe (`scripts/perf/robot-loudness.mjs`, its lib and the lib's test). The
    own-melody reading stays.
  - `journeyTripAt` in `melodyJourney.ts`, which only the tune's spans read.
- The dial: `tuneAmount` in the audio store, `generateTuneAmount`, the seed baseline, the session payload, the link
  codec's `ta`, the Classic band and `WORLD_RANGE_KEYS`, `TUNE_AMOUNT_SCHEMA`, the content entry
  `fleet.pacing.tuneAmount`, the slider on the Fleet screen, the `?tune=` and `?lead=` switches, and the `TUNE_*`
  constants.
- A save or a link made before this still loads, its dial ignored.

An export left with no caller by either removal goes in the task that removes its last caller, named in the plan.

### 1.14 What does not change

Every robot's own melody and the melody journey; Journey and Max Intensity; the recall lead, the door, the station
fade and the turn-back; the work loop; Mute, Solo and Highlight; the Audio Load budget and its first-come rule (§7.1
A14); the day; saves and links, apart from the dial; every screen, apart from the one slider.

---

## 2. Target File Structure

```text
src/types/
├── song.ts                       # NEW: SectionType, CastRole, Progression, SongShape, CastRow, LaidSection, SongState
├── locale.ts                     # + song?: SongState
└── Robot.ts                      # shiftBpm, entersAim, exitsAim go
src/data/
└── songTables.ts                 # NEW: PROGRESSIONS, OPENER, SHAPES, CAST_ROWS (§1.3, §1.5, §1.7). Ids and rows
                                  #   only: no display text
src/engine/
├── harmonySystem.ts              # the chord table by row; paletteForMeasure and the tune's helpers go
├── songForm.ts                   # NEW, pure: holdFor, songOf, castOf, openSong, stepSong, forecast, chordRowAt
├── songForm.test.ts              # NEW
├── AudioEngine.ts                # stepNotes reads the chord from the form; the tune's cast, dip and lift go
├── audioEngine/melodyRegistry.ts # the tune's parts go
├── worldTune.ts, tunePresentation.ts (+ tests), AudioEngine.tune.test.ts   # DELETED
└── melodyJourney.ts              # journeyTurns and journeyTripAt go if nothing else reads them
src/systems/
├── robotSystems.ts               # the step reads the form (§1.8, §1.9); the tick writes Locale.song
├── shiftPlan.ts (+ test)         # DELETED; recallLeadBars moves to robotSystems.ts
├── spawnSystem.ts                # generateRosterStart starts the opener's first cast (§1.11)
├── lifecycleSim.ts               # the song run replaces the shift cover sim; the loop sim is driven by the form
└── workLoop.integration.test.ts  # a boundary swap and an ending on one bar line
src/components/debug/hudLines.ts  # + one line on the ?debug overlay: song, section, bar, hold, cast size
src/constants/index.ts            # §4's constants; SHIFT_*, GROUP_EXIT_*, ENTRANCE_* and TUNE_* go
src/stores/audioStore.ts, src/utils/{globalAudioSeed,seedBaseline,sessionDiff,worldDiffCodec,debugParams}.ts,
src/types/session.ts, src/data/{audioRigConfig.ts,bands/classic.ts,bands/bandKeys.ts}, src/content/copy/fleet.ts,
src/components/panels/screen/screens/FleetParamsScreen.tsx, src/testUtils/worldLinkFixtures.ts   # the dial goes

docs/HARMONY_SYSTEM.md            # chords by section
docs/ROBOT_LIFECYCLE.md           # the form in place of the plan; the sims
docs/MELODY_SYSTEM.md             # the world tune's section goes
docs/AUDIO_SYSTEM.md, docs/SESSION_STORAGE.md, docs/COMPANIES.md, docs/PROCEDURAL_GENERATION.md   # what each says of
                                  #   the tune, the dial, the plan and the retired draws
docs/SONG_SYSTEM.md               # NEW (Q7): the form, its tables and how to add a row
CLAUDE.md                         # the Melody Logic guardrail (his, Q6) and four reference lines
docs/todo/roadmap.md, plan.md     # entry 97; archive after the merge
docs/tasks/SONG_FORM.md           # the plan, from TASK_TEMPLATE.md, once this is approved
```

`workLoop.ts`, `stationFadeSystem.ts`, `robotAudibility.ts`, `audioBudgetSystem.ts`, `melodyDevelopment.ts`, the
company store and every component but the Fleet screen and the debug overlay are untouched.

---

## 3. Implementation Boundaries & Constraints

**Always**

- RED first for every behaviour, one commit per task, the suite green at each. A task with no behaviour (a deletion,
  docs) gets no test and names its proof (CLAUDE.md).
- `songForm.ts` is pure: no store, no clock, no Tone, no GSAP. The docking step stays pure and measure-quantized on
  BeatClock.
- The form is counted in measures and read on the measure tick. The song moves on inside the lifecycle's own tick,
  before the robots, so there is one subscription and one order.
- Everything remembered is plain JSON on the locale. Nothing is saved, linked or shown.
- The tables hold ids and row numbers only. A chord is a row of the table and a melody is slot numbers: no letter is
  stored outside the chord table (the Melody Logic guardrail).
- The same world key gives the same setlist, whichever song is asked for first.
- A pinned sim row is re-pinned in the commit that moves it, and the commit says so.
- Focused tests per task; the full suite, `build:types`, `lint` and `build` at each checkpoint.

**Ask first**

- Any change to how a journey is drawn, or to the recall lead, the door or the station fade.
- A row that names more than one group, or a rule that picks who sounds when a cast is larger than the tier.
- A new chord row, or a progression not cut from the twelve.
- Any control, readout or content string. The `?debug` line is the one exception, and it is a dev overlay.
- Any wording of CLAUDE.md's guardrails or reference list beyond what Q6 and Q7 settled.
- Deleting `replayLifecycle`, which Q5 keeps.

**Never**

- `setTimeout`, `setInterval`, `requestAnimationFrame` or `queueMicrotask` for any of this timing.
- Audio scheduling from a GSAP callback. Who is out changes through the docking machine and its seam.
- A write to `audioMode`, to a company or to a robot's settings from the form or the lifecycle.
- A file-text test, a docs guard or a source scan.
- A "keep the existing sound" clause in any doc. What a seed plays changes, and the sims' pinned rows move.
- Merging `song-form` before Gate B.

---

## 4. Code Style & Architecture Conventions

The state, as it would read in `src/types/song.ts` (names provisional; the plan pins them):

```typescript
export type SectionType =
  | 'intro' | 'verseIntro' | 'verse' | 'verseOutro'
  | 'chorusIntro' | 'chorus' | 'chorusOutro' | 'bridge' | 'outro';

/** The four groups a song casts from (spec §1.7). */
export type CastRole = 'verse' | 'chorus' | 'bridge' | 'elsewhere';

/** Rows of the chord table in playing order, and the section types it can go in (spec §1.3). */
export interface Progression {
  id: string;
  chords: readonly number[];
  sections: readonly SectionType[];
}

/** A written song order (spec §1.5). */
export interface SongShape {
  id: string;
  sections: readonly SectionType[];
}

/** Who a section type has out (spec §1.7): groups of its own, or the players of the section beside it. */
export type CastRow = { out: readonly CastRole[] } | { borrows: 'next' | 'before' };

/** A section as it was laid out on its first bar (spec §1.8). Plain JSON. */
export interface LaidSection {
  /** Its place in the song's shape; one past the last is the gap. */
  index: number;
  /** The measure of its first bar. */
  start: number;
  bars: number;
  /** Bars a chord holds in it: the tempo's, read on its first bar. */
  hold: 1 | 2 | 4;
  /** The robots it has out, from the companies as they stood on its first bar. */
  cast: string[];
}

/** Where a world is in its setlist (spec §1.11). Live state like `docking`: never saved, linked or shown. */
export interface SongState {
  /** Songs begun since the world started; 0 is the opener. */
  songIndex: number;
  section: LaidSection;
}
```

The reads, as they would look in `src/engine/songForm.ts`:

```typescript
export interface SongEnv {
  bpm: number;
  /** worldKeyOf(coordinates): the key the setlist is drawn from. */
  worldKey: string;
}
/** What the cast reads of a robot, in roster order. */
export type CastRobot = Pick<Robot, 'id' | 'companyId'>;

/** Bars one chord lasts at `bpm` (spec §1.4). */
export function holdFor(bpm: number): 1 | 2 | 4;
/** Song `songIndex` of a world: its shape, a progression per section type, each section's passes, its gap. Memoised. */
export function songOf(worldKey: string, songIndex: number): Song;
/** The opener's first section, laid out on `start` (spec §1.11). */
export function openSong(start: number, env: SongEnv, roster: readonly CastRobot[]): SongState;
/** The song at `measure`: the same state inside a section, the next one laid out on its bar line (spec §1.8). */
export function stepSong(song: SongState, measure: number, env: SongEnv, roster: readonly CastRobot[]): SongState;
/** The sections after the one playing, as they would be laid out now, through the next song's first (spec §1.8). */
export function forecast(song: SongState, env: SongEnv, roster: readonly CastRobot[]): LaidSection[];
/** The chord table row `measure` plays (spec §1.10). */
export function chordRowAt(song: SongState | undefined, measure: number, env: SongEnv): number;
```

The constants, in `src/constants/index.ts`, each a first cut for Gate A unless it is marked his:

```typescript
export const HOLD_SLOW_BELOW_BPM = 60;     // under it a chord holds 1 bar
export const HOLD_FAST_FROM_BPM = 120;     // from it, 4 bars; between the two, 2
export const LONG_PROGRESSION_OVER = 4;    // Crawford: "a long chord progression is more than 4 chords"
export const PASSES_LONG = [2, 3] as const;  // Crawford
export const PASSES_SHORT = [3, 4] as const;
export const PASSES_BRIDGE = 2;
export const PASSES_INTRO = 2;
export const SETLIST_MIN = 3;
export const SETLIST_MAX = 4;
export const GAP_SECONDS_MIN = 10;         // Crawford
export const GAP_SECONDS_MAX = 20;         // Crawford
```

- Names follow the neighbours': `songForm.ts` beside `melodyJourney.ts`, pure with its own test file; `songTables.ts`
  beside the bands; the step still one function over a working copy in roster order.
- **Names the plan pinned (2026-12-02),** each new beside the code it replaces until the switch: the step is
  `stepSongLifecycle`, the start is `generateSongStart` (§1.11 and §2 call it by today's name, `generateRosterStart`),
  the table read is `chordRow`, and the two halves of the cast are `castGroups` and `castOf`.
- The draws follow the journey's pattern: `alea` on a string key, a fixed number of draws per slot taken whether used
  or not, memoised per key.
- The tick writes `Locale.song` only on the measure it changes, not every measure.
- Each new function's doc comment names the spec section it implements.

---

## 5. Testing & Verification Requirements

### 5.1 Unit tests (RED first; Vitest)

**`songForm.test.ts`**

- The hold at 20, 25, 40, 79, 80, 120, 159, 160 and 200 BPM (Gate A's thresholds).
- The passes for each section type and for progressions of 2, 4 and 5 chords; a section's bars.
- A world's setlist is the same whichever song is asked first; every shape is in it before one repeats; no two songs
  alike; song 0 is the opener and is never a slot.
- In a song, a section type keeps its progression; every chorus has the same passes; two verses differ by one pass
  at most.
- Every section type of every shape has a progression tagged for it, and every tagged row exists in the chord table.
- The cast for every row of §1.7's second table, and for the rosters it does not name: no freelancers with two and
  with three companies, six companies of two, one company of eleven. No cast is empty on any of them.
- The borrowers take their neighbour's groups; the companies turn with the song, the chorus included, so no two
  songs in a row have the same company on the chorus.
- The step: the same state inside a section; the next section on the bar line; the gap after the last; the next song
  after the gap; the slots cycle and the opener does not come back; a jump of many measures catches up.
- A tempo change inside a section leaves its bars and hold; the next section takes the new hold. A robot moved between
  companies inside a section leaves its cast; the next section reads it.
- The gap's bars at 25, 60 and 200 BPM, never under one.
- The chord: a section's first bar is its progression's first chord; a chord lasts the hold; a pass starts again; a
  measure past the section is the forecast's; the gap holds the last chord; no song is row 0.
- Mutants: the hold read from the live tempo mid-section; the cast read again mid-section; the chord counted from the
  measure and not from the section's first bar; the chorus's passes drawn per chorus; the turn by song dropped.

**`robotSystems.test.ts`**, on hand-built rosters

- §1.9's table, row by row.
- At a boundary the leavers land `Docked` and the arrivals land `Active` on one measure.
- A robot cast by two sections in a row is not recalled between them.
- The ending: every robot out is recalled to land on the gap's first bar; nobody is out in the gap; the next song's
  cast lands on its first bar.
- A company changed inside the lead: the robot sent home that the new cast wants comes back out; the one left out is
  recalled.
- A tempo jump that puts the recall in the past recalls on that tick, held to the next measure at least.
- The gauge: 10 on the bar line after the exit, 100 on the entrance, never the wrong way.
- The tick writes `Locale.song` on the measure it changes and on no other, and fires the landing effects where a
  transition happened.
- **The prove-it:** a real 12-robot roster run for N real ticks and replayed once, identical field for field, the
  song included, through two boundaries, an ending and a gap.
- Mutants: the recall without the lead; the entrance read from the playing section only; the exit on the next
  section's first bar; the song stepped after the robots.

**`spawnSystem.songStart.test.ts`** — the opener's first cast starts `Active` at 100 and everyone else `Docked`; at
least one robot starts out in every grid world; the sim roster matches the real spawn; the locale holds the opener's
first section after the spawn.

**`harmonySystem.test.ts`, `AudioEngine.test.ts`** — a row read is a copy; `stepNotes` pitches a note from the
section's chord, and the first step of a new section from its first chord.

**`lifecycleSim.test.ts`** — always on, over the grid at 60 BPM: no section with an empty cast, no measure inside a
song with nobody out, nobody out in a gap.

**`workLoop.integration.test.ts`** — the real tick into the real loop and the real fade system at 60 and 200 BPM: two
groups swap on one bar line; at an ending every robot out becomes `'charging'` on one bar line; the turn-back cases
still pass, driven by the form.

**`world-tune-removal`** is a deletion and gets no RED test. Its proof is types, lint and the suite green with the
tune's own tests gone, and one look at the Fleet screen. One behaviour is checked where it is already tested: a save
and a link that carry the old dial still load. The plan confirms the decoders' existing cases cover an unknown key
and adds a case only if they do not.

### 5.2 Checks

`npm run build:types`, `npm run lint`, `npm run build`, `npm test` green at each checkpoint.

### 5.3 Runs (the proof; not tests)

**The song run,** over the 121-coordinate grid, the opener and one whole setlist a world, at 25, 40, 79, 80, 159 and
160 BPM (the seeded ends and the hold's edges since Gate A), 60 and 120 (the old edges), and at the slider's 20 and
200:

- each song in seconds, by shape (shortest, median, longest), beside §1.5's worked table, and the share from 2 to 7
  minutes;
- the opener's seconds to its first chorus;
- each section type's cast: robots out (fewest, median, most), and how many of them the Light tier would sound;
- the chorus's cast against the verse's: the share of songs where it is larger, equal, smaller;
- each group's share of a setlist's bars out, each robot's, and any robot cast in no song of a setlist;
- the seconds a robot is out before it turns for home, by section type (median and the lowest tenth).

**The loop sim,** driven by the form, at 20, 110 and 200 BPM: late members per exit, turn-backs, robots charging
while visible, the wait at the door.

**In the browser,** `?debug` on: a boundary, an ending and a gap watched end to end; a tempo drag across 60 and
across 120 mid-section; a robot moved between companies mid-section.

### 5.4 Gates (stop)

- **On paper: done 2026-12-02.** Crawford answered §7.2 and struck nothing from §1.3, §1.5 and §1.7. His answers
  are written into this spec.
- **Gate A, the numbers.** After `songForm.ts`, the step and the song run; before the tick, the spawn and the engine
  are wired. He reads the run and keeps or moves a shape, a row, a pass count or a threshold. Nothing is heard yet.
- **Gate B, the stop point.** On the wired feature branch, before the merge. His listen on the three preset worlds,
  eyes off the screen: **it passes if sections sound different from each other and a song has an end.** A chorus he
  cannot pick out is not a fail. With it, his look at a fast world (robots that are out for seconds), a tempo drag, a
  company edit mid-song, and one phone. A fail stops the work: the branch is not merged and plan.md's Stages 1 to 4
  fall back to the launch scope's melody and chords.

### 5.5 Success criteria

First cuts; Gate A may move any of them.

- The same world key plays the same setlist (a test).
- No section of any song casts nobody, on the grid and on every roster §5.1 names (a test).
- At a steady tempo no measure inside a song has nobody out, and nobody is out in a gap (a test, always on).
- At a boundary the leavers and the arrivals land on one measure (a test).
- Every section starts on its progression's first chord (a test).
- A chorus returns with its chords, its passes and, with the companies unchanged, its players (a test).
- A tempo change and a company edit change nothing in the section playing (a test).
- The opener reaches its chorus inside 70 seconds at every seeded tempo (the run).
- The run's song lengths match §1.5's worked table. Whether they are the right lengths is Gate A's.
- Late members under 5 % of member exits at each loop-sim tempo, as roadmap 94 held.
- Live tick and replay identical (the prove-it).
- No `tuneAmount` in the store, the session, the link, the bands, the content or the Fleet screen; an old save and an
  old link load.
- Gate B passed, its answers recorded in an "As built" section; the docs of §2 updated; roadmap 97 archived after
  the merge.

---

## 6. Git & Workflow Context

- This spec is on `docs/launch-scope` with the intent, uncommitted until Crawford says. He opens that PR.
- **Two build branches** (Q4, his yes): `feature/world-tune-removal` from `main`, with its own PR; then
  `feature/song-form` from `main` once that has merged.
- The plan is [docs/tasks/SONG_FORM.md](../tasks/SONG_FORM.md), from `docs/tasks/TASK_TEMPLATE.md`. Its order: the
  removal; the types and the tables; `songForm.ts`; the step; the start, the song run and Gate A; the tick, the
  spawn, the prove-it, the engine's chord read and the `?debug` line; the loop sim; what the form replaces; Gate B;
  the docs. Where it departs from this spec, its Architecture Decisions say so.
- One commit per task, in the repo's voice, ending with the session's attribution line.

---

## 7. Assumptions and Open Questions

### 7.1 Assumptions (what this spec filled in; each is Claude's, not Crawford's)

- **A1. The hold is the world's alone.** A progression does not say how long its own chords hold. The intent left
  this to the spec.
- **A2. The thresholds stay at 60 and 120,** the intent's "about", though §1.5 shows what they cost (Q1). **Moved at
  Gate A** to 80 and 160 (Crawford, 2026-12-03: "go with option 2"; §1.4, §1.5).
- **A3. The passes not his:** 3 or 4 for a shorter progression, 2 for a bridge and an intro, 1 for an outro.
- **A4. Twelve progressions, and the small ones are two chords,** against the intent's "a handful" of "three to
  six".
- **A5. A setlist is 3 or 4 songs** after the opener, against the intent's "four to six", because a song is longer
  than that number assumed. The opener plays once per world start and is not a slot.
- **A6. A slot's draws are fixed,** each verse's passes included, so a song returns bar for bar. "Each time it comes
  round" is read as each verse in the shape.
- **A7. Short sections borrow their players,** the outro included. The intro brings its own.
- **A8. The four groups' rules** beyond his two rows and his "turn it": that the turn goes by songs begun (so a song
  that comes back may have other players), four or more companies, one, none, no freelancers. A company that holds
  every robot is cast as if there were none.
- **A9. The cast reads company membership only.** A muted cast is the user's doing.
- **A10. The song is remembered on the locale and not saved.** A new, loaded or linked world starts at its opener; a
  paused one resumes.
- **A11. The cast is settled on the section's first bar, and moves made earlier ride a forecast** (§1.8). A company
  changed in a section's last 24 seconds costs a turn-back or a late leaver.
- **A12. The gap is laid out like a section** and holds the last chord.
- **A13. The battery stays a gauge** on the two moves, and reads a forecast move as its target.
- **A14. The Robot Load rule is unchanged:** first come, first served. A cast larger than the tier is heard in part.
  The run counts it and Gate B's phone hears it.
- **A15. The song moves on inside the lifecycle's tick,** not on a subscription of its own.
- **A16. No perf gate.** The step lays out a dozen sections once a measure; the engine reads one chord a measure.
- **A17. A `?debug` line** names the song, the section, the bar, the hold and the cast size. It is a dev overlay, so
  he can check after a listen what he heard. The line on the Deck is Stage 5's.
- **A18. The chord names in §1.3** are a reading of each row's eight notes, for striking on paper. The code stores
  rows.
- **A19. A borrower reads its neighbour's groups fresh** on its own first bar (§1.7), so §1.12's rule has no
  exception. A company edited mid-verse can then move a robot for a 16-second verse outro. Written with the plan;
  confirmed by Crawford, 2026-12-02 ("the companies as they stand").
- **A20. The gap's bars are rounded to the nearest bar** (§1.11). Written with the plan.

### 7.2 Questions, answered by Crawford on 2026-12-02

- **Q1. The long songs.** Two verses and The bridge run past seven minutes wherever a chord lasts 6 seconds or more,
  and to 10:24 at the longest (§1.5). **Answered: keep.** All four shapes on 60 and 120; Gate A's run decides.
  **Gate A, 2026-12-03:** the run put 30.6 % of songs inside 2 to 7 minutes at 60 and 120 BPM; Crawford moved the
  thresholds to 80 and 160 ("go with option 2") and kept all four shapes and the pass counts.
- **Q2. The opener.** **Answered: the intro.** It starts on an intro, so a stranger hears a section change inside 48
  seconds; the intro's players are then out for under 24 seconds before they turn.
- **Q3. Who takes the chorus.** **Answered: "turn it".** The chorus turns with the song as the verse does (§1.7).
  On which company starts: "no need to start specifically on the biggest company, just make sure they change".
- **Q4. The removal's branch.** **Answered: its own branch and PR, before the form.**
- **Q5. Two things read by nothing after this.** **Answered: "remove and keep".** `Robot.batterySize` goes, with its
  draw and its constants. `replayLifecycle` stays, pointed at the new step, because its prove-it test is the check
  that the step is pure.
- **Q6. CLAUDE.md's Melody Logic guardrail.** **Answered: "do it".** The world tune's sentence comes out with the
  removal. With the form, in its place: "A progression stores rows of the chord table and a section its progression,
  never a letter; a note takes its letter from the chord of the measure it sounds in." The last sentence then reads:
  "Measures count music, the song form and the fleet's lifecycle; nothing musical defines a day." That the edit is
  made in two steps, one on each branch, is the plan's.
- **Q7. A new reference doc.** **Answered: a new doc.** `docs/SONG_SYSTEM.md` for the form and its tables, with a
  line in CLAUDE.md's list.

---

## 8. As built

Written at the plan's Task 44, 2026-12-03. The plan's Results hold the numbers; each task's "As built" note holds
the detail.

### 8.1 The gates

- **Gate A, 2026-12-03** (the plan's Task 28 run, Task 29's move). The first run put 30.6 % of songs inside 2 to 7
  minutes at 60 and 120 BPM. Crawford's answer, of four options: **"go with option 2"**, the hold's thresholds from
  60 and 120 to **80 and 160** (`HOLD_SLOW_BELOW_BPM`, `HOLD_FAST_FROM_BPM`). No shape struck, no pass count, cast row
  or progression changed. Written into §1.4, §1.5, §5.1, §5.3, A2 and Q1. After the move: 100 % of songs inside 2 to
  7 minutes at 60, 79, 120, 159 and 200 BPM and 91.3 % at 40, 80 and 160; under 40 BPM nothing changed and nothing
  can. §5.5's three measured criteria met.
- **Gate B, 2026-12-03.** Crawford: **"gate b passed, sections sound different and songs end. phone sounds good
  too."** His listen on the three preset worlds and one phone. His words do not name the fast world, the tempo drag
  or the company edit by hand, which §5.4 also asks him to look at.
- **The browser runs** (§5.3, the plan's Task 41) were made on one world, Kryndara (12, 68), with `?debug` on, by a
  scratch script reading the page's own modules. The drags crossed 80 and 160 as well as §5.3's 60 and 120. One
  finding: **a tempo drag up can empty an outro for two bars**, because a robot recalled on the old forecast keeps
  its moves (§1.9) and the outro grows under it. §5.5's "no measure inside a song has nobody out" is at a steady
  tempo, so nothing was changed; it is backlog
  [98](../todo/backlog.md#98-songs-a-tempo-drag-up-can-empty-an-outro-for-two-bars) (Crawford: he gets to it if it
  persists).

### 8.2 Departures from this spec

- **The hold's thresholds** are 80 and 160, not §4's 60 and 120 (Gate A, above).
- **Names.** §4 left them provisional; the plan pinned them and they shipped as pinned: `chordRow` and
  `CHORD_ROW_COUNT` (`harmonySystem.ts`); `holdFor`, `passChoices`, `sectionBars`, `songOf`, `setlistSize`,
  `castGroups`, `castOf`, `openSong`, `stepSong`, `forecast`, `chordRowAt`, `SongEnv` and `CastRobot`
  (`songForm.ts`); `stepSongLifecycle` and `SongLifecycleSnapshot` (`robotSystems.ts`); `generateSongStart`,
  `SongStartEntry` and `companyIdsByIndex` (`spawnSystem.ts`; §1.11 and §2 call the start by its old name,
  `generateRosterStart`, which is gone); `buildSongSimRoster`, `runSongSim`, `tallySongRun` and `formatSongReport`
  (`lifecycleSim.ts`). Two types joined §4's: `SongSection` and `Song`. `setlistSize` is new beside the plan's list:
  the song sim reads it to know where a setlist ends.
- **`toLifecycleSnapshot`** hands back a `SongLifecycleSnapshot` (the shift version went with the old step);
  `RobotLifecycleSnapshot` stays, narrower, for the loop sim's scripted steps.
- **The engine's tempo** for `chordRowAt` is its transport's `bpm`, or Tone's default 120 before there is a reading;
  it matters only for a section not yet laid out.
- **The prove-it** came in two halves: purity with the step (Task 24), the live tick against one replay after the
  tick existed (Task 32). §6 listed it before Gate A.
- **One bar line, as the integration test measured it** (Task 35): the docking states and the sound change on one bar
  line, as §1.9 says, but a leaving robot's `'charging'` write comes one bar before it, when its station fade starts,
  and its fade ends on the boundary.
- **The spawn's default tempo** is `START_DEFAULT_BPM` (60, local to `spawnSystem.ts`), in place of the removed
  `SHIFT_REFERENCE_BPM`.
- **The docs** (§2) also changed `BEAT_CLOCK.md`, which named `paletteForMeasure`. `CLAUDE.md` changed the Melody
  Logic guardrail (Q6's two sentences, word for word) and three reference lines (`HARMONY_SYSTEM.md`, the new
  `SONG_SYSTEM.md`, `ROBOT_LIFECYCLE.md`); §2's "four" counted the lines across both branches (Part 1's Task 13
  changed `AUDIO_SYSTEM.md`'s and `MELODY_SYSTEM.md`'s). `COMPANIES.md`'s line is unchanged: it does not describe the
  plan.

### 8.3 Departures from the plan

- **Phase 8 was built in the order 39, 38, 37, 40.** In the plan's order Task 37 could not compile: the shift cover
  sim and the old start still read `shiftPlan.ts`. Each removal went in the first commit after its last reader had
  gone; Task 37 took `journeyTurns`, the rescale fields and the remaining `SHIFT_*`, `GROUP_EXIT_*` and
  `ENTRANCE_*` constants that Tasks 38 and 39 could not yet remove.
- **Files beyond a task's list:** Task 30 changed `workLoop.integration.test.ts` (re-driven by a song) and
  `sessionDiff.test.ts`; Task 33 changed `scripts/perf/robot-loudness.mjs`, which also called `paletteForMeasure`
  (its held note reads row 0; its own-melody run reads the opener's chords). The loudness probe was not re-run, so
  its recorded runs (`docs/PERFORMANCE.md`, `docs/tasks/ROBOT_LOUDNESS_FLOOR.md`) predate the change.
- **Task 36's tidy came after Phase 9,** not in Phase 8 as the task said: the song-run harness's `loopRow`, which
  duplicated `runReadinessSim` with the shipped cooldown, became a call to `runReadinessSim` with that candidate
  alone (Crawford, 2026-12-03: "fix ... the task 36 tidy item"). The run's printed tables, all 494 lines, are the same
  before and after.
- **Source comments that described the plan** (found at Task 43, fixed after Phase 9 at the same word):
  `src/types/Robot.ts`'s `dockingHoldUntilMeasure`, `batteryLevel`, `entersAtMeasure` and `exitsAtMeasure`;
  `src/constants/index.ts`'s gauge, recall-lead and ease comments; "exit turn" and the old spec's section numbers in
  `robotSystems.ts` and `stationFadeSystem.ts`.
- **After the five-axis review** (2026-12-03, Crawford: "fix the two consider items and the nits"):
  - `runEnd` moved from `robotSystems.ts` to `songForm.ts`, beside a new `entranceOf`. The start had worked the two
    moves out itself, a copy of the step's rule, because `spawnSystem.ts` importing `robotSystems.ts` would cycle.
  - `generateSongStart` hands back `{ entries, section }`, the section's cast as roster indices (`StartSection`), and
    `songStartState(section, ids)` names them. The placeholder ids `roster-0` to `roster-11`, which spawn and the song
    sim took apart again as strings, are gone from its output.
  - A setlist slot draws again at most 100 times (`SLOT_REDRAWS_MAX`), then `songOf` throws: before, tables that
    allow too few songs of a shape would have looped for ever.
  - §1.12's hold thresholds read 80 and 160; a doubled word in the song-run harness's header.

### 8.4 Left as it is

- **Checkpoint F's "Reviewed with Crawford" box** in the plan is unticked; it is his to tick.
- **Roadmap 97's archive** waits for the merge (the plan's Task 45).
