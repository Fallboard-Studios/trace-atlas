# Phase Spec: The Catalogue — more progressions for a song to draw from, a doubled chorus, two fade endings and a five-second break

> **Execution Commands**
>
> - Type check: `npm run build:types` (`tsc --noEmit`)
> - Lint: `npm run lint`
> - Focused tests: `npx vitest run src/data/songTables.test.ts src/engine/harmonySystem.test.ts src/engine/songForm.test.ts src/engine/songMap.test.ts src/engine/sectionGroups.test.ts src/engine/sectionGroups.worlds.test.ts src/engine/audioEngine/busLifts.test.ts src/engine/AudioEngine.test.ts src/engine/AudioEngine.floor.test.ts src/systems/robotSystems.test.ts src/systems/spawnSystem.songStart.test.ts src/systems/lifecycleSim.test.ts src/systems/workLoop.integration.test.ts src/utils/debugParams.test.ts src/components/debug/hudLines.test.ts`
> - The song run (§5.3): `npm run sketch:songs`, then `npm run sketch:busy` for the numbers that move
> - Unit tests: `npm test`
> - Build check: `npm run build`
> - Dev server: `npm run dev` (for a phone: `npx vite --host`). The pin (§1.6) is read on the dev server only, for
>   example `http://localhost:5173/trace-atlas/?seed=kr1nd4ra&x=12&y=68&debug&pin=chorus:lift`

