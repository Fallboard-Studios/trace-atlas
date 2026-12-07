// ========================================
// THE CHORD SWEEP (docs/specs/CHORD_GRAMMAR.md §1.15; docs/tasks/CHORD_GRAMMAR.md Tasks 1, 2)
// ========================================
import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  formatSweep,
  sweepChecks,
  sweepSong,
  sweepTallies,
  sweepWorld,
  sweepWorlds,
  type SlotReason,
  type SweepSection,
  type SweepSong,
  type SweepWorld,
} from './chordSweep';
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

// ========================================
// THE REPORT AND THE TALLIES (Task 2)
// ========================================

/** A section of `label` with one chord a row of `rows`, the reasons as written. */
const sectionOf = (
  type: SweepSection['type'],
  label: string,
  rows: number[],
  more: Partial<SweepSection> = {}
): SweepSection => ({
  type,
  label,
  passes: 1,
  chords: rows.map((row, place) => ({
    place,
    row,
    notes: chordRow(row),
    reasons: [...AS_WRITTEN],
  })),
  ...more,
});

/** One world of one song: a verse of `verse`, a chorus of `chorus` played twice, an outro. */
const worldOf = (worldKey: string, verse: string, chorus: string): SweepWorld => ({
  worldKey,
  songs: [
    {
      worldKey,
      songIndex: 1,
      shapeId: 'two-verses',
      ending: 'outro',
      sections: [
        sectionOf('verse', verse, [0, 2]),
        sectionOf('chorus', chorus, [4, 5], { passes: 2 }),
        sectionOf('outro', 'close', [2, 4, 1, 0]),
      ],
    },
  ],
});

/** Deep-freezes `value`, so a write to it throws. */
function frozen<T>(value: T): T {
  if (value && typeof value === 'object') {
    for (const inner of Object.values(value)) frozen(inner);
    Object.freeze(value);
  }
  return value;
}

describe('sweepWorlds (Task 2)', () => {
  it('sweeps each key in the order given', () => {
    const keys = ['-84:131', KRYNDARA];
    expect(sweepWorlds(keys)).toEqual(keys.map(sweepWorld));
    expect(sweepWorlds([])).toEqual([]);
  });
});

