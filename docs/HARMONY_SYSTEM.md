# Harmony System Guide

The Harmony System is **the voicing recipe**: how a chord's eight notes are built from its role, its key and the
number of colours it takes, and the helpers a note and a chair read those notes with. All of it is pure and lives in
`src/engine/harmonySystem.ts`. Which chord a measure plays is the song form's: the section the measure falls in has a
written progression, a key and roles, and each role in that key is one chord built by the recipe
([SONG_SYSTEM.md](SONG_SYSTEM.md), roadmap 102, the chord grammar). Every section starts on its first chord, and a
chord lasts the section's hold: 1, 2 or 4 bars, by the tempo on the section's first bar.

**Status (roadmap 102, the recipe slice, the plan's Tasks 24 to 30 on `feature/chord-recipe`).** Every chord is built
by `voiceChord` from its role, its key and its colours ([the spec](specs/CHORD_GRAMMAR.md)'s §1.9 and §1.10). The
twelve-row chord table, the stepping stone that moved its rows to a key (`stoneChord`, `transposeRow`) and the row
reads (`chordRow`, `CHORD_ROW_COUNT`, `HARMONY_PALETTES`) are gone from the code (Task 26); the rows survive below
only as [worked examples](#worked-examples-the-old-twelve-rows). Three parts of §1.9 wait for later tasks, each said
where it applies: the dial's colours (Task 33: until then every chord takes two colours, the intro that plays the
chorus one), the back slots led from the chord before (Task 34: until then plain root, third, fifth), and the bridge
tones on a chord's last bar (Task 35: until then every slot is a chord tone). The recipe is Gate R3's to read; a
strike is an edit to the recipe table.

**This is a distinct clock from each locale's own visual day/night cycle** (a flat, universal `DAY_DURATION_MS`
real-world duration, wall-clock-driven from that locale's own `dayStartTimestamp`, see `src/constants/time.ts`). The
two are deliberately decoupled: a locale's visual lighting always completes a day in that fixed real-world duration
regardless of tempo, while the chords move with musical measures. See "Chords by section" below.

## Purpose

Robots do not store literal note strings in their melodies. Instead, they store **note indices (0-7)** that map into
an 8-note chord. The chord is worked out from the measure a note sounds in, each time a note is scheduled
(`chordAt(song, measure, env).notes`), so melody events stay stable while the harmony moves, and every note plays the
chord of its own measure. A written progression stores a key and roles and a section its written progression, never
a letter; a chord's eight notes are built when the song is, never written by hand, saved or linked (CLAUDE.md's
Melody Logic, reworded as the spec's §1.16 at Gate R2, Q13). Nothing holds a "current palette": there is no harmony
repeat and no module state (docs/specs/ONE_MUSIC_CLOCK.md §4.3).

## Core Concept

```
Robot Melody: [2, 0, 5, 3, ...]  (note indices, immutable)
                ↓  ↓  ↓  ↓
Chord:        ['C', 'G', 'E', 'D', 'A', 'C', 'E', 'G']  (note names, no octave — chordAt(...).notes: I in C at two
                                                        colours, the chord the measure's section plays there)
                ↓  ↓  ↓  ↓
Per-event octave: [4,  4,  4,  3,  ...]  (concrete octave stored on each MelodyEvent at spawn)
                ↓  ↓  ↓  ↓
Actual Playback: E4, C4, C4, D3, ... (note name + event octave combined at scheduling time)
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
| `dominant7` | `V7`, `bV7`, `II7` | root · fifth · third | the seventh | the ninth | mixolydian on the root |
| `dominant7b9` | `III7` | root · fifth · third | the seventh | the flat ninth | phrygian dominant on the root (E F G# A B C D for E7♭9) |
| `sus` | `Isus` | root · fifth · fourth | the ninth | the sixth | the major scale on the root |

"Add 9" and "6/9" are the major recipe at one and two colours. Every tone of every recipe is in its quality's scale,
so no chord holds a note off its own scale. The one altered chord is `III7`'s: its flat nine, written by hand on the
stepping stone at Gate R2 "for now", came back as a quality of its own at Gate R3 (Crawford, 2026-12-08; plan Task
31), so `III7` in C is `E7b9`, `E B G# D F E G# B`. At one colour it is the plain `E B G# D G# E G# B`: the flat
ninth is its second colour.

**The walk hears a dominant 7 flat 9 as a dominant 7** (`heardAs` in `chordWalk.ts`): the flat nine is the recipe's
colour, not a different chord, so `III7` in G (B7♭9) is still `II7` of A to a key move or a join, as it was on the
stone. A voicing strike moves no walk.

**The eight slots** (`voiceChord`):

| Slot | 0 | 1 | 2 | 3 | 4 | 5 | 6 | 7 |
|---|---|---|---|---|---|---|---|---|
| Holds | the root (the bass) | the fifth | the third (the fourth) | the first colour | the second colour at two colours; the third (fourth) again at one | the root | the third (the fourth) | the fifth |
| `I` in C, two colours | C | G | E | D | A | C | E | G |
| `I` in C, one colour | C | G | E | D | E | C | E | G |

- **Slots 0 to 2 are the skeleton,** fixed: a tune leans on them (`NOTE_INDEX_WEIGHTS` in `melodyGenerator.ts` gives
  them 70 % of a weighted pick).
- **Slots 3 and 4 are the colours.** At one colour slot 3 takes the first and slot 4 repeats slot 2's tone; at two
  both colours sound. So a chord has four distinct notes at one colour and five at two. Who decides the number is the
  dial's (`COLOURS_BY_BAND`: low 1, mid 1 or 2, high 2), the plan's Task 33. **Until then** every section's chords take
  `COLOURS_UNTIL_DIAL` (2, the high band's, `src/engine/songWalks.ts`), and an intro that plays the chorus's
  progression takes the low band's one (`COLOURS_PLAINER`), its plainer voicing.
- **Slots 5 to 7, the back slots, are plain today:** root, third (or fourth), fifth on every chord. The spec's §1.9
  leads them from the chord before (each takes the new chord's tone nearest the note that slot held before, so a
  motif steps instead of leaping); that is the plan's Task 34. `voiceChord` already takes the chord before
  (`_before`) and does not read it yet; `chordOf` hands it on.
- **Every slot is marked a chord tone** (`BuiltChord.tones`, eight booleans). Today every mark is `true`: the
  bridge tones, a move's written notes in the back slots on a chord's last bar (§1.11), come with the dial slice's
  leaving row (Task 35), and they are the only notes the mark will ever set `false`.
- **The name** is the root as spelt plus the quality's ending (`QUALITY_SUFFIX`): none for major, `maj7`, `m7`, `7`,
  `7b9`, `sus`. So `ii7` in A is `Bm7`, `bVI` in C is `Abmaj7`. The name does not move with the colours: `I` in C is `C`
  at one colour and at two.

## Spelling

All five recipe tones are spelt together by `spellChord` (the spec's §1.10), so a chord's spelling and its name are
the same at either number of colours:

- **From the root.** The root's letter, then each tone by its letter step from the root (the ninth and the flat
  ninth a step, the third two, the eleventh three, the fifth four, the sixth five, the seventh six), the accidental
  following: a third above B is D#, a third above Bb is D, a flat ninth above E is F.
- **A black-key root** is spelt flat (`Db Eb Gb Ab Bb`) and sharp (`C# D# F# G# A#`). The spelling with no double
  accidental and none of `Cb Fb E# B#` wins; when both are clean, the key's side decides: the sharp keys G, D, A, E and
  B spell sharps, the rest and C flats. So `I` in Gb is `Gb Db Bb Ab Eb Gb Bb Db`, `vi7` in A is `F#m7`
  (`F# C# A E B F# A C#`), `I` in E is `E B G# F# C# E G# B`, and `bV7` in C is `F#7` (G♭7 would hold F♭).
- **When neither is clean** (a dominant 7 on D flat or C sharp: Db7 holds Cb, C#7 holds E#; and `III7`'s 7♭9 on C♯,
  D♯ or G♯, whose flat spellings hold a double flat and sharp ones an E#, F## or B#), the key's side is taken and each
  awkward name is given its plain one: `V7` in Gb is `Db7`, `Db Ab F B Eb Db F Ab`; `bV7` in G and `II7` in B are
  `C#7`, `C# G# F B D# C# F G#`; `III7` in A is `C#7b9`, `C# G# F B D C# F G#`, in B `D#7b9`, `D# A# G C# E D# G
  A#`, and in E `G#7b9`, `G# D# C F# A G# C D#`. This is the plan's fill-in (Task 24); Gate R3 kept it.
- **One kind of accidental a row, but a flat ninth,** as the sweep's `spelling` check holds. A flat ninth over a
  sharp third keeps its flat, as it is written: `III7` in F is `A7b9`, `A E C# G Bb A C# E`, and in Bb `D7b9`, `D A
  F# C Eb D F# A` (Gate R3, Task 31). `pitchClass` reads either spelling, so a `B#` names a chord on C wherever a
  class is compared.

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

// A recipe tone's name.
export type ToneName = 'root' | 'fifth' | 'third' | 'fourth' | 'seventh' | 'ninth' | 'flat ninth' | 'sixth' | 'eleventh';
export interface ChordTone { pc: number; name: ToneName; }

// The five tones of a quality's recipe on `rootPc`, in the recipe's order: root, fifth, third (or fourth), the first
// colour, the second. Every note voiceChord plays is one of them; the sweep reads a slot's reason from them.
export function chordTones(quality: Quality, rootPc: number): ChordTone[];

// A chord name's ending by its quality: '', 'maj7', 'm7', '7', 'sus'.
export const QUALITY_SUFFIX: Readonly<Record<Quality, string>>;

// Eight notes for `role` in `key` by its quality's recipe at `colours`: its role, its name, its notes and its tones
// (every slot true until Task 35). `from` is the caller's. Throws on a role the table lacks.
export function voiceChord(
  role: string,
  key: KeyName,
  colours: 1 | 2,
  _before?: Pick<BuiltChord, 'notes'>, // accepted, not read until Task 34
): Omit<BuiltChord, 'from'>;

// A neighbour in the palette (the melody journey's pitchStep): `pitchStep` places from palette[noteIndex] through the
// palette's distinct pitch classes, C to B, the octave carried across the ends. A result outside `octaveRange` takes
// the opposite step; if that leaves too, the note itself.
export function stepInPalette(palette, noteIndex, octave, pitchStep, octaveRange?): SteppedNote;

// A chord's ladder (the company melody, roadmap 99): the slots of its distinct chord-tone pitch classes, lowest to
// highest from C, each the first slot that holds it. With `tones`, a slot marked false is never a rung.
export function chordLadder(palette: readonly string[], tones?: readonly boolean[]): number[];
```

**The one caller of `voiceChord`** is `chordOf(role, key, colours, before?)` in `src/engine/songWalks.ts`, which adds
the move it came from (`from`: `vi7 → IV`, or `first pick`). Every chord a song holds is built through it: a
section's chords (each led from the one before, the first from the last, the cycle), a connector's (the first from
the chord it leaves), and, with no song, `I` in C at `COLOURS_UNTIL_DIAL` (`chordAt` in `songForm.ts`).

**Which chord a measure plays** is `chordAt(song, measure, env)` in `src/engine/songForm.ts`
([SONG_SYSTEM.md](SONG_SYSTEM.md#the-chord)). The measure is the never-wrapping count from the transport's tick 0, the
`measure` of a `MusicPosition` ([BEAT_CLOCK.md](BEAT_CLOCK.md#the-music-position)).

## The ladder

**The ladder is what a chair walks.** `chordLadder(notes, tones)` gives the slots of the chord's distinct pitch
classes, lowest to highest from C, each the first slot that holds it: four rungs at one colour, five at two. `I` in C
at two colours, `C G E D A C E G`, is C D E G A at slots 0 3 2 1 4. A company's chair sings its lead's note moved a
few rungs up or down the measure's ladder, octave on octave inside its own range (`chairSlot` in
`src/engine/companySeats.ts`; [MELODY_SYSTEM.md](MELODY_SYSTEM.md#a-chairs-part)).

- **Built from chord tones only** (the spec's §1.9): with the chord's `tones` handed in, a slot marked a bridge tone is
  never a rung, and a class only a bridge tone holds is not on the ladder. `stepNotes` hands the measure's `tones`
  from `chordAt` through `entriesForStep` and `chairEvents` to `chairSlot`. With no mask every slot counts. Until
  Task 35 every mark is `true`, so the mask changes nothing yet.
- **The pitch step does not read the mask.** `stepInPalette`, which moves a robot's own note by its `pitchStep`, walks
  every slot's class; the spec's §1.9 says the pitch step never lands on a bridge tone either, and no task of the plan
  places that change (Task 27's As built, for Gate R3). It matters only once bridge tones exist (Task 35).
- `stepInPalette` and a chair's move count the same rungs while no slot is a bridge tone: `stepInPalette` from a slot
  by `pitchStep`, a chair from the lead's sounding rung by its interval. Both give slots of the chord: no letter is
  stored.

## Worked examples: the old twelve rows

Until the recipe slice the chords were the stepping stone: twelve hand-written rows in C, read as roles and moved to a
key. The rows are gone from the code; here is each one beside what `voiceChord` builds for its role in C (run once on
the branch and pasted, 2026-12-08). Where the recipe and a row differ, the recipe is the rule now.

| Row | The row, as written | Role in C | One colour | Two colours | What moved |
|---|---|---|---|---|---|
| 0 | C (major 9) `C G E D B C E G` | `I`, `C` | `C G E D E C E G` | `C G E D A C E G` | The major seventh B is no colour of the major recipe: at two colours the sixth takes its slot, a C 6/9, not a C major 9 |
| 1 | C sus (F over C) `C G F D A C F F` | `Isus`, `Csus` | `C G F D F C F G` | `C G F D A C F G` | Slot 7 is the fifth, not a third F |
| 2 | D minor 7 `D A F D A C F D` | `ii7`, `Dm7` | `D A F C F D F A` | `D A F C G D F A` | The seventh C moves to slot 3; two colours add the eleventh G |
| 3 | G7 over F `F G B D G D G G` | `V7`, `G7` | `G D B F B G B D` | `G D B F A G B D` | No slash chord: the bass is the root, the F is the first colour |
| 4 | G (add 9) `G D B A B D A G` | `V`, `G` | `G D B A B G B D` | `G D B A E G B D` | The row is the major recipe at one colour, back slots apart |
| 5 | A minor 11 `A D C G E C A E` | `vi7`, `Am7` | `A E C G C A C E` | `A E C G D A C E` | At two colours the same five notes, an A minor 11, in the recipe's slots |
| 6 | B♭ (6/9) `Bb D C G F C Bb F` | `bVII`, `Bb` | `Bb F D C D Bb D F` | `Bb F D C G Bb D F` | At two colours the same five notes, a B♭ 6/9 |
| 7 | B♭ sus (E♭ over B♭) `Bb Eb C G F D Bb Eb` | none | | | No role in the table plays it |
| 8 | A♭ (major 7, sharp 11) `Ab Eb C G Ab D Ab Eb` | `bVI`, `Abmaj7` | `Ab Eb C G C Ab C Eb` | `Ab Eb C G Bb Ab C Eb` | The sharp eleven D is in no recipe: the ninth B♭ is the second colour |
| 9 | D♭ (major 7) `Db F C Ab Bb Db Ab F` | `bIII`, `Eb` | `Eb Bb G F G Eb G Bb` | `Eb Bb G F C Eb G Bb` | The stone moved the row to E♭; `bIII` is a major chord, so its colours are the ninth and the sixth |
| 10 | B9 `B F# D# C# A B D# F#` | none | | | No role in the table plays it |
| 11 | E7, altered `E C G# D Bb E G# B` | `III7`, `E7b9` (Gate R2, R3) | `E B G# D G# E G# B` | `E B G# D F E G# B` | No role played the row on the stone. `III7`, added at Gate R2, had its own stone row with a flat nine last (Crawford's "for now"); the recipe took it to a plain ninth, and Gate R3 gave the flat nine back as `dominant7b9` (Task 31). The row's B♭ (a sharp eleven) is in no recipe |

The roles no row held, as the recipe builds them in C: `iii7` `Em7` `E B G D G E G B` / `E B G D A E G B`; `VI` `A`
`A E C# B C# A C# E` / `A E C# B F# A C# E`; `II7` `D7` `D A F# C F# D F# A` / `D A F# C E D F# A`; `bV7` `F#7`
`F# C# A# E A# F# A# C#` / `F# C# A# E G# F# A# C#`.

## Chords by section

```typescript
// chordAt: worked out on every call from the song and the measure — never stored, never incremented.
const chords = songSection.chords;                                 // the section's chords, built with its song
chords[Math.floor((measure - section.start) / section.hold) % chords.length]
```

- **Every section starts on its first chord,** and a pass starts it again.
- **A chord lasts the section's hold:** 1 bar under 80 BPM, 2 from 80 to under 160, 4 from 160, read from the tempo
  on the section's first bar and kept to its last (`holdFor`, [SONG_SYSTEM.md](SONG_SYSTEM.md#a-sections-length-the-hold-and-the-passes)).
  From 40 BPM up a chord lasts 3 to 6 seconds.
- **A measure past the section playing** is read from the sections to come, laid out as the forecast lays them, so a
  note announced early and the first step of a new section get the same chord whichever runs first, the engine or
  the lifecycle's tick.
- **In a song's gap** the chord is the last one the song played. **With no song** (no locale) it is `I` in C at two
  colours, `C G E D A C E G`.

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
// The chord of the section the measure falls in, at the engine's own tempo, read before the entries: a company's
// chairs are moved on it (roadmap 99), along its chord tones only. On the dev server, under the `?pin=` read at boot.
const { notes, tones } = chordAt(song, at.measure, { bpm: engineBpm(), worldKey, pin: getSongPin() });
const { seats, parts, place } = readOn(at.measure, { roster, worldKey, song });
const events = entriesForStep(robotOf, worldKey, bpmTop, at, notes, seats, parts, place, tones);
events.forEach(({ robotId, event }) => {
  const noteName = notes[event.noteIndex];        // e.g. 'C'
  const note = `${noteName}${event.octave ?? 4}`; // e.g. 'C4' — octave baked in at spawn
  // ... then AudioEngine.scheduleNote({ robotId, note, ..., time: time + MIN_LEAD /* + humanize */ })
});
```

## Critical Rules

**✅ DO:**
- Store note indices (0-7) in robot melodies, and a key and roles in a written progression
- Build every chord through `voiceChord` (by way of `chordOf`), from its role, key and colours
- Read the chord at playback time, for the measure of the note's own callback time (`positionAt(time)`), through
  `chordAt`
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
above the root with its `ToneName`), in `SCALES` (the scale its notes must stay in) and in `QUALITY_SUFFIX` (its
name's ending), all in `harmonySystem.ts`; then `harmonySystem.test.ts`'s every-chord sweeps and the chord sweep
(`npm run sketch:chords`), whose `scale`, `tone`, `name` and `distinct` checks read the new rows. A tone name the type
lacks is added to `ToneName`, and with it to the sweep's slot reasons.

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
ninth, the name from the spelt root, the same root at either colour count, every slot a chord tone and no leaving
row, the chord before accepted and unread, a role the table lacks thrown. `spellChord`: the spec's cases (G♭ major,
F♯ minor 7, the white roots, a tie by the key, C a flat key, no double accidental, the ninth's and eleventh's
letters, the flat ninth's, the key side when neither is clean), and one kind of accidental a row but a flat ninth.
`chordScale`: dorian, major, mixolydian and phrygian dominant, and a root past B. `chordWalk.test.ts`: `III7` heard
as a dominant 7, the same chord as `II7` or `V7` of another key. `chordTones`: each quality's recipe in order, and every note `voiceChord` plays is one of its tones.
`chordLadder`: four or five rungs on every voiced chord, the old row 0 against `I`'s two-colour row, a class held
twice, two spellings of one class, and the chord-tone mask (a bridge tone is never a rung, every slot true is no
mask). `stepInPalette`: its steps, its octave carries and the range's turn, on every voiced chord.
`chordWalk.test.ts` holds that a built chord and a written progression survive a JSON round trip, and the chord sweep
(`src/systems/chordSweep.test.ts`) reads every role in every key at either colour count by its own recipe.

`processMelodyStep` and `stepNotes` take a `MusicPosition`, so a test plays any measure and step directly, with no
transport (`src/engine/AudioEngine.test.ts`'s `atStep(step, measure)` helper builds one); a note is pitched from the
section's chord, and the first step of a new section from its first chord.

**Debug display:** with `?debug` on, the overlay's song line shows the section and its hold, and the chord line under
it the chord playing: its place in the section's chords, the section's type and key, the role and its name and the
eight notes, as `chord 2/4 · verse in A · ii7 Bm7 · B F# D A E B D F#`
([SONG_SYSTEM.md](SONG_SYSTEM.md#seeing-it-the-debug-line)). On the dev server `?pin=` plays a typed written
progression where it is asked for, `pin=verse:A:vi7-ii7-V-I` ([SONG_SYSTEM.md](SONG_SYSTEM.md#the-pin)). From the
console:
```typescript
import { getCurrentMeasure } from '../engine/beatClock';
import { chordAt } from '../engine/songForm';
const chord = chordAt(locale.song, getCurrentMeasure(), { bpm, worldKey });
console.log('Its chord:', chord.role, chord.name, 'its notes:', chord.notes, 'its chord tones:', chord.tones);
```

## Performance

- `chordAt` hands back its own copy of the notes (safe, no mutation risk): one array of 8 strings per melody step,
  negligible (about 0.9 µs a call, the same on the recipe as on the stone, roadmap 102's Gate R3)
- `chordAt` steps the song from the section playing; it lays a section out only for a measure past it. The chords
  are voiced once a song, when `songOf` works it out (memoised per world): the recipe costs `songOf` about 7 % at the
  mean against the stone (Gate R3)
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
"C4"`), `measure` the note's own. Slot 0 is always the chord's root, slots 1 and 2 its fifth and third, so a tune
keeps its shape across chords while the pitch classes change; the octave register stays as the robot was born with.

The melody event never changes—only the chord its measure reads.