**Status:** spec written 2026-12-05 from the confirmed intent
[docs/intent/the-catalogue.md](../intent/the-catalogue.md) (`interview-me`, 2026-12-05: seven questions and the
restate). Roadmap
[101](../todo/roadmap.md#101-the-catalogue-more-progressions-two-fade-endings-a-doubled-chorus-and-a-five-second-break),
Stage 4 of [plan.md](../todo/plan.md), step 4 of
[songs and sections](../ideas/songs-and-sections.md#scope-in-order). **Both branches are built** (2026-12-06,
[§8](#8-as-built)) on this spec's defaults: §7.4's ten were never answered one by one, and at Gate A and Gate B he kept
every first cut, Q2's and Q5's among them. **Merged** as PR #682 (branch one) and PR #683 (branch two) on 2026-12-07,
every gate signed off the same day, Gate C on the twelve progressions, and roadmap 101 archived (the plan's Task 35).
No batch was written: he decided to finish 101 as it stands and to revamp how a progression is built, and the chord
table's data, in a new stage (plan.md Stage 5), which takes the batches, the 28 aim, Task 34 and the ten questions
with it. The plan,
[docs/tasks/THE_CATALOGUE.md](../tasks/THE_CATALOGUE.md), was written the same day on this spec's
defaults, before his answers. §7.4 holds ten questions for him, §7.1 puts the intent's own assumptions to him again,
§7.2 lists what this spec filled in on its own, and §7.3 holds every first-cut number in one place.

**One thing was found while writing it, and it changes a number he was shown.** With a break of one bar, a robot
that plays a song's last bar cannot be out again on the next song's first bar, and a 5-second break is one bar at
every tempo under 72 BPM (§1.7, Q2).

**Where the facts come from.** Everything marked **(code)** was read on 2026-12-05 on `docs/catalogue-intent`, which
sits on `main` at a15fdb63 with roadmap 100 merged and archived (PRs #679, #680). Numbers marked **(measured)** are
from the song form's and How busy's Gate A runs ([SONG_SYSTEM.md](../SONG_SYSTEM.md#the-runs-and-the-gates)).
**No number new to this spec is measured yet:** every rule in §1.3 to §1.12 is a first cut, and §5.3's run measures
them before anything is heard.

**The words.** The song form's and How busy's stand (a section, a progression, a shape, the setlist, the hold, a
pass, a group in front and a group behind, a spell, the rating, fullness). This spec adds six, each plain:

- **A voicing** is the eight notes the chord table holds for one chord name.
- **The deal** is how a setlist hands its songs their progressions: in turn, so no two songs share one until the
  table runs out.
- **The pin** is a developer-only setting in the address bar that makes a world play what it names.
- **The break** is the silence between two songs. The code calls it the gap.
- **An ending** is how a song's last section goes: the plain outro, the thinning fade or the master fade. **The
  ending chorus** is the section the two fades play in place of the outro.
- **A batch** is a set of progressions Crawford sends in one go.

---

## 0. Scope check

The intent bundles seven pieces. Each can be tested on its own; the break, the doubled chorus and the fade endings
could each be cut without touching the others; and one piece (his writing) runs on his evenings and not on the
build's. So they are mapped here, and the map is the first thing to review.

| Module id | What it is | Depends on |
|---|---|---|
| `pin` | The address-bar pin: a progression in a section type, an ending, a doubled chorus; the world opens on what is pinned | — |
| `deal` | A setlist deals its progressions round, the opener included | — |
| `chord-path` | The voicing rule, the writing sheet, and the table tests that hold the tables whole as they grow | — |
| `batches` | His progressions, a batch at a time: new chord rows, new progressions, corrections by ear | `pin`, `deal`, `chord-path` |
| `break` | The break between songs: 5 seconds, fixed, in whole bars | — |
| `doubled-chorus` | A song's roll, and the last chorus at twice its passes | `pin` (to be heard on demand) |
| `fade-endings` | The ending chorus, the thinning fade and the master fade | `pin`; judged with `break` |

Build order: `pin` → `deal` → `chord-path`, then two tracks side by side: `batches` (his), and `break` →
`doubled-chorus` → `fade-endings` (the build's). **Two build branches** (§6; Q1): the first three merge on their own
so his writing can start; the last three are built, measured and heard on a second. One spec, because all seven are
judged together at one listen: the three preset worlds for twenty minutes.

---

## 1. Overview & Claude Explanation

### 1.1 Today (code)

- **Twelve progressions over twelve chords.** `PROGRESSIONS` ([songTables.ts](../../src/data/songTables.ts)) holds
  twelve entries `{ id, chords, sections }`: rows of the chord table in playing order and the section types each can
  go in. By type: intro 1, outro 1, verse intro 1, verse 2, verse outro 1, chorus intro 2, chorus 2, chorus outro 1,
  bridge 2. `pre-chorus` is tagged for two types. The chord table is `HARMONY_PALETTES`
  ([harmonySystem.ts](../../src/engine/harmonySystem.ts)): twelve rows of eight note names, read by row through
  `chordRow`. Every progression was cut from those twelve rows.
- **A song picks its progressions on its own.** `drawSong` ([songForm.ts](../../src/engine/songForm.ts)) takes one
  draw a section type from the song's own stream and picks evenly among the progressions tagged for it. Two songs of
  one setlist share a chorus as often as chance allows: with four choruses, 62.5 % of three-song setlists and 90.6 %
  of four-song ones would repeat one.
- **A song's fixed draws** are one a section type, one for the chorus's passes, one a section of the shape for its
  passes, and one for the gap. `sameSong` compares the shape, each section's progression and passes, and the gap; a
  slot alike to an earlier one draws again, up to `SLOT_REDRAWS_MAX` (100).
- **Every chorus of a song is the same length:** one draw for the chorus's passes, 3 or 4 on a progression of four
  chords or fewer and 2 or 3 on a longer one (`passChoices`).
- **Every song ends on an outro.** All four shapes end on `outro`, whose cast row borrows the players of the section
  before it (`CAST_ROWS`). Nothing in the form says an outro ends a song: a song ends when its shape runs out.
- **The gap** is `Song.gapSeconds`, drawn from `GAP_SECONDS_MIN` to `GAP_SECONDS_MAX` (10 to 20), laid as
  `max(1, round(gapSeconds × bpm ÷ 240))` bars with no groups, so nobody is out in it and the last chord is held.
- **Who is out is written from spells.** Every group a section has out has one spell (`from`, `to`); the lifecycle
  writes a robot's two moves from it (`writeSongMoves`, [robotSystems.ts](../../src/systems/robotSystems.ts)). A
  robot is recalled `recallLeadBars(bpm)` before its exit (`RECALL_LEAD_SECONDS`, 24) and plays all the way home; the
  station fade ramps its bus to 0 over its last half bar to one bar.
- **The docking machine moves one state a measure** (`stepSongDocking`): `Recalled` lands `Docked` on the bar line
  after its exit; `Docked` begins `Undocking` the measure before its entrance; `Undocking` lands `Active` on its
  hold. So a robot that docks on bar *n* is `Active` again on bar *n* + 2 at the soonest.
- **A borrower's groups** are the groups its neighbour has out on the bar beside it, each for the borrower's whole
  length (`borrowGroups`, [sectionGroups.ts](../../src/engine/sectionGroups.ts)).
- **A fade exists already, on each robot's bus.** A group that joins partway can fade in: `partsAt` hands the fade's
  share at the bar's start and at its end, `takeGroupLevels` ([busLifts.ts](../../src/engine/audioEngine/busLifts.ts))
  takes it each step, and `busGainTarget` ([AudioEngine.ts](../../src/engine/AudioEngine.ts)) multiplies it in:
  `robotBusGain(Volume × level.volume) × level.share × the Highlight dip × liftOf × stationFadeFactor`. It is a
  function of the laid section and the step, with no clock. A robot's sends tap its bus after that gain, so a bus
  that falls takes its reverb and delay down with it.
- **The master gain is the user's.** `setMasterVolume` ([globalFx.ts](../../src/engine/audioEngine/globalFx.ts))
  sets the master gain's value straight from the Volume control, and Mute writes 0 through the same call
  (`audioStore.ts`). Nothing else writes it.
- **Power is a pause.** The context is suspended, so the transport, the measures, every ramp and every voice freeze
  together and carry on from where they stopped ([AUDIO_SYSTEM.md](../AUDIO_SYSTEM.md#power-is-a-pause)).
- **The developer switches** are read once at boot in [debugParams.ts](../../src/utils/debugParams.ts): `?debug`,
  `?latency`, `?notes`, and `?floor`, which is read only under `DEV_TUNING` (the dev server) through
  `readFloorOff(search, dev)`.
- **Three callers lay a section a robot or a note reads,** each building a `SongEnv` (`bpm`, `worldKey`, `bands`):
  the lifecycle's tick (`tickRobotLifecycle`), the engine's `sectionOn`, and the start (`spawnInitialRoster` through
  `generateSongStart`, which opens the world with `openSong` on the opener's first section). The `?debug` song line
  reads `songOf` itself ([hudLines.ts](../../src/components/debug/hudLines.ts)).
- **The always-on sim row** (`lifecycleSim.test.ts`) runs the 121 worlds at 60 and 120 BPM and holds that every bar
  of a section has somebody out. The song run already prints one-bar gaps and thin first bars by tempo
  (`scripts/sketch/songRun.harness.ts`).

### 1.2 The shape of it

```
his chord names ──▶ the chord table grows by rows (a voicing each) ──▶ progressions, tagged by section type
                                                                              │
the world's key ──▶ the setlist: size, the shapes' order, and THE DEAL: each type's progressions in a
                    shuffled order, handed to the opener and the slots in turn
                         └─ a song: its shape, its dealt progressions, its passes, and ITS ROLL:
                            its ending (outro, thin or fade) and whether its last chorus doubles
                                 └─ laid on the measure tick, as today: the ending chorus borrows the players
                                    of the section before it; THE BREAK after it is 5 seconds in bars
                                          │
                 ┌────────────────────────┼─────────────────────────────┐
          a thinning fade:           a master fade:                  the pin (dev server only):
   the groups' spells end one   every bus reads the song's share   a progression in a type, an ending,
   after another; the map falls  on the bar, 1 down to 0            a doubled chorus; the world opens on it
```

Two kinds of fact, as today:

- **Worked out from the world's key, never stored:** the deal, each song's ending and doubling. A song keeps them
  each time it comes round, because they are part of the song.
- **Laid once and kept** on `Locale.song`: the ending chorus's groups and their spells, from the tempo and the
  companies on its first bar. The master fade's share on a bar is a pure function of the laid section and the
  measure, so nothing is counted as the music plays and a jump to any measure rebuilds it.

Nothing is saved, linked or shown to a user.

### 1.3 The chord table and the voicing rule

**A new chord is a new row.** Rows are added at the end of `HARMONY_PALETTES`, so every progression's row numbers
keep their chords, with the chord's name in the row's comment. A progression still stores row numbers and never a
letter (CLAUDE.md, Melody Logic). `CHORD_ROW_COUNT` follows the table.

**Changing a chord he has heard** is an edit to that row's eight notes, in place: every progression that names the
row changes with it. **Striking a chord** leaves its row in the table until the catalogue is settled, so no row is
renumbered mid-stage; one tidy at the end, at his word, removes the rows no progression names and renumbers once
(A3).

**The voicing rule** (a draft, Claude's; Q4). How a chord name becomes eight notes. It is the pattern rows 0 and 10
already follow exactly, and the others follow in part:

| Place | 0 | 1 | 2 | 3 | 4 | 5 | 6 | 7 |
|---|---|---|---|---|---|---|---|---|
| Holds | the bass | the fifth | the third | a colour | a colour | the root | the third | the fifth |
| Row 0, C major 9 | C | G | E | D | B | C | E | G |

1. **Eight note names, no octave.** The first is the bass: the root, or the note after the slash.
2. **The second is the fifth.** When the bass is not the root, it is the root (row 3, G7 over F, has G there).
3. **The third is the third,** or the fourth for a sus chord.
4. **The fourth and fifth are the chord's colours** (its seventh, ninth, sixth or eleventh), the one in the chord's
   name first. A chord with one colour repeats its third in the fifth place.
5. **The last three go back to the root, the third and the fifth.**
6. **Four to six different notes in all.** A chord written as a plain triad has three, so it takes one colour, the
   ninth, in the fourth place (as row 4, G add 9, does). Claude says so when it voices one, and he strikes the
   colour if he hears it as wrong.
7. **No note the chord's name does not hold,** but rule 6's.
8. **Flats for flat chords and sharps for sharp ones,** as the table spells them now.

So the two chords the intent names as missing would be voiced `F C A G A F A C` (F, with rule 6's ninth) and
`E B G D G E G B` (E minor 7).

**Why this pattern.** A melody stores places, not notes, and where a pick is weighted the first three places carry
70 % of it (`NOTE_INDEX_WEIGHTS`: 0.35, 0.2, 0.15, then 0.1 down to 0.03). So a tune leans on the bass, the fifth
and the third of whatever chord is playing, and the colours are heard in passing. Rule 6 is for the chairs: a chair
harmonises by walking the chord's different notes in rising order (`chordLadder`), which has four to six rungs on
every row today; three rungs would stretch every chair's interval.

**The rule is where a voicing starts, not a test.** Nothing in code checks it: the names are comments. What the
tests hold is in §5.1 (eight real note names, four to six different notes, no two rows alike). His ear is the judge
of everything else, and "none of today's twelve is protected" covers their voicings too.

### 1.4 A progression, and what he can write

- **A list of chord names, in playing order, tagged with the section types it can go in.** One progression may be
  tagged for several types.
- **Every chord lasts the same length** (the intent's assumption; Q3): the hold, which is 1, 2 or 4 bars by the
  tempo. A chord written twice in a row lasts twice as long. No chord changes inside a bar.
- **Its length sets the section's length.** bars = chords × the hold × the passes, and one chord lasts 3 to 6
  seconds from 40 BPM up (measured). So, by type:

  | Section type | Passes | A good length | Which runs |
  |---|---|---|---|
  | The four small sections (verse intro, verse outro, chorus intro, chorus outro) | 1 | 2 chords, 4 at most | 6 to 12 s (12 to 24 s at 4) |
  | Intro | 2 | 3 or 4 chords | 18 to 48 s |
  | Outro | 1 | 4 chords | 12 to 24 s |
  | Verse, chorus | 3 or 4 on four chords or fewer; 2 or 3 on five or more | 4 to 8 chords | 36 to 96 s on four; up to 144 s on eight |
  | Bridge | 2 | 4 chords | 24 to 48 s |

  These are advice on the writing sheet, not limits in code. The song run prints what each batch does to song
  lengths.
- **A song's verse, chorus and bridge take three different progressions** (A6). A progression tagged for two of
  them is never given to both in one song.
- **Ids are Claude's:** a plain kebab-case name a progression (`home-walk`, `lift`), unless he names one.

### 1.5 The deal

A setlist deals its progressions as it deals its shapes (the intent's assumption; §7.1).

- **On the setlist's stream,** after the size and the shapes' order: for each of the nine section types, in the
  order `drawSong` reads them today, the progressions tagged for it are shuffled into an order.
- **A song takes its place's turn.** The opener is place 0 and slot *i* is place *i* + 1 (`songPlace`). For each
  type a song takes progression `place mod count` of that type's order. So the opener and the slots work through a
  type's progressions before one repeats; with four choruses and a setlist of four, only the fifth song (the last
  slot) shares a chorus, and it shares the opener's, which plays once.
- **With two of a type,** songs alternate. With one, every song has it.
- **Verse, chorus and bridge differ within a song** (§1.4): taken in that order, a type whose turn gives a
  progression one of the others already has in this song takes the next in its own order that is free.
- **The song's own stream no longer picks progressions.** Its nine per-type draws go (§4's table).
- **A slot alike to an earlier one still draws again** (`sameSong`, now on the shape, each section's progression and
  passes, and the ending). The deal makes that rarer; the limit of 100 and its error stand.

Adding a progression changes the length of a type's order, so every world's deal for that type moves. That is
intended: the batches land before the preset links.

### 1.6 The pin

**What it is.** One address-bar setting, `?pin=`, read once at boot, on the dev server only (`DEV_TUNING`), beside
`?floor`. In a production build it is never read. Parts are separated by commas:

| Part | What it does | Example |
|---|---|---|
| `<section type>:<progression id>` | Every section of that type plays that progression, in every song, the opener included | `chorus:lift`, `verseOutro:pre-chorus` |
| `end:<outro, thin or fade>` | Every song ends that way | `end:fade` |
| `double` | Every song with two choruses doubles its last | `double` |

So `?pin=chorus:flat-side,end:thin` plays `flat-side` in every chorus and ends every song on the thinning fade.

- **The world opens on the first thing pinned** (A9). A type pin opens it on the first section of that type; `end:`
  opens it on the song's last chorus, so the ending follows one chorus later; `double` opens it on the doubled
  chorus. Otherwise a new outro would be heard only after a whole song, and a bridge after two or three. To hear it
  again, he reloads.
- **The first song takes a shape that has the pinned type.** The opener has no bridge and none of the small
  sections, so a pinned world's song 0 plays the first of the opener and the three shapes that holds the type.
- **Any progression may be pinned in any type,** tagged for it or not: that is how he hears whether a verse would
  work as a bridge before it is tagged.
- **A part it does not know is ignored,** with a `devWarn`: a section type that is not one of the nine, an id no
  progression has, an ending that is not one of the three.
- **It overrides the deal and the roll, and nothing else.** Passes, the cast, the maps, the groups and the fullness
  are the world's own. The opener's plain ending (§1.8) gives way to a pinned one.
- **It is handed in, not read.** `debugParams.ts` parses the string; the three callers that lay a section and the
  `?debug` line hand the parsed pin to the form in `SongEnv`, as the theme's bands are handed in. `songForm.ts` stays
  pure, and an env with no pin plays exactly what the world's key gives.
- **Nothing on screen, nothing saved.** A pinned world's saves and links are an unpinned world's.

### 1.7 The break

- **Five seconds,** in place of 10 to 20; every song, whichever ending it has; fixed, not drawn. `Song.gapSeconds`
  and its draw go, and `GAP_SECONDS` (5) takes the place of the two constants.
- **In whole bars,** as today: `round(5 × bpm ÷ 240)`, with a floor.

**What was found (worked out from `stepSongDocking`, not yet run).** The docking machine moves one state a measure,
so a robot that plays a song's last bar docks on the break's first bar and is `Active` again two bars after that at
the soonest. With a break of one bar it lands a bar late for the next song. Today that happens only at 20 and 25
BPM, where it leaves 345 and 223 of 540 first bars thin (measured). With a 5-second break and a floor of one bar,
the break is one bar at every tempo under 72 BPM. Seven songs in ten climb under Classic, and a song that ends full
ends with every group out, so the next song's first group is often out on the last bar. Where all of it is, the
next song's first bar is silent and its first chord is not heard; one such bar fails the always-on sim row at 60
BPM. How often is not known until the run counts it.

**So this spec is written on a floor of two bars** (Claude's; Q2 has the other two answers):

| Tempo | Bars | The break | On a floor of one bar, as he was shown |
|---|---|---|---|
| 20 BPM (the slider's floor) | 2 | 24 s | 12 s |
| 25 BPM (the slowest seeded) | 2 | 19.2 s | 9.6 s |
| 40 BPM | 2 | 12 s | 6 s |
| 48 BPM | 2 | 10 s | 5 s |
| 60 BPM | 2 | 8 s | 4 s |
| 71 BPM | 2 | 6.8 s | 3.4 s |
| 72 BPM | 2 | 6.7 s | 6.7 s |
| 100 BPM | 2 | 4.8 s | 4.8 s |
| 120 BPM | 3 | 6 s | 6 s |
| 160 BPM (the fastest seeded) | 3 | 4.5 s | 4.5 s |
| 200 BPM (the slider's top) | 4 | 4.8 s | 4.8 s |

(60 and 120 BPM were not in the table he saw; they are worked the same way.) From 72 BPM up nothing differs. Under
it, the break is two bars: every song starts whole, on its first chord, and the price is a break of 7 to 12 seconds
between 40 and 71 BPM and longer below.

### 1.8 A song's roll: its ending and its doubled chorus

Each song takes two more draws from its own stream, in place of the gap's (the intent's assumption; §7.1): **its
ending** and **whether its last chorus doubles**. Both are part of the song, so it keeps them each time it comes
round.

| A song's ending | First cut | What it plays last |
|---|---|---|
| The plain outro | 70 % | Its shape's outro, as today |
| The thinning fade | 15 % | The ending chorus, thinning (§1.11) |
| The master fade | 15 % | The ending chorus, fading (§1.12) |

- **The opener is always plain** and never doubles (A8): the first song a visitor hears ends the way a song is
  expected to.
- **A song has a doubled chorus or a fade ending, never both** (A7): either one is already a long stretch of
  chorus.
- **With these odds about 3 worlds in 10 never play a fade ending** (arithmetic on the first cuts: 34 % of
  three-song setlists and 24 % of four-song ones). Q5 asks whether the endings should be dealt instead.

### 1.9 The doubled chorus

- **The last chorus of a song plays twice its passes,** when the song has two choruses or more and its roll says so
  (`DOUBLE_CHORUS_ODDS`, first cut 1 in 4 of the songs that can). `back-to-verse` has one chorus and never doubles:
  "as the song develops" is heard against an earlier chorus (A7).
- **Nothing else changes about it.** It is a chorus: its progression, its group in front, its type's roll. It is
  laid like any section, so at 24 chords or more it takes a three-point map and is long enough for a group to join
  partway (How busy's rules, untouched).
- **It lengthens the song** by 12 to 16 chords on a four-chord chorus: 36 to 96 seconds from 40 BPM up. The run
  prints song lengths with it (§5.3).

### 1.10 The ending chorus

Both fade endings play the same section. His word is "replace the outro", so it is a roll on the shapes there are,
not a new shape.

- **The shape's last section, its outro, is replaced** by a chorus that carries the ending. In `two-verses` and
  `bridge` (and in the opener, which has one only when pinned) the section before it is a chorus, so the chorus is
  heard to keep going round; in `back-to-verse` the song turns from its last verse into a chorus to end on.
- **It plays the song's chorus progression,** from its first chord, round and round.
- **Its passes come from its length in chords** (A10), so the ending runs about as long whatever the progression's
  length: `max(2, round(target ÷ chords))`, the target `ENDING_THIN_CHORDS` (16) or `ENDING_FADE_CHORDS` (12).

  | Chorus progression | Thinning fade | Master fade |
  |---|---|---|
  | 4 chords | 4 passes, 16 chords: 48 to 96 s | 3 passes, 12 chords: 36 to 72 s |
  | 5 chords | 3 passes, 15 chords: 45 to 90 s | 2 passes, 10 chords: 30 to 60 s |
  | 8 chords | 2 passes, 16 chords: 48 to 96 s | 2 passes, 16 chords: 48 to 96 s |

  Seconds are from 40 BPM up, at 3 to 6 seconds a chord. Its bars are still chords × the hold × the passes.
- **It borrows, as the outro it replaces does** (A11): it has out the groups the section before it has out on its
  last bar, with their order, their weights, their `own` and that section's take. Nobody comes out for an ending.
- **It is outside the song map,** like the break (A12). The song map and the section maps are laid over the sections
  before it, so a song reaches the top of its climb on its last real section. The ending's own map starts on the
  last point of the section before it.
- **The break follows it,** and the next song after that.

### 1.11 The thinning fade

The chorus keeps going round while the groups leave one at a time, each playing all the way home, until the sea is
empty.

- **By group** (A13; Q7). A group is a company or the freelancers: three or four robots in most worlds, which is
  his "a few at a time". Every group already comes out and goes home whole, so this needs no new rule in the
  lifecycle: each group's spell in the ending chorus ends on its own bar.
- **Last out, first home.** The group in front stays to the last bar. The groups behind leave in the reverse of the
  order they are laid in, evenly spaced through the section, each on a chord change: with *G* groups out, group *k*
  (0 in front) plays through chord `round(chords × (G − k) ÷ G)` of the section.

  | Groups out at its start | Who is out, over a 16-chord ending |
  |---|---|
  | 4 | All four for chords 1 to 4, three to chord 8, two to chord 12, the group in front alone to chord 16 |
  | 3 | All three to chord 5, two to chord 11, the group in front alone to chord 16 |
  | 2 | Both to chord 8, the group in front alone to chord 16 |
  | 1 | The group in front for all 16 |

- **Each leave is the ordinary trip home.** A group is recalled the lead (24 s) before its last bar, which for the
  first to leave can be before the ending begins, plays its way in, and the station fade ends it on its bar line.
  The forecast already reads a run through into the next section.
- **The notes thin with the robots.** The ending's map is one line from the last point of the section before it
  down to `ENDING_THIN_TO` (10), so the rating falls as the groups leave and the group in front ends on a few notes
  a bar (a fullness of 25 is the melody as written; 0 is one note a bar). Where the section before already sits
  under 10, the line is flat.
- **Nobody is out in the break,** as today.

### 1.12 The master fade

Everyone stays out and keeps playing while the sound sinks to nothing.

- **Who is out.** The borrowed groups, every one for the whole ending chorus. Its map is flat at the last point of
  the section before it: they play their parts as they were.
- **The share.** On bar *b* of *N* (counting from 0) the song's share of every bus is `(1 − b ÷ N)` to the power
  `ENDING_FADE_CURVE` (2) at the bar's start, and the same at *b* + 1 at its end; the engine ramps each bus across
  the bar. It is 1 on the first bar's first step and 0 at the end of the last. At a power of 2 the sound is 12 dB
  down halfway and 24 dB down three quarters through.
- **It starts on a bar line and runs the whole ending chorus:** 30 to 96 seconds by the table above. That is "slow
  enough that we can't really tell".
- **The fleet is called home during it, by the rule there is.** Every robot's run ends on the song's last bar, so
  each is recalled the lead (24 s) before it, plays all the way in, and docks on the bar line the share reaches 0
  on. Before that everyone is at work while the fade is already going. No robot stops playing before it is docked,
  and the lifecycle needs no new rule.
- **It is written on every robot's bus, not on the master gain** (A14; Q8). `busGainTarget` gains one more factor,
  the song's share, taken each step from the laid section as the join fade is. Every bus reads it, whether or not
  its robot is in a laid group (a robot moved in mid-section, a soloed robot in its station). The master gain stays
  the Volume control's alone, so the fade and the control cannot fight, and no node is added to the graph. A robot's
  sends follow its bus, so the reverb and the delay sink with it.
- **The share stays at 0 through the break** (A15), and is 1 again on the next song's first step. So a robot that
  docks late does not come back at full level into the silence, and nothing has to be restored: the next section
  read gives 1.
- **It still looks unlike the thinning fade:** there the groups leave one after another at full level; here they
  stay together and the sound sinks.

### 1.13 The user's hands

| During a master fade, the user | What happens |
|---|---|
| Powers off | The context is suspended: the measures, the ramps and the share freeze, and carry on from the same bar on power on |
| Drags the tempo | The fade is counted in bars, so it shortens or lengthens with them. A robot recalled with less than its trip left plays until it is docked, in the break, where the share is 0 |
| Changes the world | The new world starts on its opener at a share of 1 (`killAll` clears it with the other bus state) |
| Moves Volume, or mutes | The master gain moves at once, on top of the fade. Nothing is cancelled |
| Moves a robot's Volume, or uses Solo or Highlight | They multiply with the share, as they do with the level behind |
| Edits a company, or moves a robot | The ending keeps its groups, as every section does; a moved robot fades with the rest |

During a thinning fade nothing is new: it is spells, and How busy's table of the user's hands holds
([SONG_SYSTEM.md](../SONG_SYSTEM.md#the-step)).

**Backlog [98](../todo/backlog.md#98-songs-a-tempo-drag-up-can-empty-an-outro-for-two-bars)** (a tempo drag up can
leave an outro with nobody out for two bars) is not fixed here and is not made worse on purpose. The ending chorus
borrows as the outro does, so the same drag can empty a bar or two of it. §5.3's browser run drags across an ending
of each kind and records what is seen.

### 1.14 Seeing it: the `?debug` lines

A dev overlay for checking a listen, not a readout.

- **The song line** gains what the song rolled, where it applies, and the pin:

  ```
  song 2 · chorus 7/8 · bar 5/32 · hold 2 · out 9 · x2          a doubled chorus
  song 3 · chorus 8/8 · bar 9/32 · hold 2 · out 6 · end thin    a thinning fade
  song 1 · chorus 8/8 · bar 13/24 · hold 2 · out 11 · end fade 25   a master fade, its share on the bar in percent
  song 0 · bridge 5/8 · bar 2/16 · hold 2 · out 4 · pin bridge:far-side
  ```

- **A chord line** (A16), new: the chord playing, its place in the progression, its row and its eight notes, so
  that what he corrects by ear is on screen as he hears it:

  ```
  chord 2/4 · lift · row 4 · G D B A B D A G
  ```

### 1.15 The batches and the writing sheet

**The writing sheet** is one new doc, `docs/reference/CATALOGUE_SHEET.md`, kept true as the tables change:

- the chord table: each row's number, name and eight notes;
- the progressions there are, by section type, against his count, and the places still open (15 today);
- what he can write (§1.4) and how long each type runs;
- the voicing rule (§1.3);
- how to send a batch, and how to pin one.

**A batch reaches Claude as chord names in a message** (the intent's assumption; Q9), one progression a line, the
section types first:

```
verse: C | Am | F | G
chorus, bridge: F | F | G | C
```

**What happens to it:**

1. Claude matches each name to a row. A name the sheet lists is that row; any other is a new row, voiced by the
   rule, with the voicing shown to him.
2. The rows and the progressions go into the tables on a small branch of their own, with the sheet, the two system
   docs' tables and any sim row the batch moves.
3. He pins each one in the real app and listens. What he corrects (a voicing, a chord, a tag, a strike) is changed
   on that branch.
4. He opens the PR. One batch, one PR.

Today's twelve progressions count toward his 28 and are his to strike or rewrite the same way. **28 is the aim, not
the finish line** (the intent): the stage is done on the listen, not on the count.

### 1.16 What does not change

The four shapes and their order of sections. The cast, its four groups and its turning. The hold, and the passes of
every section but a doubled chorus and the ending chorus. The song map, the section maps and the rating for every
section before an ending. A section's groups and their spells in every section but the ending chorus. Fullness, the
seats, the level behind and the join fade. The docking machine, the recall lead and the station fade. The Audio
Load budget. The theme's bands. What is saved and what a link holds.

---

## 2. Target File Structure

```text
# Branch one: pin, deal, chord-path
src/utils/debugParams.ts             # + the pin: parse, read under DEV_TUNING, getSongPin (§1.6)
src/types/song.ts                    # + SongPin; SongEnding; Song and SongSection change shape (§4)
src/engine/songForm.ts               # the deal on the setlist's stream; SongEnv.pin; a pinned song; the opening
                                     #   section of a pinned world
src/systems/robotSystems.ts          # the tick hands the pin in
src/systems/spawnSystem.ts           # the start hands the pin in; a pinned world opens on its pinned section
src/engine/AudioEngine.ts            # sectionOn and the chord read hand the pin in
src/components/debug/hudLines.ts     # the song line's pin; the chord line (§1.14)
src/engine/harmonySystem.ts          # no new code: rows are added by the batches
src/data/songTables.ts               # no new code: progressions are added by the batches
docs/reference/CATALOGUE_SHEET.md    # NEW: the writing sheet (§1.15)
docs/SONG_SYSTEM.md                  # the deal, the pin, the chord line; "Adding a row" follows the voicing rule
docs/HARMONY_SYSTEM.md               # the voicing rule in place of "Row Design Guidelines"; the path for a new row
docs/PROCEDURAL_GENERATION.md        # the setlist stream's new draws

# Branch two: break, doubled-chorus, fade-endings
src/constants/index.ts               # §7.3's first cuts; GAP_SECONDS for GAP_SECONDS_MIN and _MAX
src/engine/songForm.ts               # the break; a song's roll; the doubled chorus; the ending chorus laid
src/engine/songMap.ts                # no change expected: the form hands it the sections before the ending
src/engine/sectionGroups.ts          # + the ending chorus's groups (thin, fade); + the song's share on a bar
src/engine/audioEngine/busLifts.ts   # + the song's share, taken each step; cleared with the world
src/engine/AudioEngine.ts            # busGainTarget reads the song's share
src/systems/lifecycleSim.ts          # the song run's rows: endings, doubled choruses, the break, the deal
src/components/debug/hudLines.ts     # the song line's ending, share and doubling
scripts/sketch/songRun.harness.ts    # prints the new rows (§5.3); its tempos gain 48, 71 and 72
docs/SONG_SYSTEM.md                  # the roll, the doubled chorus, the endings, the break
docs/ROBOT_LIFECYCLE.md              # the endings: groups home one after another; the fleet home under a fade
docs/AUDIO_SYSTEM.md                 # the master fade on the bus
docs/PROCEDURAL_GENERATION.md        # a song's new draws
CLAUDE.md                            # reference lines (ask first, Q10)

# The batches (one small branch each)
src/engine/harmonySystem.ts          # new rows; revoiced rows
src/data/songTables.ts               # new progressions; rewritten or struck ones
docs/reference/CATALOGUE_SHEET.md, docs/SONG_SYSTEM.md, docs/HARMONY_SYSTEM.md   # their tables

# Both
docs/todo/roadmap.md, plan.md, backlog.md   # entry 101; backlog 7 archived with it after the listen
docs/specs/THE_CATALOGUE.md          # an "As built" section after the gates
docs/tasks/THE_CATALOGUE.md          # the plan, from TASK_TEMPLATE.md, once this is approved
```

Tests sit beside each file (§5.1). `companySeats.ts`, `melodyDevelopment.ts`, `melodyRegistry.ts`,
`stationFadeSystem.ts`, `workLoop.ts`, `audioBudget.ts`, `globalFx.ts`, every store and every component but the dev
overlay are untouched.

---

## 3. Implementation Boundaries & Constraints

**Always**

- RED first for every behaviour, one commit per task, the suite green at each. A task with no behaviour (a doc, the
  sheet, a batch's table rows) gets no test and names its proof (CLAUDE.md). A batch's proof is his listen.
- `songForm.ts`, `songMap.ts` and `sectionGroups.ts` stay pure: no store, no clock, no Tone, no GSAP. The pin is
  handed in on `SongEnv`, as the bands are; none of them reads `debugParams.ts`.
- Everything read on a bar is a pure function of the laid section and the measure, the song's share included. The
  laid section is plain JSON.
- Every draw is seeded from the world's key through `alea`. A song's stream takes a fixed number of draws for its
  shape, used or not. Even draws for every pick; a shuffle for every deal.
- An ending, a doubled chorus and the break are counted in measures and read on the measure tick. The master fade
  is bus writes from the melody tick, on the transport's time.
- A progression stores rows of the chord table, never a letter. A new chord is a new row, added at the end.
- Who is out changes through the docking machine and its seam.
- Every user-facing string in `src/content/`. (This phase adds none.)
- A pinned sim row is re-pinned in the commit that moves it, and the commit says so.
- Focused tests per task; the full suite, `build:types`, `lint` and `build` at each checkpoint.

**Ask first**

- Striking or rewriting a progression or a chord's voicing. They are his, by ear.
- A tenth section type, a fifth shape, or a cast row that names two groups.
- Any change to the docking machine, the recall lead or the station fade. Q2's third answer touches where a run
  ends and is built only on his word.
- A node added to the audio graph. Q8's second answer adds one and is built only on his word.
- Any fixed rule on a song ("every setlist has a fade ending") beyond what Q5 records.
- Anything saved or linked; a control or a readout of the song (the `?debug` lines are the one exception).
- A mix move beyond the master fade (Stage 6's).
- The wording of CLAUDE.md (Q10).
- The tidy that removes unused chord rows and renumbers (A3).
- A new dependency.

**Never**

- `setTimeout`, `setInterval`, `requestAnimationFrame` or `queueMicrotask` for any of this timing.
- Audio scheduling, or a fade, from a GSAP callback (Strict Separation).
- A write to the master gain from the fade. It is the Volume control's.
- A Tone synth, a timeline or a running count for any of it, or any state a jump to a measure could not rebuild.
- The pin read in a production build, shown on screen, saved or linked.
- A robot that stops playing before it is docked, in any ending.
- A file-text test, a docs guard or a source scan.
- A "keep the existing sound" clause in any doc. What a seed plays changes with every batch, and the sims' pinned
  rows move.
- Merging branch two before Gate B.

---

## 4. Code Style & Architecture Conventions

Names provisional; the plan pins them.

```typescript
// src/types/song.ts

/** How a song ends (spec §1.8): its shape's outro, or the ending chorus thinning or fading. */
export type SongEnding = 'outro' | 'thin' | 'fade';

export interface SongSection {
  type: SectionType;
  progressionId: string;
  passes: number;
  /** The last chorus of a song that rolled a doubled chorus: `passes` is already twice the song's (§1.9). */
  doubled?: true;
  /** The ending chorus (§1.10): the song's last section, in place of its outro. */
  ending?: 'thin' | 'fade';
}

/** A song as the world's key draws it. `gapSeconds` goes: the break is GAP_SECONDS for every song (§1.7). */
export interface Song {
  shapeId: string;
  sections: readonly SongSection[];
  ending: SongEnding;
}

/** A laid section gains two optional fields. Plain JSON, as the rest is. */
export interface LaidSection {
  // ... index, start, bars, hold, map, take, groups, as today
  /** The ending chorus's kind (§1.10). */
  ending?: 'thin' | 'fade';
  /** A break that follows a master fade: the song's share stays at 0 through it (§1.12). */
  faded?: true;
}

/** What `?pin=` asks for (§1.6), as parsed. Developer-only: never stored, saved, linked or shown. */
export interface SongPin {
  /** Section type to progression id, as written; the form ignores what it does not know. */
  progressions: Readonly<Record<string, string>>;
  ending?: string;
  doubled?: true;
  /** The first part written, which the world opens on: a section type, 'end' or 'double'. */
  opensOn: string;
}
```

```typescript
// src/utils/debugParams.ts

/** Parse a `?pin=` URL param (spec §1.6): comma-separated parts, `type:id`, `end:kind` and `double`. Null with no
 *  part it can read. Pure string parsing: nothing is checked against the tables here. */
export function parsePinParam(raw: string | null | undefined): SongPin | null;

/** The pin, read only when `dev` is true (DEV_TUNING: the dev server), as readFloorOff is. Pure. */
export function readSongPin(search: string, dev: boolean): SongPin | null;

/** The pin read at boot, or null. Never stored, saved or linked. */
export function getSongPin(): SongPin | null;

// src/engine/songForm.ts

export interface SongEnv {
  bpm: number;
  worldKey: string;
  bands?: SongBands;
  /** The developer's pin (§1.6), handed in by a caller that lays a section. Absent, the world's own songs. */
  pin?: SongPin | null;
}

/** Song `songIndex` of the world, with `pin` laid over the deal and the roll when one is handed in. */
export function songOf(worldKey: string, songIndex: number, pin?: SongPin | null): Song;

// src/engine/sectionGroups.ts

/** The ending chorus's groups (spec §1.10 to §1.12): the groups `before` has out on its last bar. Under 'fade' each
 *  is out for the whole section; under 'thin' the group in front is, and each group behind leaves on its own chord
 *  change, the last laid first, evenly spaced. Pure. */
export function endingGroups(
  before: { start: number; bars: number; groups: readonly LaidGroup[] },
  kind: 'thin' | 'fade',
  start: number,
  bars: number,
  hold: number,
): LaidGroup[];

/** The song's share of every bus on `measure` (spec §1.12), at the bar's start and at its end: [1, 1] in any section
 *  but a master fade's ending chorus, the curve's two values on a bar of one, [0, 0] in the break after it. Pure:
 *  the laid section and the measure, nothing else. */
export function songShareOn(section: LaidSection, measure: number): readonly [number, number];
```

| Stream | Draws |
|---|---|
| `` `${worldKey}:song:setlist` `` | The setlist's size; the shapes' order; then, for each of the nine section types in order, a shuffle of the progressions tagged for it (§1.5) |
| `` `${worldKey}:song:slot:${i}` `` and `` `${worldKey}:song:opener` `` | One for the chorus's passes; one a section of the shape for its passes; one for the ending; one for the doubled chorus. A fixed count for a shape, used or not |

How busy's three kinds of stream (`busy:${place}:map`, `:section:${index}`, `:type:${type}`) are untouched. The
ending chorus draws nothing of its own.

- The share follows the lifts' pattern: kept in `busLifts.ts`, read in `busGainTarget`, taken in the step and
  written where it moved. It is one number for the world, not one a robot.
- "The break" in docs and comments; `gap` stays in code where it is today.
- Each new function's doc comment names the spec section it implements.

---

## 5. Testing & Verification Requirements

### 5.1 Unit tests (RED first; Vitest)

**`harmonySystem.test.ts`** — every row of the table holds eight names, each a letter A to G with only sharps or
flats after it; every row has four to six different notes (`pitchClass`); no two rows hold the same eight. These
run on the shipped table, so a batch that breaks one fails.

**`songTables.test.ts`** — the rows hold as the table grows: every id its own; every chord a row of the table; every
tag a real type; a progression for every type a shape plays; verse, chorus and bridge keep at least two each.

**`songForm.test.ts`**

- The deal: the same key gives the same deal whichever song is asked first; over the opener and the slots of every
  one of the 121 worlds, no two songs share a progression of a type until that type's count is used up; with two of
  a type they alternate by place; with a fixture table that tags one progression for verse and chorus, no song has
  it as both. Mutants: each song picking on its own; the opener left out of the turn.
- The break: its bars at 20, 48, 60, 71, 72, 100, 120, 160 and 200 BPM are §1.7's; a song has no gap of its own.
- The roll: over many keys the endings fall in the odds' shares; the opener is plain and undoubled; a song with a
  fade ending never doubles; a shape with one chorus never doubles; a doubled chorus is the song's last and has
  twice its first chorus's passes; a song that comes round again is the same song. Mutants: the roll keyed on the
  song's number; the first chorus doubled.
- The ending chorus: it is the song's last section in place of the outro, a chorus on the song's chorus
  progression; its passes for progressions of 4, 5 and 8 chords are §1.10's; laid, it has the groups the section
  before has out on its last bar and that section's take; a thinning one's map runs from that section's last point
  to `ENDING_THIN_TO`, flat where that point is lower; a fading one's is flat; the sections before it have the maps
  the song would have without it. `chordRowAt` goes round the chorus's rows through it, and holds its last row in
  the break.
- The pin: a pinned type plays the named progression in every song, the opener included, tagged for it or not; an
  unknown type, id or ending is ignored; a pinned ending and a pinned double apply to every song that can have
  them; `openSong` lays the first pinned thing's section, in a shape that has it; an env with no pin gives what the
  key gives, before and after a pinned read of the same key. Mutant: the memo keyed on the world alone.

**`sectionGroups.test.ts`**

- `endingGroups`, thinning: with one to four groups, at a hold of 1, 2 and 4, the group in front has the whole
  section, each group behind ends on a chord change, the last laid leaves first, and the leaves are §1.11's table;
  fading: every group has the whole section. Order, weight and `own` are kept; no group fades in. Mutants: the
  group in front leaving first; a leave off a chord change.
- `songShareOn`: [1, 1] in a verse, a plain outro, a thinning ending and the break after each; on a master fade,
  1 at the first bar's start, 0 at the last bar's end, each bar's end the next bar's start, falling all the way;
  [0, 0] through the break after it; [1, 1] on the next song's first bar.
- `partsAt` on a thinning ending: each group's fullness falls with the rating; a group that has left reads the
  nearer end of its spell.

**`sectionGroups.worlds.test.ts`** — every ending chorus in the opener and one setlist of the 121 worlds, at 25, 60,
100 and 160 BPM, and each of them again under each pinned ending: the group in front is out to the last bar; every
spell ends on a chord change; no world lays more groups than its song has; the share is 0 to 1 and never rises.

**`busLifts.test.ts`, `AudioEngine.test.ts`, `AudioEngine.floor.test.ts`** — on a master fade every voiced robot's
bus target is its regular target times the share, and falls across each bar; a robot in no laid group fades too; the
master gain is not written, and a Volume move mid-fade lands on it alone; the target is 0 through the break and the
regular level on the next song's first step; a voice built mid-fade starts at the share; a robot on its station fade
is left to it; `?floor=off` leaves the share in. Mutants: the share written to the master gain; the share on laid
robots only; the break after a fade at 1.

**`robotSystems.test.ts`** — a thinning ending: each group is recalled the lead before its own last bar and lands
`Docked` on the bar line after it, the others playing on; the group in front on the song's last; nobody is out in
the break. A master fade: every robot out is recalled the lead before the last bar and lands `Docked` on the bar
line after it. A robot out on a song's last bar and in the next song's first group is `Active` on its first bar at
60 BPM. The prove-it (the live tick against one `replayLifecycle`) through an ending of each kind and the break.

**`workLoop.integration.test.ts`** — the real tick into the real work loop and station fade through a thinning
ending at 60 and 200 BPM: each group's sound ends on its own bar line.

**`lifecycleSim.test.ts`** — the always-on rows hold on the new break and the new endings, at 60 and 120 BPM.

**`spawnSystem.songStart.test.ts`** — a pinned world starts on its pinned section with that section's groups
`Active`; with no pin, on the opener's intro as today.

**`debugParams.test.ts`** — the three kinds of part, alone and together; a part with no colon, an empty value and a
repeated type; null off the dev server whatever the query says.

**`hudLines.test.ts`** — the song line on a doubled chorus, a thinning ending, a master fade with its share, and a
pinned world; the chord line in a section and in the break.

### 5.2 Checks

`npm run build:types`, `npm run lint`, `npm run build`, `npm test` green at each checkpoint.

### 5.3 Runs (the proof; not tests)

**The song run,** `npm run sketch:songs`, over the 121 worlds at its ten tempos and at 48, 71 and 72 BPM, gains:

- **the deal:** in each setlist, the songs that share a progression, by section type; how many of each type's
  progressions a world plays;
- **the roll:** the share of songs with each ending and with a doubled chorus; the share of worlds that play no
  fade ending;
- **song lengths with them:** by shape and by ending, shortest, median and longest, and the share inside 2 to 7
  minutes, beside today's;
- **the endings in seconds:** the ending chorus's length by kind and tempo; for a thinning fade, the seconds between
  one group's leave and the next and the robots out at each stage; for a master fade, the seconds everyone is at
  work before the recall;
- **the break:** its bars and seconds by tempo; the first bars after it that are thin, and the ones that are
  empty. Under Q2's default both are 0;
- **the loop sim again:** late members and turn-backs at 20, 110 and 200 BPM, since leaves now come one after
  another.

**The busy run again** (`npm run sketch:busy`), for the rows a longer last chorus and a falling ending move: where a
song peaks, and joins partway.

**Cost.** The step's time on a master fade with twelve robots sounding, beside a step off one, in µs and as a share
of a step at 200 BPM. No bar is set: it is reported.

**In the browser,** on the dev server with `?debug`, on Kryndara (12, 68): `?pin=end:thin` and `?pin=end:fade`
watched from the chorus before to the next song's first bars; `?pin=double`; a type pin for a bridge and for a
small section; and, on each ending, a power off and on, a tempo drag, a Volume move and a mute, and a robot moved
between companies.

### 5.4 Gates (stop)

- **On paper.** Crawford answers §7.4, keeps or strikes §7.1's and strikes or keeps §7.3's numbers. His answers are
  written into this spec before the plan.
- **Checkpoint, branch one.** The pin, the deal and the sheet are built on today's twelve. He pins a progression he
  knows and hears it where he asked for it. It merges, and his batches can begin.
- **Gate A, the numbers.** On branch two, after the break, the roll, the doubled chorus and the ending chorus's
  groups are built and before the fade is wired to the bus: the song run. He reads it and keeps or moves the first
  cuts.
- **Gate B, the listen.** On branch two, wired, before its merge: the browser runs above by his ear, and on one
  phone. **It passes if a thinning fade sounds like a song thinning out and not like robots dropping out, the start
  of a master fade cannot be picked out, the sound is gone as the last robot docks, the next song starts whole after
  the break, and a doubled chorus does not outstay its welcome.** With it, by ear: the odds, the two lengths, the
  curve, and the break.
- **A batch's listen.** Every progression of a batch has passed his ear once, pinned, before the batch's PR.
- **Gate C, the catalogue.** With both branches and his batches on `main`: the three preset worlds (Kryndara 12,
  68; Vessport Null −84, 131; Halcyon Drift 143, −57) pass the twenty-minute listen with whatever they draw. If
  they hold on fewer than 28 he may stop; if 28 still sounds samey he writes more for the type that is thin.

### 5.5 Success criteria

First cuts; the gates may move any of them.

- The same world plays the same songs with the same progressions, endings and doubled choruses, whichever song is
  asked first, and each time a song comes round (tests).
- In every one of the 121 worlds no two songs of a setlist share a verse, chorus or bridge progression until that
  type's count is used up, and no song has one progression as two of the three (tests, the run).
- Every row of the chord table has eight note names and four to six different notes (tests).
- A pinned type, ending or doubled chorus is what plays, from the first bar after Power on; off the dev server the
  query changes nothing (tests).
- The break is two bars under 72 BPM and `round(5 × bpm ÷ 240)` bars from it up; no first bar after a break is
  thin or empty at any of the run's tempos (tests, the run). (Q2's default; its other answers change this line.)
- In a thinning fade every group lands home on a chord change, the group in front last, and nobody is out in the
  break (tests, the worlds sweep).
- In a master fade every bus falls from its regular level to 0 across the ending chorus and never rises, the master
  gain is not written, and every robot out docks on the bar line the share reaches 0 on (tests).
- No robot stops sounding before it is docked, in any ending (tests).
- The loop sim has no more late members or turn-backs than today (0 and 0 at 20, 110 and 200 BPM), or the
  difference is flagged (the run).
- Song lengths with the new endings and the doubled chorus are printed beside today's, and anything over 7 minutes
  is put to him at Gate A (the run).
- Gate A's tables in the plan's Results; Gate B passed, with his answers in an "As built" section; every
  progression in the table heard by him once; Gate C passed; §2's docs updated; roadmap 101 and backlog 7 archived.

---

## 6. Git & Workflow Context

- The intent and this spec are on `docs/catalogue-intent`, from `main` (a15fdb63). Uncommitted until Crawford says;
  he opens and merges the PR.
- **Two build branches** (Q1), each from `main` once these docs are on it:
  - `feature/catalogue-pin`: `pin`, `deal`, `chord-path`. Small; its checkpoint is his hearing one pinned
    progression. It merges first.
  - `feature/catalogue-endings`: `break`, `doubled-chorus`, `fade-endings`. Gates A and B are on it, before its
    merge, as Stages 1 to 3 held their listens.
- **A branch a batch,** `catalogue/batch-1` and on, from `main` after branch one is on it. He hears a batch on its
  branch through the pin, then opens its PR.
- The plan is `docs/tasks/THE_CATALOGUE.md`, from `docs/tasks/TASK_TEMPLATE.md`, written on his approval, roughly:
  the pin's parse and its hand-in; the deal; the pinned opening; the chord line; the table tests, the sheet and the
  two docs; **checkpoint**; the break; the roll; the doubled chorus; the ending chorus laid; the thinning groups;
  the run's new rows and **Gate A**; the song's share on the bus; the `?debug` tails; the browser runs and **Gate
  B**; the docs. The batches are not tasks in it: each is its own small change.
- One commit per task, in the repo's voice, ending with the session's attribution line.
- Roadmap 101 is archived after Gate C, and backlog 7 with it.

---

## 7. Assumptions and Open Questions

### 7.1 The intent's own, put to him again

The interview's restate listed four assumptions as Claude's under "strike any", and "yes" struck none. Two more
were Claude's readings. Each is built on below; strike any.

| # | The assumption | Where this spec builds on it |
|---|---|---|
| 1 | A song's ending and its doubled chorus are rolled for each song, and kept when the song comes round | §1.8; Q5 asks about dealing the endings instead |
| 2 | A setlist deals its progressions round, as it deals its shapes | §1.5 |
| 3 | Every chord in a progression lasts the same length, and none changes inside a bar | §1.4; Q3, since it limits what he can write |
| 4 | The break is fixed at 5 seconds, not drawn | §1.7 |
| 5 | The break is the same after every song, whichever ending it has (Claude's reading) | §1.7 |
| 6 | Roadmap 101 is this step alone, with backlog 7 taken in (Claude's numbering) | §6 |

### 7.2 What this spec filled in (each is Claude's, not Crawford's)

- **A1. One spec, seven modules, two build branches.** §0's map.
- **A2. A new chord is a row at the end of the table,** named in a comment. Progressions keep row numbers.
- **A3. A struck chord's row stays until the end of the stage,** then one tidy at his word removes unused rows and
  renumbers. The other way renumbers mid-stage.
- **A4. The voicing rule** (§1.3) is a draft in eight lines, and is not checked by any test.
- **A5. The deal is on the setlist's stream, by place, with the opener as place 0.**
- **A6. A song's verse, chorus and bridge take different progressions.**
- **A7. A song doubles its last chorus only; a shape with one chorus never doubles; a song has a doubled chorus or
  a fade ending, not both.**
- **A8. The opener keeps the plain outro and never doubles.**
- **A9. A pinned world opens on what is pinned,** in a shape that has it. The intent asked only that the world play
  it; without this an outro is heard after a whole song.
- **A10. The ending chorus's passes come from a target in chords,** 16 for a thinning fade and 12 for a master
  fade, at least two passes.
- **A11. The ending chorus borrows the players of the section before it,** as the outro it replaces does, so no
  robot comes out for an ending.
- **A12. The ending chorus is outside the song map.** Otherwise a thinning ending would take the top of every
  climbing song's map for itself.
- **A13. A thinning fade leaves by group, last out first home, on chord changes, evenly spaced,** and its map falls
  to 10 so the notes thin as well.
- **A14. The master fade is a share on every robot's bus,** not a move of the master gain and not a new node.
- **A15. The share stays at 0 through the break after a master fade.** A soloed robot in its station is silent for
  that break too, where after any other ending it sounds.
- **A16. A `?debug` chord line,** and the song line's three tails.
- **A17. `?floor=off` leaves the master fade in.** It is the song's, not the floor's.
- **A18. No perf gate.** The fade's cost is measured and reported.
- **A19. The song run gains 48, 71 and 72 BPM,** the break's edges.

### 7.3 The first cuts, in one table

Every number below is Claude's unless marked his. Strike or change any on paper; Gate A's run then measures them
and Gate B's listen moves them.

| What | First cut | Constant |
|---|---|---|
| The break | 5 seconds (**his**) | `GAP_SECONDS` |
| The break's floor | 2 bars (Q2; he was shown 1) | `GAP_BARS_MIN` |
| A song's ending | outro 70 %, thinning 15 %, master fade 15 % | `ENDING_ODDS` |
| A doubled chorus | 1 in 4 of the songs that can have one | `DOUBLE_CHORUS_ODDS` |
| A thinning ending's length | 16 chords, at least two passes | `ENDING_THIN_CHORDS` |
| A master fade's length | 12 chords, at least two passes | `ENDING_FADE_CHORDS` |
| Where a thinning ending's rating ends | 10 | `ENDING_THIN_TO` |
| The master fade's curve | a power of 2: 12 dB down halfway | `ENDING_FADE_CURVE` |
| The count by section type | 4, 4, 2, 4, 2, 2, 4, 2, 4 (**his**; the aim, not the finish line) | — |

**Gate A (2026-12-06): he kept every number above**, "Keep them all", with the songs over 7 minutes, the 57 % of
worlds with no master fade and the 2-bar break under 72 BPM named to him. Q2 (the 2-bar floor) and Q5 (rolled) read
as kept. The plan's Results, "Gate A decisions", has the record. **Gate B (2026-12-06): his listen moved nothing**,
"everything sounds good for now" (the plan's Results, "Gate B").

### 7.4 Questions for Crawford

Each has a default, which is what the spec above is written on.

- **Q1. One branch or two for the build?**
  - *Two:* the pin, the deal and the sheet merge first, on their own, so you can start writing and hearing
    progressions while the endings are built.
  - *One:* everything built and heard together, as Stages 2 and 3 were; your first batch waits for all of it.
  - **Default: two.** The intent's "neither waits on the other" needs the pin on `main` early.
- **Q2. The break at slow tempos (found while writing this).** A robot needs two bars to dock and come back out. A
  5-second break is one bar at every tempo under 72 BPM, so a robot that plays one song's last bar would start the
  next a bar late. Songs mostly end with everyone out, so the next song's first bar would often be thin or silent.
  - *A floor of two bars:* every song starts whole. Under 72 BPM the break is 6.8 s at 71, 8 s at 60, 10 s at 48,
    12 s at 40, 19 s at 25. From 72 up it is what you were shown (4.5 to 6.7 s).
  - *Keep one bar and accept it:* the break is what you were shown (3.4 to 6 s between 40 and 71 BPM), and under 72
    BPM a song's first bar is played by whoever was already home, sometimes by nobody.
  - *Keep one bar and send them home a bar early:* the robots the next song starts with leave the last song one
    bar sooner, so its last bar is thinner and the next song starts whole. A new rule on where a robot's run ends.
  - **Default: the floor of two bars.** It is one constant and nothing new can go wrong; the third answer keeps
    your 5 seconds at the cost of a rule.
- **Q3. What you can write.** Every chord lasts the same length, a chord written twice lasts twice as long, and no
  chord changes inside a bar. The other answer lets a chord have its own length (two chords sharing a bar, or one
  held for three), which is a change to how a section counts its chords.
  **Default: all the same length.** Say now if you already know you want a split bar.
- **Q4. The voicing rule.** §1.3's eight lines, with F and E minor 7 as worked examples. It decides how your chord
  names first sound; your ear corrects after. Strike or change any line. **Default: as drafted.**
- **Q5. The endings: rolled or dealt, and how often.**
  - *Rolled for each song* (70 % outro, 15 % thinning, 15 % master fade): most songs end plainly, and about 3 worlds
    in 10 never play a fade ending at all.
  - *Dealt across a setlist:* every world gets one thinning fade and one master fade among its 3 or 4 songs, so
    every twenty-minute listen hears both, and in a three-song setlist only one song ends plainly.
  - The opener is plain either way.
  - **Default: rolled,** as the intent has it, with the odds yours to move at Gate A.
- **Q6. The doubled chorus.** The last chorus of a song, at twice its passes, in 1 in 4 of the songs with two
  choruses; never in a song with a fade ending; never in the opener. On a four-chord chorus it adds 36 to 96
  seconds. **Default: as written.**
- **Q7. The thinning fade: by group, or robot by robot.**
  - *By group:* a company or the freelancers leave together, the group in front last. Two to four steps. No new
    rule: it is how groups already come and go.
  - *Robot by robot:* up to twelve steps, smoother to watch and to hear. It needs a new rule, since a group's robots
    would no longer leave together, and an order inside each company that sends its lead home last: the seats are
    dealt again each time a member docks, so otherwise the company's tune changes hands partway through the ending.
  - **Default: by group.**
- **Q8. Where the master fade is written.**
  - *On every robot's own level:* each robot sinks by the same share. Your Volume control and Mute are untouched and
    still work on top. Nothing is added to the audio graph, and nothing has to be put back for the next song. Its
    start is likely a little gentler than the curve, since the compressor eases as the robots fall; that is not
    measured, and Gate B hears it.
  - *On a new stage at the output:* one fade over everything after the limiter, reverb tails included, exactly on
    the curve. It adds a node to the audio graph (yours to approve) and a rule for putting the level back.
  - **Default: every robot's own level.**
- **Q9. The pin and the batches.** The pin as §1.6 has it (`?pin=chorus:lift,end:fade,double`, dev server only, the
  world opening on what is pinned). A batch as chord names in a message, a line a progression with its section
  types first; a small branch and a PR a batch; unused chord rows tidied once at the end, at your word.
  **Default: as written.**
- **Q10. CLAUDE.md.** No guardrail changes. Reference lines that would: `docs/HARMONY_SYSTEM.md` ("twelve 8-note
  rows" loses its count and gains the voicing rule); `docs/SONG_SYSTEM.md` (gains the deal, a song's ending and
  doubled chorus, the break and the pin); `docs/AUDIO_SYSTEM.md` (gains the master fade on the bus);
  `docs/ROBOT_LIFECYCLE.md` (gains the endings). **Default: the four lines,** their wording shown to you before the
  commit, on the branch that builds what each names.

## 8. As built

### 8.1 Branch one: the pin, the deal and the chord path

Built on `feature/catalogue-pin`, Tasks 1 to 10 of [the plan](../tasks/THE_CATALOGUE.md), 2026-12-05 to 2026-12-06.
It is built on §7.4's defaults: none of Q1 to Q10 is answered yet, nor §7.1's six, §7.2's choices or §7.3's numbers.
What branch one stands on is Q1 (two branches), Q3 (every chord the same length), Q4 (the voicing rule as drafted) and
Q9 (the pin and the batches as written). Nothing on it has been heard yet: Checkpoint B, his listen to a pinned
progression, comes next.

The plan's own fill-ins that belong to branch one (its Open Questions 11 to 15, 17, 18 and 24 to 26) are built as
planned. Beyond them, branch one departs from this spec as follows.

**The pin (§1.6)**
- **Song 0's shape.** §1.6 has the first shape that holds the pinned type. Built: the first of the opener and the
  three shapes, in the tables' order, that holds *every* pinned type the tables know; failing that, the first that
  holds the type the world opens on (Task 4). A pin of two types hears both in its first song wherever one shape has
  both.
- **What it opens on.** The pin's first part when that is a type the tables know; then the other pinned types, in the
  order the pin names them; then the song's first section (Task 4).
- **A pinned section's passes** are the song's own draw over the pinned progression's choices (plan, Open Question
  13), so a five-chord progression pinned into a chorus plays 2 or 3 passes where the four-chord one played 3 or 4.
  §1.6's "passes are the world's own" holds for the draw, not the count.
- **A pin is not held to "verse, chorus and bridge differ"** (§1.4): pinned to one progression, two of them play it.
- **An ending that is not one of the three is not warned yet.** `pinFaults` names an unknown section type and an
  unknown id; `end:` and `double` are parsed and carried, and read from Task 17 on branch two (plan, Open Question
  18).
- **The parse** (Task 1, Claude's choices): each side of a part trimmed, split at the first colon; the first part for
  a type or an ending wins and a later one is dropped; a part with an empty side, and a bare word other than
  `double`, are dropped; `double:x` is dropped, not read as a section type named `double`; the types are gathered in
  a `Map`, so `constructor` or `__proto__` is a key like any other, which the form then ignores as no section type.
- **"Nothing on screen, nothing saved."** A pinned world's save payload is the unpinned world's (Task 5's case in
  `sessionDiff.test.ts`, beyond the plan's file list), and Share drops the pin (`buildShareUrl` keeps the world's
  parameters only). But the address bar keeps `pin=`, as it keeps `debug` (`mirrorWorldToUrl`), and the pin read at
  boot holds for every world loaded until a reload without it. The writing sheet said so (`CATALOGUE_SHEET.md`,
  removed at roadmap 102; the [chord grammar's sheet](../reference/CHORD_GRAMMAR_SHEET.md) took its place).

**The deal (§1.5)**
- **Its order is `SECTION_TYPES`'s,** shuffled by one helper (`shuffled`) that the shapes' order now shares.
- **It moved every world's songs,** as intended, and pinned rows with them (each named old to new in Task 2's commit):
  world 4:18's opener gap in `songForm.test.ts` and `robotSystems.test.ts`; `robotSystems.test.ts`'s 0:0 fixture
  world, now 376:-446, which lays what 0:0 laid through song 2's first section but for one group behind; and
  `workLoop.integration.test.ts`'s world, (3, 7) to (3, 8). Checkpoint A's full run found four more: three cases in
  `spawnSystem.test.ts` and one in `ChargingStation.test.tsx` that spawn the default world to have a robot start
  Docked, which at 100 BPM no longer happens. They spawn at 85 BPM now, the middle of the nearest tempo window where
  it does, and prove what they did.

**The `?debug` lines (§1.14)**
- **The chord line sits under the song line,** before the busy line, so two order cases moved (Task 6). In a break it
  reads `chord held · <id> · row N · <notes>`, the last chord of the song before; with no song, measure or
  coordinates, a dash.
- **The song line with the pin's tail** can pass 52 columns, and wraps (plan, Open Question 24).

**The tests (§5.1)**
- **Task 7's table cases pass on the shipped tables,** so each was proven by a mutant 13th row. Two of the five
  mutants (a row of seven names, a name `H`) also fail older sweeps (`stepInPalette`'s every-row sweep and
  `companySeats.worlds`), so "each fails its own case" holds alone for three. A valid 13th row fails nothing.

**The docs (§2)**
- **`ROBOT_LIFECYCLE.md`** gained the pin on the step's env and on the start's options (Task 9), beyond Task 9's file
  list, so that those two lines match the code. Its CLAUDE.md line stays with branch two (Q10).
- **CLAUDE.md**: the `docs/HARMONY_SYSTEM.md` and `docs/SONG_SYSTEM.md` reference lines, in the words Crawford
  approved before the commit (Task 10). No guardrail is touched.

### 8.2 Branch two: the break, the endings and the doubled chorus

Built on `feature/catalogue-endings`, cut from branch one at 43aa45c6, Tasks 11 to 33 of
[the plan](../tasks/THE_CATALOGUE.md), 2026-12-06. Like branch one it is built on §7.4's defaults: Q2 (a floor of two
bars), Q5 (rolled), Q6 (as written), Q7 (by group) and Q8 (every robot's bus). Nothing in the docking machine, the
recall lead or the station fade changed: Task 18's cases drove both endings through the real tick and found no reason
to.

**His answers at the gates**
- **Gate A** (2026-12-06): "Keep them all". Every number in §7.3 stands, Q2's floor and Q5's roll with them, and so do
  the songs over 7 minutes (130 of 540 at 40, 80 and 160 BPM; about 47 before). The plan's Results, "Gate A
  decisions".
- **Gate B** (2026-12-06): "everything sounds good for now". Nothing moved. He did not name which of the seven links
  he opened, or whether he listened on a phone. The plan's Results, "Gate B".
- **Checkpoint C** (Phase 3's look and review) was never recorded at the time. Recorded 2026-12-07 with his sign-off
  of every open gate (the plan's Results, "Checkpoint C").
- **Checkpoint B** (branch one's listen to a pinned progression): signed off 2026-12-07 (the plan's Results,
  "Checkpoint B").
- **Gate C** closed 2026-12-07 on today's twelve progressions, no batch written: he decided to finish 101 as it
  stands and revamp the chord-progression logic in a new stage, which takes the batches, the 28 aim and Task 34
  (the plan's Results, "Gate C").

**Where branch two departs from this spec**
- **A shape with no chorus ends on its outro** (Task 12), so the form never throws for one. No shape lacks one.
- **Song 0's shape is chosen from the pinned types alone** (Task 17), so a pin of only `end:` or `double` plays the
  opener. §1.6 does not say.
- **The pin's ending and double go over the roll, rules and all** (Task 17; the plan's Open Questions 15 and 16):
  `end:` is every song's, the opener's included; `double` doubles the last of a song's own choruses wherever it has
  two, the opener included; together they give a song both, which §1.8's roll never does. `end` opens the world on
  the section before the last, `double` on the doubled chorus.
- **A thinning ending's fullness does not fall at every bar** (Task 15). Across a leave the groups left share the
  rating among fewer and step up. What holds instead, and is tested: no group's fullness rises while the same groups
  are out, the group in front ends alone on the map's end (10), and a group that has left reads its spell's last
  bar, behind, with no fade.
- **The flat thinning map is held on bands no theme has** (Task 15): no world on the grid, or 400 keys beyond it,
  has a thinning ending after a section that ends under 10 under Classic.
- **The busy run counts its endings and does not print them** (Task 22); the catalogue's report prints them by kind.
- **The catalogue's run** (Tasks 20 and 21): the early count reads the table's tags, and a song with a doubled chorus
  is a kind of its own in the lengths, so its length shows apart from the plain outro's.
- **The `?debug` tails, where a type is pinned too** (Task 28): the rolled tails, each with its pin mark, then the
  pinned type's mark last. Claude's reading of "after the tail it caused".
- **One equivalent mutant is recorded** (Task 27): the share loop's own station-fade filter, since `writeBusLifts`
  skips such a robot whatever it is handed.

**Found and left**
- **On a thinning fade a robot on its way home is heard in the break.** The share is 1 there: after a tempo drag to
  160 BPM the last group's four notes on the break's first bar sounded at full level. Whether it happens without a
  drag was not counted. After a master fade the same robot plays at a share of 0.
- **After a drag up to 160 BPM fewer notes a bar sounded** (51 to 60 against 68 or 69). Not looked into.
- **Backlog [98](../todo/backlog.md#98-songs-a-tempo-drag-up-can-empty-an-outro-for-two-bars)** was not seen on
  either ending. It stays open, and the ending chorus borrows as the outro did, so it can reach one.
- **§7.4's ten, §7.1's six and §7.2's A1 to A19** were never gone through one by one. Both branches stand on them as
  written, and the gates kept the numbers.

**The plan's Open Questions, as built.** 1 to 10 are §7.4's.
- **1** (two branches), **6** (the doubled chorus as written), **7** (by group), **8** (every robot's bus): built.
- **2** (a floor of two bars) and **5** (rolled): built, and kept at Gate A.
- **3** (every chord the same length), **4** (the voicing rule) and **9** (the pin and the batches): built on branch
  one (§8.1); no batch has begun.
- **10** (CLAUDE.md): five reference lines in all, in the words he approved before each commit. On branch one,
  `docs/HARMONY_SYSTEM.md` and `docs/SONG_SYSTEM.md` (Task 10). On branch two, `docs/SONG_SYSTEM.md` again,
  `docs/AUDIO_SYSTEM.md` and `docs/ROBOT_LIFECYCLE.md` (Task 33).
- **11 to 18, 25 and 26:** branch one's, as §8.1 has them.
- **19** (the roll over three tasks), **20** (`gapBars` and `endingPasses` exported), **21** (the share's rise a
  point, taken under `?floor=off`, read at the step's end), **22** (the tallies in `catalogueRun.ts`), **23** (the
  busy run leaves an ending out), **24** (the tails wrap) and **27** (the cost by a browser probe): built as planned.
- **28** (the tidy and the archive, Tasks 34 and 35): left, after Gate C.

**The docs** (Tasks 31 to 33): `SONG_SYSTEM.md`, `PROCEDURAL_GENERATION.md`, the writing sheet,
`ROBOT_LIFECYCLE.md` and `AUDIO_SYSTEM.md` say what branch two built. No guardrail is touched.