describe('formatSweep (Task 2)', () => {
  afterEach(() => {
    vi.useRealTimers();
  });

  it('prints a world as its heading, the song line, then each section line followed by its chords, the reasons in slot order', () => {
    const lines = formatSweep([worldOf('12:68', 'home-walk', 'lift')]).split('\n');
    const at = (line: string) => lines.indexOf(line);
    const world = at('## 12:68');
    const song = at('song 1 · two-verses · ending outro');
    const verse = at('  verse · home-walk · 1 pass');
    const chorus = at('  chorus · lift · 2 passes');
    const outro = at('  outro · close · 1 pass');
    expect([world, song, verse, chorus, outro].every((i) => i >= 0)).toBe(true);
    expect(world).toBeLessThan(song);
    expect(song).toBeLessThan(verse);
    // Each section's chords follow it, one line a chord, in playing order.
    const chordLines = (from: number, count: number) => lines.slice(from + 1, from + 1 + count);
    const reasons = AS_WRITTEN.join(' · ');
    expect(chordLines(verse, 2).map((l) => l.trim().split(/\s{2,}/))).toEqual([
      ['0', 'row 0', chordRow(0).join(' '), reasons],
      ['1', 'row 2', chordRow(2).join(' '), reasons],
    ]);
    expect(verse + 3).toBe(chorus);
    expect(chordLines(chorus, 2).map((l) => l.trim().split(/\s{2,}/)[1])).toEqual([
      'row 4',
      'row 5',
    ]);
    expect(chorus + 3).toBe(outro);
    expect(chordLines(outro, 4).map((l) => l.trim().split(/\s{2,}/)[1])).toEqual([
      'row 2',
      'row 4',
      'row 1',
      'row 0',
    ]);
  });

  it('prints the reasons as each chord has them, slot by slot', () => {
    const world = worldOf('12:68', 'home-walk', 'lift');
    world.songs[0].sections[0].chords[0].reasons = [
      'back',
      'colour',
      'skeleton',
      'back',
      'colour',
      'skeleton',
      'back',
      'colour',
    ];
    const line = formatSweep([world])
      .split('\n')
      .find((l) => l.trim().startsWith('0  row 0'))!;
    expect(
      line.endsWith('back · colour · skeleton · back · colour · skeleton · back · colour')
    ).toBe(true);
  });

  it('marks a section that ends the song or doubles its chorus', () => {
    const world = worldOf('12:68', 'home-walk', 'lift');
    const song = world.songs[0];
    song.ending = 'fade';
    song.sections = [
      song.sections[0],
      { ...song.sections[1], passes: 4, doubled: true },
      { ...song.sections[1], passes: 3, ending: 'fade' },
    ];
    const lines = formatSweep([world]).split('\n');
    expect(lines).toContain('song 1 · two-verses · ending fade');
    expect(lines).toContain('  chorus · lift · 4 passes · doubled');
    expect(lines).toContain('  chorus · lift · 3 passes · ending fade');
  });

  it('prints every world in the order given, then the checks, then the tallies after the last world', () => {
    const text = formatSweep([
      worldOf('12:68', 'home-walk', 'lift'),
      worldOf('-84:131', 'long-climb', 'lift'),
    ]);
    const lines = text.split('\n');
    const first = lines.indexOf('## 12:68');
    const second = lines.indexOf('## -84:131');
    const checks = lines.indexOf('## Checks');
    const tallies = lines.indexOf('## Tallies');
    expect(first).toBeGreaterThanOrEqual(0);
    expect(second).toBeGreaterThan(first);
    expect(checks).toBeGreaterThan(second);
    expect(tallies).toBeGreaterThan(checks);
    // The second world's songs come before the checks.
    expect(lines.indexOf('  verse · long-climb · 1 pass')).toBeLessThan(checks);
  });

  it('lists the failed checks by world, song, section and chord, and says so when none fail', () => {
    const clean = formatSweep([worldOf('12:68', 'home-walk', 'lift')]).split('\n');
    expect(clean[clean.indexOf('## Checks') + 2]).toBe('None failed.');
    const broken = worldOf('-84:131', 'long-climb', 'lift');
    broken.songs[0].sections[1].chords[1].notes = ['C', 'E', 'G', 'C', 'E', 'G', 'C', 'E'];
    const lines = formatSweep([worldOf('12:68', 'home-walk', 'lift'), broken]).split('\n');
    const from = lines.indexOf('## Checks');
    const listed = lines.slice(from + 1).filter((l) => l.startsWith('- '));
    expect(listed[0]).toMatch(
      /^- -84:131 · song 1 · section 1 \(chorus\) · chord 1 · distinct: 3 distinct notes/
    );
    expect(listed).toHaveLength(1);
  });

  it('prints the same text on the same worlds, whatever the clock says, and writes nothing to them', () => {
    const worlds = frozen([
      worldOf('12:68', 'home-walk', 'lift'),
      worldOf('-84:131', 'long-climb', 'lift'),
    ]);
    vi.useFakeTimers();
    vi.setSystemTime(new Date('2026-01-01T00:00:00Z'));
    const first = formatSweep(worlds);
    vi.setSystemTime(new Date('2031-06-15T12:34:56Z'));
    expect(formatSweep(worlds)).toBe(first);
  });

  it('prints a sweep of the real worlds with a line for every chord of every section', () => {
    const worlds = sweepWorlds([KRYNDARA]);
    const lines = formatSweep(worlds).split('\n');
    const chordCount = worlds[0].songs
      .flatMap((s) => s.sections)
      .reduce((n, s) => n + s.chords.length, 0);
    expect(lines.filter((l) => /^ {4}\d+ {2}row \d+ {2}/.test(l))).toHaveLength(chordCount);
  });
});

