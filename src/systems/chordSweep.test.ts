// ========================================
// THE CHORD SWEEP (docs/specs/CHORD_GRAMMAR.md §1.15; docs/tasks/CHORD_GRAMMAR.md Task 1)
// ========================================
import { describe, expect, it } from 'vitest';
import { sweepChecks, sweepSong, sweepWorld, type SlotReason, type SweepSong } from './chordSweep';
import { SIM_SEED_COORDS } from './lifecycleSim';
import { PROGRESSIONS } from '../data/songTables';
import { chordRow } from '../engine/harmonySystem';
import { setlistSize, songOf } from '../engine/songForm';
import { worldKeyOf } from '../utils/worldKey';

/** Kryndara, one of the three preset worlds. */
const KRYNDARA = '12:68';

/** Each slot's reason as written (§1.15, the sweep slice): slots 0 to 2 the skeleton, 3 and 4 the colours, 5 to 7
 *  the back. Written out, not read from the module. */
const AS_WRITTEN: SlotReason[] = [
  'skeleton',
  'skeleton',
  'skeleton',
  'colour',
  'colour',
  'back',
  'back',
  'back',
];

/** A progression's chord-table rows, read from the table itself. */
const rowsOf = (progressionId: string) => PROGRESSIONS.find((p) => p.id === progressionId)!.chords;

describe('sweepSong (Task 1)', () => {
  it('gives the opener of Kryndara as its five sections, each labelled by its progression and its rows from the chord table', () => {
    const song = songOf(KRYNDARA, 0);
    const swept = sweepSong(KRYNDARA, 0);
    expect(swept.worldKey).toBe(KRYNDARA);
    expect(swept.songIndex).toBe(0);
    expect(swept.shapeId).toBe('opener');
    expect(swept.ending).toBe(song.ending);
    expect(swept.sections.map((s) => s.type)).toEqual([
      'intro',
      'chorus',
      'verse',
      'chorus',
      'outro',
    ]);
    expect(swept.sections.map((s) => s.label)).toEqual(song.sections.map((s) => s.progressionId));
    expect(swept.sections.map((s) => s.passes)).toEqual(song.sections.map((s) => s.passes));
    swept.sections.forEach((section, i) => {
      const rows = rowsOf(song.sections[i].progressionId);
      expect(section.chords.map((c) => c.row)).toEqual(rows);
      section.chords.forEach((chord, place) => {
        expect(chord.place).toBe(place);
        expect(chord.notes).toEqual(chordRow(rows[place]));
        expect(chord.reasons).toEqual(AS_WRITTEN);
      });
    });
  });

  it('carries a section ending and a doubled chorus over from the song', () => {
    // A setlist song of some grid world that ends thinning or fading, and one that doubles its last chorus.
    const keys = SIM_SEED_COORDS.map(worldKeyOf);
    const songs = keys.flatMap((key) =>
      Array.from({ length: setlistSize(key) }, (_, i) => ({
        key,
        i: i + 1,
        song: songOf(key, i + 1),
      }))
    );
    const ends = songs.find(({ song }) => song.sections.some((s) => s.ending))!;
    const doubles = songs.find(({ song }) => song.sections.some((s) => s.doubled))!;
    const swept = sweepSong(ends.key, ends.i);
    expect(swept.sections.map((s) => s.ending)).toEqual(ends.song.sections.map((s) => s.ending));
    expect(sweepSong(doubles.key, doubles.i).sections.map((s) => s.doubled)).toEqual(
      doubles.song.sections.map((s) => s.doubled)
    );
  });

  it('gives a copy, so a change to one sweep never reaches the next', () => {
    const first = sweepSong(KRYNDARA, 0);
    first.sections[0].chords[0].notes[0] = 'X';
    first.sections[0].chords[0].reasons[0] = 'back';
    const again = sweepSong(KRYNDARA, 0);
    expect(again.sections[0].chords[0].notes[0]).toBe(
      chordRow(rowsOf(songOf(KRYNDARA, 0).sections[0].progressionId)[0])[0]
    );
    expect(again.sections[0].chords[0].reasons[0]).toBe('skeleton');
  });
});

describe('sweepWorld (Task 1)', () => {
  it('gives the opener and every song of the setlist, in order', () => {
    const world = sweepWorld(KRYNDARA);
    expect(world.worldKey).toBe(KRYNDARA);
    expect(world.songs).toHaveLength(1 + setlistSize(KRYNDARA));
    expect(world.songs.map((s) => s.songIndex)).toEqual(
      Array.from({ length: 1 + setlistSize(KRYNDARA) }, (_, i) => i)
    );
    world.songs.forEach((song, i) => expect(song.shapeId).toBe(songOf(KRYNDARA, i).shapeId));
  });

  it('gives the same rows whichever song is asked first', () => {
    // A key no other case reads, asked last song first, then as a world.
    const key = '-160:120';
    const backwards = Array.from(
      { length: 1 + setlistSize(key) },
      (_, i) => setlistSize(key) - i
    ).map((i) => sweepSong(key, i));
    expect(sweepWorld(key).songs).toEqual(backwards.reverse());
  });
});

