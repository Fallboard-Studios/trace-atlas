# Harmony System Guide

The Harmony System is **the voicing recipe**: how a chord's eight notes are built from its role, its key, the
number of colours it takes, the chord before it and the draws its song makes for its slots, and the helpers a note
and a chair read those notes with. All of it is pure and lives in `src/engine/harmonySystem.ts`. Which chord a
measure plays is the song form's: the section the measure falls in has a written progression, a key and roles, and
each role in that key is one chord built by the recipe ([SONG_SYSTEM.md](SONG_SYSTEM.md), roadmap 102, the chord
grammar). Every section starts on its first chord, and a chord lasts the section's hold: 1, 2 or 4 bars, by the tempo
on the section's first bar.

**Status (roadmap 102, the dial slice, the plan's Tasks 32 to 38e and 40 on `feature/chord-dial`).** Every chord is
built by `voiceChord` ([the spec](specs/CHORD_GRAMMAR.md)'s §1.9 and §1.10): its colours are its section's band's
(Task 33), its five front slots are laid in an order its song draws (Task 36a), and its three back slots keep notes of
the chord before and pick the rest from its colours, its passing tones and its triad (Tasks 38a to 38c). Roadmap 104's
`reserve` (not yet merged) puts first in the back slots the notes the chord's song's tune needs of it ([The back slots](#the-back-slots)). A chord plays
its own eight notes for all of its bars: the bridge column, built at Tasks 35 and 38d, was struck whole at Gate R4
(Crawford, 2026-12-10; Task 38e; [the spec's §1.11](specs/CHORD_GRAMMAR.md#111-the-bridge-column-struck)). The
twelve-row chord table and the stepping stone that moved its rows to a key went at the recipe slice (Task 26); the
rows survive below only as [worked examples](#worked-examples-the-old-twelve-rows). The dial slice passed Gate R4
(closed 2026-12-11; its strikes the bridge column and `bV7`). Gate L, the listen, may still strike; a strike is an
edit to a constant or the recipe table.

**This is a distinct clock from each locale's own visual day/night cycle** (a flat, universal `DAY_DURATION_MS`
real-world duration, wall-clock-driven from that locale's own `dayStartTimestamp`, see `src/constants/time.ts`). The
two are deliberately decoupled: a locale's visual lighting always completes a day in that fixed real-world duration
regardless of tempo, while the chords move with musical measures. See "Chords by section" below.

## Purpose

Robots do not store literal note strings in their melodies. Instead, they store **note indices (0-7)** that map into
an 8-note chord. The chord is worked out from the measure a note sounds in, each time a note is scheduled
(`chordAt(song, measure, env).notes`), so melody events stay stable while the harmony moves, and every note plays the
chord of its own measure. A written progression stores a key and roles and a section its written progression, never
a letter; a chord's eight notes are worked out from its role, its key, the chord before it and the draws its song
makes for its slots, when the song is, never written by hand, saved or linked (CLAUDE.md's Melody Logic, the spec's
§1.16, on Crawford's word at Gate R2 and again at Tasks 36a and 38a). Nothing holds a "current palette": there is no
harmony repeat and no module state but `voiceChord`'s memo of each role's front (docs/specs/ONE_MUSIC_CLOCK.md §4.3).

## Core Concept

```
Robot Melody: [2, 0, 5, 3, ...]  (note indices, immutable)
                ↓  ↓  ↓  ↓
Chord:        ['C', 'G', 'E', 'D', 'A', 'D', 'A', 'F']  (note names, no octave — chordAt(...).notes: I in C at two
                                                        colours with no chord before and no draws; F a passing tone)
                ↓  ↓  ↓  ↓
Per-event octave: [4,  4,  4,  3,  ...]  (concrete octave stored on each MelodyEvent at spawn)
                ↓  ↓  ↓  ↓
Actual Playback: E4, C4, D4, D3, ... (note name + event octave combined at scheduling time)
```

When the measure reaches a new chord, only the note names a step reads change; robot melodies (indices + octaves)
remain untouched.

## The recipe

A role names a root (the key's tonic plus the role's `degree`) and a quality (`src/data/chordRoles.ts`). The quality's
recipe is five tones: the **skeleton** (root, fifth, and the third, or the fourth for sus), then the **first colour**
and the **second colour**. `RECIPES` in `harmonySystem.ts` holds each tone as semitones above the root with its name;
the scale is `chordScale`'s, the wrong-note guard.

| Quality | Roles | Skeleton (slots 0 · 1 · 2) | First colour | Second colour | Scale |
|---|---|---|---|---|---|
| `major` | `I`, `IV`, `V`, `bVII`, `bIII`, `VI` | root · fifth · third | the ninth | the sixth | the major scale on the root |
| `major7` | `bVI` | root · fifth · third | the major seventh | the ninth | the major scale on the root |
| `minor7` | `ii7`, `iii7`, `vi7` | root · fifth · minor third | the seventh | the eleventh | dorian on the root |
| `dominant7` | `V7`, `II7` | root · fifth · third | the seventh | the ninth | mixolydian on the root |
| `dominant7b9` | `III7` | root · fifth · third | the seventh | the flat ninth | phrygian dominant on the root (E F G# A B C D for E7♭9) |
| `sus` | `Isus` | root · fifth · fourth | the ninth | the sixth | the major scale on the root |

"Add 9" and "6/9" are the major recipe at one and two colours. Every tone of every recipe is in its quality's scale,
so no chord tone is off its own scale. The one altered chord is `III7`'s: its flat nine, written by hand on the
stepping stone at Gate R2 "for now", came back as a quality of its own at Gate R3 (Crawford, 2026-12-08; plan Task
31), so `III7` in C is `E7b9`, its front `E B G# D F`. At one colour the front is `E B G# D G#`: the flat ninth is its
second colour.

**The walk hears a dominant 7 flat 9 as a dominant 7** (`heardAs` in `chordWalk.ts`): the flat nine is the recipe's
colour, not a different chord, so `III7` in G (B7♭9) is still `II7` of A to a key move or a join, as it was on the
stone. A voicing strike moves no walk.

**The eight slots** (`voiceChord`):

| Slot | 0 | 1 | 2 | 3 | 4 | 5 | 6 | 7 |
|---|---|---|---|---|---|---|---|---|
| Holds | the root (the bass) | the fifth | the third (the fourth) | the first colour | the second colour at two colours; the third (fourth) again at one | a back slot | a back slot | a back slot |
| `I` in C, two colours | C | G | E | D | A | D | A | F (passing) |
| `I` in C, one colour | C | G | E | D | E | D | F (passing) | C |

The two example rows are `voiceChord('I', 'C', 2)` and `voiceChord('I', 'C', 1)`: no chord before and no draws, so
the front in the recipe's order and each back slot its group's first pick. In a song the same chord's slots move with
its draws and the chord before it.

- **Slots 0 to 4 are the front:** the recipe's five tones, in the recipe's order unless the song drew another
  ([The slot order](#the-slot-order)). Slots 0 to 2 are the skeleton a tune leans on (`NOTE_INDEX_WEIGHTS` in
  `melodyGenerator.ts` gives them 70 % of a weighted pick).
- **Slots 3 and 4 are the colours.** At one colour slot 3 takes the first and slot 4 repeats the third (or fourth);
  at two both colours sound. So a chord has four distinct chord tones at one colour and five at two. The number is
  the section's band's (`COLOURS_BY_BAND`: low 1, mid 1 or 2, high 2; `coloursOf` in `songWalks.ts`): the mid band's
  one or two is drawn once a type a song on the type's walk stream, after its walk (`WalkedType.colourDraw`), so two
  mid choruses of a song match. An intro that plays the chorus's progression takes one whatever its band (the low
  band's, its plainer voicing); a connector takes the colours of the section it leads into; the ending chorus the
  chorus's draw at the outro's band. With no song, two (`NO_SONG_COLOURS` in `songForm.ts`).
- **Slots 5 to 7 are the back slots,** for colour and passing tones, and first for the notes the song's tune needs
  of the chord ([The back slots](#the-back-slots)).
- **Every slot is marked** chord tone or not (`BuiltChord.tones`, eight booleans): a passing tone is marked `false`,
  every other slot `true`. The chairs' ladder and the pitch step read the marks ([The ladder](#the-ladder)).
- **The name** is the root as spelt plus the quality's ending (`QUALITY_SUFFIX`): none for major, `maj7`, `m7`, `7`,
  `7b9`, `sus`. So `ii7` in A is `Bm7`, `bVI` in C is `Abmaj7`. The name moves with neither the colours nor the
  order: `I` in C is `C` at one colour and at two, root first or fifth first.

## The slot order

Crawford, 2026-12-09 (plan Task 36a): "the intervals don't need to always be in exactly the same order. in fact, a
little variation on those notes is probably a good thing, make it feel less like an arpeggiator. the first two should
change the least." So each chord's front is laid in an order its song draws (`BuiltChord.order`, a permutation of 0 to
4: slot i plays the recipe's slot `order[i]`).

- **`slotOrder(role, key, colours, draws, odds, before?)`** reads a draw pair. Root and fifth swap (the fifth in
  slot 0) where the first is under `odds.rootFifth`; slots 2 to 4 take another order where the second is under
  `odds.upper`. The odds are `SLOT_ORDER_ODDS` (`rootFifth` 0.15, `upper` 0.4, first cuts, kept at Gate R4, his to
  strike at Gate L), handed in by `chordOf`, so the module reads no constants for it.
- **The shared note is favoured** (his second note, the same day: "if a note is shared between chords it should be
  favored for the switch so the same robot plays the same note twice"). Of the five other orders of slots 2 to 4,
  the one that keeps the most of the chord before's notes in the slots that held them (slot for slot, by pitch
  class, slots 2 to 4 only) is taken; orders that keep as many are picked evenly on the same draw, and with no chord
  before all five are. From C major (`C G E D A`) G's upper slots lay `E B A`, keeping C's E and A in place:
  `G D E B A …`.
- **`voiceChord(role, key, colours, before?, order?)`** lays the front in `order`; with none, the recipe's
  `[0, 1, 2, 3, 4]`. `voiceChord('I', 'C', 2, undefined, [1, 0, 2, 3, 4])` is `G C E D A D A F`. No order moves the
  back slots, the name or the marks: the back slots are picked from the front's tones, not its slots.
- **The draws are on the song's own stream,** `<world>:song:<place>:order:<source>` (`orderDraws` in
  `songWalks.ts`), one pair a chord in playing order, so no walk, colour, key, pass or join draw moves. The source is
  a section type, so every section of a type plays its orders; a copy draws on its source's (the intro that plays the
  chorus's on the chorus's, the outro that plays the section before on that section's type's); a connector on its
  join's `<from>-<to>`, a pinned connector on its type's. A copy takes its source's draws, not its orders: where it
  sits at other colours, or leaves another chord, the same draws can pick another upper order.
- **Over the grid** (121 worlds, songs 0 to 4, Task 36a): root and fifth swapped on 0.146 of chords, slots 2 to 4
  reordered on 0.394; 54 % of the reorders keep a note of the chord before in its slot; 22 % of all front slots play
  another note than the recipe's order would. So a melody's index 0 is the root most of the time, not always
  ([MELODY_SYSTEM.md](MELODY_SYSTEM.md#note-selection)).

## The back slots

Crawford, 2026-12-09 (plan Task 38a), on the voice-led back slots of Task 34 gathering onto one note: "i didn't want
5 - 7 to be all the same note, i meant if 5 was E in the previous chord and a C chord is next, it's ok to sometimes
have E at index 5 for the C chord ... then the remaining numbers just get the remaining notes as usual but jumbled a
bit." Slots 5 to 7 are **for colour and passing tones**, root, third and fifth allowed but not needed.

`voiceChord(role, key, colours, before?, order?, back?, reserve?)` lays them in three steps on `back` (`BackDraws`: three
pairs, one a back slot, its keep draw and its pick draw):

0. **Reserved, first.** `reserve` is the pitch classes the chord's song's tune needs of it (`tuneNeeds` in
   `tuneMaker.ts`; `specs/THE_PITCH_WALK.md` §1.6, the rule in one line: the back slots play the tune's notes, then are
   kept and picked as today). The reserve's notes that are not front tones at the chord's colours are laid into slots
   5, 6 and 7 in the reserve's order, none twice; a step scale has at most three of them that the front lacks, so they
   always fit. Each is spelt as a passing tone is (by its degree in the key on a chord the key owns, by its interval on
   a borrowed one, the plain name where that is not clean) and marked `false` in `tones`, so the ladder and the pitch
   step pass it by. **At one colour** the second colour, a recipe tone the front leaves out, is laid with the recipe's
   spelling and marked `false` too, so a chord at one colour still has four chord tones. A reserved slot ignores its
   draw pair: slot 6 keeps and picks on `back[1]`, slot 7 on `back[2]`, so no pair shifts and the chord streams stay as
   they are. A reserved note counts as held, so it is never kept or picked again. **Two reserved notes may both rub** (the
   tune wins over "up to one half step rub"); a reserved note that rubs is the chord's one rub, so no pick after it rubs.
   **A pick never rubs a reserved note** (ruled 2026-12-18): a passing tone a half step from a reserved note is not
   picked, whether or not the reserved note itself rubs the front. **Who has a reserve:** a verse, chorus or bridge
   (the ending and the doubled chorus included) from its own tune; an intro that plays the chorus, only where its key
   and roles are the chorus tune's (a pin that rewrites the chorus's tune leaves it none); an outro that plays the
   section before, from that tune relanded on its own chords; never a connector, nor an intro or outro on a walk of its
   own. Every note of the tune is a note of its chord's step scale (seven notes, six on a sus), so a chord's reserve is at
   most three: the front holds four of the scale's notes at the least ([the spec's §1.6](specs/THE_PITCH_WALK.md)). No `order` moves a reserved slot. The chord names the slots it laid
   in `reserved` (`[5, …]`, on `BuiltChord`, `src/types/song.ts`); with no reserve it has no `reserved` key and is today's chord exactly.
1. **Kept,** slot by slot (5, 6, 7, the slots not reserved), where a chord before is given: a slot whose keep draw is under
   `BACK_KEPT_ODDS` (0.5, his "half the time") keeps the note the chord before held in that slot, where that note
   is, by pitch class, one of the new chord's own front tones and no slot has kept it already. It is spelt as the
   new chord spells it. So a passing tone of the chord before is kept only where the new chord has it as its own.
2. **Picked,** each slot not kept, in turn: from the first group with a note left that no back slot holds yet, the
   one its pick draw lands on (`floor(draw × left)`, an even pick). The groups, in order: **the colours it plays**
   (slot 3's tone, and slot 4's at two colours: a chord at one colour never plays its second), **its passing tones**
   (below), then **its root, fifth and third** (or fourth). No note twice in slots 5 to 7; a chord's own four or five
   notes never run out for three slots.

With no `back` nothing is kept and each pick is its group's first: `voiceChord('I', 'C', 2)` is `C G E D A D A F`
(the colours D and A, then the passing tone F) and at one colour `C G E D E D F C` (the colour D, the passing tone F,
then the root, since the other passing tone, B, would be a second rub).

- **The draws** are on the song's own stream `<world>:song:<place>:back:<source>` (`backDraws` in `songWalks.ts`),
  one set of three pairs a chord, its source as the slot order's.
- **A section's cycle.** A section's first chord keeps from its last, which was itself led, through the rest, from
  the first. `chordsOf` (`songWalks.ts`) voices the chain from a first chord with no chord before, leads the first
  again from the last, and goes round until the first comes back as it went in, front and back; the first is then
  the one led from the last. A cycle whose keeps or orders keep turning never settles: its first chord is voiced as
  with no chord before (nothing kept, its order and picks on its draws alone), the rest led from it. At Task 38a, 23
  of the grid's 2,110 drawn sections (1.1 %) never settled. A connector's first chord keeps from the chord it leaves;
  a pinned progression's first from the chord before it in the song.
- **Over the sweep's worlds** (Task 40, the `bV7` strike): of the 27,908 back slots whose note before the new chord
  has, 17,292 play it again (62.0 %): the keep's half and the picks that land on it besides.
- **Over the sweep's worlds after `reserve`** (Task 12, 2026-12-18, on `812d8a28`; 103 worlds, 458 songs): The chord sweep has
  40,377 back slots, 4,659 reserved; the tune sweep's sung sections have 4,659 reserved of 33,105 (14.1 %). Chords by reserved count: 6,943 with
  none, 3,537 with one, 543 with two, 12 with three. 285 chords have two reserved rubs; 843 have a reserved second
  colour at one colour. Of the 24,540 unreserved back slots whose note before the chord has, 14,847 play it again
  (60.5 %). Task 40's 62.0 % counted every back slot, reserved ones too, so the two are not the same count.

### Passing tones

Crawford, 2026-12-09 (plan Tasks 38b and 38c): slots 5 to 7 "for more color and passing tones"; "avoid notes that
are specifically removed, like the third in a sus. Otherwise, up to one half step rub is fine per chord. obvs no tones
that break the color like an Eb in a C major chord"; and, on Task 38b's count of passing tones off the key, "keep
passing tones in the key for diatonic chords".

- **The scale a chord passes on** is `passingScale(quality, rootPc, key)`: the key's major scale where the chord is
  **diatonic** to it (every one of its five recipe tones in the key: `I`, `Isus`, `ii7`, `iii7`, `IV`, `V`, `V7` and
  `vi7`), else its own scale (`chordScale`, the wrong-note guard), seven pitch classes in order up from the root.
- **Its passing tones** are that scale's notes that are none of its recipe's five tones (so a chord at one colour
  never plays its second colour as one) and none its quality takes out (`TAKEN_OUT`: `sus` takes out the major
  third). In C: `I` passes on F and B, `Isus` on B, `ii7` on E and B, `iii7` on F and C, `IV` on B and E, `V` on C
  and F, `V7` on C and E, `vi7` on B and F; `bVII` (borrowed, its own B♭ major) on E♭ and A.
- **One rub at most.** A rub is a passing tone a half step from one of the chord's own notes at its colours; once one
  is picked, a pick skips any other. No chord's two passing tones sit a half step apart. `V` at one colour (`G D B
  A`) is the one diatonic chord whose second passing tone rubs nothing, so it plays two, `G D B A B A C F`, as
  borrowed `bVI` does at one colour.
- **Marked `false`:** the ladder and the pitch step pass it by, and a melody's index 5 to 7 plays it.
- **Spelt** from the root's letter: a diatonic chord's by its degree in the key counted from the root's (`IV`'s
  passing B in C, not C♭), a borrowed chord's by its interval, as its own tones are; where that is not clean (a double
  accidental, or one of C♭ F♭ E♯ B♯) the key side's plain name. `III7`'s flat thirteenth keeps its flat beside sharps,
  as its flat ninth does (`D7b9`'s B♭ in B♭).
- **Over the sweep's worlds** (Task 40, the `bV7` strike): 8,923 passing tones in 8,577 of 13,459 chords (63.7 %);
  390 of them (4.4 %) off the key's major scale, every one a borrowed chord's (`bVII`, `bVI`, `bIII`, `VI`). At Task
  38c, with `bV7` in the table, it was 749 (8.1 %).
- **Over the sweep's worlds after `reserve`** (Task 12, on `812d8a28`): 11,248 passing tones in 9,989 of 13,459 chords
  (74.2 %), up from 63.7 %. The sweep counts every slot marked `false` as a passing tone, and a reserved note is marked
  `false` (the second colour at one colour too), so the reserved notes are counted as passing tones; that is most of the
  rise, but it is not measured: the sweep does not separate reserved from picked passing tones, no run of this tally
  sits before the switch, and a pick no longer rubs a reserved note, which also moves which passing tones are picked.

## Spelling

All five recipe tones are spelt together by `spellChord` (the spec's §1.10), so a chord's spelling and its name are
the same at either number of colours:

- **From the root.** The root's letter, then each tone by its letter step from the root (the ninth and the flat
  ninth a step, the third two, the eleventh three, the fifth four, the sixth five, the seventh six), the accidental
  following: a third above B is D#, a third above Bb is D, a flat ninth above E is F.
- **A black-key root** is spelt flat (`Db Eb Gb Ab Bb`) and sharp (`C# D# F# G# A#`). The spelling with no double
  accidental and none of `Cb Fb E# B#` wins; when both are clean, the key's side decides: the sharp keys G, D, A, E and
  B spell sharps, the rest and C flats. So `I` in Gb has the front `Gb Db Bb Ab Eb`, `vi7` in A is `F#m7`
  (`F# C# A E B`) and `I` in E `E B G# F# C#`.
- **When neither is clean** (a dominant 7 on D flat or C sharp: Db7 holds Cb, C#7 holds E#; and `III7`'s 7♭9 on C♯,
  D♯ or G♯, whose flat spellings hold a double flat and sharp ones an E#, F## or B#), the key's side is taken and each
  awkward name is given its plain one: `V7` in Gb is `Db7`, `Db Ab F B Eb`; `II7` in B is `C#7`, `C# G# F B D#`; `III7` in A is `C#7b9`, `C# G# F B D`, in B `D#7b9`, `D# A# G C# E`, and in E `G#7b9`, `G# D# C F# A`.
  This is the plan's fill-in (Task 24); Gate R3 kept it.
- **One kind of accidental a row, but a flat ninth,** as the sweep's `spelling` check holds. A flat ninth over a
  sharp third keeps its flat, as it is written: `III7` in F is `A7b9`, `A E C# G Bb`, and in Bb `D7b9`, `D A F# C Eb`
  (Gate R3, Task 31), whose passing flat thirteenth `Bb` keeps its flat too. `pitchClass` reads either spelling, so a
  `B#` names a chord on C wherever a class is compared.
- **A back slot** takes the name its tone has in the front, a kept note the new chord's spelling; a passing tone is
  spelt as above.

## API

**File: `src/engine/harmonySystem.ts`** — every function is pure:

```typescript
// Exactly 8 note-name strings (no octave digit) per chord: voiceChord's eight slots.
export type EighthNotes = [string, string, string, string, string, string, string, string];

// A note name's pitch class, 0 (C) to 11 (B): its letter, raised a semitone per `#`, lowered one per `b`.
export function pitchClass(name: string): number;

// A chord's tones spelt from its root (§1.10): `intervals` are semitones above `rootPc` (past the octave reads as
// within it: 14 the ninth). One name per interval, in their order.
export function spellChord(rootPc: number, intervals: readonly number[], key: KeyName): string[];

// The seven pitch classes of a chord's scale, in scale order from the root (§1.9): major for major, major 7 and sus;
// dorian for minor 7; mixolydian for dominant 7; phrygian dominant for dominant 7 flat 9.
export function chordScale(quality: Quality, rootPc: number): number[];

// The scale a chord's passing tones are drawn from (Task 38c): the key's major scale, ordered up from the root, where
// every recipe tone is in the key; its own chordScale where it is borrowed.
export function passingScale(quality: Quality, rootPc: number, key: KeyName): number[];

// The notes a quality takes out, semitones above the root: never a passing tone. `{ sus: [4] }`.
export const TAKEN_OUT: Readonly<Partial<Record<Quality, readonly number[]>>>;

// A recipe tone's name.
export type ToneName = 'root' | 'fifth' | 'third' | 'fourth' | 'seventh' | 'ninth' | 'flat ninth' | 'sixth' | 'eleventh';
export interface ChordTone { pc: number; name: ToneName; }

// The five tones of a quality's recipe on `rootPc`, in the recipe's order: root, fifth, third (or fourth), the first
// colour, the second. Every chord tone voiceChord plays is one of them; the sweep reads a slot's reason from them.
export function chordTones(quality: Quality, rootPc: number): ChordTone[];

// A chord name's ending by its quality: '', 'maj7', 'm7', '7', '7b9', 'sus'.
export const QUALITY_SUFFIX: Readonly<Record<Quality, string>>;

// A back slot's draws: one pair a slot, 5 to 7, its keep draw then its pick draw, each 0 to 1.
export type BackDraws = readonly (readonly [number, number])[];

// Eight notes for `role` in `key` by its quality's recipe at `colours`: the front in `order` (the recipe's with
// none), the back slots kept from `before` and picked on `back` (nothing kept, each group's first, with none), and
// the marks (a passing tone false). `from` is the caller's. Throws on a role the table lacks.
// `reserve` (the tune's needs, §1.6) is laid first into slots 5 to 7, marked false, and named in `reserved`; empty or
// absent, the chord is today's.
export function voiceChord(
  role: string,
  key: KeyName,
  colours: 1 | 2,
  before?: Pick<BuiltChord, 'notes'>,
  order?: readonly number[],
  back?: BackDraws,
  reserve?: readonly number[],
): Omit<BuiltChord, 'from'>;

// The order a chord lays its front in, on its draw pair (Task 36a): root and fifth swapped under `odds.rootFifth`;
// slots 2 to 4 in another order under `odds.upper`, the one keeping the most of `before`'s notes in place.
export interface SlotOrderOdds { rootFifth: number; upper: number; }
export function slotOrder(role: string, key: KeyName, colours: 1 | 2, draws: readonly [number, number],
  odds: SlotOrderOdds, before?: Pick<BuiltChord, 'notes'>): number[];

// A neighbour in the palette (the melody journey's pitchStep): `pitchStep` places from palette[noteIndex] through the
// palette's distinct pitch classes, C to B, the octave carried across the ends. A result outside `octaveRange` takes
// the opposite step; if that leaves too, the note itself. With `tones`, the classes are the chord tones' alone.
export function stepInPalette(palette, noteIndex, octave, pitchStep, octaveRange?, tones?): SteppedNote;

// A chord's ladder (the company melody, roadmap 99): the slots of its distinct chord-tone pitch classes, lowest to
// highest from C, each the first slot that holds it. With `tones`, a slot marked false is never a rung.
export function chordLadder(palette: readonly string[], tones?: readonly boolean[]): number[];
```

**The caller that builds a song's chords** is `chordOf(role, key, colours, before?, draws?, back?, reserve?)` in
`src/engine/songWalks.ts`, which picks the slot order (`slotOrder` with `SLOT_ORDER_ODDS`, led from `before`'s
notes), calls `voiceChord` with the chord's reserve and adds the move the chord came from (`from`: `vi7 → IV`, or
`first pick`). Every chord a song holds is built through it: a section's chords (`chordsOf`: each led from the one before, the first from the
last, the cycle), a connector's (the first from the chord it leaves), and, with no song, `I` in C at two colours
(`chordAt` in `songForm.ts`). The sweep calls `voiceChord` once more, only to name the chord two keys share.

**Which chord a measure plays** is `chordAt(song, measure, env)` in `src/engine/songForm.ts`
([SONG_SYSTEM.md](SONG_SYSTEM.md#the-chord)). The measure is the never-wrapping count from the transport's tick 0, the
`measure` of a `MusicPosition` ([BEAT_CLOCK.md](BEAT_CLOCK.md#the-music-position)).

## The ladder

**The ladder is what a chair walks.** `chordLadder(notes, tones)` gives the slots of the chord's distinct chord-tone
pitch classes, lowest to highest from C, each the first slot that holds it: four rungs at one colour, five at two.
`I` in C at two colours, `C G E D A D A F`, is C D E G A at slots 0 3 2 1 4 (the passing F is no rung). A company's
chair sings its lead's note moved a few rungs up or down the measure's ladder, octave on octave inside its own range
(`chairSlot` in `src/engine/companySeats.ts`; [MELODY_SYSTEM.md](MELODY_SYSTEM.md#a-chairs-part)).

- **Built from chord tones only** (the spec's §1.9): with the chord's `tones` handed in, a slot marked `false` (a
  passing tone) is never a rung, and a class only such a slot holds is not on the ladder. `stepNotes`
  hands the measure's `tones` from `chordAt` through `entriesForStep` and `chairEvents` to `chairSlot`. With no mask
  every slot counts. A lead on a marked slot counts from the chord tone next to it in the chair's direction.
- **The pitch step reads the mask too** (Task 35, placed there at Gate R3): `stepInPalette` with `tones` walks the
  chord tones' classes alone, so a robot's `pitchStep` never lands on a passing tone. A note on a
  marked slot steps from the chord tone next to it in the step's direction (one up from F♯ over F A C G is G, one
  down F); a note written there with no step plays it. `stepNotes` and `leadSounding` (`companySeats.ts`) hand the
  mask in.
- `stepInPalette` and a chair's move count the same rungs: `stepInPalette` from a slot by `pitchStep`, a chair from
  the lead's sounding rung by its interval. Both give slots of the chord: no letter is stored.

## A tune's note and its slot

Roadmap 103's tune ([MELODY_SYSTEM.md](MELODY_SYSTEM.md#the-tune-roadmap-103), [the tune
sheet](reference/TUNE_SHEET.md)) is written on paper before any section is voiced, so it cannot name slots: two
sections of one type can lay their front slots in other orders and keep other back slots. Roadmap 104 (the pitch walk,
[the spec](specs/THE_PITCH_WALK.md)) writes it on each chord's **step scale** (`stepScale` in
`src/engine/tuneMaker.ts`: the chord's passing scale less the notes its quality takes out, seven notes, six on a sus),
a note a **degree** of that scale and an octave, and gives every chord a say in what it holds: the notes the song's
tune needs of a chord that its front slots lack are its **reserve** (`tuneNeeds`), laid first in its back slots
([the back slots](#the-back-slots)). Each section then reads the tune on its own built chords (`ideaOnChords`, and
`tuneBar` for a bar, in `src/engine/tuneBars.ts`):

- **A note** becomes the **first slot of its chord that holds its pitch class**, in the octave its height gives. A
  core tone (the first four of `chordTones`: root, fifth, third or fourth, first colour; `coreTones`) is in the
  recipe's front slots, so every voicing holds it. A step-scale note the front slots lack (the second colour at one
  colour, a passing note) is a reserved slot of its chord, laid in its back slots, marked `false` in `tones` as a
  passing tone is. So every note of the tune is a slot of
  its chord in every section of its type, wherever its slot order lays the rest, and the tune is the same notes
  each time. A note no slot holds would not be sung and the note before would not lengthen to cover it; the tune
  sweep's `slot` check lists one, and finds none. A passing note is a step of the scale the tune walks, reserved like any
  other.

The counter-melody ([MELODY_SYSTEM.md](MELODY_SYSTEM.md#the-counter-melody)) is read the same way: `counterBar` hands
`counterOf`'s notes, all core tones, to the same reader, so each becomes the first slot of its
chord that holds its pitch class. The harmony is the other added part and is read differently: it is a chair's move
along the chord's chord tones (`chairEvents` with `tones`), never a passing tone.

What plays is still a slot number of the chord of the measure the note sounds in (`chordAt(...).notes[noteIndex]`):
no letter is stored or handed on.

## Worked examples: the old twelve rows

Until the recipe slice the chords were the stepping stone: twelve hand-written rows in C, read as roles and moved to a
key. The rows are gone from the code; here is each one beside what `voiceChord` builds for its role in C with no
chord before and no draws (the front in the recipe's order; the back slots the colours, then the first passing tone,
in brackets, then the root), run on `feature/chord-dial` at Task 38c (2026-12-09). Where the recipe and a row differ,
the recipe is the rule now.

| Row | The row, as written | Role in C | One colour | Two colours | What moved |
|---|---|---|---|---|---|
| 0 | C (major 9) `C G E D B C E G` | `I`, `C` | `C G E D E D (F) C` | `C G E D A D A (F)` | The major seventh B is no colour of the major recipe: at two colours the sixth takes its slot, a C 6/9, not a C major 9; B is a passing tone, played where F is not |
| 1 | C sus (F over C) `C G F D A C F F` | `Isus`, `Csus` | `C G F D F D (B) C` | `C G F D A D A (B)` | The fourth F no longer doubles in the back slots; the passing tone is the seventh, B (the third, E, is taken out) |
| 2 | D minor 7 `D A F D A C F D` | `ii7`, `Dm7` | `D A F C F C (E) D` | `D A F C G C G (E)` | The seventh C moves to slot 3; two colours add the eleventh G |
| 3 | G7 over F `F G B D G D G G` | `V7`, `G7` | `G D B F B F (C) G` | `G D B F A F A (C)` | No slash chord: the bass is the root, the F is the first colour |
| 4 | G (add 9) `G D B A B D A G` | `V`, `G` | `G D B A B A (C) (F)` | `G D B A E A E (C)` | The row is the major recipe at one colour, back slots apart; at one colour its second passing tone, F, rubs nothing, so it plays both |
| 5 | A minor 11 `A D C G E C A E` | `vi7`, `Am7` | `A E C G C G (B) A` | `A E C G D G D (B)` | At two colours the same five notes, an A minor 11, in the recipe's slots |
| 6 | B♭ (6/9) `Bb D C G F C Bb F` | `bVII`, `Bb` | `Bb F D C D C (Eb) Bb` | `Bb F D C G C G (Eb)` | At two colours the same five notes, a B♭ 6/9; borrowed, it passes on its own scale's E♭ |
| 7 | B♭ sus (E♭ over B♭) `Bb Eb C G F D Bb Eb` | none | | | No role in the table plays it |
| 8 | A♭ (major 7, sharp 11) `Ab Eb C G Ab D Ab Eb` | `bVI`, `Abmaj7` | `Ab Eb C G C G (Db) (F)` | `Ab Eb C G Bb G Bb (Db)` | The sharp eleven D is in no recipe: the ninth B♭ is the second colour |
| 9 | D♭ (major 7) `Db F C Ab Bb Db Ab F` | `bIII`, `Eb` | `Eb Bb G F G F (Ab) Eb` | `Eb Bb G F C F C (Ab)` | The stone moved the row to E♭; `bIII` is a major chord, so its colours are the ninth and the sixth |
| 10 | B9 `B F# D# C# A B D# F#` | none | | | No role in the table plays it |
| 11 | E7, altered `E C G# D Bb E G# B` | `III7`, `E7b9` (Gate R2, R3) | `E B G# D G# D (A) E` | `E B G# D F D F (A)` | No role played the row on the stone. `III7`, added at Gate R2, had its own stone row with a flat nine last (Crawford's "for now"); the recipe took it to a plain ninth, and Gate R3 gave the flat nine back as `dominant7b9` (Task 31). The row's B♭ (a sharp eleven) is in no recipe |

The roles no row held, as the recipe builds them in C, one colour / two: `iii7` `Em7` `E B G D G D (F) E` / `E B G D
A D A (F)`; `IV` `F` `F C A G A G (B) F` / `F C A G D G D (B)`; `VI` `A` `A E C# B C# B (D) A` / `A E C# B F# B F#
(D)`; `II7` `D7` `D A F# C F# C (G) D` / `D A F# C E C E (G)`.

## Chords by section

```typescript
// chordAt → chordInSection → chordPlaceIn → placeIn (tuneBars.ts): worked out on every call from the song and the
// measure — never stored, never incremented. A pass is the holds in it × the hold bars; each chord takes its length
// × the hold of them in turn (its length 1 where none is written, as none is yet).
let bar = Math.max(0, measure - laid.start) % (holdsIn(section) * laid.hold);
const lengths = chordLengths(section);
let chord = 0;
while (bar >= lengths[chord] * laid.hold) {
  bar -= lengths[chord] * laid.hold;
  chord += 1;
}
// section.chords[chord] plays; `bar` is the bar inside it, counted from its first.
```

- **Every section starts on its first chord,** and a pass starts it again.
- **A hold is the section's:** 1 bar under 80 BPM, 2 from 80 to under 160, 4 from 160, read from the tempo
  on the section's first bar and kept to its last (`holdFor`, [SONG_SYSTEM.md](SONG_SYSTEM.md#a-sections-length-the-hold-and-the-passes)).
- **A chord lasts its length in holds** (roadmap 105, `Written.lengths`): one hold where no length is written, and
  none is written yet, so today every chord lasts one hold and the chord of a measure is the one it always was. From
  40 BPM up a chord lasts 3 to 6 seconds, the same eight notes on every bar of it. No length is drawn or sung yet:
  that is phase 5's (the audio overhaul's harmony phase;
  [SONG_SYSTEM.md](SONG_SYSTEM.md#a-length-on-every-chord-roadmap-105)).
- **A measure past the section playing** is read from the sections to come, laid out as the forecast lays them, so a
  note announced early and the first step of a new section get the same chord whichever runs first, the engine or
  the lifecycle's tick.
- **In a song's gap** the chord is the last one the song played. **With no song** (no locale) it is
  `I` in C at two colours, `C G E D A D A F`.

**Important:** the chord is a pure function of the song and the measure. A late or lost firing cannot leave the chord
out of step, and the chord changes on the bar's own first sixteenth, because the step reads its measure from its own
time. (Until docs/specs/ONE_MUSIC_CLOCK.md, a `2m` repeat swapped a stored palette and read BeatClock's last measure,
so the chord could change two measures late; backlog 82.)

**This is a different clock from the visual day/night cycle.** The chords advance with `Tone.Transport`'s measure
position — they move with musical tempo, not real time. Facade/window lighting (`Factory.tsx`,
`src/utils/lightingUtils.ts`) instead derives its position from real wall-clock elapsed time (`computeLocaleHour` in
`src/constants/time.ts`, scaled by a single fixed `DAY_DURATION_MS`). The two are **not synchronized** — a BPM change
changes how long a chord lasts but has no effect on the visual lighting cycle, and vice versa.

## Usage in Melody Playback

The melody tick reads its own position and hands it to `AudioEngine.processMelodyStep`, which turns the step into
notes with `stepNotes` (`src/engine/AudioEngine.ts`, abridged):

```typescript
// startMelodyPlayback: a 16n repeat on the sixteenth grid (start 0), registered before the transport starts.
transport.scheduleRepeat((time: number) => {
  const at = positionAt(time);          // { sixteenth, measure, step } of this callback's own time
  if (!at) return;
  AudioEngine.processMelodyStep(at, time);
}, '16n', 0);

// stepNotes(at: MusicPosition, time: number): one store read for the world (its robots, its key, its song).
const { roster, worldKey, song } = readWorld();
// The chord of the section the measure falls in, at the engine's own tempo, in the installed theme's song bands and
// under the `?pin=` read at boot: a company's chairs are moved on it (roadmap 99), along its chord tones only.
const { notes, tones } = chordAt(song, at.measure, { bpm: engineBpm(), worldKey, bands: currentSongBands(), pin: getSongPin() });
const { seats, parts, place } = readOn(at.measure, { roster, worldKey, song });
const events = entriesForStep(robotOf, worldKey, bpmTop, at, notes, seats, parts, place, tones);
events.forEach(({ robotId, event }) => {
  let pitchName = notes[event.noteIndex];         // e.g. 'C'
  let octave = event.octave ?? 4;                 // baked in at spawn
  if (event.pitchStep) ({ note: pitchName, octave } = stepInPalette(notes, event.noteIndex, octave, event.pitchStep, range, tones));
  // ... then AudioEngine.scheduleNote({ robotId, note: `${pitchName}${octave}`, ..., time: time + MIN_LEAD /* + humanize */ })
});
```

## Critical Rules

**✅ DO:**
- Store note indices (0-7) in robot melodies, and a key and roles in a written progression
- Build every chord of a song through `voiceChord` (by way of `chordOf`), from its role, key, colours, the chord
  before it and its song's draws
- Read the chord at playback time, for the measure of the note's own callback time (`positionAt(time)`), through
  `chordAt`, with the theme's bands
- Hand the chord's `tones` to anything that walks its notes (the ladder, the pitch step)
- Keep melodies immutable after spawn

**❌ DON'T:**
- Store literal pitch strings in melodies or progressions, or write a chord's notes by hand
- Keep a "current palette", or any other running count, beside the clock
- Read the measure from another tick's last value (`getCurrentMeasure()`) for a note's chord: that value belongs to
  whichever tick ran last
- Regenerate melodies or reschedule melody loops when the chord changes
- Use `setInterval` or `setTimeout` for anything musical

## Adding a quality

A new chord sound in a quality the recipe has is a **role** or a **move** in the roles table, not a voicing
([SONG_SYSTEM.md](SONG_SYSTEM.md#a-role-or-a-move), [the chord grammar's sheet](reference/CHORD_GRAMMAR_SHEET.md)):
every role is played in every key, and the recipe voices it.

A new **quality** (a minor triad, a half-diminished seventh) is a change to the recipe itself, and **Crawford is asked
first**: it widens what every chord may sound like. It touches, in order: the `Quality` type and the roles that take
it (`src/data/chordRoles.ts`); its row in `RECIPES` (five tones, the skeleton then two colours, each a semitone count
above the root with its `ToneName`), in `SCALES` (the scale its notes must stay in), in `QUALITY_SUFFIX` (its name's
ending) and, where it takes a note out, in `TAKEN_OUT` (never a passing tone), all in `harmonySystem.ts`; then
`harmonySystem.test.ts`'s every-chord sweeps and the chord sweep (`npm run sketch:chords`), whose `scale`, `tone`,
`name`, `distinct` and `passing` checks read the new rows. A tone name the type lacks is added to `ToneName`, and
with it to the sweep's slot reasons. Whether its chords pass on the key or on its own scale follows from its tones
(`passingScale`): nothing to add.

Roadmap 101's way, kept for the history (the catalogue, [spec](specs/THE_CATALOGUE.md) §1.3): Crawford wrote
progressions as chord names, and a name the table did not hold became a new row. Roadmap 102's walk slice read the
rows as roles in C and moved them to a key (the stepping stone); its recipe slice replaced the rows with the recipes.

## Index Safety

`stepNotes` looks the note name up with `notes[event.noteIndex]`. An index with no name (outside 0..7) is skipped
with a `devWarn`, and the step's other events still play: each event is read inside its own `try/catch`. Every chord
`voiceChord` builds has eight names; it throws on a role the roles table lacks, and every role a walk, a connector or
a pin hands it is one the table holds (a pin's unknown role is dropped with a warning, [SONG_SYSTEM.md](SONG_SYSTEM.md#the-pin)).

## Testing

`harmonySystem.test.ts` holds the recipe on every chord the app plays: each role in every key at one and two colours
(the `VOICED` list at its head). `voiceChord`: the worked voicings (`I` in C at both colours, `ii7` in A, `Isus`,
`III7` as `E7b9` in C and `A7b9` in F), each quality's first colour in slot 3, the other dominant 7s on the plain
ninth, the name from the spelt root, the same root at either colour count, a role the table lacks thrown. **The back
slots** (Task 38a): the defaults, the keeps on their draws and the picks colours first, over every role in every key
at both colours, led and not, on draws across the range (none twice, the kept share near `BACK_KEPT_ODDS`). **Passing
tones** (Tasks 38b and 38c): in the scale, off the recipe, not taken out, at most one rubbing, marked, spelt cleanly; a
diatonic chord's in its key and a borrowed chord's in its own scale. **The slot order** (Task 36a): an order read,
the front a permutation of the recipe's, nothing else moved; `slotOrder`'s odds, its even pick and its shared-note
pick. `spellChord`: the spec's cases (G♭ major, F♯ minor 7, the white roots, a tie by the key, C a flat key, no double
accidental, the ninth's and eleventh's letters, the flat ninth's, the key side when neither is clean), and one kind of
accidental a row but a flat ninth. `chordScale`: dorian, major, mixolydian and phrygian dominant, and a root past B.
`chordTones`: each quality's recipe in order. `chordLadder`: four or five rungs on every voiced chord, a class held
twice, two spellings of one class, and the chord-tone mask (a marked slot is never a rung, every slot true is no
mask). `stepInPalette`: its steps, its octave carries and the range's turn, on every voiced chord, and with the mask
(a step from a marked slot, no landing on one over every voiced chord). `chordWalk.test.ts`: `III7` heard
as a dominant 7, a built chord and a written progression through a JSON round trip. The chord sweep
(`src/systems/chordSweep.test.ts`) reads every slot's reason off its note and checks a song's chords on fixtures and
over the grid ([SONG_SYSTEM.md](SONG_SYSTEM.md#the-runs-and-the-gates)).

`processMelodyStep` and `stepNotes` take a `MusicPosition`, so a test plays any measure and step directly, with no
transport (`src/engine/AudioEngine.test.ts`'s `atStep(step, measure)` helper builds one); a note is pitched from the
section's chord and the first step of a new section from its first chord.

**Debug display:** with `?debug` on, the overlay's song line shows the section and its hold, and the chord line under
it the chord playing: its place in the section's chords, the section's type and key, the role and its name and the
eight notes, as `chord 2/6 · verse in G · IV C · C G D E E G D E` (Kryndara's song 1)
([SONG_SYSTEM.md](SONG_SYSTEM.md#seeing-it-the-debug-line)). On the dev server `?pin=` plays a
typed written progression where it is asked for, `pin=verse:A:vi7-ii7-V-I` ([SONG_SYSTEM.md](SONG_SYSTEM.md#the-pin)).
From the console:
```typescript
import { getCurrentMeasure } from '../engine/beatClock';
import { chordAt } from '../engine/songForm';
const chord = chordAt(locale.song, getCurrentMeasure(), { bpm, worldKey, bands });
console.log('Its chord:', chord.role, chord.name, 'its notes:', chord.notes, 'its chord tones:', chord.tones,
  'its order:', chord.order);
```

## Performance

- `chordAt` hands back its own copy of the notes (safe, no mutation risk): one array of 8 strings per melody step,
  about 1.5 µs a call read one world at a time, as the app plays (twice the recipe slice's, Gate R4); the back slots
  kept, picked and passing added about 13 % in Task 20's loop of 121 worlds (Task 38b's pair)
- `chordAt` steps the song from the section playing; it lays a section out only for a measure past it. The chords
  are voiced once a song, when `songOf` works it out (memoised per world, theme and pin, up to `SONG_MEMO_MAX` songs):
  about 2.1 ms for a world's opener and setlist at Task 38, 2.6 times the recipe slice's (the slot order added about
  45 % to a song in Task 36a's own pair; the dial, the cycles and the bridge column, since struck, the rest), and
  about 15 % more with Tasks 38a and 38b
- `voiceChord` spells a role's front once a key and colours (`FRONTS`, at most the roles × twelve keys × two)
- No callback of its own on the transport, and no iteration over robot arrays when the chord changes

## Integration with Melody System

Robots generate melodies at spawn. Each event stores the note index *and* a concrete octave:
```typescript
// Declared once, in types/Robot.ts.
interface MelodyEvent {
  id: string;
  startStep: number;   // 1..16
  length: NoteDuration; // '32n'|'16n'|'8n'|'4n'|'2n'|'1n'|'2m'|'4m' (types/Robot.ts) — melody generation only ever produces '16n'|'8n'|'4n'|'2n', but the field's type is the full union
  noteIndex: number;   // 0..7 ← a slot of the chord's eight
  octave: number;      // concrete octave assigned at spawn time
}
```

At scheduling time, `note = chordAt(song, measure, env).notes[event.noteIndex] + event.octave` (e.g. `"C" + 4 =
"C4"`), `measure` the note's own. Slot 0 is the chord's root unless its song swapped root and fifth for it (about one
chord in seven), slots 1 and 2 its fifth and third unless swapped or reordered; slots 5 to 7 its colours, its passing
tones and its kept notes. So a tune keeps its shape across chords while the pitch classes change, with a little
variation from chord to chord; the octave register stays as the robot was born with.

The melody event never changes—only the chord its measure reads.
