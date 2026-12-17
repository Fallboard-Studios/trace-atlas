# The Tune: the sheet

What to have in front of you when reading the tune sweep and striking what it shows (roadmap 103, Stage 6 of
[plan.md](../todo/plan.md), its five slices, `tune`, `cast`, `room`, `harmony` and `counter`). It is kept true as the tables change: every strike
updates it on the branch that makes it (the plan's Task 27).

- The record of what was decided: the intent, `docs/intent/the-singer.md` (on `docs/singer-intent` until it merges).
  The design: [the spec](../specs/THE_SINGER.md), §1.3 to §1.8 (the tune), §1.13 (the switch) and §1.14 (the sweep).
  The plan and its Results, where the build moved from the spec: [docs/tasks/THE_SINGER.md](../tasks/THE_SINGER.md),
  its Results' "Phase 1, as built" to "Phase 4, as built", and [Gate T](../tasks/THE_SINGER.md#gate-t).
- The code: the cells and the forms are `TUNE_CELLS` and `TUNE_FORMS` in
  [src/data/tuneTables.ts](../../src/data/tuneTables.ts); the numbers are the tune block of
  [src/constants/index.ts](../../src/constants/index.ts); an idea and a tune are in
  [src/engine/tuneMaker.ts](../../src/engine/tuneMaker.ts) (`writeIdea`, `writeTune`), its reading on a section's
  chords and in bars in [src/engine/tuneBars.ts](../../src/engine/tuneBars.ts) (`ideaOnChords`, `tuneBar`); a song's
  tunes, what a section sings, who sings it and its sung bars are in
  [src/engine/songSingers.ts](../../src/engine/songSingers.ts) (`songTunes`, `sectionTune`, `tuneBarOn`, `castingOf`,
  `laySingers`, `sungBarsOn`; a fuller pass and the added parts: `isFullerPass`, `singerPartOn`, `counterBarOn`); the
  counter-melody's rules are `counterOf` in `tuneMaker.ts` and its bars `counterBar` in `tuneBars.ts`; the switch's number, the
  casting's and the added part's are read by `pinnedSinger`, `pinnedCast` and `pinnedJoin` in
  [src/engine/songPin.ts](../../src/engine/songPin.ts);
  the sweep is [src/systems/tuneSweep.ts](../../src/systems/tuneSweep.ts) (the rows and the checks), with its tallies
  and report in [src/systems/tuneSweepReport.ts](../../src/systems/tuneSweepReport.ts), run by
  [scripts/sketch/tunes.harness.ts](../../scripts/sketch/tunes.harness.ts).

**Who sings.** A tune is written for every verse, chorus and bridge, and each song draws a casting that says who sings
it: the world's first three freelancers, as one voice, two or three ([MELODY_SYSTEM.md](../MELODY_SYSTEM.md#who-sings-the-tune)).
A sung tune follows the group in front, calmer when it is thin and busier when it is full. **The band makes room for it**
([MELODY_SYSTEM.md](../MELODY_SYSTEM.md#room-on-a-sung-bar)): on a sung bar the group in front plays at 25 at the most,
the tune's singer is lifted 3 dB over the loudest other robot out, every other robot sits 3 dB under it, and on a phone
the singers are admitted before the group in front ([AUDIO_SYSTEM.md](../AUDIO_SYSTEM.md#note-resolution-pipeline)).
[Reading the sings and busy lines](#reading-the-sings-and-busy-lines) says how to hear it against the sweep.
**On a fuller pass of a chorus** (its first bar rates 67 or over) **the main singer joins the chorus singer on a
harmony**, in a song cast two or three that drew one: the tune's bar moved along the chord's chord tones by the second
chair's rule ([MELODY_SYSTEM.md](../MELODY_SYSTEM.md#a-fuller-pass-and-the-harmony)). In a song that drew a
**counter-melody** the main singer sings that instead: a line worked out from the tune, half a chord at a time, under it
and moving against it ([the rules](#the-counter-melody)).

## The words

- **A slot** is a sixteenth of a chord, whatever the tempo: a chord is sixteen slots (`TUNE_SLOTS_PER_CHORD`). A slot
  is `hold` sixteenths long: one under 80 BPM, two from 80, four from 160 (`holdFor`). So a tune laid at 79 BPM and
  the same tune laid at 80 sing the same notes at the same speed in seconds, over twice the bars.
- **A cell** is one chord's rhythm in slots: its note lengths, in order, each 2, 4, 6 or 8 slots, adding up to
  sixteen. One note starts on slot 8, so none crosses the chord's middle.
- **An idea** is one line over a section type's written progression, a chord at a time, in one cell. A tune has two:
  **A**, and **B**, which lifts and holds the high point.
- **A phrase.** An idea's last chord is its landing; the chords before it are its body, in two phrases: the first
  half (rounded up), then the rest. On four chords that is two, then one and the landing; on five, two and two; on
  six, three and two.
- **The half close** is the first phrase's last chord going quiet for its last four slots: a short breath inside the
  idea.
- **A landing** is one note on the last chord's first slot, half a chord long. Every idea has two:
  - **home**, the one most at rest in the key: the key's tonic, else its third, else its fifth, found in the last
    chord's root, third and fifth; where none is there, the chord's root;
  - **in the air**, the chord's first colour or its fifth, whichever is nearer the note before, never the home note.
- **The breath** is the half chord of rest after a landing: every idea ends on it.
- **A family** is a way of laying a tune's ideas over a section's passes, with a form for two, three and four.
- **A form** is a family's letters for a pass count, a letter a pass: `a` and `A` sing idea A, `b` and `B` idea B; a
  capital lands home, a small letter in the air. A form's last letter always comes home.
- **A between note** is a mark on paper between two notes a third or more apart: no tone is written for it. It is
  found when the tune is read on a section's chords: a slot of the chord whose note lies strictly between its
  neighbours (the second colour or a passing tone), else it is not sung and the note before sounds on.
- **A rung** is a step along a chord's four core tones (its root, fifth, third or fourth, and first colour; the first
  four of `chordTones`) laid octave on octave by pitch: one to five semitones. On a major chord the four are do, re,
  mi and so. A move is counted in rungs.
- **The window** is how far an idea may wander from its first note: 7 semitones under it, 12 over (`TUNE_WINDOW`).
- **The tune's window** is how far the whole tune may spread: from 7 semitones under A's first note, two octaves up
  (`TUNE_SPAN_MAX`, 24). B's window is cut to it, so a tune spans two octaves at most (yours, at Gate T).

## The cells

As `TUNE_CELLS` holds them (2026-12-12). Each is a row of lengths in slots; **Starts** is the slot each note starts
on. Idea A draws one, idea B another, and a song's verse, chorus and bridge each draw a different one for A.

| Cell | Lengths in slots | Starts | At a hold of 1 it reads |
|---|---|---|---|
| `walk` | 4 4 4 4 | 0 4 8 12 | four quarters |
| `long-short-short` | 8 4 4 | 0 8 12 | a half, two quarters |
| `short-short-long` | 4 4 8 | 0 4 8 | two quarters, a half |
| `dotted` | 6 2 4 4 | 0 6 8 12 | a dotted quarter, an eighth, two quarters |
| `dotted-long` | 6 2 8 | 0 6 8 | a dotted quarter, an eighth, a half |
| `run-up` | 2 2 4 8 | 0 2 4 8 | two eighths, a quarter, a half |
| `turn` | 4 2 2 8 | 0 4 6 8 | a quarter, two eighths, a half |
| `skip` | 2 2 4 2 2 4 | 0 2 4 8 10 12 | two eighths and a quarter, twice |
| `push` | 4 2 2 4 4 | 0 4 6 8 12 | a quarter, two eighths, two quarters |
| `lilt` | 6 2 6 2 | 0 6 8 14 | a dotted quarter and an eighth, twice |

At a hold of 2 each reads twice as long over two bars. At a hold of 4 a note that would cross a bar line is cut there
and struck again on the next bar's first step: two notes, nothing held over.

## The families and their forms

As `TUNE_FORMS` holds them. A family is drawn evenly over the four, once a section type a song; the section keeps
the passes the song form gives it, and sings the family's form with that many letters.

| Family | Two passes | Three | Four | What it is |
|---|---|---|---|---|
| `sentence` | `aB` | `aaB` | `aabB` | the idea, the idea again, then the climb to the high point and the landing |
| `answer` | `aA` | `aaA` | `aAaA` | question and answer: the first ends in the air, the next comes home |
| `middle` | `aA` | `abA` | `aAbA` | AABA: the tune, a middle that lifts, the tune again |
| `halves` | `aB` | `aAB` | `aAbB` | AABB: the tune asked and answered, then the second idea the same way |

A family's three forms end on the same letter.

**Which tune a section sings** (`sectionTune`; the spec's §1.8):

| The section | What it sings |
|---|---|
| A verse, a chorus, a bridge | Its type's tune, in the family's form for its passes |
| A doubled chorus | The form for half its passes, twice (`aB` doubled is `aBaB`) |
| The ending chorus | The chorus's tune, in the family's form for its own passes |
| An intro that plays the chorus's chords | The chorus's idea A, in the `answer` family's form for its passes (`aA` at two): the high point is kept for the chorus |
| An outro that plays the section before | The last letter of the form the section before it sings, once, its landing worked out again on the outro's own last chord |
| An intro or an outro on a walk of its own, a connector | Nothing |

One pass sings the form's last letter; five or more (only a pinned progression makes one) sing the form for four and
start it again. A tune is written from its type's first section's written progression (its key and roles), never from
a section's built chords, so every section of the type sings the same tune; it is worked out, never stored.

## The numbers

The tune block of `constants/index.ts`, first cuts each (the spec's §7.3):

| Constant | Value | What it does |
|---|---|---|
| `TUNE_SLOTS_PER_CHORD` | 16 | Slots a chord |
| `TUNE_START_ODDS` | third (or fourth) 0.5, fifth 0.35, root 0.15 | An idea's first note on its first chord (rule 1) |
| `TUNE_MOVE_ODDS.figure` | one down 0.3, the same 0.2, one up 0.3, two down 0.1, two up 0.1 | A move in the figure, in rungs (rule 2) |
| `TUNE_MOVE_ODDS.climb` | one down 0.15, the same 0.15, one up 0.5, two down 0.05, two up 0.15 | A move in the climb: it leans up (rule 5) |
| `TUNE_WINDOW` | under 7, over 12 | Semitones an idea may sit under or over its first note (rule 6) |
| `TUNE_SPAN_MAX` | 24 | The tune's window: semitones from 7 under A's first note to its top; B's window is cut to it (yours) |
| `TUNE_HALF_CLOSE_SLOTS` | 4 | The quiet end of the first phrase's last chord (rule 4) |
| `TUNE_LANDING_SLOTS` | 8 | A landing's length; the other half of the chord is the breath (rule 8) |
| `TUNE_BETWEEN_ODDS` | 0.6 | A place that may hold a between note marks one this often (rule 7) |
| `TUNE_BETWEEN_GAP_MIN` | 3 | The semitones two neighbours must be apart for a between note |
| `TUNE_BETWEEN_FROM_SLOTS` | 4 | The length the first of the two must have; the between note takes its last two slots |
| `TUNE_B_LIFT_RUNGS` | 2 | B's first note, this many rungs over A's |
| `TUNE_SPAN_MIN` | 5 | An idea whose body and home landing span fewer semitones is flat (rule 9) |
| `TUNE_OCTAVES` | 3 to 6 | The octaves a singer sings its tune in, whatever its own range (yours) |
| `TUNE_REDRAWS_MAX` | 20 | A flat idea is drawn again up to this many times, then kept and marked `flat` |
| `SINGERS_MAX` | 3 | The singers a song casts: the first three freelancers (the guardrail and the casting read it) |
| `SINGER_CASTING_ODDS` | one 0.25, two 0.4, three 0.35 | A song's draw of who sings |
| `SINGER_JOIN_ODDS` | none 0.35, harmony 0.4, counter 0.25 | A song's draw of the part its fuller choruses add |
| `FULLER_FROM_RATING` | 67 | The rating a chorus pass's first bar must reach to be a fuller pass, the pass a harmony or a counter-melody joins (`isFullerPass`; the bracket in which a fourth group may be out) |
| `TUNE_COUNTER_UNDER_MIN` | 3 | Semitones a counter-melody's note stays under the tune's sounding note (a third; rules 3 and 4 of the counter-melody) |

**The room's numbers** (roadmap 103, the `room` slice; the listen judges them, Gate S, room). Not in the tune block:
each is a constant where it is used.

| Constant | Value | Where | What it does |
|---|---|---|---|
| `FULLNESS_AS_WRITTEN` | 25 | `constants/index.ts` | The most the group in front plays at on a sung bar: the smaller of its own fullness and this, never raised. It is also the number that plays any melody as written, so it is his for the whole song, not for the room alone |
| `SUNG_FROM_STEP` | 9 | `songSingers.ts`, not exported | The sixteenth a bar's note must still be sounding on for the bar to be sung: the second half of the bar |
| `SINGER_MARGIN_DB` | 3 | `audioEngine/headroom.ts` | How far over the loudest other robot out the tune's singer is lifted (`singerLiftDb`) |
| `LOUDNESS_LIFT_MAX_DB` | 12 | `audioEngine/headroom.ts` | The cap of every lift: the floor's, the lead's and the singer's, so a move of it moves all three |
| `SINGER_ROOM_DIP_DB` | −3 | `audioEngine/headroom.ts` | How far every robot but the tune's singer sits under it while it sings with one robot of the band out (`singerRoomOf`); stays under `?floor=off` |
| `SINGER_ROOM_DIP_STEP_DB` | 1 | `audioEngine/headroom.ts` | How much further each robot of the band out beyond the first takes that dip down (`singerRoomDipDb`): −3, −4, −5 dB for one, two, three out; the band is the robots out but for the singer and the added part (his, 2026-12-17) |

## How an idea is written

The nine rules, in the order an idea is written (`ideaBody`, `landingsOf`, `writeIdea`), each on its own stream, so
the same world and song always write the same tune:

1. **The first note** is the first chord's third (or fourth), fifth or root, on `TUNE_START_ODDS`.
2. **The figure.** The first chord plays the cell, each note after the first a move from the note before on
   `TUNE_MOVE_ODDS.figure`. After a move of two rungs the next is one back, with no draw; a move that would sound a
   rung a third time running goes one rung up. Across a chord change a move counts from the new chord's core tone
   nearest the note before.
3. **The figure again.** Every other chord of the first phrase starts on its own core tone nearest the idea's first
   note (a tie to the lower) and makes the figure's moves again, with no draw: one small shape heard over changing
   chords, which is what makes an idea recognisable.
4. **The half close.** The first phrase's last chord is quiet for its last four slots: a note that would start there
   is dropped, one that would run into them is cut short.
5. **The climb.** The second phrase's chords play the cell, every note a move on `TUNE_MOVE_ODDS.climb`. The idea's
   highest note, its landings counted, is its **peak**.
6. **The window.** A move that would leave the window goes the other way. B's window is cut to the tune's.
7. **The between notes.** Where two neighbours in one chord are 3 semitones or more apart and the first is 4 slots or
   longer, one draw: under 0.6 the first gives its last two slots to a between note.
8. **The landing.** Home and in the air, each 8 slots on the last chord's first slot, in the octave nearest the note
   before that keeps inside the window. The form says which is sung.
9. **A flat idea is drawn again**, up to 20 times, then kept and marked: one whose body and home landing span under 5
   semitones.

**How B differs from A.** B takes another cell. Its first note is two rungs over A's. Every chord of its body after
the figure climbs (no figure again; the half close kept). Its window, landings included, is cut to the tune's, so no
note of the tune sits more than two octaves over its lowest height. **B holds the tune's high point:** where B's peak is not over
A's, B's highest body note (the first, on a tie) moves up to the first rung over A's peak. That move is what fails the
sweep's checks today (below).

**How a tune is read on a section's chords** (`ideaOnChords`; the spec's §1.6). A core note becomes the first slot of
its chord that holds it: every voicing holds all four core tones, so a tune's bones are the same in every section of
its type. A between note becomes a slot whose note lies strictly between its neighbours, the nearest the middle; with
none, it is not sung. So a richer chord gives the tune more passing notes, and a plain one (an intro at one colour)
fewer. **In bars:** slot `s` falls in the chord's bar `floor(s × hold ÷ 16)` on step `(s × hold) mod 16 + 1`.
**In a singer's octave:** a singer sings in octaves 3 to 6 (`TUNE_OCTAVES`, yours at Gate T), whatever its own Octave
Min and Max. The shift is the one that puts the window inside them with the first note nearest octave 4; a tune of two
octaves always fits, so A's first note sounds in octave 4 and no note is folded. (`tuneBar` still takes any range:
where the window does not fit, the shift that leaves the fewest notes outside, and a note still outside sounds an
octave in.)

## The counter-melody

The added part of a song that drew `counter` (the spec's §1.18; `counterOf` in `tuneMaker.ts`). The main singer sings
it on a fuller pass of a chorus another singer sings, in the harmony's place. It is worked out from the tune a half
chord (eight slots) at a time, takes no draw and is not developed, so a pass of an idea gives the same line every time.
Five rules, in order:

| # | The rule | What it does |
|---|---|---|
| 1 | It moves where the tune holds | In a half chord where the tune starts one note or none (a long note, the landing, the breath): two notes of 4 slots |
| 2 | It holds where the tune moves | In a half chord where the tune starts two notes or more: one note of 8 slots. A between note counts as a note the tune starts |
| 3 | Its notes are core tones under the tune | The first is the nearest core tone `TUNE_COUNTER_UNDER_MIN` (3) semitones or more under the lowest note the tune sounds while it plays: the note sounding as it starts (in a rest, the last it started), every note it starts before it ends, and a between note sounding in that span (a semitone over the lower of its neighbours) |
| 4 | It moves against the tune | A rung down where the tune went up since its last note, a rung up where it went down, the same rung where it stayed; then, where that is within a third of the tune or over it, the nearest core tone a third or more under. The move first, the bound second, so it never crosses over the tune, at its start or while it holds |
| 5 | In the breath it walks down | After the landing's last slot both notes are a rung down from the one before, whatever the tune does |

Every half of every chord is filled, the landing's and the breath's too. It is read on a section's chords and cut into
bars as the tune is, so a note of 8 slots at a hold of 4 is cut at the bar line and struck again. **Its octave** is the
tune's as its singer sings it (octaves 3 to 6): only a note over the singer's top folds it, the whole pass the fewest
octaves down that bring it in. **Out of the bass:** a note that would sit under octave 3
jumps up an octave (the same core tone) where it still sits a third under the tune, and is left out, a rest, where it
cannot (0.4 % of the notes over 3,600 probed passes). The sweep
tallies the fuller passes that carry a counter-melody beside the harmony's, but does not print or check its bars (it
reads the song's tunes); the tests hold the rules, and the sings line shows where it is sung.

## Reading the sweep

`npm run sketch:tunes` writes `scripts/sketch/out/tune-sweep.md` (the folder is ignored by git) and prints the
tallies, in about 4 seconds (the cost tables after it take longer). It sweeps the three preset worlds and the first
hundred grid worlds, each its opener and one whole setlist, under Classic's bands. The page opens with Gate T's links
(below), then each world as a `## <x>:<y>` heading, then `## Checks`, then `## Tallies`. **Sections and chords are
counted from 0.** Positions are printed with A's first note in octave 4.

Kryndara's (`12:68`) opener chorus, from the run of 2026-12-12 (8f297a3a):

```
### Song 0 · chorus
chorus in D · I bVII I bVII
family halves (2 aB · 3 aAB · 4 aAbB) · A skip · B push

A · skip
    D       F#4   A4    F#4   –     A4    D5    E5    –
    C       G4    C5    G4    –     C5    D5    .     .
    D       F#5   E5    F#5   –     E5    A4    D5    –
    C       C5    –     –     –     .     .     .     .
  contour
    F#5  |........|........|o.oo....|........|
    E5   |......oo|........|.o..o...|........|
    D5   |.....o..|.....o..|......oo|........|
    C5   |........|.o..o...|........|oooo....|
    A4   |.o..o...|........|.....o..|........|
    G4   |........|o.oo....|........|........|
    F#4  |o.oo....|........|........|........|
  lowest F#4 · highest F#5 · peak F#5 on chord 2 (D) · home C5 (the chord's root) · in the air D5 (the colour)

B · push
    D       D5    –     D5    E5    A5    []    F#5   –
    C       E5    –     E5    G5    G5    –     .     .
    D       A5    [B5]  D6    D6    F#5   –     A5    –
    C       C6    –     –     –     .     .     .     .
  …

sections
  0 intro · sings nothing
  1 chorusIntro · sings nothing
  2 chorus · sings the chorus: a A B · between notes 2 marked, 1 filled
  3 chorusOutro · sings nothing
  4 verse · sings the verse: a a B · between notes 6 marked, 1 filled
  5 chorus · sings the chorus: a A B · between notes 2 marked, 1 filled
  6 outro · sings the chorus: B · between notes 2 marked, 0 filled
```

- **A tune's heading:** the song (0 the opener) and the type. Then its written progression; its family with its three
  forms; A's cell and B's.
- **An idea's heading:** its letter and cell, and `flat` where rule 9 kept a flat one.
- **A chord line:** the chord's name, then its eight positions, two slots each: a note with its octave where one
  starts; `–` where the note before is held; `.` a rest; a between note in brackets, `[B5]` with the note the type's
  first section fills it with, `[]` where that chord fills none. The last chord shows the home landing and the breath.
  In A above: the `skip` cell on chords 0 and 2, the figure again on chord 1 with the half close (`. .`), the climb on
  chord 2, home on C5.
- **The contour:** a line a pitch the idea sounds, highest first, an `o` under each position it sounds on, a `|`
  between chords. A held position sounds; an unfilled between note shows the note before sounding on.
- **The summary line:** the idea's lowest and highest note (the air landing counted), its peak and the chord it first
  sounds on, then both landings with the tone each takes.
- **A section line:** its place in the song and its type, then what it sings, a letter a pass, and its between notes
  marked and filled (a pass at a time, summed), or `sings nothing`. A connector always sings nothing. With the casting
  (below) it ends with who sings it, `sung by chorus` (its cast: `main`, `chorus` or `bridge`; `the lead` where no
  freelancer is cast), and `main out` for each other singer laid on the section.
- **The casting columns** (the sweep is handed each world's roster): above a song's sections a line `casting two (drawn
  three) · added part harmony`: who sings as sung (`one`, `two`, `three`, or `nobody` with no freelancer), the draw in
  brackets where the freelancers allowed less (two freelancers read `three` as `two`), and the part the fuller choruses
  would add. The tallies gain three lines: **Castings drawn** with each share beside `SINGER_CASTING_ODDS`,
  **Castings as sung** (the count by kind, and nobody), and **Added parts drawn** beside `SINGER_JOIN_ODDS`. The
  as-sung counts differ from the drawn ones only where a roster holds too few freelancers (a drawn `three` over two is
  sung as `two`), so `two` is sung more often than it is drawn. All of it is read from `castingOf` and `laySingers`, so
  the sweep restates no rule. A sweep with no roster prints none of it.
- **The fuller passes** (also with a roster): a chorus's line says which of its passes are fuller (counted from 1) and
  the part its song adds on them, before who sings it: `3 chorus · sings the chorus: a A B · … · fuller passes 2, 3 of 3
  · harmony · sung by chorus · main out` (`fuller pass 3 of 3` where one is). A chorus with none says nothing, and `none` is the part where the song is
  cast `one` or drew `none`. The sweep lays each song on its world's roster at the chord sweep's tempo (`SWEEP_BPM`,
  100), because a rating is read off a laid section, and `isFullerPass` reads it as the engine does. The tallies gain one
  line: `Fuller passes, laid at 100 BPM: 573 of 901 choruses have one (63.6 %); 1443 of 2665 chorus passes are fuller.`
  It counts every chorus, including those of songs that add no harmony, so the next line gives the share that is
  fuller *and* carries a harmony: `Fuller passes that carry a harmony: 441 of the 1443 fuller passes, in 169 of 901
  choruses (18.8 %).` (the chorus lines say which: `fuller passes … · harmony`). The sweep's tempo is not a live
  world's (Kryndara plays at 89), so the live passes can differ from the sweep's; the sings line is the check.
- **## Checks:** eleven, a line a failure: its world, song, then the tune's type and idea or the section, then the
  chord, the check and what failed (`-200:-200 · song 2 · chorus B · chord 0 · step: A5 is a move of 3 rungs`), or
  `None.`. On paper: `core` (a written note none of its chord's four core tones), `grid` (a note on an odd slot, not
  2, 4, 6 or 8 slots, or across its chord's middle), `window` (a note outside its idea's window), `step` (a move over
  two rungs, or a move of two not followed by one back; an idea's first note and each start of the figure again are
  starts, not moves; landings are not moves), `peak` (the high point in A of a tune whose forms sing B; a tie fails),
  `landing` (a form ending on a small letter, or an idea's two landings on one note), `breath` (a note past the last
  chord's middle, or in a half close's last four slots), `alike` (two tunes of a song in one cell for A). Read on each
  section's chords at a hold of 1, 2 and 4: `slot` (a note outside slots 0 to 7, an event whose note is not the one
  written, or a core note its chord does not hold), `bars` (an event sounding outside its bar's sixteen steps),
  `between` (a between note not strictly between its neighbours).
- **## Tallies:** the counts and the failures by check; the families; the forms the sections sing, by their passes
  (a doubled chorus's six or eight letters among them); A's cells and B's; the ideas by span in semitones; notes a
  chord (the notes starting on each chord of each idea, between notes and the home landing counted); the between
  notes marked in the ideas, and marked and filled by section; the flat ideas kept.

**Today's run fails 155 checks, all in B** (window 79, step 76), from rule "B holds the high point": the note moved
up can leap past two rungs, and where it is B's first it carries B's window with it. The generator is left as built
for Gate T to rule (the plan's Results, "Phase 3, as built"). Nothing else fails; no flat idea is kept. (152 before
the tune's window: cut down, B is drawn under A in a few more tunes, and its high note moves.)

### Striking

Strike a reason, not a note. Each kind of strike is one edit on the slice's branch, then `npm run sketch:tunes` again:

| What reads wrong | The edit |
|---|---|
| A cell that reads square, stiff or too busy | Its row in `TUNE_CELLS`: its lengths, or strike the row |
| A rhythm missing | A new row in `TUNE_CELLS` |
| A form that does not come home, or lays its letters wrongly | Its family's row in `TUNE_FORMS`, for that pass count |
| A family that never reads well | Strike its row in `TUNE_FORMS` |
| Ideas that start too often on the same tone | `TUNE_START_ODDS` |
| A figure that jumps about, or sits still | `TUNE_MOVE_ODDS.figure` |
| A climb that does not go anywhere, or lurches | `TUNE_MOVE_ODDS.climb` |
| Ideas that wander too far, or too little | `TUNE_WINDOW` |
| A tune that spreads too wide, or too narrow | `TUNE_SPAN_MAX` |
| No breath in the middle, or too long a one | `TUNE_HALF_CLOSE_SLOTS` |
| A landing too short or too long | `TUNE_LANDING_SLOTS` (with the breath: the two make a chord) |
| Too many passing notes, or too few | `TUNE_BETWEEN_ODDS`, `TUNE_BETWEEN_GAP_MIN`, `TUNE_BETWEEN_FROM_SLOTS` |
| B not lifting off A enough, or too far | `TUNE_B_LIFT_RUNGS` |
| Ideas too flat | `TUNE_SPAN_MIN`, `TUNE_REDRAWS_MAX` |
| A rule itself (B's high point, the one back after two, where the figure starts again) | `tuneMaker.ts`, with its test RED first |
| Too many songs with one voice, or three | `SINGER_CASTING_ODDS` (read the shares beside the odds in the tallies) |
| Too many songs with a harmony, or a counter-melody, or neither | `SINGER_JOIN_ODDS` (the shares beside the odds in the tallies) |
| A harmony heard too seldom, or on a chorus that has not filled | `FULLER_FROM_RATING` (the fuller-passes tally and the chorus lines say how often, then the busy line's rating on the bar the pass opens on) |
| A harmony that sits against the tune | `SEAT_SECOND_CHAIR_ODDS` (the interval) or `chairEvents`; the part is the second chair's rule, shared with every company, so a strike moves the chairs too |
| A counter-melody that sits too near the tune, or too far under | `TUNE_COUNTER_UNDER_MIN` (the semitones it stays under; a constant, rule 3 and 4's bound) |
| A counter-melody that fights the tune, or does not answer it | `counterOf` in `tuneMaker.ts` (its five rules), with its test RED first; the rules are the spec's and a strike is his |
| The tune still sits in the band, or sticks out | `SINGER_MARGIN_DB` (the lift), then `SINGER_ROOM_DIP_DB` and `SINGER_ROOM_DIP_STEP_DB` (the band's dip, and a step more for each robot out); a constant each, then the busy run's pairs rerun and the looks below repeated |
| The tune's singer lifted so far it pumps | `LOUDNESS_LIFT_MAX_DB`, which caps the floor's and the lead's lifts too |

A strike that breaks one of the tables' own rules fails `tuneTables.test.ts` and is put back to him: ten cells, no two
the same rhythm, each of 2, 4, 6 or 8 slots adding up to sixteen, one to three lengths a cell, a note starting on slot
8 and every note on an even slot; four families, each with a form for two, three and four passes, a letter a pass,
ending on a capital, its three forms on one last letter; the first-note odds and each move row adding up to 1, the
climb's likeliest move one rung up, the window reaching both ways, and a landing half a chord. A cell struck or added
moves the count of ten; a family struck moves the four.

## Reading the sings and busy lines

With `?debug` the overlay has two lines that read the sweep's page live ([SONG_SYSTEM.md](../SONG_SYSTEM.md#seeing-it-the-debug-line)
has their shapes). Open a world on a chorus (`pin=section:3` on Kryndara, with `cast:three` to hear all three voices) and
read them against the sweep's section line. The sweep counts sections from 0 and the overlay and `section:` from 1, so
the sweep's `2 chorus · sings the chorus: a A B` is the overlay's third section.

- **The sings line.** `sings Solar Tide chorus a 1/3 · Azure Seeker own`: the singer of the tune, the type, the pass's
  letter and pass `k/N`. The letters are the section's, a pass at a time, as the sweep prints them (`a A B` is `a 1/3`,
  `A 2/3`, `B 3/3`), each a pass of the section's chords, so the letter changes every `chords × hold` bars. The name is
  the sweep's `sung by` (`main`, `chorus` or `bridge`); `own` after another singer is its own melody, `harmony` the
  main singer on a harmony and `counter` the main singer on a counter-melody. `sings rest` is a section that sings nothing, or a pass past the form (an outro sings one
  letter, then rests), the singers out named after it.
- **The harmony on the line.** On a chorus the sweep's line gives `fuller passes 2, 3 of 3 · harmony`, the main singer's
  name reads `harmony` on those passes and `own` on the others, from the first bar of the pass to its last (it never
  changes mid-pass), and the busy line's rating reads 67 or over on the bar the pass opens on. Open a chorus with `pin=section:3,cast:two,join:harmony`
  (Kryndara: `?seed=kr1nd4ra&x=12&y=68&debug&pin=section:3,cast:two,join:harmony`) to hear the part on a song that
  drew none; `join:none` is the comparison, and the line never reads `harmony` under it. What to hear: a second voice
  usually two chord tones from the tune, moving with it note for note, never sharp against its chord.
- **The counter-melody on the line.** The same passes, the same bar lines: the sweep's line reads `fuller passes 2, 3 of
  3 · counter` and the main singer's name reads `counter` on them (`pin=section:3,cast:two,join:counter`, Kryndara:
  `?seed=kr1nd4ra&x=12&y=68&debug&pin=section:3,cast:two,join:counter`; `join:none` is the comparison). What to hear:
  a line under the tune that moves where the tune holds and holds where it moves, answering it and not fighting it,
  and walking down in the breath under the band. The sweep tallies the harmony's fuller passes and not this one's: under
  Classic's 103 worlds the counter-melody is on 250 of the 1,443 fuller passes, in 102 of 901 choruses (11.3 %).
- **The busy line's `room` mark.** `busy 58 · Solar Seeker 25 room · Drift Tide 18`: the group in front, held at 25. It
  is on every sung bar and **off on the breath's bars**, where the tune's landing has ended and the group in front reads
  its own number (38 to 40 on Kryndara; in its chorus the fourth bar of every four, as the Gate S, room, looks saw). Count
  the bars of a pass against the sweep's contour: a pass's breath is the bars after its landing's, where the sweep shows
  one held note that ends at its chord's middle and then rests. A section that sings nothing never has the mark.
- **What to hear.** The tune on top, the band under it, nothing pumping as the breath's bars bring the band back up. A
  sound the band makes room for is the singer's lift and the dip ([AUDIO_SYSTEM.md](../AUDIO_SYSTEM.md#note-resolution-pipeline));
  `?floor=off` takes the lifts away and keeps the dip, for the comparison. `?load=light` holds four robots sounding,
  and the tune's singer is one of them while it is out (a Solo or a Highlight still outranks it).
- **The last chorus.** The busy run's pair (`npm run sketch:busy`: the last chorus fuller than the first, with the room
  rule and without it) says whether the rule flattened the song's end; the listen is where to hear it.

## The switch: `pin=sing:<n>`

On the dev server (`npm run dev`) only, like every `pin=` part: a production build never reads it, and it is never
saved, linked or shown. `<n>` is a robot's number in the roster, 1 the first, up to 12. Add it to the world's link and
reload.

- **Robot `n` is the song's one voice:** every song is cast `one` with robot `n` its main singer, in a company or not,
  out for the whole of every section. It sings the tune of every section that sings one, in octaves 3 to 6 (whatever its
  own range), developed by the group in front's fullness; where the tune rests, it rests. Its chairs follow it, as any
  lead's bar is followed. The pin never changes the robot's sound, so the guardrail is not applied to it.
- **`cast:one`, `cast:two` and `cast:three`** cast every song that way (`three` is `two` with two freelancers and `one`
  with one), for hearing a second or third voice on demand. A song with no bridge lays no bridge singer, so `cast:three`
  gives two voices there. It is ignored beside `sing`.
- **`join:none`, `join:harmony` and `join:counter`** stand in for each song's draw of the part its fuller choruses add,
  so a harmony (`pin=cast:two,join:harmony`) or a counter-melody (`pin=cast:two,join:counter`) can be heard on a song
  that drew none, or taken away from one that drew it. It forces the part, not the casting: a song cast `one` has no
  second singer and adds nothing, and an added part is sung on a fuller pass only (67 or over), so open on a chorus
  that reaches it. It is ignored beside `sing`.
- **They go with the other parts,** separated by commas: `pin=section:3,sing:1` opens on the third section and sings
  robot 1. A number that is not a whole number from 1 to 12, a casting that is none of the three, or a join that is none of `none`, `harmony` and `counter`, is ignored, with a
  warning.
- **With no `sing`, `cast` or `join` part the world's own casting stands.**

**Gate T's links** (the plan's Task 18, opened in the browser at Task 24). Each opens on its opener's first chorus
(`section:` counts from 1, connectors included, as the `?debug` song line does) and sings a robot of that chorus's
group in front: its first lead with an attack at or under 0.375 s, else the one with the shortest attack. The page
prints the group above the sweep, with each robot's company, attack and register.

| World | Sings | Link |
|---|---|---|
| Kryndara | robot 1, attack 1.151 s (none at or under 0.375 s) | http://localhost:5173/trace-atlas/?seed=kr1nd4ra&x=12&y=68&debug&pin=section:3,sing:1 |
| Vessport Null | robot 2, attack 0.050 s | http://localhost:5173/trace-atlas/?seed=qb9mezm3&x=-84&y=131&debug&pin=section:2,sing:2 |
| Halcyon Drift | robot 3, attack 0.490 s (none at or under 0.375 s) | http://localhost:5173/trace-atlas/?seed=h4lcy0n&x=143&y=-57&debug&pin=section:3,sing:3 |

Each chorus's group in front is one company whose members share their founder's attack, so Kryndara's and Halcyon
Drift's picks are slow voices with nothing faster in the list: whether they swallow the tune is Gate T's hearing. The
harness lays the opener at 100 BPM; a live world takes its tempo from its style (Kryndara 89, Vessport Null 76,
Halcyon Drift 94), so the measures the page names are the sweep's, but the pin opens on the section whatever the
tempo.
