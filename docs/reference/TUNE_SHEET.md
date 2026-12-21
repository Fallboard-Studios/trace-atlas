# The Tune: the sheet

What to have in front of you when reading the tune sweep and striking what it shows (roadmap 103, Stage 6 of
[plan.md](../todo/plan.md), its five slices, `tune`, `cast`, `room`, `harmony` and `counter`; and roadmap 104, Stage 7,
the pitch walk: the tune moves by step, in a shape, and comes home, with its two slices `reserve` and `walk`). It is
kept true as the tables change: every strike updates it on the branch that makes it.

- The record of what was decided: the intents, `docs/intent/the-singer.md` and `docs/intent/the-pitch-walk.md`.
  The design: [the singer's spec](../specs/THE_SINGER.md), §1.3 to §1.8 (the tune as first built), §1.13 (the switch)
  and §1.14 (the sweep); and [the pitch walk's spec](../specs/THE_PITCH_WALK.md), which the tune is now written by:
  §1.3 (the step scale), §1.4 (an idea), §1.5 (B), §1.6 (the reserve), §1.7 (the reading), §1.9 (the sweep) and §1.10
  (Gate W). The plans and their Results, where the build moved from the specs:
  [docs/tasks/THE_SINGER.md](../tasks/THE_SINGER.md), its [Gate T](../tasks/THE_SINGER.md#gate-t), and
  [docs/tasks/THE_PITCH_WALK.md](../tasks/THE_PITCH_WALK.md), its Results, Tasks 12, 27 to 29.
- The code: the cells and the forms are `TUNE_CELLS` and `TUNE_FORMS` in
  [src/data/tuneTables.ts](../../src/data/tuneTables.ts); a cell's notes and the measure's groups and strong beats are
  `cellNotes`, `meterGroups` and `strongBeats` in [src/data/tuneCells.ts](../../src/data/tuneCells.ts); the numbers a
  tune is written by are its style's, `TUNE_STYLES.hymn` in [src/data/tuneStyles.ts](../../src/data/tuneStyles.ts)
  (`TuneStyle`, read with `styleOf`), and the four that stay constants are the tune block of
  [src/constants/index.ts](../../src/constants/index.ts) (roadmap 105, [its spec](../specs/AUDIO_OVERHAUL_GROUNDWORK.md)
  §1.2 and §1.4); an idea and a tune are in
  [src/engine/tuneMaker.ts](../../src/engine/tuneMaker.ts) (`writeBody`, `writeIdea`, `writeTune`, the step scale
  `stepScale`, and `tuneNeeds`, what a chord must play of the tune), its reading on a section's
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
- **A beat** is four slots (`TUNE_SLOTS_PER_BEAT`, a chord's slots shared over `BEATS_PER_MEASURE`): at a hold of 1 a
  beat of the clock, at a hold of 2 or 4 a beat of the chord.
- **A cell** is one chord's rhythm in slots, written as **groups**: a group is note lengths, in order, each 2, 4, 6 or
  8 slots, adding up to whole beats. A cell's groups are the measure's (`meterGroups(4)`: two groups of two beats), so
  it adds up to sixteen. A note may run across a beat inside its group, never out of it.
- **A strong beat** is the first beat of a group (`strongBeats(4)` is `[0, 2]`, counted from 0: beats 1 and 3). A
  group's first note starts on its first beat, so a note starts on each strong beat and none crosses one.
- **A style** is the numbers a kind of tune is written by and the cells and families it may draw (`TuneStyle`). There
  is one, Hymn (`TUNE_STYLES.hymn`), and a tune names the style that wrote it (`Tune.style`).
- **A character** is what a song is (`SongCharacter`: `'hymn'` only), and it picks the style its tunes are written in
  ([MELODY_SYSTEM.md](../MELODY_SYSTEM.md#the-style-and-the-character)). Nothing draws one yet.
- **The busy cell and the plain cell.** An idea draws two cells of different note counts. The one with more notes is
  its **busy cell** and plays the first phrase; the other is its **plain cell** and plays the second.
- **An idea** is one line over a section type's written progression, a chord at a time, in its two cells. A tune has
  two: **A**, and **B**, which is its own figure, a step over A's and holding the tune's high point, or **the swap**.
- **The step scale** is the notes a chord's line walks on (`stepScale(role, key)`): the chord's passing scale less the
  notes its quality takes out, as pitch classes in order up from the root: seven notes on every chord but a sus, six on
  a sus (over `Isus` in C: C D F G A B, no E). On a chord the key owns it is the key's major scale; on a borrowed chord
  it is the chord's own. It holds the chord's four **core tones** (its root, fifth, third or fourth, and first colour:
  the first four of `chordTones`), which the first note, the `again` start and the landings are drawn from.
- **A step** is the next note of the step scale up or down, laid octave on octave by pitch (one to four semitones); a
  move is counted in steps. **A repeat** is the same note. **A skip** is two steps, and is paid back by a step the
  other way. **A leap** is three steps or more: no statement makes one. The only one the ear hears is the shift into
  an idea's second phrase.
- **A paper note** is a degree of its chord's step scale (0 the root, up to 6) and an octave (the note name's own, C
  to B), never a pitch string.
- **A statement** is one chord's play of a cell: its first note, then a move to each note after it.
- **The figure** is the first chord's statement in the busy cell: its moves, in steps, are what the idea says again
  and again. Its first move is always a step against the idea's direction.
- **The direction** is down for an idea moved down and up for every other kind; it sets the sides of the window and
  the figure's first move.
- **The kind** is how the second phrase answers the first: **moved** (up or down: the figure again a fourth or fifth
  away), **again** (from the same or a nearby note), or **inverted** (the figure upside down).
- **The shift** is how far a moved idea's second phrase starts from the figure's first note: three steps (a fourth) or
  four (a fifth).
- **The variation** is the one note of an idea's last statement moved one step, so it never repeats itself exactly.
- **The swap** is B as A with its cells traded: B's first phrase plays A's figure in A's plain cell, its second A's
  figure in A's busy cell.
- **A reserved slot** is a back slot of a chord laid first with a note its song's tune needs of it (the chord's
  `reserve`; the chord names the slots as `reserved`), so every note the tune sings is a note its chord plays.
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
- **The tune's window** is how far the whole tune may spread, one window for A, B and both landings: 19 semitones
  from A's first note, `behind` (4) against A's direction and `ahead` (15) its way (the style's `window`, his). An
  own-figure A keeps the style's `aHeadroom` (2) semitones under its top, so B has room to be the high point.

## The cells

As `TUNE_CELLS` holds them (2026-12-12, not moved by the pitch walk; written as groups since roadmap 105, the same
rhythms). Each is its groups in slots, a bracket a group of two beats; **Starts** is the slot each note starts on
(`cellNotes`), a note on slot 0 and slot 8, the two strong beats, in every one; **Notes** is how many there are, which
is what sets the busy cell of a pair. A tune draws five things (`tuneCells`), from its style's lists (Hymn's are every
cell and every family, in the tables' order, and the draw picks by place in the list): its family, A's two cells and
B's two. A's two cells are of different counts and none is
the busy cell of an earlier tune of the song (so a song's verse, chorus and bridge sing three different busy cells,
which the sweep's `alike` reads); B's two are of different counts too, and B's busy cell is never A's.

| Cell | Groups in slots | Starts | Notes | At a hold of 1 it reads |
|---|---|---|---|---|
| `walk` | [4 4] [4 4] | 0 4 8 12 | 4 | four quarters |
| `long-short-short` | [8] [4 4] | 0 8 12 | 3 | a half, two quarters |
| `short-short-long` | [4 4] [8] | 0 4 8 | 3 | two quarters, a half |
| `dotted` | [6 2] [4 4] | 0 6 8 12 | 4 | a dotted quarter, an eighth, two quarters |
| `dotted-long` | [6 2] [8] | 0 6 8 | 3 | a dotted quarter, an eighth, a half |
| `run-up` | [2 2 4] [8] | 0 2 4 8 | 4 | two eighths, a quarter, a half |
| `turn` | [4 2 2] [8] | 0 4 6 8 | 4 | a quarter, two eighths, a half |
| `skip` | [2 2 4] [2 2 4] | 0 2 4 8 10 12 | 6 | two eighths and a quarter, twice |
| `push` | [4 2 2] [4 4] | 0 4 6 8 12 | 5 | a quarter, two eighths, two quarters |
| `lilt` | [6 2] [6 2] | 0 6 8 14 | 4 | a dotted quarter and an eighth, twice |

The dotted quarters of `dotted`, `dotted-long` and `lilt` run across a beat inside their group (slot 4, and in `lilt`
slot 12 too); no note runs across a group's end.

A statement in a cell of `n` notes plays the figure's first `n − 1` moves; the figure is written in the busy cell, so
it always has enough.

At a hold of 2 each reads twice as long over two bars. At a hold of 4 a note that would cross a bar line is cut there
and struck again on the next bar's first step: two notes, nothing held over.

## The families and their forms

As `TUNE_FORMS` holds them. A family is drawn evenly over the four, once a section type a song; the section keeps
the passes the song form gives it, and sings the family's form with that many letters.

| Family | Two passes | Three | Four | What it is |
|---|---|---|---|---|
| `sentence` | `aB` | `aaB` | `aabB` | the idea, the idea again, then the second idea, which holds the high point, and the landing |
| `answer` | `aA` | `aaA` | `aAaA` | question and answer: the first ends in the air, the next comes home |
| `middle` | `aA` | `abA` | `aAbA` | AABA: the tune, a middle idea, the tune again |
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

First cuts each except where marked his (the pitch walk spec's §7.1 and §7.3). **His** are Crawford's rulings of
2026-12-17; the rule numbers are [How an idea is written](#how-an-idea-is-written)'s.

**The style's numbers** are fields of the style record, `TuneStyle` in `src/data/tuneStyles.ts`; the values are
Hymn's, `TUNE_STYLES.hymn`, the one style there is. Until roadmap 105 each was a constant of the tune block; they
moved as they stood, values unchanged (the groundwork spec's §1.2). A function of the tune maker that reads one takes
the style as an argument; a tune names its style (`Tune.style`), so a reader of a written tune finds it with
`styleOf`. The `.fourth` and `.last` fields are a two-way draw's one side: the other is what is left.

| Field | Hymn's value | What it does |
|---|---|---|
| `cells` | all ten, in `TUNE_CELLS`' order | The cells the style may draw, picked by place in the list |
| `families` | all four, in `TUNE_FORMS`' order | The families the style may draw, picked by place in the list |
| `startOdds` | third (or fourth) 0.5, fifth 0.35, root 0.15 | An idea's first note on its first chord (rule 2) |
| `kindOdds` | moved up 0.35, moved down 0.15, again 0.25, inverted 0.25 | An idea's kind: how the second phrase answers the first (rule 3; his) |
| `moveOdds` | one step down 0.35, the same note 0.1, one step up 0.35, a skip down 0.1, a skip up 0.1 | A move in the figure, in steps on the chord's step scale (rule 5) |
| `leapSteps` | fourth 3, fifth 4 | The shift of a moved idea, in steps (rule 7) |
| `leapOdds.fourth` | 0.8 | A moved idea shifts a fourth this often, else a fifth (rule 7) |
| `againSameOdds` | 0.5 | An `again` idea starts its second phrase on the same note this often, else on the chord's core tone nearest the figure's first note (rule 7) |
| `varyOdds.last` | 0.5 | The variation moves the last statement's last note this often, else an inner one (rule 8); under `again` the highest note moves up, no draw |
| `window` | behind 4, ahead 15 | Semitones the tune may sit against A's direction and its way from A's first note: 19 in all (rule 4; his) |
| `aHeadroom` | 2 | Semitones an own-figure A keeps under the window's top, so B has room to be the high point (rule 4) |
| `bSwapOdds` | 0.4 | B is the swap this often, else its own figure (§1.5; his) |
| `halfCloseSlots` | 4 | The quiet end of the first phrase's last chord (rule 6) |
| `landingSlots` | 8 | A landing's length; the other half of the chord is the breath (rule 9) |
| `spanMin` | 5 | An idea whose body and home landing span fewer semitones is flat (rule 10) |

**The constants** are in `constants/index.ts`: the four of the tune block, which stayed because the grid, the
singer's octaves, a budget and the counter-melody's rule are no kind of tune's taste (the groundwork spec's §1.2), and
the singers', which are the casting's. `TUNE_SLOTS_PER_BEAT` is worked out in `src/data/tuneCells.ts`.

| Constant | Value | What it does |
|---|---|---|
| `TUNE_SLOTS_PER_CHORD` | 16 | Slots a chord |
| `TUNE_SLOTS_PER_BEAT` | 4 | Slots a beat: `TUNE_SLOTS_PER_CHORD / BEATS_PER_MEASURE` |
| `TUNE_OCTAVES` | 3 to 6 | The octaves a singer sings its tune in, whatever its own range (yours) |
| `TUNE_REDRAWS_MAX` | 20 | A flat idea, or an own-figure B not over A's peak, is drawn again up to this many times, then kept and marked `flat` or `low` |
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

The ten rules, in the order an idea is written (`writeBody`, `landingsOf`, `writeIdea`; the spec's §1.4), each on its
own stream, so the same world and song always write the same tune, and each in the tune's style, whose numbers the
rules name by their fields. Every move is counted in steps on the chord's step scale, never on its core tones:

1. **The cells.** An idea draws two cells of different note counts: the one with more notes is its busy cell and
   plays the first phrase, the other its plain cell and plays the second. Two of one count: the second is drawn again.
2. **The first note** is the first chord's third (or fourth), fifth or root, on the style's `startOdds`, a core tone.
3. **The kind**, one draw on the style's `kindOdds`: moved up, moved down, again or inverted. It sets the idea's
   direction (down for moved down, up for the rest).
4. **The window.** The tune's one window: the style's `window` round A's first note, nineteen semitones, on A's
   direction. An own-figure A keeps the style's `aHeadroom` under its top. A move that would leave the window goes the
   other way.
5. **The figure.** The first chord plays the busy cell. Its first move is a step against the direction, with no
   draw; each move after is drawn on the style's `moveOdds`. After a skip the next move is a step back, with no draw; a
   move that would sound a note a third time running is a step the direction's way. The figure is drawn inside the
   window less the room the kind's second half needs (`figureWindow`), so no statement has to turn. Across a chord
   change a move counts from the new chord's step-scale note nearest the note before.
6. **The figure again.** Every other chord of the first phrase plays the busy cell with the figure's moves, with no
   draw, from the note of its own step scale nearest the figure's first note (a tie to the lower): on a chord the key
   owns, the same notes; on a borrowed one, the same steps. In a falling idea each such chord starts a step lower
   than the one before, so the high point sounds once. **The half close:** the first phrase's last chord is quiet for
   its last `halfCloseSlots` slots (the style's): a note that would start there is dropped, one that would run into
   them is cut short.
7. **The second phrase, by its kind.** Each chord of it plays the plain cell with the figure's moves:
   - **Moved up or down:** from the figure's first note shifted the style's `leapSteps` the direction's way, three (a
     fourth) under `leapOdds.fourth`, else four (a fifth), one draw; a second chord of the phrase starts a step
     further. The first move after the shift is the figure's first, a step back the other way, which pays the leap
     back.
   - **Again:** from the same note under the style's `againSameOdds`, else the chord's core tone nearest the figure's
     first note (a tie to the lower); a second chord repeats it.
   - **Inverted:** from the figure's first note, every move the other way (a step down a step up, a skip a skip, a
     repeat a repeat); a second chord repeats it.
   No draw is taken where there is no second phrase.
8. **The variation.** The last statement of the body has one note changed by one step: under `again` its highest note
   moves up, with no draw; under every other kind, under the style's `varyOdds.last` its last note moves the way the
   figure's last move went, else an inner note, picked evenly, moves the direction's way. A step that would leave the
   window, or sound a note a third time running, goes the other way.
9. **The landing.** Home and in the air, each the style's `landingSlots` on the last chord's first slot, in the
   octave nearest the note before that keeps inside the window. The form says which is sung.
10. **A flat idea is drawn again**, up to `TUNE_REDRAWS_MAX` times, then kept and marked `flat`: one whose body and
    home landing span under the style's `spanMin` semitones.

An idea's **peak** is its highest note, its landings counted; it sounds in one statement only, or the sweep's `peak`
check lists it.

**How B differs from A** (§1.5), on a draw of its own, the style's `bSwapOdds`:
- **Its own figure** (the likelier): a second idea written by the same ten rules on B's stream, with its own two cells
  (its busy cell is never A's) and its own kind and variation. **Its first note** is a step over A's first note on the
  first chord's step scale where A rises, and a step over the first note of A's last first-phrase statement where A
  falls. **B holds the tune's high point by redraw**, not by a moved note: where its peak is not over A's, B is drawn
  again, on down its own stream, as a flat idea is (the one loop, one budget of `TUNE_REDRAWS_MAX`); the last try is
  kept and marked `low`, and the sweep's `peak` check lists it. B may use the window's whole height.
- **The swap:** B is A with its cells traded, with no draw but its own variation. B's first phrase plays A's figure's
  moves in A's plain cell from A's first note, with the figure again on the other first-phrase chords and the half
  close; B's second phrase plays A's figure's full moves in A's busy cell, under A's kind (A's shift, A's again start,
  A's inversion). B has A's cells and A's kind, its own landings, no high-point rule and never `low`; A then keeps no
  headroom.
- **A tune whose forms sing no B** (`answer`) still draws B, whatever is used.

**What a chord must play of the tune** (`tuneNeeds`; the spec's §1.6). Before the chords of a song are voiced, the
song's tunes are written, and each chord is handed the notes its section's tune sounds on it that are not among its
front tones: its **reserve**, at most three. `voiceChord` lays them first, in its back slots in order up from the root,
marks each `false` in its `tones` as a passing tone is, and keeps and picks the other back slots round them as before.
A reserved note that rubs is allowed (two may both rub: the tune wins); a pick never rubs a reserve. The chord names
its reserved slots (`reserved`). So every note of every tune is a note its chord plays, in every section of its type.

**How a tune is read on a section's chords** (`ideaOnChords`; the spec's §1.7). A note, a degree of its chord's step
scale, becomes the first slot of its chord that holds its pitch class: with the reserve, every note has one, and the
sweep's `slot` check lists any that has none (expected none). **In bars:** slot `s` falls in the chord's bar `floor(s × hold ÷ 16)` on step `(s × hold) mod 16 + 1`.
**In a singer's octave:** a singer sings in octaves 3 to 6 (`TUNE_OCTAVES`, yours at Gate T), whatever its own Octave
Min and Max. The shift is the one that puts the tune's window inside them with the first note nearest octave 4: nineteen
semitones span three octave numbers at most, so the window always fits and no note is folded (a rising idea's first
note sounds in octave 4; a falling idea's window reaches 15 under it and can set it an octave higher). (`tuneBar` still
takes any range: where the window does not fit, the shift that leaves the fewest notes outside, and a note still
outside sounds an octave in.) **Developed** (a group in front calmer or fuller): the calm changes tie a note into the
note before it (off a quarter first, then the second and fourth quarters); the busy changes strike a note of a
quarter or longer again halfway, the longest first.

## The counter-melody

The added part of a song that drew `counter` (the spec's §1.18; `counterOf` in `tuneMaker.ts`). The main singer sings
it on a fuller pass of a chorus another singer sings, in the harmony's place. It is worked out from the tune a half
chord (eight slots) at a time, takes no draw and is not developed, so a pass of an idea gives the same line every time.
Five rules, in order:

| # | The rule | What it does |
|---|---|---|
| 1 | It moves where the tune holds | In a half chord where the tune starts one note or none (a long note, the landing, the breath): two notes of 4 slots |
| 2 | It holds where the tune moves | In a half chord where the tune starts two notes or more: one note of 8 slots |
| 3 | Its notes are core tones under the tune | The first is the nearest core tone `TUNE_COUNTER_UNDER_MIN` (3) semitones or more under the lowest note the tune sounds while it plays: the note sounding as it starts (in a rest, the last it started) and every note it starts before it ends |
| 4 | It moves against the tune | The next core tone down on the chord's core tones where the tune went up since its last note, the next up where it went down, the same one where it stayed; then, where that is within a third of the tune or over it, the nearest core tone a third or more under. The move first, the bound second, so it never crosses over the tune, at its start or while it holds |
| 5 | In the breath it walks down | After the landing's last slot both notes are the next core tone down from the one before, whatever the tune does |

Every half of every chord is filled, the landing's and the breath's too. It is read on a section's chords and cut into
bars as the tune is, so a note of 8 slots at a hold of 4 is cut at the bar line and struck again. **Its octave** is the
tune's as its singer sings it (octaves 3 to 6): only a note over the singer's top folds it, the whole pass the fewest
octaves down that bring it in. **Out of the bass:** a note that would sit under octave 3
jumps up an octave (the same core tone) where it still sits a third under the tune, and is left out, a rest, where it
cannot. The sweep tallies the fuller passes that carry a counter-melody beside the harmony's, but does not print or
check its bars (it reads the song's tunes); the tests hold the rules, and the sings line shows where it is sung.

## Reading the sweep

`npm run sketch:tunes` writes `scripts/sketch/out/tune-sweep.md` (the folder is ignored by git) and prints the
tallies, in about 4 seconds (the cost tables after it take longer). It sweeps the three preset worlds and the first
hundred grid worlds, each its opener and one whole setlist, under Classic's bands. The page opens with the three links
(headed "Gate T's links" on the page, and the same as Gate W's below), then each world as a `## <x>:<y>` heading,
then `## Checks`, then `## Tallies`. **Sections and chords are counted from 0.** Positions are printed with A's first note in octave 4.

Kryndara's (`12:68`) opener chorus, from the run of 2026-12-18 (`0a2619df`; `scripts/sketch/out/tune-sweep.md`, lines 73
to 117, as the harness wrote it):

```
### Song 0 · chorus
chorus in D · I bVII I bVII
family halves (2 aB · 3 aAB · 4 aAbB) · A skip · B lilt

A · skip / push · again
    D       F#4   E4    F#4   –     G4    A4    B4    –
    C       F4    E4    F4    –     G4    A4    .     .
    D       F#4   –     E4    F#4   G4    –     B4    –
    C       C5    –     –     –     .     .     .     .
  contour
    C5   |........|........|........|oooo....|
    B4   |......oo|........|......oo|........|
    A4   |.....o..|.....o..|........|........|
    G4   |....o...|....o...|....oo..|........|
    F#4  |o.oo....|........|oo.o....|........|
    F4   |........|o.oo....|........|........|
    E4   |.o......|.o......|..o.....|........|
  lowest E4 · highest D5 · peak D5 on chord 3 (C) · home C5 (the chord's root) · in the air D5 (the colour)

B · own · lilt / long-short-short · moved down -3
    D       G4    –     –     B4    C#5   –     –     E5
    C       F4    –     –     A4    G4    –     .     .
    D       D4    –     –     –     F#4   –     F#4   –
    C       C5    –     –     –     .     .     .     .
  contour
    E5   |.......o|........|........|........|
    C#5  |....ooo.|........|........|........|
    C5   |........|........|........|oooo....|
    B4   |...o....|........|........|........|
    A4   |........|...o....|........|........|
    G4   |ooo.....|....oo..|........|........|
    F#4  |........|........|....oooo|........|
    F4   |........|ooo.....|........|........|
    D4   |........|........|oooo....|........|
  lowest D4 · highest E5 · peak E5 on chord 0 (D) · home C5 (the chord's root) · in the air G4 (the fifth)

casting two · added part harmony
sections
  0 intro · sings nothing · main out
  1 chorusIntro · sings nothing · main, chorus out
  2 chorus · sings the chorus: a A B · fuller passes 2, 3 of 3 · harmony · sung by chorus · main out
  3 chorusOutro · sings nothing · main, chorus out
  4 verse · sings the verse: a a B · sung by main
  5 chorus · sings the chorus: a A B · fuller pass 3 of 3 · harmony · sung by chorus · main out
  6 outro · sings the chorus: B · sung by chorus · main out
```

- **A tune's heading:** the song (0 the opener) and the type. Then its written progression; its family with its three
  forms; A's busy cell and B's.
- **An idea's heading:** its letter; for B, `own` or `swap`; its busy and plain cells (a swapped B names neither: they
  are A's, and so is its kind); its kind, with the shift the notes make where it is moved (`moved up +3`, `moved down
  -3`, `again`, `inverted`); and `flat` or `low` where it was kept so (rule 10; B's redraws).
- **A chord line:** the chord's name, then its eight positions, two slots each: a note with its octave where one
  starts; `–` where the note before is held; `.` a rest. The last chord shows the home landing and the breath. In A
  above: the busy `skip` cell on chord 0 (the figure) and again on chord 1 from its nearest note, the last two
  positions quiet (the half close), then the plain `push` cell on chord 2, from the same note (the kind `again`), with
  its highest note moved a step up (the variation), and home on C5.
- **The contour:** a line a pitch the idea sounds, highest first, an `o` under each position it sounds on, a `|`
  between chords. A held position sounds.
- **The summary line:** the idea's lowest and highest note (the air landing counted), its peak and the chord it first
  sounds on, then both landings with the tone each takes.
- **A section line:** its place in the song and its type, then what it sings, a letter a pass, or `sings nothing`. A
  connector always sings nothing. With the casting (below) it ends with who sings it, `sung by chorus` (its cast:
  `main`, `chorus` or `bridge`; `the lead` where no freelancer is cast), and `main out` for each other singer laid on
  the section.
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
  chord, the check and what failed (`12:68 · song 0 · chorus B · chord 0 · step: B4 is a first move of 2, not a step
  against the direction`), or `None.`. On paper: `scale` (a written note none of its chord's step scale, or a first note
  or a landing none of its core tones; an own-figure B's first note, a step over A's, is not held to the core tones),
  `grid` (a note on an odd slot, not 2, 4, 6 or 8 slots, or across a strong beat: `strongBeats`' first slots, 0 and
  8), `window` (a note outside the tune's one window, read from A's first note and direction; an own-figure A's top is
  the window's less its style's `aHeadroom`), `step` (counted in steps: a move inside a statement that is more than a
  skip, a skip not paid back by a step, a statement's first move that is not a step against the idea's direction, a
  start that is not what its place and kind give: the nearest note of the chord's scale to the figure's first, a step
  lower each chord in a falling idea, its style's `leapSteps` from it into the second phrase, the same note or the
  nearest core tone under `again`),
  `shape` (a statement whose moves in steps are not the figure's cut to its cell, inverted under that kind, the last
  statement allowed one note off; a swapped B whose cells, kind or first note are not A's, or whose halves are not A's
  traded), `peak` (an own-figure B no higher than A in a tune whose forms sing B, a tie fails and a `low` B is
  listed; or an idea whose highest note sounds in more than one statement), `landing` (a form ending on a small
  letter, or an idea's two landings on one note), `breath` (a note past the last chord's middle, or in a half close's
  last four slots), `alike` (two tunes of a song in one busy cell for A). Read on each section's chords at a hold of 1,
  2 and 4: `slot` (a note outside slots 0 to 7, an event whose note is not the one written, or a note its chord does not
  hold, left unsung), `bars` (an event sounding outside its bar's sixteen steps).
- **## Tallies:** the counts and the failures by check; the families; the forms the sections sing, by their passes
  (a doubled chorus's six or eight letters among them); the cells drawn, busy and plain; each drawn share from here
  on is printed beside the odds of the style the tunes were written in (Hymn's): **the kinds drawn beside
  `kindOdds`**, and **B drawn own or swap beside `bSwapOdds`**; **the moves inside statements by size**
  (steps, repeats, skips, wider: steps should be the large majority, and `wider` is the faults); **the heard leaps**
  into the second phrase, in steps and in semitones (counts, no odds); **the shifts** of the moved ideas beside
  `leapOdds`; **the again starts** (the same note or the core tone) beside `againSameOdds`, with the
  ones that read as `either` where the two are one note; **the variations** (last or inner) beside `varyOdds`,
  and under `again` the highest note moved up; the ideas by span in semitones and the tunes by span; notes a chord
  (the notes starting on each chord of each idea, the home landing counted); **B's redraws** (own-figure Bs that
  redrew, and the tries); the flat ideas kept and the `low` ideas kept; **the reserved slots by chord** (0, 1, 2 or 3
  a chord), their share of the back slots in sung sections, chords with two reserved rubs, and second colours at one
  colour; and **unsung** written notes (none).

**Today's run** (`0a2619df`, 103 worlds, 458 songs, 1,035 tunes, 2,070 ideas): **`## Checks` is not `None.`: 1,862
faults** (`step` 1,266, `shape` 409, `peak` 187) in 338 of the 1,035 tunes; the other eight checks list none. They are
five classes (the plan's Results, "Task 27" and "Task 29"), none struck, all ruled at Gate W (below): an own-figure B
whose kind runs the other way from A's window, an `again` figure with a step less room at the bottom, a highest note
sounding in more than one statement under `again` and `inverted`, a copy turned by a window on a sus or borrowed
chord, and whether a `low` B is exempt from `peak`. A strike is a row of the table below.

**Gate W's rulings** (his, 2026-12-20; the plan's Results, "Gate W"): all five classes are accepted as they are, and
nothing is struck: the faults stay listed as known, a `low` B is not exempt from `peak`, and the four notes below
(the kinds' skew, ideas over twelve semitones, the `low` count, the `either` starts) are accepted with nothing
re-tuned. The listen passed on the three presets. After many listens he hears the tunes as repetitive (walks up and
down one line, not deliberate): that is the next stage's, not a strike here.

Read beside their odds (not re-tuned): kinds as the maker kept them, A and own-figure B (the skew is mostly in the
own Bs: up 54.6 %, again 7.9 %, against A's 40.5 and 21.0; a likely cause, not checked, is B's redraws for the high
point) up 45.8 % against 35, down 17.4 against 15, again 16.0 against 25, inverted 20.8 against 25; B own 60.3 % and swap 39.7 % on 60 and 40; shifts 77.1 % a fourth and 19.7 % a fifth against
80 and 20; variations 50.4 % last and 49.6 % inner against 50 and 50; steps 71.6 % of the moves, skips 18.8 %; 400
of 2,070 ideas (19.3 %) span over twelve semitones, the tunes peak at 19, the window; `low` 55 of 624 own-figure Bs
(8.8 %) and `flat` 1; 145 `again` starts read as `either`; 10,628 of 33,105 back slots in sung sections are reserved
(32.1 %); `unsung` 0.

### Striking

Strike a reason, not a note. Each kind of strike is one edit on the slice's branch, then `npm run sketch:tunes` again.
A tune number given by its field name (`startOdds`, `window`) is a field of Hymn's record, `TUNE_STYLES.hymn` in
`src/data/tuneStyles.ts`; a name in capitals is a constant:

| What reads wrong | The edit |
|---|---|
| A cell that reads square, stiff or too busy | Its row in `TUNE_CELLS`: its groups, or strike the row (and its name from Hymn's `cells`) |
| A rhythm missing | A new row in `TUNE_CELLS`, its groups two of two beats, and its name in Hymn's `cells` |
| A form that does not come home, or lays its letters wrongly | Its family's row in `TUNE_FORMS`, for that pass count |
| A family that never reads well | Strike its row in `TUNE_FORMS` (and its name from Hymn's `families`) |
| Ideas that start too often on the same tone | `startOdds` |
| A figure that jumps about, or sits still | `moveOdds` (the `moves` tally says the shares of steps, repeats and skips) |
| Too many ideas moved up, or too few that play again or turn upside down | `kindOdds` (the kinds tally beside the odds) |
| A second phrase that leaps too far, or not far enough, from the first | `leapSteps`, `leapOdds` (the shifts and the heard leaps) |
| An `again` idea that restarts too often on the same note, or never | `againSameOdds` |
| A variation too often on the last note, or never | `varyOdds` |
| The tune wanders too far, or too little | `window` (the spans tallies; one window for A, B and both landings) |
| B too hard to put over A's high point (`low` common, B redrawn often), or A too crowded under the top | `aHeadroom`, `window.ahead` (the `low` and redraws tallies) |
| Too many tunes whose B is a copy of A, or too few | `bSwapOdds` |
| No breath in the middle, or too long a one | `halfCloseSlots` |
| A landing too short or too long | `landingSlots` (with the breath: the two make a chord) |
| Ideas too flat | `spanMin`, and the constant `TUNE_REDRAWS_MAX` |
| Chords crowded by the tune's notes, or two reserved notes that grate | The reserve in `voiceChord` (`harmonySystem.ts`), with its test RED first; the rule is his (the spec's Q3, Q4), and the chord sweep says what it costs ([HARMONY_SYSTEM.md](../HARMONY_SYSTEM.md)) |
| A rule itself (the figure, a kind's second phrase, B's own first note, the high point by redraw, the swap, the variation, the one back after a skip, where the figure starts again) | `tuneMaker.ts`, with its test RED first |
| Too many songs with one voice, or three | `SINGER_CASTING_ODDS` (read the shares beside the odds in the tallies) |
| Too many songs with a harmony, or a counter-melody, or neither | `SINGER_JOIN_ODDS` (the shares beside the odds in the tallies) |
| A harmony heard too seldom, or on a chorus that has not filled | `FULLER_FROM_RATING` (the fuller-passes tally and the chorus lines say how often, then the busy line's rating on the bar the pass opens on) |
| A harmony that sits against the tune | `SEAT_SECOND_CHAIR_ODDS` (the interval) or `chairEvents`; the part is the second chair's rule, shared with every company, so a strike moves the chairs too |
| A counter-melody that sits too near the tune, or too far under | `TUNE_COUNTER_UNDER_MIN` (the semitones it stays under; a constant, rule 3 and 4's bound) |
| A counter-melody that fights the tune, or does not answer it | `counterOf` in `tuneMaker.ts` (its five rules), with its test RED first; the rules are the spec's and a strike is his |
| The tune still sits in the band, or sticks out | `SINGER_MARGIN_DB` (the lift), then `SINGER_ROOM_DIP_DB` and `SINGER_ROOM_DIP_STEP_DB` (the band's dip, and a step more for each robot out); a constant each, then the busy run's pairs rerun and the looks below repeated |
| The tune's singer lifted so far it pumps | `LOUDNESS_LIFT_MAX_DB`, which caps the floor's and the lead's lifts too |

A strike that breaks one of the tables' own rules fails `tuneTables.test.ts` and is put back to him: ten cells, no two
the same rhythm, each note of 2, 4, 6 or 8 slots, one to three different lengths a cell, its groups in beats the
measure's (`meterGroups(4)`, two of two, so it fills sixteen slots and a note starts on each strong beat), and every
note on an even slot; four families, each with a form for two, three and four passes, a letter a pass, ending on a
capital, its three forms on one last letter. One that breaks a style's fails `tuneStyles.test.ts`: every style names
only real cells and families, its cells of two note counts or more, its first-note odds, move row and kind row adding
up to 1; Hymn's lists the whole of the two tables in their key order; Hymn's move row, kind row, shift and its odds,
again start's odds, window and A's headroom pinned to their values (a strike moves its pin in the test too, and the
number is his), and its landing half a chord. A cell struck or added moves the count of ten; a family struck moves the
four.

## Reading the sings and busy lines

With `?debug` the overlay has two lines that read the sweep's page live ([SONG_SYSTEM.md](../SONG_SYSTEM.md#seeing-it-the-debug-line)
has their shapes). Open a world on a chorus (`pin=section:3` on Kryndara, with `cast:three` to hear all three voices) and
read them against the sweep's section line. The sweep counts sections from 0 and the overlay and `section:` from 1, so
the sweep's `2 chorus · sings the chorus: a A B` is the overlay's third section.

- **The sings line.** `sings Solar Tide chorus a 1/3 · Azure Seeker own`: the singer of the tune, the type, the pass's
  letter and pass `k/N`. The letters are the section's, a pass at a time, as the sweep prints them (`a A B` is `a 1/3`,
  `A 2/3`, `B 3/3`), each a pass of the section's chords, so the letter changes every pass's holds × the hold bars
  (`holdsIn`). The name is the sweep's `sung by` (`main`, `chorus` or `bridge`); `own` after another singer is its own
  melody, `harmony` the main singer on a harmony and `counter` the main singer on a counter-melody. `sings rest` is a
  section that sings nothing, or a pass past the form (an outro sings one letter, then rests), the singers out named
  after it.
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
  and walking down in the breath under the band. The sweep tallies this part's fuller passes beside the harmony's: under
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

**Gate W's links** (the same three as Gate T's, which the plan's Task 18 chose and Task 24 opened; the harness prints
them at the top of the sweep's page and Task 29 read them against this table, character for character). Each opens on
its opener's first chorus (`section:` counts from 1, connectors included, as the `?debug` song line does) and sings a
robot of that chorus's group in front: its first lead with an attack at or under 0.375 s, else the one with the
shortest attack. The page prints the group above the sweep, with each robot's company, attack and register.

| World | Sings | Link |
|---|---|---|
| Kryndara | robot 1, attack 1.151 s (none at or under 0.375 s) | http://localhost:5173/trace-atlas/?seed=kr1nd4ra&x=12&y=68&debug&pin=section:3,sing:1 |
| Vessport Null | robot 2, attack 0.050 s | http://localhost:5173/trace-atlas/?seed=qb9mezm3&x=-84&y=131&debug&pin=section:2,sing:2 |
| Halcyon Drift | robot 3, attack 0.490 s (none at or under 0.375 s) | http://localhost:5173/trace-atlas/?seed=h4lcy0n&x=143&y=-57&debug&pin=section:3,sing:3 |

**The listen** (the spec's §1.10): each of the three, under its `pin=sing:<n>` and without one (take `,sing:<n>` off the
link: the world's own casting stands), on a chorus and on a verse. A verse is the opener's first verse, which the
sweep's section lines place (counted from 0 there, from 1 in the pin): Kryndara `section:5`, Vessport Null `section:3`,
Halcyon Drift `section:5`. What to hear: a line that goes somewhere and comes back, the same each time its section
comes round, the figure heard again, moved or mirrored, before the landing. Pass is his word; a strike is a row of
the [Striking](#striking) table above (a number, a cell, a rule with its test RED first), then the sweep and the listen
again.

Each chorus's group in front is one company whose members share their founder's attack, so Kryndara's and Halcyon
Drift's picks are slow voices with nothing faster in the list: whether they swallow the tune is the listen's. The
harness lays the opener at 100 BPM; a live world takes its tempo from its style (Kryndara 89, Vessport Null 76,
Halcyon Drift 94), so the measures the page names are the sweep's, but the pin opens on the section whatever the
tempo.