describe('sweepTallies (Task 2)', () => {
  it('counts the songs of each type and the share of them each label is in', () => {
    const tallies = sweepTallies([
      worldOf('12:68', 'home-walk', 'lift'),
      worldOf('-84:131', 'long-climb', 'lift'),
    ]);
    expect(tallies.worlds).toBe(2);
    expect(tallies.songs).toBe(2);
    const chorus = tallies.labels.find((t) => t.type === 'chorus')!;
    expect(chorus.songs).toBe(2);
    expect(chorus.labels).toEqual([{ label: 'lift', songs: 2, share: 1 }]);
    const verse = tallies.labels.find((t) => t.type === 'verse')!;
    expect(verse.songs).toBe(2);
    expect(verse.labels).toEqual([
      { label: 'home-walk', songs: 1, share: 0.5 },
      { label: 'long-climb', songs: 1, share: 0.5 },
    ]);
  });

  it('counts a song once for a type and once for a label, however many times it plays them', () => {
    const world = worldOf('12:68', 'home-walk', 'lift');
    const song = world.songs[0];
    // Two choruses of lift and one of flat-side in the one song; a second song with no chorus at all.
    song.sections = [
      ...song.sections,
      sectionOf('chorus', 'lift', [4]),
      sectionOf('chorus', 'flat-side', [0, 6]),
    ];
    world.songs.push({ ...song, songIndex: 2, sections: [sectionOf('verse', 'home-walk', [0])] });
    const tallies = sweepTallies([world]);
    expect(tallies.songs).toBe(2);
    const chorus = tallies.labels.find((t) => t.type === 'chorus')!;
    expect(chorus.songs).toBe(1);
    expect(chorus.labels).toEqual([
      { label: 'flat-side', songs: 1, share: 1 },
      { label: 'lift', songs: 1, share: 1 },
    ]);
    expect(tallies.labels.find((t) => t.type === 'verse')!).toEqual({
      type: 'verse',
      songs: 2,
      labels: [{ label: 'home-walk', songs: 2, share: 1 }],
    });
  });

  it('lists the types in the song form order and leaves out a type no song plays', () => {
    // Played outro first and verse last, so the order is the form's, not the song's.
    const world = worldOf('12:68', 'home-walk', 'lift');
    world.songs[0].sections.reverse();
    const tallies = sweepTallies([world]);
    expect(tallies.labels.map((t) => t.type)).toEqual(['verse', 'chorus', 'outro']);
  });

  it('lists the labels of a type most shared first, then by name', () => {
    const worlds = [
      worldOf('1:1', 'b-verse', 'lift'),
      worldOf('2:2', 'a-verse', 'lift'),
      worldOf('3:3', 'c-verse', 'lift'),
      worldOf('4:4', 'c-verse', 'lift'),
    ];
    expect(
      sweepTallies(worlds)
        .labels.find((t) => t.type === 'verse')!
        .labels.map((l) => l.label)
    ).toEqual(['c-verse', 'a-verse', 'b-verse']);
  });

  it('counts the failed checks, by check', () => {
    const broken = worldOf('-84:131', 'long-climb', 'lift');
    broken.songs[0].sections[1].chords[1].notes = ['C', 'E', 'G', 'C', 'E', 'G', 'C', 'E'];
    broken.songs[0].sections[2].chords[0].notes = ['C', 'E', 'G', 'D', 'B', 'C', 'E'];
    broken.songs[0].sections[2].chords[1].row = 40;
    const tallies = sweepTallies([worldOf('12:68', 'home-walk', 'lift'), broken]);
    expect(tallies.faults).toEqual({ total: 3, eight: 1, spelling: 0, distinct: 1, row: 1 });
    expect(sweepTallies([worldOf('12:68', 'home-walk', 'lift')]).faults).toEqual({
      total: 0,
      eight: 0,
      spelling: 0,
      distinct: 0,
      row: 0,
    });
  });

  it('counts nothing over no worlds', () => {
    expect(sweepTallies([])).toEqual({
      worlds: 0,
      songs: 0,
      labels: [],
      faults: { total: 0, eight: 0, spelling: 0, distinct: 0, row: 0 },
    });
  });

  it('prints the tallies after the checks: a row a type, with its labels and its most shared label against 5 %', () => {
    const text = formatSweep([
      worldOf('12:68', 'home-walk', 'lift'),
      worldOf('-84:131', 'long-climb', 'lift'),
    ]);
    const lines = text.split('\n');
    const from = lines.indexOf('## Tallies');
    const rows = lines.slice(from).filter((l) => l.startsWith('| '));
    expect(rows[0]).toBe('| Type | Songs | Labels | Most shared | Its share | Over 5 % |');
    expect(rows).toContain('| chorus | 2 | 1 | lift | 100.0 % | yes |');
    expect(rows).toContain('| verse | 2 | 2 | home-walk | 50.0 % | yes |');
    expect(lines.slice(from)).toContain('2 worlds, 2 songs; 0 checks failed.');
  });
});