// ========================================
// THE CHECKS
// ========================================

/** A one-section song of four chords, every row the table's own, for a check to be broken on. */
function fixture(rows: string[][]): SweepSong {
  return {
    worldKey: 'fixture',
    songIndex: 2,
    shapeId: 'opener',
    ending: 'outro',
    sections: [
      {
        type: 'intro',
        label: 'open',
        passes: 1,
        chords: [{ place: 0, row: 0, notes: chordRow(0), reasons: [...AS_WRITTEN] }],
      },
      {
        type: 'chorus',
        label: 'lift',
        passes: 2,
        chords: rows.map((notes, place) => ({
          place,
          row: [0, 4, 5, 1][place],
          notes,
          reasons: [...AS_WRITTEN],
        })),
      },
    ],
  };
}

describe('sweepChecks (Task 1)', () => {
  it('lists nothing on the opener and setlist of every one of the 121 grid worlds', () => {
    const keys = SIM_SEED_COORDS.map(worldKeyOf);
    expect(keys).toHaveLength(121);
    const faults = keys.flatMap((key) =>
      sweepWorld(key).songs.flatMap((song) => sweepChecks(song))
    );
    expect(faults).toEqual([]);
  });

  it('lists nothing on a song of the table rows as written', () => {
    expect(sweepChecks(fixture([chordRow(0), chordRow(4), chordRow(5), chordRow(1)]))).toEqual([]);
  });

  it('lists a row of seven notes, a name with sharps and flats both, and a row of three distinct notes, each by its section and chord', () => {
    const seven = chordRow(4).slice(0, 7);
    const mixed = chordRow(5);
    mixed[3] = 'G#b';
    const three = ['C', 'E', 'G', 'C', 'E', 'G', 'C', 'E'];
    const faults = sweepChecks(fixture([chordRow(0), seven, mixed, three]));
    expect(
      faults.map(({ worldKey, songIndex, section, type, chord, check }) => ({
        worldKey,
        songIndex,
        section,
        type,
        chord,
        check,
      }))
    ).toEqual([
      { worldKey: 'fixture', songIndex: 2, section: 1, type: 'chorus', chord: 1, check: 'eight' },
      {
        worldKey: 'fixture',
        songIndex: 2,
        section: 1,
        type: 'chorus',
        chord: 2,
        check: 'spelling',
      },
      {
        worldKey: 'fixture',
        songIndex: 2,
        section: 1,
        type: 'chorus',
        chord: 3,
        check: 'distinct',
      },
    ]);
    for (const fault of faults) expect(fault.detail.length).toBeGreaterThan(0);
    expect(faults[1].detail).toContain('G#b');
  });

  it('counts distinct notes by pitch class, not by name: B# is C', () => {
    // Four names, three pitch classes.
    const faults = sweepChecks(
      fixture([chordRow(0), chordRow(4), chordRow(5), ['C', 'B#', 'E', 'G', 'C', 'E', 'G', 'B#']])
    );
    expect(faults.map((f) => [f.chord, f.check])).toEqual([[3, 'distinct']]);
  });

  it('allows four to six distinct notes and no fewer or more', () => {
    const four = ['C', 'E', 'G', 'D', 'C', 'E', 'G', 'D'];
    const six = ['C', 'E', 'G', 'D', 'A', 'F', 'G', 'D'];
    const seven = ['C', 'E', 'G', 'D', 'A', 'F', 'B', 'D'];
    const faults = sweepChecks(fixture([four, six, seven, chordRow(1)]));
    expect(faults.map((f) => [f.chord, f.check])).toEqual([[2, 'distinct']]);
  });

  it('reads a name as a letter A to G with only sharps or only flats after it', () => {
    const doubled = ['C##', 'G', 'E', 'D', 'Bbb', 'C', 'E', 'G'];
    const lower = ['c', 'G', 'E', 'D', 'B', 'C', 'E', 'G'];
    const notALetter = ['H', 'G', 'E', 'D', 'B', 'C', 'E', 'G'];
    const trailing = ['C', 'G', 'E', 'D', 'B5', 'C', 'E', 'G'];
    const faults = sweepChecks(fixture([doubled, lower, notALetter, trailing]));
    expect(faults.map((f) => [f.chord, f.check])).toEqual([
      [1, 'spelling'],
      [2, 'spelling'],
      [3, 'spelling'],
    ]);
  });

  it('lists a row that is not a row of the chord table', () => {
    const song = fixture([chordRow(0), chordRow(4), chordRow(5), chordRow(1)]);
    const chords = song.sections[1].chords;
    const bad = {
      ...song,
      sections: [
        song.sections[0],
        {
          ...song.sections[1],
          chords: [
            { ...chords[0], row: 12 },
            { ...chords[1], row: -1 },
            { ...chords[2], row: 1.5 },
            chords[3],
          ],
        },
      ],
    };
    expect(sweepChecks(bad).map((f) => [f.chord, f.check])).toEqual([
      [0, 'row'],
      [1, 'row'],
      [2, 'row'],
    ]);
  });
});
