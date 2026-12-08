# The Catalogue: the writing sheet

What to have in front of you when writing chord progressions for the music box (roadmap 101, once Stage 4 of
[plan.md](../todo/plan.md)). It is kept true as the tables change: every batch updates it on its own branch.

> **Superseded by [the chord grammar's sheet](CHORD_GRAMMAR_SHEET.md) (roadmap 102, 2026-12-07).** The walk slice
> removed `PROGRESSIONS`, the deal and `chordRowAt`; a section's chords are walked from the roles table in keys of
> their own, and the pin takes `<type>:<key>:<roles>`. Nothing below is true to the code now: it is kept, unedited,
> until Crawford says whether it goes (the chord grammar plan's Q14).

**No batch is written yet (2026-12-07).** Roadmap 101 shipped and is archived with the table at its twelve rows and
twelve progressions, and the batches wait on the chord-progression revamp (plan.md Stage 5), which settles how a
progression is built and the shape of the table's data before anything is written as row numbers. The tables and
the pin links below are true to the code as it stands.

- The record of what was decided: [the intent](../intent/the-catalogue.md). The design:
  [the spec](../specs/THE_CATALOGUE.md), §1.3 to §1.6 and §1.15.
- The code: the chord table is `HARMONY_PALETTES` in
  [src/engine/harmonySystem.ts](../../src/engine/harmonySystem.ts); the progressions are `PROGRESSIONS` in
  [src/data/songTables.ts](../../src/data/songTables.ts).

## The chord table

Each chord is one row of eight note names. A progression names rows by number, so a row's number never changes while
the catalogue is being written: a new chord is a new row at the end, and a struck chord's row stays until the tidy at
the end of the stage.

| Row | Chord | The eight notes |
|---|---|---|
| 0 | C (major 9), home | C G E D B C E G |
| 1 | C sus (an F chord over C) | C G F D A C F F |
| 2 | D minor 7 | D A F D A C F D |
| 3 | G7 over F | F G B D G D G G |
| 4 | G (add 9) | G D B A B D A G |
| 5 | A minor 11 | A D C G E C A E |
| 6 | B♭ (6/9) | Bb D C G F C Bb F |
| 7 | B♭ sus (an E♭ chord over B♭) | Bb Eb C G F D Bb Eb |
| 8 | A♭ (major 7, sharp 11) | Ab Eb C G Ab D Ab Eb |
| 9 | D♭ (major 7) | Db F C Ab Bb Db Ab F |
| 10 | B9 | B F# D# C# A B D# F# |
| 11 | E7, altered | E C G# D Bb E G# B |

Not in the table yet: a chord built on F (row 1 is the nearest, an F chord over a C bass) and E minor. Any chord name
not listed here becomes a new row, voiced by the rule below.

## The progressions, by section type

Twelve progressions today. One progression can be tagged for more than one section type (`pre-chorus` is), so it
fills a place in each.

| Id | Chords (rows) | Section types |
|---|---|---|
| `home-walk` | C · C sus · D minor 7 · G (0, 1, 2, 4) | verse |
| `long-climb` | C · D minor 7 · G7 over F · G · A minor 11 (0, 2, 3, 4, 5) | verse |
| `lift` | C · G · A minor 11 · C sus (0, 4, 5, 1) | chorus |
| `flat-side` | C · B♭ · A♭ · G (0, 6, 8, 4) | chorus |
| `far-side` | B♭ · B♭ sus · A♭ · D♭ (6, 7, 8, 9) | bridge |
| `turn-home` | A♭ · D♭ · B9 · E7 (8, 9, 10, 11) | bridge |
| `open` | C · C sus · G (0, 1, 4) | intro |
| `close` | D minor 7 · G · C sus · C (2, 4, 1, 0) | outro |
| `pre-verse` | G7 over F · G (3, 4) | verse intro |
| `pre-chorus` | D minor 7 · G7 over F (2, 3) | verse outro, chorus intro |
| `turnaround` | B9 · E7 (10, 11) | chorus intro |
| `settle` | C sus · C (1, 0) | chorus outro |

Against your count (about 28, counted by section type):

| Section type | Today | Your count | Open |
|---|---|---|---|
| Intro | 1 | 4 | 3 |
| Outro | 1 | 4 | 3 |
| Verse intro | 1 | 2 | 1 |
| Verse | 2 | 4 | 2 |
| Verse outro | 1 | 2 | 1 |
| Chorus intro | 2 | 2 | 0 |
| Chorus | 2 | 4 | 2 |
| Chorus outro | 1 | 2 | 1 |
| Bridge | 2 | 4 | 2 |
| **All** | **13 places (12 progressions)** | **28** | **15** |

Today's twelve count toward the 28, and any of them is yours to strike or rewrite once you have heard it. 28 is the
aim, not the finish line: the stage is done on the listen.

## What you can write

- **A list of chord names, in playing order, tagged with the section types it can go in.**
- **Every chord lasts the same length:** the hold, 1, 2 or 4 bars by the tempo. A chord written twice in a row lasts
  twice as long. No chord changes inside a bar.
- **A song's verse, chorus and bridge always take three different progressions,** so a progression tagged for two of
  them is never given to both in one song.
- **Ids are mine** (plain names such as `home-walk`), unless you name one.

How long one chord lasts:

| Tempo | The hold | One chord |
|---|---|---|
| 40 BPM | 1 bar | 6 s |
| 60 BPM | 1 bar | 4 s |
| 79 BPM | 1 bar | 3 s |
| 80 BPM | 2 bars | 6 s |
| 120 BPM | 2 bars | 4 s |
| 159 BPM | 2 bars | 3 s |
| 160 BPM | 4 bars | 6 s |
| 200 BPM | 4 bars | 4.8 s |

So from 40 BPM up one chord lasts 3 to 6 seconds. A section's length is its chords × the hold × its passes, so by
section type (advice, not a limit in the code):

| Section type | Passes | A good length | Which runs |
|---|---|---|---|
| The four small sections (verse intro, verse outro, chorus intro, chorus outro) | 1 | 2 chords, 4 at most | 6 to 12 s (12 to 24 s at 4) |
| Intro | 2 | 3 or 4 chords | 18 to 48 s |
| Outro | 1 | 4 chords | 12 to 24 s |
| Verse, chorus | 3 or 4 on four chords or fewer; 2 or 3 on five or more | 4 to 8 chords | 36 to 96 s on four; up to 144 s on eight |
| Bridge | 2 | 4 chords | 24 to 48 s |

Where each type plays, in the four song shapes:

| Shape | Sections |
|---|---|
| The opener (song 0, once) | intro · chorus · verse · chorus · outro |
| `two-verses` | intro · verse · verse outro · chorus · verse · verse outro · chorus · outro |
| `bridge` | intro · verse · chorus intro · chorus · bridge · chorus intro · chorus · outro |
| `back-to-verse` | verse intro · verse · chorus · chorus outro · verse intro · verse · outro |

## How a chord becomes eight notes (the voicing rule)

A draft, mine (spec §1.3, Q4): where a voicing starts. Your ear corrects it.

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
   ninth, in the fourth place (as row 4, G add 9, does). I say so when I voice one, and you strike the colour if you
   hear it as wrong.
7. **No note the chord's name does not hold,** but rule 6's.
8. **Flats for flat chords and sharps for sharp ones,** as the table spells them now.

Two worked:

| Chord | 0 | 1 | 2 | 3 | 4 | 5 | 6 | 7 | Why |
|---|---|---|---|---|---|---|---|---|---|
| F | F | C | A | G | A | F | A | C | a plain triad: rule 6's ninth (G) in the fourth place, the third repeated in the fifth |
| E minor 7 | E | B | G | D | G | E | G | B | one colour (D, the seventh), the third repeated in the fifth place |

Why this pattern: a robot's melody stores places 0 to 7, not notes, and the first three places carry most of a tune,
so it leans on the bass, the fifth and the third of whatever chord is playing. Four to six different notes keep a
company's harmony (which walks the chord's different notes) from stretching.

What the tests hold of every row, however many there are: eight names, each a letter A to G with only sharps or only
flats after it; four to six different notes; no two rows alike.

## How to send a batch

Chord names in a message, one progression a line, its section types first:

```
verse: C | Am | F | G
chorus, bridge: F | F | G | C
```

Then, on a small branch of its own (`catalogue/batch-N`):

1. I match each name to a row of the table above. Any other name is a new row at the end, voiced by the rule, and I
   show you its eight notes.
2. The rows and the progressions go into the two tables, with this sheet and the tables in
   [SONG_SYSTEM.md](../SONG_SYSTEM.md) and [HARMONY_SYSTEM.md](../HARMONY_SYSTEM.md). Adding a progression changes
   every world's songs: that is intended.
3. You pin each one in the app and listen. What you correct (a voicing, a chord, a tag, a strike) is changed on that
   branch.
4. You open the PR. One batch, one PR.

## How to pin one

On the dev server (`npm run dev`) only: a production build never reads it. Add `pin=` to the world's link, reload, and
the world opens on what you pinned:

| World | Link |
|---|---|
| Kryndara | http://localhost:5173/trace-atlas/?seed=kr1nd4ra&x=12&y=68&debug&pin=chorus:lift |
| Vessport Null | http://localhost:5173/trace-atlas/?seed=qb9mezm3&x=-84&y=131&debug&pin=bridge:far-side |
| Halcyon Drift | http://localhost:5173/trace-atlas/?seed=h4lcy0n&x=143&y=-57&debug&pin=verseOutro:pre-chorus |

- **`<section type>:<progression id>`** plays that progression in every section of that type, in every song, the
  opener included. Any progression in any type, tagged for it or not: that is how to hear whether a verse would work
  as a bridge before it is tagged. The section types are written `intro`, `verseIntro`, `verse`, `verseOutro`,
  `chorusIntro`, `chorus`, `chorusOutro`, `bridge` and `outro`, capitals as shown.
- **Several parts,** separated by commas: `pin=verse:home-walk,chorus:flat-side`. The world opens on the first one.
- **The world opens on the first section of the pinned type.** The opener has no bridge and none of the small
  sections, so a world pinned on one plays a first song in a shape that has it. Reload to hear it again. (An ending
  or a double opens as below.)
- **`?debug` shows what is playing:** the song line ends `· pin <type>:<id>` on a pinned section, and the chord line
  under it names the chord, its place in the progression, its row and its eight notes, as
  `chord 2/4 · lift · row 4 · G D B A B D A G`.
- **A part the tables do not know is ignored** (an ending other than `outro`, `thin` and `fade` too), with a warning
  in the browser's console.
- **It is read once, when the page loads,** and holds for every world you load until you take it off the address bar
  and reload. The address bar keeps it, as it keeps `debug`.
- **Nothing of it is saved,** and a Share link never carries it (Share drops every part of the address but the
  world's).
- **`end:thin` or `end:fade` hears an ending.** Every song ends that way, the opener included, and the world opens on
  the section before the ending, so the ending is heard coming in. `end:outro` gives every song its plain outro.
  `?debug`'s song line ends `· end thin · pin end:thin`, or `· end fade NN · pin end:fade` with NN the level left in
  percent (of every robot's bus gain), bar by bar.
- **`double` hears a doubled chorus.** The last chorus of every song with two choruses plays twice its passes, the
  opener included, and the world opens on it. The song line ends `· x2 · pin double`.
- **They go with a progression,** as in `pin=chorus:lift,end:fade` (the world opens on the first part, so put the one
  you want to hear first). `end:` and `double` together give a song both, which a world never rolls on its own.

| World | Thinning fade | Master fade | Doubled chorus |
|---|---|---|---|
| Kryndara | http://localhost:5173/trace-atlas/?seed=kr1nd4ra&x=12&y=68&debug&pin=end:thin | http://localhost:5173/trace-atlas/?seed=kr1nd4ra&x=12&y=68&debug&pin=end:fade | http://localhost:5173/trace-atlas/?seed=kr1nd4ra&x=12&y=68&debug&pin=double |
