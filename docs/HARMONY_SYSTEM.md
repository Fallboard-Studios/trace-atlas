# Harmony System Guide

The Harmony System is the **chord table**: rows of eight note names in `src/engine/harmonySystem.ts`, read by row
number, and the helpers a note and a chair read a chord's eight notes with. Which chord a measure plays is the song
form's: the section the measure falls in has a written progression, a key and roles, and each role in that key is a
chord of eight notes (roadmap 102, the chord grammar, [SONG_SYSTEM.md](SONG_SYSTEM.md)). Every section starts on its
first chord, and a chord lasts the section's hold: 1, 2 or 4 bars, by the tempo on the section's first bar.

**Status (roadmap 102, the walk slice).** The twelve rows are the walk slice's **stepping stone**: `stoneChord` in
`src/engine/chordWalk.ts` takes the row cut for a role in C (`STONE_ROWS`), moves it to the role's root in the
section's key (`transposeRow`) and spells it by the key's side, sharps in G, D, A, E and B, flats in the rest. Ten
roles are cut from rows 0 to 9 (`IV` and `V` both from row 4, `V7` from row 3 with its first two slots swapped);
`iii7`, `VI` and `II7` are written there by the voicing rule below; rows 7, 10 and 11 have no role and are not
played. The two roles added at Gate R2 (Crawford, 2026-12-08) are written there too: `bV7` is `II7`'s shape moved to
its own root, and `III7` (E7 in C) is root, fifth, third, seventh, root, third, fifth and a flat nine last, his row,
"for now" (the voicing rule keeps every note in the chord's own scale; this one does not). `chordWalk.ts` is `chordRow`'s one caller. The table and the stone go at the recipe slice (the plan's Task
26), when every chord is built from its role, key and quality by the voicing recipe (the
[spec](specs/CHORD_GRAMMAR.md)'s §1.9). The ladder, `stepInPalette` and `pitchClass` read the eight notes whatever
builds them. **This is a distinct clock from each locale's own visual day/night cycle** (a flat, universal
`DAY_DURATION_MS` real-world duration, wall-clock-driven from that locale's own `dayStartTimestamp`, see
`src/constants/time.ts`). The two are deliberately decoupled: a locale's visual lighting always completes a day in
that fixed real-world duration regardless of tempo, while the chords move with musical measures. See "Chords by
section" below.

## Purpose

Robots do not store literal note strings in their melodies. Instead, they store **note indices (0-7)** that map into
an 8-note chord. The chord is worked out from the measure a note sounds in, each time a note is scheduled
(`chordAt(song, measure, env).notes`), so melody events stay stable while the harmony moves, and every note plays the
chord of its own measure. A written progression stores a key and roles and a section its written progression, never
a letter; a chord's eight notes are built when the song is, never saved or linked (CLAUDE.md's Melody Logic, reworded
as the spec's §1.16 at Gate R2, Q13). Nothing holds a "current palette": there is no harmony repeat and no module state
(docs/specs/ONE_MUSIC_CLOCK.md §4.3).

## Core Concept

```
Robot Melody: [2, 0, 5, 3, ...]  (note indices, immutable)
                ↓  ↓  ↓  ↓
Chord:        ['C', 'G', 'E', 'D', 'B', 'C', 'E', 'G']  (note names, no octave — chordAt(...).notes, the chord the
                                                        measure's section plays at that point in its chords)
                ↓  ↓  ↓  ↓
Per-event octave: [4,  4,  4,  3,  ...]  (concrete octave stored on each MelodyEvent at spawn)
                ↓  ↓  ↓  ↓
Actual Playback: E4, C4, A3, ... (note name + event octave combined at scheduling time)
```

When the measure reaches a new chord, only the note names a step reads change; robot melodies (indices + octaves)
remain untouched.

## Data Structure

```typescript
// Exactly 8 note-name strings (no octave digit) per row.
export type EighthNotes = [string, string, string, string, string, string, string, string];

// 12 structurally-unique rows: the stepping stone's source, read by stoneChord (roadmap 102).
const HARMONY_PALETTES: EighthNotes[] = [
  ['C',  'G',  'E',  'D',  'B',  'C',  'E',  'G' ],   // 0  C (major 9), home
  ['C',  'G',  'F',  'D',  'A',  'C',  'F',  'F' ],   // 1  C sus (an F chord over C)
  ['D',  'A',  'F',  'D',  'A',  'C',  'F',  'D' ],   // 2  D minor 7
  ['F',  'G',  'B',  'D',  'G',  'D',  'G',  'G' ],   // 3  G7 over F
  ['G',  'D',  'B',  'A',  'B',  'D',  'A',  'G' ],   // 4  G (add 9)
  ['A',  'D',  'C',  'G',  'E',  'C',  'A',  'E' ],   // 5  A minor 11
  ['Bb', 'D',  'C',  'G',  'F',  'C',  'Bb', 'F' ],   // 6  B♭ (6/9)
  ['Bb', 'Eb', 'C',  'G',  'F',  'D',  'Bb', 'Eb'],   // 7  B♭ sus (an E♭ chord over B♭)
  ['Ab', 'Eb', 'C',  'G',  'Ab', 'D',  'Ab', 'Eb'],   // 8  A♭ (major 7, sharp 11)
  ['Db', 'F',  'C',  'Ab', 'Bb', 'Db', 'Ab', 'F' ],   // 9  D♭ (major 7)
  ['B',  'F#', 'D#', 'C#', 'A',  'B',  'D#', 'F#'],   // 10 B9
  ['E',  'C',  'G#', 'D',  'Bb', 'E',  'G#', 'B' ],   // 11 E7, altered
];
```

The chord names are a reading of each row's eight notes (spec §1.3); the source stores the notes only. Slot 0 holds
the note each row is built on. A plain array: nothing in the lookup assumes its length, so a table of any size works
(docs/specs/archive/HARMONY_PALETTE_SEQUENCING.md), and the count is no longer twelve by rule (roadmap 101). Until roadmap 97 the rows were played in a lap, two measures
each, the same in every world; until roadmap 102 a progression named them by row, in C.

## API

**File: `src/engine/harmonySystem.ts`** — every export is pure, besides the `EighthNotes` and `SteppedNote` types:

```typescript
// Rows in the chord table, 0 to CHORD_ROW_COUNT - 1.
export const CHORD_ROW_COUNT: number; // the table's length: 12 today

// One row of the chord table, as a copy of its eight note names. A row outside 0 to CHORD_ROW_COUNT - 1 wraps round
// the table either way, so no read is undefined.
export function chordRow(row: number): string[];

// A neighbour in the palette (the melody journey's pitchStep): `pitchStep` places from palette[noteIndex] through the
// palette's distinct pitch classes, C to B, the octave carried across the ends. A result outside `octaveRange` takes
// the opposite step; if that leaves too, the note itself.
export function stepInPalette(palette, noteIndex, octave, pitchStep, octaveRange?): SteppedNote;

// A note name's pitch class, 0 (C) to 11 (B), as stepInPalette and chordLadder read it.
export function pitchClass(name: string): number;

// A chord's ladder (the company melody, roadmap 99): the slots of its distinct pitch classes, lowest to highest from
// C, each the first slot that holds it: stepInPalette's rising classes, as slots. Four to six rungs on today's table;
// one octave and no wrap of its own.
export function chordLadder(palette: readonly string[]): number[];
```

**The ladder is what a chair walks.** A company's chair sings its lead's note moved a few rungs up or down the
measure's ladder, octave on octave inside its own range (`chairSlot` in `src/engine/companySeats.ts`;
[MELODY_SYSTEM.md](MELODY_SYSTEM.md#the-company-melody-roadmap-99)). So `stepInPalette` and a chair's move count the
same rungs: `stepInPalette` from a slot by `pitchStep`, a chair from the lead's sounding rung by its interval. Both are
slots of the row: no letter is stored.

**Which chord a measure plays** is `chordAt(song, measure, env)` in `src/engine/songForm.ts`
([SONG_SYSTEM.md](SONG_SYSTEM.md#the-chord)). The measure is the never-wrapping count from the transport's tick 0, the
`measure` of a `MusicPosition` ([BEAT_CLOCK.md](BEAT_CLOCK.md#the-music-position)).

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
// chairs are moved on it (roadmap 99). On the dev server, under the `?pin=` read at boot (roadmap 101).
const notes = chordAt(song, at.measure, { bpm: engineBpm(), worldKey, pin: getSongPin() }).notes;
const events = entriesForStep(robotOf, worldKey, bpmTop, at, notes, seatsOn(at.measure, roster));
events.forEach(({ robotId, event }) => {
  const noteName = notes[event.noteIndex];        // e.g. 'C'
  const note = `${noteName}${event.octave ?? 4}`; // e.g. 'C4' — octave baked in at spawn
  // ... then AudioEngine.scheduleNote({ robotId, note, ..., time: time + MIN_LEAD /* + humanize */ })
});
```

## Critical Rules

**✅ DO:**
- Store note indices (0-7) in robot melodies, and a key and roles in a written progression
- Read the chord at playback time, for the measure of the note's own callback time (`positionAt(time)`), through
  `chordAt`
- Keep melodies immutable after spawn

**❌ DON'T:**
- Store literal pitch strings in melodies or progressions
- Keep a "current palette", or any other running count, beside the clock
- Read the measure from another tick's last value (`getCurrentMeasure()`) for a note's chord: that value belongs to
  whichever tick ran last
- Regenerate melodies or reschedule melody loops when the chord changes
- Use `setInterval` or `setTimeout` for anything musical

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
- **In a song's gap** the chord is the last one the song played. **With no song** (no locale) it is `I` in C, row 0
  on the stone.

**Important:** the chord is a pure function of the song and the measure. A late or lost firing cannot leave the chord
out of step, and the chord changes on the bar's own first sixteenth, because the step reads its measure from its own
time. (Until docs/specs/ONE_MUSIC_CLOCK.md, a `2m` repeat swapped a stored palette and read BeatClock's last measure,
so the chord could change two measures late; backlog 82.)

**This is a different clock from the visual day/night cycle.** The chords advance with `Tone.Transport`'s measure
position — they move with musical tempo, not real time. Facade/window lighting (`Factory.tsx`,
`src/utils/lightingUtils.ts`) instead derives its position from real wall-clock elapsed time (`computeLocaleHour` in
`src/constants/time.ts`, scaled by a single fixed `DAY_DURATION_MS`). The two are **not synchronized** — a BPM change
changes how long a chord lasts but has no effect on the visual lighting cycle, and vice versa.

## Adding a chord

Since roadmap 102 a chord is not added as a row: a new chord sound is a role or a move in the roles table
([SONG_SYSTEM.md](SONG_SYSTEM.md#a-role-or-a-move), [the chord grammar's sheet](reference/CHORD_GRAMMAR_SHEET.md)),
and every role is played in every key. Until the recipe slice, a new role also needs its row in `STONE_ROWS`
(`chordWalk.ts`), cut in C by the voicing rule below; the stone moves it to its key. The table's rows are not added
to or renumbered: they go whole at the recipe slice.

Roadmap 101's way, kept here for the rows' history (the catalogue, [spec](specs/THE_CATALOGUE.md) §1.3): Crawford
wrote progressions as chord names, a name the table did not hold became a new row at the end, and the rows with their
names were on the writing sheet (`CATALOGUE_SHEET.md`, removed at roadmap 102's Q14), which the chord grammar's
[sheet](reference/CHORD_GRAMMAR_SHEET.md) replaced.

**The voicing rule** (a draft, Claude's; the catalogue spec's Q4). The stone's `iii7`, `VI` and `II7` rows follow it
(`bV7` by following `II7`; `III7`'s flat nine does not), and the
recipe slice replaces it with the recipes (the chord grammar spec's §1.9). Where a voicing starts; his ear corrects it. It is the
pattern rows 0 and 10 already follow exactly, and the others follow in part:

| Place | 0 | 1 | 2 | 3 | 4 | 5 | 6 | 7 |
|---|---|---|---|---|---|---|---|---|
| Holds | the bass | the fifth | the third | a colour | a colour | the root | the third | the fifth |
| Row 0, C major 9 | C | G | E | D | B | C | E | G |

1. **Eight note names, no octave.** The first is the bass: the root, or the note after the slash. Octave is a
   robot's, not the table's.
2. **The second is the fifth.** When the bass is not the root, it is the root (row 3, G7 over F, has G there).
3. **The third is the third,** or the fourth for a sus chord.
4. **The fourth and fifth are the chord's colours** (its seventh, ninth, sixth or eleventh), the one in the chord's
   name first. A chord with one colour repeats its third in the fifth place.
5. **The last three go back to the root, the third and the fifth.**
6. **Four to six different notes in all.** A chord written as a plain triad has three, so it takes one colour, the
   ninth, in the fourth place (as row 4, G add 9, does), and he is told so.
7. **No note the chord's name does not hold,** but rule 6's.
8. **Flats for flat chords and sharps for sharp ones,** as the table spells them now.

So F is voiced `F C A G A F A C` (rule 6's ninth) and E minor 7 `E B G D G E G B`. Why: a melody stores places, and
the first three carry most of a tune (`NOTE_INDEX_WEIGHTS`), so a tune leans on the bass, the fifth and the third;
and a chair harmonises by walking the chord's different notes (`chordLadder`), which four to six rungs keep from
stretching.

**The rule is not a test.** What the tests hold of every row, however many there are (`harmonySystem.test.ts`): eight
names, each a letter A to G with only sharps or only flats after it; four to six different notes; no two rows alike.

## Index Safety

`stepNotes` looks the note name up with `notes[event.noteIndex]`. An index with no name (outside 0..7) is skipped
with a `devWarn`, and the step's other events still play: each event is read inside its own `try/catch`. `chordRow`
wraps any row number round the table, so a row read is never undefined.

## Testing

`chordRow` is pure: call it with a row and compare with the table (`harmonySystem.test.ts`: the twelve rows pinned as
rows 0 to 11, a row read is a copy, and a row outside the table wraps round `CHORD_ROW_COUNT`; and the table as it
grows, above, so a new row moves no case). The stepping stone is tested in `chordWalk.test.ts` (every role in every
key on its root, four to six notes, one kind of accidental, its own third), and `chordAt` with the form
(`songForm.test.ts`). `processMelodyStep` and
`stepNotes` take a `MusicPosition`, so a test plays any measure and step directly, with no transport
(`src/engine/AudioEngine.test.ts`'s `atStep(step, measure)` helper builds one); a note is pitched from the section's
chord, and the first step of a new section from its first chord.

**Debug display:** with `?debug` on, the overlay's song line shows the section and its hold, and the chord line under
it the chord playing: its place in the section's chords, the section's type and key, the role and its name and the
eight notes, as `chord 2/4 · verse in A · ii7 Bm7 · B F# D B F# A D B`
([SONG_SYSTEM.md](SONG_SYSTEM.md#seeing-it-the-debug-line)). On the dev server `?pin=` plays a typed written
progression where it is asked for, `pin=verse:A:vi7-ii7-V-I` ([SONG_SYSTEM.md](SONG_SYSTEM.md#the-pin)). From the
console:
```typescript
import { getCurrentMeasure } from '../engine/beatClock';
import { chordAt } from '../engine/songForm';
const chord = chordAt(locale.song, getCurrentMeasure(), { bpm, worldKey });
console.log('Its chord:', chord.role, chord.name, 'its notes:', chord.notes);
```

## Performance

- `chordAt` hands back its own copy of the notes (safe, no mutation risk): one array of 8 strings per melody step,
  negligible (about 0.8 µs a call, roadmap 102's Gate R2)
- `chordAt` steps the song from the section playing; it lays a section out only for a measure past it. The chords
  are built once a song, when `songOf` works it out (memoised per world)
- No callback of its own on the transport, and no iteration over robot arrays when the chord changes

## Integration with Melody System

Robots generate melodies at spawn. Each event stores the note index *and* a concrete octave:
```typescript
// Declared once, in types/Robot.ts.
interface MelodyEvent {
  id: string;
  startStep: number;   // 1..16
  length: NoteDuration; // '32n'|'16n'|'8n'|'4n'|'2n'|'1n'|'2m'|'4m' (types/Robot.ts) — melody generation only ever produces '16n'|'8n'|'4n'|'2n', but the field's type is the full union
  noteIndex: number;   // 0..7 ← maps into the chord row
  octave: number;      // concrete octave assigned at spawn time
}
```

At scheduling time, `note = chordRow(row)[event.noteIndex] + event.octave` (e.g. `"C" + 4 = "C4"`), `row` the
measure's row. This means a chord change silently updates the pitch class while the octave register stays as the
robot was born with.

The melody event never changes—only the chord its measure reads.
